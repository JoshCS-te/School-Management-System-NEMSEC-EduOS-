/**
 * NEMSEC EduOS — Timetable Engine v1.9.9.4
 * Algorithm: Backtracking Search with MRV Heuristic + Forward Checking,
 *            bounded by a wall-clock time budget, with a tiered-relaxation
 *            greedy fallback that always prioritizes a COMPLETE timetable
 *            over leaving periods blank — even over avoiding conflicts.
 * Copyright © NEMSEC. All Rights Reserved.
 *
 * The primary backtracking search always tries first for a completely
 * conflict-free, rule-compliant timetable within the time budget — every
 * constraint below enforced, nothing relaxed. Only if that fails does the
 * greedy fallback kick in, and it works through the tiers below in
 * priority order, stopping at the first one that fills the period:
 *
 *   1. Fully compliant — every rule respected.
 *   2. Break staff availability (a teacher's unavailableDays).
 *   3. Break distribution preferences (max 2/day, one-per-day spread).
 *   4. Break both of the above.
 *   5. Allow a teacher to be double-booked — CRITICAL, reported as
 *      TEACHER_CLASH_VIOLATION, needs manual review.
 *   6. Allow a class/group to have two things scheduled at once instead —
 *      CRITICAL, reported as CLASS_CLASH_VIOLATION, needs manual review.
 *   7. Allow both of the above — absolute last resort.
 *
 * A period is only ever left genuinely blank (UNPLACED) if every single
 * physical slot in the week for that class is already double-occupied
 * even at tier 7 — i.e. there are strictly more required periods than
 * the week has room for, which no scheduling algorithm can fix.
 *
 * Every relaxation actually used is recorded — AVAILABILITY_VIOLATION,
 * DISTRIBUTION_VIOLATION, DOUBLE_PERIOD_VIOLATION (severity: 'violation'),
 * or TEACHER_CLASH_VIOLATION / CLASS_CLASH_VIOLATION (severity: 'critical')
 * — with the staff/subject/class/day/period affected, and surfaced to the
 * administrator both in the violations panel and directly in the
 * timetable grid (conflicting entries render with a red conflict marker
 * rather than silently overwriting each other). None of this is ever
 * silently dropped.
 *
 * A genuine physical impossibility — teacher double-booking, class/group
 * double-booking, Core sharing a slot — is a real scheduling conflict,
 * not a preference. It is still never used in place of an available
 * conflict-free slot; it's the tier-7 last resort specifically because a
 * complete timetable with clearly flagged conflicts for the admin to
 * resolve is more useful than a blank period.
 */

import { getLessonPeriods, buildConsecutivePairs } from './periodEngine.js';
import { isJuniorClass } from '../utils/classLevel.js';

const DAYS = ['Mon','Tue','Wed','Thu','Fri'];
const MAX_RESTARTS = 5;
// Total wall-clock time the whole generation (JSS + SS, all restart
// attempts) is allowed to spend backtracking before every remaining
// attempt is abandoned in favor of the greedy best-effort fallback.
// Real school data is often heavily contended (e.g. one teacher covering
// a subject across every class), which makes a single search node
// expensive even without deep recursion — so a wall-clock deadline,
// checked cheaply and often, is what actually bounds runtime, not a
// node counter alone.
const TOTAL_TIME_BUDGET_MS = 12000;
// How often (in backtrack-node visits) to pay the cost of a Date.now()
// check. Checking every node is already cheap, but batching it slightly
// avoids millions of Date.now() calls in extreme cases.
const DEADLINE_CHECK_INTERVAL = 200;

// ─── UTILITIES ────────────────────────────────────────────────────────────────

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ─── TEACHER MATCHING ─────────────────────────────────────────────────────────

function findTeacher(subject, cls, level, teachers) {
  const matchesSubject = ts => (ts.id === subject.id || ts.name === subject.name) && ts.level === level;

  // 1. Class-specific assignment (authoritative): a teacher's subject
  // entry can carry its own `classes` list, scoping that teacher to THIS
  // subject for ONLY those classes. This is what lets two different
  // teachers teach the same subject in different classes without one
  // implying the other — e.g. Umar→Chemistry→SS1 and Isaac→Chemistry→
  // SS2/SS3 are independent assignments, checked here first.
  const scoped = teachers.find(t =>
    t.subjects.some(ts =>
      matchesSubject(ts) && Array.isArray(ts.classes) && ts.classes.length > 0 && ts.classes.includes(cls)
    )
  );
  if (scoped) return scoped;

  // 2. Backward-compatible fallback, for subject entries that were never
  // given a per-subject class list (older data, or a teacher left
  // intentionally unscoped for this subject): fall back to the teacher's
  // overall class list, exactly as before class-specific assignment was
  // added. A subject entry that DOES have an explicit (non-matching)
  // classes list is excluded here — it's scoped, just not to this class.
  const unscopedExact = teachers.find(t =>
    t.classes.includes(cls) &&
    t.subjects.some(ts => matchesSubject(ts) && (!Array.isArray(ts.classes) || ts.classes.length === 0))
  );
  if (unscopedExact) return unscopedExact;

  // 3. Last resort: any teacher who teaches this subject at this level at
  // all, regardless of class — unchanged from before this fix.
  return teachers.find(t => t.subjects.some(matchesSubject)) || null;
}

// ─── SUBJECT → CLASS APPLICABILITY ────────────────────────────────────────────

/**
 * v1.9.9.4: a subject may be limited to specific classes via subject.classes
 * (e.g. ['SS1']). Empty / missing means ALL classes at that level, so all
 * older saved data behaves exactly as before.
 */
function subjectAppliesToClass(subject, cls) {
  return !Array.isArray(subject.classes) || subject.classes.length === 0 || subject.classes.includes(cls);
}

// ─── ALTERNATIVE GROUPS ───────────────────────────────────────────────────────

/**
 * Groups subjects that run in parallel (same slot, different streams).
 * e.g. Physics(Science) + Government(Arts) + Accounting(Commercial) = one group.
 * Core subjects (stream: null) are always solo groups.
 */
function buildAltGroups(subjects) {
  const groups = [];
  const used = new Set();

  subjects.forEach(sub => {
    const key = sub.id || sub.name;
    if (used.has(key)) return;

    if (!sub.stream || !sub.altGroup) {
      // Core or standalone stream subject
      groups.push([sub]);
      used.add(key);
    } else {
      // Find all members of this alt group not yet used
      const members = subjects.filter(s =>
        s.altGroup === sub.altGroup && !used.has(s.id || s.name)
      );
      members.forEach(m => used.add(m.id || m.name));
      groups.push(members);
    }
  });

  return groups;
}

// ─── PERIOD CALCULATIONS ──────────────────────────────────────────────────────

function calcPlacements(subject) {
  const total = parseInt(subject.weeklyPeriods, 10) || 1;
  if (subject.doublePolicy === 'Require') {
    return { doubles: Math.floor(total / 2), singles: total % 2 };
  } else if (subject.doublePolicy === 'Prefer') {
    return { doubles: total >= 2 ? 1 : 0, singles: total >= 2 ? total - 2 : total };
  }
  return { doubles: 0, singles: total };
}

// ─── TASK BUILDER ─────────────────────────────────────────────────────────────

/**
 * Build all placement tasks for a level.
 * Each task represents ONE period slot (or one double) to be placed.
 * Alt group tasks carry companion subjects that ride in the same slot.
 */
function buildTasks(subjects, teachers, classes, level) {
  const tasks = [];

  classes.forEach(cls => {
    // Alt groups are resolved PER CLASS: only subjects that apply to this
    // class take part, so a group's members/lead can differ between classes.
    const altGroups = buildAltGroups(subjects.filter(s => subjectAppliesToClass(s, cls)));
    altGroups.forEach(group => {
      const lead = group[0];
      const companions = group.slice(1);
      const leadTeacher = findTeacher(lead, cls, level, teachers);
      const companionTeachers = companions.map(s => findTeacher(s, cls, level, teachers));
      const { doubles, singles } = calcPlacements(lead);
      // Preferred periods are a soft preference from the lead subject's
      // configuration only (companions in an alt group are placed
      // atomically in the same slot as the lead, so only the lead's
      // preference is meaningful here — same reasoning as weeklyPeriods/
      // doublePolicy being read from the lead only).
      const preferredPeriods = lead.preferredPeriods || [];

      for (let i = 0; i < doubles; i++) {
        tasks.push({
          id: `${level}__${cls}__${lead.id||lead.name}__d${i}`,
          cls, level,
          lead, companions,
          leadTeacher, companionTeachers,
          isDouble: true,
          placed: false,
          assignment: null,
          preferredPeriods,
        });
      }
      for (let i = 0; i < singles; i++) {
        tasks.push({
          id: `${level}__${cls}__${lead.id||lead.name}__s${i}`,
          cls, level,
          lead, companions,
          leadTeacher, companionTeachers,
          isDouble: false,
          placed: false,
          assignment: null,
          preferredPeriods,
        });
      }
    });
  });

  return tasks;
}

// ─── DOMAIN BUILDER ───────────────────────────────────────────────────────────

function buildDomains(tasks, lessonPeriods, consecutivePairs) {
  const domains = {};
  tasks.forEach(task => {
    let entries;
    if (task.isDouble) {
      entries = [];
      DAYS.forEach(day => {
        (consecutivePairs[day] || []).forEach(([p1, p2]) => {
          entries.push({ day, slots: [p1, p2] });
        });
      });
    } else {
      entries = [];
      DAYS.forEach(day => {
        (lessonPeriods[day] || []).forEach(slot => {
          entries.push({ day, slots: [slot.id] });
        });
      });
    }
    const shuffled = shuffle(entries);

    // Preferred periods are a SOFT preference, not a constraint: it never
    // removes an entry from the domain (so it can never cause a task to
    // fail placement), it only reorders the domain so a preferred slot is
    // tried first — both by the primary backtracking search (which tries
    // validEntries in array order) and the greedy fallback (which uses
    // domain.find(), also in array order). If no preferred slot works out,
    // search proceeds through the rest of the domain exactly as before.
    const prefs = task.preferredPeriods || [];
    if (prefs.length > 0) {
      const matches = e => e.slots.some(s => prefs.includes(s));
      const preferred = shuffled.filter(matches);
      const rest = shuffled.filter(e => !matches(e));
      domains[task.id] = [...preferred, ...rest];
    } else {
      domains[task.id] = shuffled;
    }
  });
  return domains;
}

// ─── CONSTRAINT CHECKER ───────────────────────────────────────────────────────

/**
 * Returns true if placing this task at this entry is valid
 * given the current timetable state and teacher busy map.
 */
function isValid(task, entry, timetable, teacherBusy, dayCount, respectAvailability = true, respectDistribution = true, respectTeacherClash = true, respectClassClash = true) {
  const { day, slots } = entry;
  const { cls, lead, companions, leadTeacher, companionTeachers } = task;

  // ── Staff availability exceptions ──
  // Treated as a hard constraint whenever possible (respectAvailability
  // stays true through every normal backtracking attempt and the first
  // greedy pass). Only the last-resort relaxed greedy pass in
  // scheduleLevel() calls this with respectAvailability=false — and only
  // for a task that has already proven to have zero valid slots while
  // respecting availability, and only after explicitly logging that as a
  // reported violation. It is never silently ignored.
  if (respectAvailability) {
    if (leadTeacher?.unavailableDays?.includes(day)) return false;
    for (const ct of companionTeachers) {
      if (ct?.unavailableDays?.includes(day)) return false;
    }
  }

  for (const slotId of slots) {
    // ── Teacher clash ──
    // A teacher physically cannot teach two classes at once — this stays
    // enforced through every normal search attempt and every relaxation
    // tier except the absolute last resort (respectTeacherClash=false),
    // which scheduleLevel() only reaches after every softer tier has
    // failed to place the lesson anywhere, and which is always reported
    // as a CRITICAL conflict requiring manual review — never silently.
    if (respectTeacherClash) {
      if (leadTeacher && teacherBusy[leadTeacher.id]?.[day]?.has(slotId)) return false;
      for (const ct of companionTeachers) {
        if (ct && teacherBusy[ct.id]?.[day]?.has(slotId)) return false;
      }
    }

    // ── Stream/core clash ──
    // Same reasoning: enforced everywhere except the absolute last resort,
    // and always reported as a CRITICAL conflict when relaxed.
    if (respectClassClash) {
      const existing = timetable[day]?.[slotId]?.[cls];
      if (existing) {
        // Core cannot share
        if (!lead.stream || !existing.stream) return false;
        // Same stream cannot share
        if (lead.stream === existing.stream) return false;
        // Same subject cannot appear twice in same slot
        if (existing.subjectId === (lead.id || lead.name)) return false;
      }

      // Check companions against existing slot too
      for (const comp of companions) {
        const existingForComp = timetable[day]?.[slotId]?.[cls];
        if (existingForComp && comp.stream && existingForComp.stream === comp.stream) return false;
      }
    }
  }

  // ── Distribution preferences: max 2/day and the one-single-per-day
  // spread rule (Constraint 5). These are lower-priority than teacher/
  // class/group clashes and staff availability — see CONSTRAINT PRIORITY
  // above. They stay enforced through the primary search and the first
  // greedy pass; only the last-resort relaxed greedy pass in
  // scheduleLevel() calls this with respectDistribution=false, and only
  // for a task that has already proven to have zero valid slots while
  // respecting it. Every such relaxation is recorded as a
  // DISTRIBUTION_VIOLATION and reported — never silently dropped, and
  // never used in place of an actually-available compliant slot.
  if (respectDistribution) {
    // ── Hard Constraint 5: Max 2 periods same subject per day ──
    const subKey = lead.id || lead.name;
    const curDayCount = dayCount[cls]?.[day]?.[subKey] || 0;
    if (curDayCount + slots.length > 2) return false;

    // ── Prevent placing same subject twice on same day (one-per-day rule) ──
    // For singles: subject should not already be on this day unless it's the second of a double
    if (!task.isDouble && curDayCount >= 1) return false;
  }

  return true;
}

// ─── APPLY / UNDO PLACEMENT ───────────────────────────────────────────────────

// When a slot's primary key is already occupied by something else, don't
// silently overwrite it (which would destroy the earlier placement and
// make it vanish from the data with no trace). Instead pick a distinct
// suffixed key so both entries survive and are independently visible —
// this only ever happens via the absolute-last-resort relaxation tier in
// scheduleLevel(), and every such conflict is reported to the admin.
function pickTargetKey(timetable, day, slotId, baseKey) {
  const bucket = timetable[day][slotId];
  if (!bucket[baseKey]) return { key: baseKey, conflictWith: null };
  let n = 1;
  while (bucket[`${baseKey}__CONFLICT__${n}`]) n++;
  return { key: `${baseKey}__CONFLICT__${n}`, conflictWith: bucket[baseKey] };
}

function applyPlacement(task, entry, timetable, teacherBusy, dayCount) {
  const { day, slots } = entry;
  const { cls, lead, companions, leadTeacher, companionTeachers } = task;

  const subKey = lead.id || lead.name;
  dayCount[cls] ??= {};
  dayCount[cls][day] ??= {};
  dayCount[cls][day][subKey] = (dayCount[cls][day][subKey] || 0) + slots.length;

  const conflicts = []; // collected for the caller to report, if any occurred

  slots.forEach((slotId, si) => {
    if (!timetable[day][slotId]) timetable[day][slotId] = {};
    const bucket = timetable[day][slotId];

    // Teacher-clash detection (for grid highlighting): does NOT need a
    // conflict-safe key like the class-clash case below, since different
    // classes already have independent keys — but the flag lets the UI
    // visually mark both sides of the double-booking directly in the grid,
    // not just in the violations panel.
    const leadTeacherClash = leadTeacher && teacherBusy[leadTeacher.id]?.[day]?.has(slotId);
    if (leadTeacherClash) {
      // Mark whichever existing entry(ies) this teacher is already in at
      // this slot, so both sides of the clash are flagged.
      Object.values(bucket).forEach(l => { if (l.teacherId === leadTeacher.id) l.isConflict = true; });
    }

    // Place lead subject — using a conflict-safe key so an existing
    // placement is never silently overwritten.
    const leadTarget = pickTargetKey(timetable, day, slotId, cls);
    timetable[day][slotId][leadTarget.key] = {
      subjectId: lead.id || lead.name,
      subjectName: lead.name,
      stream: lead.stream || null,
      teacherId: leadTeacher?.id || null,
      teacherName: leadTeacher?.name || 'TBA',
      isDouble: task.isDouble,
      doubleRole: task.isDouble ? (si === 0 ? 'first' : 'second') : null,
      forClass: cls,
      isConflict: !!leadTarget.conflictWith || leadTeacherClash,
    };
    if (leadTarget.conflictWith) {
      conflicts.push({ day, slotId, cls, newSubject: lead.name, existingSubject: leadTarget.conflictWith.subjectName, existingTeacher: leadTarget.conflictWith.teacherName });
    }

    // Place companions in same slot
    companions.forEach((comp, ci) => {
      const ct = companionTeachers[ci];
      const compTeacherClash = ct && teacherBusy[ct.id]?.[day]?.has(slotId);
      if (compTeacherClash) {
        Object.values(bucket).forEach(l => { if (l.teacherId === ct.id) l.isConflict = true; });
      }
      const compTarget = pickTargetKey(timetable, day, slotId, `${cls}__${comp.stream}`);
      timetable[day][slotId][compTarget.key] = {
        subjectId: comp.id || comp.name,
        subjectName: comp.name,
        stream: comp.stream || null,
        teacherId: ct?.id || null,
        teacherName: ct?.name || 'TBA',
        isDouble: task.isDouble,
        doubleRole: task.isDouble ? (si === 0 ? 'first' : 'second') : null,
        isCompanion: true,
        forClass: cls,
        isConflict: !!compTarget.conflictWith || compTeacherClash,
      };
      if (compTarget.conflictWith) {
        conflicts.push({ day, slotId, cls, newSubject: comp.name, existingSubject: compTarget.conflictWith.subjectName, existingTeacher: compTarget.conflictWith.teacherName });
      }
      if (ct && teacherBusy[ct.id]) teacherBusy[ct.id][day].add(slotId);
    });

    if (leadTeacher && teacherBusy[leadTeacher.id]) {
      teacherBusy[leadTeacher.id][day].add(slotId);
    }
  });

  task.placed = true;
  task.conflicts = conflicts;
  task.assignment = entry;
}

function undoPlacement(task, entry, timetable, teacherBusy, dayCount) {
  const { day, slots } = entry;
  const { cls, lead, companions, leadTeacher, companionTeachers } = task;

  const subKey = lead.id || lead.name;
  if (dayCount[cls]?.[day]?.[subKey] != null) {
    dayCount[cls][day][subKey] -= slots.length;
  }

  slots.forEach(slotId => {
    if (timetable[day]?.[slotId]) {
      delete timetable[day][slotId][cls];
      companions.forEach((comp, ci) => {
        const compKey = `${cls}__${comp.stream}`;
        delete timetable[day][slotId][compKey];
        const ct = companionTeachers[ci];
        if (ct && teacherBusy[ct.id]) teacherBusy[ct.id][day].delete(slotId);
      });
    }
    if (leadTeacher && teacherBusy[leadTeacher.id]) {
      teacherBusy[leadTeacher.id][day].delete(slotId);
    }
  });

  task.placed = false;
  task.assignment = null;
}

// ─── MRV SELECTION ────────────────────────────────────────────────────────────

function selectNextTask(tasks, domains, timetable, teacherBusy, dayCount) {
  const unplaced = tasks.filter(t => !t.placed);
  if (!unplaced.length) return null;

  let minCount = Infinity;
  let selected = null;

  for (const task of unplaced) {
    const entries = domains[task.id] || [];
    let validCount = 0;
    // Early exit: once this task's valid-entry count reaches the current
    // best minimum, it can no longer become the new best, so stop scanning
    // its (potentially large) domain early instead of counting it in full.
    for (const entry of entries) {
      if (isValid(task, entry, timetable, teacherBusy, dayCount)) {
        validCount++;
        if (validCount >= minCount) break;
      }
    }
    if (validCount < minCount) {
      minCount = validCount;
      selected = task;
      if (minCount === 0) break; // can't do better than a dead task — bail immediately
    }
  }

  return selected;
}

// ─── BACKTRACKING SEARCH ──────────────────────────────────────────────────────

// A task's validity can only change because of a placement that either
// (a) touches the same class (shares a slot in the timetable grid), or
// (b) uses one of the same teachers (shares the teacherBusy map).
// Every other task's valid-entry count is untouched, so forward-checking
// only needs to re-examine this smaller "affected" set instead of every
// remaining task in the whole schedule.
function isAffected(task, placedTask) {
  if (task.cls === placedTask.cls) return true;
  const placedTeacherIds = new Set(
    [placedTask.leadTeacher, ...placedTask.companionTeachers]
      .filter(Boolean)
      .map(t => t.id)
  );
  if (placedTeacherIds.size === 0) return false;
  if (task.leadTeacher && placedTeacherIds.has(task.leadTeacher.id)) return true;
  return task.companionTeachers.some(t => t && placedTeacherIds.has(t.id));
}

// Cheap, frequent check of the shared wall-clock deadline. Returns true
// once time is up, at which point every open call frame should unwind
// as a plain failure — scheduleLevel() treats that exactly like a normal
// failed attempt and moves on to the greedy best-effort fallback.
function deadlinePassed(budget) {
  budget.checkCounter++;
  if (budget.checkCounter % DEADLINE_CHECK_INTERVAL !== 0) return budget.expired;
  if (Date.now() >= budget.deadline) budget.expired = true;
  return budget.expired;
}

function backtrack(tasks, domains, timetable, teacherBusy, dayCount, budget) {
  if (budget.expired || deadlinePassed(budget)) return false;

  const task = selectNextTask(tasks, domains, timetable, teacherBusy, dayCount);
  if (!task) return true; // all placed — success

  const validEntries = (domains[task.id] || []).filter(entry =>
    isValid(task, entry, timetable, teacherBusy, dayCount)
  );

  // Forward check — if no valid entries, fail immediately
  if (!validEntries.length) return false;

  const affected = tasks.filter(t => !t.placed && t.id !== task.id && isAffected(t, task));

  for (const entry of validEntries) {
    if (deadlinePassed(budget)) return false;

    applyPlacement(task, entry, timetable, teacherBusy, dayCount);

    // Forward check: ensure no affected unplaced task is reduced to zero options
    const forwardOk = affected.every(t =>
      (domains[t.id] || []).some(e => isValid(t, e, timetable, teacherBusy, dayCount))
    );

    if (forwardOk) {
      const result = backtrack(tasks, domains, timetable, teacherBusy, dayCount, budget);
      if (result) return true;
    }

    undoPlacement(task, entry, timetable, teacherBusy, dayCount);
    if (budget.expired) return false;
  }

  return false;
}

// ─── POST-GENERATION VALIDATOR ────────────────────────────────────────────────

function validateOutput(timetable, teacherBusy, teachers) {
  const violations = [];

  // ── Real violation 1: Teacher double-booking ──
  // Check directly in timetable for same teacher in same slot
  DAYS.forEach(day => {
    Object.entries(timetable[day] || {}).forEach(([slotId, slotData]) => {
      const teachersSeen = {};
      Object.values(slotData).forEach(lesson => {
        if (!lesson || !lesson.teacherId) return;
        if (teachersSeen[lesson.teacherId]) {
          violations.push({
            type: 'TEACHER_CLASH',
            severity: 'error',
            message: `Teacher clash: ${lesson.teacherName} is double-booked in slot ${slotId} on ${day}.`,
          });
        }
        teachersSeen[lesson.teacherId] = true;
      });
    });
  });

  // ── Real violation 2: Same stream, same class in same slot ──
  // Different streams sharing a slot is CORRECT and INTENDED (alt groups).
  // Only flag when the SAME stream appears twice for the same class.
  DAYS.forEach(day => {
    Object.entries(timetable[day] || {}).forEach(([slotId, slotData]) => {
      // Only check direct class keys (not companion alt keys like "SS1__Science")
      const classEntries = Object.entries(slotData).filter(([key]) => !key.includes('__'));
      classEntries.forEach(([cls, lesson]) => {
        if (!lesson) return;
        // Check if same class has another entry with same stream in this slot
        const companions = Object.entries(slotData).filter(([key, l]) =>
          key !== cls && l && l.forClass === cls && l.stream === lesson.stream && lesson.stream
        );
        if (companions.length > 0) {
          violations.push({
            type: 'STREAM_CLASH',
            severity: 'error',
            message: `[${cls}] ${lesson.subjectName} and ${companions[0][1].subjectName} are both ${lesson.stream} stream in slot ${slotId} on ${day}.`,
          });
        }
      });
    });
  });

  return violations;
}

// ─── LEVEL SCHEDULER ──────────────────────────────────────────────────────────

function scheduleLevel(level, subjects, teachers, classes, periods, teacherBusy, errors, warnings, deadline) {
  const lessonPeriods = getLessonPeriods(periods);
  const consecutivePairs = buildConsecutivePairs(periods);

  const makeState = () => {
    const s = {};
    DAYS.forEach(d => { s[d] = {}; });
    return s;
  };

  // Clone teacherBusy for restart attempts
  const cloneBusy = busy => {
    const clone = {};
    Object.entries(busy).forEach(([tid, days]) => {
      clone[tid] = {};
      Object.entries(days).forEach(([day, slots]) => {
        clone[tid][day] = new Set(slots);
      });
    });
    return clone;
  };

  for (let attempt = 0; attempt < MAX_RESTARTS; attempt++) {
    const timetable = makeState();
    const attemptBusy = cloneBusy(teacherBusy);
    const tasks = buildTasks(subjects, teachers, classes, level);
    const domains = buildDomains(tasks, lessonPeriods, consecutivePairs);
    const dayCount = {};
    // Wall-clock deadline (spans every restart attempt for this level —
    // JSS and SS each get their own independent budget, see the caller).
    const budget = { deadline, checkCounter: 0, expired: false };

    const success = backtrack(tasks, domains, timetable, attemptBusy, dayCount, budget);

    // Deadline hit mid-attempt — no point burning remaining restarts, jump
    // straight to the greedy best-effort fallback below.
    if (!success && budget.expired && attempt < MAX_RESTARTS - 1) {
      attempt = MAX_RESTARTS - 1;
    }

    if (success) {
      // Merge busy slots back into global map
      Object.entries(attemptBusy).forEach(([tid, days]) => {
        Object.entries(days).forEach(([day, slots]) => {
          slots.forEach(slot => teacherBusy[tid][day].add(slot));
        });
      });

      // Post-generation validation
      const violations = validateOutput(timetable, attemptBusy, teachers);
      violations.forEach(v => warnings.push(v));

      return timetable;
    }

    // Last attempt failed — place what we can (best effort)
    if (attempt === MAX_RESTARTS - 1) {
      errors.push({
        type: 'PARTIAL_GENERATION',
        message: `[${level}] Could not find a fully conflict-free timetable after ${MAX_RESTARTS} attempts. Best partial result shown — violations flagged below.`,
      });

      const timetable2 = makeState();
      const attemptBusy2 = cloneBusy(teacherBusy);
      const tasks2 = buildTasks(subjects, teachers, classes, level);
      const domains2 = buildDomains(tasks2, lessonPeriods, consecutivePairs);
      const dayCount2 = {};

      // ── Best-effort fallback: fill the timetable as completely as
      // possible, breaking lower-priority rules (in priority order) rather
      // than leaving periods blank. Availability and distribution are
      // broken first, since they're just preferences. Only if that still
      // isn't enough does this reach into genuine hard constraints
      // (teacher double-booking, then class/group double-booking, then
      // both) as an absolute last resort — every one of these is reported
      // as a CRITICAL conflict requiring manual review, never silent, and
      // never used in place of an available conflict-free slot. This
      // matches the explicit instruction: a complete timetable with
      // flagged conflicts is more useful than a blank period.
      const RELAXATION_TIERS = [
        { avail: true, dist: true, teacher: true, cls: true },    // fully compliant
        { avail: false, dist: true, teacher: true, cls: true },   // break staff availability
        { avail: true, dist: false, teacher: true, cls: true },   // break distribution rules
        { avail: false, dist: false, teacher: true, cls: true },  // break both of the above
        { avail: false, dist: false, teacher: false, cls: true }, // + allow teacher double-booking — CRITICAL
        { avail: false, dist: false, teacher: true, cls: false }, // + allow class/group double-booking instead — CRITICAL
        { avail: false, dist: false, teacher: false, cls: false },// absolute last resort — allow both
      ];

      // Find what's already using this teacher at this day/slot (for a
      // different class) so a teacher-clash violation can name exactly
      // who's being double-booked with what.
      function findTeacherConflict(day, slotId, teacherId, excludeCls) {
        const bucket = timetable2[day]?.[slotId];
        if (!bucket) return null;
        for (const [key, lesson] of Object.entries(bucket)) {
          if (lesson.teacherId === teacherId && lesson.forClass !== excludeCls) {
            return { cls: lesson.forClass, subject: lesson.subjectName };
          }
        }
        return null;
      }

      function reportRelaxation(task, entry, tier) {
        if (!tier.avail) {
          const violatingTeachers = [task.leadTeacher, ...task.companionTeachers]
            .filter(t => t?.unavailableDays?.includes(entry.day));
          violatingTeachers.forEach(t => {
            errors.push({
              type: 'AVAILABILITY_VIOLATION',
              severity: 'violation',
              message: `⚠ Staff availability conflict: ${t.name} is unavailable on ${entry.day}, but was assigned ${task.lead.name} for ${task.cls} on ${entry.day} (${entry.slots.join(', ')}) because no conflict-free alternative existed and leaving the period blank would waste usable time.`,
              staff: t.name,
              rule: `Unavailable on ${entry.day}`,
              subject: task.lead.name,
              class: task.cls,
              day: entry.day,
              periods: entry.slots,
              reason: 'No slot honouring this rule was available; placing here avoided an otherwise-unnecessary blank period.',
            });
          });
        }
        if (!tier.dist) {
          errors.push({
            type: 'DISTRIBUTION_VIOLATION',
            severity: 'violation',
            message: `⚠ Distribution preference broken: ${task.lead.name} for ${task.cls} placed on ${entry.day} (${entry.slots.join(', ')}), exceeding the preferred once/twice-per-day spread for this subject, to avoid leaving the period blank.`,
            staff: null,
            rule: 'Preferred per-day subject spread',
            subject: task.lead.name,
            class: task.cls,
            day: entry.day,
            periods: entry.slots,
            reason: 'No slot within the preferred daily distribution was available; placing here avoided an otherwise-unnecessary blank period.',
          });
        }
        if (!tier.teacher) {
          [task.leadTeacher, ...task.companionTeachers].filter(Boolean).forEach(t => {
            entry.slots.forEach(slotId => {
              const conflict = findTeacherConflict(entry.day, slotId, t.id, task.cls);
              if (conflict) {
                errors.push({
                  type: 'TEACHER_CLASH_VIOLATION',
                  severity: 'critical',
                  message: `🔴 CRITICAL: ${t.name} double-booked on ${entry.day} (${slotId}) — teaching ${task.lead.name} for ${task.cls} and ${conflict.subject} for ${conflict.cls} at the same time. This needs manual resolution.`,
                  staff: t.name,
                  rule: 'Teacher cannot teach two classes at once',
                  subject: task.lead.name,
                  class: task.cls,
                  day: entry.day,
                  periods: [slotId],
                  reason: `No slot free of every other rule existed for this teacher; placed here to keep the timetable complete rather than leave ${task.cls} blank, but this genuinely needs your manual review — ${t.name} cannot really be in both places.`,
                });
              }
            });
          });
        }
        if (!tier.cls && task.conflicts?.length) {
          task.conflicts.forEach(c => {
            errors.push({
              type: 'CLASS_CLASH_VIOLATION',
              severity: 'critical',
              message: `🔴 CRITICAL: ${c.cls} double-booked on ${c.day} (${c.slotId}) — both ${c.newSubject} and ${c.existingSubject} (with ${c.existingTeacher}) are scheduled at the same time. This needs manual resolution.`,
              staff: null,
              rule: 'A class cannot have two subjects at once',
              subject: c.newSubject,
              class: c.cls,
              day: c.day,
              periods: [c.slotId],
              reason: `No slot free of every other rule existed for this class; placed here to keep the timetable complete rather than leave a period blank, but this genuinely needs your manual review.`,
            });
          });
        }
      }

      // Try every relaxation tier in priority order; place at the first
      // tier that yields a valid slot and report exactly what was broken
      // to get there (nothing, if the first tier already worked).
      function placeWithRelaxation(t, domain) {
        for (const tier of RELAXATION_TIERS) {
          const entry = domain.find(e => isValid(t, e, timetable2, attemptBusy2, dayCount2, tier.avail, tier.dist, tier.teacher, tier.cls));
          if (entry) {
            applyPlacement(t, entry, timetable2, attemptBusy2, dayCount2);
            reportRelaxation(t, entry, tier);
            return true;
          }
        }
        return false;
      }

      // Single-period entries for every day, used both for normal single
      // tasks and as the fallback split target for a double that can't be
      // placed as a consecutive pair anywhere.
      const singleEntryPool = shuffle(
        DAYS.flatMap(day => (lessonPeriods[day] || []).map(slot => ({ day, slots: [slot.id] })))
      );

      tasks2.sort((a, b) => {
        const rank = p => p === 'Require' ? 0 : p === 'Prefer' ? 1 : 2;
        return rank(a.lead.doublePolicy) - rank(b.lead.doublePolicy);
      });

      tasks2.forEach(task => {
        if (task.placed) return;

        if (placeWithRelaxation(task, domains2[task.id] || [])) return;

        // Even fully relaxed, no consecutive pair exists anywhere for this
        // double. Rather than leave both periods blank, split it into two
        // independent single placements — each still goes through every
        // relaxation tier (up to and including the critical last-resort
        // ones), and the broken "must be consecutive" preference is
        // reported.
        if (task.isDouble) {
          const half1 = { ...task, id: task.id + '__split1', isDouble: false, placed: false };
          const half2 = { ...task, id: task.id + '__split2', isDouble: false, placed: false };
          // Re-apply the same preferred-period-first ordering used in
          // buildDomains, so a split-off single still tries the subject's
          // preferred periods before anything else.
          const prefs = task.preferredPeriods || [];
          const pool = prefs.length
            ? [...singleEntryPool.filter(e => prefs.includes(e.slots[0])), ...singleEntryPool.filter(e => !prefs.includes(e.slots[0]))]
            : singleEntryPool;
          const placed1 = placeWithRelaxation(half1, pool);
          const placed2 = placeWithRelaxation(half2, pool);
          if (placed1 && placed2) {
            errors.push({
              type: 'DOUBLE_PERIOD_VIOLATION',
              severity: 'violation',
              message: `⚠ Double-period requirement broken: ${task.lead.name} for ${task.cls} could not be placed as a consecutive double anywhere, so it was split into separate single periods to avoid leaving the time blank.`,
              staff: task.leadTeacher?.name || null,
              rule: 'Double period must be consecutive',
              subject: task.lead.name,
              class: task.cls,
              day: null,
              periods: [half1.assignment?.slots, half2.assignment?.slots].flat().filter(Boolean),
              reason: 'No consecutive pair was available anywhere in the week for this subject.',
            });
            return;
          }
          // With the full tier list now reaching all the way to "allow
          // any conflict", a single placement failing here means every
          // physical slot in the week for this class is already doubly
          // occupied — truly exhausted, not just contended.
        }

        errors.push({
          type: 'UNPLACED',
          message: `[${level}] Could not place ${task.lead.name} for ${task.cls} — every physical slot in the week for this class is already occupied, even allowing conflicts. This means there are more required periods than the week has room for.`,
        });
      });

      Object.entries(attemptBusy2).forEach(([tid, days]) => {
        Object.entries(days).forEach(([day, slots]) => {
          slots.forEach(slot => teacherBusy[tid][day].add(slot));
        });
      });

      return timetable2;
    }
  }

  return makeState();
}

// ─── MAIN EXPORT ──────────────────────────────────────────────────────────────

export function generateBothTimetables({ jssSubjects, ssSubjects, teachers, classes }, periods) {
  const errors = [];
  const warnings = [];

  // ── Pre-generation validation: every subject must have a teacher ──
  const missing = [];
  [...jssSubjects, ...ssSubjects].forEach(sub => {
    const has = teachers.some(t =>
      t.subjects.some(ts =>
        (ts.id === sub.id || ts.name === sub.name) && ts.level === sub.level
      )
    );
    if (!has) missing.push(`${sub.name} (${sub.level})`);
  });

  if (missing.length > 0) {
    return {
      jssTimetable: null,
      ssTimetable: null,
      errors: missing.map(s => ({
        type: 'MISSING_TEACHER',
        message: `No teacher assigned for ${s}. Assign a teacher before generating.`,
        blocking: true,
      })),
      warnings: [],
      blocked: true,
    };
  }

  // ── Shared teacher busy map — the ONLY bridge between JSS and SS ──
  const teacherBusy = {};
  teachers.forEach(t => {
    teacherBusy[t.id] = {};
    DAYS.forEach(d => { teacherBusy[t.id][d] = new Set(); });
  });

  const jssClasses = classes.filter(isJuniorClass);
  const ssClasses = classes.filter(c => !isJuniorClass(c));

  // Each level gets its OWN full time budget rather than sharing one pool.
  // JSS runs first; if it used a shared deadline, a contended JSS schedule
  // (many classes, heavy staff-unavailability) could burn most or all of
  // the budget before SS even starts, starving SS's backtracking search
  // and forcing it straight into the cruder greedy fallback — producing
  // far worse SS results for no reason related to SS's own difficulty.
  // Worst case with two independent budgets is ~2×TOTAL_TIME_BUDGET_MS,
  // still comfortably under a minute.
  const jssDeadline = Date.now() + TOTAL_TIME_BUDGET_MS;

  // Schedule JSS first — teacherBusy carries over to SS
  let jssTimetable = null;
  if (jssClasses.length > 0 && jssSubjects.length > 0) {
    jssTimetable = scheduleLevel(
      'JSS', jssSubjects, teachers, jssClasses, periods, teacherBusy, errors, warnings, jssDeadline
    );
  }

  // Fresh deadline computed now (after JSS finished), not reused from
  // generation start, so SS always gets its own full budget regardless
  // of how long JSS took.
  const ssDeadline = Date.now() + TOTAL_TIME_BUDGET_MS;

  // Schedule SS — teachers already busy from JSS are respected
  let ssTimetable = null;
  if (ssClasses.length > 0 && ssSubjects.length > 0) {
    ssTimetable = scheduleLevel(
      'SS', ssSubjects, teachers, ssClasses, periods, teacherBusy, errors, warnings, ssDeadline
    );
  }

  return {
    jssTimetable, ssTimetable, errors, warnings, blocked: false,
    violationCount: errors.filter(e => e.severity === 'violation').length,
    criticalCount: errors.filter(e => e.severity === 'critical').length,
  };
}
