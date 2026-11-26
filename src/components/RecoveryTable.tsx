import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import {
  countryOptions,
  DepartureDropdown,
  FilterDropdown,
  matchesCountry,
  matchesDeparture,
  matchesScopedSearch,
  NO_DEPARTURE,
  ScopedSearch,
  type DepartureFilter,
  type FilterOption,
  type SearchField,
} from './filters';
import { formatDate, plural } from '../domain/dates';
import { METRIC_PREDICATE, STAGE_LABEL, type MetricKey } from '../domain/rules';
import type { DeviceView, Flag, FlagKey, Stage } from '../domain/types';
import { actionButtonLabel, intentFor, type Intent } from './intents';
import { DeviceIcon, Flags, InternationalTag, OwnerTag, StageProgress, StatusBadge } from './ui';

export type TabKey = 'all' | 'attention' | 'upcoming';

const METRIC_LABEL: Record<MetricKey, string> = {
  outstanding: 'Outstanding devices',
  urgent: 'Urgent',
  action: 'Needs action',
  review: 'To review',
  upcoming: 'Upcoming',
};

const STAGE_ORDER: Stage[] = ['upcoming', 'not_started', 'kit_sent', 'kit_delivered', 'in_transit', 'received', 'complete', 'vendor'];

interface Props {
  views: DeviceView[];
  tab: TabKey;
  onTab: (t: TabKey) => void;
  metric: MetricKey | null;
  onMetric: (m: MetricKey | null) => void;
  search: string;
  onSearch: (s: string) => void;
  stage: Stage | '';
  onStage: (s: Stage | '') => void;
  onIntent: (i: Intent) => void;
}

const TAB_PRED: Record<TabKey, (v: DeviceView) => boolean> = {
  all: () => true,
  attention: (v) => v.needsAttention,
  upcoming: (v) => v.recovery.stage === 'upcoming',
};

/** Fields the listing search can be scoped to. */
const SEARCH_FIELDS: SearchField<DeviceView>[] = [
  { key: 'name', label: 'Employee name', get: (v) => v.employee.name },
  { key: 'id', label: 'Employee ID', get: (v) => v.employee.id },
  { key: 'department', label: 'Department', get: (v) => v.employee.department ?? '' },
  { key: 'email', label: 'Personal email', get: (v) => v.employee.email ?? '' },
  { key: 'address', label: 'Address', get: (v) => v.employee.address ?? '' },
  { key: 'device', label: 'Device', get: (v) => v.device.name },
  { key: 'serial', label: 'Serial number', get: (v) => v.device.serial },
];

type FlagFilter = '' | 'any' | 'none' | FlagKey;
const FLAG_OPTIONS: FilterOption[] = [
  { value: 'any', label: 'Has a flag' },
  { value: 'none', label: 'No flags' },
  { value: 'unresponsive', label: 'Unresponsive' },
  { value: 'over_30', label: '30+ days' },
  { value: 'missing_contact', label: 'Missing contact' },
  { value: 'missing_address', label: 'Missing address' },
  { value: 'start_overdue', label: 'Start overdue' },
  { value: 'not_shipped_back', label: 'Not shipped back' },
  { value: 'damaged', label: 'Damaged' },
  { value: 'escalated', label: 'Escalated' },
];

const STAGE_OPTIONS: FilterOption[] = STAGE_ORDER.map((s) => ({ value: s, label: STAGE_LABEL[s] }));

function matchesFlag(v: DeviceView, f: FlagFilter) {
  if (!f) return true;
  const active = v.flags.filter((x) => x.key === 'escalated' || x.severity !== 'info');
  if (f === 'any') return active.length > 0;
  if (f === 'none') return active.length === 0;
  return v.flags.some((x) => x.key === f);
}

function daysLabel(v: DeviceView) {
  const d = v.daysSinceDeparture;
  if (d < 0) return `in ${plural(-d, 'day')}`;
  if (d === 0) return 'today';
  return `${plural(d, 'day')} ago`;
}

function uniqueFlags(views: DeviceView[]): Flag[] {
  const seen = new Map<string, Flag>();
  for (const v of views) for (const f of v.flags) if (!seen.has(f.key)) seen.set(f.key, f);
  return [...seen.values()];
}

export function RecoveryTable(p: Props) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [scope, setScope] = useState('all');
  const [flag, setFlag] = useState<FlagFilter>('');
  const [country, setCountry] = useState('');
  const [departure, setDeparture] = useState<DepartureFilter>(NO_DEPARTURE);
  const countries = useMemo(() => countryOptions(p.views.map((v) => v.employee.country)), [p.views]);

  const tabCounts = useMemo(() => {
    const emps = (pred: (v: DeviceView) => boolean) => new Set(p.views.filter(pred).map((v) => v.employee.id)).size;
    return { all: emps(TAB_PRED.all), attention: emps(TAB_PRED.attention), upcoming: emps(TAB_PRED.upcoming) };
  }, [p.views]);

  const filtered = p.views.filter(
    (v) =>
      TAB_PRED[p.tab](v) &&
      (!p.metric || METRIC_PREDICATE[p.metric](v)) &&
      (!p.stage || v.recovery.stage === p.stage) &&
      matchesFlag(v, flag) &&
      matchesCountry(v.employee.country, v.international, country) &&
      matchesDeparture(v.daysSinceDeparture, v.employee.lastDay, departure) &&
      matchesScopedSearch(v, p.search, scope, SEARCH_FIELDS),
  );

  // Group by employee, preserving urgency order (first device = most urgent).
  const groups: { employeeId: string; matching: DeviceView[]; all: DeviceView[] }[] = [];
  const index = new Map<string, number>();
  for (const v of filtered) {
    if (!index.has(v.employee.id)) {
      index.set(v.employee.id, groups.length);
      groups.push({ employeeId: v.employee.id, matching: [], all: p.views.filter((x) => x.employee.id === v.employee.id) });
    }
    groups[index.get(v.employee.id)!].matching.push(v);
  }

  const filtersActive = !!(p.metric || p.stage || p.search || flag || country || departure.mode || scope !== 'all');
  const clear = () => {
    p.onMetric(null);
    p.onStage('');
    p.onSearch('');
    setFlag('');
    setCountry('');
    setDeparture(NO_DEPARTURE);
    setScope('all');
  };
  const toggle = (id: string) =>
    setExpanded((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  return (
    <section className="card table-card" aria-label="Employee recoveries">
      <div className="tabs" role="tablist">
        {(
          [
            ['all', 'All recoveries'],
            ['attention', 'Needs attention'],
            ['upcoming', 'Upcoming'],
          ] as [TabKey, string][]
        ).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={p.tab === k} className={`tab ${p.tab === k ? 'active' : ''}`} onClick={() => p.onTab(k)}>
            {label} <span className="count">{tabCounts[k]}</span>
          </button>
        ))}
      </div>
      <div className="toolbar">
        <ScopedSearch
          value={p.search}
          onChange={p.onSearch}
          scope={scope}
          onScope={setScope}
          fields={SEARCH_FIELDS}
          ariaLabel="Search recoveries"
          country={country}
          onCountry={setCountry}
          countries={countries}
        />
        <DepartureDropdown value={departure} onChange={setDeparture} />
        <FilterDropdown label="Stage" value={p.stage} options={STAGE_OPTIONS} onChange={(v) => p.onStage(v as Stage | '')} />
        <FilterDropdown label="Flags" value={flag} options={FLAG_OPTIONS} onChange={(v) => setFlag(v as FlagFilter)} />
        {p.metric && (
          <span className="filter-chip">
            {METRIC_LABEL[p.metric]}
            <button aria-label={`Remove ${METRIC_LABEL[p.metric]} filter`} onClick={() => p.onMetric(null)}>
              <X size={12} />
            </button>
          </span>
        )}
        {filtersActive && (
          <button className="btn btn-sm btn-ghost" onClick={clear}>
            Clear filters
          </button>
        )}
        <span className="result-count" aria-live="polite">
          {plural(groups.length, 'employee')} · {plural(filtered.length, 'device')}
        </span>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Employee</th>
              <th className="col-country">Country</th>
              <th>Last working day</th>
              <th>Devices</th>
              <th>Stage</th>
              <th>Flags</th>
              <th>Next action</th>
            </tr>
          </thead>
          <tbody>
            {groups.length === 0 && (
              <tr>
                <td colSpan={7} className="empty">
                  No recoveries match the current filters.{' '}
                  {filtersActive && (
                    <button className="btn-link" onClick={clear}>
                      Clear filters
                    </button>
                  )}
                </td>
              </tr>
            )}
            {groups.map(({ employeeId, matching, all }) => {
              const top = matching[0];
              const emp = top.employee;
              const multi = all.length > 1;
              const isOpen = expanded.has(employeeId);
              const sameKind = matching.filter((v) => v !== top && v.next.kind === top.next.kind);
              const stages = [...new Set(matching.map((v) => v.recovery.stage))];
              return (
                <Fragment key={employeeId}>
                  <tr className="emp-row" onClick={() => p.onIntent({ type: 'details', employeeId, serial: top.device.serial })}>
                    <td>
                      <div className="emp-cell">
                        {multi ? (
                          <button
                            className="icon-btn chev"
                            aria-expanded={isOpen}
                            aria-label={`${isOpen ? 'Collapse' : 'Expand'} devices for ${emp.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggle(employeeId);
                            }}
                          >
                            {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                          </button>
                        ) : (
                          <span style={{ width: 28, display: 'inline-block' }} />
                        )}
                        <div>
                          <div className="emp-name">{emp.name}</div>
                          <div className="muted small">{emp.id}</div>
                          {emp.department && <div className="muted small">{emp.department}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="col-country">
                      {emp.country ?? <span className="missing">Missing</span>}
                      {top.international && (
                        <div style={{ marginTop: 4 }}>
                          <InternationalTag />
                        </div>
                      )}
                    </td>
                    <td>
                      <div>{formatDate(emp.lastDay)}</div>
                      <div className={`days ${top.deadline && top.deadline.overdueBy > 0 ? 'over' : ''}`}>{daysLabel(top)}</div>
                    </td>
                    <td>
                      <div className="dev-list">
                        {multi ? (
                          <>
                            <span className="dev-line">
                              <strong>{plural(all.length, 'device')}</strong>
                              {matching.length < all.length && <span className="muted small">({matching.length} match)</span>}
                            </span>
                            {all.map((v) => (
                              <span key={v.device.serial} className="dev-line muted small">
                                <DeviceIcon device={v.device} size={12} /> {v.device.name}
                              </span>
                            ))}
                          </>
                        ) : (
                          <>
                            <span className="dev-line">
                              <DeviceIcon device={top.device} /> {top.device.name}
                            </span>
                            <span className="mono muted">{top.device.serial}</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td>
                      {multi && stages.length > 1 ? (
                        <div className="badges" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                          {stages.map((s) => (
                            <span key={s} className="stage-cell">
                              <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                <StatusBadge stage={s} />
                                <span className="muted small">×{matching.filter((v) => v.recovery.stage === s).length}</span>
                              </span>
                              <StageProgress stage={s} />
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="stage-cell">
                          <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                            <StatusBadge stage={top.recovery.stage} assumed={!!top.recovery.stageAssumed} />
                            {multi && <span className="muted small">×{matching.length}</span>}
                          </span>
                          <StageProgress stage={top.recovery.stage} />
                        </span>
                      )}
                    </td>
                    <td>
                      <Flags flags={uniqueFlags(matching)} />
                    </td>
                    <td>
                      <NextCell v={top} siblings={sameKind} onIntent={p.onIntent} />
                    </td>
                  </tr>
                  {multi &&
                    isOpen &&
                    all.map((v) => (
                      <tr key={v.device.serial} className="dev-row" onClick={() => p.onIntent({ type: 'details', employeeId, serial: v.device.serial })}>
                        <td colSpan={2}>
                          <div style={{ paddingLeft: 36 }}>
                            <span className="dev-line">
                              <DeviceIcon device={v.device} /> {v.device.name}
                            </span>
                            <span className="mono muted">{v.device.serial}</span>
                          </div>
                        </td>
                        <td>
                          <span className="muted small">Inventory: {v.device.inventoryStatus}</span>
                        </td>
                        <td>
                          {v.deadline ? (
                            <span className={`days ${v.deadline.overdueBy ? 'over' : ''}`}>
                              {v.deadline.overdueBy ? `${v.deadline.overdueBy} days overdue` : `${v.deadline.remaining} days to target`}
                            </span>
                          ) : (
                            <span className="muted small">—</span>
                          )}
                        </td>
                        <td>
                          <span className="stage-cell">
                            <StatusBadge stage={v.recovery.stage} assumed={!!v.recovery.stageAssumed} />
                            <StageProgress stage={v.recovery.stage} />
                          </span>
                        </td>
                        <td>
                          <Flags flags={v.flags} />
                        </td>
                        <td>
                          <NextCell v={v} siblings={[]} onIntent={p.onIntent} />
                        </td>
                      </tr>
                    ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function NextCell({ v, siblings, onIntent }: { v: DeviceView; siblings: DeviceView[]; onIntent: (i: Intent) => void }) {
  return (
    <div className="next-cell">
      {v.next.needsYou ? (
        <button
          className="btn btn-sm"
          onClick={(e) => {
            e.stopPropagation();
            onIntent(intentFor(v, siblings));
          }}
        >
          {actionButtonLabel(v)}
          {siblings.length > 0 && ` (${siblings.length + 1})`}
        </button>
      ) : (
        <span style={{ fontSize: 13, color: 'var(--gray-700)' }}>{v.next.label}</span>
      )}
      <OwnerTag next={v.next} />
    </div>
  );
}
