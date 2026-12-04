import { Search } from 'lucide-react';

type MessageSearchToolbarProps = {
  value: string;
  resultCount: number;
  onChange: (value: string) => void;
};

export function MessageSearchToolbar({ value, resultCount, onChange }: MessageSearchToolbarProps) {
  return (
    <div className="stage27-toolbar kl-chat-toolbar">
      <label className="kl-chat-search">
        <Search size={17} aria-hidden="true" />
        <input
          value={value}
          onChange={event => onChange(event.target.value)}
          placeholder="Search messages…"
          aria-label="Search messages"
        />
      </label>
      <span>{resultCount} {resultCount === 1 ? 'message' : 'messages'}</span>
    </div>
  );
}
