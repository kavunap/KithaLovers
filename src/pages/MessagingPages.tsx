import { useEffect, useState, type FormEvent, type ComponentType } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MessageForwardPanel } from '../components/messaging/MessageForwardPanel';
import { ChatComposerArea } from '../components/messaging/ChatComposerArea';
import { ChatMessageList } from '../components/messaging/ChatMessageList';
import { ChatConversationHeader } from '../components/messaging/ChatConversationHeader';
import { MessageSearchToolbar } from '../components/messaging/MessageSearchToolbar';
import { supabase } from '../lib/supabase';
import { useMessageForwarding } from '../hooks/messaging/useMessageForwarding';
import { useChatTypingIndicator } from '../hooks/messaging/useChatTypingIndicator';
import { useMessageReactions } from '../hooks/messaging/useMessageReactions';
import { useChatMediaAssets } from '../hooks/messaging/useChatMediaAssets';
import { useVoiceMessageRecorder } from '../hooks/messaging/useVoiceMessageRecorder';
import { useChatAttachments } from '../hooks/messaging/useChatAttachments';



function MessagesPage({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const navigate = useNavigate();
  const { matchId: currentMatchId = '' } = useParams<{ matchId: string }>();
  const [userId, setUserId] = useState('');
  const [otherId, setOtherId] = useState('');
  const [otherName, setOtherName] = useState('Your match');
  const [messages, setMessages] = useState<{id:string; sender_id:string; body:string; created_at:string; read_at?:string|null; deleted_at?:string|null;edited_at?:string|null;reply_to_id?:string|null;is_forwarded?:boolean}[]>([]);
  const [draft, setDraft] = useState('');
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Inappropriate messages');
  const [reportDetails, setReportDetails] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [searchMessages, setSearchMessages] = useState('');
  const [clearedBefore, setClearedBefore] = useState<string | null>(null);
  const { peerTyping, setPeerTyping } = useChatTypingIndicator({
    currentMatchId,
    userId,
    blocked,
    draft,
  });
  const [busyMessage, setBusyMessage] = useState('');
  const { reactions, loadReactions, toggleReaction } = useMessageReactions({
    currentMatchId,
    userId,
    blocked,
    setBusyMessage: (messageId: string) => setBusyMessage(messageId),
    setNotice,
  });

  const { attachments, attachmentUrls, voiceNotes, voiceUrls, refreshMediaAssets } = useChatMediaAssets();
  const { uploading, uploadPercent, sendAttachment, downloadAttachment } = useChatAttachments({
    currentMatchId, userId, blocked, setMessages, setNotice, refreshExtras,
  });

  async function refreshExtras(matchId: string, me: string) {
    if (!supabase || !matchId || !me) return;
    const [typingResult] = await Promise.all([
      supabase.rpc('get_match_typing', { p_match_id: matchId })
    ]);
    void loadReactions(matchId);
    if (!typingResult.error) setPeerTyping(Boolean(typingResult.data));
    await refreshMediaAssets(matchId);
  }

  const {
    recording,
    recordSeconds,
    recordedAudio,
    recordedUrl,
    sendingVoice,
    clearRecording,
    startRecording,
    stopRecording,
    sendVoice,
  } = useVoiceMessageRecorder({
    currentMatchId,
    userId,
    blocked,
    uploading,
    setMessages,
    setNotice,
    refreshExtras,
  });

  async function load(uid?: string) {
    if (!supabase) { setNotice('Supabase is not configured.'); setLoading(false); return; }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { navigate('/login'); return; }
    const me = uid ?? user.id; setUserId(me);
    const { data: match, error: matchError } = await supabase.from('matches').select('id,user_one,user_two').eq('id', currentMatchId).maybeSingle();
    if (matchError || !match || (match.user_one !== me && match.user_two !== me)) {
      setNotice('This conversation is unavailable. You can only message someone you have matched with.'); setLoading(false); return;
    }
    const peer = match.user_one === me ? match.user_two : match.user_one; setOtherId(peer);
    const [profileRes, blockRes, messageRes, settingsRes] = await Promise.all([
      supabase.from('profiles').select('display_name').eq('id', peer).maybeSingle(),
      supabase.from('blocks').select('blocker_id,blocked_id').or(`and(blocker_id.eq.${me},blocked_id.eq.${peer}),and(blocker_id.eq.${peer},blocked_id.eq.${me})`),
      supabase.from('messages').select('id,sender_id,body,created_at,read_at,deleted_at,edited_at,reply_to_id,is_forwarded').eq('match_id', currentMatchId).order('created_at', {ascending:false}).limit(300),
      supabase.from('match_conversation_settings').select('cleared_before').eq('user_id', me).eq('match_id', currentMatchId).maybeSingle()
    ]);
    setOtherName(profileRes.data?.display_name || 'Your match');
    const isBlocked = Boolean(blockRes.data?.length); setBlocked(isBlocked);
    if (messageRes.error) setNotice(`Could not load messages: ${messageRes.error.message}`);
    else {
      const cutoff = settingsRes.error ? null : settingsRes.data?.cleared_before ?? null;
      setClearedBefore(cutoff);
      if (settingsRes.error) setNotice(`Messages loaded, but personal chat history settings are unavailable: ${settingsRes.error.message}. Apply the Stage 54 Part 24 SQL migration to enable Clear chat.`);
      const visibleRows = [...(messageRes.data ?? [])].reverse().filter(message => !cutoff || message.created_at > cutoff);
      setMessages(visibleRows);
      void refreshExtras(currentMatchId, me);
      const unreadIds = visibleRows.filter((message: any) => message.sender_id !== me && !message.read_at).map((message: any) => message.id);
      if (unreadIds.length) {
        const { error: readError } = await supabase.from('messages').update({ read_at: new Date().toISOString() }).in('id', unreadIds);
        if (readError) setNotice(`Messages loaded, but read status could not be updated: ${readError.message}. Apply the Stage 6 SQL migration.`);
      }
    }
    setLoading(false);
  }
  useEffect(() => { void load(); }, [currentMatchId]);
  useEffect(() => {
    if (!supabase || !currentMatchId || !userId || blocked) return;
    let alive = true;
    const poll = async () => {
      const [result, settings] = await Promise.all([
        supabase!.from('messages').select('id,sender_id,body,created_at,read_at,deleted_at,edited_at,reply_to_id,is_forwarded').eq('match_id', currentMatchId).order('created_at', {ascending:false}).limit(300),
        supabase!.from('match_conversation_settings').select('cleared_before').eq('user_id', userId).eq('match_id', currentMatchId).maybeSingle()
      ]);
      if (!alive || result.error) return;
      const cutoff = settings.error ? clearedBefore : settings.data?.cleared_before ?? null;
      if (!settings.error) setClearedBefore(cutoff);
      const visibleRows = [...(result.data ?? [])].reverse().filter(m => !cutoff || m.created_at > cutoff);
      setMessages(visibleRows);
      const ids = visibleRows.filter(m => m.sender_id !== userId && !m.read_at).map(m => m.id);
      if (ids.length) await supabase!.from('messages').update({read_at:new Date().toISOString()}).in('id',ids);
      void refreshExtras(currentMatchId, userId);
    };
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void poll(); }, 3500);
    return () => { alive = false; window.clearInterval(timer); };
  }, [currentMatchId, userId, blocked, clearedBefore]);

  async function deleteMyMessage(messageId: string) {
    if (!supabase || !window.confirm('Delete this message for everyone?')) return;
    setBusyMessage(messageId);
    const {error} = await supabase.rpc('delete_my_chat_message', {p_message_id:messageId});
    setBusyMessage('');
    if (error) setNotice(`Could not delete message: ${error.message}`);
    else {setMessages(items => items.map(m => m.id === messageId ? {...m,body:'Message deleted',deleted_at:new Date().toISOString()} : m)); void refreshExtras(currentMatchId,userId);}
  }

  async function clearChatForMe() {
    if (!supabase || !userId || !currentMatchId || blocked || !messages.length) return;
    const confirmed = window.confirm(`Clear this conversation from your view? ${otherName} will keep their messages, and new messages will still appear here.`);
    if (!confirmed) return;
    const cutoff = messages[messages.length - 1]?.created_at ?? new Date().toISOString();
    const updatedAt = new Date().toISOString();
    const { data: existingSetting, error: updateError } = await supabase.from('match_conversation_settings')
      .update({ cleared_before: cutoff, updated_at: updatedAt })
      .eq('user_id', userId)
      .eq('match_id', currentMatchId)
      .select('match_id');
    if (updateError) {
      setNotice(`Could not clear this chat: ${updateError.message}. Apply supabase/stage54_part24_clear_chat.sql and try again.`);
      return;
    }
    if (!existingSetting?.length) {
      const { error: insertError } = await supabase.from('match_conversation_settings').insert({
        user_id: userId, match_id: currentMatchId, cleared_before: cutoff, updated_at: updatedAt
      });
      if (insertError) {
        setNotice(`Could not clear this chat: ${insertError.message}. Apply supabase/stage54_part24_clear_chat.sql and try again.`);
        return;
      }
    }
    setClearedBefore(cutoff);
    setMessages([]);
    setSearchMessages('');
    setNotice('Chat cleared from your view. The other participant keeps their message history.');
  }

  async function saveMessageEdit() {
    if (!supabase || !editingId || !userId || blocked || savingEdit) return;
    const newBody=editingText.trim();
    if (!newBody || newBody.length>4000) {setNotice('Enter a message between 1 and 4000 characters.');return;}
    setSavingEdit(true); setNotice('');
    const {error}=await supabase.rpc('edit_my_chat_message',{p_message_id:editingId,p_new_body:newBody});
    setSavingEdit(false);
    if (error) {setNotice(`Could not edit message: ${error.message}`);return;}
    setMessages(items=>items.map(m=>m.id===editingId?{...m,body:newBody,edited_at:new Date().toISOString()}:m));
    setEditingId(null); setEditingText('');
  }
  function jumpToMessage(id:string) {
    const element=document.getElementById(`chat-message-${id}`);
    if (!element) {setNotice('The original message is outside the most recent 300 messages.');return;}
    element.scrollIntoView({behavior:'smooth',block:'center'});
    element.classList.add('stage30-highlight');
    window.setTimeout(()=>element.classList.remove('stage30-highlight'),1600);
  }
  async function sendMessage(e: FormEvent) {
    e.preventDefault(); const body = draft.trim();
    if (!supabase || !body || sending || blocked) return;
    setSending(true); setNotice('');
    const { data, error } = await supabase.from('messages').insert({match_id:currentMatchId, sender_id:userId, body, reply_to_id:replyToId}).select('id,sender_id,body,created_at,read_at,deleted_at,edited_at,reply_to_id,is_forwarded').single();
    setSending(false);
    if (error) { setNotice(`Message not sent: ${error.message}. Check that the Stage 3 SQL migration has been applied.`); return; }
    setMessages(current => [...current, data]); setDraft(''); setReplyToId(null); void supabase.rpc('set_match_typing',{p_match_id:currentMatchId,p_typing:false});
    const { error: emailError } = await supabase.functions.invoke('send-notification-email', { body: { event_type: 'message', record_id: data.id } });
    if (emailError) console.warn('Message email could not be queued:', emailError.message);
  }
  async function blockMember() {
    if (!supabase || !userId || !otherId || !window.confirm(`Block ${otherName}? You will no longer be able to message each other.`)) return;
    const { error } = await supabase.from('blocks').insert({blocker_id:userId, blocked_id:otherId});
    if (error && error.code !== '23505') { setNotice(`Could not block member: ${error.message}`); return; }
    setBlocked(true); setNotice(`${otherName} has been blocked. Messaging is disabled.`);
  }
  async function submitReport(e: FormEvent) {
    e.preventDefault(); if (!supabase || !userId || !otherId) return;
    const { error } = await supabase.from('reports').insert({reporter_id:userId, reported_id:otherId, reason:reportReason, details:reportDetails.trim()});
    if (error) { setNotice(`Could not submit report: ${error.message}`); return; }
    setReportOpen(false); setReportDetails(''); setNotice('Thank you. Your report has been submitted for review.');
  }

  const {
    forwardMessageId,
    setForwardMessageId,
    forwardMatches,
    forwardTarget,
    setForwardTarget,
    forwardBusy,
    forwardLoading,
    openForward,
    forwardSelectedMessage,
  } = useMessageForwarding({
    currentMatchId,
    userId,
    blocked,
    messages,
    attachments,
    voiceNotes,
    setNotice,
  });

  const visibleMessages = messages.filter(message => message.body.toLowerCase().includes(searchMessages.trim().toLowerCase()));


  return <div className="app-page"><HeaderComponent/><main className="wrap chat-page kl-member-pro">
    <div className="app-title"><div><div className="eyebrow">A connection worth growing</div><h1>Chat with {otherName}</h1><p>Keep it kind, respectful, and at your own pace.</p></div><Link to="/connections" className="text-link">← Back to matches</Link></div>
    <section className="chat-panel">
      <ChatConversationHeader
        otherName={otherName}
        otherId={otherId}
        blocked={blocked}
        hasMessages={messages.length > 0}
        reportOpen={reportOpen}
        reportReason={reportReason}
        reportDetails={reportDetails}
        onClearChat={() => void clearChatForMe()}
        onToggleReport={() => setReportOpen(value => !value)}
        onBlock={() => void blockMember()}
        onReportReasonChange={setReportReason}
        onReportDetailsChange={setReportDetails}
        onSubmitReport={submitReport}
        onCloseReport={() => setReportOpen(false)}
      />
      <MessageSearchToolbar
        value={searchMessages}
        resultCount={visibleMessages.length}
        onChange={setSearchMessages}
      />
      <ChatMessageList
        messages={visibleMessages}
        allMessages={messages}
        loading={loading}
        searchTerm={searchMessages}
        userId={userId}
        otherName={otherName}
        editingId={editingId}
        editingText={editingText}
        savingEdit={savingEdit}
        blocked={blocked}
        busyMessage={busyMessage}
        reactions={reactions}
        attachments={attachments}
        attachmentUrls={attachmentUrls}
        voiceNotes={voiceNotes}
        voiceUrls={voiceUrls}
        onJumpToMessage={jumpToMessage}
        onEditingTextChange={setEditingText}
        onSaveEdit={() => void saveMessageEdit()}
        onCancelEdit={() => setEditingId(null)}
        onReply={messageId => { setReplyToId(messageId); setEditingId(null); }}
        onForward={messageId => void openForward(messageId)}
        onToggleReaction={(messageId, emoji) => void toggleReaction(messageId, emoji)}
        onStartEdit={message => { setEditingId(message.id); setEditingText(message.body); setReplyToId(null); }}
        onDelete={messageId => void deleteMyMessage(messageId)}
        onDownload={(path, name) => void downloadAttachment(path, name)}
      />
      <MessageForwardPanel
        messageId={forwardMessageId}
        blocked={blocked}
        forwardBusy={forwardBusy}
        forwardLoading={forwardLoading}
        forwardMatches={forwardMatches}
        forwardTarget={forwardTarget}
        onClose={() => setForwardMessageId(null)}
        onTargetChange={setForwardTarget}
        onForward={() => void forwardSelectedMessage()}
      />
      {peerTyping && !blocked && <p className="stage27-typing" role="status">{otherName} is typing…</p>}
      <ChatComposerArea
        blocked={blocked}
        replyText={replyToId ? (messages.find(m => m.id === replyToId)?.body.slice(0, 90) || 'Message') : null}
        draft={draft}
        sending={sending}
        uploading={uploading}
        recording={recording}
        sendingVoice={sendingVoice}
        recordSeconds={recordSeconds}
        recordedUrl={recordedUrl}
        hasRecordedAudio={Boolean(recordedAudio)}
        uploadPercent={uploadPercent}
        notice={notice}
        onCancelReply={() => setReplyToId(null)}
        onDraftChange={setDraft}
        onSubmit={sendMessage}
        onAttachment={file => void sendAttachment(file)}
        onStartRecording={() => void startRecording()}
        onStopRecording={() => stopRecording(false)}
        onCancelRecording={() => stopRecording(true)}
        onSendVoice={() => void sendVoice()}
        onDiscardRecording={clearRecording}
      />
    </section>
  </main></div>;
}




export function ProtectedMessages({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let alive = true;
    async function check() {
      if (!supabase) { if (alive) { setSignedIn(false); setChecking(false); } return; }
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      setSignedIn(Boolean(data.session)); setChecking(false);
    }
    void check();
    if (!supabase) return () => { alive = false; };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { if (alive) { setSignedIn(Boolean(session)); setChecking(false); } });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);
  if (checking) return <div className="auth-page"><main className="wrap"><p>Checking your session…</p></main></div>;
  if (!signedIn) { navigate('/login'); return null; }
  return <MessagesPage HeaderComponent={HeaderComponent} />;
}


