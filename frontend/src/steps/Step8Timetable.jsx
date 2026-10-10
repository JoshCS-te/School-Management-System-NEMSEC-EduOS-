/**
 * NEMSEC EduOS — Step 8: Timetable Generation & View v1.9.9.3
 * FIX 2: group-period subjects (e.g. Physics/Government sharing an
 * alt-group slot) now display together as "Physics / Government" in both
 * the class timetable and the teacher personal-view tab, instead of only
 * showing the lead subject.
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useState, useEffect, useRef } from 'react';
import { useApp } from '../store/AppStore';
import { generateBothTimetables } from '../engine/timetableEngine';
import { validateEdit } from '../engine/conflictEngine';
import { toDisplay } from '../engine/periodEngine';
import { Button, AlertBox, ConflictToast } from '../components/UI';
import { getSchoolLogo, getSchoolProfile } from '../db/database';
import { buildPrintPage } from '../utils/documentHeader';
import { useSchoolProfile } from '../hooks/useSchoolLogo';
import { isJuniorClass } from '../utils/classLevel';


const DAYS = ['Mon','Tue','Wed','Thu','Fri'];
const DAY_LABELS = { Mon:'Monday', Tue:'Tuesday', Wed:'Wednesday', Thu:'Thursday', Fri:'Friday' };

// Streams are fixed (Science/Arts/Commercial), so a plain fixed map is
// correct here — not tied to any admin-configurable list.
const STREAM_BADGE = {
  Science: 'bg-blue-100 text-blue-600',
  Arts: 'bg-purple-100 text-purple-600',
  Commercial: 'bg-amber-100 text-amber-600',
};

const CLASS_COLORS = [
  'bg-blue-50 border-blue-200 text-blue-900',
  'bg-teal-50 border-teal-200 text-teal-900',
  'bg-indigo-50 border-indigo-200 text-indigo-900',
  'bg-cyan-50 border-cyan-200 text-cyan-900',
  'bg-rose-50 border-rose-200 text-rose-900',
  'bg-violet-50 border-violet-200 text-violet-900',
];

export default function Step8Timetable({ onBack }) {
  const { state, update } = useApp();
  const { jssSubjects, ssSubjects, teachers, classes, periods, jssTimetable, ssTimetable, generationErrors, generationWarnings, session } = state;

  const jssClasses = classes.filter(isJuniorClass);
  const ssClasses = classes.filter(c => !isJuniorClass(c));

  const [tab, setTab] = useState(jssClasses.length ? 'JSS' : 'SS');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [conflict, setConflict] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [dragging, setDragging] = useState(null);
  const { profile: schoolProfile } = useSchoolProfile();
  const [dragOver, setDragOver] = useState(null);
  const gridRef = useRef(null);

  useEffect(() => { if (!jssTimetable && !ssTimetable) runGenerate(); }, []);

  function runGenerate() {
    setGenerating(true);
    update('generationErrors', []);
    update('generationWarnings', []);
    setTimeout(() => {
      const result = generateBothTimetables({ jssSubjects, ssSubjects, teachers, classes }, periods);
      update('jssTimetable', result.jssTimetable);
      update('ssTimetable', result.ssTimetable);
      update('generationErrors', result.errors || []);
      update('generationWarnings', result.warnings || []);
      setGenerating(false);
    }, 500);
  }

  const allSlots = periods['Mon'] || [];
  const activeTimetable = tab === 'JSS' ? jssTimetable : tab === 'SS' ? ssTimetable : null;
  const activeClasses = tab === 'JSS' ? jssClasses : ssClasses;
  const activeKey = tab === 'JSS' ? 'jssTimetable' : 'ssTimetable';

  function handleDragStart(e, day, periodId, cls) {
    setDragging({ day, periodId, cls });
    e.dataTransfer.effectAllowed = 'move';
  }

  function handleDrop(e, toDay, toPeriodId) {
    e.preventDefault();
    setDragOver(null);
    if (!dragging || !activeTimetable) return;
    const { day: fromDay, periodId: fromPeriodId, cls } = dragging;
    setDragging(null);
    if (fromDay === toDay && fromPeriodId === toPeriodId) return;

    const result = validateEdit({ timetable: activeTimetable, periods, teachers, move: { fromDay, fromPeriodId, toDay, toPeriodId, cls } });
    if (!result.valid) { setConflict(result); return; }

    const newTT = JSON.parse(JSON.stringify(activeTimetable));
    const moving = newTT[fromDay]?.[fromPeriodId]?.[cls];
    const target = newTT[toDay]?.[toPeriodId]?.[cls];
    if (!newTT[toDay][toPeriodId]) newTT[toDay][toPeriodId] = {};
    if (target) {
      if (!newTT[fromDay][fromPeriodId]) newTT[fromDay][fromPeriodId] = {};
      newTT[fromDay][fromPeriodId][cls] = target;
    } else {
      delete newTT[fromDay][fromPeriodId][cls];
    }
    newTT[toDay][toPeriodId][cls] = moving;
    update(activeKey, newTT);
  }

  async function exportPDF(documentTitle, filename) {
    if (!gridRef.current) {
      alert('No timetable grid found. Please generate the timetable first.');
      return;
    }

    const profile = await getSchoolProfile();
    const el = gridRef.current;
    const subtitle = [session.session?.academicSession, session.session?.term].filter(Boolean).join('  ·  ');
    const gridHTML = el.outerHTML;
    const styles = Array.from(document.styleSheets)
      .map(sheet => { try { return Array.from(sheet.cssRules).map(r => r.cssText).join('\n'); } catch { return ''; } })
      .join('\n');

    const printHTML = buildPrintPage(profile, documentTitle, subtitle, gridHTML, styles);

    const printWindow = window.open('', '_blank', 'width=1200,height=800');
    if (!printWindow) {
      alert('Pop-up blocked. Please allow pop-ups for this site and try again.');
      return;
    }
    printWindow.document.write(printHTML);
    printWindow.document.close();
  }

    function getTeacherSlots(teacher) {
    const result = {};
    DAYS.forEach(d => { result[d] = {}; });
    [['JSS', jssTimetable], ['SS', ssTimetable]].forEach(([lvl, tt]) => {
      if (!tt) return;
      DAYS.forEach(day => {
        Object.entries(tt[day] || {}).forEach(([periodId, slotData]) => {
          Object.entries(slotData).forEach(([key, lesson]) => {
            // Previously excluded any lesson flagged isCompanion, which
            // meant a companion teacher (e.g. teaching Government as part
            // of a shared group period) never saw their OWN lesson here at
            // all. isCompanion only describes the subject's role within
            // the group, not whose lesson it is.
            if (!lesson || lesson.teacherId !== teacher.id) return;

            const cls = lesson.forClass || key.split('__')[0];
            // Gather group siblings sharing this exact slot for the same
            // class (lead + companions), excluding conflict-suffixed
            // duplicates — those are a double-booking, a separate concept
            // from an intentional shared group.
            const groupSubjects = [...new Set(
              Object.entries(slotData)
                .filter(([k, l]) => l && l.forClass === cls && !k.includes('__CONFLICT__'))
                .map(([, l]) => l.subjectName)
            )];

            result[day][periodId] = {
              ...lesson, cls, level: lvl,
              groupLabel: groupSubjects.length > 1 ? groupSubjects.join(' / ') : lesson.subjectName,
            };
          });
        });
      });
    });
    return result;
  }

  if (generating) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-10 h-10 border-4 border-green-100 border-t-[#2D6A4F] rounded-full animate-spin" />
        <p className="text-sm text-gray-500 font-medium">Running AC-3 + Backtracking engine…</p>
        <p className="text-xs text-gray-400">Scheduling JSS and SS independently with shared teacher clash prevention</p>
      </div>
    );
  }

  function TimetableGrid({ timetable, classesToShow, teacherMode, teacher }) {
    const teacherSlots = teacherMode && teacher ? getTeacherSlots(teacher) : null;
    const displayClasses = !teacherMode && (selectedClass ? [selectedClass] : classesToShow);

    return (
      <div ref={gridRef} className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="text-xs border-collapse" style={{ minWidth: `${160 + allSlots.length * 105}px` }}>
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="text-left text-xs font-semibold text-gray-500 py-3 px-4 sticky left-0 bg-gray-50 z-10 w-28">Day</th>
              {allSlots.map(slot => (
                <th key={slot.id} className={`text-center text-[11px] py-3 px-1 min-w-[100px] border-l border-gray-100
                  ${slot.type === 'fixed' ? 'bg-amber-50 text-amber-600' : 'text-gray-500 font-medium'}`}>
                  <div className="font-semibold">{slot.type === 'fixed' ? slot.activityName : slot.label}</div>
                  <div className="text-[10px] font-normal opacity-60 mt-0.5">{toDisplay(slot.start)}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS.map((day, di) => (
              <tr key={day} className={`border-t border-gray-100 ${di % 2 === 1 ? 'bg-gray-50/30' : ''}`}>
                <td className="py-2 px-4 font-semibold text-gray-600 text-xs sticky left-0 bg-white z-10 border-r border-gray-100 whitespace-nowrap">
                  {DAY_LABELS[day]}
                </td>
                {allSlots.map((slot, slotIdx) => {
                  if (slot.type === 'fixed') {
                    return (
                      <td key={slot.id} className="px-1.5 py-1.5 border-l border-gray-100">
                        <div className="bg-amber-50 border border-amber-100 rounded-lg py-2 text-center text-[10px] text-amber-600 font-medium">
                          {slot.activityName}
                        </div>
                      </td>
                    );
                  }

                  const daySlots = periods[day] || [];
                  const daySlot = daySlots[slotIdx];
                  if (!daySlot) return <td key={slot.id} className="border-l border-gray-100" />;

                  // Teacher mode
                  if (teacherMode) {
                    const lesson = teacherSlots?.[day]?.[daySlot.id];
                    return (
                      <td key={slot.id} className="px-1.5 py-1.5 border-l border-gray-100 align-top">
                        <div className="min-h-[44px] flex items-center justify-center">
                          {lesson ? (
                            <div className={`w-full border rounded-lg px-2 py-1 ${lesson.level === 'JSS' ? 'bg-green-50 border-green-200' : 'bg-blue-50 border-blue-200'}`}>
                              <div className={`font-semibold text-[11px] truncate ${lesson.level === 'JSS' ? 'text-green-800' : 'text-blue-800'}`}>
                                {lesson.groupLabel || lesson.subjectName}
                              </div>
                              <div className={`text-[10px] ${lesson.level === 'JSS' ? 'text-green-600' : 'text-blue-600'}`}>
                                {lesson.cls} · {lesson.level}
                              </div>
                              {lesson.stream && (
                                <span className={`text-[9px] px-1 py-0.5 rounded font-medium ${STREAM_BADGE[lesson.stream] || ''}`}>
                                  {lesson.stream}
                                </span>
                              )}
                            </div>
                          ) : <div className="text-gray-200 text-[10px] text-center">—</div>}
                        </div>
                      </td>
                    );
                  }

                  // Normal timetable mode
                  const slotData = timetable?.[day]?.[daySlot.id] || {};
                  const isDragTarget = dragOver?.day === day && dragOver?.periodId === daySlot.id;

                  return (
                    <td key={slot.id}
                      className={`px-1.5 py-1.5 border-l border-gray-100 align-top transition-colors ${isDragTarget ? 'bg-green-50' : ''}`}
                      onDragOver={e => { e.preventDefault(); setDragOver({ day, periodId: daySlot.id }); }}
                      onDrop={e => handleDrop(e, day, daySlot.id)}
                      onDragLeave={() => setDragOver(null)}
                    >
                      <div className="flex flex-col gap-1 min-h-[44px]">
                        {displayClasses.map((cls, ci) => {
                          const lesson = slotData[cls];
                          // A genuine conflict (last-resort relaxation) is stored
                          // under a suffixed key rather than overwriting the
                          // original entry — surface both so nothing is hidden.
                          const conflictEntries = Object.entries(slotData)
                            .filter(([k]) => k.startsWith(`${cls}__CONFLICT__`));
                          // Group companions (alt-group subjects sharing this
                          // exact slot, e.g. Physics/Science + Government/Arts)
                          // are stored under their own keys too — gather them so
                          // the cell shows the whole group, not just the lead.
                          const companionEntries = Object.entries(slotData)
                            .filter(([k, l]) => l?.isCompanion && l?.forClass === cls);
                          if (!lesson && !conflictEntries.length) {
                            return selectedClass ? (
                              <div key={cls} className="border border-dashed border-gray-200 rounded-md h-10 flex items-center justify-center text-gray-300 text-[10px]">—</div>
                            ) : null;
                          }
                          const color = CLASS_COLORS[ci % CLASS_COLORS.length];
                          const groupMembers = lesson ? [lesson, ...companionEntries.map(([, l]) => l)] : [];
                          const isGroup = groupMembers.length > 1;
                          const combinedSubjects = groupMembers.map(l => l.subjectName).join(' / ');
                          const combinedTeachers = [...new Set(groupMembers.map(l => l.teacherName))].join(' / ');
                          return (
                            <div key={cls} className="flex flex-col gap-1">
                              {lesson && (
                                <div
                                  draggable
                                  onDragStart={e => handleDragStart(e, day, daySlot.id, cls)}
                                  className={`border rounded-lg px-2 py-1 cursor-grab active:cursor-grabbing select-none hover:opacity-80 transition-opacity ${lesson.isConflict ? 'bg-red-50 border-red-400 border-2' : color} ${lesson.isDouble ? 'border-l-[3px]' : ''}`}
                                >
                                  {lesson.isConflict && <div className="text-[9px] font-bold text-red-600 mb-0.5">🔴 CONFLICT</div>}
                                  <div className="font-semibold text-[11px] truncate">{isGroup ? combinedSubjects : lesson.subjectName}</div>
                                  <div className="text-[10px] opacity-70 truncate">{isGroup ? combinedTeachers : lesson.teacherName}</div>
                                  {!selectedClass && <div className="text-[10px] opacity-60 font-medium">{cls}</div>}
                                  {lesson.stream && !isGroup && (
                                    <span className={`text-[9px] px-1 py-0.5 rounded font-medium ${STREAM_BADGE[lesson.stream] || ''}`}>
                                      {lesson.stream}
                                    </span>
                                  )}
                                  {isGroup && (
                                    <div className="flex flex-wrap gap-1 mt-0.5">
                                      {groupMembers.map((l, gi) => l.stream && (
                                        <span key={gi} className={`text-[9px] px-1 py-0.5 rounded font-medium ${STREAM_BADGE[l.stream] || ''}`}>
                                          {l.stream}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                  {lesson.isDouble && <div className="text-[9px] opacity-40 mt-0.5">●● double</div>}
                                </div>
                              )}
                              {conflictEntries.map(([key, cLesson]) => (
                                <div key={key} className="border-2 border-red-400 bg-red-50 rounded-lg px-2 py-1">
                                  <div className="text-[9px] font-bold text-red-600 mb-0.5">🔴 CONFLICT — also scheduled here</div>
                                  <div className="font-semibold text-[11px] truncate">{cLesson.subjectName}</div>
                                  <div className="text-[10px] opacity-70 truncate">{cLesson.teacherName}</div>
                                </div>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div className="flex items-center gap-3">
          {schoolProfile?.schoolLogo && (
            <img src={schoolProfile.schoolLogo} alt="School" className="h-10 w-10 object-contain rounded-lg border border-gray-100" />
          )}
          <img src="/logo0.png" alt="NEMSEC" className="h-8 w-8 object-contain" />
          <div>
            <h2 className="text-lg font-semibold text-gray-800">
              {tab === 'JSS' ? 'JSS Timetable' : tab === 'SS' ? 'SS Timetable' : `${selectedTeacher?.name || 'Teacher'} — Combined View`}
            </h2>
            <p className="text-xs text-gray-400">{session.school} · {session.academicSession} · {session.term}</p>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="secondary" onClick={runGenerate}>↺ Regenerate</Button>
          {tab === 'JSS' && (
            <Button onClick={() => exportPDF('NEMSEC EduOS — JSS Timetable', `${session.school || 'NEMSEC'}_JSS_Timetable.pdf`)}>⬇ Export JSS PDF</Button>
          )}
          {tab === 'SS' && (
            <Button onClick={() => exportPDF('NEMSEC EduOS — SS Timetable', `${session.school || 'NEMSEC'}_SS_Timetable.pdf`)}>⬇ Export SS PDF</Button>
          )}
          {tab === 'TEACHER' && selectedTeacher && (
            <Button onClick={() => exportPDF(`${selectedTeacher.name} — Personal Timetable`, `${selectedTeacher.name.replace(/\s+/g,'_')}_Timetable.pdf`)}>⬇ Export Teacher PDF</Button>
          )}
          <Button variant="secondary" onClick={onBack}>← Back</Button>
        </div>
      </div>

      {/* Alerts */}
      {(generationErrors?.length > 0 || generationWarnings?.length > 0) && (
        <AlertBox
          errors={generationErrors}
          warnings={generationWarnings}
          onClose={() => { update('generationErrors', []); update('generationWarnings', []); }}
        />
      )}
      <ConflictToast conflict={conflict} onClose={() => setConflict(null)} />

      {/* Tabs */}
      <div className="flex gap-1 mb-4 bg-gray-100 rounded-xl p-1 w-fit">
        {jssClasses.length > 0 && (
          <button onClick={() => { setTab('JSS'); setSelectedClass(''); }}
            className={`px-4 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer
              ${tab === 'JSS' ? 'bg-white text-green-700 shadow-sm font-semibold' : 'text-gray-500 hover:text-gray-700'}`}>
            JSS Timetable
          </button>
        )}
        {ssClasses.length > 0 && (
          <button onClick={() => { setTab('SS'); setSelectedClass(''); }}
            className={`px-4 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer
              ${tab === 'SS' ? 'bg-white text-blue-700 shadow-sm font-semibold' : 'text-gray-500 hover:text-gray-700'}`}>
            SS Timetable
          </button>
        )}
        <button onClick={() => setTab('TEACHER')}
          className={`px-4 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer
            ${tab === 'TEACHER' ? 'bg-white text-gray-800 shadow-sm font-semibold' : 'text-gray-500 hover:text-gray-700'}`}>
          Teacher View
        </button>
      </div>

      {/* Class filter */}
      {(tab === 'JSS' || tab === 'SS') && (
        <div className="flex gap-2 mb-4 flex-wrap">
          <button onClick={() => setSelectedClass('')}
            className={`text-xs px-3 py-1.5 rounded-full border font-medium transition cursor-pointer
              ${!selectedClass ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]' : 'bg-white text-gray-500 border-gray-200 hover:border-green-300'}`}>
            All {tab} Classes
          </button>
          {activeClasses.map(cls => (
            <button key={cls} onClick={() => setSelectedClass(cls)}
              className={`text-xs px-3 py-1.5 rounded-full border font-medium transition cursor-pointer
                ${selectedClass === cls ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]' : 'bg-white text-gray-500 border-gray-200 hover:border-green-300'}`}>
              {cls}
            </button>
          ))}
        </div>
      )}

      {/* Teacher selector */}
      {tab === 'TEACHER' && (
        <div className="flex gap-2 mb-4 flex-wrap">
          {teachers.map(t => (
            <button key={t.id} onClick={() => setSelectedTeacher(t)}
              className={`text-xs px-3 py-1.5 rounded-full border font-medium transition cursor-pointer
                ${selectedTeacher?.id === t.id ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]' : 'bg-white text-gray-500 border-gray-200 hover:border-green-300'}`}>
              {t.name}
            </button>
          ))}
        </div>
      )}

      {/* Grids */}
      {tab === 'JSS' && jssTimetable && <TimetableGrid timetable={jssTimetable} classesToShow={jssClasses} />}
      {tab === 'SS' && ssTimetable && <TimetableGrid timetable={ssTimetable} classesToShow={ssClasses} />}
      {tab === 'TEACHER' && selectedTeacher && <TimetableGrid teacherMode teacher={selectedTeacher} />}
      {tab === 'TEACHER' && !selectedTeacher && (
        <div className="text-sm text-gray-400 py-16 text-center">Select a teacher above to view their combined JSS + SS schedule.</div>
      )}

      <p className="text-xs text-gray-400 mt-3 text-center">
        {tab !== 'TEACHER' ? 'Drag lessons to rearrange · All edits validated before applying · JSS and SS never mix' : 'Read-only combined view · Green = JSS · Blue = SS'}
      </p>
    </div>
  );
}
