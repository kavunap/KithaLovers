import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Clock3, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, RefreshCw, Video } from 'lucide-react';
import { supabase } from '../lib/supabase';

type CallRow = {
  id: string;
  match_id: string;
  caller_id: string;
  receiver_id: string;
  call_type: 'audio' | 'video';
  status: 'ringing' | 'accepted' | 'rejected' | 'missed' | 'cancelled' | 'completed';
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
};

type ProfileName = { id: string; display_name: string | null };

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function formatDuration(call: CallRow) {
  if (!call.answered_at || !call.ended_at) return '';
  const seconds = Math.max(0, Math.floor((Date.parse(call.ended_at) - Date.parse(call.answered_at)) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function statusLabel(call: CallRow, outgoing: boolean) {
  if (call.status === 'missed') return outgoing ? 'No answer' : 'Missed';
  if (call.status === 'rejected') return outgoing ? 'Declined' : 'You declined';
  if (call.status === 'cancelled') return 'Cancelled';
  if (call.status === 'completed') return 'Completed';
  if (call.status === 'accepted') return 'In progress';
  return 'Ringing';
}

export function CallHistoryPage({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const navigate = useNavigate();
  const [userId, setUserId] = useState('');
  const [calls, setCalls] = useState<CallRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState('');

  const loadHistory = useCallback(async (quiet = false) => {
    if (!supabase) {
      setNotice('Supabase is not configured.');
      setLoading(false);
      return;
    }
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setNotice('');
    const { data: authData, error: authError } = await supabase.auth.getUser();
    const user = authData.user;
    if (authError || !user) {
      navigate('/login', { replace: true });
      return;
    }
    setUserId(user.id);
    const { data, error } = await supabase
      .from('call_sessions')
      .select('id,match_id,caller_id,receiver_id,call_type,status,created_at,answered_at,ended_at')
      .or(`caller_id.eq.${user.id},receiver_id.eq.${user.id}`)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) {
      setNotice(`Could not load call history: ${error.message}`);
      setCalls([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    const rows = (data ?? []) as CallRow[];
    setCalls(rows);
    const peerIds = [...new Set(rows.map(row => row.caller_id === user.id ? row.receiver_id : row.caller_id))];
    if (peerIds.length) {
      const { data: profiles, error: profileError } = await supabase
        .from('profiles').select('id,display_name').in('id', peerIds);
      if (!profileError) {
        const nextNames: Record<string, string> = {};
        ((profiles ?? []) as ProfileName[]).forEach(profile => {
          nextNames[profile.id] = profile.display_name?.trim() || 'KithaLovers member';
        });
        setNames(nextNames);
      }
    } else {
      setNames({});
    }
    setLoading(false);
    setRefreshing(false);
  }, [navigate]);

  useEffect(() => {
    void loadHistory();
    const timer = window.setInterval(() => void loadHistory(true), 20000);
    const onFocus = () => { if (document.visibilityState === 'visible') void loadHistory(true); };
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onFocus);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadHistory]);

  const missedCount = calls.filter(call => call.status === 'missed' && call.receiver_id === userId).length;
  const incomingCount = calls.filter(call => call.receiver_id === userId).length;
  const outgoingCount = calls.filter(call => call.caller_id === userId).length;

  return <div className="app-page">
    <HeaderComponent />
    <main className="wrap kl-call-history-page">
      <div className="kl-call-history-heading">
        <div>
          <Link to="/dashboard" className="kl-call-history-back"><ArrowLeft size={16}/> Dashboard</Link>
          <p className="eyebrow"><Phone size={15}/> CALLS</p>
          <h1>Call history</h1>
          <p>Review your incoming, outgoing and missed calls.</p>
        </div>
        <button type="button" className="button button-outline" onClick={() => void loadHistory(true)} disabled={refreshing}>
          <RefreshCw size={16} className={refreshing ? 'kl-call-history-spin' : ''}/> Refresh
        </button>
      </div>

      {!loading && <div className="kl-call-history-stats">
        <div><PhoneIncoming size={19}/><strong>{incomingCount}</strong><span>Incoming</span></div>
        <div><PhoneOutgoing size={19}/><strong>{outgoingCount}</strong><span>Outgoing</span></div>
        <div><PhoneMissed size={19}/><strong>{missedCount}</strong><span>Missed</span></div>
      </div>}

      {notice && <p className="notice" role="alert">{notice}</p>}
      {loading ? <p className="kl-call-history-empty">Loading call history…</p> : calls.length === 0 ? (
        <section className="kl-call-history-empty"><Phone size={30}/><h2>No calls yet</h2><p>Your audio and video calls will appear here.</p><Link to="/connections" className="button">Find a conversation</Link></section>
      ) : (
        <section className="kl-call-history-list" aria-label="Recent calls">
          {calls.map(call => {
            const outgoing = call.caller_id === userId;
            const peerId = outgoing ? call.receiver_id : call.caller_id;
            const duration = formatDuration(call);
            const label = statusLabel(call, outgoing);
            return <article className="kl-call-history-row" key={call.id}>
              <div className={`kl-call-history-icon ${call.status === 'missed' && !outgoing ? 'is-missed' : ''}`}>
                {call.call_type === 'video' ? <Video size={20}/> : outgoing ? <PhoneOutgoing size={20}/> : call.status === 'missed' ? <PhoneMissed size={20}/> : <PhoneIncoming size={20}/>}
              </div>
              <div className="kl-call-history-main">
                <strong>{names[peerId] || 'KithaLovers member'}</strong>
                <span>{outgoing ? 'Outgoing' : 'Incoming'} {call.call_type} call · {label}</span>
                <small>{formatDate(call.created_at)}{duration ? ` · ${duration}` : ''}</small>
              </div>
              <Link to={`/messages/${call.match_id}`} className="kl-call-history-return" aria-label={`Open conversation with ${names[peerId] || 'member'}`}>
                <Clock3 size={17}/> Chat
              </Link>
            </article>;
          })}
        </section>
      )}
    </main>
  </div>;
}
