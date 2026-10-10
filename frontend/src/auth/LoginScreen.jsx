/**
 * NEMSEC EduOS — Login Screen v1.9.2
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useState, useEffect } from 'react';
import { isSetupComplete, setupAdmin, verifyLogin } from '../db/database';

export default function LoginScreen({ onLogin }) {
  const [tab, setTab] = useState('signin');
  const [accountExists, setAccountExists] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [setup, setSetup] = useState({ name: '', school: '', email: '', password: '', confirm: '' });

  useEffect(() => {
    isSetupComplete().then(exists => {
      setAccountExists(exists);
      if (!exists) setTab('create');
    });
  }, []);

  async function handleSignIn() {
    setError('');
    if (!email || !password) { setError('Please enter your email and password.'); return; }
    setLoading(true);
    const result = await verifyLogin(email, password);
    if (result.success) {
      onLogin(result.admin);
    } else {
      setError(result.reason);
    }
    setLoading(false);
  }

  async function handleCreate() {
    setError('');
    const { name, school, email, password, confirm } = setup;
    if (!name || !school || !email || !password) { setError('All fields are required.'); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return; }
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    setLoading(true);
    try {
      await setupAdmin({ name, school, email, password });
      const result = await verifyLogin(email, password);
      if (result.success) onLogin(result.admin);
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }

  const setS = (f, v) => setSetup(prev => ({ ...prev, [f]: v }));

  return (
    <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <img src="/logo0.png" alt="NEMSEC" className="h-14 w-14 object-contain mb-4" />
          <h1 className="text-2xl font-bold text-gray-800">NEMSEC EduOS</h1>
          <p className="text-sm text-gray-500 mt-1">School Timetable Management</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="flex border-b border-gray-100">
            <button onClick={() => { setTab('signin'); setError(''); }}
              className={`flex-1 py-3 text-sm font-medium transition cursor-pointer
                ${tab === 'signin' ? 'text-[#2D6A4F] border-b-2 border-[#2D6A4F] bg-green-50/50' : 'text-gray-400 hover:text-gray-600'}`}>
              Sign In
            </button>
            <button
              onClick={() => {
                if (accountExists) { setError('An account already exists. Only one master account is allowed.'); setTab('signin'); return; }
                setTab('create'); setError('');
              }}
              className={`flex-1 py-3 text-sm font-medium transition cursor-pointer
                ${tab === 'create' ? 'text-[#2D6A4F] border-b-2 border-[#2D6A4F] bg-green-50/50' : 'text-gray-400 hover:text-gray-600'}
                ${accountExists ? 'opacity-40' : ''}`}>
              Create Account
            </button>
          </div>

          <div className="p-6">
            {error && (
              <div className="bg-red-50 border border-red-100 rounded-lg px-3 py-2 text-xs text-red-600 mb-4">{error}</div>
            )}

            {tab === 'signin' && (
              <div className="flex flex-col gap-4">
                <div>
                  <label className="text-xs font-medium text-gray-500 block mb-1">Email Address</label>
                  <input type="email"
                    className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                    placeholder="admin@school.com"
                    value={email} onChange={e => setEmail(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleSignIn()} />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-500 block mb-1">Password</label>
                  <input type="password"
                    className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                    placeholder="Your password"
                    value={password} onChange={e => setPassword(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleSignIn()} />
                </div>
                <button onClick={handleSignIn} disabled={loading}
                  className="w-full bg-[#2D6A4F] hover:bg-[#245A42] text-white rounded-lg py-2.5 text-sm font-semibold transition cursor-pointer disabled:opacity-50 mt-1">
                  {loading ? 'Signing in…' : 'Sign In'}
                </button>
              </div>
            )}

            {tab === 'create' && !accountExists && (
              <div className="flex flex-col gap-4">
                <div className="bg-green-50 border border-green-100 rounded-lg px-3 py-2 text-xs text-green-700">
                  This creates the master administrator account. Only one account can be created.
                </div>
                {[
                  { label: 'Your Full Name', field: 'name', type: 'text', placeholder: 'e.g. Joshua Adeyemi' },
                  { label: 'School Name', field: 'school', type: 'text', placeholder: 'e.g. Cornerstone Science Academy' },
                  { label: 'Email Address', field: 'email', type: 'email', placeholder: 'admin@school.com' },
                  { label: 'Password', field: 'password', type: 'password', placeholder: 'Minimum 6 characters' },
                  { label: 'Confirm Password', field: 'confirm', type: 'password', placeholder: 'Repeat your password' },
                ].map(({ label, field, type, placeholder }) => (
                  <div key={field}>
                    <label className="text-xs font-medium text-gray-500 block mb-1">{label}</label>
                    <input type={type}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                      placeholder={placeholder}
                      value={setup[field]}
                      onChange={e => setS(field, e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && field === 'confirm' && handleCreate()} />
                  </div>
                ))}
                <button onClick={handleCreate} disabled={loading}
                  className="w-full bg-[#2D6A4F] hover:bg-[#245A42] text-white rounded-lg py-2.5 text-sm font-semibold transition cursor-pointer disabled:opacity-50 mt-1">
                  {loading ? 'Creating account…' : 'Create Account & Sign In'}
                </button>
              </div>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">Copyright © NEMSEC. All Rights Reserved.</p>
      </div>
    </div>
  );
}
