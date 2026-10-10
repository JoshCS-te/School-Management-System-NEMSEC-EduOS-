/**
 * NEMSEC EduOS — Backend Database v1.9.2
 * Uses sql.js (pure JavaScript SQLite).
 * Copyright © NEMSEC. All Rights Reserved.
 */
const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

const DB_PATH = path.join(__dirname, 'data', 'nemsec.db');
let _db = null;

async function getDB() {
  if (_db) return _db;
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    _db = new SQL.Database(fileBuffer);
  } else {
    _db = new SQL.Database();
  }
  initTables();
  saveDB();
  return _db;
}

function initTables() {
  _db.run(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'teacher',
    permissions TEXT DEFAULT 'view',
    teacher_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`);
  _db.run(`CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`);
  _db.run(`CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`);
}

function saveDB() {
  if (!_db) return;
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const data = _db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

// ─── USERS ────────────────────────────────────────────────────────────────────

function getAllUsers() {
  const stmt = _db.prepare('SELECT id, name, email, role, permissions, teacher_id, created_at FROM users ORDER BY created_at ASC');
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function getUserByEmail(email) {
  const stmt = _db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)');
  stmt.bind([email]);
  const row = stmt.step() ? stmt.getAsObject() : null;
  stmt.free();
  return row;
}

function getUserById(id) {
  const stmt = _db.prepare('SELECT * FROM users WHERE id = ?');
  stmt.bind([id]);
  const row = stmt.step() ? stmt.getAsObject() : null;
  stmt.free();
  return row;
}

function createUser(user) {
  const now = new Date().toISOString();
  _db.run(
    'INSERT INTO users (id, name, email, password_hash, role, permissions, teacher_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [user.id, user.name, user.email, user.passwordHash, user.role, user.permissions || 'view', user.teacherId || null, now, now]
  );
  saveDB();
}

function updateUser(id, updates) {
  const now = new Date().toISOString();
  _db.run(
    'UPDATE users SET name=?, email=?, role=?, permissions=?, updated_at=? WHERE id=?',
    [updates.name, updates.email, updates.role, updates.permissions, now, id]
  );
  saveDB();
}

function updatePassword(id, passwordHash) {
  const now = new Date().toISOString();
  _db.run('UPDATE users SET password_hash=?, updated_at=? WHERE id=?', [passwordHash, now, id]);
  saveDB();
}

function deleteUser(id) {
  _db.run('DELETE FROM users WHERE id = ?', [id]);
  saveDB();
}

function countUsers() {
  const stmt = _db.prepare('SELECT COUNT(*) as count FROM users');
  stmt.step();
  const row = stmt.getAsObject();
  stmt.free();
  return parseInt(row.count || 0);
}

// ─── SESSIONS ─────────────────────────────────────────────────────────────────

function getAllSessions() {
  const stmt = _db.prepare('SELECT id, name, created_at, updated_at FROM sessions ORDER BY updated_at DESC');
  const rows = [];
  while (stmt.step()) {
    const row = stmt.getAsObject();
    // Parse data to check if timetables exist
    try {
      const dataStmt = _db.prepare('SELECT data FROM sessions WHERE id = ?');
      dataStmt.bind([row.id]);
      if (dataStmt.step()) {
        const dataRow = dataStmt.getAsObject();
        const parsed = JSON.parse(dataRow.data);
        row.has_jss = !!parsed.jssTimetable;
        row.has_ss = !!parsed.ssTimetable;
      }
      dataStmt.free();
    } catch { row.has_jss = false; row.has_ss = false; }
    rows.push(row);
  }
  stmt.free();
  return rows;
}

function getSession(id) {
  const stmt = _db.prepare('SELECT * FROM sessions WHERE id = ?');
  stmt.bind([id]);
  const row = stmt.step() ? stmt.getAsObject() : null;
  stmt.free();
  if (!row) return null;
  try {
    return JSON.parse(row.data);
  } catch { return null; }
}

function saveSession(session) {
  const now = new Date().toISOString();
  const { id, name } = session;
  const stmt = _db.prepare('SELECT id FROM sessions WHERE id = ?');
  stmt.bind([id]);
  const exists = stmt.step();
  stmt.free();

  if (exists) {
    _db.run('UPDATE sessions SET name=?, data=?, updated_at=? WHERE id=?',
      [name || 'Untitled', JSON.stringify(session), now, id]);
  } else {
    _db.run('INSERT INTO sessions (id, name, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      [id, name || 'Untitled', JSON.stringify(session), session.createdAt || now, now]);
  }
  saveDB();
  return { ...session, updatedAt: now };
}

function deleteSession(id) {
  _db.run('DELETE FROM sessions WHERE id = ?', [id]);
  saveDB();
}

// ─── SETTINGS ─────────────────────────────────────────────────────────────────

function getSetting(key) {
  const stmt = _db.prepare('SELECT value FROM settings WHERE key = ?');
  stmt.bind([key]);
  const row = stmt.step() ? stmt.getAsObject() : null;
  stmt.free();
  return row ? row.value : null;
}

function setSetting(key, value) {
  _db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, String(value)]);
  saveDB();
}

module.exports = {
  getDB, saveDB,
  getAllUsers, getUserByEmail, getUserById,
  createUser, updateUser, updatePassword, deleteUser, countUsers,
  getAllSessions, getSession, saveSession, deleteSession,
  getSetting, setSetting,
};
