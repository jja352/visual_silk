import { formatMoney, PRINTS, type CurrencyCode } from '../data/prints';
import { CropImage } from './CropImage';
import type { ScreenRect } from './SilkRoomCanvas';

interface ListViewProps {
  open: boolean;
  currency: CurrencyCode;
  onSelectPrint: (printIndex: number, rect: ScreenRect) => void;
}

export function ListView({ open, currency, onSelectPrint }: ListViewProps) {
  return (
    <section
      id="list"
      className={open ? 'open' : ''}
      aria-hidden={!open}
      aria-label="All prints collection"
    >
      <h2 className="list-heading">THE SILK ROOM — ALL PRINTS</h2>
      <div className="list-grid">
        {PRINTS.map((print) => (
          <button
            key={print.id}
            type="button"
            className="print-card"
            onClick={(e) => {
              const media = e.currentTarget.querySelector('.print-card-media');
              const r = (media ?? e.currentTarget).getBoundingClientRect();
              onSelectPrint(print.index, {
                left: r.left,
                top: r.top,
                width: r.width,
                height: r.height,
              });
            }}
          >
            <div className="print-card-media">
              <CropImage
                printIndex={print.index}
                className="w-full h-full"
                alt={`${print.title} by ${print.artist}`}
              />
            </div>
            <span className="print-card-title">{print.title}</span>
            <span className="print-card-artist">{print.artist}</span>
            <span className="print-card-price">
              {formatMoney(print.price, currency)}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
