/**
 * NEMSEC EduOS — Shared UI Components v1.7
 * Copyright © NEMSEC. All Rights Reserved.
 */

export function Card({ children, className = '' }) {
  return <div className={`bg-white rounded-2xl border border-gray-200 shadow-sm ${className}`}>{children}</div>;
}

export function Input({ label, ...props }) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-xs font-medium text-gray-500">{label}</label>}
      <input className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent transition" {...props} />
    </div>
  );
}

export function Select({ label, children, ...props }) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-xs font-medium text-gray-500">{label}</label>}
      <select className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 bg-white transition" {...props}>{children}</select>
    </div>
  );
}

export function Button({ children, variant = 'primary', className = '', ...props }) {
  const v = {
    primary: 'bg-[#2D6A4F] hover:bg-[#245A42] text-white',
    secondary: 'bg-white hover:bg-gray-50 text-gray-700 border border-gray-200',
    danger: 'bg-red-50 hover:bg-red-100 text-red-600 border border-red-200',
  };
  return (
    <button className={`px-4 py-2 rounded-lg text-sm font-medium transition cursor-pointer flex items-center gap-2 ${v[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Badge({ children, color = 'green' }) {
  const c = {
    green: 'bg-green-100 text-green-800',
    blue: 'bg-blue-100 text-blue-800',
    amber: 'bg-amber-100 text-amber-800',
    red: 'bg-red-100 text-red-800',
    gray: 'bg-gray-100 text-gray-600',
    purple: 'bg-purple-100 text-purple-800',
  };
  return <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${c[color]}`}>{children}</span>;
}

export function SectionTitle({ children, sub }) {
  return (
    <div className="mb-6">
      <h2 className="text-lg font-semibold text-gray-800">{children}</h2>
      {sub && <p className="text-sm text-gray-500 mt-1">{sub}</p>}
    </div>
  );
}

export function AlertBox({ errors, warnings, onClose }) {
  if (!errors?.length && !warnings?.length) return null;
  const blocking = errors?.some(e => e.blocking);
  const critical = errors?.filter(e => e.severity === 'critical') || [];
  const violations = errors?.filter(e => e.severity === 'violation') || [];
  const hardErrors = errors?.filter(e =>
    e.severity !== 'violation' && e.severity !== 'critical' &&
    (e.severity === 'error' || e.blocking || e.type === 'MISSING_TEACHER' || e.type === 'UNPLACED' || e.type === 'PARTIAL_GENERATION')
  ) || [];
  const softWarnings = warnings || [];

  return (
    <div className="rounded-xl border p-4 mb-4 bg-white border-gray-200 shadow-sm">
      <div className="flex justify-between items-start">
        <div className="flex-1">
          {critical.length > 0 && (
            <div className="mb-3">
              <p className="text-xs font-bold text-red-700 uppercase tracking-wide mb-2">
                🔴 {critical.length} critical conflict{critical.length !== 1 ? 's' : ''} — needs your manual review
              </p>
              {critical.map((v, i) => (
                <div key={i} className="text-xs text-red-700 mb-2 pl-2 border-l-2 border-red-400 space-y-0.5">
                  {v.staff && <p><strong>Staff:</strong> {v.staff}</p>}
                  <p><strong>Rule:</strong> {v.rule}</p>
                  <p><strong>Conflict:</strong> {v.day
                    ? <>Assigned {v.subject} for {v.class}, {v.day} period{v.periods?.length > 1 ? 's' : ''} {v.periods?.join(', ')}</>
                    : <>Assigned {v.subject} for {v.class}{v.periods?.length ? ` — periods ${v.periods.join(', ')}` : ''}</>}</p>
                  <p><strong>Reason:</strong> {v.reason}</p>
                </div>
              ))}
            </div>
          )}
          {hardErrors.length > 0 && (
            <div className="mb-3">
              <p className="text-xs font-bold text-red-600 uppercase tracking-wide mb-2">
                🔴 {blocking ? 'Blocked — fix required' : 'Errors'}
              </p>
              {hardErrors.map((e, i) => (
                <p key={i} className="text-xs text-red-600 mb-1 pl-2 border-l-2 border-red-200">{e.message}</p>
              ))}
            </div>
          )}
          {violations.length > 0 && (
            <div className="mb-3">
              <p className="text-xs font-bold text-orange-600 uppercase tracking-wide mb-2">
                ⚠ Timetable generated with {violations.length} constraint violation{violations.length !== 1 ? 's' : ''}
              </p>
              {violations.map((v, i) => (
                <div key={i} className="text-xs text-orange-700 mb-2 pl-2 border-l-2 border-orange-200 space-y-0.5">
                  {v.staff && <p><strong>Staff:</strong> {v.staff}</p>}
                  <p><strong>Rule:</strong> {v.rule}</p>
                  <p><strong>Violation:</strong> {v.day
                    ? <>Assigned {v.subject} for {v.class}, {v.day} period{v.periods?.length > 1 ? 's' : ''} {v.periods?.join(', ')}</>
                    : <>Assigned {v.subject} for {v.class}{v.periods?.length ? ` — periods ${v.periods.join(', ')}` : ''}</>}</p>
                  <p><strong>Reason:</strong> {v.reason}</p>
                </div>
              ))}
            </div>
          )}
          {softWarnings.length > 0 && (
            <div>
              <p className="text-xs font-bold text-amber-600 uppercase tracking-wide mb-2">
                ⚠️ Warnings — timetable generated but note the following
              </p>
              {softWarnings.map((w, i) => (
                <p key={i} className="text-xs text-amber-600 mb-1 pl-2 border-l-2 border-amber-200">{w.message}</p>
              ))}
            </div>
          )}
          {!critical.length && !hardErrors.length && !violations.length && !softWarnings.length && (
            <p className="text-xs text-green-600 font-medium">✓ Timetable generated successfully with no violations.</p>
          )}
        </div>
        {onClose && <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg ml-4 cursor-pointer flex-shrink-0">×</button>}
      </div>
    </div>
  );
}

export function ConflictToast({ conflict, onClose }) {
  if (!conflict) return null;
  const typeLabels = {
    TEACHER_CLASH: 'Teacher Clash',
    SUBJECT_DUPLICATION: 'Subject Already On This Day',
    STREAM_CLASH: 'Stream Conflict',
    CORE_CLASH: 'Core Subject Conflict',
    FIXED_ACTIVITY_CONFLICT: 'Fixed Activity',
    DOUBLE_PERIOD_BROKEN: 'Double Period Broken',
  };
  return (
    <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4 flex justify-between items-start">
      <div>
        <p className="text-xs font-semibold text-red-500 uppercase tracking-wide mb-1">
          {typeLabels[conflict.type] || conflict.type}
        </p>
        <p className="text-sm text-red-700">{conflict.message}</p>
      </div>
      <button onClick={onClose} className="text-red-300 hover:text-red-500 text-lg ml-4 cursor-pointer">×</button>
    </div>
  );
}
