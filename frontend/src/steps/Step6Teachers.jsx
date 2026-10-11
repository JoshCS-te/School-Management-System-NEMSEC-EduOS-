/**
 * NEMSEC EduOS — Step 6: Teacher Configuration v1.9.9.4
 * FIX 1: registered-classes-driven dropdown for class-per-subject
 * assignment, with All JSS / All SS bulk-select convenience options.
 * Class-specific teacher assignment: each subject a teacher teaches now
 * carries its OWN class list, instead of one shared class list for the
 * whole teacher. This is what lets two different teachers teach the same
 * subject in different classes independently (e.g. Umar→Chemistry→SS1,
 * Isaac→Chemistry→SS2/SS3) without one assignment implying the other.
 * Searchable dropdown shows registered Teacher users.
 * Selecting pre-fills all subjects (JSS + SS) as editable suggestions.
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useState, useEffect, useRef } from 'react';
import { useApp } from '../store/AppStore';
import { Card, Button, SectionTitle, Badge } from '../components/UI';
import { getAllUsers } from '../db/database';
import { isJuniorClass } from '../utils/classLevel';

const DAYS = ['Mon','Tue','Wed','Thu','Fri'];

/**
 * Searchable teacher dropdown.
 * Shows registered Teacher-role users first, then allows free text.
 */
function TeacherNameInput({ value, onChange, onSelectUser, registeredTeachers }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value || '');
  const ref = useRef();

  useEffect(() => { setQuery(value || ''); }, [value]);

  useEffect(() => {
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const filtered = registeredTeachers.filter(t =>
    t.name.toLowerCase().includes(query.toLowerCase())
  );

  function handleInput(e) {
    const val = e.target.value;
    setQuery(val);
    onChange(val);
    setOpen(val.length > 0 && filtered.length > 0);
  }

  function handleSelect(teacher) {
    setQuery(teacher.name);
    onChange(teacher.name);
    setOpen(false);
    if (onSelectUser) onSelectUser(teacher);
  }

  return (
    <div className="relative flex-1" ref={ref}>
      <input
        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 transition"
        placeholder="Type name or select registered teacher"
        value={query}
        onChange={handleInput}
        onFocus={() => query.length > 0 && filtered.length > 0 && setOpen(true)}
        autoComplete="off"
      />
      {open && filtered.length > 0 && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden">
          {filtered.map(teacher => (
            <button
              key={teacher.id}
              onClick={() => handleSelect(teacher)}
              className="w-full text-left px-3 py-2.5 hover:bg-green-50 transition cursor-pointer border-b border-gray-100 last:border-0"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-800">{teacher.name}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-green-100 text-green-700 font-medium">
                  Registered
                </span>
              </div>
              {teacher.subjectNames?.length > 0 && (
                <div className="text-xs text-gray-400 mt-0.5 truncate">
                  {teacher.subjectNames.slice(0, 4).join(', ')}
                </div>
              )}
            </button>
          ))}
          {query && !registeredTeachers.find(t => t.name.toLowerCase() === query.toLowerCase()) && (
            <div className="px-3 py-2 text-xs text-gray-400 border-t border-gray-100 bg-gray-50">
              Press Enter to add "{query}" as a new teacher
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TeacherCard({ teacher, jssSubjects, ssSubjects, registeredTeachers, registeredClasses, onChange, onDelete }) {
  const subKey = sub => `${sub.name}|${sub.level}`;

  const toggleSubject = sub => {
    const exists = teacher.subjects.some(ts => ts.name === sub.name && ts.level === sub.level);
    const updated = exists
      ? teacher.subjects.filter(ts => !(ts.name === sub.name && ts.level === sub.level))
      : [...teacher.subjects, { id: sub.id, name: sub.name, level: sub.level, classes: [] }];
    onChange({ ...teacher, subjects: updated, classes: unionClasses(updated) });
  };

  const isSelected = sub => teacher.subjects.some(ts => ts.name === sub.name && ts.level === sub.level);

  // teacher.classes is kept as the union of every subject's own class
  // list — this preserves the school-wide class registry (built from all
  // teachers' classes) and keeps older records' fallback matching intact,
  // without needing a separate manually-edited global list any more.
  const unionClasses = subjects => [...new Set(subjects.flatMap(s => s.classes || []))];

  const addClassesToSubject = (sub, classesToAdd) => {
    const updated = teacher.subjects.map(ts => {
      if (ts.name !== sub.name || ts.level !== sub.level) return ts;
      const merged = new Set([...(ts.classes || []), ...classesToAdd]);
      return { ...ts, classes: [...merged] };
    });
    onChange({ ...teacher, subjects: updated, classes: unionClasses(updated) });
  };

  const removeClassFromSubject = (sub, cls) => {
    const updated = teacher.subjects.map(ts =>
      (ts.name === sub.name && ts.level === sub.level)
        ? { ...ts, classes: (ts.classes || []).filter(c => c !== cls) }
        : ts
    );
    onChange({ ...teacher, subjects: updated, classes: unionClasses(updated) });
  };

  const toggleDay = day => {
    const days = teacher.unavailableDays.includes(day)
      ? teacher.unavailableDays.filter(d => d !== day)
      : [...teacher.unavailableDays, day];
    onChange({ ...teacher, unavailableDays: days });
  };

  /**
   * When a registered teacher user is selected:
   * Pre-fill their subjects from their user profile as suggestions.
   * Administrator can freely edit after.
   */
  function handleUserSelect(registeredUser) {
    const allSubjects = [...jssSubjects, ...ssSubjects];
    const suggested = [];

    // Match subjects from user profile to configured subjects
    (registeredUser.subjects || []).forEach(userSubject => {
      const subName = userSubject.name || userSubject;
      const subLevel = userSubject.level;

      // Find matching subject in configured list
      const matches = allSubjects.filter(s =>
        s.name.toLowerCase() === subName.toLowerCase() &&
        (!subLevel || s.level === subLevel)
      );

      matches.forEach(match => {
        if (!suggested.some(s => s.name === match.name && s.level === match.level)) {
          suggested.push({ id: match.id, name: match.name, level: match.level, classes: [] });
        }
      });
    });

    onChange({
      ...teacher,
      name: registeredUser.name,
      userId: registeredUser.id,
      subjects: suggested.length > 0 ? suggested : teacher.subjects,
    });
  }

  return (
    <Card className="p-4 mb-3">
      <div className="flex justify-between items-start mb-4">
        <TeacherNameInput
          value={teacher.name}
          onChange={name => onChange({ ...teacher, name })}
          onSelectUser={handleUserSelect}
          registeredTeachers={registeredTeachers}
        />
        <button onClick={onDelete} className="text-gray-300 hover:text-red-400 transition text-xl cursor-pointer ml-3 mt-1 flex-shrink-0">×</button>
      </div>

      {teacher.userId && (
        <div className="mb-3 px-2 py-1.5 bg-green-50 border border-green-100 rounded-lg text-xs text-green-700 flex items-center gap-1.5">
          <span>✓</span> Linked to registered user · subjects pre-filled from profile
        </div>
      )}

      <div className="flex flex-col gap-4">
        {/* JSS Subjects */}
        {jssSubjects.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-2">JSS Subjects</p>
            <div className="flex flex-wrap gap-2">
              {jssSubjects.map(sub => (
                <button key={`${sub.name}-JSS`} onClick={() => toggleSubject(sub)}
                  className={`text-xs px-2 py-1 rounded-md border transition cursor-pointer
                    ${isSelected(sub) ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]' : 'bg-white text-gray-400 border-gray-200 hover:border-green-300'}`}>
                  {sub.name} <span className="opacity-60 text-[10px]">JSS</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* SS Subjects */}
        {ssSubjects.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide mb-2">SS Subjects</p>
            <div className="flex flex-wrap gap-2">
              {ssSubjects.map(sub => (
                <button key={`${sub.name}-SS`} onClick={() => toggleSubject(sub)}
                  className={`text-xs px-2 py-1 rounded-md border transition cursor-pointer
                    ${isSelected(sub) ? 'bg-[#1B4F72] text-white border-[#1B4F72]' : 'bg-white text-gray-400 border-gray-200 hover:border-blue-300'}`}>
                  {sub.name}
                  {sub.stream && <span className="opacity-60 text-[10px] ml-1">{sub.stream}</span>}
                  {!sub.stream && <span className="opacity-60 text-[10px] ml-1">SS</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Classes per subject — this is what makes a teacher assignment
            class-specific: Chemistry for SS1 can be a completely different
            teacher from Chemistry for SS2/SS3, because each subject entry
            carries its own class list rather than one shared list for the
            whole teacher. */}
        {teacher.subjects.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Classes per Subject</p>
            <div className="flex flex-col gap-2">
              {teacher.subjects.map(sub => {
                // Only offer classes registered at the top of this screen,
                // filtered to the relevant level for this subject — a JSS
                // subject offers JS1/JS2/JS3 etc, an SS subject offers
                // SS1/SS2/SS3 etc.
                // v1.9.9.4: and only where the subject actually applies
                // (a subject limited to SS1 only offers SS1).
                const subDef = (sub.level === 'JSS' ? jssSubjects : ssSubjects).find(d => d.id === sub.id || d.name === sub.name);
                const subScope = subDef && Array.isArray(subDef.classes) ? subDef.classes : [];
                const relevantClasses = (registeredClasses || []).filter(c =>
                  (sub.level === 'JSS' ? isJuniorClass(c) : !isJuniorClass(c)) &&
                  (subScope.length === 0 || subScope.includes(c))
                );
                const allLabel = sub.level === 'JSS' ? 'All JSS' : 'All SS';
                return (
                  <div key={subKey(sub)} className="bg-gray-50 rounded-lg p-2">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium
                        ${sub.level === 'JSS' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                        {sub.name} ({sub.level})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 mb-1.5">
                      {(sub.classes || []).map(cls => (
                        <span key={cls} className="flex items-center gap-1 text-xs bg-blue-50 text-blue-700 border border-blue-100 px-2 py-1 rounded-md">
                          {cls}
                          <button onClick={() => removeClassFromSubject(sub, cls)} className="hover:text-red-500 cursor-pointer">×</button>
                        </span>
                      ))}
                      {(!sub.classes || sub.classes.length === 0) && (
                        <span className="text-[10px] text-gray-400 italic">No classes yet — pick one below</span>
                      )}
                    </div>
                    {relevantClasses.length === 0 ? (
                      <p className="text-[10px] text-gray-400 italic">
                        No {sub.level} classes registered yet — add them above under Registered Classes.
                      </p>
                    ) : (
                      <select
                        className="border border-gray-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-green-500"
                        value=""
                        onChange={e => {
                          const val = e.target.value;
                          if (!val) return;
                          if (val === '__ALL__') addClassesToSubject(sub, relevantClasses);
                          else addClassesToSubject(sub, [val]);
                        }}
                      >
                        <option value="">Select Class</option>
                        {relevantClasses.map(c => <option key={c} value={c}>{c}</option>)}
                        <option value="__ALL__">{allLabel}</option>
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Unavailable Days */}
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Unavailable Days</p>
          <div className="flex gap-2">
            {DAYS.map(day => (
              <button key={day} onClick={() => toggleDay(day)}
                className={`text-xs px-2 py-1 rounded-md border transition cursor-pointer
                  ${teacher.unavailableDays.includes(day)
                    ? 'bg-red-100 text-red-600 border-red-200'
                    : 'bg-white text-gray-400 border-gray-200 hover:border-gray-300'}`}>
                {day}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

export default function Step6Teachers({ onNext, onBack }) {
  const { state, update } = useApp();
  const { teachers, jssSubjects, ssSubjects, classes } = state;
  const [registeredTeachers, setRegisteredTeachers] = useState([]);
  const [classInput, setClassInput] = useState('');

  useEffect(() => {
    // Load registered teacher users for the dropdown
    getAllUsers()
      .then(users => {
        const teacherUsers = users
          .filter(u => u.role === 'teacher')
          .map(u => ({
            ...u,
            subjects: u.subjects ? (typeof u.subjects === 'string' ? JSON.parse(u.subjects) : u.subjects) : [],
            subjectNames: [],
          }));
        setRegisteredTeachers(teacherUsers);
      })
      .catch(() => setRegisteredTeachers([]));
  }, []);

  const setTeachers = t => update('teachers', t);
  const registeredClasses = classes || [];

  // Legacy fallback: classes that only exist because they were typed into
  // a teacher's assignment before this fix (free-text entry no longer
  // happens going forward, but older sessions may still only have this).
  // One-time reconciliation: if nothing has been explicitly registered
  // yet, seed the registry from whatever's already on existing teachers
  // so nothing already configured silently disappears from the dropdown.
  const legacyClasses = [...new Set(teachers.flatMap(t => [
    ...(t.classes || []),
    ...(t.subjects || []).flatMap(s => s.classes || []),
  ]))];
  useEffect(() => {
    if (registeredClasses.length === 0 && legacyClasses.length > 0) {
      update('classes', legacyClasses);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addRegisteredClass = () => {
    const cls = classInput.trim().toUpperCase();
    if (cls && !registeredClasses.includes(cls)) update('classes', [...registeredClasses, cls]);
    setClassInput('');
  };
  const removeRegisteredClass = cls => update('classes', registeredClasses.filter(c => c !== cls));

  const addTeacher = () => setTeachers([...teachers, {
    id: `tch-${Date.now()}`,
    name: '', subjects: [], classes: [], unavailableDays: [], userId: null,
  }]);

  return (
    <div>
      <SectionTitle sub="Select from registered teacher accounts or enter a new name. Subjects pre-fill from the teacher's profile and can be freely edited.">
        Teacher Configuration
      </SectionTitle>

      {registeredTeachers.length > 0 && (
        <div className="mb-4 flex items-center gap-2 p-3 bg-green-50 border border-green-100 rounded-xl text-xs text-green-700">
          <span>✓</span>
          <span><strong>{registeredTeachers.length}</strong> registered teacher{registeredTeachers.length !== 1 ? 's' : ''} available in dropdown — their subjects pre-fill automatically.</span>
        </div>
      )}

      {/* Registered Classes — the single source of truth for class
          selection throughout teacher assignment. Every class-per-subject
          dropdown below draws from this list instead of free text entry. */}
      <div className="mb-4 p-3 bg-gray-50 border border-gray-100 rounded-xl">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Registered Classes</p>
        <div className="flex flex-wrap gap-2 mb-2">
          {registeredClasses.map(cls => (
            <span key={cls} className="flex items-center gap-1">
              <Badge color={isJuniorClass(cls) ? 'green' : 'blue'}>{cls}</Badge>
              <button onClick={() => removeRegisteredClass(cls)} className="text-gray-300 hover:text-red-400 cursor-pointer text-sm leading-none">×</button>
            </span>
          ))}
          {registeredClasses.length === 0 && (
            <span className="text-xs text-gray-400 italic">No classes registered yet — add your school's classes below (e.g. JS1, SS1).</span>
          )}
        </div>
        <div className="flex gap-2">
          <input
            className="border border-gray-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-green-500 w-32"
            placeholder="e.g. JS1"
            value={classInput}
            onChange={e => setClassInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addRegisteredClass()}
          />
          <button onClick={addRegisteredClass}
            className="text-xs px-3 py-1.5 bg-blue-50 text-blue-600 border border-blue-100 rounded-lg hover:bg-blue-100 cursor-pointer">
            Add
          </button>
        </div>
      </div>

      <div className="max-w-2xl">
        {teachers.map((teacher, i) => (
          <TeacherCard
            key={teacher.id}
            teacher={teacher}
            jssSubjects={jssSubjects}
            ssSubjects={ssSubjects}
            registeredTeachers={registeredTeachers}
            registeredClasses={registeredClasses}
            onChange={updated => setTeachers(teachers.map((t, j) => j === i ? updated : t))}
            onDelete={() => setTeachers(teachers.filter((_, j) => j !== i))}
          />
        ))}
        <button onClick={addTeacher}
          className="w-full border-2 border-dashed border-gray-200 rounded-xl py-3 text-sm text-gray-400 hover:border-green-300 hover:text-green-600 transition cursor-pointer">
          + Add Teacher
        </button>
      </div>

      <div className="mt-6 flex gap-3">
        <Button variant="secondary" onClick={onBack}>← Back</Button>
        <Button
          onClick={() => {
            // Safety-net merge in case any per-subject class still isn't
            // in the registry (e.g. very old data) — harmless no-op once
            // everything goes through the dropdown.
            update('classes', [...new Set([...registeredClasses, ...legacyClasses])]);
            onNext();
          }}
          disabled={teachers.length === 0}
          className={teachers.length === 0 ? 'opacity-40 cursor-not-allowed' : ''}>
          Continue →
        </Button>
      </div>
    </div>
  );
}
