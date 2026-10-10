/**
 * NEMSEC EduOS — Teacher Personal Timetable v1.9.9.3
 * FIX 2: shows the group-combined subject label (e.g. "Physics /
 * Government") when this teacher's lesson is part of a shared group
 * period, sourced from the backend's /api/my-timetable groupLabel field.
 * Shows the logged-in teacher's combined JSS + SS schedule in one view.
 * Read-only. Copyright © NEMSEC. All Rights Reserved.
 */
import { useState, useEffect, useRef } from 'react';
import { getMyTimetable, getSchoolProfile } from '../db/database';
import { buildPrintPage } from '../utils/documentHeader';
import { toDisplay } from '../engine/periodEngine';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const DAY_LABELS = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday' };

export default function TeacherTimetable({ teacher, onLogout }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const gridRef = useRef();

  useEffect(() => { loadTimetable(); }, []);

  async function loadTimetable() {
    setLoading(true);
    try {
      const result = await getMyTimetable();
      setData(result);
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }

  async function handlePrint() {
    if (!gridRef.current) return;
    const profile = await getSchoolProfile();
    const gridHTML = gridRef.current.outerHTML;
    const styles = Array.from(document.styleSheets)
      .map(sheet => { try { return Array.from(sheet.cssRules).map(r => r.cssText).join('\n'); } catch { return ''; } })
      .join('\n');

    const printHTML = buildPrintPage(
      profile,
      teacher.name + ' — Personal Timetable',
      data?.sessionName || '',
      gridHTML,
      styles
    );

    const w = window.open('', '_blank', 'width=1200,height=800');
    if (!w) { alert('Pop-up blocked. Please allow pop-ups and try again.'); return; }
    w.document.write(printHTML);
    w.document.close();
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-4 border-green-100 border-t-[#2D6A4F] rounded-full animate-spin" />
          <p className="text-sm text-gray-500">Loading your timetable…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center px-4">
        <div className="text-center">
          <p className="text-red-500 font-medium mb-2">Could not load timetable</p>
          <p className="text-sm text-gray-400 mb-4">{error}</p>
          <button onClick={loadTimetable} className="text-sm px-4 py-2 bg-[#2D6A4F] text-white rounded-lg cursor-pointer">Try Again</button>
        </div>
      </div>
    );
  }

  const { slots = [], periods = {}, sessionName } = data || {};

  // Build lookup: day -> periodId -> lesson
  const lookup = {};
  DAYS.forEach(d => { lookup[d] = {}; });
  slots.forEach(slot => {
    if (!lookup[slot.day]) lookup[slot.day] = {};
    lookup[slot.day][slot.periodId] = slot;
  });

  const allSlots = periods['Mon'] || [];

  return (
    <div className="min-h-screen bg-[#F8FAF9]">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="/logo0.png" alt="NEMSEC" className="h-8 w-8 object-contain" />
          <div>
            <div className="text-sm font-semibold text-gray-800">NEMSEC EduOS</div>
            <div className="text-xs text-gray-400">{teacher.school}</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-[#2D6A4F] flex items-center justify-center text-white text-xs font-bold">
              {teacher.name?.charAt(0)?.toUpperCase()}
            </div>
            <span className="text-xs text-gray-500">
              <strong className="text-gray-700">{teacher.name}</strong>
            </span>
          </div>
          <button onClick={onLogout}
            className="text-xs px-3 py-1.5 border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50 cursor-pointer transition">
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-bold text-gray-800">My Timetable</h2>
            {sessionName && <p className="text-sm text-gray-400 mt-1">{sessionName}</p>}
          </div>
          <div className="flex gap-2">
            <button onClick={loadTimetable}
              className="text-xs px-3 py-2 border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50 cursor-pointer transition">
              ↺ Refresh
            </button>
            <button onClick={handlePrint}
              className="text-xs px-4 py-2 bg-[#2D6A4F] text-white rounded-lg font-medium cursor-pointer hover:bg-[#245A42] transition">
              ⬇ Print / Export PDF
            </button>
          </div>
        </div>

        {slots.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-2xl border border-gray-200">
            <div className="text-4xl mb-3">📅</div>
            <p className="text-gray-500 font-medium">No timetable yet</p>
            <p className="text-gray-400 text-sm mt-1">The administrator has not generated a timetable yet. Check back later.</p>
          </div>
        ) : (
          <div ref={gridRef} className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="text-xs border-collapse" style={{ minWidth: `${160 + allSlots.length * 110}px` }}>
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="text-left text-xs font-semibold text-gray-500 py-3 px-4 sticky left-0 bg-gray-50 z-10 w-28">Day</th>
                  {allSlots.map(slot => (
                    <th key={slot.id} className={`text-center text-[11px] py-3 px-2 min-w-[100px] border-l border-gray-100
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
                    <td className="py-2 px-4 font-semibold text-gray-600 text-xs sticky left-0 bg-white z-10 border-r border-gray-100">
                      {DAY_LABELS[day]}
                    </td>
                    {allSlots.map((slot, slotIdx) => {
                      if (slot.type === 'fixed') {
                        return (
                          <td key={slot.id} className="px-2 py-2 border-l border-gray-100">
                            <div className="bg-amber-50 border border-amber-100 rounded-lg py-2 text-center text-[10px] text-amber-600 font-medium">
                              {slot.activityName}
                            </div>
                          </td>
                        );
                      }

                      const daySlots = periods[day] || [];
                      const daySlot = daySlots[slotIdx];
                      if (!daySlot) return <td key={slot.id} className="border-l border-gray-100" />;

                      const lesson = lookup[day]?.[daySlot.id];

                      return (
                        <td key={slot.id} className="px-1.5 py-1.5 border-l border-gray-100 align-top">
                          <div className="min-h-[48px] flex items-center justify-center">
                            {lesson ? (
                              <div className={`w-full border rounded-lg px-2 py-1.5
                                ${lesson.level === 'JSS' ? 'bg-green-50 border-green-200' : 'bg-blue-50 border-blue-200'}`}>
                                <div className={`font-semibold text-[11px] truncate
                                  ${lesson.level === 'JSS' ? 'text-green-800' : 'text-blue-800'}`}>
                                  {lesson.groupLabel || lesson.subjectName}
                                </div>
                                <div className={`text-[10px] ${lesson.level === 'JSS' ? 'text-green-600' : 'text-blue-600'}`}>
                                  {lesson.cls}
                                </div>
                                <div className={`text-[9px] font-medium px-1 py-0.5 rounded mt-0.5 w-fit
                                  ${lesson.level === 'JSS' ? 'bg-green-100 text-green-600' : 'bg-blue-100 text-blue-600'}`}>
                                  {lesson.level}
                                </div>
                                {lesson.isDouble && <div className="text-[9px] opacity-40 mt-0.5">●● double</div>}
                              </div>
                            ) : (
                              <div className="text-gray-200 text-[10px] text-center">—</div>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex gap-4 mt-4">
          <div className="flex items-center gap-1.5 text-xs text-gray-400">
            <div className="w-3 h-3 rounded bg-green-100 border border-green-200" /> JSS
          </div>
          <div className="flex items-center gap-1.5 text-xs text-gray-400">
            <div className="w-3 h-3 rounded bg-blue-100 border border-blue-200" /> SS
          </div>
          <div className="text-xs text-gray-400 ml-auto">Read-only view</div>
        </div>
      </main>

      <footer className="text-center text-xs text-gray-300 py-6">
        Copyright © NEMSEC. All Rights Reserved.
      </footer>
    </div>
  );
}
