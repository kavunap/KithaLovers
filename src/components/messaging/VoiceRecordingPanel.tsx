import { CircleX, Send, Square } from 'lucide-react';

type VoiceRecordingPanelProps = {
  recording: boolean;
  recordSeconds: number;
  recordedUrl: string;
  sendingVoice: boolean;
  onStop: () => void;
  onCancel: () => void;
  onSend: () => void;
  onDiscard: () => void;
};

export function VoiceRecordingPanel({
  recording,
  recordSeconds,
  recordedUrl,
  sendingVoice,
  onStop,
  onCancel,
  onSend,
  onDiscard,
}: VoiceRecordingPanelProps) {
  return (
    <div className="stage29-recording" role="status">
      {recording ? (
        <>
          <span className="stage29-record-dot" />
          Recording {Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, '0')} / 2:00
          <button type="button" className="button button-small" onClick={onStop}>
            <Square size={15} /> Stop
          </button>
          <button type="button" className="button button-small button-outline" onClick={onCancel}>
            <CircleX size={15} /> Cancel
          </button>
        </>
      ) : (
        <>
          <audio controls src={recordedUrl} aria-label="Preview voice recording" />
          <button type="button" className="button button-small" disabled={sendingVoice} onClick={onSend}>
            <Send size={15} /> {sendingVoice ? 'Sending…' : 'Send voice'}
          </button>
          <button type="button" className="button button-small button-outline" disabled={sendingVoice} onClick={onDiscard}>
            <CircleX size={15} /> Discard
          </button>
        </>
      )}
    </div>
  );
}
