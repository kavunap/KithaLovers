import { Link } from 'react-router-dom';
import { Heart, MessageCircle, BarChart3, ChevronDown, Settings2, LockKeyhole, UserRound, Compass, LogOut, Crown } from 'lucide-react';
import HeaderAlerts, { type HeaderAlert } from './HeaderAlerts';

type HeaderDesktopNavigationProps = {
  open: boolean;
  sessionEmail: string | null;
  isAdmin: boolean;
  requestCount: number;
  unreadCount: number;
  notificationCount: number;
  alertsOpen: boolean;
  recentAlerts: HeaderAlert[];
  alertsError: string;
  alertsBusy: boolean;
  signingOut: boolean;
  onClose: () => void;
  onToggleAlerts: () => void;
  onMarkAllAlertsRead: () => void;
  onMarkAlertRead: (id: string) => void;
  onLogout: () => void;
};

function badge(count: number) {
  return count > 0 ? <span className="notification-badge">{count > 99 ? '99+' : count}</span> : null;
}

/** Desktop navigation menus, separated from authentication and realtime state. */
export default function HeaderDesktopNavigation({
  open, sessionEmail, isAdmin, requestCount, unreadCount, notificationCount,
  alertsOpen, recentAlerts, alertsError, alertsBusy, signingOut,
  onClose, onToggleAlerts, onMarkAllAlertsRead, onMarkAlertRead, onLogout,
}: HeaderDesktopNavigationProps) {
  return (
    <nav className={open ? 'nav nav-open stage32-nav' : 'nav stage32-nav'} aria-label="Main navigation">
      {!sessionEmail ? <>
        <a href="/#how-it-works" onClick={onClose}>How it works</a><a href="/#discover" onClick={onClose}>Discover</a><a href="/#safety" onClick={onClose}>Your safety</a>
        <Link to="/login" onClick={onClose}>Log in</Link><Link to="/signup" onClick={onClose} className="button button-small">Join KithaLovers</Link>
      </> : <>
        <Link className="stage32-nav-primary" to="/dashboard" onClick={onClose}><BarChart3 size={16}/> Dashboard</Link>
        <Link className="stage32-nav-primary" to="/discover" onClick={onClose}><Compass size={16}/> Discover</Link>
        <Link className="stage32-nav-primary" to="/membership" onClick={onClose}><Crown size={16}/> Membership</Link>
        <Link className="stage32-nav-primary" to="/connections" onClick={onClose}><MessageCircle size={16}/> Chats {badge(unreadCount)}</Link>
        <HeaderAlerts
          open={alertsOpen}
          notificationCount={notificationCount}
          recentAlerts={recentAlerts}
          error={alertsError}
          busy={alertsBusy}
          onToggle={onToggleAlerts}
          onMarkAllRead={onMarkAllAlertsRead}
          onMarkRead={onMarkAlertRead}
          onClose={onClose}
        />
        <details className="stage32-menu"><summary><Heart size={16}/> Connections <ChevronDown size={14}/>{badge(requestCount)}</summary><div className="stage32-dropdown">
          <Link to="/connections" onClick={onClose}>Requests & matches</Link><Link to="/favorites" onClick={onClose}>Saved profiles</Link><Link to="/profile-activity" onClick={onClose}>Profile activity</Link>
        </div></details>
        <details className="stage32-menu"><summary><UserRound size={16}/> My account <ChevronDown size={14}/></summary><div className="stage32-dropdown">
          <div className="stage32-menu-label">Profile</div><Link to="/profile-setup" onClick={onClose}>Edit profile</Link><Link to="/verification" onClick={onClose}>Profile verification</Link>
          <div className="stage32-menu-label">Account & privacy</div><Link to="/settings" onClick={onClose}>Settings & privacy center</Link>
          <div className="stage32-menu-label">Support</div><Link to="/safety" onClick={onClose}>Safety center</Link>
        </div></details>
        {isAdmin && <details className="stage32-menu"><summary><LockKeyhole size={16}/> Admin <ChevronDown size={14}/></summary><div className="stage32-dropdown">
          <Link to="/admin/dashboard" onClick={onClose}>Overview & analytics</Link><Link to="/admin/membership-payments" onClick={onClose}>Membership payments</Link>
          <Link to="/admin/moderation" onClick={onClose}>Moderation</Link><Link to="/admin/users" onClick={onClose}>User management</Link><Link to="/admin/audit-logs" onClick={onClose}>Audit logs</Link><Link to="/admin/deletion-requests" onClick={onClose}>Deletion requests</Link><Link to="/admin/verifications" onClick={onClose}>Verification reviews</Link>
        </div></details>}
        <details className="stage32-menu stage32-account"><summary><Settings2 size={16}/> Account <ChevronDown size={14}/></summary><div className="stage32-dropdown stage32-dropdown-right">
          <div className="stage32-signed-in" title={sessionEmail}>{sessionEmail}</div><Link to="/profile-setup" onClick={onClose}>My profile</Link><Link to="/help" onClick={onClose}>Help center</Link>
          <button type="button" onClick={onLogout} disabled={signingOut}><LogOut size={15}/>{signingOut?'Signing out…':'Log out'}</button>
        </div></details>
      </>}
    </nav>
  );
}
