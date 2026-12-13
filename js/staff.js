/* Draws music notation as SVG strings: staff, clefs, key signatures, notes, drum notation and guitar tab. */
(function () {
  const LET = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const G = 12; // space between staff lines
  // diatonic step of each clef's bottom line: treble E4, bass G2
  const BASE = { treble: 4 * 7 + 2, bass: 2 * 7 + 4, perc: 4 * 7 + 2 };
  const KEY_SHARPS = { treble: ['F5', 'C5', 'G5', 'D5', 'A4', 'E5', 'B4'], bass: ['F3', 'C3', 'G3', 'D3', 'A2', 'E3', 'B2'] };
  const KEY_FLATS = { treble: ['B4', 'E5', 'A4', 'D5', 'G4', 'C5', 'F4'], bass: ['B2', 'E3', 'A2', 'D3', 'G2', 'C3', 'F2'] };
  const KEY_NAMES = { 0: ['C major', 'A minor'], 1: ['G major', 'E minor'], 2: ['D major', 'B minor'], 3: ['A major', 'F# minor'], 4: ['E major', 'C# minor'], 5: ['B major', 'G# minor'], 6: ['F# major', 'D# minor'], 7: ['C# major', 'A# minor'], '-1': ['F major', 'D minor'], '-2': ['Bb major', 'G minor'], '-3': ['Eb major', 'C minor'], '-4': ['Ab major', 'F minor'], '-5': ['Db major', 'Bb minor'], '-6': ['Gb major', 'Eb minor'], '-7': ['Cb major', 'Ab minor'] };

  function parse(n) { // 'F#4' -> {l:'F', acc:'#', oct:4, step}
    const m = /^([A-G])(#|b|n)?(-?\d)$/.exec(n); if (!m) return null;
    const oct = +m[3], l = m[1];
    return { l, acc: m[2] || '', oct, step: oct * 7 + LET.indexOf(l) };
  }
  // sounding MIDI of a written note, applying the key signature when no accidental is written
  function toMidi(n, keySig = 0) {
    const p = parse(n); if (!p) return null;
    const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    let acc = p.acc === '#' ? 1 : p.acc === 'b' ? -1 : 0;
    if (!p.acc) {
      if (keySig > 0 && 'FCGDAEB'.slice(0, keySig).includes(p.l)) acc = 1;
      if (keySig < 0 && 'BEADGCF'.slice(0, -keySig).includes(p.l)) acc = -1;
    }
    return (p.oct + 1) * 12 + PC[p.l] + acc;
  }
  function y0(top) { return top + 4 * G; } // bottom line y
  function stepY(step, clef, top) { return y0(top) - (step - BASE[clef]) * G / 2; }

  function lines(x1, x2, top, n = 5) { let s = ''; for (let i = 0; i < n; i++) s += `<line x1="${x1}" x2="${x2}" y1="${top + i * G}" y2="${top + i * G}" stroke="currentColor" stroke-width="1.2"/>`; return s; }
  function clefGlyph(clef, x, top) {
    if (clef === 'treble') return `<text x="${x}" y="${top + 3 * G + 1}" font-size="${G * 6.2}" font-family="'Noto Music',serif" fill="currentColor">𝄞</text>`;
    if (clef === 'bass') return `<text x="${x}" y="${top + 1 * G + 1}" font-size="${G * 4}" font-family="'Noto Music',serif" fill="currentColor" dominant-baseline="hanging">𝄢</text>`;
    return `<rect x="${x + 8}" y="${top + G}" width="5" height="${2 * G}" fill="currentColor"/><rect x="${x + 17}" y="${top + G}" width="5" height="${2 * G}" fill="currentColor"/>`;
  }
  function acc(sym, x, y) {
    const ch = sym === '#' ? '♯' : sym === 'b' ? '♭' : '♮';
    return `<text x="${x}" y="${y}" font-size="${G * 2.6}" text-anchor="middle" dominant-baseline="central" font-family="'Noto Music','Segoe UI Symbol',serif" fill="currentColor">${ch}</text>`;
  }
  function keySig(clef, k, x, top) {
    if (!k || clef === 'perc') return { s: '', w: 0 };
    const list = (k > 0 ? KEY_SHARPS : KEY_FLATS)[clef].slice(0, Math.abs(k));
    return { s: list.map((n, i) => acc(k > 0 ? '#' : 'b', x + 8 + i * 13, stepY(parse(n).step, clef, top) - (k < 0 ? 4 : 0))).join(''), w: list.length * 13 + 12 };
  }
  function head(x, y, opts = {}) {
    if (opts.x) return `<path d="M${x - 6} ${y - 6}L${x + 6} ${y + 6}M${x + 6} ${y - 6}L${x - 6} ${y + 6}" stroke="currentColor" stroke-width="2.2"/>`;
    const fill = opts.open ? 'none' : (opts.color || 'currentColor');
    return `<ellipse cx="${x}" cy="${y}" rx="${G * 0.62}" ry="${G * 0.44}" transform="rotate(-20 ${x} ${y})" fill="${fill}" stroke="${opts.color || 'currentColor'}" stroke-width="${opts.open ? 2 : 1}"/>`;
  }
  function ledger(x, step, clef, top) {
    const b = BASE[clef]; let s = '';
    for (let st = b - 2; st >= step; st -= 2) s += `<line x1="${x - 11}" x2="${x + 11}" y1="${stepY(st, clef, top)}" y2="${stepY(st, clef, top)}" stroke="currentColor" stroke-width="1.2"/>`;
    for (let st = b + 10; st <= step; st += 2) s += `<line x1="${x - 11}" x2="${x + 11}" y1="${stepY(st, clef, top)}" y2="${stepY(st, clef, top)}" stroke="currentColor" stroke-width="1.2"/>`;
    return s;
  }

  /* notes: array of 'C4' strings (or {n, label, color, x:true, open:true, stem:false}) */
  function staff({ clef = 'treble', notes = [], key = 0, width = 0, labels = false, time = '', stems = true, highlight = -1, spacing: sp = 0 } = {}) {
    const top = 40, left = 6;
    const ks = keySig(clef, key, left + 54, top);
    const startX = left + 58 + ks.w + (time ? 26 : 0);
    const spacing = sp || (notes.length > 8 ? 34 : 46);
    const W = width || Math.max(220, startX + notes.length * spacing + 24);
    let s = lines(left, W - 4, top) + clefGlyph(clef, left + 2, top) + ks.s;
    if (time) s += `<text x="${left + 54 + ks.w}" y="${top + G * 2 - 1}" font-size="${G * 2.1}" font-weight="800" text-anchor="middle" fill="currentColor">${time.split('/')[0]}</text><text x="${left + 54 + ks.w}" y="${top + G * 4 - 1}" font-size="${G * 2.1}" font-weight="800" text-anchor="middle" fill="currentColor">${time.split('/')[1]}</text>`;
    notes.forEach((nn, i) => {
      const o = typeof nn === 'string' ? { n: nn } : nn;
      const p = parse(o.n); if (!p) return;
      const x = startX + i * spacing + spacing / 2, y = stepY(p.step, clef, top);
      const color = i === highlight ? 'var(--acc)' : o.color;
      s += ledger(x, p.step, clef, top);
      if (p.acc) s += acc(p.acc, x - 18, y);
      s += head(x, y, { x: o.x, open: o.open, color });
      if (stems && o.stem !== false) {
        const up = p.step < BASE[clef] + 4;
        s += up ? `<line x1="${x + 7}" x2="${x + 7}" y1="${y - 2}" y2="${y - 3.4 * G}" stroke="${color || 'currentColor'}" stroke-width="1.6"/>` : `<line x1="${x - 7}" x2="${x - 7}" y1="${y + 2}" y2="${y + 3.4 * G}" stroke="${color || 'currentColor'}" stroke-width="1.6"/>`;
      }
      if (labels || o.label) s += `<text x="${x}" y="${top + 4 * G + 44}" font-size="13" text-anchor="middle" fill="currentColor" opacity=".8">${o.label || p.l + p.acc.replace('b', '♭').replace('#', '♯')}</text>`;
    });
    const H = top + 4 * G + (labels || notes.some(n => n.label) ? 56 : 40);
    return `<svg class="staff" viewBox="0 0 ${W} ${H}" width="${W}" style="max-width:100%;height:auto;color:var(--ink)" role="img" aria-label="${clef} clef staff">${s}</svg>`;
  }

  /* Drum key: name -> written position + x head */
  const DRUMS = { 'Kick': { n: 'F4' }, 'Snare': { n: 'C5' }, 'Hi-hat': { n: 'G5', x: true }, 'Crash': { n: 'A5', x: true }, 'Ride': { n: 'F5', x: true }, 'High tom': { n: 'E5' }, 'Mid tom': { n: 'D5' }, 'Floor tom': { n: 'A4' }, 'Hi-hat pedal': { n: 'D4', x: true } };
  const DLAB = { 'Kick': 'Kick', 'Snare': 'Snare', 'Hi-hat': 'HH', 'Crash': 'Crash', 'Ride': 'Ride', 'High tom': 'Tom 1', 'Mid tom': 'Tom 2', 'Floor tom': 'Floor', 'Hi-hat pedal': 'HH foot' };
  function drumKey() { return staff({ clef: 'perc', notes: Object.entries(DRUMS).map(([k, v]) => ({ n: v.n, x: v.x, label: DLAB[k] })), stems: false, spacing: 58 }); }

  /* Guitar tab: cols = [[string(1-6, 1=high e), fret], ...] */
  function tab(cols) {
    const top = 20, gap = 14, W = Math.max(220, 50 + cols.length * 36);
    let s = ''; const names = ['e', 'B', 'G', 'D', 'A', 'E'];
    for (let i = 0; i < 6; i++) s += `<line x1="28" x2="${W - 4}" y1="${top + i * gap}" y2="${top + i * gap}" stroke="currentColor" stroke-width="1"/><text x="10" y="${top + i * gap}" font-size="13" dominant-baseline="central" fill="currentColor">${names[i]}</text>`;
    cols.forEach((c, i) => { const x = 56 + i * 36; (Array.isArray(c[0]) ? c : [c]).forEach(([st, fr]) => { const y = top + (st - 1) * gap; s += `<rect x="${x - 9}" y="${y - 8}" width="18" height="16" fill="var(--bg)"/><text x="${x}" y="${y}" font-size="15" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="currentColor">${fr}</text>`; }); });
    return `<svg class="staff" viewBox="0 0 ${W} ${top + 5 * gap + 20}" width="${W}" style="max-width:100%;height:auto;color:var(--ink)" role="img" aria-label="guitar tab">${s}</svg>`;
  }

  /* Rhythm line using music font glyphs. items: 'w','h','q','e','s','qr','er','hr','dq' (dotted quarter) */
  const RG = { w: '𝅝', h: '𝅗𝅥', q: '𝅘𝅥', e: '𝅘𝅥𝅮', s: '𝅘𝅥𝅯', hr: '𝄼', qr: '𝄽', er: '𝄾', dh: '𝅗𝅥.', dq: '𝅘𝅥.' };
  const RLEN = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, hr: 2, qr: 1, er: 0.5, dh: 3, dq: 1.5 };
  function rhythm(items, hi = -1) {
    return `<div class="rline" role="img" aria-label="rhythm">${items.map((it, i) => `<span class="${i === hi ? 'on' : ''}" style="flex:${RLEN[it]}">${RG[it]}</span>`).join('')}</div>`;
  }

  window.Staff = { staff, toMidi, parse, drumKey, DRUMS, tab, rhythm, RLEN, KEY_NAMES, LET };
})();
