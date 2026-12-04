import { useState, type Dispatch, type SetStateAction } from 'react';
import { supabase } from '../../lib/supabase';

type ChatMessage = {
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

type UseChatAttachmentsOptions = {
  currentMatchId: string;
  userId: string;
  blocked: boolean;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  setNotice: (message: string) => void;
  refreshExtras: (matchId: string, userId: string) => Promise<void>;
};

export function useChatAttachments({
  currentMatchId,
  userId,
  blocked,
  setMessages,
  setNotice,
  refreshExtras,
}: UseChatAttachmentsOptions) {
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);

  async function sendAttachment(file: File | undefined) {
    const client = supabase;
    if (!client || !file || !userId || !currentMatchId || blocked || uploading) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'];
    if (!allowed.includes(file.type)) {
      setNotice('Only JPG, PNG, WebP, PDF and TXT files are allowed.');
      return;
    }
    if (file.size > 10 * 1024 * 1024 || file.size === 0) {
      setNotice('Choose a nonempty file no larger than 10 MB.');
      return;
    }

    setUploading(true);
    setUploadPercent(5);
    setNotice('');
    let messageId = '';
    let path = '';
    try {
      const { data: msg, error: msgError } = await client.from('messages')
        .insert({ match_id: currentMatchId, sender_id: userId, body: `Attachment: ${file.name}` })
        .select('id,sender_id,body,created_at,read_at,deleted_at,edited_at,reply_to_id,is_forwarded')
        .single();
      if (msgError || !msg) throw new Error(msgError?.message || 'Could not create message');
      messageId = msg.id;
      setUploadPercent(20);
      const ext = file.name.split('.').pop()?.toLowerCase() || 'file';
      path = `${currentMatchId}/${userId}/${crypto.randomUUID()}.${ext}`;
      const { error: storageError } = await client.storage.from('chat-attachments')
        .upload(path, file, { contentType: file.type, upsert: false });
      if (storageError) throw new Error(storageError.message);
      setUploadPercent(85);
      const { error: recordError } = await client.from('message_attachments').insert({
        message_id: messageId,
        match_id: currentMatchId,
        uploader_id: userId,
        storage_path: path,
        file_name: file.name,
        mime_type: file.type,
        file_size: file.size,
      });
      if (recordError) throw new Error(recordError.message);
      setUploadPercent(100);
      setMessages(items => [...items, msg as ChatMessage]);
      await refreshExtras(currentMatchId, userId);
    } catch (error) {
      if (path) await client.storage.from('chat-attachments').remove([path]);
      if (messageId) await client.rpc('delete_my_chat_message', { p_message_id: messageId });
      setNotice(`Attachment failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setUploading(false);
      setUploadPercent(0);
    }
  }

  async function downloadAttachment(path: string, filename: string) {
    const client = supabase;
    if (!client) return;
    const { data, error } = await client.storage.from('chat-attachments')
      .createSignedUrl(path, 60, { download: filename });
    if (error || !data?.signedUrl) {
      setNotice(`Download failed: ${error?.message || 'Access denied'}`);
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  return { uploading, uploadPercent, sendAttachment, downloadAttachment };
}
