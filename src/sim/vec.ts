/* 向量與旋轉。算法和 Three.js 逐位元相同，方法名稱也一樣，但不依賴它：邏輯可以在沒有畫面的地方執行。
   參數只要求有 x、y、z（w），所以畫面那邊的向量可以直接傳進來。 */
import { clamp, rdir, type P3 } from './math';
export interface P4 extends P3 {
  w: number;
}
/** 把 q 的旋轉套在 v 上，直接改 v */
export const spin = <T extends P3>(v: T, q: P4): T => {
  const { x, y, z } = v,
    a = 2 * (q.y * z - q.z * y),
    b = 2 * (q.z * x - q.x * z),
    c = 2 * (q.x * y - q.y * x);
  v.x = x + q.w * a + q.y * c - q.z * b;
  v.y = y + q.w * b + q.z * a - q.x * c;
  v.z = z + q.w * c + q.x * b - q.y * a;
  return v;
};
export const dist = (a: P3, b: P3) => {
  const x = a.x - b.x,
    y = a.y - b.y,
    z = a.z - b.z;
  return Math.sqrt(x * x + y * y + z * z);
};
export class Vec3 implements P3 {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0,
  ) {}
  set(x: number, y: number, z: number) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
  copy(v: P3) {
    return this.set(v.x, v.y, v.z);
  }
  toArray() {
    return [this.x, this.y, this.z];
  }
  clone() {
    return new Vec3(this.x, this.y, this.z);
  }
  add(v: P3) {
    return this.set(this.x + v.x, this.y + v.y, this.z + v.z);
  }
  sub(v: P3) {
    return this.subVectors(this, v);
  }
  subVectors(a: P3, b: P3) {
    return this.set(a.x - b.x, a.y - b.y, a.z - b.z);
  }
  addScaledVector(v: P3, s: number) {
    return this.set(this.x + v.x * s, this.y + v.y * s, this.z + v.z * s);
  }
  multiplyScalar(s: number) {
    return this.set(this.x * s, this.y * s, this.z * s);
  }
  divideScalar(s: number) {
    return this.multiplyScalar(1 / s);
  }
  dot(v: P3) {
    return this.x * v.x + this.y * v.y + this.z * v.z;
  }
  lengthSq() {
    return this.dot(this);
  }
  length() {
    return Math.sqrt(this.lengthSq());
  }
  distanceTo(v: P3) {
    return dist(this, v);
  }
  normalize() {
    return this.divideScalar(this.length() || 1);
  }
  lerp(v: P3, t: number) {
    return this.set(this.x + (v.x - this.x) * t, this.y + (v.y - this.y) * t, this.z + (v.z - this.z) * t);
  }
  crossVectors(a: P3, b: P3) {
    return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  }
  cross(v: P3) {
    return this.crossVectors(this, v);
  }
  angleTo(v: P3) {
    const l = Math.sqrt(this.lengthSq() * (v.x * v.x + v.y * v.y + v.z * v.z));
    return l ? Math.acos(clamp(this.dot(v) / l, -1, 1)) : Math.PI / 2;
  }
  applyQuaternion(q: P4) {
    return spin(this, q);
  }
  /** 繞 axis（單位長度）轉 a */
  applyAxisAngle(axis: P3, a: number) {
    return spin(this, new Quat().setFromAxisAngle(axis, a));
  }
  setLength(l: number) {
    return this.normalize().multiplyScalar(l);
  }
  negate() {
    return this.set(-this.x, -this.y, -this.z);
  }
}
/** 隨機方向，長度 s */
export const rv = (s = 1) => new Vec3().copy(rdir(s));
/** 與 n 垂直的隨機方向 */
export const tangent = (n: P3) => {
  const t = rv();
  return t.addScaledVector(n, -t.dot(n)).normalize();
};
/** 地平線淨空：直線會穿過星球時，求出把軌跡抬離地表所需的二次貝茲控制點 */
export function arc(A: P3, B: P3, up = 0) {
  const a = new Vec3().copy(A),
    d = new Vec3().subVectors(B, A),
    L = d.lengthSq() || 1,
    t = clamp(-a.dot(d) / L, 0.05, 0.95),
    c = a.clone().addScaledVector(d, t),
    r = c.length(),
    M = a.clone().add(B).multiplyScalar(0.5),
    lo = Math.min(1, (a.length() - 1) / 0.7);
  up = lo < 1 ? up * lo + 0.02 * (lo * Math.min(1, (1 - t) * 2) - 1) : up;
  if (r < 1.02 + up)
    M.addScaledVector(
      r > 1e-3 ? c.divideScalar(r) : a.clone().normalize(),
      Math.min((1.02 + up - r) / (2 * t * (1 - t)), 1.5),
    );
  return M;
}
/** 二次貝茲：從 A 經過 M 附近到 B，s 是走了幾成 */
export const bez = <T extends P3>(o: T, A: P3, M: P3, B: P3, s: number): T => {
  const a = 1 - s,
    i = a * a,
    j = 2 * a * s,
    k = s * s;
  o.x = A.x * i + M.x * j + B.x * k;
  o.y = A.y * i + M.y * j + B.y * k;
  o.z = A.z * i + M.z * j + B.z * k;
  return o;
};

export class Quat implements P4 {
  x = 0;
  y = 0;
  z = 0;
  w = 1;
  set(x: number, y: number, z: number, w: number) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
    return this;
  }
  copy(q: P4) {
    return this.set(q.x, q.y, q.z, q.w);
  }
  /** 反向旋轉（長度為 1 時就是共軛） */
  invert() {
    return this.set(-this.x, -this.y, -this.z, this.w);
  }
  normalize() {
    let l = Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w);
    if (l === 0) return this.set(0, 0, 0, 1);
    l = 1 / l;
    return this.set(this.x * l, this.y * l, this.z * l, this.w * l);
  }
  mul(a: P4, b: P4) {
    return this.set(
      a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y,
      a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z,
      a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x,
      a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    );
  }
  multiply(q: P4) {
    return this.mul(this, q);
  }
  premultiply(q: P4) {
    return this.mul(q, this);
  }
  slerp(q: P4, t: number) {
    let { x, y, z, w } = q,
      d = this.x * x + this.y * y + this.z * z + this.w * w,
      s = 1 - t;
    if (d < 0) {
      x = -x;
      y = -y;
      z = -z;
      w = -w;
      d = -d;
    }
    const near = d >= 0.9995;
    if (!near) {
      const a = Math.acos(d),
        n = Math.sin(a);
      s = Math.sin(s * a) / n;
      t = Math.sin(t * a) / n;
    }
    this.set(this.x * s + x * t, this.y * s + y * t, this.z * s + z * t, this.w * s + w * t);
    return near ? this.normalize() : this;
  }
  /** 繞 axis（單位長度）轉 a */
  setFromAxisAngle(axis: P3, a: number) {
    const s = Math.sin(a / 2);
    return this.set(axis.x * s, axis.y * s, axis.z * s, Math.cos(a / 2));
  }
  /** 先左右 y、再俯仰 x、最後滾轉 z */
  setFromTurn(x: number, y: number, z: number) {
    const a = Math.cos(x / 2),
      b = Math.cos(y / 2),
      c = Math.cos(z / 2),
      d = Math.sin(x / 2),
      e = Math.sin(y / 2),
      f = Math.sin(z / 2);
    return this.set(d * b * c + a * e * f, a * e * c - d * b * f, a * b * f - d * e * c, a * b * c + d * e * f);
  }
  setFromUnitVectors(a: P3, b: P3) {
    const r = a.x * b.x + a.y * b.y + a.z * b.z + 1;
    if (r < 1e-8) Math.abs(a.x) > Math.abs(a.z) ? this.set(-a.y, a.x, 0, 0) : this.set(0, -a.z, a.y, 0);
    else this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x, r);
    return this.normalize();
  }
  /** 三個互相垂直的軸（x 右、y 上、z 後）→ 旋轉 */
  setFromBasis(x: P3, y: P3, z: P3) {
    const t = x.x + y.y + z.z;
    let s;
    if (t > 0) {
      s = 0.5 / Math.sqrt(t + 1);
      return this.set((y.z - z.y) * s, (z.x - x.z) * s, (x.y - y.x) * s, 0.25 / s);
    }
    if (x.x > y.y && x.x > z.z) {
      s = 2 * Math.sqrt(1 + x.x - y.y - z.z);
      return this.set(0.25 * s, (y.x + x.y) / s, (z.x + x.z) / s, (y.z - z.y) / s);
    }
    if (y.y > z.z) {
      s = 2 * Math.sqrt(1 + y.y - x.x - z.z);
      return this.set((y.x + x.y) / s, 0.25 * s, (z.y + y.z) / s, (z.x - x.z) / s);
    }
    s = 2 * Math.sqrt(1 + z.z - x.x - y.y);
    return this.set((z.x + x.z) / s, (z.y + y.z) / s, 0.25 * s, (x.y - y.x) / s);
  }
}
