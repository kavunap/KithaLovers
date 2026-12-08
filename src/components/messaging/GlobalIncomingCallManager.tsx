import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, PhoneCall, PhoneOff } from 'lucide-react';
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

/**
 * Handles incoming call alerts globally. Once accepted, it sends the receiver
 * to the conversation route; ChatCallControls owns the LiveKit room for BOTH
 * participants so the two users never create separate room instances.
 */
export function GlobalIncomingCallManager() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState('');
  const [call, setCall] = useState<CallSession | null>(null);
  const [callerName, setCallerName] = useState('A KithaLovers member');
  const [notice, setNotice] = useState('');
  const [working, setWorking] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const audioContext = useRef<AudioContext | null>(null);
  const ringtoneTimer = useRef<number | null>(null);
  const navigatedCallId = useRef('');

  const loadCall = useCallback(async (callId: string) => {
    const client = supabase;
    if (!client) return;
    const { data } = await client.from('call_sessions')
      .select('id,match_id,caller_id,receiver_id,call_type,status,created_at')
      .eq('id', callId).maybeSingle();
    if (!data) return;
    const next = data as CallSession;
    setCall(next);
    if (next.status === 'ringing' || next.status === 'accepted') {
      const { data: profile } = await client.from('profiles')
        .select('display_name').eq('id', next.caller_id).maybeSingle();
      setCallerName(profile?.display_name || 'A KithaLovers member');
    }
  }, []);

  const stopRingtone = useCallback(() => {
    if (ringtoneTimer.current !== null) {
      window.clearInterval(ringtoneTimer.current);
      ringtoneTimer.current = null;
    }
  }, []);

  const unlockCallAudio = useCallback(async () => {
    try {
      const AudioContextClass = window.AudioContext;
      if (!AudioContextClass) return;
      if (!audioContext.current) audioContext.current = new AudioContextClass();
      if (audioContext.current.state !== 'running') await audioContext.current.resume();
      setAudioReady(audioContext.current.state === 'running');
    } catch (error) {
      console.warn('KithaLovers could not enable call audio:', error);
      setAudioReady(false);
    }
  }, []);

  const playRingtoneBurst = useCallback(() => {
    const context = audioContext.current;
    if (!context || context.state !== 'running') return;
    const now = context.currentTime;
    [440, 520].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = now + index * 0.34;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.27);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.29);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    });
  }, []);

  useEffect(() => {
    const unlock = () => { void unlockCallAudio(); };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [unlockCallAudio]);

  useEffect(() => {
    const ringing = Boolean(call && call.receiver_id === userId && call.status === 'ringing');
    if (!ringing) { stopRingtone(); return; }
    if (audioContext.current?.state === 'running') playRingtoneBurst();
    ringtoneTimer.current = window.setInterval(playRingtoneBurst, 1800);
    return () => stopRingtone();
  }, [call?.id, call?.status, call?.receiver_id, userId, audioReady, playRingtoneBurst, stopRingtone]);

  useEffect(() => () => {
    stopRingtone();
    void audioContext.current?.close();
    audioContext.current = null;
  }, [stopRingtone]);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    const applySession = (id: string) => {
      if (!alive) return;
      setUserId(id);
      setCall(null);
      setNotice('');
      navigatedCallId.current = '';
    };
    void supabase.auth.getSession().then(({ data }) => applySession(data.session?.user.id || ''));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => applySession(session?.user.id || ''));
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!supabase || !userId) return;
    const channel = supabase.channel(`global-incoming-calls-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'call_sessions', filter: `receiver_id=eq.${userId}` }, (payload) => {
        const row = (payload.new && Object.keys(payload.new).length ? payload.new : payload.old) as Partial<CallSession>;
        if (row.id) void loadCall(row.id);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void supabase?.from('call_sessions').select('id,match_id,caller_id,receiver_id,call_type,status,created_at')
            .eq('receiver_id', userId).in('status', ['ringing', 'accepted'])
            .order('created_at', { ascending: false }).limit(1)
            .then(({ data }) => { if (data?.[0]) void loadCall(data[0].id); });
        }
      });
    return () => { void supabase?.removeChannel(channel); };
  }, [userId, loadCall]);

  useEffect(() => {
    if (!supabase || !userId) return;
    let active = true;
    const checkForCall = async () => {
      const client = supabase;
      if (!active || !client) return;
      if (call?.id && !['rejected', 'missed', 'cancelled', 'completed'].includes(call.status)) {
        const { data } = await client.from('call_sessions')
          .select('id,match_id,caller_id,receiver_id,call_type,status,created_at')
          .eq('id', call.id).maybeSingle();
        if (active && data && data.status !== call.status) await loadCall(data.id);
        return;
      }
      const { data } = await client.from('call_sessions')
        .select('id,match_id,caller_id,receiver_id,call_type,status,created_at')
        .eq('receiver_id', userId).in('status', ['ringing', 'accepted'])
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (active && data) await loadCall(data.id);
    };
    void checkForCall();
    const timer = window.setInterval(() => { void checkForCall(); }, 2000);
    const onVisible = () => { if (document.visibilityState === 'visible') void checkForCall(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [userId, call?.id, call?.status, loadCall]);

  // Navigate the receiver into the matching chat as soon as the call is accepted.
  useEffect(() => {
    if (!call || call.receiver_id !== userId || call.status !== 'accepted') return;
    if (navigatedCallId.current === call.id) return;
    navigatedCallId.current = call.id;
    navigate(`/messages/${call.match_id}`);
  }, [call, userId, navigate]);

  async function respond(action: 'accept' | 'reject') {
    if (!supabase || !call || working) return;
    stopRingtone();
    setWorking(true);
    setNotice('');
    const { error } = await supabase.rpc('respond_to_match_call', { p_call_id: call.id, p_action: action });
    if (error) setNotice(error.message);
    else await loadCall(call.id);
    setWorking(false);
  }

  if (!userId || !call || call.caller_id === userId) return null;
  const incoming = call.status === 'ringing';
  const missed = call.status === 'missed';

  return <>
    {incoming && <div className="kl-global-call-backdrop" role="presentation">
      <section className="kl-global-call-dialog" role="dialog" aria-modal="true" aria-label="Incoming call">
        <div className="kl-global-call-avatar"><PhoneCall size={30}/></div>
        <p className="kl-global-call-eyebrow">INCOMING {call.call_type.toUpperCase()} CALL</p>
        <h2>{callerName}</h2>
        <p className="kl-global-call-subtitle">is calling you</p>
        {!audioReady && <button type="button" className="kl-enable-call-sound" onClick={() => void unlockCallAudio()}><Bell size={15}/> Enable ringtone</button>}
        {notice && <p className="kl-call-notice" role="alert">{notice}</p>}
        <div className="kl-global-call-actions">
          <button type="button" className="kl-global-call-decline" disabled={working} onClick={() => void respond('reject')}><PhoneOff size={19}/> Decline</button>
          <button type="button" className="kl-global-call-accept" disabled={working} onClick={() => void respond('accept')}><PhoneCall size={19}/> {working ? 'Please wait…' : 'Accept'}</button>
        </div>
      </section>
    </div>}
    {missed && <div className="kl-global-call-status" role="status">Missed call from {callerName}</div>}
  </>;
}
