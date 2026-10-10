/**
 * NEMSEC EduOS — Express Backend Server v1.9.2
 * Serves API endpoints for auth, users, and sessions.
 * Copyright © NEMSEC. All Rights Reserved.
 */

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'NEMSEC_EduOS_Secret_2025';

app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '50mb' }));

// ─── AUTH MIDDLEWARE ──────────────────────────────────────────────────────────

function requireAuth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided.' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

function requireMaster(req, res, next) {
  if (req.user.role !== 'master') {
    return res.status(403).json({ error: 'Master admin access required.' });
  }
  next();
}

function requirePermission(level) {
  return (req, res, next) => {
    const { role, permissions } = req.user;
    if (role === 'master') return next();
    const levels = { view: 0, edit: 1, full: 2 };
    if (levels[permissions] >= levels[level]) return next();
    res.status(403).json({ error: 'Insufficient permissions.' });
  };
}

// ─── HEALTH CHECK ─────────────────────────────────────────────────────────────

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', version: '1.9.2', app: 'NEMSEC EduOS' });
});

// ─── AUTH ROUTES ──────────────────────────────────────────────────────────────

// Check if master account exists
app.get('/api/auth/status', async (req, res) => {
  try {
    await db.getDB();
    const count = db.countUsers();
    res.json({ setupComplete: count > 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create master account (first time only)
app.post('/api/auth/setup', async (req, res) => {
  try {
    await db.getDB();
    const count = db.countUsers();
    if (count > 0) {
      return res.status(403).json({ error: 'An account already exists.' });
    }
    const { name, school, email, password } = req.body;
    if (!name || !school || !email || !password) {
      return res.status(400).json({ error: 'All fields are required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = {
      id: `user-${Date.now()}`,
      name, email,
      passwordHash,
      role: 'master',
      permissions: 'full',
      teacherId: null,
    };
    db.createUser(user);
    db.setSetting('school', school);

    const token = jwt.sign(
      { id: user.id, name, email, role: 'master', permissions: 'full', school },
      JWT_SECRET, { expiresIn: '7d' }
    );
    res.json({ token, user: { id: user.id, name, email, role: 'master', school } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    await db.getDB();
    const { email, password } = req.body;
    const user = db.getUserByEmail(email);
    if (!user) return res.status(401).json({ error: 'Email address not recognised.' });

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Incorrect password.' });

    const school = db.getSetting('school') || '';
    const token = jwt.sign(
      { id: user.id, name: user.name, email: user.email, role: user.role, permissions: user.permissions, school, teacherId: user.teacher_id },
      JWT_SECRET, { expiresIn: '7d' }
    );
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, permissions: user.permissions, school } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── USER MANAGEMENT ──────────────────────────────────────────────────────────

// Get all users
app.get('/api/users', requireAuth, requireMaster, async (req, res) => {
  try {
    await db.getDB();
    const users = db.getAllUsers();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create sub-admin or teacher
app.post('/api/users', requireAuth, requireMaster, async (req, res) => {
  try {
    await db.getDB();
    const { name, email, password, role, permissions, teacherId } = req.body;
    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'Name, email, password and role are required.' });
    }
    const existing = db.getUserByEmail(email);
    if (existing) return res.status(400).json({ error: 'A user with this email already exists.' });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = {
      id: `user-${Date.now()}`,
      name, email, passwordHash, role,
      permissions: role === 'subadmin' ? (permissions || 'view') : 'view',
      teacherId: role === 'teacher' ? teacherId : null,
    };
    db.createUser(user);
    res.json({ success: true, user: { id: user.id, name, email, role, permissions: user.permissions } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update user
app.put('/api/users/:id', requireAuth, requireMaster, async (req, res) => {
  try {
    await db.getDB();
    const { name, email, role, permissions } = req.body;
    db.updateUser(req.params.id, { name, email, role, permissions });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete user
app.delete('/api/users/:id', requireAuth, requireMaster, async (req, res) => {
  try {
    await db.getDB();
    db.deleteUser(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reset user password
app.post('/api/users/:id/reset-password', requireAuth, requireMaster, async (req, res) => {
  try {
    await db.getDB();
    const { password } = req.body;
    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = db.getUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    db.updatePassword(req.params.id, passwordHash);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── SESSIONS ─────────────────────────────────────────────────────────────────

// Get all sessions (summary)
app.get('/api/sessions', requireAuth, requirePermission('view'), async (req, res) => {
  try {
    await db.getDB();
    const sessions = db.getAllSessions();
    res.json(sessions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single session (full data)
app.get('/api/sessions/:id', requireAuth, requirePermission('view'), async (req, res) => {
  try {
    await db.getDB();
    const session = db.getSession(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    res.json(session);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Save session
app.post('/api/sessions', requireAuth, requirePermission('edit'), async (req, res) => {
  try {
    await db.getDB();
    const session = req.body;
    if (!session.id) session.id = `session-${Date.now()}`;
    const saved = db.saveSession(session);
    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete session
app.delete('/api/sessions/:id', requireAuth, requirePermission('full'), async (req, res) => {
  try {
    await db.getDB();
    db.deleteSession(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Duplicate session
app.post('/api/sessions/:id/duplicate', requireAuth, requirePermission('edit'), async (req, res) => {
  try {
    await db.getDB();
    const original = db.getSession(req.params.id);
    if (!original) return res.status(404).json({ error: 'Session not found.' });
    const copy = {
      ...original,
      id: `session-${Date.now()}`,
      name: `${original.name} (Copy)`,
      createdAt: new Date().toISOString(),
    };
    const saved = db.saveSession(copy);
    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── TEACHER PERSONAL TIMETABLE ───────────────────────────────────────────────

// Get personal timetable for logged-in teacher
app.get('/api/my-timetable', requireAuth, async (req, res) => {
  try {
    await db.getDB();
    if (req.user.role !== 'teacher') {
      return res.status(403).json({ error: 'Teacher access only.' });
    }
    const teacherId = req.user.teacherId;
    if (!teacherId) return res.status(400).json({ error: 'No teacher profile linked to this account.' });

    // Find the most recently updated session with a generated timetable
    const sessions = db.getAllSessions();
    const active = sessions.find(s => s.has_jss || s.has_ss);
    if (!active) return res.json({ slots: [], message: 'No timetable has been generated yet.' });

    const session = db.getSession(active.id);
    const slots = [];
    const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

    ['jssTimetable', 'ssTimetable'].forEach(ttKey => {
      const tt = session[ttKey];
      if (!tt) return;
      const level = ttKey === 'jssTimetable' ? 'JSS' : 'SS';
      DAYS.forEach(day => {
        Object.entries(tt[day] || {}).forEach(([periodId, slotData]) => {
          Object.entries(slotData).forEach(([key, lesson]) => {
            // Previously this excluded any lesson flagged isCompanion,
            // which meant a companion teacher's OWN lesson never showed up
            // on their OWN personal timetable at all — e.g. Omotola
            // (teaching Government as part of a shared group period) saw
            // nothing here. isCompanion only describes that subject's role
            // within the group, not whose lesson it is — lesson.teacherId
            // already correctly identifies that, so it's the only check
            // needed.
            if (!lesson || lesson.teacherId !== teacherId) return;

            const cls = lesson.forClass || key.split('__')[0];
            // Gather every group sibling sharing this exact slot for the
            // same class (lead + companions), excluding conflict-suffixed
            // duplicate keys — those represent a double-booking, not an
            // intentional shared group, and are a separate concept.
            const groupSubjects = [...new Set(
              Object.entries(slotData)
                .filter(([k, l]) => l && l.forClass === cls && !k.includes('__CONFLICT__'))
                .map(([, l]) => l.subjectName)
            )];

            slots.push({
              day, periodId, cls, level, ...lesson,
              groupLabel: groupSubjects.length > 1 ? groupSubjects.join(' / ') : lesson.subjectName,
            });
          });
        });
      });
    });

    res.json({ slots, sessionName: session.name, periods: session.periods });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── START SERVER ─────────────────────────────────────────────────────────────

db.getDB().then(() => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NEMSEC EduOS Backend running on port ${PORT}`);
    console.log(`Local: http://localhost:${PORT}`);
    console.log(`Network: http://YOUR_IP:${PORT}`);
    console.log('Copyright © NEMSEC. All Rights Reserved.');
  });
}).catch(err => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});

// ─── TEACHER POOL ─────────────────────────────────────────────────────────────

// Returns all known teachers from both user accounts and timetable sessions
// Used for two-way autocomplete
app.get('/api/teacher-pool', requireAuth, async (req, res) => {
  try {
    await db.getDB();
    const pool = new Map();

    // From user accounts (role = teacher)
    const users = db.getAllUsers().filter(u => u.role === 'teacher');
    users.forEach(u => {
      pool.set(u.name.toLowerCase(), {
        name: u.name,
        userId: u.id,
        source: 'user',
        subjects: [],
        classes: [],
      });
    });

    // From all timetable sessions
    const sessions = db.getAllSessions();
    sessions.forEach(s => {
      const full = db.getSession(s.id);
      if (!full || !full.teachers) return;
      full.teachers.forEach(t => {
        const key = t.name.toLowerCase();
        if (pool.has(key)) {
          // Merge subjects and classes
          const existing = pool.get(key);
          existing.subjects = [...new Set([...existing.subjects, ...(t.subjects || []).map(s => s.name || s)])];
          existing.classes = [...new Set([...existing.classes, ...(t.classes || [])])];
          existing.source = 'both';
        } else {
          pool.set(key, {
            name: t.name,
            userId: null,
            source: 'timetable',
            subjects: (t.subjects || []).map(s => s.name || s),
            classes: t.classes || [],
          });
        }
      });
    });

    res.json([...pool.values()]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── SCHOOL LOGO ──────────────────────────────────────────────────────────────

// Store logo as base64 in settings table — no file system needed
app.post('/api/settings/logo', requireAuth, requireMaster, async (req, res) => {
  try {
    await db.getDB();
    const { logoBase64 } = req.body;
    if (!logoBase64) return res.status(400).json({ error: 'No logo data provided.' });
    db.setSetting('schoolLogo', logoBase64);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/settings/logo', requireAuth, async (req, res) => {
  try {
    await db.getDB();
    const logo = db.getSetting('schoolLogo');
    res.json({ logo: logo || null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/settings/logo', requireAuth, requireMaster, async (req, res) => {
  try {
    await db.getDB();
    db.setSetting('schoolLogo', '');
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── SCHOOL PROFILE ───────────────────────────────────────────────────────────

const PROFILE_FIELDS = ['schoolName', 'schoolMotto', 'schoolAddress', 'schoolPhone', 'schoolEmail', 'schoolWebsite', 'schoolLogo'];

app.get('/api/settings/profile', requireAuth, async (req, res) => {
  try {
    await db.getDB();
    const profile = {};
    PROFILE_FIELDS.forEach(key => {
      profile[key] = db.getSetting(key) || '';
    });
    res.json(profile);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/settings/profile', requireAuth, requireMaster, async (req, res) => {
  try {
    await db.getDB();
    const updates = req.body;
    PROFILE_FIELDS.forEach(key => {
      if (updates[key] !== undefined) {
        db.setSetting(key, updates[key]);
      }
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── TIMETABLE ASSIGNMENTS (Foundation for Result Management) ─────────────────

// Returns all teacher-subject-class assignments from the most recent generated timetable
// This becomes the single source of truth for Result Management
app.get('/api/assignments', requireAuth, async (req, res) => {
  try {
    await db.getDB();
    const sessions = db.getAllSessions();
    // Find most recently updated session with a generated timetable
    const active = sessions.find(s => s.has_jss || s.has_ss);
    if (!active) return res.json({ assignments: [], sessionId: null });

    const session = db.getSession(active.id);
    const assignments = [];
    const DAYS = ['Mon','Tue','Wed','Thu','Fri'];

    ['jssTimetable', 'ssTimetable'].forEach(ttKey => {
      const tt = session[ttKey];
      if (!tt) return;
      const level = ttKey === 'jssTimetable' ? 'JSS' : 'SS';
      // Collect unique teacher-subject-class combinations
      const seen = new Set();
      DAYS.forEach(day => {
        Object.values(tt[day] || {}).forEach(slotData => {
          Object.entries(slotData).forEach(([cls, lesson]) => {
            if (!lesson || lesson.isCompanion) return;
            const key = `${lesson.teacherId}-${lesson.subjectId}-${cls}`;
            if (!seen.has(key)) {
              seen.add(key);
              assignments.push({
                teacherId: lesson.teacherId,
                teacherName: lesson.teacherName,
                subjectId: lesson.subjectId,
                subjectName: lesson.subjectName,
                class: cls,
                level,
                stream: lesson.stream || null,
                sessionId: active.id,
                sessionName: session.name,
              });
            }
          });
        });
      });
    });

    res.json({ assignments, sessionId: active.id, sessionName: session.name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
