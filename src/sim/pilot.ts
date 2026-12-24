/* 玩家的護盾、失控與無敵時間。畫面與操作都只讀寫這一份。 */
export class Pilot {
  shield = 1;
  stun = 0; // 失控還剩幾秒
  inv = 0; // 無敵還剩幾秒
  heal(k: number) {
    this.shield = Math.min(1, this.shield + k);
  }
}
