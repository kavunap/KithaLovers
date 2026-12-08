import { useCallback } from 'react';
import { supabase } from '../../lib/supabase';

interface UseChatExtrasRefreshOptions {
  loadReactions: (matchId: string) => Promise<void>;
  setPeerTyping: (typing: boolean) => void;
  refreshMediaAssets: (matchId: string) => Promise<void>;
}

/** Refreshes the non-message data associated with an active conversation. */
export function useChatExtrasRefresh({
  loadReactions,
  setPeerTyping,
  refreshMediaAssets,
}: UseChatExtrasRefreshOptions) {
  return useCallback(async (matchId: string, userId: string) => {
    const client = supabase;
    if (!client || !matchId || !userId) return;

    const [typingResult] = await Promise.all([
      client.rpc('get_match_typing', { p_match_id: matchId }),
    ]);

    void loadReactions(matchId);
    if (!typingResult.error) setPeerTyping(Boolean(typingResult.data));
    await refreshMediaAssets(matchId);
  }, [loadReactions, setPeerTyping, refreshMediaAssets]);
}
