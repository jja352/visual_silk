import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BagDrawer, type BagItem } from './components/BagDrawer';
import { CropImage } from './components/CropImage';
import { GalleryHUD } from './components/GalleryHUD';
import { ListView } from './components/ListView';
import { NavBar, type NavSectionKey } from './components/NavBar';
import {
  PrintPage,
  type PrintPageHandle,
  type PrintSelection,
} from './components/PrintPage';
import {
  SilkRoomCanvas,
  type ScreenRect,
  type SilkRoomHandle,
} from './components/SilkRoomCanvas';
import {
  formatMoney,
  getDomCropStyle,
  prefersReducedMotion,
  PRINTS,
  type CurrencyCode,
} from './data/prints';

type ViewMode = 'gallery' | 'list' | 'page';

const STORAGE_BAG_KEY = 'satinade_bag_v1';
const STORAGE_SAVED_KEY = 'satinade_saved_v1';

const SECTION_COPY: Record<
  Exclude<NavSectionKey, 'wishlist'>,
  { title: string; paragraphs: string[] }
> = {
  info: {
    title: 'ABOUT SATINADE',
    paragraphs: [
      'The Silk Room brings together nine archival couture gouache studies presented inside a continuous curved gallery passage.',
      'Each edition is printed to order on acid-free matte stock, cotton rag, or post-consumer recycled paper with soft pigment inks.',
    ],
  },
  auctions: {
    title: 'AUCTIONS & EDITIONS',
    paragraphs: [
      'Seasonal signed and numbered proofs are released quarterly through private studio allocation.',
      'Current prints remain open in archival edition across A3, A2, A1, and A0 formats.',
    ],
  },
  help: {
    title: 'CLIENT SERVICES',
    paragraphs: [
      'Unframed prints ship rolled in rigid archival tubes within 3–5 working days. Framed editions dispatch flat within 7–10 working days.',
      'Unframed prints may be returned within 30 days in their original packaging. Signed editions are final sale.',
    ],
  },
  account: {
    title: 'COLLECTOR ARCHIVE',
    paragraphs: [
      'Your shopping bag and bookmarked prints are stored locally in this browser for effortless return visits to The Silk Room.',
    ],
  },
};

function loadInitialBag(): BagItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_BAG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadInitialSaved(): number[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const roomRef = useRef<SilkRoomHandle>(null);
  const printPageRef = useRef<PrintPageHandle>(null);
  const revealTimerRef = useRef<number | null>(null);
  const activeFlyerRef = useRef<HTMLDivElement | null>(null);

  const [view, setView] = useState<ViewMode>('gallery');
  const [introStarted, setIntroStarted] = useState(false);
  const [focused, setFocused] = useState(false);
  const [currentPrintIndex, setCurrentPrintIndex] = useState(0);
  const [lastPrintIndex, setLastPrintIndex] = useState(0);

  const [hideImageDuringFly, setHideImageDuringFly] = useState(false);
  const [detailsRevealed, setDetailsRevealed] = useState(false);

  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [bagItems, setBagItems] = useState<BagItem[]>(loadInitialBag);
  const [bagOpen, setBagOpen] = useState(false);
  const [newlyAddedKey, setNewlyAddedKey] = useState<string | null>(null);
  const [checkoutDone, setCheckoutDone] = useState(false);

  const [savedIndices, setSavedIndices] = useState<number[]>(loadInitialSaved);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSection, setActiveSection] = useState<NavSectionKey | null>(null);
  const [roomPreviewIndex, setRoomPreviewIndex] = useState<number | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_BAG_KEY, JSON.stringify(bagItems));
    } catch {
      // ignore storage quota errors
    }
  }, [bagItems]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(savedIndices));
    } catch {
      // ignore
    }
  }, [savedIndices]);

  const clearFlyerAndTimer = useCallback(() => {
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    if (activeFlyerRef.current) {
      activeFlyerRef.current.remove();
      activeFlyerRef.current = null;
    }
  }, []);

  const launchPrintTransition = useCallback(
    (printIndex: number, fromRect: ScreenRect | null, fromCollection = false) => {
      clearFlyerAndTimer();
      const reduced = prefersReducedMotion();

      setCurrentPrintIndex(printIndex);
      setLastPrintIndex(printIndex);
      setView('page');
      setDetailsRevealed(reduced);
      setHideImageDuringFly(!reduced && fromRect !== null);

      if (fromCollection) {
        printPageRef.current?.scrollToTop(!reduced);
      } else {
        printPageRef.current?.scrollToTop(false);
      }

      if (!reduced && fromRect) {
        const flyer = document.createElement('div');
        flyer.className = 'print-flyer';
        const cropStyle = getDomCropStyle(
          printIndex,
          fromRect.width,
          fromRect.height
        );
        flyer.style.left = `${fromRect.left}px`;
        flyer.style.top = `${fromRect.top}px`;
        flyer.style.width = `${fromRect.width}px`;
        flyer.style.height = `${fromRect.height}px`;
        flyer.style.backgroundImage = cropStyle.backgroundImage;
        flyer.style.backgroundSize = cropStyle.backgroundSize;
        flyer.style.backgroundPosition = cropStyle.backgroundPosition;
        flyer.style.backgroundRepeat = 'no-repeat';
        document.body.appendChild(flyer);
        activeFlyerRef.current = flyer;

        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const targetRect = printPageRef.current?.getImageRect();
            if (!targetRect || !activeFlyerRef.current) {
              flyer.remove();
              activeFlyerRef.current = null;
              setHideImageDuringFly(false);
              return;
            }
            const dx = targetRect.left - fromRect.left;
            const dy = targetRect.top - fromRect.top;
            const sx = targetRect.width / Math.max(1, fromRect.width);
            const sy = targetRect.height / Math.max(1, fromRect.height);

            const anim = flyer.animate(
              [
                { transform: 'translate(0px, 0px) scale(1, 1)' },
                {
                  transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
                },
              ],
              {
                duration: 300,
                easing: 'cubic-bezier(.25,.75,.25,1)',
                fill: 'forwards',
              }
            );
            anim.onfinish = () => {
              flyer.remove();
              if (activeFlyerRef.current === flyer) {
                activeFlyerRef.current = null;
              }
              setHideImageDuringFly(false);
            };
          });
        });
      }

      if (reduced) {
        setDetailsRevealed(true);
        setHideImageDuringFly(false);
      } else {
        revealTimerRef.current = window.setTimeout(() => {
          setDetailsRevealed(true);
          revealTimerRef.current = null;
        }, 1000);
      }
    },
    [clearFlyerAndTimer]
  );

  const handleGoGallery = useCallback(() => {
    clearFlyerAndTimer();
    const comingFromOverlay = view !== 'gallery';
    setView('gallery');
    setSearchOpen(false);
    setActiveSection(null);
    setRoomPreviewIndex(null);
    if (comingFromOverlay) {
      roomRef.current?.focusNearestPrint(lastPrintIndex);
    }
  }, [clearFlyerAndTimer, view, lastPrintIndex]);

  const handleGoList = useCallback(() => {
    clearFlyerAndTimer();
    setView('list');
    setSearchOpen(false);
    setActiveSection(null);
    setRoomPreviewIndex(null);
  }, [clearFlyerAndTimer]);

  const handleFocusChange = useCallback(
    (isFocused: boolean, printIdx: number | null) => {
      setFocused(isFocused);
      if (isFocused && printIdx !== null) {
        setLastPrintIndex(printIdx);
      }
    },
    []
  );

  const handleOpenFromRoom = useCallback(
    (printIndex: number, rect: ScreenRect) => {
      launchPrintTransition(printIndex, rect, false);
    },
    [launchPrintTransition]
  );

  const handleAddToBag = useCallback(
    (printIndex: number, selection: PrintSelection) => {
      const key = `${printIndex}__${selection.size}`;
      const ts = Date.now();
      setCheckoutDone(false);
      setNewlyAddedKey(key);
      setBagItems((prev) => {
        const existing = prev.find((i) => i.key === key);
        if (existing) {
          return prev.map((i) =>
            i.key === key
              ? { ...i, qty: Math.min(99, i.qty + selection.qty), addedAt: ts }
              : i
          );
        }
        return [
          ...prev,
          {
            key,
            printIndex,
            size: selection.size,
            qty: selection.qty,
            addedAt: ts,
          },
        ];
      });
      setBagOpen(true);
    },
    []
  );

  const handleUpdateQty = useCallback((key: string, delta: number) => {
    setCheckoutDone(false);
    setNewlyAddedKey(null);
    setBagItems((prev) =>
      prev
        .map((item) =>
          item.key === key ? { ...item, qty: item.qty + delta } : item
        )
        .filter((item) => item.qty > 0)
    );
  }, []);

  const handleRemoveItem = useCallback((key: string) => {
    setCheckoutDone(false);
    setNewlyAddedKey(null);
    setBagItems((prev) => prev.filter((item) => item.key !== key));
  }, []);

  const handleCheckout = useCallback(() => {
    setCheckoutDone(true);
    setBagItems([]);
  }, []);

  const handleToggleSave = useCallback((idx: number) => {
    setSavedIndices((prev) =>
      prev.includes(idx) ? prev.filter((v) => v !== idx) : [...prev, idx]
    );
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }

      if (e.key === 'Escape') {
        if (roomPreviewIndex !== null) {
          setRoomPreviewIndex(null);
          return;
        }
        if (searchOpen) {
          setSearchOpen(false);
          return;
        }
        if (activeSection !== null) {
          setActiveSection(null);
          return;
        }
        if (bagOpen) {
          setBagOpen(false);
          return;
        }
        if (view !== 'gallery') {
          handleGoGallery();
          return;
        }
        if (roomRef.current?.isFocused()) {
          roomRef.current.stepBack();
        }
        return;
      }

      if (
        view === 'gallery' &&
        !bagOpen &&
        !searchOpen &&
        activeSection === null &&
        roomPreviewIndex === null
      ) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          roomRef.current?.step(1);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          roomRef.current?.step(-1);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeSection,
    bagOpen,
    handleGoGallery,
    roomPreviewIndex,
    searchOpen,
    view,
  ]);

  useEffect(() => {
    return () => clearFlyerAndTimer();
  }, [clearFlyerAndTimer]);

  const bagCount = useMemo(
    () => bagItems.reduce((sum, item) => sum + item.qty, 0),
    [bagItems]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return PRINTS;
    return PRINTS.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.artist.toLowerCase().includes(q) ||
        String(p.year).includes(q)
    );
  }, [searchQuery]);

  return (
    <>
      <NavBar
        solid={view !== 'gallery'}
        introStarted={introStarted}
        activeView={view}
        currency={currency}
        bagCount={bagCount}
        onGoGallery={handleGoGallery}
        onGoList={handleGoList}
        onOpenSearch={() => setSearchOpen(true)}
        onChangeCurrency={setCurrency}
        onOpenBag={() => {
          setCheckoutDone(false);
          setBagOpen(true);
        }}
        onOpenSection={(section) => setActiveSection(section)}
      />

      <SilkRoomCanvas
        ref={roomRef}
        suspended={view !== 'gallery' || searchOpen || activeSection !== null}
        onFocusChange={handleFocusChange}
        onOpenPrint={handleOpenFromRoom}
        onReady={() => setIntroStarted(true)}
      />

      <GalleryHUD
        concealed={view !== 'gallery'}
        focused={focused}
        introStarted={introStarted}
        activeView={view === 'list' ? 'list' : 'gallery'}
        onPrev={() => roomRef.current?.step(-1)}
        onNext={() => roomRef.current?.step(1)}
        onSelectView={(target) => {
          if (target === 'list') handleGoList();
          else handleGoGallery();
        }}
      />

      <PrintPage
        ref={printPageRef}
        open={view === 'page'}
        printIndex={currentPrintIndex}
        currency={currency}
        hideImageDuringFly={hideImageDuringFly}
        detailsRevealed={detailsRevealed}
        isSaved={savedIndices.includes(currentPrintIndex)}
        onToggleSave={handleToggleSave}
        onOpenRoomPreview={(idx) => setRoomPreviewIndex(idx)}
        onAddToBag={handleAddToBag}
        onSelectCollectionPrint={(idx, rect) =>
          launchPrintTransition(idx, rect, true)
        }
      />

      <ListView
        open={view === 'list'}
        currency={currency}
        onSelectPrint={(idx, rect) => launchPrintTransition(idx, rect, false)}
      />

      <BagDrawer
        open={bagOpen}
        items={bagItems}
        newlyAddedKey={newlyAddedKey}
        currency={currency}
        checkoutDone={checkoutDone}
        onClose={() => setBagOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onCheckout={handleCheckout}
      />

      {/* Search Modal */}
      {searchOpen && (
        <div
          className="modal-overlay"
          onClick={() => setSearchOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Search prints"
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2 className="modal-title">SEARCH ARCHIVE</h2>
              <button
                type="button"
                className="drawer-close"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
              >
                ×
              </button>
            </div>
            <input
              type="search"
              autoFocus
              className="search-input"
              placeholder="Title, artist, or year…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <div className="search-results">
              {searchResults.length === 0 ? (
                <p
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '11px',
                    color: 'var(--ink-60)',
                    padding: '16px 0',
                  }}
                >
                  No matching prints found.
                </p>
              ) : (
                searchResults.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="search-result-row"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery('');
                      launchPrintTransition(p.index, null, false);
                    }}
                  >
                    <div style={{ width: 42, aspectRatio: '3 / 4', flexShrink: 0 }}>
                      <CropImage printIndex={p.index} className="w-full h-full" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '15px', fontWeight: 500 }}>
                        {p.title}
                      </div>
                      <div style={{ fontSize: '13px', fontStyle: 'italic' }}>
                        {p.artist}
                      </div>
                    </div>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '11px',
                        color: 'var(--ink-60)',
                      }}
                    >
                      {formatMoney(p.price, currency)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Info / Auctions / Help / Account / Saved Modal */}
      {activeSection && (
        <div
          className="modal-overlay"
          onClick={() => setActiveSection(null)}
          role="dialog"
          aria-modal="true"
          aria-label={
            activeSection === 'wishlist'
              ? 'Saved prints'
              : SECTION_COPY[activeSection].title
          }
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2 className="modal-title">
                {activeSection === 'wishlist'
                  ? 'SAVED PRINTS'
                  : SECTION_COPY[activeSection].title}
              </h2>
              <button
                type="button"
                className="drawer-close"
                onClick={() => setActiveSection(null)}
                aria-label="Close modal"
              >
                ×
              </button>
            </div>

            {activeSection === 'wishlist' ? (
              savedIndices.length === 0 ? (
                <p
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '11px',
                    color: 'var(--ink-60)',
                    letterSpacing: '0.08em',
                  }}
                >
                  NO BOOKMARKED PRINTS YET.
                </p>
              ) : (
                <div className="search-results">
                  {savedIndices.map((idx) => {
                    const p = PRINTS[idx];
                    if (!p) return null;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className="search-result-row"
                        onClick={() => {
                          setActiveSection(null);
                          launchPrintTransition(p.index, null, false);
                        }}
                      >
                        <div
                          style={{ width: 42, aspectRatio: '3 / 4', flexShrink: 0 }}
                        >
                          <CropImage printIndex={p.index} className="w-full h-full" />
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: '15px', fontWeight: 500 }}>
                            {p.title}
                          </div>
                          <div style={{ fontSize: '13px', fontStyle: 'italic' }}>
                            {p.artist}
                          </div>
                        </div>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '11px',
                            color: 'var(--ink-60)',
                          }}
                        >
                          {formatMoney(p.price, currency)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {SECTION_COPY[activeSection].paragraphs.map((text, idx) => (
                  <p
                    key={idx}
                    style={{
                      margin: 0,
                      fontSize: '15px',
                      lineHeight: 1.6,
                      color: 'var(--ink-60)',
                    }}
                  >
                    {text}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* View in Room Modal */}
      {roomPreviewIndex !== null && (
        <div
          className="modal-overlay"
          onClick={() => setRoomPreviewIndex(null)}
          role="dialog"
          aria-modal="true"
          aria-label="View in room"
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2 className="modal-title">
                {PRINTS[roomPreviewIndex]?.title} — IN ROOM
              </h2>
              <button
                type="button"
                className="drawer-close"
                onClick={() => setRoomPreviewIndex(null)}
                aria-label="Close room preview"
              >
                ×
              </button>
            </div>
            <div className="room-preview-wall">
              <div className="room-preview-frame">
                <CropImage
                  printIndex={roomPreviewIndex}
                  className="w-full h-full"
                />
              </div>
              <div className="room-preview-plinth" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
