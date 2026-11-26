import { useState } from 'react';
import { AlertCircle, Check, CheckCircle2, FlaskConical, Info, Pencil } from 'lucide-react';
import { formatDate, plural } from '../domain/dates';
import { DAMAGE_DECISION_LABEL, DEMO_NEXT, isValidEmail, lifecycleSteps, STAGE_LABEL, STAGE_MEANING } from '../domain/rules';
import type { ContactInput, Result } from '../domain/actions';
import type { ActivityEvent, AppState, DeviceView, Employee } from '../domain/types';
import { intentFor, type Intent } from './intents';
import { DeviceIcon, Drawer, Flags, InternationalTag, OwnerTag, StatusBadge } from './ui';
import { RECOVERY_TARGET_DAYS } from '../domain/constants';

interface Props {
  state: AppState;
  views: DeviceView[];
  employeeId: string;
  serial?: string;
  /** Open with the contact section in edit mode. */
  editContact?: boolean;
  onSaveContact: (employeeId: string, input: ContactInput) => Result;
  onIntent: (i: Intent) => void;
  onSimulate: (serial: string) => void;
  onClose: () => void;
}

export function DetailsDrawer({ state, views, employeeId, serial, editContact, onSaveContact, onIntent, onSimulate, onClose }: Props) {
  const empViews = views.filter((v) => v.employee.id === employeeId);
  const [selected, setSelected] = useState<string>(serial ?? empViews[0]?.device.serial);
  const [editing, setEditing] = useState(!!editContact);
  const v = empViews.find((x) => x.device.serial === selected) ?? empViews[0];
  if (!v) return null;
  const emp = v.employee;
  const r = v.recovery;
  const d = v.daysSinceDeparture;

  const attention = v.flags.filter((f) => f.severity !== 'info');
  const topIssue = attention[0];
  const red = topIssue && (topIssue.severity === 'urgent' || topIssue.severity === 'blocked');
  const canRemind = v.outstanding && ['kit_sent', 'kit_delivered'].includes(r.stage) && !!emp.email;
  const canEscalate = v.outstanding && !r.escalatedOn && v.flags.some((f) => ['over_30', 'unresponsive', 'not_shipped_back'].includes(f.key));
  const primary = v.next.needsYou ? intentFor(v) : null;
  const demo = DEMO_NEXT[r.stage];
  const demoBlocked = r.stage === 'received' && !!r.damage && !r.damageDecision;

  const events = state.events
    .filter((e) => e.employeeId === employeeId && (e.serial === null || e.serial === v.device.serial))
    .sort((a, b) => effectiveDate(a, emp.lastDay).localeCompare(effectiveDate(b, emp.lastDay)) || a.seq - b.seq);

  return (
    <Drawer
      labelId="details-title"
      title={emp.name}
      subtitle={
        <>
          {emp.id}
          {emp.department ? ` · ${emp.department}` : ''} · {emp.country ?? 'Country missing'} · Last working day {formatDate(emp.lastDay)} ({d < 0 ? `in ${plural(-d, 'day')}` : d === 0 ? 'today' : `${plural(d, 'day')} ago`})
        </>
      }
      onClose={onClose}
    >
      {/* Employee */}
      <section>
        <div className="section-title">
          Employee
          {!editing && (
            <button className="btn-link" style={{ marginLeft: 'auto', display: 'inline-flex', gap: 4, alignItems: 'center' }} onClick={() => setEditing(true)}>
              <Pencil size={12} /> Edit contact
            </button>
          )}
        </div>
        {editing ? (
          <ContactEditor
            key={emp.id}
            employee={emp}
            onCancel={() => setEditing(false)}
            onSave={(input) => {
              const res = onSaveContact(emp.id, input);
              if (res.ok) setEditing(false);
              return res;
            }}
          />
        ) : (
        <dl className="kv">
          <dt>Department</dt>
          <dd>{emp.department ?? <span className="muted">Not provided</span>}</dd>
          <dt>Personal email</dt>
          <dd>{emp.email ?? <Missing text="No personal email on file" />}</dd>
          <dt>Country</dt>
          <dd style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {emp.country ?? <Missing text="Missing" />}
            {v.international && <InternationalTag />}
          </dd>
          <dt>Ship-from address</dt>
          <dd>{emp.address ?? <Missing text="Address missing" />}</dd>
          <dt>Offboarding</dt>
          <dd>{v.departed ? `Left ${formatDate(emp.lastDay)}` : `Leaves ${formatDate(emp.lastDay)} · kit window opens ${formatDate(v.kitWindowOpens)}`}</dd>
        </dl>
        )}
        {v.international && <p className="note" style={{ marginTop: 6 }}><Info size={12} /> International: expect longer timelines and customs paperwork. This is a tag, not a problem.</p>}
      </section>

      {empViews.length > 1 && (
        <section>
          <div className="section-title">Devices ({empViews.length}) · one kit, tracked independently</div>
          <div className="dev-tabs" role="tablist">
            {empViews.map((x) => (
              <button key={x.device.serial} role="tab" aria-selected={x === v} className={`dev-tab ${x === v ? 'active' : ''}`} onClick={() => setSelected(x.device.serial)}>
                <DeviceIcon device={x.device} />
                <span>
                  <strong style={{ fontSize: 13 }}>{x.device.name}</strong>
                  <br />
                  <StatusBadge stage={x.recovery.stage} assumed={!!x.recovery.stageAssumed} />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Current issue & next action */}
      <section>
        <div className={`callout ${topIssue ? (red ? 'high' : topIssue.severity === 'review' ? '' : 'medium') : v.next.needsYou ? '' : 'ok'}`}>
          {topIssue ? <AlertCircle size={18} color={red ? 'var(--red-700)' : 'var(--amber-700)'} /> : v.next.needsYou ? <Info size={18} /> : <CheckCircle2 size={18} color="var(--green-700)" />}
          <div style={{ flex: 1 }}>
            <h4>{topIssue ? attention.map((f) => f.label).join(' · ') : v.next.needsYou ? 'Action needed' : 'No intervention needed right now'}</h4>
            {attention.map((f) => (
              <p key={f.key}>{f.reason}</p>
            ))}
            {r.escalatedOn && (
              <p>
                Escalated {formatDate(r.escalatedOn)}
                {r.escalationNote ? ` — note: ${r.escalationNote.replace(/[.\s]+$/, '')}` : ''}. Still outstanding until the device is received.
              </p>
            )}
            {r.damageDecision && <p>Damage decision recorded: {DAMAGE_DECISION_LABEL[r.damageDecision]}.</p>}
            <p style={{ marginTop: 8 }}>
              <strong>Next:</strong> {v.next.label}
              {v.next.owner !== 'IT Manager' && (
                <>
                  {' · '}
                  <OwnerTag next={v.next} />
                </>
              )}
            </p>
            {v.next.explanation && <p className="muted small">{v.next.explanation}</p>}
            <div className="callout-actions">
              {primary && primary.type === 'details' && primary.editContact
                ? !editing && (
                    <button className="btn btn-primary btn-sm" onClick={() => setEditing(true)}>
                      Edit contact
                    </button>
                  )
                : primary && (
                    <button className="btn btn-primary btn-sm" onClick={() => onIntent(primary)}>
                      {v.next.label}
                    </button>
                  )}
              {canRemind && v.next.kind !== 'remind' && (
                <button className="btn btn-sm" onClick={() => onIntent({ type: 'remind', serial: v.device.serial })}>
                  Send reminder
                </button>
              )}
              {canEscalate && v.next.kind !== 'escalate' && (
                <button className="btn btn-sm" onClick={() => onIntent({ type: 'escalate', serial: v.device.serial })}>
                  Escalate
                </button>
              )}
            </div>
          </div>
        </div>
        {!v.eligibility.eligible && v.eligibility.hardReasons.length > 0 && (r.stage === 'upcoming' || r.stage === 'vendor') && (
          <p className="note" style={{ marginTop: 8 }}>
            <Info size={14} /> Start recovery unavailable: {v.eligibility.hardReasons.join('; ')}.
          </p>
        )}
      </section>

      {/* Device */}
      <section>
        <div className="section-title">Device</div>
        <dl className="kv">
          <dt>Device</dt>
          <dd style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <DeviceIcon device={v.device} /> {v.device.name}
          </dd>
          <dt>Serial</dt>
          <dd className="mono">{v.device.serial}</dd>
          <dt>Inventory status</dt>
          <dd>{v.device.inventoryStatus}</dd>
          <dt>Stage</dt>
          <dd>
            <StatusBadge stage={r.stage} assumed={!!r.stageAssumed} />
            <div className="muted small" style={{ marginTop: 4 }}>{STAGE_MEANING[r.stage]}</div>
          </dd>
          <dt>Condition</dt>
          <dd>{r.damage ? `Damaged: ${r.damage}${r.damageDecision ? ` (decision: ${DAMAGE_DECISION_LABEL[r.damageDecision]})` : ''}` : 'No condition reported'}</dd>
          {r.vendorSince && (
            <>
              <dt>Custody</dt>
              <dd>
                Repair vendor since {formatDate(r.vendorSince)}
                {r.vendorConfirmed ? ' (handoff confirmed)' : ''}
              </dd>
            </>
          )}
          <dt>Reminders</dt>
          <dd>
            {v.totalReminders === 0 ? 'None sent' : plural(v.totalReminders, 'reminder')}
            {r.remindersBeforeImport > 0 && <span className="muted small"> ({r.remindersBeforeImport} before import, dates unavailable)</span>}
          </dd>
          <dt>Flags</dt>
          <dd>
            <Flags flags={v.flags} empty={<span className="muted">None</span>} />
          </dd>
        </dl>
      </section>

      {v.deadline && (
        <section className="deadline">
          <div className="section-title">30-day recovery target</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
            <span>
              Day {v.deadline.day} of {RECOVERY_TARGET_DAYS}
            </span>
            <strong style={{ color: v.deadline.overdueBy ? 'var(--red-700)' : 'var(--gray-800)' }}>
              {v.deadline.overdueBy ? `${v.deadline.overdueBy} days over` : `${v.deadline.remaining} days remaining`}
            </strong>
          </div>
          <div className={`bar ${v.deadline.overdueBy ? 'over' : v.deadline.remaining <= 7 ? 'warn' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={RECOVERY_TARGET_DAYS} aria-valuenow={Math.min(v.deadline.day, RECOVERY_TARGET_DAYS)} aria-label="Days elapsed against 30-day target">
            <span style={{ width: `${Math.min(100, (v.deadline.day / RECOVERY_TARGET_DAYS) * 100)}%` }} />
          </div>
        </section>
      )}

      {/* Lifecycle */}
      <section>
        <div className="section-title">Recovery journey</div>
        {r.stage === 'vendor' ? (
          <p className="note">
            <Info size={14} /> With a repair vendor{r.vendorSince ? ` since ${formatDate(r.vendorSince)}` : ''}. No kit needed.
          </p>
        ) : (
          <>
            {r.stage === 'upcoming' && (
              <p className="note" style={{ marginBottom: 10 }}>
                <Info size={14} /> Scheduled. Kits should go out before the last day — recovery can start from {formatDate(v.kitWindowOpens)}.
              </p>
            )}
            <ol className="stepper" aria-label="Recovery journey">
              {lifecycleSteps(r, emp.lastDay).map((s) => (
                <li key={s.key} className={`step s-${s.state}`}>
                  <span className="step-dot" aria-hidden>
                    {s.state === 'complete' || s.state === 'complete_inferred' ? <Check size={12} /> : s.state === 'assumed' ? '?' : s.state === 'current' ? '●' : ''}
                  </span>
                  <div>
                    <div className="step-label">{s.label}</div>
                    <div className="step-meta">
                      {s.state === 'complete' && (s.date ? formatDate(s.date) : '')}
                      {s.state === 'complete_inferred' && 'Done · date unavailable'}
                      {s.state === 'assumed' && 'Assumed · not confirmed in source'}
                      {s.state === 'current' && `Current${s.date ? ` · ${formatDate(s.date)}` : ''}`}
                      {s.state === 'pending' && 'Pending'}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>

      {/* Activity */}
      <section>
        <div className="section-title">Activity history</div>
        <ul className="timeline">
          {events.map((e) => (
            <li key={e.id}>
              <span className="tl-date">{e.date ? formatDate(e.date) : 'Date unavailable'}</span>
              <div>
                <div className="tl-title">
                  {e.title}
                  {e.source === 'demo' && <span className="badge b-amber">Demo</span>}
                  {e.serial === null && empViews.length > 1 && <span className="badge b-gray">All devices</span>}
                </div>
                {e.detail && <div className="tl-detail">{e.detail}</div>}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Demo-only progression */}
      <section className="demo-box" aria-label="Demo controls">
        <FlaskConical size={16} color="var(--amber-700)" aria-hidden />
        <div style={{ flex: 1, minWidth: 200 }}>
          <strong style={{ fontSize: 13, color: 'var(--amber-700)' }}>Demo only</strong>
          <div className="small muted">
            {demoBlocked
              ? 'Decide on the damage before this device can be completed.'
              : demo
                ? `Simulate the next external event for this device: ${demo.label}.`
                : `No simulated event from "${STAGE_LABEL[r.stage]}".${r.stage === 'not_started' ? ' Start a recovery first.' : ''}`}
          </div>
        </div>
        <button className="btn btn-sm" disabled={!demo || demoBlocked} onClick={() => onSimulate(v.device.serial)}>
          Simulate next recovery event
        </button>
      </section>
    </Drawer>
  );
}

/** Inline contact editor inside the details drawer. Saving does not start a recovery. */
function ContactEditor({ employee, onSave, onCancel }: { employee: Employee; onSave: (input: ContactInput) => Result; onCancel: () => void }) {
  const [email, setEmail] = useState(employee.email ?? '');
  const [country, setCountry] = useState(employee.country ?? '');
  const [address, setAddress] = useState(employee.address ?? '');
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailErr = !email.trim() ? 'Personal email is required.' : !isValidEmail(email) ? 'Enter a valid email address (e.g. name@example.com).' : null;
  const countryErr = !country.trim() ? 'Country is required.' : null;
  const addrErr = !address.trim() ? 'Ship-from address is required.' : null;
  const firstMissing = !employee.email ? 'email' : !employee.address ? 'address' : !employee.country ? 'country' : 'email';

  const save = () => {
    setTouched(true);
    setError(null);
    if (emailErr || countryErr || addrErr) return;
    const res = onSave({ email, country, address });
    if (!res.ok) setError(res.error);
  };

  return (
    <form
      className="contact-editor"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="field">
        <label htmlFor="ce-email">Personal email</label>
        <input id="ce-email" type="email" autoFocus={firstMissing === 'email'} data-autofocus={firstMissing === 'email' ? '' : undefined} className={`input ${touched && emailErr ? 'invalid' : ''}`} value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={touched && !!emailErr} />
        {touched && emailErr && <span className="err">{emailErr}</span>}
      </div>
      <div className="field">
        <label htmlFor="ce-country">Country</label>
        <input id="ce-country" autoFocus={firstMissing === 'country'} data-autofocus={firstMissing === 'country' ? '' : undefined} className={`input ${touched && countryErr ? 'invalid' : ''}`} value={country} onChange={(e) => setCountry(e.target.value)} aria-invalid={touched && !!countryErr} />
        {touched && countryErr && <span className="err">{countryErr}</span>}
      </div>
      <div className="field">
        <label htmlFor="ce-address">Ship-from address</label>
        <textarea id="ce-address" rows={2} autoFocus={firstMissing === 'address'} data-autofocus={firstMissing === 'address' ? '' : undefined} className={`input ${touched && addrErr ? 'invalid' : ''}`} value={address} onChange={(e) => setAddress(e.target.value)} aria-invalid={touched && !!addrErr} />
        {touched && addrErr && <span className="err">{addrErr}</span>}
      </div>
      {error && (
        <div className="callout high" role="alert">
          <p>{error}</p>
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-sm" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary btn-sm">
          Save contact
        </button>
      </div>
      <p className="muted small" style={{ margin: 0 }}>Saving updates the employee record; it doesn't start a recovery.</p>
    </form>
  );
}

function Missing({ text }: { text: string }) {
  return (
    <span className="missing">
      <AlertCircle size={12} /> {text}
    </span>
  );
}

/** Undated imported events are anchored to the departure date so they sort sensibly. */
function effectiveDate(e: ActivityEvent, lastDay: string) {
  return e.date ?? lastDay;
}
