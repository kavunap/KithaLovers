import type { Dispatch, SetStateAction, FormEvent } from 'react';
import { supabase } from '../../lib/supabase';
import type { ChatActionMessage } from './useChatMessageActions';

interface UseChatConversationActionsOptions {
  currentMatchId: string;
  userId: string;
  otherId: string;
  otherName: string;
  blocked: boolean;
  messages: ChatActionMessage[];
  reportReason: string;
  reportDetails: string;
  setBlocked: (blocked: boolean) => void;
  setMessages: Dispatch<SetStateAction<ChatActionMessage[]>>;
  setClearedBefore: (cutoff: string | null) => void;
  setSearchMessages: (query: string) => void;
  setReportOpen: (open: boolean) => void;
  setReportDetails: (details: string) => void;
  setNotice: (message: string) => void;
}

/** Owns conversation-level clear-history, blocking, and reporting actions. */
export function useChatConversationActions({
  currentMatchId,
  userId,
  otherId,
  otherName,
  blocked,
  messages,
  reportReason,
  reportDetails,
  setBlocked,
  setMessages,
  setClearedBefore,
  setSearchMessages,
  setReportOpen,
  setReportDetails,
  setNotice,
}: UseChatConversationActionsOptions) {
  async function clearChatForMe() {
    if (!supabase || !userId || !currentMatchId || blocked || !messages.length) return;
    const confirmed = window.confirm(`Clear this conversation from your view? ${otherName} will keep their messages, and new messages will still appear here.`);
    if (!confirmed) return;
    const cutoff = messages[messages.length - 1]?.created_at ?? new Date().toISOString();
    const updatedAt = new Date().toISOString();
    const { data: existingSetting, error: updateError } = await supabase.from('match_conversation_settings')
      .update({ cleared_before: cutoff, updated_at: updatedAt })
      .eq('user_id', userId)
      .eq('match_id', currentMatchId)
      .select('match_id');
    if (updateError) {
      setNotice(`Could not clear this chat: ${updateError.message}. Apply supabase/stage54_part24_clear_chat.sql and try again.`);
      return;
    }
    if (!existingSetting?.length) {
      const { error: insertError } = await supabase.from('match_conversation_settings').insert({
        user_id: userId, match_id: currentMatchId, cleared_before: cutoff, updated_at: updatedAt
      });
      if (insertError) {
        setNotice(`Could not clear this chat: ${insertError.message}. Apply supabase/stage54_part24_clear_chat.sql and try again.`);
        return;
      }
    }
    setClearedBefore(cutoff);
    setMessages([]);
    setSearchMessages('');
    setNotice('Chat cleared from your view. The other participant keeps their message history.');
  }

  async function blockMember() {
    if (!supabase || !userId || !otherId || !window.confirm(`Block ${otherName}? You will no longer be able to message each other.`)) return;
    const { error } = await supabase.from('blocks').insert({ blocker_id: userId, blocked_id: otherId });
    if (error && error.code !== '23505') {
      setNotice(`Could not block member: ${error.message}`);
      return;
    }
    setBlocked(true);
    setNotice(`${otherName} has been blocked. Messaging is disabled.`);
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !userId || !otherId) return;
    const { error } = await supabase.from('reports').insert({
      reporter_id: userId,
      reported_id: otherId,
      reason: reportReason,
      details: reportDetails.trim(),
    });
    if (error) {
      setNotice(`Could not submit report: ${error.message}`);
      return;
    }
    setReportOpen(false);
    setReportDetails('');
    setNotice('Thank you. Your report has been submitted for review.');
  }

  return { clearChatForMe, blockMember, submitReport };
}
