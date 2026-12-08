import { useEffect, useState, type ComponentType } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { MessagesPage } from './MessagingPages';

/** Auth gate for private conversations. Keeps session checks and auth subscriptions
 * outside the main messaging page so conversation UI remains focused on chat.
 */
export function ProtectedMessages({ HeaderComponent }: { HeaderComponent: ComponentType }) {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let alive = true;

    async function check() {
      if (!supabase) {
        if (alive) {
          setSignedIn(false);
          setChecking(false);
        }
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      setSignedIn(Boolean(data.session));
      setChecking(false);
    }

    void check();

    if (!supabase) return () => { alive = false; };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (alive) {
        setSignedIn(Boolean(session));
        setChecking(false);
      }
    });

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  if (checking) {
    return <div className="auth-page"><main className="wrap"><p>Checking your session…</p></main></div>;
  }

  if (!signedIn) {
    navigate('/login');
    return null;
  }

  return <MessagesPage HeaderComponent={HeaderComponent} />;
}
