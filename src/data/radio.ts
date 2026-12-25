/* 截聽到的無線電：什麼時候、哪個頻道、說什麼。要加台詞就在 say 多寫一句；要加新的時機，先到 src/js/radio.ts 接上事件。
   寫法：對方不知道你在聽。短、冷、只講眼前的事，不喊口號、不罵人，一句不超過 18 個字。 */
import type { Call } from '../sim/radio';

const CIVIL = '民用頻道',
  JET = '攔截中隊',
  FED = '聯邦守備隊',
  FLAG = '聯邦旗艦';
export const CALLS: Record<string, Call> = {
  /* 抵達有人住的星球 */
  arrive: {
    who: '航管中心',
    rank: 1,
    say: ['軌道上多了一艘船，沒有報備。', '未識別船艦，請回報你的航線。', '那個訊號不在今天的排班上。'],
  },
  /* 第一擊、剩一半、剩四分之一 */
  first: {
    who: CIVIL,
    rank: 3,
    say: ['剛才那是什麼？不是隕石。', '所有航班停飛。不要抬頭看。', '東岸整排燈都熄了。'],
  },
  half: {
    who: CIVIL,
    rank: 3,
    say: ['第七避難所滿了，往北走。', '南半球沒有人回答了。', '供電剩一半，先把燈關掉。'],
  },
  low: {
    who: CIVIL,
    rank: 4,
    say: ['這裡是最後一個還在發報的站。', '發射場已經沒有船了。', '有人收到的話，請記下這個座標。'],
  },
  flee: { who: '撤離船', rank: 2, say: ['四十一號船離地，後面還有人。', '先走的不要回頭，保持間距。'] },
  quake: { who: '監測站', rank: 2, say: ['讀數超出刻度了。', '警報不要再關，讓它響。', '所有人離開低處，現在。'] },
  /* 大場面有自己的台詞，名字就是事件的 id */
  'haze.ignite': { who: '監測站', rank: 4, say: ['天空著火了。不是比喻。', '火線正往這邊來，沒地方躲。'] },
  'hollow.implode': { who: '監測站', rank: 5, say: ['支柱全斷了。上面整片要下來。'] },
  'eye.flood': { who: CIVIL, rank: 4, say: ['水從黑的那邊過來了。', '往沙漠走，不要停。'] },
  'terra.volcano': { who: '監測站', rank: 4, say: ['灰會先到，然後是冬天。', '火山口的感測器全沒了。'] },
  'metro.reactor': { who: '電力調度', rank: 4, say: ['爐心失去控制，切斷所有線路。', '三區沒電。四區也沒了。'] },
  end: { who: '監測站', rank: 5, say: ['地核讀數歸零。', '……地面在往上抬。'] },
  gone: { who: '無人頻道', rank: 5, say: ['（只剩雜訊）', '（載波中斷）'] },
  back: { who: CIVIL, rank: 2, say: ['……這裡是地面站。今天天氣很好。', '奇怪，時鐘全都停在同一分鐘。'] },
  /* 攔截機與敵方機甲 */
  wave: { who: JET, rank: 2, say: ['看到它了，比簡報說的還大。', '兩翼散開，別擠在一起。', '目標確認，開始進攻。'] },
  down: { who: JET, rank: 1, say: ['二號機沒有回應。', '它在看著我們這邊。', '降落傘？沒看到。'] },
  clear: { who: '塔台', rank: 3, say: ['攔截中隊，請回報。……請回報。', '雷達上沒有我們的人了。'] },
  weak: { who: JET, rank: 3, say: ['它的護盾掉了，全部壓上去。', '就是現在，打它的引擎。'] },
  /* 聯邦駐軍與旗艦 */
  guard: { who: FED, rank: 2, say: ['這裡是聯邦管制空域，立刻離開。'] },
  war: { who: FED, rank: 4, say: ['它開火了。守備隊，自由射擊。', '護罩升起，撐到旗艦過來。'] },
  second: { who: FED, rank: 3, say: ['第二梯隊升空，第一梯隊不用等了。'] },
  call: { who: FED, rank: 4, say: ['旗艦正在躍遷，再撐一分鐘。'] },
  flag: { who: FLAG, rank: 4, say: ['這裡是旗艦，後面交給我們。'] },
  charge: { who: FLAG, rank: 5, say: ['主砲充能，友機離開射線。'] },
  jam: { who: FLAG, rank: 4, say: ['砲膛過熱，重新校準。'] },
  part: { who: FLAG, rank: 3, say: ['損管隊，封閉十二到十五艙。', '左舷沒有回報，跳過它。'] },
  split: { who: FLAG, rank: 5, say: ['龍骨斷了。棄艦。'] },
  won: { who: FED, rank: 5, say: ['守備隊已經……沒有人了。'] },
  /* 衛星 */
  moon: { who: '天文台', rank: 4, say: ['衛星裂開了，它往我們這邊掉。'] },
};
