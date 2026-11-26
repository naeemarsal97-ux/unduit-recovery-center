import { REFERENCE_DATE } from './constants';
import { normalizeEmail } from './normalize';
import { DAMAGE_DECISION_LABEL, DEMO_NEXT, deriveDeviceView, isValidEmail, STAGE_LABEL } from './rules';
import type { ActivityEvent, AppState, DamageDecision, EventSource } from './types';

/**
 * Pure state transitions. Each returns a new state or an error; nothing mutates.
 * Every action re-validates against current state (prevents duplicates / stale UI).
 * All external operations (emails, kits, shipping) are simulated.
 */
export type Result = { ok: true; state: AppState; message: string } | { ok: false; error: string };

const ok = (state: AppState, message: string): Result => ({ ok: true, state, message });
const fail = (error: string): Result => ({ ok: false, error });
const clone = (s: AppState): AppState => structuredClone(s);

function log(s: AppState, e: Omit<ActivityEvent, 'id' | 'seq' | 'date' | 'source'> & { source?: EventSource; date?: string | null }) {
  s.seq += 1;
  s.events.push({ date: REFERENCE_DATE, source: 'user', ...e, id: `ev-${s.seq}`, seq: s.seq });
}

export interface ContactInput {
  email?: string | null;
  address?: string | null;
  country?: string | null;
}

/** Validate & save contact information. Does NOT start a recovery. */
export function updateContact(state: AppState, employeeId: string, input: ContactInput): Result {
  if (!state.employees[employeeId]) return fail('Employee not found');
  const s = clone(state);
  const e = s.employees[employeeId];
  const changes: string[] = [];
  if (input.email !== undefined) {
    const email = normalizeEmail(input.email);
    if (!isValidEmail(email)) return fail('Enter a valid personal email address (e.g. name@example.com).');
    if (email !== e.email) {
      changes.push(e.email ? 'personal email updated' : 'personal email added');
      e.email = email;
    }
  }
  if (input.address !== undefined) {
    const addr = (input.address ?? '').trim().replace(/\s+/g, ' ');
    if (!addr) return fail('Ship-from address cannot be empty.');
    if (addr !== e.address) {
      changes.push(e.address ? 'ship-from address updated' : 'ship-from address added');
      e.address = addr;
    }
  }
  if (input.country !== undefined) {
    const c = (input.country ?? '').trim();
    if (!c) return fail('Country cannot be empty.');
    if (c !== e.country) {
      changes.push('country updated');
      e.country = c;
    }
  }
  if (!changes.length) return ok(state, 'No changes to save');
  const text = changes.join(', ');
  log(s, { employeeId, serial: null, title: 'Contact information updated', detail: text.charAt(0).toUpperCase() + text.slice(1) + '.' });
  return ok(s, `Contact details saved for ${e.name}`);
}

/** Start recovery: one kit for the selected devices; stage moves to Kit sent. */
export function startRecovery(state: AppState, employeeId: string, serials: string[], contact?: ContactInput): Result {
  if (!serials.length) return fail('Select at least one device.');
  let s = state;
  if (contact) {
    const res = updateContact(s, employeeId, contact);
    if (!res.ok) return res;
    s = res.state;
  }
  for (const serial of serials) {
    const d = s.devices[serial];
    if (!d || d.employeeId !== employeeId) return fail('Selected device does not belong to this employee.');
    const v = deriveDeviceView(s, serial);
    if (!v.eligibility.eligible) {
      return fail(`${d.name} (${serial}) cannot start recovery: ${[...v.eligibility.hardReasons, ...v.eligibility.fixableReasons].join('; ')}`);
    }
  }
  const next = clone(s);
  const emp = next.employees[employeeId];
  const preDeparture = emp.lastDay > REFERENCE_DATE;
  for (const serial of serials) {
    const r = next.recoveries[serial];
    r.stage = 'kit_sent';
    r.kitSentOn = REFERENCE_DATE;
    log(next, {
      employeeId,
      serial,
      title: preDeparture ? 'Recovery started (pre-departure kit)' : 'Recovery started — kit sent',
      detail: `Started by Maya (IT Manager). One kit for ${serials.length > 1 ? `${serials.length} devices` : 'this device'}; return instructions to ${emp.email}. (Simulated)`,
    });
  }
  const names = serials.map((x) => next.devices[x].name).join(' and ');
  return ok(next, `Kit sent for ${names}. Next: logistics delivers the kit.`);
}

export function sendReminder(state: AppState, serial: string): Result {
  const v = deriveDeviceView(state, serial);
  if (!['kit_sent', 'kit_delivered'].includes(v.recovery.stage) || !v.outstanding) {
    return fail(`Reminders apply once a kit is with the employee (current stage: ${STAGE_LABEL[v.recovery.stage]}).`);
  }
  if (!v.employee.email) return fail('Add a personal email before sending a reminder.');
  const s = clone(state);
  const r = s.recoveries[serial];
  r.remindersSent += 1;
  const total = r.remindersBeforeImport + r.remindersSent;
  log(s, { employeeId: v.employee.id, serial, title: `Reminder sent (#${total})`, detail: `Return reminder emailed to ${v.employee.email}. (Simulated — no email sent)` });
  return ok(s, `Reminder sent to ${v.employee.name}. Still flagged until the device ships.`);
}

export function escalate(state: AppState, serial: string, note: string): Result {
  const v = deriveDeviceView(state, serial);
  if (v.recovery.escalatedOn) return fail(`Already escalated on ${v.recovery.escalatedOn}. Duplicate escalation prevented.`);
  if (!v.outstanding) return fail('Only outstanding recoveries can be escalated.');
  const s = clone(state);
  s.recoveries[serial].escalatedOn = REFERENCE_DATE;
  s.recoveries[serial].escalationNote = note.trim() || null;
  log(s, { employeeId: v.employee.id, serial, title: 'Escalation recorded', detail: note.trim() ? `Note: ${note.trim()}` : 'No note added.' });
  return ok(s, `Escalation recorded for ${v.employee.name}. The device stays outstanding until it is received.`);
}

export function decideDamage(state: AppState, serial: string, decision: DamageDecision): Result {
  const r = state.recoveries[serial];
  if (!r.damage || (r.stage !== 'received' && r.stage !== 'complete')) return fail('No reported damage to decide on.');
  if (r.damageDecision) return fail('A decision has already been recorded.');
  const s = clone(state);
  s.recoveries[serial].damageDecision = decision;
  log(s, { employeeId: s.devices[serial].employeeId, serial, title: `Damage decision: ${DAMAGE_DECISION_LABEL[decision]}`, detail: `Reported damage: ${r.damage}. Device stays Received; Unduit proceeds accordingly. (Simulated)` });
  return ok(s, `Decision recorded: ${DAMAGE_DECISION_LABEL[decision]}. Device stays Received with damage on record.`);
}

export function confirmVendor(state: AppState, serial: string): Result {
  const r = state.recoveries[serial];
  if (r.stage !== 'vendor') return fail('Device is not held by a repair vendor.');
  if (r.vendorConfirmed) return fail('Vendor handoff already confirmed.');
  const s = clone(state);
  s.recoveries[serial].vendorConfirmed = true;
  log(s, { employeeId: s.devices[serial].employeeId, serial, title: 'Vendor handoff confirmed', detail: 'Device remains with the repair vendor; no kit needed.' });
  return ok(s, 'Vendor handoff confirmed. Device remains with the repair vendor.');
}

/** Demo-only: advance a device one step along the journey. */
export function simulateNext(state: AppState, serial: string): Result {
  const r = state.recoveries[serial];
  const step = DEMO_NEXT[r.stage];
  if (!step) return fail(`No simulated event available from "${STAGE_LABEL[r.stage]}".`);
  if (r.stage === 'received' && r.damage && !r.damageDecision) return fail('Decide on the damage before completing.');
  const s = clone(state);
  const nr = s.recoveries[serial];
  nr.stage = step.to;
  nr.stageAssumed = null; // a recorded event replaces any assumption
  if (step.to === 'kit_delivered') nr.kitDeliveredOn = REFERENCE_DATE;
  if (step.to === 'in_transit') nr.returnShippedOn = REFERENCE_DATE;
  if (step.to === 'received') nr.receivedOn = REFERENCE_DATE;
  if (step.to === 'complete') nr.completedOn = REFERENCE_DATE;
  log(s, { employeeId: s.devices[serial].employeeId, serial, title: `${step.label} (demo)`, detail: 'Simulated event — not from a real carrier or warehouse.', source: 'demo' });
  return ok(s, `Demo: ${s.devices[serial].name} → ${STAGE_LABEL[step.to]}`);
}
