import { AlertOctagon, AlertTriangle, CalendarClock, Info, PackageOpen } from 'lucide-react';
import { PRE_DEPARTURE_KIT_DAYS } from '../domain/constants';
import type { computeMetrics, MetricKey } from '../domain/rules';

interface Props {
  metrics: ReturnType<typeof computeMetrics>;
  active: MetricKey | null;
  onSelect: (k: MetricKey | null) => void;
}

/** Day-one triage: people by bucket, plus outstanding devices. Each card filters the table. */
export function Metrics({ metrics: m, active, onSelect }: Props) {
  const cards: { key: MetricKey; label: string; value: number; sub: string; tip: string; Icon: typeof AlertTriangle; tone: string }[] = [
    {
      key: 'urgent',
      label: 'Urgent',
      value: m.urgent,
      sub: 'Unresponsive, 30+ days or blocked',
      tip: 'People whose most serious flag is red: Unresponsive, 30+ days, Missing contact or Missing address. Deal with these first.',
      Icon: AlertOctagon,
      tone: 'red',
    },
    {
      key: 'action',
      label: 'Needs action',
      value: m.action,
      sub: 'Start, chase or decide',
      tip: 'People whose most serious flag is orange: Start overdue, Not shipped back or Damaged. People already counted as Urgent are not counted here.',
      Icon: AlertTriangle,
      tone: 'amber',
    },
    {
      key: 'upcoming',
      label: 'Upcoming',
      value: m.upcoming,
      sub: 'Leaving soon — plan kits',
      tip: `People whose last working day is still ahead. A kit can be sent up to ${PRE_DEPARTURE_KIT_DAYS} days before they leave.`,
      Icon: CalendarClock,
      tone: 'gray',
    },
    {
      key: 'outstanding',
      label: 'Outstanding devices',
      value: m.outstanding,
      sub: 'Not yet received',
      tip: 'Devices (not people) still with someone who has left and not yet back at the warehouse: Not started, Kit sent, Kit delivered or In transit. Includes devices that are on track.',
      Icon: PackageOpen,
      tone: 'gray',
    },
  ];
  return (
    <section className="metrics" aria-label="Recovery summary">
      {cards.map(({ key, label, value, sub, tip, Icon, tone }) => (
        <button
          key={key}
          className={`metric tone-${tone} ${active === key ? 'active' : ''}`}
          aria-pressed={active === key}
          aria-describedby={`tip-${key}`}
          onClick={() => onSelect(active === key ? null : key)}
        >
          <span className="metric-label">
            <Icon size={14} aria-hidden /> {label}
            <span className="info-tip" aria-hidden>
              <Info size={13} />
              <span className="tip-bubble" id={`tip-${key}`} role="tooltip">
                {tip}
              </span>
            </span>
          </span>
          <span className="metric-value">{value}</span>
          <span className="metric-sub">{sub}</span>
        </button>
      ))}
    </section>
  );
}
