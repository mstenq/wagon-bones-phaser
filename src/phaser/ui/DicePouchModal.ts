// ─── DicePouchModal ───
// Full-screen modal showing all dice in player's collection.
// Filter toggles: All / Available / Spent
// Groups identical dice together with count labels.

import * as Phaser from 'phaser';
import { GameObjects, Scene } from 'phaser';
import { TRAIL, DICE, UI } from '../../game/Constants';
import { getRunState, runStore } from '../../game/store/runStore';
import { selectAvailableDice, selectSpentDice } from '../../game/store/selectors/runSelectors';
import { Die } from '../../game/types';
import { DiceSprite } from './DiceSprite';
import { inset, trailText, trailIcon } from './trailArt';
import { Button } from './Button';
import { getDiceGroupDisplayLabel, getDiceGroupKey } from './diceGrouping';
import { isDevMode } from '../../game/DevMode';
import diceAuras from '../../data/dice_auras';
import diceEnhancements from '../../data/dice_enhancements';
import diceStickers from '../../data/dice_stickers';
import { createCatalogModalShell, finalizeCatalogModal, type CatalogModalShell } from './catalogModal';

type FilterMode = 'all' | 'available' | 'spent';

interface DiceGroup {
  key: string;
  dice: Die[];
  representative: Die;
  isSpent: boolean; // true if these dice are in the spent pile
}

const C = UI.CABINET;
const R = UI.RUN;
const D = UI.DIALOG;

export class DicePouchModal extends GameObjects.Container {
  private filterMode: FilterMode = 'all';
  private filterBtns: Button[] = [];
  private shell!: CatalogModalShell;

  constructor(scene: Scene, contentX: number, width: number, height: number, contentY = 0) {
    super(scene, 0, 0);

    const panelW = Math.min(width - D.MARGIN, C.POUCH_W);
    const rows = Math.ceil(this.groupDice(getRunState().dice, true).length / this.cols(panelW));
    const desired = D.HEADER_H + C.OPTIONS_FOOT + C.SUMMARY + Math.max(1, rows) * C.GROUP_H + D.MARGIN;
    const panelH = Math.min(height - D.MARGIN, C.POUCH_H, desired);
    const panelX = contentX + (width - panelW) / 2;
    const panelY = contentY + (height - panelH) / 2;

    this.shell = createCatalogModalShell({
      scene,
      parent: this,
      panel: { panelX, panelY, panelW, panelH },
      title: 'Dice Pouch',
      listTopOffset: D.HEADER_H,
      onClose: () => this.destroy(),
    });

    // Filter buttons (fixed header above scroll area)
    const filterY = panelY + UI.DIALOG.TABS_Y;
    const filterLabels: { label: string; mode: FilterMode }[] = [
      { label: 'All', mode: 'all' },
      { label: 'Available', mode: 'available' },
      { label: 'Spent', mode: 'spent' },
    ];
    const filterGap = UI.RUN.MOBILE_GAP;
    const filterBtnW = Math.min(D.TAB_MAX, (panelW - UI.DIALOG.MARGIN - filterGap * 2) / filterLabels.length);
    const totalFilterW = filterLabels.length * filterBtnW + (filterLabels.length - 1) * filterGap;
    const filterStartX = panelX + panelW / 2 - totalFilterW / 2 + filterBtnW / 2;

    for (let i = 0; i < filterLabels.length; i++) {
      const { label, mode } = filterLabels[i];
      const btn = new Button(scene, filterStartX + i * (filterBtnW + filterGap), filterY, label, {
        variant: 'secondary',
        width: filterBtnW,
        height: UI.DIALOG.TABS_H,
        trail: true,
      }).setLabelFontSize(UI.RUN.FONT_LABEL);
      btn.onClick(() => {
        this.filterMode = mode;
        this.updateFilterButtons();
        this.renderDice();
      });
      this.add(btn);
      this.filterBtns.push(btn);
    }

    this.updateFilterButtons();
    this.renderDice();

    finalizeCatalogModal(this, scene);
  }

  private updateFilterButtons(): void {
    const modes: FilterMode[] = ['all', 'available', 'spent'];
    for (let i = 0; i < this.filterBtns.length; i++) {
      this.filterBtns[i].setVariant(modes[i] === this.filterMode ? 'primary' : 'dark');
    }
  }

  /** Group dice by visual identity, preserving spent/available status */
  private groupDice(dice: Die[], markSpent: boolean): DiceGroup[] {
    const spentIds = new Set(getRunState().spentDiceIds);
    const groups = new Map<string, DiceGroup>();

    for (const die of dice) {
      const isSpent = spentIds.has(die.id);
      const spentSuffix = markSpent ? (isSpent ? '|SPENT' : '|AVAIL') : '';
      const key = getDiceGroupKey(die) + spentSuffix;

      if (!groups.has(key)) {
        groups.set(key, {
          key,
          dice: [],
          representative: die,
          isSpent,
        });
      }
      groups.get(key)!.dice.push(die);
    }

    return [...groups.values()].sort((a, b) => {
      if (a.isSpent !== b.isSpent) return a.isSpent ? 1 : -1;
      return 0;
    });
  }

  private cols(width: number): number {
    return Math.max(2, Math.floor((width - 2 * C.PAD) / C.GROUP_W));
  }

  private renderDice(): void {
    const { scrollContainer: content, panel, listWidth } = this.shell;
    content.removeAll(true);
    const run = getRunState();
    const available = selectAvailableDice(run);
    const spent = selectSpentDice(run);
    const dice = this.filterMode === 'all' ? run.dice : this.filterMode === 'spent' ? spent : available;
    const groups = this.groupDice(dice, this.filterMode !== 'available');
    const summary = available.length + ' available  ·  ' + spent.length + ' spent';
    content.add(
      trailText(this.scene, 0, C.SUMMARY / 2, summary, C.LABEL, { color: TRAIL.GOLD, maxWidth: listWidth - D.MARGIN }),
    );
    if (!groups.length) {
      const message = this.filterMode === 'spent' ? 'No spent dice' : 'No dice available';
      content.add(trailText(this.scene, 0, C.SUMMARY + UI.FRONTIER.ROW, message, C.LABEL, { color: TRAIL.MUTED }));
      this.shell.setContentHeight(C.SUMMARY * 2);
      return;
    }
    const cols = this.cols(panel.panelW);
    const pitch = Math.min(C.GROUP_H, (listWidth - C.SLOT_PAD) / cols);
    const step = Math.min(C.GROUP_H, pitch + D.INSET);
    const size = Math.min(DICE.SIZE, step - C.SUMMARY);
    for (const [i, group] of groups.entries()) {
      const row = Math.floor(i / cols);
      const count = Math.min(groups.length - row * cols, cols);
      const x = Math.round(((i % cols) - (count - 1) / 2) * pitch);
      const top = C.SUMMARY + row * step;
      const y = top + size / 2 + C.SLOT_PAD;
      const tile = this.scene.add.graphics();
      inset(
        tile,
        x - pitch / 2 + R.MOBILE_GAP,
        top,
        pitch - R.GAP,
        step - R.COMPACT_PAD,
        group.isSpent ? TRAIL.WALNUT : TRAIL.FELT,
      );
      const sprite = new DiceSprite(this.scene, x, y, group.representative, { catalogPreview: true });
      sprite.setScale(size / DICE.SIZE);
      if (group.isSpent) sprite.setAlpha(0.55);
      const label = trailText(
        this.scene,
        x,
        top + step - UI.FRONTIER.ROW,
        getDiceGroupDisplayLabel(group.representative, group.dice.length),
        C.SMALL,
        {
          color: group.isSpent ? TRAIL.MUTED : TRAIL.TEXT,
          maxWidth: pitch - D.MARGIN,
        },
      );
      content.add([tile, sprite, label]);
      if (isDevMode()) {
        const edit = trailIcon(this.scene, 'settings', x + pitch / 2 - C.PAD, top + C.PAD, R.MINI_ICON);
        const hit = this.scene.add.zone(edit.x, edit.y, R.TOUCH, R.TOUCH).setInteractive({ useHandCursor: true });
        hit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
          pointer.event.stopPropagation();
          this.devEditDiceGroup(group);
        });
        content.add([edit, hit]);
      }
    }
    this.shell.setContentHeight(C.SUMMARY + Math.ceil(groups.length / cols) * step);
  }

  private devEditDiceGroup(group: DiceGroup): void {
    const targetDie = group.dice[0];
    if (!targetDie) return;

    const auraIds = diceAuras.map((a) => a.id);
    const enhancementIds = diceEnhancements.map((e) => e.id);
    const stickerIds: Die['sticker'][] = diceStickers.map((s) => s.id);
    const current = `aura=${targetDie.aura ?? 'none'}, enhancement=${targetDie.enhancement ?? 'none'}, sticker=${targetDie.sticker ?? 'none'}`;
    const choice = window.prompt(
      [
        `Edit one die from this stack (${group.dice.length} dice)`,
        `Current: ${current}`,
        'Enter one of:',
        `- aura <id|none> (${auraIds.join(', ')})`,
        `- enhancement <id|none> (${enhancementIds.join(', ')})`,
        `- sticker <id|none> (${stickerIds.join(', ')})`,
      ].join('\n'),
      targetDie.aura ?? targetDie.enhancement ?? targetDie.sticker ?? 'holy',
    );
    if (choice === null) return;

    const normalized = choice.trim().toLowerCase().replace(/[:=]+/g, ' ');
    const parts = normalized.split(/\s+/).filter(Boolean);
    if (parts.length < 2) {
      window.alert('Use format: "aura holy", "enhancement steel", or "sticker red_bullet".');
      return;
    }

    const field = parts[0];
    const value = parts.slice(1).join('_');
    const isNone = value === 'none' || value === 'null' || value === 'clear';
    const state = getRunState();
    let changed = false;
    const nextDice = state.dice.map((die) => {
      if (die.id !== targetDie.id) return die;
      changed = true;
      if (field === 'aura') {
        if (!isNone && !auraIds.includes(value)) {
          window.alert(`Unknown aura: ${value}`);
          return die;
        }
        return { ...die, aura: isNone ? null : (value as Die['aura']) };
      }
      if (field === 'enhancement') {
        if (!isNone && !enhancementIds.includes(value)) {
          window.alert(`Unknown enhancement: ${value}`);
          return die;
        }
        return { ...die, enhancement: isNone ? null : (value as Die['enhancement']) };
      }
      if (field === 'sticker') {
        if (!isNone && !(stickerIds as readonly string[]).includes(value)) {
          window.alert(`Unknown sticker: ${value}`);
          return die;
        }
        return { ...die, sticker: isNone ? null : (value as Die['sticker']) };
      }
      window.alert('Unknown field. Use aura, enhancement, or sticker.');
      return die;
    });

    if (!changed) return;
    runStore.setState({ dice: nextDice });
    this.renderDice();
  }

  destroy(fromScene?: boolean): void {
    if (!this.scene) return;
    this.shell.destroyManagedObjects();
    super.destroy(fromScene);
  }
}
