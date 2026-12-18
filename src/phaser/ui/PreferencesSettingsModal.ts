// ─── PreferencesSettingsModal ───
// Gameplay toggles; persisted via GameplayPreferences.

import { GameObjects, Scene } from 'phaser';
import { TRAIL, UI } from '../../game/Constants';
import {
  getGameplayPreferences,
  setGameplayPreferences,
  type GameplayPreferences,
} from '../../game/GameplayPreferences';
import { markAllTutorialsSeen, resetAllTutorials } from '../../game/TutorialPreferences';
import { section, paragraph, cell, sign } from './frontier';
import { trailText, inset } from './trailArt';
import { DiceSprite } from './DiceSprite';
import { TOGGLE_CHECKBOX_HIT, ToggleCheckbox } from './ToggleCheckbox';
import { settingsPanel } from './settingsPanel';

export interface PreferencesSettingsModalOptions {
  onBack: () => void;
}

export class PreferencesSettingsModal extends GameObjects.Container {
  constructor(
    scene: Scene,
    contentX: number,
    width: number,
    height: number,
    options: PreferencesSettingsModalOptions,
    contentY = 0,
  ) {
    super(scene, 0, 0);

    const C = UI.CABINET;
    const R = UI.RUN;
    const panel = settingsPanel(
      scene,
      this,
      'Preferences',
      { contentX, contentY, width, height },
      C.PREF_H,
      options.onBack,
    );
    const prefs = getGameplayPreferences();
    const w = panel.width;
    let y: number = R.MOBILE_GAP;
    const rows = [
      ['autoRollFirstHand', 'Auto Roll First Hand', 'Roll automatically at the start of each day.'],
      ['stationaryStickers', 'Stationary Dice Stickers', 'Keep stickers in place on the dice.'],
    ] as const;
    for (const [key, title, body] of rows) {
      const x = -w / 2 + C.PAD;
      const maxW = w - 2 * C.PAD - R.TOUCH;
      const label = trailText(scene, x, y + UI.FRONTIER.SUBHEAD, title, UI.FRONTIER.BODY, { align: 0, maxWidth: maxW });
      const hint = paragraph(scene, x, y + UI.PICKER.LEVEL_H, maxW, body, C.SMALL, TRAIL.MUTED, 'left');
      const h = Math.max(C.SETTING_H, hint.y - y + hint.displayHeight + R.GAP);
      const tick = new ToggleCheckbox(scene, -x - TOGGLE_CHECKBOX_HIT / 2, y + h / 2).setChecked(prefs[key]);
      tick.onChange((checked) => this.updatePref({ [key]: checked }));
      const g = scene.add.graphics();
      inset(g, -w / 2, y, w, h);
      panel.content.add([g, label, hint, tick]);
      y += h + C.GAP;
    }
    panel.content.add(section(scene, 0, y + C.RULE / 2, w, 'Tutorial'));
    y += C.RULE;
    const bar = { x: -w / 2, y, w, h: R.TOUCH };
    const status = paragraph(
      scene,
      0,
      y + R.TOUCH + C.PAD,
      w,
      'Reset to see the guide again on your next run.',
      C.SMALL,
      TRAIL.MUTED,
    );
    const off = sign(
      scene,
      cell(bar, 2, 0, C.GAP),
      'Disable Tutorial',
      'dark',
      () => {
        markAllTutorialsSeen();
        status.setText('Tutorial messages hidden.').setColor(TRAIL.GOLD);
      },
      undefined,
      C.SMALL,
    );
    const reset = sign(
      scene,
      cell(bar, 2, 1, C.GAP),
      'Reset Tutorial',
      'secondary',
      () => {
        resetAllTutorials();
        status.setText('The tutorial will return on your next run.').setColor(TRAIL.GREEN);
      },
      undefined,
      C.SMALL,
    );
    panel.content.add([status, off, reset]);
    panel.setHeight(status.y + status.displayHeight + R.MOBILE_GAP);
  }

  private updatePref(change: Partial<GameplayPreferences>): void {
    const next: GameplayPreferences = { ...getGameplayPreferences(), ...change };
    setGameplayPreferences(next);
    if (change.stationaryStickers !== undefined) {
      DiceSprite.applyStickerPreferenceToAll();
    }
  }
}
