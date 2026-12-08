'use client';

import { useEffect, useMemo, useState } from 'react';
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

function emptyTicket() {
  return { id: '', title: '', description: '', dueDate: todayKey(), priority: 'medium', status: 'open' };
}

function dateLabel(value) {
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function HropsTicketsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [tickets, setTickets] = useState([]);
  const [ticketForm, setTicketForm] = useState(emptyTicket);
  const [filter, setFilter] = useState('active');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadTickets() {
    const records = await api('/api/hrops/tickets');
    setTickets(records);
    return records;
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

  const visibleTickets = useMemo(() => tickets.filter((ticket) => {
    if (filter === 'mine') return ticket.created_by === email;
    if (filter === 'active') return ticket.status !== 'completed';
    if (filter === 'due') return ticket.status !== 'completed' && String(ticket.due_date).slice(0, 10) <= todayKey();
    return ticket.status === filter;
  }), [tickets, filter, email]);

  function editTicket(ticket) {
    setTicketForm({
      id: ticket.id,
      title: ticket.title,
      description: ticket.description || '',
      dueDate: String(ticket.due_date).slice(0, 10),
      priority: ticket.priority,
      status: ticket.status,
    });
    setError('');
    setNotice('');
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
      setTicketForm(emptyTicket());
      setNotice(ticketForm.id ? 'Ticket updated.' : 'Ticket created.');
    } catch (requestError) {
      setError(requestError.message || 'Could not save this ticket.');
    } finally {
      setBusy(false);
    }
  }

  async function markComplete(ticket) {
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
          status: 'completed',
        },
      });
      setTickets((current) => current.map((item) => item.id === saved.id ? saved : item));
      setNotice('Ticket marked complete. Its reminders have stopped.');
    } catch (requestError) {
      setError(requestError.message || 'Could not update this ticket.');
    } finally {
      setBusy(false);
    }
  }

  function cancelEdit() {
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

        <header className="hrops-heading">
          <div>
            <h1>HR Ops Tickets</h1>
            <p className="sm mut">Create follow-ups for yourself, share progress with HROps, and adjust due dates when plans change.</p>
          </div>
        </header>

        <HropsTicketReminders />
        {error && <p className="err" role="alert">{error}</p>}
        {notice && <p className="hrops-ticket-notice" role="status">{notice}</p>}

        <div className="hrops-ticket-layout">
          <form className="card hrops-ticket-form" onSubmit={saveTicket}>
            <h2>{ticketForm.id ? 'Edit ticket' : 'Create a ticket'}</h2>
            <label>
              Title
              <input
                required
                maxLength={160}
                value={ticketForm.title}
                onChange={(event) => setTicketForm((current) => ({ ...current, title: event.target.value }))}
                placeholder="e.g. Follow up on an employee document"
              />
            </label>
            <label>
              Details
              <textarea
                rows={4}
                maxLength={4000}
                value={ticketForm.description}
                onChange={(event) => setTicketForm((current) => ({ ...current, description: event.target.value }))}
                placeholder="Add notes or the next action"
              />
            </label>
            <div className="hrops-ticket-fields">
              <label>
                Due date
                <input
                  type="date"
                  required
                  value={ticketForm.dueDate}
                  onChange={(event) => setTicketForm((current) => ({ ...current, dueDate: event.target.value }))}
                />
              </label>
              <label>
                Priority
                <select value={ticketForm.priority} onChange={(event) => setTicketForm((current) => ({ ...current, priority: event.target.value }))}>
                  {Object.entries(PRIORITY_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </select>
              </label>
              {ticketForm.id && (
                <label>
                  Status
                  <select value={ticketForm.status} onChange={(event) => setTicketForm((current) => ({ ...current, status: event.target.value }))}>
                    {Object.entries(STATUS_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                  </select>
                </label>
              )}
            </div>
            <div className="hrops-ticket-form-actions">
              <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Saving…' : ticketForm.id ? 'Save changes' : 'Create ticket'}</button>
              {ticketForm.id && <button className="btn ghost" type="button" onClick={cancelEdit} disabled={busy}>Cancel</button>}
            </div>
            <p className="sm mut">Tickets are visible to admins with HROps access. Reminders go to the ticket creator.</p>
          </form>

          <section className="hrops-ticket-list" aria-label="Tickets">
            <div className="hrops-ticket-list-heading">
              <div>
                <h2>Track tickets</h2>
                <p className="sm mut">{visibleTickets.length} {visibleTickets.length === 1 ? 'ticket' : 'tickets'}</p>
              </div>
              <label className="hrops-ticket-filter">
                <select aria-label="Filter tickets" value={filter} onChange={(event) => setFilter(event.target.value)}>
                  <option value="active">Active</option>
                  <option value="mine">Created by me</option>
                  <option value="due">Due or overdue</option>
                  <option value="open">Open</option>
                  <option value="in_progress">In progress</option>
                  <option value="completed">Completed</option>
                </select>
              </label>
            </div>

            {visibleTickets.length === 0
              ? <div className="card hrops-ticket-empty"><strong>No tickets here</strong><span className="sm mut">Create a ticket or choose a different filter.</span></div>
              : <div className="hrops-ticket-cards">
                {visibleTickets.map((ticket) => {
                  const dueDate = String(ticket.due_date).slice(0, 10);
                  const overdue = ticket.status !== 'completed' && dueDate < todayKey();
                  return (
                    <article className="card hrops-ticket-card" key={ticket.id}>
                      <div className="hrops-ticket-card-top">
                        <div>
                          <h3>{ticket.title}</h3>
                          <p className="sm mut">{ticket.created_by === email ? 'Created by you' : `Created by ${ticket.created_by || 'a former admin'}`}</p>
                        </div>
                        <span className={`hrops-ticket-status ${ticket.status}`}>{STATUS_LABELS[ticket.status]}</span>
                      </div>
                      {ticket.description && <p className="hrops-ticket-description">{ticket.description}</p>}
                      <div className="hrops-ticket-meta">
                        <span className={`hrops-ticket-due${overdue ? ' overdue' : ''}`}>{overdue ? 'Overdue' : 'Due'} · {dateLabel(dueDate)}</span>
                        <span className={`hrops-ticket-priority ${ticket.priority}`}>{PRIORITY_LABELS[ticket.priority]} priority</span>
                      </div>
                      <div className="hrops-ticket-card-actions">
                        <button className="btn ghost" type="button" disabled={busy} onClick={() => editTicket(ticket)}>Edit</button>
                        {ticket.status !== 'completed' && <button className="btn primary" type="button" disabled={busy} onClick={() => markComplete(ticket)}>Mark complete</button>}
                      </div>
                    </article>
                  );
                })}
              </div>}
          </section>
        </div>
      </div>
    </div>
  );
}
