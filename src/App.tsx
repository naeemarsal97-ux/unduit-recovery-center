import { useCallback, useMemo, useState } from 'react';
import { Plus, RotateCcw } from 'lucide-react';
import { simulateNext, updateContact, type Result } from './domain/actions';
import { computeMetrics, deriveAll, type MetricKey } from './domain/rules';
import type { Stage } from './domain/types';
import { useRecoveryStore } from './state/store';
import { Shell } from './components/Shell';
import { Metrics } from './components/Metrics';
import { RecoveryTable, type TabKey } from './components/RecoveryTable';
import { DetailsDrawer } from './components/DetailsDrawer';
import { StartRecoveryDrawer } from './components/StartRecoveryDrawer';
import { DamageDecisionDialog, EscalateDialog, ReminderDialog, ResetDialog, VendorConfirmDialog } from './components/ActionDialogs';
import { Toast, type ToastMsg } from './components/ui';
import type { Intent } from './components/intents';

type DialogIntent = Extract<Intent, { type: 'remind' | 'escalate' | 'decide_damage' | 'confirm_vendor' | 'reset' }>;

export default function App() {
  const { state, run, reset } = useRecoveryStore();

  // Single source of truth: everything below is derived from `state`.
  const views = useMemo(() => deriveAll(state), [state]);
  const metrics = useMemo(() => computeMetrics(views), [views]);

  const [tab, setTab] = useState<TabKey>('all');
  const [metric, setMetric] = useState<MetricKey | null>(null);
  const [search, setSearch] = useState('');
  const [stage, setStage] = useState<Stage | ''>('');

  const [details, setDetails] = useState<{ employeeId: string; serial?: string; editContact?: boolean; nonce?: number } | null>(null);
  const [start, setStart] = useState<{ employeeId?: string; serials?: string[] } | null>(null);
  const [dialog, setDialog] = useState<DialogIntent | null>(null);
  const [toast, setToast] = useState<ToastMsg | null>(null);

  const notify = useCallback((r: Result) => {
    setToast({ id: Date.now(), text: r.ok ? r.message : r.error, kind: r.ok ? 'success' : 'error' });
  }, []);

  const onIntent = useCallback((i: Intent) => {
    switch (i.type) {
      case 'details':
        setStart(null);
        setDetails({ employeeId: i.employeeId, serial: i.serial, editContact: i.editContact, nonce: Date.now() });
        break;
      case 'start':
        setDetails(null);
        setStart({ employeeId: i.employeeId, serials: i.serials });
        break;
      default:
        setDialog(i);
    }
  }, []);

  const selectMetric = (k: MetricKey | null) => {
    setMetric(k);
    setTab('all');
  };

  const dialogDone = (r: Result) => {
    setDialog(null);
    notify(r);
  };

  const viewFor = (serial: string) => views.find((v) => v.device.serial === serial)!;

  return (
    <Shell>
      <div className="page-head">
        <div>
          <h1>Employee Asset Recovery Center</h1>
          <p>Track employee device returns and resolve recovery risks.</p>
        </div>
        <div className="actions">
          <button className="btn btn-ghost btn-sm" onClick={() => setDialog({ type: 'reset' })} title="Restore original seed data">
            <RotateCcw size={14} /> Reset demo
          </button>
          <button className="btn btn-primary" onClick={() => onIntent({ type: 'start' })}>
            <Plus size={16} /> Start recovery
          </button>
        </div>
      </div>

      <Metrics metrics={metrics} active={metric} onSelect={selectMetric} />

      <RecoveryTable
        views={views}
        tab={tab}
        onTab={(t) => {
          setTab(t);
          setMetric(null);
        }}
        metric={metric}
        onMetric={setMetric}
        search={search}
        onSearch={setSearch}
        stage={stage}
        onStage={setStage}
        onIntent={onIntent}
      />

      {details && (
        <DetailsDrawer
          key={`${details.employeeId}-${details.serial ?? ''}-${details.nonce ?? 0}`}
          state={state}
          views={views}
          employeeId={details.employeeId}
          serial={details.serial}
          editContact={details.editContact}
          onSaveContact={(employeeId, input) => {
            const r = run((s) => updateContact(s, employeeId, input));
            if (r.ok) notify(r);
            return r;
          }}
          onIntent={onIntent}
          onSimulate={(serial) => notify(run((s) => simulateNext(s, serial)))}
          onClose={() => setDetails(null)}
        />
      )}

      {start && (
        <StartRecoveryDrawer
          views={views}
          employeeId={start.employeeId}
          serials={start.serials}
          run={run}
          onViewDetails={(employeeId) => {
            setStart(null);
            setDetails({ employeeId });
          }}
          onClose={() => setStart(null)}
        />
      )}

      {dialog?.type === 'remind' && <ReminderDialog view={viewFor(dialog.serial)} run={run} onDone={dialogDone} onClose={() => setDialog(null)} />}
      {dialog?.type === 'escalate' && <EscalateDialog view={viewFor(dialog.serial)} run={run} onDone={dialogDone} onClose={() => setDialog(null)} />}
      {dialog?.type === 'decide_damage' && <DamageDecisionDialog view={viewFor(dialog.serial)} run={run} onDone={dialogDone} onClose={() => setDialog(null)} />}
      {dialog?.type === 'confirm_vendor' && <VendorConfirmDialog view={viewFor(dialog.serial)} run={run} onDone={dialogDone} onClose={() => setDialog(null)} />}
      {dialog?.type === 'reset' && (
        <ResetDialog
          onClose={() => setDialog(null)}
          onConfirm={() => {
            reset();
            setDialog(null);
            setDetails(null);
            setStart(null);
            setMetric(null);
            setStage('');
            setSearch('');
            setTab('all');
            setToast({ id: Date.now(), text: 'Demo reset. Original seed data restored.', kind: 'success' });
          }}
        />
      )}

      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </Shell>
  );
}
