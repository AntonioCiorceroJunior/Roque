const ZOOM = 1.022;
export function portrait(index) {
  const i = Number.isInteger(index) && index >= 0 && index <= 56 ? index + 0 : 0;
  const atlas = i < 48 ? Math.floor(i / 16) : 3;
  const local = i < 48 ? i % 16 : i - 48;
  const n = i < 48 ? 4 : 3;
  const col = local % n;
  const row = Math.floor(local / n);
  const size = (n * 100 * ZOOM).toFixed(1);
  const denom = n * ZOOM - 1;
  const x = ((((col + 0.5) * ZOOM - 0.5) / denom) * 100).toFixed(4);
  const y = ((((row + 0.5) * ZOOM - 0.5) / denom) * 100).toFixed(4);
  return `<span class="roque-portrait" aria-hidden="true" style="display:inline-block;width:100%;height:100%;vertical-align:middle;flex-shrink:0;background-image:url('./ui/portraits/atlas-${atlas}.png');background-repeat:no-repeat;background-size:${size}% ${size}%;background-position:${x}% ${y}%;"></span>`;
}
