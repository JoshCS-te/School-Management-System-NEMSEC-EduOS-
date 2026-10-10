/**
 * NEMSEC EduOS — API Client v1.9.2
 * All data goes through the Express backend.
 * Vite proxies /api → http://localhost:3001
 * Copyright © NEMSEC. All Rights Reserved.
 */

const BASE_URL = '';

export function getToken() { return localStorage.getItem('nemsec_token'); }
export function setToken(token) { localStorage.setItem('nemsec_token', token); }
export function clearToken() { localStorage.removeItem('nemsec_token'); }

function authHeaders() {
  return { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` };
}

async function api(method, path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: authHeaders(),
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

// ─── AUTH ─────────────────────────────────────────────────────────────────────

export async function isSetupComplete() {
  try {
    const data = await fetch('/api/auth/status').then(r => r.json());
    return data.setupComplete;
  } catch { return false; }
}

export async function setupAdmin({ name, school, email, password }) {
  const res = await fetch('/api/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, school, email, password }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  setToken(data.token);
  return data.user;
}

export async function verifyLogin(email, password) {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (data.error) return { success: false, reason: data.error };
    setToken(data.token);
    return { success: true, admin: data.user };
  } catch {
    return { success: false, reason: 'Cannot connect to server. Make sure the server is running.' };
  }
}

// ─── USERS ────────────────────────────────────────────────────────────────────

export async function getAllUsers() { return api('GET', '/api/users'); }
export async function createUser(user) { return api('POST', '/api/users', user); }
export async function updateUser(id, updates) { return api('PUT', `/api/users/${id}`, updates); }
export async function deleteUser(id) { return api('DELETE', `/api/users/${id}`); }
export async function resetUserPassword(id, password) { return api('POST', `/api/users/${id}/reset-password`, { password }); }

// ─── SESSIONS ─────────────────────────────────────────────────────────────────

export async function getAllSessions() { return api('GET', '/api/sessions'); }
export async function getSession(id) { return api('GET', `/api/sessions/${id}`); }
export async function saveSession(session) { return api('POST', '/api/sessions', session); }
export async function deleteSession(id) { return api('DELETE', `/api/sessions/${id}`); }
export async function duplicateSession(id) { return api('POST', `/api/sessions/${id}/duplicate`); }

export function createBlankSession() {
  return {
    id: `session-${Date.now()}`,
    name: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    session: { school: '', academicSession: '', term: '' },
    schoolConfig: { openingTime: '07:30', closingTime: '14:00', lessonDuration: 40 },
    dayOverrides: {},
    fixedActivities: [
      { id: 'act-1', name: 'Assembly', startTime: '07:30', endTime: '08:00', days: ['Mon','Tue','Wed','Thu','Fri'] },
      { id: 'act-2', name: 'Morning Break', startTime: '10:00', endTime: '10:30', days: ['Mon','Tue','Wed','Thu','Fri'] },
    ],
    periods: {},
    jssSubjects: [],
    ssSubjects: [],
    teachers: [],
    classes: [],
    jssTimetable: null,
    ssTimetable: null,
    generationErrors: [],
    generationWarnings: [],
    currentStep: 1,
  };
}

export function exportSessionBackup(session) {
  const blob = new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `NEMSEC_${(session.name || 'session').replace(/\s+/g, '_')}_backup.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importSessionBackup(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async e => {
      try {
        const session = JSON.parse(e.target.result);
        session.id = `session-${Date.now()}`;
        session.name = `${session.name || 'Imported'} (Imported)`;
        session.updatedAt = new Date().toISOString();
        const saved = await saveSession(session);
        resolve(saved);
      } catch { reject(new Error('Invalid backup file.')); }
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsText(file);
  });
}

export async function getMyTimetable() { return api('GET', '/api/my-timetable'); }

export async function getTeacherPool() { return api('GET', '/api/teacher-pool'); }

export async function getSchoolLogo() {
  try {
    const data = await api('GET', '/api/settings/logo');
    return data.logo;
  } catch { return null; }
}

export async function saveSchoolLogo(logoBase64) {
  return api('POST', '/api/settings/logo', { logoBase64 });
}

export async function deleteSchoolLogo() {
  return api('DELETE', '/api/settings/logo');
}

export async function getSchoolProfile() {
  try { return await api('GET', '/api/settings/profile'); }
  catch { return {}; }
}

export async function saveSchoolProfile(profile) {
  return api('POST', '/api/settings/profile', profile);
}

export async function getTimetableAssignments() {
  return api('GET', '/api/assignments');
}
