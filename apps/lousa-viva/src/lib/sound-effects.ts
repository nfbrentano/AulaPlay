let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  if (!sharedAudioContext) {
    sharedAudioContext = new Ctor();
  }
  if (sharedAudioContext.state === "suspended") {
    void sharedAudioContext.resume().catch(() => undefined);
  }
  return sharedAudioContext;
}

function playTone(
  frequency: number,
  durationSec: number,
  type: OscillatorType = "sine",
  gainPeak: number = 0.08,
  delaySec: number = 0,
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const startTime = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(gainPeak, startTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.02);
}

export function playSelectSound(muted: boolean): void {
  if (muted) return;
  playTone(520, 0.08, "triangle", 0.07);
}

export function playTeamErrorSound(muted: boolean): void {
  if (muted) return;
  playTone(260, 0.14, "sawtooth", 0.05, 0);
  playTone(200, 0.18, "sawtooth", 0.05, 0.08);
}

export function playWildcardSound(muted: boolean): void {
  if (muted) return;
  playTone(587.33, 0.09, "sine", 0.08, 0);
  playTone(880, 0.14, "sine", 0.08, 0.07);
}

export function playRevealSound(muted: boolean, hadCorrect: boolean): void {
  if (muted) return;
  if (hadCorrect) {
    playTone(523.25, 0.12, "triangle", 0.09, 0);
    playTone(659.25, 0.12, "triangle", 0.09, 0.09);
    playTone(783.99, 0.2, "triangle", 0.09, 0.18);
  } else {
    playTone(392, 0.14, "sine", 0.07, 0);
    playTone(329.63, 0.2, "sine", 0.07, 0.11);
  }
}

export function playFinishSound(muted: boolean): void {
  if (muted) return;
  playTone(523.25, 0.11, "triangle", 0.09, 0);
  playTone(659.25, 0.11, "triangle", 0.09, 0.1);
  playTone(783.99, 0.11, "triangle", 0.09, 0.2);
  playTone(1046.5, 0.28, "triangle", 0.1, 0.3);
}

export function playGameshowTickSound(muted: boolean, urgent: boolean): void {
  if (muted) return;
  playTone(urgent ? 987.77 : 783.99, 0.05, "sine", urgent ? 0.045 : 0.025);
}

export function playGameshowBonusFanfare(muted: boolean): void {
  if (muted) return;
  playTone(440, 0.09, "triangle", 0.07, 0);
  playTone(554.37, 0.09, "triangle", 0.07, 0.08);
  playTone(659.25, 0.1, "triangle", 0.08, 0.16);
  playTone(880, 0.2, "triangle", 0.09, 0.24);
}

export function playGameshowBonusRevealSound(
  muted: boolean,
  positive: boolean,
): void {
  if (muted) return;
  if (positive) {
    playTone(587.33, 0.1, "triangle", 0.08, 0);
    playTone(739.99, 0.1, "triangle", 0.08, 0.08);
    playTone(880, 0.18, "triangle", 0.09, 0.16);
    playTone(1174.66, 0.24, "sine", 0.08, 0.24);
  } else {
    playTone(349.23, 0.13, "sine", 0.06, 0);
    playTone(293.66, 0.2, "sine", 0.06, 0.11);
  }
}

export function playWheelSpinSound(muted: boolean): void {
  if (muted) return;
  const offsets = [0, 0.09, 0.2, 0.34, 0.51, 0.72, 0.98, 1.3, 1.68];
  offsets.forEach((delay, idx) => {
    playTone(640 + (idx % 2) * 140, 0.04, "triangle", 0.045, delay);
  });
}
