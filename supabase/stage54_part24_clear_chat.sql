-- KithaLovers Stage 54 Part 24: per-member Clear chat support.
-- This hides older messages only for the member who clears the conversation.
-- It does not delete messages or change what the other participant can see.

ALTER TABLE public.match_conversation_settings
  ADD COLUMN IF NOT EXISTS cleared_before timestamptz;

GRANT UPDATE (cleared_before) ON public.match_conversation_settings TO authenticated;

-- Keep unread counts and latest-message timestamps consistent with each member's
-- personal Clear chat cutoff while preserving the existing function contract.
CREATE OR REPLACE FUNCTION public.get_my_conversation_stats()
RETURNS TABLE(match_id uuid, unread_count bigint, last_message_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.id,
    COUNT(msg.id) FILTER (
      WHERE msg.sender_id <> auth.uid()
        AND msg.read_at IS NULL
        AND msg.deleted_at IS NULL
    )::bigint,
    MAX(msg.created_at)
  FROM public.matches m
  LEFT JOIN public.match_conversation_settings settings
    ON settings.user_id = auth.uid() AND settings.match_id = m.id
  LEFT JOIN public.messages msg
    ON msg.match_id = m.id
    AND msg.deleted_at IS NULL
    AND (settings.cleared_before IS NULL OR msg.created_at > settings.cleared_before)
  WHERE auth.uid() IN (m.user_one, m.user_two)
    AND NOT public.is_blocked_between_users(m.user_one, m.user_two)
  GROUP BY m.id;
$$;

REVOKE ALL ON FUNCTION public.get_my_conversation_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_conversation_stats() TO authenticated;
