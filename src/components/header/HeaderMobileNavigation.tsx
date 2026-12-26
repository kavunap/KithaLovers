import { Link } from 'react-router-dom';
import { Bell, BarChart3, Compass, MessageCircle, MoreHorizontal } from 'lucide-react';

type HeaderMobileNavigationProps = {
  open: boolean;
  sessionEmail: string | null;
  unreadCount: number;
  notificationCount: number;
  onClose: () => void;
  onOpenNavigation: () => void;
};

function badge(count: number) {
  return count > 0 ? <span className="notification-badge">{count > 99 ? '99+' : count}</span> : null;
}

/** Compact mobile quick bar; the More action opens the full grouped navigation. */
export default function HeaderMobileNavigation({
  open, sessionEmail, unreadCount, notificationCount, onClose, onOpenNavigation,
}: HeaderMobileNavigationProps) {
  if (!sessionEmail) return null;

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
      <nav className="stage43-mobile-nav" aria-label="Mobile quick navigation">
        <Link to="/dashboard" onClick={onClose}><BarChart3 size={19}/> <span>Home</span></Link>
        <Link to="/discover" onClick={onClose}><Compass size={19}/> <span>Discover</span></Link>
        <Link to="/connections" onClick={onClose}><MessageCircle size={19}/> <span>Chats</span> {badge(unreadCount)}</Link>
        <Link to="/notification-center" onClick={onClose}><Bell size={19}/> <span>Alerts</span> {badge(notificationCount)}</Link>
        <button type="button" className={open ? 'is-active' : ''} aria-label="Open all navigation menus" aria-expanded={open} onClick={onOpenNavigation}>
          <MoreHorizontal size={20}/><span>More</span>
        </button>
      </nav>
    </>
  );
}
