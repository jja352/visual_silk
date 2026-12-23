import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Heart,
  Search,
  ShoppingBag,
  User,
} from 'lucide-react';
import type { CurrencyCode } from '../data/prints';

export type NavSectionKey = 'info' | 'auctions' | 'help' | 'account' | 'wishlist';

interface NavBarProps {
  solid: boolean;
  introStarted: boolean;
  activeView: 'gallery' | 'list' | 'page';
  currency: CurrencyCode;
  bagCount: number;
  onGoGallery: () => void;
  onGoList: () => void;
  onOpenSearch: () => void;
  onChangeCurrency: (c: CurrencyCode) => void;
  onOpenBag: () => void;
  onOpenSection: (section: NavSectionKey) => void;
}

const CURRENCY_LIST: CurrencyCode[] = ['USD', 'EUR', 'GBP'];

export function NavBar({
  solid,
  introStarted,
  activeView,
  currency,
  bagCount,
  onGoGallery,
  onGoList,
  onOpenSearch,
  onChangeCurrency,
  onOpenBag,
  onOpenSection,
}: NavBarProps) {
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const currRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!currencyOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (currRef.current && !currRef.current.contains(e.target as Node)) {
        setCurrencyOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCurrencyOpen(false);
    };
    window.addEventListener('mousedown', handleClick);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleClick);
      window.removeEventListener('keydown', handleKey);
    };
  }, [currencyOpen]);

  return (
    <header
      className={`nav ${solid ? 'solid' : ''} ${introStarted ? 'intro-started' : ''}`}
    >
      <button
        type="button"
        className="nav-logo nav-item-anim"
        style={{ '--i': 5 } as React.CSSProperties}
        onClick={onGoGallery}
      >
        Satinade
      </button>

      <nav className="nav-links" aria-label="Primary navigation">
        <button
          type="button"
          className={`nav-link nav-item-anim ${activeView === 'gallery' ? 'active' : ''}`}
          style={{ '--i': 6 } as React.CSSProperties}
          onClick={onGoGallery}
        >
          Index
        </button>
        <button
          type="button"
          className={`nav-link nav-item-anim ${activeView === 'list' ? 'active' : ''}`}
          style={{ '--i': 7 } as React.CSSProperties}
          onClick={onGoList}
        >
          Shop
        </button>
        <button
          type="button"
          className="nav-link nav-item-anim"
          style={{ '--i': 8 } as React.CSSProperties}
          onClick={() => onOpenSection('info')}
        >
          Info
        </button>
        <button
          type="button"
          className="nav-link nav-item-anim"
          style={{ '--i': 9 } as React.CSSProperties}
          onClick={() => onOpenSection('auctions')}
        >
          Auctions
        </button>
        <button
          type="button"
          className="nav-link nav-item-anim"
          style={{ '--i': 10 } as React.CSSProperties}
          onClick={() => onOpenSection('help')}
        >
          Help
        </button>
      </nav>

      <div className="nav-right">
        <button
          type="button"
          className="search-pill nav-item-anim"
          style={{ '--i': 11 } as React.CSSProperties}
          onClick={onOpenSearch}
          aria-label="Search prints"
        >
          <Search className="search-pill-icon" strokeWidth={1.6} />
          <span>Search…</span>
          <kbd className="search-pill-kbd">⌘K</kbd>
        </button>

        <div
          className="currency-wrap nav-item-anim"
          style={{ '--i': 12 } as React.CSSProperties}
          ref={currRef}
        >
          <button
            type="button"
            className="currency-pill"
            onClick={() => setCurrencyOpen((o) => !o)}
            aria-haspopup="listbox"
            aria-expanded={currencyOpen}
          >
            <span>{currency}</span>
            <ChevronDown size={8} strokeWidth={2} />
          </button>
          {currencyOpen && (
            <div className="currency-menu" role="listbox" aria-label="Currency">
              {CURRENCY_LIST.map((code) => (
                <button
                  key={code}
                  type="button"
                  role="option"
                  aria-selected={code === currency}
                  className={`currency-option ${code === currency ? 'selected' : ''}`}
                  onClick={() => {
                    onChangeCurrency(code);
                    setCurrencyOpen(false);
                  }}
                >
                  {code}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className="nav-icon-btn nav-hide-sm nav-item-anim"
          style={{ '--i': 13 } as React.CSSProperties}
          onClick={() => onOpenSection('account')}
          aria-label="Account"
        >
          <User className="nav-icon-svg" strokeWidth={1.6} />
        </button>

        <button
          type="button"
          className="nav-icon-btn nav-hide-sm nav-item-anim"
          style={{ '--i': 14 } as React.CSSProperties}
          onClick={() => onOpenSection('wishlist')}
          aria-label="Saved prints"
        >
          <Heart className="nav-icon-svg" strokeWidth={1.6} />
        </button>

        <button
          type="button"
          className="nav-icon-btn nav-bag-btn nav-item-anim"
          style={{ '--i': 15 } as React.CSSProperties}
          onClick={onOpenBag}
          aria-label={`Open bag (${bagCount} items)`}
        >
          <ShoppingBag className="nav-icon-svg" strokeWidth={1.6} />
          {bagCount > 0 && <span className="bag-badge">{bagCount}</span>}
        </button>
      </div>
    </header>
  );
}
