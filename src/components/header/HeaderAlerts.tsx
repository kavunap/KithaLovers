import { Link } from 'react-router-dom';
import { Bell, CheckCheck, ChevronDown } from 'lucide-react';

import type { HeaderAlert } from '../../lib/app-types';
export type { HeaderAlert } from '../../lib/app-types';

type HeaderAlertsProps = {
  open: boolean;
  notificationCount: number;
  recentAlerts: HeaderAlert[];
  error: string;
  busy: boolean;
  onToggle: () => void;
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onClose: () => void;
};

function badge(count: number) {
  return count > 0 ? <span className="notification-badge">{count > 99 ? '99+' : count}</span> : null;
}

function alertDestination(item: HeaderAlert) {
  const entityId = typeof item.entity_id === 'string' ? item.entity_id : '';
  if (item.type === 'connection_request') return '/connections';
  if ((item.type === 'match' || item.type === 'message') && entityId) {
    return `/messages/${encodeURIComponent(entityId)}`;
  }
  return '/notification-center';
}

/** Notification dropdown used by the shared desktop navigation. */
export default function HeaderAlerts({
  open,
  notificationCount,
  recentAlerts,
  error,
  busy,
  onToggle,
  onMarkAllRead,
  onMarkRead,
  onClose,
}: HeaderAlertsProps) {
  return (
    <div className="stage38-alert-wrap">
      <button
        type="button"
        className="stage38-alert-trigger"
        aria-expanded={open}
        aria-label={`Notifications: ${notificationCount} unread`}
        onClick={onToggle}
      >
        <Bell size={17} /> Alerts {badge(notificationCount)} <ChevronDown size={13} />
      </button>
      {open && (
        <section className="stage38-alert-panel" aria-label="Recent notifications">
          <div className="stage38-alert-heading">
            <strong>Notifications</strong>
            <button type="button" disabled={busy || notificationCount === 0} onClick={onMarkAllRead}>
              <CheckCheck size={14} /> Mark all read
            </button>
          </div>
          {error && <p className="stage38-alert-error" role="alert">{error}</p>}
          {recentAlerts.length === 0 ? (
            <p className="stage38-alert-empty">No recent notifications</p>
          ) : recentAlerts.map(item => (
            <div className={`stage38-alert-item ${item.read_at ? '' : 'is-unread'}`} key={item.id}>
              <Link to={alertDestination(item)} onClick={() => {
                if (!item.read_at) onMarkRead(item.id);
                onClose();
              }}>
                <span>{item.type === 'message' ? 'Message' : item.type === 'match' ? 'New match' : item.type === 'connection_request' ? 'Connection request' : 'Activity'}</span>
                <strong>{item.title}</strong>
                <small>{new Date(item.created_at).toLocaleString()}</small>
              </Link>
              {!item.read_at && (
                <button type="button" title="Mark as read" aria-label="Mark as read" disabled={busy} onClick={() => onMarkRead(item.id)}>
                  <CheckCheck size={16} />
                </button>
              )}
            </div>
          ))}
          <Link className="stage38-all-alerts" to="/notification-center" onClick={onClose}>
            View notification center →
          </Link>
        </section>
      )}
    </div>
  );
}
