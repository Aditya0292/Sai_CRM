import { useState, useEffect } from 'react';
import { NavIcon } from './NavIcon';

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
          className="inline-flex min-h-touch items-center gap-1.5 rounded-full border border-workspace-line bg-white px-3 py-1.5 text-xs font-semibold text-workspace-ink shadow-card transition hover:bg-workspace-canvas"
          title="Install Rushi CRM as a Desktop App"
        >
          <NavIcon name="laptop" size={14} className="text-workspace-muted" />
          <span>Install Desktop App</span>
        </button>

        {showGuide && (
          <div
            role="dialog"
            aria-label="Install Rushi CRM Desktop App"
            className="absolute right-0 top-12 z-50 w-80 rounded-2xl border border-workspace-line bg-white p-4 text-left shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-workspace-ink">
                Install as PC Desktop App
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="rounded-full p-1 text-workspace-muted hover:bg-workspace-canvas hover:text-workspace-ink"
              >
                <NavIcon name="x" size={14} />
              </button>
            </div>
            <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs text-workspace-muted">
              <li>
                In <strong>Chrome / Edge / Brave</strong>, click the{' '}
                <span className="rounded bg-workspace-canvas px-1 font-semibold text-workspace-ink">
                  Install
                </span>{' '}
                icon on the right side of the address bar.
              </li>
              <li>
                Or open browser menu → <strong>Save and share</strong> →{' '}
                <strong>Install Rushi CRM…</strong>
              </li>
            </ol>
            <a
              href="/downloads/rushi-crm.apk"
              download="Rushi-CRM.apk"
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full border border-workspace-line bg-workspace-accentSoft px-3 py-2 text-xs font-semibold text-workspace-accent hover:border-workspace-accent"
            >
              <NavIcon name="smartphone" size={14} />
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
        className="flex w-full items-center justify-center gap-2 rounded-full border border-workspace-line bg-white px-3 py-2 text-xs font-semibold text-workspace-ink shadow-card transition hover:bg-workspace-canvas"
      >
        <NavIcon name="laptop" size={14} className="text-workspace-muted" />
        <span>Install Desktop App</span>
      </button>

      {showGuide && (
        <p className="rounded-xl border border-workspace-line bg-workspace-canvas p-2.5 text-[11px] text-workspace-muted">
          Click the <strong>Install</strong> icon in the address bar (or{' '}
          <strong>Menu → Save and share → Install Rushi CRM</strong>) to launch it in its
          own Desktop window.
        </p>
      )}

      <a
        href="/downloads/rushi-crm.apk"
        download="Rushi-CRM.apk"
        className="flex w-full items-center justify-center gap-2 rounded-full border border-transparent bg-workspace-accentSoft px-3 py-2 text-xs font-semibold text-workspace-accent transition hover:border-workspace-accent"
      >
        <NavIcon name="smartphone" size={14} />
        <span>Download Android App (.apk)</span>
      </a>
    </div>
  );
}

export default DownloadAppActions;
