/**
 * NEMSEC EduOS — Class Level Classification v1.0
 * Single source of truth for "is this class Junior Secondary or Senior
 * Secondary". Previously this check was duplicated independently in
 * timetableEngine.js, Step8Timetable.jsx, Step7Validate.jsx, and
 * Step6Teachers.jsx as a naive `.includes('JSS')` substring check, which
 * fails on the very common short form "JS1"/"JS2"/"JS3" (no second S) —
 * silently misclassifying it as Senior Secondary. Fixing it in only one
 * of those four places left the bug alive in the rest, which is exactly
 * what happened. Import isJuniorClass from here everywhere instead of
 * re-implementing the check.
 * Copyright © NEMSEC. All Rights Reserved.
 */

/**
 * Returns true if a class name should be treated as Junior Secondary.
 * Matches "J" + "S" + optional second "S" + a digit — so JSS1, JS1,
 * "JSS 1", "JS 1", "J.S.S 1" all match, while SS1/SS2/SS3 (which don't
 * start with J at all) correctly do not.
 */
export function isJuniorClass(className) {
  const norm = (className || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^JSS?\d/.test(norm) || norm.includes('JUNIOR');
}

export function splitByLevel(classes) {
  const jss = classes.filter(isJuniorClass);
  const ss = classes.filter(c => !isJuniorClass(c));
  return { jss, ss };
}
