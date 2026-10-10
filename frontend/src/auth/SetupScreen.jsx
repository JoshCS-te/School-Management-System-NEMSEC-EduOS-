/**
 * NEMSEC EduOS — First-Time Setup Screen
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useState } from 'react';
import { setupAdmin } from '../db/database';

export default function SetupScreen({ onComplete }) {
  const [form, setForm] = useState({ name: '', school: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const set = (f, v) => setForm(prev => ({ ...prev, [f]: v }));

  async function handleSubmit() {
    setError('');
    if (!form.name || !form.school || !form.email || !form.password) {
      setError('All fields are required.'); return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.'); return;
    }
    if (form.password !== form.confirm) {
      setError('Passwords do not match.'); return;
    }
    setLoading(true);
    try {
      await setupAdmin({ name: form.name, school: form.school, email: form.email, password: form.password });
      onComplete();
    } catch (e) {
      setError('Setup failed. Please try again.');
    }
    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        {/* Logo + Title */}
        <div className="flex flex-col items-center mb-8">
          <img src="/logo0.png" alt="NEMSEC" className="h-14 w-14 object-contain mb-4" />
          <h1 className="text-2xl font-bold text-gray-800">Welcome to NEMSEC EduOS</h1>
          <p className="text-sm text-gray-500 mt-1">Set up your administrator account to get started.</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-8">
          <p className="text-xs font-semibold text-[#2D6A4F] uppercase tracking-widest mb-6">Account Setup — First Time Only</p>

          <div className="flex flex-col gap-4">
            <div>
              <label className="text-xs font-medium text-gray-500 block mb-1">Your Full Name</label>
              <input
                className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="e.g. Joshua Adeyemi"
                value={form.name}
                onChange={e => set('name', e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 block mb-1">School Name</label>
              <input
                className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="e.g. Cornerstone Science Academy"
                value={form.school}
                onChange={e => set('school', e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 block mb-1">Email Address</label>
              <input
                type="email"
                className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="admin@school.com"
                value={form.email}
                onChange={e => set('email', e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 block mb-1">Password</label>
              <input
                type="password"
                className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="Minimum 6 characters"
                value={form.password}
                onChange={e => set('password', e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 block mb-1">Confirm Password</label>
              <input
                type="password"
                className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="Repeat your password"
                value={form.confirm}
                onChange={e => set('confirm', e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSubmit()}
              />
            </div>

            {error && (
              <div className="bg-red-50 border border-red-100 rounded-lg px-3 py-2 text-xs text-red-600">
                {error}
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={loading}
              className="w-full bg-[#2D6A4F] hover:bg-[#245A42] text-white rounded-lg py-2.5 text-sm font-semibold transition cursor-pointer disabled:opacity-50 mt-2"
            >
              {loading ? 'Setting up…' : 'Create Account & Continue'}
            </button>
          </div>
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          Copyright © NEMSEC. All Rights Reserved.
        </p>
      </div>
    </div>
  );
}
