import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

interface UseChatTypingIndicatorOptions {
  currentMatchId: string;
  userId: string;
  blocked: boolean;
  draft: string;
}

/** Keeps the current user's typing lease alive and exposes the peer's typing state. */
export function useChatTypingIndicator({
  currentMatchId,
  userId,
  blocked,
  draft,
}: UseChatTypingIndicatorOptions) {
  const [peerTyping, setPeerTyping] = useState(false);

  useEffect(() => {
    if (!supabase || !userId || !currentMatchId || blocked) {
      setPeerTyping(false);
      return;
    }

    let active = true;
    const updateTyping = async (typing: boolean) => {
      const { error } = await supabase!.rpc('set_match_typing', {
        p_match_id: currentMatchId,
        p_typing: typing,
      });
      if (error && active) console.error('Typing indicator update failed:', error.message);
    };

    if (!draft.trim()) {
      void updateTyping(false);
      return () => {
        active = false;
      };
    }

    void updateTyping(true);
    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') void updateTyping(true);
    }, 2000);

    return () => {
      active = false;
      window.clearInterval(heartbeat);
    };
  }, [Boolean(draft.trim()), currentMatchId, userId, blocked]);

  return { peerTyping, setPeerTyping };
}
