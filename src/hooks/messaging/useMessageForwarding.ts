import { useState } from 'react';
import { supabase } from '../../lib/supabase';

type ChatMessage = {
  id: string;
  body: string;
  deleted_at?: string | null;
};
type MessageAttachment = {
  message_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
};
type VoiceNote = {
  message_id: string;
  storage_path: string;
  mime_type: string;
  duration_seconds: number;
};
type ForwardMatch = { id: string; name: string };

type UseMessageForwardingOptions = {
  currentMatchId: string;
  userId: string;
  blocked: boolean;
  messages: ChatMessage[];
  attachments: MessageAttachment[];
  voiceNotes: VoiceNote[];
  setNotice: (notice: string) => void;
};

/** Owns match discovery and secure copying of message media when forwarding. */
export function useMessageForwarding({
  currentMatchId,
  userId,
  blocked,
  messages,
  attachments,
  voiceNotes,
  setNotice,
}: UseMessageForwardingOptions) {
  const [forwardMessageId, setForwardMessageId] = useState<string | null>(null);
  const [forwardMatches, setForwardMatches] = useState<ForwardMatch[]>([]);
  const [forwardTarget, setForwardTarget] = useState('');
  const [forwardBusy, setForwardBusy] = useState(false);
  const [forwardLoading, setForwardLoading] = useState(false);

  async function openForward(messageId: string) {
    if (!supabase || blocked || !userId) return;
    setForwardMessageId(messageId);
    setForwardTarget('');
    setForwardMatches([]);
    setForwardLoading(true);
    setNotice('');

    const { data, error } = await supabase
      .from('matches')
      .select('id,user_one,user_two')
      .or(`user_one.eq.${userId},user_two.eq.${userId}`);
    if (error) {
      setNotice(`Could not load matches: ${error.message}`);
      setForwardLoading(false);
      return;
    }

    const candidates = (data ?? []).filter(match => match.id !== currentMatchId);
    const peerIds = candidates.map(match => match.user_one === userId ? match.user_two : match.user_one);
    const [profiles, blocks] = await Promise.all([
      peerIds.length
        ? supabase.from('profiles').select('id,display_name').in('id', peerIds)
        : Promise.resolve({ data: [], error: null }),
      supabase.from('blocks').select('blocker_id,blocked_id').or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`),
    ]);
    const blockedPeers = new Set((blocks.data ?? []).map(block =>
      block.blocker_id === userId ? block.blocked_id : block.blocker_id,
    ));
    setForwardMatches(candidates
      .filter(match => !blockedPeers.has(match.user_one === userId ? match.user_two : match.user_one))
      .map(match => ({
        id: match.id,
        name: profiles.data?.find(profile => profile.id === (match.user_one === userId ? match.user_two : match.user_one))?.display_name || 'Member',
      })));
    setForwardLoading(false);
  }

  async function forwardSelectedMessage() {
    if (!supabase || !forwardMessageId || !forwardTarget || forwardBusy || blocked || !userId) return;
    const original = messages.find(message => message.id === forwardMessageId);
    if (!original || original.deleted_at || !forwardMatches.some(match => match.id === forwardTarget)) {
      setNotice('This message cannot be forwarded.');
      return;
    }
    const attachment = attachments.find(item => item.message_id === original.id);
    const voice = voiceNotes.find(item => item.message_id === original.id);
    if ((original.body.startsWith('Attachment:') && !attachment) || (original.body === 'Voice message' && !voice)) {
      setNotice('Media is still loading or unavailable. Please wait and try again.');
      return;
    }

    setForwardBusy(true);
    setNotice('');
    let createdId = '';
    let copiedPath = '';
    let copiedBucket = '';
    try {
      let fileBlob: Blob | null = null;
      if (attachment || voice) {
        const media = attachment || voice!;
        copiedBucket = attachment ? 'chat-attachments' : 'chat-voice';
        const { data, error } = await supabase.storage.from(copiedBucket).download(media.storage_path);
        if (error || !data) throw new Error(error?.message || 'Cannot read source media');
        fileBlob = data;
        if (fileBlob.size > 10485760) throw new Error('Attachment exceeds the size limit');
      }

      const body = original.body.length > 4000 ? original.body.slice(0, 4000) : original.body;
      const { data: created, error: createError } = await supabase
        .from('messages')
        .insert({ match_id: forwardTarget, sender_id: userId, body, is_forwarded: true })
        .select('id')
        .single();
      if (createError || !created) throw new Error(createError?.message || 'Could not forward message');
      createdId = created.id;

      if (fileBlob && (attachment || voice)) {
        const media = attachment || voice!;
        const ext = attachment
          ? (attachment.file_name.split('.').pop()?.replace(/[^a-z0-9]/gi, '').slice(0, 8) || 'file')
          : (voice!.mime_type === 'audio/mp4' ? 'm4a' : 'webm');
        copiedPath = `${forwardTarget}/${userId}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await supabase.storage.from(copiedBucket).upload(copiedPath, fileBlob, {
          contentType: media.mime_type,
          upsert: false,
        });
        if (uploadError) throw new Error(uploadError.message);

        if (attachment) {
          const { error: metadataError } = await supabase.from('message_attachments').insert({
            message_id: createdId,
            match_id: forwardTarget,
            uploader_id: userId,
            storage_path: copiedPath,
            file_name: attachment.file_name,
            mime_type: attachment.mime_type,
            file_size: fileBlob.size,
          });
          if (metadataError) throw new Error(metadataError.message);
        } else if (voice) {
          const { error: metadataError } = await supabase.from('message_voice_notes').insert({
            message_id: createdId,
            match_id: forwardTarget,
            uploader_id: userId,
            storage_path: copiedPath,
            mime_type: voice.mime_type,
            file_size: fileBlob.size,
            duration_seconds: voice.duration_seconds,
          });
          if (metadataError) throw new Error(metadataError.message);
        }
      }

      setForwardMessageId(null);
      setForwardTarget('');
      setNotice('Message forwarded to your selected match.');
      const { error: emailError } = await supabase.functions.invoke('send-notification-email', {
        body: { event_type: 'message', record_id: createdId },
      });
      if (emailError) console.warn('Forward notification not sent:', emailError.message);
    } catch (error) {
      if (copiedPath && copiedBucket) await supabase.storage.from(copiedBucket).remove([copiedPath]);
      if (createdId) await supabase.rpc('delete_my_chat_message', { p_message_id: createdId });
      setNotice(`Forwarding failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setForwardBusy(false);
    }
  }

  return {
    forwardMessageId,
    setForwardMessageId,
    forwardMatches,
    forwardTarget,
    setForwardTarget,
    forwardBusy,
    forwardLoading,
    openForward,
    forwardSelectedMessage,
  };
}
