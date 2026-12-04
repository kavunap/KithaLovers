import { Check, CheckCheck, Forward } from 'lucide-react';
import { MessageAttachment } from './MessageAttachment';
import { VoiceMessagePlayer } from './VoiceMessagePlayer';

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

type ChatAttachment = {
  id: string;
  message_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
};

type ChatVoiceNote = {
  id: string;
  message_id: string;
  storage_path: string;
  mime_type: string;
  duration_seconds: number;
};

type Props = {
  message: ChatMessage;
  isOwn: boolean;
  userId: string;
  otherName: string;
  quotedMessage: ChatMessage | null;
  editing: boolean;
  editingText: string;
  savingEdit: boolean;
  blocked: boolean;
  busy: boolean;
  hasMedia: boolean;
  reactions: { message_id: string; user_id: string; emoji: string }[];
  attachments: ChatAttachment[];
  attachmentUrls: Record<string, string>;
  voiceNotes: ChatVoiceNote[];
  voiceUrls: Record<string, string>;
  onJumpToMessage: (id: string) => void;
  onEditingTextChange: (value: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onReply: () => void;
  onForward: () => void;
  onToggleReaction: (emoji: string) => void;
  onStartEdit: () => void;
  onDelete: () => void;
  onDownload: (path: string, filename: string) => void;
};

export function ChatMessageBubble({
  message, isOwn, userId, otherName, quotedMessage, editing, editingText, savingEdit,
  blocked, busy, hasMedia, reactions, attachments, attachmentUrls, voiceNotes,
  voiceUrls, onJumpToMessage, onEditingTextChange, onSaveEdit, onCancelEdit,
  onReply, onForward, onToggleReaction, onStartEdit, onDelete, onDownload,
}: Props) {
  const messageAttachments = attachments.filter(item => item.message_id === message.id);
  const messageVoiceNotes = voiceNotes.filter(item => item.message_id === message.id);

  return (
    <div id={`chat-message-${message.id}`} className={`message-bubble ${isOwn ? 'message-own' : 'message-theirs'}`}>
      {message.reply_to_id && (
        <button type="button" className="stage30-quote" onClick={() => onJumpToMessage(message.reply_to_id!)}>
          <strong>{quotedMessage ? (quotedMessage.sender_id === userId ? 'You' : otherName) : 'Original message'}</strong>
          <span>{quotedMessage ? (quotedMessage.deleted_at ? 'Message deleted' : quotedMessage.body.slice(0, 110)) : 'Message not loaded'}</span>
        </button>
      )}

      {editing ? (
        <div className="stage30-edit">
          <textarea maxLength={4000} value={editingText} onChange={event => onEditingTextChange(event.target.value)} aria-label="Edit message" />
          <div>
            <button type="button" disabled={savingEdit || !editingText.trim()} onClick={onSaveEdit}>Save</button>
            <button type="button" disabled={savingEdit} onClick={onCancelEdit}>Cancel</button>
          </div>
        </div>
      ) : (
        <p>{message.deleted_at ? 'This message was deleted.' : message.body}</p>
      )}

      {!message.deleted_at && messageVoiceNotes.map(note => (
        <VoiceMessagePlayer key={note.id} audioUrl={voiceUrls[note.storage_path]} durationSeconds={note.duration_seconds} />
      ))}
      {!message.deleted_at && messageAttachments.map(attachment => (
        <MessageAttachment
          key={attachment.id}
          attachment={attachment}
          previewUrl={attachmentUrls[attachment.storage_path]}
          onDownload={onDownload}
        />
      ))}
      {message.is_forwarded && !message.deleted_at && <span className="stage32-forwarded"><Forward size={12} /> Forwarded</span>}

      <div className="kl-chat-message-meta">
        <time dateTime={message.created_at}>
          {new Date(message.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
          {message.edited_at && !message.deleted_at ? ' · Edited' : ''}
        </time>
        {isOwn && !message.deleted_at && (
          <span className={`kl-chat-read-state ${message.read_at ? 'is-read' : ''}`} title={message.read_at ? 'Read' : 'Sent'} aria-label={message.read_at ? 'Read' : 'Sent'}>
            {message.read_at ? <CheckCheck size={14} /> : <Check size={14} />}
          </span>
        )}
      </div>

      {!message.deleted_at && !blocked && (
        <div className="stage27-message-actions">
          <button type="button" onClick={onReply}>Reply</button>
          <button type="button" onClick={onForward}><Forward size={13} /> Forward</button>
          {['❤️', '👍', '😂'].map(emoji => (
            <button key={emoji} type="button" disabled={busy} title={`React ${emoji}`} onClick={() => onToggleReaction(emoji)}>
              {emoji} {reactions.filter(reaction => reaction.message_id === message.id && reaction.emoji === emoji).length || ''}
            </button>
          ))}
          {isOwn && (
            <>
              {!hasMedia && <button type="button" onClick={onStartEdit}>Edit</button>}
              <button type="button" disabled={busy} onClick={onDelete}>Delete</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
