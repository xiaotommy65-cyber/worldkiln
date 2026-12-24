/* ───────────── 重複使用的模型 ───────────── */
export class Pool {
  declare make: any;
  declare idle: any[];
  constructor(make: any) {
    this.make = make;
    this.idle = [];
  }
  get() {
    const o = this.idle.pop() || this.make();
    o.visible = true;
    return o;
  }
  put(o: any) {
    o.visible = false;
    this.idle.push(o);
  }
}
