# NEMSEC EduOS v1.9.9.1
## School Timetable Management System

Copyright © NEMSEC. All Rights Reserved.

---

## Changelog

### v1.9.9.1
- **Priority change: completeness now always wins over avoiding conflicts.** The generator will no longer leave a period blank because a rule couldn't be satisfied. Fallback order when a perfect schedule isn't possible: break staff availability → break distribution preferences (max 2/day, one-per-day spread) → allow a teacher to be double-booked → allow a class/group to have two things scheduled at once → both. The last two are reported as **Critical Conflicts** (red, distinct from the softer orange violations) with the exact staff/classes/day/period, since they genuinely need manual review — and they now render directly in the timetable grid with a conflict marker, not just in the violations list.
- **New: preferred periods per subject.** Subject Configuration now has a "Preferred Periods" column — pick specific period slots (e.g. Mon P1) a subject should preferably land in. This is a soft preference only: the generator tries it first, but a timetable is never left incomplete because a preference couldn't be honored, and unmet preferences aren't reported as violations.
- **Fixed the same "JSS" substring bug in three more places it had silently spread to** (Step6Teachers, Step7Validate, Step8Timetable) by extracting the classifier into one shared `utils/classLevel.js`, used everywhere now.

### v1.9.9
- **Correction to v1.9.8's group feature — misread the requirement.** "Groups" were mistakenly implemented as configurable *streams* (i.e. made Science/Arts/Commercial admin-editable), which was wrong and has been fully reverted: streams are fixed exactly as before.
- **Implemented what was actually asked for:** Timetable Groups — a separate, orthogonal concept — are now fully admin-configurable. A group (e.g. "Group 1", "Group 3") is a set of subjects that run simultaneously and share one period count, regardless of which stream each subject belongs to (e.g. Group 1: Physics/Science + Government/Arts + Accounting/Commercial). Admins can create, rename, and delete groups, and assign any stream-tagged subject to any group, from the Subject Configuration screen.
- This is built on the `altGroup` mechanism that already existed in the engine — the generator's simultaneous-scheduling logic was already correct and needed no changes. Only the admin-facing management UI was added.
- Verified end-to-end with the exact example from the spec (Group 1: Physics/Government/Accounting; a new custom Group 3: Biology/History) — both groups generate with their members correctly placed in the same slot every time, independent of each other, with zero errors.
- Group assignment stays gated to stream-tagged subjects (not Core): Core means "the whole class together," so it has no parallel counterpart to run alongside, and the engine's hard rule that Core never shares a slot would otherwise be silently bypassable through group membership.

### v1.9.8
- **Critical correction:** the v1.9.6 performance fix had been applied to a stale, unused duplicate copy of the frontend (`frontend/*.jsx`) instead of the copy the app actually runs (`frontend/src/*.jsx`), so it never took effect. Consolidated the project to a single source of truth (`frontend/src/`) and removed the dead duplicate tree so this can't happen again. The v1.9.6 performance/timeout fix is now correctly applied to the live engine.
- **Fixed — staff availability was not enforced (major defect):** a teacher's `unavailableDays` was captured in the UI but never read by the generator. It is now a hard constraint through the entire search. If (and only if) no valid schedule exists without it, the generator relaxes it as an explicit, minimal, last resort — one violation at a time, only for the specific lesson that has no alternative — and reports it clearly in the UI: staff member, rule broken, subject/class/day/period affected, and why. Verified against realistic scenarios: a teacher unavailable one day is never scheduled that day when any alternative exists; when a perfect schedule is mathematically impossible, violations are kept to the true minimum instead of being scattered arbitrarily.
- **Senior Secondary subject groups are now fully configurable:** admins can add, rename, and delete groups (e.g. Science/Arts/Commercial) from the Subject Configuration screen — no longer hard-coded. Deleting a group safely moves its subjects back to Core rather than leaving them pointing at something that no longer exists. Renaming updates every subject tagged with that group automatically.
- **Fixed group-selector bug:** clicking "Core" after selecting a stream (e.g. Science) previously required clicking the active stream again first to deselect it — it silently failed to actually clear the stream due to two separate state updates racing against each other. It's now a single atomic update; switching directly between any group (including Core) works in one click, as expected of a normal single-selection control.
- Timetable views (Step 8) now use a dynamic color palette for group badges instead of a hard-coded Science/Arts/Commercial map, so newly-created groups display correctly too.

### v1.9.7
- Fixed: backend crashed on startup with `Error: Cannot find module 'multer'`, which meant the server never came up and every login attempt failed (`/api/auth/status` returning `ECONNREFUSED`, shown in the app as a JSON parsing error).
- Root cause: `backend/server.js` had a leftover `require('multer')` and `require('sharp')` from an earlier version of the logo-upload endpoint. Neither package was actually used anywhere (the logo is stored as base64 directly in the database) nor declared in `backend/package.json`, so the server crashed the instant it loaded that file.
- Removed both dead imports. No new dependencies added.

### v1.9.6
- Fixed: timetable generation could hang indefinitely ("keeps loading, never finishes") on real-world data with tight teacher/period constraints.
- Optimized the backtracking search engine (`frontend/engine/timetableEngine.js`): O(1) incremental day-count checks, narrower forward-checking scope, early-exit MRV selection.
- Added a hard 12-second wall-clock budget for the whole generation. If the search can't finish in time, it now falls back to the existing best-effort placer and reports exactly which subject/class combos couldn't be placed, instead of freezing.

---

## Setup & Run

### First time only — install dependencies:
```
cd frontend && npm install
cd ../backend && npm install
```

### Start the app:
```
cd ..  (back to root)
node scripts/start.js
```

The app will print your network address:
```
Local:    http://localhost:5173
Network:  http://192.168.x.x:5173
```

Share the **Network** address with teachers and sub-admins on the same WiFi.

---

## First Login
Open the app and click **Create Account** to set up the master administrator account.

---

## Adding Users (Teachers / Sub-Admins)
1. Log in as master admin
2. Go to **User Management** tab
3. Click **Add User**
4. Choose role: Teacher or Sub-Admin
5. For teachers, link the account to a teacher from the timetable
6. Share their email and password — they log in from any device on the same WiFi

---

## Data Location
Database file: `backend/data/nemsec.db`
Back this file up regularly to avoid data loss.
