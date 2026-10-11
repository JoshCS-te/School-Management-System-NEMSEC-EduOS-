/**
 * NEMSEC EduOS — Subject Configuration Step v1.9.9.4
 * Adds per-subject preferred periods: a soft preference (never a hard
 * requirement) that the generator tries first when placing a subject's
 * lessons, without ever leaving a period blank just because a preferred
 * slot wasn't available.
 * STREAMS (Science/Arts/Commercial) identify the academic category a
 * subject belongs to. Fixed, not admin-configurable — matches the
 * school's actual academic structure.
 * GROUPS (Group 1, Group 2, ...) are a separate, orthogonal concept: a
 * timetable-scheduling mechanism. Subjects in the same group run in the
 * same slot and inherit one shared period count / double policy from
 * the group's lead subject, regardless of which stream each member
 * belongs to (e.g. Physics/Science + Government/Arts + Accounting/
 * Commercial can all sit in "Group 1"). Groups are fully admin-
 * configurable: create, rename, delete, assign subjects.
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useState } from 'react';
import { useApp } from '../store/AppStore';
import { isJuniorClass } from '../utils/classLevel';
import { Card, Button, SectionTitle, Badge } from '../components/UI';
import { totalAvailablePeriods, getLessonPeriods } from '../engine/periodEngine';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

const JSS_DEFAULTS = [
  { name: 'Mathematics', weeklyPeriods: 5, doublePolicy: 'Prefer', stream: null, altGroup: null },
  { name: 'English Language', weeklyPeriods: 5, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Intermediate Science', weeklyPeriods: 4, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Basic Science', weeklyPeriods: 3, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'History', weeklyPeriods: 3, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Citizenship Education', weeklyPeriods: 3, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Physical and Health Education', weeklyPeriods: 3, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Digital Technology', weeklyPeriods: 3, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Business Studies', weeklyPeriods: 3, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Creative and Cultural Studies', weeklyPeriods: 2, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Livestock Farming', weeklyPeriods: 2, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Hausa', weeklyPeriods: 2, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Religious Studies', weeklyPeriods: 2, doublePolicy: 'Never', stream: null, altGroup: null },
];

const SS_DEFAULTS = [
  { name: 'Mathematics', weeklyPeriods: 6, doublePolicy: 'Prefer', stream: null, altGroup: null },
  { name: 'English Language', weeklyPeriods: 5, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Hausa', weeklyPeriods: 2, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Religious Studies', weeklyPeriods: 2, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Geography', weeklyPeriods: 3, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Livestock Farming', weeklyPeriods: 3, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Digital Technology', weeklyPeriods: 3, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Citizenship Education', weeklyPeriods: 3, doublePolicy: 'Never', stream: null, altGroup: null },
  { name: 'Physics', weeklyPeriods: 4, doublePolicy: 'Prefer', stream: 'Science', altGroup: 'Group 1' },
  { name: 'Government', weeklyPeriods: 4, doublePolicy: 'Prefer', stream: 'Arts', altGroup: 'Group 1' },
  { name: 'Accounting', weeklyPeriods: 4, doublePolicy: 'Never', stream: 'Commercial', altGroup: 'Group 1' },
  { name: 'Chemistry', weeklyPeriods: 4, doublePolicy: 'Prefer', stream: 'Science', altGroup: 'Group 2' },
  { name: 'Literature in English', weeklyPeriods: 4, doublePolicy: 'Never', stream: 'Arts', altGroup: 'Group 2' },
  { name: 'Biology', weeklyPeriods: 4, doublePolicy: 'Never', stream: 'Science', altGroup: null },
];

// STREAMS: fixed academic categories. Not admin-configurable — this is
// the school's actual stream structure and stays exactly as-is.
const STREAMS = ['Science', 'Arts', 'Commercial'];
const STREAM_COLORS = {
  Science: 'bg-blue-600 text-white border-blue-600',
  Arts: 'bg-purple-600 text-white border-purple-600',
  Commercial: 'bg-amber-500 text-white border-amber-500',
};

// GROUPS: color palette cycled by index — supports any number of
// admin-created timetable groups (Group 1, Group 2, Group 3, ...).
const TIMETABLE_GROUP_COLOR_PALETTE = [
  'bg-blue-600 text-white border-blue-600',
  'bg-purple-600 text-white border-purple-600',
  'bg-amber-500 text-white border-amber-500',
  'bg-rose-500 text-white border-rose-500',
  'bg-teal-600 text-white border-teal-600',
  'bg-indigo-600 text-white border-indigo-600',
  'bg-lime-600 text-white border-lime-600',
  'bg-cyan-600 text-white border-cyan-600',
];
function timetableGroupColor(groups, name) {
  const idx = groups.indexOf(name);
  return TIMETABLE_GROUP_COLOR_PALETTE[idx >= 0 ? idx % TIMETABLE_GROUP_COLOR_PALETTE.length : 0];
}

/**
 * Calculate effective period count.
 * Alt group companions use lead's period count.
 * Period total counts each alt group ONCE (from lead only).
 */
function calcEffectivePeriods(subjects) {
  const counted = new Set();
  let total = 0;
  subjects.forEach(sub => {
    if (sub.altGroup) {
      // Only count once per alt group (from the first/lead subject)
      if (!counted.has(sub.altGroup)) {
        counted.add(sub.altGroup);
        total += parseInt(sub.weeklyPeriods || 0);
      }
    } else {
      total += parseInt(sub.weeklyPeriods || 0);
    }
  });
  return total;
}

/**
 * Get lead subject for an alt group (first one in the list).
 */
function getGroupLead(subjects, altGroup) {
  return subjects.find(s => s.altGroup === altGroup);
}

/**
 * Check if a subject is a companion (not the lead) in its alt group.
 */
function isCompanion(subject, subjects) {
  if (!subject.altGroup) return false;
  const lead = getGroupLead(subjects, subject.altGroup);
  return lead && (lead.id || lead.name) !== (subject.id || subject.name);
}

function SubjectRow({ subject, allSubjects, onChange, onDelete, isJSS, timetableGroups, lessonPeriods, levelClasses }) {
  const s = (f, v) => onChange({ ...subject, [f]: v });
  const companion = !isJSS && isCompanion(subject, allSubjects);
  const lead = !isJSS && subject.altGroup ? getGroupLead(allSubjects, subject.altGroup) : null;
  const [showPeriodPicker, setShowPeriodPicker] = useState(false);

  // Companions display lead's values (read-only)
  const displayPeriods = companion && lead ? lead.weeklyPeriods : subject.weeklyPeriods;
  const displayPolicy = companion && lead ? lead.doublePolicy : subject.doublePolicy;
  const selClasses = Array.isArray(subject.classes) ? subject.classes : [];
  const toggleClass = cls => {
    const next = selClasses.includes(cls) ? selClasses.filter(c => c !== cls) : [...selClasses, cls];
    // Picking every class is the same as "All" — store it as empty so
    // classes added later are included automatically.
    s('classes', next.length === levelClasses.length ? [] : next);
  };
  const prefs = subject.preferredPeriods || [];
  const togglePref = slotId => {
    const next = prefs.includes(slotId) ? prefs.filter(p => p !== slotId) : [...prefs, slotId];
    s('preferredPeriods', next);
  };

  return (
    <>
    <tr className={`border-t border-gray-100 group ${companion ? 'bg-gray-50/50' : 'hover:bg-gray-50'}`}>
      {/* Subject name */}
      <td className="py-2 px-4">
        <div className="flex items-center gap-2">
          {companion && <span className="text-[10px] text-gray-400 font-medium">↳</span>}
          <input
            className="w-full text-sm border-0 bg-transparent focus:outline-none focus:bg-white focus:border focus:border-gray-200 rounded px-1"
            value={subject.name}
            onChange={e => s('name', e.target.value)}
            placeholder="Subject name"
          />
        </div>
      </td>

      {/* Stream (SS only) — fixed categories, not admin-configurable.
          Single-selection control: clicking any option switches directly
          to it in one atomic update, no need to deselect the current one
          first. */}
      {!isJSS && (
        <>
          <td className="py-2 pr-3">
            <div className="flex gap-1 flex-wrap">
              {/* Core — no restrictions, any subject can be core. A single
                  atomic update (not two separate field updates) so it can't
                  race with itself and leave a stale stream behind. */}
              <button
                onClick={() => onChange({ ...subject, stream: null, altGroup: null })}
                className={`text-[10px] px-2 py-0.5 rounded-full border cursor-pointer font-medium transition
                  ${!subject.stream ? 'bg-gray-700 text-white border-gray-700' : 'bg-white text-gray-400 border-gray-200 hover:border-gray-400'}`}>
                Core
              </button>
              {STREAMS.map(st => (
                <button key={st}
                  onClick={() => s('stream', st)}
                  className={`text-[10px] px-2 py-0.5 rounded-full border cursor-pointer font-medium transition
                    ${subject.stream === st ? STREAM_COLORS[st] : 'bg-white text-gray-400 border-gray-200 hover:border-gray-400'}`}>
                  {st}
                </button>
              ))}
            </div>
          </td>

          {/* Timetable Group — orthogonal to stream. Any subject can join
              any group regardless of WHICH stream it belongs to; members
              run in the same slot and share one period count / double
              policy. Gated on having a stream at all (not Core): Core
              means "the whole class together" — there's no parallel set
              of students for it to run alongside, and the engine's hard
              rule that Core can never share a slot would be silently
              bypassed otherwise. Only draws from the admin-managed group
              list (see TimetableGroupManager) — no more ad-hoc "+ New
              group" creating an unnamed id here. */}
          <td className="py-2 pr-3">
            {subject.stream ? (
              <select
                className="text-xs border border-gray-200 rounded px-2 py-1 bg-white focus:outline-none w-28"
                value={subject.altGroup || ''}
                onChange={e => s('altGroup', e.target.value || null)}
              >
                <option value="">No group</option>
                {timetableGroups.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
            ) : <span className="text-xs text-gray-300">—</span>}
          </td>
        </>
      )}

      {/* Periods per week */}
      <td className="py-2 pr-3">
        {levelClasses.length === 0 ? (
          <span className="text-[10px] text-gray-300 italic">No classes</span>
        ) : (
          <div className="flex gap-1 flex-wrap max-w-[150px]">
            <button onClick={() => s('classes', [])}
              className={`text-[10px] px-2 py-0.5 rounded-full border cursor-pointer font-medium transition
                ${selClasses.length === 0 ? 'bg-gray-700 text-white border-gray-700' : 'bg-white text-gray-400 border-gray-200 hover:border-gray-400'}`}>
              All
            </button>
            {levelClasses.map(c => (
              <button key={c} onClick={() => toggleClass(c)}
                className={`text-[10px] px-2 py-0.5 rounded-full border cursor-pointer font-medium transition
                  ${selClasses.includes(c) ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-400 border-gray-200 hover:border-gray-400'}`}>
                {c}
              </button>
            ))}
          </div>
        )}
      </td>

      <td className="py-2 pr-3">
        {companion ? (
          <div className="flex items-center gap-1">
            <span className="w-16 text-sm text-gray-400 px-2 py-1 bg-gray-100 rounded text-center">{displayPeriods}</span>
            <span className="text-[10px] text-gray-400">inherited</span>
          </div>
        ) : (
          <input type="number" min="1" max="10"
            className="w-16 text-sm border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-green-500"
            value={subject.weeklyPeriods}
            onChange={e => {
              const val = parseInt(e.target.value) || 1;
              // If this is a lead, update all companions in the same group
              if (subject.altGroup) {
                // Signal handled in parent via onChange
              }
              s('weeklyPeriods', val);
            }}
          />
        )}
      </td>

      {/* Double policy */}
      <td className="py-2 pr-3">
        {companion ? (
          <div className="flex items-center gap-1">
            <span className="text-xs text-gray-400 px-2 py-1 bg-gray-100 rounded">{displayPolicy}</span>
            <span className="text-[10px] text-gray-400">inherited</span>
          </div>
        ) : (
          <select className="text-sm border border-gray-200 rounded px-2 py-1 bg-white focus:outline-none focus:ring-1 focus:ring-green-500"
            value={subject.doublePolicy} onChange={e => s('doublePolicy', e.target.value)}>
            <option value="Never">Never</option>
            <option value="Prefer">Prefer</option>
            <option value="Require">Require</option>
          </select>
        )}
      </td>

      {/* Preferred periods — a soft preference, not a requirement. The
          generator tries these slots first for this subject but will
          never leave a period blank just because a preferred slot wasn't
          available; it falls through to normal placement instead.
          Companions inherit the lead's placement slot atomically, so this
          only applies to lead/standalone subjects. */}
      <td className="py-2 pr-3">
        {companion ? (
          <span className="text-[10px] text-gray-400">inherited</span>
        ) : (
          <button
            onClick={() => setShowPeriodPicker(v => !v)}
            className={`text-[10px] px-2 py-1 rounded-md border cursor-pointer font-medium transition
              ${prefs.length ? 'bg-teal-50 border-teal-300 text-teal-700' : 'bg-white border-gray-200 text-gray-400 hover:border-gray-400'}`}>
            📌 {prefs.length ? `${prefs.length} preferred` : 'Set preference'}
          </button>
        )}
      </td>

      <td className="py-2">
        <button onClick={onDelete} className="text-gray-200 hover:text-red-400 transition cursor-pointer opacity-0 group-hover:opacity-100 text-lg">×</button>
      </td>
    </tr>
    {showPeriodPicker && !companion && (
      <tr className="border-t border-gray-100 bg-gray-50/70">
        <td colSpan={isJSS ? 5 : 7} className="p-3">
          <div className="flex items-start justify-between mb-2">
            <p className="text-[11px] text-gray-500">
              Preferred periods for <strong>{subject.name || 'this subject'}</strong> — the generator tries these first, but will still fill the timetable completely even if none of them end up available.
            </p>
            {prefs.length > 0 && (
              <button onClick={() => s('preferredPeriods', [])} className="text-[10px] text-gray-400 hover:text-red-500 cursor-pointer whitespace-nowrap ml-3">Clear all</button>
            )}
          </div>
          <div className="grid grid-cols-5 gap-3">
            {DAYS.map(day => (
              <div key={day}>
                <p className="text-[10px] font-semibold text-gray-500 mb-1">{day}</p>
                <div className="flex flex-col gap-0.5">
                  {(lessonPeriods[day] || []).map(slot => (
                    <label key={slot.id} className="flex items-center gap-1 text-[11px] text-gray-600 cursor-pointer hover:bg-gray-100 rounded px-1">
                      <input type="checkbox" className="cursor-pointer" checked={prefs.includes(slot.id)} onChange={() => togglePref(slot.id)} />
                      {slot.label || slot.id}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </td>
      </tr>
    )}
    </>
  );
}

/**
 * Add / rename / delete timetable groups (Group 1, Group 2, Group 3, ...).
 * This is the "which subjects run simultaneously and share a period
 * count" mechanism — completely separate from streams. A group can
 * contain subjects from any mix of streams.
 * Renaming cascades to every subject tagged with the old group name.
 * Deleting cascades to un-tag (set altGroup to none) any subject using
 * that group, so nothing is left silently pointing at a group that no
 * longer exists. Stream is never touched by any of this.
 */
function TimetableGroupManager({ groups, setGroups, subjects, setSubjects }) {
  const addGroup = name => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (groups.some(g => g.toLowerCase() === trimmed.toLowerCase())) return; // no duplicates
    setGroups([...groups, trimmed]);
  };

  const renameGroup = (oldName, newName) => {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) return;
    if (groups.some(g => g.toLowerCase() === trimmed.toLowerCase() && g !== oldName)) return;
    setGroups(groups.map(g => (g === oldName ? trimmed : g)));
    setSubjects(subjects.map(s => (s.altGroup === oldName ? { ...s, altGroup: trimmed } : s)));
  };

  const deleteGroup = name => {
    setGroups(groups.filter(g => g !== name));
    // Un-tag affected subjects (they keep their stream — only the
    // timetable-grouping is removed) rather than leaving them pointed
    // at a group that no longer exists.
    setSubjects(subjects.map(s =>
      s.altGroup === name ? { ...s, altGroup: null } : s
    ));
  };

  return (
    <div className="bg-gray-50 border border-gray-100 rounded-xl p-3 mb-4 max-w-3xl">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Timetable Groups</p>
      <div className="flex flex-wrap gap-2 items-center">
        {groups.map(g => {
          const members = subjects.filter(s => s.altGroup === g);
          return (
            <span key={g} className={`flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border ${timetableGroupColor(groups, g)}`}
              title={members.length ? `Members: ${members.map(m => m.name || '?').join(', ')}` : 'No subjects assigned yet'}>
              <input
                className="bg-transparent border-0 focus:outline-none w-auto text-inherit placeholder-white/70"
                style={{ width: `${Math.max(g.length, 3)}ch` }}
                value={g}
                onChange={e => renameGroup(g, e.target.value)}
              />
              {members.length > 0 && <span className="text-[10px] text-white/80">({members.length})</span>}
              <button
                onClick={() => deleteGroup(g)}
                title={`Delete ${g}`}
                className="text-white/80 hover:text-white cursor-pointer leading-none">
                ×
              </button>
            </span>
          );
        })}
        <button
          onClick={() => {
            let n = 1;
            while (groups.includes(`Group ${n}`)) n++;
            addGroup(`Group ${n}`);
          }}
          className="text-xs px-2.5 py-1 rounded-full border border-dashed border-gray-300 text-gray-500 hover:border-gray-400 hover:text-gray-700 cursor-pointer">
          + Add group
        </button>
      </div>
      <p className="text-[11px] text-gray-400 mt-2">
        Subjects that should run at the same time and share a period count go in the same group — regardless of stream (e.g. Group 1: Physics/Science + Government/Arts + Accounting/Commercial). Assign a subject to a group from its row below. Edit a name here to rename it everywhere; deleting a group un-assigns its subjects (their stream is unaffected).
      </p>
    </div>
  );
}

export default function SubjectConfigStep({ level, stateKey, onNext, onBack }) {
  const { state, update } = useApp();
  const subjects = state[stateKey];
  const { periods } = state;
  const lessonPeriods = getLessonPeriods(periods);
  const isJSS = level === 'JSS';
  const defaults = isJSS ? JSS_DEFAULTS : SS_DEFAULTS;
  const timetableGroups = state.ssTimetableGroups || [];
  // Registered classes for THIS level, offered in each subject's Classes picker.
  const levelClasses = (state.classes || []).filter(c => isJuniorClass(c) === isJSS);
  const setTimetableGroups = next => update('ssTimetableGroups', next);

  const setSubjects = subs => {
    // When a lead subject changes weeklyPeriods or doublePolicy,
    // sync those values to all companions in the same alt group
    const synced = subs.map(sub => {
      if (!sub.altGroup) return sub;
      const lead = subs.find(s =>
        s.altGroup === sub.altGroup &&
        subs.indexOf(s) < subs.indexOf(sub)
      );
      if (!lead) return sub; // this is the lead
      return {
        ...sub,
        weeklyPeriods: lead.weeklyPeriods,
        doublePolicy: lead.doublePolicy,
      };
    });
    update(stateKey, synced);
  };

  const addSubject = () => setSubjects([...subjects, {
    id: `sub-${level.toLowerCase()}-${Date.now()}`,
    name: '', level, weeklyPeriods: 3, doublePolicy: 'Never', stream: null, altGroup: null, preferredPeriods: [],
  }]);

  const loadDefaults = () => {
    update(stateKey, defaults.map((s, i) => ({
      ...s, id: `sub-${level.toLowerCase()}-def-${i}`, level,
    })));
    // Keep the managed group list in sync with any groups the defaults use.
    if (!isJSS) {
      const defaultGroups = [...new Set(defaults.filter(s => s.altGroup).map(s => s.altGroup))];
      setTimetableGroups([...new Set([...timetableGroups, ...defaultGroups])]);
    }
  };

  // Count periods correctly — alt groups counted once
  const totalRequired = calcEffectivePeriods(subjects);
  const totalAvailable = totalAvailablePeriods(periods);
  const isValid = totalRequired <= totalAvailable;

  const activeGroups = !isJSS && [...new Set(subjects.filter(s => s.altGroup).map(s => s.altGroup))];

  return (
    <div>
      <div className="flex items-center gap-2 mb-1">
        <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${isJSS ? 'bg-green-50 text-green-700' : 'bg-blue-50 text-blue-700'}`}>{level}</span>
        <span className="text-xs text-gray-400">{isJSS ? 'Independent from SS' : 'Stream = academic category · Group = subjects that run simultaneously and share a period count'}</span>
      </div>

      <SectionTitle sub={isJSS
        ? 'Configure JSS subjects. All subjects apply to all JSS students.'
        : 'Tag each subject as Core (all students) or a stream (Science/Arts/Commercial). Separately, assign subjects that should run at the same time to a Timetable Group — they share one slot and one period count, regardless of stream.'}>
        {level} Subject Configuration
      </SectionTitle>

      <div className="flex gap-3 mb-4 flex-wrap items-center">
        <Badge color={isValid ? 'green' : 'red'}>
          {totalRequired} / {totalAvailable} effective periods used
        </Badge>
        {!isValid && <Badge color="red">Too many periods — reduce before continuing</Badge>}
        {!isJSS && activeGroups && activeGroups.map(g => {
          const lead = getGroupLead(subjects, g);
          const members = subjects.filter(s => s.altGroup === g);
          return (
            <Badge key={g} color="blue">
              {g}: {members.map(m => m.name || '?').join(' / ')} · {lead?.weeklyPeriods || '?'} periods
            </Badge>
          );
        })}
      </div>

      {!isJSS && (
        <TimetableGroupManager groups={timetableGroups} setGroups={setTimetableGroups} subjects={subjects} setSubjects={setSubjects} />
      )}

      {!isJSS && (
        <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 mb-4 text-xs text-blue-700 max-w-3xl">
          <strong>Stream:</strong> the subject's academic category (Science/Arts/Commercial) or Core (all students, regardless of stream).
          <br /><strong>Timetable Group:</strong> a separate concept — subjects that should run at the same time and share one period count, e.g. Group 1: Physics (Science) + Government (Arts) + Accounting (Commercial). Manage groups above; assign a subject to one from its row below.
        </div>
      )}

      {subjects.length === 0 && (
        <button onClick={loadDefaults} className="text-sm text-[#2D6A4F] underline underline-offset-2 hover:text-green-700 cursor-pointer mb-4 block">
          Load recommended {level} subjects
        </button>
      )}

      <Card className="overflow-hidden max-w-4xl">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              <th className="text-left text-xs font-medium text-gray-400 uppercase tracking-wide py-3 px-4">Subject</th>
              {!isJSS && <th className="text-left text-xs font-medium text-gray-400 uppercase tracking-wide py-3">Stream</th>}
              {!isJSS && <th className="text-left text-xs font-medium text-gray-400 uppercase tracking-wide py-3">Timetable Group</th>}
              <th className="text-left text-xs font-medium text-gray-400 uppercase tracking-wide py-3">Classes</th>
              <th className="text-left text-xs font-medium text-gray-400 uppercase tracking-wide py-3">Periods/wk</th>
              <th className="text-left text-xs font-medium text-gray-400 uppercase tracking-wide py-3">Double Policy</th>
              <th className="text-left text-xs font-medium text-gray-400 uppercase tracking-wide py-3">Preferred Periods</th>
              <th className="py-3 w-8" />
            </tr>
          </thead>
          <tbody>
            {subjects.map((sub, i) => (
              <SubjectRow key={sub.id || i} subject={sub} allSubjects={subjects} isJSS={isJSS} timetableGroups={timetableGroups} lessonPeriods={lessonPeriods} levelClasses={levelClasses}
                onChange={updated => {
                  const newSubs = subjects.map((s, j) => j === i ? updated : s);
                  setSubjects(newSubs);
                }}
                onDelete={() => setSubjects(subjects.filter((_, j) => j !== i))}
              />
            ))}
          </tbody>
        </table>
        <div className="p-4 border-t border-gray-100">
          <button onClick={addSubject} className="text-sm text-[#2D6A4F] hover:text-green-700 font-medium cursor-pointer">
            + Add {level} Subject
          </button>
        </div>
      </Card>

      <div className="mt-6 flex gap-3">
        <Button variant="secondary" onClick={onBack}>← Back</Button>
        <Button onClick={onNext} disabled={subjects.length === 0 || !isValid}
          className={(subjects.length === 0 || !isValid) ? 'opacity-40 cursor-not-allowed' : ''}>
          Continue →
        </Button>
      </div>
    </div>
  );
}
