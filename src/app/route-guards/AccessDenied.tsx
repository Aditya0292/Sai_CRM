/**
 * AccessDenied — shown when a user lacks required permissions.
 */

import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

export function AccessDenied() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <main className="public-workspace flex min-h-dvh items-center justify-center bg-workspace-canvas">
      <div className="workspace-panel w-full max-w-md text-center">
        <div className="mb-4 text-5xl" aria-hidden="true">
          🚫
        </div>
        <h1 className="mb-2 text-xl font-semibold text-slate-900">
          {t('auth.accessDenied')}
        </h1>
        <p className="mb-6 text-slate-600">{t('auth.unauthorized')}</p>
        <button
          onClick={() => navigate('/')}
          className="workspace-button workspace-button-primary"
        >
          {t('nav.dashboard')}
        </button>
      </div>
    </main>
  );
}
