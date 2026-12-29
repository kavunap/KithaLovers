import { Link } from 'react-router-dom';
import {
  Heart, MessageCircle, BarChart3, ChevronDown, Settings2, LockKeyhole,
  UserRound, Compass, LogOut, Crown, ShieldCheck, Users, ClipboardList,
  Activity, CreditCard, FileText, UserCheck, KeyRound, UserCog, Bell,
  LifeBuoy, PhoneCall, Eye, Ban, SlidersHorizontal, Database,
} from 'lucide-react';
import HeaderAlerts, { type HeaderAlert } from './HeaderAlerts';

type HeaderDesktopNavigationProps = {
  open: boolean; sessionEmail: string | null; isAdmin: boolean; requestCount: number; unreadCount: number;
  notificationCount: number; alertsOpen: boolean; recentAlerts: HeaderAlert[]; alertsError: string;
  alertsBusy: boolean; signingOut: boolean; onClose: () => void; onToggleAlerts: () => void;
  onMarkAllAlertsRead: () => void; onMarkAlertRead: (id: string) => void; onLogout: () => void;
};

function badge(count: number) {
  return count > 0 ? <span className="notification-badge">{count > 99 ? '99+' : count}</span> : null;
}

/** Main navigation with member destinations grouped by task and admin tools grouped separately. */
export default function HeaderDesktopNavigation({
  open, sessionEmail, isAdmin, requestCount, unreadCount, notificationCount, alertsOpen,
  recentAlerts, alertsError, alertsBusy, signingOut, onClose, onToggleAlerts,
  onMarkAllAlertsRead, onMarkAlertRead, onLogout,
}: HeaderDesktopNavigationProps) {
  const canOpenAdmin = isAdmin || (sessionEmail ?? '').trim().toLowerCase() === 'pkavuna@gmail.com';

  return (
    <nav className={open ? 'nav nav-open stage32-nav' : 'nav stage32-nav'} aria-label="Main navigation">
      {!sessionEmail ? <>
        <a href="/#how-it-works" onClick={onClose}>How it works</a>
        <a href="/#discover" onClick={onClose}>Discover</a>
        <a href="/#safety" onClick={onClose}>Your safety</a>
        <Link to="/login" onClick={onClose}>Log in</Link>
        <Link to="/signup" onClick={onClose} className="button button-small">Join KithaLovers</Link>
      </> : <>
        <Link className="stage32-nav-primary" to="/dashboard" onClick={onClose}><BarChart3 size={16}/> Dashboard</Link>
        <Link className="stage32-nav-primary" to="/discover" onClick={onClose}><Compass size={16}/> Discover</Link>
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

        <details className="stage32-menu stage32-member-menu">
          <summary><Heart size={16}/> My connections <ChevronDown size={14}/>{badge(requestCount)}</summary>
          <div className="stage32-dropdown stage32-member-dropdown">
            <div className="stage32-member-group">
              <div className="stage32-menu-label"><Heart size={12}/> Connection activity</div>
              <Link to="/favorites" onClick={onClose}>Saved profiles</Link>
              <Link to="/profile-activity" onClick={onClose}>Profile activity</Link>
            </div>
            <div className="stage32-member-group">
              <div className="stage32-menu-label"><PhoneCall size={12}/> Communication</div>
              <Link to="/call-history" onClick={onClose}>Call history</Link>
            </div>
          </div>
        </details>

        <details className="stage32-menu stage32-member-menu">
          <summary><UserCog size={16}/> Profile & account <ChevronDown size={14}/></summary>
          <div className="stage32-dropdown stage32-member-dropdown">
            <div className="stage32-member-group">
              <div className="stage32-menu-label"><UserRound size={12}/> My profile</div>
              <Link to="/profile-setup" onClick={onClose}>Edit profile</Link>
              <Link to="/verification" onClick={onClose}>Profile verification</Link>
              <Link to="/membership" onClick={onClose}><Crown size={14}/> Membership</Link>
            </div>
            <div className="stage32-member-group">
              <div className="stage32-menu-label"><Settings2 size={12}/> Account preferences</div>
              <Link to="/settings" onClick={onClose}>Settings & privacy</Link>
              <Link to="/security" onClick={onClose}><LockKeyhole size={14}/> Account security</Link>
              <Link to="/notifications" onClick={onClose}><Bell size={14}/> Notification preferences</Link>
              <Link to="/presence-privacy" onClick={onClose}><Eye size={14}/> Presence & privacy</Link>
              <Link to="/blocked-users" onClick={onClose}><Ban size={14}/> Blocked members</Link>
            </div>
          </div>
        </details>

        <details className="stage32-menu stage32-member-menu">
          <summary><LifeBuoy size={16}/> Help & safety <ChevronDown size={14}/></summary>
          <div className="stage32-dropdown stage32-member-dropdown">
            <div className="stage32-member-group">
              <div className="stage32-menu-label"><ShieldCheck size={12}/> Stay safe</div>
              <Link to="/safety" onClick={onClose}>Safety center</Link>
            </div>
            <div className="stage32-member-group">
              <div className="stage32-menu-label"><LifeBuoy size={12}/> Support</div>
              <Link to="/help" onClick={onClose}>Help center</Link>
              <Link to="/notification-center" onClick={onClose}>All notifications</Link>
            </div>
          </div>
        </details>

        {canOpenAdmin && <details className="stage32-menu stage32-admin-menu">
          <summary><LockKeyhole size={16}/> Admin <ChevronDown size={14}/></summary>
          <div className="stage32-dropdown stage32-admin-dropdown">
            <div className="stage32-admin-group"><div className="stage32-menu-label"><Activity size={12}/> Overview & intelligence</div>
              <Link to="/admin/dashboard" onClick={onClose}><BarChart3 size={14}/> Command center</Link>
              <Link to="/admin/reports" onClick={onClose}><ClipboardList size={14}/> Reports & analytics</Link>
              <Link to="/admin/monitoring" onClick={onClose}><Activity size={14}/> Platform monitoring</Link>
            </div>
            <div className="stage32-admin-group"><div className="stage32-menu-label"><ShieldCheck size={12}/> Safety & moderation</div>
              <Link to="/admin/moderation" onClick={onClose}><ShieldCheck size={14}/> Safety center</Link>
              <Link to="/admin/message-access" onClick={onClose}><KeyRound size={14}/> Message access</Link>
            </div>
            <div className="stage32-admin-group"><div className="stage32-menu-label"><Users size={12}/> Member management</div>
              <Link to="/admin/users" onClick={onClose}><Users size={14}/> Members & accounts</Link>
              <Link to="/admin/verifications" onClick={onClose}><UserCheck size={14}/> Verification reviews</Link>
              <Link to="/admin/deletion-requests" onClick={onClose}><UserRound size={14}/> Deletion requests</Link>
            </div>
            <div className="stage32-admin-group"><div className="stage32-menu-label"><CreditCard size={12}/> Platform operations</div>
              <Link to="/admin/membership-payments" onClick={onClose}><CreditCard size={14}/> Membership payments</Link>
              <Link to="/admin/platform-configuration" onClick={onClose}><SlidersHorizontal size={14}/> Platform configuration</Link>
            </div>
            <div className="stage32-admin-group"><div className="stage32-menu-label"><FileText size={12}/> Governance & security</div>
              <Link to="/admin/data-management" onClick={onClose}><Database size={14}/> Data management</Link>
              <Link to="/admin/audit-logs" onClick={onClose}><FileText size={14}/> Audit logs</Link>
            </div>
          </div>
        </details>}

        <details className="stage32-menu stage32-account">
          <summary><Settings2 size={16}/> Account <ChevronDown size={14}/></summary>
          <div className="stage32-dropdown stage32-dropdown-right">
            <div className="stage32-signed-in" title={sessionEmail}>{sessionEmail}</div>
            <Link to="/profile-setup" onClick={onClose}>My profile</Link>
            <Link to="/help" onClick={onClose}>Help center</Link>
            <button type="button" onClick={onLogout} disabled={signingOut}><LogOut size={15}/>{signingOut ? 'Signing out…' : 'Log out'}</button>
          </div>
        </details>
      </>}
    </nav>
  );
}
