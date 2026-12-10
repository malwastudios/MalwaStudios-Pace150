(() => {
  const $ = (id) => document.getElementById(id);
  const screens = ["homeScreen", "gameScreen", "deliveryScreen", "summaryScreen"];
  const SPEEDS = [100, 110, 120, 130, 140, 150];
  const pitchScale = 2.6;

  let deathMatchCredits = 0;
  let deathOverCredits = 0;
  let ninjaOverCredits = 0;
  let superBallCredits = 0;
  let pendingNinjaOverChoice = false;

  let selectedMode = "standard"; // "standard" | "death_match" | "death_over" | "ninja_over" | "super_ball" | "technical_over"
  let selectedSpeed = 120;
  let activeBallSpeed = 120;
  let totalDeliveries = 12;
  let deathMatchOverSpeeds = [];
  let deathOverTarget = null;
  let ninjaOverTarget = null;
  let techSixesTarget = null;
  let deliveryIndex = 0;
  let results = [];
  let current = null;
  let soundOn = false;
  let audioCtx = null;
  let engine = null;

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
    setTimeout(() => t.classList.remove("show"), 2000);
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

  function pickFiveDistinctSpeeds() {
    const pool = [...SPEEDS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 5);
  }

  function pickRandomSpeed() {
    return SPEEDS[Math.floor(Math.random() * SPEEDS.length)];
  }

  function pickTarget16To25() {
    // Random integer between 16 and 25 inclusive
    return 16 + Math.floor(Math.random() * 10);
  }

  function pickTechSixesTarget() {
    // Assigned 3 or 4 sixes in the over
    return 3 + Math.floor(Math.random() * 2);
  }

  function updateHomeSelectionUI() {
    const dmBadge = $("badge-death_match");
    if (dmBadge) {
      dmBadge.textContent = deathMatchCredits > 0 ? `${deathMatchCredits} CRED` : "₹29";
    }
    const doBadge = $("badge-death_over");
    if (doBadge) {
      doBadge.textContent = deathOverCredits > 0 ? `${deathOverCredits} CRED` : "₹19";
    }
    const noBadge = $("badge-ninja_over");
    if (noBadge) {
      noBadge.textContent = ninjaOverCredits > 0 ? `${ninjaOverCredits} CRED` : "₹17";
    }
    const sbBadge = $("badge-super_ball");
    if (sbBadge) {
      sbBadge.textContent = superBallCredits > 0 ? `${superBallCredits} CRED` : "₹3";
    }

    const formatEl = $("ruleFormat");
    const labelEl = $("startButtonLabel");
    if (selectedMode === "death_match") {
      if (formatEl) formatEl.textContent = "5 overs · Speed Mania (1 speed/over)";
      if (labelEl) {
        labelEl.textContent = deathMatchCredits > 0
          ? `START DEATH MATCH (${deathMatchCredits} CRED)`
          : "START DEATH MATCH";
      }
    } else if (selectedMode === "death_over") {
      if (formatEl) formatEl.textContent = "Chase target · Win 1 Death Match credit";
      if (labelEl) {
        labelEl.textContent = deathOverCredits > 0
          ? `START DEATH OVER (${deathOverCredits} CRED)`
          : "START DEATH OVER";
      }
    } else if (selectedMode === "ninja_over") {
      if (formatEl) formatEl.textContent = "12 balls · Blind pace · Chase target reward";
      if (labelEl) {
        labelEl.textContent = ninjaOverCredits > 0
          ? `START NINJA OVER (${ninjaOverCredits} CRED)`
          : "START NINJA OVER";
      }
    } else if (selectedMode === "super_ball") {
      if (formatEl) formatEl.textContent = "1 ball · Any pace · Hit 6 for Ninja Over credit";
      if (labelEl) {
        labelEl.textContent = superBallCredits > 0
          ? `START SUPER BALL (${superBallCredits} CRED)`
          : "START SUPER BALL";
      }
    } else if (selectedMode === "technical_over") {
      if (formatEl) formatEl.textContent = "6 balls · Hit 6s for free Super Ball";
      if (labelEl) labelEl.textContent = "START TECHNICAL OVER";
    } else {
      if (formatEl) formatEl.textContent = "2 overs (12 deliveries)";
      if (labelEl) labelEl.textContent = "START 2-OVER SPELL";
    }
  }

  function computeTotalRuns(pendingRuns = 0) {
    const completedRuns = results.reduce(
      (sum, x) => sum + (Number.isFinite(x.runs) ? x.runs : PaceScoring.shotRuns(x.timingError, x.flightMs)),
      0
    );
    return completedRuns + pendingRuns;
  }

  function computeTotalSixes(pendingRuns = 0) {
    const completedSixes = results.filter(
      (x) => (Number.isFinite(x.runs) ? x.runs : PaceScoring.shotRuns(x.timingError, x.flightMs)) === 6
    ).length;
    return completedSixes + (pendingRuns === 6 ? 1 : 0);
  }

  function updateLiveRunsHeader(pendingRuns = 0) {
    const total = computeTotalRuns(pendingRuns);
    const sixes = computeTotalSixes(pendingRuns);
    const totalEl = $("liveTotalRuns");
    const boxLabel = $("totalBoxLabel");
    const unitEl = $("liveTotalUnit");

    if (selectedMode === "death_over" && deathOverTarget !== null) {
      const need = Math.max(0, deathOverTarget - total);
      if (boxLabel) boxLabel.textContent = `TARGET ${deathOverTarget}`;
      if (totalEl) totalEl.textContent = total;
      if (unitEl) unitEl.textContent = need > 0 ? `· NEED ${need}` : "· CHASED!";
    } else if (selectedMode === "ninja_over" && ninjaOverTarget !== null) {
      const need = Math.max(0, ninjaOverTarget - total);
      if (boxLabel) boxLabel.textContent = `TARGET ${ninjaOverTarget}`;
      if (totalEl) totalEl.textContent = total;
      if (unitEl) unitEl.textContent = need > 0 ? `· NEED ${need}` : "· CHASED!";
    } else if (selectedMode === "technical_over" && techSixesTarget !== null) {
      const needSixes = Math.max(0, techSixesTarget - sixes);
      if (boxLabel) boxLabel.textContent = `6s TARGET ${techSixesTarget}`;
      if (totalEl) totalEl.textContent = sixes;
      if (unitEl) unitEl.textContent = needSixes > 0 ? `SIXES · NEED ${needSixes}` : "SIXES · DONE!";
    } else if (selectedMode === "super_ball") {
      if (boxLabel) boxLabel.textContent = "GOAL";
      if (totalEl) totalEl.textContent = total;
      if (unitEl) unitEl.textContent = total >= 6 ? "· HIT 6!" : "· NEED 6";
    } else {
      if (boxLabel) boxLabel.textContent = "TOTAL";
      if (totalEl) totalEl.textContent = total;
      if (unitEl) unitEl.textContent = "RUNS";
    }
  }

  function renderBallTimeline(pendingCurrentRuns = null) {
    const container = $("ballTimeline");
    if (!container) return;

    container.classList.toggle("one-ball", totalDeliveries === 1);
    container.classList.toggle("six-balls", totalDeliveries === 6);
    container.classList.toggle("thirty-balls", totalDeliveries === 30);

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
    updateLiveRunsHeader(pendingCurrentRuns ?? 0);
  }

  function resetGame() {
    deliveryIndex = 0;
    results = [];
    deathOverTarget = null;
    ninjaOverTarget = null;
    techSixesTarget = null;
    deathMatchOverSpeeds = [];
    pendingNinjaOverChoice = false;

    if (selectedMode === "death_match") {
      if (deathMatchCredits > 0) {
        deathMatchCredits -= 1;
        updateHomeSelectionUI();
      }
      totalDeliveries = 30;
      deathMatchOverSpeeds = pickFiveDistinctSpeeds();
    } else if (selectedMode === "death_over") {
      if (deathOverCredits > 0) {
        deathOverCredits -= 1;
        updateHomeSelectionUI();
      }
      totalDeliveries = 6;
      deathOverTarget = pickTarget16To25();
    } else if (selectedMode === "ninja_over") {
      if (ninjaOverCredits > 0) {
        ninjaOverCredits -= 1;
        updateHomeSelectionUI();
      }
      totalDeliveries = 12;
      ninjaOverTarget = pickTarget16To25();
    } else if (selectedMode === "super_ball") {
      if (superBallCredits > 0) {
        superBallCredits -= 1;
        updateHomeSelectionUI();
      }
      totalDeliveries = 1;
    } else if (selectedMode === "technical_over") {
      totalDeliveries = 6;
      techSixesTarget = pickTechSixesTarget();
    } else {
      totalDeliveries = 12;
    }

    const eyebrow = $("inningsEyebrow");
    const totalLabel = $("deliveryTotalLabel");
    if (eyebrow) {
      if (selectedMode === "death_match") {
        eyebrow.textContent = "DEATH MATCH · SPEED MANIA (5 OVERS)";
      } else if (selectedMode === "death_over") {
        eyebrow.textContent = `DEATH OVER · TARGET ${deathOverTarget} IN 6 BALLS`;
      } else if (selectedMode === "ninja_over") {
        eyebrow.textContent = `NINJA OVER · TARGET ${ninjaOverTarget} IN 12 BALLS (BLIND PACE)`;
      } else if (selectedMode === "super_ball") {
        eyebrow.textContent = "SUPER BALL · HIT 6 FOR NINJA OVER CREDIT";
      } else if (selectedMode === "technical_over") {
        eyebrow.textContent = `TECHNICAL OVER · HIT ${techSixesTarget} SIXES FOR FREE SUPER BALL`;
      } else {
        eyebrow.textContent = "YOUR INNINGS (2 OVERS)";
      }
    }
    if (totalLabel) {
      totalLabel.textContent = `/ ${String(totalDeliveries).padStart(2, "0")}`;
    }

    startDelivery();
  }

  function resolveBallSpeed() {
    if (selectedMode === "death_match") {
      const overIdx = Math.min(4, Math.floor(deliveryIndex / 6));
      return deathMatchOverSpeeds[overIdx] ?? 120;
    }
    if (selectedMode === "death_over" || selectedMode === "ninja_over" || selectedMode === "super_ball" || selectedMode === "technical_over") {
      return pickRandomSpeed();
    }
    return selectedSpeed;
  }

  function startDelivery() {
    activeBallSpeed = resolveBallSpeed();
    const flightMs = PaceEngine.computeFlightMs(activeBallSpeed, pitchScale);
    const hideSpeedBeforeThrow = selectedMode === "ninja_over";

    current = {
      deliveryNo: deliveryIndex + 1,
      speed: activeBallSpeed,
      reactionMs: null,
      timingError: null,
      flightMs
    };
    $("deliveryNumber").textContent = String(deliveryIndex + 1).padStart(2, "0");
    $("activeSpeed").textContent = hideSpeedBeforeThrow ? "???" : activeBallSpeed;
    $("progressFill").style.width = `${((deliveryIndex + 1) / totalDeliveries) * 100}%`;
    $("reactionLive").textContent = "5.0s";
    $("timingLive").textContent = "—";
    $("paceLive").textContent = hideSpeedBeforeThrow ? "???" : `${activeBallSpeed}`;

    renderBallTimeline(null);

    $("ball").classList.remove("visible");
    $("ball").style.left = "26%";
    $("ball").style.top = "34%";

    $("tapButton").disabled = true;
    $("tapButtonText").textContent = "WAIT";
    $("tapButtonSub").textContent = "THROW IN 5.0s";
    $("phaseLabel").textContent = "5.0s";
    $("arenaCaption").textContent = "BALL THROWS IN 5.0s";

    if (selectedMode === "death_over") {
      $("instruction").textContent = `Chase ${deathOverTarget} in 6 balls — tap once at the bat.`;
    } else if (selectedMode === "death_match") {
      const overNo = Math.floor(deliveryIndex / 6) + 1;
      $("instruction").textContent = `Speed Mania · Over ${overNo}/5 at ${activeBallSpeed} km/h — tap once at the bat.`;
    } else if (selectedMode === "ninja_over") {
      $("instruction").textContent = `Chase ${ninjaOverTarget} in 12 balls · Speed hidden until release — tap once at the bat.`;
    } else if (selectedMode === "super_ball") {
      $("instruction").textContent = "1 ball only — hit a 6 to win 1 Ninja Over credit.";
    } else if (selectedMode === "technical_over") {
      $("instruction").textContent = `Hit ${techSixesTarget} sixes in 6 balls for a free Super Ball credit.`;
    } else {
      $("instruction").textContent = "5s timer running — ball throws at 0.0s, then tap once at the bat.";
    }

    show("gameScreen");
    engine = new PaceEngine({
      onPhase: phase,
      onCountdown: updateCountdown,
      onRelease: released,
      onBallProgress: moveBall,
      onComplete: flightComplete
    });
    engine.start(activeBallSpeed);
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
      if (selectedMode === "ninja_over") {
        $("activeSpeed").textContent = activeBallSpeed;
        $("paceLive").textContent = `${activeBallSpeed}`;
      }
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
    $("resultPace").textContent = `${deliveryData.speed} KM/H`;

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
    const summaryLabel = $("summaryEyebrow");
    const targetNote = $("targetStatusNote");
    const rewardBox = $("rewardChoiceBox");
    const dmBtn = $("claimDeathMatchCredit");
    const doBtn = $("claimDeathOverCredit");

    $("overallScore").textContent = score;
    $("totalRuns").textContent = totalRuns;
    $("totalFours").textContent = totalFours;
    $("totalSixes").textContent = totalSixes;
    $("bestDeliveryNumber").textContent = bestNumLabel;
    $("avgTiming").textContent = fmt(avgT);
    $("bestDelivery").textContent = best.deliveryNo ? `${best.score}/100 (${bestNumLabel})` : `${best.score}/100`;

    if (rewardBox) rewardBox.hidden = true;
    if (dmBtn) dmBtn.disabled = false;
    if (doBtn) doBtn.disabled = false;

    if (selectedMode === "death_over" && deathOverTarget !== null) {
      const won = totalRuns >= deathOverTarget;
      if (won) {
        deathMatchCredits += 1;
        updateHomeSelectionUI();
      }

      if (summaryLabel) {
        summaryLabel.textContent = won
          ? `DEATH OVER · TARGET ${deathOverTarget} · +1 DEATH MATCH`
          : `DEATH OVER · TARGET ${deathOverTarget}`;
      }
      $("summaryPace").textContent = `TARGET ${deathOverTarget}`;
      if (targetNote) {
        targetNote.hidden = false;
        targetNote.textContent = won
          ? `TARGET CHASED (${totalRuns}/${deathOverTarget}) · +1 DM CREDIT`
          : `SHORT BY ${deathOverTarget - totalRuns} (TARGET ${deathOverTarget})`;
      }
      $("verdict").textContent = won
        ? `Target chased! You scored ${totalRuns}/${deathOverTarget} and won 1 Death Match credit.`
        : `You scored ${totalRuns}/${deathOverTarget} in 6 balls. Target not chased—no Death Match credit awarded.`;
      if (won) toast("Won 1 Death Match credit!");
    } else if (selectedMode === "ninja_over" && ninjaOverTarget !== null) {
      const won = totalRuns >= ninjaOverTarget;
      pendingNinjaOverChoice = won;

      if (summaryLabel) {
        summaryLabel.textContent = won
          ? `NINJA OVER · TARGET ${ninjaOverTarget} · PICK 1 CREDIT`
          : `NINJA OVER · TARGET ${ninjaOverTarget}`;
      }
      $("summaryPace").textContent = `TARGET ${ninjaOverTarget}`;
      if (targetNote) {
        targetNote.hidden = false;
        targetNote.textContent = won
          ? `TARGET CHASED (${totalRuns}/${ninjaOverTarget}) · CHOOSE CREDIT`
          : `SHORT BY ${ninjaOverTarget - totalRuns} (TARGET ${ninjaOverTarget})`;
      }
      $("verdict").textContent = won
        ? `Target chased! You scored ${totalRuns}/${ninjaOverTarget} in 12 balls. Pick 1 Death Match or Death Over credit.`
        : `You scored ${totalRuns}/${ninjaOverTarget} in 12 balls. Target not chased.`;
      if (won && rewardBox) {
        rewardBox.hidden = false;
        toast("Target chased! Pick 1 credit below");
      }
    } else if (selectedMode === "super_ball") {
      const hitSix = totalRuns === 6;
      if (hitSix) {
        ninjaOverCredits += 1;
        updateHomeSelectionUI();
      }
      if (summaryLabel) summaryLabel.textContent = hitSix ? "SUPER BALL · HIT 6 · +1 NINJA OVER CREDIT" : "SUPER BALL SUMMARY";
      $("summaryPace").textContent = "1 BALL";
      if (targetNote) {
        targetNote.hidden = false;
        targetNote.textContent = hitSix ? "SIX HIT · +1 NINJA OVER CREDIT" : `SCORED ${totalRuns} (NEED 6)`;
      }
      $("verdict").textContent = hitSix
        ? "Six out of the park! You won 1 Ninja Over credit."
        : `You scored ${totalRuns} on the Super Ball. Hit 6 to win 1 Ninja Over credit.`;
      if (hitSix) toast("Hit 6! Won 1 Ninja Over credit!");
    } else if (selectedMode === "technical_over" && techSixesTarget !== null) {
      const won = totalSixes >= techSixesTarget;
      if (won) {
        superBallCredits += 1;
        updateHomeSelectionUI();
      }
      if (summaryLabel) {
        summaryLabel.textContent = won
          ? `TECHNICAL OVER · ${totalSixes}/${techSixesTarget} SIXES · +1 SUPER BALL`
          : `TECHNICAL OVER · ${totalSixes}/${techSixesTarget} SIXES`;
      }
      $("summaryPace").textContent = `${techSixesTarget} SIXES`;
      if (targetNote) {
        targetNote.hidden = false;
        targetNote.textContent = won
          ? `SIXES DONE (${totalSixes}/${techSixesTarget}) · +1 SUPER BALL`
          : `SIXES: ${totalSixes}/${techSixesTarget} (NEED ${techSixesTarget - totalSixes})`;
      }
      $("verdict").textContent = won
        ? `Technical Over cleared! You hit ${totalSixes} sixes (target ${techSixesTarget}) and won 1 free Super Ball credit.`
        : `You hit ${totalSixes} of ${techSixesTarget} required sixes in 6 balls.`;
      if (won) toast("Won 1 free Super Ball credit!");
    } else if (selectedMode === "death_match") {
      if (summaryLabel) summaryLabel.textContent = "DEATH MATCH · SPEED MANIA SUMMARY";
      $("summaryPace").textContent = "SPEED MANIA";
      if (targetNote) targetNote.hidden = true;
      $("verdict").textContent = score >= 90
        ? "Sharp timing across all 5 Speed Mania overs."
        : score >= 75
          ? "Solid 5-over Speed Mania spell against changing speeds."
          : "Changing pace every over tests timing—give Speed Mania another run.";
    } else {
      if (summaryLabel) summaryLabel.textContent = "2-OVER INNINGS SUMMARY";
      $("summaryPace").textContent = `${selectedSpeed} KM/H`;
      if (targetNote) targetNote.hidden = true;
      $("verdict").textContent = score >= 90
        ? "Exceptional 2-over spell. Your timing was consistently sharp."
        : score >= 75
          ? "Strong 2 overs. You're reading the 5s throw and finding your timing."
          : score >= 55
            ? "Good effort across 12 balls. A little more practice could sharpen your timing."
            : "Fast bowling is tough over 2 overs. Reset, focus and take on another spell.";
    }

    try {
      const history = JSON.parse(localStorage.getItem("pace150_history") || "[]");
      history.unshift({
        date: Date.now(),
        mode: selectedMode,
        score,
        runs: totalRuns,
        fours: totalFours,
        sixes: totalSixes,
        target: deathOverTarget ?? ninjaOverTarget ?? techSixesTarget,
        speed: selectedMode === "standard" ? selectedSpeed : "random"
      });
      localStorage.setItem("pace150_history", JSON.stringify(history.slice(0, 20)));
    } catch (e) {}
    show("summaryScreen");
  }

  function claimNinjaOverReward(type) {
    if (!pendingNinjaOverChoice) return;
    pendingNinjaOverChoice = false;
    if (type === "death_match") {
      deathMatchCredits += 1;
      toast("+1 Death Match credit added");
    } else {
      deathOverCredits += 1;
      toast("+1 Death Over credit added");
    }
    updateHomeSelectionUI();
    if ($("claimDeathMatchCredit")) $("claimDeathMatchCredit").disabled = true;
    if ($("claimDeathOverCredit")) $("claimDeathOverCredit").disabled = true;
  }

  function share() {
    const score = $("overallScore").textContent;
    const runs = $("totalRuns").textContent;
    const fours = $("totalFours").textContent;
    const sixes = $("totalSixes").textContent;
    const best = $("bestDelivery").textContent;
    const avgT = $("avgTiming").textContent;
    const modeDesc = selectedMode === "death_match"
      ? "Death Match (Speed Mania)"
      : selectedMode === "death_over"
        ? `Death Over (Target ${deathOverTarget} in 6 balls)`
        : selectedMode === "ninja_over"
          ? `Ninja Over (Target ${ninjaOverTarget} in 12 balls)`
          : selectedMode === "super_ball"
            ? "Super Ball (1 ball)"
            : selectedMode === "technical_over"
              ? `Technical Over (${totalSixes}/${techSixesTarget} sixes)`
              : `2 overs at ${selectedSpeed} km/h`;
    const text = `I scored ${score}/100 (${runs} runs, ${fours}x4, ${sixes}x6) in PACE 150 — ${modeDesc}. Best delivery: ${best}. Avg timing error: ${avgT}. Can you beat me?`;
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
  $("retryButton").addEventListener("click", () => show("homeScreen"));
  $("shareButton").addEventListener("click", share);
  $("claimDeathMatchCredit")?.addEventListener("click", () => claimNinjaOverReward("death_match"));
  $("claimDeathOverCredit")?.addEventListener("click", () => claimNinjaOverReward("death_over"));
  $("quitButton").addEventListener("click", () => {
    engine?.stop();
    showSummary();
  });

  document.querySelectorAll(".speed-option").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.mode || "standard";
      if (mode === "support") {
        toast("Support (any amount) — Razorpay coming soon");
        return;
      }
      selectedMode = mode;
      if (mode === "standard" && btn.dataset.speed) {
        selectedSpeed = Number(btn.dataset.speed);
      }
      document.querySelectorAll(".speed-option").forEach((b) => b.classList.toggle("selected", b === btn));
      updateHomeSelectionUI();
    });
  });

  $("soundToggle").addEventListener("click", () => {
    soundOn = !soundOn;
    $("soundState").textContent = soundOn ? "ON" : "OFF";
    if (soundOn) beep(600, 0.06);
  });

  updateHomeSelectionUI();

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
})();