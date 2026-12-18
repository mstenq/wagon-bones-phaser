import { Scene } from 'phaser';
import { EventBus, Events } from '../../game/EventBus';
import { resetAllGameStores } from '../../game/store';
import { ANIM, TRAIL, UI } from '../../game/Constants';
import { OptionsModal } from '../ui/OptionsModal';
import { AchievementsModal } from '../ui/AchievementsModal';
import { clearAutoSave } from '../AutoSaveManager';
import { ensureBackgroundMusic } from '../BackgroundMusic';
import { prefersReducedMotion } from '../ui/buttonTheme';
import { arrive, printImage, sign, type Area } from '../ui/frontier';
import { trailShade } from '../ui/trailArt';
import { menuLayout } from './menuLayout';
import { createMenuHand } from './menuHand';

const F = UI.FRONTIER;
const M = UI.MENU;

export class MainMenu extends Scene {
  constructor() {
    super('MainMenu');
  }

  create({ resized = false } = {}) {
    ensureBackgroundMusic(this);
    const { width: w, height: h } = this.scale;
    const { background, title, hand, buttons } = menuLayout(w, h);
    const screen = { x: 0, y: 0, w, h };
    const art = printImage(this.add.image(0, 0, background), screen, { y: M.SKY_ANCHOR });
    const { lampX, lampY } = M.SCENERY[background];
    this.lantern(art.x + lampX * art.displayWidth, art.y + lampY * art.displayHeight, art.displayHeight * M.LAMP_SIZE);
    this.dust(screen);

    const logo = this.add.image(title.x, title.y, 'menu_wordmark').setOrigin(0).setDisplaySize(title.w, title.h);
    if (!resized) arrive(this, logo, 0, -ANIM.SIGN_OFFSET);
    const dismiss = createMenuHand(this, hand, !resized);
    const { row, stacked, large, scale } = buttons;
    const secondaryFont = stacked ? F.SUBHEAD : Math.round(F.BODY * scale);
    const start = sign(
      this,
      buttons.start,
      'Start Journey',
      'primary',
      () => {
        clearAutoSave();
        resetAllGameStores();
        this.scene.start('ProfessionSelect', {});
      },
      'wagon',
      large ? Math.round(M.START_FONT * scale) : row ? F.SUBHEAD : F.MOBILE_HEADER,
    );
    const honors = sign(
      this,
      buttons.honors,
      'Achievements',
      'secondary',
      () => {
        dismiss();
        new AchievementsModal(this);
      },
      stacked || large ? 'medal' : undefined,
      secondaryFont,
    );
    const options = sign(
      this,
      buttons.options,
      'Options',
      'dark',
      () => {
        dismiss();
        new OptionsModal(this, 0, w, h);
      },
      'settings',
      secondaryFont,
    );
    if (!resized) [start, honors, options].forEach((button, i) => arrive(this, button, i));
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.onResize, this));
    EventBus.emit(Events.SCENE_READY, this);
  }

  private lantern(x: number, y: number, size: number) {
    if (prefersReducedMotion()) return;
    const glow = trailShade(this, 'hearth', { x: x - size / 2, y: y - size / 2, w: size, h: size });
    this.tweens.add({
      targets: glow,
      alpha: 0.22,
      ease: 'Sine.easeInOut',
      duration: ANIM.LAMP_PULSE,
      yoyo: true,
      repeat: -1,
    });
  }

  private dust(area: Area) {
    if (prefersReducedMotion()) return;
    for (let i = 0; i < M.EMBERS; i++) {
      const x = area.x + area.w * (0.07 + ((i * 0.618) % 0.86));
      const y = area.y + area.h * (0.48 + ((i * 0.279) % 0.36));
      const spark = this.add.rectangle(x, y, M.EMBER_SIZE, M.EMBER_SIZE, TRAIL.LIGHT).setAlpha(0);
      this.tweens.add({
        targets: spark,
        y: y - area.h * 0.2,
        x: x + ANIM.MENU_FLOAT,
        alpha: { from: 0, to: 0.45, yoyo: true, duration: ANIM.MENU_DRIFT / 2 },
        duration: ANIM.MENU_DRIFT,
        delay: (i * ANIM.MENU_DRIFT) / M.EMBERS,
        repeat: -1,
      });
    }
  }

  private onResize() {
    this.scene.restart({ resized: true });
  }
}
