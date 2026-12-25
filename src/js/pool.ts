/* ───────────── 重複使用的模型 ───────────── */
export class Pool {
  /** 正在畫面上的，全部加起來；重播要先把它們收起來 */
  static out = new Set<any>();
  declare make: any;
  declare idle: any[];
  constructor(make: any) {
    this.make = make;
    this.idle = [];
  }
  get() {
    const o = this.idle.pop() || this.make();
    o.visible = true;
    Pool.out.add(o);
    return o;
  }
  put(o: any) {
    o.visible = false;
    Pool.out.delete(o);
    this.idle.push(o);
  }
}
