export const ARTWORK_SHEET_URL =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261204_135002_1ee3e789-246e-4687-948c-8ac101f1999f.png&w=1744&q=85';

export const SHEET_WIDTH = 1744;
export const SHEET_HEIGHT = 2336;

export const COL_BOUNDS: ReadonlyArray<readonly [number, number]> = [
  [0, 570],
  [587, 1157],
  [1173, 1743],
];

export const ROW_BOUNDS: ReadonlyArray<readonly [number, number]> = [
  [0, 767],
  [781, 1548],
  [1562, 2335],
];

export const CELL_INSET = 6;

export interface CropBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function getPrintCrop(index: number): CropBox {
  const i = ((index % 9) + 9) % 9;
  const col = i % 3;
  const row = Math.floor(i / 3);
  const [colStart, colEnd] = COL_BOUNDS[col];
  const [rowStart, rowEnd] = ROW_BOUNDS[row];
  return {
    x: colStart + CELL_INSET,
    y: rowStart + CELL_INSET,
    w: colEnd - colStart - CELL_INSET * 2,
    h: rowEnd - rowStart - CELL_INSET * 2,
  };
}

export function getDomCropStyle(
  index: number,
  width: number,
  height: number
): {
  backgroundImage: string;
  backgroundSize: string;
  backgroundPosition: string;
  backgroundRepeat: string;
} {
  const crop = getPrintCrop(index);
  const sx = width / crop.w;
  const sy = height / crop.h;
  return {
    backgroundImage: `url("${ARTWORK_SHEET_URL}")`,
    backgroundSize: `${(SHEET_WIDTH * sx).toFixed(2)}px ${(SHEET_HEIGHT * sy).toFixed(2)}px`,
    backgroundPosition: `${(-crop.x * sx).toFixed(2)}px ${(-crop.y * sy).toFixed(2)}px`,
    backgroundRepeat: 'no-repeat',
  };
}

export interface PrintItem {
  index: number;
  id: string;
  title: string;
  artist: string;
  year: number;
  price: number;
  description: string;
  accentHex: string;
}

const DESC_SUFFIX =
  ', sketched in loose couture gouache. Printed on archival paper with a soft matte finish.';

export const PRINTS: PrintItem[] = [
  {
    index: 0,
    id: 'midnight-silk',
    title: 'Midnight Silk',
    artist: 'Céleste Moreau',
    year: 2024,
    price: 65,
    description: `A midnight-blue silk gown with long sleeves and a sweeping skirt${DESC_SUFFIX}`,
    accentHex: '#253147',
  },
  {
    index: 1,
    id: 'rose-satin',
    title: 'Rose Satin',
    artist: 'Ilse Varga',
    year: 2024,
    price: 60,
    description: `A rose satin gown with a high neck and soft pleats${DESC_SUFFIX}`,
    accentHex: '#B9787E',
  },
  {
    index: 2,
    id: 'gold-taffeta',
    title: 'Gold Taffeta',
    artist: 'Anouk Belair',
    year: 2023,
    price: 60,
    description: `A gold taffeta gown catching the light${DESC_SUFFIX}`,
    accentHex: '#B69148',
  },
  {
    index: 3,
    id: 'velvet-hour',
    title: 'Velvet Hour',
    artist: 'Livia Strand',
    year: 2024,
    price: 65,
    description: `A deep burgundy velvet gown with a long train${DESC_SUFFIX}`,
    accentHex: '#5A212B',
  },
  {
    index: 4,
    id: 'pearl-organza',
    title: 'Pearl Organza',
    artist: 'Margaux Dell',
    year: 2023,
    price: 55,
    description: `A pearl-white organza gown, light as air${DESC_SUFFIX}`,
    accentHex: '#D8D1C5',
  },
  {
    index: 5,
    id: 'ink-crepe',
    title: 'Ink Crepe',
    artist: 'Hana Ferro',
    year: 2024,
    price: 60,
    description: `A black crepe gown dissolving into ink splashes${DESC_SUFFIX}`,
    accentHex: '#232022',
  },
  {
    index: 6,
    id: 'saffron-tulle',
    title: 'Saffron Tulle',
    artist: 'Esmé Vale',
    year: 2022,
    price: 55,
    description: `A saffron tulle gown in layered folds${DESC_SUFFIX}`,
    accentHex: '#C78E38',
  },
  {
    index: 7,
    id: 'opera-blue',
    title: 'Opera Blue',
    artist: 'Dora Lindgren',
    year: 2024,
    price: 65,
    description: `An opera-blue gown with a flowing train${DESC_SUFFIX}`,
    accentHex: '#2C4B7A',
  },
  {
    index: 8,
    id: 'last-dance',
    title: 'Last Dance',
    artist: 'Sabine Roux',
    year: 2023,
    price: 60,
    description: `A blush chiffon gown caught mid-twirl${DESC_SUFFIX}`,
    accentHex: '#C99891',
  },
];

export const PAPER_OPTIONS = [
  'Art Paper',
  'Fine Art Paper',
  'Recycled Paper',
] as const;

export const SIZE_OPTIONS = [
  '11.7 × 16.5" (A3)',
  '16.5 × 23.4" (A2)',
  '23.4 × 33.1" (A1)',
  '33.1 × 46.8" (A0)',
] as const;

export const SIGNATURE_OPTIONS = ['Unsigned', 'Signed and Numbered'] as const;

export interface FrameOption {
  id: 'unframed' | 'classic' | 'canvas';
  label: string;
}

export const FRAME_OPTIONS: FrameOption[] = [
  { id: 'unframed', label: 'Unframed' },
  { id: 'classic', label: 'Classic Frame' },
  { id: 'canvas', label: 'Framed Canvas' },
];

export const ACCORDION_ITEMS = [
  {
    id: 'paper',
    title: 'Paper & Sizes',
    body: 'Art Paper is a smooth 200 gsm matte stock. Fine Art Paper is a 310 gsm cotton rag with a soft texture. Recycled Paper is 100% post-consumer fibre.',
  },
  {
    id: 'delivery',
    title: 'Delivery Info',
    body: 'Prints are made to order and ship rolled in a tube within 3–5 working days. Framed pieces ship flat within 7–10 working days.',
  },
  {
    id: 'returns',
    title: 'Returns Policy',
    body: 'Unframed prints can be returned within 30 days in their original tube. Signed editions are final sale.',
  },
] as const;

export type CurrencyCode = 'USD' | 'EUR' | 'GBP';

export const CURRENCIES: Record<CurrencyCode, { symbol: string; rate: number }> = {
  USD: { symbol: '$', rate: 1 },
  EUR: { symbol: '€', rate: 0.92 },
  GBP: { symbol: '£', rate: 0.79 },
};

export function formatMoney(
  usdAmount: number,
  currency: CurrencyCode,
  spaced = true
): string {
  const { symbol, rate } = CURRENCIES[currency];
  const converted = Math.round(usdAmount * rate);
  return spaced ? `${symbol} ${converted}.00` : `${symbol}${converted}.00`;
}

export const SMALL_SCREEN_QUERY =
  '(max-width: 819px), (orientation: portrait) and (max-width: 1100px), (orientation: landscape) and (max-height: 500px)';

export function isSmallScreen(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(SMALL_SCREEN_QUERY).matches;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
