(() => {
  const $=id=>document.getElementById(id);
  const screens=["homeScreen","gameScreen","deliveryScreen","summaryScreen"];
  const speeds=[120,130,140,150];
  let selectedSpeed=140, deliveryIndex=0, results=[], current=null, soundOn=false, audioCtx=null, engine=null;
  const flightDistanceM=18.44;
  function show(id){screens.forEach(s=>$(s).classList.toggle("active",s===id));window.scrollTo(0,0)}
  function fmt(ms){return ms===null||!Number.isFinite(ms)?"—":`${Math.round(ms)} ms`}
  function toast(message){const t=$("toast");t.textContent=message;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),1800)}
  function haptic(ms=12){if(navigator.vibrate)navigator.vibrate(ms)}
  function beep(freq=660,duration=.06){if(!soundOn)return;try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.frequency.value=freq;o.type="sine";g.gain.value=.035;o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+duration)}catch(e){}}
  function resetGame(){deliveryIndex=0;results=[];startDelivery()}
  function startDelivery(){
    current={speed:selectedSpeed,reactionMs:null,timingError:null,flightMs:null};
    $("deliveryNumber").textContent=String(deliveryIndex+1).padStart(2,"0");
    $("activeSpeed").textContent=selectedSpeed;
    $("progressFill").style.width=`${(deliveryIndex+1)*20}%`;
    $("reactionLive").textContent="—";$("timingLive").textContent="—";$("paceLive").textContent=`${selectedSpeed}`;
    $("ball").classList.remove("visible");$("ball").style.left="23%";$("ball").style.top="45%";
    $("tapButton").disabled=true;$("tapButtonText").textContent="WAIT";$("tapButtonSub").textContent="GET READY";
    $("arenaCaption").textContent="WATCH THE BOWLER";
    $("instruction").textContent="Wait for the bowler to release the ball.";
    $("phaseLabel").textContent="GET READY";
    show("gameScreen");
    engine=new PaceEngine({onPhase:phase,onRelease:released,onBallProgress:moveBall,onComplete:flightComplete});
    engine.start(selectedSpeed);
  }
  function phase(p){
    if(p==="waiting"){$("phaseLabel").textContent="GET READY"}
    if(p==="reaction"){$("phaseLabel").textContent="01 / REACT";$("tapButton").disabled=false;$("tapButtonText").textContent="REACT";$("tapButtonSub").textContent="TAP ON RELEASE";$("instruction").textContent="The ball is released. Tap as quickly as you can."}
    if(p==="flight"){$("phaseLabel").textContent="02 / TIMING";$("tapButton").disabled=false;$("tapButtonText").textContent="PLAY SHOT";$("tapButtonSub").textContent="TAP AT CONTACT";$("instruction").textContent="Track the ball. Tap when it reaches the bat."}
  }
  function released(){
    $("releaseFlash").classList.remove("flash");void $("releaseFlash").offsetWidth;$("releaseFlash").classList.add("flash");
    $("arenaCaption").textContent="BALL RELEASED";beep(760,.07);haptic(10);
  }
  function moveBall(progress){
    $("ball").classList.add("visible");
    const x=23+(progress*66), y=45+(Math.sin(progress*Math.PI)*10);
    $("ball").style.left=`${x}%`;$("ball").style.top=`${y}%`;
  }
  function flightComplete(data){
    current.reactionMs=data.reactionMs??current.reactionMs;
    current.flightMs=data.flightMs??18.44/(selectedSpeed/3.6)*1000;
    if(data.shotElapsed!==undefined){current.timingError=data.shotElapsed-current.flightMs;showDeliveryResult()}
    else if(current.timingError===null){current.timingError=140;showDeliveryResult(true)}
  }
  function tap(){
    if(!engine)return;
    if(engine.phase==="reaction"){
      const ms=engine.registerReleaseTap();if(ms===null)return;
      current.reactionMs=ms;$("reactionLive").textContent=fmt(ms);$("tapButton").disabled=true;
      $("tapButtonText").textContent="TRACK IT";$("tapButtonSub").textContent="BALL IN FLIGHT";$("instruction").textContent="Now time your shot as the ball reaches the bat.";
      beep(880,.04);haptic(8);return;
    }
    if(engine.phase==="flight"){
      const err=engine.registerShotTap();if(err===null)return;
      current.timingError=err;$("timingLive").textContent=`${err>0?"+":""}${Math.round(err)} ms`;
      $("tapButton").disabled=true;$("tapButtonText").textContent="SHOT PLAYED";$("tapButtonSub").textContent="DELIVERY COMPLETE";
      $("ball").style.left="89%";$("arenaCaption").textContent="CONTACT";return;
    }
  }
  function showDeliveryResult(missed=false){
    $("resultIndex").textContent=`${String(deliveryIndex+1).padStart(2,"0")} / 05`;
    $("resultPace").textContent=`${selectedSpeed} KM/H`;
    const reaction=current.reactionMs,timing=current.timingError;
    $("reactionResult").textContent=fmt(reaction);$("reactionGrade").textContent=PaceScoring.reactionGrade(reaction);
    $("timingResult").textContent=timing===null?"—":`${timing>0?"+":""}${Math.round(timing)} ms`;
    $("timingGrade").textContent=PaceScoring.timingGrade(timing);
    $("timingOffset").textContent=timing===null?"MISSED":`${timing>0?"+":""}${Math.round(timing)} MS`;
    const pos=timing===null?100:50+PaceScoring.clamp(timing,-150,150)/3;
    $("scaleDot").style.left=`${pos}%`;
    const score=PaceScoring.deliveryScore(reaction,timing);
    const grade=score>=90?"BEAUTIFULLY PLAYED.":score>=75?"WELL PLAYED.":score>=55?"GOOD EFFORT.":"BACK TO THE NETS.";
    $("deliveryGrade").textContent=missed?"DELIVERY MISSED.":grade;
    $("deliverySummary").textContent=`${PaceScoring.shotOutcome(timing)} · ${score}/100 delivery score.`;
    results.push({...current,score});
    show("deliveryScreen");
  }
  function next(){
    deliveryIndex++;
    if(deliveryIndex>=5)showSummary();else startDelivery();
  }
  function showSummary(){
    const score=PaceScoring.inningsScore(results);
    const validR=results.map(x=>x.reactionMs).filter(Number.isFinite);
    const validT=results.map(x=>Math.abs(x.timingError)).filter(Number.isFinite);
    const avgR=validR.length?validR.reduce((a,b)=>a+b,0)/validR.length:null;
    const avgT=validT.length?validT.reduce((a,b)=>a+b,0)/validT.length:null;
    const best=results.reduce((a,b)=>b.score>a.score?b:a,results[0]);
    $("overallScore").textContent=score;
    $("avgReaction").textContent=fmt(avgR);
    $("avgTiming").textContent=fmt(avgT);
    $("bestDelivery").textContent=`${best.score}/100`;
    $("summaryPace").textContent=`${selectedSpeed} KM/H`;
    $("verdict").textContent=score>=90?"Exceptional session. Your reactions and timing were consistently sharp.":score>=75?"Strong session. You're beginning to read the pace and find your timing.":score>=55?"Good effort. A little more practice could sharpen your response.":"Fast bowling is tough. Reset, focus and take on another spell.";
    try{const history=JSON.parse(localStorage.getItem("pace150_history")||"[]");history.unshift({date:Date.now(),score,speed:selectedSpeed});localStorage.setItem("pace150_history",JSON.stringify(history.slice(0,20)))}catch(e){}
    show("summaryScreen");
  }
  function share(){
    const score=$("overallScore").textContent,avg=$("avgReaction").textContent,avgT=$("avgTiming").textContent;
    const text=`I scored ${score}/100 in PACE 150 — facing ${selectedSpeed} km/h simulated fast bowling. Average reaction: ${avg}. Average timing error: ${avgT}. Can you beat me?`;
    if(navigator.share){navigator.share({title:"My PACE 150 score",text,url:location.href}).catch(()=>{})}
    else if(navigator.clipboard){navigator.clipboard.writeText(text+" "+location.href).then(()=>toast("Challenge link copied")).catch(()=>toast(text))}
    else toast(text);
  }
  $("startButton").addEventListener("click",resetGame);
  $("tapButton").addEventListener("click",tap);
  $("tapButton").addEventListener("touchstart",e=>{if(e.cancelable)e.preventDefault();tap()},{passive:false});
  $("nextButton").addEventListener("click",next);
  $("retryButton").addEventListener("click",resetGame);
  $("shareButton").addEventListener("click",share);
  $("quitButton").addEventListener("click",()=>{engine?.stop();showSummary()});
  document.querySelectorAll(".speed-option").forEach(btn=>btn.addEventListener("click",()=>{selectedSpeed=Number(btn.dataset.speed);document.querySelectorAll(".speed-option").forEach(b=>b.classList.toggle("selected",b===btn))}));
  $("soundToggle").addEventListener("click",()=>{soundOn=!soundOn;$("soundState").textContent=soundOn?"ON":"OFF";if(soundOn)beep(600,.06)});
  if("serviceWorker" in navigator && location.protocol.startsWith("http"))window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
})();