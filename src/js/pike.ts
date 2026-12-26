/* ───────────── 蓄力長槍的本體 ─────────────
   獨立的一支槍，不用機體零件拼。造型只有一份，寫在 lance-model.ts，展示頁與遊戲共用：
   這裡把它轉成機體的材質與邊線資料，用機體同一支著色器畫，手上、第一人稱、飛出去的都是這一支。
   槍頭分成幾塊會動的零件，角度由 pikePose() 決定：o 是展開程度 0–3，整數就是第幾段。 */
import { BONES } from './bones';
import * as THREE from './three';
import { V3, clamp, lerp } from './core';
import { spring, sprung } from './spring';
import { scene } from './render';
import { PIKE } from './pike-spec';
import { armoryKit, armoryMat, armoryPool } from './solid';
import { facet } from './facet';
import { ship } from './ship';
import { cockpit } from './cockpit';
import { rack } from './rack';
import { lance } from './lance';
import { lanceSpec } from './lance-model';

// 零件 n 在展開程度 o 時的矩陣（武器庫座標，槍尖朝 +X）
export const pikePose = (() => {
  const a = new THREE.Matrix4(),
    b = new THREE.Matrix4();
  return (n: any, o: number, M: any) => {
    const [, r, h] = PIKE.parts.find(p => p[0] === n) as any,
      x = clamp(o, 0, 1.15),
      y = clamp(o - 1, 0, 1.15),
      z = clamp(o - 2, 0, 1.15);
    if (n === 'core') return M.makeTranslation(0.05 * y + 0.16 * z, 0, 0);
    // 主刃：先往前滑出一條縫，再張開，最後張到底；側刃慢一段；倒鉤平時貼著槍身
    const g =
        n[0] === 'p'
          ? 0.05 * x + 0.2 * y + 0.17 * z
          : n[0] === 'q'
            ? 0.03 * x + 0.26 * y + 0.3 * z
            : 0.4 - 0.12 * x - 0.45 * y - 0.3 * z,
      s = n[0] === 'p' ? 0.035 * x : n[0] === 'q' ? -0.03 * z : 0;
    return M.makeRotationX(r)
      .multiply(a.makeTranslation(h[0], h[1], 0))
      .multiply(b.makeRotationZ(g))
      .multiply(a.makeTranslation(s - h[0], -h[1], 0))
      .multiply(b.makeRotationX(-r));
  };
})();
export const pike = {
  Ai: undefined as any,
  shade: undefined as any,
  eye: undefined as any,
  glow: { value: new THREE.Vector2() }, // 槍身燒成電漿的程度：x 蓄到第幾段（0–3）、y 整體多亮。手上與第一人稱共用
  hand: undefined as any,
  M: undefined as any,
  o: spring(3.4, 0.42), // 展開程度：硬彈簧，升段時會「鏘」一下衝過頭再卡住
  k: 0, // 0 收起來 1 完全抽出
  geo: null as any,
  _p: new THREE.Matrix4(),
  _m: new THREE.Matrix4(),
  // 武器庫座標 → 武器座標：+X 變成 -Z，並縮放、對齊握把
  A: new THREE.Matrix4().set(0, 0, PIKE.s, 0, 0, PIKE.s, 0, 0, -PIKE.s, 0, 0, PIKE.x0 * PIKE.s, 0, 0, 0, 1),
  bones: () => Array.from({ length: BONES }, () => new THREE.Matrix4()),
  // 第一次用到時才建模
  build() {
    if (this.geo) return this.geo;
    const k = new armoryKit(),
      id = (n: string) => armoryMat[n],
      // 武器庫的材質 → 機體的材質編號（ship.frag）
      T = { HULL: 0, GRAPH: 1, FIRE: 2, STEEL: 9, GUN: 5, COPPER: 5, BRASS: 9, ORANGE: 6, TUNG: 9, KNURL: 5 },
      mt: Record<string, any> = {},
      P: any = [],
      B: any = [],
      M: any = [],
      out = { N: [] as any[], G: [] as any[], E: [] as any[] },
      v = new V3();
    for (const n in T) mt[id(n)] = (T as any)[n];
    lanceSpec.build(k);
    ['S', ...PIKE.parts.map(p => p[0])].forEach((n, b) => {
      const L = k.layers[n as any],
        s = L.K; // 同一個零件裡的亂數種子相同，拿來分塊
      let i = 0;
      while (i < L.m) {
        const seed = s[L.I[i] * 4 + 2],
          mat = s[L.I[i] * 4],
          Q: any[] = [];
        for (; i < L.m && s[L.I[i] * 4 + 2] === seed && s[L.I[i] * 4] === mat; i++) {
          v.fromArray(L.P, L.I[i] * 3).applyMatrix4(this.A);
          Q.push(v.x, v.y, v.z);
          B.push(b);
          M.push((mt[mat] ?? 5) + facet.tone(seed));
        }
        for (const x of Q) P.push(x);
        facet.add(Q, out);
      }
    });
    for (const n in armoryPool) delete armoryPool[n];
    const g = (this.geo = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 1));
    g.setAttribute('aM', new THREE.Float32BufferAttribute(M, 1));
    facet.set(g, out);
    // 手上的、第一人稱的
    this.M = this.bones();
    this.hand = this.mesh(ship.hull, {
      uB: { value: this.M },
      uPl: this.glow,
      uFk: { value: new THREE.Vector2(1, 1) },
    });
    ship.hull.add(this.hand);
    this.eye = this.mesh(cockpit.body, {
      uB: { value: this.M },
      uPl: this.glow,
      uKeep: { value: new Float32Array(BONES).fill(1) },
      uFk: { value: new THREE.Vector2(1, 1) },
    });
    cockpit.body.add(this.eye);
    this.shade = null;
    return g;
  },
  mesh(like: any, u: any) {
    const a = like.material,
      m = new THREE.Mesh(
        this.build(),
        new THREE.ShaderMaterial({
          uniforms: { ...a.uniforms, uPl: { value: new THREE.Vector2() }, ...u },
          defines: { PIKE: 1 },
          side: a.side,
          transparent: a.transparent,
          vertexShader: a.vertexShader,
          fragmentShader: a.fragmentShader,
        }),
      );
    m.frustumCulled = false;
    m.renderOrder = like.renderOrder;
    return m;
  },
  // 飛在外面的那一支
  loose() {
    const M = this.bones();
    this.build();
    const m = this.mesh(ship.hull, {
      uB: { value: M },
      uShOn: { value: 0 },
      uCh: { value: 0 },
      uTipC: { value: new V3() },
      uFk: { value: new THREE.Vector2(1, 1) },
    });
    m.userData.set = (o: any, hot: any) => {
      this.pose(M, o);
      m.material.uniforms.uCh.value = hot;
      m.material.uniforms.uPl.value.set(Math.min(3, o), 0.6 + 0.7 * hot);
    };
    scene.add(m);
    return m;
  },
  // 把每塊零件的矩陣寫進 M；W 是整支槍的位置，k 是抽出多少（從握把往兩端伸長）
  pose(M: any, o: number, W?: any, k = 1) {
    const inv = (this.Ai ||= this.A.clone().invert());
    M[0].makeScale(1, 1, lerp(0.25, 1, k));
    PIKE.parts.forEach(([n], i) =>
      M[i + 1]
        .copy(M[0])
        .multiply(this._p.copy(this.A))
        .multiply(pikePose(n, o, this._m))
        .multiply(inv),
    );
    if (W) for (let i = 0; i <= PIKE.parts.length; i++) M[i].premultiply(W);
  },
  // 芯往前伸多少（艦體座標），槍口要跟著往前
  get ext() {
    const o = this.o.x;
    return (0.05 * clamp(o - 1, 0, 1.15) + 0.16 * clamp(o - 2, 0, 1.15)) * PIKE.s;
  },
  update(rd: number) {
    const on = rack.id === 'lance' && ship.m > 0.55;
    this.k = on ? Math.min(1, this.k + rd / 0.2) : Math.max(0, this.k - rd / 0.12);
    // 蓄滿一段就卡開一段；段與段之間只慢慢鬆開一點，看得出力量在累積
    const e = lance.sq ? lance.sq.e : lance.e,
      lv = Math.floor(e + 1e-6);
    sprung(this.o, lance.on || lance.sq ? lv + (lv < 3 ? 0.3 * (e - lv) : 0) : 0, rd);
    const g = this.glow.value,
      hot = lance.on || lance.sq ? e : 0;
    g.x += (hot - g.x) * (1 - Math.exp(-rd * (hot > g.x ? 14 : 5)));
    g.y = 0.55 + 0.25 * Math.min(1, g.x);
    if (!this.k && !this.geo) return;
    this.build();
    const x = this.k,
      y = x * x * (3 - 2 * x),
      vis = x > 0.02 && !!rack.F && rack.hide < 1;
    this.hand.visible = this.eye.visible = vis;
    if (vis) this.pose(this.M, this.o.x, rack.F, y * (1 - rack.hide));
  },
  // 影子貼圖裡也要有這支槍
  cast(sc: any, m: any) {
    if (!this.geo) return;
    if (!this.shade) {
      this.shade = this.mesh({ material: m, renderOrder: 0 }, { uB: { value: this.M } });
      sc.add(this.shade);
    }
    this.shade.visible = this.hand.visible;
  },
};
