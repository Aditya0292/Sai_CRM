import { useState, useEffect } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isRunningInCapacitor(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
    .Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(display-mode: standalone)').matches;
}

export interface DownloadAppActionsProps {
  compact?: boolean;
  variant?: 'card' | 'topbar';
}

export function DownloadAppActions({
  compact = false,
  variant = 'card',
}: DownloadAppActionsProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [installed, setInstalled] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  // Hide inside the native Android APK or already-installed standalone desktop app
  if (isRunningInCapacitor() || isStandalonePwa() || installed) {
    return null;
  }

  const handleInstallDesktop = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowGuide((prev) => !prev);
  };

  if (variant === 'topbar') {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => void handleInstallDesktop()}
          className="inline-flex min-h-touch items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 shadow-sm transition hover:bg-blue-100"
          title="Install Rushi CRM as a Desktop App"
        >
          <span aria-hidden="true">💻</span>
          <span>Install Desktop App</span>
        </button>

        {showGuide && (
          <div
            role="dialog"
            aria-label="Install Rushi CRM Desktop App"
            className="absolute right-0 top-12 z-50 w-80 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900">
                Install as PC Desktop App
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="text-xs text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
            <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs text-slate-600">
              <li>
                In <strong>Chrome / Edge / Brave</strong>, click the{' '}
                <span className="rounded bg-slate-100 px-1 font-semibold">⊕ Install</span>{' '}
                icon on the right side of the address bar.
              </li>
              <li>
                Or open browser menu (<strong>⋮</strong> or <strong>≡</strong>) →{' '}
                <strong>Save and share</strong> → <strong>Install Rushi CRM…</strong>
              </li>
            </ol>
            <a
              href="/downloads/rushi-crm.apk"
              download="Rushi-CRM.apk"
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <span aria-hidden="true">📱</span>
              <span>Download Android (.apk)</span>
            </a>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      <button
        type="button"
        onClick={() => void handleInstallDesktop()}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
      >
        <span aria-hidden="true">💻</span>
        <span>Install Desktop App</span>
      </button>

      {showGuide && (
        <p className="rounded border border-blue-100 bg-blue-50/60 p-2 text-[11px] text-slate-600">
          Click the <strong>⊕ Install</strong> icon in the address bar (or{' '}
          <strong>Menu → Save and share → Install Rushi CRM</strong>) to launch it in its
          own Desktop window.
        </p>
      )}

      <a
        href="/downloads/rushi-crm.apk"
        download="Rushi-CRM.apk"
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
      >
        <span aria-hidden="true">📱</span>
        <span>Download Android App (.apk)</span>
      </a>
    </div>
  );
}

export default DownloadAppActions;
