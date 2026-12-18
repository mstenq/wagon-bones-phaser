// The same run ledger is a cabinet on desktop and a two-row strip on phones.
// Route, cash, hand and effects are independent. Only play listens to live hand previews.
import { GameObjects, Scene, type Input } from 'phaser';
import { ANIM, FONTS, GAMEPLAY, ROUND_NAMES, TRAIL, UI, type LayoutMode } from '../../game/Constants';
import type { DecimalSource } from '../../game/decimal';
import { formatScore } from '../../game/formatScore';
import { getRunState, runStore } from '../../game/store/runStore';
import { roundStore } from '../../game/store/roundStore';
import { getRunProfession } from '../../game/store/runReads';
import { selectRunSidebarModel, selectSidebarOverlayRevision } from '../../game/store/selectors/uiSelectors';
import { selectRoundTotalMiles } from '../../game/store/selectors/roundSelectors';
import { selectRoundReward, selectTargetMiles } from '../../game/store/selectors/runSelectors';
import { bindGameObject } from '../store/subscribe';
import { Button } from './Button';
import { prefersReducedMotion } from './buttonTheme';
import { addDifficultyImage, getDifficultyDef } from './DifficultyAssets';
import { DifficultyTooltip } from './DifficultyTooltip';
import { RoundScoreProgress } from './RoundScoreProgress';
import { HandScore } from './HandScore';
import type { LayoutMetrics } from './runLayout';
import { fitText, flourish, inset, rivet, trailIcon, trailShade, trailText } from './trailArt';

type RunModel = ReturnType<typeof selectRunSidebarModel>;
const R = UI.RUN;
const ROUTE_ART = ['beautiful_sunset.png', 'calm_river.png', 'strangers_ahead.png'];

function worldCenter(text: GameObjects.Text) {
  const { tx, ty } = text.getWorldTransformMatrix();
  return { x: tx, y: ty };
}

export class Sidebar extends GameObjects.Container {
  private readonly mobile: boolean;
  private readonly betweenRounds: boolean;
  private readonly shop: boolean;
  private readonly short: boolean;
  private readonly difficultyTooltip = new DifficultyTooltip();
  private readonly panel: GameObjects.Graphics;
  private readonly effects: GameObjects.Container;
  private effectBounds?: { x: number; y: number; w: number; h: number };
  private effectKey = '';
  private badge?: GameObjects.Graphics;
  private progress?: RoundScoreProgress;
  private score?: HandScore;
  private days?: GameObjects.Text;
  private rerolls?: GameObjects.Text;
  private nextTarget?: GameObjects.Text;
  private balance: GameObjects.Text;
  private cashW: number;
  private onJourneyInfo?: () => void;
  private onOptions?: () => void;
  private onModifiers?: () => void;

  constructor(scene: Scene, metrics: LayoutMetrics, title?: string) {
    super(scene, 0, 0);
    this.mobile = metrics.layoutMode === 'topbar';
    this.shop = metrics.surface === 'shop';
    this.betweenRounds = metrics.surface !== 'play';
    this.short = !this.mobile && metrics.height <= R.SHORT_H;
    this.setSize(this.mobile ? metrics.width : metrics.sidebarW, this.mobile ? metrics.topBarH : metrics.height);
    this.panel = scene.add.graphics();
    this.effects = scene.add.container();
    this.add(scene.add.tileSprite(0, 0, this.width, this.height, 'trail_wood').setOrigin(0));
    this.add(this.panel);
    this.drawEdge();
    const model = selectRunSidebarModel();
    const route = model.boss?.name ?? ROUND_NAMES[model.round - 1];
    const heading = metrics.surface === 'other' && title ? title : route;
    if (this.mobile) this.buildTopBar(model, heading);
    else this.buildRail(model, heading);
    this.add(this.effects);

    this.setDepth(UI.SIDEBAR_DEPTH).setScrollFactor(0);
    scene.add.existing(this);
    bindGameObject(this, runStore, selectRunSidebarModel, (next) => this.refresh(next));
    if (metrics.surface === 'play') {
      bindGameObject(
        this,
        roundStore,
        (r) => r && [r.day, r.rerollsRemaining, r.config.maxDays, r.config.targetMiles].join('/'),
        () => this.refresh(selectRunSidebarModel()),
      );
      bindGameObject(this, roundStore, selectSidebarOverlayRevision, () =>
        this.score?.sync(roundStore.getState()?.sidebarOverlay),
      );
    }
    this.syncRoundScoreFromStore();
  }

  private drawEdge(): void {
    const g = this.panel;
    const { width: w, height: h } = this;
    if (this.mobile) {
      g.fillStyle(TRAIL.SHADE).fillRect(0, h - 6, w, 8);
      g.fillStyle(TRAIL.OAK).fillRect(0, h - 5, w, 3);
      g.fillStyle(TRAIL.BRASS).fillRect(0, h - 5, w, 1);
      return;
    }
    g.fillStyle(TRAIL.INK, 0.24).fillRect(0, 0, w, h);
    g.fillStyle(TRAIL.SHADE).fillRect(w - 9, 0, 10, h);
    g.fillStyle(TRAIL.TIMBER).fillRect(w - 8, 0, 6, h);
    g.fillStyle(TRAIL.BRASS).fillRect(w - 8, 0, 2, h);
    g.fillStyle(TRAIL.OAK).fillRect(w - 4, 0, 1, h);
    g.fillStyle(TRAIL.INK, 0.4).fillRect(w, 0, 5, h);
    for (const y of [R.OUTER_PAD, h - R.OUTER_PAD]) rivet(g, w - 5, y);
  }

  private buildTopBar(model: RunModel, title: string): void {
    const gap = R.MOBILE_GAP;
    const pad = R.COMPACT_PAD;
    const cy = this.betweenRounds ? (this.height - gap) / 2 : R.ICON;
    const right = this.width - pad;
    this.profile(pad + R.TOUCH / 2, cy, R.TOUCH);
    this.controls(right - R.TOUCH * 2 - gap, cy, R.TOUCH * 2 + gap, true);
    const stakeX = right - (R.TOUCH + gap) * 2 - R.TOUCH / 2;
    this.difficulty(stakeX, cy, R.ICON);
    const cashRight = stakeX - R.TOUCH / 2;
    const titleLeft = pad + R.TOUCH + gap;
    const available = cashRight - titleLeft;
    this.cashW = Math.min(R.RAIL_DAYS_H, Math.round(available * 0.32));
    const titleW = available - this.cashW - gap;
    this.balance = trailText(this.scene, cashRight, cy, '', R.FONT_TITLE, {
      color: TRAIL.GOLD,
      font: FONTS.NUMBER,
      align: 1,
    });
    this.add(this.balance);
    this.add(
      trailText(this.scene, titleLeft, cy - gap * 1.5, title, R.FONT_BODY, {
        align: 0,
        font: FONTS.WESTERN,
        maxWidth: titleW,
      }),
    );
    const leg = this.shop
      ? 'Next  ·  ' + formatScore(selectTargetMiles(getRunState())) + ' mi'
      : 'Leg ' + model.leg + '  ·  Round ' + model.round + '/' + GAMEPLAY.ROUNDS_PER_LEG;
    const meta = trailText(this.scene, titleLeft, cy + gap * 2, leg, R.FONT_SMALL, {
      align: 0,
      color: TRAIL.MUTED,
      maxWidth: titleW,
    });
    this.add(meta);
    if (this.betweenRounds) {
      if (this.shop) this.nextTarget = meta.setData('max', titleW);
      return;
    }

    const y = R.ICON * 2;
    const w = this.width - 2 * pad;
    const h = this.height - y - pad;
    const half = Math.floor(w / 2);
    inset(this.panel, pad, y, half - gap, h);
    this.progress = new RoundScoreProgress(this.scene, pad + gap, y + gap, half - gap * 3, h - gap, true);
    this.score = new HandScore(this.scene, pad + half + gap, y, half - gap, h, true);
    this.add([this.progress, this.score]);
  }

  private buildRail(model: RunModel, title: string): void {
    const { width: w, height: h, short } = this;
    const compact = h < R.RAIL_COMPACT_H;
    const x = short ? R.COMPACT_PAD : R.HEADER_PAD;
    const width = w - x * 2 - R.MOBILE_GAP;
    const cx = x + width / 2;
    const headH = short
      ? R.TOUCH
      : Math.round(Math.max(R.HEADER_ART_MIN_H, Math.min(R.HEADER_ART_MAX_H, h * R.HEADER_ART_RATIO)));
    const footerH = short ? R.TOUCH + R.GAP : R.RAIL_FOOTER_H;
    const profileH = short ? R.TOUCH : compact ? R.RAIL_PERSON_COMPACT_H : R.RAIL_PERSON_H;
    const meterH = short ? R.RAIL_DAYS_COMPACT_H : compact ? R.RAIL_SCORE_COMPACT_H : R.RAIL_SCORE_H;
    const handH = short ? R.RAIL_DAYS_COMPACT_H : compact ? R.RAIL_HAND_COMPACT_H : R.RAIL_HAND_H;
    const daysH = short ? R.TOUCH : compact ? R.RAIL_DAYS_COMPACT_H : R.RAIL_DAYS_H;
    const footerY = h - footerH;
    const gap = Math.max(0, Math.min(R.GAP * 2, Math.floor((footerY - headH - meterH - handH - daysH - profileH) / 7)));
    let y = short ? R.MOBILE_GAP : x;
    this.routeSign(model, title, x, y, width, headH);
    y += headH + gap;
    if (this.betweenRounds) {
      this.journeyLedger(x, y, width, meterH + handH + gap);
      y += meterH + handH + gap;
    } else {
      this.progress = new RoundScoreProgress(this.scene, x, y, width, meterH, short);
      this.add(this.progress);
      y += meterH + gap;
      this.score = new HandScore(this.scene, x, y, width, handH, short);
      this.add(this.score);
      y += handH + gap;
      this.resources(x, y, width, daysH);
      y += daysH;
    }
    const profileY = footerY - profileH - gap;
    this.person(x, profileY, width, profileH);
    this.controls(x, footerY + (footerH - R.MOBILE_GAP) / 2, width, false);

    const space = profileY - y;
    this.effectBounds = { x, y: y + R.MOBILE_GAP, w: width, h: space - R.GAP };
    if (space >= R.TOUCH && !model.boss && !model.statusTraits.length) {
      const cy = Math.round(y + space / 2);
      const size = Math.min(R.PLANK_H, space - R.COMPACT_PAD);
      flourish(this.panel, cx, cy, width - R.GAP * 2, size);
      this.add(trailIcon(this.scene, 'skull', cx, cy, size));
    }
  }

  private routeSign(model: RunModel, title: string, x: number, y: number, w: number, h: number): void {
    const cx = x + w / 2;
    const round = model.round;
    const leg = 'LEG ' + model.leg + '   •   ROUND ' + round + '/' + GAMEPLAY.ROUNDS_PER_LEG;
    if (this.short) {
      this.difficulty(x + R.MINI_ICON, y + h / 2, R.ICON);
      this.add(
        trailText(this.scene, cx + R.MINI_ICON, y + h / 4, title, R.FONT_BODY, {
          font: FONTS.WESTERN,
          maxWidth: w - R.TOUCH,
        }),
      );
      this.add(
        trailText(this.scene, cx + R.MINI_ICON, y + (3 * h) / 4, leg, R.FONT_SMALL, {
          color: TRAIL.GOLD,
          maxWidth: w - R.TOUCH,
        }),
      );
      return;
    }

    const bg = this.panel;
    bg.fillStyle(TRAIL.SHADE).fillRect(x - 3, y - 3, w + 6, h + 8);
    bg.fillStyle(TRAIL.BRASS).fillRect(x - 1, y - 1, w + 2, h + 2);
    const scene = this.scene;
    const art = scene.add.image(cx, y + h / 2, 'trail_events', ROUTE_ART[round - 1]);
    const scale = Math.max(w / art.width, h / art.height);
    art.setScale(scale).setCrop((art.width - w / scale) / 2, (art.height - h / scale) / 2, w / scale, h / scale);
    this.add(art);
    this.add(trailShade(scene, 'caption', { x, y, w, h }));
    const edge = scene.add.graphics();
    edge.lineStyle(2, TRAIL.INK, 0.7).strokeRect(x + 1, y + 1, w - 2, h - 2);
    this.add(edge);
    this.difficulty(x + R.TOUCH / 2, y + R.TOUCH / 2, R.STAKE);
    this.add(
      trailText(scene, cx, y + h - R.TOUCH, title, R.HEADER_TITLE, {
        font: FONTS.WESTERN,
        stroke: 5,
        maxWidth: w - R.GAP,
      }),
    );
    this.add(
      trailText(scene, cx, y + h - R.OUTER_PAD, leg, R.HEADER_LABEL, {
        color: TRAIL.GOLD,
        tracking: 1.4,
        stroke: 3,
        maxWidth: w - R.GAP,
      }),
    );
  }

  private journeyLedger(x: number, y: number, w: number, h: number): void {
    const scene = this.scene;
    const cx = x + w / 2;
    const half = h / 2;
    const compact = this.short;
    const small = compact ? R.FONT_SMALL : R.FONT_LABEL;
    const large = compact ? R.FONT_TITLE : R.FONT_LARGE;
    const gap = compact ? R.MOBILE_GAP : R.GAP;
    inset(this.panel, x, y, w, half - gap / 2);
    const label = this.scene.scene.key === 'Payout' ? 'ROUND TARGET' : 'NEXT ROUND';
    this.add(trailText(scene, cx, y + half * 0.2, label, small, { color: TRAIL.MUTED, tracking: 1.6 }));
    this.nextTarget = trailText(scene, cx, y + half * 0.5, '', large, { font: FONTS.NUMBER });
    this.nextTarget.setData('max', w - R.GAP);
    this.add(this.nextTarget);
    this.add(
      trailText(scene, cx, y + half * 0.77, 'Base reward   $' + selectRoundReward(getRunState()), small, {
        color: TRAIL.GOLD,
      }),
    );
    y += half + gap / 2;
    inset(this.panel, x, y, w, half - gap / 2, TRAIL.FELT, TRAIL.BRASS);
    this.add(trailText(scene, cx, y + half * 0.23, 'CASH ON HAND', small, { color: TRAIL.TEXT, tracking: 1.6 }));
    const iconSize = compact ? R.ICON : R.TOUCH;
    this.add(trailIcon(scene, 'coins', x + w / 4, y + half * 0.6, iconSize));
    this.cashW = Math.min(w * 0.55, w / 2 - R.GAP);
    this.balance = trailText(scene, cx + iconSize / 2, y + half * 0.6, '', large, {
      font: FONTS.NUMBER,
      color: TRAIL.GOLD,
    });
    this.add(this.balance);
  }

  private resources(x: number, y: number, w: number, h: number): void {
    const half = (w - R.MOBILE_GAP) / 2;
    const stat = (left: number, name: string, icon: 'sun' | 'reroll') => {
      const cx = left + half / 2;
      inset(this.panel, left, y, half, h, TRAIL.LEATHER);
      const baseline = y + h * 0.63;
      const iconSize = this.short ? R.MINI_ICON : R.ICON;
      this.add(
        trailText(this.scene, cx, y + h * 0.24, name, this.short ? R.FONT_SMALL : R.FONT_LABEL, {
          color: TRAIL.MUTED,
          tracking: 1,
          maxWidth: half - R.GAP,
        }),
      );
      this.add(trailIcon(this.scene, icon, cx - iconSize * 0.7, baseline, iconSize));
      const value = trailText(this.scene, cx + iconSize * 0.6, baseline, '', this.short ? R.FONT_BODY : R.FONT_VALUE, {
        font: FONTS.NUMBER,
      });
      this.add(value);
      return value;
    };
    this.days = stat(x, 'DAYS LEFT', 'sun');
    this.rerolls = stat(x + half + R.MOBILE_GAP, 'REROLLS', 'reroll');
  }

  private person(x: number, y: number, w: number, h: number): void {
    const prof = getRunProfession();
    const size = this.short ? R.TOUCH : h >= R.RAIL_PERSON_H ? R.PORTRAIT : R.PORTRAIT_COMPACT;
    this.profile(x + size / 2, y + h / 2, size);
    const left = x + size + R.MOBILE_GAP;
    const room = w - size - R.MOBILE_GAP;
    const font = this.short ? R.FONT_LABEL : R.FONT_TITLE;
    this.add(
      trailText(this.scene, left, y + h * (this.betweenRounds ? 0.37 : 0.22), prof?.title ?? 'Traveler', font, {
        align: 0,
        font: FONTS.WESTERN,
        maxWidth: room,
      }),
    );
    if (prof && (!this.short || this.betweenRounds)) {
      this.add(
        trailText(
          this.scene,
          left,
          y + h * (this.betweenRounds ? 0.67 : 0.49),
          prof.name,
          this.short ? R.FONT_SMALL : R.FONT_LABEL,
          {
            align: 0,
            color: TRAIL.MUTED,
            maxWidth: room,
          },
        ),
      );
    }
    if (this.betweenRounds) return;
    const icon = this.short ? R.MINI_ICON : R.ICON;
    const baseline = y + h * 0.77;
    this.add(trailIcon(this.scene, 'coins', left + icon / 2, baseline, icon));
    this.balance = trailText(
      this.scene,
      left + icon + R.MOBILE_GAP,
      baseline,
      '',
      this.short ? R.FONT_BODY : R.FONT_TITLE,
      {
        color: TRAIL.GOLD,
        font: FONTS.NUMBER,
        align: 0,
      },
    );
    this.cashW = room - icon - R.MOBILE_GAP;
    this.add(this.balance);
  }

  private profile(x: number, y: number, size: number): void {
    const prof = getRunProfession();
    if (prof) {
      const portrait = this.scene.add.image(x, y, 'professions', prof.id + '.png');
      portrait.setScale(size / Math.max(portrait.width, portrait.height));
      this.add(portrait);
    }
    const professionZone = this.scene.add.zone(x, y, size, size).setInteractive({ useHandCursor: true });
    professionZone.on('pointerdown', () => this.onModifiers?.());
    this.add(professionZone);
    this.badge = this.scene.add.graphics();
    this.badge.fillStyle(TRAIL.SHADE).fillCircle(0, 0, 8).fillStyle(TRAIL.RED).fillCircle(0, 0, 6);
    this.badge.setPosition(x + size / 2 - R.MOBILE_GAP, y - size / 2 + R.MOBILE_GAP);
    this.add(this.badge);
  }

  private difficulty(x: number, y: number, size: number): void {
    const scene = this.scene;
    const level = selectRunSidebarModel().difficulty;
    addDifficultyImage(scene, this, level, x, y, size);
    const hit = scene.add.zone(x, y, R.TOUCH, R.TOUCH).setInteractive({ useHandCursor: true });
    this.add(hit);
    hit.on('pointerover', () => {
      this.difficultyTooltip.show(scene, getDifficultyDef(level), x, y + size / 2, {
        minX: R.COMPACT_PAD,
        maxX: this.short ? scene.scale.width : this.width - R.COMPACT_PAD,
        minY: y + size / 2,
      });
    });
    hit.on('pointerout', (pointer: Input.Pointer) => {
      if (!pointer.wasTouch) this.difficultyTooltip.hide();
    });
    this.once('destroy', () => this.difficultyTooltip.hide());
  }

  private controls(x: number, cy: number, w: number, iconsOnly: boolean): void {
    const gap = R.MOBILE_GAP;
    const optionW = R.TOUCH;
    const journeyW = w - gap - optionW;
    const info = new Button(
      this.scene,
      x + journeyW / 2,
      cy,
      iconsOnly ? '' : this.short ? 'Journal' : 'Journey Info',
      {
        variant: 'secondary',
        width: journeyW,
        height: R.TOUCH,
        trail: true,
      },
    )
      .setTrailIcon('book', R.MINI_ICON)
      .onClick(() => this.onJourneyInfo?.());
    const menu = new Button(this.scene, x + w - optionW / 2, cy, '', {
      variant: 'dark',
      width: optionW,
      height: R.TOUCH,
      trail: true,
    })
      .setTrailIcon('settings', R.ICON)
      .onClick(() => this.onOptions?.());
    this.add([info, menu]);
  }

  private refresh(model: RunModel): void {
    const value = '$' + model.balance;
    const changed = this.balance.text !== '' && this.balance.text !== value;
    if (changed) this.scene.tweens.killTweensOf(this.balance);
    if (this.balance.text !== value) fitText(this.balance.setText(value), this.cashW);
    if (changed && !prefersReducedMotion()) {
      this.scene.tweens.add({
        targets: this.balance,
        scale: this.balance.scale * ANIM.HUD_POP_SCALE,
        duration: ANIM.HUD_POP_MS,
        yoyo: true,
        ease: 'Back.easeOut',
      });
    }
    if (this.nextTarget) {
      const goal = formatScore(selectTargetMiles(getRunState())) + ' mi';
      fitText(this.nextTarget.setText(this.mobile ? 'Next  ·  ' + goal : goal), this.nextTarget.getData('max'));
    }
    this.updateData(model);
    this.progress?.setTarget(model.targetMiles);
    this.refreshEffects(model);
  }

  private refreshEffects(model: RunModel): void {
    const { boss, statusTraits: traits } = model;
    const key = JSON.stringify([boss?.id, traits]);
    if (key === this.effectKey) return;
    this.effectKey = key;
    this.effects.removeAll(true);
    this.badge?.setVisible(!!boss || traits.length > 0);
    if (!this.effectBounds || (!boss && traits.length === 0)) return;
    const { x, y, w, h } = this.effectBounds;
    if (h < R.TOUCH) return;
    const itemH = Math.min(h, R.RAIL_BOSS_H);
    const top = Math.round(y + (h - itemH) / 2);
    const g = this.scene.add.graphics();
    const negative = boss || traits.some((t) => t.polarity === 'negative');
    inset(g, x, top, w, itemH, negative ? TRAIL.LEATHER : TRAIL.FELT);
    this.effects.add(g);
    let left = x + R.GAP;
    if (boss) {
      const size = Math.min(itemH - R.GAP, R.RAIL_DAYS_COMPACT_H);
      const portrait = this.scene.add.image(left + size / 2, top + itemH / 2, 'bosses', boss.id + '.png');
      portrait.setScale(size / Math.max(portrait.width, portrait.height));
      this.effects.add(portrait);
      left += size + R.MOBILE_GAP;
    }
    const room = x + w - left - R.GAP;
    const count = traits.length + (boss ? 1 : 0);
    const title = (boss?.name ?? traits[0].label) + (count > 1 ? '  +' + (count - 1) : '');
    this.effects.add(
      trailText(this.scene, left, top + R.FONT_LABEL, title, R.FONT_LABEL, {
        color: negative ? TRAIL.DANGER : TRAIL.GREEN,
        align: 0,
        maxWidth: room,
      }),
    );
    const text = boss?.description ?? traits[0].lines.join(' ');
    const body = trailText(this.scene, left, top + R.ICON, text, R.FONT_LABEL, { align: 0 }).setOrigin(0);
    body.setWordWrapWidth(room).setAlign('left');
    if (body.height > itemH - R.ICON) body.setText('View effects ›').setFontSize(R.FONT_SMALL);
    this.effects.add(body);
    const zone = this.scene.add.zone(x + w / 2, top + itemH / 2, w, itemH).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => this.onModifiers?.());
    this.effects.add(zone);
  }

  updateData(data: Pick<RunModel, 'daysRemaining' | 'rerolls'>): void {
    this.days?.setText(String(data.daysRemaining));
    this.rerolls?.setText(String(data.rerolls));
  }

  get hasRoomForEffects(): boolean {
    return (this.effectBounds?.h ?? 0) >= UI.RUN.RAIL_DAYS_COMPACT_H;
  }

  setJourneyInfoCallback(cb: () => void): void {
    this.onJourneyInfo = cb;
  }
  setOptionsCallback(cb: () => void): void {
    this.onOptions = cb;
  }
  setModifiersCallback(cb: () => void): void {
    this.onModifiers = cb;
  }
  getLayoutMode(): LayoutMode {
    return this.mobile ? 'topbar' : 'sidebar';
  }
  getSidebarWidth(): number {
    return this.width;
  }

  syncRoundScoreFromStore(): void {
    this.progress?.setInstant(selectRoundTotalMiles() ?? 0, selectRunSidebarModel().targetMiles);
  }
  setRoundScoreAnimated(value: DecimalSource): void {
    this.progress?.animateTo(value, selectRunSidebarModel().targetMiles);
  }
  setMilesAnimated(value: DecimalSource): void {
    this.score?.setMiles(value);
    this.shakeMilesPill();
  }
  setMultAnimated(value: DecimalSource): void {
    this.score?.setMult(value);
    this.shakeMultPill();
  }
  shakeMilesPill(): void {
    this.score?.pulse(this.score.miles);
  }
  shakeMultPill(intense = false): void {
    this.score?.pulse(this.score.mult, intense);
  }
  clearHandDisplay(): void {
    this.score?.setHand();
  }
  getMilesPillWorldPos() {
    return worldCenter(this.score!.miles);
  }
  getMultPillWorldPos() {
    return worldCenter(this.score!.mult);
  }
  getHandUpgradeY(): number {
    return this.score ? worldCenter(this.score.hand).y : this.height / 2;
  }
}
