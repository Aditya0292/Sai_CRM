/**
 * AppShell — Main responsive application layout shell.
 *
 * Desktop: SidebarNav + TopBar + Main Content.
 * Mobile: TopBar + Main Content + MobileNav bottom bar.
 * PWA: Service worker update prompt and offline banner.
 */

import { useState, useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SidebarNav } from './SidebarNav';
import { TopBar } from './TopBar';
import { MobileNav } from './MobileNav';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { Dialog } from '@/components/ui/Dialog';
import { registerServiceWorker, applyUpdate, type PwaUpdateState } from '@/lib/pwa';

export interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { t } = useTranslation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pwaState, setPwaState] = useState<PwaUpdateState>({
    needRefresh: false,
    offlineReady: false,
  });

  useEffect(() => {
    registerServiceWorker((state) => {
      setPwaState(state);
    });
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-workspace-canvas text-workspace-ink">
      {/* Offline Banner */}
      <OfflineBanner />

      {/* PWA Update Banner */}
      {pwaState.needRefresh && (
        <aside
          aria-label="PWA Update Available"
          className="flex items-center justify-center gap-3 bg-brand-700 px-4 py-2.5 text-center text-sm font-medium text-white shadow-sm"
        >
          <span>{t('shell.updateAvailable')}</span>
          <button
            type="button"
            onClick={() => void applyUpdate()}
            className="min-h-touch rounded bg-white px-3 py-1 text-xs font-bold text-brand-700 shadow-sm hover:bg-brand-50"
          >
            {t('shell.updateNow')}
          </button>
        </aside>
      )}

      <div className="mx-auto flex w-full max-w-[1680px] flex-1 items-start">
        {/* Desktop Persistent Sidebar */}
        <SidebarNav />

        {/* Mobile Sidebar Overlay */}
        {mobileMenuOpen && (
          <Dialog
            open
            onClose={() => setMobileMenuOpen(false)}
            title={t('nav.more')}
            className="workspace-menu-sheet md:hidden"
          >
            <SidebarNav inDrawer onNavigate={() => setMobileMenuOpen(false)} />
          </Dialog>
        )}

        {/* Main Content Area */}
        <div className="workspace-content flex min-w-0 flex-1 flex-col">
          <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />

          <main
            role="main"
            className="mx-auto w-full min-w-0 max-w-content flex-1 px-3 pb-8 pt-5 sm:px-5 lg:px-7"
          >
            {children}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <MobileNav menuOpen={mobileMenuOpen} onOpenMenu={() => setMobileMenuOpen(true)} />
    </div>
  );
}

export default AppShell;
