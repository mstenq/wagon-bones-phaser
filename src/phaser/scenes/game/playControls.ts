// Construction and spacing only. The scene owns the phase changes and the callbacks.
import type { Scene } from 'phaser';
import { TRAIL, UI } from '../../../game/Constants';
import { roundStore } from '../../../game/store/roundStore';
import { selectRunSidebarModel } from '../../../game/store/selectors/uiSelectors';
import { bindGameObject } from '../../store/subscribe';
import { Button, type ButtonVariant } from '../../ui/Button';
import type { LayoutMetrics } from '../../ui/runLayout';
import { trailIcon, trailText } from '../../ui/trailArt';
import type { GameHudLayout } from './gameHudLayout';

const R = UI.RUN;

type PlayActions = {
  roll: () => void;
  score: () => void;
  reroll: () => void;
  sort: () => void;
  skip: () => void;
};

export function buildPlayControls(scene: Scene, layout: LayoutMetrics, hud: GameHudLayout, actions: PlayActions) {
  const { btnCenterX, btnY, btnH, actionW, compact } = hud;
  const button = (x: number, w: number, title: string, variant: ButtonVariant, handle: () => void) => {
    const btn = new Button(scene, x, btnY, title, { width: w, height: btnH, variant, trail: true });
    return btn
      .setDepth(UI.PLAY_ACTION_DEPTH)
      .setLabelFontSize(compact ? R.FONT_BODY : R.FONT_TITLE)
      .onClick(handle);
  };
  const roll = button(btnCenterX, hud.soloW, 'Roll dice', 'primary', actions.roll);
  const score = button(hud.scoreBtnX, actionW, 'Select dice', 'primary', actions.score);
  const reroll = button(hud.rerollBtnX, actionW, 'Reroll all', 'warning', actions.reroll);
  const sort = button(btnCenterX, hud.sortBtnW, '', 'secondary', actions.sort).setTrailIcon('sort');
  const skip = button(btnCenterX, hud.groupW, 'Skip animation', 'secondary', actions.skip);
  if (actionW >= R.PLAY_ACTION_W) {
    score.setTrailIcon('star');
    reroll.setTrailIcon('reroll');
  }

  // On phones the resource counters share the bottom strip with the loaded die and pouch.
  if (layout.layoutMode === 'topbar') {
    const left = layout.contentX + R.LOADED_CONTROL_W + R.GAP;
    const right = layout.width - layout.pouchMargin - UI.POUCH_SIZE - R.MOBILE_GAP;
    const cx = (left + right) / 2;
    const days = trailText(scene, cx, hud.footerY - R.FONT_SMALL, '', R.FONT_LABEL, { align: 0 });
    const rerolls = trailText(scene, cx, hud.footerY + R.FONT_SMALL, '', R.FONT_LABEL, { align: 0 });
    const iconX = cx - R.ICON - R.MOBILE_GAP;
    for (const obj of [
      days,
      rerolls,
      trailIcon(scene, 'sun', iconX, days.y, R.MINI_ICON),
      trailIcon(scene, 'reroll', iconX, rerolls.y, R.MINI_ICON),
    ])
      obj.setDepth(UI.PLAY_ACTION_DEPTH);
    days.setX(iconX + R.OUTER_PAD);
    rerolls.setX(iconX + R.OUTER_PAD);
    bindGameObject(
      days,
      roundStore,
      (r) => r && [r.config.maxDays, r.day, r.rerollsRemaining].join('/'),
      () => {
        const model = selectRunSidebarModel();
        days.setText(model.daysRemaining + (model.daysRemaining === 1 ? ' day' : ' days'));
        rerolls.setText(model.rerolls + (model.rerolls === 1 ? ' reroll' : ' rerolls'));
      },
    );
  }
  const instruction = trailText(scene, layout.contentCX, hud.instructionY, '', compact ? R.FONT_LABEL : R.FONT_BODY, {
    color: TRAIL.TEXT,
    stroke: 3,
  })
    .setWordWrapWidth(layout.contentW)
    .setDepth(UI.PLAY_ACTION_DEPTH);
  const warning = trailText(scene, layout.contentCX, hud.warningY, '', compact ? R.FONT_BODY : R.FONT_TITLE, {
    color: TRAIL.DANGER,
    stroke: 5,
  })
    .setWordWrapWidth(layout.contentW)
    .setDepth(UI.PLAY_ACTION_DEPTH)
    .setVisible(false);

  const hide = () => {
    for (const button of [roll, score, reroll, sort, skip]) button.setVisible(false);
    warning.setVisible(false);
  };
  hide();
  return { roll, score, reroll, sort, skip, instruction, warning, hide };
}
