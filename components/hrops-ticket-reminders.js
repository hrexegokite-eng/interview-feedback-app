'use client';

import { useEffect, useState } from 'react';
import { api } from '@/components/ui';

function todayKey() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function overdueDays(dueDate, today) {
  const due = new Date(`${dueDate}T00:00:00Z`).getTime();
  const current = new Date(`${today}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((current - due) / 86400000));
}

export default function HropsTicketReminders() {
  const [permission, setPermission] = useState('default');
  const [reminders, setReminders] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    setPermission(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  }, []);

  useEffect(() => {
    let active = true;

    async function refresh() {
      try {
        const [ticketData, admin] = await Promise.all([
          api('/api/hrops/tickets'),
          api('/api/auth/me'),
        ]);
        if (!active) return;
        const today = todayKey();
        const dueTickets = ticketData.tickets.filter((ticket) => (
          (ticket.created_by === admin.email || ticket.assigned_to === admin.email)
          && ticket.status !== 'completed'
          && String(ticket.due_date).slice(0, 10) <= today
        ));
        setReminders(dueTickets.map((ticket) => ({
          ...ticket,
          overdue: overdueDays(String(ticket.due_date).slice(0, 10), today),
        })));
        setError('');

        if (permission === 'granted') {
          for (const ticket of dueTickets) {
            const dateKey = `${today}:${ticket.id}`;
            const storageKey = `hrops-ticket-reminder:${admin.email}:${ticket.id}`;
            if (window.localStorage.getItem(storageKey) === dateKey) continue;

            const due = String(ticket.due_date).slice(0, 10);
            const overdue = overdueDays(due, today);
            const message = overdue ? `Overdue by ${overdue} day${overdue === 1 ? '' : 's'}.` : 'Due today.';
            const notification = new Notification(ticket.title, {
              body: `${message} Open HROps to update this ticket.`,
              tag: `hrops-ticket-${ticket.id}`,
            });
            notification.onclick = () => {
              window.focus();
              window.location.href = '/hrops/tickets';
            };
            window.localStorage.setItem(storageKey, dateKey);
          }
        }
      } catch (requestError) {
        if (active) setError(requestError.message || 'Could not load ticket reminders.');
      }
    }

    refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [permission]);

  async function enableNotifications() {
    if (typeof Notification === 'undefined') {
      setPermission('unsupported');
      return;
    }
    try {
      setPermission(await Notification.requestPermission());
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Could not enable browser notifications.');
    }
  }

  return (
    <section className="card hrops-reminders" aria-label="Ticket reminders" aria-live="polite">
      <div className="hrops-reminders-heading">
        <div>
          <strong>Ticket reminders</strong>
          <p className="sm mut">Due-date and daily overdue reminders while HROps is open.</p>
        </div>
        {permission === 'default' && <button className="btn ghost" type="button" onClick={enableNotifications}>Enable browser alerts</button>}
        {permission === 'denied' && <span className="sm mut">Browser alerts are blocked. Allow notifications in browser settings.</span>}
        {permission === 'unsupported' && <span className="sm mut">This browser does not support desktop notifications.</span>}
        {permission === 'granted' && <span className="hrops-reminder-enabled">Browser alerts enabled</span>}
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {reminders.length > 0 && (
        <ul className="hrops-reminder-list">
          {reminders.map((ticket) => (
            <li key={ticket.id}>
              <a href="/hrops/tickets">{ticket.title}</a>
              <span className={ticket.overdue ? 'hrops-overdue' : 'hrops-due-today'}>
                {ticket.overdue ? `${ticket.overdue} day${ticket.overdue === 1 ? '' : 's'} overdue` : 'Due today'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
