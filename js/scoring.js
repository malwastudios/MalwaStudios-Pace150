/* PACE 150 scoring model with speed-scaled timing windows centered on the bat graphic. */
window.PaceScoring = (() => {
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const defaultFlightMs = 1439;

  function windowsForFlight(flightMs) {
    const base = Number.isFinite(flightMs) && flightMs > 0 ? flightMs : defaultFlightMs;
    const ratio = base / defaultFlightMs;
    return {
      six: Math.max(38, Math.round(52 * ratio)),
      four: Math.round(125 * ratio),
      three: Math.round(205 * ratio),
      two: Math.round(295 * ratio),
      one: Math.round(410 * ratio)
    };
  }

  function reactionGrade(ms) {
    if (ms === null || !Number.isFinite(ms)) return "5S TIMER";
    if (ms < 180) return "ELITE RESPONSE";
    if (ms < 240) return "VERY SHARP";
    if (ms < 310) return "QUICK";
    if (ms < 400) return "BUILDING";
    return "SLOW SHOT";
  }

  function timingGrade(error, flightMs = defaultFlightMs) {
    if (error === null || !Number.isFinite(error)) return "MISSED THE BALL";
    const w = windowsForFlight(flightMs);
    const a = Math.abs(error);
    if (a <= w.six) return "SWEET SPOT";
    if (a <= w.four) return "WELL TIMED";
    if (a <= w.two) return "CLOSE";
    if (error < 0) return "Early SHOT";
    return "Late Shot";
  }

  function reactionPoints(ms) {
    if (ms === null || !Number.isFinite(ms)) return 100;
    return clamp(100 - (ms - 180) * 0.28, 0, 100);
  }

  function timingPoints(error, flightMs = defaultFlightMs) {
    if (error === null || !Number.isFinite(error)) return 0;
    const w = windowsForFlight(flightMs);
    return clamp(100 - (Math.abs(error) / Math.max(1, w.one)) * 85, 0, 100);
  }

  function deliveryScore(reaction, timing, flightMs = defaultFlightMs) {
    if (reaction === null || !Number.isFinite(reaction)) {
      return Math.round(timingPoints(timing, flightMs));
    }
    return Math.round(reactionPoints(reaction) * 0.4 + timingPoints(timing, flightMs) * 0.6);
  }

  function inningsScore(deliveries) {
    if (!deliveries.length) return 0;
    return Math.round(
      deliveries.reduce((sum, d) => sum + deliveryScore(d.reactionMs, d.timingError, d.flightMs), 0) / deliveries.length
    );
  }

  function shotRuns(error, flightMs = defaultFlightMs) {
    if (error === null || !Number.isFinite(error)) return 0;
    const w = windowsForFlight(flightMs);
    const a = Math.abs(error);
    if (a <= w.six) return 6;
    if (a <= w.four) return 4;
    if (a <= w.three) return 3;
    if (a <= w.two) return 2;
    if (a <= w.one) return 1;
    return 0;
  }

  function shotOutcome(error, flightMs = defaultFlightMs) {
    if (error === null || !Number.isFinite(error)) return "BEATEN";
    const w = windowsForFlight(flightMs);
    const a = Math.abs(error);
    if (a <= w.six) return "6 RUNS";
    if (a <= w.four) return "FOUR RUNS";
    if (a <= w.three) return "3 RUNS";
    if (a <= w.two) return "2 RUNS";
    if (a <= w.one) return "1 RUN";
    if (error < 0) return "Early SHOT";
    return "Late Shot";
  }

  return {
    clamp,
    windowsForFlight,
    reactionGrade,
    timingGrade,
    reactionPoints,
    timingPoints,
    deliveryScore,
    inningsScore,
    shotRuns,
    shotOutcome
  };
})();