import { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Info, UserRound } from 'lucide-react';
import { startRecovery, type Result } from '../domain/actions';
import { formatDate, formatShortDate, plural } from '../domain/dates';
import { contactGaps, isValidEmail } from '../domain/rules';
import type { AppState, DeviceView, Employee } from '../domain/types';
import { DeviceIcon, Drawer, Flags, InternationalTag, OwnerTag, StatusBadge } from './ui';
import {
  countryOptions,
  DepartureDropdown,
  matchesCountry,
  matchesDeparture,
  matchesScopedSearch,
  NO_DEPARTURE,
  ScopedSearch,
  type DepartureFilter,
  type SearchField,
} from './filters';

interface Props {
  views: DeviceView[];
  employeeId?: string;
  serials?: string[];
  run: (fn: (s: AppState) => Result) => Result;
  onViewDetails: (employeeId: string) => void;
  onClose: () => void;
}

interface Candidate {
  employee: Employee;
  devices: DeviceView[];
  daysSince: number;
  international: boolean;
  missingInfo: string[];
}

/** Same scoped-search fields as the listing (minus contact details that may be missing). */
const PICKER_SEARCH_FIELDS: SearchField<Candidate>[] = [
  { key: 'name', label: 'Employee name', get: (c) => c.employee.name },
  { key: 'id', label: 'Employee ID', get: (c) => c.employee.id },
  { key: 'department', label: 'Department', get: (c) => c.employee.department ?? '' },
  { key: 'email', label: 'Personal email', get: (c) => c.employee.email ?? '' },
  { key: 'address', label: 'Address', get: (c) => c.employee.address ?? '' },
  { key: 'device', label: 'Device', get: (c) => c.devices.map((d) => d.device.name).join(' ') },
  { key: 'serial', label: 'Serial number', get: (c) => c.devices.map((d) => d.device.serial).join(' ') },
];

const isStartable = (v: DeviceView) => v.eligibility.hardReasons.length === 0;

/**
 * Start recovery workflow. Step 1: pick an eligible employee (searchable, filterable,
 * ineligible employees are not listed). Step 2: choose devices, confirm contact, send kit.
 */
export function StartRecoveryDrawer({ views, employeeId: initialEmp, serials: initialSerials, run, onViewDetails, onClose }: Props) {
  // Eligible employees only: at least one device that can start recovery (missing contact info is fixable in-form).
  const candidates = useMemo<Candidate[]>(() => {
    const byEmp = new Map<string, DeviceView[]>();
    for (const v of views) if (isStartable(v)) byEmp.set(v.employee.id, [...(byEmp.get(v.employee.id) ?? []), v]);
    return [...byEmp.values()]
      .map((devices) => ({
        employee: devices[0].employee,
        devices,
        daysSince: devices[0].daysSinceDeparture,
        international: devices[0].international,
        missingInfo: contactGaps(devices[0].employee),
      }))
      .sort((a, b) => b.daysSince - a.daysSince || a.employee.name.localeCompare(b.employee.name));
  }, [views]);

  const [employeeId, setEmployeeId] = useState<string>(initialEmp && candidates.some((c) => c.employee.id === initialEmp) ? initialEmp : '');
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('all');
  const [countryFilter, setCountryFilter] = useState('');
  const [departure, setDeparture] = useState<DepartureFilter>(NO_DEPARTURE);

  const empViews = views.filter((v) => v.employee.id === employeeId && isStartable(v));
  const emp = empViews[0]?.employee;

  const defaultSelection = (id: string, preferred?: string[]) => {
    const list = views.filter((v) => v.employee.id === id && isStartable(v));
    const pre = preferred?.filter((s) => list.some((v) => v.device.serial === s));
    return new Set(pre && pre.length ? pre : list.map((v) => v.device.serial));
  };

  const [selected, setSelected] = useState<Set<string>>(() => (employeeId ? defaultSelection(employeeId, initialSerials) : new Set()));
  const [email, setEmail] = useState(emp?.email ?? '');
  const [country, setCountry] = useState(emp?.country ?? '');
  const [address, setAddress] = useState(emp?.address ?? '');
  const [touched, setTouched] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [done, setDone] = useState<{ message: string; serials: string[] } | null>(null);

  const chooseEmployee = (id: string) => {
    setEmployeeId(id);
    const e = views.find((v) => v.employee.id === id)?.employee;
    setEmail(e?.email ?? '');
    setCountry(e?.country ?? '');
    setAddress(e?.address ?? '');
    setSelected(defaultSelection(id));
    setTouched(false);
    setSubmitError(null);
  };

  const errors = {
    email: !email.trim() ? 'Personal email is required to send kit instructions.' : !isValidEmail(email) ? 'Enter a valid email address.' : null,
    country: !country.trim() ? 'Country is required.' : null,
    address: !address.trim() ? 'Ship-from address is required to ship a kit.' : null,
  };
  const hasErrors = !!(errors.email || errors.country || errors.address);
  const original = emp ? contactGaps(emp) : [];

  const submit = () => {
    setTouched(true);
    setSubmitError(null);
    if (!emp || selected.size === 0 || hasErrors) return;
    const res = run((s) => startRecovery(s, emp.id, [...selected], { email, country, address }));
    if (!res.ok) setSubmitError(res.error);
    else setDone({ message: res.message, serials: [...selected] });
  };

  // ---------- Success ----------
  if (done) {
    // Look up without the "startable" filter: the devices are no longer startable once the kit is sent.
    const after = views.filter((v) => done.serials.includes(v.device.serial));
    return (
      <Drawer labelId="start-title" title="Recovery started" onClose={onClose} footer={<><button className="btn" onClick={() => onViewDetails(employeeId)}>View recovery details</button><button className="btn btn-primary" onClick={onClose}>Done</button></>}>
        <div className="callout ok">
          <CheckCircle2 size={18} color="var(--green-700)" />
          <div>
            <h4>{done.message}</h4>
          </div>
        </div>
        <section>
          <div className="section-title">What happens next</div>
          {after.map((v) => (
            <div key={v.device.serial} className="check-row" style={{ marginBottom: 8 }}>
              <DeviceIcon device={v.device} />
              <div style={{ flex: 1 }}>
                <strong>{v.device.name}</strong> <span className="mono muted">{v.device.serial}</span>
                <div style={{ marginTop: 4, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <StatusBadge stage={v.recovery.stage} /> <span className="small">Next: {v.next.label}</span> <OwnerTag next={v.next} />
                </div>
              </div>
            </div>
          ))}
          <p className="note">
            <Info size={14} /> You'll see progress here as the kit is delivered and the device comes back. Flags alert you if it stalls.
          </p>
        </section>
      </Drawer>
    );
  }

  // ---------- Step 1: pick an employee ----------
  if (!emp) {
    const shown = candidates.filter(
      (c) =>
        matchesScopedSearch(c, query, scope, PICKER_SEARCH_FIELDS) &&
        matchesCountry(c.employee.country, c.international, countryFilter) &&
        matchesDeparture(c.daysSince, c.employee.lastDay, departure),
    );
    const countries = countryOptions(candidates.map((c) => c.employee.country));
    const anyFilter = !!(query || countryFilter || departure.mode || scope !== 'all');
    const clearAll = () => {
      setQuery('');
      setScope('all');
      setCountryFilter('');
      setDeparture(NO_DEPARTURE);
    };

    return (
      <Drawer
        labelId="start-title"
        title="Start recovery"
        subtitle="Choose a departed employee to send a recovery kit to."
        onClose={onClose}
        footer={
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
        }
      >
        <div className="picker-tools">
          <ScopedSearch
            value={query}
            onChange={setQuery}
            scope={scope}
            onScope={setScope}
            fields={PICKER_SEARCH_FIELDS}
            ariaLabel="Search eligible employees"
            autoFocus
            country={countryFilter}
            onCountry={setCountryFilter}
            countries={countries}
          />
          <div className="filter-row" role="group" aria-label="Filter employees">
            <DepartureDropdown value={departure} onChange={setDeparture} />
          </div>
          <div className="picker-summary">
            <span className="muted small" aria-live="polite">
              {shown.length} of {plural(candidates.length, 'employee')}
            </span>
            {anyFilter && (
              <button className="btn-link" onClick={clearAll}>
                Clear filters
              </button>
            )}
          </div>
        </div>

        {shown.length === 0 ? (
          <div className="empty" style={{ padding: 24 }}>
            No eligible employees match.{' '}
            {anyFilter && (
              <button className="btn-link" onClick={clearAll}>
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <ul className="picker-list" aria-label="Eligible employees">
            {shown.map((c) => (
              <li key={c.employee.id}>
                <button className="picker-item" onClick={() => chooseEmployee(c.employee.id)}>
                  <span className="avatar" aria-hidden>
                    <UserRound size={14} />
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="picker-name">
                      {c.employee.name}{' '}
                      <span className="muted small">
                        {c.employee.id}
                        {c.employee.department ? ` · ${c.employee.department}` : ''}
                      </span>
                    </span>
                    <span className="picker-meta">
                      Departure date {formatShortDate(c.employee.lastDay)}
                      {c.daysSince > 0 ? ` · ${plural(c.daysSince, 'day')} ago` : c.daysSince === 0 ? ' · today' : ` · in ${plural(-c.daysSince, 'day')} (pre-departure kit)`}
                      {' · '}
                      {c.devices.map((d) => d.device.name).join(', ')}
                    </span>
                    <span className="badges" style={{ marginTop: 4 }}>
                      {c.international && <InternationalTag />}
                      <Flags flags={c.devices[0].flags.filter((f) => f.severity !== 'info')} empty={null} />
                    </span>
                  </span>
                  <span className="btn btn-sm" aria-hidden>
                    Select
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Drawer>
    );
  }

  // ---------- Step 2: devices + contact ----------
  return (
    <Drawer
      labelId="start-title"
      title="Start recovery"
      subtitle="Confirm devices and where to send the kit."
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={submit} disabled={selected.size === 0}>
            Send kit{selected.size > 0 ? ` (${plural(selected.size, 'device')})` : ''}
          </button>
        </>
      }
    >
      <div className="selected-emp">
        <span className="avatar" aria-hidden>
          <UserRound size={14} />
        </span>
        <div style={{ flex: 1 }}>
          <strong>{emp.name}</strong> <span className="muted small">{emp.id}{emp.department ? ` · ${emp.department}` : ''}</span>
          <div className="muted small">
            Departure date {formatDate(emp.lastDay)} · {emp.country ?? 'country missing'}
          </div>
        </div>
        <button className="btn btn-sm btn-ghost" onClick={() => setEmployeeId('')}>
          <ArrowLeft size={14} /> Change
        </button>
      </div>

      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="section-title">Devices · one kit</legend>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {empViews.map((v) => {
            const id = `dev-${v.device.serial}`;
            return (
              <label key={v.device.serial} htmlFor={id} className="check-row">
                <input
                  id={id}
                  type="checkbox"
                  aria-label={`${v.device.name} (${v.device.serial})`}
                  checked={selected.has(v.device.serial)}
                  onChange={(e) => {
                    const n = new Set(selected);
                    e.target.checked ? n.add(v.device.serial) : n.delete(v.device.serial);
                    setSelected(n);
                  }}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <DeviceIcon device={v.device} /> <strong>{v.device.name}</strong> <span className="mono muted">{v.device.serial}</span>
                  </div>
                  <div style={{ marginTop: 4 }}>
                    <StatusBadge stage={v.recovery.stage} />
                  </div>
                </div>
              </label>
            );
          })}
        </div>
        {touched && selected.size === 0 && <span className="err small" style={{ color: 'var(--red-700)' }}>Select at least one device.</span>}
      </fieldset>

      <section>
        <div className="section-title">Employee contact for the kit</div>
        {original.length > 0 && (
          <div className="callout medium" style={{ marginBottom: 12 }}>
            <Info size={16} color="var(--amber-700)" />
            <p>{original.join(' · ')}. Add it below to continue — the change is saved to the employee record.</p>
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field">
            <label htmlFor="sr-email">Personal email</label>
            <input id="sr-email" data-autofocus={!emp.email ? '' : undefined} className={`input ${touched && errors.email ? 'invalid' : ''}`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={touched && !!errors.email} aria-describedby="sr-email-err" />
            {touched && errors.email && <span id="sr-email-err" className="err">{errors.email}</span>}
          </div>
          <div className="field">
            <label htmlFor="sr-country">Country</label>
            <input id="sr-country" className={`input ${touched && errors.country ? 'invalid' : ''}`} value={country} onChange={(e) => setCountry(e.target.value)} aria-invalid={touched && !!errors.country} />
            {touched && errors.country && <span className="err">{errors.country}</span>}
            {country.trim() && country.trim() !== 'United States' && <span className="hint">International: expect longer timelines and customs paperwork.</span>}
          </div>
          <div className="field">
            <label htmlFor="sr-address">Ship-from address</label>
            <textarea id="sr-address" rows={2} data-autofocus={emp.email && !emp.address ? '' : undefined} className={`input ${touched && errors.address ? 'invalid' : ''}`} value={address} onChange={(e) => setAddress(e.target.value)} aria-invalid={touched && !!errors.address} />
            {touched && errors.address && <span className="err">{errors.address}</span>}
          </div>
        </div>
      </section>

      <section className="callout">
        <Info size={16} />
        <div>
          <h4>What happens when you start recovery</h4>
          <ol className="steps-list">
            <li>One recovery kit is sent to the address above for all selected devices (stage: Kit sent).</li>
            <li>The employee receives packing and return instructions by email.</li>
            <li>You track Kit delivered → In transit → Received here; flags alert you if it stalls.</li>
          </ol>
        </div>
      </section>
      {submitError && (
        <div className="callout high" role="alert">
          <p>{submitError}</p>
        </div>
      )}
    </Drawer>
  );
}
