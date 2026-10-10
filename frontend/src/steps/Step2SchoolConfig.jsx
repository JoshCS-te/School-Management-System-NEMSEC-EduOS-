/**
 * NEMSEC EduOS — Step 2: School Configuration v1.9.1
 * Includes per-day closing time overrides.
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useState } from 'react';
import { useApp } from '../store/AppStore';
import { Card, Input, Select, SectionTitle, Button } from '../components/UI';

const DAYS = ['Mon','Tue','Wed','Thu','Fri'];
const DAY_LABELS = { Mon:'Monday', Tue:'Tuesday', Wed:'Wednesday', Thu:'Thursday', Fri:'Friday' };

export default function Step2SchoolConfig({ onNext, onBack }) {
  const { state, updateNested, update } = useApp();
  const { schoolConfig, dayOverrides = {} } = state;
  const [showOverrides, setShowOverrides] = useState(
    Object.keys(dayOverrides).length > 0
  );

  const set = (f, v) => updateNested('schoolConfig', f, v);

  const setOverride = (day, closingTime) => {
    const updated = { ...dayOverrides };
    if (!closingTime) {
      delete updated[day];
    } else {
      updated[day] = { closingTime };
    }
    update('dayOverrides', updated);
  };

  const valid = schoolConfig.openingTime && schoolConfig.closingTime && schoolConfig.lessonDuration;

  return (
    <div>
      <SectionTitle sub="Set the school's daily schedule and standard lesson length.">
        School Configuration
      </SectionTitle>

      <Card className="p-6 max-w-lg mb-4">
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-4">
            <Input label="Opening Time" type="time"
              value={schoolConfig.openingTime}
              onChange={e => set('openingTime', e.target.value)} />
            <Input label="Closing Time (default)" type="time"
              value={schoolConfig.closingTime}
              onChange={e => set('closingTime', e.target.value)} />
          </div>
          <Select label="Standard Lesson Duration (minutes)"
            value={schoolConfig.lessonDuration}
            onChange={e => set('lessonDuration', parseInt(e.target.value))}>
            {[20,25,30,35,40,45,50,60].map(d =>
              <option key={d} value={d}>{d} minutes</option>
            )}
          </Select>
          <div className="bg-green-50 rounded-lg p-3 text-xs text-green-700">
            <strong>Working days:</strong> Monday – Friday
          </div>
        </div>
      </Card>

      {/* Per-day overrides */}
      <Card className="p-6 max-w-lg">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-sm font-semibold text-gray-700">Day-Specific Closing Times</p>
            <p className="text-xs text-gray-400 mt-0.5">
              Override the closing time for specific days — e.g. Friday closes at 12:30 PM
            </p>
          </div>
          <button
            onClick={() => setShowOverrides(!showOverrides)}
            className="text-xs px-3 py-1.5 border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50 cursor-pointer transition">
            {showOverrides ? 'Hide' : 'Configure'}
          </button>
        </div>

        {showOverrides && (
          <div className="flex flex-col gap-3">
            {DAYS.map(day => (
              <div key={day} className="flex items-center gap-4">
                <span className="text-sm font-medium text-gray-600 w-24">{DAY_LABELS[day]}</span>
                <div className="flex items-center gap-2 flex-1">
                  <input
                    type="time"
                    className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                    value={dayOverrides[day]?.closingTime || ''}
                    placeholder={schoolConfig.closingTime}
                    onChange={e => setOverride(day, e.target.value)}
                  />
                  {dayOverrides[day]?.closingTime ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-amber-600 bg-amber-50 border border-amber-100 px-2 py-0.5 rounded-full">
                        Closes {dayOverrides[day].closingTime}
                      </span>
                      <button
                        onClick={() => setOverride(day, '')}
                        className="text-gray-300 hover:text-red-400 text-lg cursor-pointer transition">
                        ×
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-gray-400">Uses default ({schoolConfig.closingTime})</span>
                  )}
                </div>
              </div>
            ))}
            <div className="mt-2 p-3 bg-blue-50 rounded-lg text-xs text-blue-700">
              <strong>Note:</strong> The period immediately before a fixed activity will be automatically shortened to fit the available time. No manual adjustment needed.
            </div>
          </div>
        )}

        {!showOverrides && Object.keys(dayOverrides).length > 0 && (
          <div className="flex flex-wrap gap-2">
            {Object.entries(dayOverrides).map(([day, override]) => (
              <span key={day} className="text-xs bg-amber-50 text-amber-700 border border-amber-100 px-2 py-1 rounded-full">
                {DAY_LABELS[day]}: closes {override.closingTime}
              </span>
            ))}
          </div>
        )}
      </Card>

      <div className="mt-6 flex gap-3">
        <Button variant="secondary" onClick={onBack}>← Back</Button>
        <Button onClick={onNext} disabled={!valid}
          className={!valid ? 'opacity-40 cursor-not-allowed' : ''}>
          Continue →
        </Button>
      </div>
    </div>
  );
}
