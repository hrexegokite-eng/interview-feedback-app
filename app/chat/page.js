'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, Av, Icon, LoadingState, Logo } from '@/components/ui';
import './chat.css';

function displayName(email) {
  return (email || '').split('@')[0].replace(/[._-]+/g, ' ');
}

function messageTime(value) {
  return new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export default function ChatPage() {
  const router = useRouter();
  const [users, setUsers] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState('');
  const [messages, setMessages] = useState([]);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState('');
  const [editDraft, setEditDraft] = useState('');
  const bottomRef = useRef(null);
  const latestMessageId = useRef('');
  const activeConversation = conversations.find((item) => item.id === conversationId);

  const loadInbox = useCallback(async () => {
    try {
      const data = await api('/api/chat');
      setUsers(data.users);
      setConversations(data.conversations);
      setError('');
      return true;
    } catch (loadError) {
      if (loadError.status === 401) router.replace('/login');
      else setError(loadError.message);
      return false;
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    api('/api/chat')
      .then((data) => {
        if (!active) return;
        setUsers(data.users);
        setConversations(data.conversations);
        const requestedConversation = new URLSearchParams(window.location.search).get('conversation');
        if (data.conversations.some((item) => item.id === requestedConversation)) {
          setConversationId(requestedConversation);
        }
        setError('');
      })
      .catch((loadError) => {
        if (!active) return;
        if (loadError.status === 401) router.replace('/login');
        else setError(loadError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    if (loading) return undefined;
    const timer = setInterval(loadInbox, 8000);
    return () => clearInterval(timer);
  }, [loading, loadInbox]);

  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return undefined;
    }
    let active = true;
    setMessages([]);

    async function loadMessages() {
      if (document.visibilityState === 'hidden') return;
      try {
        const data = await api(`/api/chat/conversations/${conversationId}/messages`);
        if (active) {
          setMessages((current) => {
            const unchanged = current.length === data.messages.length
              && current.every((message, index) => (
                message.id === data.messages[index].id
                && message.body === data.messages[index].body
                && message.edited_at === data.messages[index].edited_at
              ));
            return unchanged ? current : data.messages;
          });
          setError('');
        }
      } catch (loadError) {
        if (!active) return;
        if (loadError.status === 401) router.replace('/login');
        else setError(loadError.message);
      }
    }

    loadMessages();
    const timer = setInterval(loadMessages, 4000);
    document.addEventListener('visibilitychange', loadMessages);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', loadMessages);
    };
  }, [conversationId, router]);

  useEffect(() => {
    const newestId = messages[messages.length - 1]?.id || '';
    if (newestId && newestId !== latestMessageId.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
    latestMessageId.current = newestId;
  }, [messages]);

  const visibleUsers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const usersByEmail = new Map(users.map((user) => [user.email, user]));
    const recent = conversations.map((conversation) => usersByEmail.get(conversation.participant_email)).filter(Boolean);
    const recentEmails = new Set(recent.map((user) => user.email));
    const ordered = [...recent, ...users.filter((user) => !recentEmails.has(user.email))];
    if (!needle) return ordered;
    return ordered.filter((user) => user.email.toLowerCase().includes(needle));
  }, [conversations, search, users]);

  async function openConversation(email) {
    const existing = conversations.find((item) => item.participant_email === email);
    if (existing) {
      setConversationId(existing.id);
      return;
    }

    try {
      const result = await api('/api/chat', { method: 'POST', body: { email } });
      setConversationId(result.id);
      await loadInbox();
    } catch (openError) {
      if (openError.status === 401) router.replace('/login');
      else setError(openError.message);
    }
  }

  async function sendMessage(event) {
    event.preventDefault();
    if (!conversationId || !draft.trim() || sending) return;

    setSending(true);
    setError('');
    try {
      const message = await api(`/api/chat/conversations/${conversationId}/messages`, {
        method: 'POST',
        body: { body: draft },
      });
      setMessages((current) => [...current, message]);
      setDraft('');
      await loadInbox();
    } catch (sendError) {
      if (sendError.status === 401) router.replace('/login');
      else setError(sendError.message);
    } finally {
      setSending(false);
    }
  }

  function startEditing(message) {
    setEditingId(message.id);
    setEditDraft(message.body);
    setError('');
  }

  async function saveEdit(event, messageId) {
    event.preventDefault();
    if (!editDraft.trim()) {
      setError('Write a message before saving.');
      return;
    }
    try {
      const updated = await api(`/api/chat/conversations/${conversationId}/messages/${messageId}`, {
        method: 'PATCH',
        body: { body: editDraft },
      });
      setMessages((current) => current.map((message) => message.id === updated.id ? updated : message));
      setEditingId('');
      setEditDraft('');
      setError('');
      await loadInbox();
    } catch (editError) {
      if (editError.status === 401) router.replace('/login');
      else setError(editError.message);
    }
  }

  async function deleteMessage(messageId) {
    if (!window.confirm('Delete this message? This cannot be undone.')) return;
    try {
      await api(`/api/chat/conversations/${conversationId}/messages/${messageId}`, { method: 'DELETE' });
      setMessages((current) => current.filter((message) => message.id !== messageId));
      setError('');
      await loadInbox();
    } catch (deleteError) {
      if (deleteError.status === 401) router.replace('/login');
      else setError(deleteError.message);
    }
  }

  if (loading) return <LoadingState label="Loading team chat" />;

  return (
    <div className="page-shell chat-page-shell">
      <div className="shell-panel workspace-panel chat-workspace">
        <div className="bar">
          <div className="brand" style={{ margin: 0, gap: 14 }}>
            <Logo h={44} />
            <span className="chat-brand-title">Team Chat</span>
          </div>
          <div className="me">
            <button className="btn ghost" aria-label="Go to workspace home" onClick={() => router.push('/portal')}>
              <Icon n="home" s={15} />Home
            </button>
          </div>
        </div>

        {error && <p className="err chat-error" role="alert">{error}</p>}

        <section className="chat-layout" aria-label="Direct messages">
          <aside className="chat-sidebar">
            <div className="chat-sidebar-heading">
              <div>
                <h1>Messages</h1>
                <p className="sm mut">Your workspace conversations</p>
              </div>
              <span className="chat-count">{conversations.length}</span>
            </div>
            <label className="chat-search-wrap">
              <Icon n="search" s={17} />
              <input
                type="search"
                aria-label="Find a workspace user"
                placeholder="Find a teammate"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>

            <div className="chat-list" aria-label="Workspace users">
              {visibleUsers.length === 0 ? (
                <p className="chat-list-empty">{users.length ? 'No users match your search.' : 'No other workspace users yet.'}</p>
              ) : visibleUsers.map((user) => {
                const conversation = conversations.find((item) => item.participant_email === user.email);
                const selected = conversation?.id === conversationId;
                return (
                  <button
                    className={`chat-person${selected ? ' selected' : ''}`}
                    key={user.email}
                    onClick={() => openConversation(user.email)}
                    aria-current={selected ? 'page' : undefined}
                  >
                    <Av name={displayName(user.email)} />
                    <span className="chat-person-copy">
                      <span className="chat-person-name">{displayName(user.email)}</span>
                      <span className="chat-person-preview">
                        {conversation?.last_message || user.email}
                      </span>
                    </span>
                    {conversation?.unread_count > 0 && (
                      <span className="chat-unread" aria-label={`${conversation.unread_count} unread messages`}>
                        {conversation.unread_count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="chat-main">
            {activeConversation ? (
              <>
                <header className="chat-header">
                  <Av name={displayName(activeConversation.participant_email)} />
                  <div>
                    <h2>{displayName(activeConversation.participant_email)}</h2>
                    <p className="sm mut">{activeConversation.participant_email}</p>
                  </div>
                </header>
                <div className="chat-messages" aria-live="polite" aria-label="Conversation messages">
                  {messages.length === 0 ? (
                    <div className="chat-empty">
                      <span className="chat-empty-icon"><Icon n="chat" s={25} /></span>
                      <h2>Start the conversation</h2>
                      <p>Send a message to {displayName(activeConversation.participant_email)}.</p>
                    </div>
                  ) : messages.map((message) => {
                    const mine = message.sender_email !== activeConversation.participant_email;
                    return (
                      <div className={`chat-message-row${mine ? ' mine' : ''}`} key={message.id}>
                        <div className="chat-message">
                          {editingId === message.id ? (
                            <form className="chat-edit-form" onSubmit={(event) => saveEdit(event, message.id)}>
                              <textarea
                                aria-label="Edit message"
                                rows={2}
                                maxLength={4000}
                                value={editDraft}
                                onChange={(event) => setEditDraft(event.target.value)}
                                autoFocus
                              />
                              <div className="chat-message-actions">
                                <button className="chat-message-action save" type="submit">Save</button>
                                <button className="chat-message-action" type="button" onClick={() => setEditingId('')}>Cancel</button>
                              </div>
                            </form>
                          ) : (
                            <>
                              <p>{message.body}</p>
                              <div className="chat-message-meta">
                                <time dateTime={message.created_at}>{messageTime(message.created_at)}</time>
                                {message.edited_at && <span>Edited</span>}
                              </div>
                              {mine && (
                                <div className="chat-message-actions">
                                  <button
                                    className="chat-message-action"
                                    type="button"
                                    aria-label={`Edit message: ${message.body.slice(0, 60)}`}
                                    onClick={() => startEditing(message)}
                                  >Edit</button>
                                  <button
                                    className="chat-message-action delete"
                                    type="button"
                                    aria-label={`Delete message: ${message.body.slice(0, 60)}`}
                                    onClick={() => deleteMessage(message.id)}
                                  >Delete</button>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>
                <form className="chat-compose" onSubmit={sendMessage}>
                  <textarea
                    aria-label="Write a message"
                    placeholder="Write a message..."
                    rows={1}
                    maxLength={4000}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        event.currentTarget.form.requestSubmit();
                      }
                    }}
                  />
                  <button className="btn primary chat-send" type="submit" disabled={!draft.trim() || sending}>
                    <Icon n="send" s={16} />Send
                  </button>
                </form>
              </>
            ) : (
              <div className="chat-welcome">
                <span className="chat-empty-icon"><Icon n="chat" s={28} /></span>
                <h2>Your team, one message away</h2>
                <p>Choose a teammate to start a private conversation.</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
