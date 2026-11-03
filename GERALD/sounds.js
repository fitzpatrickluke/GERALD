// Cute sound effects, synthesized with Web Audio (no audio files needed).
// To use your own recordings later, replace the bodies of ding()/chirp()/etc. with sample playback.
var WritingBuddySound = (() => {
  let ctx = null;
  let master = null;
  const cfg = { enabled: true, volume: 0.4, gerald: true };

  function ensure() {
    if (!cfg.enabled) return null;
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        master.connect(ctx.destination);
      } catch (e) { return null; }
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    master.gain.value = cfg.volume;
    return ctx;
  }

  function tone({ freq, to, start = 0, dur = 0.15, type = "sine", vol = 0.5, vibrato = 0 }) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + start;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    if (vibrato) {
      const lfo = c.createOscillator();
      const lg = c.createGain();
      lfo.frequency.value = 22;
      lg.gain.value = vibrato;
      lfo.connect(lg);
      lg.connect(o.frequency);
      lfo.start(t0);
      lfo.stop(t0 + dur + 0.05);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  const sounds = {
    // A happy little two-note squeak, slightly different pitch each time so it never gets repetitive.
    chirp(offset = 0) {
      const base = 650 + Math.random() * 250;
      tone({ freq: base, to: base * 1.6, start: offset, dur: 0.09, type: "triangle", vol: 0.4 });
      tone({ freq: base * 1.3, to: base * 2, start: offset + 0.1, dur: 0.08, type: "triangle", vol: 0.35 });
    },
    // Bell-like "ding" for when a job is done.
    ding(offset = 0) {
      tone({ freq: 1318.5, start: offset, dur: 0.5, vol: 0.5 });
      tone({ freq: 1760, start: offset + 0.12, dur: 0.7, vol: 0.45 });
      tone({ freq: 2637, start: offset + 0.12, dur: 0.4, vol: 0.1 });
    },
    // Soft "hmm" while thinking.
    think() {
      tone({ freq: 330, to: 440, dur: 0.12, vol: 0.3 });
      tone({ freq: 440, to: 380, start: 0.13, dur: 0.12, vol: 0.25 });
    },
    // Sad little slide down.
    sad() {
      tone({ freq: 520, to: 260, dur: 0.45, vol: 0.35, vibrato: 6 });
    },
    // "Ooh, I noticed something!" for auto-suggest.
    perk() {
      tone({ freq: 880, dur: 0.07, type: "square", vol: 0.12 });
      tone({ freq: 1175, start: 0.08, dur: 0.1, type: "square", vol: 0.12 });
    }
  };


  // ---- "Speaking" babble: little voice-like syllables, like a cute character talking ----
  // Pentatonic notes keep the babble sounding musical and happy instead of random.
  const BABBLE_SCALE = [392, 440, 494, 587, 659, 784, 880, 988];
  let babbling = false;
  let babbleTimer = null;
  let babbleLimit = null;

  // One syllable: a soft body tone plus a quiet octave-up "formant", with a tiny pitch bend.
  function syllable(freq, start, dur, vol = 0.2) {
    const bend = freq * (0.9 + Math.random() * 0.24);
    tone({ freq, to: bend, start, dur, type: "triangle", vol });
    tone({ freq: freq * 2, to: bend * 2, start, dur: dur * 0.8, type: "sine", vol: vol * 0.3 });
  }

  // Plays one short phrase (3-6 syllables) and returns how long it lasts in seconds.
  function phrase({ high = false, startAt = 0 } = {}) {
    const n = 3 + Math.floor(Math.random() * 4);
    let idx = 1 + Math.floor(Math.random() * (BABBLE_SCALE.length - 2));
    let t = startAt;
    for (let i = 0; i < n; i++) {
      idx = Math.max(0, Math.min(BABBLE_SCALE.length - 1, idx + Math.floor(Math.random() * 5) - 2));
      const f = BABBLE_SCALE[idx] * (high ? 1.25 : 1) * (Math.random() < 0.12 ? 2 : 1);
      const dur = 0.055 + Math.random() * 0.05;
      syllable(f, t, dur, high ? 0.24 : 0.2);
      t += dur + 0.025 + Math.random() * 0.05;
    }
    return t - startAt;
  }

  function stopBabble() {
    babbling = false;
    clearTimeout(babbleTimer);
    clearTimeout(babbleLimit);
  }

  // Chatters in phrases with little pauses until stopBabble() (or 45s, as a safety net).
  function startBabble() {
    if (babbling || !cfg.enabled) return;
    babbling = true;
    const next = () => {
      if (!babbling) return;
      const len = phrase();
      babbleTimer = setTimeout(next, (len + 0.18 + Math.random() * 0.55) * 1000);
    };
    next();
    babbleLimit = setTimeout(stopBabble, 45000);
  }

  return {
    configure(next) { Object.assign(cfg, next); if (!cfg.gerald || !cfg.enabled) stopBabble(); },
    play(name) { try { sounds[name]?.(); } catch (e) {} },
    // Which sound goes with which mascot state.
    playForState(state) {
      if (state !== "thinking") stopBabble(); // any change of mood ends the chatter
      if (!cfg.gerald) {
        // Gerald is switched off: stay quiet except for a single ding when a job finishes.
        if (state === "happy") sounds.ding();
        return;
      }
      if (state === "thinking") startBabble(); // talks while he works on your text
      else if (state === "happy") {
        // excited little burst, then one ding to say "done!"
        const len = phrase({ high: true });
        sounds.ding(len + 0.08);
      }
      else if (state === "sad") sounds.sad();
      else if (state === "suggest") sounds.perk();
    },
    startBabble,
    stopBabble
  };
})();
