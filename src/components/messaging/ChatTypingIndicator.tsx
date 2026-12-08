interface ChatTypingIndicatorProps {
  name: string;
  visible: boolean;
}

/** Displays the existing chat typing status when the other member is typing. */
export function ChatTypingIndicator({ name, visible }: ChatTypingIndicatorProps) {
  if (!visible) return null;

  return (
    <p className="stage27-typing" role="status">
      {name} is typing…
    </p>
  );
}
