// Curling Clash — Championship Ice
// Game entry point. This file contains the full game logic
// (physics, AI, rendering, input). index.html is a self-contained
// offline build with the same code inlined.
// @ts-nocheck

'use strict';
const cv=document.getElementById('cv'),ctx=cv.getContext('2d');
const W=1240,H=700,R=21;
const ICE={x:36,y:96,w:W-72,h:H-192};                 // playing sheet inside the arena
const HOUSE={x:1005,y:H/2},HACK={x:165,y:H/2};
const FRICTION=66,STONES=6,ENDS=3;
let stones=[],particles=[],floaters=[],state='aim',end=1;
let score={red:0,blue:0},thrown={red:0,blue:0};
let aim={angle:0,power:330},drag=null,sweeping=false,aiTimer=0,shake=0,time=0;
const $=id=>document.getElementById(id);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

/* ---------- pre-rendered arena scenery ---------- */
function makeCrowd(){
  const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
  // stands
  for(const top of[true,false]){
    const y0=top?0:H-78;
    const grad=g.createLinearGradient(0,y0,0,y0+78);
    grad.addColorStop(0,top?'#10263f':'#0a1a2e');grad.addColorStop(1,top?'#1b3c63':'#122a47');
    g.fillStyle=grad;g.fillRect(0,y0,W,78);
    // seat rows
    for(let row=0;row<4;row++)for(let i=0;i<150;i++){
      const x=8+i*8.2+(row%2)*4,y=y0+10+row*17;
      const hues=['#e8b48c','#c98d64','#8a5a3b','#f0d0b0','#d9a066'];
      g.fillStyle=hues[(i*7+row*3)%hues.length];
      g.beginPath();g.arc(x,y,3.1,0,7);g.fill();                       // head
      g.fillStyle=`hsl(${(i*47+row*91)%360} 32% ${26+(i*13)%20}%)`;
      g.fillRect(x-3.4,y+3,6.8,7);                                     // body
    }
    // ad boards
    const by=top?78:H-96;
    const ads=[['CURLING CLASH','#c81e2b'],['★ CHAMPIONSHIP ICE ★','#0d47a1'],
               ['SWEEP! SWEEP!','#e07b00'],['HOUSE PARTY','#087f5b'],
               ['GRANITE & GLORY','#5f3dc4'],['MAKE.FUN CUP','#c2255c']];
    ads.forEach((a,i)=>{
      const x=i*(W/ads.length);
      g.fillStyle=a[1];g.fillRect(x,by,W/ads.length,18);
      g.fillStyle='rgba(255,255,255,.92)';g.font='900 12.5px "Segoe UI",sans-serif';
      g.textAlign='center';g.textBaseline='middle';
      g.fillText(a[0],x+W/ads.length/2,by+9.5);
    });
  }
  return c;
}
const crowd=makeCrowd();
const speckles=Array.from({length:1400},()=>({x:ICE.x+Math.random()*ICE.w,
  y:ICE.y+Math.random()*ICE.h,r:Math.random()*1.7+.4,a:Math.random()*.16+.04}));
const scratches=Array.from({length:70},()=>({x:ICE.x+Math.random()*ICE.w,
  y:ICE.y+Math.random()*ICE.h,l:30+Math.random()*130,a:Math.random()*.07+.02}));

/* ---------- sound ---------- */
let audio=null;
function tone(f,dur,vol,type){
  try{audio=audio||new(window.AudioContext||window.webkitAudioContext)();
    const o=audio.createOscillator(),g=audio.createGain();
    o.type=type||'triangle';o.frequency.value=f;
    g.gain.setValueAtTime(vol,audio.currentTime);
    g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+dur);
    o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+dur+.02);}catch(e){}
}
const click=v=>tone(190+Math.random()*70,.09,Math.min(.4,v/800));
const cheer=()=>{[523,659,784,1047].forEach((f,i)=>setTimeout(()=>tone(f,.35,.22,'sine'),i*110));};

/* ---------- UI ---------- */
function msg(t){$('banner').textContent=t;}
function hud(turn){
  $('ptsRed').textContent=score.red;$('ptsBlue').textContent=score.blue;
  $('endVal').textContent=Math.min(end,ENDS)+' / '+ENDS;
  for(const team of['red','blue']){
    const box=$(team==='red'?'pipsRed':'pipsBlue');box.innerHTML='';
    for(let i=0;i<STONES;i++){const d=document.createElement('div');
      d.className='pip'+(i<thrown[team]?' used':'');box.appendChild(d);}
  }
  $('teamRed').classList.toggle('turn',turn==='red');
  $('teamBlue').classList.toggle('turn',turn==='blue');
}
const spinVal=()=>$('spin').value/100;
$('spin').addEventListener('input',()=>{const s=spinVal();
  $('spinVal').textContent=s===0?'straight':(s<0?'◀ left ':'▶ right ')+Math.abs(Math.round(s*100))+'%';});

/* ---------- game flow ---------- */
const current=()=>stones[stones.length-1];
function newStone(team){return{x:HACK.x,y:HACK.y,vx:0,vy:0,team,rot:Math.random()*6.28,
  spin:team==='red'?spinVal():(Math.random()*1.2-.6),trail:[],dead:false};}
function startTurn(){
  if(thrown.red>=STONES&&thrown.blue>=STONES)return endEnd();
  const team=thrown.red<=thrown.blue?'red':'blue';
  stones.push(newStone(team));
  if(team==='red'){state='aim';aim={angle:0,power:330};msg('🔴 Your throw — drag back and release!');}
  else{state='aiWait';aiTimer=1.1;msg('🔵 Blue is lining up…');}
  hud(team);
}
function launch(st,angle,power){
  st.vx=Math.cos(angle)*power;st.vy=Math.sin(angle)*power;
  state='moving';thrown[st.team]++;hud(st.team);tone(120,.18,.15,'sine');
}
function aiThrow(){
  const st=current(),reds=stones.filter(s=>s.team==='red'&&!s.dead&&s!==st);
  let tx=HOUSE.x+(Math.random()*50-25),ty=HOUSE.y+(Math.random()*50-25),boost=1;
  if(reds.length){const best=reds.reduce((a,b)=>dist(a,HOUSE)<dist(b,HOUSE)?a:b);
    if(dist(best,HOUSE)<105&&Math.random()<.74){tx=best.x;ty=best.y;boost=1.17;}}
  const d=Math.hypot(tx-st.x,ty-st.y);
  msg('🔵 Blue throws!');
  launch(st,Math.atan2(ty-st.y,tx-st.x)+(Math.random()*.022-.011),
         Math.sqrt(2*FRICTION*d)*boost*(.985+Math.random()*.03));
}
function burst(x,y,colors,n,spd){
  for(let i=0;i<n;i++){const a=Math.random()*6.28,v=spd*(.3+Math.random());
    particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-60,life:1,
      r:2.5+Math.random()*3.5,c:colors[i%colors.length]});}
}
function endEnd(){
  const inHouse=stones.filter(s=>!s.dead&&dist(s,HOUSE)<=148)
                      .sort((a,b)=>dist(a,HOUSE)-dist(b,HOUSE));
  let text='End '+end+': ';
  if(!inHouse.length)text+='blank end — nobody scores.';
  else{const win=inHouse[0].team,opp=inHouse.find(s=>s.team!==win);
    const pts=inHouse.filter(s=>s.team===win&&(!opp||dist(s,HOUSE)<dist(opp,HOUSE))).length;
    score[win]+=pts;
    text+=(win==='red'?'🔴 YOU score ':'🔵 Blue scores ')+pts+(pts>1?' points!':' point!');
    floaters.push({x:HOUSE.x,y:HOUSE.y-170,text:'+'+pts,life:1,
      c:win==='red'?'#ff6b5e':'#5ea8ff'});
    if(win==='red'){cheer();burst(HOUSE.x,HOUSE.y,['#ffc93c','#ff6b5e','#ffffff','#5ea8ff'],90,240);}
  }
  if(end>=ENDS){state='over';
    text+='  FINAL — You '+score.red+' : '+score.blue+' Blue. '+
      (score.red>score.blue?'🏆 CHAMPION! You win!':score.red<score.blue?'Blue takes the cup.':'Honours even — a draw!');
    if(score.red>score.blue)for(let i=0;i<5;i++)
      setTimeout(()=>burst(200+Math.random()*(W-400),180+Math.random()*200,
        ['#ffc93c','#ff6b5e','#5ea8ff','#69db7c','#ffffff'],70,260),i*220);
  }else{state='between';text+='  Click the ice for end '+(end+1)+' →';}
  msg(text);hud(null);
}
function newGame(){stones=[];particles=[];floaters=[];end=1;
  score={red:0,blue:0};thrown={red:0,blue:0};startTurn();}

/* ---------- physics ---------- */
function physics(dt){
  const live=stones.filter(s=>!s.dead);
  for(const s of live){
    const sp=Math.hypot(s.vx,s.vy);if(sp<=0)continue;
    const sweepNow=sweeping&&s===current()&&s.team==='red';
    const fr=FRICTION*(sweepNow?.52:1);
    const curl=s.spin*28*(sweepNow?.32:1)*Math.min(1,150/Math.max(sp,42));
    s.vx+=(-s.vy/sp)*curl*dt;s.vy+=(s.vx/sp)*curl*dt;
    const ns=Math.max(0,sp-fr*dt);s.vx*=ns/sp;s.vy*=ns/sp;
    s.x+=s.vx*dt;s.y+=s.vy*dt;s.rot+=s.spin*dt*1.6;
    if(sp>55){s.trail.push({x:s.x,y:s.y});if(s.trail.length>30)s.trail.shift();}
    if(sweepNow&&sp>70)for(let i=0;i<3;i++)
      particles.push({x:s.x+(Math.random()-.5)*36,y:s.y+(Math.random()-.5)*36,
        vx:-s.vx*.25+(Math.random()-.5)*90,vy:-s.vy*.25+(Math.random()-.5)*90,
        life:.55,r:1.6+Math.random()*2.6,c:'#ffffff'});
    if(s.y<ICE.y+R){s.y=ICE.y+R;s.vy=Math.abs(s.vy)*.55;}
    if(s.y>ICE.y+ICE.h-R){s.y=ICE.y+ICE.h-R;s.vy=-Math.abs(s.vy)*.55;}
    if(s.x>W-14||s.x<14)s.dead=true;
  }
  for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++){
    const a=live[i],b=live[j];if(a.dead||b.dead)continue;
    const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
    if(d>0&&d<R*2){
      const nx=dx/d,ny=dy/d,ov=(R*2-d)/2;
      a.x-=nx*ov;a.y-=ny*ov;b.x+=nx*ov;b.y+=ny*ov;
      const p=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
      if(p>0){a.vx-=p*nx;a.vy-=p*ny;b.vx+=p*nx;b.vy+=p*ny;click(p);
        if(p>150){shake=Math.min(7,p/55);
          burst((a.x+b.x)/2,(a.y+b.y)/2,['#ffffff','#bfe3ff'],14,130);}}
    }
  }
}
const allStopped=()=>stones.every(s=>s.dead||Math.hypot(s.vx,s.vy)<4);

/* ---------- drawing ---------- */
function drawIce(){
  ctx.fillStyle='#0a1c30';ctx.fillRect(0,0,W,H);
  ctx.drawImage(crowd,0,0);
  // sheet
  const g=ctx.createLinearGradient(ICE.x,0,ICE.x+ICE.w,0);
  g.addColorStop(0,'#b9dcf6');g.addColorStop(.28,'#e8f5fe');
  g.addColorStop(.62,'#d6edfc');g.addColorStop(1,'#c2e2f8');
  ctx.fillStyle=g;ctx.fillRect(ICE.x,ICE.y,ICE.w,ICE.h);
  // glossy light bands sweeping the sheet
  for(let i=0;i<3;i++){
    const bx=ICE.x+((time*46+i*430)%(ICE.w+420))-210;
    const lg=ctx.createLinearGradient(bx-130,0,bx+130,0);
    lg.addColorStop(0,'rgba(255,255,255,0)');
    lg.addColorStop(.5,'rgba(255,255,255,.20)');
    lg.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=lg;ctx.save();ctx.transform(1,0,-.35,1,0,0);
    ctx.fillRect(bx,ICE.y-40,260,ICE.h+80);ctx.restore();
  }
  // lane shading + centre-ice logo
  for(let i=0;i<6;i++){ctx.fillStyle=i%2?'rgba(90,150,210,.05)':'rgba(255,255,255,.06)';
    ctx.fillRect(ICE.x,ICE.y+i*ICE.h/6,ICE.w,ICE.h/6);}
  ctx.save();ctx.translate(520,H/2);ctx.rotate(-Math.PI/2);
  ctx.fillStyle='rgba(35,90,150,.10)';ctx.font='900 54px "Segoe UI",sans-serif';
  ctx.textAlign='center';ctx.fillText('CURLING CLASH',0,18);ctx.restore();
  // pebble + skate scratches
  for(const p of speckles){ctx.fillStyle=`rgba(105,160,210,${p.a})`;
    ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill();}
  ctx.lineWidth=1.2;
  for(const s of scratches){ctx.strokeStyle=`rgba(255,255,255,${s.a})`;
    ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(s.x+s.l,s.y+3);ctx.stroke();}
  // lines
  ctx.strokeStyle='rgba(35,90,150,.55)';ctx.lineWidth=3;
  ctx.strokeRect(ICE.x,ICE.y,ICE.w,ICE.h);
  ctx.strokeStyle='rgba(35,90,150,.4)';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(ICE.x,H/2);ctx.lineTo(ICE.x+ICE.w,H/2);ctx.stroke();
  ctx.strokeStyle='rgba(214,58,44,.8)';ctx.lineWidth=5;
  ctx.beginPath();ctx.moveTo(330,ICE.y);ctx.lineTo(330,ICE.y+ICE.h);ctx.stroke();
  ctx.beginPath();ctx.moveTo(1168,ICE.y);ctx.lineTo(1168,ICE.y+ICE.h);ctx.stroke();
  ctx.fillStyle='rgba(160,35,25,.85)';ctx.font='800 15px "Segoe UI",sans-serif';ctx.textAlign='left';
  ctx.fillText('HOG LINE',338,ICE.y+24);ctx.fillText('BACK LINE',1072,ICE.y+24);
  // house — vivid rings with depth
  const rings=[[148,'#1d6fe0','#0d47a1'],[108,'#ffffff','#c9d9e8'],
               [68,'#e63946','#a41623'],[30,'#ffffff','#d7e5f2']];
  ctx.save();
  ctx.shadowColor='rgba(20,60,110,.45)';ctx.shadowBlur=18;ctx.shadowOffsetY=5;
  for(const[r,c1,c2]of rings){
    const rg=ctx.createRadialGradient(HOUSE.x-30,HOUSE.y-36,10,HOUSE.x,HOUSE.y,r);
    rg.addColorStop(0,c1);rg.addColorStop(1,c2);
    ctx.fillStyle=rg;ctx.beginPath();ctx.arc(HOUSE.x,HOUSE.y,r,0,7);ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle='rgba(255,255,255,.65)';ctx.lineWidth=2;
  for(const[r]of rings){ctx.beginPath();ctx.arc(HOUSE.x,HOUSE.y,r,0,7);ctx.stroke();}
  ctx.strokeStyle='rgba(35,90,150,.45)';
  ctx.beginPath();ctx.moveTo(HOUSE.x,HOUSE.y-168);ctx.lineTo(HOUSE.x,HOUSE.y+168);ctx.stroke();
  ctx.beginPath();ctx.moveTo(HOUSE.x-168,HOUSE.y);ctx.lineTo(HOUSE.x+168,HOUSE.y);ctx.stroke();
  const bg=ctx.createRadialGradient(HOUSE.x-2,HOUSE.y-2,1,HOUSE.x,HOUSE.y,8);
  bg.addColorStop(0,'#ffe9a8');bg.addColorStop(1,'#d99a00');
  ctx.fillStyle=bg;ctx.beginPath();ctx.arc(HOUSE.x,HOUSE.y,7,0,7);ctx.fill();
  // hack
  ctx.fillStyle='#33475c';ctx.beginPath();
  ctx.roundRect(HACK.x-34,HACK.y-6,26,12,5);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.5)';ctx.fillRect(HACK.x-34,HACK.y-6,26,3);
  // spotlights
  for(const sx of[180,W/2,W-180]){
    const sg=ctx.createRadialGradient(sx,ICE.y+40,10,sx,ICE.y+40,430);
    sg.addColorStop(0,'rgba(255,246,200,.16)');sg.addColorStop(1,'rgba(255,246,200,0)');
    ctx.fillStyle=sg;ctx.fillRect(sx-430,ICE.y,860,ICE.h);
  }
}
function drawStone(s){
  // reflection
  ctx.save();ctx.globalAlpha=.16;ctx.translate(s.x,s.y+R*1.25);ctx.scale(1,-.45);
  ctx.fillStyle=s.team==='red'?'#e63946':'#1d6fe0';
  ctx.beginPath();ctx.arc(0,0,R,0,7);ctx.fill();ctx.restore();
  // shadow
  ctx.fillStyle='rgba(18,48,80,.34)';
  ctx.beginPath();ctx.ellipse(s.x+4,s.y+8,R*1.02,R*.8,0,0,7);ctx.fill();
  ctx.save();ctx.translate(s.x,s.y);
  // granite body with side band
  let g=ctx.createRadialGradient(-8,-9,3,0,0,R+2);
  g.addColorStop(0,'#ffffff');g.addColorStop(.45,'#d3dde5');
  g.addColorStop(.8,'#93a3b0');g.addColorStop(1,'#66757f');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,R,0,7);ctx.fill();
  ctx.strokeStyle='rgba(50,66,80,.6)';ctx.lineWidth=1.6;ctx.stroke();
  // granite speckles
  ctx.fillStyle='rgba(70,86,100,.5)';
  for(let i=0;i<14;i++){const a=i*2.4+s.rot*.3,rr=R*(.72+((i*37)%20)/90);
    ctx.beginPath();ctx.arc(Math.cos(a)*rr,Math.sin(a)*rr,1.5,0,7);ctx.fill();}
  // coloured top cap
  const cap=s.team==='red'?['#ff8a7d','#e63946','#8f1220']:['#8fc2ff','#1d6fe0','#0a3575'];
  g=ctx.createRadialGradient(-6,-7,2,0,0,R*.66);
  g.addColorStop(0,cap[0]);g.addColorStop(.6,cap[1]);g.addColorStop(1,cap[2]);
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,R*.64,0,7);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=2;ctx.stroke();
  // handle, rotating with the stone
  ctx.rotate(s.rot);
  ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=8;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(-10,3);ctx.lineTo(10,3);ctx.stroke();
  const hg=ctx.createLinearGradient(0,-5,0,5);
  hg.addColorStop(0,'#ffffff');hg.addColorStop(1,'#b9c8d4');
  ctx.strokeStyle=hg;ctx.lineWidth=7;
  ctx.beginPath();ctx.moveTo(-10,0);ctx.lineTo(10,0);ctx.stroke();
  ctx.rotate(-s.rot);
  // gloss highlight
  const gl=ctx.createRadialGradient(-8,-10,1,-8,-10,13);
  gl.addColorStop(0,'rgba(255,255,255,.95)');gl.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=gl;ctx.beginPath();ctx.arc(-8,-10,13,0,7);ctx.fill();
  ctx.restore();
}
function drawAim(){
  const st=current();
  // simulated curling path
  let x=st.x,y=st.y,vx=Math.cos(aim.angle)*aim.power,vy=Math.sin(aim.angle)*aim.power;
  const spin=spinVal(),dt=.05;
  ctx.fillStyle='rgba(230,57,70,.85)';
  for(let i=0;i<90;i++){
    const sp=Math.hypot(vx,vy);if(sp<6)break;
    const curl=spin*28*Math.min(1,150/Math.max(sp,42));
    vx+=(-vy/sp)*curl*dt;vy+=(vx/sp)*curl*dt;
    const ns=Math.max(0,sp-FRICTION*dt);vx*=ns/sp;vy*=ns/sp;
    x+=vx*dt;y+=vy*dt;
    if(i%3===0){ctx.globalAlpha=.9-i/110;
      ctx.beginPath();ctx.arc(x,y,5.5-i*.035,0,7);ctx.fill();}
  }
  ctx.globalAlpha=1;
  // predicted resting stone
  ctx.strokeStyle='rgba(230,57,70,.9)';ctx.lineWidth=3;ctx.setLineDash([7,6]);
  ctx.beginPath();ctx.arc(x,y,R,0,7);ctx.stroke();ctx.setLineDash([]);
  ctx.fillStyle='rgba(230,57,70,.25)';
  ctx.beginPath();ctx.arc(x,y,R,0,7);ctx.fill();
  // power meter
  const pw=clamp((aim.power-90)/520,0,1);
  ctx.fillStyle='rgba(5,18,34,.72)';
  ctx.beginPath();ctx.roundRect(st.x-58,st.y-84,116,30,9);ctx.fill();
  const pg=ctx.createLinearGradient(st.x-50,0,st.x+50,0);
  pg.addColorStop(0,'#69db7c');pg.addColorStop(.6,'#ffc93c');pg.addColorStop(1,'#e63946');
  ctx.fillStyle=pg;ctx.beginPath();ctx.roundRect(st.x-50,st.y-76,100*pw,14,7);ctx.fill();
  ctx.fillStyle='#fff';ctx.font='900 14px "Segoe UI",sans-serif';ctx.textAlign='center';
  ctx.fillText('POWER',st.x,st.y-90);
}
function draw(){
  ctx.save();
  if(shake>0){ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);
    shake*=.86;if(shake<.2)shake=0;}
  drawIce();
  for(const s of stones){if(s.dead)continue;
    s.trail.forEach((t,i)=>{ctx.fillStyle=`rgba(140,195,245,${i/s.trail.length*.32})`;
      ctx.beginPath();ctx.arc(t.x,t.y,R*.82,0,7);ctx.fill();});}
  if(state==='aim')drawAim();
  for(const s of stones)if(!s.dead)drawStone(s);
  // sweeping broom + spray handled by particles
  if(sweeping&&state==='moving'){const s=current();
    ctx.save();ctx.translate(s.x+34,s.y-30);ctx.rotate(Math.sin(time*22)*.5-.5);
    ctx.font='44px serif';ctx.textAlign='center';ctx.fillText('🧹',0,0);ctx.restore();}
  for(const p of particles){ctx.globalAlpha=Math.max(0,p.life);
    ctx.fillStyle=p.c;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill();}
  ctx.globalAlpha=1;
  for(const f of floaters){ctx.globalAlpha=Math.max(0,f.life);
    ctx.font='900 64px "Segoe UI",sans-serif';ctx.textAlign='center';
    ctx.lineWidth=8;ctx.strokeStyle='rgba(5,18,34,.85)';
    ctx.strokeText(f.text,f.x,f.y);ctx.fillStyle=f.c;ctx.fillText(f.text,f.x,f.y);}
  ctx.globalAlpha=1;
  ctx.restore();
}

/* ---------- main loop ---------- */
let last=performance.now();
function loop(now){
  const dt=Math.min(.033,(now-last)/1000);last=now;time+=dt;
  if(state==='moving'){physics(dt/2);physics(dt/2);
    if(allStopped()){stones.forEach(s=>{s.vx=s.vy=0;s.trail=[];});startTurn();}}
  else if(state==='aiWait'){aiTimer-=dt;if(aiTimer<=0)aiThrow();}
  particles=particles.filter(p=>{p.life-=dt*.8;p.x+=p.vx*dt;p.y+=p.vy*dt;
    p.vy+=300*dt;return p.life>0;});
  floaters=floaters.filter(f=>{f.life-=dt*.45;f.y-=34*dt;return f.life>0;});
  draw();requestAnimationFrame(loop);
}

/* ---------- input ---------- */
const pos=e=>{const r=cv.getBoundingClientRect();
  return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};};
cv.addEventListener('pointerdown',e=>{
  if(state==='between'){end++;stones=[];thrown={red:0,blue:0};startTurn();return;}
  if(state!=='aim')return;drag=pos(e);cv.setPointerCapture(e.pointerId);});
cv.addEventListener('pointermove',e=>{
  if(!drag||state!=='aim')return;const p=pos(e);
  const dx=drag.x-p.x,dy=drag.y-p.y;
  if(Math.hypot(dx,dy)>8){aim.angle=Math.atan2(dy,dx);
    aim.power=clamp(Math.hypot(dx,dy)*2.2,90,610);}});
cv.addEventListener('pointerup',()=>{
  if(!drag||state!=='aim')return;const st=current();st.spin=spinVal();drag=null;
  msg('💨 Sliding… HOLD SPACE TO SWEEP!');launch(st,aim.angle,aim.power);});
addEventListener('keydown',e=>{
  if(e.code==='Space'){sweeping=true;$('sweepBtn').classList.add('on');e.preventDefault();}
  if(state!=='aim')return;
  if(e.key==='ArrowLeft')aim.angle-=.012;
  if(e.key==='ArrowRight')aim.angle+=.012;
  if(e.key==='ArrowUp')aim.power=clamp(aim.power+9,90,610);
  if(e.key==='ArrowDown')aim.power=clamp(aim.power-9,90,610);
  if(e.key==='Enter'){const st=current();st.spin=spinVal();
    msg('💨 Sliding… HOLD SPACE TO SWEEP!');launch(st,aim.angle,aim.power);}});
addEventListener('keyup',e=>{if(e.code==='Space'){sweeping=false;$('sweepBtn').classList.remove('on');}});
const sb=$('sweepBtn');
sb.addEventListener('pointerdown',()=>{sweeping=true;sb.classList.add('on');});
addEventListener('pointerup',()=>{if(!drag){sweeping=false;sb.classList.remove('on');}});
$('newBtn').addEventListener('click',newGame);
newGame();requestAnimationFrame(loop);

