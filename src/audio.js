const FX={
 grab:[300,420,.12,.029,'sine'],lock:[620,720,.10,.048,'sine'],launch:[290,77,.15,.15,'sawtooth'],shove:[120,55,.15,.12,'triangle'],
 hit:[135,56,.13,.15,'triangle'],kill:[92,38,.27,.18,'triangle'],block:[540,228,.22,.11,'triangle'],
 damage:[110,35,.28,.18,'sawtooth'],dash:[250,61,.2,.13,'triangle'],grapple:[560,120,.22,.13,'triangle'],
 pulse:[103,31,.4,.22,'sine'],break:[159,42,.32,.17,'sawtooth'],assemble:[211,632,.30,.11,'triangle'],
 super:[73,30,.49,.22,'triangle'],shot:[510,170,.17,.095,'triangle'],'boss-shot':[67,39,.45,.105,'sawtooth'],
 'boss-down':[123,39,.67,.20,'sawtooth'],tell:[756,560,.09,.036,'sine'],clear:[480,710,.4,.13,'sine'],
 wave:[270,486,.38,.09,'triangle'],victory:[369,739,.56,.14,'triangle'],defeat:[115,48,.55,.12,'triangle'],
 burst:[85,26,.36,.15,'triangle'],reflect:[400,730,.12,.073,'triangle'],empty:[190,152,.11,.085,'sine'],
};
export class Sounds{
  constructor(muted=false){this.muted=muted;this.last=new Map();}
  async unlock(){
    if(this.muted)return;
    try{
      this.ctx ||= new (window.AudioContext||window.webkitAudioContext)();
      if(this.ctx.state==='suspended')await this.ctx.resume();
    }catch{/* playable without sound */}
  }
  setMuted(flag){this.muted=flag;if(!flag)this.unlock();else this.ctx?.suspend().catch(()=>{});}
  play(type){
    if(this.muted||this.ctx?.state!=='running'||!FX[type])return;
    const t=this.ctx.currentTime;
    if(t-(this.last.get(type)??-1)<(type==='grab'?.055:.035))return;
    this.last.set(type,t);
    const [from,to,len,vol,shape]=FX[type],o=this.ctx.createOscillator(),g=this.ctx.createGain(),lp=this.ctx.createBiquadFilter();
    o.type=shape;o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+len);
    lp.type='lowpass';lp.frequency.value=shape==='sawtooth'?640:1450;
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.017);g.gain.exponentialRampToValueAtTime(.0001,t+len);
    o.connect(lp).connect(g).connect(this.ctx.destination);o.start(t);o.stop(t+len+.01);
    o.onended=()=>{o.disconnect();lp.disconnect();g.disconnect();};
  }
}
