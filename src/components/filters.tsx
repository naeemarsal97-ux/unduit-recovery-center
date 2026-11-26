import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { formatShortDate } from '../domain/dates';

/**
 * Shared search + filter controls, used by both the recoveries listing and the
 * Start recovery picker so the two search experiences are identical.
 */

// ---------- popover plumbing ----------

function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);
  return { open, setOpen, ref };
}

// ---------- scoped search ----------

export interface SearchField<T> {
  key: string;
  label: string;
  get: (item: T) => string;
}

export function matchesScopedSearch<T>(item: T, query: string, scope: string, fields: SearchField<T>[]): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const used = scope === 'all' ? fields : fields.filter((f) => f.key === scope);
  const hay = used.map((f) => f.get(item)).join(' ').toLowerCase();
  return q.split(/\s+/).every((t) => hay.includes(t));
}

interface ScopedSearchProps<T> {
  value: string;
  onChange: (v: string) => void;
  scope: string;
  onScope: (s: string) => void;
  fields: SearchField<T>[];
  ariaLabel: string;
  autoFocus?: boolean;
  /** Optional country filter shown as its own section inside the search panel. */
  country?: string;
  onCountry?: (c: string) => void;
  countries?: FilterOption[];
}

/**
 * Main search box. Clicking it opens a panel to scope the search to one field and,
 * when provided, to filter by country.
 */
export function ScopedSearch<T>({ value, onChange, scope, onScope, fields, ariaLabel, autoFocus, country = '', onCountry, countries }: ScopedSearchProps<T>) {
  const { open, setOpen, ref } = usePopover();
  const active = fields.find((f) => f.key === scope);
  const activeCountry = countries?.find((c) => c.value === country);
  return (
    <div className="search search-adv" ref={ref}>
      <Search size={16} aria-hidden />
      <input
        className="input"
        type="search"
        placeholder={active ? `Search by ${active.label.toLowerCase()}` : 'Search employees, devices and more'}
        aria-label={ariaLabel}
        aria-expanded={open}
        value={value}
        data-autofocus={autoFocus ? '' : undefined}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(e) => onChange(e.target.value)}
      />
      {(active || activeCountry) && (
        <span className="search-pills">
          {active && <span className="scope-pill">{active.label}</span>}
          {activeCountry && onCountry && (
            <span className="scope-pill removable">
              {activeCountry.label}
              <button type="button" aria-label={`Clear country filter ${activeCountry.label}`} onClick={() => onCountry('')}>
                <X size={11} />
              </button>
            </span>
          )}
        </span>
      )}
      {open && (
        <div className="search-panel" role="group" aria-label="Search options">
          <div className="section-title" style={{ marginBottom: 6 }}>
            Search in
          </div>
          <div className="scope-list">
            {[{ key: 'all', label: 'All fields' }, ...fields].map((f) => (
              <button
                key={f.key}
                type="button"
                className={`scope-opt ${scope === f.key ? 'active' : ''}`}
                aria-pressed={scope === f.key}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onScope(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>
          {countries && onCountry && (
            <>
              <div className="section-title" style={{ margin: '12px 0 6px' }}>
                Country
              </div>
              <div className="scope-list" role="group" aria-label="Filter by country">
                {countries.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className={`scope-opt ${country === c.value ? 'active' : ''}`}
                    aria-pressed={country === c.value}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onCountry(country === c.value ? '' : c.value)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- filter dropdown (single select) ----------

export interface FilterOption {
  value: string;
  label: string;
}

interface FilterDropdownProps {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (v: string) => void;
  /** Override for the button text when a value is set. */
  valueLabel?: string;
  children?: (close: () => void) => ReactNode;
  align?: 'left' | 'right';
}

/** A filter button that opens its own dropdown of options. Shows "Label: Value" when set. */
export function FilterDropdown({ label, value, options, onChange, valueLabel, children, align = 'left' }: FilterDropdownProps) {
  const { open, setOpen, ref } = usePopover();
  const selected = options.find((o) => o.value === value);
  const shown = valueLabel ?? selected?.label;
  const close = () => setOpen(false);
  return (
    <div className="fdd" ref={ref}>
      <button type="button" className={`fdd-btn ${value ? 'active' : ''}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="fdd-label">
          {label}
          {value && shown ? <>: <strong>{shown}</strong></> : null}
        </span>
        <ChevronDown size={14} aria-hidden />
      </button>
      {value && (
        <button type="button" className="fdd-clear" aria-label={`Clear ${label} filter`} onClick={() => onChange('')}>
          <X size={12} />
        </button>
      )}
      {open && (
        <div className={`fdd-panel ${align === 'right' ? 'right' : ''}`}>
          <ul className="fdd-list" role="listbox" aria-label={label}>
            {options.map((o) => (
              <li key={o.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={o.value === value}
                  className={`fdd-opt ${o.value === value ? 'selected' : ''}`}
                  onClick={() => {
                    onChange(o.value === value ? '' : o.value);
                    if (o.value !== 'range') close();
                  }}
                >
                  <span>{o.label}</span>
                  {o.value === value && <Check size={14} aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
          {children?.(close)}
          {value && (
            <div className="fdd-foot">
              <button
                type="button"
                className="btn-link"
                onClick={() => {
                  onChange('');
                  close();
                }}
              >
                Clear
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- departure date ----------

export type DepartureMode = '' | 'week' | 'older' | 'upcoming' | 'range';
export interface DepartureFilter {
  mode: DepartureMode;
  from: string;
  to: string;
}
export const NO_DEPARTURE: DepartureFilter = { mode: '', from: '', to: '' };

const DEPARTURE_OPTIONS: FilterOption[] = [
  { value: 'week', label: 'Departed in last 7 days' },
  { value: 'older', label: 'Departed over 7 days ago' },
  { value: 'upcoming', label: 'Departing soon' },
  { value: 'range', label: 'Date range…' },
];

export function matchesDeparture(daysSince: number, lastDay: string, f: DepartureFilter): boolean {
  switch (f.mode) {
    case 'week':
      return daysSince >= 0 && daysSince <= 7;
    case 'older':
      return daysSince > 7;
    case 'upcoming':
      return daysSince < 0;
    case 'range':
      return (!f.from || lastDay >= f.from) && (!f.to || lastDay <= f.to);
    default:
      return true;
  }
}

/** Departure date filter: presets plus a custom From/To range inside the same dropdown. */
export function DepartureDropdown({ value, onChange }: { value: DepartureFilter; onChange: (f: DepartureFilter) => void }) {
  const invalid = value.mode === 'range' && !!value.from && !!value.to && value.from > value.to;
  const rangeLabel =
    value.mode === 'range'
      ? value.from && value.to
        ? `${formatShortDate(value.from)} – ${formatShortDate(value.to)}`
        : value.from
          ? `From ${formatShortDate(value.from)}`
          : value.to
            ? `Until ${formatShortDate(value.to)}`
            : 'Date range'
      : undefined;
  return (
    <FilterDropdown
      label="Departure date"
      value={value.mode}
      options={DEPARTURE_OPTIONS}
      valueLabel={rangeLabel}
      onChange={(mode) => onChange({ ...NO_DEPARTURE, mode: mode as DepartureMode, ...(mode === 'range' ? { from: value.from, to: value.to } : {}) })}
    >
      {(close) =>
        value.mode === 'range' && (
          <div className="date-range" role="group" aria-label="Departure date range">
            <div className="field">
              <label htmlFor="dr-from">From</label>
              <input id="dr-from" type="date" className={`input ${invalid ? 'invalid' : ''}`} value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="dr-to">To</label>
              <input id="dr-to" type="date" className={`input ${invalid ? 'invalid' : ''}`} value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} />
            </div>
            {invalid && <span className="err" style={{ gridColumn: '1 / -1' }}>"From" must be on or before "To".</span>}
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-sm btn-primary" disabled={invalid} onClick={close}>
                Apply
              </button>
            </div>
          </div>
        )
      }
    </FilterDropdown>
  );
}

/** Country options: "International only" plus every country present. */
export function countryOptions(countries: (string | null)[]): FilterOption[] {
  const list = [...new Set(countries.filter((c): c is string => !!c))].sort();
  return [{ value: '__intl', label: 'International only' }, ...list.map((c) => ({ value: c, label: c }))];
}

export function matchesCountry(country: string | null, international: boolean, f: string): boolean {
  if (!f) return true;
  if (f === '__intl') return international;
  return country === f;
}
