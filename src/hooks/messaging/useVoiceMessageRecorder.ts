import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { supabase } from '../../lib/supabase';

type ChatMessage = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
  read_at?: string | null;
  deleted_at?: string | null;
  edited_at?: string | null;
  reply_to_id?: string | null;
  is_forwarded?: boolean;
};

type UseVoiceMessageRecorderOptions = {
  currentMatchId: string;
  userId: string;
  blocked: boolean;
  uploading: boolean;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  setNotice: (message: string) => void;
  refreshExtras: (matchId: string, userId: string) => Promise<void>;
};

export function useVoiceMessageRecorder({
  currentMatchId,
  userId,
  blocked,
  uploading,
  setMessages,
  setNotice,
  refreshExtras,
}: UseVoiceMessageRecorderOptions) {
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedAudio, setRecordedAudio] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState('');
  const [sendingVoice, setSendingVoice] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef(0);
  const recordTimerRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const recordingMatchRef = useRef(currentMatchId);
  const recordingDurationRef = useRef(0);

  function clearRecording() {
    if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
    recordTimerRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedUrl('');
    setRecordedAudio(null);
    setRecording(false);
    setRecordSeconds(0);
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setNotice('Audio recording is not supported in this browser. Use Chrome or another compatible browser over HTTPS.');
      return;
    }
    if (blocked || sendingVoice || uploading || recording || !currentMatchId) return;
    clearRecording();
    setNotice('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const formats = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'];
      const mime = formats.find(format => MediaRecorder.isTypeSupported(format));
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      recorderRef.current = recorder;
      chunksRef.current = [];
      cancelledRef.current = false;
      recordingMatchRef.current = currentMatchId;
      recordStartRef.current = Date.now();
      recorder.ondataavailable = event => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        setNotice('Microphone recording failed.');
        clearRecording();
      };
      recorder.onstop = () => {
        const duration = Math.min(120, Math.max(1, Math.ceil((Date.now() - recordStartRef.current) / 1000)));
        stream.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
        setRecording(false);
        if (cancelledRef.current || recordingMatchRef.current !== currentMatchId) return;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (!blob.size) {
          setNotice('No audio was recorded.');
          return;
        }
        recordingDurationRef.current = duration;
        setRecordedAudio(blob);
        setRecordedUrl(URL.createObjectURL(blob));
      };
      recorder.start(250);
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartRef.current) / 1000);
        setRecordSeconds(elapsed);
        if (elapsed >= 120 && recorder.state === 'recording') recorder.stop();
      }, 500);
    } catch (error) {
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      setNotice(`Microphone unavailable: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  function stopRecording(cancel = false) {
    cancelledRef.current = cancel;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    if (cancel) clearRecording();
  }

  async function sendVoice() {
    const client = supabase;
    if (!client || !recordedAudio || !userId || !currentMatchId || blocked || sendingVoice || uploading) return;
    if (recordedAudio.size > 10 * 1024 * 1024) {
      setNotice('Voice message exceeds the 10 MB limit.');
      return;
    }
    setSendingVoice(true);
    setNotice('');
    let messageId = '';
    let path = '';
    try {
      const { data: msg, error: msgError } = await client.from('messages')
        .insert({ match_id: currentMatchId, sender_id: userId, body: 'Voice message' })
        .select('id,sender_id,body,created_at,read_at,deleted_at,edited_at,reply_to_id,is_forwarded').single();
      if (msgError || !msg) throw new Error(msgError?.message || 'Unable to create voice message');
      messageId = msg.id;
      const mime = recordedAudio.type.split(';')[0];
      if (!['audio/webm', 'audio/mp4'].includes(mime)) throw new Error('Unsupported audio format on this browser');
      path = `${currentMatchId}/${userId}/${crypto.randomUUID()}.${mime === 'audio/mp4' ? 'm4a' : 'webm'}`;
      const { error: storageError } = await client.storage.from('chat-voice').upload(path, recordedAudio, { contentType: mime, upsert: false });
      if (storageError) throw new Error(storageError.message);
      const { error: recordError } = await client.from('message_voice_notes').insert({
        message_id: messageId,
        match_id: currentMatchId,
        uploader_id: userId,
        storage_path: path,
        mime_type: mime,
        file_size: recordedAudio.size,
        duration_seconds: recordingDurationRef.current,
      });
      if (recordError) throw new Error(recordError.message);
      setMessages(items => [...items, msg as ChatMessage]);
      clearRecording();
      await refreshExtras(currentMatchId, userId);
      const { error: emailError } = await client.functions.invoke('send-notification-email', { body: { event_type: 'message', record_id: msg.id } });
      if (emailError) console.warn('Voice message notification failed:', emailError.message);
    } catch (error) {
      if (path) await client.storage.from('chat-voice').remove([path]);
      if (messageId) await client.rpc('delete_my_chat_message', { p_message_id: messageId });
      setNotice(`Voice message failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setSendingVoice(false);
    }
  }

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      streamRef.current?.getTracks().forEach(track => track.stop());
      if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, []);

  useEffect(() => {
    cancelledRef.current = true;
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    clearRecording();
    // Changing conversations discards any unsent recording.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentMatchId]);

  return {
    recording,
    recordSeconds,
    recordedAudio,
    recordedUrl,
    sendingVoice,
    clearRecording,
    startRecording,
    stopRecording,
    sendVoice,
  };
}
