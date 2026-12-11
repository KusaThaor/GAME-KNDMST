/** Đồng bộ số dư ví đã lưu (`save.wallet`) lên HUD (`ui.cosmetics.wallet`) sau khi cộng/trừ xu ngoài hubController. */
import type { SaveState } from '../../core/save';
import { wallet } from '../../systems/rewards';
import type { UiStore } from '../../ui/game/store';

export function syncWalletView(ui: UiStore, save: SaveState): void {
  const c = ui.get().cosmetics;
  if (!c) return;
  const w = wallet(save);
  if (c.wallet.coin === w.coin && c.wallet.stamp === w.stamp) return;
  ui.set({ cosmetics: { ...c, wallet: { coin: w.coin, stamp: w.stamp } } });
}
