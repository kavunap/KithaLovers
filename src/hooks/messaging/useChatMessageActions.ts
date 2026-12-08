import { useState, type Dispatch, type SetStateAction } from 'react';
import { supabase } from '../../lib/supabase';

export interface ChatActionMessage {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
  read_at?: string | null;
  deleted_at?: string | null;
  edited_at?: string | null;
  reply_to_id?: string | null;
  is_forwarded?: boolean;
}

interface UseChatMessageActionsOptions {
  currentMatchId: string;
  userId: string;
  blocked: boolean;
  setMessages: Dispatch<SetStateAction<ChatActionMessage[]>>;
  setNotice: (message: string) => void;
  setBusyMessage: (messageId: string) => void;
  setEditingId: (messageId: string | null) => void;
  setEditingText: (text: string) => void;
  refreshExtras: (matchId: string, userId: string) => Promise<void>;
}

/** Owns message-level edit, delete and in-conversation navigation actions. */
export function useChatMessageActions({
  currentMatchId,
  userId,
  blocked,
  setMessages,
  setNotice,
  setBusyMessage,
  setEditingId,
  setEditingText,
  refreshExtras,
}: UseChatMessageActionsOptions) {
  const [savingEdit, setSavingEdit] = useState(false);

  async function deleteMyMessage(messageId: string) {
    if (!supabase || blocked || !window.confirm('Delete this message for everyone?')) return;
    setBusyMessage(messageId);
    const { error } = await supabase.rpc('delete_my_chat_message', { p_message_id: messageId });
    setBusyMessage('');
    if (error) {
      setNotice(`Could not delete message: ${error.message}`);
      return;
    }
    setMessages(items => items.map(message => message.id === messageId
      ? { ...message, body: 'Message deleted', deleted_at: new Date().toISOString() }
      : message));
    void refreshExtras(currentMatchId, userId);
  }

  async function saveMessageEdit(editingId: string | null, editingText: string) {
    if (!supabase || !editingId || !userId || blocked || savingEdit) return;
    const newBody = editingText.trim();
    if (!newBody || newBody.length > 4000) {
      setNotice('Enter a message between 1 and 4000 characters.');
      return;
    }
    setSavingEdit(true);
    setNotice('');
    const { error } = await supabase.rpc('edit_my_chat_message', {
      p_message_id: editingId,
      p_new_body: newBody,
    });
    setSavingEdit(false);
    if (error) {
      setNotice(`Could not edit message: ${error.message}`);
      return;
    }
    setMessages(items => items.map(message => message.id === editingId
      ? { ...message, body: newBody, edited_at: new Date().toISOString() }
      : message));
    setEditingId(null);
    setEditingText('');
  }

  function jumpToMessage(messageId: string) {
    const element = document.getElementById(`chat-message-${messageId}`);
    if (!element) {
      setNotice('The original message is outside the most recent 300 messages.');
      return;
    }
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    element.classList.add('stage30-highlight');
    window.setTimeout(() => element.classList.remove('stage30-highlight'), 1600);
  }

  return { savingEdit, deleteMyMessage, saveMessageEdit, jumpToMessage };
}
