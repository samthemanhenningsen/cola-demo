'use strict';
const $ = selector => document.querySelector(selector);
const stage=$('#stage'),root=document.documentElement, story=$('#story'), catalogue=$('#catalogue');
const effects=new FizzEffects($('#fizz'),$('#bloom'));
const reduced=effects.reduce;
const count=flavours.length;
const axis=new CarouselAxis(count, (index,direction)=> {
  if (!busy) effects.pass(index,direction);
  select(index,direction);
});
const slots=flavours.map((flavour,index)=>{
  const btn=document.createElement('button'),shadow=document.createElement('i');
  $('#targets').append(btn); $('#floor').append(shadow);
  btn.addEventListener('click',e=>{
    if(e.detail && performance.now()<cancelClicksUntil) return;
    if(busy) return;
    if(axis.index()===index) openStory(); else axis.select(index);
  });
  const choice=document.createElement('button');
  choice.style.setProperty('--color',flavour.color);
  const image=document.createElement('img'),name=document.createElement('span');
  name.textContent=flavour.name; image.alt='';
  choice.append(image,name);
  choice.onclick=()=>{catalogue.close();axis.select(index);};
  $('#choices').append(choice);
  return {btn,shadow,image,choice};
});
const hex=value=>[1,3,5].map(n=>parseInt(value.slice(n,n+2),16));
const clamp=(x,min=0,max=1)=>Math.min(max,Math.max(min,x));
const css=(name,value)=>root.style.setProperty('--'+name,value);
let w,h,foot,height,spacing,ready=false,renderer,drag=null,busy=false,party=0,flash=0,
    cancelClicksUntil=0,lean=0,wanted=0,tint,dirty=true,lastTime=0,lastAir=0;
function fitTitle(){
  const el=$('#word'),short=w<681;
  const fraction = el.textContent.length>8?.83:.73;
  const width=Math.min(w*(short?.9:fraction), h*(short?1.35:1.42));
  const sy=Math.min(h*(short?.173:.295),width*(el.textContent.length>8?.225:.305))/100;
  el.style.setProperty('--sx',width/Math.max(1,el.offsetWidth));
  el.style.setProperty('--sy',sy);
}
function size(){
  w=stage.clientWidth; h=stage.clientHeight;
  foot=Math.min(h*.8,$('.controls').getBoundingClientRect().top-Math.max(20,h*.047));
  height=Math.min(foot-Math.max(67,h*.105),w*(w<681?1.19:.77));
  if (w/h<.8) height=Math.min(height,h*.565);
  spacing=Math.min(w*.234,h*.46);
  fitTitle(); dirty=true;
}
function select(i,dir=0){
  const f=flavours[i];
  css('hue',f.hue+'deg');css('accent',f.color);css('progress',(i+1)/count);
  tint=hex(f.color).map(x=>x/255);
  $('#num').textContent=String(i+1).padStart(2,'0');
  $('#label').textContent=f.name;
  $('#word').textContent=f.word;
  slots.forEach(({btn,choice},j)=>{
    const selected=i===j;
    btn.setAttribute('aria-label',(selected?'Open ':'Select ')+flavours[j].name);
    btn.tabIndex=selected?0:-1;
    choice.setAttribute('aria-current',String(selected));
  });
  fitTitle();dirty=true;
  flash=performance.now();
  if(dir && !reduced.matches){
    $('#title').getAnimations().forEach(a=>a.cancel());
    $('#title').animate([{opacity:.22,translate:(dir*w*.035)+'px 0',filter:'blur(5px)'},{opacity:1,translate:'0px 0',filter:'blur(0)'}],
      {duration:385,easing:'cubic-bezier(.12,.8,.2,1)'});
    $('#light').animate([{opacity:.95},{opacity:.59}],{duration:480});
    for(const delay of [0,120]){
      const ripple=document.createElement('div');
      ripple.className='ripple';
      ripple.style.cssText='left:50%;top:'+foot+'px;width:'+height*.5+'px;height:'+height*.074+'px';
      $('#floor').append(ripple);
      const ring=ripple.animate([
        {transform:'translate(-50%,-50%) scale(.32)',opacity:0},
        {opacity:.78,offset:.16},
        {transform:'translate(-50%,-50%) scale(1.6)',opacity:0}
      ],{duration:600,delay:delay+80,easing:'ease-out'});
      ring.onfinish=()=>ripple.remove();
    }
  }
}
function draw(now,seconds) {
  const still=reduced.matches,time=still?0:seconds;
  const progress=busy&&!still?clamp((now-party)/700):0;
  const pulse=Math.sin(progress*Math.PI);
  const kick=axis.impact,grip=clamp(axis.velocity,-5,5);
  const narrow=w/h<.88, items=[];
  for(let k=0;k<count;k++){
    const offset=axis.index(k-axis.position+count/2)-count/2;
    const a=Math.abs(offset), side=Math.sign(offset), slot=slots[k];
    const visible=a<2.98;
    slot.btn.hidden=slot.shadow.hidden=!visible;
    if(!visible)continue;
    // Perspective projection on a curved shelf, with a wider arc for phones.
    const angle=a*.54;
    const depth=1-Math.cos(angle);
    const front=Math.exp(-2.6*a*a);
    const scale= .35*front+.65/(1+.94*depth);
    const brightness=a<1 ? 1-.47*a*a*(3-2*a):.53-.478*clamp(a-1);
    const x=w/2+side*spacing*(Math.sin(Math.min(2.3,a)*.54)/Math.sin(.54)+Math.max(a-2.3,0)*.73)
      +front*(height*(lean*.006+kick*.043)+pulse*Math.sin(progress*90)*4);
    const y=foot-h*(.037*(1-front)+depth*.052)-front*(pulse*h*.038+Math.abs(kick)*height*.14);
    const bh=height*scale*(1+.072*pulse);
    const roll=side*(Math.sin(angle)*.15)*(narrow?.59:1)+front*(
      kick*.56+(still?0:.012*Math.sin(time*1.5)+lean*.019-grip*.012)+pulse*.063*Math.cos(progress*47));
    const spin=clamp(-offset*.19,-.25,.25)+front*(kick*1.75+lean*.1+(still?0:.078*Math.sin(time*1.32))+.2*pulse*Math.sin(progress*19));
    const pitch=front*(still?0:.026*Math.cos(time*1.32)+kick*.53);
    const light=brightness*(1+pulse*.45);
    const sweep=a<.65&&!still?clamp((now-flash)/770):0;
    items.push({index:k,x,y,height:bh,roll,spin,pitch,light,sweep});
    const bw=bh*.295;
    const hit=slot.btn.style;
    hit.width=bw+'px'; hit.height=bh+'px'; hit.left=(x-bw*.5)+'px';hit.top=y-bh+'px';
    hit.transform='rotate('+(front>.98?0:roll)+'rad)';hit.zIndex=String(10-Math.round(a*2));
    const shade=slot.shadow.style;
    shade.left=x+'px';shade.top=(y-2+pulse*h*.036)+'px';
    shade.width=bh*.53+'px';shade.height=bh*.076+'px';
  }
  renderer.draw(items.sort((a,b)=>a.light-b.light),w,h,time,tint);
}
function loop(now){
  const dt=clamp((now-lastTime)/1000,0,.066);
  lastTime=now;
  if(!story.open&&!catalogue.open&&ready){
    const old=axis.position;
    axis.tick(dt,reduced.matches);
    lean+=(wanted-lean)*(1-Math.exp(-dt*7));
    if(!reduced.matches || dirty || drag || old!==axis.position) draw(now,now*.001);
    if(dirty||busy||(!reduced.matches&&now-lastAir>32)){ effects.frame(now);lastAir=now; }
    dirty=false;
  }
  requestAnimationFrame(loop);
}
function writeStory(){
  const i=axis.index(), f=flavours[i];
  $('#name').textContent=f.name;$('#year').textContent='First released in '+f.year;
  $('#taste').textContent=f.taste;$('#history').textContent=f.history;
  $('#hero').src=slots[i].image.src;
  story.scrollTop=0;
}
function openStory(){
  if(!ready||busy||story.open||catalogue.open)return;
  axis.target=axis.current;axis.velocity=0;
  busy=true;party=flash=performance.now(); dirty=true;
  effects.celebrate(w*.5,foot-height*.62,flavours[axis.index()].color);
  setTimeout(()=>{
    busy=false;dirty=true;effects.frame(performance.now()+1);
    writeStory();story.showModal();
  },reduced.matches?0:700);
}
function step(dir) {
  if(!ready||busy||drag||catalogue.open)return;
  if(story.open){
    axis.velocity=0;axis.target=axis.current+dir;
    axis.moveTo(axis.target);axis.impact=axis.angularSpeed=0;
    writeStory();
    if(!reduced.matches)$('#hero').animate([{opacity:.32,translate:(dir*48)+'px 0'},{opacity:1,translate:'0 0'}],{duration:420});
    return;
  }
  axis.target=axis.current+clamp(axis.target-axis.current+dir,-count,count);
}
for (const event of ['pointerdown','pointerup','keydown','click','wheel']) {
  document.addEventListener(event,()=>{
    if(effects.sound && effects.context?.state!=='running')effects.unlock();
  },{capture:true,passive:true});
}
$('#sound').onclick=()=>{
  const on=effects.toggle();
  $('#sound').setAttribute('aria-pressed',String(on));$('#mode').textContent=on?'Sound on':'Sound off';
};
$('#prev').onclick=()=>step(-1);$('#next').onclick=$('#another').onclick=()=>step(1);
$('#open').onclick=openStory;
$('#menu').onclick=()=>{
  if(!busy&&ready) {axis.target=axis.current;catalogue.showModal();}
};
for (const dlg of [catalogue,story]) {
  dlg.querySelector('.close').onclick=()=>dlg.close();
  dlg.addEventListener('close',()=>{dirty=true;});
  dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close();});
}
document.addEventListener('keydown',e=>{
  if(catalogue.open||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    e.preventDefault();step(e.key==='ArrowRight'?1:-1);
  }else if(!story.open&&['Enter',' '].includes(e.key)&&e.target===document.body){
    e.preventDefault();openStory();
  }
});
let wheelTravel=0,lastWheel=0,lastInput=0;
document.addEventListener('wheel',e=>{
  if(story.open||catalogue.open||e.ctrlKey||busy||drag)return;
  e.preventDefault();
  const dx=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*(e.deltaMode===1?17:e.deltaMode===2?400:1);
  const now=performance.now();
  if(now-lastInput>150||Math.sign(dx)!==Math.sign(wheelTravel))wheelTravel=0;
  lastInput=now;
  wheelTravel+=dx;
  if(Math.abs(wheelTravel)>=34 && (now-lastWheel>160 || Math.abs(dx)>=80&&now-lastWheel>70)){
    step(Math.sign(dx));lastWheel=now;wheelTravel=0;
  }
},{passive:false});
stage.addEventListener('pointerdown',e=>{
  if(!ready||busy||e.button!==0||!e.isPrimary)return;
  drag={id:e.pointerId,x:e.clientX,last:e.clientX,t:e.timeStamp,start:axis.position,active:false,speed:0};
});
stage.addEventListener('pointermove',e=>{
  if(!drag){if(e.pointerType==='mouse') wanted=clamp((e.clientX-w*.5)/(.3*w),-1,1);return;}
  if(drag.id!==e.pointerId)return;
  const diff=drag.x-e.clientX;
  if(!drag.active&&Math.abs(diff)<5)return;
  if(!drag.active){
    drag.active=true;stage.setPointerCapture(e.pointerId);stage.classList.add('dragging');axis.begin();
  }
  const dt=Math.max(8,e.timeStamp-drag.t);
  const dist=Math.max(88,spacing*.96);
  drag.speed=.45*drag.speed+.55*(drag.last-e.clientX)*1000/(dt*dist);
  drag.t=e.timeStamp;drag.last=e.clientX;
  axis.drag(drag.start+diff/dist,drag.speed);dirty=true;
});
function release(e){
  if(!drag||drag.id!==e.pointerId)return;
  if(e.type==='lostpointercapture' && e.target!==stage)return;
  if(drag.active){
    if(e.timeStamp-drag.t>85||e.type==='pointercancel')axis.velocity=0;
    axis.end();stage.classList.remove('dragging');cancelClicksUntil=performance.now()+260;
  }
  drag=null;
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(event,release);
stage.addEventListener('pointerleave',()=>wanted=0);
window.addEventListener('resize',size);
reduced.addEventListener('change',()=>{dirty=true;});

// Compose alternate product materials from the same studio capture. Keep the
// white script and specular water beads separate from each flavour's ink.
function texture(source,f,index){
  const cvs=document.createElement('canvas');
  cvs.width=source.naturalWidth;cvs.height=source.naturalHeight;
  const ctx=cvs.getContext('2d');
  ctx.drawImage(source,0,0);
  if(index===0)return cvs;
  const ink=hex(f.ink);
  const data=ctx.getImageData(0,0,cvs.width,970),p=data.data;
  for(let y=0;y<970;y++){
    if(y>83&&y<634)continue;
    for(let x=0;x<cvs.width;x++){
      const offset=(y*cvs.width+x)*4;
      const r=p[offset],g=p[offset+1],b=p[offset+2];
      if(p[offset+3]<20)continue;
      const text=y>655&&y<697&&x>277&&x<610;
      const logo=y>704&&y<907&&x>199&&x<685;
      if(text){
        const s=((644+(y-656)%12)*cvs.width+x)*4;
        for(let i=0;i<3;i++)p[offset+i]=p[s+i];
      }
      if(f.dark && logo && Math.min(g,b)>125 && Math.max(g,b)-Math.min(g,b)<42){
        p[offset]=125;p[offset+1]=13;p[offset+2]=6;continue;
      }
      const white=Math.min(p[offset+1],p[offset+2]),amount=Math.max(0,p[offset]-white)/238;
      for(let i=0;i<3;i++)p[offset+i]=white+Math.pow(amount,f.dark?.6:1)*ink[i];
    }
  }
  ctx.putImageData(data,0,0);
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold 38px Arial, sans-serif';
  ctx.letterSpacing='5px';ctx.fillStyle=f.dark?'#720d09':'#fff';
  ctx.fillText(f.name.toUpperCase(),443,675,362);
  return cvs;
}
async function start(){
  const img=new Image(); img.src='assets/glass.webp';
  await Promise.all([img.decode(),document.fonts.load('100px Anton').catch(()=>{})]);
  size();select(0);
  const images=flavours.map((f,i)=>texture(img,f,i));
  renderer=new BottleRenderer($('#bottles'),$('#raster'),images);
  ready=true;
  flash=performance.now();
  requestAnimationFrame(loop);
  images.forEach((canvas,i)=>{
    const small=document.createElement('canvas');small.width=386;small.height=772;
    small.getContext('2d').drawImage(canvas,0,0,386,772);
    slots[i].image.src=small.toDataURL('image/webp',.925);
  });
}
start();
