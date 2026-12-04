type VoiceMessagePlayerProps = {
  audioUrl?: string;
  durationSeconds: number;
};

/** Consistent audio player presentation for a chat voice note. */
export function VoiceMessagePlayer({ audioUrl, durationSeconds }: VoiceMessagePlayerProps) {
  return (
    <div className="stage29-voice-note kl-chat-voice-note">
      {audioUrl ? (
        <audio controls preload="none" src={audioUrl} aria-label={`Voice message (${durationSeconds} seconds)`} />
      ) : (
        <span>Audio unavailable</span>
      )}
      <small>{Math.floor(durationSeconds / 60)}:{String(durationSeconds % 60).padStart(2, '0')}</small>
    </div>
  );
}
