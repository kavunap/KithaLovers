import type { FormEvent } from 'react';
import { Heart } from 'lucide-react';
import { ChatSafetyActions } from './ChatSafetyActions';
import { PresenceIndicator } from '../../presence/Presence';
import { ChatReportForm } from './ChatReportForm';
import { ChatCallControls } from './ChatCallControls';

type Props = {
  otherName: string;
  otherId: string;
  matchId: string;
  userId: string;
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
  matchId,
  userId,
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
        <ChatSafetyActions
          blocked={blocked}
          hasMessages={hasMessages}
          reportOpen={reportOpen}
          onClearChat={onClearChat}
          onToggleReport={onToggleReport}
          onBlock={onBlock}
        />
      </div>
      {!blocked && <ChatCallControls matchId={matchId} userId={userId} otherName={otherName} blocked={blocked} />}
      {reportOpen && (
        <ChatReportForm
          reason={reportReason}
          details={reportDetails}
          onReasonChange={onReportReasonChange}
          onDetailsChange={onReportDetailsChange}
          onSubmit={onSubmitReport}
          onClose={onCloseReport}
        />
      )}
    </>
  );
}
