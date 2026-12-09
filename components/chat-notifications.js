'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { api } from '@/components/ui';

function openConversation(conversationId) {
  window.location.assign(`/chat?conversation=${encodeURIComponent(conversationId)}`);
}

export default function ChatNotifications() {
  const pathname = usePathname();
  const [authorized, setAuthorized] = useState(false);
  const [permission, setPermission] = useState('');
  const [notification, setNotification] = useState(null);
  const [error, setError] = useState('');
  const previousUnread = useRef(null);
  const supportsNotifications = typeof window !== 'undefined' && 'Notification' in window;

  useEffect(() => {
    let active = true;
    let refreshing = false;
    let polling = true;
    let timer;

    async function refresh() {
      if (!active || !polling || refreshing) return;
      refreshing = true;
      try {
        const data = await api('/api/chat');
        if (!active) return;
        setAuthorized(true);
        setError('');

        const unreadById = new Map(data.conversations.map((conversation) => [
          conversation.id,
          conversation.unread_count,
        ]));
        if (previousUnread.current) {
          const incoming = data.conversations.filter((conversation) =>
            conversation.unread_count > (previousUnread.current.get(conversation.id) || 0)
          );
          incoming.forEach((conversation) => {
            const preview = conversation.last_unread_message || 'You have a new message.';

            if (document.visibilityState === 'hidden' && supportsNotifications && Notification.permission === 'granted') {
              const desktop = new Notification(`Message from ${conversation.participant_email}`, {
                body: preview,
                icon: '/icon.png',
                tag: `chat-${conversation.id}`,
              });
              desktop.onclick = () => openConversation(conversation.id);
            }
          });
          if (incoming.length) {
            const newest = incoming[0];
            setNotification({
              id: newest.id,
              email: newest.participant_email,
              preview: newest.last_unread_message || 'You have a new message.',
            });
          }
        }
        previousUnread.current = unreadById;
      } catch (requestError) {
        if (!active) return;
        if (requestError.status === 401 || requestError.status === 403) {
          polling = false;
          window.clearInterval(timer);
          setAuthorized(false);
          setNotification(null);
          setError('');
        } else {
          setError(requestError.message || 'Chat notifications are temporarily unavailable.');
        }
      } finally {
        refreshing = false;
      }
    }

    if (supportsNotifications) setPermission(Notification.permission);
    refresh();
    timer = window.setInterval(refresh, 6000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [pathname]);

  async function enableDesktopNotifications() {
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      setError('');
    } catch (permissionError) {
      setError(permissionError.message || 'Could not enable browser notifications.');
    }
  }

  if (!authorized) return null;

  return (
    <>
      {(notification || error) && (
        <aside className="chat-global-notifications" aria-label="Chat notifications" aria-live="polite">
          {notification && (
            <article className="chat-global-notification">
              <div className="chat-global-notification-copy">
                <strong>New message from {notification.email}</strong>
                <span>{notification.preview}</span>
                <a href={`/chat?conversation=${encodeURIComponent(notification.id)}`}>Open conversation</a>
              </div>
              <button
                type="button"
                className="chat-global-notification-close"
                aria-label="Dismiss chat notification"
                onClick={() => setNotification(null)}
              >
                ×
              </button>
            </article>
          )}
          {error && <p className="chat-global-notification-error" role="alert">{error}</p>}
        </aside>
      )}
      {supportsNotifications && permission !== 'granted' && permission !== 'denied' && (
        <div className="chat-desktop-alerts">
          <button type="button" onClick={enableDesktopNotifications}>Enable desktop alerts</button>
        </div>
      )}
      {supportsNotifications && permission === 'granted' && (
        <div className="chat-desktop-alerts chat-desktop-alerts-enabled" role="status">Desktop alerts on</div>
      )}
    </>
  );
}
