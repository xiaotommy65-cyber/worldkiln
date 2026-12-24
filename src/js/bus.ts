/* ───────────── 事件中心 ─────────────
   事件清單與規矩寫在 src/sim/bus.ts。訂閱者：tally（統計與成就）、notices（電文）、haptics（震動）、feel（聲音與畫面衝擊）。 */
import * as Sim from '../sim/index';

export const bus = new Sim.EventBus<Sim.GameEvents>((err, name) => console.error(name, err));
export const emit = bus.emit;
