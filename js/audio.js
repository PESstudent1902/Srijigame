// Retro Chiptune Web Audio Synthesizer (zero external assets required)
window.GameAudio = (() => {
  let ctx = null;
  let muted = false;
  let bgmTimer = null;
  let currentTheme = null;
  let stepIndex = 0;

  function ensureCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration, type = 'square', volume = 0.08, slideTo = null, delay = 0) {
    if (muted) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  const sfx = {
    jump() {
      playTone(280, 0.14, 'square', 0.07, 580);
    },
    coin() {
      playTone(988, 0.07, 'square', 0.07);
      playTone(1319, 0.14, 'square', 0.07, null, 0.06);
    },
    gem() {
      playTone(784, 0.07, 'triangle', 0.09);
      playTone(1046, 0.07, 'triangle', 0.09, null, 0.06);
      playTone(1568, 0.18, 'triangle', 0.09, null, 0.12);
    },
    key() {
      playTone(587, 0.08, 'square', 0.08);
      playTone(880, 0.08, 'square', 0.08, null, 0.08);
      playTone(1175, 0.18, 'square', 0.08, null, 0.16);
    },
    door() {
      playTone(330, 0.1, 'triangle', 0.09);
      playTone(440, 0.1, 'triangle', 0.09, null, 0.08);
      playTone(660, 0.2, 'triangle', 0.09, null, 0.16);
    },
    spring() {
      playTone(240, 0.22, 'triangle', 0.1, 780);
    },
    bump() {
      playTone(360, 0.08, 'square', 0.07, 520);
      playTone(660, 0.12, 'square', 0.07, null, 0.06);
    },
    stomp() {
      playTone(220, 0.12, 'sawtooth', 0.09, 90);
      playTone(440, 0.08, 'square', 0.06, 620, 0.04);
    },
    hurt() {
      playTone(200, 0.22, 'sawtooth', 0.11, 70);
    },
    checkpoint() {
      playTone(523, 0.09, 'triangle', 0.08);
      playTone(659, 0.09, 'triangle', 0.08, null, 0.08);
      playTone(784, 0.18, 'triangle', 0.08, null, 0.16);
    },
    spell() {
      playTone(540, 0.18, 'sawtooth', 0.06, 180);
    },
    bossHit() {
      playTone(160, 0.22, 'square', 0.11, 60);
      playTone(320, 0.14, 'sawtooth', 0.09, 120, 0.05);
    },
    win() {
      const notes = [523, 659, 784, 1046, 784, 1046];
      notes.forEach((n, i) => playTone(n, 0.15, 'square', 0.07, null, i * 0.1));
    }
  };

  // World BGM patterns (MIDI-like note frequencies)
  const themes = {
    meadow: {
      tempoMs: 200,
      lead: [523, 659, 784, 659, 880, 784, 659, 587, 523, 587, 659, 784, 659, 587, 523, 0],
      bass: [262, 0, 196, 0, 220, 0, 196, 0, 262, 0, 196, 0, 175, 196, 262, 0]
    },
    canyon: {
      tempoMs: 185,
      lead: [440, 523, 587, 659, 587, 523, 440, 392, 440, 523, 659, 784, 659, 587, 523, 0],
      bass: [220, 0, 220, 165, 196, 0, 196, 147, 220, 0, 220, 165, 196, 220, 262, 0]
    },
    frost: {
      tempoMs: 210,
      lead: [659, 784, 988, 784, 880, 659, 587, 659, 784, 880, 988, 1175, 988, 880, 784, 0],
      bass: [330, 0, 247, 0, 294, 0, 220, 0, 330, 0, 247, 0, 294, 247, 220, 0]
    },
    citadel: {
      tempoMs: 165,
      lead: [330, 392, 440, 494, 440, 392, 349, 330, 330, 440, 494, 587, 523, 494, 440, 392],
      bass: [165, 165, 0, 165, 147, 147, 0, 147, 131, 131, 0, 131, 147, 165, 196, 165]
    },
    boss: {
      tempoMs: 140,
      lead: [440, 0, 523, 494, 440, 392, 440, 0, 587, 0, 659, 587, 523, 494, 440, 392],
      bass: [110, 220, 110, 220, 98, 196, 98, 196, 110, 220, 110, 220, 131, 147, 165, 196]
    }
  };

  function startBgm(themeName) {
    if (currentTheme === themeName && bgmTimer) return;
    stopBgm();
    currentTheme = themeName;
    const t = themes[themeName];
    if (!t) return;
    stepIndex = 0;
    bgmTimer = setInterval(() => {
      if (muted) return;
      const i = stepIndex % t.lead.length;
      if (t.lead[i]) playTone(t.lead[i], t.tempoMs / 1000 * 0.8, 'square', 0.025);
      if (t.bass[i]) playTone(t.bass[i], t.tempoMs / 1000 * 0.9, 'triangle', 0.035);
      stepIndex++;
    }, t.tempoMs);
  }

  function stopBgm() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
    currentTheme = null;
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  function isMuted() {
    return muted;
  }

  return { sfx, startBgm, stopBgm, toggleMute, isMuted, ensureCtx };
})();
