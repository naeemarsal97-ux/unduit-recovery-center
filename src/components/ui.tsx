import { useEffect, useRef, type ReactNode } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Ban,
  Building2,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  Flag as FlagIcon,
  Globe,
  HelpCircle,
  Laptop,
  Monitor,
  Package,
  PackageCheck,
  Truck,
  UserRound,
  Wrench,
  X,
} from 'lucide-react';
import { STAGE_LABEL, STAGE_MEANING } from '../domain/rules';
import type { Device, Flag, NextAction, Severity, Stage } from '../domain/types';

const STAGE_STYLE: Record<Stage, { cls: string; Icon: typeof Circle }> = {
  upcoming: { cls: 'b-gray', Icon: CalendarClock },
  not_started: { cls: 'b-gray', Icon: Circle },
  kit_sent: { cls: 'b-blue', Icon: Truck },
  kit_delivered: { cls: 'b-blue', Icon: Package },
  in_transit: { cls: 'b-blue', Icon: Truck },
  received: { cls: 'b-green', Icon: PackageCheck },
  complete: { cls: 'b-green', Icon: CheckCircle2 },
  vendor: { cls: 'b-gray b-dashed', Icon: Wrench },
};

export function StatusBadge({ stage, assumed }: { stage: Stage; assumed?: boolean }) {
  const { cls, Icon } = STAGE_STYLE[stage];
  return (
    <span className={`badge ${cls} ${assumed ? 'b-dashed' : ''}`} title={assumed ? 'Assumed — not confirmed in source data' : STAGE_MEANING[stage]}>
      <Icon size={12} aria-hidden /> {STAGE_LABEL[stage]}
      {assumed && (
        <>
          {' '}
          <HelpCircle size={11} aria-hidden />
          <span className="sr-only">(assumed)</span>
        </>
      )}
    </span>
  );
}

/** Steps after "Not started" shown as dashes: Kit sent → Kit delivered → In transit → Received → Complete. */
const PROGRESS_STEPS: Stage[] = ['kit_sent', 'kit_delivered', 'in_transit', 'received', 'complete'];

/** Dashed progress bar under the stage pill. Not shown for devices outside the journey (vendor). */
export function StageProgress({ stage }: { stage: Stage }) {
  if (stage === 'vendor') return null;
  const done = stage === 'upcoming' || stage === 'not_started' ? 0 : PROGRESS_STEPS.indexOf(stage) + 1;
  const tone = stage === 'received' || stage === 'complete' ? 'green' : 'blue';
  return (
    <span className={`stage-progress tone-${tone}`} role="img" aria-label={`Recovery progress: ${done} of ${PROGRESS_STEPS.length} steps`}>
      {PROGRESS_STEPS.map((s, i) => (
        <span key={s} className={i < done ? 'on' : ''} />
      ))}
    </span>
  );
}

export function InternationalTag() {
  return (
    <span className="tag" title="International: longer timelines and customs paperwork — not a problem in itself">
      <Globe size={11} aria-hidden /> International
    </span>
  );
}

const FLAG_CLS: Record<Severity, string> = { urgent: 'b-red', blocked: 'b-red', action: 'b-amber', review: 'b-blue', info: 'b-gray' };
const FLAG_ICON: Partial<Record<Flag['key'], typeof Circle>> = {
  over_30: AlertOctagon,
  unresponsive: AlertOctagon,
  missing_contact: Ban,
  missing_address: Ban,
  start_overdue: Clock,
  not_shipped_back: AlertTriangle,
  damaged: AlertTriangle,
  escalated: FlagIcon,
};

export function FlagBadge({ flag }: { flag: Flag }) {
  const Icon = FLAG_ICON[flag.key] ?? AlertTriangle;
  return (
    <span className={`badge ${FLAG_CLS[flag.severity]}`} title={flag.reason}>
      <Icon size={12} aria-hidden /> {flag.label}
      {flag.severity === 'blocked' && <span className="sr-only"> (blocked)</span>}
    </span>
  );
}

export function Flags({ flags, empty }: { flags: Flag[]; empty?: ReactNode }) {
  if (!flags.length) return <>{empty ?? <span className="muted small">—</span>}</>;
  return (
    <div className="badges">
      {flags.map((f) => (
        <FlagBadge key={f.key} flag={f} />
      ))}
    </div>
  );
}

const OWNER_ICON = { Unduit: Building2, 'Logistics provider': Truck, 'Former employee': UserRound, 'Internal team': Building2, 'Repair vendor': Wrench };

/** Shows who owns the next step when it isn't the IT Manager (the viewer). Renders nothing for the IT Manager. */
export function OwnerTag({ next }: { next: NextAction }) {
  if (next.owner === 'IT Manager') return null;
  const Icon = OWNER_ICON[next.owner];
  return (
    <span className="owner">
      <Icon size={12} aria-hidden />
      {next.owner}
    </span>
  );
}

export function DeviceIcon({ device, size = 14 }: { device: Device; size?: number }) {
  return device.kind === 'monitor' ? <Monitor size={size} aria-label="Monitor" /> : <Laptop size={size} aria-label="Laptop" />;
}

function useEscape(onClose: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
}

function useInitialFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    // querySelector with a selector list returns the first match in document order,
    // so check each selector in priority order instead.
    const root = ref.current;
    const el = ['[data-autofocus]', 'input:not([disabled]), select:not([disabled]), textarea:not([disabled])', 'button:not([disabled])']
      .map((sel) => root?.querySelector<HTMLElement>(sel))
      .find(Boolean);
    el?.focus();
  }, []);
  return ref;
}

export function Drawer({ title, subtitle, onClose, children, footer, labelId }: { title: ReactNode; subtitle?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; labelId: string }) {
  useEscape(onClose);
  const ref = useInitialFocus<HTMLDivElement>();
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="drawer" role="dialog" aria-modal="true" aria-labelledby={labelId} ref={ref}>
        <div className="drawer-head">
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id={labelId}>{title}</h2>
            {subtitle && <div className="muted small" style={{ marginTop: 4 }}>{subtitle}</div>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Modal({ title, icon, onClose, children, footer, labelId }: { title: ReactNode; icon?: ReactNode; onClose: () => void; children: ReactNode; footer: ReactNode; labelId: string }) {
  useEscape(onClose);
  const ref = useInitialFocus<HTMLDivElement>();
  return (
    <div className="overlay modal-wrap" style={{ zIndex: 30 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={labelId} ref={ref}>
        <div className="modal-head">
          {icon}
          <h2 id={labelId} style={{ flex: 1 }}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-foot">{footer}</div>
      </div>
    </div>
  );
}

export interface ToastMsg {
  id: number;
  text: string;
  kind: 'success' | 'error';
}

export function Toast({ toast, onClose }: { toast: ToastMsg; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, [toast.id, onClose]);
  return (
    <div className={`toast ${toast.kind === 'error' ? 'error' : ''}`} role="status" aria-live="polite">
      {toast.kind === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
      <span style={{ flex: 1 }}>{toast.text}</span>
      <button onClick={onClose} aria-label="Dismiss">
        <X size={14} />
      </button>
    </div>
  );
}
