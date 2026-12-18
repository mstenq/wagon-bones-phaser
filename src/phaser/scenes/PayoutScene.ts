// ─── PayoutScene ───
// Shows a Balatro-style payout breakdown after winning a round.
// Displays round reward, remaining days bonus, and interest earned,
// then lets the player collect and proceed to the shop.

import { Scene } from 'phaser';
import { EventBus, Events } from '../../game/EventBus';
import { gameFacade } from '../../game/facade';
import { getRunState } from '../../game/store';
import { selectProfession, selectStoryVictoryOffered } from '../../game/store/selectors/runSelectors';
import { TRAIL, GAMEPLAY } from '../../game/Constants';
import { milesFromSave } from '../../game/scoreMath';
import { showPayout, type ReceiptRow } from './payoutReceipt';
import { buildVictoryGameOverData } from './GameOver';
import { recordEquipmentVictory, recordStoryVictory } from '../../game/UserStats';
import { resolveEquipmentList } from '../../game/store/resolve';
import { getSceneState, sceneActions } from '../../game/store/sceneStore';
import type { DecimalSource } from '../../game/decimal';
import type { PayoutBreakdown, PayoutPresentationState } from '../../game/store/types';
import { createRunSceneShell } from './runSceneShell';
import { consumeAndStartImmediatePackOpens } from './immediatePackFlow';

export interface PayoutData {
  totalMiles: DecimalSource;
  targetMiles: DecimalSource;
  daysRemaining: number;
  rerollsRemaining: number;
  leg: number;
  round: number;
  isVictory: boolean;
}

/** @deprecated Use sceneStore.payout; kept for resize typing during migration. */
export type { PayoutBreakdown };

function presentationToView(p: PayoutPresentationState): PayoutData {
  return {
    totalMiles: milesFromSave(p.totalMilesSave),
    targetMiles: milesFromSave(p.targetMilesSave),
    daysRemaining: p.daysRemaining,
    rerollsRemaining: p.rerollsRemaining,
    leg: p.leg,
    round: p.round,
    isVictory: p.isVictory,
  };
}

export class PayoutScene extends Scene {
  constructor() {
    super('Payout');
  }

  create(_data: PayoutData = {} as PayoutData) {
    const payoutState = getSceneState().payout;
    if (!payoutState) {
      throw new Error('PayoutScene requires sceneStore.payout (set before scene.start)');
    }

    const data = presentationToView(payoutState.presentation);
    const payout = payoutState.breakdown;
    const investmentBonus = payoutState.presentation.investmentBonus;

    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.onResize, this));

    const shell = createRunSceneShell(this, {
      layout: { vista: 6, sidebarTitle: 'PAYOUT' },
      consumableReturnScene: 'Payout',
    });
    const rows = this.buildPayoutRows(payout, data, investmentBonus);
    showPayout(this, shell.layout, data, rows, payout.total + investmentBonus, () =>
      this.collect(payout, data, investmentBonus),
    );

    EventBus.emit(Events.SCENE_READY, this);
  }

  private collect(payout: PayoutBreakdown, data: PayoutData, investmentBonus: number) {
    const journeyDone = gameFacade.meta.collectPayout(payout.total, investmentBonus);

    sceneActions.clearPayout();

    if (journeyDone) {
      const run = getRunState();
      if (selectStoryVictoryOffered(run) && run.professionId) {
        recordStoryVictory(run.professionId, run.difficulty);
        const heldIds = resolveEquipmentList(run).map((e) => e.def.id);
        recordEquipmentVictory(heldIds, run.difficulty);
      }
    }

    if (this.processImmediateTagFlowAfterPayout(journeyDone)) {
      return;
    }

    if (journeyDone) {
      this.scene.start('GameOver', buildVictoryGameOverData(data.totalMiles, data.targetMiles));
    } else {
      this.scene.start('TrailEvent', {});
    }
  }

  private processImmediateTagFlowAfterPayout(journeyDone: boolean): boolean {
    gameFacade.meta.processChangeOfGuardTags();
    gameFacade.meta.processImmediateTags();

    if (consumeAndStartImmediatePackOpens(this, journeyDone ? 'RoundSelect' : 'TrailEvent')) {
      return true;
    }

    const equipTags = gameFacade.meta.consumeTagsByCategory('immediate_equipment');
    for (const tag of equipTags) {
      gameFacade.meta.processJunkPileTag(tag);
    }

    return false;
  }

  private buildPayoutRows(payout: PayoutBreakdown, data: PayoutData, investmentBonus = 0): ReceiptRow[] {
    const rows: ReceiptRow[] = [];
    const run = getRunState();
    const profession = selectProfession(run);

    const roundName =
      data.round === GAMEPLAY.ROUNDS_PER_LEG ? 'Showdown' : data.round === 2 ? 'River Ford' : 'Mile Marker';
    if (payout.roundReward === 0 && run.difficulty >= 2 && data.round === 1) {
      rows.push({
        label: 'Thin Supplies',
        amount: 'No reward',
        highlight: true,
        amountColor: TRAIL.STAMP,
      });
    } else {
      rows.push({ label: roundName, amount: `$${payout.roundReward}`, highlight: true });
    }

    if (payout.dayBonus > 0) {
      rows.push({
        label: `Remaining Day${payout.dayBonus !== 1 ? 's' : ''} ($1 each)`,
        amount: `$${payout.dayBonus}`,
      });
    }

    const noInterest = !!(profession?.modifiers as Record<string, unknown>)?.noInterest;
    if (!noInterest) {
      if (payout.interest > 0) {
        rows.push({
          label: `Interest ($1 per $${GAMEPLAY.INTEREST_PER}, $${run.interestCap / GAMEPLAY.INTEREST_PER} max)`,
          amount: `$${payout.interest}`,
        });
      } else if (payout.savingsAccountInterest === 0) {
        rows.push({
          label: `Interest ($1 per $${GAMEPLAY.INTEREST_PER})`,
          amount: '$0',
        });
      }
      if (payout.savingsAccountInterest > 0) {
        rows.push({
          label: `Savings Account ($${payout.savingsAccountRate} per $${payout.savingsAccountChunk})`,
          amount: `$${payout.savingsAccountInterest}`,
        });
      }
    }

    if (payout.rerollBonus > 0) {
      rows.push({
        label: `Unused Rerolls ($1 each)`,
        amount: `$${payout.rerollBonus}`,
      });
    }

    if (payout.loadedDiceBonus > 0) {
      rows.push({
        label: 'Loaded Dice ($1 each)',
        amount: `$${payout.loadedDiceBonus}`,
        highlight: true,
      });
    }

    if (payout.equipmentMoney > 0) {
      rows.push({
        label: `Equipment Bonus`,
        amount: `$${payout.equipmentMoney}`,
        highlight: true,
      });
    }

    if (investmentBonus > 0) {
      rows.push({
        label: 'Bounty Payout',
        amount: `$${investmentBonus}`,
        highlight: true,
      });
    }

    return rows;
  }

  private onResize(): void {
    this.scene.restart({});
  }
}
