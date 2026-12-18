import type { Scene } from 'phaser';
import { TRAIL, UI } from '../../../game/Constants';
import type { TrailEventChoice, TrailEventDef } from '../../../game/facade/trail';
import { TRAIL_EVENTS_ATLAS_KEY, trailEventAtlasFrame } from '../../../game/trailEventAssets';
import {
  arrive,
  centerX,
  centerY,
  frame,
  heading,
  inside,
  paragraph,
  printImage,
  section,
  sign,
  type Area,
} from '../../ui/frontier';
import { trailShade } from '../../ui/trailArt';
import type { LayoutResult } from '../../ui/SceneLayout';

const E = UI.ENCOUNTER;
const R = UI.RUN;
const F = UI.FRONTIER;
export type EncounterLayout = Pick<LayoutResult, 'contentW' | 'contentCX' | 'contentTop' | 'contentBottom'>;

/** On low screens the pouch sits alongside the story, freeing the bottom row for choices. */
export function encounterArea(layout: EncounterLayout): Area {
  const { contentW, contentCX, contentTop, contentBottom } = layout;
  const h = contentBottom - contentTop;
  const beside = h < E.LOW;
  return {
    x: contentCX - contentW / 2,
    y: contentTop,
    w: contentW - (beside ? UI.POUCH_SIZE + R.GAP : 0),
    h: h + (beside ? UI.POUCH_SIZE + R.MOBILE_GAP : 0),
  };
}

export function encounterCard(
  scene: Scene,
  layout: EncounterLayout,
  event: TrailEventDef,
  choices: TrailEventChoice[],
  choose: (c: TrailEventChoice) => void,
) {
  const room = encounterArea(layout);
  const split = room.w >= E.WIDE && room.h >= E.SPLIT_H;
  const compact = room.h < E.SHORT_H;
  const w = Math.floor(Math.min(room.w, split ? E.MAX_W : E.TALL_W));
  const copyW = split ? Math.floor(w * E.CONTENT_FRACTION) : w;
  const tight = choices.length > 2 && room.h < UI.RESULTS.SHORT_LIMIT;
  const outer = tight ? R.MOBILE_GAP : compact ? R.COMPACT_PAD : F.PAD;
  const gap = tight ? R.PLANK_DEPTH : compact ? R.MOBILE_GAP : E.BUTTON_GAP;
  const areaW = copyW - outer * 2;
  const tiny = room.h < E.SPLIT_H;
  const buttonH = compact || room.h < R.SUMMARY_SPLIT_H ? R.TOUCH : E.BUTTON_H;
  const actionH = choices.length * buttonH + (choices.length - 1) * gap;
  const titleH = tight ? F.SUBHEAD : compact ? F.ROW : E.TITLE_H;
  const descSize = tight ? F.KICKER : tiny ? R.FONT_LABEL : compact ? F.SMALL : F.BODY;
  const maxH = Math.min(room.h, split ? E.WIDE_H : E.TALL_H);
  const mini = !split && maxH - actionH - 2 * outer < (compact ? E.HERO_LIMIT + F.PAD : E.HERO_LIMIT + E.MINI_HEADER_H);
  const miniArtW = Math.min(Math.floor(areaW * E.MINI_ART), maxH - actionH - 2 * outer - gap);
  const maxLinesW = mini ? areaW - miniArtW - gap : areaW;
  const desc = paragraph(scene, 0, 0, maxLinesW, event.description, descSize, TRAIL.TEXT, mini ? 'left' : 'center');
  const categoryH = split ? F.ROW : 0;
  const typeH = categoryH + titleH + desc.displayHeight + gap * 2;
  const artH = mini ? 0 : split ? maxH : Math.min(E.ART_H, Math.max(0, maxH - actionH - typeH - outer - E.ART_PAD));
  const h = split || mini ? maxH : artH + E.ART_PAD + actionH + typeH + outer;
  const root = scene.add.container(Math.round(centerX(room) - w / 2), Math.round(centerY(room) - h / 2));
  const border = scene.add.graphics();
  root.add(frame(border, { x: 0, y: 0, w, h }, TRAIL.WALNUT, TRAIL.BRASS, false));
  const controlsX = w - copyW + outer;
  const blockH = typeH + actionH;
  const controlsY = split ? Math.max(outer, (h - blockH) / 2) + typeH : h - outer - actionH;
  const artPad = E.ART_PAD;
  const imageSlot = mini
    ? { x: outer, y: outer, w: miniArtW, h: controlsY - outer - gap }
    : split
      ? inside({ x: 0, y: 0, w: w - copyW + artPad, h }, artPad)
      : { x: artPad, y: artPad, w: w - artPad * 2, h: artH };
  const frameId = trailEventAtlasFrame(event.id);
  if (scene.textures.get(TRAIL_EVENTS_ATLAS_KEY).has(frameId)) {
    root.add(printImage(scene.add.image(0, 0, TRAIL_EVENTS_ATLAS_KEY, frameId), imageSlot));
  }
  const category = event.category.replace(/_/g, ' ');
  if (!mini && !split) {
    root.add(trailShade(scene, 'caption', imageSlot));
    root.add(
      section(scene, centerX(imageSlot), imageSlot.y + imageSlot.h - F.SUBHEAD, imageSlot.w - 2 * F.GUTTER, category),
    );
  }
  const labelX = mini ? imageSlot.x + imageSlot.w + gap : controlsX;
  const cx = labelX + maxLinesW / 2;
  const textTop = mini ? outer : controlsY - typeH;
  if (split) root.add(section(scene, cx, textTop + categoryH / 2, maxLinesW, category));
  const title = heading(
    scene,
    mini ? labelX : cx,
    textTop + categoryH + titleH / 2,
    maxLinesW,
    event.name,
    compact ? F.SUBHEAD : E.TITLE,
    mini ? TRAIL.GOLD : TRAIL.TEXT,
  );
  if (mini) title.setOrigin(0, 0.5);
  const bodyY = textTop + categoryH + titleH + (compact ? 0 : gap / 2);
  desc.setPosition(mini ? labelX : cx, bodyY);
  if (mini) {
    desc.setScale(Math.min(1, (controlsY - gap - bodyY) / desc.height));
    const shift = Math.max(0, (controlsY - gap - bodyY - desc.displayHeight) / 2);
    title.y += shift;
    desc.y += shift;
  }
  root.add([title, desc]);
  const buttons = choices.map((choice, i) => {
    const box = { x: controlsX, y: Math.round(controlsY + i * (buttonH + gap)), w: areaW, h: buttonH };
    const button = sign(scene, box, choice.label, choices.length === 1 ? 'primary' : 'secondary', () => choose(choice));
    button.setWrappedCaption(compact ? F.SMALL : F.BODY);
    root.add(button);
    return button;
  });
  arrive(scene, root);
  return { root, buttons };
}
