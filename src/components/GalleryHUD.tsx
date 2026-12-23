import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { isSmallScreen, SMALL_SCREEN_QUERY } from '../data/prints';

interface GalleryHUDProps {
  concealed: boolean;
  focused: boolean;
  introStarted: boolean;
  activeView: 'gallery' | 'list';
  onPrev: () => void;
  onNext: () => void;
  onSelectView: (view: 'gallery' | 'list') => void;
}

export function GalleryHUD({
  concealed,
  focused,
  introStarted,
  activeView,
  onPrev,
  onNext,
  onSelectView,
}: GalleryHUDProps) {
  const headlineRowRef = useRef<HTMLDivElement>(null);
  const headlineRef = useRef<HTMLHeadingElement>(null);
  const [linkLeft, setLinkLeft] = useState<number | null>(null);

  const measureLinkOffset = useCallback(() => {
    if (isSmallScreen()) {
      setLinkLeft(null);
      return;
    }
    const rowEl = headlineRowRef.current;
    const hEl = headlineRef.current;
    if (!rowEl || !hEl) return;
    const rowRect = rowEl.getBoundingClientRect();
    const hRect = hEl.getBoundingClientRect();
    const u = Math.min(window.innerWidth / 1440, window.innerHeight / 900);
    setLinkLeft(hRect.right - rowRect.left + 26 * u);
  }, []);

  useLayoutEffect(() => {
    measureLinkOffset();
  }, [measureLinkOffset, introStarted]);

  useEffect(() => {
    const mq = window.matchMedia(SMALL_SCREEN_QUERY);
    window.addEventListener('resize', measureLinkOffset);
    mq.addEventListener('change', measureLinkOffset);
    document.fonts.ready.then(measureLinkOffset);
    const raf = requestAnimationFrame(measureLinkOffset);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measureLinkOffset);
      mq.removeEventListener('change', measureLinkOffset);
    };
  }, [measureLinkOffset]);

  return (
    <div
      className={`gui ${concealed ? 'concealed' : ''} ${introStarted ? 'intro-started' : ''}`}
    >
      <div className="gui-arrows">
        <button
          type="button"
          className="gui-arrow-btn"
          onClick={onPrev}
          aria-label="Previous print"
        >
          <ArrowLeft className="gui-arrow-svg" strokeWidth={1.6} />
        </button>
        <button
          type="button"
          className="gui-arrow-btn"
          onClick={onNext}
          aria-label="Next print"
        >
          <ArrowRight className="gui-arrow-svg" strokeWidth={1.6} />
        </button>
      </div>

      <div className="gui-hint">
        <span className="mask-line">
          <span className="mask-inner" style={{ '--i': 0 } as React.CSSProperties}>
            {focused ? 'Click the painting to open it' : 'Scroll or drag to walk round'}
          </span>
        </span>
        <span className="mask-line">
          <span className="mask-inner" style={{ '--i': 1 } as React.CSSProperties}>
            {focused ? 'Esc or click away to step back' : 'Click a painting to look closer'}
          </span>
        </span>
      </div>

      <div className="gui-toggle" role="tablist" aria-label="Gallery view mode">
        <button
          type="button"
          role="tab"
          aria-selected={activeView === 'gallery'}
          className={`gui-toggle-btn ${activeView === 'gallery' ? 'active' : ''}`}
          onClick={() => onSelectView('gallery')}
        >
          GALLERY
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeView === 'list'}
          className={`gui-toggle-btn ${activeView === 'list' ? 'active' : ''}`}
          onClick={() => onSelectView('list')}
        >
          LIST
        </button>
      </div>

      <div className="gui-caption">
        <p className="gui-kicker">
          <span className="mask-line">
            <span className="mask-inner" style={{ '--i': 2 } as React.CSSProperties}>
              YOU ARE WALKING PAST
            </span>
          </span>
        </p>

        <div className="gui-headline-row" ref={headlineRowRef}>
          <span className="mask-line">
            <span className="mask-inner" style={{ '--i': 3 } as React.CSSProperties}>
              <h1 className="gui-headline" ref={headlineRef}>
                <span className="gui-headline-word">THE SILK </span>
                <span className="gui-headline-word break-sm">ROOM</span>
              </h1>
            </span>
          </span>

          <button
            type="button"
            className="gui-enter-link"
            style={linkLeft !== null ? { left: `${linkLeft}px` } : undefined}
            onClick={() => onSelectView('list')}
          >
            <span className="mask-line">
              <span className="mask-inner" style={{ '--i': 4 } as React.CSSProperties}>
                ENTER THE COLLECTION →
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
