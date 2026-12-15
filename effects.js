/* Zero-dependency feedback for an interactive product display. */
class FizzEffects {
  constructor(canvas, bloom) {
    this.canvas = canvas;
    this.bloom = bloom;
    this.ctx = canvas.getContext('2d');
    this.sound = true;
    this.voice = null;
    this.pulses = new Map();
    this.lastIndex = 0;
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)');
    this.sparks = [];
    this.until = 0;
    this.air = Array.from({length:48}, () => ({
      x:Math.random(), y:Math.random(), r:.6+Math.random()**2*3,
      phase: Math.random()*6.28, v:.008+Math.random()*.019
    }));
  }
  vibrate(pattern) {
    if (this.reduce.matches || !navigator.vibrate) return;
    try { navigator.vibrate(pattern); } catch { /* optional device feature */ }
  }
  unlock() {
    if (!this.sound || typeof window==='undefined') return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx=this.context ||= new AC({latencyHint:'interactive'});
      if (ctx.state!=='running') ctx.resume().catch(()=>{});
    } catch { /* Device audio may be unavailable. Keep haptics and visuals. */ }
  }
  toggle() {
    this.sound=!this.sound;
    if (this.sound) { this.unlock();this.orb(this.lastIndex); }
    else {
      this.voice?.source.stop();
      this.voice=null;
      this.context?.suspend().catch(()=>{});
    }
    return this.sound;
  }
  // Pitch lives in the synthesis, so every note has exactly 300 ms of audio.
  buildPulse(ctx,pitch=1) {
    const sr=ctx.sampleRate,b=ctx.createBuffer(2,Math.round(sr*.3),sr);
    const twoPi=Math.PI*2;
    for(let ch=0;ch<2;ch++){
      const out=b.getChannelData(ch),side=ch?1:-1;
      let base=0,mod=0,halo=0,strike=0,noise=0;
      for(let i=0;i<out.length;i++){
        const t=i/sr,decay=s=>Math.exp(-t/s),sine=Math.sin;
        base+=pitch*twoPi*(69+102*decay(.037)+166*decay(.005))/sr;
        mod+=pitch*twoPi*(142+325*decay(.029)+side*1.4)/sr;
        halo+=pitch*twoPi*(339+side*5+506*decay(.024)+24*sine(95*t))/sr;
        strike+=pitch*twoPi*(705+1910*decay(.006))/sr;
        noise+=(Math.random()*2-1-noise)*.32;
        const edge=.16*(noise*.86+sine(strike))*decay(.009);
        const core=.58*sine(base+.51*decay(.026)*sine(mod))*decay(.084);
        const body=.36*sine(2.018*base+1.87*decay(.043)*sine(mod))*decay(.071);
        const air=.145*sine(halo+2.95*decay(.052)*sine(mod)+noise*.24)*decay(.078);
        // Smooth release with zero value and zero slope at the last sample.
        const left=Math.min(1,(b.length-1-i)/(.16*sr));
        const gate=(1-decay(.0014))*left*left*(3-2*left);
        out[i]=.62*Math.tanh(1.44*(core+body+edge+air))*gate;
      }
    }
    return b;
  }
  orb(index=0,direction=1) {
    this.lastIndex=index;
    if(!this.sound)return;
    if(!this.context)this.unlock();
    const ctx=this.context;
    if(!ctx)return;
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    const semis=[0,3,5,-2,7,2,4,-1][index%8]||0;
    const pitch=2**((semis+(direction<0?-.28:0))/12);
    if(!this.pulses.has(pitch))this.pulses.set(pitch,this.buildPulse(ctx,pitch));
    source.buffer=this.pulses.get(pitch);
    const now=ctx.currentTime, previous=this.voice;
    // One voice only. Silence the old wave before the new attack, with a
    // four-millisecond release to avoid a discontinuity mid-cycle.
    const t=previous?Math.max(now+.004,previous.start):now;
    if(previous){
      previous.gain.gain.cancelScheduledValues(now);
      previous.gain.gain.setValueAtTime(.78,now);
      previous.gain.gain.linearRampToValueAtTime(0,t);
      previous.source.stop(t);
    }
    gain.gain.value=.78;
    const voice=this.voice={source,gain,start:t};
    source.onended=()=>{if(this.voice===voice)this.voice=null;};
    source.connect(gain).connect(ctx.destination);
    source.start(t);
  }
  tone(from,to,seconds,volume,delay=0) {
    if (!this.sound || !this.context) return;
    const ctx=this.context,t=ctx.currentTime+delay;
    const o=ctx.createOscillator(),g=ctx.createGain();
    o.frequency.setValueAtTime(from,t);
    o.frequency.exponentialRampToValueAtTime(to,t+seconds);
    g.gain.setValueAtTime(.0001,t);
    g.gain.exponentialRampToValueAtTime(volume,t+.003);
    g.gain.exponentialRampToValueAtTime(.0001,t+seconds);
    o.connect(g).connect(ctx.destination);
    o.start(t);o.stop(t+seconds+.01);
  }
  pass(index=0,direction=1) {
    this.vibrate(16);
    this.orb(index,direction);
  }
  uncork(){
    if(!this.sound || !this.context) return;
    const ctx=this.context,t=ctx.currentTime;
    this.tone(112,48,.32,.24);
    this.tone(1500,280,.08,.18);
    this.tone(380,720,.12,.14,.034);
    const noise=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.68),ctx.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
    const src=ctx.createBufferSource(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
    src.buffer=noise;filter.type='bandpass';filter.frequency.setValueAtTime(6700,t);
    filter.frequency.exponentialRampToValueAtTime(2000,t+.67);
    gain.gain.setValueAtTime(.22,t);gain.gain.exponentialRampToValueAtTime(.001,t+.68);
    src.connect(filter).connect(gain).connect(ctx.destination);src.start(t);
    for(let n=0;n<17;n++) this.tone(900+Math.random()*1900,2400+Math.random()*1600,.03,.012,.05+Math.random()*.45);
  }
  celebrate(x,y,color) {
    this.uncork();
    if (this.reduce.matches) return;
    // A 700 ms pattern with brief gaps.
    this.vibrate([65,35,45,35,90,30,65,40,70,35,190]);
    this.until=performance.now()+700;
    this.bloom.animate([{opacity:0},{opacity:.92,offset:.18},{opacity:.45,offset:.46},{opacity:0}],{duration:700,easing:'ease-out'});
    const radius=Math.hypot(innerWidth,innerHeight)*.58;
    this.sparks=Array.from({length:Math.min(175,innerWidth/4)},(_,n)=>{
      const az=Math.random()*Math.PI*2, v=radius*(.25+Math.random()*1.22);
      return {x,y,dx:Math.cos(az)*v,dy:Math.sin(az)*v-radius*.29,
        angle:Math.random()*6.3,size:Math.random()*6+1.2,
        fill:['#ffffff','#ffe1b1',color,color][n%4],type:n%3};
    });
  }
  frame(now) {
    const ctx=this.ctx,canvas=this.canvas,w=innerWidth,h=innerHeight;
    const d=Math.min(devicePixelRatio,1.5);
    if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
      canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);
    }
    ctx.clearRect(0,0,w,h);
    if (this.reduce.matches) return;
    ctx.lineWidth=.85;
    for(const a of this.air) {
      const y=(a.y+1-(now*.001*a.v)%1)%1;
      if(y<.13||y>.79)continue;
      const x=a.x*w+Math.sin(now*.0008+a.phase)*8;
      if(Math.abs(x-w/2)<w*.085)continue;
      ctx.globalAlpha=.48*Math.sin((y-.13)*Math.PI/.66)**2;
      ctx.beginPath();ctx.arc(x,y*h,a.r,0,2*Math.PI);
      ctx.strokeStyle='#ffffff66';ctx.stroke();
      ctx.beginPath();ctx.arc(x-a.r*.44,y*h-a.r*.4,a.r*.39,0,2*Math.PI);
      ctx.fillStyle='white';ctx.fill();
    }
    const t=1-(this.until-now)/700;
    if(t<1) for (const p of this.sparks) {
      ctx.save();ctx.globalAlpha=Math.min(1,(1-t)*3);
      const u=1-(1-t)**1.9;
      ctx.translate(p.x+p.dx*u,p.y+p.dy*u+t*t*h*.47);ctx.rotate(p.angle+t*9);
      ctx.fillStyle=p.fill;
      if(p.type===0)ctx.fillRect(-p.size/2,-p.size,p.size*Math.cos(t*11),p.size*2);
      else{
        ctx.beginPath();ctx.arc(0,0,p.size,0,Math.PI*2);
        ctx.strokeStyle=p.fill;ctx.lineWidth=1.6;ctx.stroke();
        ctx.beginPath();ctx.arc(-p.size*.37,-p.size*.42,p.size*.34,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha=1;
  }
}
