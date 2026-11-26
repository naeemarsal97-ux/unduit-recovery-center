import type { DeviceView } from '../domain/types';

/** UI intents: what a click wants to open. Keeps workflows reusable from any entry point. */
export type Intent =
  | { type: 'details'; employeeId: string; serial?: string; editContact?: boolean }
  | { type: 'start'; employeeId?: string; serials?: string[] }
  | { type: 'remind'; serial: string }
  | { type: 'escalate'; serial: string }
  | { type: 'decide_damage'; serial: string }
  | { type: 'confirm_vendor'; serial: string }
  | { type: 'reset' };

export function intentFor(v: DeviceView, siblings: DeviceView[] = []): Intent {
  const serial = v.device.serial;
  switch (v.next.kind) {
    case 'start':
      return { type: 'start', employeeId: v.employee.id, serials: [serial, ...siblings.filter((s) => s.next.kind === 'start').map((s) => s.device.serial)] };
    case 'add_email':
    case 'add_address':
      // Missing contact info is fixed inline in the details drawer, not a popup.
      return { type: 'details', employeeId: v.employee.id, serial, editContact: true };
    case 'remind':
      return { type: 'remind', serial };
    case 'escalate':
      return { type: 'escalate', serial };
    case 'decide_damage':
      return { type: 'decide_damage', serial };
    case 'confirm_vendor':
      return { type: 'confirm_vendor', serial };
    default:
      return { type: 'details', employeeId: v.employee.id, serial };
  }
}

/** Short button label for the row/next-action button. */
export function actionButtonLabel(v: DeviceView): string {
  if (v.next.kind === 'add_email' || v.next.kind === 'add_address') return 'Edit contact';
  return v.next.kind === 'review_escalation' || v.next.kind === 'view' ? 'View details' : v.next.label;
}
