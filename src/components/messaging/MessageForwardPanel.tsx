import { Forward, X } from 'lucide-react';

type ForwardMatch = { id: string; name: string };

type MessageForwardPanelProps = {
  messageId: string | null;
  blocked: boolean;
  forwardBusy: boolean;
  forwardLoading: boolean;
  forwardMatches: ForwardMatch[];
  forwardTarget: string;
  onClose: () => void;
  onTargetChange: (target: string) => void;
  onForward: () => void;
};

/** Keeps the secure message-forwarding dialog separate from the conversation page. */
export function MessageForwardPanel({
  messageId,
  blocked,
  forwardBusy,
  forwardLoading,
  forwardMatches,
  forwardTarget,
  onClose,
  onTargetChange,
  onForward,
}: MessageForwardPanelProps) {
  if (!messageId || blocked) return null;

  return (
    <div className="stage32-forward-panel" role="dialog" aria-label="Forward message to a match">
      <div className="stage32-forward-title">
        <div>
          <strong><Forward size={16} /> Forward message</strong>
          <p>Choose a different match. Files and voice notes are copied privately.</p>
        </div>
        <button type="button" onClick={onClose} disabled={forwardBusy} aria-label="Close forwarding">
          <X size={18} />
        </button>
      </div>
      {forwardLoading ? (
        <p>Loading matches…</p>
      ) : forwardMatches.length ? (
        <>
          <label htmlFor="forward-target">Send to</label>
          <select
            id="forward-target"
            value={forwardTarget}
            disabled={forwardBusy}
            onChange={event => onTargetChange(event.target.value)}
          >
            <option value="">Select a match</option>
            {forwardMatches.map(match => (
              <option key={match.id} value={match.id}>{match.name}</option>
            ))}
          </select>
          <button
            type="button"
            className="button button-small"
            disabled={!forwardTarget || forwardBusy}
            onClick={onForward}
          >
            {forwardBusy ? 'Forwarding…' : 'Forward securely'}
          </button>
        </>
      ) : (
        <p>No other available matches. Blocked members are excluded.</p>
      )}
    </div>
  );
}
