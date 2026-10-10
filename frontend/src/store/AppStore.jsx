/**
 * NEMSEC EduOS — Application Store v1.9.3
 * Ensures all required fields exist regardless of how the session was loaded.
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { createContext, useContext, useState, useCallback } from 'react';
import { saveSession } from '../db/database';

const AppContext = createContext(null);

/**
 * Merges a loaded session with safe defaults.
 * Prevents crashes when fields are missing or undefined.
 */
function withDefaults(session) {
  return {
    id: session.id || `session-${Date.now()}`,
    name: session.name || '',
    createdAt: session.createdAt || new Date().toISOString(),
    updatedAt: session.updatedAt || new Date().toISOString(),
    currentStep: session.currentStep || 1,

    // Step 1
    session: {
      school: '',
      academicSession: '',
      term: '',
      ...(session.session || {}),
    },

    // Step 2
    schoolConfig: {
      openingTime: '07:30',
      closingTime: '14:00',
      lessonDuration: 40,
      ...(session.schoolConfig || {}),
    },

    // Day overrides
    dayOverrides: session.dayOverrides || {},

    // Step 3
    fixedActivities: session.fixedActivities || [
      { id: 'act-1', name: 'Assembly', startTime: '07:30', endTime: '08:00', days: ['Mon','Tue','Wed','Thu','Fri'] },
      { id: 'act-2', name: 'Morning Break', startTime: '10:00', endTime: '10:30', days: ['Mon','Tue','Wed','Thu','Fri'] },
    ],

    // Step 4
    periods: session.periods || {},

    // Step 5
    jssSubjects: session.jssSubjects || [],
    ssSubjects: session.ssSubjects || [],
    // Senior Secondary TIMETABLE groups (Group 1, Group 2, ...) — subjects
    // that run simultaneously and share a period count, regardless of
    // stream. Fully admin-configurable. This is separate from streams
    // (Science/Arts/Commercial/Core), which are fixed and not stored here.
    ssTimetableGroups: session.ssTimetableGroups || ['Group 1', 'Group 2'],

    // Step 6
    teachers: session.teachers || [],
    classes: session.classes || [],

    // Step 8
    jssTimetable: session.jssTimetable || null,
    ssTimetable: session.ssTimetable || null,
    generationErrors: session.generationErrors || [],
    generationWarnings: session.generationWarnings || [],
  };
}

export function AppProvider({ children, initialSession }) {
  const [state, setState] = useState(withDefaults(initialSession));

  const update = useCallback((key, value) => {
    setState(prev => {
      const next = { ...prev, [key]: value };
      saveSession(next).catch(console.error);
      return next;
    });
  }, []);

  const updateNested = useCallback((key, field, value) => {
    setState(prev => {
      const next = { ...prev, [key]: { ...(prev[key] || {}), [field]: value } };
      saveSession(next).catch(console.error);
      return next;
    });
  }, []);

  return (
    <AppContext.Provider value={{ state, setState, update, updateNested }}>
      {children}
    </AppContext.Provider>
  );
}

export const useApp = () => useContext(AppContext);
