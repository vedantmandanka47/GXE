import React, { useEffect, useState } from 'react';
import { GlobalPageBackground, BrandLogo } from '../components/common';
import { useAuth } from '../context/AuthContext';
import { getApiBaseUrl } from '../lib/api';
import './TeamDashboard.css';

const action = 'inline-flex min-h-11 min-w-11 items-center justify-center text-sm text-accent-secondary hover:underline cursor-pointer disabled:cursor-wait';
const quiet = 'inline-flex min-h-11 min-w-11 items-center justify-center text-sm text-neutral-300 hover:text-white hover:underline cursor-pointer disabled:cursor-wait';
const primary = 'inline-flex min-h-11 items-center justify-center px-5 rounded-xl portal-primary text-sm font-semibold text-white';
const heading = 'text-xl font-semibold tracking-tight';

function Details({ rows }) {
  return (
    <dl className="mt-3 divide-y divide-white/10 text-sm leading-6">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[minmax(7rem,35%)_1fr] gap-3 py-2.5">
          <dt className="text-neutral-400">{label}</dt>
          <dd className="text-neutral-100">{value || 'Not provided'}</dd>
        </div>
      ))}
    </dl>
  );
}

function Verification({ registration }) {
  const status = registration.verificationStatus;
  if (status === 'VERIFIED') return <p className="mt-2 text-sm text-neutral-300">Student ID verified</p>;
  if (status !== 'PENDING' && status !== 'REJECTED') return null;
  const rejected = status === 'REJECTED';
  return (
    <div role="status" className="mt-3 text-sm">
      <p className={rejected ? 'text-red-400 font-semibold' : 'text-amber-300 font-semibold'}>
        {rejected ? 'Student ID verification rejected' : 'Student ID verification pending'}
      </p>
      {rejected && registration.rejectionReason && (
        <p className="mt-1 text-neutral-200">{registration.rejectionReason}</p>
      )}
      <a href="/team?view=verification" className={action + ' underline underline-offset-4'}>
        {rejected ? 'How to request another review' : 'How to verify your student ID'}
      </a>
    </div>
  );
}

export default function UserDashboard() {
  const { registration, session, refreshRegistration, signOut } = useAuth();
  const token = session?.access_token;
  const [team, setTeam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    async function loadTeam() {
      setLoading(true);
      setError(false);
      try {
        if (!token) throw new Error('Missing session');
        const res = await fetch(getApiBaseUrl() + '/teams/my-team', {
          headers: { Authorization: 'Bearer ' + token },
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)])
        });
        const json = await res.json();
        if (controller.signal.aborted) return;
        if (res.status === 404 && /not currently a member/i.test(json?.message)) {
          setTeam(null);
        } else if (res.ok && json?.success && json.data !== undefined) {
          setTeam(json.data);
        } else {
          setError(true);
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadTeam();
    return () => controller.abort();
  }, [token, attempt]);

  async function refresh() {
    setRefreshing(true);
    setMessage('');
    setAttempt(value => value + 1);
    try {
      if (!await refreshRegistration()) setMessage('We couldn’t refresh your registration. Please try again.');
    } catch {
      setMessage('We couldn’t refresh your registration. Please try again.');
    } finally {
      setRefreshing(false);
    }
  }

  async function logout() {
    if (!window.confirm('Sign out?')) return;
    setSigningOut(true);
    try {
      await signOut();
      window.history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    } catch {
      setMessage('Could not sign out. Please try again.');
      setSigningOut(false);
    }
  }

  // The route guard resolves registration before opening this page.
  if (!registration) return null;
  const date = new Date(registration.createdAt);
  return (
    <div className="keyboard-focus-zone min-h-[calc(100svh-65px)] bg-bg-base text-white relative">
      <GlobalPageBackground />
      <header className="relative z-10 bg-bg-base/90 border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-x-3">
          <BrandLogo className="min-h-11" />
          <nav className="flex items-center gap-x-4 sm:gap-x-7">
            <a href="/team" className="hidden sm:inline-flex min-h-11 min-w-11 items-center justify-center text-sm text-neutral-300 hover:text-white hover:underline">Team</a>
            <button className={quiet} disabled={signingOut} onClick={logout}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
          </nav>
        </div>
      </header>
      <div className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 py-6 sm:py-12 [overflow-wrap:anywhere]">
        {message && <p role="alert" className="text-neutral-200">{message}</p>}
        <div className="pb-6 sm:pb-8 border-b border-white/15">
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{registration.name || registration.email}</h1>
            <button className={quiet} onClick={refresh} disabled={loading || refreshing || signingOut}>
              {refreshing || (loading && attempt > 0) ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
          <Verification registration={registration} />
        </div>
        <div className="grid md:grid-cols-2 gap-8 md:gap-16 py-6 sm:py-8">
          <section>
            <h2 className={heading}>Your team</h2>
            <TeamSummary key={attempt} team={team} loading={loading} error={error} retry={() => setAttempt(value => value + 1)} />
          </section>
          <section>
            <h2 className={heading}>Registration details</h2>
            <Details rows={[
              ['Email', registration.email],
              ['Mobile', registration.mobileNumber],
              ['College', registration.college],
              ['Branch', registration.branch],
              ['Enrollment no.', registration.enrollmentNumber],
              ['Location', [registration.city, registration.state].filter(Boolean).join(', ')],
              ['Registered', registration.createdAt && !isNaN(date) && date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })]
            ]} />
          </section>
        </div>
        <section className="border-t border-white/15 pt-6 sm:pt-8">
          <h2 className={heading}>Key dates</h2>
          <dl className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-5 text-sm">
            {[
              ['Registration', '2 Oct 2026 – 15 Jan 2027'],
              ['Virtual round', '18 Jan 2027', '9:00 AM – 5:00 PM'],
              ['Evaluation and results', '19–21 Jan 2027', 'Results on 22 Jan'],
              ['Final round', '30–31 Jan 2027', '24 hours at GCET']
            ].map(([title, dates, detail]) => (
              <div key={title}>
                <dt className="font-semibold">{title}</dt>
                <dd className="mt-1 text-neutral-300 leading-6">{dates}{detail && <span className="block">{detail}</span>}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}

function TeamSummary({ team, loading, error, retry }) {
  const [copyMessage, setCopyMessage] = useState('');
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(team.code);
      setCopyMessage('Team code copied.');
    } catch {
      setCopyMessage('Could not copy. Select the team code and copy it manually.');
    }
  }

  if (loading) return (
    <div role="status" className="mt-4 text-sm text-neutral-300">
      Loading team details…
      <div aria-hidden="true" className="team-loading-track mt-4 h-0.5 overflow-hidden bg-white/10">
        <div className="w-1/3 h-full bg-accent-secondary" />
      </div>
    </div>
  );
  if (error) return (
    <>
      <p role="alert" className="mt-3 text-neutral-300">We couldn’t load your team details.</p>
      <button className={action} onClick={retry}>Try again</button>
    </>
  );
  if (!team) return (
    <>
      <p className="my-4 text-neutral-300">Create a team or use a code from your team leader to join one.</p>
      <div className="flex flex-wrap gap-x-6">
        <a href="/team" className={primary}>Create a team</a>
        <a href="/team?action=join" className={action}>Join a team</a>
      </div>
    </>
  );

  const leader = team.currentUserRole === 'LEADER';
  const count = team.members?.length;
  return (
    <>
      <h3 className="mt-4 text-2xl font-semibold tracking-tight">{team.name}</h3>
      <p className="mt-1 text-sm text-neutral-300">
        {leader ? 'You’re the team leader' : 'Team member'}
        {count != null && ' · ' + count + ' of 6 members'}
      </p>
      {!leader && team.leader?.name && <p className="mt-1 text-sm text-neutral-300">Led by {team.leader.name}</p>}
      {team.code && (
        <div className="mt-5">
          <p className="text-sm text-neutral-400">Team code</p>
          <div className="flex flex-wrap items-center gap-x-5">
            <span className="font-mono tracking-wider text-xl select-all">{team.code}</span>
            <button className={action} onClick={copyCode}>Copy code</button>
          </div>
          <p role="status" className="text-sm text-neutral-200">{copyMessage}</p>
          {leader && count < 6 && <p className="text-sm text-neutral-300">Share this code with teammates so they can join.</p>}
        </div>
      )}
      <a className={primary + ' mt-5'} href="/team">Open team dashboard</a>
    </>
  );
}
