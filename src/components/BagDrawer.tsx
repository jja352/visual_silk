import { Trash2 } from 'lucide-react';
import { formatMoney, PRINTS, type CurrencyCode } from '../data/prints';
import { CropImage } from './CropImage';

export interface BagItem {
  key: string;
  printIndex: number;
  size: string;
  qty: number;
  addedAt?: number;
}

interface BagDrawerProps {
  open: boolean;
  items: BagItem[];
  newlyAddedKey: string | null;
  currency: CurrencyCode;
  checkoutDone: boolean;
  onClose: () => void;
  onUpdateQty: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onCheckout: () => void;
}

export function BagDrawer({
  open,
  items,
  newlyAddedKey,
  currency,
  checkoutDone,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onCheckout,
}: BagDrawerProps) {
  const subtotalUsd = items.reduce((sum, item) => {
    const p = PRINTS[item.printIndex];
    return sum + (p ? p.price * item.qty : 0);
  }, 0);

  return (
    <>
      <div
        className={`drawer-backdrop ${open ? 'open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`drawer ${open ? 'open' : ''}`}
        aria-hidden={!open}
        aria-label="Shopping bag"
      >
        <div className="drawer-header">
          <h2 className="drawer-title">YOUR BAG</h2>
          <button
            type="button"
            className="drawer-close"
            onClick={onClose}
            aria-label="Close bag"
          >
            ×
          </button>
        </div>

        <div className="drawer-body">
          {items.length === 0 ? (
            <p className="drawer-empty">YOUR BAG IS EMPTY</p>
          ) : (
            items.map((item) => {
              const p = PRINTS[item.printIndex];
              if (!p) return null;
              const shouldAnimate = item.key === newlyAddedKey;
              return (
                <div
                  key={`${item.key}-${shouldAnimate ? item.addedAt ?? 0 : 'static'}`}
                  className={`drawer-item ${shouldAnimate ? 'animate-in' : ''}`}
                >
                  <div className="drawer-thumb">
                    <CropImage
                      printIndex={p.index}
                      className="w-full h-full"
                      alt={`${p.title} by ${p.artist}`}
                    />
                  </div>
                  <div className="drawer-item-info">
                    <div className="drawer-item-top">
                      <p className="drawer-item-title">{p.title}</p>
                      <span className="drawer-item-price">
                        {formatMoney(p.price * item.qty, currency, false)}
                      </span>
                    </div>
                    <p className="drawer-item-artist">{p.artist}</p>
                    <p className="drawer-item-meta">{item.size}</p>
                    <div className="drawer-item-actions">
                      <div className="drawer-qty" aria-label="Item quantity">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.key, -1)}
                          aria-label="Decrease quantity"
                        >
                          −
                        </button>
                        <span>{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.key, 1)}
                          aria-label="Increase quantity"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        className="drawer-trash"
                        onClick={() => onRemoveItem(item.key)}
                        aria-label={`Remove ${p.title}`}
                      >
                        <Trash2 size={14} strokeWidth={1.6} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="drawer-footer">
          <div className="drawer-subtotal-row">
            <span>Subtotal</span>
            <span className="drawer-subtotal-val">
              {formatMoney(subtotalUsd, currency)}
            </span>
          </div>
          <button
            type="button"
            className="checkout-btn"
            disabled={items.length === 0}
            onClick={onCheckout}
          >
            CHECKOUT →
          </button>
          {checkoutDone && (
            <p className="drawer-confirmation">
              ORDER RECEIVED — PREPARED IN ARCHIVAL TUBE
            </p>
          )}
        </div>
      </aside>
    </>
  );
}
