/**
 * NEMSEC EduOS — User Management v1.9.2
 * Master admin can add sub-admins and teachers.
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useState, useEffect } from 'react';
import { getAllUsers, createUser, updateUser, deleteUser, resetUserPassword } from '../db/database';
import TeacherAutocomplete from '../components/TeacherAutocomplete';

const ROLE_LABELS = { subadmin: 'Sub-Admin', teacher: 'Teacher' };
const ROLE_COLORS = { subadmin: 'bg-blue-100 text-blue-700', teacher: 'bg-green-100 text-green-700' };
const PERMISSION_LABELS = {
  view: 'View Only — can see timetables, cannot edit',
  edit: 'Edit Timetable — can rearrange lessons',
  full: 'Full Access — everything except user management',
};

function AddUserModal({ teachers, onClose, onSave }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'teacher', permissions: 'view', teacherId: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const set = (f, v) => setForm(prev => ({ ...prev, [f]: v }));

  async function handleSave() {
    setError('');
    if (!form.name || !form.email || !form.password) { setError('Name, email and password are required.'); return; }
    if (form.password.length < 6) { setError('Password must be at least 6 characters.'); return; }
    if (form.role === 'teacher' && !form.teacherId) { setError('Please link this account to a teacher.'); return; }
    setLoading(true);
    try {
      await createUser({
        name: form.name,
        email: form.email,
        password: form.password,
        role: form.role,
        permissions: form.role === 'subadmin' ? form.permissions : 'view',
        teacherId: form.role === 'teacher' ? form.teacherId : null,
      });
      onSave();
      onClose();
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 px-4">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-xl max-h-[90vh] overflow-y-auto">
        <h3 className="font-semibold text-gray-800 mb-4">Add User Account</h3>

        {error && <div className="bg-red-50 border border-red-100 rounded-lg px-3 py-2 text-xs text-red-600 mb-4">{error}</div>}

        <div className="flex flex-col gap-4">
          <div>
            <label className="text-xs font-medium text-gray-500 block mb-1">Full Name</label>
            <TeacherAutocomplete
              value={form.name}
              onChange={val => set('name', val)}
              onSelect={t => set('name', t.name)}
              placeholder="e.g. Mr. Adeyemi — type to search"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 block mb-1">Email Address</label>
            <input type="email" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
              placeholder="user@school.com" value={form.email} onChange={e => set('email', e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 block mb-1">Password</label>
            <input type="password" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
              placeholder="Minimum 6 characters" value={form.password} onChange={e => set('password', e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 block mb-1">Role</label>
            <div className="flex gap-2">
              {['teacher', 'subadmin'].map(role => (
                <button key={role} onClick={() => set('role', role)}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium border transition cursor-pointer
                    ${form.role === role ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]' : 'bg-white text-gray-500 border-gray-200 hover:border-green-300'}`}>
                  {ROLE_LABELS[role]}
                </button>
              ))}
            </div>
          </div>

          {/* Sub-admin permissions */}
          {form.role === 'subadmin' && (
            <div>
              <label className="text-xs font-medium text-gray-500 block mb-2">Permission Level</label>
              <div className="flex flex-col gap-2">
                {Object.entries(PERMISSION_LABELS).map(([key, label]) => (
                  <button key={key} onClick={() => set('permissions', key)}
                    className={`text-left px-3 py-2.5 rounded-lg border text-xs transition cursor-pointer
                      ${form.permissions === key ? 'bg-green-50 border-green-300 text-green-800' : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300'}`}>
                    <strong className="block text-sm mb-0.5">{key === 'view' ? 'View Only' : key === 'edit' ? 'Edit Timetable' : 'Full Access'}</strong>
                    {label.split('—')[1]?.trim()}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Teacher link */}
          {form.role === 'teacher' && (
            <div>
              <label className="text-xs font-medium text-gray-500 block mb-1">Link to Teacher</label>
              <select className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 bg-white"
                value={form.teacherId} onChange={e => set('teacherId', e.target.value)}>
                <option value="">Select teacher from timetable</option>
                {teachers.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <p className="text-xs text-gray-400 mt-1">This teacher will see their personal timetable when they log in.</p>
            </div>
          )}
        </div>

        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 hover:bg-gray-50 cursor-pointer">Cancel</button>
          <button onClick={handleSave} disabled={loading}
            className="flex-1 px-4 py-2 bg-[#2D6A4F] text-white rounded-lg text-sm font-medium cursor-pointer hover:bg-[#245A42] disabled:opacity-50">
            {loading ? 'Creating…' : 'Create Account'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function UserManagement({ teachers = [] }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [resetting, setResetting] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [deleting, setDeleting] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { loadUsers(); }, []);

  async function loadUsers() {
    setLoading(true);
    try {
      const list = await getAllUsers();
      setUsers(list.filter(u => u.role !== 'master'));
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }

  async function handleDelete(id) {
    await deleteUser(id);
    setDeleting(null);
    loadUsers();
  }

  async function handleResetPassword() {
    if (!newPassword || newPassword.length < 6) return;
    await resetUserPassword(resetting, newPassword);
    setResetting(null);
    setNewPassword('');
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-semibold text-gray-700">User Accounts</h3>
          <p className="text-xs text-gray-400 mt-0.5">Sub-admins and teachers who can log in on other devices.</p>
        </div>
        <button onClick={() => setShowAdd(true)}
          className="text-xs px-4 py-2 bg-[#2D6A4F] text-white rounded-lg font-medium cursor-pointer hover:bg-[#245A42] transition">
          + Add User
        </button>
      </div>

      {error && <div className="bg-red-50 border border-red-100 rounded-lg px-3 py-2 text-xs text-red-600 mb-4">{error}</div>}

      {loading ? (
        <div className="text-center py-8 text-gray-400 text-sm">Loading users…</div>
      ) : users.length === 0 ? (
        <div className="border-2 border-dashed border-gray-200 rounded-xl p-10 text-center">
          <div className="text-4xl mb-3">👥</div>
          <p className="text-sm font-medium text-gray-500">No users yet</p>
          <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
            Add sub-admins to help manage timetables, or teachers so they can view their personal schedule from their own device.
          </p>
          <button onClick={() => setShowAdd(true)}
            className="mt-4 text-xs px-4 py-2 bg-[#2D6A4F] text-white rounded-lg font-medium cursor-pointer hover:bg-[#245A42] transition">
            + Add First User
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {users.map(user => (
            <div key={user.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-[#2D6A4F] flex items-center justify-center text-white text-sm font-bold">
                  {user.name?.charAt(0)?.toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-700">{user.name}</p>
                  <p className="text-xs text-gray-400">{user.email}</p>
                  {user.role === 'subadmin' && (
                    <p className="text-[10px] text-gray-400 mt-0.5">
                      {user.permissions === 'view' ? 'View Only' : user.permissions === 'edit' ? 'Edit Timetable' : 'Full Access'}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${ROLE_COLORS[user.role]}`}>
                  {ROLE_LABELS[user.role]}
                </span>
                <button onClick={() => { setResetting(user.id); setNewPassword(''); }}
                  className="text-xs px-3 py-1.5 border border-gray-200 text-gray-500 rounded-lg hover:bg-gray-100 cursor-pointer transition">
                  Reset Password
                </button>
                <button onClick={() => setDeleting(user.id)}
                  className="text-xs px-3 py-1.5 border border-red-100 text-red-400 rounded-lg hover:bg-red-50 cursor-pointer transition">
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add user modal */}
      {showAdd && (
        <AddUserModal
          teachers={teachers}
          onClose={() => setShowAdd(false)}
          onSave={loadUsers}
        />
      )}

      {/* Reset password modal */}
      {resetting && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-xl">
            <p className="font-semibold text-gray-800 mb-4">Reset Password</p>
            <input type="password" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 mb-4"
              placeholder="New password (min 6 characters)"
              value={newPassword} onChange={e => setNewPassword(e.target.value)} />
            <div className="flex gap-3">
              <button onClick={() => setResetting(null)} className="flex-1 px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 hover:bg-gray-50 cursor-pointer">Cancel</button>
              <button onClick={handleResetPassword} className="flex-1 px-4 py-2 bg-[#2D6A4F] text-white rounded-lg text-sm font-medium cursor-pointer hover:bg-[#245A42]">Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleting && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-xl">
            <p className="font-semibold text-gray-800 mb-2">Remove this user?</p>
            <p className="text-sm text-gray-500 mb-6">They will no longer be able to log in.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleting(null)} className="flex-1 px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 cursor-pointer">Cancel</button>
              <button onClick={() => handleDelete(deleting)} className="flex-1 px-4 py-2 bg-red-500 text-white rounded-lg text-sm font-medium cursor-pointer hover:bg-red-600">Remove</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
