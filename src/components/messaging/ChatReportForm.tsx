import type { FormEvent } from 'react';

type ChatReportFormProps = {
  reason: string;
  details: string;
  onReasonChange: (value: string) => void;
  onDetailsChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
};

/** Report form for flagging a member from a private conversation. */
export function ChatReportForm({
  reason,
  details,
  onReasonChange,
  onDetailsChange,
  onSubmit,
  onClose,
}: ChatReportFormProps) {
  return (
    <form className="report-form" onSubmit={onSubmit}>
      <h3>Report this member</h3>
      <label>
        Reason
        <select value={reason} onChange={event => onReasonChange(event.target.value)}>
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
          value={details}
          onChange={event => onDetailsChange(event.target.value)}
          placeholder="Share context that may help us review this report."
        />
      </label>
      <div className="connection-actions">
        <button className="button button-small" type="submit">Submit report</button>
        <button className="button button-small button-outline" type="button" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}
