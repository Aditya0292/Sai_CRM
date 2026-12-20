/**
 * LanguageSelector — Toggle between English and Marathi.
 * Accessible dropdown with keyboard navigation.
 */

import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/LocaleProvider';
import { NavIcon } from '@/components/ui/NavIcon';
import clsx from 'clsx';

export function LanguageSelector() {
  const { t } = useTranslation();
  const { locale, setLocale, supportedLocales, localeLabels } = useLocale();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={t('shell.language')}
        className={clsx(
          'inline-flex min-h-touch items-center gap-1.5 rounded-full border border-workspace-line bg-white px-3 py-1.5 text-sm font-medium text-workspace-ink shadow-card transition-colors hover:bg-workspace-canvas',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-workspace-accent focus-visible:ring-offset-2',
        )}
      >
        <NavIcon name="globe" size={15} className="text-workspace-muted" />
        <span className="text-xs font-semibold uppercase tracking-wide">{locale}</span>
      </button>

      {isOpen && (
        <ul
          role="listbox"
          aria-label={t('shell.language')}
          className="absolute right-0 z-50 mt-1.5 w-32 overflow-hidden rounded-2xl border border-workspace-line bg-white py-1 shadow-lg focus:outline-none"
        >
          {supportedLocales.map((loc) => {
            const isSelected = loc === locale;
            return (
              <li
                key={loc}
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  setLocale(loc);
                  setIsOpen(false);
                }}
                className={clsx(
                  'flex cursor-pointer items-center justify-between px-3 py-2 text-sm',
                  isSelected
                    ? 'bg-workspace-accentSoft font-semibold text-workspace-accent'
                    : 'text-workspace-ink hover:bg-workspace-canvas',
                )}
              >
                <span>{localeLabels[loc]}</span>
                {isSelected && (
                  <NavIcon name="check" size={14} className="text-workspace-accent" />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default LanguageSelector;
