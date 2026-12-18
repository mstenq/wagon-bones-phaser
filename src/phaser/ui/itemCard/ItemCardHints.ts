// A small, attached plaque that moves with its card. The rack supplies the
// actual width between neighbors, including any extra equipment slots.
import { GameObjects, Scene } from 'phaser';
import { CARD_INK, TRAIL, UI } from '../../../game/Constants';
import type { HintSegment, ItemDisplayResult } from '../../../game/ItemsSystem';
import type { RoundHintContext, ItemDisplayContext } from '../../../game/displayContext';
import { cutRect } from '../trailArt';
import type { ItemCard } from '../ItemCard';
import type { ItemCardLayout } from './itemCardTypes';
import { getAuraHintRow } from './itemCardHintStyles';
import { cardCopy } from './cardLettering';

const H = UI.CARD_HINT;

function withHintUnits(row: HintSegment[]): HintSegment[] {
  return row.map((seg) => {
    if (seg.style === 'miles' && /^[+-]?\d[\d,.]*$/.test(seg.text)) return { ...seg, text: seg.text + ' mi' };
    if (row.length === 1 && (seg.style === 'mult' || seg.style === 'xmult') && /^[+x×-]\d[\d,.]*$/.test(seg.text)) {
      return { ...seg, text: seg.text + ' Mult' };
    }
    return seg;
  });
}

export class ItemCardHints {
  private block?: GameObjects.Container;
  private suppressHints = false;
  private renderKey = '';

  constructor(
    private readonly scene: Scene,
    private readonly card: ItemCard,
    private readonly layout: ItemCardLayout,
  ) {}

  get overhang(): number {
    return this.block ? this.block.y + this.block.height - this.layout.cardH / 2 : 0;
  }

  get width(): number {
    return this.block?.width ?? 0;
  }

  setSuppressHints(suppress: boolean): void {
    this.suppressHints = suppress;
    if (suppress) this.clear();
  }

  clear(): void {
    this.block?.destroy();
    this.block = undefined;
    this.renderKey = '';
  }

  update(
    round: RoundHintContext | null,
    player: ItemDisplayContext,
    resolve: (round: RoundHintContext | null, player: ItemDisplayContext) => ItemDisplayResult,
    maxWidth: number = this.layout.cardW,
  ): void {
    if (this.suppressHints) return;
    const rows = resolve(round, player).hint.filter((row) => row.length);
    const aura = getAuraHintRow(this.card.def.aura?.id);
    if (aura) rows.push(aura);
    const width = Math.floor(Math.min(maxWidth, this.layout.cardW * H.BOOST));
    const key = JSON.stringify([rows, width]);
    if (key === this.renderKey) return;
    this.clear();
    this.renderKey = key;
    if (!rows.length || width <= H.PAD * 2) return;

    const copy = rows.map((row) => cardCopy(this.scene, withHintUnits(row), width - H.PAD * 2, 'hint'));
    const copyHeight = copy.reduce((height, row) => height + row.height, 0) + (copy.length - 1) * H.GAP_Y;
    const height = Math.ceil(copyHeight + H.PAD * 2);
    const fit = Math.min(1, (UI.RUN.RACK_HINT_H + H.OVERLAP) / height);
    const overlap = Math.max(H.INSET, height * fit - UI.RUN.RACK_HINT_H);
    const y = this.layout.cardH / 2 - overlap;
    const block = this.scene.add.container(0, y);
    this.block = block;
    this.card.add(block);

    const bg = this.scene.add.graphics();
    const left = -Math.floor(width / 2);
    const h = Math.ceil(height * fit);
    block.setSize(width, h);
    bg.fillStyle(TRAIL.SHADE, 0.6);
    cutRect(bg, left, 2, width, h + 1, H.CORNER);
    bg.fillStyle(CARD_INK.BRONZE);
    cutRect(bg, left, 0, width, h, H.CORNER);
    bg.fillStyle(CARD_INK.PLATE);
    cutRect(bg, left + 1, 1, width - 2, h - 2, H.CORNER - 1);
    bg.fillStyle(CARD_INK.TRIM).fillRect(left + H.CORNER, 0, width - H.CORNER * 2, 1);
    block.add(bg);

    const content = this.scene.add.container(0, 0).setScale(fit);
    block.add(content);
    let top = H.PAD;
    for (const row of copy) {
      row.draw(content, 0, top);
      top += row.height + H.GAP_Y;
    }
  }

  destroy(): void {
    this.clear();
  }
}
