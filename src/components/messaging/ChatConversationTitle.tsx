import { Link } from 'react-router-dom';

type ChatConversationTitleProps = {
  otherName: string;
};

/** Page title and return navigation for an individual conversation. */
export function ChatConversationTitle({ otherName }: ChatConversationTitleProps) {
  return (
    <div className="app-title">
      <div>
        <div className="eyebrow">A connection worth growing</div>
        <h1>Chat with {otherName}</h1>
        <p>Keep it kind, respectful, and at your own pace.</p>
      </div>
      <Link to="/connections" className="text-link">← Back to matches</Link>
    </div>
  );
}
