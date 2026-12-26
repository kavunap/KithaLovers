import { Menu, X } from 'lucide-react';
import Brand from './Brand';
import useHeaderLogout from '../hooks/useHeaderLogout';
import useHeaderSession from '../hooks/useHeaderSession';
import useHeaderAlerts from '../hooks/useHeaderAlerts';
import useHeaderNavigation from '../hooks/useHeaderNavigation';
import HeaderDesktopNavigation from './header/HeaderDesktopNavigation';
import HeaderMobileNavigation from './header/HeaderMobileNavigation';

function Header() {
  const { sessionEmail, isAdmin, requestCount, unreadCount, notificationCount, setNotificationCount } = useHeaderSession();
  const { open, alertsOpen, toggleNavigation, openNavigation, toggleAlerts, closeNavigation } = useHeaderNavigation();
  const { signingOut, logout } = useHeaderLogout();
  const { recentAlerts, alertsError, alertsBusy, markAlertRead, markAllAlertsRead } = useHeaderAlerts(sessionEmail, setNotificationCount);

  return <><header className="header wrap stage32-header">
    <Brand/>
    <button type="button" className="menu-toggle" aria-expanded={open} aria-label="Toggle navigation" onClick={toggleNavigation}>{open?<X/>:<Menu/>}</button>
    <HeaderDesktopNavigation
      open={open}
      sessionEmail={sessionEmail}
      isAdmin={isAdmin}
      requestCount={requestCount}
      unreadCount={unreadCount}
      notificationCount={notificationCount}
      alertsOpen={alertsOpen}
      recentAlerts={recentAlerts}
      alertsError={alertsError}
      alertsBusy={alertsBusy}
      signingOut={signingOut}
      onClose={closeNavigation}
      onToggleAlerts={toggleAlerts}
      onMarkAllAlertsRead={() => void markAllAlertsRead()}
      onMarkAlertRead={id => void markAlertRead(id)}
      onLogout={() => void logout()}
    />
  </header>
    <HeaderMobileNavigation
      open={open}
      sessionEmail={sessionEmail}
      unreadCount={unreadCount}
      notificationCount={notificationCount}
      onClose={closeNavigation}
      onOpenNavigation={openNavigation}
    />
  </>;
}

export default Header;
