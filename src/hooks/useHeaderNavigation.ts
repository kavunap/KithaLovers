import { useCallback, useEffect, useState } from 'react';

export type HeaderNavigationState = {
  open: boolean;
  alertsOpen: boolean;
  toggleNavigation: () => void;
  openNavigation: () => void;
  toggleAlerts: () => void;
  closeNavigation: () => void;
};

/** Owns the responsive header menu and notification-panel visibility state. */
export default function useHeaderNavigation(): HeaderNavigationState {
  const [open, setOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setAlertsOpen(false);
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [open]);

  const toggleNavigation = useCallback(() => {
    setOpen(value => !value);
  }, []);

  const openNavigation = useCallback(() => {
    setOpen(true);
    setAlertsOpen(false);
  }, []);

  const toggleAlerts = useCallback(() => {
    setAlertsOpen(value => !value);
  }, []);

  const closeNavigation = useCallback(() => {
    setOpen(false);
    setAlertsOpen(false);
  }, []);

  return { open, alertsOpen, toggleNavigation, openNavigation, toggleAlerts, closeNavigation };
}
