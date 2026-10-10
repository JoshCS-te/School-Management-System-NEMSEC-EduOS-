/**
 * NEMSEC EduOS — School Profile v1.9.5
 * School identity used on all printed/exported documents.
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useState, useEffect, useRef } from 'react';
import { getSchoolProfile, saveSchoolProfile } from '../db/database';

const FIELDS = [
  { key: 'schoolName', label: 'School Name', placeholder: 'e.g. Cornerstone Science Academy', required: true },
  { key: 'schoolMotto', label: 'School Motto', placeholder: 'e.g. Excellence in Learning' },
  { key: 'schoolAddress', label: 'Address', placeholder: 'e.g. 12 Education Road, Lagos' },
  { key: 'schoolPhone', label: 'Phone Number', placeholder: 'e.g. 08012345678' },
  { key: 'schoolEmail', label: 'Email Address', placeholder: 'e.g. info@school.edu.ng' },
  { key: 'schoolWebsite', label: 'Website', placeholder: 'e.g. www.school.edu.ng' },
];

export default function SchoolProfile() {
  const [profile, setProfile] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [logoPreview, setLogoPreview] = useState(null);
  const inputRef = useRef();

  useEffect(() => { loadProfile(); }, []);

  async function loadProfile() {
    setLoading(true);
    const data = await getSchoolProfile();
    setProfile(data || {});
    setLogoPreview(data?.schoolLogo || null);
    setLoading(false);
  }

  const set = (key, value) => setProfile(prev => ({ ...prev, [key]: value }));

  async function handleSave() {
    setSaving(true);
    setError('');
    try {
      await saveSchoolProfile({ ...profile, schoolLogo: logoPreview || '' });
      setSuccess('School profile saved.');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError('Failed to save. Please try again.');
    }
    setSaving(false);
  }

  async function handleLogoFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Please upload an image file.'); return; }
    if (file.size > 2 * 1024 * 1024) { setError('Image must be smaller than 2MB.'); return; }
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => resolve(e.target.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    setLogoPreview(base64);
    e.target.value = '';
  }

  if (loading) return <div className="text-xs text-gray-400 py-4">Loading…</div>;

  return (
    <div>
      <div className="mb-6">
        <h3 className="text-sm font-semibold text-gray-700">School Profile</h3>
        <p className="text-xs text-gray-400 mt-0.5">
          This information appears on all printed and exported documents — timetables, report sheets, registers.
        </p>
      </div>

      {error && <div className="bg-red-50 border border-red-100 rounded-lg px-3 py-2 text-xs text-red-600 mb-4">{error}</div>}
      {success && <div className="bg-green-50 border border-green-100 rounded-lg px-3 py-2 text-xs text-green-600 mb-4">{success}</div>}

      {/* Logo */}
      <div className="mb-6 pb-6 border-b border-gray-100">
        <label className="text-xs font-medium text-gray-500 block mb-3">School Logo</label>
        <div className="flex items-center gap-4">
          <div
            onClick={() => inputRef.current?.click()}
            className="w-24 h-24 rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 flex items-center justify-center overflow-hidden cursor-pointer hover:border-green-300 transition p-2">
            {logoPreview
              ? <img src={logoPreview} alt="School Logo" className="max-w-full max-h-full object-contain" />
              : <span className="text-3xl">🏫</span>
            }
          </div>
          <div>
            <button onClick={() => inputRef.current?.click()}
              className="text-xs px-3 py-1.5 border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50 cursor-pointer transition block mb-2">
              {logoPreview ? 'Replace Logo' : 'Upload Logo'}
            </button>
            {logoPreview && (
              <button onClick={() => setLogoPreview(null)}
                className="text-xs px-3 py-1.5 border border-red-100 text-red-400 rounded-lg hover:bg-red-50 cursor-pointer transition block">
                Remove Logo
              </button>
            )}
            <p className="text-[10px] text-gray-400 mt-2">PNG, JPG or SVG · Max 2MB</p>
          </div>
        </div>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoFile} />
      </div>

      {/* Profile fields */}
      <div className="grid grid-cols-1 gap-4 mb-6">
        {FIELDS.map(({ key, label, placeholder, required }) => (
          <div key={key}>
            <label className="text-xs font-medium text-gray-500 block mb-1">
              {label} {required && <span className="text-red-400">*</span>}
            </label>
            <input
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 transition"
              placeholder={placeholder}
              value={profile[key] || ''}
              onChange={e => set(key, e.target.value)}
            />
          </div>
        ))}
      </div>

      {/* Preview */}
      {(profile.schoolName || logoPreview) && (
        <div className="mb-6 p-4 bg-gray-50 rounded-xl border border-gray-200">
          <p className="text-[10px] text-gray-400 uppercase tracking-widest mb-3 font-semibold">Document Header Preview</p>
          <div className="bg-white rounded-lg border border-gray-200 p-4 text-center">
            {logoPreview && (
              <img src={logoPreview} alt="School Logo" className="h-14 w-auto object-contain mx-auto mb-2" />
            )}
            {profile.schoolName && (
              <p className="text-sm font-bold text-gray-800 uppercase tracking-wide">{profile.schoolName}</p>
            )}
            {profile.schoolMotto && (
              <p className="text-xs text-gray-500 italic mt-0.5">{profile.schoolMotto}</p>
            )}
            <div className="border-t border-gray-300 my-2" />
            <p className="text-xs font-semibold text-gray-700">Master Timetable</p>
            <div className="border-t border-gray-300 mt-2" />
          </div>
        </div>
      )}

      <button
        onClick={handleSave}
        disabled={saving || !profile.schoolName}
        className="px-6 py-2.5 bg-[#2D6A4F] hover:bg-[#245A42] text-white rounded-lg text-sm font-semibold transition cursor-pointer disabled:opacity-50">
        {saving ? 'Saving…' : 'Save School Profile'}
      </button>
    </div>
  );
}
