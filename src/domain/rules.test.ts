import { describe, expect, it } from 'vitest';
import { parseSeed } from '../data/seed';
import { confirmVendor, decideDamage, escalate, sendReminder, simulateNext, startRecovery, updateContact } from './actions';
import { buildInitialState } from './normalize';
import { computeMetrics, deriveAll, deriveDeviceView } from './rules';
import type { AppState, FlagKey } from './types';

const fresh = () => buildInitialState(parseSeed());
const view = (s: AppState, serial: string) => deriveDeviceView(s, serial);
const flags = (s: AppState, serial: string) => view(s, serial).flags.map((f) => f.key);
const must = <T extends { ok: boolean }>(r: T) => {
  if (!r.ok) throw new Error((r as unknown as { error: string }).error);
  return r as T & { state: AppState };
};

describe('normalisation', () => {
  it('15 raw rows -> 13 employees, 14 devices (13 laptops + 1 monitor)', () => {
    const { state, report } = fresh();
    expect(report.rawRows).toBe(15);
    expect(report.duplicateRowsRemoved).toBe(1);
    expect(Object.keys(state.employees)).toHaveLength(13);
    const devices = Object.values(state.devices);
    expect(devices).toHaveLength(14);
    expect(devices.filter((d) => d.kind === 'monitor')).toHaveLength(1);
  });
  it('Tom once with one device and lower-cased email; Lina once with two devices', () => {
    const { state } = fresh();
    expect(Object.values(state.devices).filter((d) => d.employeeId === 'E1004')).toHaveLength(1);
    expect(state.employees.E1004.email).toBe('tom.becker@gmail.com');
    expect(Object.values(state.devices).filter((d) => d.employeeId === 'E1009')).toHaveLength(2);
  });
  it('departments are attached only when supplied separately from the seed', () => {
    expect(fresh().state.employees.E1004.department).toBeNull();
    const withDept = buildInitialState(parseSeed(), { E1004: 'Engineering' }).state;
    expect(withDept.employees.E1004.department).toBe('Engineering');
    expect(withDept.employees.E1001.department).toBeNull();
  });
  it('missing info preserved; Kevin kit_sent is marked as an assumption with no invented dates', () => {
    const { state } = fresh();
    expect(state.employees.E1008.email).toBeNull();
    expect(state.employees.E1010.address).toBeNull();
    const kevin = state.recoveries.C02LM3E5;
    expect(kevin.stage).toBe('kit_sent');
    expect(kevin.stageAssumed).toBeTruthy();
    expect(kevin.kitSentOn).toBeNull();
    expect(state.events.some((e) => e.serial === 'C02LM3E5' && /kit/i.test(e.title))).toBe(false);
  });
});

describe('seed mapping (stage + flags)', () => {
  const expected: Record<string, { stage: string; flags: FlagKey[] }> = {
    C02LM3E5: { stage: 'kit_sent', flags: ['unresponsive', 'over_30'] },
    C02NP4F6: { stage: 'not_started', flags: ['missing_contact'] },
    PF4ZT8: { stage: 'not_started', flags: ['missing_address'] },
    PF3XK2: { stage: 'not_started', flags: ['start_overdue'] },
    'DL7440-88A1': { stage: 'kit_delivered', flags: ['not_shipped_back'] },
    C02WX8K0: { stage: 'received', flags: ['damaged'] },
    C02GH7B2: { stage: 'not_started', flags: ['start_overdue'] },
    C02QR5G7: { stage: 'not_started', flags: ['start_overdue'] },
    'MON-2723-11': { stage: 'not_started', flags: ['start_overdue'] },
    C02JK9D4: { stage: 'not_started', flags: ['start_overdue'] },
    C02FK1A1: { stage: 'not_started', flags: ['start_overdue'] },
    'XPS13-5521': { stage: 'not_started', flags: ['start_overdue'] },
    C02ST6H8: { stage: 'vendor', flags: [] },
    C02UV7J9: { stage: 'upcoming', flags: [] },
  };
  it.each(Object.entries(expected))('%s', (serial, exp) => {
    const s = fresh().state;
    expect(view(s, serial).recovery.stage).toBe(exp.stage);
    expect(flags(s, serial).sort()).toEqual([...exp.flags].sort());
  });
  it('international is a tag, not a flag', () => {
    const s = fresh().state;
    expect(view(s, 'PF3XK2').international).toBe(true);
    expect(view(s, 'C02FK1A1').international).toBe(false);
  });
  it('day-one triage: 3 urgent, 8 action (9 devices), 1 review, 1 upcoming; 11 outstanding', () => {
    const m = computeMetrics(deriveAll(fresh().state));
    expect(m.urgent).toBe(3);
    expect(m.action).toBe(8);
    expect(m.actionDevices).toBe(9);
    expect(m.review).toBe(1);
    expect(m.upcoming).toBe(1);
    expect(m.outstanding).toBe(11);
    expect(m.outstandingLaptops).toBe(10);
    expect(m.startOverduePeople).toBe(6);
  });
  it('order: Kevin, Mark/Omar, then action by age', () => {
    const names = [...new Set(deriveAll(fresh().state).map((v) => v.employee.name))];
    expect(names.slice(0, 3)).toEqual(['Kevin Lee', 'Mark Ellis', 'Omar Farouk']);
    expect(names.slice(3, 5)).toEqual(['Tom Becker', 'James Ortiz']);
    expect(names.slice(-2)).toEqual(['Grace Kim', 'Daniel Roy']);
  });
  it('Daniel: kit window opens 7 Dec (5 days before last day), not before', () => {
    const v = view(fresh().state, 'C02UV7J9');
    expect(v.kitWindowOpens).toBe('2026-12-07');
    expect(v.eligibility.eligible).toBe(false);
  });
  it('next actions per seed device', () => {
    const s = fresh().state;
    const kind = (serial: string) => view(s, serial).next.kind;
    expect(kind('C02LM3E5')).toBe('escalate');
    expect(kind('C02NP4F6')).toBe('add_email');
    expect(kind('PF4ZT8')).toBe('add_address');
    expect(kind('DL7440-88A1')).toBe('remind');
    expect(kind('C02WX8K0')).toBe('decide_damage');
    expect(kind('PF3XK2')).toBe('start');
    expect(kind('C02ST6H8')).toBe('confirm_vendor');
    expect(kind('C02UV7J9')).toBe('view');
  });
});

describe('workflows', () => {
  it('Sara: start -> Kit sent, flag cleared, duplicate prevented', () => {
    const s1 = must(startRecovery(fresh().state, 'E1001', ['C02FK1A1'])).state;
    expect(s1.recoveries.C02FK1A1.stage).toBe('kit_sent');
    expect(flags(s1, 'C02FK1A1')).not.toContain('start_overdue');
    expect(view(s1, 'C02FK1A1').next.owner).toBe('Logistics provider');
    expect(computeMetrics(deriveAll(s1)).action).toBe(7);
    expect(startRecovery(s1, 'E1001', ['C02FK1A1']).ok).toBe(false);
  });
  it('Lina devices are independent', () => {
    const s1 = must(startRecovery(fresh().state, 'E1009', ['C02QR5G7'])).state;
    expect(s1.recoveries.C02QR5G7.stage).toBe('kit_sent');
    expect(s1.recoveries['MON-2723-11'].stage).toBe('not_started');
  });
  it('Mark/Omar blocked until valid info; contact edit does not start; then Start overdue appears', () => {
    const s0 = fresh().state;
    expect(startRecovery(s0, 'E1008', ['C02NP4F6']).ok).toBe(false);
    expect(updateContact(s0, 'E1008', { email: 'not-an-email' }).ok).toBe(false);
    const s1 = must(updateContact(s0, 'E1008', { email: ' Mark.Ellis@Example.com ' })).state;
    expect(s1.employees.E1008.email).toBe('mark.ellis@example.com');
    expect(s1.recoveries.C02NP4F6.stage).toBe('not_started');
    expect(flags(s1, 'C02NP4F6')).toEqual(['start_overdue']);
    expect(updateContact(s0, 'E1010', { address: '   ' }).ok).toBe(false);
  });
  it('Daniel, Grace, Hannah, Kevin cannot start', () => {
    const s = fresh().state;
    for (const [e, d] of [['E1012', 'C02UV7J9'], ['E1011', 'C02ST6H8'], ['E1013', 'C02WX8K0'], ['E1006', 'C02LM3E5']]) {
      expect(startRecovery(s, e, [d]).ok, e).toBe(false);
    }
  });
  it('James reminders keep Not shipped back; 3 reminders => Unresponsive', () => {
    let s = must(sendReminder(fresh().state, 'DL7440-88A1')).state;
    expect(flags(s, 'DL7440-88A1')).toContain('not_shipped_back');
    s = must(sendReminder(s, 'DL7440-88A1')).state;
    s = must(sendReminder(s, 'DL7440-88A1')).state;
    expect(flags(s, 'DL7440-88A1')).toContain('unresponsive');
    expect(view(s, 'DL7440-88A1').next.kind).toBe('escalate');
  });
  it('Kevin escalation keeps 30+ days and prevents duplicates', () => {
    const s1 = must(escalate(fresh().state, 'C02LM3E5', 'Asked HR')).state;
    expect(flags(s1, 'C02LM3E5')).toEqual(expect.arrayContaining(['over_30', 'unresponsive', 'escalated']));
    expect(view(s1, 'C02LM3E5').tier).toBe('urgent');
    expect(view(s1, 'C02LM3E5').next.owner).toBe('Internal team');
    expect(escalate(s1, 'C02LM3E5', '').ok).toBe(false);
  });
  it('Hannah damage decision keeps Received; Grace confirm keeps vendor', () => {
    const s1 = must(decideDamage(fresh().state, 'C02WX8K0', 'charge_employee')).state;
    expect(s1.recoveries.C02WX8K0.stage).toBe('received');
    expect(flags(s1, 'C02WX8K0')).not.toContain('damaged');
    const s2 = must(confirmVendor(s1, 'C02ST6H8')).state;
    expect(s2.recoveries.C02ST6H8.stage).toBe('vendor');
    expect(view(s2, 'C02ST6H8').tier).toBe('none');
  });
  it('demo progression: valid transitions only', () => {
    const s0 = fresh().state;
    expect(simulateNext(s0, 'C02FK1A1').ok).toBe(false); // not started
    expect(simulateNext(s0, 'C02WX8K0').ok).toBe(false); // received with undecided damage
    let s = must(startRecovery(s0, 'E1009', ['C02QR5G7'])).state;
    for (const expected of ['kit_delivered', 'in_transit', 'received', 'complete']) {
      s = must(simulateNext(s, 'C02QR5G7')).state;
      expect(s.recoveries.C02QR5G7.stage).toBe(expected);
    }
    expect(simulateNext(s, 'C02QR5G7').ok).toBe(false);
    expect(s.recoveries['MON-2723-11'].stage).toBe('not_started');
  });
});
