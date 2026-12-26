import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveKitRoom, RoomAudioRenderer, StartAudio, VideoConference, useConnectionState, useParticipants } from '@livekit/components-react';
import { Maximize2, Minimize2, Phone, PhoneOff, Video, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';

type CallType = 'audio' | 'video';
type CallSession = {
  id: string;
  match_id: string;
  caller_id: string;
  receiver_id: string;
  call_type: CallType;
  status: 'ringing' | 'accepted' | 'rejected' | 'missed' | 'cancelled' | 'completed';
  created_at: string;
};

type Props = { matchId: string; userId: string; otherName: string; blocked: boolean };

/** Displays LiveKit's automatic reconnect state and the weakest participant network quality. */
function CallNetworkStatus() {
  const connectionState = useConnectionState();
  const participants = useParticipants();
  const state = String(connectionState).toLowerCase();
  const qualities = participants.map((participant) => String(participant.connectionQuality).toLowerCase());
  const quality = qualities.includes('lost')
    ? 'lost'
    : qualities.includes('poor')
      ? 'poor'
      : qualities.includes('good')
        ? 'good'
        : qualities.includes('excellent')
          ? 'excellent'
          : 'unknown';

  let connectionLabel = 'Connected';
  if (state.includes('reconnecting') || state.includes('signalreconnecting')) {
    connectionLabel = 'Reconnecting automatically…';
  } else if (state.includes('connecting')) {
    connectionLabel = 'Connecting…';
  } else if (state.includes('disconnected')) {
    connectionLabel = 'Disconnected';
  }

  const qualityLabel = quality === 'unknown' ? 'Checking network' : `Network: ${quality[0].toUpperCase()}${quality.slice(1)}`;
  const attention = state.includes('reconnecting') || state.includes('disconnected') || quality === 'poor' || quality === 'lost';

  return <div className={`kl-call-network-status${attention ? ' is-warning' : ''}`} data-connection={state} data-quality={quality} role="status" aria-live="polite">
    <span className="kl-call-network-connection">{connectionLabel}</span>
    <span className="kl-call-network-quality">{qualityLabel}</span>
  </div>;
}

export function ChatCallControls({ matchId, userId, otherName, blocked }: Props) {
  const [call, setCall] = useState<CallSession | null>(null);
  const [token, setToken] = useState('');
  const [serverUrl, setServerUrl] = useState('');
  const [notice, setNotice] = useState('');
  const [working, setWorking] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const tokenRequest = useRef('');
  const callRoomRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const loadCall = useCallback(async (callId: string) => {
    if (!supabase) return;
    const { data } = await supabase.from('call_sessions').select('id,match_id,caller_id,receiver_id,call_type,status,created_at').eq('id', callId).maybeSingle();
    if (data) setCall(data as CallSession);
  }, []);

  useEffect(() => {
    setCall(null); setToken(''); setServerUrl(''); setNotice(''); tokenRequest.current = '';
  }, [matchId]);

  useEffect(() => {
    if (!supabase || !matchId || !userId) return;
    // The receiver may be navigated here after accepting a call, so load the
    // already-accepted session as well as listening for future Realtime events.
    void supabase.from('call_sessions')
      .select('id,match_id,caller_id,receiver_id,call_type,status,created_at')
      .eq('match_id', matchId).eq('status', 'accepted')
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => { if (data) void loadCall(data.id); });

    const channel = supabase.channel(`calls-${matchId}-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'call_sessions', filter: `match_id=eq.${matchId}` }, (payload) => {
        const row = (payload.new && Object.keys(payload.new).length ? payload.new : payload.old) as Partial<CallSession>;
        if (row.id) void loadCall(row.id);
      }).subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [matchId, userId, loadCall]);

  useEffect(() => {
    if (!call || call.status !== 'accepted' || ![call.caller_id, call.receiver_id].includes(userId) || token || tokenRequest.current === call.id || !supabase) return;
    tokenRequest.current = call.id;
    let alive = true;
    setWorking(true);
    void supabase.functions.invoke('livekit-token', { body: { callId: call.id } }).then(({ data, error }) => {
      if (!alive) return;
      if (error || !data?.token || !data?.serverUrl) {
        setNotice(error?.message || data?.error || 'Could not connect to the call. Check LiveKit configuration.');
        tokenRequest.current = '';
      } else {
        setToken(data.token);
        setServerUrl(data.serverUrl);
        setNotice('');
      }
    }).finally(() => { if (alive) setWorking(false); });
    return () => { alive = false; };
  }, [call, token, userId]);

  useEffect(() => {
    if (!token) { setSeconds(0); return; }
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [token]);

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(document.fullscreenElement === callRoomRef.current);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const roomElement = callRoomRef.current;
    if (!roomElement) return;
    try {
      if (document.fullscreenElement === roomElement) {
        await document.exitFullscreen();
      } else {
        if (document.fullscreenElement) await document.exitFullscreen();
        await roomElement.requestFullscreen();
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Fullscreen mode is unavailable in this browser.';
      setNotice(`Could not enter fullscreen: ${message}`);
    }
  }, []);

  async function startCall(type: CallType) {
    if (!supabase || blocked || working) return;
    setWorking(true); setNotice(''); setToken(''); tokenRequest.current = '';
    const { data, error } = await supabase.rpc('start_match_call', { p_match_id: matchId, p_call_type: type });
    if (error) setNotice(error.message);
    else if (data) await loadCall(data as string);
    setWorking(false);
  }

  async function respond(action: 'accept' | 'reject' | 'cancel') {
    if (!supabase || !call) return;
    setWorking(true);
    const { error } = await supabase.rpc('respond_to_match_call', { p_call_id: call.id, p_action: action });
    if (error) setNotice(error.message);
    else await loadCall(call.id);
    setWorking(false);
  }

  async function endCall() {
    if (!supabase || !call) return;
    setToken(''); setServerUrl(''); tokenRequest.current = '';
    const { error } = await supabase.rpc('finish_match_call', { p_call_id: call.id });
    if (error) setNotice(error.message);
    await loadCall(call.id);
  }

  const outgoing = call?.status === 'ringing' && call.caller_id === userId;
  const active = call?.status === 'accepted' && [call.caller_id, call.receiver_id].includes(userId);
  const ended = call && ['rejected', 'missed', 'cancelled', 'completed'].includes(call.status);
  const elapsed = `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;

  return <div className="kl-call-controls">
    <div className="kl-call-buttons">
      <button type="button" className="button button-small button-outline" disabled={blocked || working || Boolean(call && !ended)} onClick={() => void startCall('audio')} aria-label="Start audio call"><Phone size={16}/> Audio call</button>
      <button type="button" className="button button-small button-outline" disabled={blocked || working || Boolean(call && !ended)} onClick={() => void startCall('video')} aria-label="Start video call"><Video size={16}/> Video call</button>
    </div>
    {notice && <p className="kl-call-notice" role="status">{notice}</p>}
    {outgoing && <div className="kl-call-incoming"><div><strong>Calling {otherName}…</strong><span>Waiting for them to answer</span></div><button type="button" className="button button-small danger-outline" onClick={() => void respond('cancel')}><X size={16}/> Cancel</button></div>}
    {active && token && serverUrl && <div ref={callRoomRef} className={`kl-call-room${isFullscreen ? ' is-fullscreen' : ''}`} role="dialog" aria-label={`${call.call_type} call`}>
      <div className="kl-call-room-heading"><strong>{call.call_type === 'video' ? 'Video call' : 'Audio call'}</strong><span>{elapsed}</span>{call.call_type === 'video' && <button type="button" className="kl-call-fullscreen-button" onClick={() => void toggleFullscreen()} aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'} title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}>{isFullscreen ? <Minimize2 size={18}/> : <Maximize2 size={18}/>}<span>{isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}</span></button>}<button type="button" className="button button-small danger-outline" onClick={() => void endCall()}><PhoneOff size={16}/> End call</button></div>
      <LiveKitRoom
        token={token}
        serverUrl={serverUrl}
        connect
        audio={true}
        video={call.call_type === 'video'}
        onError={(error) => setNotice(`Call media error: ${error.message}. Check microphone/camera permissions.`)}
        onMediaDeviceFailure={(_failure, kind) => setNotice(`${kind === 'audioinput' ? 'Microphone' : kind === 'videoinput' ? 'Camera' : 'Media device'} access failed. Allow browser permission and reconnect.`)}
        onDisconnected={() => { if (call) void endCall(); }}
      >
        <RoomAudioRenderer />
        <StartAudio label="Tap to enable call sound" />
        <CallNetworkStatus />
        <VideoConference />
      </LiveKitRoom>
    </div>}
    {active && !token && <p className="kl-call-notice">{working ? 'Connecting securely…' : 'Preparing call…'}</p>}
    {ended && <p className="kl-call-notice">{call.status === 'rejected' ? 'Call declined.' : call.status === 'missed' ? 'Missed call.' : call.status === 'cancelled' ? 'Call cancelled.' : 'Call ended.'}</p>}
  </div>;
}
