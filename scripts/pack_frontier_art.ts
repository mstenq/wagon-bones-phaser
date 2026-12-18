// Rebuild the shipped Showdown atlas and menu layers from the original PNGs.
// Run with bun scripts/pack_frontier_art.ts. Requires ImageMagick 7, including WebP support.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import bosses from '../src/data/bosses';

const originals = join(import.meta.dir, '..', 'raw-assets');
const assets = join(import.meta.dir, '..', 'public', 'assets');
const title = join(assets, 'title');
const atlas = join(assets, 'bosses', 'showdowns');
mkdirSync(title, { recursive: true });
mkdirSync(join(assets, 'bosses'), { recursive: true });

function exportWebP(args: string[], output: string) {
  execFileSync('magick', [...args, '-strip', '-quality', '92', '-define', 'webp:method=6', output + '.webp'], {
    stdio: 'inherit',
  });
}

// Three columns, six rows and a two-pixel gutter on all sides fit a 2048px texture.
const columns = 3;
const w = 504;
const h = 336;
const pad = 2;
const strideX = w + 2 * pad;
const strideY = h + 2 * pad;
const rows = Math.ceil(bosses.length / columns);
if (rows * strideY > 2048) throw new Error('Split the Showdown atlas before adding another row.');
// Square subframes share the painted pixels with their Showdowns. Each crop is
// [left, top, side] in a 504 × 336 painting, chosen for legibility at HUD size.
const portraits: Record<string, [number, number, number]> = {
  the_inspector: [148, 0, 194],
  the_tax_man: [145, 0, 215],
  the_marathon: [146, 0, 208],
  the_ghost_town: [111, 0, 268],
  the_undertaker: [145, 0, 218],
  the_preacher: [113, 0, 239],
  the_call_girl: [135, 0, 208],
  the_trickster: [128, 0, 245],
  the_river: [112, 6, 267],
  the_chain_gang: [108, 0, 246],
  the_standoff: [140, 10, 147],
  the_banker: [102, 0, 229],
  the_bottle: [124, 0, 266],
  the_jinx: [60, 0, 282],
  the_bank_lien: [102, 0, 304],
  the_bounty: [136, 0, 244],
  the_land_slide: [52, 0, 286],
  the_finish_line: [97, 0, 269],
};

function atlasFrame(filename: string, x: number, y: number, w: number, h: number) {
  return {
    filename,
    frame: { x, y, w, h },
    rotated: false,
    trimmed: false,
    spriteSourceSize: { x: 0, y: 0, w, h },
    sourceSize: { w, h },
  };
}

const frames = bosses.flatMap(({ id }, index) => {
  const x = (index % columns) * strideX + pad;
  const y = Math.floor(index / columns) * strideY + pad;
  if (!portraits[id]) throw new Error('Missing boss portrait crop for ' + id);
  const [left, top, size] = portraits[id];
  if (size <= 0 || left < 0 || top < 0 || left + size > w || top + size > h) {
    throw new Error('Portrait outside Showdown frame for ' + id);
  }
  return [atlasFrame('showdowns/' + id + '.png', x, y, w, h), atlasFrame(id + '.png', x + left, y + top, size, size)];
});
const meta = { image: 'showdowns.webp', size: { w: strideX * columns, h: strideY * rows } };
exportWebP(
  [
    'montage',
    ...bosses.map(({ id }) => join(originals, 'showdowns', id + '.png')),
    '-background',
    '#180f15',
    '-tile',
    columns + 'x' + rows,
    '-geometry',
    w + 'x' + h + '!+' + pad + '+' + pad,
  ],
  atlas,
);
writeFileSync(atlas + '.json', JSON.stringify({ frames, meta }, null, 2) + '\n');

for (const name of ['menu', 'menu-tall', 'menu-square', 'wordmark']) {
  const size = name === 'wordmark' ? '1152x>' : '1680x1680>';
  exportWebP([join(originals, 'title', name + '.png'), '-resize', size], join(title, name));
}
