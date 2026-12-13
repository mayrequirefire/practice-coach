/* Practical theory helpers: correct note spelling, clickable keyboard diagram, worksheet generators. */
(function () {
  const LET = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const NAT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const ACC = { '-2': 'bb', '-1': 'b', 0: '', 1: '#', 2: 'x' };
  const pcOf = n => (NAT[n[0]] + (n.slice(1).match(/#/g) || []).length - (n.slice(1).match(/b/g) || []).length + 12) % 12;
  const pretty = n => n.replace(/#/g, '♯').replace(/(?<=.)b/g, '♭').replace('x', '𝄪');

  // spell a note `semis` above root and `steps` letters above it
  function spell(root, semis, steps) {
    const L = LET[(LET.indexOf(root[0]) + steps) % 7];
    let d = ((pcOf(root) + semis) - NAT[L]) % 12; if (d > 6) d -= 12; if (d < -6) d += 12;
    return L + ACC[d];
  }
  const MAJOR = [[0, 0], [2, 1], [4, 2], [5, 3], [7, 4], [9, 5], [11, 6]];
  const scale = root => MAJOR.map(([s, st]) => spell(root, s, st));

  const CHORDS = {
    'major': { sym: '', iv: [[0, 0], [4, 2], [7, 4]], recipe: 'major 3rd + minor 3rd' },
    'minor': { sym: 'm', iv: [[0, 0], [3, 2], [7, 4]], recipe: 'minor 3rd + major 3rd' },
    'diminished': { sym: 'dim', iv: [[0, 0], [3, 2], [6, 4]], recipe: 'minor 3rd + minor 3rd' },
    'augmented': { sym: 'aug', iv: [[0, 0], [4, 2], [8, 4]], recipe: 'major 3rd + major 3rd' },
    'major 7': { sym: 'maj7', iv: [[0, 0], [4, 2], [7, 4], [11, 6]], recipe: 'major triad + major 7th' },
    'dominant 7': { sym: '7', iv: [[0, 0], [4, 2], [7, 4], [10, 6]], recipe: 'major triad + minor 7th' },
    'minor 7': { sym: 'm7', iv: [[0, 0], [3, 2], [7, 4], [10, 6]], recipe: 'minor triad + minor 7th' },
    'half-diminished': { sym: 'm7♭5', iv: [[0, 0], [3, 2], [6, 4], [10, 6]], recipe: 'diminished triad + minor 7th' },
    'diminished 7': { sym: 'dim7', iv: [[0, 0], [3, 2], [6, 4], [9, 6]], recipe: 'diminished triad + diminished 7th' }
  };
  const chord = (root, q) => CHORDS[q].iv.map(([s, st]) => spell(root, s, st));

  const IV = [['unison', 0, 0], ['minor 2nd', 1, 1], ['major 2nd', 2, 1], ['minor 3rd', 3, 2], ['major 3rd', 4, 2], ['perfect 4th', 5, 3], ['tritone (aug 4th)', 6, 3], ['perfect 5th', 7, 4], ['minor 6th', 8, 5], ['major 6th', 9, 5], ['minor 7th', 10, 6], ['major 7th', 11, 6], ['octave', 12, 7]];
  const DIA = { 1: ['I', 'major', 'maj7', 'major 7'], 2: ['ii', 'minor', 'm7', 'minor 7'], 3: ['iii', 'minor', 'm7', 'minor 7'], 4: ['IV', 'major', 'maj7', 'major 7'], 5: ['V', 'major', '7', 'dominant 7'], 6: ['vi', 'minor', 'm7', 'minor 7'], 7: ['vii°', 'diminished', 'm7♭5', 'half-diminished'] };
  const ROOTS = ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb'];

  /* midi for a spelled note placed at or above a reference midi */
  function toMidiNear(n, ref) { let m = ref - ((ref % 12) + 12) % 12 + pcOf(n); while (m < ref) m += 12; return m; }
  function stack(notes, start = 60) { let prev = start - 1; return notes.map(n => (prev = toMidiNear(n, prev + 1))); }

  /* Keyboard diagram. hi: {midi: label}. Keys are clickable (data-midi). */
  function keyboard({ from = 48, octaves = 2, hi = {}, steps = false } = {}) {
    const whites = [], blacks = [], WW = 28, WH = 110, BW = 18, BH = 68;
    let x = 0;
    for (let m = from; m < from + 12 * octaves + 1; m++) {
      const pc = m % 12, black = [1, 3, 6, 8, 10].includes(pc);
      if (!black) { whites.push({ m, x }); x += WW; } else blacks.push({ m, x: x - BW / 2 });
    }
    const W = x, H = WH + 26;
    const lab = (k, w, h, isB) => hi[k.m] !== undefined ? `<text x="${k.x + w / 2}" y="${h - 10}" font-size="12" font-weight="700" text-anchor="middle" fill="${isB ? '#fff' : '#fff'}">${hi[k.m]}</text>` : '';
    let s = whites.map(k => `<g data-midi="${k.m}" style="cursor:pointer"><rect x="${k.x}" y="0" width="${WW}" height="${WH}" rx="3" fill="${hi[k.m] !== undefined ? 'var(--acc)' : '#fff'}" stroke="#444"/>${lab(k, WW, WH)}${k.m % 12 === 0 ? `<text x="${k.x + WW / 2}" y="${WH + 18}" font-size="11" text-anchor="middle" fill="currentColor" opacity=".7">C${Math.floor(k.m / 12) - 1}</text>` : ''}</g>`).join('');
    s += blacks.map(k => `<g data-midi="${k.m}" style="cursor:pointer"><rect x="${k.x}" y="0" width="${BW}" height="${BH}" rx="2" fill="${hi[k.m] !== undefined ? 'var(--acc)' : '#1b1b1b'}" stroke="#111"/>${lab(k, BW, BH, true)}</g>`).join('');
    if (steps) { // half-step counts between consecutive highlighted keys
      const hs = Object.keys(hi).map(Number).sort((a, b) => a - b);
      const cx = m => { const w = whites.find(k => k.m === m); if (w) return w.x + WW / 2; const b = blacks.find(k => k.m === m); return b.x + BW / 2; };
      for (let i = 1; i < hs.length; i++) { const a = cx(hs[i - 1]), b = cx(hs[i]); s += `<path d="M${a} ${WH + 4} Q${(a + b) / 2} ${WH + 22} ${b} ${WH + 4}" fill="none" stroke="var(--acc2)" stroke-width="1.5"/><text x="${(a + b) / 2}" y="${WH + 24}" font-size="11" font-weight="700" text-anchor="middle" fill="var(--acc2)">${hs[i] - hs[i - 1]}</text>`; }
    }
    return `<svg class="kbd" viewBox="-1 -1 ${W + 2} ${H + 2}" style="width:100%;max-width:560px;height:auto;color:var(--ink)" role="img" aria-label="keyboard diagram">${s}</svg>`;
  }
  /* figure helper: notes as spelled names stacked upward from start; labels optional */
  function kbdFor(notes, labels, start = 60, steps = false) {
    const ms = stack(notes, start), hi = {};
    ms.forEach((m, i) => hi[m] = labels ? labels[i] : pretty(notes[i]));
    const lo = Math.min(...ms), from = Math.max(36, lo - (lo % 12) - (lo % 12 > 4 ? 0 : 0));
    const oct = Math.max(2, Math.ceil((Math.max(...ms) - from + 1) / 12));
    return { svg: keyboard({ from, octaves: oct, hi, steps }), midis: ms };
  }

  /* ---------- worksheets: return {q, opts, a} ---------- */
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  function mc(q, a, wrong) { const opts = shuffle([a, ...shuffle([...new Set(wrong.filter(w => w !== a))]).slice(0, 3)]); return { q, opts, a }; }
  const ALLN = ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];
  const WS = {
    halfsteps() {
      const n = pick(['C', 'D', 'E', 'F', 'G', 'A', 'B']), up = Math.random() < 0.5, k = pick([1, 2]);
      const ans = spell(n, up ? k : 12 - k, up ? k : 7 - k);
      const pcA = (pcOf(n) + (up ? k : -k) + 12) % 12;
      const alts = ALLN.filter(x => pcOf(x) === pcA).map(pretty);
      return mc(`What note is a ${k === 1 ? 'half' : 'whole'} step ${up ? 'above' : 'below'} ${n}?`, alts[0], ALLN.map(pretty).filter(x => !alts.includes(x)));
    },
    scale() {
      const r = pick(ROOTS), sc = scale(r), d = 1 + Math.floor(Math.random() * 6);
      return mc(`What is the ${ORD[d]} note of ${pretty(r)} major?`, pretty(sc[d]), ALLN.map(pretty));
    },
    intervalnum() {
      const a = pick(LET), steps = 1 + Math.floor(Math.random() * 6), b = LET[(LET.indexOf(a) + steps) % 7];
      return mc(`Counting letters, ${a} up to ${b} is a…`, ORD[steps].replace('1st', 'unison'), ORD.slice(1).concat(['octave']));
    },
    intervalq() {
      const iv = pick(IV.slice(1, 12));
      return Math.random() < 0.5 ? mc(`How many half steps in a ${iv[0]}?`, String(iv[1]), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'])
        : mc(`${iv[1]} half steps is a…`, iv[0], IV.slice(1, 12).map(x => x[0]));
    },
    triad() {
      const r = pick(ROOTS), q = pick(['major', 'minor', 'diminished', 'augmented']), ns = chord(r, q).map(pretty).join(' ');
      if (Math.random() < 0.5) return mc(`Which notes make ${pretty(r)}${CHORDS[q].sym}?`, ns, ['major', 'minor', 'diminished', 'augmented'].map(x => chord(r, x).map(pretty).join(' ')).concat([chord(pick(ROOTS), q).map(pretty).join(' ')]));
      return mc(`A ${q} triad is built from…`, CHORDS[q].recipe, ['major', 'minor', 'diminished', 'augmented'].map(x => CHORDS[x].recipe));
    },
    diatonic() {
      const r = pick(ROOTS), sc = scale(r), d = 1 + Math.floor(Math.random() * 7), t = DIA[d];
      const ans = pretty(sc[d - 1]) + (t[1] === 'minor' ? 'm' : t[1] === 'diminished' ? 'dim' : '');
      const wrong = [pretty(sc[d - 1]) + (t[1] === 'minor' ? '' : 'm'), pretty(sc[d % 7]) + (t[1] === 'minor' ? 'm' : ''), pretty(sc[(d + 5) % 7]), pretty(sc[d - 1]) + 'dim'];
      return mc(`In ${pretty(r)} major, what is the ${t[0]} chord?`, ans, wrong);
    },
    seventh() {
      const r = pick(ROOTS), q = pick(['major 7', 'dominant 7', 'minor 7', 'half-diminished', 'diminished 7']);
      if (Math.random() < 0.5) return mc(`Spell ${pretty(r)}${CHORDS[q].sym}.`, chord(r, q).map(pretty).join(' '), ['major 7', 'dominant 7', 'minor 7', 'half-diminished'].map(x => chord(r, x).map(pretty).join(' ')));
      return mc(`A ${q} chord is…`, CHORDS[q].recipe, Object.keys(CHORDS).slice(4).map(x => CHORDS[x].recipe));
    },
    seventhdia() {
      const r = pick(ROOTS), sc = scale(r), d = 1 + Math.floor(Math.random() * 7), t = DIA[d];
      return mc(`In ${pretty(r)} major, the ${t[0]} chord with its 7th is…`, pretty(sc[d - 1]) + t[2], ['maj7', '7', 'm7', 'm7♭5'].map(x => pretty(sc[d - 1]) + x));
    },
    minor() {
      const r = pick(ROOTS), sc = scale(r);
      return Math.random() < 0.5 ? mc(`The relative minor of ${pretty(r)} major is…`, pretty(sc[5]) + ' minor', [pretty(sc[1]), pretty(sc[2]), pretty(sc[3]), pretty(sc[4])].map(x => x + ' minor'))
        : mc(`Which mode is a major scale with a flat 7th?`, 'Mixolydian', ['Dorian', 'Lydian', 'Phrygian', 'Aeolian']);
    }
  };
  function worksheet(kind, n = 8) { const out = [], seen = new Set(); let guard = 0; while (out.length < n && guard++ < 200) { const q = WS[kind](); if (!seen.has(q.q + q.a)) { seen.add(q.q + q.a); out.push(q); } } return out; }

  window.Theory = { spell, scale, chord, CHORDS, IV, DIA, keyboard, kbdFor, stack, worksheet, pretty, pcOf };
})();
