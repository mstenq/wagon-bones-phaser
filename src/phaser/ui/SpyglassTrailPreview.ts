// ─── SpyglassTrailPreview ───
// Static circular spy preview — image baked to a canvas texture (cover crop + circle clip).

import * as Phaser from 'phaser';
import { Scene } from 'phaser';
import { TRAIL, UI, TRAIL_EVENT } from '../../game/Constants';
import { getItemDisplayContext } from '../../game/displayContext';
import { getScoutsSpyglassInvestigateMiles } from '../../game/TrailEventsSystem';
import { TRAIL_EVENTS_SPY_ATLAS_KEY, computeCoverCrop, trailEventAtlasFrame } from '../../game/trailEventAssets';
import { centerX, centerY, heading, paragraph, sign } from './frontier';
import { rivet } from './trailArt';
import type { LayoutResult } from './SceneLayout';

export interface SpyglassTrailPreviewCallbacks {
  onAvoid: () => void;
  onInvestigate: () => void;
}

const BAKED_VIEW_PREFIX = 'spyglass_baked_';

export class SpyglassTrailPreview {
  private readonly toDestroy: Phaser.GameObjects.GameObject[] = [];

  private constructor(private readonly scene: Scene) {}

  static show(
    scene: Scene,
    layout: Pick<LayoutResult, 'contentX' | 'contentW' | 'contentCX' | 'contentTop' | 'contentBottom'>,
    eventId: string,
    callbacks: SpyglassTrailPreviewCallbacks,
  ): SpyglassTrailPreview {
    const preview = new SpyglassTrailPreview(scene);
    const { contentW, contentCX, contentTop, contentBottom } = layout;
    const R = UI.RUN;
    const E = UI.ENCOUNTER;
    const F = UI.FRONTIER;
    const h = contentBottom - contentTop;
    const split = h < E.LOW;
    const width = Math.min(contentW, split ? E.WIDE : E.SPY_W);
    const glassW = split ? width * E.SPY_CONTROL : width;
    const headH = h < E.SHORT_H ? F.TITLE_H : E.SPY_HEAD;
    const glassH = split ? h : h - headH - E.SPY_FOOT;
    const viewRadius = Math.floor(
      Math.min(TRAIL_EVENT.SPYGLASS_VIEW_RADIUS, Math.min(glassW, glassH) / 2 - E.SPY_RIM * 1.5),
    );
    const viewDiameter = viewRadius * 2;
    const top = contentTop + Math.max(0, (h - headH - E.SPY_FOOT - viewDiameter - E.SPY_RIM * 3) / 2);
    const left = contentCX - width / 2;
    const glassX = left + glassW / 2;
    const circleY = split ? contentTop + h / 2 : top + headH + viewRadius + E.SPY_RIM * 1.5;
    const bar = {
      x: split ? left + glassW : left,
      y: split ? contentTop + h / 2 : circleY + viewRadius + E.SPY_RIM * 2.5,
      w: split ? width - glassW : width,
      h: R.TOUCH,
    };
    const titleY = split ? centerY(bar) - F.BAR_HEIGHT : top + F.SUBHEAD;
    preview.track(heading(scene, centerX(bar), titleY, bar.w, 'Scout’s Spyglass', F.MOBILE_HEADER));
    if (headH === E.SPY_HEAD && !split)
      preview.track(
        paragraph(scene, centerX(bar), top + F.TITLE_H, width, 'Investigate to reveal the encounter.', F.SMALL),
      );
    const ring = scene.add.graphics().setDepth(7);
    ring.lineStyle(E.SPY_RIM * 2, TRAIL.SHADE).strokeCircle(glassX, circleY, viewRadius);
    ring.lineStyle(E.SPY_RIM, TRAIL.BRASS).strokeCircle(glassX, circleY, viewRadius);
    ring.lineStyle(2, TRAIL.LIGHT).strokeCircle(glassX, circleY, viewRadius - F.RIM);
    for (let i = 0; i < 8; i++)
      rivet(
        ring,
        glassX + viewRadius * Math.sin((i * Math.PI) / 4),
        circleY + viewRadius * Math.cos((i * Math.PI) / 4),
      );
    preview.track(ring);
    const investigateMiles = getScoutsSpyglassInvestigateMiles(getItemDisplayContext());
    const avoidW = Math.round(bar.w * E.SPY_CONTROL);
    preview.track(sign(scene, { ...bar, w: avoidW }, 'Avoid', 'secondary', callbacks.onAvoid, undefined, F.BODY));
    preview.track(
      sign(
        scene,
        { ...bar, x: bar.x + avoidW + R.MOBILE_GAP, w: bar.w - avoidW - R.MOBILE_GAP },
        'Investigate (+' + investigateMiles + ' mi)',
        'primary',
        callbacks.onInvestigate,
        undefined,
        F.BODY,
      ),
    );
    const atlasFrame = trailEventAtlasFrame(eventId);
    const spyTexture = scene.textures.get(TRAIL_EVENTS_SPY_ATLAS_KEY);
    if (scene.textures.exists(TRAIL_EVENTS_SPY_ATLAS_KEY) && spyTexture.has(atlasFrame)) {
      preview.showBakedCircleView(glassX, circleY, viewDiameter, atlasFrame, eventId);
    }

    scene.events.once('shutdown', () => preview.destroy());
    return preview;
  }

  private track(obj: Phaser.GameObjects.GameObject): void {
    this.toDestroy.push(obj);
  }

  private bakeCircularTexture(atlasFrame: string, eventId: string, diameter: number): string | null {
    const bakedKey = `${BAKED_VIEW_PREFIX}${eventId}_${diameter}`;
    if (this.scene.textures.exists(bakedKey)) {
      return bakedKey;
    }

    const atlas = this.scene.textures.get(TRAIL_EVENTS_SPY_ATLAS_KEY);
    const frame = atlas.get(atlasFrame);
    const srcImage = atlas.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const srcW = frame.width;
    const srcH = frame.height;
    if (!srcW || !srcH) return null;

    const { cropX, cropY, cropW, cropH } = computeCoverCrop(srcW, srcH, diameter, diameter);

    const canvas = document.createElement('canvas');
    canvas.width = diameter;
    canvas.height = diameter;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, diameter, diameter);
    ctx.save();
    ctx.beginPath();
    ctx.arc(diameter / 2, diameter / 2, diameter / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(srcImage, frame.cutX + cropX, frame.cutY + cropY, cropW, cropH, 0, 0, diameter, diameter);
    ctx.restore();

    if (this.scene.textures.exists(bakedKey)) {
      this.scene.textures.remove(bakedKey);
    }
    this.scene.textures.addCanvas(bakedKey, canvas);
    return bakedKey;
  }

  private showBakedCircleView(cx: number, cy: number, diameter: number, atlasFrame: string, eventId: string): void {
    const bakedKey = this.bakeCircularTexture(atlasFrame, eventId, diameter);
    if (!bakedKey) return;

    const view = this.scene.add.image(cx, cy, bakedKey).setDepth(5);
    view.setDisplaySize(diameter, diameter);
    view.setOrigin(0.5, 0.5);
    this.track(view);
  }

  destroy(): void {
    for (const obj of this.toDestroy) {
      obj.destroy();
    }
    this.toDestroy.length = 0;
  }
}
