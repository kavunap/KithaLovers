import type { FormEvent } from 'react';
import { Ban, Flag, Heart, Trash2 } from 'lucide-react';
import { PresenceIndicator } from '../../presence/Presence';

type Props = {
  otherName: string;
  otherId: string;
  blocked: boolean;
  hasMessages: boolean;
  reportOpen: boolean;
  reportReason: string;
  reportDetails: string;
  onClearChat: () => void;
  onToggleReport: () => void;
  onBlock: () => void;
  onReportReasonChange: (value: string) => void;
  onReportDetailsChange: (value: string) => void;
  onSubmitReport: (event: FormEvent<HTMLFormElement>) => void;
  onCloseReport: () => void;
};

export function ChatConversationHeader({
  otherName,
  otherId,
  blocked,
  hasMessages,
  reportOpen,
  reportReason,
  reportDetails,
  onClearChat,
  onToggleReport,
  onBlock,
  onReportReasonChange,
  onReportDetailsChange,
  onSubmitReport,
  onCloseReport,
}: Props) {
  return (
    <>
      <div className="chat-topbar">
        <div className="connection-avatar"><Heart fill="currentColor" /></div>
        <div className="connection-person">
          <strong>{otherName}</strong>
          {!blocked && <PresenceIndicator memberId={otherId} />}
          <span>{blocked ? 'Messaging blocked' : 'Matched on KithaLovers'}</span>
        </div>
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
      </div>
      {reportOpen && (
        <form className="report-form" onSubmit={onSubmitReport}>
          <h3>Report this member</h3>
          <label>
            Reason
            <select value={reportReason} onChange={event => onReportReasonChange(event.target.value)}>
              <option>Inappropriate messages</option>
              <option>Harassment or bullying</option>
              <option>Fake profile or impersonation</option>
              <option>Spam or scam</option>
              <option>Threats or safety concern</option>
              <option>Other</option>
            </select>
          </label>
          <label>
            Details (optional)
            <textarea
              rows={3}
              maxLength={2000}
              value={reportDetails}
              onChange={event => onReportDetailsChange(event.target.value)}
              placeholder="Share context that may help us review this report."
            />
          </label>
          <div className="connection-actions">
            <button className="button button-small" type="submit">Submit report</button>
            <button className="button button-small button-outline" type="button" onClick={onCloseReport}>Cancel</button>
          </div>
        </form>
      )}
    </>
  );
}
