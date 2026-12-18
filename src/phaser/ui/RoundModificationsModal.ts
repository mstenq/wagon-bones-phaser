// Profession, boss and active trail effects share a measured, scrollable list.
import { GameObjects, Scene } from 'phaser';
import { FONTS, TRAIL, UI } from '../../game/Constants';
import { getRunProfession } from '../../game/store/runReads';
import { selectRunSidebarModel } from '../../game/store/selectors/uiSelectors';
import { createModalActionButton, createModalShell, finalizeModal, wireModalBackdropDismiss } from './modalShell';
import { createScrollableViewport } from './ScrollableViewport';
import { inset } from './trailArt';

const D = UI.DIALOG;
type Section = {
  label: string;
  detail: string;
  color: string;
  image?: { key: string; frame: string };
};

function sections(): Section[] {
  const { boss, statusTraits } = selectRunSidebarModel();
  const profession = getRunProfession();
  const result: Section[] = [];
  if (boss) {
    result.push({
      label: boss.name,
      detail: boss.description,
      color: TRAIL.DANGER,
      image: { key: 'bosses', frame: boss.id + '.png' },
    });
  }
  for (const trait of statusTraits) {
    result.push({
      label: trait.label,
      detail: trait.lines.join('\n'),
      color: trait.polarity === 'positive' ? TRAIL.GREEN : TRAIL.DANGER,
    });
  }
  if (profession) {
    const item = profession.specialEquipment;
    const synergy = item ? '\n\n' + item.name + '  ·  ' + item.effect : '';
    result.push({
      label: profession.title + '  ·  ' + profession.name,
      detail: profession.description + synergy,
      color: TRAIL.GOLD,
      image: { key: 'professions', frame: profession.id + '.png' },
    });
  }
  return result;
}

export class RoundModificationsModal extends GameObjects.Container {
  constructor(scene: Scene, contentX: number, width: number, height: number, contentY = 0) {
    super(scene, 0, 0);
    const panelW = Math.min(D.MODIFIER_W, width - D.MARGIN);
    const list = scene.add.container();
    let y = 0;
    for (const section of sections()) {
      y += this.addSection(list, section, panelW - 2 * D.INSET, y) + UI.RUN.MOBILE_GAP;
    }
    const frame = D.FOOTER_H * 2;
    const panelHeight = Math.min(height - D.MARGIN, Math.max(D.INTRO_MIN_H, y + frame));
    const { layout, dim, panel, title } = createModalShell(scene, 'Round Info', {
      contentX,
      width,
      height,
      contentY,
      panelHeight,
      panelMaxWidth: D.MODIFIER_W,
      panelWidthInset: D.MARGIN,
    });
    const close = () => this.destroy();
    const blocker = wireModalBackdropDismiss(dim, close, layout, scene);
    this.add([dim, blocker, panel, title]);

    const viewport = createScrollableViewport({
      scene,
      x: layout.panelX + D.INSET,
      y: layout.panelY + D.FOOTER_H,
      width: panelW - 2 * D.INSET,
      height: panelHeight - frame,
    });
    this.add(viewport.root);
    viewport.content.add(list);
    viewport.setContentHeight(y);
    this.once('destroy', () => viewport.destroy());
    this.add(
      createModalActionButton(scene, layout, close, {
        label: 'Close',
        bottomOffset: D.FOOTER_H / 2,
        buttonHeight: UI.RUN.TOUCH,
      }),
    );
    finalizeModal(this, scene);
  }

  private addSection(parent: GameObjects.Container, section: Section, width: number, y: number): number {
    const pad = D.INSET;
    const icon = section.image ? D.MODIFIER_ICON + pad : 0;
    const left = -width / 2 + pad + icon;
    const style = {
      fontFamily: FONTS.TITLE,
      fontSize: UI.RUN.FONT_LABEL + 'px',
      resolution: 2,
      wordWrap: { width: width - pad * 2 - icon },
      lineSpacing: D.BODY_LINE_SPACING,
    };
    const label = this.scene.add.text(left, y + pad, section.label, {
      ...style,
      fontSize: UI.RUN.FONT_BODY + 'px',
      color: section.color,
    });
    const body = this.scene.add.text(left, label.y + label.height + UI.RUN.MOBILE_GAP, section.detail, {
      ...style,
      color: TRAIL.TEXT,
    });
    const h = Math.max(body.y + body.height - y + pad, icon + pad);
    const bg = this.scene.add.graphics();
    inset(bg, -width / 2, y, width, h);
    parent.add([bg, label, body]);
    if (section.image) {
      const picture = this.scene.add.image(
        left - pad - D.MODIFIER_ICON / 2,
        y + pad + D.MODIFIER_ICON / 2,
        section.image.key,
        section.image.frame,
      );
      picture.setScale(D.MODIFIER_ICON / Math.max(picture.width, picture.height));
      parent.add(picture);
    }
    return h;
  }
}
