import { GameObjects, Scene } from 'phaser';
import { FONTS, UI, DICE, TRAIL } from '../../game/Constants';
import type { Die } from '../../game/types';
import type { CardTemplate } from '../../data/items';
import diceEnhancements from '../../data/dice_enhancements';
import diceStickers from '../../data/dice_stickers';
import { DiceSprite } from './DiceSprite';

const ENHANCEMENT_INFO = new Map(diceEnhancements.map((e) => [e.id, e]));
const STICKER_INFO = new Map(diceStickers.map((s) => [s.id, s]));

export interface DiceCardVisualOptions {
  cardWidth: number;
  cardHeight: number;
  cornerRadius?: number;
  cardTemplate?: CardTemplate | null;
  showAuraLabel?: boolean;
  showStickerLabel?: boolean;
  interactive?: boolean;
}

export interface DiceCardVisualResult {
  templateImage: GameObjects.Image | null;
  diceSprite: DiceSprite;
  titleText: GameObjects.Text;
  stickerText: GameObjects.Text | null;
}

/** Shared dice card rendering used in shop and booster pack scenes. */
export function addDiceCardVisual(
  scene: Scene,
  parent: GameObjects.Container,
  die: Die,
  options: DiceCardVisualOptions,
): DiceCardVisualResult {
  const {
    cardWidth,
    cardHeight,
    cornerRadius = UI.CARD_RADIUS,
    cardTemplate = 'white-text',
    showAuraLabel = false,
    showStickerLabel = true,
    interactive = true,
  } = options;

  const enhInfo = die.enhancement ? ENHANCEMENT_INFO.get(die.enhancement) : null;
  const enhName = enhInfo ? enhInfo.name : 'Standard';

  const P = UI.PACK;
  const titleText = scene.add
    .text(0, cardHeight * (P.DICE_TITLE - 0.5), enhName, {
      fontFamily: FONTS.HEADING,
      fontSize: P.DICE_TEXT + 'px',
      resolution: 2,
      color: TRAIL.TEXT,
      align: 'center',
    })
    .setOrigin(0.5);
  titleText.setScale(
    Math.min(1, (cardWidth - P.LABEL_PAD) / titleText.width, (cardHeight * P.DICE_TITLE) / titleText.height),
  );
  parent.add(titleText);

  const diceSprite = new DiceSprite(scene, 0, cardHeight * (P.DICE_Y - 0.5), die, { showAuraLabel });
  diceSprite.setScale(Math.min(1, (cardWidth * P.DICE_FIT) / DICE.SIZE));
  if (!interactive) {
    diceSprite.disableInteractive();
  }
  parent.add(diceSprite);

  let stickerText: GameObjects.Text | null = null;
  if (showStickerLabel && die.sticker) {
    const stickerInfo = STICKER_INFO.get(die.sticker);
    const stickerLabel = stickerInfo ? stickerInfo.name : die.sticker.replace(/_/g, ' ');
    stickerText = scene.add
      .text(0, cardHeight * (P.DICE_FOOT - 0.5), stickerLabel, {
        fontFamily: FONTS.PRIMARY,
        fontSize: UI.FRONTIER.KICKER + 'px',
        resolution: 2,
        color: TRAIL.GOLD,
        align: 'center',
      })
      .setOrigin(0.5);
    stickerText.setScale(Math.min(1, (cardWidth * 0.72) / stickerText.width));
    parent.add(stickerText);
  }

  let templateImage: GameObjects.Image | null = null;
  if (cardTemplate) {
    const overlayKey = `card_template_${cardTemplate}`;
    if (scene.textures.exists(overlayKey)) {
      const roundedOverlayKey = `${overlayKey}_rounded_${Math.round(cardWidth)}x${Math.round(cardHeight)}_r${Math.round(cornerRadius)}`;
      if (!scene.textures.exists(roundedOverlayKey)) {
        const overlaySrc = scene.textures.get(overlayKey).getSourceImage() as HTMLImageElement;
        const overlayCanvas = scene.textures.createCanvas(roundedOverlayKey, cardWidth, cardHeight)!;
        const oCtx = overlayCanvas.getContext();

        oCtx.beginPath();
        oCtx.moveTo(cornerRadius, 0);
        oCtx.lineTo(cardWidth - cornerRadius, 0);
        oCtx.arcTo(cardWidth, 0, cardWidth, cornerRadius, cornerRadius);
        oCtx.lineTo(cardWidth, cardHeight - cornerRadius);
        oCtx.arcTo(cardWidth, cardHeight, cardWidth - cornerRadius, cardHeight, cornerRadius);
        oCtx.lineTo(cornerRadius, cardHeight);
        oCtx.arcTo(0, cardHeight, 0, cardHeight - cornerRadius, cornerRadius);
        oCtx.lineTo(0, cornerRadius);
        oCtx.arcTo(0, 0, cornerRadius, 0, cornerRadius);
        oCtx.closePath();
        oCtx.clip();

        const oScale = Math.max(cardWidth / overlaySrc.width, cardHeight / overlaySrc.height);
        const oDrawW = overlaySrc.width * oScale;
        const oDrawH = overlaySrc.height * oScale;
        const oDx = (cardWidth - oDrawW) / 2;
        const oDy = (cardHeight - oDrawH) / 2;
        oCtx.drawImage(overlaySrc, oDx, oDy, oDrawW, oDrawH);

        overlayCanvas.refresh();
      }

      templateImage = scene.add.image(0, 0, roundedOverlayKey).setOrigin(0.5);
      parent.add(templateImage);
    }
  }

  return { templateImage, diceSprite, titleText, stickerText };
}
