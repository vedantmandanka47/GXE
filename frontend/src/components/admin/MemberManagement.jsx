import TaskDialog from './TaskDialog';
import { Loading, usePage } from './ReviewList';
import { AccountInput, AccountSelect } from '../common/AccountControls';
import AdminOverlay from './AdminOverlay';
import React, { useState, useEffect } from 'react';
import {
  Search,
  User,
  Users,
  UserMinus,
  ArrowRight,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  Building,
  Crown,
  UserPlus
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { getApiBaseUrl } from '../../lib/api';

export default function MemberManagement({ onDataChanged, dashboard = false, paged = false }) {
  const actionPending = React.useRef(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL', 'ASSIGNED', 'UNASSIGNED'
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(true);
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState(null);
  const [revision, refreshSearchResults] = React.useReducer(n => n + 1, 0);
  const [searchError, setSearchError] = useState('');

  // Standard Member Remove Modal state
  const [selectedMemberToRemove, setSelectedMemberToRemove] = useState(null);
  const [removeReason, setRemoveReason] = useState('');
  const [removing, setRemoving] = useState(false);

  // Leader Removal & Reassignment Modal state (Removing leader)
  const [selectedLeaderToRemove, setSelectedLeaderToRemove] = useState(null);
  const [availableReplacementMembers, setAvailableReplacementMembers] = useState([]);
  const [loadingTeamMembers, setLoadingTeamMembers] = useState(false);
  const [selectedReplacementLeader, setSelectedReplacementLeader] = useState(null);

  // Move / Assign Modal state
  const [selectedMemberToMove, setSelectedMemberToMove] = useState(null);
  const [isLeaderMove, setIsLeaderMove] = useState(false);
  const [moveLeaderReplacements, setMoveLeaderReplacements] = useState([]);
  const [loadingMoveReplacements, setLoadingMoveReplacements] = useState(false);
  const [selectedMoveLeaderReplacement, setSelectedMoveLeaderReplacement] = useState(null);
  
  const [targetTeamQuery, setTargetTeamQuery] = useState('');
  const [targetTeamResults, setTargetTeamResults] = useState([]);
  const [searchingTeams, setSearchingTeams] = useState(false);
  const [selectedTargetTeam, setSelectedTargetTeam] = useState(null);
  const [moving, setMoving] = useState(false);

  // Global notification feedback
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const baseUrl = getApiBaseUrl();

  const getAuthToken = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token || null;
  };

  // Search members debounced with status filter
  useEffect(() => {
    const trimmed = query.trim();
    setSearching(true);
    setSearchError('');
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const token = await getAuthToken();
        if (!token) throw new Error('Authentication expired.');

        const url = `${baseUrl}/admin/members/search?query=${encodeURIComponent(trimmed)}&status=${statusFilter}${dashboard ? `&page=${page}` : ''}`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { Authorization: `Bearer ${token}` }
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || 'Member search failed.');
        }
        if (controller.signal.aborted) return;
        if (json.pagination && page > 1 && !json.data.length) {
          setPage(Math.max(1, Math.ceil(json.pagination.total / json.pagination.pageSize)));
          return;
        }
        setPageInfo(json.pagination);
        setSearchResults(json.data || []);
      } catch (err) {
        if (!controller.signal.aborted) setSearchError(err.message || 'Failed to search members.');
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, trimmed ? 300 : 0);

    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, statusFilter, baseUrl, dashboard, page, revision]);

  // Search destination teams debounced
  useEffect(() => {
    const trimmed = targetTeamQuery.trim();
    setSearchingTeams(Boolean(trimmed));
    setTargetTeamResults([]);
    if (!trimmed) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchingTeams(true);
      try {
        const token = await getAuthToken();
        if (!token) throw new Error('Authentication expired.');

        const res = await fetch(`${baseUrl}/admin/teams/search?query=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
          headers: { Authorization: `Bearer ${token}` }
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error();
        if (!controller.signal.aborted) {
          setTargetTeamResults(json.data || []);
        }
      } catch (err) {
        if (!controller.signal.aborted) setFeedback({ type: 'error', message: 'Could not load destination teams. Try searching again.' });
      } finally {
        if (!controller.signal.aborted) setSearchingTeams(false);
      }
    }, 300);

    return () => { clearTimeout(timer); controller.abort(); };
  }, [targetTeamQuery, baseUrl]);

  // Open Leader Removal Modal & fetch current team members
  const handleOpenLeaderRemoval = async (member) => {
    setSelectedLeaderToRemove(member);
    setSelectedReplacementLeader(null);
    setRemoveReason('');
    setAvailableReplacementMembers([]);
    setLoadingTeamMembers(true);

    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Authentication expired.');

      const teamId = member.currentTeam.id;
      const res = await fetch(`${baseUrl}/admin/teams/${teamId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json();
      if (paged && (!res.ok || !json.success)) throw new Error();
      if (res.ok && json.success) {
        const members = json.data?.team?.members || [];
        const candidates = members.filter(
          (m) =>
            m.registration?.id !== member.registrationId &&
            (!member.supabaseUserId || m.registration?.supabaseUserId !== member.supabaseUserId)
        );
        setAvailableReplacementMembers(candidates);
      }
    } catch (err) {
      if (paged) setAvailableReplacementMembers(null);
        console.error('Failed to fetch team members for leader reassignment:', err);
    } finally {
      setLoadingTeamMembers(false);
    }
  };

  // Open Move Modal (handles normal member, unassigned candidate, and leader move)
  const handleOpenMoveModal = async (member) => {
    setSelectedMemberToMove(member);
    setSelectedTargetTeam(null);
    setTargetTeamQuery('');

    const isLeader = member.currentTeam?.role === 'LEADER';
    setIsLeaderMove(isLeader);
    setSelectedMoveLeaderReplacement(null);
    setMoveLeaderReplacements([]);

    if (isLeader && member.currentTeam?.id) {
      setLoadingMoveReplacements(true);
      try {
        const token = await getAuthToken();
        if (!token) throw new Error('Authentication expired.');

        const teamId = member.currentTeam.id;
        const res = await fetch(`${baseUrl}/admin/teams/${teamId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const json = await res.json();
        if (paged && (!res.ok || !json.success)) throw new Error();
        if (res.ok && json.success) {
          const members = json.data?.team?.members || [];
          const candidates = members.filter(
            (m) =>
              m.registration?.id !== member.registrationId &&
              (!member.supabaseUserId || m.registration?.supabaseUserId !== member.supabaseUserId)
          );
          setMoveLeaderReplacements(candidates);
        }
      } catch (err) {
        if (paged) setMoveLeaderReplacements(null);
          console.error('Failed to fetch team members for leader move replacement:', err);
      } finally {
        setLoadingMoveReplacements(false);
      }
    }
  };

  // Execute Normal Member Removal
  const handleConfirmRemove = async () => {
    if (!selectedMemberToRemove) return;
    if (paged && actionPending.current) return;
    actionPending.current = true;
    setRemoving(true);
    setFeedback({ type: '', message: '' });

    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Authentication expired.');

      const res = await fetch(`${baseUrl}/admin/teams/remove-member`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          memberId: selectedMemberToRemove.registrationId,
          reason: removeReason || 'Admin member removal'
        })
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to remove member from team.');
      }

      setFeedback({
        type: 'success',
        message: `Successfully removed ${selectedMemberToRemove.name} from ${selectedMemberToRemove.currentTeam?.name || 'team'}.`
      });
      setSelectedMemberToRemove(null);
      setRemoveReason('');

      if (onDataChanged) onDataChanged();
      refreshSearchResults();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Could not remove member.'
      });
    } finally {
      actionPending.current = false;
      setRemoving(false);
    }
  };

  // Execute Leader Removal & Reassignment
  const handleConfirmLeaderRemoval = async () => {
    if (!selectedLeaderToRemove || !selectedReplacementLeader) return;
    if (paged && actionPending.current) return;
    actionPending.current = true;
    setRemoving(true);
    setFeedback({ type: '', message: '' });

    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Authentication expired.');

      const replacementId =
        selectedReplacementLeader.registration?.id ||
        selectedReplacementLeader.registrationId ||
        selectedReplacementLeader.id;

      const res = await fetch(`${baseUrl}/admin/teams/remove-member`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          memberId: selectedLeaderToRemove.registrationId,
          reason: removeReason || 'Leader reassignment and removal',
          replacementLeaderId: replacementId
        })
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to reassign leader and remove member.');
      }

      setFeedback({
        type: 'success',
        message: `Successfully reassigned leadership of ${selectedLeaderToRemove.currentTeam?.name} to ${selectedReplacementLeader.registration?.name || selectedReplacementLeader.name} and removed ${selectedLeaderToRemove.name}.`
      });
      setSelectedLeaderToRemove(null);
      setSelectedReplacementLeader(null);
      setRemoveReason('');

      if (onDataChanged) onDataChanged();
      refreshSearchResults();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Could not remove leader.'
      });
    } finally {
      actionPending.current = false;
      setRemoving(false);
    }
  };

  // Execute Member / Leader Move or Unassigned Candidate Assignment
  const handleConfirmMove = async () => {
    if (!selectedMemberToMove || !selectedTargetTeam) return;

    if (isLeaderMove && !selectedMoveLeaderReplacement) {
      setFeedback({
        type: 'error',
        message: 'A replacement team leader must be assigned before moving the current leader.'
      });
      return;
    }

    if (paged && actionPending.current) return;
    actionPending.current = true;
    setMoving(true);
    setFeedback({ type: '', message: '' });

    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Authentication expired.');

      const payload = {
        memberId: selectedMemberToMove.registrationId,
        targetTeamCode: selectedTargetTeam.code
      };

      if (isLeaderMove && selectedMoveLeaderReplacement) {
        payload.replacementLeaderId =
          selectedMoveLeaderReplacement.registration?.id ||
          selectedMoveLeaderReplacement.registrationId ||
          selectedMoveLeaderReplacement.id;
      }

      const res = await fetch(`${baseUrl}/admin/teams/move-member`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to move member to target team.');
      }

      const isUnassigned = !selectedMemberToMove.currentTeam;
      const successMsg = isUnassigned
        ? `Successfully assigned ${selectedMemberToMove.name} to ${selectedTargetTeam.name} (${selectedTargetTeam.code}).`
        : isLeaderMove
        ? `Successfully reassigned leadership of ${selectedMemberToMove.currentTeam?.name} and transferred ${selectedMemberToMove.name} to ${selectedTargetTeam.name} (${selectedTargetTeam.code}).`
        : `Successfully moved ${selectedMemberToMove.name} to ${selectedTargetTeam.name} (${selectedTargetTeam.code}).`;

      setFeedback({
        type: 'success',
        message: successMsg
      });

      setSelectedMemberToMove(null);
      setSelectedTargetTeam(null);
      setSelectedMoveLeaderReplacement(null);
      setTargetTeamQuery('');
      setIsLeaderMove(false);

      if (onDataChanged) onDataChanged();
      refreshSearchResults();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Could not move member.'
      });
    } finally {
      actionPending.current = false;
      setMoving(false);
    }
  };

  const pages = pageInfo ? Math.ceil(pageInfo.total / pageInfo.pageSize) : 1;
  function changePage(next) {
    setPage(next);
    document.getElementById('member-search')?.focus();
  }
  const [destinations, destinationPager] = usePage(targetTeamResults, [targetTeamQuery], paged);

  const member = selectedMemberToMove || selectedLeaderToRemove || selectedMemberToRemove;
  const source = member?.currentTeam;
  const replacing = source?.role === 'LEADER';
  const transferring = Boolean(selectedMemberToMove);
  const replacement = transferring ? selectedMoveLeaderReplacement : selectedReplacementLeader;
  const candidates = transferring ? moveLeaderReplacements : availableReplacementMembers;
  const setReplacement = transferring ? setSelectedMoveLeaderReplacement : setSelectedReplacementLeader;
  const loadingCandidates = transferring ? loadingMoveReplacements : loadingTeamMembers;

  return (
    <div className="w-full space-y-6 font-mono">
      {dashboard ? (
        <section className="admin-list">
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,44%)] sm:grid-cols-[1fr_13rem] gap-3 py-5">
            <AccountInput type="search" id="member-search" required={false} label="Find member" value={query} onChange={e => { setPage(1); setQuery(e.target.value); }} />
            <AccountSelect id="membership" label="Membership" value={statusFilter} onChange={e => { setPage(1); setStatusFilter(e.target.value); }}>
              <option value="ALL">All members</option>
              <option value="ASSIGNED">Assigned</option>
              <option value="UNASSIGNED">Unassigned</option>
            </AccountSelect>
          </div>
          {feedback.message && <p role="status" className={feedback.type === 'error' ? 'text-red-400' : 'text-accent-secondary'}>{feedback.message}</p>}
          {searching ? <Loading>Loading members…</Loading> : searchError ? <p role="alert" className="text-red-400">{searchError} <button className="admin-link" onClick={() => refreshSearchResults()}>Retry</button></p> :
            !searchResults.length ? <p role="status">{query.trim() || statusFilter !== 'ALL' ? 'No matching members.' : 'No registered members yet.'}</p> : (
              <>
                <p role="status" className="pb-3">{pageInfo?.total ?? searchResults.length} results</p>
                <ul className="divide-y divide-white/10 border-y border-white/15">
                  {searchResults.map(member => {
                    const team = member.currentTeam;
                    const leader = team?.role === 'LEADER';
                    return (
                      <li key={member.registrationId}>
                        <details name="admin-member" className="admin-record">
                          <summary>
                            <span>
                              <strong className="block text-white text-base font-semibold">{member.name}</strong>
                              {member.enrollmentNumber || member.email}
                            </span>
                            <span className={team ? 'text-right' : 'text-amber-300'}>{team?.name || 'Unassigned'}</span>
                          </summary>
                          <div className="pb-3">
                            <p>{[member.email, member.mobileNumber].filter(Boolean).join(' · ')}</p>
                            <p>{[member.college, member.branch].filter(Boolean).join(' · ')}</p>
                            {team && <p>{team.code} · {leader ? 'Leader' : 'Member'}</p>}
                            <div className="flex gap-5 mt-2">
                              <button className="admin-link" onClick={() => { setFeedback({}); handleOpenMoveModal(member); }}>{team ? 'Move' : 'Assign team'}</button>
                              {team && <button className="admin-danger" onClick={() => {
                                setFeedback({});
                                if (leader) handleOpenLeaderRemoval(member);
                                else { setSelectedMemberToRemove(member); setRemoveReason(''); }
                              }}>Remove</button>}
                            </div>
                          </div>
                        </details>
                      </li>
                    );
                  })}
                </ul>
                {pages > 1 && <div className="flex justify-between items-center py-2">
                  <button type="button" className="admin-link" disabled={page === 1} onClick={() => changePage(page - 1)}>Previous</button>
                  <span role="status">Page {page} of {pages}</span>
                  <button type="button" className="admin-link" disabled={page === pages} onClick={() => changePage(page + 1)}>Next</button>
                </div>}
              </>
            )}
        </section>
      ) : (
        <>
      {/* Header & Search Input */}
      <div className="p-6 rounded-2xl bg-bg-surface/80 border border-border-subtle backdrop-blur-xl shadow-xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="text-base font-bold text-white uppercase tracking-tight flex items-center gap-2">
              <Users className="w-5 h-5 text-accent-secondary" />
              <span>Member Management</span>
            </h3>
            <p className="text-xs text-neutral-400 font-sans mt-1">
              Search for students by name, email, or enrollment number to manage team assignments, unassigned candidates, and leadership transitions.
            </p>
          </div>

          {/* Filter Status Selector Tabs */}
          <div className="flex items-center bg-neutral-900 p-1 rounded-xl border border-white/10 text-xs font-sans">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                statusFilter === 'ALL'
                  ? 'bg-accent-secondary text-black font-bold'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              All Candidates
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('ASSIGNED')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                statusFilter === 'ASSIGNED'
                  ? 'bg-accent-secondary text-black font-bold'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Assigned Members
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('UNASSIGNED')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                statusFilter === 'UNASSIGNED'
                  ? 'bg-amber-400 text-black font-bold'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Unassigned Candidates
            </button>
          </div>
        </div>

        {/* Global Feedback Banner */}
        {feedback.message && (
          <div
            className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs font-sans ${
              feedback.type === 'success'
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                : 'bg-red-500/10 text-red-300 border-red-500/30'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback({ type: '', message: '' })}
              className="p-1 rounded-lg hover:bg-white/10 text-neutral-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Search Input Bar */}
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              statusFilter === 'UNASSIGNED'
                ? 'Search or view unassigned candidates by student name, email, or enrollment...'
                : statusFilter === 'ASSIGNED'
                ? 'Search assigned team members by name, email, or enrollment...'
                : 'Search all candidates by name, email, or enrollment number...'
            }
            className="w-full pl-10 pr-10 py-3 rounded-xl bg-neutral-900/90 border border-white/10 text-white placeholder-neutral-500 text-xs focus:outline-none focus:border-accent-secondary transition-colors"
          />
          {searching && (
            <RefreshCw className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-accent-secondary animate-spin" />
          )}
        </div>
      </div>

      {/* Search Results Display */}
      {(query.trim() !== '' || statusFilter !== 'ALL') && (
        <div className="p-6 rounded-2xl bg-bg-surface/80 border border-border-subtle backdrop-blur-xl shadow-xl space-y-4">
          <div className="flex items-center justify-between text-xs text-neutral-400 font-sans border-b border-white/10 pb-3">
            <span>
              {statusFilter === 'UNASSIGNED'
                ? `Unassigned Candidates (${searchResults.length})`
                : statusFilter === 'ASSIGNED'
                ? `Assigned Members (${searchResults.length})`
                : `Candidates (${searchResults.length})`}
            </span>
            {searching && <span>Searching database...</span>}
          </div>

          {searchError && (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-sans flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{searchError}</span>
            </div>
          )}

          {!searching && searchResults.length === 0 && !searchError && (
            <div className="py-8 text-center text-xs text-neutral-500 font-sans">
              No matching candidates found.
            </div>
          )}

          <div className="space-y-3">
            {searchResults.map((member) => {
              const hasTeam = Boolean(member.currentTeam);
              const isLeader = member.currentTeam?.role === 'LEADER';

              return (
                <div
                  key={member.registrationId}
                  className="p-4 rounded-xl bg-neutral-900/60 border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-white/20 transition-all"
                >
                  {/* Student Details */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-white text-sm">{member.name}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-white/5 border border-white/10 text-neutral-300">
                        {member.enrollmentNumber}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400 font-sans">{member.email} • {member.mobileNumber}</p>
                    <p className="text-[11px] text-neutral-500 font-sans">
                      {member.college} ({member.branch})
                    </p>
                  </div>

                  {/* Current Team Status & Administrative Action Controls */}
                  <div className="flex items-center gap-3 flex-wrap justify-between md:justify-end">
                    <div className="text-left md:text-right font-sans text-xs">
                      <span className="text-neutral-500 text-[10px] block uppercase font-mono">Current Team</span>
                      {hasTeam ? (
                        <span className="text-accent-secondary font-bold font-mono inline-flex items-center gap-1">
                          {member.currentTeam.name} ({member.currentTeam.code})
                          {isLeader && (
                            <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold inline-flex items-center gap-1">
                              <Crown className="w-3 h-3 text-amber-400" />
                              LEADER
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] font-bold font-mono inline-flex items-center gap-1">
                          Unassigned Candidate
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {hasTeam ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenMoveModal(member)}
                            className="px-3 py-2 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 border border-blue-500/30 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                            <span>{isLeader ? 'Move Leader' : 'Move Team'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (isLeader) {
                                handleOpenLeaderRemoval(member);
                              } else {
                                setSelectedMemberToRemove(member);
                                setRemoveReason('');
                              }
                            }}
                            title={isLeader ? "Reassign leader and remove from team" : "Remove member from current team"}
                            className="px-3 py-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenMoveModal(member)}
                          className="px-3.5 py-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Assign Team</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

        </>
      )}
      {paged && member && (
        <TaskDialog
          title={(transferring ? source ? 'Move ' : 'Assign ' : 'Remove ') + member.name + (source ? ' from ' + source.name : '') + (transferring ? '' : '?')}
          description={transferring
            ? replacing ? 'Choose who will lead the current team, then choose the new team.'
              : source ? 'Choose the team this member will join. They will leave their current team.' : 'Choose the team this member will join.'
            : replacing ? 'Choose the next leader before removing this member. Their registration will stay active.'
              : 'They will leave this team and keep their account and registration.'}
          confirm={transferring ? source ? 'Move member' : 'Assign member' : 'Remove from team'}
          danger={!transferring} busy={moving || removing}
          disabled={(replacing && !replacement) || (transferring && !selectedTargetTeam)}
          dismiss={() => { setSelectedMemberToMove(null); setSelectedLeaderToRemove(null); setSelectedMemberToRemove(null); setTargetTeamQuery(''); setFeedback({}); }}
          submit={transferring ? handleConfirmMove : replacing ? handleConfirmLeaderRemoval : handleConfirmRemove}
          error={feedback.type === 'error' && feedback.message}>
          {replacing && (loadingCandidates ? <Loading>Loading members…</Loading> :
            !candidates ? <p role="alert" className="text-red-400">Could not load members. Close and try again.</p> :
            !candidates.length ? <p className="text-amber-300">Assign another member to this team first.</p> :
            <AccountSelect id="next-leader" label="New team leader" required
              value={replacement ? candidates.indexOf(replacement) : ''}
              onChange={e => setReplacement(candidates[e.target.value] || null)}>
              <option value="">Choose a member</option>
              {candidates.map((candidate, index) => {
                const person = candidate.registration || candidate;
                return <option key={person.id} value={index}>{person.name} · {person.email}</option>;
              })}
            </AccountSelect>)}
          {!transferring ? <AccountInput id="member-reason" type="text" required={false}
            label="Reason for removal (optional)" value={removeReason} onChange={e => setRemoveReason(e.target.value)} /> :
            (!replacing || replacement) && <>
              <AccountInput id="destination" type="search" required={false} label="Destination team" value={targetTeamQuery}
                onChange={e => { setTargetTeamQuery(e.target.value); setSelectedTargetTeam(null); setFeedback({}); }} />
              {selectedTargetTeam ? <p className="text-white">{member.name} will join {selectedTargetTeam.name} ({selectedTargetTeam.code}).</p> :
                searchingTeams ? <Loading>Finding teams…</Loading> : targetTeamQuery.trim() && <>
                  {!destinations.length && !feedback.message && <p role="status">No matching teams.</p>}
                  <div className="divide-y divide-white/15">
                    {destinations.map(team => {
                      const unavailable = team.id === source?.id ? 'Current team' : team.isFull ? 'Full' : '';
                      return <button key={team.id} type="button" disabled={!!unavailable}
                        className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                        onClick={() => setSelectedTargetTeam(team)}>
                        <span>{team.name} · {team.code}</span>
                        <span className="text-accent-secondary">{unavailable || 'Choose'}</span>
                      </button>;
                    })}
                  </div>
                  {destinationPager}
                </>}
            </>}
        </TaskDialog>
      )}

      {/* STANDARD MEMBER REMOVE CONFIRMATION MODAL */}
      {!paged && selectedMemberToRemove && (
        <AdminOverlay dashboard={dashboard} label="Remove member" dismiss={() => !removing && setSelectedMemberToRemove(null)} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm font-sans">
          <div className="w-full max-w-md p-6 rounded-3xl bg-neutral-950 border border-white/15 shadow-2xl space-y-4 font-mono">
            {dashboard && feedback.type === 'error' && <p role="alert" className="text-red-400">{feedback.message}</p>}
            <div className="flex items-center space-x-3 text-red-400">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <h3 className="font-bold text-lg text-white">Remove Member from Team?</h3>
            </div>

            <div className="p-4 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2 text-xs">
              <div>
                <span className="text-neutral-500 text-[10px] uppercase block">Student Name</span>
                <strong className="text-white text-sm">{selectedMemberToRemove.name}</strong>
              </div>
              <div>
                <span className="text-neutral-500 text-[10px] uppercase block">Current Team</span>
                <strong className="text-accent-secondary">
                  {selectedMemberToRemove.currentTeam?.name} ({selectedMemberToRemove.currentTeam?.code})
                </strong>
              </div>
            </div>

            <p className="text-xs text-neutral-300 leading-relaxed font-sans">
              This will remove the student from their current team. Their account, registration, and authentication status will not be deleted.
            </p>

            {dashboard ? (
              <AccountInput id="member-reason" label="Reason for removal (optional)" type="text" required={false}
                value={removeReason} onChange={e => setRemoveReason(e.target.value)} />
            ) : (
            <div>
              <label className="block text-[11px] uppercase text-neutral-400 mb-1">
                Reason / Note (Optional)
              </label>
              <input
                type="text"
                aria-label="Reason for removal" value={removeReason}
                onChange={(e) => setRemoveReason(e.target.value)}
                placeholder="Reason for administrative removal..."
                className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-white/10 text-white text-xs focus:outline-none focus:border-red-500"
              />
            </div>
            )}

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-white/10 text-xs">
              <button
                type="button"
                onClick={() => setSelectedMemberToRemove(null)}
                className="px-4 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRemove}
                disabled={removing}
                className="px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {removing ? 'Removing...' : 'Remove from Team'}
              </button>
            </div>
          </div>
        </AdminOverlay>
      )}

      {/* LEADER REMOVAL & REASSIGNMENT MODAL */}
      {!paged && selectedLeaderToRemove && (
        <AdminOverlay dashboard={dashboard} label="Remove leader" dismiss={() => !removing && setSelectedLeaderToRemove(null)} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm font-mono">
          <div className="w-full max-w-lg p-6 rounded-3xl bg-neutral-950 border border-amber-500/30 shadow-2xl space-y-4">
            {dashboard && feedback.type === 'error' && <p role="alert" className="text-red-400">{feedback.message}</p>}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-400">
                <Crown className="w-6 h-6 shrink-0 text-amber-400" />
                <h3 className="font-bold text-base text-white uppercase tracking-tight">Remove Team Leader</h3>
              </div>
              <button
                type="button"
                aria-label="Close" onClick={() => setSelectedLeaderToRemove(null)}
                className="p-1 rounded-lg hover:bg-white/10 text-neutral-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 font-sans space-y-1">
              <p className="font-bold">
                {selectedLeaderToRemove.name} is currently the leader of {selectedLeaderToRemove.currentTeam?.name}.
              </p>
              <p>Before removing this member, you must assign a new team leader from the remaining team members.</p>
            </div>

            {/* Selectable replacement leader cards */}
            <div className="space-y-2">
              <label className="block text-xs text-neutral-300 font-bold uppercase">
                1. Select New Team Leader
              </label>

              {loadingTeamMembers ? paged ? <Loading>Loading team members…</Loading> : (
                <div className="py-6 text-center text-xs text-neutral-400 flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                  <span>Loading team members...</span>
                </div>
              ) : !availableReplacementMembers ? <p role="alert" className="text-red-400">Could not load team members. Close and try again.</p> : availableReplacementMembers.length === 0 ? (
                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-sans">
                  No other members exist in this team to assign as leader. Please move another member into the team first or manage team membership.
                </div>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-2 p-1">
                  {availableReplacementMembers.map((m) => {
                    const reg = m.registration || m;
                    const isSelected = selectedReplacementLeader?.registration?.id === reg.id || selectedReplacementLeader?.id === reg.id || selectedReplacementLeader?.registrationId === reg.id;

                    return (
                      <button type="button" aria-pressed={isSelected}
                        key={reg.id || m.id}
                        onClick={() => setSelectedReplacementLeader(m)}
                        className={`w-full text-left p-3.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-amber-500/20 border-amber-500 text-white shadow-lg'
                            : 'bg-neutral-900/80 border-white/10 hover:border-white/30 text-neutral-300'
                        }`}
                      >
                        <span>
                          <span className="font-bold text-white text-xs">{reg.name}</span>
                          <span className="block text-[11px] text-neutral-400 font-sans">{reg.email}</span>
                          <span className="text-[10px] text-neutral-500 font-mono font-bold">Roll/Enroll: {reg.enrollmentNumber}</span>
                        </span>

                        <span className="text-right">
                          <span className={`px-2 py-1 rounded text-[10px] font-bold font-mono ${
                            isSelected ? 'bg-amber-500 text-black' : 'bg-white/5 text-neutral-400'
                          }`}>
                            {isSelected ? 'SELECTED AS LEADER' : 'SELECT LEADER'}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Reassignment Preview */}
            {selectedReplacementLeader && (
              <div className="p-4 rounded-xl bg-neutral-900 border border-white/10 space-y-2 text-xs">
                <div className="text-amber-400 font-bold uppercase text-[10px]">Reassignment & Removal Preview</div>
                <div className="grid grid-cols-2 gap-2 text-neutral-300 font-sans">
                  <div>
                    <span className="text-neutral-500 text-[10px] font-mono uppercase block">Current Leader to Remove</span>
                    <strong className="text-red-400">{selectedLeaderToRemove.name}</strong>
                  </div>
                  <div>
                    <span className="text-neutral-500 text-[10px] font-mono uppercase block">New Team Leader</span>
                    <strong className="text-amber-300">
                      {selectedReplacementLeader.registration?.name || selectedReplacementLeader.name}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {dashboard ? (
              <AccountInput id="member-reason" label="Reason for removal (optional)" type="text" required={false}
                value={removeReason} onChange={e => setRemoveReason(e.target.value)} />
            ) : (
            <div>
              <label className="block text-[11px] uppercase text-neutral-400 mb-1">
                Reason / Note (Optional)
              </label>
              <input
                type="text"
                aria-label="Reason for removal" value={removeReason}
                onChange={(e) => setRemoveReason(e.target.value)}
                placeholder="Reason for leader removal..."
                className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-white/10 text-white text-xs focus:outline-none focus:border-amber-500"
              />
            </div>
            )}

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-white/10 text-xs">
              <button
                type="button"
                onClick={() => setSelectedLeaderToRemove(null)}
                className="px-4 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmLeaderRemoval}
                disabled={!selectedReplacementLeader || removing}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
              >
                {removing ? 'Processing...' : 'Assign New Leader & Remove'}
              </button>
            </div>
          </div>
        </AdminOverlay>
      )}

      {/* MOVE / ASSIGN TEAM MODAL (Supports standard member move, unassigned assignment, and 2-step leader move) */}
      {!paged && selectedMemberToMove && (
        <AdminOverlay dashboard={dashboard} label="Move member" dismiss={() => !moving && setSelectedMemberToMove(null)} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm font-sans">
          <div className="w-full max-w-lg p-6 rounded-3xl bg-neutral-950 border border-white/15 shadow-2xl space-y-4">
            {dashboard && feedback.type === 'error' && <p role="alert" className="text-red-400">{feedback.message}</p>}
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-white font-mono flex items-center gap-2">
                <ArrowRight className="w-5 h-5 text-blue-400" />
                <span>
                  {isLeaderMove
                    ? 'Move Team Leader to Another Team'
                    : selectedMemberToMove.currentTeam
                    ? 'Move Member to Another Team'
                    : 'Assign Candidate to Team'}
                </span>
              </h3>
              <button
                type="button"
                aria-label="Close" onClick={() => setSelectedMemberToMove(null)}
                className="p-1 rounded-lg hover:bg-white/10 text-neutral-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Candidate Header Summary */}
            <div className="p-3.5 rounded-xl bg-neutral-900/80 border border-white/10 flex items-center justify-between text-xs font-mono">
              <div>
                <span className="text-neutral-500 text-[10px] block uppercase">Selected Candidate</span>
                <span className="text-white font-bold">{selectedMemberToMove.name}</span> ({selectedMemberToMove.email})
              </div>
              <div className="text-right">
                <span className="text-neutral-500 text-[10px] block uppercase">Current Team</span>
                {selectedMemberToMove.currentTeam ? (
                  <span className="text-accent-secondary font-bold">
                    {selectedMemberToMove.currentTeam.name} ({selectedMemberToMove.currentTeam.code})
                  </span>
                ) : (
                  <span className="text-amber-300 font-bold">Unassigned</span>
                )}
              </div>
            </div>

            {/* STEP 1 FOR LEADER MOVE: SELECT REPLACEMENT LEADER FOR SOURCE TEAM */}
            {isLeaderMove && (
              <div className="space-y-2 font-mono">
                <label className="block text-xs text-amber-400 font-bold uppercase flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-amber-400" />
                  <span>1. Select Replacement Leader for Original Team ({selectedMemberToMove.currentTeam?.name})</span>
                </label>

                {loadingMoveReplacements ? paged ? <Loading>Loading team members…</Loading> : (
                  <div className="py-4 text-center text-xs text-neutral-400 flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                    <span>Loading current team members...</span>
                  </div>
                ) : !moveLeaderReplacements ? <p role="alert" className="text-red-400">Could not load team members. Close and try again.</p> : moveLeaderReplacements.length === 0 ? (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-sans">
                    No other members exist in this team to promote as leader. Please assign another member into this team first.
                  </div>
                ) : (
                  <div className="max-h-36 overflow-y-auto space-y-1.5 p-1">
                    {moveLeaderReplacements.map((m) => {
                      const reg = m.registration || m;
                      const isSelected = selectedMoveLeaderReplacement?.registration?.id === reg.id || selectedMoveLeaderReplacement?.id === reg.id || selectedMoveLeaderReplacement?.registrationId === reg.id;

                      return (
                        <button type="button" aria-pressed={isSelected}
                          key={reg.id || m.id}
                          onClick={() => setSelectedMoveLeaderReplacement(m)}
                          className={`w-full text-left p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                            isSelected
                              ? 'bg-amber-500/20 border-amber-500 text-white'
                              : 'bg-neutral-900/80 border-white/10 hover:border-white/20 text-neutral-300'
                          }`}
                        >
                          <span>
                            <span className="font-bold text-white text-xs">{reg.name}</span>
                            <span className="block text-[10px] text-neutral-400">{reg.email}</span>
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            isSelected ? 'bg-amber-500 text-black' : 'bg-white/5 text-neutral-400'
                          }`}>
                            {isSelected ? 'NEW LEADER' : 'SELECT'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SEARCH DESTINATION TEAM */}
            <div className="space-y-2 font-mono">
              {dashboard ? (
                <AccountInput id="destination" label="Destination team" type="search" required={false}
                  value={targetTeamQuery} onChange={e => { setTargetTeamQuery(e.target.value); setSelectedTargetTeam(null); }} />
              ) : <>
              <label className="block text-xs text-neutral-300 font-bold uppercase">
                {isLeaderMove ? '2. Search Destination Team' : '1. Search Destination Team'}
              </label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  aria-label="Destination team" value={targetTeamQuery}
                  onChange={(e) => { setTargetTeamQuery(e.target.value); setSelectedTargetTeam(null); }}
                  placeholder="Enter target team code (e.g. GCX-NQRQLS) or team name..."
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-neutral-900 border border-white/10 text-white text-xs focus:outline-none focus:border-blue-500"
                />
                {searchingTeams && (
                  <RefreshCw className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-blue-400 animate-spin" />
                )}
              </div>

              </>}
              {/* Destination Team Search Results */}
              {targetTeamQuery.trim() !== '' && (
                <div className="max-h-48 overflow-y-auto space-y-1.5 p-2 rounded-xl bg-neutral-900/90 border border-white/10 text-xs">
                  {paged && searchingTeams ? <Loading>Searching teams…</Loading> : targetTeamResults.length === 0 && !searchingTeams ? (
                    <p className="p-3 text-neutral-500 text-center">No destination teams found matching "{targetTeamQuery}".</p>
                  ) : (
                    destinations.map((t) => {
                      const isSame = t.id === selectedMemberToMove.currentTeam?.id;
                      const isSelected = selectedTargetTeam?.id === t.id;

                      return (
                        <button type="button" aria-pressed={isSelected} disabled={isSame || t.isFull}
                          key={t.id}
                          onClick={() => {
                            if (!isSame && !t.isFull) {
                              setSelectedTargetTeam(t);
                            }
                          }}
                          className={`w-full text-left p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                            isSelected
                              ? 'bg-blue-500/20 border-blue-500 text-white'
                              : isSame || t.isFull
                              ? 'bg-neutral-900/40 border-white/5 opacity-50 cursor-not-allowed'
                              : 'bg-neutral-800/60 border-white/5 hover:border-white/20 text-neutral-300'
                          }`}
                        >
                          <span>
                            <span className="font-bold text-white">{t.name}</span>{' '}
                            <span className="text-accent-secondary">({t.code})</span>
                            <span className="block text-[10px] text-neutral-400">Leader: {t.leaderName}</span>
                          </span>

                          <span className="text-right">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              t.isFull ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-300'
                            }`}>
                              {t.membersCount} / 6 members
                            </span>
                            {isSame && <span className="block text-[10px] text-amber-400">Current Team</span>}
                          </span>
                        </button>
                      );
                    })
                  )}
                  {destinationPager}
                </div>
              )}
            </div>

            {/* Selected Move / Transfer Preview Summary */}
            {selectedTargetTeam && (
              <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/30 space-y-2 text-xs font-mono">
                <div className="text-blue-300 font-bold uppercase text-[10px]">Transfer Preview</div>
                <div className="flex items-center justify-between text-neutral-200">
                  <div>
                    <span className="text-neutral-400 block text-[10px]">Candidate / Current Team</span>
                    <span className="font-bold text-white">{selectedMemberToMove.name}</span>
                    <span className="block text-[10px] text-neutral-400">
                      {selectedMemberToMove.currentTeam?.code || 'Unassigned'}
                    </span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-blue-400 shrink-0" />
                  <div className="text-right">
                    <span className="text-neutral-400 block text-[10px]">Destination Team</span>
                    <span className="text-blue-300 font-bold">{selectedTargetTeam.name} ({selectedTargetTeam.code})</span>
                  </div>
                </div>

                {isLeaderMove && selectedMoveLeaderReplacement && (
                  <div className="pt-2 border-t border-blue-500/20 flex items-center justify-between text-[11px]">
                    <span className="text-amber-300 font-bold">New Leader for Source Team:</span>
                    <span className="text-white font-bold">
                      {selectedMoveLeaderReplacement.registration?.name || selectedMoveLeaderReplacement.name}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-white/10 font-mono text-xs">
              <button
                type="button"
                onClick={() => {
                  setSelectedMemberToMove(null);
                  setIsLeaderMove(false);
                }}
                className="px-4 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmMove}
                disabled={!selectedTargetTeam || (isLeaderMove && !selectedMoveLeaderReplacement) || moving}
                className="px-4 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
              >
                {moving ? 'Processing...' : 'Confirm Move'}
              </button>
            </div>
          </div>
        </AdminOverlay>
      )}
    </div>
  );
}
