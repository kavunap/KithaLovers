import { Ban, Flag, Trash2 } from 'lucide-react';

type Props = {
  blocked: boolean;
  hasMessages: boolean;
  reportOpen: boolean;
  onClearChat: () => void;
  onToggleReport: () => void;
  onBlock: () => void;
};

export function ChatSafetyActions({
  blocked,
  hasMessages,
  reportOpen,
  onClearChat,
  onToggleReport,
  onBlock,
}: Props) {
  return (
    <div className="chat-safety-actions">
      {!blocked && hasMessages && (
        <button
          type="button"
          className="button button-small button-outline chat-clear-button"
          onClick={onClearChat}
          title="Clear messages from your view"
        >
          <Trash2 size={15} /> Clear chat
        </button>
      )}
      <button type="button" className="button button-small button-outline" onClick={onToggleReport} aria-expanded={reportOpen}>
        <Flag size={15} /> Report
      </button>
      <button type="button" className="button button-small button-outline danger-outline" onClick={onBlock} disabled={blocked}>
        <Ban size={15} /> {blocked ? 'Blocked' : 'Block'}
      </button>
    </div>
  );
}
