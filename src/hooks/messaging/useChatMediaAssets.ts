import { useState } from 'react';
import { supabase } from '../../lib/supabase';

export interface ChatAttachment {
  id: string;
  message_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
}

export interface ChatVoiceNote {
  id: string;
  message_id: string;
  storage_path: string;
  mime_type: string;
  duration_seconds: number;
}

/** Loads private attachment and voice-note metadata plus short-lived media URLs. */
export function useChatMediaAssets() {
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({});
  const [voiceNotes, setVoiceNotes] = useState<ChatVoiceNote[]>([]);
  const [voiceUrls, setVoiceUrls] = useState<Record<string, string>>({});

  async function refreshMediaAssets(matchId: string) {
    const client = supabase;
    if (!client || !matchId) return;

    const attachmentResult = await client
      .from('message_attachments')
      .select('id,message_id,storage_path,file_name,mime_type,file_size')
      .eq('match_id', matchId);

    if (!attachmentResult.error) {
      const rows = (attachmentResult.data ?? []) as ChatAttachment[];
      setAttachments(rows);
      const imagePaths = rows
        .filter(attachment => attachment.mime_type.startsWith('image/'))
        .map(attachment => attachment.storage_path);
      if (imagePaths.length) {
        const signedUrls = await Promise.all(imagePaths.map(async path => {
          const { data } = await client.storage
            .from('chat-attachments')
            .createSignedUrl(path, 120);
          return [path, data?.signedUrl ?? ''] as const;
        }));
        setAttachmentUrls(Object.fromEntries(signedUrls));
      } else {
        setAttachmentUrls({});
      }
    }

    const voiceResult = await client
      .from('message_voice_notes')
      .select('id,message_id,storage_path,mime_type,duration_seconds')
      .eq('match_id', matchId);

    if (!voiceResult.error) {
      const rows = (voiceResult.data ?? []) as ChatVoiceNote[];
      setVoiceNotes(rows);
      const signedUrls = await Promise.all(rows.map(async note => {
        const { data } = await client.storage
          .from('chat-voice')
          .createSignedUrl(note.storage_path, 120);
        return [note.storage_path, data?.signedUrl ?? ''] as const;
      }));
      setVoiceUrls(Object.fromEntries(signedUrls));
    } else {
      console.warn('Could not load voice notes:', voiceResult.error.message);
    }
  }

  return { attachments, attachmentUrls, voiceNotes, voiceUrls, refreshMediaAssets };
}
