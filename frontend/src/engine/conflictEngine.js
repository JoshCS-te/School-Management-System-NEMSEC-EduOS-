/**
 * NEMSEC EduOS — Manual Edit Conflict Validator v1.7
 * Copyright © NEMSEC. All Rights Reserved.
 */

export function validateEdit({ timetable, periods, teachers, move }) {
  const { fromDay, fromPeriodId, toDay, toPeriodId, cls } = move;

  // Find target slot in periods
  const allSlots = Object.values(periods).flat();
  const targetSlot = allSlots.find(s => s.id === toPeriodId);

  // Cannot place on fixed activity
  if (!targetSlot || targetSlot.type === 'fixed') {
    return {
      valid: false,
      type: 'FIXED_ACTIVITY_CONFLICT',
      message: `This slot is reserved for "${targetSlot?.activityName || 'a fixed activity'}" and cannot be assigned a lesson.`,
    };
  }

  const movingLesson = timetable[fromDay]?.[fromPeriodId]?.[cls];
  if (!movingLesson) return { valid: true };

  const { teacherId, teacherName, subjectName, subjectId, stream } = movingLesson;

  // Teacher clash at target slot
  if (teacherId) {
    const targetSlotData = timetable[toDay]?.[toPeriodId] || {};
    const clash = Object.entries(targetSlotData).find(([key, lesson]) =>
      key !== cls && !lesson.isCompanion && lesson.teacherId === teacherId
    );
    if (clash) {
      return {
        valid: false,
        type: 'TEACHER_CLASH',
        message: `${teacherName} is already teaching ${clash[1].subjectName} for ${clash[0]} during this period.`,
      };
    }
  }

  // Stream clash at target slot
  const targetSlotData = timetable[toDay]?.[toPeriodId] || {};
  const streamClash = Object.entries(targetSlotData).find(([key, lesson]) => {
    if (key === cls || lesson.isCompanion) return false;
    if (!stream && lesson) return true; // core subject cannot share
    if (stream && !lesson.stream) return true; // existing core
    if (stream && lesson.stream === stream) return true; // same stream
    return false;
  });

  if (streamClash) {
    const [, clashLesson] = streamClash;
    if (!stream || !clashLesson.stream) {
      return {
        valid: false,
        type: 'CORE_CLASH',
        message: `A core subject cannot share a slot with another subject.`,
      };
    }
    return {
      valid: false,
      type: 'STREAM_CLASH',
      message: `${subjectName} (${stream}) and ${clashLesson.subjectName} (${clashLesson.stream}) are the same stream and cannot share this slot.`,
    };
  }

  // Subject already on this day (max 2 per day rule)
  if (fromDay !== toDay) {
    const dayCount = Object.values(timetable[toDay] || {}).filter(slotData =>
      slotData[cls]?.subjectId === subjectId
    ).length;
    if (dayCount >= 1) {
      return {
        valid: false,
        type: 'SUBJECT_DUPLICATION',
        message: `${subjectName} already appears on ${toDay} for ${cls}. A subject cannot appear more than once per day.`,
      };
    }
  }

  return { valid: true };
}
