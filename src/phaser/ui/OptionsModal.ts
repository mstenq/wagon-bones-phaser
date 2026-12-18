import { GameObjects, Scene } from 'phaser';
import { UI } from '../../game/Constants';
import { isDevMode } from '../../game/DevMode';
import { ScoreAnimTimingsModal } from '../scenes/dev/ScoreAnimTimingsModal';
import { BossTestModal } from './BossTestModal';
import { EquipmentCatalogModal } from './EquipmentCatalogModal';
import { AchievementsModal } from './AchievementsModal';
import { SoundsSettingsModal } from './SoundsSettingsModal';
import { PreferencesSettingsModal } from './PreferencesSettingsModal';
import { exportGameFromScene, exportPreviousAutoSaveFromStorage, performLoadGame } from '../SaveLoadIO';
import { exportUserSettings, performLoadUserSettings } from '../UserSettingsIO';
import { settingsPanel } from './settingsPanel';
import { cell, section, sign } from './frontier';
import type { TrailIcon } from './trailArt';

type Entry = [label: string, icon: TrailIcon, action: () => void];
const C = UI.CABINET;
const R = UI.RUN;

export class OptionsModal extends GameObjects.Container {
  constructor(scene: Scene, contentX: number, width: number, height: number, contentY = 0) {
    super(scene, 0, 0);
    const openOptions = () => new OptionsModal(scene, contentX, width, height, contentY);
    const switchTo = (action: () => void) => () => {
      this.destroy();
      action();
    };
    const menu = scene.scene.key === 'MainMenu' ? undefined : switchTo(() => scene.scene.start('MainMenu', {}));
    const editor = isDevMode();
    const gap = C.GAP;
    const rowH = R.TOUCH;
    const total = (5 + (editor ? 1 : 0)) * (rowH + gap) + C.RULE * (editor ? 4 : 3) + R.GAP;
    const region = { contentX, width, height, contentY };
    const panel = settingsPanel(
      scene,
      this,
      'Options',
      region,
      total + C.OPTIONS_HEAD + C.OPTIONS_FOOT,
      undefined,
      menu,
    );
    const w = panel.width;
    let y: number = R.MOBILE_GAP;
    const label = (text: string) => {
      panel.content.add(section(scene, 0, y + C.RULE / 2, w, text));
      y += C.RULE;
    };
    const row = (...entries: Entry[]) => {
      const box = { x: -w / 2, y, w, h: rowH };
      entries.forEach(([name, icon, action], i) => {
        const area = cell(box, entries.length, i, gap);
        const withIcon = area.w >= C.ICON_ROW_MIN;
        const btn = sign(scene, area, name, 'secondary', action, withIcon ? icon : undefined, C.LABEL);
        if (!withIcon || name.length > C.LONG_LABEL) btn.setWrappedCaption(C.SMALL);
        panel.content.add(btn);
      });
      y += rowH + gap;
    };
    label('Collection');
    row(
      ['Equipment', 'cards', switchTo(() => new EquipmentCatalogModal(scene))],
      ['Achievements', 'medal', switchTo(() => new AchievementsModal(scene))],
    );
    label('Settings');
    const back = { onBack: openOptions };
    row(
      [
        'Sound Settings',
        'sound',
        switchTo(() => new SoundsSettingsModal(scene, contentX, width, height, back, contentY)),
      ],
      [
        'Preferences',
        'settings',
        switchTo(() => new PreferencesSettingsModal(scene, contentX, width, height, back, contentY)),
      ],
    );
    row([
      'Score Animation',
      'watch',
      switchTo(() => new ScoreAnimTimingsModal(scene, contentX, width, height, back, contentY)),
    ]);
    label('Save & load');
    row(
      ['Export Game', 'save', () => exportGameFromScene(scene)],
      ['Load Game', 'load', () => void performLoadGame(scene, { confirmOverwrite: true })],
    );
    row(
      ['Export Settings', 'save', () => exportUserSettings()],
      ['Load Settings', 'load', () => void performLoadUserSettings(scene)],
    );
    if (editor) {
      label('Developer');
      row(
        ['Export Previous Save', 'save', () => exportPreviousAutoSaveFromStorage()],
        ['Test Boss', 'skull', switchTo(() => new BossTestModal(scene, contentX, width, height, contentY))],
      );
    }
    panel.setHeight(y + R.MOBILE_GAP);
  }
}
