import type { FormEvent } from 'react';
import { Ban } from 'lucide-react';
import { MessageComposer } from './MessageComposer';
import { VoiceRecordingPanel } from './VoiceRecordingPanel';

type ChatComposerAreaProps = {
  blocked: boolean;
  replyText: string | null;
  draft: string;
  sending: boolean;
  uploading: boolean;
  recording: boolean;
  sendingVoice: boolean;
  recordSeconds: number;
  recordedUrl: string;
  hasRecordedAudio: boolean;
  uploadPercent: number;
  notice: string;
  onCancelReply: () => void;
  onDraftChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onAttachment: (file?: File) => void;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onCancelRecording: () => void;
  onSendVoice: () => void;
  onDiscardRecording: () => void;
};

/** Groups the chat reply context, composer, voice controls and upload feedback. */
export function ChatComposerArea({
  blocked,
  replyText,
  draft,
  sending,
  uploading,
  recording,
  sendingVoice,
  recordSeconds,
  recordedUrl,
  hasRecordedAudio,
  uploadPercent,
  notice,
  onCancelReply,
  onDraftChange,
  onSubmit,
  onAttachment,
  onStartRecording,
  onStopRecording,
  onCancelRecording,
  onSendVoice,
  onDiscardRecording,
}: ChatComposerAreaProps) {
  return (
    <>
      {replyText && !blocked && (
        <div className="stage30-reply-banner">
          <span>Replying to: {replyText}</span>
          <button type="button" onClick={onCancelReply}>Cancel reply</button>
        </div>
      )}
      {blocked ? (
        <div className="blocked-notice"><Ban size={17} /> Messaging is disabled because this connection is blocked.</div>
      ) : (
        <MessageComposer
          draft={draft}
          sending={sending}
          uploading={uploading}
          recording={recording}
          sendingVoice={sendingVoice}
          onDraftChange={onDraftChange}
          onSubmit={onSubmit}
          onAttachment={onAttachment}
          onStartRecording={onStartRecording}
        />
      )}
      {(recording || hasRecordedAudio) && !blocked && (
        <VoiceRecordingPanel
          recording={recording}
          recordSeconds={recordSeconds}
          recordedUrl={recordedUrl}
          sendingVoice={sendingVoice}
          onStop={onStopRecording}
          onCancel={onCancelRecording}
          onSend={onSendVoice}
          onDiscard={onDiscardRecording}
        />
      )}
      {uploading && <p className="stage28-upload" role="status">Uploading attachment… {uploadPercent}%</p>}
      {notice && <div className="notice" role="status">{notice}</div>}
    </>
  );
}
