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

function summarizeReactions(reactions, currentEmail) {
  const grouped = new Map();
  (Array.isArray(reactions) ? reactions : []).forEach((reaction) => {
    const current = grouped.get(reaction.emoji) || { count: 0, mine: false };
    current.count += 1;
    current.mine ||= reaction.email === currentEmail;
    grouped.set(reaction.emoji, current);
  });
  return [...grouped.entries()];
}

export default function ChatPage() {
  const router = useRouter();
  const [users, setUsers] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [currentEmail, setCurrentEmail] = useState('');
  const [statuses, setStatuses] = useState([]);
  const [statusOpen, setStatusOpen] = useState(false);
  const [statusBody, setStatusBody] = useState('');
  const [statusFile, setStatusFile] = useState(null);
  const [statusError, setStatusError] = useState('');
  const [postingStatus, setPostingStatus] = useState(false);
  const [viewingStatus, setViewingStatus] = useState(null);
  const [conversationId, setConversationId] = useState('');
  const [messages, setMessages] = useState([]);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState('');
  const [editDraft, setEditDraft] = useState('');
  const [actionMenuId, setActionMenuId] = useState('');
  const [reactionMenuId, setReactionMenuId] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [forwardingMessage, setForwardingMessage] = useState(null);
  const [forwardTargetId, setForwardTargetId] = useState('');
  const [typers, setTypers] = useState([]);
  const [recording, setRecording] = useState(false);
  const bottomRef = useRef(null);
  const composeRef = useRef(null);
  const latestMessageId = useRef('');
  const typingHeartbeat = useRef(null);
  const typingConversation = useRef('');
  const mediaRecorder = useRef(null);
  const recordingStream = useRef(null);
  const unmounted = useRef(false);
  const recordedChunks = useRef([]);
  const attachmentInput = useRef(null);
  const statusFileInput = useRef(null);
  const activeConversation = conversations.find((item) => item.id === conversationId);

  const loadInbox = useCallback(async () => {
    try {
      const data = await api('/api/chat');
      setUsers(data.users);
      setConversations(data.conversations);
      setCurrentEmail(data.email);
      setError('');
      return true;
    } catch (loadError) {
      if (loadError.status === 401) router.replace('/login');
      else if (loadError.status === 403) router.replace('/portal');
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
        setCurrentEmail(data.email);
        const requestedConversation = new URLSearchParams(window.location.search).get('conversation');
        if (data.conversations.some((item) => item.id === requestedConversation)) {
          setConversationId(requestedConversation);
        }
        setError('');
      })
      .catch((loadError) => {
        if (!active) return;
        if (loadError.status === 401) router.replace('/login');
        else if (loadError.status === 403) router.replace('/portal');
        else setError(loadError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [router]);

  const loadStatuses = useCallback(async () => {
    try {
      const data = await api('/api/chat/statuses');
      setStatuses(data.statuses);
      setStatusError('');
    } catch (loadError) {
      if (loadError.status === 401) router.replace('/login');
      else setStatusError(loadError.message || 'Could not load statuses.');
    }
  }, [router]);

  useEffect(() => {
    loadStatuses();
    const timer = setInterval(loadStatuses, 2000);
    return () => clearInterval(timer);
  }, [loadStatuses]);

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
      if (mediaRecorder.current?.state !== 'inactive') mediaRecorder.current?.stop();
      recordingStream.current?.getTracks().forEach((track) => track.stop());
      if (typingHeartbeat.current) clearInterval(typingHeartbeat.current);
    };
  }, []);

  useEffect(() => {
    setReplyingTo(null);
    setActionMenuId('');
    setReactionMenuId('');
    setForwardingMessage(null);
  }, [conversationId]);

  useEffect(() => {
    if (loading) return undefined;
    let refreshing = false;
    const timer = setInterval(async () => {
      if (refreshing) return;
      refreshing = true;
      try {
        await loadInbox();
      } finally {
        refreshing = false;
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [loading, loadInbox]);

  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return undefined;
    }
    let active = true;
    let refreshing = false;
    setMessages([]);

    async function loadMessages() {
      if (document.visibilityState === 'hidden' || refreshing) return;
      refreshing = true;
      try {
        const data = await api(`/api/chat/conversations/${conversationId}/messages`);
        if (active) {
          setMessages((current) => {
            const unchanged = current.length === data.messages.length
              && current.every((message, index) => (
                message.id === data.messages[index].id
                && message.body === data.messages[index].body
                && message.edited_at === data.messages[index].edited_at
                && message.delivered_at === data.messages[index].delivered_at
                && message.receipt_status === data.messages[index].receipt_status
                && message.attachment_id === data.messages[index].attachment_id
                && message.reply_to_message_id === data.messages[index].reply_to_message_id
                && message.reply_to_body === data.messages[index].reply_to_body
                && message.forwarded_from_email === data.messages[index].forwarded_from_email
                && JSON.stringify(message.reactions) === JSON.stringify(data.messages[index].reactions)
              ));
            return unchanged ? current : data.messages;
          });
          setError('');
        }
      } catch (loadError) {
        if (!active) return;
        if (loadError.status === 401) router.replace('/login');
        else setError(loadError.message);
      } finally {
        refreshing = false;
      }
    }

    loadMessages();
    const timer = setInterval(loadMessages, 1500);
    document.addEventListener('visibilitychange', loadMessages);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', loadMessages);
    };
  }, [conversationId, router]);

  useEffect(() => {
    if (!conversationId) return undefined;
    let active = true;
    let refreshing = false;
    async function refreshTyping() {
      if (refreshing) return;
      refreshing = true;
      try {
        const data = await api(`/api/chat/conversations/${conversationId}/typing`);
        if (active) setTypers(data.typers);
      } catch (typingError) {
        if (active && typingError.status === 401) router.replace('/login');
        else if (active) setError(typingError.message);
      } finally {
        refreshing = false;
      }
    }
    refreshTyping();
    const timer = setInterval(refreshTyping, 1500);
    return () => {
      active = false;
      clearInterval(timer);
      setTypers([]);
      if (typingHeartbeat.current) clearInterval(typingHeartbeat.current);
      typingHeartbeat.current = null;
      const previousConversation = typingConversation.current;
      typingConversation.current = '';
      if (previousConversation) {
        api(`/api/chat/conversations/${previousConversation}/typing`, {
          method: 'POST',
          body: { typing: false },
        }).catch(() => {});
      }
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
        body: { body: draft, replyToMessageId: replyingTo?.id || null },
      });
      setMessages((current) => [...current, {
        ...message,
        reply_to_message_id: replyingTo?.id || null,
        reply_to_body: replyingTo?.body || null,
        reply_to_sender_email: replyingTo?.sender_email || null,
        reactions: [],
        receipt_status: 'sent',
      }]);
      setDraft('');
      setReplyingTo(null);
      stopTyping();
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

  async function postStatus(event) {
    event.preventDefault();
    if ((!statusBody.trim() && !statusFile) || postingStatus) return;
    const formData = new FormData();
    formData.append('body', statusBody);
    if (statusFile) formData.append('file', statusFile);
    setPostingStatus(true);
    setStatusError('');
    try {
      await api('/api/chat/statuses', { method: 'POST', body: formData });
      setStatusBody('');
      setStatusFile(null);
      if (statusFileInput.current) statusFileInput.current.value = '';
      setStatusOpen(false);
      await loadStatuses();
    } catch (postError) {
      if (postError.status === 401) router.replace('/login');
      else setStatusError(postError.message || 'Could not post status.');
    } finally {
      setPostingStatus(false);
    }
  }

  async function deleteStatus(statusId) {
    try {
      await api(`/api/chat/statuses/${statusId}`, { method: 'DELETE' });
      setStatuses((current) => current.filter((status) => status.id !== statusId));
      setViewingStatus(null);
    } catch (deleteError) {
      if (deleteError.status === 401) router.replace('/login');
      else setStatusError(deleteError.message || 'Could not delete status.');
    }
  }

  function sendTypingState(typing, targetConversation = conversationId) {
    if (!targetConversation) return;
    api(`/api/chat/conversations/${targetConversation}/typing`, {
      method: 'POST',
      body: { typing },
    }).catch((typingError) => {
      if (typingError.status === 401) router.replace('/login');
      else setError(typingError.message);
    });
  }

  function stopTyping() {
    if (typingHeartbeat.current) clearInterval(typingHeartbeat.current);
    typingHeartbeat.current = null;
    const targetConversation = typingConversation.current || conversationId;
    typingConversation.current = '';
    sendTypingState(false, targetConversation);
  }

  function handleDraftChange(value) {
    setDraft(value);
    if (!value.trim()) {
      stopTyping();
      return;
    }
    if (!typingHeartbeat.current && conversationId) {
      typingConversation.current = conversationId;
      sendTypingState(true, conversationId);
      typingHeartbeat.current = setInterval(() => sendTypingState(true, conversationId), 2500);
    }
  }

  async function sendAttachment(file) {
    if (!conversationId || !file || sending) return;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('caption', draft);
    if (replyingTo) formData.append('replyToMessageId', replyingTo.id);
    setSending(true);
    setError('');
    try {
      const message = await api(`/api/chat/conversations/${conversationId}/attachments`, {
        method: 'POST',
        body: formData,
      });
      setMessages((current) => [...current, {
        ...message,
        reply_to_message_id: replyingTo?.id || null,
        reply_to_body: replyingTo?.body || null,
        reply_to_sender_email: replyingTo?.sender_email || null,
        reactions: [],
        receipt_status: 'sent',
      }]);
      setDraft('');
      setReplyingTo(null);
      stopTyping();
      await loadInbox();
    } catch (uploadError) {
      if (uploadError.status === 401) router.replace('/login');
      else setError(uploadError.message || 'Could not send this attachment.');
    } finally {
      setSending(false);
    }
  }

  async function handleAttachmentChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) await sendAttachment(file);
  }

  async function toggleVoiceRecording() {
    if (recording && mediaRecorder.current) {
      mediaRecorder.current.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStream.current = stream;
      const recorder = new MediaRecorder(stream);
      mediaRecorder.current = recorder;
      recordedChunks.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) recordedChunks.current.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        recordingStream.current = null;
        const type = recorder.mimeType || 'audio/webm';
        const file = new File(recordedChunks.current, `voice-note.${type.includes('mp4') ? 'm4a' : 'webm'}`, { type });
        recordedChunks.current = [];
        if (unmounted.current) return;
        setRecording(false);
        await sendAttachment(file);
      };
      recorder.start();
      setRecording(true);
      setError('');
    } catch (recordError) {
      setError(recordError.message || 'Microphone access is required to record a voice note.');
    }
  }

  async function toggleReaction(message, emoji) {
    try {
      await api(`/api/chat/conversations/${conversationId}/messages/${message.id}/reactions`, {
        method: 'POST',
        body: { emoji },
      });
      setReactionMenuId('');
      setActionMenuId('');
      const data = await api(`/api/chat/conversations/${conversationId}/messages`);
      setMessages(data.messages);
    } catch (reactionError) {
      if (reactionError.status === 401) router.replace('/login');
      else setError(reactionError.message || 'Could not update reaction.');
    }
  }

  async function forwardMessage() {
    if (!forwardingMessage || !forwardTargetId) return;
    const recipient = users.find((user) => user.email === forwardTargetId);
    if (!recipient) return;
    try {
      let target = conversations.find((item) => item.participant_email === recipient.email);
      if (!target) {
        const created = await api('/api/chat', { method: 'POST', body: { email: recipient.email } });
        target = { id: created.id };
      }
      const forwarded = await api(
        `/api/chat/conversations/${conversationId}/messages/${forwardingMessage.id}/forward`,
        { method: 'POST', body: { conversationId: target.id } },
      );
      if (target.id === conversationId) setMessages((current) => [...current, forwarded]);
      setForwardingMessage(null);
      setForwardTargetId('');
      setActionMenuId('');
      await loadInbox();
    } catch (forwardError) {
      if (forwardError.status === 401) router.replace('/login');
      else setError(forwardError.message || 'Could not forward this message.');
    }
  }

  async function startCall(mode) {
    try {
      await api('/api/chat/calls', {
        method: 'POST',
        body: { conversationId, mode },
      });
      setError('');
    } catch (callError) {
      if (callError.status === 401) router.replace('/login');
      else setError(callError.message || 'Could not start the call.');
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
            <section className="chat-status-section" aria-label="Team status updates">
              <header className="chat-status-heading">
                <h2>Status</h2>
                <button type="button" className="chat-status-add" onClick={() => setStatusOpen((open) => !open)}>
                  <Icon n="plus" s={15} />Add
                </button>
              </header>
              {statusOpen && (
                <form className="chat-status-form" onSubmit={postStatus}>
                  <textarea
                    aria-label="Status text"
                    placeholder="Share a quick update..."
                    rows={2}
                    maxLength={500}
                    value={statusBody}
                    onChange={(event) => setStatusBody(event.target.value)}
                  />
                  <div className="chat-status-form-actions">
                    <label className="chat-file-pick">
                      <Icon n="image" s={16} />Photo
                      <input
                        ref={statusFileInput}
                        type="file"
                        accept="image/jpeg,image/png,image/gif,image/webp"
                        onChange={(event) => setStatusFile(event.target.files?.[0] || null)}
                      />
                    </label>
                    <span>{statusFile?.name || 'Expires in 24 hours'}</span>
                    <button className="btn primary" type="submit" disabled={postingStatus || (!statusBody.trim() && !statusFile)}>
                      {postingStatus ? 'Posting…' : 'Post'}
                    </button>
                  </div>
                </form>
              )}
              {statusError && <p className="chat-status-error" role="alert">{statusError}</p>}
              <div className="chat-status-list">
                {statuses.map((status) => (
                  <button
                    type="button"
                    className="chat-status-item"
                    key={status.id}
                    onClick={() => setViewingStatus(status)}
                    aria-label={`View status from ${status.author_email}`}
                  >
                    <Av name={displayName(status.author_email)} small />
                    <span>{status.author_email === currentEmail ? 'Your status' : displayName(status.author_email)}</span>
                    <time dateTime={status.created_at}>{messageTime(status.created_at)}</time>
                  </button>
                ))}
                {!statuses.length && <p className="chat-status-empty">No recent statuses</p>}
              </div>
            </section>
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
                  <div className="chat-header-copy">
                    <h2>{displayName(activeConversation.participant_email)}</h2>
                    <p className="sm mut">
                      {typers.length ? `${displayName(typers[0])} is typing…` : activeConversation.participant_email}
                    </p>
                  </div>
                  <div className="chat-header-actions">
                    <button type="button" aria-label="Start voice call" title="Voice call" onClick={() => startCall('audio')}>
                      <Icon n="phone" s={18} />
                    </button>
                    <button type="button" aria-label="Start video call" title="Video call" onClick={() => startCall('video')}>
                      <Icon n="video" s={18} />
                    </button>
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
                    const messageLabel = message.body || message.attachment_filename || 'attachment';
                    const attachmentUrl = message.attachment_id
                      ? `/api/chat/attachments/${message.attachment_id}`
                      : '';
                    const reactions = summarizeReactions(message.reactions, currentEmail);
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
                              {message.forwarded_from_email && (
                                <span className="chat-forwarded">Forwarded from {displayName(message.forwarded_from_email)}</span>
                              )}
                              {message.reply_to_message_id && (
                                <div className="chat-reply-preview">
                                  <strong>{displayName(message.reply_to_sender_email)}</strong>
                                  <span>{message.reply_to_body || 'Attachment'}</span>
                                </div>
                              )}
                              {message.attachment_id && (
                                <div className="chat-attachment">
                                  {message.attachment_mime_type?.startsWith('image/') ? (
                                    <a href={attachmentUrl} target="_blank" rel="noreferrer">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={attachmentUrl} alt={message.attachment_filename || 'Shared image'} />
                                    </a>
                                  ) : message.attachment_mime_type?.startsWith('audio/') ? (
                                    <audio controls preload="none" src={attachmentUrl}>
                                      Audio playback is not supported in this browser.
                                    </audio>
                                  ) : (
                                    <a className="chat-file-link" href={attachmentUrl} download={message.attachment_filename}>
                                      <Icon n="file" s={18} />
                                      <span>{message.attachment_filename || 'Download attachment'}</span>
                                    </a>
                                  )}
                                </div>
                              )}
                              {message.body && <p>{message.body}</p>}
                              <div className="chat-message-meta">
                                <time dateTime={message.created_at}>{messageTime(message.created_at)}</time>
                                {message.edited_at && <span>Edited</span>}
                                {mine && message.receipt_status && (
                                  <span className={`chat-receipt ${message.receipt_status}`}>
                                    {message.receipt_status === 'read' ? '✓✓ Read' : message.receipt_status === 'delivered' ? '✓✓' : '✓'}
                                  </span>
                                )}
                              </div>
                              {!!reactions.length && (
                                <div className="chat-reactions">
                                  {reactions.map(([emoji, summary]) => (
                                    <button
                                      type="button"
                                      className={`chat-reaction${summary.mine ? ' mine' : ''}`}
                                      key={emoji}
                                      aria-label={`${emoji}, ${summary.count} reactions`}
                                      onClick={() => toggleReaction(message, emoji)}
                                    >
                                      {emoji} {summary.count}
                                    </button>
                                  ))}
                                </div>
                              )}
                              <div className="chat-message-menu-wrap">
                                <button
                                  type="button"
                                  className="chat-message-menu-trigger"
                                  aria-label={`Message actions: ${messageLabel.slice(0, 60)}`}
                                  aria-expanded={actionMenuId === message.id}
                                  onClick={() => {
                                    setActionMenuId((current) => current === message.id ? '' : message.id);
                                    setReactionMenuId('');
                                  }}
                                >•••</button>
                                {actionMenuId === message.id && (
                                  <div className="chat-message-menu" role="menu">
                                    <button type="button" role="menuitem" onClick={() => {
                                      setReplyingTo(message);
                                      setActionMenuId('');
                                      composeRef.current?.focus();
                                    }}>Reply</button>
                                    <button type="button" role="menuitem" onClick={() => setReactionMenuId(
                                      (current) => current === message.id ? '' : message.id,
                                    )}>React</button>
                                    {users.some((user) => user.email !== activeConversation.participant_email) && (
                                      <button type="button" role="menuitem" onClick={() => {
                                        setForwardingMessage(message);
                                        setForwardTargetId('');
                                        setActionMenuId('');
                                      }}>Forward</button>
                                    )}
                                    {mine && message.body && (
                                      <button type="button" role="menuitem" onClick={() => {
                                        startEditing(message);
                                        setActionMenuId('');
                                      }}>Edit</button>
                                    )}
                                    {mine && (
                                      <button type="button" role="menuitem" className="delete" onClick={() => {
                                        setActionMenuId('');
                                        deleteMessage(message.id);
                                      }}>Delete</button>
                                    )}
                                    {reactionMenuId === message.id && (
                                      <div className="chat-emoji-picker" aria-label="Choose a reaction">
                                        {['👍', '❤️', '😂', '😮', '😢', '🙏', '🎉', '🔥'].map((emoji) => (
                                          <button
                                            type="button"
                                            key={emoji}
                                            aria-label={`React with ${emoji}`}
                                            onClick={() => toggleReaction(message, emoji)}
                                          >{emoji}</button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>
                <form className="chat-compose" onSubmit={sendMessage}>
                  {replyingTo && (
                    <div className="chat-compose-reply">
                      <span>
                        <strong>Replying to {displayName(replyingTo.sender_email)}</strong>
                        <span>{replyingTo.body || replyingTo.attachment_filename || 'Attachment'}</span>
                      </span>
                      <button type="button" aria-label="Cancel reply" onClick={() => setReplyingTo(null)}>×</button>
                    </div>
                  )}
                  <textarea
                    ref={composeRef}
                    aria-label="Write a message"
                    placeholder="Write a message..."
                    rows={1}
                    maxLength={4000}
                    value={draft}
                    onChange={(event) => handleDraftChange(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        event.currentTarget.form.requestSubmit();
                      }
                    }}
                  />
                  <input
                    ref={attachmentInput}
                    className="chat-file-input"
                    type="file"
                    aria-label="Choose a file or photo"
                    accept="image/jpeg,image/png,image/gif,image/webp,application/pdf,text/plain,application/msword,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,audio/webm,audio/ogg,audio/mp4,audio/mpeg,audio/wav"
                    onChange={handleAttachmentChange}
                  />
                  <button
                    className="chat-compose-tool"
                    type="button"
                    aria-label="Attach a file or photo"
                    title="Attach a file or photo"
                    disabled={sending || recording}
                    onClick={() => attachmentInput.current?.click()}
                  ><Icon n="plus" s={19} /></button>
                  <button
                    className={`chat-compose-tool${recording ? ' recording' : ''}`}
                    type="button"
                    aria-label={recording ? 'Stop voice recording' : 'Record a voice message'}
                    title={recording ? 'Stop recording' : 'Record voice message'}
                    disabled={sending}
                    onClick={toggleVoiceRecording}
                  ><Icon n="mic" s={18} /></button>
                  <button className="btn primary chat-send" type="submit" disabled={!draft.trim() || sending || recording}>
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
        {viewingStatus && (
          <div className="chat-modal-backdrop" role="presentation" onClick={() => setViewingStatus(null)}>
            <section
              className="chat-status-viewer"
              role="dialog"
              aria-modal="true"
              aria-label={`Status from ${viewingStatus.author_email}`}
              onClick={(event) => event.stopPropagation()}
            >
              <header>
                <span>
                  <strong>{viewingStatus.author_email === currentEmail ? 'Your status' : displayName(viewingStatus.author_email)}</strong>
                  <time dateTime={viewingStatus.created_at}>{messageTime(viewingStatus.created_at)} · expires after 24 hours</time>
                </span>
                <button type="button" aria-label="Close status" onClick={() => setViewingStatus(null)}>×</button>
              </header>
              {viewingStatus.attachment_id && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/chat/attachments/${viewingStatus.attachment_id}`} alt="Shared status" />
              )}
              {viewingStatus.body && <p>{viewingStatus.body}</p>}
              {viewingStatus.author_email === currentEmail && (
                <button className="chat-status-delete" type="button" onClick={() => deleteStatus(viewingStatus.id)}>
                  <Icon n="trash" s={16} />Delete status
                </button>
              )}
            </section>
          </div>
        )}
        {forwardingMessage && (
          <div className="chat-modal-backdrop" role="presentation" onClick={() => setForwardingMessage(null)}>
            <section
              className="chat-forward-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="chat-forward-title"
              onClick={(event) => event.stopPropagation()}
            >
              <header>
                <h2 id="chat-forward-title">Forward message</h2>
                <button type="button" aria-label="Close forward dialog" onClick={() => setForwardingMessage(null)}>×</button>
              </header>
              <p>{forwardingMessage.body || forwardingMessage.attachment_filename || 'Attachment'}</p>
              <form onSubmit={(event) => {
                event.preventDefault();
                forwardMessage();
              }}>
                <label htmlFor="chat-forward-recipient">Send to</label>
                <select
                  id="chat-forward-recipient"
                  required
                  value={forwardTargetId}
                  onChange={(event) => setForwardTargetId(event.target.value)}
                >
                  <option value="">Choose a teammate</option>
                  {users.filter((user) => user.email !== activeConversation?.participant_email).map((user) => (
                    <option value={user.email} key={user.email}>{displayName(user.email)}</option>
                  ))}
                </select>
                <div className="chat-forward-actions">
                  <button type="button" className="btn ghost" onClick={() => setForwardingMessage(null)}>Cancel</button>
                  <button type="submit" className="btn primary" disabled={!forwardTargetId}>Forward</button>
                </div>
              </form>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
