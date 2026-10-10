/**
 * NEMSEC EduOS — School Logo Upload v1.9.4
 * Admin can upload school logo shown on timetables and exports.
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useState, useEffect, useRef } from 'react';
import { getSchoolLogo, saveSchoolLogo, deleteSchoolLogo } from '../db/database';

export default function SchoolLogoUpload() {
  const [logo, setLogo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const inputRef = useRef();

  useEffect(() => { loadLogo(); }, []);

  async function loadLogo() {
    setLoading(true);
    const data = await getSchoolLogo();
    setLogo(data || null);
    setLoading(false);
  }

  async function handleFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    setError('');

    // Validate file type
    if (!file.type.startsWith('image/')) {
      setError('Please upload an image file (PNG, JPG, SVG).');
      return;
    }

    // Validate file size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      setError('Image must be smaller than 2MB.');
      return;
    }

    setSaving(true);
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = e => resolve(e.target.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      await saveSchoolLogo(base64);
      setLogo(base64);
      setSuccess('Logo saved successfully.');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError('Failed to save logo. Please try again.');
    }
    setSaving(false);
    e.target.value = '';
  }

  async function handleDelete() {
    setSaving(true);
    await deleteSchoolLogo();
    setLogo(null);
    setSaving(false);
    setSuccess('Logo removed.');
    setTimeout(() => setSuccess(''), 3000);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-gray-700">School Logo</h3>
          <p className="text-xs text-gray-400 mt-0.5">
            Appears on timetable headers and all PDF exports alongside the NEMSEC logo.
          </p>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-100 rounded-lg px-3 py-2 text-xs text-red-600 mb-3">{error}</div>
      )}
      {success && (
        <div className="bg-green-50 border border-green-100 rounded-lg px-3 py-2 text-xs text-green-600 mb-3">{success}</div>
      )}

      {loading ? (
        <div className="text-xs text-gray-400 py-4">Loading…</div>
      ) : logo ? (
        <div className="flex items-center gap-4">
          <div className="w-24 h-24 rounded-xl border border-gray-200 bg-gray-50 flex items-center justify-center overflow-hidden p-2">
            <img src={logo} alt="School logo" className="max-w-full max-h-full object-contain" />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-xs text-gray-500">Logo uploaded and active.</p>
            <div className="flex gap-2">
              <button
                onClick={() => inputRef.current?.click()}
                disabled={saving}
                className="text-xs px-3 py-1.5 border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50 cursor-pointer transition disabled:opacity-50">
                Replace
              </button>
              <button
                onClick={handleDelete}
                disabled={saving}
                className="text-xs px-3 py-1.5 border border-red-100 text-red-400 rounded-lg hover:bg-red-50 cursor-pointer transition disabled:opacity-50">
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          onClick={() => inputRef.current?.click()}
          className="border-2 border-dashed border-gray-200 rounded-xl p-8 text-center cursor-pointer hover:border-green-300 transition">
          <div className="text-3xl mb-2">🏫</div>
          <p className="text-sm font-medium text-gray-500">Click to upload school logo</p>
          <p className="text-xs text-gray-400 mt-1">PNG, JPG or SVG · Max 2MB</p>
          {saving && <p className="text-xs text-green-600 mt-2">Uploading…</p>}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFile}
      />
    </div>
  );
}
