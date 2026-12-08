import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import type { ChatMessage } from './useChatMessageSending';

type UseChatConversationLifecycleOptions = {
  currentMatchId: string;
  userId: string;
  blocked: boolean;
  clearedBefore: string | null;
  navigate: NavigateFunction;
  setUserId: Dispatch<SetStateAction<string>>;
  setOtherId: Dispatch<SetStateAction<string>>;
  setOtherName: Dispatch<SetStateAction<string>>;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  setNotice: Dispatch<SetStateAction<string>>;
  setBlocked: Dispatch<SetStateAction<boolean>>;
  setClearedBefore: Dispatch<SetStateAction<string | null>>;
  refreshExtras: (matchId: string, me: string) => Promise<void>;
};

export function useChatConversationLifecycle({
  currentMatchId, userId, blocked, clearedBefore, navigate, setUserId, setOtherId, setOtherName,
  setMessages, setNotice, setBlocked, setClearedBefore, refreshExtras,
}: UseChatConversationLifecycleOptions) {
  const [loading, setLoading] = useState(true);

  async function load(uid?: string) {
    if (!supabase) { setNotice('Supabase is not configured.'); setLoading(false); return; }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { navigate('/login'); return; }
    const me = uid ?? user.id; setUserId(me);
    const { data: match, error: matchError } = await supabase.from('matches').select('id,user_one,user_two').eq('id', currentMatchId).maybeSingle();
    if (matchError || !match || (match.user_one !== me && match.user_two !== me)) {
      setNotice('This conversation is unavailable. You can only message someone you have matched with.'); setLoading(false); return;
    }
    const peer = match.user_one === me ? match.user_two : match.user_one; setOtherId(peer);
    const [profileRes, blockRes, messageRes, settingsRes] = await Promise.all([
      supabase.from('profiles').select('display_name').eq('id', peer).maybeSingle(),
      supabase.from('blocks').select('blocker_id,blocked_id').or(`and(blocker_id.eq.${me},blocked_id.eq.${peer}),and(blocker_id.eq.${peer},blocked_id.eq.${me})`),
      supabase.from('messages').select('id,sender_id,body,created_at,read_at,deleted_at,edited_at,reply_to_id,is_forwarded').eq('match_id', currentMatchId).order('created_at', {ascending:false}).limit(300),
      supabase.from('match_conversation_settings').select('cleared_before').eq('user_id', me).eq('match_id', currentMatchId).maybeSingle()
    ]);
    setOtherName(profileRes.data?.display_name || 'Your match');
    const isBlocked = Boolean(blockRes.data?.length); setBlocked(isBlocked);
    if (messageRes.error) setNotice(`Could not load messages: ${messageRes.error.message}`);
    else {
      const cutoff = settingsRes.error ? null : settingsRes.data?.cleared_before ?? null;
      setClearedBefore(cutoff);
      if (settingsRes.error) setNotice(`Messages loaded, but personal chat history settings are unavailable: ${settingsRes.error.message}. Apply the Stage 54 Part 24 SQL migration to enable Clear chat.`);
      const visibleRows = [...(messageRes.data ?? [])].reverse().filter(message => !cutoff || message.created_at > cutoff);
      setMessages(visibleRows);
      void refreshExtras(currentMatchId, me);
      const unreadIds = visibleRows.filter((message: any) => message.sender_id !== me && !message.read_at).map((message: any) => message.id);
      if (unreadIds.length) {
        const { error: readError } = await supabase.from('messages').update({ read_at: new Date().toISOString() }).in('id', unreadIds);
        if (readError) setNotice(`Messages loaded, but read status could not be updated: ${readError.message}. Apply the Stage 6 SQL migration.`);
      }
    }
    setLoading(false);
  }

  useEffect(() => { void load(); }, [currentMatchId]);
  useEffect(() => {
    if (!supabase || !currentMatchId || !userId || blocked) return;
    let alive = true;
    const poll = async () => {
      const [result, settings] = await Promise.all([
        supabase!.from('messages').select('id,sender_id,body,created_at,read_at,deleted_at,edited_at,reply_to_id,is_forwarded').eq('match_id', currentMatchId).order('created_at', {ascending:false}).limit(300),
        supabase!.from('match_conversation_settings').select('cleared_before').eq('user_id', userId).eq('match_id', currentMatchId).maybeSingle()
      ]);
      if (!alive || result.error) return;
      const cutoff = settings.error ? clearedBefore : settings.data?.cleared_before ?? null;
      if (!settings.error) setClearedBefore(cutoff);
      const visibleRows = [...(result.data ?? [])].reverse().filter(m => !cutoff || m.created_at > cutoff);
      setMessages(visibleRows);
      const ids = visibleRows.filter(m => m.sender_id !== userId && !m.read_at).map(m => m.id);
      if (ids.length) await supabase!.from('messages').update({read_at:new Date().toISOString()}).in('id',ids);
      void refreshExtras(currentMatchId, userId);
    };
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void poll(); }, 3500);
    return () => { alive = false; window.clearInterval(timer); };
  }, [currentMatchId, userId, blocked, clearedBefore]);

  return { loading, load };
}
