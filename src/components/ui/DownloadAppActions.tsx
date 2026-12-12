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

function triggerPcLauncherDownload(appUrl: string) {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Rushi CRM — Desktop Launcher</title>
  <meta http-equiv="refresh" content="0; url=${appUrl}" />
  <script>window.location.replace(${JSON.stringify(appUrl)});</script>
</head>
<body style="font-family:system-ui,sans-serif;padding:24px;text-align:center;">
  <h2>Opening Rushi CRM...</h2>
  <p><a href="${appUrl}">Click here if it does not open automatically</a></p>
</body>
</html>`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Rushi-CRM-Web-PC.html';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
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
  const [downloadedNotice, setDownloadedNotice] = useState(false);

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setDownloadedNotice(false);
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

  const handleDownloadOnPc = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }

    const targetUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/login`
        : 'https://sai-crm-rxxl.vercel.app/login';
    triggerPcLauncherDownload(targetUrl);
    setDownloadedNotice(true);
    setTimeout(() => setDownloadedNotice(false), 5000);
  };

  if (variant === 'topbar') {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => void handleDownloadOnPc()}
          className="inline-flex min-h-touch items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 shadow-sm transition hover:bg-blue-100"
          title="Download Rushi CRM on Web PC"
        >
          <span aria-hidden="true">💻</span>
          <span>Download on Web PC</span>
        </button>

        {downloadedNotice && (
          <div
            role="status"
            className="absolute right-0 top-12 z-50 w-72 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 shadow-lg"
          >
            <strong>Downloaded Rushi-CRM-Web-PC.html</strong> to your PC! Double-click it
            anytime to open Rushi CRM (or click <strong>⊕</strong> in Chrome/Edge address
            bar to pin as a Desktop icon).
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      <button
        type="button"
        onClick={() => void handleDownloadOnPc()}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
      >
        <span aria-hidden="true">💻</span>
        <span>Download on Web PC</span>
      </button>

      {downloadedNotice && (
        <p className="rounded border border-emerald-200 bg-emerald-50 p-2 text-[11px] text-emerald-800">
          Downloaded <strong>Rushi-CRM-Web-PC.html</strong>! Double-click it on your PC to
          open Rushi CRM.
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
