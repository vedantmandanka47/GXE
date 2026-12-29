import React, { useEffect, useRef, useState } from 'react';
import { AccountInput, AccountSelect } from '../common/AccountControls';
import { showIST } from '../../lib/evaluationPeriod';
import TaskDialog from './TaskDialog';

const primary = 'admin-primary portal-primary';
const totalOf = items => items.reduce((sum, item) => sum + item.maxScore, 0);
const normalize = name => name.trim().normalize('NFKC').replace(/\s+/g, ' ').toLowerCase();

function CriterionDialog({ items, index, close, apply }) {
  const current = items[index];
  const [label, setLabel] = useState(current?.label || '');
  const [description, setDescription] = useState(current?.description || '');
  const [marks, setMarks] = useState(String(current?.maxScore ?? ''));
  const [error, setError] = useState('');
  const maxScore = Number(marks);
  const total = totalOf(items) - (current?.maxScore || 0) + (Number.isFinite(maxScore) ? maxScore : 0);
  function submit() {
    if (!label.trim() || !description.trim()) return setError('Enter a name and description.');
    if (items.some((item, i) => i !== index && normalize(item.label) === normalize(label))) {
      return setError('This name is already in use. Choose a unique name.');
    }
    if (!/^\d+$/.test(marks) || maxScore < 1 || maxScore > 100) {
      return setError('Enter a whole number from 1 to 100.');
    }
    const next = [...items];
    next[index] = { ...current, label: label.trim(), description: description.trim(), maxScore };
    apply(next);
  }
  return <TaskDialog title={current ? 'Edit criterion' : 'Add criterion'}
    description="Apply changes here, then save the complete list for this round."
    confirm={current ? 'Apply changes' : 'Add criterion'} submit={submit} error={error} dismiss={close}>
    <AccountInput id="criterion-name" type="text" label="Name" value={label} onChange={e => setLabel(e.target.value)} />
    <AccountInput id="criterion-description" multiline rows={4} label="Description" value={description} onChange={e => setDescription(e.target.value)} />
    <AccountInput id="criterion-marks" type="text" inputMode="numeric" label="Maximum marks" value={marks} onChange={e => setMarks(e.target.value)} />
    <p role="status" className={total === 100 ? 'text-accent-secondary' : 'text-amber-300'}>Round total after this change · {total} / 100</p>
  </TaskDialog>;
}

export default function EvaluationCriteria({ config, request, saved }) {
  const { round, locked, startsAt, revision } = config;
  const [items, setItems] = useState(config.items);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const pending = useRef(false);
  const dirty = items !== config.items;
  const total = totalOf(items);
  const name = round === 'ROUND_1' ? 'virtual' : 'final';

  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, busy]);

  function change(list, message = 'Changes applied. Save the list to publish them.') {
    setItems(list);
    setNotice(message);
    setDialog(null);
  }

  function move(index, delta) {
    const list = [...items];
    const [item] = list.splice(index, 1);
    list.splice(index + delta, 0, item);
    change(list, item.label + ' moved to position ' + (index + delta + 1) + '.');
  }

  async function save() {
    if (pending.current || locked || total !== 100) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await request('/superadmin/evaluation-criteria/' + round, 'PUT', { revision, items });
      saved();
    } catch (err) {
      setError(err instanceof TypeError ? 'Could not confirm the save. Your changes are still here.' : err.message);
      pending.current = false;
      setBusy(false);
    }
  }

  return <section className="admin-list max-w-3xl">
    <div className="max-w-sm mt-6">
      <AccountSelect id="criteria-round" value={round} label="Round"
        onChange={e => window.location.assign('/superadmin?view=criteria&round=' + e.target.value)}>
        <option value="ROUND_1">Virtual round</option>
        <option value="ROUND_2">Final round</option>
      </AccountSelect>
    </div>
    <p className={'my-5 text-sm leading-relaxed ' + (locked ? 'text-amber-300' : 'text-neutral-300')}>
      {locked ? 'Locked permanently. Evaluation has started or a score has been saved for this round.'
        : 'Criteria lock at ' + (startsAt ? showIST(startsAt) : 'the start of evaluation') + ' or when the first score is saved, whichever comes first.'}
    </p>
    <div className="sticky top-0 z-10 bg-bg-base border-y border-white/15 py-3 flex gap-x-4 gap-y-2 items-center flex-wrap justify-between">
      <div role="status">
        <h2 className="font-semibold text-lg text-white tabular-nums">Total · {total} / 100</h2>
        {total !== 100 ? <p className="text-sm text-amber-300">{total < 100 ? 'Add ' : 'Remove '}{Math.abs(100 - total)} marks to save.</p>
          : dirty && <p className="text-sm text-amber-300">Unsaved changes</p>}
      </div>
      {!locked && <div className="flex flex-wrap items-center gap-x-5">
        {items.length < 100 && <button className="admin-link" onClick={() => setDialog({ kind: 'edit', index: items.length })}>Add criterion</button>}
        {dirty && <button className={primary} disabled={total !== 100 || busy}
          onClick={() => { setError(''); setDialog({ kind: 'save' }); }}>Save criteria</button>}
      </div>}
    </div>
    <span className="sr-only" role="status">{notice}</span>
    <ol className="divide-y divide-white/15">
      {items.map(({ key, label, description, maxScore }, i) => (
        <li key={key || 'new-' + label} className="py-5 break-words">
          <div className="flex justify-between items-baseline gap-4 text-white">
            <h3 className="text-lg font-semibold min-w-0">{i + 1}. {label}</h3>
            <span className="shrink-0 tabular-nums">{maxScore} {maxScore === 1 ? 'mark' : 'marks'}</span>
          </div>
          <p className="mt-1 text-sm leading-relaxed">{description}</p>
          {!locked && <div className="flex flex-wrap gap-x-5 mt-1" role="group" aria-label={label}>
            <button className="admin-link" onClick={() => setDialog({ kind: 'edit', index: i })}>Edit</button>
            {i > 0 && <button className="admin-link" onClick={() => move(i, -1)}>Move up</button>}
            {i < items.length - 1 && <button className="admin-link" onClick={() => move(i, 1)}>Move down</button>}
            <button className="admin-danger" onClick={() => setDialog({ kind: 'remove', index: i })}>Remove</button>
          </div>}
        </li>
      ))}
    </ol>
    {!items.length && <p className="py-6">Add a criterion to begin.</p>}
    {dirty && <button className="admin-link" onClick={() => setDialog({ kind: 'discard' })}>Discard changes</button>}
    {dialog?.kind === 'edit' && <CriterionDialog items={items} index={dialog.index} apply={change} close={() => setDialog(null)} />}
    {dialog?.kind === 'remove' && <TaskDialog title={'Remove ' + items[dialog.index].label + '?'}
      description={'The round total will fall to ' + (total - items[dialog.index].maxScore) + '. This takes effect when you save the list.'}
      confirm="Remove criterion" danger dismiss={() => setDialog(null)} submit={() => change(items.filter((_, i) => i !== dialog.index))} />}
    {dialog?.kind === 'discard' && <TaskDialog title="Discard changes?" description="Restore the last saved criteria for this round."
      confirm="Discard changes" danger dismiss={() => setDialog(null)} submit={() => change(config.items, 'Changes discarded.')} />}
    {dialog?.kind === 'save' && <TaskDialog title={'Save ' + name + ' round criteria?'}
      description={'Evaluators will see this order and the new maximum marks. The total is 100. This change will be logged.'}
      confirm="Save criteria" error={error} busy={busy} dismiss={() => setDialog(null)} submit={save} />}
  </section>;
}
