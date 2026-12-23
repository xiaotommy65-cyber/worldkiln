/* ───────────── 顯示卡中斷與復原 ─────────────
   手機把遊戲放到背景、記憶體不足或驅動重開時，瀏覽器可能收走顯示卡資源。
   Three.js 會自己重建模型與著色器，但烤在顯示卡裡的地表、行星與天空要由 univ.regen() 重畫。 */
const gpu={lost:false,t:0,
 say(s){$('#bootmsg').textContent=s;$('#boot').classList.remove('off')},
 init(){canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.lost=true;input.down=false;sfx.hide(true);store.save();this.say('畫面停住，正在重新載入…');this.t=setTimeout(()=>this.say('畫面沒有回來，請重新整理。進度已保存。'),8000)});
  // 比 Three.js 晚註冊，所以輪到這裡時它已經重建完成
  canvas.addEventListener('webglcontextrestored',()=>{clearTimeout(this.t);univ.regen();this.lost=false;if(!document.hidden)sfx.hide(false);$('#boot').classList.add('off')})}};
gpu.init();

