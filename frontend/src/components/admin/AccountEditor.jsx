import React, { useEffect, useRef, useState } from 'react';
import { AccountInput, FieldError } from '../common/AccountControls';
import TaskDialog from './TaskDialog';
import { Loading } from './ReviewList';

const primary = 'admin-primary portal-primary';
const labels = {
  name: 'Full name', mobileNumber: 'Mobile number', enrollmentNumber: 'Enrollment number',
  college: 'College', university: 'University', branch: 'Branch', city: 'City', state: 'State',
  email: 'Email address', password: 'New password', confirmation: 'Confirm new password'
};
const max = { name: 100, enrollmentNumber: 50, college: 200, university: 200, branch: 100, city: 100, state: 100, email: 255 };
const roles = { USER: 'Participant', ADMIN: 'Admin', EVALUATOR_L1: 'Virtual evaluator', EVALUATOR_L2: 'Final evaluator' };
const title = { details: 'Edit details', email: 'Change email', password: 'Set password' };
const display = user => user.name || 'Name not recorded';

function validate(key, value, form) {
  if (key === 'password') return value.length >= 8 && /[A-Z]/.test(value) && /[0-9]/.test(value) ? '' : 'Use at least 8 characters, an uppercase letter and a number.';
  if (key === 'confirmation') return value && value === form.password ? '' : 'Passwords do not match.';
  if (key === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? '' : 'Enter a valid email address.';
  if (key === 'mobileNumber') return /^[6-9]\d{9}$/.test(value) ? '' : 'Enter 10 digits starting with 6, 7, 8 or 9.';
  if (key === 'enrollmentNumber') return /^[A-Za-z0-9_\/-]{3,50}$/.test(value) ? '' : 'Use 3–50 letters, digits, hyphens, underscores or slashes.';
  return value.length >= 2 ? '' : 'Enter at least 2 characters.';
}

function Change({ user, kind, request, done, close }) {
  const password = kind === 'password';
  const original = password ? { password: '', confirmation: '' } : kind === 'email' ? { email: user.email } :
    { name: user.name, ...user.registration };
  if (original.mobileNumber) original.mobileNumber = original.mobileNumber.replace(/^\+91(?=\d{10}$)/, '');
  const [form, setForm] = useState(original);
  const [errors, setErrors] = useState({});
  const [review, setReview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);

  function check() {
    const changes = {};
    const issues = {};
    for (const [key, raw] of Object.entries(form)) {
      const value = password ? raw : raw.trim();
      if (!password && value === original[key]) continue;
      const issue = validate(key, value, form);
      if (issue) issues[key] = issue;
      changes[key] = value;
    }
    setErrors(issues);
    const first = Object.keys(issues)[0];
    if (first) return document.getElementById('edit-' + first)?.focus();
    if (!Object.keys(changes).length) return setError('Change at least one field.');
    setError('');
    setReview(changes);
  }

  async function submit() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await request('/superadmin/accounts/' + user.id, 'PATCH', { version: user.version, kind, values: review });
      done(password ? 'Password updated. The user will need to sign in again.' : kind === 'email' ? 'Sign-in email updated.' : 'Account details updated.');
    } catch (err) {
      setError(err instanceof TypeError || err instanceof SyntaxError ? 'We could not confirm the change. Reload the account before retrying.' : err.message);
      setBusy(false);
      lock.current = false;
    }
  }

  const identity = display(user) + ' · ' + user.email;
  if (review) return <TaskDialog key="review" title={password ? 'Replace password?' : kind === 'email' ? 'Replace sign-in email?' : 'Save these changes?'}
    description={identity} confirm={password ? 'Replace password' : kind === 'email' ? 'Change email' : 'Save changes'}
    dismiss={() => { setReview(null); setError(''); }} submit={submit} busy={busy} error={error}>
    {password ? <p>The old password will stop working. Existing sessions will be revoked, but access tokens may work until they expire. No password will be emailed.</p> :
      Object.entries(review).map(([key, value]) => <div key={key}>
        <p className="text-sm text-neutral-300">{labels[key]}</p>
        <p className="mt-1">{original[key] || 'Not recorded'} → <strong className="text-white">{value}</strong></p>
      </div>)}
    {kind === 'email' && <p className="text-amber-300">Confirm you verified ownership of the new address. It becomes the sign-in email immediately without a verification link.</p>}
  </TaskDialog>;

  const input = key => (
    <div key={key} className="min-w-0">
      <AccountInput id={'edit-' + key} name={key} label={labels[key]} type={password ? 'password' : key === 'email' ? 'email' : key === 'mobileNumber' ? 'tel' : 'text'}
        maxLength={max[key]} autoComplete={password ? 'new-password' : 'off'} value={form[key]}
        aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? key + '-error' : undefined}
        onChange={e => {
          setForm({ ...form, [key]: e.target.value });
          setErrors({ ...errors, [key]: '' });
          setError('');
        }} />
      {errors[key] && <FieldError id={key + '-error'}>{errors[key]}</FieldError>}
    </div>
  );

  if (kind === 'details' && user.registration) return (
    <form className="max-w-xl pb-6" noValidate onSubmit={e => { e.preventDefault(); check(); }}>
      <fieldset className="min-w-0 space-y-4">
        <legend className="text-lg font-semibold text-white mb-3">Contact details</legend>
        {input('name')}
        {input('mobileNumber')}
      </fieldset>
      <fieldset className="min-w-0 space-y-4 mt-6">
        <legend className="text-lg font-semibold text-white mb-3">Registration</legend>
        {input('enrollmentNumber')}
        {input('college')}
        {input('university')}
        {input('branch')}
        <div className="grid gap-4 sm:grid-cols-2">{input('city')}{input('state')}</div>
      </fieldset>
      {error && <p className="text-red-400 mt-4" role="alert">{error}</p>}
      <div className="flex gap-6 items-center mt-6">
        <button className={primary} type="submit">Review changes</button>
        <button className="admin-link" type="button" onClick={close}>Cancel</button>
      </div>
    </form>
  );
  return <TaskDialog title={title[kind]} description={identity} confirm="Review changes" dismiss={close} submit={check} noValidate error={error}>
    {password && <p>Use at least 8 characters, including an uppercase letter and a number.</p>}
    {Object.keys(form).map(input)}
  </TaskDialog>;
}

export default function AccountEditor({ request }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState({ q: '', page: 1 });
  const [id, setId] = useState('');
  const [version, refresh] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [kind, setKind] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setData(null);
    setError('');
    const path = id ? '/' + encodeURIComponent(id) : '?' + new URLSearchParams(filter);
    request('/superadmin/accounts' + path, 'GET', undefined, signal).then(result => {
      if (!signal.aborted) setData(result);
    }).catch(err => {
      if (!signal.aborted) setError(err instanceof TypeError ? 'Could not load accounts.' : err.message);
    });
    return () => controller.abort();
  }, [filter, id, version, request]);

  function choose(value) {
    setData(null);
    setId(value);
    setMessage('');
  }
  return <section className="admin-list max-w-3xl">
    {id ? <button className="admin-link mt-3" onClick={() => kind ? setKind('') : choose('')}>{kind === 'details' && data?.registration ? 'Back to account' : 'Back to accounts'}</button> :
      <form className="flex items-center gap-4 my-5" onSubmit={event => { event.preventDefault(); setFilter({ q: query.trim(), page: 1 }); }}>
        <div className="min-w-0 grow"><AccountInput id="account-search" type="search" label="Name or email" value={query} required={false} onChange={event => setQuery(event.target.value)} /></div>
        <button className={primary}>Search</button>
      </form>}
    {message && <p role="status" className="mt-3 text-accent-secondary">{message}</p>}
    {error ? <div role="alert">{error} <button className="admin-link" onClick={() => refresh(v => v + 1)}>Try again</button></div> :
      !data ? <Loading>Loading account details…</Loading> : !id ? <>
        {!data.items.length && <p>No matching accounts.</p>}
        <ul className="divide-y divide-white/15">
          {data.items.map(row => <li key={row.id} className="py-4 flex gap-4 justify-between items-center">
            <div className="min-w-0 break-words">
              <h2 className="font-semibold text-white text-lg">{row.name || row.email}</h2>
              <p>{roles[row.role]}{row.status === 'DISABLED' && ' · Disabled'}{row.name && ' · ' + row.email}</p>
            </div>
            {row.pending || row.protected ? <span className="text-amber-300">{row.pending ? 'Update pending' : 'Protected'}</span> :
              <button className="admin-link shrink-0" onClick={() => choose(row.id)}>Manage<span className="sr-only"> {row.email}</span></button>}
          </li>)}
        </ul>
        {(data.more || data.page > 1) && <div className="flex items-center justify-between py-4">
          <button className="admin-link" disabled={data.page === 1} onClick={() => setFilter({ ...filter, page: data.page - 1 })}>Previous</button>
          <span>Page {data.page}</span>
          <button className="admin-link" disabled={!data.more} onClick={() => setFilter({ ...filter, page: data.page + 1 })}>Next</button>
        </div>}
      </> : <>
        <div className="mt-4 mb-6 break-words">
          <h2 className="text-2xl font-semibold text-white">{display(data)}</h2>
          <p className="mt-1">{roles[data.role]} · {data.email}</p>
        </div>
        {!(kind === 'details' && data.registration) && <ul className="divide-y divide-white/15 border-y border-white/15">
          {Object.entries(title).map(([action, label]) => <li key={action} className="py-5">
            <button className="admin-link font-semibold" onClick={() => { setMessage(''); setKind(action); }}>{label}</button>
            <p>{action === 'details' ? data.registration ? 'Update the name, mobile number or academic details. Verification and team membership stay unchanged.' : 'Update the name on this account.'
              : action === 'email' ? 'Change the address used to sign in.' : 'Replace the password without displaying it.'}</p>
          </li>)}
        </ul>}
        {kind && <Change user={data} kind={kind} request={request} close={() => setKind('')}
          done={text => { setKind(''); setMessage(text); setData(null); refresh(v => v + 1); }} />}
      </>}
  </section>;
}
