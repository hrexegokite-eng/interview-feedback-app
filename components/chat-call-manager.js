'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { api } from '@/components/ui';

export default function ChatCallManager() {
  const pathname = usePathname();
  const [email, setEmail] = useState('');
  const [call, setCall] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [error, setError] = useState('');
  const localVideo = useRef(null);
  const remoteVideo = useRef(null);
  const remoteAudio = useRef(null);
  const peer = useRef(null);
  const localMedia = useRef(null);
  const seenSignals = useRef(new Set());
  const pendingCandidates = useRef([]);
  const startingCall = useRef('');
  const signaling = useRef(false);

  useEffect(() => {
    let active = true;
    let timer;
    let refreshing = false;

    async function refreshCalls() {
      if (!active || !polling || refreshing) return;
      refreshing = true;
      try {
        const data = await api('/api/chat/calls');
        if (!active) return;
        setEmail(data.email);
        const nextCall = data.calls[0] || null;
        setCall((current) => {
          if (current?.id === nextCall?.id && current?.status === nextCall?.status
            && current?.mode === nextCall?.mode) return current;
          if (current?.id !== nextCall?.id) {
            seenSignals.current = new Set();
            pendingCandidates.current = [];
            startingCall.current = '';
          }
          return nextCall;
        });
        setError('');
      } catch (requestError) {
        if (active && (requestError.status === 401 || requestError.status === 403)) {
          polling = false;
          window.clearInterval(timer);
          setCall(null);
        } else if (active) {
          setError(requestError.message || 'Call updates are temporarily unavailable.');
        }
      } finally {
        refreshing = false;
      }
    }

    refreshCalls();
    timer = window.setInterval(refreshCalls, 1200);
    document.addEventListener('visibilitychange', refreshCalls);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshCalls);
    };
  }, [pathname]);

  useEffect(() => {
    if (!call || call.caller_email !== email || call.status !== 'ringing' || startingCall.current === call.id) return;
    startingCall.current = call.id;

    async function startCaller() {
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: call.mode === 'video',
        });
        localMedia.current = media;
        setLocalStream(media);
        const { iceServers } = await api('/api/chat/calls/ice-servers');
        const connection = new RTCPeerConnection({ iceServers });
        peer.current = connection;
        media.getTracks().forEach((track) => connection.addTrack(track, media));
        connection.ontrack = (event) => {
          setRemoteStream(event.streams[0] || new MediaStream([event.track]));
        };
        connection.onicecandidate = (event) => {
          if (event.candidate) {
            api(`/api/chat/calls/${call.id}/signals`, {
              method: 'POST',
              body: { signal: { type: 'candidate', candidate: event.candidate.toJSON() } },
            }).catch((signalError) => setError(signalError.message));
          }
        };
        connection.onconnectionstatechange = () => {
          if (connection.connectionState === 'failed') setError('Call connection failed. Check your network or TURN configuration.');
        };
        const offer = await connection.createOffer();
        await connection.setLocalDescription(offer);
        await api(`/api/chat/calls/${call.id}/signals`, {
          method: 'POST',
          body: { signal: { type: 'offer', description: { type: offer.type, sdp: offer.sdp } } },
        });
      } catch (callError) {
        setError(callError.message || 'Could not start the call. Check camera and microphone permissions.');
        api(`/api/chat/calls/${call.id}`, { method: 'PATCH', body: { action: 'end' } }).catch(() => {});
      }
    }
    startCaller();
  }, [call, email]);

  useEffect(() => {
    if (!call || call.status !== 'accepted' || !email) return undefined;
    let active = true;
    let timer;

    async function receiveSignals() {
      if (!active || signaling.current) return;
      signaling.current = true;
      try {
        const data = await api(`/api/chat/calls/${call.id}/signals`);
        for (const item of data.signals) {
          if (!active || seenSignals.current.has(item.id)) continue;
          const signal = item.signal;
          const connection = peer.current;

          if (signal.type === 'offer' && call.callee_email === email && !connection?.remoteDescription) {
            if (!connection) continue;
            await connection.setRemoteDescription(signal.description);
            const answer = await connection.createAnswer();
            await connection.setLocalDescription(answer);
            await api(`/api/chat/calls/${call.id}/signals`, {
              method: 'POST',
              body: { signal: { type: 'answer', description: { type: answer.type, sdp: answer.sdp } } },
            });
            while (pendingCandidates.current.length) {
              await connection.addIceCandidate(pendingCandidates.current.shift());
            }
          } else if (signal.type === 'answer' && call.caller_email === email && connection && !connection.remoteDescription) {
            await connection.setRemoteDescription(signal.description);
            while (pendingCandidates.current.length) {
              await connection.addIceCandidate(pendingCandidates.current.shift());
            }
          } else if (signal.type === 'candidate' && connection) {
            if (connection.remoteDescription) await connection.addIceCandidate(signal.candidate);
            else pendingCandidates.current.push(signal.candidate);
          }
          seenSignals.current.add(item.id);
        }
      } catch (signalError) {
        if (active) setError(signalError.message || 'Could not exchange call signals.');
      } finally {
        signaling.current = false;
      }
    }

    receiveSignals();
    timer = window.setInterval(receiveSignals, 1000);
    document.addEventListener('visibilitychange', receiveSignals);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', receiveSignals);
    };
  }, [call, email]);

  useEffect(() => {
    if (call) return;
    peer.current?.close();
    peer.current = null;
    localMedia.current?.getTracks().forEach((track) => track.stop());
    localMedia.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    startingCall.current = '';
  }, [call]);

  useEffect(() => {
    if (localVideo.current && localStream) localVideo.current.srcObject = localStream;
  }, [localStream]);
  useEffect(() => {
    if (remoteVideo.current && remoteStream) remoteVideo.current.srcObject = remoteStream;
    if (remoteAudio.current && remoteStream) remoteAudio.current.srcObject = remoteStream;
  }, [remoteStream, call?.mode]);

  async function answerCall() {
    if (!call) return;
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: call.mode === 'video',
      });
      localMedia.current = media;
      setLocalStream(media);
      const { iceServers } = await api('/api/chat/calls/ice-servers');
      const connection = new RTCPeerConnection({ iceServers });
      peer.current = connection;
      media.getTracks().forEach((track) => connection.addTrack(track, media));
      connection.ontrack = (event) => {
        setRemoteStream(event.streams[0] || new MediaStream([event.track]));
      };
      connection.onicecandidate = (event) => {
        if (event.candidate) {
          api(`/api/chat/calls/${call.id}/signals`, {
            method: 'POST',
            body: { signal: { type: 'candidate', candidate: event.candidate.toJSON() } },
          }).catch((signalError) => setError(signalError.message));
        }
      };
      connection.onconnectionstatechange = () => {
        if (connection.connectionState === 'failed') setError('Call connection failed. Check your network or TURN configuration.');
      };
      await api(`/api/chat/calls/${call.id}`, { method: 'PATCH', body: { action: 'accept' } });
      setCall((current) => current ? { ...current, status: 'accepted' } : current);
      setError('');
    } catch (callError) {
      setError(callError.message || 'Could not answer the call. Check camera and microphone permissions.');
      api(`/api/chat/calls/${call.id}`, { method: 'PATCH', body: { action: 'reject' } }).catch(() => {});
      setCall(null);
    }
  }

  async function finishCall(action) {
    if (!call) return;
    const activeCall = call;
    try {
      await api(`/api/chat/calls/${activeCall.id}`, {
        method: 'PATCH',
        body: { action },
      });
    } catch (callError) {
      setError(callError.message || 'Could not update call status.');
    } finally {
      setCall(null);
    }
  }

  if (!call) return error ? <div className="chat-call-error" role="alert">{error}</div> : null;
  const incoming = call.callee_email === email && call.status === 'ringing';
  const otherEmail = call.caller_email === email ? call.callee_email : call.caller_email;

  return (
    <div className="chat-call-overlay" role="dialog" aria-modal="true" aria-label={`${call.mode} call`}>
      <section className="chat-call-window">
        <header className="chat-call-header">
          <div>
            <strong>{incoming ? `Incoming ${call.mode} call` : `${call.mode === 'video' ? 'Video' : 'Voice'} call`}</strong>
            <span>{otherEmail}</span>
          </div>
          <button type="button" aria-label="End call" onClick={() => finishCall(incoming ? 'reject' : 'end')}>×</button>
        </header>
        {call.mode === 'video' && (
          <div className="chat-call-video">
            <video ref={remoteVideo} autoPlay playsInline />
            {localStream && <video ref={localVideo} autoPlay playsInline muted />}
          </div>
        )}
        {call.mode === 'audio' && remoteStream && <audio ref={remoteAudio} autoPlay />}
        {error && <p className="chat-call-error-text" role="alert">{error}</p>}
        <div className="chat-call-actions">
          {incoming ? (
            <>
              <button type="button" className="chat-call-reject" onClick={() => finishCall('reject')}>Decline</button>
              <button type="button" className="chat-call-answer" onClick={answerCall}>Answer</button>
            </>
          ) : (
            <>
              {call.status === 'ringing' && <span>Calling…</span>}
              {call.status === 'accepted' && <span>Connected</span>}
              <button type="button" className="chat-call-reject" onClick={() => finishCall('end')}>End call</button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
