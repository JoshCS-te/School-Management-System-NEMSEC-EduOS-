import { useApp } from '../store/AppStore';
import { Button, SectionTitle } from '../components/UI';
import { totalAvailablePeriods } from '../engine/periodEngine';
import { isJuniorClass } from '../utils/classLevel';

/**
 * Count effective periods — alt groups counted once from lead only.
 * Must match the same logic in SubjectConfigStep.
 */
function calcEffectivePeriods(subjects) {
  const counted = new Set();
  let total = 0;
  subjects.forEach(sub => {
    if (sub.altGroup) {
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

export default function Step7Validate({ onNext, onBack }) {
  const { state } = useApp();
  const { schoolConfig, jssSubjects, ssSubjects, teachers, classes, periods } = state;

  const jssClasses = classes.filter(isJuniorClass);
  const ssClasses = classes.filter(c => !isJuniorClass(c));
  const totalPeriods = totalAvailablePeriods(periods);

  // Check every subject has a teacher
  const allSubjects = [...jssSubjects, ...ssSubjects];
  const missingTeachers = allSubjects.filter(sub =>
    !teachers.some(t => t.subjects.some(ts => ts.name === sub.name && ts.level === sub.level))
  );

  // Use effective period counts — alt groups counted once
  // v1.9.9.4: subjects can be limited to specific classes, so the total is
  // worked out per class and the busiest class is the one that must fit.
  const appliesTo = (sub, cls) => !Array.isArray(sub.classes) || sub.classes.length === 0 || sub.classes.includes(cls);
  const worstClass = (subjects, clsList) => {
    if (clsList.length === 0) return { required: calcEffectivePeriods(subjects), cls: null };
    return clsList.reduce((best, cls) => {
      const required = calcEffectivePeriods(subjects.filter(s => appliesTo(s, cls)));
      return required > best.required ? { required, cls } : best;
    }, { required: -1, cls: null });
  };
  const jssWorst = worstClass(jssSubjects, jssClasses);
  const ssWorst = worstClass(ssSubjects, ssClasses);
  const jssRequired = jssWorst.required;
  const ssRequired = ssWorst.required;

  const checks = [
    {
      label: 'School configuration',
      pass: !!schoolConfig.openingTime && !!schoolConfig.closingTime,
      detail: `${schoolConfig.openingTime} – ${schoolConfig.closingTime}, ${schoolConfig.lessonDuration}-min lessons`,
    },
    {
      label: 'Lesson periods generated',
      pass: totalPeriods > 0,
      detail: `${totalPeriods} lesson periods per week`,
    },
    {
      label: 'JSS subject periods fit available slots',
      pass: jssRequired <= totalPeriods,
      detail: `${jssRequired} required${jssWorst.cls ? ` (${jssWorst.cls})` : ''} / ${totalPeriods} available`,
    },
    {
      label: 'SS subject periods fit available slots',
      pass: ssRequired <= totalPeriods,
      detail: `${ssRequired} required${ssWorst.cls ? ` (${ssWorst.cls})` : ''} / ${totalPeriods} available`,
    },
    {
      label: 'All subjects have teachers assigned',
      pass: missingTeachers.length === 0,
      detail: missingTeachers.length === 0
        ? `All ${allSubjects.length} subjects have teachers`
        : `Missing: ${missingTeachers.map(s => `${s.name} (${s.level})`).join(', ')}`,
    },
    {
      label: 'Classes registered',
      pass: classes.length > 0,
      detail: classes.length > 0
        ? `JSS: ${jssClasses.join(', ') || 'none'} · SS: ${ssClasses.join(', ') || 'none'}`
        : 'No classes found',
    },
  ];

  const allPass = checks.every(c => c.pass);

  return (
    <div>
      <SectionTitle sub="All checks must pass before the engine can generate a conflict-free timetable.">
        Pre-Generation Validation
      </SectionTitle>
      <div className="max-w-lg space-y-3 mb-6">
        {checks.map((check, i) => (
          <div key={i} className={`flex items-start gap-3 p-4 rounded-xl border
            ${check.pass ? 'bg-green-50 border-green-100' : 'bg-red-50 border-red-100'}`}>
            <div className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0
              ${check.pass ? 'bg-[#2D6A4F] text-white' : 'bg-red-500 text-white'}`}>
              {check.pass ? '✓' : '✗'}
            </div>
            <div>
              <p className={`text-sm font-medium ${check.pass ? 'text-green-800' : 'text-red-700'}`}>{check.label}</p>
              <p className={`text-xs mt-0.5 ${check.pass ? 'text-green-600' : 'text-red-500'}`}>{check.detail}</p>
            </div>
          </div>
        ))}
      </div>
      {allPass && (
        <div className="max-w-lg bg-[#2D6A4F] text-white rounded-xl p-4 mb-6 text-sm">
          <strong>Ready to generate.</strong> AC-3 + Backtracking engine will schedule JSS and SS independently. Teachers shared across both levels will never clash.
        </div>
      )}
      <div className="flex gap-3">
        <Button variant="secondary" onClick={onBack}>← Back</Button>
        <Button onClick={onNext} disabled={!allPass} className={!allPass ? 'opacity-40 cursor-not-allowed' : ''}>
          Generate Timetables →
        </Button>
      </div>
    </div>
  );
}
