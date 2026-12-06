/* PACE 150 scoring model. All thresholds are product-design choices, not official sporting standards. */
window.PaceScoring = (() => {
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  function reactionGrade(ms){
    if(ms===null || !Number.isFinite(ms)) return "MISSED RELEASE";
    if(ms<180) return "ELITE RESPONSE";
    if(ms<240) return "VERY SHARP";
    if(ms<310) return "QUICK";
    if(ms<400) return "BUILDING";
    return "SLOW RESPONSE";
  }
  function timingGrade(error){
    if(error===null || !Number.isFinite(error)) return "MISSED THE BALL";
    const a=Math.abs(error);
    if(a<=20) return "SWEET SPOT";
    if(a<=50) return "WELL TIMED";
    if(a<=90) return "CLOSE";
    if(error<0) return "TOO EARLY";
    return "TOO LATE";
  }
  function reactionPoints(ms){
    if(ms===null) return 0;
    return clamp(100-(ms-180)*0.28,0,100);
  }
  function timingPoints(error){
    if(error===null) return 0;
    return clamp(100-Math.abs(error)*1.15,0,100);
  }
  function deliveryScore(reaction,timing){
    return Math.round(reactionPoints(reaction)*0.4 + timingPoints(timing)*0.6);
  }
  function inningsScore(deliveries){
    if(!deliveries.length) return 0;
    return Math.round(deliveries.reduce((sum,d)=>sum+deliveryScore(d.reactionMs,d.timingError),0)/deliveries.length);
  }
  function shotOutcome(error){
    if(error===null) return "BEATEN";
    const a=Math.abs(error);
    if(a<=20) return "FOUR RUNS";
    if(a<=50) return "CONTROLLED SHOT";
    if(a<=90) return "EDGED / MISTIMED";
    return "BEATEN";
  }
  return {clamp,reactionGrade,timingGrade,reactionPoints,timingPoints,deliveryScore,inningsScore,shotOutcome};
})();