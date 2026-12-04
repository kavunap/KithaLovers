import { useState } from 'react';
import { supabase } from '../lib/supabase';

type HeaderLogoutState = {
  signingOut: boolean;
  logout: () => Promise<void>;
};

/** Owns the header sign-out action and its pending state. */
export default function useHeaderLogout(): HeaderLogoutState {
  const [signingOut, setSigningOut] = useState(false);

  async function logout() {
    if (!supabase || signingOut) return;
    setSigningOut(true);
    const { error } = await supabase.auth.signOut();
    setSigningOut(false);
    if (error) window.alert(`Could not sign out: ${error.message}`);
    else window.location.assign('/');
  }

  return { signingOut, logout };
}
