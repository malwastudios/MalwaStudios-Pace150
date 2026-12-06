(() => {
  const $ = (id) => document.getElementById(id);
  const screens = ["homeScreen", "gameScreen", "deliveryScreen", "summaryScreen"];
  const totalDeliveries = 12; // 2 overs = 12 balls
  const pitchScale = 2.6;
  let selectedSpeed = 120, deliveryIndex = 0, results = [], current = null, soundOn = false, audioCtx = null, engine = null;

  function show(id) {
    screens.forEach((s) => $(s).classList.toggle("active", s === id));
    window.scrollTo(0, 0);
  }

  function fmt(ms) {
    return ms === null || !Number.isFinite(ms) ? "—" : `${Math.round(ms)} ms`;
  }

  function fmtSigned(ms) {
    return ms === null || !Number.isFinite(ms) ? "—" : `${ms > 0 ? "+" : ""}${Math.round(ms)} ms`;
  }

  function toast(message) {
    const t = $("toast");
    t.textContent = message;
    t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), 1800);
  }

  function haptic(ms = 12) {
    if (navigator.vibrate) navigator.vibrate(ms);
  }

  function beep(freq = 660, duration = 0.06) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = freq;
      o.type = "sine";
      g.gain.value = 0.035;
      o.connect(g);
      g.connect(audioCtx.destination);
      o.start();
      o.stop(audioCtx.currentTime + duration);
    } catch (e) {}
  }

  function computeTotalRuns(pendingRuns = 0) {
    const completedRuns = results.reduce(
      (sum, x) => sum + (Number.isFinite(x.runs) ? x.runs : PaceScoring.shotRuns(x.timingError, x.flightMs)),
      0
    );
    return completedRuns + pendingRuns;
  }

  function renderBallTimeline(pendingCurrentRuns = null) {
    const container = $("ballTimeline");
    if (!container) return;

    const chips = [];
    for (let i = 0; i < totalDeliveries; i++) {
      const ballLabel = `B${i + 1}`;
      const past = results[i];

      if (past) {
        const r = Number.isFinite(past.runs) ? past.runs : PaceScoring.shotRuns(past.timingError, past.flightMs);
        const cls = r === 6 ? "boundary-six" : r === 4 ? "boundary-four" : r === 0 ? "dot-ball" : "";
        chips.push(
          `<div class="ball-chip ${cls}" title="Ball ${i + 1}: ${r} run${r === 1 ? "" : "s"}">` +
            `<span class="chip-score">${r}</span>` +
            `<span class="chip-label">${ballLabel}</span>` +
          `</div>`
        );
      } else if (i === deliveryIndex && pendingCurrentRuns !== null) {
        const r = pendingCurrentRuns;
        const cls = r === 6 ? "active boundary-six" : r === 4 ? "active boundary-four" : r === 0 ? "active dot-ball" : "active";
        chips.push(
          `<div class="ball-chip ${cls}" title="Ball ${i + 1}: ${r} run${r === 1 ? "" : "s"}">` +
            `<span class="chip-score">${r}</span>` +
            `<span class="chip-label">${ballLabel}</span>` +
          `</div>`
        );
      } else if (i === deliveryIndex) {
        chips.push(
          `<div class="ball-chip active pending" title="Ball ${i + 1}: Current ball">` +
            `<span class="chip-score">•</span>` +
            `<span class="chip-label">${ballLabel}</span>` +
          `</div>`
        );
      } else {
        chips.push(
          `<div class="ball-chip pending" title="Ball ${i + 1}: Upcoming">` +
            `<span class="chip-score">—</span>` +
            `<span class="chip-label">${ballLabel}</span>` +
          `</div>`
        );
      }
    }

    container.innerHTML = chips.join("");
    const totalEl = $("liveTotalRuns");
    if (totalEl) {
      totalEl.textContent = computeTotalRuns(pendingCurrentRuns ?? 0);
    }
  }

  function resetGame() {
    deliveryIndex = 0;
    results = [];
    startDelivery();
  }

  function startDelivery() {
    const flightMs = PaceEngine.computeFlightMs(selectedSpeed, pitchScale);
    current = {
      deliveryNo: deliveryIndex + 1,
      speed: selectedSpeed,
      reactionMs: null,
      timingError: null,
      flightMs
    };
    $("deliveryNumber").textContent = String(deliveryIndex + 1).padStart(2, "0");
    $("activeSpeed").textContent = selectedSpeed;
    $("progressFill").style.width = `${((deliveryIndex + 1) / totalDeliveries) * 100}%`;
    $("reactionLive").textContent = "5.0s";
    $("timingLive").textContent = "—";
    $("paceLive").textContent = `${selectedSpeed}`;

    renderBallTimeline(null);

    $("ball").classList.remove("visible");
    $("ball").style.left = "26%";
    $("ball").style.top = "34%";

    $("tapButton").disabled = true;
    $("tapButtonText").textContent = "WAIT";
    $("tapButtonSub").textContent = "THROW IN 5.0s";
    $("phaseLabel").textContent = "5.0s";
    $("arenaCaption").textContent = "BALL THROWS IN 5.0s";
    $("instruction").textContent = "5s timer running — ball throws at 0.0s, then tap once at the bat.";

    show("gameScreen");
    engine = new PaceEngine({
      onPhase: phase,
      onCountdown: updateCountdown,
      onRelease: released,
      onBallProgress: moveBall,
      onComplete: flightComplete
    });
    engine.start(selectedSpeed);
  }

  function updateCountdown(remainingSec) {
    const label = `${remainingSec.toFixed(1)}s`;
    $("phaseLabel").textContent = label;
    $("reactionLive").textContent = label;
    if (engine?.phase === "countdown") {
      $("tapButtonSub").textContent = `THROW IN ${label}`;
    }
  }

  function phase(p) {
    if (p === "countdown") {
      $("tapButton").disabled = true;
      $("tapButtonText").textContent = "WAIT";
    }
    if (p === "flight") {
      $("phaseLabel").textContent = "BALL THROWN";
      $("tapButton").disabled = false;
      $("tapButtonText").textContent = "PLAY SHOT";
      $("tapButtonSub").textContent = "SINGLE TAP AT BAT";
      $("instruction").textContent = "Tap once when the ball reaches the bat graphic.";
    }
  }

  function released() {
    $("releaseFlash").classList.remove("flash");
    void $("releaseFlash").offsetWidth;
    $("releaseFlash").classList.add("flash");
    $("arenaCaption").textContent = "BALL THROWN";
    beep(760, 0.07);
    haptic(10);
  }

  function moveBall(progress) {
    $("ball").classList.add("visible");
    const x = 26 + (progress * 63);
    // Start high near bowler (34%), tip on pitch earlier toward mid-pitch (progress ~0.42), then rise toward bat (42%)
    const tipPoint = 0.42;
    let y;
    if (progress <= tipPoint) {
      const t = progress / tipPoint;
      y = 34 + (52 - 34) * (t * t);
    } else {
      const t = (progress - tipPoint) / (1 - tipPoint);
      y = 52 + (42 - 52) * t;
    }
    $("ball").style.left = `${x}%`;
    $("ball").style.top = `${y}%`;
  }

  function flightComplete(data) {
    current.reactionMs = data.reactionMs ?? null;
    if (Number.isFinite(data.flightMs)) {
      current.flightMs = data.flightMs;
    }
    if (typeof data.timingError === "number" && Number.isFinite(data.timingError)) {
      current.timingError = data.timingError;
    }
    const isMissed = Boolean(data.missed || current.timingError === null || !Number.isFinite(current.timingError));
    if (isMissed) {
      renderBallTimeline(0);
    }
    showDeliveryResult(isMissed, { ...current });
  }

  function tap() {
    if (!engine || engine.phase !== "flight" || $("tapButton").disabled) return;
    const hit = engine.registerShotTap();
    if (!hit || !Number.isFinite(hit.timingError)) return;
    current.timingError = hit.timingError;
    if (Number.isFinite(hit.flightMs)) {
      current.flightMs = hit.flightMs;
    }
    const liveRuns = PaceScoring.shotRuns(hit.timingError, current.flightMs);
    renderBallTimeline(liveRuns);

    $("timingLive").textContent = fmtSigned(hit.timingError);
    $("tapButton").disabled = true;
    $("tapButtonText").textContent = "SHOT PLAYED";
    $("tapButtonSub").textContent = `${liveRuns} RUN${liveRuns === 1 ? "" : "S"} · ${fmtSigned(hit.timingError)}`;
    $("arenaCaption").textContent = "CONTACT";
    beep(880, 0.04);
    haptic(8);
  }

  function showDeliveryResult(missed = false, deliveryData = current) {
    $("resultIndex").textContent = `${String(deliveryIndex + 1).padStart(2, "0")} / ${String(totalDeliveries).padStart(2, "0")}`;
    $("resultPace").textContent = `${selectedSpeed} KM/H`;

    const reaction = deliveryData.reactionMs;
    const timing = missed ? null : deliveryData.timingError;
    const flightMs = deliveryData.flightMs;

    $("reactionResult").textContent = reaction === null ? "5.0s TIMER" : fmt(reaction);
    $("reactionGrade").textContent = PaceScoring.reactionGrade(reaction);

    $("timingResult").textContent = timing === null ? "—" : fmtSigned(timing);
    $("timingGrade").textContent = PaceScoring.timingGrade(timing, flightMs);
    $("timingOffset").textContent = timing === null ? "MISSED" : fmtSigned(timing).toUpperCase();

    const pos = timing === null ? 100 : 50 + PaceScoring.clamp(timing, -400, 400) / 8;
    $("scaleDot").style.left = `${pos}%`;

    const score = PaceScoring.deliveryScore(reaction, timing, flightMs);
    const runs = PaceScoring.shotRuns(timing, flightMs);
    const grade = score >= 90 ? "BEAUTIFULLY PLAYED." : score >= 75 ? "WELL PLAYED." : score >= 55 ? "GOOD EFFORT." : "BACK TO THE PITCH.";
    $("deliveryGrade").textContent = missed ? "DELIVERY MISSED." : grade;
    $("deliverySummary").textContent = `${PaceScoring.shotOutcome(timing, flightMs)} · ${runs} runs · ${score}/100 delivery score.`;

    results.push({ ...deliveryData, timingError: timing, runs, score });
    $("nextButton").innerHTML = deliveryIndex < totalDeliveries - 1
      ? 'NEXT DELIVERY <span>↗</span>'
      : 'VIEW SUMMARY <span>↗</span>';
    show("deliveryScreen");
  }

  function next() {
    deliveryIndex++;
    if (deliveryIndex >= totalDeliveries) showSummary();
    else startDelivery();
  }

  function showSummary() {
    const score = PaceScoring.inningsScore(results);
    const totalRuns = results.reduce((sum, x) => sum + (Number.isFinite(x.runs) ? x.runs : PaceScoring.shotRuns(x.timingError, x.flightMs)), 0);
    const totalFours = results.filter((x) => (Number.isFinite(x.runs) ? x.runs : PaceScoring.shotRuns(x.timingError, x.flightMs)) === 4).length;
    const totalSixes = results.filter((x) => (Number.isFinite(x.runs) ? x.runs : PaceScoring.shotRuns(x.timingError, x.flightMs)) === 6).length;

    const validT = results.map((x) => Math.abs(x.timingError)).filter(Number.isFinite);
    const avgT = validT.length ? validT.reduce((a, b) => a + b, 0) / validT.length : null;
    const best = results.length
      ? results.reduce((a, b) => (b.score > a.score ? b : a), results[0])
      : { score: 0, deliveryNo: null };

    const bestNumLabel = best.deliveryNo ? `#${String(best.deliveryNo).padStart(2, "0")}` : "—";

    $("overallScore").textContent = score;
    $("totalRuns").textContent = totalRuns;
    $("totalFours").textContent = totalFours;
    $("totalSixes").textContent = totalSixes;
    $("bestDeliveryNumber").textContent = bestNumLabel;
    $("avgTiming").textContent = fmt(avgT);
    $("bestDelivery").textContent = best.deliveryNo ? `${best.score}/100 (${bestNumLabel})` : `${best.score}/100`;
    $("summaryPace").textContent = `${selectedSpeed} KM/H`;
    $("verdict").textContent = score >= 90
      ? "Exceptional 2-over spell. Your timing was consistently sharp."
      : score >= 75
        ? "Strong 2 overs. You're reading the 5s throw and finding your timing."
        : score >= 55
          ? "Good effort across 12 balls. A little more practice could sharpen your timing."
          : "Fast bowling is tough over 2 overs. Reset, focus and take on another spell.";

    try {
      const history = JSON.parse(localStorage.getItem("pace150_history") || "[]");
      history.unshift({ date: Date.now(), score, runs: totalRuns, fours: totalFours, sixes: totalSixes, speed: selectedSpeed });
      localStorage.setItem("pace150_history", JSON.stringify(history.slice(0, 20)));
    } catch (e) {}
    show("summaryScreen");
  }

  function share() {
    const score = $("overallScore").textContent;
    const runs = $("totalRuns").textContent;
    const fours = $("totalFours").textContent;
    const sixes = $("totalSixes").textContent;
    const best = $("bestDelivery").textContent;
    const avgT = $("avgTiming").textContent;
    const text = `I scored ${score}/100 (${runs} runs, ${fours}x4, ${sixes}x6) in PACE 150 — 2 overs at ${selectedSpeed} km/h. Best delivery: ${best}. Avg timing error: ${avgT}. Can you beat me?`;
    if (navigator.share) {
      navigator.share({ title: "My PACE 150 score", text, url: location.href }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text + " " + location.href).then(() => toast("Challenge link copied")).catch(() => toast(text));
    } else {
      toast(text);
    }
  }

  $("startButton").addEventListener("click", resetGame);
  $("tapButton").addEventListener("click", tap);
  $("tapButton").addEventListener("touchstart", (e) => {
    if (e.cancelable) e.preventDefault();
    tap();
  }, { passive: false });
  $("nextButton").addEventListener("click", next);
  $("retryButton").addEventListener("click", resetGame);
  $("shareButton").addEventListener("click", share);
  $("quitButton").addEventListener("click", () => {
    engine?.stop();
    showSummary();
  });
  document.querySelectorAll(".speed-option").forEach((btn) => {
    btn.addEventListener("click", () => {
      const speedAttr = btn.dataset.speed;
      if (!speedAttr) return;
      selectedSpeed = Number(speedAttr);
      document.querySelectorAll(".speed-option").forEach((b) => b.classList.toggle("selected", b === btn));
    });
  });
  $("soundToggle").addEventListener("click", () => {
    soundOn = !soundOn;
    $("soundState").textContent = soundOn ? "ON" : "OFF";
    if (soundOn) beep(600, 0.06);
  });

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
})();