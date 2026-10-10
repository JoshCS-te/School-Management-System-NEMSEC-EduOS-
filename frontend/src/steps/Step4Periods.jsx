/**
 * NEMSEC EduOS — Step 4: Period Preview v1.9.1
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useEffect } from 'react';
import { useApp } from '../store/AppStore';
import { generatePeriods, toDisplay } from '../engine/periodEngine';
import { Card, Button, SectionTitle, Badge } from '../components/UI';

const DAYS = ['Mon','Tue','Wed','Thu','Fri'];
const DAY_LABELS = { Mon:'Monday', Tue:'Tuesday', Wed:'Wednesday', Thu:'Thursday', Fri:'Friday' };

export default function Step4Periods({ onNext, onBack }) {
  const { state, update } = useApp();
  const { schoolConfig, fixedActivities, periods, dayOverrides = {} } = state;

  useEffect(() => {
    const generated = generatePeriods(schoolConfig, fixedActivities, DAYS, dayOverrides);
    update('periods', generated);
  }, [schoolConfig, fixedActivities, dayOverrides]);

  const lessonCount = Object.values(periods).flat().filter(s => s?.type === 'lesson').length;
  const shortenedCount = Object.values(periods).flat().filter(s => s?.shortened).length;

  return (
    <div>
      <SectionTitle sub="Lesson periods generated automatically from your school hours, fixed activities, and day overrides.">
        Generated Lesson Periods
      </SectionTitle>

      <div className="mb-4 flex items-center gap-3 flex-wrap">
        <Badge color="green">{lessonCount} total lesson periods per week</Badge>
        {shortenedCount > 0 && (
          <Badge color="amber">{shortenedCount} shortened period{shortenedCount !== 1 ? 's' : ''} (before fixed activities)</Badge>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse" style={{ minWidth: `${160 + DAYS.length * 120}px` }}>
          <thead>
            <tr>
              <th className="text-left text-xs font-medium text-gray-400 uppercase tracking-wide pb-2 pr-4 w-8">#</th>
              {DAYS.map(d => (
                <th key={d} className="text-left text-xs font-medium text-gray-400 uppercase tracking-wide pb-2 px-2">
                  {DAY_LABELS[d]}
                  {dayOverrides[d]?.closingTime && (
                    <span className="ml-1 text-amber-500 normal-case font-normal">
                      (closes {dayOverrides[d].closingTime})
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(() => {
              const maxSlots = Math.max(...DAYS.map(d => (periods[d] || []).length));
              return Array.from({ length: maxSlots }, (_, i) => (
                <tr key={i} className="border-t border-gray-100">
                  <td className="py-1.5 pr-4 text-xs text-gray-300">{i + 1}</td>
                  {DAYS.map(d => {
                    const slot = (periods[d] || [])[i];
                    if (!slot) return <td key={d} className="px-2 py-1.5" />;
                    return (
                      <td key={d} className="px-2 py-1">
                        <div className={`rounded-lg px-2 py-1.5 text-xs border
                          ${slot.type === 'fixed'
                            ? 'bg-amber-50 text-amber-700 border-amber-100'
                            : slot.shortened
                              ? 'bg-orange-50 text-orange-700 border-orange-100'
                              : 'bg-green-50 text-green-800 border-green-100'}`}>
                          <div className="font-medium">
                            {slot.type === 'lesson' ? slot.label : slot.activityName}
                            {slot.shortened && <span className="ml-1 text-[10px] opacity-70">({slot.actualDuration}min)</span>}
                          </div>
                          <div className="text-[10px] opacity-70">
                            {toDisplay(slot.start)} – {toDisplay(slot.end)}
                          </div>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ));
            })()}
          </tbody>
        </table>
      </div>

      <div className="mt-6 flex gap-3">
        <Button variant="secondary" onClick={onBack}>← Back</Button>
        <Button onClick={onNext}>Continue →</Button>
      </div>
    </div>
  );
}
