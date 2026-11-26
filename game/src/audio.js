// Synthesised engine sound: no audio files, just WebAudio oscillators whose
// pitch and loudness follow throttle and speed. Starts on first input.
export function createEngineSound() {
  let ctx = null, osc = null, osc2 = null, gain = null, muted = false;
  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      osc = ctx.createOscillator(); osc.type = 'sawtooth';
      osc2 = ctx.createOscillator(); osc2.type = 'triangle';
      gain = ctx.createGain(); gain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 900;
      osc.connect(filter); osc2.connect(filter);
      filter.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc2.start();
      return true;
    } catch (err) { return false; }
  }
  return {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    update(throttle, speed, flying) {
      if (!ctx || muted) { if (gain) gain.gain.value = 0; return; }
      const t = ctx.currentTime;
      const freq = 55 + throttle * 75 + speed * 0.35;
      osc.frequency.setTargetAtTime(freq, t, 0.08);
      osc2.frequency.setTargetAtTime(freq * 1.5, t, 0.08);
      gain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.06 : 0.02 + throttle * 0.03, t, 0.1);
    },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
  };
}
