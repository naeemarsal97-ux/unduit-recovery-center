import { useState } from 'react';
import { AlertOctagon, ClipboardCheck, RotateCcw, Send } from 'lucide-react';
import { confirmVendor, decideDamage, escalate, sendReminder, type Result } from '../domain/actions';
import { formatDate, plural } from '../domain/dates';
import { DAMAGE_DECISION_LABEL } from '../domain/rules';
import type { AppState, DamageDecision, DeviceView } from '../domain/types';
import { Modal } from './ui';

type Run = (fn: (s: AppState) => Result) => Result;
interface Common {
  run: Run;
  onDone: (r: Result) => void;
  onClose: () => void;
}

export function ReminderDialog({ view: v, run, onDone, onClose }: Common & { view: DeviceView }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal
      labelId="remind-title"
      title="Send return reminder"
      icon={<Send size={18} color="var(--gray-500)" />}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button
            className="btn btn-primary"
            onClick={() => {
              const r = run((s) => sendReminder(s, v.device.serial));
              r.ok ? onDone(r) : setError(r.error);
            }}
          >
            Send reminder
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        Email a return reminder to <strong>{v.employee.name}</strong> at <strong>{v.employee.email}</strong> for the {v.device.name} ({v.device.serial}).
      </p>
      <p className="muted small" style={{ margin: 0 }}>
        {plural(v.totalReminders, 'reminder')} sent so far.
        {v.recovery.kitDeliveredOn && ` Kit delivered ${formatDate(v.recovery.kitDeliveredOn)}.`} The flag stays until the device actually ships. After 3 unanswered reminders it becomes Unresponsive and you'll be prompted to escalate.
      </p>
      <p className="note">Simulated: no email is sent.</p>
      {error && <div className="callout high" role="alert"><p>{error}</p></div>}
    </Modal>
  );
}

export function EscalateDialog({ view: v, run, onDone, onClose }: Common & { view: DeviceView }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal
      labelId="esc-title"
      title="Escalate recovery"
      icon={<AlertOctagon size={18} color="var(--red-700)" />}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button
            className="btn btn-danger"
            onClick={() => {
              const r = run((s) => escalate(s, v.device.serial, note));
              r.ok ? onDone(r) : setError(r.error);
            }}
          >
            Record escalation
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        <strong>{v.employee.name}</strong> · {v.device.name} ({v.device.serial})
      </p>
      <ul className="steps-list">
        {v.flags.filter((f) => f.severity !== 'info').map((f) => (
          <li key={f.key}>{f.reason}</li>
        ))}
      </ul>
      <div className="field">
        <label htmlFor="esc-note">Note (optional)</label>
        <textarea id="esc-note" className="input" rows={3} placeholder="e.g. Asked HR to contact the employee; finance informed." value={note} onChange={(e) => setNote(e.target.value)} />
        <span className="hint">Recorded in the activity history. Escalating does not mark the device recovered or lost — its flags stay until it is received.</span>
      </div>
      {error && <div className="callout high" role="alert"><p>{error}</p></div>}
    </Modal>
  );
}

const DECISION_HELP: Record<DamageDecision, string> = {
  repair: 'Unduit repairs the device before restocking.',
  charge_employee: 'Recover the repair cost from the former employee (handled outside this tool).',
  write_off: 'Device is not worth repairing; recycle and record the loss.',
};

/** Damaged: needs a decision — repair, charge the employee, or write off. */
export function DamageDecisionDialog({ view: v, run, onDone, onClose }: Common & { view: DeviceView }) {
  const [decision, setDecision] = useState<DamageDecision | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal
      labelId="dmg-title"
      title="Decide on damaged device"
      icon={<ClipboardCheck size={18} color="var(--gray-500)" />}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button
            className="btn btn-primary"
            disabled={!decision}
            onClick={() => {
              if (!decision) return;
              const r = run((s) => decideDamage(s, v.device.serial, decision));
              r.ok ? onDone(r) : setError(r.error);
            }}
          >
            Record decision
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        <strong>{v.employee.name}</strong> · {v.device.name} ({v.device.serial}) — received {formatDate(v.recovery.receivedOn)} with <strong>{v.recovery.damage}</strong>.
      </p>
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <legend className="sr-only">Decision</legend>
        {(Object.keys(DAMAGE_DECISION_LABEL) as DamageDecision[]).map((k) => (
          <label key={k} className="check-row" style={{ cursor: 'pointer' }}>
            <input type="radio" name="dmg" checked={decision === k} onChange={() => setDecision(k)} />
            <div>
              <strong>{DAMAGE_DECISION_LABEL[k]}</strong>
              <div className="small muted">{DECISION_HELP[k]}</div>
            </div>
          </label>
        ))}
      </fieldset>
      <p className="note">The device stays Received and the damage stays on record. Simulated — nothing is charged or repaired.</p>
      {error && <div className="callout high" role="alert"><p>{error}</p></div>}
    </Modal>
  );
}

/** With Vendor: confirm the repair-vendor handoff. */
export function VendorConfirmDialog({ view: v, run, onDone, onClose }: Common & { view: DeviceView }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal
      labelId="vendor-title"
      title="Confirm repair-vendor handoff"
      icon={<ClipboardCheck size={18} color="var(--gray-500)" />}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button
            className="btn btn-primary"
            onClick={() => {
              const r = run((s) => confirmVendor(s, v.device.serial));
              r.ok ? onDone(r) : setError(r.error);
            }}
          >
            Confirm handoff
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        <strong>{v.employee.name}</strong> · {v.device.name} ({v.device.serial})
      </p>
      <p style={{ margin: 0 }}>
        This device has been with a repair vendor since {formatDate(v.recovery.vendorSince)}, not with the employee, so no kit will be sent. Confirming takes it out of Needs attention; it stays with the vendor and is not marked received.
      </p>
      {error && <div className="callout high" role="alert"><p>{error}</p></div>}
    </Modal>
  );
}

export function ResetDialog({ onConfirm, onClose }: { onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal
      labelId="reset-title"
      title="Reset demo data?"
      icon={<RotateCcw size={18} color="var(--gray-500)" />}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-danger" onClick={onConfirm}>Reset demo</button>
        </>
      }
    >
      <p style={{ margin: 0 }}>All recoveries, contact edits, reminders, escalations and activity recorded in this browser will be discarded and the original seed data restored.</p>
    </Modal>
  );
}
