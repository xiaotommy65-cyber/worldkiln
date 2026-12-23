/* ───────────── 啟動 ───────────── */
resize();hud.init();univ.enter(HOME);{const p=univ.planets[1];univ.finish(p);univ.setFocus(p);camera.position.copy(niceDir(p)).multiplyScalar(fitD);univ.aim(univ.planets[0]);univ.update(0,0);skyJob.update(univ.gal,0,true)}
window.WORLDKILN={game,scars,fx,parts,rocks,entities,perf,advance,camera,world,U,post,renderer,sfx,missiles,ruin,SoundManager,pick,toLocal,toWorld,univ,rig,ship,stars,map,laser,skyJob,TUNE,bench,WEAPONS,surf,systemOf,info,kepler,galaxy,HOME,AU,LY,comp}; // 除錯與自動驗證用
requestAnimationFrame(t=>{last=t;frame(t);$('#boot').classList.add('off')});
