/* Browser audio: microphone analysis, metronome, simple synth. */
(function () {
  const A = {
    ctx: null, analyser: null, stream: null, timeBuf: null, freqBuf: null,
    micOn: false, listeners: new Set(), raf: 0, a4: 440,
    lastPitch: null, onsetListeners: new Set(), prevEnergy: 0, lastOnset: 0, noiseFloor: 0.01,
    latency: 0, // seconds, from calibration
    busyUntil: 0 // ignore pitch while the app itself is playing notes
  };

  function ctx() {
    if (!A.ctx) A.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    if (A.ctx.state === 'suspended') A.ctx.resume();
    return A.ctx;
  }
  A.getCtx = ctx;

  A.startMic = async function () {
    if (A.micOn) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nomic');
    const c = ctx();
    A.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
    const src = c.createMediaStreamSource(A.stream);
    A.analyser = c.createAnalyser();
    A.analyser.fftSize = 16384; // fine frequency bins for chords
    A.analyser.smoothingTimeConstant = 0.6;
    src.connect(A.analyser);
    // Onsets are found below ~900 Hz so the metronome click (pitched high) doesn't count as your hit.
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.7;
    A.onsetAn = c.createAnalyser(); A.onsetAn.fftSize = 2048;
    src.connect(lp); lp.connect(A.onsetAn);
    A.onsetBuf = new Float32Array(512);
    A.timeBuf = new Float32Array(A.analyser.fftSize);
    A.freqBuf = new Float32Array(A.analyser.frequencyBinCount);
    A.micOn = true;
    loop();
    return true;
  };

  A.stopMic = function () {
    if (A.stream) A.stream.getTracks().forEach(t => t.stop());
    A.micOn = false; A.stream = null; cancelAnimationFrame(A.raf);
  };

  let frame = 0;
  function loop() {
    if (!A.micOn) return;
    A.raf = requestAnimationFrame(loop);
    const an = A.analyser, sr = A.ctx.sampleRate;
    an.getFloatTimeDomainData(A.timeBuf);
    // newest ~2048 samples for pitch and onsets
    const win = A.timeBuf.subarray(A.timeBuf.length - 2048);
    A.onsetAn.getFloatTimeDomainData(A.onsetBuf);
    const energy = DSP.rms(A.onsetBuf);
    const now = A.ctx.currentTime;
    // slowly track the room's noise floor (only from quiet frames)
    if (energy < A.noiseFloor * 3) A.noiseFloor = A.noiseFloor * 0.98 + energy * 0.02;
    A.noiseFloor = Math.max(0.0015, Math.min(0.05, A.noiseFloor));
    if (energy > Math.max(0.008, A.noiseFloor * 5) && energy > A.prevEnergy * 1.8 && now - A.lastOnset > 0.09) {
      A.lastOnset = now;
      const t = now - 512 / sr / 2 - A.latency;
      A.onsetListeners.forEach(fn => fn(t, energy));
    }
    A.prevEnergy = A.prevEnergy * 0.5 + energy * 0.5;
    frame++;
    if (A.listeners.size === 0) return;
    if (now < A.busyUntil) { A.listeners.forEach(fn => fn({ pitch: null, energy, chroma: null, chord: null, t: now, busy: true })); return; }
    const p = DSP.detectPitch(win, sr);
    let chroma = null, chord = null;
    if (frame % 3 === 0) {
      an.getFloatFrequencyData(A.freqBuf);
      if (energy > 0.01) { chroma = DSP.chromaFromSpectrum(A.freqBuf, sr, an.fftSize); chord = DSP.matchChord(chroma); }
    }
    let info = null;
    if (p) {
      const midi = DSP.freqToMidi(p.freq, A.a4);
      const near = Math.round(midi);
      info = { freq: p.freq, clarity: p.clarity, midi, near, cents: (midi - near) * 100, name: DSP.midiName(near) };
    }
    A.lastPitch = info;
    A.listeners.forEach(fn => fn({ pitch: info, energy, chroma, chord, t: now }));
  }

  A.on = fn => { A.listeners.add(fn); return () => A.listeners.delete(fn); };
  A.onOnset = fn => { A.onsetListeners.add(fn); return () => A.onsetListeners.delete(fn); };

  /* ---------- Synth ---------- */
  A.tone = function (midi, when = 0, dur = 0.9, type = 'triangle', gain = 0.22) {
    const c = ctx(); const t = c.currentTime + when;
    const o = c.createOscillator(), g = c.createGain(), o2 = c.createOscillator(), g2 = c.createGain();
    o.type = type; o.frequency.value = DSP.midiToFreq(midi, A.a4);
    o2.type = 'sine'; o2.frequency.value = DSP.midiToFreq(midi + 12, A.a4);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(gain * 0.4, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g2.gain.value = 0.25;
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(c.destination);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
    A.busyUntil = Math.max(A.busyUntil, t + dur + 0.15);
  };
  A.chord = (midis, when = 0, dur = 1.4) => midis.forEach(m => A.tone(m, when, dur, 'triangle', 0.14));
  A.arp = (midis, gap = 0.5, dur = 0.8) => midis.forEach((m, i) => A.tone(m, i * gap, dur));

  function click(t, accent) {
    const c = ctx();
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = accent ? 3520 : 2637;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.3, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.06);
  }

  /* ---------- Metronome (look-ahead scheduler) ---------- */
  const M = A.metro = { bpm: 80, beatsPerBar: 4, sub: 1, running: false, next: 0, beat: 0, timer: 0, onBeat: null, beats: [], startAt: 0 };
  M.start = function (opts = {}) {
    const c = ctx();
    M.silent = null;
    Object.assign(M, opts);
    M.running = true; M.beat = 0; M.beats = [];
    M.next = c.currentTime + 0.15; M.startAt = M.next;
    clearInterval(M.timer);
    M.timer = setInterval(sched, 25);
    sched();
  };
  M.stop = function () { M.running = false; clearInterval(M.timer); };
  function sched() {
    const c = ctx();
    const step = 60 / M.bpm / M.sub;
    while (M.next < c.currentTime + 0.12) {
      const isBeat = M.beat % M.sub === 0;
      const beatNo = Math.floor(M.beat / M.sub);
      if (M.silent && M.silent(beatNo)) { /* silent bar for internal-clock training */ }
      else if (isBeat) click(M.next, beatNo % M.beatsPerBar === 0);
      else click(M.next, false);
      if (isBeat) {
        M.beats.push(M.next);
        const at = M.next, n = beatNo;
        const delay = Math.max(0, (at - c.currentTime) * 1000);
        setTimeout(() => M.onBeat && M.onBeat(n, at), delay);
      }
      M.next += step; M.beat++;
    }
  }

  window.AudioEngine = A;
})();
