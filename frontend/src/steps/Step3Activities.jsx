import { useApp } from '../store/AppStore';
import { Card, Button, SectionTitle } from '../components/UI';

const ALL_DAYS = ['Mon','Tue','Wed','Thu','Fri'];

function ActivityRow({ activity, onChange, onDelete }) {
  const toggleDay = day => {
    const days = activity.days.includes(day)
      ? activity.days.filter(d => d !== day)
      : [...activity.days, day];
    onChange({ ...activity, days });
  };
  return (
    <Card className="p-4 mb-3">
      <div className="flex flex-col gap-3">
        <div className="flex gap-3 items-start">
          <input
            placeholder="Activity name"
            value={activity.name}
            onChange={e => onChange({ ...activity, name: e.target.value })}
            className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
          />
          <input type="time" value={activity.startTime} onChange={e => onChange({ ...activity, startTime: e.target.value })}
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500" />
          <input type="time" value={activity.endTime} onChange={e => onChange({ ...activity, endTime: e.target.value })}
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500" />
          <button onClick={onDelete} className="text-gray-300 hover:text-red-400 transition text-xl cursor-pointer mt-1">×</button>
        </div>
        <div className="flex gap-2 items-center">
          <span className="text-xs text-gray-400">Days:</span>
          {ALL_DAYS.map(day => (
            <button key={day} onClick={() => toggleDay(day)}
              className={`text-xs px-2 py-1 rounded-md font-medium transition cursor-pointer border
                ${activity.days.includes(day) ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]' : 'bg-white text-gray-400 border-gray-200 hover:border-green-300'}`}>
              {day}
            </button>
          ))}
        </div>
      </div>
    </Card>
  );
}

export default function Step3Activities({ onNext, onBack }) {
  const { state, update } = useApp();
  const { fixedActivities } = state;
  const set = acts => update('fixedActivities', acts);

  return (
    <div>
      <SectionTitle sub="Define all fixed time blocks. The engine will never overwrite these with lesson periods.">Fixed Activities</SectionTitle>
      <div className="max-w-2xl">
        {fixedActivities.map(act => (
          <ActivityRow key={act.id} activity={act}
            onChange={updated => set(fixedActivities.map(a => a.id === act.id ? updated : a))}
            onDelete={() => set(fixedActivities.filter(a => a.id !== act.id))}
          />
        ))}
        <button onClick={() => set([...fixedActivities, { id: `act-${Date.now()}`, name: '', startTime: '08:00', endTime: '08:30', days: [...ALL_DAYS] }])}
          className="w-full border-2 border-dashed border-gray-200 rounded-xl py-3 text-sm text-gray-400 hover:border-green-300 hover:text-green-600 transition cursor-pointer mt-1">
          + Add Activity
        </button>
      </div>
      <div className="mt-6 flex gap-3">
        <Button variant="secondary" onClick={onBack}>← Back</Button>
        <Button onClick={onNext}>Continue →</Button>
      </div>
    </div>
  );
}
