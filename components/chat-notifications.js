'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { api, Icon } from '@/components/ui';

function openConversation(conversationId) {
  window.location.assign(`/chat?conversation=${encodeURIComponent(conversationId)}`);
}

export default function ChatNotifications() {
  const pathname = usePathname();
  const [authorized, setAuthorized] = useState(false);
  const [permission, setPermission] = useState('');
  const [conversations, setConversations] = useState([]);
  const [open, setOpen] = useState(false);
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
        setConversations(data.conversations);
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
        }
        previousUnread.current = unreadById;
      } catch (requestError) {
        if (!active) return;
        if (requestError.status === 401 || requestError.status === 403) {
          polling = false;
          window.clearInterval(timer);
          setAuthorized(false);
          setConversations([]);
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
    timer = window.setInterval(refresh, 2000);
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
  const unreadConversations = conversations.filter((conversation) => conversation.unread_count > 0);
  const unreadTotal = unreadConversations.reduce((total, conversation) => total + conversation.unread_count, 0);

  return (
    <div className="chat-notification-bell">
      <button
        className="chat-notification-trigger"
        type="button"
        aria-label={`Notifications, ${unreadTotal} unread`}
        aria-expanded={open}
        aria-controls="chat-notification-menu"
        onClick={() => setOpen((current) => !current)}
      >
        <Icon n="bell" s={21} />
        {unreadTotal > 0 && <span className="chat-notification-count">{unreadTotal > 99 ? '99+' : unreadTotal}</span>}
      </button>
      {open && (
        <section className="chat-notification-menu" id="chat-notification-menu" aria-label="Notifications">
          <header className="chat-notification-menu-header">
            <h2>Notifications</h2>
            <button type="button" aria-label="Close notifications" onClick={() => setOpen(false)}>×</button>
          </header>
          {error && <p className="chat-notification-error" role="alert">{error}</p>}
          {unreadConversations.length ? (
            <div className="chat-notification-list">
              {unreadConversations.map((conversation) => (
                <a
                  className="chat-notification-item"
                  href={`/chat?conversation=${encodeURIComponent(conversation.id)}`}
                  key={conversation.id}
                  onClick={() => setOpen(false)}
                >
                  <span className="chat-notification-item-copy">
                    <strong>{conversation.participant_email}</strong>
                    <span>{conversation.last_unread_message || conversation.last_message || 'New message'}</span>
                  </span>
                  <span className="chat-notification-item-count">{conversation.unread_count}</span>
                </a>
              ))}
            </div>
          ) : (
            <p className="chat-notification-empty">You’re all caught up.</p>
          )}
          {supportsNotifications && permission !== 'granted' && permission !== 'denied' && (
            <button className="chat-notification-permission" type="button" onClick={enableDesktopNotifications}>
              Enable desktop alerts
            </button>
          )}
          {supportsNotifications && permission === 'granted' && (
            <p className="chat-notification-permission-status">Desktop alerts are enabled</p>
          )}
          {supportsNotifications && permission === 'denied' && (
            <p className="chat-notification-permission-status">Desktop alerts are blocked in browser settings</p>
          )}
        </section>
      )}
    </div>
  );
}
