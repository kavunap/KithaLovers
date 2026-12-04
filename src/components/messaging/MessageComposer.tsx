import type { FormEvent } from 'react';
import { LoaderCircle, Mic, Paperclip, Send } from 'lucide-react';

type MessageComposerProps = {
  draft: string;
  sending: boolean;
  uploading: boolean;
  recording: boolean;
  sendingVoice: boolean;
  onDraftChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onAttachment: (file?: File) => void;
  onStartRecording: () => void;
};

/** Message input with attachment, voice-note and send controls. */
export function MessageComposer({
  draft,
  sending,
  uploading,
  recording,
  sendingVoice,
  onDraftChange,
  onSubmit,
  onAttachment,
  onStartRecording,
}: MessageComposerProps) {
  return (
    <form className="message-composer kl-chat-composer" onSubmit={onSubmit}>
      <label className="stage28-attach-button" title="Attach a photo or document">
        <Paperclip size={20} />
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf,text/plain"
          disabled={uploading || sending || recording || sendingVoice}
          onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            onAttachment(file);
          }}
        />
      </label>
      <button
        type="button"
        className="stage29-mic-button"
        title="Record voice message"
        aria-label="Record voice message"
        disabled={uploading || sending || sendingVoice || recording}
        onClick={onStartRecording}
      >
        <Mic size={20} />
      </button>
      <textarea
        rows={2}
        maxLength={4000}
        value={draft}
        onChange={event => onDraftChange(event.target.value)}
        placeholder="Message…"
        aria-label="Write a message"
      />
      <button className="button" type="submit" disabled={sending || !draft.trim()}>
        {sending ? <LoaderCircle size={17} className="spin" /> : <Send size={17} />}
        Send
      </button>
    </form>
  );
}
