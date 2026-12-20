/**
 * PublicQrRegistrationPage — Publicly accessible sign-up page.
 * Accessible without authentication (no internal customer or rate data exposed).
 * Enforces recorded user consent before submission.
 */

import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { submitPublicQrRegistration } from './api/qrRegistrationService';
import { Button, Input } from '@/components/ui';
import { LanguageSelector } from '@/components/layout/LanguageSelector';

export function PublicQrRegistrationPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const { t } = useTranslation();

  const [name, setName] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [categoryInterest, setCategoryInterest] = useState('');
  const [consentRecorded, setConsentRecorded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  // Fallback businessId if accessed without params
  const targetBusinessId = businessId || '10000000-0000-0000-0000-000000000001';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!consentRecorded) {
      setError(t('qr.consentLabel'));
      return;
    }

    setLoading(true);
    setError(null);

    const { success, error: submitErr } = await submitPublicQrRegistration({
      businessId: targetBusinessId,
      name,
      whatsappPhone,
      dateOfBirth,
      categoryInterest: categoryInterest || null,
      consentRecorded: true,
    });

    if (success) {
      setSubmitted(true);
    } else {
      setError(submitErr ?? 'Submission failed');
    }
    setLoading(false);
  };

  return (
    <main className="public-workspace flex min-h-dvh flex-col items-center justify-center bg-workspace-canvas text-workspace-ink">
      <div className="w-full max-w-lg rounded-t-[1.25rem] bg-workspace-dark p-5 text-white sm:p-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-semibold text-workspace-onDark">{t('auth.firmName')}</span>
          <LanguageSelector />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {t('qr.publicTitle')}
        </h1>
        <p className="mt-2 text-sm text-workspace-onDark">
          {t('qr.publicSubtitle')}
        </p>
      </div>

      <div className="w-full max-w-lg rounded-b-[1.25rem] border border-workspace-line bg-white p-5 sm:p-7">
          {submitted ? (
            <div className="space-y-3 py-6 text-center">
              <span className="text-5xl" aria-hidden="true">
                🎉
              </span>
              <h2 className="text-lg font-bold text-slate-900">
                {t('qr.submittedTitle')}
              </h2>
              <p className="text-sm text-slate-600">{t('qr.submittedDesc')}</p>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                >
                  {error}
                </div>
              )}

              <Input
                label={t('customers.name')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                disabled={loading}
              />

              <Input
                label={t('customers.phone')}
                value={whatsappPhone}
                onChange={(e) => setWhatsappPhone(e.target.value)}
                required
                disabled={loading}
                type="tel"
              />

              <Input
                label={t('customers.dob')}
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                required
                disabled={loading}
              />

              <Input
                label={`${t('qr.interest')} (${t('common.optional')})`}
                value={categoryInterest}
                onChange={(e) => setCategoryInterest(e.target.value)}
                disabled={loading}
              />

              {/* Required Consent Checkbox */}
              <div className="flex items-start gap-2 pt-2">
                <input
                  type="checkbox"
                  id="consent"
                  checked={consentRecorded}
                  onChange={(e) => setConsentRecorded(e.target.checked)}
                  required
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <label
                  htmlFor="consent"
                  className="cursor-pointer text-xs text-slate-600"
                >
                  {t('qr.consentLabel')}
                </label>
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  loading={loading}
                  className="w-full"
                >
                  {t('qr.submitRegistration')}
                </Button>
              </div>
            </form>
          )}
      </div>
    </main>
  );
}

export default PublicQrRegistrationPage;
