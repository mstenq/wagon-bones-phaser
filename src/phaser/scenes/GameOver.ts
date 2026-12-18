import { Scene, type GameObjects } from 'phaser';
import { EventBus, Events } from '../../game/EventBus';
import { getRunState, resetAllGameStores, runActions } from '../../game/store';
import { selectStoryVictoryOffered } from '../../game/store/selectors/runSelectors';
import { ANIM, TRAIL, FONTS, GAMEPLAY, UI } from '../../game/Constants';
import { formatScore } from '../../game/formatScore';
import type { DecimalSource } from '../../game/decimal';
import { getProfessionById } from '../../data/professions';
import { arrive, centerX, cell, frame, heading, paragraph, sign, vista, type Area } from '../ui/frontier';
import { getScoreProgressState } from '../ui/roundScoreProgressMath';
import { inset, trailText, trailIcon } from '../ui/trailArt';
import { prefersReducedMotion } from '../ui/buttonTheme';
import { clearAutoSave } from '../AutoSaveManager';
import { sceneActions } from '../../game/store/sceneStore';
import { getRunSeed } from '../../game/RunRng';

export interface GameOverData {
  won: boolean;
  victory?: boolean;
  /** Story complete — offer Keep Wandering (autosave preserved until Make Camp). */
  offerEndless?: boolean;
  /** Endless run cleared all legs (no continue). */
  endlessComplete?: boolean;
  totalMiles: DecimalSource;
  targetMiles: DecimalSource;
  leg?: number;
  round?: number;
}

const L = UI.RESULTS;
const F = UI.FRONTIER;
const R = UI.RUN;

export class GameOver extends Scene {
  constructor() {
    super('GameOver');
  }
  private sceneData: GameOverData;

  create(data: GameOverData) {
    sceneActions.enterScene('none');
    if (!data.offerEndless) clearAutoSave();
    this.sceneData = data;
    const { width: w, height: h } = this.scale;
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.onResize, this));
    const story = !!(data.won && data.victory && data.offerEndless);
    const endless = !!(data.won && data.victory && data.endlessComplete);
    const title = story
      ? 'Journey Complete'
      : endless
        ? 'The Horizon Fades'
        : data.won
          ? 'Landmark Reached'
          : 'The Trail Ends Here';
    const message = story
      ? 'All ' + GAMEPLAY.LEGS + ' legs cleared. The frontier still beckons.'
      : endless
        ? 'You wandered through all ' + GAMEPLAY.MAX_LEGS + ' legs.'
        : '';
    const side = h < L.END_SHORT_H && w >= L.END_LANDSCAPE_MIN;
    const small = h < R.RACK_SMALL_SCREEN || w < R.COMPACT_W;
    const gap = small ? R.COMPACT_PAD : F.GUTTER;
    const seed = getRunSeed();
    const cardH = (small ? L.END_CARD_H - F.ROW : L.END_CARD_H) - (seed ? 0 : L.END_ROW_H);
    const cardW = Math.min(L.END_W, side ? Math.floor(w * 0.54) - gap : w - gap * 2);
    const actionH = small ? R.TOUCH : F.BAR_HEIGHT;
    const headingH = small ? L.HEADER_H + F.PAD : L.HEADER_H + L.END_TOP;
    const groupH = cardH + actionH + gap + (side ? 0 : headingH + gap);
    const top = Math.max(gap, Math.round((h - groupH) / 2));
    const box = {
      x: side ? w - cardW - gap : Math.round((w - cardW) / 2),
      y: side ? top : top + headingH + gap,
      w: cardW,
      h: cardH,
    };
    vista(this, data.won ? 7 : 8, { x: 0, y: 0, w, h }, F.DAY_DIM);
    const heroW = side ? box.x - gap * 2 : Math.min(L.SPLIT_W, w - 2 * gap);
    const cx = side ? gap + heroW / 2 : w / 2;
    const heroY = side ? h / 2 - headingH / 2 : top;
    const stamp = small ? L.END_LOW_ICON : L.END_TOP_ICON;
    const titleY = heroY + headingH * (message ? 0.55 : 0.68);
    const crest = this.add.container(cx, heroY + stamp / 2);
    const rule = this.add.graphics().fillStyle(TRAIL.BRASS);
    const edge = Math.min(heroW / 2, L.END_COMPACT_W / 2);
    const space = stamp / 2 + R.GAP;
    for (const x of [-edge, space]) rule.fillRect(x, 0, edge - space, 1);
    crest.add([rule, trailIcon(this, data.won ? 'star' : 'skull', 0, 0, stamp)]);
    const caption = heading(
      this,
      cx,
      titleY,
      heroW,
      title,
      small ? L.END_SMALL_HEAD : L.END_HEAD,
      data.won ? TRAIL.GOLD : TRAIL.TEXT,
    );
    caption.setStroke(TRAIL.DARK, 4);
    if (message) {
      const summary = paragraph(
        this,
        cx,
        titleY + (small ? F.SUBHEAD : F.HEADER),
        heroW,
        message,
        small ? F.SMALL : L.END_TEXT,
      );
      summary.setStroke(TRAIL.DARK, 2);
    }
    arrive(this, crest);
    arrive(this, caption, 1);
    const card = this.add.container(box.x, box.y);
    card.add(frame(this.add.graphics(), { x: 0, y: 0, w: box.w, h: box.h }, TRAIL.WALNUT));
    this.summary(card, box, seed);
    arrive(this, card, 2);
    const navW = Math.min(L.END_NAV_W, cardW);
    const controls = { x: centerX(box) - navW / 2, y: box.y + cardH + gap, w: navW, h: actionH };
    if (story) {
      const back = cell(controls, 2, 0, gap);
      const roam = cell(controls, 2, 1, gap);
      const shift = Math.floor(navW * 0.07);
      arrive(
        this,
        sign(
          this,
          { ...back, w: back.w - shift },
          'Make Camp',
          'secondary',
          () => this.returnToMenu(),
          undefined,
          F.BODY,
        ),
        3,
      );
      arrive(
        this,
        sign(
          this,
          { ...roam, x: roam.x - shift, w: roam.w + shift },
          'Keep Wandering',
          'primary',
          () => {
            runActions.patch({ endlessMode: true, storyVictoryPending: false });
            this.scene.start('TrailEvent', {});
          },
          undefined,
          F.BODY,
        ),
        3,
      );
    } else {
      arrive(
        this,
        sign(this, controls, 'Play Again', 'primary', () => this.returnToMenu(), 'wagon'),
        3,
      );
    }
    EventBus.emit(Events.SCENE_READY, this);
  }

  private summary(parent: GameObjects.Container, box: Area, seed: string) {
    const data = this.sceneData;
    const prof = getProfessionById(getRunState().professionId ?? '');
    const insetX = R.OUTER_PAD;
    const width = box.w - insetX * 2;
    const headerH = box.h - (seed ? L.END_ROW_H : 0);
    const portrait = Math.min(L.END_BADGE_SIZE, headerH * 0.42);
    const left = insetX + (prof ? portrait + R.GAP : 0);
    if (prof) {
      const pic = this.add.image(insetX + portrait / 2, headerH * 0.33, 'professions', prof.id + '.png');
      parent.add(pic.setScale(portrait / Math.max(pic.width, pic.height)));
    }
    const rightW = box.w - insetX - left;
    const leg = data.leg ? 'Leg ' + data.leg + (data.round ? '  ·  Round ' + data.round : '') : 'Trail record';
    const label = [prof?.title, leg].filter(Boolean).join('  ·  ');
    const stats = formatScore(data.totalMiles) + ' / ' + formatScore(data.targetMiles) + ' mi';
    parent.add([
      trailText(this, left, headerH * 0.2, label, F.BODY, { color: TRAIL.MUTED, align: 0, maxWidth: rightW }),
      trailText(this, left, headerH * 0.45, stats, L.GRAND_TOTAL, { font: FONTS.NUMBER, align: 0, maxWidth: rightW }),
    ]);
    const y = Math.round(headerH * 0.78);
    const track = this.add.graphics();
    inset(track, insetX, y - L.METER_Y, width, 2 * L.METER_Y);
    const { ratio } = getScoreProgressState(data.totalMiles, data.targetMiles);
    const offset = Math.round((width - 2 * L.METER_Y) * Math.min(1, ratio));
    track
      .fillStyle(data.won ? TRAIL.BUY : TRAIL.RUST)
      .fillRect(insetX + L.METER_Y, y - L.METER_Y / 2, offset, L.METER_Y);
    const start = insetX + L.METER_Y;
    const wagon = trailIcon(this, 'wagon', start + offset, y - R.MOBILE_GAP, R.METER_ICON);
    parent.add([track, wagon]);
    if (!prefersReducedMotion())
      this.tweens.add({
        targets: wagon.setX(start),
        x: start + offset,
        duration: ANIM.SIGN_IN * 2,
        ease: 'Cubic.easeOut',
      });
    if (!seed) return;
    const lastY = box.h - L.END_ROW_H / 2 - R.MOBILE_GAP;
    const btnW = Math.min(L.SEED_COPY_W, width * 0.4);
    const textW = width - btnW - R.GAP;
    parent.add([
      trailText(this, insetX, lastY - F.KICKER, 'RUN SEED', F.KICKER, { align: 0, color: TRAIL.GOLD, tracking: 1 }),
      trailText(this, insetX, lastY + R.MOBILE_GAP, seed, F.BODY, { align: 0, maxWidth: textW }),
    ]);
    const copy = sign(
      this,
      { x: box.w - insetX - btnW, y: lastY - R.TOUCH / 2, w: btnW, h: R.TOUCH },
      'Copy Seed',
      'secondary',
      async () => {
        try {
          await navigator.clipboard.writeText(seed);
          if (!copy.scene) return;
          copy.setText('Copied');
          this.time.delayedCall(ANIM.COPY_FEEDBACK, () => copy.setText('Copy Seed'));
        } catch {
          if (copy.scene) window.prompt('Copy the run seed', seed);
        }
      },
      undefined,
      F.SMALL,
    );
    parent.add(copy);
  }

  private returnToMenu() {
    clearAutoSave();
    resetAllGameStores();
    this.scene.start('MainMenu', {});
  }

  private onResize() {
    this.scene.restart(this.sceneData);
  }
}

/** Build GameOver scene data after a round win that ends the journey arc. */
export function buildVictoryGameOverData(totalMiles: DecimalSource, targetMiles: DecimalSource): GameOverData {
  if (selectStoryVictoryOffered(getRunState())) {
    return {
      won: true,
      victory: true,
      offerEndless: true,
      totalMiles,
      targetMiles,
      leg: GAMEPLAY.LEGS,
      round: GAMEPLAY.ROUNDS_PER_LEG,
    };
  }
  const run = getRunState();
  return {
    won: true,
    victory: true,
    endlessComplete: run.leg > GAMEPLAY.MAX_LEGS,
    totalMiles,
    targetMiles,
    leg: run.leg > GAMEPLAY.MAX_LEGS ? GAMEPLAY.MAX_LEGS : run.leg - 1,
    round: GAMEPLAY.ROUNDS_PER_LEG,
  };
}
