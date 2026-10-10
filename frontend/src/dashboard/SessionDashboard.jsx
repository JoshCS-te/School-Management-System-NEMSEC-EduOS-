/**
 * NEMSEC EduOS — Session Dashboard v1.9.2
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useState, useEffect, useRef } from 'react';
import {
  getAllSessions, saveSession, deleteSession,
  duplicateSession, createBlankSession,
  exportSessionBackup, importSessionBackup,
} from '../db/database';
import UserManagement from './UserManagement';
import SchoolProfile from '../components/SchoolProfile';

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
    ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export default function SessionDashboard({ admin, onOpenSession, onLogout }) {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('sessions');
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [deleting, setDeleting] = useState(null);
  const importRef = useRef();

  useEffect(() => { loadSessions(); }, []);

  async function loadSessions() {
    setLoading(true);
    try {
      const all = await getAllSessions();
      setSessions(all);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  }

  async function handleCreate() {
    if (!newName.trim()) return;
    const blank = createBlankSession();
    blank.name = newName.trim();
    const saved = await saveSession(blank);
    setShowNew(false);
    setNewName('');
    onOpenSession(saved);
  }

  async function handleDuplicate(id) {
    await duplicateSession(id);
    loadSessions();
  }

  async function handleDelete(id) {
    await deleteSession(id);
    setDeleting(null);
    loadSessions();
  }

  async function handleImport(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      await importSessionBackup(file);
      loadSessions();
    } catch (err) {
      alert(err.message);
    }
    e.target.value = '';
  }

  return (
    <div className="min-h-screen bg-[#F8FAF9]">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="/logo0.png" alt="NEMSEC" className="h-8 w-8 object-contain" />
          <div>
            <div className="text-sm font-semibold text-gray-800">NEMSEC EduOS</div>
            <div className="text-xs text-gray-400">{admin.school}</div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-[#2D6A4F] flex items-center justify-center text-white text-xs font-bold">
              {admin.name?.charAt(0)?.toUpperCase()}
            </div>
            <span className="text-xs text-gray-500">
              <strong className="text-gray-700">{admin.name}</strong> · Master Admin
            </span>
          </div>
          <button onClick={onLogout}
            className="text-xs px-3 py-1.5 border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50 cursor-pointer transition">
            Sign Out
          </button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-6 py-8">
        {/* Tabs */}
        <div className="flex gap-1 mb-8 bg-gray-100 rounded-xl p-1 w-fit">
          <button onClick={() => setActiveTab('sessions')}
            className={`px-5 py-2 rounded-lg text-sm font-medium transition cursor-pointer
              ${activeTab === 'sessions' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
            📋 Timetable Sessions
          </button>
          <button onClick={() => setActiveTab('users')}
            className={`px-5 py-2 rounded-lg text-sm font-medium transition cursor-pointer
              ${activeTab === 'users' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
            👥 User Management
          </button>
          <button onClick={() => setActiveTab('settings')}
            className={`px-5 py-2 rounded-lg text-sm font-medium transition cursor-pointer
              ${activeTab === 'settings' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
            ⚙ Settings
          </button>
        </div>

        {/* Sessions Tab */}
        {activeTab === 'sessions' && (
          <div>
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-xl font-bold text-gray-800">Timetable Sessions</h2>
                <p className="text-sm text-gray-500 mt-1">All changes save automatically.</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => importRef.current?.click()}
                  className="text-xs px-3 py-2 border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50 cursor-pointer transition">
                  ↑ Import Backup
                </button>
                <input ref={importRef} type="file" accept=".json" className="hidden" onChange={handleImport} />
                <button onClick={() => setShowNew(true)}
                  className="text-sm px-4 py-2 bg-[#2D6A4F] hover:bg-[#245A42] text-white rounded-lg font-medium cursor-pointer transition">
                  + New Session
                </button>
              </div>
            </div>

            {showNew && (
              <div className="bg-white border border-gray-200 rounded-2xl p-5 mb-5 shadow-sm">
                <p className="text-sm font-semibold text-gray-700 mb-3">New Timetable Session</p>
                <div className="flex gap-3">
                  <input autoFocus
                    className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                    placeholder="e.g. 2025/2026 First Term"
                    value={newName}
                    onChange={e => setNewName(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleCreate()}
                  />
                  <button onClick={handleCreate}
                    className="px-4 py-2 bg-[#2D6A4F] text-white rounded-lg text-sm font-medium cursor-pointer hover:bg-[#245A42] transition">
                    Create
                  </button>
                  <button onClick={() => { setShowNew(false); setNewName(''); }}
                    className="px-4 py-2 border border-gray-200 text-gray-500 rounded-lg text-sm cursor-pointer hover:bg-gray-50 transition">
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {loading ? (
              <div className="text-center py-16 text-gray-400 text-sm">Loading sessions…</div>
            ) : sessions.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-2xl border border-gray-200">
                <div className="text-5xl mb-4">📋</div>
                <p className="text-gray-600 font-semibold">No sessions yet</p>
                <p className="text-gray-400 text-sm mt-1">Create your first timetable session to get started.</p>
                <button onClick={() => setShowNew(true)}
                  className="mt-5 px-5 py-2.5 bg-[#2D6A4F] text-white rounded-lg text-sm font-medium cursor-pointer hover:bg-[#245A42] transition">
                  + Create First Session
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {sessions.map(session => (
                  <div key={session.id}
                    className="bg-white border border-gray-200 rounded-2xl px-6 py-4 flex items-center justify-between shadow-sm hover:border-green-200 transition">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-semibold text-gray-800 truncate">{session.name || 'Untitled'}</p>
                        {(session.has_jss || session.has_ss) ? (
                          <span className="text-[10px] px-2 py-0.5 bg-green-100 text-green-700 rounded-full font-medium flex-shrink-0">✓ Generated</span>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 bg-gray-100 text-gray-500 rounded-full font-medium flex-shrink-0">In Progress</span>
                        )}
                      </div>
                      <span className="text-xs text-gray-300">Last saved {formatDate(session.updated_at || session.updatedAt)}</span>
                    </div>
                    <div className="flex items-center gap-2 ml-4 flex-shrink-0">
                      <button onClick={() => exportSessionBackup(session)}
                        className="text-xs px-3 py-1.5 border border-gray-200 text-gray-500 rounded-lg hover:bg-gray-50 cursor-pointer transition hidden sm:block">
                        ↓ Backup
                      </button>
                      <button onClick={() => handleDuplicate(session.id)}
                        className="text-xs px-3 py-1.5 border border-gray-200 text-gray-500 rounded-lg hover:bg-gray-50 cursor-pointer transition">
                        Duplicate
                      </button>
                      <button onClick={() => setDeleting(session.id)}
                        className="text-xs px-3 py-1.5 border border-red-100 text-red-400 rounded-lg hover:bg-red-50 cursor-pointer transition">
                        Delete
                      </button>
                      <button onClick={() => onOpenSession(session)}
                        className="text-xs px-4 py-1.5 bg-[#2D6A4F] text-white rounded-lg font-medium hover:bg-[#245A42] cursor-pointer transition">
                        Open →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Users Tab */}
        {activeTab === 'users' && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
            <UserManagement teachers={[]} />
          </div>
        )}

        {/* Settings Tab */}
        {activeTab === 'settings' && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
            <SchoolProfile />
          </div>
        )}
      </div>

      {/* Delete confirmation */}
      {deleting && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-xl">
            <p className="font-semibold text-gray-800 mb-2">Delete this session?</p>
            <p className="text-sm text-gray-500 mb-6">This cannot be undone.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleting(null)}
                className="flex-1 px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 cursor-pointer hover:bg-gray-50">Cancel</button>
              <button onClick={() => handleDelete(deleting)}
                className="flex-1 px-4 py-2 bg-red-500 text-white rounded-lg text-sm font-medium cursor-pointer hover:bg-red-600">Delete</button>
            </div>
          </div>
        </div>
      )}

      <footer className="text-center text-xs text-gray-300 py-6">
        Copyright © NEMSEC. All Rights Reserved.
      </footer>
    </div>
  );
}
