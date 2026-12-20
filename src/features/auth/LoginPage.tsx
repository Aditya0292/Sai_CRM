/**
 * LoginPage — Private username/password sign-in screen.
 */

import { useState, useRef, type FormEvent } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/providers/AuthProvider';
import { Button, Input, DownloadAppActions } from '@/components/ui';
import { LanguageSelector } from '@/components/layout/LanguageSelector';

export function LoginPage() {
  const { t } = useTranslation();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const from =
    (location.state as { from?: { pathname?: string } })?.from?.pathname ?? '/';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || loading) return;
    submittingRef.current = true;
    setError(null);
    setLoading(true);

    try {
      const { error: signInError } = await signIn(username, password);
      if (signInError) {
        setError(signInError);
      } else {
        navigate(from, { replace: true });
      }
    } catch {
      setError(t('errors.server'));
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="public-workspace flex min-h-dvh items-center justify-center bg-workspace-canvas text-workspace-ink">
      <main className="grid w-full max-w-4xl overflow-visible rounded-[1.5rem] border border-workspace-line bg-white md:grid-cols-[1fr_1.15fr]">
        <div className="flex min-w-0 flex-col justify-between gap-8 rounded-t-[1.5rem] bg-workspace-dark p-5 text-white sm:p-8 md:rounded-l-[1.5rem] md:rounded-tr-none md:p-10">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-workspace-accentSoft text-sm font-bold text-workspace-accent"
            >
              RC
            </span>
            <span className="font-semibold">{t('common.appName')}</span>
          </div>
          <div>
            <p className="max-w-xs text-2xl font-semibold leading-tight tracking-tight sm:text-3xl md:text-4xl">
              {t('auth.firmName')}
            </p>
            <p className="mt-2 text-sm text-workspace-onDark">
              {t('dashboard.workspace')}
            </p>
          </div>
        </div>

        <div className="min-w-0 space-y-5 p-5 sm:p-8 md:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="workspace-title">{t('auth.signIn')}</h1>
            <LanguageSelector />
          </div>
          {error && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <Input
              type="text"
              label={t('auth.username')}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoComplete="username"
              disabled={loading}
            />

            <Input
              type="password"
              label={t('auth.password')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              disabled={loading}
            />

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                loading={loading}
                className="w-full"
              >
                {t('auth.signIn')}
              </Button>
            </div>
          </form>

          <div className="border-t border-workspace-line pt-4">
            <DownloadAppActions />
          </div>
        </div>
      </main>
    </div>
  );
}

export default LoginPage;
