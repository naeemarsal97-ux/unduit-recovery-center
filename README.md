# Unduit Recover — Employee Asset Recovery Center (prototype)

**Know what is coming back, identify what is at risk and take action before devices are lost.**

A clickable MVP for Brightline's IT Manager (Maya): see every leaver's device recovery, spot risk early, know who owns the next step, and act — without spreadsheets. React 18 + TypeScript + Vite. No backend, auth or real integrations; all external operations are simulated.

## Run locally
Requires Node 18+.
```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 31 domain tests (vitest)
npm run build    # type-check + production build -> dist/
npm run preview  # serve the production build at http://localhost:4173
```

## Deploy (Netlify)
`netlify.toml` holds the settings: build `npm run build`, publish `dist`, Node 20, an SPA fallback to `index.html`, long caching for hashed assets and basic security headers. No environment variables are needed.

- **From Git:** push this folder to GitHub, then in Netlify choose *Add new site → Import an existing project* and pick the repo. The settings are read from `netlify.toml`.
- **Drag and drop:** run `npm run build`, then drag the `dist/` folder onto app.netlify.com/drop.
- **CLI:** `npx netlify-cli deploy --prod` from this folder.

The written deliverables (PDFs) are in `docs/` and are not part of the deployed site.

## The key decision: stage and flags are separate
Each recovery has **one stage** (where the device is in the journey) and **any number of flags** (what is wrong). Maya's spreadsheet has one "Status" column, so Kevin Lee shows "Assigned" while really he's 46 days late and ignoring emails. Keeping stage and flags apart lets a recovery be "Kit delivered" *and* "Unresponsive", and Maya sees both.

### Stages
| # | Stage | Meaning |
|---|---|---|
| 0 | Upcoming | Last day is in the future; recovery is scheduled |
| 1 | Not started | The person has left and no kit has been sent |
| 2 | Kit sent | Recovery kit is on its way to the employee |
| 3 | Kit delivered | Employee has the kit; waiting for them to ship it back |
| 4 | In transit | Device is on its way back to the warehouse |
| 5 | Received | Device is at the warehouse and inspected |
| 6 | Complete | Wiped and restocked, recycled, or written off |

Unduit's internal steps (wipe, refurbish, restock) are folded into Complete. Maya's question is "is it back?" Devices held by a repair vendor are outside the journey (stage "—"); they carry the *Not a leaver return* flag.

### Flags
| Flag | Triggers when | Severity |
|---|---|---|
| Missing address | No ship-from address, so no kit can be sent | 🔴 Blocked |
| Missing contact | No (valid) personal email, so the employee can't be reached | 🔴 Blocked |
| Start overdue | Last day has passed and no kit has been sent | 🟠 Action |
| Not shipped back | Kit delivered more than 7 days ago and nothing has shipped | 🟠 Action |
| Unresponsive | 3+ reminders sent with no reply | 🔴 Urgent |
| 30+ days | More than 30 days since last day and the device isn't received (likely ~$1,500 loss) | 🔴 Urgent |
| Damaged | Arrived damaged; needs a decision: repair, charge the employee, or write off | 🟠 Action |
| Not a leaver return | Device isn't with the employee (e.g. at a repair vendor) | 🔵 Review |
| Escalated | Escalation recorded (informational; other flags stay) | ⚪ Info |

**International** (UK, Germany, Brazil, Pakistan, Canada) is a **tag, not a flag**. It means longer timelines and customs paperwork, not that something is wrong. When a person is blocked, *Start overdue* is suppressed so the fix (add contact info) is the single clear action.

### Seed data mapped (today = 1 Dec 2026)
| ID | Name | Days since last day | Stage | Flags |
|---|---|---|---|---|
| E1006 | Kevin Lee | 46 | Kit sent (assumed) | 🔴 Unresponsive, 🔴 30+ days |
| E1008 | Mark Ellis | 13 | Not started | 🔴 Missing contact |
| E1010 | Omar Farouk | 7 | Not started | 🔴 Missing address |
| E1004 | Tom Becker | 16 | Not started | 🟠 Start overdue · 🌍 |
| E1002 | James Ortiz | 11 | Kit delivered | 🟠 Not shipped back (9 days since delivery) |
| E1003 | Priya Nair | 6 | Not started | 🟠 Start overdue · 🌍 |
| E1009 | Lina Haddad | 5 | Not started | 🟠 Start overdue (2 devices) |
| E1005 | Ana Souza | 4 | Not started | 🟠 Start overdue · 🌍 |
| E1001 | Sara Malik | 3 | Not started | 🟠 Start overdue |
| E1007 | Fatima Khan | 2 | Not started | 🟠 Start overdue · 🌍 |
| E1013 | Hannah Wu | 1 | Received | 🟠 Damaged (screen cracked) |
| E1011 | Grace Kim | 9 | — | 🔵 Not a leaver return (repair vendor since 10 Nov) |
| E1012 | Daniel Roy | –11 (leaves 12 Dec) | Upcoming | — · 🌍 |

**Day one for Maya:** 3 urgent (Kevin, Mark, Omar) · 8 need action (James, Hannah and six leavers with no kit sent, 9 devices) · 1 to review (Grace) · 1 upcoming (Daniel). Triage cards count people; Outstanding counts devices (11).

### Data cleaning decisions
- **Tom Becker (E1004):** two rows with the same serial and an email differing only in case. Merged into one record.
- **Lina Haddad (E1009):** two rows, two different devices. One person, two devices, one kit; each device is tracked independently. Whether the monitor is worth the shipping cost is a question for Maya.
- **Department** is not in the assessment seed. Fictional sample departments (`SAMPLE_DEPARTMENTS` in `src/data/seed.ts`) are attached separately so the original CSV stays verbatim; they power department display and search.
- **"Assigned"** means nothing has started, so it maps to Not started (Upcoming for Daniel).
- **Grace Kim (E1011):** the device is already out of her hands, so this is a repair-vendor handoff routed to Review, not a kit to send.
- **Kevin Lee (E1006):** the notes mention reminders but not whether a kit was sent. **Assumed Kit sent**, with no invented dates. The UI marks the assumption everywhere (dashed "?" badge, "Assumed · not confirmed" step, explanation in the drawer). This is a question for Maya. *Note:* the original brief asked for Kevin to stay Unknown; this mapping deliberately departs from that and makes the assumption visible instead.

### Product insight: kits should go out before the last day
Six people left with no kit sent, because kits only go out after the last day. The workspace shows this pattern in a banner. Upcoming leavers can start recovery **5 days before** their last day: Daniel's kit window opens 7 Dec for a 12 Dec departure.

## What's implemented
- **Workspace:** header with Start recovery CTA and Brightline / Maya context. Five clickable cards (Urgent, Needs action, To review, Upcoming, Outstanding devices) filter the table, which sits directly below. (An earlier Recommended actions panel was removed; the table's Next action column carries the same guidance.)
- **Table:** employee-grouped with expandable devices; Stage (with dashed progress), Flags, International tag, Next action. Missing email/address shows a single **Edit contact** action that opens the details drawer with the contact form in edit mode. Tabs, scoped search (name, ID, department, email, country, address, device, serial), flag and stage filters, clear-filters; urgency sort (tier, then days since last day).
- **Details drawer:**
  - Editable contact and an independent device selector.
  - Issue, flags, next action and owner.
  - Assumed-stage callout and the 30-day target bar.
  - Journey stepper (done / done-date-unknown / assumed / current / pending) and activity history.
  - Demo-only progression.
- **Start recovery drawer:** one kit for the selected devices → **Kit sent**. Validated contact edits, an ineligibility reason for each device, revalidation and duplicate prevention. Upcoming leavers become eligible inside the 5-day window.
- **Dialogs:**
  - Add email / address, Send reminder (3 → Unresponsive), Escalate (optional note).
  - Decide on damage (Repair / Charge the employee / Write off; stays Received).
  - Confirm vendor handoff (stays with vendor), Reset.
- **Persistence & demo:** localStorage. "Simulate next recovery event" walks Kit sent → Kit delivered → In transit → Received → Complete; Complete is blocked until a damage decision is recorded. Reset restores the seed.

## Assumptions (prototype, not verified Unduit policy)
- Reference date fixed at **1 Dec 2026**; in-app actions are dated with it.
- Thresholds: Not shipped back > 7 days after delivery; Unresponsive at 3 reminders; 30+ days = more than 30 days since last day without receipt; pre-departure kit window = 5 days.
- Personal email, country and address are required to send a kit.
- Owners are proposed responsibilities: IT Manager, Unduit, Logistics provider, Former employee, Internal team, Repair vendor.

## Proposed success metrics (targets, not results)
- **Primary:** 30-day laptop non-return rate on matured departure cohorts (excludes devices not held by the leaver). Baseline ~25% → target ≤15% within 90 days.
- **Leading:** % of eligible laptop recoveries with a kit sent by the last day (pre-departure) or within 48h of it. Baseline unknown → target ≥90%.

## Demo limitations
- No real emails, kits, carriers, warehouse or HRIS; reminders, escalations, decisions and transitions are simulated and labelled.
- State lives in this browser's localStorage only.
- There's no way to record an employee reply or mark a device lost, and no bulk start across employees.

## QA — tests actually executed
**Automated** (`npm test`, 30 passing):
- Normalisation counts and Tom/Lina handling.
- Kevin's assumption is flagged with no invented dates or events.
- Every seed device's stage and flags match the mapping table.
- International is a tag; day-one triage counts (3 / 8 / 9 devices / 1 / 1; 11 outstanding); urgency order; Daniel's 7 Dec kit window.
- Recommendation membership.
- Workflows:
  - Sara start → Kit sent with duplicate prevented; Lina's devices stay independent.
  - Mark/Omar are blocked until valid info, and a contact edit doesn't start recovery.
  - Daniel, Grace, Hannah and Kevin can't start.
  - James: a reminder keeps Not shipped back, and 3 reminders → Unresponsive → Escalate.
  - Kevin's escalation keeps his flags and blocks a duplicate.
  - Hannah's decision keeps Received; Grace's confirmation keeps the vendor stage.
  - Demo transitions valid/invalid.

**Manual, in the browser (after this rework):**
- Cards read 3 / 8 (9 devices) / 1 / 1 / 11, and the pattern banner shows "6 people left before a kit was sent".
- Table rows and flags match the mapping, including 🌍 tags. Recommendation groups are in tier order.
- Hannah → Charge the employee: Needs action drops 8→7 and she stays Received. Grace → Confirm handoff: To review drops 1→0.
- Kevin's drawer shows the assumed-stage callout, the dashed "?" step, and "Day 46 of 30 · 16 days over".

Earlier-round manual checks (start, demo progression, contact validation, persistence, search, filters, reset, 375px layout) were run on the previous model and not repeated in full. Not tested: screen readers, other browsers, a hosted deployment.

## AI-assisted build log (genuine issues found and fixed)
1. `store.run` read the action result inside a lazy `setState` updater, so messages could be lost. It now computes synchronously from a ref.
2. Dialog initial focus went to the close button (a selector list returns document order). It now checks selectors in priority order.
3. The "Investigate" action was wrongly labelled as an Escalate button. Removed (later superseded by the stage/flag model).
4. Lina's monitor sorted before her laptop. Laptops now sort first.
5. Long recommendation groups pushed the table off-screen. Each group now shows 3 items with "Show N more".
6. The escalation note rendered with a double period, and the checkboxes had no accessible name. Both fixed.
7. Reworked to the stage + flag model. The persisted state version was bumped (v2), so old browser data is discarded instead of being misread.

See `DESIGN_NOTES.md` for design sources and assumptions.
