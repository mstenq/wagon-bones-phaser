// ─── ShopScene ───
// Shop that appears before each round. Buy equipment with your money.
// Balatro-inspired layout: sidebar left, equipment top, shop center, pouch bottom-right.

import * as Phaser from 'phaser';
import { Scene } from 'phaser';
import { EventBus, Events } from '../../game/EventBus';
import { gameFacade } from '../../game/facade';
import type { ConsumableDef, UseConsumableResult } from '../../game/facade/consumable';
import {
  canBuyAndUseConsumableInShop,
  getConsumableAtlasKey,
  getConsumableDefById,
  hasRoomForCreatedEquipment,
} from '../../game/facade/consumable';
import type { EquipmentDef, EquipmentInstance, PackInstance } from '../../game/facade/shop';
import { getPackDefById } from '../../game/facade/shop';
import { resolveEquipmentInstance, resolveEquipmentList, storedFromEquipmentInstance } from '../../game/store/resolve';
import { selectEquipmentSlotsFree } from '../../game/store/selectors/runSelectors';
import { resolveConsumableList } from '../../game/store/resolve';
import { canAfford, selectMinBalance } from '../../game/store/economy';
import { getPermitById } from '../../game/PermitsSystem';
import { ANIM, FONTS, TRAIL, UI } from '../../game/Constants';
import { ItemCard, CardActionTabConfig, type CardData } from '../ui/ItemCard';
import { addDiceCardVisual } from '../ui/DiceCardVisual';
import { getItemDisplayContext } from '../../game/displayContext';
import { Button } from '../ui/Button';
import { prefersReducedMotion } from '../ui/buttonTheme';
import { DICE_ATLAS_KEY, resolveDiceAtlasFrame } from '../ui/diceAssets';
import { EquipmentBar } from '../ui/EquipmentBar';
import { ConsumableBar } from '../ui/ConsumableBar';
import { isAutoDrainCommand } from '../playback/handlers';
import { createRunSceneShell, type RunSceneShell } from './runSceneShell';
import { computeShopLayout, type ShopLayout, type Shelf } from './shop/shopLayout';
import { dealCard, drawTradingPost, shopCaption, soldPermit } from './shop/tradingPost';
import {
  createShopActiveTabHandle,
  openShopCardTabs,
  wireShopCardHover,
  wireShopCardPointerUp,
  type ShopActiveTabHandle,
} from './shop/shopCardInteractions';
import { PermitDef, generateShopPermit, getPermitShopDiscount } from '../../game/PermitsSystem';
import { Die } from '../../game/types';
import { isDevMode, devLookupShopItem, devLookupPack, devLookupPermit } from '../../game/DevMode';
import { playerAllowsDuplicateItems } from '../../game/BoosterPackSystem';
import type { SerializedShopItem } from '../../game/SaveLoad';
import { getSceneState, sceneActions } from '../../game/store/sceneStore';
import { getRunState, runActions, runStore } from '../../game/store/runStore';
import { sceneStore } from '../../game/store/sceneStore';
import { selectShopAffordabilityInputs, selectShopStockRevision } from '../../game/store/selectors/sceneSelectors';
import { bindStore } from '../store/subscribe';
import { DEFAULT_SHOP_VISIT_MODS, type ShopSceneState } from '../../game/store/types';
import {
  refreshShopStockAfterPermitPurchase,
  buildShopDieDisplayDef,
  buildShopPackDisplayDef,
  resolveShopPackPurchaseCost,
  resolveShopStockPurchaseCost,
  buildShopPermitDisplayDef,
} from '../../game/store/shopStock';
import { clearSceneCardTooltips } from '../ui/itemCard/cardTooltipRegistry';
import { tryEnqueueTutorial } from '../../game/tutorialEnqueue';
import { needsCursedAcquisitionConfirm, showCursedAcquisitionConfirmModal } from '../ui/CursedAcquisitionConfirmModal';

/** A shop stock item — equipment, consumable, or dice */
type ShopItem =
  | { type: 'equipment'; def: EquipmentDef; preview: EquipmentInstance; sold?: boolean }
  | { type: 'consumable'; def: ConsumableDef; sold?: boolean }
  | { type: 'dice'; die: Die; displayDef: EquipmentDef; sold?: boolean };

function hasRoomForShopEquipment(stock: ShopItem | undefined, run = getRunState()): boolean {
  if (stock?.type === 'equipment') return stock.def.aura?.id === 'ghost' || selectEquipmentSlotsFree(run) > 0;
  return stock?.type !== 'consumable' || hasRoomForCreatedEquipment(stock.def, run);
}

export class ShopScene extends Scene {
  private stockItems: ShopItem[];
  private packs: PackInstance[];
  private cards: ItemCard[] = [];
  private packCards: ItemCard[] = [];
  private readonly permitCards = new Map<ItemCard, PermitDef>();
  private counter: ShopLayout;
  private rerollBtn: Button;
  private displayStoreUnsubs: Array<() => void> = [];
  /** Only the merchandise and its price labels change on reroll. */
  private shopStockObjects: Phaser.GameObjects.GameObject[] = [];
  /** Avoid double stock rebuild when reroll handler and store subscription both fire. */
  private suppressStockRefresh = false;

  private activeTab!: ShopActiveTabHandle;

  // Shared UI
  private runShell: RunSceneShell | null = null;
  private equipBar: EquipmentBar;
  private consumableBar: ConsumableBar;
  private shopConsumablePurchases = 0;
  private shopTutorialsEnqueued = false;

  constructor() {
    super('Shop');
  }

  init(_data: Record<string, never> = {}) {
    // Phaser reuses scene instances; drop cached stock so create() always syncs from the store or rolls new stock.
    this.stockItems = null!;
    this.packs = null!;
  }

  private getShopVisitMods() {
    return getSceneState().shop?.visitMods ?? DEFAULT_SHOP_VISIT_MODS;
  }

  private buildShopSceneState(): ShopSceneState {
    const existing = getSceneState().shop;
    return {
      stock: this.stockItems.map((item, i) => this.serializeShopItem(item, i)),
      packs: this.packs.map((p) => ({
        defId: p.def.id,
        instanceId: p.id,
        opened: this.isPackOpened(p),
      })),
      shopRerollCount: getRunState().shopRerollCount,
      visitMods: existing?.visitMods ?? DEFAULT_SHOP_VISIT_MODS,
      bonusPermitIds: existing?.bonusPermitIds,
    };
  }

  private syncShopToStore(): void {
    const next = this.buildShopSceneState();
    if (getSceneState().shop) {
      sceneActions.patchShop(next);
    } else {
      sceneActions.enterShop(next);
    }
  }

  private isPackOpened(pack: PackInstance): boolean {
    const shop = getSceneState().shop;
    if (!shop) return false;
    const entry = shop.packs.find((p) => p.instanceId === pack.id);
    return entry?.opened ?? false;
  }

  private serializeShopItem(item: ShopItem, stockIndex?: number): SerializedShopItem {
    const existing = stockIndex != null ? getSceneState().shop?.stock[stockIndex] : undefined;
    const shopCost = existing?.shopCost;

    if (item.type === 'equipment') {
      return {
        type: 'equipment',
        defId: item.def.id,
        preview: storedFromEquipmentInstance(item.preview),
        sold: item.sold,
        ...(shopCost === 0 ? { shopCost: 0 } : {}),
      };
    }
    if (item.type === 'consumable') {
      return {
        type: 'consumable',
        defId: item.def.id,
        sold: item.sold,
        ...(shopCost === 0 ? { shopCost: 0 } : {}),
      };
    }
    return {
      type: 'dice',
      die: { ...item.die },
      sold: item.sold,
      ...(shopCost === 0 ? { shopCost: 0 } : {}),
    };
  }

  private resolveStockItemCost(stockIndex: number): number {
    const stored = getSceneState().shop?.stock[stockIndex];
    const shopItem = this.stockItems[stockIndex];
    if (!shopItem) return 0;
    const serialized = stored ?? this.serializeShopItem(shopItem, stockIndex);
    return resolveShopStockPurchaseCost(serialized, getRunState());
  }

  private deserializeShopItem(item: SerializedShopItem): ShopItem {
    if (item.type === 'equipment') {
      const preview = resolveEquipmentInstance(item.preview, getRunState().purchasedPermits);
      return {
        type: 'equipment',
        def: preview.def,
        preview,
        sold: item.sold,
      };
    }
    if (item.type === 'consumable') {
      const def = getConsumableDefById(item.defId);
      if (!def) throw new Error(`Unknown consumable: ${item.defId}`);
      return { type: 'consumable', def, sold: item.sold };
    }
    return {
      type: 'dice',
      die: { ...item.die },
      displayDef: buildShopDieDisplayDef(item.die),
      sold: item.sold,
    };
  }

  create() {
    this.shopConsumablePurchases = 0;
    this.shopTutorialsEnqueued = false;

    const sceneShop = getSceneState().shop;
    if (sceneShop) {
      this.hydrateShopFromState(sceneShop);
    } else {
      const shop = gameFacade.shop.openShop();
      this.hydrateShopFromState(shop);
    }
    sceneActions.enterScene('Shop');

    this.activeTab = createShopActiveTabHandle(this);

    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize, this);
      this.tearDownShopSubscriptions();
      this.activeTab.destroy();
      this.runShell?.destroy();
      this.runShell = null;
      this.permitCards.clear();
      this.cards = [];
      this.packCards = [];
      this.shopStockObjects = [];
      this.stockItems = null!;
      this.packs = null!;
    });

    this.buildLayout(true);
    EventBus.emit(Events.SCENE_READY, this);
  }

  private buildLayout(animate = false): void {
    const run = getRunState();

    this.runShell?.destroy();
    this.runShell = createRunSceneShell(this, {
      layout: { bgKey: 'bg_shop', bgRegion: 'content' },
      consumableReturnScene: 'Shop',
      autoDestroyOnShutdown: false,
    });
    void this.runShell.playbackRunner.drainMatching(isAutoDrainCommand);

    const layout = this.runShell.layout;
    this.equipBar = layout.equipBar;
    this.consumableBar = layout.consumableBar;

    this.equipBar.on('equipment-changed', () => {
      this.updateEquipHints();
    });

    this.consumableBar.on('consumable-changed', () => {
      this.updateEquipHints();
    });

    // Show equipment hints with default (shop) context
    this.updateEquipHints();

    const bonusPermitIds = getSceneState().shop?.bonusPermitIds ?? [];
    const primaryPermit = this.getOrGeneratePermit();
    const permitEntries: { permit: PermitDef; isPrimary: boolean }[] = [];
    const seenPermitIds = new Set<string>();
    if (primaryPermit) {
      permitEntries.push({ permit: primaryPermit, isPrimary: true });
      seenPermitIds.add(primaryPermit.id);
    }
    for (const id of bonusPermitIds) {
      if (seenPermitIds.has(id) || run.purchasedPermits.includes(id)) continue;
      const bonus = getPermitById(id);
      if (bonus) {
        permitEntries.push({ permit: bonus, isPrimary: false });
        seenPermitIds.add(bonus.id);
      }
    }
    this.counter = computeShopLayout(layout, {
      goods: Math.max(1, this.stockItems.length),
      permits: Math.max(1, permitEntries.length),
      packs: Math.max(1, this.packs.length),
    });
    drawTradingPost(this, layout, this.counter);
    this.buildActions();
    this.buildShopStock(animate);
    const { permits, packs } = this.counter.shelves;
    if (permitEntries.length === 0) soldPermit(this, permits);
    for (const [i, entry] of permitEntries.entries()) {
      this.renderPermitCard(entry.permit, entry.isPrimary, permits, i, animate);
    }

    this.packCards = this.packs.map((pack, i) => {
      const cost = resolveShopPackPurchaseCost(pack.def, this.getShopVisitMods(), run);
      const def = buildShopPackDisplayDef(pack.def, cost);
      const card = new ItemCard(this, packs.positions[i], packs.cardY, def, {
        mode: 'shop',
        textureKey: 'packs',
        transparentBg: true,
        cardScale: packs.scale,
      });
      this.add.existing(card);
      this.placeProduct(card, packs, i, animate, this.stockItems.length + permitEntries.length);
      if (this.isPackOpened(pack)) {
        card.markSold();
      } else {
        card.setAffordable(canAfford(run, cost));
        this.wireProduct(card, () => this.onBuyPack(card, i));
        if (isDevMode())
          this.addDevIcon(card.x + card.cardWidth / 2, card.y - card.cardHeight / 2, () => this.devSwapPack(i));
      }
      return card;
    });

    this.tearDownShopSubscriptions();
    this.displayStoreUnsubs = [
      bindStore(this, runStore, selectShopAffordabilityInputs, () => this.updateDisplays()),
      bindStore(
        this,
        runStore,
        (state) => state.lastUsedConsumableId,
        () => this.refreshStockCardTooltipContexts(),
      ),
      bindStore(this, sceneStore, selectShopStockRevision, () => this.onShopStockRevisionChanged(), {
        fireImmediately: false,
      }),
    ];
    this.maybeEnqueueShopTutorials();
  }

  private buildActions(): void {
    const { leaveX, rerollX, btnY, btnW, btnH } = this.counter;
    const options = { width: btnW, height: btnH, trail: true };
    const leave = new Button(this, leaveX, btnY, 'Hit the Trail', { ...options, variant: 'primary' }).onClick(() => {
      gameFacade.shop.processShopEnd(resolveEquipmentList());
      this.tearDownShopSubscriptions();
      sceneActions.clearShop();
      this.scene.start('RoundSelect', {});
    });
    this.rerollBtn = new Button(this, rerollX, btnY, '', { ...options, variant: 'warning' }).onClick(() =>
      this.onRerollShop(),
    );
    if (btnW >= UI.RUN.PLAY_ACTION_W) {
      leave.setTrailIcon('wagon', UI.RUN.METER_ICON);
      this.rerollBtn.setTrailIcon('reroll');
    }
    for (const button of [leave, this.rerollBtn]) {
      button.setDepth(UI.SHOP_ACTION_BTN_DEPTH);
      button.setLabelFontSize(btnW >= UI.RUN.PLAY_ACTION_W ? UI.RUN.FONT_TITLE : UI.RUN.FONT_BODY);
    }
  }

  private placeProduct(card: ItemCard, shelf: Shelf, index: number, animate: boolean, offset = 0): void {
    card.setTooltipContext(null, getItemDisplayContext());
    card.setDepth(UI.MARKET.STOCK_DEPTH);
    if (shelf.captionH) {
      const caption = shopCaption(this, shelf, index, card.def.name);
      if (shelf === this.counter.shelves.goods) this.shopStockObjects.push(caption);
    }
    if (animate) dealCard(this, card, index + offset);
  }

  private maybeEnqueueShopTutorials(): void {
    if (this.shopTutorialsEnqueued) return;
    this.shopTutorialsEnqueued = true;
    const run = getRunState();
    if (run.leg === 1 && run.round === 2) {
      tryEnqueueTutorial('shop_welcome');
    } else if (run.leg === 1 && run.round === 3) {
      tryEnqueueTutorial('shop_extras');
    }
  }

  private recordConsumablePurchase(): void {
    this.shopConsumablePurchases++;
    tryEnqueueTutorial('consumable_slots', { shopConsumablePurchases: this.shopConsumablePurchases });
  }

  private onBuyPack(card: ItemCard, packIndex: number): void {
    if (card.sold) return;
    const pack = this.packs[packIndex];
    if (!pack) return;
    const cost = resolveShopPackPurchaseCost(pack.def, this.getShopVisitMods());
    if (!gameFacade.shop.buyPack(cost).ok) {
      this.showCardPopup(card, "Can't afford!");
      return;
    }

    card.markSold();
    this.writePurchase(() => gameFacade.shop.markPackOpened(packIndex));

    // Burst open animation + SFX
    this.sound.play('sfx_explosion_release', { volume: 0.5 });
    this.tweens.add({
      targets: card,
      scaleX: 1.3,
      scaleY: 1.3,
      alpha: 0,
      duration: 350,
      ease: 'Power2',
      onComplete: () => {
        card.destroy();
        this.scene.start('BoosterPack', { packDef: pack.def });
      },
    });
  }

  private async confirmCursedEquipmentPurchase(
    card: ItemCard,
    stockIndex: number,
    preview: EquipmentInstance,
  ): Promise<void> {
    if (needsCursedAcquisitionConfirm(preview)) {
      const confirmed = await showCursedAcquisitionConfirmModal(this, { confirmLabel: 'Buy Anyway' });
      if (!confirmed) return;
    }
    this.onBuyEquipment(card, stockIndex);
  }

  private onBuyEquipment(card: ItemCard, stockIndex: number): void {
    if (card.sold) return;
    const shopItem = this.stockItems[stockIndex];
    if (!shopItem || shopItem.type !== 'equipment') return;
    const def = shopItem.preview.def;
    if (!hasRoomForShopEquipment(shopItem)) {
      this.showCardPopup(card, 'No space!');
      return;
    }
    const purchaseCost = this.resolveStockItemCost(stockIndex);
    const purchaseDef = purchaseCost === 0 ? { ...def, cost: 0 } : def;
    const result = gameFacade.shop.buyEquipment(
      purchaseDef,
      shopItem.preview,
      gameFacade.shop.getEquipmentListPrice(purchaseDef),
    );
    if (!result.ok) {
      this.showCardPopup(card, result.reason === 'no_space' ? 'No space!' : "Can't afford!");
      return;
    }
    this.finishPurchase(card);
    this.updateEquipHints();
  }

  private onBuyDie(card: ItemCard, shopItem: { type: 'dice'; die: Die; displayDef: EquipmentDef }): void {
    if (card.sold) return;
    const stockIndex = this.cards.indexOf(card);
    const cost = this.resolveStockItemCost(stockIndex);
    if (!gameFacade.shop.buyDie(shopItem.die, cost).ok) {
      this.showCardPopup(card, "Can't afford!");
      return;
    }
    this.finishPurchase(card);
  }

  private onBuyConsumable(card: ItemCard, def: ConsumableDef): void {
    if (card.sold) return;
    const stockIndex = this.cards.indexOf(card);
    const cost = this.resolveStockItemCost(stockIndex);
    const result = gameFacade.shop.buyConsumable(def, cost);
    if (!result.ok) {
      this.showCardPopup(card, result.reason === 'no_space' ? 'No space!' : "Can't afford!");
      return;
    }
    this.finishPurchase(card);
    this.recordConsumablePurchase();
  }

  /** A sale changes a single ticket, whereas a reroll deals a new row. Avoid re-entering
   * the stock subscriber in the middle of a purchase or a pack opening animation. */
  private writePurchase(commit: () => void): void {
    this.suppressStockRefresh = true;
    try {
      commit();
    } finally {
      this.suppressStockRefresh = false;
    }
  }

  private finishPurchase(card: ItemCard): void {
    const item = this.stockItems[this.cards.indexOf(card)];
    this.markStockSold(card);
    this.sound.play('sfx_coin', { volume: 0.5 });
    const layout = this.runShell?.layout;
    if (!layout || prefersReducedMotion()) return;

    // A light copy of the illustration flies to the actual slot, independent of the rack's drag tweens.
    let art: Phaser.GameObjects.Image;
    let dest: { x: number; y: number };
    if (item.type === 'dice') {
      art = this.add.image(card.x, card.y, DICE_ATLAS_KEY, resolveDiceAtlasFrame(this, item.die));
      art.setDisplaySize(card.cardWidth, card.cardWidth);
      dest = { x: layout.dicePouch.x + UI.POUCH_SIZE / 2, y: layout.dicePouch.y + UI.POUCH_SIZE / 2 };
    } else {
      const bar = item.type === 'equipment' ? this.equipBar : this.consumableBar;
      const count = bar.getCards().length;
      dest = bar.getSlotWorldCenter(count - 1, count);
      const key = item.type === 'equipment' ? 'items' : getConsumableAtlasKey(item.def.category);
      art = this.add.image(card.x, card.y, key, item.def.id + '.png');
      art.setDisplaySize(card.cardWidth, card.cardHeight);
    }
    art.setDepth(UI.CARD_BAR_INTERACTION_DEPTH);
    this.tweens.add({
      targets: art,
      x: dest.x,
      y: dest.y,
      angle: 12,
      alpha: 0,
      scaleX: art.scaleX * 0.4,
      scaleY: art.scaleY * 0.4,
      duration: ANIM.SHOP_TRANSFER_MS,
      ease: 'Cubic.easeOut',
      onComplete: () => art.destroy(),
    });
  }

  /** Buy a consumable and immediately use it (bypasses consumable slot limit) */
  private onBuyAndUseConsumable(card: ItemCard, def: ConsumableDef): void {
    if (card.sold) return;
    const stockIndex = this.cards.indexOf(card);
    const cost = this.resolveStockItemCost(stockIndex);
    if (!hasRoomForCreatedEquipment(def)) {
      this.showCardPopup(card, 'Gear full!');
      return;
    }
    if (!canAfford(getRunState(), cost)) {
      this.showCardPopup(card, "Can't afford!");
      return;
    }
    this.markStockSold(card);
    this.sound.play('sfx_tarot1', { volume: 0.5 });

    const result = gameFacade.shop.buyAndUseConsumable(def, cost);
    this.handleConsumableResult(result);
  }

  // ─── Shop Card Action Tabs ───

  /** All three shelves use the same tap, hover, price and affordability presentation. */
  private wireProduct(card: ItemCard, buy: () => void, stock?: ShopItem): void {
    wireShopCardHover(this, card, this.activeTab);
    wireShopCardPointerUp(card, () => {
      if (card.sold) return;
      const run = getRunState();
      card.setTooltipContext(null, getItemDisplayContext(run));
      const cost = card.def.cost ?? 0;
      const affordable = canAfford(run, cost);
      const full = !hasRoomForShopEquipment(stock, run);
      const shortage = cost - (run.balance - selectMinBalance(run));
      const disabled = full || !affordable;
      const label = full ? 'Gear full' : !affordable ? 'Short $' + shortage : cost === 0 ? 'Free' : 'Buy $' + cost;
      const tabs: CardActionTabConfig[] = [
        {
          label,
          disabled,
          color: disabled ? TRAIL.BUTTON.disabled.face : TRAIL.BUY,
          position: 'bottom',
          callback: () => {
            this.activeTab.dismiss();
            buy();
          },
        },
      ];
      if (stock?.type === 'consumable' && stock.def.shopBuyAndUse) {
        const usable = affordable && canBuyAndUseConsumableInShop(stock.def);
        tabs.push({
          label: 'BUY\n& USE',
          color: usable ? TRAIL.USE : TRAIL.BUTTON.disabled.face,
          textColor: usable ? TRAIL.TEXT : TRAIL.MUTED,
          disabled: !usable,
          callback: () => {
            this.activeTab.dismiss();
            this.onBuyAndUseConsumable(card, stock.def);
          },
        });
      }
      openShopCardTabs(this, card, tabs, this.activeTab);
    });
  }

  private handleConsumableResult(result: UseConsumableResult): void {
    this.runShell?.handleConsumableResult(result);
  }

  /** Show a brief floating text popup above a card with a cancel sound */
  private showCardPopup(card: ItemCard, message: string): void {
    this.sound.play('sfx_cancel', { volume: 0.5 });

    const matrix = card.getWorldTransformMatrix();
    const worldX = matrix.tx;
    const worldY = matrix.ty;

    const text = this.add
      .text(worldX, worldY - 40, message, {
        fontFamily: FONTS.TITLE,
        fontSize: UI.RUN.FONT_TITLE + 'px',
        color: TRAIL.DANGER,
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(UI.CARD_TOOLTIP_ACTIVE_DEPTH);
    const margin = text.width / 2 + UI.RUN.OUTER_PAD;
    text.setX(Phaser.Math.Clamp(worldX, margin, this.scale.width - margin));

    this.tweens.add({
      targets: text,
      y: text.y - 15,
      alpha: 0,
      duration: 2000,
      ease: 'Power2',
      onComplete: () => text.destroy(),
    });
  }

  private onRerollShop(): void {
    this.suppressStockRefresh = true;
    try {
      if (!gameFacade.shop.rerollShop()) return;
      this.refreshShopStockFromStore();
    } finally {
      this.suppressStockRefresh = false;
    }
  }

  private onShopStockRevisionChanged(): void {
    if (this.suppressStockRefresh) return;
    this.refreshShopStockFromStore();
    this.syncPackCardsSoldFromStore();
  }

  /** Rebuild shop stock row from scene store (after reroll, restore, or external patch). */
  private refreshShopStockFromStore(): void {
    const shop = getSceneState().shop;
    if (!shop) return;
    this.hydrateStockFromState(shop);
    this.rebuildShopStockOnly();
  }

  /** Mark pack cards sold when store records them opened (e.g. after restore). */
  private syncPackCardsSoldFromStore(): void {
    const shop = getSceneState().shop;
    if (!shop) return;
    for (let i = 0; i < this.packCards.length; i++) {
      const packCard = this.packCards[i];
      if (packCard.sold || !shop.packs[i]?.opened) continue;
      packCard.markSold();
    }
  }

  private clearShopStock(): void {
    this.activeTab.dismiss();
    for (const obj of [...this.shopStockObjects, ...this.cards]) {
      if (obj.scene) obj.destroy();
    }
    this.shopStockObjects = [];
    this.cards = [];
  }

  /** Tear down every store and pointer binding before recreating the responsive shell. */
  private tearDownShopLayout(): void {
    this.tearDownShopSubscriptions();
    clearSceneCardTooltips(this);
    this.clearShopStock();
    this.packCards = [];
    this.permitCards.clear();
    this.runShell?.destroy();
    this.runShell = null;
    this.children.removeAll(true);
  }

  private buildShopStock(animate: boolean): void {
    const run = getRunState();
    const equipment = resolveEquipmentList(run);
    const consumables = resolveConsumableList(run);
    const shelf = this.counter.shelves.goods;
    const cardScale = shelf.scale;
    this.cards = [];
    for (let i = 0; i < this.stockItems.length; i++) {
      const shopItem = this.stockItems[i];
      const consumableTextureKey =
        shopItem.type === 'consumable' ? getConsumableAtlasKey(shopItem.def.category) : undefined;
      const itemDef = shopItem.type === 'dice' ? shopItem.displayDef : shopItem.def;
      const purchaseCost = this.resolveStockItemCost(i);
      const displayDef = { ...itemDef, cost: purchaseCost };
      const card = new ItemCard(this, shelf.positions[i], shelf.cardY, displayDef as CardData, {
        mode: 'shop',
        showCost: true,
        cardScale,
        ...(shopItem.type === 'equipment' ? { equipment: shopItem.preview } : {}),
        ...(consumableTextureKey != null ? { textureKey: consumableTextureKey } : {}),
      });
      this.add.existing(card);
      if (shopItem.type === 'dice') {
        addDiceCardVisual(this, card, shopItem.die, {
          cardWidth: card.cardWidth,
          cardHeight: card.cardHeight,
          cornerRadius: UI.CARD_RADIUS,
          showAuraLabel: true,
          showStickerLabel: true,
          interactive: false,
        });
      }
      this.placeProduct(card, shelf, i, animate && !shopItem.sold);

      this.cards.push(card);
      const owned =
        shopItem.type === 'equipment'
          ? equipment.some((e) => e.def.id === shopItem.def.id)
          : shopItem.type === 'consumable' && consumables.some((c) => c.def.id === shopItem.def.id);
      if (shopItem.sold || (owned && !playerAllowsDuplicateItems(run))) {
        card.markSold();
        continue;
      }
      this.wireProduct(
        card,
        () => {
          if (shopItem.type === 'equipment') void this.confirmCursedEquipmentPurchase(card, i, shopItem.preview);
          else if (shopItem.type === 'dice') this.onBuyDie(card, shopItem);
          else this.onBuyConsumable(card, shopItem.def);
        },
        shopItem,
      );
    }

    if (isDevMode()) {
      for (let i = 0; i < this.cards.length; i++) {
        const card = this.cards[i];
        if (card.sold) continue;
        const swap = this.addDevIcon(shelf.positions[i] + card.cardWidth / 2, card.y - card.cardHeight / 2, () =>
          this.devSwapShopItem(i),
        );
        this.shopStockObjects.push(swap);
      }
    }
  }

  private rebuildShopStockOnly(): void {
    if (this.stockItems.length !== this.counter.shelves.goods.positions.length) {
      this.tearDownShopLayout();
      this.buildLayout(true);
      return;
    }
    this.clearShopStock();
    this.buildShopStock(true);
    this.updateDisplays();
  }

  private hydrateStockFromState(shop: ShopSceneState): void {
    this.stockItems = shop.stock.map((s) => this.deserializeShopItem(s));
  }

  private hydratePacksFromState(shop: ShopSceneState): void {
    this.packs = shop.packs.map((p) => {
      const def = getPackDefById(p.defId);
      if (!def) throw new Error(`Unknown pack: ${p.defId}`);
      return { def, id: p.instanceId };
    });
  }

  private hydrateShopFromState(shop: ShopSceneState): void {
    this.hydrateStockFromState(shop);
    this.hydratePacksFromState(shop);
    if (getRunState().shopRerollCount !== shop.shopRerollCount) {
      runActions.patch({ shopRerollCount: shop.shopRerollCount });
    }
  }

  private tearDownShopSubscriptions(): void {
    for (const unsub of this.displayStoreUnsubs) unsub();
    this.displayStoreUnsubs = [];
  }

  private updateDisplays(): void {
    if (!this.stockItems) return;

    const run = getRunState();
    const shopInputs = selectShopAffordabilityInputs(run);
    const tooltipPlayer = getItemDisplayContext(run);

    for (let i = 0; i < this.cards.length; i++) {
      const card = this.cards[i];
      if (card.sold) continue;
      const shopItem = this.stockItems[i];
      const cost = this.resolveStockItemCost(i);
      card.setAffordable(canAfford(run, cost) && hasRoomForShopEquipment(shopItem, run));
      card.setTooltipContext(null, tooltipPlayer);
    }

    for (let i = 0; i < this.packCards.length; i++) {
      const packCard = this.packCards[i];
      if (packCard.sold) continue;
      const pack = this.packs[i];
      if (!pack) continue;
      const packCost = resolveShopPackPurchaseCost(pack.def, this.getShopVisitMods(), run);
      packCard.setAffordable(canAfford(run, packCost));
    }

    for (const [card, permit] of this.permitCards) {
      if (!card.sold) card.setAffordable(canAfford(run, this.getPermitCost(permit, run.purchasedPermits)));
    }

    if (this.rerollBtn?.scene) {
      this.rerollBtn.setEnabled(shopInputs.canRerollShop);
      const rerollCost = shopInputs.shopRerollCost;
      this.rerollBtn.setText(rerollCost === 0 ? 'Reroll Free' : `Reroll  $${rerollCost}`);
    }
  }

  private refreshStockCardTooltipContexts(): void {
    if (!this.stockItems) return;
    const player = getItemDisplayContext();
    for (let i = 0; i < this.cards.length; i++) {
      const card = this.cards[i];
      const shopItem = this.stockItems[i];
      if (!card || !shopItem || shopItem.type !== 'consumable') continue;
      card.updateHints(null, player);
    }
  }

  private onResize(): void {
    const shop = getSceneState().shop;
    if (shop) this.hydrateShopFromState(shop);
    this.tearDownShopLayout();
    this.buildLayout();
  }

  private updateEquipHints(): void {
    this.equipBar.setHintRound(null);
  }

  /** Mark a stock item as sold by matching the card's index in this.cards */
  private markStockSold(card: ItemCard): void {
    const idx = this.cards.indexOf(card);
    if (idx >= 0 && this.stockItems[idx]) {
      this.stockItems[idx].sold = true;
      card.markSold();
      this.writePurchase(() => sceneActions.markShopStockSold(idx));
    }
  }

  // ─── Permit Helpers ───

  private renderPermitCard(permit: PermitDef, primary: boolean, shelf: Shelf, index: number, animate: boolean): void {
    const def = buildShopPermitDisplayDef(permit, this.getPermitCost(permit));
    const card = new ItemCard(this, shelf.positions[index], shelf.cardY, def, {
      mode: 'shop',
      textureKey: 'permits',
      transparentBg: true,
      cardScale: shelf.scale,
    });
    this.add.existing(card);
    this.placeProduct(card, shelf, index, animate, this.stockItems.length);
    card.setAffordable(canAfford(getRunState(), def.cost));
    this.wireProduct(card, () => this.onBuyPermit(card, permit, primary));
    this.permitCards.set(card, permit);
    if (isDevMode() && primary) {
      this.addDevIcon(shelf.positions[index] + card.cardWidth / 2, card.y - card.cardHeight / 2, () =>
        this.devSwapPermit(),
      );
    }
  }

  /** Get or generate the permit for this leg */
  private getOrGeneratePermit(): PermitDef | null {
    const run = getRunState();
    if (run.permitPurchasedThisLeg) return null;
    if (run.currentLegPermitId) return getPermitById(run.currentLegPermitId);
    const permit = generateShopPermit(run.purchasedPermits);
    if (permit) runActions.patch({ currentLegPermitId: permit.id });
    return permit;
  }

  /** Get permit cost after shop discount */
  private getPermitCost(
    permit: PermitDef,
    purchasedPermits: readonly string[] = getRunState().purchasedPermits,
  ): number {
    const discount = getPermitShopDiscount(purchasedPermits);
    return Math.max(1, Math.floor(permit.cost * (1 - discount)));
  }

  /** Handle purchasing a permit */
  private onBuyPermit(card: ItemCard, permit: PermitDef, isPrimary: boolean): void {
    if (card.sold) return;
    const cost = this.getPermitCost(permit);
    if (!gameFacade.shop.buyPermit(permit, cost, isPrimary).ok) {
      this.showCardPopup(card, "Can't afford!");
      return;
    }

    card.markSold();
    this.sound.play('sfx_tarot1', { volume: 0.6 });

    // Animate card, then rebuild the entire shop to reflect permit effects
    // (new stock slots, updated prices, updated sidebar info, etc.)
    card.setDepth(200);
    this.tweens.add({
      targets: card,
      scaleX: 1.3,
      scaleY: 1.3,
      alpha: 0,
      duration: 400,
      ease: 'Power2',
      onComplete: () => {
        card.destroy();
        const currentStored = this.stockItems.map((item, i) => this.serializeShopItem(item, i));
        const refreshedStored = refreshShopStockAfterPermitPurchase(currentStored, permit);
        this.stockItems = refreshedStored.map((s) => this.deserializeShopItem(s));
        this.syncShopToStore();
        // Rebuild layout to reflect all permit changes (prices, sidebar, slots)
        this.tearDownShopLayout();
        this.buildLayout();
      },
    });
  }

  // ─── Dev Mode Helpers ───

  /** Add a small dev wrench icon at (x, y) that calls `onClick` when clicked */
  private addDevIcon(x: number, y: number, onClick: () => void): Phaser.GameObjects.Text {
    const icon = this.add
      .text(x, y, '🔧', {
        fontSize: '18px',
      })
      .setOrigin(0.5)
      .setDepth(300)
      .setInteractive({ useHandCursor: true });
    icon.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      onClick();
    });
    icon.on('pointerover', () => icon.setScale(1.3));
    icon.on('pointerout', () => icon.setScale(1));
    return icon;
  }

  /** Dev: swap a shop stock item by prompting for an ID */
  private devSwapShopItem(index: number): void {
    const id = window.prompt('Enter item ID (equipment, supply, trail guide, or frontier):');
    if (!id) return;
    const result = devLookupShopItem(id.trim());
    if (!result) {
      this.showDevMessage('ID not found');
      return;
    }
    if (result.type === 'equipment') {
      this.stockItems[index] = {
        type: 'equipment',
        def: result.def,
        preview: gameFacade.shop.rollShopEquipmentPreview(result.def, getRunState().purchasedPermits),
        sold: false,
      };
    } else {
      this.stockItems[index] = { type: 'consumable', def: result.def, sold: false };
    }
    this.syncShopToStore();
    this.tearDownShopLayout();
    this.buildLayout();
  }

  /** Dev: swap a booster pack by prompting for a pack ID */
  private devSwapPack(index: number): void {
    const id = window.prompt('Enter pack ID:');
    if (!id) return;
    const packDef = devLookupPack(id.trim());
    if (!packDef) {
      this.showDevMessage('ID not found');
      return;
    }
    this.packs[index] = { def: packDef, id: `pack_dev_${Date.now()}` };
    this.syncShopToStore();
    this.tearDownShopLayout();
    this.buildLayout();
  }

  /** Dev: swap the permit by prompting for a permit ID */
  private devSwapPermit(): void {
    const id = window.prompt('Enter permit ID:');
    if (!id) return;
    const permit = devLookupPermit(id.trim());
    if (!permit) {
      this.showDevMessage('ID not found');
      return;
    }
    runActions.patch({ currentLegPermitId: permit.id, permitPurchasedThisLeg: false });
    this.tearDownShopLayout();
    this.buildLayout();
  }

  /** Show a brief dev-mode message at the center of the screen */
  private showDevMessage(msg: string): void {
    const { width, height } = this.scale;
    const text = this.add
      .text(width / 2, height / 2, msg, {
        fontFamily: 'sans-serif',
        fontSize: '28px',
        color: '#ff4444',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(1000);
    this.tweens.add({
      targets: text,
      y: text.y - 20,
      alpha: 0,
      duration: 1500,
      ease: 'Power2',
      onComplete: () => text.destroy(),
    });
  }
}
