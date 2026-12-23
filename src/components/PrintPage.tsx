import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Bookmark, Box } from 'lucide-react';
import {
  ACCORDION_ITEMS,
  formatMoney,
  FRAME_OPTIONS,
  PAPER_OPTIONS,
  PRINTS,
  SIGNATURE_OPTIONS,
  SIZE_OPTIONS,
  type CurrencyCode,
  type FrameOption,
} from '../data/prints';
import { CropImage } from './CropImage';
import type { ScreenRect } from './SilkRoomCanvas';

export interface PrintSelection {
  paper: string;
  size: string;
  signature: string;
  frame: FrameOption['id'];
  qty: number;
}

export interface PrintPageHandle {
  getImageRect: () => ScreenRect | null;
  scrollToTop: (smooth: boolean) => void;
}

interface PrintPageProps {
  open: boolean;
  printIndex: number;
  currency: CurrencyCode;
  hideImageDuringFly: boolean;
  detailsRevealed: boolean;
  isSaved: boolean;
  onToggleSave: (printIndex: number) => void;
  onOpenRoomPreview: (printIndex: number) => void;
  onAddToBag: (printIndex: number, selection: PrintSelection) => void;
  onSelectCollectionPrint: (printIndex: number, rect: ScreenRect) => void;
}

export const PrintPage = forwardRef<PrintPageHandle, PrintPageProps>(
  function PrintPage(
    {
      open,
      printIndex,
      currency,
      hideImageDuringFly,
      detailsRevealed,
      isSaved,
      onToggleSave,
      onOpenRoomPreview,
      onAddToBag,
      onSelectCollectionPrint,
    },
    ref
  ) {
    const pageRef = useRef<HTMLElement>(null);
    const frameRef = useRef<HTMLDivElement>(null);

    const [paper, setPaper] = useState<string>(PAPER_OPTIONS[0]);
    const [size, setSize] = useState<string>(SIZE_OPTIONS[1]);
    const [signature, setSignature] = useState<string>(SIGNATURE_OPTIONS[0]);
    const [frame, setFrame] = useState<FrameOption['id']>('unframed');
    const [qty, setQty] = useState<number>(1);
    const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({});

    useEffect(() => {
      setQty(1);
    }, [printIndex]);

    useImperativeHandle(ref, () => ({
      getImageRect: () => {
        const el = frameRef.current;
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { left: r.left, top: r.top, width: r.width, height: r.height };
      },
      scrollToTop: (smooth: boolean) => {
        pageRef.current?.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
      },
    }));

    const print = PRINTS[((printIndex % 9) + 9) % 9];
    const collectionPrints = [0, 1, 2, 3].map(
      (offset) => PRINTS[(print.index + offset) % 9]
    );

    const toggleAccordion = (id: string) => {
      setOpenAccordions((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    const currentFrameLabel =
      FRAME_OPTIONS.find((f) => f.id === frame)?.label ?? 'Unframed';

    return (
      <section
        id="page"
        ref={pageRef}
        className={open ? 'open' : ''}
        aria-hidden={!open}
        aria-label={`${print.title} product page`}
      >
        <div className="page-wrap">
          <div className="page-left">
            <div className="page-sticky">
              <div
                ref={frameRef}
                className={`page-print-frame ${hideImageDuringFly ? 'hidden-during-fly' : ''}`}
              >
                <CropImage
                  printIndex={print.index}
                  className="w-full h-full"
                  alt={`${print.title} by ${print.artist}`}
                />
              </div>

              <div
                className={`page-meta-row ${detailsRevealed ? 'revealed' : ''}`}
              >
                <span>1/1</span>
                <button
                  type="button"
                  className="page-meta-action"
                  onClick={() => onOpenRoomPreview(print.index)}
                >
                  <Box className="page-meta-icon" strokeWidth={1.5} />
                  <span>View in room</span>
                </button>
                <button
                  type="button"
                  className="page-meta-action"
                  onClick={() => onToggleSave(print.index)}
                  aria-label={isSaved ? 'Remove bookmark' : 'Bookmark print'}
                  aria-pressed={isSaved}
                >
                  <Bookmark
                    className="page-meta-icon"
                    strokeWidth={1.5}
                    fill={isSaved ? 'currentColor' : 'none'}
                  />
                </button>
              </div>
            </div>
          </div>

          <div className={`page-right ${detailsRevealed ? 'revealed' : ''}`}>
            <h2 className="page-title">{print.title}</h2>
            <p className="page-artist">{print.artist}</p>
            <p className="page-desc">{print.description}</p>
            <p className="page-price">{formatMoney(print.price, currency)}</p>
            <p className="page-tax">
              Prices include VAT. Shipping calculated at checkout.
            </p>

            <div className="option-groups">
              <div>
                <p className="option-label">
                  Paper <span>{paper}</span>
                </p>
                <div className="option-chips">
                  {PAPER_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`option-chip ${paper === opt ? 'selected' : ''}`}
                      onClick={() => setPaper(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="option-label">
                  Size <span>{size}</span>
                </p>
                <div className="option-chips">
                  {SIZE_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`option-chip ${size === opt ? 'selected' : ''}`}
                      onClick={() => setSize(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="option-label">
                  Signature <span>{signature}</span>
                </p>
                <div className="option-chips">
                  {SIGNATURE_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`option-chip ${signature === opt ? 'selected' : ''}`}
                      onClick={() => setSignature(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="option-label">
                  Frame <span>{currentFrameLabel}</span>
                </p>
                <div className="frame-chips">
                  {FRAME_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`frame-chip ${frame === opt.id ? 'selected' : ''}`}
                      onClick={() => setFrame(opt.id)}
                    >
                      <div className={`frame-thumb ${opt.id}`}>
                        <CropImage
                          printIndex={print.index}
                          className="w-full h-full"
                        />
                      </div>
                      <span className="frame-chip-label">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="buy-row">
              <div className="qty-stepper" aria-label="Quantity">
                <button
                  type="button"
                  className="qty-btn"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <span>{qty}</span>
                <button
                  type="button"
                  className="qty-btn"
                  onClick={() => setQty((q) => Math.min(9, q + 1))}
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
              <button
                type="button"
                className="add-btn"
                onClick={() =>
                  onAddToBag(print.index, { paper, size, signature, frame, qty })
                }
              >
                ADD TO BAG
              </button>
            </div>

            <div className="accordions">
              {ACCORDION_ITEMS.map((item) => {
                const isOpen = !!openAccordions[item.id];
                return (
                  <div
                    key={item.id}
                    className={`acc-item ${isOpen ? 'open' : ''}`}
                  >
                    <button
                      type="button"
                      className="acc-trigger"
                      aria-expanded={isOpen}
                      onClick={() => toggleAccordion(item.id)}
                    >
                      <span>{item.title}</span>
                      <span className="acc-plus" aria-hidden="true">
                        +
                      </span>
                    </button>
                    <div className="acc-panel">
                      <div className="acc-panel-inner">
                        <p className="acc-body">{item.body}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div
          className={`collection-band ${detailsRevealed ? 'revealed' : ''}`}
        >
          <h3 className="collection-heading">GET THE COLLECTION</h3>
          <div className="collection-row">
            {collectionPrints.map((item) => (
              <button
                key={item.id}
                type="button"
                className="print-card"
                onClick={(e) => {
                  const media = e.currentTarget.querySelector('.print-card-media');
                  const r = (media ?? e.currentTarget).getBoundingClientRect();
                  onSelectCollectionPrint(item.index, {
                    left: r.left,
                    top: r.top,
                    width: r.width,
                    height: r.height,
                  });
                }}
              >
                <div className="print-card-media">
                  <CropImage
                    printIndex={item.index}
                    className="w-full h-full"
                    alt={`${item.title} by ${item.artist}`}
                  />
                </div>
                <span className="print-card-title">{item.title}</span>
                <span className="print-card-artist">{item.artist}</span>
                <span className="print-card-price">
                  {formatMoney(item.price, currency)}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  }
);
