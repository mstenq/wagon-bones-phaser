import { Scene, type GameObjects } from 'phaser';
import { EventBus, Events } from '../../game/EventBus';
import { gameFacade } from '../../game/facade';
import { getRunState } from '../../game/store';
import { TRAIL, UI, DIFFICULTIES } from '../../game/Constants';
import type { DifficultyLevel } from '../../game/types';
import { getProfessionById } from '../../data/professions';
import { startAutoSaveLoop } from '../AutoSaveManager';
import { getHighestUnlockedDifficulty, isDifficultyUnlocked } from '../../game/UserStats';
import { SeededRunModal } from '../ui/SeededRunModal';
import { difficultyTextureKey, getDifficultyDef } from '../ui/DifficultyAssets';
import { JourneyPicker } from '../ui/JourneyPicker';
import { heading, paragraph, section } from '../ui/frontier';
import { diamond, inset, trailIcon, trailText } from '../ui/trailArt';

const P = UI.PICKER;
const F = UI.FRONTIER;
export class DifficultySelectScene extends Scene {
  private picker: JourneyPicker;
  private selectedLevel: DifficultyLevel;
  private professionId: string;
  private seededRunModal: SeededRunModal | null = null;

  constructor() {
    super('DifficultySelect');
  }

  create(data: { level?: DifficultyLevel; detail?: boolean } = {}) {
    const profession = getRunState().professionId;
    if (!profession) {
      this.scene.start('ProfessionSelect', {});
      return;
    }
    this.professionId = profession;
    const unlocked = getHighestUnlockedDifficulty(profession);
    this.selectedLevel = data.level ?? unlocked;
    this.picker = new JourneyPicker(this, {
      title: 'Choose Your Trail',
      selected: this.selectedLevel - 1,
      detail: data.detail,
      choices: DIFFICULTIES.map((d) => ({
        id: d.id,
        title: d.name,
        level: d.level,
        texture: difficultyTextureKey(d.level),
        locked: d.level > unlocked,
      })),
      select: (i) => this.selectDifficulty(DIFFICULTIES[i].level),
      back: () => this.scene.start('ProfessionSelect', { selected: this.professionId }),
      confirm: () => this.embarkWithSeed(''),
      seed: () => this.openSeededRunModal(),
      body: (parent, w, y, compact) => this.details(parent, w, y, compact),
    });
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize, this);
      this.seededRunModal?.destroy();
      this.seededRunModal = null;
    });
    EventBus.emit(Events.SCENE_READY, this);
  }

  private onResize() {
    if (this.seededRunModal?.active) return;
    this.scene.restart({ level: this.selectedLevel, detail: this.picker.detailOpen });
  }

  private selectDifficulty(level: DifficultyLevel) {
    this.selectedLevel = level;
    this.picker.select(level - 1);
  }

  private openSeededRunModal() {
    if (!isDifficultyUnlocked(this.professionId, this.selectedLevel) || this.seededRunModal?.active) return;
    const { width, height } = this.scale;
    this.seededRunModal = new SeededRunModal(
      this,
      (seed) => this.embarkWithSeed(seed),
      () => {
        this.seededRunModal = null;
        if (width !== this.scale.width || height !== this.scale.height) this.onResize();
      },
    );
  }

  private embarkWithSeed(seed: string) {
    if (!isDifficultyUnlocked(this.professionId, this.selectedLevel)) return;
    gameFacade.meta.setDifficulty(this.selectedLevel);
    const finalSeed = seed.trim() || gameFacade.meta.generateRunSeed();
    gameFacade.meta.initRunRng(finalSeed);
    gameFacade.meta.grantProfessionStartingEquipment();
    gameFacade.meta.assignBosses();
    startAutoSaveLoop();
    this.scene.start('RoundSelect', {});
  }

  private details(parent: GameObjects.Container, w: number, y: number, compact: boolean) {
    const level = this.selectedLevel;
    const diff = getDifficultyDef(level);
    const prof = getProfessionById(this.professionId)!;
    const gap = compact ? P.COMPACT_GAP : P.DETAIL_GAP;
    const titleH = compact ? P.LEVEL_H : P.TITLE_CARD;
    parent.add(section(this, 0, y + F.ROW / 2, w, 'Difficulty ' + level + ' of ' + DIFFICULTIES.length));
    y += F.ROW;
    parent.add(heading(this, 0, y + titleH / 2, w, diff.name, compact ? P.PROFILE_SMALL : P.PROFILE_NAME, TRAIL.GOLD));
    y += titleH + gap;
    const description = paragraph(this, 0, y, w, diff.description, F.BODY);
    parent.add(description);
    y += description.displayHeight + gap;
    const locked = !isDifficultyUnlocked(this.professionId, level);
    const effects = diff.effects.length ? diff.effects : ['No extra penalties'];
    const h = F.ROW * (effects.length + 1) + F.PAD;
    const g = this.add.graphics();
    inset(g, -w / 2, y, w, h);
    parent.add([g, section(this, 0, y + F.ROW / 2 + UI.RUN.MOBILE_GAP, w - 2 * F.PAD, 'Trail penalties')]);
    for (const [i, line] of effects.entries()) {
      const lineY = y + F.ROW * (i + 1.5) + UI.RUN.MOBILE_GAP;
      g.fillStyle(TRAIL.BRASS);
      diamond(g, -w / 2 + F.GUTTER, lineY, F.RIM);
      parent.add(
        trailText(this, -w / 2 + F.GUTTER + F.PAD, lineY, line, F.SMALL, {
          align: 0,
          color: diff.effects.length ? TRAIL.TEXT : TRAIL.GREEN,
          maxWidth: w - 3 * F.GUTTER,
        }),
      );
    }
    y += h + gap;
    const status = locked
      ? 'Clear ' + DIFFICULTIES[level - 2].name + ' as ' + prof.title + ' to unlock.'
      : 'Travelling as ' + prof.title;
    const lock = paragraph(this, 0, y, w - F.GUTTER * 2, status, F.SMALL, locked ? TRAIL.MUTED : TRAIL.GREEN);
    parent.add([
      lock,
      trailIcon(
        this,
        locked ? 'lock' : 'wagon',
        -lock.displayWidth / 2 - F.PAD,
        y + lock.displayHeight / 2,
        UI.RUN.MINI_ICON,
      ),
    ]);
    return y + lock.displayHeight;
  }
}
