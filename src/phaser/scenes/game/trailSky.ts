import type { Scene } from 'phaser';
import { ANIM, UI } from '../../../game/Constants';
import { prefersReducedMotion } from '../../ui/buttonTheme';
import type { LayoutMetrics } from '../../ui/runLayout';
import type { GameHudLayout } from './gameHudLayout';

const FLIGHT = 'trail_flight';
const R = UI.RUN;

/** A small flock crosses the gap between inventory and lifted dice. No gameplay RNG or input. */
export function addTrailSky(scene: Scene, layout: LayoutMetrics, hud: GameHudLayout): void {
  const skyH = hud.warningY - layout.contentTop;
  if (skyH < R.MIN_SKY_H || prefersReducedMotion()) return;
  if (!scene.anims.exists(FLIGHT)) {
    scene.anims.create({
      key: FLIGHT,
      frames: [0, 1, 2, 1, 0, 1, 1, 1].map((i) => ({ key: 'trail_icons', frame: R.BIRD_FRAME + i })),
      frameRate: ANIM.BIRD_FRAME_RATE,
      repeat: -1,
    });
  }
  const size = hud.compact ? R.BIRD_SMALL : R.BIRD_SIZE;
  const flock = scene.add.container().setAlpha(R.BIRD_TINT_ALPHA);
  R.BIRD_FLOCK.forEach(([x, y, scale], index) => {
    const bird = scene.add.sprite(x * size, y * size, 'trail_icons', R.BIRD_FRAME);
    bird.setDisplaySize(size * scale, size * scale);
    bird.play({ key: FLIGHT, startFrame: index, timeScale: 1 + index / 10 });
    flock.add(bird);
  });

  const altitude = layout.contentTop + skyH * 0.4;
  const span = layout.feltW + size * 6;
  const place = (t: number) => {
    const phase = (t + 0.27) % 1;
    const y = altitude - Math.sin(phase * Math.PI * 3) * size * 0.6;
    flock.setPosition(layout.feltX - size * 3 + span * phase, y);
  };
  place(0);
  scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: ANIM.BIRD_CROSSING_MS,
    repeat: -1,
    onUpdate: (tween) => place(tween.getValue() ?? 0),
  });
}
