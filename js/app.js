{
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const AE = window.AudioEngine, C = window.CURRICULUM;
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dayNum = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(new Date(y, m - 1, d).getTime() / 864e5); };

/* ---------------- state ---------------- */
const KEY = 'practiceCoach.v1';
const blank = () => ({ done: {}, log: [], notes: [], rhythm: [], quiz: {}, plan: { date: '', len: 30, done: [] }, settings: { a4: 440, latency: 0, focus: ['guitar', 'piano', 'drums', 'voice'] } });
let S = blank();
try { const raw = localStorage.getItem(KEY); if (raw) S = Object.assign(blank(), JSON.parse(raw)); } catch (e) { }
S.settings = Object.assign(blank().settings, S.settings);
AE.a4 = S.settings.a4; AE.latency = S.settings.latency || 0;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } header(); };

function logPractice(min, track, what) { if (min > 0) { S.log.push({ d: today(), min: Math.round(min * 10) / 10, track, what }); save(); } }
function streak() {
  const days = new Set(S.log.map(l => l.d).concat(Object.values(S.done).map(v => v.d)));
  let n = 0, t = dayNum(today());
  if (!days.has(today())) t -= 1; // today not started yet still keeps yesterday's streak
  const has = k => [...days].some(d => dayNum(d) === k);
  while (has(t)) { n++; t--; }
  return n;
}
function weekMin() { const t = dayNum(today()); return Math.round(S.log.filter(l => t - dayNum(l.d) < 7).reduce((a, l) => a + l.min, 0)); }
function header() { $('#hStreak').textContent = streak(); $('#hMin').textContent = weekMin(); }
function midiUI() {
  const b = $('#midiBtn'); if (!b) return;
  if (!navigator.requestMIDIAccess) { b.title = 'This browser has no MIDI support. Use Chrome or Edge on a computer or Android.'; }
  const set = names => { b.textContent = names.length ? 'MIDI: ' + names[0] : 'MIDI: no device'; b.classList.toggle('on', !!names.length); };
  AE.midiStatus = set;
  b.onclick = async () => {
    if (AE.midiOn) { AE.midiSound = !AE.midiSound; S.settings.midiSound = AE.midiSound; save(); toast(AE.midiSound ? 'App plays sound for your MIDI notes' : 'App sound for MIDI off (use your keyboard\'s own sound)'); return; }
    try { const n = await AE.startMidi(); set(n); S.settings.midi = true; save(); toast(n.length ? 'Connected: ' + n.join(', ') + '. Tap again to turn app sound ' + (AE.midiSound ? 'off' : 'on') + '.' : 'MIDI is on. Plug in or switch on your keyboard.'); }
    catch (e) { toast(e.message === 'nomidi' ? 'This browser can\'t use MIDI. Use Chrome or Edge on a computer or Android (not Safari or iPhone).' : 'MIDI access was blocked. Allow MIDI for this site in your browser settings.'); }
  };
  AE.midiSound = S.settings.midiSound !== false;
  if (S.settings.midi && navigator.requestMIDIAccess) AE.startMidi().then(set).catch(() => { });
}
function toast(msg) { let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = msg; t.className = 'show'; clearTimeout(t._h); t._h = setTimeout(() => t.className = '', 4500); }
const findLesson = id => { for (const t of C) for (const l of t.lessons) if (l.id === id) return { t, l }; return null; };
const nextLesson = t => t.lessons.find(l => !S.done[l.id]) || t.lessons[t.lessons.length - 1];
const trackPct = t => Math.round(100 * t.lessons.filter(l => S.done[l.id]).length / t.lessons.length);

/* ---------------- nav ---------------- */
const ICONS = {
  today: '<path d="M4 6h16M4 12h16M4 18h10" />',
  listen: '<path d="M12 3v10a3 3 0 0 1-6 0V9M18 9v4a6 6 0 0 1-12 0M12 19v2" />',
  learn: '<path d="M3 6l9-3 9 3-9 3-9-3zM6 8v6c2 2 10 2 12 0V8" />',
  ear: '<path d="M8 10a4 4 0 1 1 8 0c0 3-3 3-3 6a3 3 0 0 1-6 0" />',
  write: '<path d="M4 20h4L19 9l-4-4L4 16v4z" />',
  progress: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2" />'
};
const TABS = [['today', 'Today'], ['listen', 'Listen'], ['learn', 'Lessons'], ['ear', 'Train'], ['write', 'Notebook'], ['progress', 'Progress']];
function renderTabs(cur) {
  $('#tabs').innerHTML = TABS.map(([k, n]) => `<a href="#${k}" class="${cur === k ? 'on' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg>${n}</a>`).join('');
}

let cleanup = [];
function route() {
  cleanup.forEach(f => { try { f(); } catch (e) { } }); cleanup = [];
  AE.metro.stop();
  const h = (location.hash || '#today').slice(1);
  const [page, arg] = h.split('-');
  const tab = page === 'lesson' || page === 'track' ? 'learn' : page === 'sources' ? 'progress' : page;
  renderTabs(tab);
  const V = $('#view');
  const fn = { today: vToday, listen: vListen, learn: vLearn, track: vTrack, lesson: vLesson, ear: vEar, write: vWrite, progress: vProgress, sources: vSources }[page] || vToday;
  fn(V, arg);
  window.scrollTo(0, 0);
  header();
}
window.addEventListener('hashchange', route);

/* ---------------- mic helper ---------------- */
async function needMic(box) {
  try { await AE.startMic(); return true; }
  catch (e) {
    if (AE.midiOn) return true; // MIDI keyboard can answer on its own
    box.innerHTML = `<div class="banner"><b>I can't hear you yet.</b> ${e && e.name === 'NotAllowedError' ? 'Microphone access was blocked. Allow the microphone for this site in your browser settings (the lock or camera icon in the address bar), then try again.' : 'This page can\'t use the microphone here. Open the app from its own web address, or from the copy on your computer, in Chrome, Edge, Safari or Firefox.'}</div>`;
    return false;
  }
}
function micButton(label = 'Start listening') { return `<button class="pri" data-mic>${label}</button>`; }

/* ---------------- TODAY ---------------- */
function buildPlan() {
  const len = S.plan.len || 30;
  const focus = S.settings.focus.length ? S.settings.focus : ['guitar'];
  const d = dayNum(today());
  const inst = focus[d % focus.length], inst2 = focus[(d + 1) % focus.length];
  const T = id => C.find(t => t.id === id);
  const share = p => Math.max(3, Math.round(len * p));
  return [
    { k: 'warm', title: 'Warm up and tune', min: share(0.1), body: 'Tune with the Tuner, then 2 minutes of slow scales or rudiments. Loosen hands, shoulders and voice.', go: '#listen' },
    { k: 'focus', title: 'Focus: ' + nextLesson(T(inst)).title, sub: T(inst).name, min: share(0.35), body: 'Deliberate practice: one clear goal, slow tempo, fix mistakes as they happen. Pass the listening check to complete it.', go: '#lesson-' + nextLesson(T(inst)).id, color: T(inst).color },
    { k: 'ear', title: 'Ear training', min: share(0.15), body: 'Mixed intervals, chords and scale degrees. Sing each answer before you click.', go: '#ear', color: '#0f6f78' },
    (d % 2 ? { k: 'theory', title: 'Reading: ' + nextLesson(T('read')).title, min: share(0.15), body: 'Then a round of the note or rhythm reading drill. Reading a little every day builds fluency.', go: '#lesson-' + nextLesson(T('read')).id, color: T('read').color }
      : { k: 'theory', title: 'Theory: ' + nextLesson(T('theory')).title, min: share(0.15), body: 'Learn it, then apply it on your instrument right away.', go: '#lesson-' + nextLesson(T('theory')).id, color: '#e8452c' }),
    { k: 'mix', title: 'Review on ' + T(inst2).name, sub: 'interleaved review', min: share(0.1), body: 'Switch instrument and replay something you already passed. Switching keeps skills flexible.', go: '#track-' + inst2, color: T(inst2).color },
    { k: 'song', title: 'Songwriting', min: share(0.15), body: 'Object writing or work on your current song. Finish ideas, even rough ones.', go: '#write', color: '#5b6b16' }
  ];
}
function vToday(V) {
  if (S.plan.date !== today()) { S.plan.date = today(); S.plan.done = []; save(); }
  const plan = buildPlan();
  const doneN = plan.filter(p => S.plan.done.includes(p.k)).length;
  V.innerHTML = `
  <div class="row" style="justify-content:space-between;align-items:end;margin-bottom:12px">
    <div><h1>Today's practice</h1><p class="mute" style="margin:0">${doneN} of ${plan.length} blocks done. Mixed blocks, one clear goal each.</p></div>
    <label class="row small">Session length <select id="len">${[15, 30, 45, 60, 90].map(n => `<option ${n === S.plan.len ? 'selected' : ''} value="${n}">${n} min</option>`).join('')}</select></label>
  </div>
  <div class="bar" style="margin-bottom:16px"><i style="width:${Math.round(100 * doneN / plan.length)}%"></i></div>
  <div class="plan">${plan.map((p, i) => `
    <div class="step ${S.plan.done.includes(p.k) ? 'done' : ''}">
      <div class="dot" style="background:${p.color || '#0d4f56'}">${S.plan.done.includes(p.k) ? '✓' : i + 1}</div>
      <div><b>${esc(p.title)}</b> <span class="pill">${p.min} min</span>${p.sub ? ` <span class="mute small">${esc(p.sub)}</span>` : ''}<div class="small mute">${esc(p.body)}</div></div>
      <div class="row"><a href="${p.go}"><button>Open</button></a><button data-k="${p.k}" data-m="${p.min}" class="${S.plan.done.includes(p.k) ? '' : 'sec'}">${S.plan.done.includes(p.k) ? 'Undo' : 'Done'}</button></div>
    </div>`).join('')}</div>
  <div class="grid" style="margin-top:20px">
    <div class="card"><h3>Your instruments this rotation</h3><p class="small mute">The focus block rotates through these day by day.</p><div class="row">${C.filter(t => !['theory', 'ear', 'song', 'read'].includes(t.id)).map(t => `<label class="row small"><input type="checkbox" data-f="${t.id}" ${S.settings.focus.includes(t.id) ? 'checked' : ''}> ${t.name}</label>`).join('')}</div></div>
    <div class="card"><h3>How your teacher works</h3><p class="small">Every block has one goal. Practise slowly enough to be correct, let the app check you, then speed up. Short daily sessions you keep up beat long ones you skip.</p><a href="#sources">Why this method</a></div>
  </div>`;
  $('#len').onchange = e => { S.plan.len = +e.target.value; save(); vToday(V); };
  V.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    const k = b.dataset.k, i = S.plan.done.indexOf(k);
    if (i >= 0) { S.plan.done.splice(i, 1); const li = S.log.findIndex(l => l.d === today() && l.what === 'plan:' + k); if (li >= 0) S.log.splice(li, 1); }
    else { S.plan.done.push(k); logPractice(+b.dataset.m, k, 'plan:' + k); }
    save(); vToday(V);
  });
  V.querySelectorAll('[data-f]').forEach(c => c.onchange = () => {
    S.settings.focus = [...V.querySelectorAll('[data-f]:checked')].map(x => x.dataset.f); save(); vToday(V);
  });
}

/* ---------------- LISTEN ---------------- */
const GUITAR = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'];
function gaugeSVG() {
  const ticks = [];
  for (let c = -50; c <= 50; c += 10) { const a = (c / 50) * 60 * Math.PI / 180; const x1 = 200 + Math.sin(a) * 150, y1 = 190 - Math.cos(a) * 150, x2 = 200 + Math.sin(a) * (c % 50 ? 138 : 128), y2 = 190 - Math.cos(a) * (c % 50 ? 138 : 128); ticks.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width="${c === 0 ? 4 : 2}" opacity="${c === 0 ? 1 : .5}"/>`); }
  return `<svg class="gauge" viewBox="0 0 400 210" aria-hidden="true"><path d="M70 115 A150 150 0 0 1 330 115" stroke="var(--line)" stroke-width="18" fill="none"/><path d="M174 42 A150 150 0 0 1 226 42" stroke="var(--good)" stroke-width="18" fill="none"/>${ticks.join('')}<line id="needle" x1="200" y1="190" x2="200" y2="50" stroke="var(--acc)" stroke-width="5" stroke-linecap="round"/><circle cx="200" cy="190" r="10" fill="var(--acc)"/></svg>`;
}
function vListen(V, sub) {
  sub = sub || 'tuner';
  V.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:12px"><h1 style="margin:0">Listen</h1>
    <div class="row">${[['tuner', 'Tuner'], ['chords', 'Chords'], ['rhythm', 'Metronome and rhythm']].map(([k, n]) => `<a href="#listen-${k}"><button class="${k === sub ? 'sec' : ''}">${n}</button></a>`).join('')}</div></div><div id="lv"></div>`;
  const box = $('#lv');
  ({ tuner: lTuner, chords: lChords, rhythm: lRhythm }[sub] || lTuner)(box);
}
function lTuner(box) {
  box.innerHTML = `<div class="card tuner">
    <div class="row"><label class="small">Mode <select id="tmode"><option value="chrom">Chromatic (any note, voice, piano)</option><option value="gtr">Guitar standard E A D G B E</option></select></label>
    <label class="small">A4 = <input id="a4" type="number" min="415" max="466" value="${S.settings.a4}" style="width:90px"> Hz</label></div>
    <div class="note" id="tn">–</div>
    ${gaugeSVG()}
    <div class="cents" id="tc">Play or sing a single note</div>
    <div class="small mute" id="tf"></div>
    <div id="mic">${micButton()}</div>
  </div>`;
  $('#a4').onchange = e => { S.settings.a4 = AE.a4 = Math.max(415, Math.min(466, +e.target.value || 440)); save(); };
  let hold = 0, last = null;
  $('[data-mic]').onclick = async () => {
    if (!await needMic($('#mic'))) return;
    $('#mic').innerHTML = '<span class="small mute">Listening. Play one note at a time.</span>';
    cleanup.push(AE.on(({ pitch }) => {
      const n = $('#needle'); if (!n) return;
      if (!pitch) { if (++hold > 20) { $('#tn').textContent = '–'; } return; }
      hold = 0;
      let name = pitch.name, cents = pitch.cents;
      if ($('#tmode').value === 'gtr') {
        let best = null; for (const s of GUITAR) { const m = DSP.noteToMidi(s); if (!best || Math.abs(pitch.midi - m) < Math.abs(pitch.midi - best.m)) best = { s, m }; }
        name = best.s; cents = (pitch.midi - best.m) * 100;
      }
      last = last === null ? cents : last * 0.6 + cents * 0.4;
      const c = Math.max(-50, Math.min(50, last));
      n.setAttribute('transform', `rotate(${c / 50 * 60} 200 190)`);
      $('#tn').textContent = name;
      const ok = Math.abs(last) < 5;
      if (Math.abs(cents) > 100) { $('#tc').innerHTML = `<span class="off">${pitch.name} is not near a string</span>`; $('#tf').textContent = pitch.freq.toFixed(1) + ' Hz'; return; }
      $('#tc').innerHTML = `<span class="${ok ? 'ok' : 'off'}">${ok ? 'In tune' : (last > 0 ? 'Sharp, tune down' : 'Flat, tune up')}</span> · ${last > 0 ? '+' : ''}${Math.round(last)} cents`;
      $('#tf').textContent = pitch.freq.toFixed(1) + ' Hz';
    }));
  };
}
function lChords(box) {
  box.innerHTML = `<div class="grid"><div class="card tuner"><div class="small mute">Chord I hear</div><div class="note" id="cn">–</div><div id="cq" class="mute">Strum or play a chord and let it ring</div><div id="mic">${micButton()}</div></div>
  <div class="card"><h3>Notes in the sound</h3><div class="chroma" id="ch">${DSP.NOTE_NAMES.map(n => `<div style="height:2%"><span>${n}</span></div>`).join('')}</div><h3 style="margin-top:36px">Recent chords</h3><div class="chips" id="hist"></div></div></div>
  <p class="small mute" style="margin-top:12px">Works best with clean, ringing chords on guitar or piano in a quiet room. It knows major, minor, 7, maj7, m7, dim, sus2, sus4 and power chords. With a MIDI keyboard connected (button at the top), it reads your keys directly.</p>`;
  let stable = { s: '', n: 0 }, hist = [];
  $('[data-mic]').onclick = async () => {
    if (!await needMic($('#mic'))) return;
    $('#mic').innerHTML = '<span class="small mute">Listening…</span>';
    cleanup.push(AE.on(({ chroma, chord }) => {
      if (!chroma) return;
      const bars = $('#ch'); if (!bars) return;
      [...bars.children].forEach((d, i) => d.style.height = Math.max(2, Math.round(chroma[i] * 100)) + '%');
      if (chord && chord.score > 0.78) {
        stable = stable.s === chord.symbol ? { s: chord.symbol, n: stable.n + 1 } : { s: chord.symbol, n: 1 };
        if (stable.n === 3) {
          $('#cn').textContent = chord.symbol; $('#cq').textContent = DSP.pcName(chord.root) + ' ' + chord.type.name;
          if (hist[0] !== chord.symbol) { hist.unshift(chord.symbol); hist = hist.slice(0, 12); $('#hist').innerHTML = hist.map(h => `<span class="chip">${esc(h)}</span>`).join(''); }
        }
      }
    }));
  };
}
function lRhythm(box) {
  box.innerHTML = `<div class="grid">
  <div class="card"><h3>Metronome</h3>
    <div class="big"><span id="bpmv">${AE.metro.bpm}</span> bpm</div>
    <input type="range" id="bpm" min="30" max="240" value="${AE.metro.bpm}" aria-label="Tempo">
    <div class="row" style="margin:10px 0"><button id="m5">−5</button><button id="p5">+5</button><button id="tap">Tap tempo</button></div>
    <div class="row"><label class="small">Beats/bar <select id="bpb">${[2, 3, 4, 5, 6, 7].map(n => `<option ${n === 4 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="small">Clicks <select id="sub"><option value="1">Quarters</option><option value="2">Eighths</option><option value="3">Triplets</option><option value="4">Sixteenths</option></select></label>
    <label class="row small"><input type="checkbox" id="gap"> Gap bars (silent every other 2 bars)</label></div>
    <div class="beats" id="bdots" style="margin:14px 0"></div>
    <div class="row"><button class="pri" id="go">Start</button><button class="sec" id="score">Start and score me</button></div>
  </div>
  <div class="card"><h3>Your timing</h3><p class="small mute">Play on every beat (clap, strum, hit a pad). Each mark is one hit: left is early, right is late.</p>
    <div class="timing" id="tl"><div class="c"></div></div>
    <div class="row small mute" style="justify-content:space-between"><span>early</span><span>on the beat</span><span>late</span></div>
    <div class="coach" id="coach" style="margin-top:12px">Press "Start and score me", then play along.</div>
    <div id="mic"></div>
    <details><summary>Calibrate for your device (recommended once)</summary><p class="small">Speakers and microphones add delay. Press Calibrate and clap exactly on 8 clicks at 80 bpm. Use speakers, not Bluetooth headphones. Current offset: <b id="lat">${Math.round(AE.latency * 1000)} ms</b></p><button id="cal">Calibrate</button></details>
  </div></div>`;
  const M = AE.metro, setB = v => { M.bpm = Math.max(30, Math.min(240, v)); $('#bpm').value = M.bpm; $('#bpmv').textContent = M.bpm; };
  $('#bpm').oninput = e => setB(+e.target.value);
  $('#m5').onclick = () => setB(M.bpm - 5); $('#p5').onclick = () => setB(M.bpm + 5);
  let taps = []; $('#tap').onclick = () => { const t = performance.now(); taps = taps.filter(x => t - x < 3000); taps.push(t); if (taps.length > 2) { const d = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); setB(Math.round(60000 / d)); } };
  const dots = n => $('#bdots').innerHTML = Array.from({ length: +$('#bpb').value }, (_, i) => `<i class="${i === n ? 'now' : ''}"></i>`).join('');
  dots(-1);
  let scoring = false, onsets = [], offOn = null;
  const stop = () => { M.stop(); $('#go').textContent = 'Start'; if (offOn) { offOn(); offOn = null; } if (scoring) finish(); scoring = false; };
  cleanup.push(stop);
  const start = () => {
    const bpb = +$('#bpb').value, gap = $('#gap').checked;
    M.onBeat = n => dots(n % bpb);
    M.start({ beatsPerBar: bpb, sub: +$('#sub').value, silent: gap ? (b => Math.floor(b / bpb) % 4 >= 2) : null });
    $('#go').textContent = 'Stop';
  };
  $('#go').onclick = () => M.running ? stop() : start();
  function draw() {
    const tl = $('#tl'); if (!tl) return;
    const beats = M.beats.slice(1);
    const per = 60 / M.bpm;
    tl.innerHTML = '<div class="c"></div>' + onsets.slice(-24).map(o => {
      let best = Infinity; for (const b of M.beats) { const d = o - b; if (Math.abs(d) < Math.abs(best)) best = d; }
      const frac = Math.max(-0.5, Math.min(0.5, best / per));
      return `<b style="left:${50 + frac * 100}%;opacity:.8"></b>`;
    }).join('');
    return beats;
  }
  function finish() {
    const beats = M.beats.filter(b => b > M.startAt + 60 / M.bpm * M.beatsPerBar - 0.01 && b <= AE.getCtx().currentTime);
    if (beats.length < 4) return;
    const r = DSP.scoreRhythm(onsets, beats, Math.min(180, 60000 / M.bpm / 3));
    S.rhythm.push({ d: today(), bpm: M.bpm, score: r.score }); S.rhythm = S.rhythm.slice(-200);
    logPractice((beats.length * 60 / M.bpm) / 60, 'rhythm', 'rhythm ' + M.bpm);
    $('#coach').innerHTML = rhythmAdvice(r, M.bpm);
  }
  $('#score').onclick = async () => {
    if (M.running) stop();
    if (!await needMic($('#mic'))) return;
    onsets = []; scoring = true;
    offOn = AE.onOnset(t => { onsets.push(t); draw(); });
    start();
    $('#coach').textContent = 'Count-in: first bar is free. Then play on every beat. Press Stop when done.';
  };
  $('#cal').onclick = async () => {
    if (!await needMic($('#mic'))) return;
    stop();
    const old = AE.latency, keep = M.bpm; AE.latency = 0; onsets = [];
    const off = AE.onOnset(t => onsets.push(t));
    M.onBeat = () => { };
    M.start({ bpm: 80, beatsPerBar: 4, sub: 1, silent: null });
    $('#coach').textContent = 'Listen for one bar, then clap on the next 8 clicks…';
    setTimeout(() => {
      M.stop(); off(); M.bpm = keep;
      const beats = M.beats.slice(4, 12), ds = [];
      for (const b of beats) { let best = null; for (const o of onsets) if (Math.abs(o - b) < 0.25 && (best === null || Math.abs(o - b) < Math.abs(best))) best = o - b; if (best !== null) ds.push(best); }
      if (ds.length >= 5) { ds.sort((a, b) => a - b); AE.latency = ds[Math.floor(ds.length / 2)]; S.settings.latency = AE.latency; save(); $('#coach').textContent = `Calibrated. Offset ${Math.round(AE.latency * 1000)} ms from ${ds.length} claps.`; }
      else { AE.latency = old; $('#coach').textContent = 'I only heard ' + ds.length + ' claps. Clap louder or closer to the mic and try again.'; }
      $('#lat').textContent = Math.round(AE.latency * 1000) + ' ms';
    }, (60 / 80) * 13 * 1000);
  };
}
function rhythmAdvice(r, bpm) {
  const parts = [`<b>Score ${r.score}/100</b> at ${bpm} bpm. Average error ${Math.round(r.absMean)} ms.`];
  if (r.missed) parts.push(`${r.missed} beat${r.missed > 1 ? 's' : ''} missed or too far off.`);
  if (r.extra > 2) parts.push(`I heard ${r.extra} extra sounds. Play only on the beat, or mute other noise.`);
  if (r.mean < -12) parts.push(`You tend to rush (about ${Math.round(-r.mean)} ms early). Relax and let the click come to you.`);
  else if (r.mean > 12) parts.push(`You tend to drag (about ${Math.round(r.mean)} ms late). Anticipate slightly and keep your motion going.`);
  if (r.score >= 85) parts.push('Solid. Next: raise the tempo 5 bpm, or try gap bars.');
  else if (r.score < 60) parts.push('Drop the tempo 10 bpm and count out loud.');
  return parts.join(' ');
}

/* ---------------- LEARN ---------------- */
function vLearn(V) {
  V.innerHTML = `<h1>Lessons</h1><p class="mute">Graded paths, Foundation to Advanced. Each lesson has a goal, a short explanation, a practice routine and a listening check.</p>
  <div class="tracks">${C.map(t => `<a href="#track-${t.id}" style="text-decoration:none"><div class="track" style="background:${t.color}"><b style="font-size:20px">${t.name}</b><span class="small">${esc(t.blurb)}</span><div class="bar"><i style="width:${trackPct(t)}%"></i></div><span class="small">${trackPct(t)}% · next: ${esc(nextLesson(t).title)}</span></div></a>`).join('')}</div>`;
}
function vTrack(V, id) {
  const t = C.find(x => x.id === id) || C[0];
  V.innerHTML = `<a href="#learn">All paths</a><h1 style="color:${t.color};margin-top:8px">${t.name}</h1><p>${esc(t.blurb)}</p>
  <div class="lessons">${t.lessons.map(l => `<a href="#lesson-${l.id}" style="text-decoration:none;color:inherit"><button class="lesson ${S.done[l.id] ? 'done' : ''}" style="width:100%"><span class="ck">${S.done[l.id] ? '✓' : ''}</span><span><b>${esc(l.title)}</b><br><span class="small mute">${esc(l.goal)}</span></span><span class="pill">${l.level}</span></button></a>`).join('')}</div>`;
}
function vLesson(V, id) {
  const f = findLesson(id); if (!f) return vLearn(V);
  const { t, l } = f, i = t.lessons.indexOf(l), nx = t.lessons[i + 1];
  V.innerHTML = `<a href="#track-${t.id}">${t.name}</a> <span class="pill">${l.level}</span>
  <h1 style="margin-top:8px">${esc(l.title)}</h1>${l.one ? `<p class="one">${esc(l.one)}</p>` : ''}<p><b>Goal:</b> ${esc(l.goal)}</p>
  <div class="grid"><div>${l.body.map(p => `<p>${esc(p)}</p>`).join('')}${(l.fig || []).map(figure).join('')}
  ${l.use ? `<h3>Use it today</h3><ul>${l.use.map(u => `<li>${esc(u)}</li>`).join('')}</ul>` : ''}
  <h3>Practice routine</h3><ol>${l.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol><p class="small"><b>Teacher's tip:</b> ${esc(l.tip)}</p>
  ${l.watch ? `<p class="small"><b>Watch:</b> <a href="${esc(l.watch.u)}" target="_blank" rel="noopener">${esc(l.watch.t)}</a></p>` : ''}</div>
  <div>${l.ws ? `<div class="card" style="margin-bottom:16px"><h3>Worksheet</h3><div id="ws"></div></div>` : ''}<div class="card"><h3>Check: ${esc(l.check.label)}</h3><div id="chk"></div></div></div></div>
  <div class="row" style="margin-top:16px">${S.done[l.id] ? `<span class="pill" style="background:var(--good);color:#fff">Passed ${esc(S.done[l.id].d)}</span>` : ''}<button id="mark">${S.done[l.id] ? 'Mark not done' : 'Mark done without check'}</button>${nx ? `<a href="#lesson-${nx.id}"><button>Next: ${esc(nx.title)}</button></a>` : ''}</div>`;
  if (l.ws) worksheet($('#ws'), l.ws);
  bindFigs(V);
  $('#mark').onclick = () => { if (S.done[l.id]) delete S.done[l.id]; else S.done[l.id] = { d: today(), score: null }; save(); vLesson(V, id); };
  const pass = (score) => { S.done[l.id] = { d: today(), score }; logPractice(5, t.id, l.id); save(); };
  const box = $('#chk');
  ({ notes: chkNotes, chord: chkChords, rhythm: chkRhythm, sing: chkSing, quiz: chkQuiz, write: chkWrite, read: chkRead }[l.check.type])(box, l.check, pass, () => vLesson(V, id));
}
function passMsg(box, txt, redo) {
  box.insertAdjacentHTML('beforeend', `<div class="coach" style="border-color:var(--good);margin-top:12px"><b>Passed.</b> ${txt}</div><button id="redo" style="margin-top:8px">Try again</button>`);
  $('#redo').onclick = redo;
}
function chkNotes(box, ck, pass, redo) {
  const tg = ck.notes; let idx = 0, stable = { m: null, n: 0 }, misses = 0, fresh = true, lastHit = null;
  box.innerHTML = `<div class="chips" id="cps">${tg.map((n, i) => `<span class="chip ${i === 0 ? 'cur' : ''}">${n}</span>`).join('')}</div><div class="coach" id="co" style="margin-top:12px">Press start, then play the notes in order, one at a time.</div><div class="row" style="margin-top:10px" id="mic">${micButton('Start')}<button id="hear">Hear it</button></div>`;
  $('#hear').onclick = () => { let prev = null; AE.arp(tg.map(n => { if (/\d/.test(n)) return prev = DSP.noteToMidi(n); let m = 60 + pc(n); if (prev !== null) { while (m - prev > 6) m -= 12; while (prev - m > 6) m += 12; } return prev = m; }), 0.45); };
  const pc = n => /\d/.test(n) ? ((DSP.noteToMidi(n) % 12) + 12) % 12 : DSP.NOTE_NAMES.indexOf(n);
  $('[data-mic]').onclick = async () => {
    if (!await needMic($('#mic'))) return;
    $('[data-mic]').remove();
    let wait = 0;
    cleanup.push(AE.onOnset(() => { fresh = true; }));
    const off = AE.on(({ pitch }) => {
      if (idx >= tg.length) return;
      if (wait > 0) { wait--; return; }
      if (!pitch || pitch.clarity < 0.85) { stable.n = 0; return; }
      stable = stable.m === pitch.near ? { m: pitch.near, n: stable.n + 1 } : { m: pitch.near, n: 1 };
      if (stable.n !== 4) return;
      if (pitch.near === lastHit && !fresh) return; // same note still ringing: wait for a new attack
      const want = tg[idx], heard = pitch.name, ok = ck.octave ? pitch.near === DSP.noteToMidi(want) : ((pitch.near % 12) + 12) % 12 === pc(want);
      if (ok) {
        idx++; wait = 6; lastHit = pitch.near; fresh = false;
        const cps = $('#cps').children; cps[idx - 1].className = 'chip hit'; if (cps[idx]) cps[idx].className = 'chip cur';
        $('#co').textContent = Math.abs(pitch.cents) > 20 ? `${heard} is right, but ${Math.round(Math.abs(pitch.cents))} cents ${pitch.cents > 0 ? 'sharp' : 'flat'}. Check your tuning.` : `Yes, ${heard}.` + (idx < tg.length ? ` Next: ${tg[idx]}.` : '');
        if (idx >= tg.length) { off(); const sc = Math.max(0, 100 - misses * 8); pass(sc); passMsg(box, misses ? `${misses} wrong note${misses > 1 ? 's' : ''} on the way. Play it again slowly until it is clean.` : 'Clean run, no wrong notes.', redo); }
      } else {
        misses++; wait = 4;
        const diff = ck.octave ? pitch.near - DSP.noteToMidi(want) : (((pitch.near % 12) - pc(want) + 18) % 12) - 6;
        $('#co').textContent = `I heard ${heard}. I'm listening for ${want}` + (diff ? ` (${Math.abs(diff)} half step${Math.abs(diff) > 1 ? 's' : ''} ${diff > 0 ? 'lower' : 'higher'}).` : '.');
      }
    });
    cleanup.push(off);
    $('#co').textContent = `Listening. Play ${tg[0]}.`;
  };
}
function chkChords(box, ck, pass, redo) {
  const tg = ck.chords; let idx = 0, st = { s: '', n: 0 }, wrong = {};
  box.innerHTML = `<div class="chips" id="cps">${tg.map((n, i) => `<span class="chip ${i === 0 ? 'cur' : ''}">${n}</span>`).join('')}</div><div class="coach" id="co" style="margin-top:12px">Press start, then play and hold each chord until it turns green.</div><div class="row" style="margin-top:10px" id="mic">${micButton('Start')}</div>`;
  $('[data-mic]').onclick = async () => {
    if (!await needMic($('#mic'))) return;
    $('[data-mic]').remove();
    let wait = 0;
    const off = AE.on(({ chord, chroma }) => {
      if (!chord || idx >= tg.length) return;
      if (wait > 0) { wait--; return; }
      st = st.s === chord.symbol ? { s: chord.symbol, n: st.n + 1 } : { s: chord.symbol, n: 1 };
      if (st.n < 3 || chord.score < 0.72) return;
      if (chord.symbol === tg[idx]) {
        idx++; wait = 8; st = { s: '', n: 0 };
        const cps = $('#cps').children; cps[idx - 1].className = 'chip hit'; if (cps[idx]) cps[idx].className = 'chip cur';
        $('#co').textContent = `Clean ${chord.symbol}.` + (idx < tg.length ? ` Now ${tg[idx]}.` : '');
        if (idx >= tg.length) { off(); pass(100); passMsg(box, 'Every chord recognised. Now play the sequence with the metronome at 60 bpm, 4 beats each.', redo); }
      } else if (st.n === 6) {
        wrong[tg[idx]] = (wrong[tg[idx]] || 0) + 1;
        const heard = [...chroma].map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 4).filter(x => x[0] > 0.25).map(x => DSP.pcName(x[1]));
        $('#co').textContent = `That sounds like ${chord.symbol} (strongest notes: ${heard.join(' ')}). I'm listening for ${tg[idx]}. Check each string or key rings clearly.`;
      }
    });
    cleanup.push(off);
    $('#co').textContent = `Listening. Play ${tg[0]}.`;
  };
}
function chkRhythm(box, ck, pass, redo) {
  box.innerHTML = `<p class="small">One bar count-in, then ${ck.beats} beats of ${({ 1: 'quarter notes', 2: 'eighth notes', 3: 'triplets', 4: 'sixteenths' })[ck.sub]} at ${ck.bpm} bpm.${ck.gap ? ' The click drops out every other bar: keep going.' : ''} Play one sound per click.</p><div class="beats" id="bd"></div><div class="coach" id="co" style="margin-top:12px">Press start.</div><div class="row" style="margin-top:10px" id="mic">${micButton('Start')}</div>`;
  const M = AE.metro, total = ck.beats;
  const bpmEff = ck.bpm * ck.sub; // each click is one note
  $('#bd').innerHTML = Array.from({ length: total }, () => '<i></i>').join('');
  $('[data-mic]').onclick = async () => {
    if (!await needMic($('#mic'))) return;
    $('[data-mic]').disabled = true;
    const onsets = []; const off = AE.onOnset(t => onsets.push(t));
    const countIn = 4 * ck.sub;
    M.onBeat = n => {
      const k = n - countIn;
      $('#co').textContent = k < 0 ? 'Count-in ' + (Math.floor(n / ck.sub) + 1) : 'Play!';
      if (k >= 0 && k < total) { const d = $('#bd').children[k]; if (d) d.className = 'now'; }
      if (k === total) {
        M.stop(); off(); M.bpm = ck.bpm;
        const beats = M.beats.slice(countIn, countIn + total);
        const r = DSP.scoreRhythm(onsets.filter(o => o > beats[0] - 0.3), beats, Math.min(160, 60000 / bpmEff / 2.5));
        [...$('#bd').children].forEach((d, i) => { const e = r.errs[i]; d.className = e === null ? 'miss' : e < -25 ? 'early' : e > 25 ? 'late' : 'on'; });
        S.rhythm.push({ d: today(), bpm: ck.bpm, score: r.score }); save();
        $('#co').innerHTML = rhythmAdvice(r, ck.bpm) + '<br><span class="small mute">Green on time, orange early, teal late, red missed.</span>';
        if (r.score >= 75) { pass(r.score); passMsg(box, 'Timing is solid enough to move on.', redo); }
        else box.insertAdjacentHTML('beforeend', '<p class="small">You need 75 to pass. <button id="again">Try again</button></p>'), $('#again').onclick = redo;
      }
    };
    const keep = M.bpm; cleanup.push(() => { M.bpm = keep; });
    M.start({ bpm: bpmEff, beatsPerBar: 4 * ck.sub, sub: 1, silent: ck.gap ? (b => b >= countIn && Math.floor((b - countIn) / 4) % 2 === 1) : null });
    cleanup.push(() => { M.stop(); off(); });
  };
}
function chkSing(box, ck, pass, redo) {
  const tg = ck.notes, hold = (ck.hold || 0.8); let idx = 0, held = 0, lastT = 0, cents = [];
  box.innerHTML = `<div class="chips" id="cps">${tg.map((n, i) => `<span class="chip ${i === 0 ? 'cur' : ''}">${n}</span>`).join('')}</div>
  <div class="tuner" style="padding:8px">${gaugeSVG()}<div class="cents" id="sc">–</div></div>
  <div class="coach" id="co">Press "Play note", listen, then sing it back and hold it.</div><div class="row" style="margin-top:10px" id="mic"><button id="pl">Play note</button>${micButton('Start listening')}</div>`;
  $('#pl').onclick = () => AE.tone(DSP.noteToMidi(tg[Math.min(idx, tg.length - 1)]), 0, 1.6, 'sine', 0.3);
  $('[data-mic]').onclick = async () => {
    if (!await needMic($('#mic'))) return;
    $('[data-mic]').remove();
    const off = AE.on(({ pitch, t }) => {
      if (idx >= tg.length) return;
      const dt = lastT ? t - lastT : 0; lastT = t;
      if (!pitch) { held = Math.max(0, held - dt); return; }
      const target = DSP.noteToMidi(tg[idx]);
      let d = pitch.midi - target; d = d - 12 * Math.round(d / 12); // any octave
      const c = Math.round(d * 100);
      const n = $('#needle'); if (n) n.setAttribute('transform', `rotate(${Math.max(-50, Math.min(50, c)) / 50 * 60} 200 190)`);
      $('#sc').innerHTML = Math.abs(c) <= 25 ? `<span class="ok">${c > 0 ? '+' : ''}${c} cents, hold it</span>` : `<span class="off">${Math.abs(c) > 100 ? (c > 0 ? 'Too high, come down' : 'Too low, go up') : (c > 0 ? 'A bit sharp' : 'A bit flat')} (${c > 0 ? '+' : ''}${c})</span>`;
      if (Math.abs(c) <= 25) { held += dt; cents.push(Math.abs(c)); } else held = Math.max(0, held - dt * 0.5);
      if (held >= hold) {
        idx++; held = 0;
        const cps = $('#cps').children; cps[idx - 1].className = 'chip hit'; if (cps[idx]) cps[idx].className = 'chip cur';
        if (idx < tg.length) { $('#co').textContent = `Good. Next: ${tg[idx]}. Press "Play note" to hear it.`; }
        else { off(); const avg = Math.round(cents.reduce((a, b) => a + b, 0) / Math.max(1, cents.length)); pass(Math.max(0, 100 - avg * 2)); passMsg(box, `Average distance from the note: ${avg} cents.${avg > 12 ? ' Aim for under 10 by holding steadier air.' : ' Very accurate.'}`, redo); }
      }
    });
    cleanup.push(off);
    $('#co').textContent = `Sing ${tg[0]} and hold it.`;
  };
}
function chkQuiz(box, ck, pass, redo) {
  quiz(box, ck.kind, 10, (right) => {
    if (right >= 8) { pass(right * 10); passMsg(box, `${right}/10.`, redo); }
    else box.insertAdjacentHTML('beforeend', `<p>${right}/10. You need 8. <button id="again">Try again</button></p>`), $('#again').onclick = redo;
  });
}
let pendingWrite = null;
function chkWrite(box, ck, pass) {
  box.innerHTML = `<p class="small">Write for ${ck.minutes} minutes in the notebook. When the timer finishes, this lesson is marked passed.</p><a href="#write"><button class="pri">Open notebook</button></a>`;
  pendingWrite = { min: ck.minutes, pass };
}

/* ---------------- EAR ---------------- */
const IVN = ['Unison', 'm2', 'M2', 'm3', 'M3', 'P4', 'Tritone', 'P5', 'm6', 'M6', 'm7', 'M7', 'Octave'];
const CHQ = [['Major', [0, 4, 7]], ['Minor', [0, 3, 7]], ['Diminished', [0, 3, 6]], ['Augmented', [0, 4, 8]], ['Dominant 7', [0, 4, 7, 10]], ['Major 7', [0, 4, 7, 11]], ['Minor 7', [0, 3, 7, 10]]];
const MAJ = [0, 2, 4, 5, 7, 9, 11];
function quiz(box, kind, total, done) {
  const st = S.quiz[kind] || (S.quiz[kind] = { r: 0, t: 0, set: null });
  let n = 0, right = 0, q = null, answered = false;
  const pool = () => kind === 'interval' ? (st.t < 40 ? [2, 4, 5, 7, 12] : st.t < 120 ? [2, 3, 4, 5, 7, 9, 12] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) : kind === 'chord' ? (st.t < 40 ? [0, 1, 2, 4] : [0, 1, 2, 3, 4, 5, 6]) : [0, 1, 2, 3, 4, 5, 6];
  const labels = kind === 'interval' ? pool().map(i => [i, IVN[i]]) : kind === 'chord' ? pool().map(i => [i, CHQ[i][0]]) : pool().map(i => [i, String(i + 1)]);
  function play() {
    if (kind === 'interval') { if (q.harm) AE.chord([q.root, q.root + q.a], 0, 1.4); else AE.arp([q.root, q.root + q.a], 0.6, 1); }
    else if (kind === 'chord') AE.chord(CHQ[q.a][1].map(x => q.root + x), 0, 1.6);
    else { const k = q.root; [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]].forEach((c, i) => AE.chord(c.map(x => k + x), i * 0.55, 0.6)); AE.tone(k + MAJ[q.a] + 12, 2.6, 1.2); }
  }
  function next() {
    if (!box.isConnected) return;
    if (n >= total) { box.querySelector('.ans-row').innerHTML = ''; done && done(right); $('#qf').innerHTML = `<b>${right}/${total}</b> this round.`; return; }
    const p = pool();
    q = { a: p[Math.floor(Math.random() * p.length)], root: 48 + Math.floor(Math.random() * 12), harm: kind === 'interval' && Math.random() < 0.25 };
    answered = false; n++;
    $('#qn').textContent = `Question ${n} of ${total}` + (q.harm ? ' · played together' : '');
    $('#qf').textContent = 'Listen, sing it, then answer.';
    play();
  }
  box.innerHTML = `<div class="quiz"><div class="row"><span id="qn" class="mute small"></span><button id="rep">Play again</button></div>
  <div class="row ans-row" style="margin:12px 0">${labels.map(([v, l]) => `<button class="ans" data-v="${v}">${l}</button>`).join('')}</div>
  <div class="coach" id="qf">Press start.</div><div class="row" style="margin-top:10px"><button class="pri" id="qs">Start</button></div></div>`;
  $('#rep').onclick = () => q && play();
  $('#qs').onclick = () => { $('#qs').remove(); next(); };
  box.querySelectorAll('.ans').forEach(b => b.onclick = () => {
    if (!q || answered) return; answered = true;
    const v = +b.dataset.v, ok = v === q.a;
    st.t++; if (ok) { st.r++; right++; } save();
    const name = kind === 'interval' ? IVN[q.a] : kind === 'chord' ? CHQ[q.a][0] : 'degree ' + (q.a + 1);
    $('#qf').innerHTML = ok ? `<span class="ok">Right: ${name}.</span>` : `<span class="off">It was ${name}.</span> Listen once more.`;
    if (!ok) setTimeout(play, 300);
    setTimeout(next, ok ? 900 : 2600);
  });
}
function vEar(V, kind) {
  kind = kind || 'interval';
  const reading = kind === 'notes' || kind === 'rhythm';
  const st = S.quiz[kind] || { r: 0, t: 0 };
  V.innerHTML = `<h1>Training</h1><p class="mute">Ear training and reading drills. Short daily rounds work better than long sessions once a week.</p>
  <div class="row" style="margin-bottom:12px">${[['interval', 'Intervals'], ['chord', 'Chord qualities'], ['degree', 'Scale degrees'], ['notes', 'Note reading'], ['rhythm', 'Rhythm reading']].map(([k, n]) => `<a href="#ear-${k}"><button class="${k === kind ? 'sec' : ''}">${n}</button></a>`).join('')}</div>
  <div class="grid"><div class="card" id="qz"></div><div class="card"><h3>All-time accuracy</h3><div class="big">${kind === 'rhythm' ? (st.t ? Math.round(st.r / st.t) : 0) : st.t ? Math.round(100 * st.r / st.t) : 0}%</div><p class="small mute">${kind === 'rhythm' ? `average score over ${st.t} bars` : `${st.r} right of ${st.t}`}${kind === 'notes' && st.ms ? ` · average ${(st.ms / 1000).toFixed(1)} s per note` : ''}</p><p class="small">${({ degree: 'You hear a I-IV-V-I cadence to set the key, then one note. Name its scale degree.', chord: 'Listen for colour: bright, dark, tense or bluesy.', interval: 'Mostly ascending; about one in four are played together.', notes: 'A note appears on the staff. Name it by tapping, or play or sing it and the app listens. Aim for under 2 seconds per note before moving up a level.', rhythm: 'One bar appears. After a one-bar count-in, clap or tap the rhythm while the click plays. Use speakers, not Bluetooth headphones.' })[kind]}</p></div></div>`;
  if (kind === 'notes') readNotes($('#qz'), { clef: 'treble', level: 1 }, 20, () => logPractice(4, 'read', 'note reading'));
  else if (kind === 'rhythm') readRhythm($('#qz'), { level: 1 }, 4, () => logPractice(3, 'read', 'rhythm reading'));
  else quiz($('#qz'), kind, 20, r => { logPractice(4, 'ear', 'quiz ' + kind); });
}

/* ---------------- READING ---------------- */
function figure(f) {
  if (f.kbd) {
    const k = Theory.kbdFor(f.kbd.notes, f.kbd.labels, f.kbd.start || 60, f.kbd.steps);
    return `<figure class="fig">${k.svg}<div class="row" style="margin-top:8px"><button data-play="${k.midis.join(',')}">Hear it</button>${k.midis.length > 2 ? `<button data-play="${k.midis.join(',')}" data-tog="1">Together</button>` : ''}<span class="small mute">Tap any key to hear it.</span></div>${f.cap ? `<figcaption class="small mute">${esc(f.cap)}</figcaption>` : ''}</figure>`;
  }
  const body = f.staff ? Staff.staff(f.staff) : f.drumKey ? Staff.drumKey() : f.tab ? Staff.tab(f.tab) : f.rhythm ? Staff.rhythm(f.rhythm) : '';
  return `<figure class="fig">${body}${f.cap ? `<figcaption class="small mute">${esc(f.cap)}</figcaption>` : ''}</figure>`;
}
function bindFigs(root) {
  root.querySelectorAll('[data-play]').forEach(b => b.onclick = () => { const ms = b.dataset.play.split(',').map(Number); if (b.dataset.tog) AE.chord(ms, 0, 1.6); else { AE.arp(ms, 0.4, 0.7); if (ms.length > 2) AE.chord(ms, ms.length * 0.4 + 0.2, 1.4); } });
  root.querySelectorAll('svg.kbd g[data-midi]').forEach(g => g.onclick = () => AE.tone(+g.dataset.midi, 0, 0.9));
}
function worksheet(box, kind) {
  const st = S.quiz['ws-' + kind] || (S.quiz['ws-' + kind] = { r: 0, t: 0 });
  let qs = Theory.worksheet(kind, 8), i = 0, right = 0;
  const draw = () => {
    if (i >= qs.length) { box.innerHTML = `<p><b>${right}/${qs.length}</b> ${right >= 7 ? 'Great. You know this.' : right >= 5 ? 'Nearly there. Look at the keyboard picture again and retry.' : 'Read the lesson again, then retry. Mistakes now save time later.'}</p><button id="wsa">New worksheet</button>`; $('#wsa').onclick = () => { qs = Theory.worksheet(kind, 8); i = 0; right = 0; draw(); }; return; }
    const q = qs[i];
    box.innerHTML = `<p class="small mute">Question ${i + 1} of ${qs.length}</p><p><b>${esc(q.q)}</b></p><div class="row">${q.opts.map((o, k) => `<button class="ans" data-k="${k}">${esc(o)}</button>`).join('')}</div><p id="wsf" class="small" style="min-height:24px"></p>`;
    box.querySelectorAll('.ans').forEach(b => b.onclick = () => {
      if (box.dataset.lock) return; box.dataset.lock = 1;
      const ok = q.opts[+b.dataset.k] === q.a; st.t++; if (ok) { st.r++; right++; } save();
      b.style.background = ok ? 'var(--good)' : 'var(--acc)'; b.style.color = '#fff';
      $('#wsf').innerHTML = ok ? '<span class="ok">Right.</span>' : `<span class="off">Answer: ${esc(q.a)}</span>`;
      setTimeout(() => { delete box.dataset.lock; i++; if (box.isConnected) draw(); }, ok ? 700 : 1800);
    });
  };
  draw();
}
const PCN = ['C', 'C♯/D♭', 'D', 'D♯/E♭', 'E', 'F', 'F♯/G♭', 'G', 'G♯/A♭', 'A', 'A♯/B♭', 'B'];
const RANGE = { treble: { 1: [30, 38], 2: [26, 42], 3: [27, 41] }, bass: { 1: [18, 26], 2: [14, 30], 3: [15, 29] } };
function makeNote(clef, level, prev) {
  const [lo, hi] = RANGE[clef][level];
  let step; do { step = lo + Math.floor(Math.random() * (hi - lo + 1)); } while (step === prev);
  let n = Staff.LET[step % 7] + Math.floor(step / 7), key = 0;
  if (level === 3) {
    const r = Math.random();
    if (r < 0.5) key = [-4, -3, -2, -1, 1, 2, 3, 4][Math.floor(Math.random() * 8)];
    else if (r < 0.8) n = n[0] + (Math.random() < 0.5 ? '#' : 'b') + n.slice(1);
  }
  return { n, key, step, clef, midi: Staff.toMidi(n, key) };
}
function readNotes(box, opts, total, done) {
  const st = S.quiz.notes || (S.quiz.notes = { r: 0, t: 0, ms: 0 });
  let clef = opts.clef, level = opts.level, input = 'tap', n = 0, right = 0, q = null, t0 = 0, times = [], off = null, locked = false;
  box.innerHTML = `<div class="row small"><label>Clef <select id="rc">${['treble', 'bass', 'grand'].map(c => `<option ${c === clef ? 'selected' : ''} value="${c}">${c === 'grand' ? 'Both (grand staff)' : c[0].toUpperCase() + c.slice(1)}</option>`).join('')}</select></label>
  <label>Level <select id="rl">${[[1, '1: on the staff'], [2, '2: ledger lines'], [3, '3: keys and accidentals']].map(([v, t]) => `<option value="${v}" ${v === level ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <label>Answer by <select id="ri"><option value="tap">Tapping the name</option><option value="play">Playing or singing it</option></select></label></div>
  <div id="rs" style="margin:12px 0;min-height:150px;display:grid;place-items:center"></div>
  <div class="row" id="rb"></div>
  <div class="coach" id="qf" style="margin-top:12px">Press start. Answer as fast as you can while staying accurate.</div>
  <div class="row" style="margin-top:10px" id="mic"><button class="pri" id="qs">Start</button><span id="qn" class="small mute"></span></div>`;
  if (opts.fixed) { $('#rc').disabled = $('#rl').disabled = true; }
  const buttons = () => { $('#rb').innerHTML = (level === 3 ? PCN.map((t, i) => [i, t]) : [0, 2, 4, 5, 7, 9, 11].map(i => [i, PCN[i]])).map(([v, t]) => `<button class="ans" data-v="${v}" style="min-width:64px">${t}</button>`).join(''); $('#rb').style.display = input === 'tap' ? 'flex' : 'none'; bind(); };
  const show = () => { $('#rs').innerHTML = Staff.staff({ clef: q.clef, key: q.key, notes: [q.n], stems: false }); };
  function next() {
    if (!box.isConnected) return;
    if (n >= total) return finish();
    const c = clef === 'grand' ? (Math.random() < 0.5 ? 'treble' : 'bass') : clef;
    q = makeNote(c, level, q && q.step); n++; locked = false;
    $('#qn').textContent = `Note ${n} of ${total}`; show(); t0 = performance.now();
  }
  function answer(pc, heardName) {
    if (!q || locked) return; locked = true;
    const ms = performance.now() - t0, want = ((q.midi % 12) + 12) % 12, ok = pc === want;
    st.t++; if (ok) { st.r++; right++; times.push(ms); st.ms = st.ms ? st.ms * 0.9 + ms * 0.1 : ms; } save();
    const keyNote = q.key ? ` The key signature (${Staff.KEY_NAMES[q.key][0]}) makes it ${PCN[want]}.` : '';
    $('#qf').innerHTML = ok ? `<span class="ok">${PCN[want]}, ${(ms / 1000).toFixed(1)} s.</span>` : `<span class="off">That was ${PCN[want]}${heardName ? `; I heard ${esc(heardName)}` : ''}.</span>${keyNote}`;
    if (ok && q) AE.busyUntil = AE.getCtx().currentTime + 0.3;
    setTimeout(next, ok ? 600 : 2200);
  }
  function finish() {
    if (off) { off(); off = null; }
    const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length / 1000 : 0;
    let tip = right / total >= 0.9 && avg < 2.5 ? (level < 3 ? ' Ready for the next level.' : ' Excellent. Try "Playing or singing it" mode.') : right / total < 0.7 ? ' Stay on this level and say the names out loud.' : ' Keep going at this level until you get 18+ in under 2.5 s each.';
    $('#qf').innerHTML = `<b>${right}/${total}</b> correct, average ${avg.toFixed(1)} s per note.${tip}`;
    $('#mic').innerHTML = '<button class="pri" id="qs">Go again</button>'; $('#qs').onclick = start;
    done && done(right, total);
  }
  function bind() { box.querySelectorAll('.ans').forEach(b => b.onclick = () => answer(+b.dataset.v)); }
  async function start() {
    clef = $('#rc').value; level = +$('#rl').value; input = $('#ri').value; n = 0; right = 0; times = []; q = null;
    buttons();
    if (input === 'play') {
      if (!await needMic($('#mic'))) return;
      let stab = { m: null, k: 0 };
      off = AE.on(({ pitch }) => {
        if (!q || locked || !pitch || pitch.clarity < 0.85) { stab.k = 0; return; }
        stab = stab.m === pitch.near ? { m: pitch.near, k: stab.k + 1 } : { m: pitch.near, k: 1 };
        if (stab.k === 4) answer(((pitch.near % 12) + 12) % 12, pitch.name);
      });
      cleanup.push(() => off && off());
    }
    $('#mic').innerHTML = '<span id="qn" class="small mute"></span>';
    $('#qf').textContent = input === 'play' ? 'Play or sing each note. Any octave counts.' : 'Tap the note name.';
    next();
  }
  $('#ri').onchange = e => { input = e.target.value; };
  $('#qs').onclick = start;
}

const RCHUNKS = { 1: [['q'], ['q'], ['h'], ['qr']], 2: [['q'], ['e', 'e'], ['e', 'e'], ['h'], ['qr'], ['dh'], ['hr']], 3: [['e', 'e'], ['s', 's', 's', 's'], ['dq', 'e'], ['er', 'e'], ['e', 's', 's'], ['q'], ['qr']] };
function makeBar(level) {
  for (; ;) {
    const items = []; let beats = 0;
    while (beats < 4) {
      const pool = RCHUNKS[level].filter(c => c.reduce((a, x) => a + Staff.RLEN[x], 0) <= 4 - beats);
      const c = pool[Math.floor(Math.random() * pool.length)];
      items.push(...c); beats += c.reduce((a, x) => a + Staff.RLEN[x], 0);
    }
    if (items.some(x => !x.endsWith('r'))) return items;
  }
}
function readRhythm(box, opts, bars, done) {
  const st = S.quiz.rhythm || (S.quiz.rhythm = { r: 0, t: 0 });
  let level = opts.level, bpm = level === 3 ? 60 : 70, bar = 0, scores = [], items = null, off = null;
  const M = AE.metro;
  box.innerHTML = `<div class="row small"><label>Level <select id="rl">${[[1, '1: quarters, halves, rests'], [2, '2: eighths, dotted halves'], [3, '3: sixteenths, dotted quarters']].map(([v, t]) => `<option value="${v}" ${v === level ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <label>Tempo <select id="rt">${[50, 60, 70, 80, 90, 100].map(b => `<option ${b === bpm ? 'selected' : ''}>${b}</option>`).join('')}</select></label></div>
  <div id="rs" style="margin:12px 0"></div><div class="beats" id="bd"></div>
  <div class="coach" id="qf" style="margin-top:12px">Press start. You get one bar of clicks, then clap the bar shown.</div>
  <div class="row" style="margin-top:10px" id="mic"><button class="pri" id="qs">Start</button><button id="hr">Hear it</button></div>`;
  if (opts.fixed) $('#rl').disabled = true;
  const newBar = () => { items = makeBar(level); $('#rs').innerHTML = Staff.rhythm(items); };
  newBar();
  $('#hr').onclick = () => { let t = 0; const sp = 60 / (+$('#rt').value); items.forEach(it => { if (!it.endsWith('r')) AE.tone(72, t, Math.min(0.3, Staff.RLEN[it] * sp), 'triangle', 0.25); t += Staff.RLEN[it] * sp; }); };
  function play() {
    const onsets = []; off = AE.onOnset(t => onsets.push(t));
    const sp = 60 / bpm;
    $('#qf').textContent = 'Count-in…';
    M.onBeat = k => {
      if (k < 4) { $('#qf').textContent = 'Count-in ' + (k + 1); return; }
      if (k === 4) $('#qf').textContent = 'Clap!';
      if (k === 9) {
        M.stop(); off(); off = null;
        const start = M.beats[4]; let t = 0; const expect = [];
        items.forEach(it => { if (!it.endsWith('r')) expect.push(start + t * sp); t += Staff.RLEN[it]; });
        const minGap = Math.min(...items.map(it => Staff.RLEN[it])) * sp * 1000;
        const r = DSP.scoreRhythm(onsets.filter(o => o > start - 0.25 && o < start + 4 * sp + 0.2), expect, Math.min(150, minGap / 2));
        scores.push(r.score); st.t++; st.r += r.score; save();
        $('#bd').innerHTML = r.errs.map(e => `<i class="${e === null ? 'miss' : e < -25 ? 'early' : e > 25 ? 'late' : 'on'}"></i>`).join('');
        $('#qf').innerHTML = `Bar ${bar} of ${bars}: <b>${r.score}/100</b>.` + (r.missed ? ` ${r.missed} note${r.missed > 1 ? 's' : ''} missed.` : '') + (r.extra ? ` ${r.extra} extra clap${r.extra > 1 ? 's' : ''} (check rests and held notes).` : '') + (r.mean < -20 ? ' Rushing.' : r.mean > 20 ? ' Dragging.' : '');
        setTimeout(nextBar, 1800);
      }
    };
    M.start({ bpm, beatsPerBar: 4, sub: 1 });
  }
  function nextBar() {
    if (!box.isConnected) return;
    if (bar >= bars) {
      const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      $('#qf').innerHTML = `<b>Average ${avg}/100</b> over ${bars} bars.` + (avg >= 85 ? ' Move up a level or tempo.' : avg < 60 ? ' Slow the tempo and count out loud.' : '');
      $('#mic').innerHTML = '<button class="pri" id="qs">Go again</button>'; $('#qs').onclick = begin;
      done && done(avg);
      return;
    }
    bar++; newBar(); $('#bd').innerHTML = ''; play();
  }
  async function begin() {
    if (!await needMic($('#mic'))) return;
    level = +$('#rl').value; bpm = +$('#rt').value; bar = 0; scores = [];
    $('#mic').innerHTML = '';
    cleanup.push(() => { M.stop(); off && off(); });
    nextBar();
  }
  $('#qs').onclick = begin;
  $('#rl').onchange = e => { level = +e.target.value; newBar(); };
}
function chkRead(box, ck, pass, redo) {
  if (ck.mode === 'notes') readNotes(box, { clef: ck.clef, level: ck.level, fixed: true }, 20, (r, t) => {
    if (r >= 16) { pass(r * 5); passMsg(box, `${r}/20.`, redo); }
  });
  else readRhythm(box, { level: ck.level, fixed: true }, 4, avg => { if (avg >= 75) { pass(avg); passMsg(box, `Average ${avg}.`, redo); } });
}

/* ---------------- NOTEBOOK ---------------- */
function vWrite(V) {
  const pending = pendingWrite;
  const prompt = WRITING_PROMPTS[dayNum(today()) % WRITING_PROMPTS.length];
  V.innerHTML = `<h1>Song notebook</h1>
  <div class="grid"><div><div class="card"><div class="row" style="justify-content:space-between"><b>Today's object: ${esc(prompt)}</b><span class="big" id="tm">${pending ? pending.min : 10}:00</span></div>
  <p class="small mute">Write for the whole timer using all seven senses: sight, sound, smell, taste, touch, body movement, and inner feeling. Don't edit; keep the pen moving.</p>
  <input type="text" id="ttl" placeholder="Title or idea" style="width:100%;margin-bottom:8px" aria-label="Title">
  <textarea id="tx" placeholder="Start writing…" aria-label="Notebook text"></textarea>
  <div class="row" style="margin-top:8px"><button class="pri" id="tgo">Start timer</button><button class="sec" id="sv">Save entry</button><span id="msg" class="small mute"></span></div></div></div>
  <div class="card"><h3>Saved entries</h3><div id="ents"></div></div></div>`;
  let secs = (pending ? pending.min : 10) * 60, timer = 0, started = 0;
  const show = () => { $('#tm') && ($('#tm').textContent = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0')); };
  $('#tgo').onclick = () => {
    if (timer) { clearInterval(timer); timer = 0; $('#tgo').textContent = 'Resume'; return; }
    started = started || Date.now(); $('#tgo').textContent = 'Pause';
    timer = setInterval(() => { secs--; show(); if (secs <= 0) { clearInterval(timer); timer = 0; AE.chord([60, 64, 67, 72], 0, 1.5); $('#msg').textContent = 'Time. Save your entry.'; if (pending) { pending.pass(null); pendingWrite = null; $('#msg').textContent = 'Time. Lesson passed. Save your entry.'; } } }, 1000);
  };
  cleanup.push(() => clearInterval(timer));
  const list = () => { $('#ents').innerHTML = S.notes.length ? S.notes.slice().reverse().map((n, i) => `<details><summary><b>${esc(n.title || n.prompt)}</b>&nbsp;<span class="small mute">${esc(n.d)}</span></summary><p style="white-space:pre-wrap">${esc(n.text)}</p><button data-del="${S.notes.length - 1 - i}">Delete</button></details>`).join('') : '<p class="mute small">No entries yet. Your first one is ten minutes away.</p>'; $('#ents').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { S.notes.splice(+b.dataset.del, 1); save(); list(); }); };
  list();
  $('#sv').onclick = () => {
    const text = $('#tx').value.trim(); if (!text) { $('#msg').textContent = 'Write something first.'; return; }
    S.notes.push({ d: today(), prompt, title: $('#ttl').value.trim(), text });
    logPractice(started ? (Date.now() - started) / 60000 : 5, 'song', 'notebook');
    save(); $('#tx').value = ''; $('#ttl').value = ''; $('#msg').textContent = 'Saved.'; list();
  };
}

/* ---------------- PROGRESS ---------------- */
function vProgress(V) {
  const totMin = Math.round(S.log.reduce((a, l) => a + l.min, 0));
  const passed = Object.keys(S.done).length, all = C.reduce((a, t) => a + t.lessons.length, 0);
  const t0 = dayNum(today());
  const days = Array.from({ length: 28 }, (_, i) => { const k = t0 - 27 + i; return S.log.filter(l => dayNum(l.d) === k).reduce((a, l) => a + l.min, 0); });
  const mx = Math.max(10, ...days);
  const rh = S.rhythm.slice(-30);
  const qa = ['interval', 'chord', 'degree', 'notes', 'rhythm'].map(k => { const q = S.quiz[k] || { r: 0, t: 0 }; return [k, q.t ? Math.round(k === 'rhythm' ? q.r / q.t : 100 * q.r / q.t) : 0, q.t]; });
  V.innerHTML = `<h1>Progress</h1>
  <div class="kpis"><div class="kpi"><b>${streak()}</b>day streak</div><div class="kpi"><b>${weekMin()}</b>minutes this week</div><div class="kpi"><b>${totMin}</b>minutes total</div><div class="kpi"><b>${passed}/${all}</b>lessons passed</div></div>
  <div class="grid" style="margin-top:16px">
    <div class="card"><h3>Practice minutes, last 28 days</h3><div class="hist">${days.map(d => `<i style="height:${Math.round(100 * d / mx)}%" title="${Math.round(d)} min"></i>`).join('')}</div></div>
    <div class="card"><h3>Paths</h3>${C.map(t => `<div style="margin-bottom:10px"><div class="row" style="justify-content:space-between"><span>${t.name}</span><span class="small mute">${trackPct(t)}%</span></div><div class="bar"><i style="width:${trackPct(t)}%;background:${t.color}"></i></div></div>`).join('')}</div>
    <div class="card"><h3>Rhythm scores</h3>${rh.length ? `<div class="hist">${rh.map(r => `<i style="height:${r.score}%" title="${r.score} at ${r.bpm} bpm"></i>`).join('')}</div><p class="small mute">Last ${rh.length} runs. Latest ${rh[rh.length - 1].score} at ${rh[rh.length - 1].bpm} bpm.</p>` : '<p class="small mute">No rhythm runs yet. Try Listen, then Metronome and rhythm.</p>'}</div>
    <div class="card"><h3>Ear and reading accuracy</h3>${qa.map(([k, p, n]) => `<div style="margin-bottom:10px"><div class="row" style="justify-content:space-between"><span>${({ interval: 'Intervals', chord: 'Chords', degree: 'Scale degrees', notes: 'Note reading', rhythm: 'Rhythm reading' })[k]}</span><span class="small mute">${p}% · ${n} ${k === 'rhythm' ? 'bars' : 'answers'}</span></div><div class="bar"><i style="width:${p}%;background:var(--acc2)"></i></div></div>`).join('')}</div>
  </div>
  <div class="card" style="margin-top:16px"><h3>Back up or move your progress</h3><p class="small">Progress is saved in this browser only. To move it to your phone or another computer, copy the backup code here and paste it there.</p>
  <div class="row"><button id="cp">Copy backup code</button><button id="rs">Restore from code</button><a href="#sources">Sources and method</a></div><textarea id="bk" style="min-height:90px;margin-top:8px;display:none" aria-label="Backup code"></textarea><span id="bm" class="small mute"></span></div>`;
  $('#cp').onclick = async () => { const s = JSON.stringify(S); try { await navigator.clipboard.writeText(s); $('#bm').textContent = 'Copied.'; } catch (e) { $('#bk').style.display = 'block'; $('#bk').value = s; $('#bk').select(); $('#bm').textContent = 'Select all and copy this text.'; } };
  $('#rs').onclick = () => {
    const bk = $('#bk');
    if (bk.style.display !== 'block' || !bk.value.trim()) { bk.style.display = 'block'; bk.value = ''; bk.placeholder = 'Paste your backup code, then press Restore again'; bk.focus(); return; }
    try { const d = JSON.parse(bk.value); if (!d || typeof d !== 'object' || !d.done) throw 0; S = Object.assign(blank(), d); save(); route(); } catch (e) { $('#bm').textContent = 'That code didn\'t work. Copy it again in full.'; }
  };
}
function vSources(V) {
  V.innerHTML = `<a href="#progress">Progress</a><h1 style="margin-top:8px">Why the app teaches this way</h1>
  <p>The method combines graded syllabi used by conservatory exam boards with findings from music-practice research. Summary of what it does and why:</p>
  <ul><li><b>Deliberate practice.</b> Each block has one goal, a slow tempo, and immediate feedback from the listening checks.</li><li><b>Interleaving.</b> The daily plan mixes instruments and skills instead of one long block on one thing.</li><li><b>Graded order.</b> Lessons go from Foundation to Advanced in roughly the order of exam-board grades.</li><li><b>Ear first.</b> Sing before you play, and connect every theory idea to sound.</li><li><b>Daily writing.</b> Songwriting is built from a regular writing habit and craft tools like prosody.</li></ul>
  <ol class="src">${SOURCES.map(s => `<li><a href="${esc(s.u)}" target="_blank" rel="noopener">${esc(s.t)}</a><br><span class="small">${esc(s.why)}</span></li>`).join('')}</ol>
  <p class="small mute">This app is a practice coach, not a substitute for occasional lessons with a qualified teacher, who can see your posture and technique.</p>`;
}

/* ---------------- boot ---------------- */
midiUI();
if ('serviceWorker' in navigator && location.protocol === 'https:') { navigator.serviceWorker.register('sw.js').catch(() => { }); }
route();
}
