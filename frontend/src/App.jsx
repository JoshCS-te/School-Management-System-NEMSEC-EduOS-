/**
 * NEMSEC EduOS — Application Root v1.9.2
 * Handles: login → master dashboard / teacher view / sub-admin view
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useState, useEffect } from 'react';
import { isSetupComplete, getToken, getSchoolProfile } from './db/database';
import { AppProvider } from './store/AppStore';
import LoginScreen from './auth/LoginScreen';
import SessionDashboard from './dashboard/SessionDashboard';
import TeacherTimetable from './dashboard/TeacherTimetable';

import Step1Session from './steps/Step1Session';
import Step2SchoolConfig from './steps/Step2SchoolConfig';
import Step3Activities from './steps/Step3Activities';
import Step4Periods from './steps/Step4Periods';
import SubjectConfigStep from './steps/SubjectConfigStep';
import Step6Teachers from './steps/Step6Teachers';
import Step7Validate from './steps/Step7Validate';
import Step8Timetable from './steps/Step8Timetable';

const STEPS = [
  { label: 'Academic Session', sub: 'School & term' },
  { label: 'School Hours', sub: 'Opening & closing times' },
  { label: 'Fixed Activities', sub: 'Breaks & assemblies' },
  { label: 'Lesson Periods', sub: 'Auto-generated preview' },
  { label: 'JSS Subjects', sub: 'Step 5a — JSS only' },
  { label: 'SS Subjects', sub: 'Step 5b — SS only' },
  { label: 'Teachers', sub: 'Staff & subject assignment' },
  { label: 'Validation', sub: 'Pre-generation check' },
  { label: 'Timetables', sub: 'Generate, view & export' },
];

function WizardShell({ session, admin, onBackToDashboard }) {
  const [currentStep, setCurrentStep] = useState(session.currentStep || 1);
  const [schoolProfile, setSchoolProfile] = useState({});
  useState(() => { getSchoolProfile().then(setSchoolProfile).catch(() => {}); }, []);
  const next = () => setCurrentStep(p => Math.min(p + 1, 9));
  const back = () => setCurrentStep(p => Math.max(p - 1, 1));
  const goTo = s => setCurrentStep(s);

  // Sub-admin permission check
  const canEdit = admin.role === 'master' || admin.permissions === 'edit' || admin.permissions === 'full';
  const isFull = admin.role === 'master' || admin.permissions === 'full';

  const steps = [
    <Step1Session onNext={next} />,
    <Step2SchoolConfig onNext={next} onBack={back} />,
    <Step3Activities onNext={next} onBack={back} />,
    <Step4Periods onNext={next} onBack={back} />,
    <SubjectConfigStep level="JSS" stateKey="jssSubjects" onNext={next} onBack={back} />,
    <SubjectConfigStep level="SS" stateKey="ssSubjects" onNext={next} onBack={back} />,
    <Step6Teachers onNext={next} onBack={back} />,
    <Step7Validate onNext={next} onBack={back} />,
    <Step8Timetable onBack={back} readonly={!canEdit} />,
  ];

  return (
    <div className="flex min-h-screen bg-[#F8FAF9]">
      <aside className="w-64 flex-shrink-0 bg-white border-r border-gray-100 min-h-screen hidden lg:flex flex-col">
        <div className="px-6 py-5 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <img src="/logo0.png" alt="NEMSEC" className="h-9 w-9 object-contain" />
            <div>
              <div className="text-sm font-semibold text-gray-800">NEMSEC EduOS</div>
              <div className="text-[10px] text-gray-400">Timetable Engine v1.9.2</div>
            </div>
          </div>
        </div>
        <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
          {schoolProfile?.schoolName && (
            <p className="text-xs font-semibold text-[#2D6A4F] truncate mb-1">{schoolProfile.schoolName}</p>
          )}
          <p className="text-[10px] text-gray-400 uppercase tracking-wide font-semibold mb-0.5">Current Session</p>
          <p className="text-xs font-medium text-gray-700 truncate">{session.name || 'Untitled'}</p>
        </div>
        <nav className="flex-1 px-3 py-4 overflow-y-auto">
          <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest px-3 mb-3">Configuration</p>
          {STEPS.map((step, i) => {
            const stepNum = i + 1;
            const isActive = currentStep === stepNum;
            const isDone = currentStep > stepNum;
            return (
              <button key={stepNum}
                onClick={() => isDone && goTo(stepNum)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl mb-1 text-left transition
                  ${isActive ? 'bg-green-50' : isDone ? 'hover:bg-gray-50 cursor-pointer' : 'cursor-default'}`}>
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0
                  ${isActive ? 'bg-[#2D6A4F] text-white' : isDone ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-300'}`}>
                  {isDone ? '✓' : stepNum}
                </div>
                <div>
                  <div className={`text-xs font-medium ${isActive ? 'text-[#2D6A4F]' : isDone ? 'text-gray-600' : 'text-gray-300'}`}>
                    {step.label}
                  </div>
                  <div className="text-[10px] text-gray-400">{step.sub}</div>
                </div>
              </button>
            );
          })}
        </nav>
        <div className="px-4 py-3 border-t border-gray-100">
          <button onClick={onBackToDashboard}
            className="w-full text-xs text-gray-400 hover:text-gray-600 cursor-pointer transition flex items-center gap-2 py-1">
            ← Back to Sessions
          </button>
          <p className="text-[10px] text-gray-300 mt-2">Auto-saved · {admin.name}</p>
        </div>
      </aside>

      <main className="flex-1 px-6 py-8 min-w-0">
        <div className="lg:hidden mb-6">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <img src="/logo0.png" alt="NEMSEC" className="h-7 w-7 object-contain" />
              <span className="text-sm font-semibold text-gray-800">NEMSEC EduOS</span>
            </div>
            <button onClick={onBackToDashboard} className="text-xs text-gray-400 cursor-pointer">← Sessions</button>
          </div>
          <div className="flex gap-0.5">
            {STEPS.map((_, i) => (
              <div key={i} className={`h-1 rounded-full flex-1 transition-all
                ${i + 1 === currentStep ? 'bg-[#2D6A4F]' : i + 1 < currentStep ? 'bg-green-300' : 'bg-gray-200'}`} />
            ))}
          </div>
        </div>
        <div className="mb-2 text-xs font-medium text-gray-400 uppercase tracking-widest">
          Step {currentStep} of {STEPS.length} — {STEPS[currentStep - 1]?.label}
        </div>
        {steps[currentStep - 1]}
      </main>
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState('loading');
  const [admin, setAdmin] = useState(null);
  const [activeSession, setActiveSession] = useState(null);

  useEffect(() => {
    isSetupComplete().then(() => setScreen('login'));
  }, []);

  function handleLogin(user) {
    setAdmin(user);
    // Route based on role
    if (user.role === 'teacher') {
      setScreen('teacher');
    } else {
      setScreen('dashboard');
    }
  }

  function handleLogout() {
    setAdmin(null);
    setActiveSession(null);
    setScreen('login');
  }

  if (screen === 'loading') {
    return (
      <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <img src="/logo0.png" alt="NEMSEC" className="h-12 w-12 object-contain animate-pulse" />
          <div className="w-6 h-6 border-3 border-green-100 border-t-[#2D6A4F] rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (screen === 'login') return <LoginScreen onLogin={handleLogin} />;

  // Teacher sees their personal timetable only
  if (screen === 'teacher') {
    return <TeacherTimetable teacher={admin} onLogout={handleLogout} />;
  }

  // Master admin and sub-admins see the dashboard
  if (screen === 'dashboard') {
    return (
      <SessionDashboard
        admin={admin}
        onOpenSession={async session => {
            try {
              // Fetch full session data from backend (dashboard only has summary)
              const { getSession } = await import('./db/database');
              const full = await getSession(session.id);
              setActiveSession(full || session);
            } catch {
              setActiveSession(session);
            }
            setScreen('wizard');
          }}
        onLogout={handleLogout}
      />
    );
  }

  if (screen === 'wizard' && activeSession) {
    return (
      <AppProvider initialSession={activeSession}>
        <WizardShell
          session={activeSession}
          admin={admin}
          onBackToDashboard={() => { setActiveSession(null); setScreen('dashboard'); }}
        />
      </AppProvider>
    );
  }

  return null;
}
