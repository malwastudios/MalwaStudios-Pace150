/* Deterministic, local-only delivery engine. */
window.PaceEngine = class PaceEngine {
  constructor({onPhase,onRelease,onBallProgress,onComplete}) {
    this.onPhase=onPhase; this.onRelease=onRelease; this.onBallProgress=onBallProgress; this.onComplete=onComplete;
    this.active=false; this.raf=0;
  }
  start(speed){
    this.stop(); this.active=true; this.speed=speed;
    this.releaseDelay=1400+Math.random()*1500;
    this.flightMs=18.44/(speed/3.6)*1000;
    this.phase="waiting"; this.onPhase?.("waiting");
    this.waitTimer=setTimeout(()=>this.release(),this.releaseDelay);
  }
  release(){
    if(!this.active)return;
    this.releaseAt=performance.now();
    this.phase="reaction"; this.onPhase?.("reaction");
    this.onRelease?.();
  }
  registerReleaseTap(){
    if(!this.active || !this.releaseAt || this.reactionMs!==undefined)return null;
    this.reactionMs=performance.now()-this.releaseAt;
    this.flightStart=performance.now();
    this.phase="flight"; this.onPhase?.("flight");
    this.animate();
    return this.reactionMs;
  }
  animate(){
    const tick=()=>{
      if(!this.active)return;
      const elapsed=performance.now()-this.flightStart;
      const progress=Math.min(1,elapsed/this.flightMs);
      this.onBallProgress?.(progress);
      if(progress>=1){
        this.active=false;
        this.onComplete?.({reactionMs:this.reactionMs,flightMs:this.flightMs});
      } else this.raf=requestAnimationFrame(tick);
    };
    this.raf=requestAnimationFrame(tick);
  }
  registerShotTap(){
    if(!this.active || this.phase!=="flight")return null;
    const elapsed=performance.now()-this.flightStart;
    this.active=false; cancelAnimationFrame(this.raf);
    this.onComplete?.({reactionMs:this.reactionMs,flightMs:this.flightMs,shotElapsed:elapsed});
    return elapsed-this.flightMs;
  }
  stop(){
    this.active=false; clearTimeout(this.waitTimer); cancelAnimationFrame(this.raf);
  }
};