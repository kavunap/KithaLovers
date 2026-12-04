import { Link } from 'react-router-dom';
import { Bell, BarChart3, Compass, MessageCircle, Settings2 } from 'lucide-react';

type HeaderMobileNavigationProps = {
  open: boolean;
  sessionEmail: string | null;
  unreadCount: number;
  notificationCount: number;
  onClose: () => void;
};

function badge(count: number) {
  return count > 0 ? <span className="notification-badge">{count > 99 ? '99+' : count}</span> : null;
}

/** Mobile navigation and its backdrop, kept separate from desktop header logic. */
export default function HeaderMobileNavigation({
  open,
  sessionEmail,
  unreadCount,
  notificationCount,
  onClose,
}: HeaderMobileNavigationProps) {
  return (
    <>
      {open && (
        <button
          type="button"
          className="stage43-backdrop"
          aria-label="Close navigation"
          onClick={onClose}
        />
      )}
      {sessionEmail && (
        <nav className="stage43-mobile-nav" aria-label="Mobile quick navigation">
          <Link to="/dashboard" onClick={onClose}><BarChart3 size={19}/> Home</Link>
          <Link to="/discover" onClick={onClose}><Compass size={19}/> Discover</Link>
          <Link to="/connections" onClick={onClose}><MessageCircle size={19}/> Chats {badge(unreadCount)}</Link>
          <Link to="/notification-center" onClick={onClose}><Bell size={19}/> Alerts {badge(notificationCount)}</Link>
          <Link to="/settings" onClick={onClose}><Settings2 size={19}/> Settings</Link>
        </nav>
      )}
    </>
  );
}
