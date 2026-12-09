/* Deterministic, local-only delivery engine with 5s pre-throw timer and bat-graphic timing. */
window.PaceEngine = class PaceEngine {
  constructor({ onPhase, onCountdown, onRelease, onBallProgress, onComplete }) {
    this.onPhase = onPhase;
    this.onCountdown = onCountdown;
    this.onRelease = onRelease;
    this.onBallProgress = onBallProgress;
    this.onComplete = onComplete;
    this.active = false;
    this.completed = false;
    this.raf = 0;
    this.countdownTimer = 0;
    this.flightTimer = 0;
    this.countdownMs = 5000;
    this.pitchScale = 2.6;
    this.batProgress = 0.70;
  }

  static computeFlightMs(speed, pitchScale = 2.6) {
    const table = [
      { speed: 100, ms: 1400 },
      { speed: 110, ms: 1300 },
      { speed: 120, ms: 1150 },
      { speed: 130, ms: 1000 },
      { speed: 140, ms: 800 },
      { speed: 150, ms: 700 }
    ];

    if (speed <= table[0].speed) return table[0].ms;
    if (speed >= table[table.length - 1].speed) return table[table.length - 1].ms;

    for (let i = 0; i < table.length - 1; i++) {
      const a = table[i];
      const b = table[i + 1];
      if (speed >= a.speed && speed <= b.speed) {
        const ratio = (speed - a.speed) / (b.speed - a.speed);
        return Math.round(a.ms + ratio * (b.ms - a.ms));
      }
    }

    const baseFlightMs = (18.44 / (speed / 3.6)) * 1000;
    return Math.round(baseFlightMs * pitchScale);
  }

  start(speed) {
    this.stop();
    this.active = true;
    this.completed = false;
    this.speed = speed;
    this.tapped = false;
    this.timingError = null;

    this.flightMs = PaceEngine.computeFlightMs(speed, this.pitchScale);
    this.batMs = Math.round(this.flightMs * this.batProgress);

    this.startAt = performance.now();
    this.releaseAt = this.startAt + this.countdownMs;

    this.phase = "countdown";
    this.onPhase?.("countdown");
    this.onCountdown?.(5.0);

    const runCountdown = () => {
      if (!this.active) return;
      const remainingMs = Math.max(0, this.releaseAt - performance.now());
      this.onCountdown?.(remainingMs / 1000);
      if (remainingMs > 0) {
        this.countdownTimer = requestAnimationFrame(runCountdown);
      } else {
        this.release();
      }
    };

    this.countdownTimer = requestAnimationFrame(runCountdown);
  }

  release() {
    if (!this.active || this.phase !== "countdown") return;
    this.onCountdown?.(0);
    this.flightStart = performance.now();
    this.batContactAt = this.flightStart + this.batMs;
    this.phase = "flight";
    this.onPhase?.("flight");
    this.onRelease?.();
    this.animate();
  }

  finishOnce(payload) {
    if (this.completed) return;
    this.completed = true;
    this.active = false;
    cancelAnimationFrame(this.countdownTimer);
    cancelAnimationFrame(this.raf);
    clearTimeout(this.flightTimer);
    this.onComplete?.(payload);
  }

  animate() {
    const tick = () => {
      if (!this.active || this.phase !== "flight") return;
      const now = performance.now();
      const elapsed = now - this.flightStart;
      const progress = Math.min(1, elapsed / this.flightMs);
      this.onBallProgress?.(progress);

      if (progress < 1) {
        this.raf = requestAnimationFrame(tick);
      } else if (!this.tapped) {
        this.finishOnce({
          reactionMs: null,
          timingError: null,
          flightMs: this.flightMs,
          missed: true
        });
      }
    };
    this.raf = requestAnimationFrame(tick);
  }

  registerShotTap() {
    if (!this.active || this.phase !== "flight" || this.tapped) return null;
    const now = performance.now();
    const elapsed = Math.max(0, now - this.flightStart);
    const progress = elapsed / this.flightMs;

    if (progress < 0.30 || progress > 1.05) {
      return null;
    }

    this.tapped = true;
    this.timingError = Math.round(now - this.batContactAt);
    cancelAnimationFrame(this.raf);

    const finalProgress = Math.min(1, progress);
    this.onBallProgress?.(finalProgress);

    const payload = {
      reactionMs: null,
      timingError: this.timingError,
      flightMs: this.flightMs,
      batMs: this.batMs,
      missed: false
    };

    this.flightTimer = setTimeout(() => {
      this.finishOnce(payload);
    }, 240);

    return {
      timingError: this.timingError,
      flightMs: this.flightMs,
      batMs: this.batMs
    };
  }

  stop() {
    this.completed = true;
    this.active = false;
    cancelAnimationFrame(this.countdownTimer);
    cancelAnimationFrame(this.raf);
    clearTimeout(this.flightTimer);
  }
};