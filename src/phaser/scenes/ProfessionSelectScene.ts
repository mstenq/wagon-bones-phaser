import { Scene, type GameObjects } from 'phaser';
import { EventBus, Events } from '../../game/EventBus';
import { gameFacade } from '../../game/facade';
import { getRunState } from '../../game/store';
import { getHighestDifficultyBeaten } from '../../game/UserStats';
import { getEquipmentDefById } from '../../game/equipmentCatalog';
import { DIFFICULTIES, GAMEPLAY, TRAIL, UI } from '../../game/Constants';
import professions, { type ProfessionDef } from '../../data/professions';
import { performLoadGame } from '../SaveLoadIO';
import { getDiceGroupDisplayLabel, groupDiceByVisualIdentity } from '../ui/diceGrouping';
import { DICE_ATLAS_KEY, resolveDiceAtlasFrame } from '../ui/diceAssets';
import { ItemCard } from '../ui/ItemCard';
import { JourneyPicker } from '../ui/JourneyPicker';
import { heading, paragraph, section } from '../ui/frontier';
import { inset, trailText } from '../ui/trailArt';
import { cardCopy } from '../ui/itemCard/cardLettering';

const P = UI.PICKER;
const F = UI.FRONTIER;

export class ProfessionSelectScene extends Scene {
  private picker: JourneyPicker;
  private selected: ProfessionDef;
  constructor() {
    super('ProfessionSelect');
  }

  create(data: { selected?: string; detail?: boolean } = {}) {
    const selectedId = data.selected ?? getRunState().professionId;
    const index = Math.max(
      0,
      professions.findIndex((p) => p.id === selectedId),
    );
    this.selected = professions[index];
    this.picker = new JourneyPicker(this, {
      title: 'Choose Your Profession',
      choices: professions.map((p) => ({
        id: p.id,
        title: p.title,
        texture: 'professions',
        frame: p.id + '.png',
        beaten: getHighestDifficultyBeaten(p.id),
      })),
      selected: index,
      detail: data.detail,
      back: () => this.scene.start('MainMenu', {}),
      load: () => void performLoadGame(this, { confirmOverwrite: false }),
      select: (i) => this.selectProfession(professions[i].id),
      body: (parent, w, y, compact) => this.profile(parent, w, y, compact),
      confirm: () => {
        gameFacade.meta.applyProfession(this.selected.id);
        gameFacade.meta.finalizeRunSetup();
        this.scene.start('DifficultySelect', {});
      },
    });
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.onResize, this));
    EventBus.emit(Events.SCENE_READY, this);
  }

  private onResize() {
    this.scene.restart({ selected: this.selected.id, detail: this.picker.detailOpen });
  }

  private selectProfession(id: string) {
    const index = professions.findIndex((p) => p.id === id);
    if (index < 0) return;
    this.selected = professions[index];
    this.picker.select(index);
  }

  private profile(parent: GameObjects.Container, w: number, y: number, compact: boolean) {
    const prof = this.selected;
    const gap = compact ? P.COMPACT_GAP : P.DETAIL_GAP;
    const titleH = compact ? P.LEVEL_H : P.TITLE_CARD;
    const title = heading(
      this,
      0,
      y + titleH / 2,
      w,
      prof.title,
      compact ? P.PROFILE_SMALL : P.PROFILE_NAME,
      TRAIL.GOLD,
    );
    y += titleH;
    const name = trailText(this, 0, y + F.ROW / 2, prof.name, P.PROFILE_INFO, { maxWidth: w });
    y += F.ROW + gap;
    const desc = paragraph(this, 0, y, w, prof.description, compact ? F.SMALL : F.BODY, TRAIL.TEXT);
    parent.add([title, name, desc]);
    y += desc.displayHeight + gap;
    const gear = prof.specialEquipment;
    if (gear) {
      parent.add(section(this, 0, y + F.ROW / 2, w, 'Equipment bonus'));
      y += F.ROW;
      const def = getEquipmentDefById(gear.id);
      const cardHeight = compact ? P.GEAR_SMALL_H : P.GEAR_H;
      const cardWidth = (cardHeight * UI.CARD_W) / UI.CARD_H;
      const pad = P.GEAR_INSET;
      const x = -w / 2 + pad;
      const textX = x + cardWidth + gap;
      const maxW = w / 2 - pad - textX;
      const description = cardCopy(this, [{ text: gear.effect, style: 'text' }], maxW, 'bonus');
      const boxH = Math.max(cardHeight, F.ROW + description.height) + 2 * pad;
      const bg = this.add.graphics();
      inset(bg, -w / 2, y, w, boxH);
      parent.add(bg);
      if (def) {
        const card = new ItemCard(this, x + cardWidth / 2, y + boxH / 2, def, {
          mode: 'inventory',
          showCost: false,
          cardScale: cardHeight / UI.CARD_H,
        });
        card.disableInteractive();
        parent.add(card);
      }
      const top = y + (boxH - description.height - F.ROW) / 2;
      parent.add(
        trailText(this, textX, top + F.ROW / 2, gear.name, P.EMPHASIS, { align: 0, color: TRAIL.GOLD, maxWidth: maxW }),
      );
      description.draw(parent, textX, top + F.ROW);
      y += boxH + gap;
    }
    y = this.startingDice(parent, w, y, compact);
    const best = getHighestDifficultyBeaten(prof.id);
    const record = best ? 'Best trail  ·  ' + DIFFICULTIES[best - 1].name : 'No trails cleared yet';
    parent.add(
      trailText(this, 0, y + gap + F.ROW / 2, record, F.SMALL, { color: best ? TRAIL.GOLD : TRAIL.MUTED, maxWidth: w }),
    );
    return y + gap + F.ROW;
  }

  private startingDice(parent: GameObjects.Container, w: number, y: number, compact: boolean) {
    const dice = this.selected.startingDice.map((enhancement, i) =>
      gameFacade.meta.createPreviewDie({
        id: 'preview_' + i,
        enhancement,
        value: enhancement === 'stone' ? 0 : 6,
      }),
    );
    const groups = groupDiceByVisualIdentity(dice).map((g) => ({ die: g.representative, count: g.dice.length }));
    if (dice.length < GAMEPLAY.STARTING_DICE)
      groups.push({
        die: gameFacade.meta.createPreviewDie({ id: 'preview_standard', enhancement: null, value: 6 }),
        count: GAMEPLAY.STARTING_DICE - dice.length,
      });
    parent.add(section(this, 0, y + F.ROW / 2, w, 'Starting dice'));
    y += F.ROW;
    const size = compact ? P.MINI_DICE : P.FULL_DICE;
    const cols = Math.min(groups.length, Math.floor(w / P.DIE_CELL_W));
    const rowH = size + F.ROW;
    const pitch = w / cols;
    for (const [i, { die, count }] of groups.entries()) {
      const row = Math.floor(i / cols);
      const visible = Math.min(cols, groups.length - row * cols);
      const x = ((i % cols) - (visible - 1) / 2) * pitch;
      const top = y + row * rowH;
      const image = this.add
        .image(x, top + size / 2, DICE_ATLAS_KEY, resolveDiceAtlasFrame(this, die))
        .setDisplaySize(size, size);
      const label = trailText(this, x, top + size + F.ROW / 2, getDiceGroupDisplayLabel(die, count), F.DICE_LABEL, {
        maxWidth: pitch - UI.RUN.MOBILE_GAP,
      });
      parent.add([image, label]);
    }
    return y + Math.ceil(groups.length / cols) * rowH;
  }
}
