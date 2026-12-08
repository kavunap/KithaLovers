import { useState, type ComponentType } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MessageForwardPanel } from '../components/messaging/MessageForwardPanel';
import { ChatComposerArea } from '../components/messaging/ChatComposerArea';
import { ChatMessageList } from '../components/messaging/ChatMessageList';
import { ChatConversationHeader } from '../components/messaging/ChatConversationHeader';
import { MessageSearchToolbar } from '../components/messaging/MessageSearchToolbar';
import { ChatConversationTitle } from '../components/messaging/ChatConversationTitle';
import { ChatTypingIndicator } from '../components/messaging/ChatTypingIndicator';
import { useMessageForwarding } from '../hooks/messaging/useMessageForwarding';
import { useChatTypingIndicator } from '../hooks/messaging/useChatTypingIndicator';
import { useMessageReactions } from '../hooks/messaging/useMessageReactions';
import { useChatMediaAssets } from '../hooks/messaging/useChatMediaAssets';
import { useVoiceMessageRecorder } from '../hooks/messaging/useVoiceMessageRecorder';
import { useChatAttachments } from '../hooks/messaging/useChatAttachments';
import { useChatMessageActions } from '../hooks/messaging/useChatMessageActions';
import { useChatConversationActions } from '../hooks/messaging/useChatConversationActions';
import { useChatMessageSending, type ChatMessage } from '../hooks/messaging/useChatMessageSending';
import { useChatConversationLifecycle } from '../hooks/messaging/useChatConversationLifecycle';
import { useChatExtrasRefresh } from '../hooks/messaging/useChatExtrasRefresh';



export function MessagesPage({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const navigate = useNavigate();
  const { matchId: currentMatchId = '' } = useParams<{ matchId: string }>();
  const [userId, setUserId] = useState('');
  const [otherId, setOtherId] = useState('');
  const [otherName, setOtherName] = useState('Your match');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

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

  // Define the shared refresh callback before passing it to dependent hooks.
  const refreshExtras = useChatExtrasRefresh({
    loadReactions,
    setPeerTyping,
    refreshMediaAssets,
  });

  const { uploading, uploadPercent, sendAttachment, downloadAttachment } = useChatAttachments({
    currentMatchId, userId, blocked, setMessages, setNotice, refreshExtras,
  });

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

  const { loading } = useChatConversationLifecycle({
    currentMatchId,
    userId,
    blocked,
    clearedBefore,
    navigate,
    setUserId,
    setOtherId,
    setOtherName,
    setMessages,
    setNotice,
    setBlocked,
    setClearedBefore,
    refreshExtras,
  });


  const { sending, sendMessage } = useChatMessageSending({
    currentMatchId,
    userId,
    draft,
    replyToId,
    blocked,
    setDraft,
    setReplyToId,
    setMessages,
    setNotice,
  });


  const {
    clearChatForMe,
    blockMember,
    submitReport,
  } = useChatConversationActions({
    currentMatchId,
    userId,
    otherId,
    otherName,
    blocked,
    messages,
    reportReason,
    reportDetails,
    setBlocked,
    setMessages,
    setClearedBefore,
    setSearchMessages,
    setReportOpen,
    setReportDetails,
    setNotice,
  });

  const { savingEdit, deleteMyMessage, saveMessageEdit, jumpToMessage } = useChatMessageActions({
    currentMatchId,
    userId,
    blocked,
    setMessages,
    setNotice,
    setBusyMessage,
    setEditingId,
    setEditingText,
    refreshExtras,
  });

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
    <ChatConversationTitle otherName={otherName} />
    <section className="chat-panel">
      <ChatConversationHeader
        otherName={otherName}
        otherId={otherId}
        matchId={currentMatchId}
        userId={userId}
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
        onSaveEdit={() => void saveMessageEdit(editingId, editingText)}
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
      <ChatTypingIndicator name={otherName} visible={peerTyping && !blocked} />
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




