/**
 * NEMSEC EduOS — Teacher Autocomplete Input v1.9.4
 * Suggests teachers from both user accounts and timetable sessions.
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useState, useEffect, useRef } from 'react';
import { getTeacherPool } from '../db/database';

export default function TeacherAutocomplete({ value, onChange, onSelect, placeholder = 'Teacher name' }) {
  const [pool, setPool] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const ref = useRef();

  useEffect(() => {
    getTeacherPool().then(setPool).catch(() => setPool([]));
  }, []);

  useEffect(() => {
    const handler = e => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  function handleInput(e) {
    const val = e.target.value;
    onChange(val);
    if (val.trim().length < 1) { setSuggestions([]); setOpen(false); return; }
    const matches = pool.filter(t =>
      t.name.toLowerCase().includes(val.toLowerCase())
    ).slice(0, 6);
    setSuggestions(matches);
    setOpen(matches.length > 0);
  }

  function handleSelect(teacher) {
    onChange(teacher.name);
    setSuggestions([]);
    setOpen(false);
    if (onSelect) onSelect(teacher);
  }

  const sourceLabel = {
    user: { text: 'Registered user', color: 'text-green-600 bg-green-50' },
    timetable: { text: 'From timetable', color: 'text-blue-600 bg-blue-50' },
    both: { text: 'User + timetable', color: 'text-purple-600 bg-purple-50' },
  };

  return (
    <div className="relative" ref={ref}>
      <input
        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 transition"
        placeholder={placeholder}
        value={value}
        onChange={handleInput}
        onFocus={() => value && suggestions.length > 0 && setOpen(true)}
        autoComplete="off"
      />
      {open && suggestions.length > 0 && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden">
          {suggestions.map((teacher, i) => {
            const src = sourceLabel[teacher.source] || sourceLabel.timetable;
            return (
              <button
                key={i}
                onClick={() => handleSelect(teacher)}
                className="w-full text-left px-3 py-2.5 hover:bg-gray-50 transition cursor-pointer border-b border-gray-100 last:border-0"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-800">{teacher.name}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${src.color}`}>
                    {src.text}
                  </span>
                </div>
                {(teacher.subjects.length > 0 || teacher.classes.length > 0) && (
                  <div className="text-xs text-gray-400 mt-0.5 truncate">
                    {teacher.subjects.slice(0, 3).join(', ')}
                    {teacher.classes.length > 0 && ` · ${teacher.classes.slice(0, 3).join(', ')}`}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
