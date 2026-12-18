import { GameObjects, Scene, type Input } from 'phaser';
import { CARD_INK, DIFFICULTIES, TRAIL, UI } from '../../game/Constants';
import { getAllEquipment, type EquipmentDef } from '../../game/ItemsSystem';
import { getItemDisplayContext } from '../../game/displayContext';
import { getEquipmentHighestDifficultyBeaten } from '../../game/UserStats';
import type { DifficultyLevel } from '../../game/types';
import { ItemCard } from './ItemCard';
import { Button } from './Button';
import { addDifficultyImage } from './DifficultyAssets';
import { addTopRightBadge } from './itemCard/ItemCardBadges';
import { RARITY_LABELS } from './itemCard/itemCardTypes';
import { createCatalogModalShell, finalizeCatalogModal, type CatalogModalShell } from './catalogModal';
import { cell, paragraph, sign } from './frontier';
import { flourish, trailIcon, trailText } from './trailArt';
import { installClickAwayDismiss, hitIncludesObjectOrChild } from './clickAwayDismiss';
import { wireTapOnlySession } from './pointerDragSession';

const C = UI.CABINET;
const D = UI.DIALOG;
const R = UI.RUN;
const rarities = ['common', 'uncommon', 'rare', 'legendary'];
const filters = ['All', 'Gold Sticker', 'No Gold Sticker'];
type Row = { y: number; defs: EquipmentDef[]; node?: GameObjects.Container };

/** Only instantiate the visible rows and a buffer on each side. */
export class EquipmentCatalogModal extends GameObjects.Container {
  private shell: CatalogModalShell;
  private filter = 0;
  private buttons: Button[] = [];
  private rows: Row[] = [];
  private pitch: number;
  private cardH: number;
  private rowH: number;
  private selected: ItemCard | null = null;
  private stopDismiss?: () => void;

  constructor(scene: Scene) {
    super(scene, 0, 0);
    const { width, height } = scene.scale;
    const panelW = Math.min(width - 2 * R.COMPACT_PAD, C.COLLECTION_W);
    const panelH = Math.min(height - 2 * R.COMPACT_PAD, C.COLLECTION_H);
    const panelX = (width - panelW) / 2;
    const panelY = (height - panelH) / 2;
    this.shell = createCatalogModalShell({
      scene,
      parent: this,
      panel: { panelX, panelY, panelW, panelH },
      title: 'Equipment',
      listTopOffset: D.HEADER_H,
      onOffset: (y) => this.drawRows(y),
      onClose: () => this.destroy(),
    });
    const w = Math.min(this.shell.listWidth, C.AWARD_W);
    const bar = { x: (width - w) / 2, y: panelY + D.TABS_Y - R.TOUCH / 2, w, h: R.TOUCH };
    this.buttons = filters.map((label, index) => {
      const bounds = cell(bar, filters.length, index, R.MOBILE_GAP);
      const button = sign(scene, bounds, label, 'dark', () => this.setFilter(index), undefined, C.SMALL);
      if (bounds.w < D.TAB_WRAP) button.setWrappedCaption(C.SMALL);
      this.add(button);
      return button;
    });
    this.setFilter(0);
    finalizeCatalogModal(this, scene);
  }

  private setFilter(index: number) {
    this.clearSelection();
    this.filter = index;
    this.buttons.forEach((button, i) => button.setVariant(i === index ? 'primary' : 'dark'));
    const { scrollContainer: content, listWidth: w } = this.shell;
    content.removeAll(true);
    this.rows = [];
    const items = getAllEquipment().filter((def) => {
      if (!this.filter) return true;
      const gold = getEquipmentHighestDifficultyBeaten(def.id) >= DIFFICULTIES.length;
      return this.filter === 1 ? gold : !gold;
    });
    const cols = Math.min(
      C.MAX_COLS,
      Math.max(2, Math.floor((w - C.SLOT_PAD) / (w < R.COMPACT_W ? C.GRID_PHONE : C.GRID_W))),
    );
    this.pitch = (w - 2 * C.SLOT_PAD) / cols;
    this.cardH = Math.floor(Math.min(C.CARD_H, ((this.pitch - C.PAD) * UI.CARD_H) / UI.CARD_W));
    this.rowH = this.cardH + C.GAP_H;
    let y = 0;
    for (const rarity of rarities) {
      const group = items.filter((item) => item.rarity === rarity).sort((a, b) => a.name.localeCompare(b.name));
      if (!group.length) continue;
      const label = trailText(
        this.scene,
        0,
        y + C.CATEGORY / 2,
        (RARITY_LABELS[rarity] + '  ·  ' + group.length).toUpperCase(),
        C.SMALL,
        {
          color: CARD_INK.RARITY[rarity],
          tracking: 1,
        },
      );
      const rule = this.scene.add.graphics();
      flourish(rule, 0, label.y, w - D.MARGIN, label.displayWidth);
      content.add([rule, label]);
      y += C.CATEGORY;
      for (let i = 0; i < group.length; i += cols) {
        this.rows.push({ y, defs: group.slice(i, i + cols) });
        y += this.rowH;
      }
    }
    if (!items.length) {
      content.add(trailIcon(this.scene, 'medal', 0, C.AWARD_ICON / 2, C.AWARD_ICON));
      const msg = paragraph(
        this.scene,
        0,
        C.AWARD_ICON + R.GAP,
        w - D.MARGIN,
        'Finish a Level 8 trail with an item equipped to earn its gold sticker.',
        C.LABEL,
        TRAIL.MUTED,
      );
      content.add(msg);
      y = msg.y + msg.height;
    }
    this.shell.setContentHeight(y);
  }

  private drawRows(contentY: number) {
    this.clearSelection();
    for (const row of this.rows) {
      const y = row.y + contentY;
      if (y < -2 * this.rowH || y > this.shell.scrollAreaH + this.rowH) {
        row.node?.destroy();
        row.node = undefined;
        continue;
      }
      if (row.node) continue;
      const group = this.scene.add.container(0, row.y);
      this.shell.scrollContainer.add(group);
      row.node = group;
      for (const [index, def] of row.defs.entries()) {
        const x = Math.round((index - (row.defs.length - 1) / 2) * this.pitch);
        const scale = this.cardH / UI.CARD_H;
        const card = new ItemCard(this.scene, x, this.cardH / 2, def, { mode: 'inventory', cardScale: scale });
        card.setTooltipContext(null, getItemDisplayContext());
        const best = getEquipmentHighestDifficultyBeaten(def.id);
        if (best > 0) {
          card.setEquipmentBeatLevel(best);
          addTopRightBadge(
            this.scene,
            card,
            { cardW: card.cardWidth, cardH: card.cardHeight, cardScale: scale },
            0,
            (scene, container, size) => {
              addDifficultyImage(scene, container, best as DifficultyLevel, 0, 0, size);
            },
          );
        }
        const label = paragraph(this.scene, x, this.cardH + R.MOBILE_GAP, this.pitch - C.SLOT_PAD, def.name, C.NAME);
        if (label.displayHeight > C.GAP_H - R.GAP) label.setScale((C.GAP_H - R.GAP) / label.height);
        group.add([card, label]);
        card.on('pointerdown', (pointer: Input.Pointer) => {
          wireTapOnlySession(this.scene, card, pointer, card, {
            canTap: () => card.active,
            onTap: () => this.inspect(card),
          });
        });
      }
    }
  }

  private inspect(card: ItemCard) {
    const same = this.selected === card;
    this.clearSelection();
    if (same) return;
    this.selected = card;
    card.showReference();
    this.stopDismiss = installClickAwayDismiss(this.scene, {
      isInside: (hits) => hitIncludesObjectOrChild(hits, card),
      onDismiss: () => this.clearSelection(),
    });
  }

  private clearSelection() {
    this.stopDismiss?.();
    this.stopDismiss = undefined;
    this.selected?.hideTooltip();
    this.selected = null;
  }

  destroy(fromScene?: boolean) {
    if (!this.scene) return;
    this.clearSelection();
    this.shell.destroyManagedObjects();
    super.destroy(fromScene);
  }
}
