'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { api } from '@/components/ui';

export default function HropsAssignmentNotifications() {
  const pathname = usePathname();
  const [notifications, setNotifications] = useState([]);
  const [closingId, setClosingId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let polling = true;
    let refreshing = false;
    let timer;

    async function refresh() {
      if (!polling || refreshing || document.visibilityState === 'hidden') return;
      refreshing = true;
      try {
        const records = await api('/api/hrops/notifications');
        if (active) {
          setNotifications(records);
          setError('');
        }
      } catch (requestError) {
        if (!active) return;
        if (requestError.status === 401 || requestError.status === 403) {
          polling = false;
          window.clearInterval(timer);
          setNotifications([]);
          setError('');
        } else {
          setError(requestError.message || 'Assignment notifications are temporarily unavailable.');
        }
      } finally {
        refreshing = false;
      }
    }

    refresh();
    timer = window.setInterval(refresh, 10000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [pathname]);

  async function dismiss(notification) {
    setClosingId(notification.id);
    try {
      await api(`/api/hrops/notifications/${notification.id}`, { method: 'PATCH' });
      setNotifications((current) => current.filter((item) => item.id !== notification.id));
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Could not dismiss this notification.');
    } finally {
      setClosingId('');
    }
  }

  if (!notifications.length && !error) return null;

  return (
    <aside className="hrops-assignment-notifications" aria-label="Ticket assignment notifications" aria-live="polite">
      {error && <p className="hrops-assignment-notification-error" role="alert">{error}</p>}
      {notifications.map((notification) => (
        <article className="hrops-assignment-notification" key={notification.id}>
          <div className="hrops-assignment-notification-copy">
            <strong>New ticket assigned to you</strong>
            <span>{notification.ticket_title}</span>
            <small>Assigned by {notification.assigned_by}</small>
            <Link href="/hrops/tickets">View HROps tickets</Link>
          </div>
          <button
            type="button"
            className="hrops-assignment-notification-close"
            aria-label={`Dismiss notification for ${notification.ticket_title}`}
            disabled={closingId === notification.id}
            onClick={() => dismiss(notification)}
          >
            ×
          </button>
        </article>
      ))}
    </aside>
  );
}
