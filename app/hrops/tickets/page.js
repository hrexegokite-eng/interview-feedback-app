'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon, LoadingState, Logo, api } from '@/components/ui';
import HropsTicketReminders from '@/components/hrops-ticket-reminders';
import '../hrops.css';
import './tickets.css';

const STATUS_LABELS = { open: 'Open', in_progress: 'In progress', completed: 'Completed' };
const PRIORITY_LABELS = { low: 'Low', medium: 'Medium', high: 'High' };

function todayKey() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function emptyTicket(assignedTo = '') {
  return { id: '', title: '', description: '', dueDate: todayKey(), priority: 'medium', status: 'open', assignedTo };
}

function dateLabel(value) {
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function ticketKey(ticket) {
  return `HR-${ticket.id.slice(0, 8).toUpperCase()}`;
}

export default function HropsTicketsPage() {
  const router = useRouter();
  const dialogRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [tickets, setTickets] = useState([]);
  const [assignees, setAssignees] = useState([]);
  const [ticketForm, setTicketForm] = useState(emptyTicket);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [googleTasksConnected, setGoogleTasksConnected] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [googleSetupUrl, setGoogleSetupUrl] = useState('');

  async function loadTickets() {
    const result = await api('/api/hrops/tickets');
    setTickets(result.tickets);
    setAssignees(result.assignees);
    setGoogleTasksConnected(result.googleTasksConnected);
    return result.tickets;
  }

  async function syncGoogleTasks() {
    if (!googleTasksConnected) {
      window.location.href = '/api/auth/google';
      return;
    }
    setSyncing(true);
    setError('');
    setNotice('');
    setGoogleSetupUrl('');
    try {
      const result = await api('/api/hrops/tickets/sync', { method: 'POST' });
      await loadTickets();
      setNotice(result.changed
        ? `Google Tasks synced. ${result.changed} ticket${result.changed === 1 ? '' : 's'} updated.`
        : 'Google Tasks is up to date.');
    } catch (requestError) {
      setError(requestError.message || 'Could not sync Google Tasks.');
      setGoogleSetupUrl(requestError.setupUrl || '');
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    Promise.all([api('/api/auth/me'), api('/api/workspace-modules')])
      .then(async ([admin, modules]) => {
        if (!modules.some((module) => module.key === 'hrops' && module.enabled)) {
          router.replace('/portal');
          return;
        }
        setEmail(admin.email);
        await loadTickets();
        setLoading(false);
      })
      .catch((requestError) => {
        if (requestError.status === 401) router.replace('/login');
        else {
          setError(requestError.message || 'Could not load HROps tickets.');
          setLoading(false);
        }
      });
  }, [router]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (dialogOpen && !dialog.open) dialog.showModal();
    else if (!dialogOpen && dialog.open) dialog.close();
  }, [dialogOpen]);

  const stats = useMemo(() => {
    const today = todayKey();
    const active = tickets.filter((ticket) => ticket.status !== 'completed');
    return {
      open: tickets.filter((ticket) => ticket.status === 'open').length,
      progress: tickets.filter((ticket) => ticket.status === 'in_progress').length,
      due: active.filter((ticket) => String(ticket.due_date).slice(0, 10) <= today).length,
      completed: tickets.filter((ticket) => ticket.status === 'completed').length,
    };
  }, [tickets]);

  const visibleTickets = useMemo(() => tickets.filter((ticket) => {
    const matchesFilter = filter === 'all'
      || (filter === 'mine' && ticket.created_by === email)
      || (filter === 'assigned' && ticket.assigned_to === email)
      || (filter === 'team' && ticket.created_by !== email && ticket.assigned_to !== email)
      || (filter === 'due' && ticket.status !== 'completed' && String(ticket.due_date).slice(0, 10) <= todayKey())
      || ticket.status === filter;
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || [ticket.title, ticket.description, ticket.created_by, ticket.assigned_to, ticketKey(ticket)]
      .some((value) => String(value || '').toLowerCase().includes(query));
    return matchesFilter && matchesSearch;
  }), [tickets, filter, email, search]);

  function createTicket() {
    setTicketForm(emptyTicket(email));
    setError('');
    setNotice('');
    setDialogOpen(true);
  }

  function editTicket(ticket) {
    setTicketForm({
      id: ticket.id,
      title: ticket.title,
      description: ticket.description || '',
      dueDate: String(ticket.due_date).slice(0, 10),
      priority: ticket.priority,
      status: ticket.status,
      assignedTo: ticket.assigned_to || '',
    });
    setError('');
    setNotice('');
    setDialogOpen(true);
  }

  async function saveTicket(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = await api(ticketForm.id ? `/api/hrops/tickets/${ticketForm.id}` : '/api/hrops/tickets', {
        method: ticketForm.id ? 'PATCH' : 'POST',
        body: ticketForm,
      });
      setTickets((current) => ticketForm.id
        ? current.map((ticket) => ticket.id === saved.id ? saved : ticket)
        : [...current, saved]);
      setDialogOpen(false);
      setTicketForm(emptyTicket());
      setGoogleSetupUrl(saved.google_sync_error?.includes('not enabled') ? 'https://console.cloud.google.com/apis/library/tasks.googleapis.com' : '');
      setNotice(saved.google_sync_error
        ? `${ticketForm.id ? 'Ticket updated.' : 'Ticket created.'} Google Tasks sync is unavailable.`
        : ticketForm.id ? 'Ticket updated.' : 'Ticket created.');
    } catch (requestError) {
      setError(requestError.message || 'Could not save this ticket.');
    } finally {
      setBusy(false);
    }
  }

  async function updateTicketStatus(ticket, status) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = await api(`/api/hrops/tickets/${ticket.id}`, {
        method: 'PATCH',
        body: {
          title: ticket.title,
          description: ticket.description || '',
          dueDate: String(ticket.due_date).slice(0, 10),
          priority: ticket.priority,
          status,
          assignedTo: ticket.assigned_to,
        },
      });
      setTickets((current) => current.map((item) => item.id === saved.id ? saved : item));
      setGoogleSetupUrl(saved.google_sync_error?.includes('not enabled') ? 'https://console.cloud.google.com/apis/library/tasks.googleapis.com' : '');
      setNotice(status === 'completed'
        ? 'Ticket marked complete. Its reminders have stopped.'
        : status === 'in_progress' ? 'Ticket moved to in progress.' : 'Ticket reopened.');
    } catch (requestError) {
      setError(requestError.message || 'Could not update this ticket.');
    } finally {
      setBusy(false);
    }
  }

  function cancelEdit() {
    setDialogOpen(false);
    setTicketForm(emptyTicket());
    setError('');
    setNotice('');
  }

  if (loading) return <LoadingState label="Loading HROps tickets" />;

  return (
    <div className="page-shell hrops-page-shell">
      <div className="shell-panel workspace-panel">
        <div className="bar">
          <div className="brand" style={{ margin: 0, gap: 14 }}>
            <Logo h={44} />
            <span className="hrops-brand-title">HROps</span>
          </div>
          <div className="me">
            <button className="btn ghost" aria-label="Back to HROps" onClick={() => router.push('/hrops')}>
              <Icon n="home" s={15} />HROps
            </button>
            <button className="btn ghost" aria-label="Go to workspace home" onClick={() => router.push('/portal')}>
              <Icon n="home" s={15} />Home
            </button>
          </div>
        </div>

        <header className="hrops-ticket-page-heading">
          <div>
            <div className="hrops-ticket-breadcrumb"><button type="button" onClick={() => router.push('/hrops')}>HROps</button><span>/</span><span>Tickets</span></div>
            <h1>HR Ops tickets</h1>
            <p>Keep follow-ups organized, visible, and moving forward.</p>
          </div>
          <div className="hrops-ticket-heading-actions">
            <button
              className={`btn hrops-ticket-google-sync${googleTasksConnected ? ' connected' : ''}`}
              type="button"
              onClick={syncGoogleTasks}
              disabled={syncing}
            >
              <Icon n="refresh" s={15} />
              {syncing ? 'Syncing…' : googleTasksConnected ? 'Sync Google Tasks' : 'Connect Google Tasks'}
            </button>
            <button className="btn primary hrops-ticket-create" type="button" onClick={createTicket}>
              <Icon n="plus" s={16} />Create ticket
            </button>
          </div>
        </header>

        <HropsTicketReminders />
        {error && !dialogOpen && (
          <p className="err hrops-ticket-google-error" role="alert">
            {error}
            {googleSetupUrl && (
              <>
                {' '}
                <a href={googleSetupUrl} target="_blank" rel="noreferrer">Enable Google Tasks API</a>
                {' '}
                in Google Cloud, then try syncing again.
              </>
            )}
          </p>
        )}
        {notice && <p className="hrops-ticket-notice" role="status">{notice}</p>}

        <section className="hrops-ticket-stats" aria-label="Ticket summary">
          <button type="button" className={`card hrops-ticket-stat${filter === 'open' ? ' selected' : ''}`} onClick={() => setFilter('open')}>
            <span className="hrops-ticket-stat-icon open"><Icon n="file" s={17} /></span>
            <span><strong>{stats.open}</strong><small>Open</small></span>
          </button>
          <button type="button" className={`card hrops-ticket-stat${filter === 'in_progress' ? ' selected' : ''}`} onClick={() => setFilter('in_progress')}>
            <span className="hrops-ticket-stat-icon progress"><Icon n="cal" s={17} /></span>
            <span><strong>{stats.progress}</strong><small>In progress</small></span>
          </button>
          <button type="button" className={`card hrops-ticket-stat${filter === 'due' ? ' selected' : ''}`} onClick={() => setFilter('due')}>
            <span className="hrops-ticket-stat-icon due"><Icon n="check" s={17} /></span>
            <span><strong>{stats.due}</strong><small>Due / overdue</small></span>
          </button>
          <button type="button" className={`card hrops-ticket-stat${filter === 'completed' ? ' selected' : ''}`} onClick={() => setFilter('completed')}>
            <span className="hrops-ticket-stat-icon completed"><Icon n="check" s={17} /></span>
            <span><strong>{stats.completed}</strong><small>Completed</small></span>
          </button>
        </section>

        <section className="hrops-ticket-board" aria-label="Ticket board">
          <div className="hrops-ticket-board-heading">
            <div>
              <h2>Tickets</h2>
              <p>{visibleTickets.length} {visibleTickets.length === 1 ? 'ticket' : 'tickets'} shown</p>
            </div>
            <label className="hrops-ticket-search">
              <Icon n="search" s={16} />
              <input aria-label="Search tickets" type="search" placeholder="Search tickets…" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
          </div>
          <div className="hrops-ticket-filters" role="group" aria-label="Filter tickets">
            {[
              ['all', 'All tickets'],
              ['mine', 'Created by me'],
              ['assigned', 'Assigned to me'],
              ['team', 'My team'],
              ['open', 'Open'],
              ['in_progress', 'In progress'],
              ['due', 'Due / overdue'],
              ['completed', 'Completed'],
            ].map(([value, label]) => (
              <button key={value} type="button" className={filter === value ? 'active' : ''} aria-pressed={filter === value} onClick={() => setFilter(value)}>
                {label}
              </button>
            ))}
          </div>

          <div className="hrops-ticket-table" role="list" aria-label="Ticket results">
            <div className="hrops-ticket-table-head" aria-hidden="true">
              <span>Ticket</span><span>Assigned to</span><span>Created by</span><span>Priority</span><span>Due date</span><span>Status</span><span />
            </div>
            {visibleTickets.length === 0
              ? <div className="hrops-ticket-empty">
                <span className="hrops-ticket-empty-icon"><Icon n="inbox" s={23} /></span>
                <strong>{tickets.length ? 'No matching tickets' : 'Your ticket list is empty'}</strong>
                <span>{tickets.length ? 'Try another filter or search term.' : 'Create your first ticket to keep a follow-up on track.'}</span>
                {!tickets.length && <button className="btn primary" type="button" onClick={createTicket}>Create ticket</button>}
              </div>
              : visibleTickets.map((ticket) => {
                const dueDate = String(ticket.due_date).slice(0, 10);
                const overdue = ticket.status !== 'completed' && dueDate < todayKey();
                return (
                  <article className="hrops-ticket-row" role="listitem" key={ticket.id}>
                    <div className="hrops-ticket-primary">
                      <span className="hrops-ticket-key">{ticketKey(ticket)}</span>
                      <strong>{ticket.title}</strong>
                      {ticket.description && <span className="hrops-ticket-summary">{ticket.description}</span>}
                    </div>
                    <span className="hrops-ticket-assignee" data-label="Assigned to">
                      {ticket.assigned_to === email ? 'You' : ticket.assigned_to || 'Unassigned'}
                    </span>
                    <span className="hrops-ticket-owner" data-label="Created by">{ticket.created_by === email ? 'You' : ticket.created_by || 'Former admin'}</span>
                    <span className={`hrops-ticket-priority ${ticket.priority}`} data-label="Priority"><i />{PRIORITY_LABELS[ticket.priority]}</span>
                    <span className={`hrops-ticket-due${overdue ? ' overdue' : ''}`} data-label="Due date">
                      {overdue && <b>Overdue · </b>}{dateLabel(dueDate)}
                    </span>
                    <span data-label="Status">
                      <select
                        className={`hrops-ticket-status-select ${ticket.status}`}
                        aria-label={`Update status for ${ticket.title}`}
                        value={ticket.status}
                        disabled={busy}
                        onChange={(event) => updateTicketStatus(ticket, event.target.value)}
                      >
                        {Object.entries(STATUS_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                      </select>
                    </span>
                    <div className="hrops-ticket-actions">
                      <button type="button" className="hrops-ticket-action" aria-label={`Edit ${ticket.title}`} disabled={busy} onClick={() => editTicket(ticket)}>Edit</button>
                      {ticket.status === 'open' && <button type="button" className="hrops-ticket-progress" disabled={busy} onClick={() => updateTicketStatus(ticket, 'in_progress')}>Start progress</button>}
                      {ticket.status === 'in_progress' && <button type="button" className="hrops-ticket-action" disabled={busy} onClick={() => updateTicketStatus(ticket, 'open')}>Move to open</button>}
                      {ticket.status === 'completed'
                        ? <button type="button" className="hrops-ticket-action" disabled={busy} onClick={() => updateTicketStatus(ticket, 'open')}>Reopen</button>
                        : <button type="button" className="hrops-ticket-done" disabled={busy} onClick={() => updateTicketStatus(ticket, 'completed')}>Complete</button>}
                    </div>
                  </article>
                );
              })}
          </div>
        </section>

        <dialog
          className="hrops-ticket-dialog"
          ref={dialogRef}
          aria-labelledby="hrops-ticket-dialog-title"
          onClose={() => setDialogOpen(false)}
        >
          <form className="hrops-ticket-form" onSubmit={saveTicket}>
            <div className="hrops-ticket-dialog-heading">
              <div>
                <span>{ticketForm.id ? `Editing ${ticketKey(ticketForm)}` : 'NEW TICKET'}</span>
                <h2 id="hrops-ticket-dialog-title">{ticketForm.id ? 'Update ticket' : 'Create a ticket'}</h2>
              </div>
              <button className="hrops-ticket-dialog-close" type="button" aria-label="Close dialog" onClick={cancelEdit}>×</button>
            </div>
            {error && <p className="err" role="alert">{error}</p>}
            <label>
              <span>Subject</span>
              <input
                autoFocus
                required
                maxLength={160}
                value={ticketForm.title}
                onChange={(event) => setTicketForm((current) => ({ ...current, title: event.target.value }))}
                placeholder="Summarize what needs to be done"
              />
            </label>
            <label>
              <span>Description <small>Optional</small></span>
              <textarea
                rows={4}
                maxLength={4000}
                value={ticketForm.description}
                onChange={(event) => setTicketForm((current) => ({ ...current, description: event.target.value }))}
                placeholder="Add context, notes, or the next action"
              />
            </label>
            <div className="hrops-ticket-fields">
              <label>
                <span>Due date</span>
                <input type="date" required value={ticketForm.dueDate} onChange={(event) => setTicketForm((current) => ({ ...current, dueDate: event.target.value }))} />
              </label>
              <label>
                <span>Priority</span>
                <select value={ticketForm.priority} onChange={(event) => setTicketForm((current) => ({ ...current, priority: event.target.value }))}>
                  {Object.entries(PRIORITY_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </select>
              </label>
              {ticketForm.id && (
                <label>
                  <span>Status</span>
                  <select value={ticketForm.status} onChange={(event) => setTicketForm((current) => ({ ...current, status: event.target.value }))}>
                    {Object.entries(STATUS_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                  </select>
                </label>
              )}
              <label>
                <span>Assign to</span>
                <select
                  value={ticketForm.assignedTo}
                  onChange={(event) => setTicketForm((current) => ({ ...current, assignedTo: event.target.value }))}
                >
                  <option value="">Unassigned</option>
                  {assignees.map((assignee) => (
                    <option key={assignee.email} value={assignee.email}>
                      {assignee.email === email ? `${assignee.email} (you)` : assignee.email}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="hrops-ticket-form-help">Visible to the creator, assignee, and their managers. Due-date reminders go to the creator and assignee.</p>
            <div className="hrops-ticket-form-actions">
              <button className="btn ghost" type="button" onClick={cancelEdit} disabled={busy}>Cancel</button>
              <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Saving…' : ticketForm.id ? 'Save changes' : 'Create ticket'}</button>
            </div>
          </form>
        </dialog>
      </div>
    </div>
  );
}
