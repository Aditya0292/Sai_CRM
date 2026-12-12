import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signIn: (username: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getAuthBaseUrl(): string {
  const configured = import.meta.env.VITE_SUPABASE_URL;
  return configured ? configured.replace(/\/$/, '') : '';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function verifyInitialSession() {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;

        const existingSession = data.session;
        if (!existingSession?.access_token) {
          setSession(null);
          setUser(null);
          setLoading(false);
          return;
        }

        const { data: userData, error: userError } = await supabase.auth.getUser(
          existingSession.access_token,
        );
        if (!mounted) return;

        if (userError || !userData.user) {
          await supabase.auth.signOut();
          if (!mounted) return;
          setSession(null);
          setUser(null);
        } else {
          setSession(existingSession);
          setUser(userData.user);
        }
      } catch {
        if (!mounted) return;
        setSession(null);
        setUser(null);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void verifyInitialSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted || event === 'INITIAL_SESSION') return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (
    username: string,
    password: string,
  ): Promise<{ error: string | null }> => {
    const trimmedUsername = username.trim();
    if (!trimmedUsername || !password) {
      return { error: 'Username and password are required.' };
    }

    try {
      const response = await globalThis.fetch(
        `${getAuthBaseUrl()}/auth/v1/token?grant_type=password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: trimmedUsername,
            password,
          }),
        },
      );

      const payload = (await response.json().catch(() => ({}))) as {
        access_token?: string;
        refresh_token?: string;
        user?: User;
        error?: string;
        error_description?: string;
        msg?: string;
      };

      if (!response.ok || !payload.access_token) {
        return {
          error:
            payload.error_description ||
            payload.msg ||
            payload.error ||
            (response.status === 429
              ? 'Too many requests. Please wait a moment and try again.'
              : 'Invalid username or password.'),
        };
      }

      const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
        access_token: payload.access_token,
        refresh_token: payload.refresh_token || payload.access_token,
      });

      if (sessionError) {
        return { error: sessionError.message };
      }

      setSession(sessionData.session);
      setUser(sessionData.user ?? payload.user ?? null);
      return { error: null };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'Authentication service unavailable.',
      };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ session, user, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
