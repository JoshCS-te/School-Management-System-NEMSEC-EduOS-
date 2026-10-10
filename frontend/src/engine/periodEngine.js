/**
 * NEMSEC EduOS — Period Engine v1.9.1
 * Supports per-day closing times and auto-shortened periods before fixed activities.
 * Copyright © NEMSEC. All Rights Reserved.
 */

export const toMinutes = t => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

export const toTime = mins => {
  const h = Math.floor(mins / 60).toString().padStart(2, '0');
  const m = (mins % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
};

export const toDisplay = t => {
  const [h, m] = t.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return `${hour}:${m.toString().padStart(2, '0')} ${ampm}`;
};

const DAY_PREFIXES = { Mon:'MON', Tue:'TUE', Wed:'WED', Thu:'THU', Fri:'FRI' };
const ALL_DAYS = ['Mon','Tue','Wed','Thu','Fri'];

/**
 * Generate periods for all working days.
 * dayOverrides: { Mon: { closingTime: '14:00' }, Fri: { closingTime: '12:30' } }
 */
export function generatePeriods(schoolConfig, fixedActivities, workingDays = ALL_DAYS, dayOverrides = {}) {
  const { openingTime, closingTime, lessonDuration } = schoolConfig;
  const globalCloseMin = toMinutes(closingTime);
  const dur = parseInt(lessonDuration, 10);
  const result = {};

  workingDays.forEach(day => {
    const prefix = DAY_PREFIXES[day] || day.toUpperCase();

    // Use day-specific closing time if set, otherwise global
    const dayCloseMin = dayOverrides[day]?.closingTime
      ? toMinutes(dayOverrides[day].closingTime)
      : globalCloseMin;

    const openMin = toMinutes(openingTime);

    // Get fixed activities for this day, sorted by start time
    const dayActivities = fixedActivities
      .filter(a => a.days.includes(day))
      .map(a => ({ ...a, startMin: toMinutes(a.startTime), endMin: toMinutes(a.endTime) }))
      .sort((a, b) => a.startMin - b.startMin)
      // Only include activities that start before the day's closing time
      .filter(a => a.startMin < dayCloseMin);

    const timeline = [];
    let cursor = openMin;
    let periodCount = 0;

    dayActivities.forEach(act => {
      // Fill gap before this activity with lesson periods
      while (cursor < act.startMin) {
        const remaining = act.startMin - cursor;

        if (remaining >= dur) {
          // Full period fits
          periodCount++;
          timeline.push({
            id: `${prefix}-P${periodCount}`,
            label: `${prefix}-P${periodCount}`,
            start: toTime(cursor),
            end: toTime(cursor + dur),
            type: 'lesson',
            shortened: false,
          });
          cursor += dur;
        } else if (remaining >= 10) {
          // Not enough for a full period but enough for a shortened one (min 10 min)
          // This handles the case where a fixed activity cuts into a period
          periodCount++;
          timeline.push({
            id: `${prefix}-P${periodCount}`,
            label: `${prefix}-P${periodCount}`,
            start: toTime(cursor),
            end: toTime(cursor + remaining),
            type: 'lesson',
            shortened: true,
            originalDuration: dur,
            actualDuration: remaining,
          });
          cursor += remaining;
        } else {
          // Less than 10 minutes — skip, not worth a period
          cursor = act.startMin;
        }
      }

      cursor = act.endMin;

      // Only add the fixed activity if it ends before or at closing time
      if (act.startMin < dayCloseMin) {
        const actEnd = Math.min(act.endMin, dayCloseMin);
        timeline.push({
          id: `act-${act.id}-${day}`,
          label: act.name,
          start: act.startTime,
          end: toTime(actEnd),
          type: 'fixed',
          activityName: act.name,
        });
      }
    });

    // Fill remaining time after last activity up to closing time
    while (cursor < dayCloseMin) {
      const remaining = dayCloseMin - cursor;

      if (remaining >= dur) {
        periodCount++;
        timeline.push({
          id: `${prefix}-P${periodCount}`,
          label: `${prefix}-P${periodCount}`,
          start: toTime(cursor),
          end: toTime(cursor + dur),
          type: 'lesson',
          shortened: false,
        });
        cursor += dur;
      } else if (remaining >= 10) {
        // Shortened last period of the day
        periodCount++;
        timeline.push({
          id: `${prefix}-P${periodCount}`,
          label: `${prefix}-P${periodCount}`,
          start: toTime(cursor),
          end: toTime(cursor + remaining),
          type: 'lesson',
          shortened: true,
          originalDuration: dur,
          actualDuration: remaining,
        });
        cursor += remaining;
      } else {
        break;
      }
    }

    result[day] = timeline;
  });

  return result;
}

export function getLessonPeriods(periods) {
  const result = {};
  Object.entries(periods).forEach(([day, slots]) => {
    result[day] = slots.filter(s => s.type === 'lesson');
  });
  return result;
}

export function totalAvailablePeriods(periods) {
  return Object.values(periods).flat().filter(s => s?.type === 'lesson').length;
}

export function buildConsecutivePairs(periods) {
  const pairs = {};
  Object.keys(periods).forEach(day => {
    pairs[day] = [];
    const slots = periods[day] || [];
    for (let i = 0; i < slots.length - 1; i++) {
      if (slots[i].type === 'lesson' && slots[i + 1].type === 'lesson') {
        pairs[day].push([slots[i].id, slots[i + 1].id]);
      }
    }
  });
  return pairs;
}
