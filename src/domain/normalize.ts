import { REFERENCE_DATE } from './constants';
import { daysBetween } from './dates';
import type { ActivityEvent, AppState, Device, Employee, InventoryStatus, RawRow, Recovery } from './types';

export interface ImportReport {
  rawRows: number;
  duplicateRowsRemoved: number;
  employees: number;
  devices: number;
}

const clean = (v: string): string | null => {
  const t = v.trim().replace(/\s+/g, ' ');
  return t.length ? t : null;
};

export const normalizeEmail = (v: string | null | undefined): string | null => {
  if (!v) return null;
  const t = v.trim().toLowerCase();
  return t.length ? t : null;
};

const ISO_IN = (text: string, prefix: RegExp): string | null => {
  const m = text.match(new RegExp(prefix.source + /\s*(\d{4}-\d{2}-\d{2})/.source, 'i'));
  return m ? m[1] : null;
};

function emptyRecovery(serial: string): Recovery {
  return {
    serial,
    stage: 'not_started',
    stageAssumed: null,
    kitSentOn: null,
    kitDeliveredOn: null,
    returnShippedOn: null,
    receivedOn: null,
    completedOn: null,
    vendorSince: null,
    remindersBeforeImport: 0,
    remindersSent: 0,
    escalatedOn: null,
    escalationNote: null,
    damage: null,
    damageDecision: null,
    vendorConfirmed: false,
  };
}

/**
 * Turn the raw seed into separate employee, device and recovery entities.
 * - Emails are trimmed and lower-cased.
 * - Rows are deduplicated by employee ID + serial (not employee ID alone).
 * - "Assigned" means nothing has started => Not started (or Upcoming if the last day is in the future).
 * - Where a stage is assumed rather than evidenced, `stageAssumed` says so.
 */
export function buildInitialState(rows: RawRow[], departments: Record<string, string> = {}): { state: AppState; report: ImportReport } {
  const employees: Record<string, Employee> = {};
  const devices: Record<string, Device> = {};
  const recoveries: Record<string, Recovery> = {};
  const events: ActivityEvent[] = [];
  const seenKeys = new Set<string>();
  const rowCountByEmployee: Record<string, number> = {};
  let duplicates = 0;
  let seq = 0;

  const log = (e: Omit<ActivityEvent, 'id' | 'seq'>) => {
    seq += 1;
    events.push({ ...e, id: `ev-${seq}`, seq });
  };

  for (const row of rows) {
    const id = row.id.trim();
    const serial = row.serial.trim();
    rowCountByEmployee[id] = (rowCountByEmployee[id] ?? 0) + 1;
    const key = `${id}::${serial}`;
    if (seenKeys.has(key)) {
      duplicates += 1;
      continue;
    }
    seenKeys.add(key);

    if (!employees[id]) {
      employees[id] = {
        id,
        name: clean(row.name) ?? id,
        email: normalizeEmail(row.email),
        country: clean(row.country),
        lastDay: row.lastDay.trim(),
        address: clean(row.address),
        department: departments[id] ?? null,
        sourceRows: 0,
      };
    }

    const note = clean(row.notes);
    const inventoryStatus = (clean(row.status) ?? 'Assigned') as InventoryStatus;
    const name = clean(row.device) ?? 'Unknown device';
    devices[serial] = {
      serial,
      employeeId: id,
      name,
      kind: /monitor/i.test(name) ? 'monitor' : 'laptop',
      inventoryStatus,
      sourceNote: note,
    };

    const r = emptyRecovery(serial);
    const upcoming = daysBetween(REFERENCE_DATE, employees[id].lastDay) > 0;
    const noteText = note ?? '';

    if (inventoryStatus === 'In repair') {
      // Device is already out of the employee's hands: repair-vendor handoff, not a kit.
      r.stage = 'vendor';
      r.vendorSince = ISO_IN(noteText, /since/);
    } else if (inventoryStatus === 'Returned') {
      r.stage = 'received';
      r.receivedOn = ISO_IN(noteText, /received at warehouse/);
      const damage = noteText.split(';')[1]?.trim();
      r.damage = damage ? damage : null;
    } else if (upcoming) {
      r.stage = 'upcoming';
    } else if (/kit delivered/i.test(noteText)) {
      r.stage = 'kit_delivered';
      r.kitDeliveredOn = ISO_IN(noteText, /kit delivered/);
    } else if (/(\d+)\s+reminder/i.test(noteText)) {
      // Notes mention reminders but not whether a kit was sent. Assumed sent — to confirm with Maya.
      r.stage = 'kit_sent';
      r.stageAssumed = 'Notes mention reminders but not whether a kit was sent. Assumed sent — confirm with the IT team.';
      r.remindersBeforeImport = Number(noteText.match(/(\d+)\s+reminder/i)![1]);
    }
    recoveries[serial] = r;
  }

  for (const id of Object.keys(employees)) employees[id].sourceRows = rowCountByEmployee[id];

  // Activity history derived strictly from source data (assumptions are not logged as events).
  for (const emp of Object.values(employees)) {
    const empDevices = Object.values(devices).filter((d) => d.employeeId === emp.id);
    if (emp.sourceRows > empDevices.length) {
      log({
        employeeId: emp.id,
        serial: null,
        date: null,
        title: 'Duplicate source rows merged',
        detail: `${emp.sourceRows} source rows matched ${empDevices.length} unique device(s) by employee ID + serial. Email casing normalised.`,
        source: 'import',
      });
    }
    const upcoming = daysBetween(REFERENCE_DATE, emp.lastDay) > 0;
    if (upcoming) {
      log({ employeeId: emp.id, serial: null, date: null, title: 'Resignation accepted', detail: 'Date not provided in source.', source: 'import' });
      log({ employeeId: emp.id, serial: null, date: emp.lastDay, title: 'Last working day (scheduled)', source: 'import' });
    } else {
      log({ employeeId: emp.id, serial: null, date: emp.lastDay, title: 'Last working day', source: 'import' });
    }
    for (const d of empDevices) {
      const r = recoveries[d.serial];
      if (r.vendorSince) log({ employeeId: emp.id, serial: d.serial, date: r.vendorSince, title: 'Device sent to repair vendor', source: 'import' });
      if (r.kitDeliveredOn)
        log({ employeeId: emp.id, serial: d.serial, date: r.kitDeliveredOn, title: 'Recovery kit delivered', detail: 'Device not shipped back yet (per source).', source: 'import' });
      if (r.remindersBeforeImport)
        log({
          employeeId: emp.id,
          serial: d.serial,
          date: null,
          title: `${r.remindersBeforeImport} reminder emails sent previously`,
          detail: 'No reply recorded. Reminder dates unavailable.',
          source: 'import',
        });
      if (r.receivedOn) log({ employeeId: emp.id, serial: d.serial, date: r.receivedOn, title: 'Received at warehouse', source: 'import' });
      if (r.damage) log({ employeeId: emp.id, serial: d.serial, date: r.receivedOn, title: `Damage reported: ${r.damage}`, source: 'import' });
    }
  }

  return {
    state: { version: 3, employees, devices, recoveries, events, seq },
    report: {
      rawRows: rows.length,
      duplicateRowsRemoved: duplicates,
      employees: Object.keys(employees).length,
      devices: Object.keys(devices).length,
    },
  };
}
