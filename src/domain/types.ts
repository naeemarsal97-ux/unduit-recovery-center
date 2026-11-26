/** Raw row exactly as it appears in the assessment seed CSV. */
export interface RawRow {
  id: string;
  name: string;
  email: string;
  country: string;
  lastDay: string;
  device: string;
  serial: string;
  status: string;
  address: string;
  notes: string;
}

/**
 * Stage = where the device is in the journey (exactly one).
 * Flags = what is wrong (any number). Kept deliberately separate.
 * `vendor` is not a recovery stage: the device is not with the leaver (shown as "—").
 */
export type Stage = 'upcoming' | 'not_started' | 'kit_sent' | 'kit_delivered' | 'in_transit' | 'received' | 'complete' | 'vendor';

export type InventoryStatus = 'Assigned' | 'In repair' | 'Returned';

export interface Employee {
  id: string;
  name: string;
  /** Normalised (trimmed, lower-case). null when missing in source. */
  email: string | null;
  country: string | null;
  /** ISO date (YYYY-MM-DD) */
  lastDay: string;
  address: string | null;
  /** Sample department (not in the assessment seed). null when unknown. */
  department: string | null;
  /** Number of raw rows that produced this employee (Tom = 2 rows, Lina = 2 rows/2 devices). */
  sourceRows: number;
}

export interface Device {
  serial: string;
  employeeId: string;
  name: string;
  kind: 'laptop' | 'monitor';
  inventoryStatus: InventoryStatus;
  sourceNote: string | null;
}

export type DamageDecision = 'repair' | 'charge_employee' | 'write_off';

export interface Recovery {
  serial: string;
  stage: Stage;
  /** Set when the stage is an assumption rather than evidence (e.g. Kevin: kit assumed sent). */
  stageAssumed: string | null;
  kitSentOn: string | null;
  kitDeliveredOn: string | null;
  returnShippedOn: string | null;
  receivedOn: string | null;
  completedOn: string | null;
  vendorSince: string | null;
  /** Reminders recorded before this workspace existed (dates unknown). */
  remindersBeforeImport: number;
  /** Reminders sent from this workspace (simulated). */
  remindersSent: number;
  escalatedOn: string | null;
  escalationNote: string | null;
  /** Reported damage description, e.g. "screen cracked". */
  damage: string | null;
  damageDecision: DamageDecision | null;
  vendorConfirmed: boolean;
}

export type EventSource = 'import' | 'user' | 'demo';

export interface ActivityEvent {
  id: string;
  seq: number;
  employeeId: string;
  /** null = employee-level event */
  serial: string | null;
  /** ISO date, or null when the source does not provide a date. */
  date: string | null;
  title: string;
  detail?: string;
  source: EventSource;
}

export interface AppState {
  version: 3;
  employees: Record<string, Employee>;
  devices: Record<string, Device>;
  recoveries: Record<string, Recovery>;
  events: ActivityEvent[];
  seq: number;
}

export type FlagKey =
  | 'missing_address'
  | 'missing_contact'
  | 'start_overdue'
  | 'not_shipped_back'
  | 'unresponsive'
  | 'over_30'
  | 'damaged'
  | 'escalated';

/** urgent/blocked = red, action = orange, review = blue, info = grey (no attention). */
export type Severity = 'urgent' | 'blocked' | 'action' | 'review' | 'info';

export interface Flag {
  key: FlagKey;
  label: string;
  reason: string;
  severity: Severity;
}

/** Triage bucket. Urgent includes Blocked. */
export type Tier = 'urgent' | 'action' | 'review' | 'upcoming' | 'none';

export type Owner = 'IT Manager' | 'Unduit' | 'Logistics provider' | 'Former employee' | 'Internal team' | 'Repair vendor';

export type ActionKind =
  | 'start'
  | 'add_email'
  | 'add_address'
  | 'remind'
  | 'escalate'
  | 'decide_damage'
  | 'confirm_vendor'
  | 'review_escalation'
  | 'view';

export interface NextAction {
  label: string;
  owner: Owner;
  kind: ActionKind;
  /** true when Maya (IT Manager) must act now. */
  needsYou: boolean;
  /** Plain-language explanation of what happens next. */
  explanation: string;
}

export interface Eligibility {
  eligible: boolean;
  /** Hard reasons cannot be fixed in the start form. */
  hardReasons: string[];
  /** Fixable reasons (missing contact info) can be resolved by editing contact details. */
  fixableReasons: string[];
}

export interface Deadline {
  day: number;
  target: number;
  remaining: number;
  overdueBy: number;
}

export interface DeviceView {
  device: Device;
  employee: Employee;
  recovery: Recovery;
  /** Positive = days since last day; negative = days until last day. */
  daysSinceDeparture: number;
  departed: boolean;
  /** Device still with the (former) employee and not received. */
  outstanding: boolean;
  international: boolean;
  flags: Flag[];
  tier: Tier;
  needsAttention: boolean;
  next: NextAction;
  /** 1 = most urgent */
  priority: number;
  deadline: Deadline | null;
  eligibility: Eligibility;
  totalReminders: number;
  /** ISO date from which a pre-departure kit can be sent. */
  kitWindowOpens: string;
}
