import { HOME_COUNTRY, NOT_SHIPPED_BACK_DAYS, PRE_DEPARTURE_KIT_DAYS, RECOVERY_TARGET_DAYS, REFERENCE_DATE, UNRESPONSIVE_REMINDERS } from './constants';
import { addDays, daysAgo, daysBetween, formatDate, formatShortDate, plural } from './dates';
import type { AppState, DamageDecision, DeviceView, Eligibility, Employee, Flag, NextAction, Recovery, Stage, Tier } from './types';

export const STAGE_LABEL: Record<Stage, string> = {
  upcoming: 'Upcoming',
  not_started: 'Not started',
  kit_sent: 'Kit sent',
  kit_delivered: 'Kit delivered',
  in_transit: 'In transit',
  received: 'Received',
  complete: 'Complete',
  vendor: 'With Vendor',
};

export const STAGE_MEANING: Record<Stage, string> = {
  upcoming: 'The last day is in the future; the recovery is scheduled',
  not_started: 'The person has left and no kit has been sent yet',
  kit_sent: 'The recovery kit is on its way to the employee',
  kit_delivered: 'The employee has the kit; waiting for them to ship it back',
  in_transit: 'The device is on its way back to the warehouse',
  received: 'The device is at the warehouse and has been inspected',
  complete: 'Wiped and restocked, or recycled, or written off',
  vendor: 'The device is with a repair vendor, not the employee',
};

/** Journey order (vendor is outside the journey). */
export const FLOW: Stage[] = ['upcoming', 'not_started', 'kit_sent', 'kit_delivered', 'in_transit', 'received', 'complete'];

/** Stages where the device is still with the (former) employee. */
export const OUTSTANDING_STAGES: Stage[] = ['not_started', 'kit_sent', 'kit_delivered', 'in_transit'];

export const DAMAGE_DECISION_LABEL: Record<DamageDecision, string> = {
  repair: 'Repair',
  charge_employee: 'Charge the employee',
  write_off: 'Write off',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isValidEmail = (v: string | null | undefined): boolean => !!v && EMAIL_RE.test(v.trim());

export function contactGaps(emp: Pick<Employee, 'email' | 'country' | 'address'>): string[] {
  const gaps: string[] = [];
  if (!isValidEmail(emp.email)) gaps.push(emp.email ? 'Personal email is invalid' : 'Missing personal email');
  if (!emp.country?.trim()) gaps.push('Missing country');
  if (!emp.address?.trim()) gaps.push('Missing ship-from address');
  return gaps;
}

export const isInternational = (emp: Employee) => !!emp.country && emp.country !== HOME_COUNTRY;

export function eligibilityFor(emp: Employee, r: Recovery): Eligibility {
  const hard: string[] = [];
  const opens = addDays(emp.lastDay, -PRE_DEPARTURE_KIT_DAYS);
  if (r.stage === 'upcoming' && daysBetween(REFERENCE_DATE, opens) > 0)
    hard.push(`Kit window opens ${formatDate(opens)} (${PRE_DEPARTURE_KIT_DAYS} days before last day)`);
  else if (r.stage === 'vendor') hard.push('Device is at a repair vendor, not with the employee — a recovery kit cannot be sent');
  else if (r.stage === 'received' || r.stage === 'complete') hard.push('Device already received at the warehouse');
  else if (r.stage !== 'not_started' && r.stage !== 'upcoming') hard.push(`A recovery already exists (${STAGE_LABEL[r.stage]})`);
  const fixable = hard.length ? [] : contactGaps(emp);
  return { eligible: hard.length === 0 && fixable.length === 0, hardReasons: hard, fixableReasons: fixable };
}

function computeFlags(emp: Employee, r: Recovery, days: number, outstanding: boolean, totalReminders: number): Flag[] {
  const flags: Flag[] = [];
  const preStart = r.stage === 'not_started' || r.stage === 'upcoming';

  if (preStart && !emp.address) flags.push({ key: 'missing_address', label: 'Missing address', reason: 'No ship-from address, so no kit can be sent', severity: 'blocked' });
  if (preStart && !isValidEmail(emp.email))
    flags.push({
      key: 'missing_contact',
      label: 'Missing contact',
      reason: emp.email ? 'Personal email is invalid, so the employee can’t be reached' : 'No personal email, so the employee can’t be reached',
      severity: 'blocked',
    });
  if (preStart && !emp.country) flags.push({ key: 'missing_address', label: 'Missing country', reason: 'No country, so no kit can be sent', severity: 'blocked' });

  const blocked = flags.some((f) => f.severity === 'blocked');
  if (r.stage === 'not_started' && days > 0 && !blocked) {
    flags.push({ key: 'start_overdue', label: 'Start overdue', reason: `Left ${plural(days, 'day')} ago and no kit has been sent`, severity: 'action' });
  }
  if (r.stage === 'kit_delivered' && r.kitDeliveredOn && daysAgo(r.kitDeliveredOn) > NOT_SHIPPED_BACK_DAYS) {
    flags.push({
      key: 'not_shipped_back',
      label: 'Not shipped back',
      reason: `Kit delivered ${formatShortDate(r.kitDeliveredOn)} (${daysAgo(r.kitDeliveredOn)} days ago) and nothing has shipped`,
      severity: 'action',
    });
  }
  if (outstanding && r.stage !== 'not_started' && totalReminders >= UNRESPONSIVE_REMINDERS) {
    flags.push({ key: 'unresponsive', label: 'Unresponsive', reason: `${totalReminders} reminders sent with no reply`, severity: 'urgent' });
  }
  if (outstanding && days > RECOVERY_TARGET_DAYS) {
    flags.push({
      key: 'over_30',
      label: '30+ days',
      reason: `${days} days since last day and not received`,
      severity: 'urgent',
    });
  }
  if ((r.stage === 'received' || r.stage === 'complete') && r.damage && !r.damageDecision) {
    flags.push({ key: 'damaged', label: 'Damaged', reason: `Arrived damaged (${r.damage}) — decide: repair, charge the employee, or write off`, severity: 'action' });
  }
  if (r.escalatedOn) flags.push({ key: 'escalated', label: 'Escalated', reason: `Escalated on ${formatDate(r.escalatedOn)}`, severity: 'info' });
  return flags;
}

function tierFor(flags: Flag[], r: Recovery): Tier {
  if (flags.some((f) => f.severity === 'urgent' || f.severity === 'blocked')) return 'urgent';
  if (flags.some((f) => f.severity === 'action')) return 'action';
  // Vendor-held device awaiting handoff confirmation: needs review, but carries no flag.
  if (r.stage === 'vendor' && !r.vendorConfirmed) return 'review';
  if (r.stage === 'upcoming') return 'upcoming';
  return 'none';
}

function nextActionFor(r: Recovery, flags: Flag[], eligibility: Eligibility, kitWindowOpens: string): NextAction {
  const has = (k: Flag['key']) => flags.some((f) => f.key === k);
  const you = (label: string, kind: NextAction['kind'], explanation: string): NextAction => ({ label, owner: 'IT Manager', kind, needsYou: true, explanation });
  const other = (label: string, owner: NextAction['owner'], explanation: string, kind: NextAction['kind'] = 'view'): NextAction => ({ label, owner, kind, needsYou: false, explanation });

  if (has('missing_contact')) return you('Add email', 'add_email', 'A valid personal email is needed so the employee can be reached.');
  if (has('missing_address')) return you('Add address', 'add_address', 'A ship-from address is needed before a kit can be sent.');

  switch (r.stage) {
    case 'upcoming':
      if (eligibility.eligible) return you('Start recovery', 'start', 'Send the kit before the last day so the device comes back on time.');
      return other(`Start recovery from ${formatShortDate(kitWindowOpens)}`, 'IT Manager', `Kits should go out before the last day. The kit window opens ${formatDate(kitWindowOpens)}.`);
    case 'not_started':
      return you('Start recovery', 'start', 'The person has left and no kit has been sent. Request one now.');
    case 'received':
      if (has('damaged')) return you('Decide on damage', 'decide_damage', 'Choose: repair, charge the employee, or write off.');
      return other('Wipe & restock', 'Unduit', 'Device is back. Unduit handles wipe, restock or recycling — nothing needed from you.');
    case 'complete':
      return other('Done', 'Unduit', 'Recovery complete.');
    case 'vendor':
      if (!r.vendorConfirmed) return you('Confirm vendor handoff', 'confirm_vendor', 'The device is with a repair vendor, not the employee. Confirm the handoff so no kit is sent.');
      return other('Awaiting vendor repair', 'Repair vendor', 'Handoff confirmed. No leaver kit needed.');
    default:
      break;
  }
  // kit_sent / kit_delivered / in_transit
  if (r.escalatedOn)
    return { label: 'Follow up on escalation', owner: 'Internal team', kind: 'review_escalation', needsYou: false, explanation: 'Escalation recorded. The device is still not back — follow up with HR / legal.' };
  if (has('unresponsive') || has('over_30')) return you('Escalate', 'escalate', 'Unresponsive and/or past 30 days. Escalate internally.');
  if (has('not_shipped_back')) return you('Send reminder', 'remind', 'Kit delivered but nothing shipped back. Chase the employee.');
  if (r.stage === 'kit_sent') return other('Deliver kit', 'Logistics provider', 'Kit is on its way to the employee.');
  if (r.stage === 'kit_delivered') return other('Package & ship device', 'Former employee', 'Employee has the kit and needs to ship the device back.');
  return other('Deliver to warehouse', 'Logistics provider', 'Device is on its way back to the warehouse.');
}

function priorityFor(tier: Tier, flags: Flag[], outstanding: boolean): number {
  const has = (k: Flag['key']) => flags.some((f) => f.key === k);
  if (has('unresponsive') || has('over_30')) return 1;
  if (tier === 'urgent') return 2; // blocked
  if (tier === 'action') return 3;
  if (tier === 'review') return 4;
  if (outstanding) return 5;
  if (tier === 'upcoming') return 6;
  return 7;
}

export function deriveDeviceView(state: AppState, serial: string): DeviceView {
  const device = state.devices[serial];
  const employee = state.employees[device.employeeId];
  const recovery = state.recoveries[serial];
  const daysSinceDeparture = daysBetween(employee.lastDay, REFERENCE_DATE);
  const departed = daysSinceDeparture >= 0;
  const outstanding = departed && OUTSTANDING_STAGES.includes(recovery.stage);
  const totalReminders = recovery.remindersBeforeImport + recovery.remindersSent;
  const flags = computeFlags(employee, recovery, daysSinceDeparture, outstanding, totalReminders);
  const tier = tierFor(flags, recovery);
  const kitWindowOpens = addDays(employee.lastDay, -PRE_DEPARTURE_KIT_DAYS);
  const eligibility = eligibilityFor(employee, recovery);
  const deadline = outstanding
    ? {
        day: daysSinceDeparture,
        target: RECOVERY_TARGET_DAYS,
        remaining: Math.max(0, RECOVERY_TARGET_DAYS - daysSinceDeparture),
        overdueBy: Math.max(0, daysSinceDeparture - RECOVERY_TARGET_DAYS),
      }
    : null;
  return {
    device,
    employee,
    recovery,
    daysSinceDeparture,
    departed,
    outstanding,
    international: isInternational(employee),
    flags,
    tier,
    needsAttention: tier === 'urgent' || tier === 'action' || tier === 'review',
    next: nextActionFor(recovery, flags, eligibility, kitWindowOpens),
    priority: priorityFor(tier, flags, outstanding),
    deadline,
    eligibility,
    totalReminders,
    kitWindowOpens,
  };
}

export function deriveAll(state: AppState): DeviceView[] {
  return Object.keys(state.devices)
    .map((s) => deriveDeviceView(state, s))
    .sort(compareUrgency);
}

export function compareUrgency(a: DeviceView, b: DeviceView): number {
  return (
    a.priority - b.priority ||
    b.daysSinceDeparture - a.daysSinceDeparture ||
    a.employee.name.localeCompare(b.employee.name) ||
    (a.device.kind === b.device.kind ? 0 : a.device.kind === 'laptop' ? -1 : 1) ||
    a.device.name.localeCompare(b.device.name)
  );
}

// ---------- Metrics ----------

export type MetricKey = 'outstanding' | 'urgent' | 'action' | 'review' | 'upcoming';

export const METRIC_PREDICATE: Record<MetricKey, (v: DeviceView) => boolean> = {
  outstanding: (v) => v.outstanding,
  urgent: (v) => v.tier === 'urgent',
  action: (v) => v.tier === 'action',
  review: (v) => v.tier === 'review',
  upcoming: (v) => v.tier === 'upcoming',
};

/** Triage counts are by person (how Maya thinks); device counts shown alongside. */
export function computeMetrics(views: DeviceView[]) {
  const people = (pred: (v: DeviceView) => boolean) => new Set(views.filter(pred).map((v) => v.employee.id)).size;
  const devices = (pred: (v: DeviceView) => boolean) => views.filter(pred).length;
  return {
    outstanding: devices(METRIC_PREDICATE.outstanding),
    outstandingLaptops: devices((v) => v.outstanding && v.device.kind === 'laptop'),
    over30: devices((v) => v.flags.some((f) => f.key === 'over_30')),
    urgent: people(METRIC_PREDICATE.urgent),
    urgentDevices: devices(METRIC_PREDICATE.urgent),
    action: people(METRIC_PREDICATE.action),
    actionDevices: devices(METRIC_PREDICATE.action),
    review: people(METRIC_PREDICATE.review),
    upcoming: people(METRIC_PREDICATE.upcoming),
    notStarted: devices((v) => v.recovery.stage === 'not_started'),
    received: devices((v) => v.recovery.stage === 'received' || v.recovery.stage === 'complete'),
    startOverduePeople: people((v) => v.flags.some((f) => f.key === 'start_overdue')),
  };
}

// ---------- Lifecycle stepper ----------

export type StepState = 'complete' | 'complete_inferred' | 'assumed' | 'current' | 'pending';
export interface LifecycleStep {
  key: Stage;
  label: string;
  state: StepState;
  date: string | null;
}

const JOURNEY: Stage[] = ['not_started', 'kit_sent', 'kit_delivered', 'in_transit', 'received', 'complete'];

export function lifecycleSteps(r: Recovery, lastDay: string): LifecycleStep[] {
  const dates: Partial<Record<Stage, string | null>> = {
    not_started: lastDay,
    kit_sent: r.kitSentOn,
    kit_delivered: r.kitDeliveredOn,
    in_transit: r.returnShippedOn,
    received: r.receivedOn,
    complete: r.completedOn,
  };
  const labels: Partial<Record<Stage, string>> = { not_started: 'Left (last working day)' };
  const idx = r.stage === 'upcoming' ? -1 : JOURNEY.indexOf(r.stage);
  return JOURNEY.map((key, i) => {
    const date = dates[key] ?? null;
    let state: StepState;
    if (idx < 0) state = 'pending';
    else if (i < idx) state = r.stageAssumed && key === 'kit_sent' ? 'assumed' : date ? 'complete' : 'complete_inferred';
    else if (i === idx) state = r.stage === 'complete' ? 'complete' : r.stageAssumed ? 'assumed' : 'current';
    else state = 'pending';
    return { key, label: labels[key] ?? STAGE_LABEL[key], state, date };
  });
}

/** Valid demo-only transitions. */
export const DEMO_NEXT: Partial<Record<Stage, { to: Stage; label: string }>> = {
  kit_sent: { to: 'kit_delivered', label: 'Kit delivered' },
  kit_delivered: { to: 'in_transit', label: 'Device shipped back (in transit)' },
  in_transit: { to: 'received', label: 'Received at warehouse' },
  received: { to: 'complete', label: 'Wiped & restocked (complete)' },
};
