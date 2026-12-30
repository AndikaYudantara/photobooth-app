// 4R (4x6 in) at 300 dpi.
const LONG = 1800;
const SHORT = 1200;
const PAD = 40;
const GAP = 30;

function grid(width, height, columns, rows) {
  const w = Math.floor((width - PAD * 2 - GAP * (columns - 1)) / columns);
  const h = Math.floor((height - PAD * 2 - GAP * (rows - 1)) / rows);
  const cells = [];
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++)
      cells.push({
        x: PAD + column * (w + GAP),
        y: PAD + row * (h + GAP),
        w,
        h,
      });
  return cells;
}

function layout(id, label, orientation, columns, rows) {
  const landscape = orientation === 'landscape';
  const width = landscape ? LONG : SHORT;
  const height = landscape ? SHORT : LONG;
  return {
    id,
    label,
    orientation,
    width,
    height,
    count: columns * rows,
    cells: grid(width, height, columns, rows),
  };
}

export const LAYOUTS = [
  layout('landscape-1', '1 photo', 'landscape', 1, 1),
  layout('landscape-4', '4 photos (2x2)', 'landscape', 2, 2),
  layout('portrait-2', '2 photos (1x2)', 'portrait', 1, 2),
  layout('portrait-3', '3 photos (1x3)', 'portrait', 1, 3),
];

export const FILTERS = [
  { id: 'none', label: 'Original', css: 'none' },
  { id: 'bw', label: 'B&W', css: 'grayscale(1) contrast(1.1)' },
  { id: 'sepia', label: 'Sepia', css: 'sepia(0.8)' },
  {
    id: 'warm',
    label: 'Warm',
    css: 'sepia(0.25) saturate(1.3) brightness(1.03)',
  },
  {
    id: 'cool',
    label: 'Cool',
    css: 'hue-rotate(12deg) saturate(1.1) brightness(1.03)',
  },
  { id: 'vivid', label: 'Vivid', css: 'saturate(1.6) contrast(1.1)' },
];

export const TIMER_OPTIONS = [0, 3, 5, 10];

export const findLayout = (id) => LAYOUTS.find((item) => item.id === id);
export const findFilter = (id) => FILTERS.find((item) => item.id === id);
