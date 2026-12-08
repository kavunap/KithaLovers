import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { supabase } from '../../lib/supabase';

export type ChatMessage = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
  read_at?: string | null;
  deleted_at?: string | null;
  edited_at?: string | null;
  reply_to_id?: string | null;
  is_forwarded?: boolean;
};

interface UseChatMessageSendingOptions {
  currentMatchId: string;
  userId: string;
  draft: string;
  replyToId: string | null;
  blocked: boolean;
  setDraft: Dispatch<SetStateAction<string>>;
  setReplyToId: Dispatch<SetStateAction<string | null>>;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  setNotice: Dispatch<SetStateAction<string>>;
}

/** Owns the message-send lifecycle for a single conversation. */
export function useChatMessageSending({
  currentMatchId,
  userId,
  draft,
  replyToId,
  blocked,
  setDraft,
  setReplyToId,
  setMessages,
  setNotice,
}: UseChatMessageSendingOptions) {
  const [sending, setSending] = useState(false);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!supabase || !body || sending || blocked) return;

    setSending(true);
    setNotice('');
    const { data, error } = await supabase
      .from('messages')
      .insert({
        match_id: currentMatchId,
        sender_id: userId,
        body,
        reply_to_id: replyToId,
      })
      .select('id,sender_id,body,created_at,read_at,deleted_at,edited_at,reply_to_id,is_forwarded')
      .single();
    setSending(false);

    if (error) {
      setNotice(`Message not sent: ${error.message}. Check that the Stage 3 SQL migration has been applied.`);
      return;
    }

    setMessages(current => [...current, data as ChatMessage]);
    setDraft('');
    setReplyToId(null);
    void supabase.rpc('set_match_typing', { p_match_id: currentMatchId, p_typing: false });

    const { error: emailError } = await supabase.functions.invoke('send-notification-email', {
      body: { event_type: 'message', record_id: data.id },
    });
    if (emailError) console.warn('Message email could not be queued:', emailError.message);
  }

  return { sending, sendMessage };
}
