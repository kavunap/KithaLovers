import { MessageCircle } from 'lucide-react';
import { ChatMessageBubble, type ChatMessage } from './ChatMessageBubble';

export type ChatListAttachment = {
  id: string;
  message_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
};

export type ChatListVoiceNote = {
  id: string;
  message_id: string;
  storage_path: string;
  mime_type: string;
  duration_seconds: number;
};

type Props = {
  messages: ChatMessage[];
  allMessages: ChatMessage[];
  loading: boolean;
  searchTerm: string;
  userId: string;
  otherName: string;
  editingId: string | null;
  editingText: string;
  savingEdit: boolean;
  blocked: boolean;
  busyMessage: string;
  reactions: { message_id: string; user_id: string; emoji: string }[];
  attachments: ChatListAttachment[];
  attachmentUrls: Record<string, string>;
  voiceNotes: ChatListVoiceNote[];
  voiceUrls: Record<string, string>;
  onJumpToMessage: (id: string) => void;
  onEditingTextChange: (value: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onReply: (messageId: string) => void;
  onForward: (messageId: string) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onStartEdit: (message: ChatMessage) => void;
  onDelete: (messageId: string) => void;
  onDownload: (path: string, filename: string) => void;
};

function dateLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
  if (sameDay(date, today)) return 'Today';
  if (sameDay(date, yesterday)) return 'Yesterday';
  return date.toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric',
  });
}

export function ChatMessageList({
  messages, allMessages, loading, searchTerm, userId, otherName, editingId,
  editingText, savingEdit, blocked, busyMessage, reactions, attachments,
  attachmentUrls, voiceNotes, voiceUrls, onJumpToMessage, onEditingTextChange,
  onSaveEdit, onCancelEdit, onReply, onForward, onToggleReaction, onStartEdit,
  onDelete, onDownload,
}: Props) {
  if (loading) return <div className="message-list kl-chat-message-list" aria-live="polite"><p className="empty-copy">Loading conversation…</p></div>;

  if (!messages.length) {
    return <div className="message-list kl-chat-message-list" aria-live="polite">
      <div className="empty-state chat-empty">
        <MessageCircle size={30}/>
        <h2>{searchTerm.trim() ? 'No messages found' : 'Start with a hello'}</h2>
        <p>{searchTerm.trim() ? 'Try a different search term.' : 'You’re matched! Send a friendly message and see where the conversation goes.'}</p>
      </div>
    </div>;
  }

  return <div className="message-list kl-chat-message-list" aria-live="polite">
    {messages.map((message, index) => {
      const previous = messages[index - 1];
      const newDay = !previous || new Date(previous.created_at).toDateString() !== new Date(message.created_at).toDateString();
      const grouped = Boolean(previous && previous.sender_id === message.sender_id && !newDay);
      const quoted = message.reply_to_id ? allMessages.find(item => item.id === message.reply_to_id) ?? null : null;
      const hasMedia = attachments.some(item => item.message_id === message.id)
        || voiceNotes.some(item => item.message_id === message.id);

      return <div className={`kl-chat-message-row ${message.sender_id === userId ? 'own' : 'theirs'} ${grouped ? 'grouped' : ''}`} key={message.id}>
        {newDay && <div className="kl-chat-date-divider"><span>{dateLabel(message.created_at)}</span></div>}
        <ChatMessageBubble
          message={message}
          isOwn={message.sender_id === userId}
          userId={userId}
          otherName={otherName}
          quotedMessage={quoted}
          editing={editingId === message.id}
          editingText={editingText}
          savingEdit={savingEdit}
          blocked={blocked}
          busy={busyMessage === message.id}
          hasMedia={hasMedia}
          reactions={reactions}
          attachments={attachments}
          attachmentUrls={attachmentUrls}
          voiceNotes={voiceNotes}
          voiceUrls={voiceUrls}
          onJumpToMessage={onJumpToMessage}
          onEditingTextChange={onEditingTextChange}
          onSaveEdit={onSaveEdit}
          onCancelEdit={onCancelEdit}
          onReply={() => onReply(message.id)}
          onForward={() => onForward(message.id)}
          onToggleReaction={emoji => onToggleReaction(message.id, emoji)}
          onStartEdit={() => onStartEdit(message)}
          onDelete={() => onDelete(message.id)}
          onDownload={onDownload}
        />
      </div>;
    })}
  </div>;
}
