import { useEffect, useRef, useState } from 'react';
import { getDomCropStyle, PRINTS } from '../data/prints';

interface CropImageProps {
  printIndex: number;
  className?: string;
  alt?: string;
}

export function CropImage({ printIndex, className = '', alt }: CropImageProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const print = PRINTS[((printIndex % 9) + 9) % 9];

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize((prev) =>
          Math.abs(prev.w - rect.width) > 0.25 ||
          Math.abs(prev.h - rect.height) > 0.25
            ? { w: rect.width, h: rect.height }
            : prev
        );
      }
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);

  const cropStyle =
    size.w > 0 && size.h > 0
      ? getDomCropStyle(printIndex, size.w, size.h)
      : undefined;

  return (
    <div
      ref={ref}
      className={`crop-box ${className}`}
      role="img"
      aria-label={alt ?? `${print.title} by ${print.artist}`}
      style={{
        background: `linear-gradient(160deg, #f3ebdd 0%, ${print.accentHex}24 100%)`,
      }}
    >
      {cropStyle && <div className="crop-layer" style={cropStyle} />}
    </div>
  );
}
