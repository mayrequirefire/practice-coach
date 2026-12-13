/* Pure signal-processing helpers. No browser APIs, so they can be tested in Node. */
(function (root) {
  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  function freqToMidi(f, a4 = 440) { return 69 + 12 * Math.log2(f / a4); }
  function midiToFreq(m, a4 = 440) { return a4 * Math.pow(2, (m - 69) / 12); }
  function midiName(m) { const r = Math.round(m); return NOTE_NAMES[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1); }
  function pcName(pc) { return NOTE_NAMES[((pc % 12) + 12) % 12]; }
  function noteToMidi(name) {
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
    if (!m) return null;
    let pc = NOTE_NAMES.indexOf(m[1]);
    if (m[2] === '#') pc += 1; else if (m[2] === 'b') pc -= 1;
    return (parseInt(m[3], 10) + 1) * 12 + pc;
  }

  function rms(buf) { let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); }

  /* McLeod Pitch Method (normalised square difference function).
     Returns {freq, clarity} or null. minF/maxF bound the search to keep it fast. */
  function detectPitch(buf, sampleRate, minF = 60, maxF = 1400) {
    const n = buf.length;
    if (rms(buf) < 0.008) return null;
    const maxLag = Math.min(n - 1, Math.floor(sampleRate / minF));
    const minLag = Math.max(2, Math.floor(sampleRate / maxF));
    const nsdf = new Float32Array(maxLag + 1);
    for (let tau = minLag; tau <= maxLag; tau++) {
      let acf = 0, m = 0;
      for (let i = 0, len = n - tau; i < len; i++) {
        const a = buf[i], b = buf[i + tau];
        acf += a * b; m += a * a + b * b;
      }
      nsdf[tau] = m > 0 ? (2 * acf) / m : 0;
    }
    // pick key maxima between positive zero crossings
    const peaks = [];
    let tau = minLag;
    while (tau < maxLag && nsdf[tau] > 0) tau++; // skip initial positive lobe
    while (tau < maxLag) {
      while (tau < maxLag && nsdf[tau] <= 0) tau++;
      let best = tau;
      while (tau < maxLag && nsdf[tau] > 0) { if (nsdf[tau] > nsdf[best]) best = tau; tau++; }
      if (best < maxLag && nsdf[best] > 0) peaks.push(best);
    }
    if (!peaks.length) return null;
    let max = 0; for (const p of peaks) if (nsdf[p] > max) max = nsdf[p];
    const threshold = 0.9 * max;
    const chosen = peaks.find(p => nsdf[p] >= threshold);
    // parabolic interpolation
    const x0 = nsdf[chosen - 1] || 0, x1 = nsdf[chosen], x2 = nsdf[chosen + 1] || 0;
    const denom = x0 - 2 * x1 + x2;
    const shift = denom !== 0 ? 0.5 * (x0 - x2) / denom : 0;
    const period = chosen + shift;
    const clarity = x1;
    if (clarity < 0.6) return null;
    return { freq: sampleRate / period, clarity };
  }

  /* Chroma vector from magnitude spectrum in dB (AnalyserNode.getFloatFrequencyData). */
  function chromaFromSpectrum(db, sampleRate, fftSize, lo = 65, hi = 2100) {
    const chroma = new Float32Array(12);
    const binHz = sampleRate / fftSize;
    const start = Math.max(1, Math.floor(lo / binHz)), end = Math.min(db.length - 1, Math.ceil(hi / binHz));
    let maxDb = -Infinity;
    for (let i = start; i <= end; i++) if (db[i] > maxDb) maxDb = db[i];
    const floor = maxDb - 40;
    for (let i = start + 1; i < end; i++) {
      const v = db[i];
      if (v < floor || v < db[i - 1] || v < db[i + 1]) continue; // spectral peaks only
      const mag = Math.pow(10, (v - floor) / 20) - 1;
      const f = i * binHz;
      const midi = freqToMidi(f);
      const pc = ((Math.round(midi) % 12) + 12) % 12;
      // weight low notes slightly more: they carry the root
      chroma[pc] += mag * (f < 500 ? 1.3 : 1);
    }
    let s = 0; for (let i = 0; i < 12; i++) s += chroma[i] * chroma[i];
    s = Math.sqrt(s) || 1;
    for (let i = 0; i < 12; i++) chroma[i] /= s;
    return chroma;
  }

  const CHORD_TYPES = [
    { q: '', name: 'major', iv: [0, 4, 7] },
    { q: 'm', name: 'minor', iv: [0, 3, 7] },
    { q: '7', name: 'dominant 7', iv: [0, 4, 7, 10] },
    { q: 'maj7', name: 'major 7', iv: [0, 4, 7, 11] },
    { q: 'm7', name: 'minor 7', iv: [0, 3, 7, 10] },
    { q: 'dim', name: 'diminished', iv: [0, 3, 6] },
    { q: 'sus2', name: 'sus2', iv: [0, 2, 7] },
    { q: 'sus4', name: 'sus4', iv: [0, 5, 7] },
    { q: '5', name: 'power chord', iv: [0, 7] }
  ];

  function matchChord(chroma) {
    let best = null;
    for (let root = 0; root < 12; root++) {
      for (const t of CHORD_TYPES) {
        const tpl = new Float32Array(12);
        t.iv.forEach((iv, k) => { tpl[(root + iv) % 12] = k === 0 ? 1.2 : 1; });
        let dot = 0, n = 0;
        for (let i = 0; i < 12; i++) { dot += tpl[i] * chroma[i]; n += tpl[i] * tpl[i]; }
        let score = dot / Math.sqrt(n);
        if (t.iv.length === 2) score -= 0.06; // don't call everything a power chord
        if (t.iv.length === 4) score -= 0.02;
        if (!best || score > best.score) best = { root, type: t, score, symbol: pcName(root) + t.q };
      }
    }
    return best;
  }

  /* Score a set of onset times against expected beat times. Returns per-hit errors in ms. */
  function scoreRhythm(onsets, beats, windowMs = 180) {
    const errs = [];
    const used = new Set();
    for (const b of beats) {
      let best = -1, bestD = Infinity;
      onsets.forEach((o, i) => { const d = Math.abs(o - b); if (!used.has(i) && d < bestD) { bestD = d; best = i; } });
      if (best >= 0 && bestD * 1000 <= windowMs) { used.add(best); errs.push((onsets[best] - b) * 1000); }
      else errs.push(null);
    }
    const hits = errs.filter(e => e !== null);
    const mean = hits.length ? hits.reduce((a, b) => a + b, 0) / hits.length : 0;
    const absMean = hits.length ? hits.reduce((a, b) => a + Math.abs(b), 0) / hits.length : 0;
    const extra = onsets.length - used.size;
    // 100 when every beat is hit within ~10ms, falling to 0 at the window edge
    const per = errs.map(e => e === null ? 0 : Math.max(0, 1 - Math.max(0, Math.abs(e) - 10) / (windowMs - 10)));
    const score = Math.round(100 * per.reduce((a, b) => a + b, 0) / Math.max(1, beats.length) - extra * 2);
    return { errs, mean, absMean, missed: errs.length - hits.length, extra, score: Math.max(0, Math.min(100, score)) };
  }

  const api = { NOTE_NAMES, CHORD_TYPES, freqToMidi, midiToFreq, midiName, pcName, noteToMidi, rms, detectPitch, chromaFromSpectrum, matchChord, scoreRhythm };
  if (typeof module !== 'undefined') module.exports = api; else root.DSP = api;
})(typeof window !== 'undefined' ? window : globalThis);
