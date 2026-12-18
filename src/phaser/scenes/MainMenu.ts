import { Scene } from 'phaser';
import { EventBus, Events } from '../../game/EventBus';
import { resetAllGameStores } from '../../game/store';
import { ANIM, TRAIL, UI } from '../../game/Constants';
import { OptionsModal } from '../ui/OptionsModal';
import { AchievementsModal } from '../ui/AchievementsModal';
import { clearAutoSave } from '../AutoSaveManager';
import { ensureBackgroundMusic } from '../BackgroundMusic';
import { prefersReducedMotion } from '../ui/buttonTheme';
import { arrive, cell, centerX, frame, inside, printImage, sign, type Area } from '../ui/frontier';
import { flourish, rivet, trailIcon, trailShade } from '../ui/trailArt';

const F = UI.FRONTIER;
const R = UI.RUN;

export class MainMenu extends Scene {
  constructor() {
    super('MainMenu');
  }

  create() {
    ensureBackgroundMusic(this);
    const { width: w, height: h } = this.scale;
    const screen = { x: 0, y: 0, w, h };
    const short = h <= F.MENU_GRID_H && w > h;
    const pad = short ? R.COMPACT_PAD : R.OUTER_PAD;
    const room = inside(screen, pad);
    this.add.tileSprite(0, 0, w, h, 'trail_wood').setOrigin(0);
    trailShade(this, 'store', screen);

    // Keep the painted title and its fan of cards together, even on a narrow phone.
    const art = this.add.image(0, 0, 'bg_main_menu');
    const aspect = art.width / art.height;
    const artW = Math.round(
      short ? Math.min(room.w * (1 - F.MENU_SIDE), room.h * aspect) : Math.min(room.w, room.h * aspect),
    );
    const artH = Math.min(room.h, Math.round((artW * F.MENU_MAX_CROP) / aspect));
    const artBox: Area = { x: short ? pad : Math.round((w - artW) / 2), y: pad, w: artW, h: artH };
    if (short) artBox.y = Math.round((h - artH) / 2);
    const wings = artBox.x >= F.MENU_WING;
    if (wings)
      for (const x of [artBox.x / 2, w - artBox.x / 2])
        this.lantern(Math.round(x), Math.round(h * 0.28), Math.min(F.MENU_LAMP, artBox.x * 0.64));
    frame(this.add.graphics(), artBox, null, TRAIL.BRASS, false);
    printImage(art, inside(artBox, F.RIM + 2));
    this.children.bringToTop(art);
    const foot = {
      x: artBox.x + F.RIM + 2,
      y: artBox.y + artH * 0.62,
      w: artW - 2 * (F.RIM + 2),
      h: artH * 0.38 - F.RIM - 2,
    };
    trailShade(this, 'caption', foot);
    this.dust(artBox);
    const buttonsW = short ? room.w - artW - R.GAP : Math.min(F.MENU_W, room.w - R.OUTER_PAD);
    const cx = short ? w - pad - buttonsW / 2 : centerX(screen);
    const gap = short ? R.MOBILE_GAP : R.GAP;
    const large = w >= R.COMPACT_W && !short;
    const leading = large ? F.TITLE_BUTTON : F.BAR_HEIGHT;
    const small = short ? R.TOUCH : F.MENU_SECONDARY_H;
    const stack = short || h - artH > F.MENU_COMPACT_W * 0.6;
    const groupH = leading + (small + gap) * (stack ? 2 : 1);
    const top = Math.round(
      short ? (h - groupH) / 2 : Math.min(h - pad - groupH, artBox.y + artH * 0.77 + Math.max(0, h - artH) * 0.5),
    );
    const main = { x: Math.round(cx - buttonsW / 2), y: top, w: buttonsW, h: leading };
    const rest = { ...main, y: top + leading + gap, h: groupH - leading - gap };
    if (stack) {
      const deco = this.add.graphics();
      for (const [y, icon] of [
        [top - F.ROW, 'skull'],
        [top + groupH + F.ROW, 'star'],
      ] as const) {
        if (y < R.ICON / 2 || y > h - R.ICON / 2 || (!short && y < artBox.y + artBox.h + R.ICON / 2 + R.MOBILE_GAP))
          continue;
        flourish(deco, cx, y, buttonsW, R.ICON);
        trailIcon(this, icon, cx, y, R.ICON);
      }
    }
    const start = sign(
      this,
      main,
      'Start Journey',
      'primary',
      () => {
        clearAutoSave();
        resetAllGameStores();
        this.scene.start('ProfessionSelect', {});
      },
      'wagon',
      large ? F.MENU_TITLE_FONT : short ? F.SUBHEAD : F.MOBILE_HEADER,
    );
    const honors = sign(
      this,
      cell(rest, 2, 0, gap, stack),
      'Achievements',
      'secondary',
      () => new AchievementsModal(this),
      stack || large ? 'medal' : undefined,
      stack ? F.SUBHEAD : F.BODY,
    );
    const options = sign(
      this,
      cell(rest, 2, 1, gap, stack),
      'Options',
      'dark',
      () => new OptionsModal(this, 0, w, h),
      'settings',
      stack ? F.SUBHEAD : F.BODY,
    );
    [start, honors, options].forEach((button, i) => arrive(this, button, i));
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.onResize, this));
    EventBus.emit(Events.SCENE_READY, this);
  }

  private lantern(x: number, y: number, size: number) {
    const g = this.add.graphics();
    const top = y - size / 2;
    g.fillStyle(TRAIL.SHADE).fillRect(x - 2, 0, 5, top);
    g.fillStyle(TRAIL.EDGE).fillRect(x, 0, 1, top);
    for (let i = 0; i < top; i += F.PAD) rivet(g, x, i);
    const width = size * F.LAMP_GLOW;
    const glow = trailShade(this, 'hearth', { x: x - width / 2, y: y - width / 2, w: width, h: width });
    trailIcon(this, 'lantern', x, y, size);
    if (!prefersReducedMotion())
      this.tweens.add({
        targets: glow,
        alpha: 0.52,
        ease: 'Sine.easeInOut',
        duration: ANIM.LAMP_PULSE,
        yoyo: true,
        repeat: -1,
      });
  }

  private dust(area: Area) {
    if (prefersReducedMotion()) return;
    for (let i = 0; i < F.EMBERS; i++) {
      const x = area.x + area.w * (0.07 + ((i * 0.618) % 0.86));
      const y = area.y + area.h * (0.48 + ((i * 0.279) % 0.36));
      const spark = this.add.rectangle(x, y, F.EMBER_SIZE, F.EMBER_SIZE, TRAIL.LIGHT).setAlpha(0);
      this.tweens.add({
        targets: spark,
        y: y - area.h * 0.2,
        x: x + ANIM.MENU_FLOAT,
        alpha: { from: 0, to: 0.45, yoyo: true, duration: ANIM.MENU_DRIFT / 2 },
        duration: ANIM.MENU_DRIFT,
        delay: (i * ANIM.MENU_DRIFT) / F.EMBERS,
        repeat: -1,
      });
    }
  }

  private onResize() {
    this.scene.restart({});
  }
}
