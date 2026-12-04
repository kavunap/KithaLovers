import { useState } from 'react';
import { supabase } from '../../lib/supabase';

export interface MessageReaction {
  message_id: string;
  user_id: string;
  emoji: string;
}

interface UseMessageReactionsOptions {
  currentMatchId: string;
  userId: string;
  blocked: boolean;
  setBusyMessage: (messageId: string) => void;
  setNotice: (message: string) => void;
}

/** Loads and toggles emoji reactions for the active conversation. */
export function useMessageReactions({
  currentMatchId,
  userId,
  blocked,
  setBusyMessage,
  setNotice,
}: UseMessageReactionsOptions) {
  const [reactions, setReactions] = useState<MessageReaction[]>([]);

  async function loadReactions(matchId: string) {
    if (!supabase || !matchId) return;
    const { data, error } = await supabase
      .from('message_reactions')
      .select('message_id,user_id,emoji')
      .eq('match_id', matchId);
    if (!error) setReactions(data ?? []);
  }

  async function toggleReaction(messageId: string, emoji: string) {
    if (!supabase || blocked || !currentMatchId || !userId) return;
    setBusyMessage(messageId);
    const existing = reactions.some(
      reaction => reaction.message_id === messageId
        && reaction.user_id === userId
        && reaction.emoji === emoji,
    );
    const request = existing
      ? supabase.from('message_reactions').delete()
          .eq('message_id', messageId).eq('user_id', userId).eq('emoji', emoji)
      : supabase.from('message_reactions').insert({
          match_id: currentMatchId,
          message_id: messageId,
          user_id: userId,
          emoji,
        });
    const { error } = await request;
    setBusyMessage('');
    if (error) {
      setNotice(`Reaction failed: ${error.message}`);
      return;
    }
    await loadReactions(currentMatchId);
  }

  return { reactions, loadReactions, toggleReaction };
}
