'use strict';
// Räntesnurran – personal finance and exponential growth for the most able pupils in åk 7–9.
// core.js (stations, stars, sound, result) stays as it is. This file holds the content: a task engine with
// levels (Nivå 1–3 and Kluring), hints in three steps, repetition of missed tasks, and a live model per
// station. Every number shown is computed here, so the answers, the models and the explanations agree.

// ---------- numbers ----------
const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const q = (r) => 1 + r / 100;                                     // the change factor for r percent
const nd = (x, d = 2) => { const r = Math.round(x * 10 ** d) / 10 ** d; return (Object.is(r, -0) ? 0 : r).toLocaleString('sv-SE', { maximumFractionDigits: d }); };
const kr = (x) => `${fmt(Math.round(x))} kr`;
const pct = (x, d = 1) => `${nd(x, d)} %`;
const fac = (p) => nd(q(p), 4);                                   // "1,05" for +5 %, "0,8" for −20 %
const sup = (n) => `<sup>${n}</sup>`;
// savings: the start sum, then each year a deposit at the start of the year and the year's interest
const fv = (S, D, r, n) => { let b = S; for (let k = 0; k < n; k++) b = (b + D) * q(r); return b; };
const firstYearTo = (f, r) => { let n = 0, v = 1; while (v < f - 1e-12 && n < 500) { v *= q(r); n++; } return n; };
// a straight-amortisation loan with one payment a year: amortisation, interest on the debt, a yearly fee
function loanRows(L, r, n, fee) {
  const A = L / n, rows = [];
  for (let k = 1; k <= n; k++) { const debt = L - (k - 1) * A, int = debt * r / 100; rows.push({ k, debt, A, int, fee, pay: A + int + fee }); }
  return rows;
}
// the effective rate: the yearly rate at which the payments are worth exactly the loan (found by halving)
function effRate(L, rows) {
  const npv = (e) => L - rows.reduce((s, x) => s + x.pay / (1 + e) ** x.k, 0);
  let lo = 0, hi = 10; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (npv(m) < 0) lo = m; else hi = m; }
  return (lo + hi) / 2 * 100;
}

// ---------- levels ----------
const LV = [null, ['Nivå 1', 'åk 7'], ['Nivå 2', 'åk 8'], ['Nivå 3', 'åk 9'], ['Kluring', 'gymnasiet']];
const lvName = (l) => `${LV[l][0]} · ${LV[l][1]}`;

// ---------- the number pad (touch first; digits, comma, minus, Backspace and Enter work on a keyboard too) ----------
let activePad = null;
document.addEventListener('keydown', (e) => {
  if (!activePad || activePad.off || !activePad.host.isConnected) return;
  if (/^[0-9]$/.test(e.key)) activePad.press(e.key);
  else if (e.key === ',' || e.key === '.') activePad.press(',');
  else if (e.key === '-') activePad.press('-');
  else if (e.key === 'Backspace') activePad.press('del');
  else if (e.key === 'Enter') { e.preventDefault(); activePad.press('ok'); }
});
function numpad(host, { onSubmit, comma = false, minus = false, unit = '', maxLen = 8 }) {
  let val = '', neg = false;
  const extra = (comma ? '<button type="button" class="key" data-k="," aria-label="Decimalkomma">,</button>' : '') + (minus ? '<button type="button" class="key" data-k="-" aria-label="Minus">±</button>' : '');
  host.innerHTML = `<div class="pad"><div class="padrow"><output class="padout">?</output><span class="unit">${unit}</span>${extra}</div>
    <div class="keys">${['1', '2', '3', '4', '5', 'del', '6', '7', '8', '9', '0', 'ok'].map((k) => `<button type="button" class="key${k === 'ok' ? ' ok' : ''}" data-k="${k}" aria-label="${k === 'del' ? 'Sudda' : k === 'ok' ? 'Svara' : k}">${k === 'del' ? '⌫' : k === 'ok' ? 'Svara' : k}</button>`).join('')}</div></div>`;
  const out = host.querySelector('.padout');
  const show = () => {
    if (!val) { out.textContent = neg ? '−?' : '?'; return; }
    const [a, b] = val.split(','); const int = a === '' ? '0' : (+a).toLocaleString('sv-SE');
    out.textContent = (neg ? '−' : '') + int + (b !== undefined ? ',' + b : '');
  };
  const pad = { host, off: false,
    press(k) {
      if (pad.off) return;
      if (k === 'del') { if (val) val = val.slice(0, -1); else neg = false; }
      else if (k === 'ok') { if (val !== '' && val !== ',') onSubmit((neg ? -1 : 1) * Number(val.replace(',', '.'))); return; }
      else if (k === ',') { if (comma && !val.includes(',')) val = (val || '0') + ','; }
      else if (k === '-') { if (minus) neg = !neg; }
      else if (val.length < maxLen) val = (val === '0' ? '' : val) + k;
      show();
    },
    clear() { val = ''; neg = false; show(); },
    lock() { pad.off = true; host.querySelectorAll('button').forEach((b) => { b.disabled = true; }); },
  };
  host.querySelector('.pad').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) pad.press(b.dataset.k); });
  activePad = pad; show();
  return pad;
}

// ---------- sliders with − and + (exact values are easy to hit with a finger) ----------
function controls(host, defs, onChange) {
  host.innerHTML = defs.map((d) => `<div class="ctl" data-k="${d.k}"><div class="ctlhead"><span>${d.label}</span><output></output></div>
    <div class="ctlrow"><button type="button" class="key step" data-d="-1" aria-label="${d.label}: minska">−</button>
    <input type="range" min="${d.min}" max="${d.max}" step="${d.step}" aria-label="${d.label}"><button type="button" class="key step" data-d="1" aria-label="${d.label}: öka">+</button></div></div>`).join('');
  const C = {};
  for (const d of defs) {
    const box = host.querySelector(`[data-k="${d.k}"]`), inp = box.querySelector('input'), out = box.querySelector('output');
    C[d.k] = { d, box, inp, out, show() { out.textContent = d.fmt(+inp.value); } };
    inp.addEventListener('input', () => { C[d.k].show(); onChange(); });
    box.querySelectorAll('.step').forEach((b) => b.addEventListener('click', () => {
      const v = Math.min(d.max, Math.max(d.min, Math.round((+inp.value + +b.dataset.d * d.step) * 1000) / 1000));
      if (v !== +inp.value) { inp.value = v; C[d.k].show(); onChange(); }
    }));
  }
  return {
    get() { const o = {}; for (const k in C) o[k] = +C[k].inp.value; return o; },
    set(vals) { for (const k in vals) if (C[k]) { C[k].inp.value = vals[k]; C[k].show(); } },
    lock(keys = []) { for (const k in C) { const off = keys.includes(k); C[k].box.classList.toggle('locked', off); C[k].inp.disabled = off; C[k].box.querySelectorAll('button').forEach((b) => { b.disabled = off; }); } },
  };
}

// ---------- a small SVG chart kit ----------
const niceMax = (v) => { if (v <= 0) return 1; const e = 10 ** Math.floor(Math.log10(v)); for (const m of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) if (m * e >= v) return m * e; return 10 * e; };
const short = (v, top) => (top >= 2e6 ? `${nd(v / 1e6, 2)} mkr` : top >= 2e4 ? `${nd(v / 1000, 1)} tkr` : fmt(Math.round(v)));
const W = 400, H = 230, PL = 54, PR = 10, PT = 12, PB = 26;
function axes(ymax, xlabels) {
  let s = '';
  for (let k = 0; k <= 4; k++) { const v = ymax * k / 4, y = PT + (H - PT - PB) * (1 - k / 4); s += `<line class="grid" x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}"/><text class="ax" x="${PL - 5}" y="${y}" dy=".35em" text-anchor="end">${short(v, ymax)}</text>`; }
  for (const [x, t] of xlabels) { const end = x > W - PR - 24; s += `<text class="ax" x="${end ? W - PR + 4 : x}" y="${H - 6}" text-anchor="${end ? 'end' : 'middle'}">${t}</text>`; }
  return s;
}
const yOf = (v, ymax) => PT + (H - PT - PB) * (1 - v / ymax);
const pat = (id) => `<defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)"><rect width="7" height="7" class="hatchbg"/><line x1="0" y1="0" x2="0" y2="7" class="hatch"/></pattern></defs>`;

// ---------- screens ----------
const myStore = makeStore('rantesnurran:');
const reached = myStore.get('reached', {});
const klar = myStore.get('klar', {});
const SIDS = ['ranta', 'kedja', 'lan', 'kopkraft', 'plan', 'quiz'];
for (const s of document.querySelectorAll('section.st')) {
  s.innerHTML = `<div class="head"><h2>${s.dataset.title}</h2><span class="lvl" id="${s.id}-lvl"></span></div>
    <div class="prog" id="${s.id}-prog"></div>
    <div class="split"><div class="taskbox card" id="${s.id}-task"></div>${s.classList.contains('nomodel') ? '' : `<div class="model card" id="${s.id}-model"><div class="mbody"></div><div class="livebar" hidden><p class="livegoal"></p><button type="button" class="primary livecheck">Kontrollera</button><p class="livefb" aria-live="polite"></p></div></div>`}</div>`;
}
function showReach() {
  for (const id of SIDS) {
    const el = $('reach-' + id); if (!el) continue;
    el.textContent = reached[id] ? `Högsta nivå: ${LV[reached[id]][0]}${klar[id] ? ' · klar ✓' : ''}` : '';
  }
}

// ---------- the round: explore first, then six tasks that climb ----------
function round({ sid, gens, n = 6, model = null, explore = null, learned = '', discuss = '' }) {
  const box = $(sid + '-task'), prog = $(sid + '-prog'), badge = $(sid + '-lvl');
  const livebar = model ? $(sid + '-model').querySelector('.livebar') : null;
  const startLevel = Math.max(1, Math.min(3, (reached[sid] || 1) - 1));
  let level = sid === 'quiz' ? Math.max(2, startLevel) : startLevel;
  let top = level, got = 0, hintsAll = 0, streak = 0, bestStreak = 0, idx = 0, extras = 0, lastGen = null, alive = true;
  const plan = Array.from({ length: n }, () => ({ scored: true, res: null }));
  G.cleanups.push(() => { alive = false; activePad = null; if (livebar) { livebar.hidden = true; const mb = $(sid + '-model').querySelector('.mbody'); mb.oninput = mb.onclick = null; } });
  const setBadge = (l) => { badge.textContent = lvName(l); badge.classList.toggle('kluring', l === 4); };
  function drawProg() {
    const sym = { first: '✓', late: '↻', shown: '–' };
    prog.innerHTML = plan.map((s, k) => {
      const cls = s.res || (k === idx ? 'cur' : 'todo');
      const label = `${s.scored ? 'Uppgift' : 'Repetition'} ${k + 1}: ${s.res === 'first' ? 'rätt på första försöket' : s.res === 'late' ? 'rätt efter flera försök' : s.res === 'shown' ? 'lösningen visades' : k === idx ? 'nu' : 'kommer'}`;
      return `<span class="dot ${cls}${s.scored ? '' : ' rep'}" role="img" aria-label="${label}">${s.res ? sym[s.res] : k === idx ? '▸' : '·'}</span>`;
    }).join('') + (streak >= 2 ? `<span class="streak">🔥 ${streak} i rad</span>` : '');
  }
  function pickGen(lv) { const list = gens[lv]; let g = pick(list); if (list.length > 1 && g === lastGen) g = pick(list.filter((x) => x !== lastGen)); return g; }

  function showTask() {
    if (!alive) return;
    const slot = plan[idx];
    if (!slot.level) slot.level = level;
    if (!slot.gen) slot.gen = pickGen(slot.level);
    lastGen = slot.gen;
    const lv = slot.level; const t = slot.gen(lv);
    if (window.__rsDebug) window.__rsDebug.t = t;   // read only by the automated test run
    top = Math.max(top, lv); setBadge(lv); drawProg();
    if (model) { if (livebar) livebar.hidden = true; if (t.model) t.model(model); else model.idle(); }
    const no = plan.slice(0, idx + 1).filter((s) => s.scored).length;
    box.innerHTML = `<p class="kicker">${slot.scored ? `Uppgift ${no} av ${n}` : '↻ Repetition: en liknande uppgift igen (räknas inte)'}${lv === 4 ? ' · <span class="klu">Kluring</span>' : ''}${t.kind === 'live' ? ' · <span class="klu">Utmaning</span>' : ''}</p>
      <div class="prompt">${t.prompt}</div><div class="answer"></div><div class="hints"></div>
      <p class="feedback" aria-live="polite"></p>
      <div class="row actions"><button type="button" class="ghost hintbtn"></button><button type="button" class="primary next" hidden>Nästa</button></div>`;
    const ans = box.querySelector('.answer'), fb = box.querySelector('.feedback'), hb = box.querySelector('.hintbtn'), nx = box.querySelector('.next'), hl = box.querySelector('.hints');
    let attempts = 0, hints = 0, over = false, pad = null;
    const H = (h) => (typeof h === 'function' ? h() : h);
    const hintLabel = () => { hb.textContent = `💡 Ledtråd ${hints + 1} av ${t.hints.length}`; hb.hidden = hints >= t.hints.length; };
    hintLabel();
    hb.onclick = () => { if (over) return; hl.insertAdjacentHTML('beforeend', `<p class="hint"><b>Ledtråd ${hints + 1}:</b> ${H(t.hints[hints])}</p>`); hints++; hintsAll++; sk('hint'); hintLabel(); };
    const liveSay = (ok, html) => { if (!livebar) return; const p = livebar.querySelector('.livefb'); p.className = 'livefb ' + (ok ? 'ok' : 'no'); p.innerHTML = html; };
    function lockAll() { over = true; hb.hidden = true; pad?.lock(); ans.querySelectorAll('button').forEach((b) => { b.disabled = true; }); if (livebar) livebar.querySelector('.livecheck').disabled = true; }
    function right() {
      if (over) return; lockAll(); G.feedback(fb, true, `<b>✓ Rätt!</b> ${H(t.why)}`);
      if (t.kind === 'live') liveSay(true, '✓ Det fungerar! Läs förklaringen vid uppgiften.');
      end(attempts === 0 ? 'first' : 'late');
    }
    function wrong(msg) {
      if (over) return; attempts++; sk('hint');
      const limit = t.kind === 'live' ? 3 : 2;
      if (attempts >= limit) {
        lockAll(); t.reveal?.(model || ans);
        G.feedback(fb, false, `<b>✗ ${msg || 'Inte riktigt.'}</b><br><b>Lösning:</b> ${H(t.solution) || ''} ${H(t.why)}`);
        if (t.kind === 'live') liveSay(false, `✗ ${msg} Modellen visar nu en lösning.`);
        end('shown');
      } else {
        G.feedback(fb, false, `<b>✗ ${msg || 'Inte riktigt.'}</b> Prova igen – eller ta en ledtråd.`);
        if (t.kind === 'live') liveSay(false, `✗ ${msg} Prova igen.`);
      }
      pad?.clear();
    }
    function end(res) {
      slot.res = res;
      if (slot.scored && res === 'first') got++;
      if (res === 'first') { streak++; bestStreak = Math.max(bestStreak, streak); } else streak = 0;
      if (res === 'first' && hints <= 1) level = Math.min(4, lv + 1);
      else if (res === 'shown' || attempts >= 2) level = Math.max(1, lv - 1);
      else level = lv;
      if (slot.scored && res !== 'first' && extras < 2) { plan.push({ scored: false, level: lv, gen: slot.gen, res: null }); extras++; }
      if (model && t.show && t.kind !== 'live') { t.show(model); model.note('Modellen visar uppgiften nu – ändra gärna och se vad som händer.'); }
      drawProg();
      nx.hidden = false; nx.textContent = idx < plan.length - 1 ? 'Nästa uppgift →' : 'Se resultatet';
      nx.onclick = () => { idx++; if (idx < plan.length) showTask(); else done(); };
    }
    const checkNum = (v) => { const r = t.check(v); return r === true ? right() : wrong(r); };
    if (t.kind === 'num') pad = numpad(ans, { comma: t.comma, minus: t.minus, unit: t.unit || '', onSubmit: checkNum });
    else if (t.kind === 'choice') {
      ans.innerHTML = '<div class="choices"></div>'; const c = ans.firstChild;
      const opts = t.options.map((o, k) => ({ ...(typeof o === 'string' ? { t: o } : o), ok: k === 0 }));
      for (const o of shuffle(opts)) {
        const b = document.createElement('button'); b.type = 'button'; b.innerHTML = o.t; b.dataset.ok = o.ok ? '1' : '';
        b.onclick = () => {
          if (over || b.classList.contains('wrong')) return;
          if (o.ok) { b.classList.add('right'); right(); } else { b.classList.add('wrong'); wrong(o.miss); if (over) c.querySelector('[data-ok="1"]').classList.add('right'); }
        };
        c.append(b);
      }
    } else if (t.kind === 'live') {
      ans.innerHTML = `<p class="tip">${t.tip || 'Ändra i modellen och tryck <b>Kontrollera</b> när du tror att du har en lösning. Det finns mer än en väg.'}</p>`;
      livebar.hidden = false; liveSay(true, ''); livebar.querySelector('.livefb').className = 'livefb';
      livebar.querySelector('.livegoal').innerHTML = `<b>Mål:</b> ${t.prompt.replace(/^Utmaning: /, '')}`;
      const mb = $(sid + '-model').querySelector('.mbody'); mb.oninput = mb.onclick = () => { if (!over) liveSay(true, ''); };
      const btn = livebar.querySelector('.livecheck'); btn.disabled = false;
      btn.onclick = () => { if (over) return; const r = t.check(model.get()); r === true ? right() : wrong(r); };
    } else if (t.kind === 'steps') {
      let k = 0, miss = 0, helped = false; t._k = 0;
      ans.innerHTML = '<div class="lines"></div><div class="steppad"></div>';
      const lines = ans.querySelector('.lines');
      const draw = () => { lines.innerHTML = t.steps.map((s, j) => (j < k ? `<p class="line done">✓ ${s.done}</p>` : j === k ? `<p class="line cur">${s.ask}</p>` : '')).join(''); };
      const step = () => {
        k++; miss = 0; t._k = k; draw(); pad.clear();
        if (k < t.steps.length) return;
        if (helped) { lockAll(); G.feedback(fb, false, `<b>Klart – men några steg fick du hjälp med.</b> ${H(t.why)}`); end('shown'); } else right();
      };
      draw();
      pad = numpad(ans.querySelector('.steppad'), { unit: 'kr', onSubmit: (v) => {
        if (over) return; const s = t.steps[k];
        if (Math.abs(v - s.answer) < 1e-6) { fb.className = 'feedback'; fb.innerHTML = ''; G.tone(700, 0.1, 0.12); step(); return; }
        attempts++; miss++; sk('hint');
        if (miss >= 2) { helped = true; G.feedback(fb, false, `<b>✗ ${s.miss(v)}</b> Rätt svar är ${kr(s.answer)} – vi fortsätter.`); step(); } else { G.feedback(fb, false, `<b>✗ ${s.miss(v)}</b> Prova igen.`); pad.clear(); }
      } });
    }
  }

  function done() {
    const bonus = hintsAll === 0 && got >= n - 2 ? 1 : 0;
    reached[sid] = Math.max(reached[sid] || 0, top); myStore.set('reached', reached);
    if (bestStreak >= 4) { klar[sid] = true; myStore.set('klar', klar); }
    badge.textContent = `Högsta nivå: ${LV[top][0]}`; drawProg();
    if (model) { model.free(); if (livebar) livebar.hidden = true; }
    G.finish(sid, got + bonus, n + 1, box, `stjärnor<br><span class="sub">${got} av ${n} rätt på första försöket${bonus ? ' + 1 ⭐ för att du klarade dig utan ledtrådar' : hintsAll ? ` · ${hintsAll} ${hintsAll === 1 ? 'ledtråd' : 'ledtrådar'}` : ''}. Högsta nivå: <b>${lvName(top)}</b>.${bestStreak >= 4 ? ' Stationen är klar ✓ (minst fyra rätt i rad).' : ' Fyra rätt i rad gör stationen klar.'}</span>
      <p class="learned"><b>Det här kan du nu:</b> ${learned}</p>${discuss ? `<p class="discuss"><b>Diskutera:</b> ${discuss}</p>` : ''}`);
    showReach();
  }

  function startExplore() {
    model.free(); badge.textContent = 'Utforska'; badge.classList.remove('kluring'); prog.innerHTML = '';
    box.innerHTML = `<p class="kicker">Utforska först</p><div class="prompt">${explore.text}</div>
      <div class="predict"><p class="pq"><b>Förutsäg innan du testar:</b> ${explore.q}</p><div class="choices"></div><p class="feedback" aria-live="polite"></p></div>
      <button type="button" class="primary go">Starta utmaningen →</button>`;
    const c = box.querySelector('.choices'), fb = box.querySelector('.feedback'); let said = false;
    explore.options.forEach((o, k) => {
      const b = document.createElement('button'); b.type = 'button'; b.innerHTML = o; b.dataset.ok = k ? '' : '1';
      b.onclick = () => {
        if (said) return; said = true;
        c.querySelectorAll('button').forEach((x) => { x.disabled = true; if (x.dataset.ok) x.classList.add('right'); });
        if (k) b.classList.add('wrong');
        fb.className = 'feedback ' + (k ? 'no' : 'ok');
        fb.innerHTML = `${k ? '<b>Inte riktigt – men bra att du gissade först.</b>' : '<b>✓ Bra förutsägelse!</b>'} ${explore.why}`;
        explore.show?.(model);
        if (explore.example) fb.insertAdjacentHTML('afterend', `<div class="example"><b>Exempel – så räknar man:</b> ${explore.example}</div>`);
      };
      c.append(b);
    });
    shuffle([...c.children]).forEach((b) => c.append(b));
    box.querySelector('.go').onclick = () => showTask();
  }
  if (explore && model) startExplore(); else showTask();
}

// ---------- tasks: helpers ----------
// a number answer; ok(v) may widen what is accepted, miss(v) explains a typical mistake
function numT({ prompt, ans, tol = 0, ok = null, unit = '', comma = false, minus = false, hints, why, sol, miss = null, model = null, show = null }) {
  return { kind: 'num', prompt, answer: ans, unit, comma, minus, hints, why, solution: sol ?? '', model, show,
    check(v) { if ((ok && ok(v)) || Math.abs(v - ans) <= tol + 1e-9) return true; return (miss && miss(v)) || 'Inte riktigt.'; } };
}
const choiceT = ({ prompt, options, hints, why, sol = '', model = null, show = null }) => ({ kind: 'choice', prompt, options, hints, why, solution: sol, model, show });
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;

// =========================================================================================
// Model: the savings account (stations 1 and 5)
// =========================================================================================
function SaveModel(el, { maxStart = 50000, maxRate = 12 } = {}) {
  const body = el.querySelector('.mbody'), uid = el.id;
  body.innerHTML = `<p class="tlabel">Sparkontot</p><div class="chartwrap"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Diagram över sparandet år för år"></svg></div>
    <div class="legend"><span><i class="sw own"></i>Insatt</span><span><i class="sw int"></i>Ränta</span><span class="simplekey" hidden><i class="sw line"></i>Enkel ränta</span></div>
    <p class="summary" aria-live="polite"></p><div class="ctls"></div>
    <div class="row tools"><button type="button" class="chip tog simple" aria-pressed="false">Jämför med enkel ränta</button></div><p class="mnote"></p>`;
  const svg = body.querySelector('svg'), sum = body.querySelector('.summary'), note = body.querySelector('.mnote'), simpleBtn = body.querySelector('.simple');
  let simple = false;
  const C = controls(body.querySelector('.ctls'), [
    { k: 'start', label: 'Startbelopp', min: 0, max: maxStart, step: 1000, fmt: kr },
    { k: 'dep', label: 'Insättning per år', min: 0, max: 24000, step: 1200, fmt: (v) => `${kr(v)} (${fmt(v / 12)} kr/mån)` },
    { k: 'rate', label: 'Ränta per år', min: 0, max: maxRate, step: 0.5, fmt: (v) => pct(v) },
    { k: 'years', label: 'Antal år', min: 1, max: 50, step: 1, fmt: (v) => `${v} år` },
  ], draw);
  function data() {
    const s = C.get(); const rows = [{ k: 0, bal: s.start, paid: s.start, simple: s.start }];
    let bal = s.start, principal = s.start, sInt = 0;
    for (let k = 1; k <= s.years; k++) { bal = (bal + s.dep) * q(s.rate); principal += s.dep; sInt += principal * s.rate / 100; rows.push({ k, bal, paid: principal, simple: principal + sInt }); }
    return { s, rows };
  }
  function draw() {
    const { s, rows } = data(); const last = rows[rows.length - 1];
    const ymax = niceMax(Math.max(last.bal, 1)); const n = rows.length, bw = (W - PL - PR) / n, gap = Math.min(3, bw * 0.2);
    let g = pat(uid + '-h') + axes(ymax, [[PL + bw / 2, '0'], [PL + bw * (Math.floor(s.years / 2) + 0.5), String(Math.floor(s.years / 2))], [PL + bw * (s.years + 0.5), `${s.years} år`]].filter((x, i, a) => a.findIndex((y) => y[1] === x[1]) === i));
    for (const r of rows) {
      const x = PL + r.k * bw + gap / 2, w = Math.max(1, bw - gap), yPaid = yOf(r.paid, ymax), yBal = yOf(r.bal, ymax);
      g += `<rect class="own" x="${x}" y="${yPaid}" width="${w}" height="${H - PB - yPaid}"/>`;
      if (r.bal - r.paid > 0.5) g += `<rect fill="url(#${uid}-h)" class="intbar" x="${x}" y="${yBal}" width="${w}" height="${yPaid - yBal}"/>`;
    }
    if (simple) g += `<polyline class="sline" points="${rows.map((r) => `${PL + (r.k + 0.5) * bw},${yOf(r.simple, ymax)}`).join(' ')}"/>`;
    svg.innerHTML = g;
    const int = last.bal - last.paid, y1 = rows.length > 1 ? rows[1].bal - rows[0].bal - s.dep : 0, yN = rows.length > 1 ? last.bal - rows[rows.length - 2].bal - s.dep : 0;
    sum.innerHTML = `Efter <b>${s.years} år</b>: <b>${kr(last.bal)}</b>. Insatt: ${kr(last.paid)}. Räntan har gett <b>${kr(int)}</b>${last.bal > 0 ? ` (${nd(100 * int / last.bal, 0)} % av beloppet)` : ''}.`
      + (s.rate > 0 && s.years > 1 ? `<br>Räntan år 1: ${kr(y1)} · räntan år ${s.years}: ${kr(yN)}.` : '')
      + (simple ? `<br>Med enkel ränta: ${kr(last.simple)}, alltså ${kr(last.bal - last.simple)} mindre.` : '');
    body.querySelector('.simplekey').hidden = !simple;
  }
  simpleBtn.addEventListener('click', () => { simple = !simple; simpleBtn.setAttribute('aria-pressed', String(simple)); draw(); });
  return {
    free() { el.classList.remove('idle'); C.lock([]); C.set({ start: 10000, dep: 0, rate: 4, years: 30 }); draw(); note.textContent = 'Dra i reglagen eller tryck − och +. Staplarna visar beloppet varje år.'; },
    idle() { el.classList.add('idle'); note.textContent = 'Modellen vilar medan du tänker. Efter svaret visar den uppgiften.'; },
    set(st, { lock = [] } = {}) { el.classList.remove('idle'); C.set(st); C.lock(lock); draw(); note.textContent = lock.length ? 'Du kan ändra de reglage som inte är låsta.' : ''; },
    note(t) { note.textContent = t; },
    get() { const { s, rows } = data(); return { ...s, final: rows[rows.length - 1].bal }; },
    chart: () => body.querySelector('.chartwrap'),
  };
}

// =========================================================================================
// Model: the chain of percentages (station 2)
// =========================================================================================
const CHIPS = [10, 20, 25, 50, 100, -10, -20, -25, -50];
const chipLabel = (p) => `${p > 0 ? '+' : '−'}${Math.abs(p)} %`;
function ChainModel(el) {
  const body = el.querySelector('.mbody');
  body.innerHTML = `<p class="tlabel">Procentkedjan</p><div class="row starts"><span class="tlabel">Startpris</span>${[100, 800, 2000].map((v) => `<button type="button" class="chip tog st" data-v="${v}" aria-pressed="false">${fmt(v)} kr</button>`).join('')}</div>
    <div class="chartwrap"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Priset efter varje steg"></svg></div>
    <p class="summary" aria-live="polite"></p>
    <div class="cchips">${CHIPS.map((p) => `<button type="button" class="chip pchip ${p > 0 ? 'up' : 'down'}" data-p="${p}" aria-label="${p > 0 ? 'Öka' : 'Minska'} med ${Math.abs(p)} procent">${chipLabel(p)}</button>`).join('')}</div>
    <div class="row tools"><button type="button" class="chip undo" aria-label="Ångra senaste steget">↶ Ångra</button><button type="button" class="chip clear" aria-label="Rensa kedjan">↺ Rensa</button></div><p class="mnote"></p>`;
  const svg = body.querySelector('svg'), sum = body.querySelector('.summary'), note = body.querySelector('.mnote');
  let start = 800, steps = [], locked = false;
  const total = () => steps.reduce((f, p) => f * q(p), 1);
  function draw() {
    body.querySelectorAll('.st').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.v === start)));
    const vals = [start]; for (const p of steps) vals.push(vals[vals.length - 1] * q(p));
    const ymax = niceMax(Math.max(...vals)); const n = Math.max(vals.length, 4), bw = (W - PL - PR) / n;
    let g = axes(ymax, []);
    const ys = yOf(start, ymax);
    vals.forEach((v, i) => {
      const x = PL + i * bw + bw * 0.15, w = bw * 0.7, y = yOf(v, ymax);
      g += `<rect class="${i ? (v >= vals[i - 1] ? 'upbar' : 'downbar') : 'own'}" x="${x}" y="${y}" width="${w}" height="${H - PB - y}" rx="3"/>`;
      g += `<text class="val" x="${x + w / 2}" y="${Math.max(y - 5, 14)}" text-anchor="middle">${fmt(Math.round(v * 100) / 100)}</text>`;
      g += `<text class="ax" x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${i ? `·${fac(steps[i - 1])}` : 'start'}</text>`;
    });
    g += `<line class="startline" x1="${PL}" x2="${W - PR}" y1="${ys}" y2="${ys}"/>`;
    svg.innerHTML = g;
    const f = total(), ch = (f - 1) * 100;
    sum.innerHTML = steps.length ? `Totalt: ${steps.map(fac).join(' · ')} = <b>${nd(f, 4)}</b> → ${Math.abs(ch) < 1e-9 ? '<b>samma pris som från början</b>' : `<b>${ch > 0 ? 'ökning' : 'minskning'} med ${pct(Math.abs(ch), 2)}</b>`} (${fmt(start)} kr → ${nd(start * f, 2)} kr).` : 'Tryck på en förändring nedan för att lägga till ett steg.';
    body.querySelector('.undo').disabled = locked || !steps.length; body.querySelector('.clear').disabled = locked || !steps.length;
    body.querySelectorAll('.pchip').forEach((b) => { b.disabled = locked || steps.length >= 6; });
    body.querySelectorAll('.st').forEach((b) => { b.disabled = locked; });
    onChange?.();
  }
  let onChange = null;
  body.querySelector('.cchips').addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (!b || locked || steps.length >= 6) return; steps.push(+b.dataset.p); G.tone(+b.dataset.p > 0 ? 620 : 420, 0.07, 0.1); draw(); });
  body.querySelector('.undo').addEventListener('click', () => { steps.pop(); draw(); });
  body.querySelector('.clear').addEventListener('click', () => { steps = []; draw(); });
  body.querySelector('.starts').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b && !locked) { start = +b.dataset.v; draw(); } });
  return {
    free() { el.classList.remove('idle'); locked = false; start = 800; steps = []; draw(); note.textContent = 'Bygg en kedja av förändringar. Den streckade linjen är startpriset.'; },
    idle() { el.classList.add('idle'); note.textContent = 'Modellen vilar medan du tänker. Efter svaret visar den uppgiften.'; },
    set(st, { lock = false } = {}) { el.classList.remove('idle'); locked = lock; start = st.start ?? start; steps = [...(st.steps || [])]; draw(); note.textContent = ''; },
    note(t) { note.textContent = t; },
    get: () => ({ start, steps: [...steps], factor: total() }),
    chart: () => body.querySelector('.chartwrap'),
  };
}

// =========================================================================================
// Model: the loan with straight amortisation (station 3)
// =========================================================================================
function LoanModel(el) {
  const body = el.querySelector('.mbody'), uid = el.id;
  body.innerHTML = `<p class="tlabel">Lånet – rak amortering, en betalning per år</p><div class="chartwrap"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Betalningen år för år"></svg></div>
    <div class="legend"><span><i class="sw own"></i>Amortering</span><span><i class="sw int"></i>Ränta</span><span><i class="sw fee"></i>Avgift</span></div>
    <p class="summary" aria-live="polite"></p><div class="tablewrap"></div><div class="ctls"></div><p class="mnote"></p>`;
  const svg = body.querySelector('svg'), sum = body.querySelector('.summary'), note = body.querySelector('.mnote'), tw = body.querySelector('.tablewrap');
  const C = controls(body.querySelector('.ctls'), [
    { k: 'loan', label: 'Lån', min: 10000, max: 300000, step: 10000, fmt: kr },
    { k: 'rate', label: 'Ränta per år', min: 0.5, max: 20, step: 0.5, fmt: (v) => pct(v) },
    { k: 'years', label: 'Antal år', min: 1, max: 10, step: 1, fmt: (v) => `${v} år` },
    { k: 'fee', label: 'Avgift per år', min: 0, max: 1200, step: 100, fmt: kr },
  ], draw);
  function data() { const s = C.get(); const rows = loanRows(s.loan, s.rate, s.years, s.fee); return { s, rows, int: rows.reduce((a, r) => a + r.int, 0), fees: s.fee * s.years, eff: effRate(s.loan, rows) }; }
  function draw() {
    const { s, rows, int, fees, eff } = data();
    const ymax = niceMax(Math.max(...rows.map((r) => r.pay))); const n = Math.max(rows.length, 4), bw = (W - PL - PR) / n;
    let g = pat(uid + '-h') + axes(ymax, rows.map((r) => [PL + (r.k - 0.5) * bw, rows.length > 6 && r.k % 2 === 0 && r.k !== rows.length ? '' : `år ${r.k}`]));
    for (const r of rows) {
      const x = PL + (r.k - 1) * bw + bw * 0.15, w = bw * 0.7, yA = yOf(r.A, ymax), yI = yOf(r.A + r.int, ymax), yF = yOf(r.pay, ymax);
      g += `<rect class="own" x="${x}" y="${yA}" width="${w}" height="${H - PB - yA}"/><rect fill="url(#${uid}-h)" class="intbar" x="${x}" y="${yI}" width="${w}" height="${yA - yI}"/>`;
      if (r.fee) g += `<rect class="feebar" x="${x}" y="${yF}" width="${w}" height="${yI - yF}"/>`;
    }
    svg.innerHTML = g;
    sum.innerHTML = `Amortering: ${kr(s.loan / s.years)} per år. Du betalar tillbaka <b>${kr(s.loan + int + fees)}</b>. Lånets kostnad: <b>${kr(int + fees)}</b> (ränta ${kr(int)}${fees ? ` + avgifter ${kr(fees)}` : ''}).<br>Nominell ränta ${pct(s.rate)} · <b>effektiv ränta ${pct(eff)}</b>${fees ? ' (avgifterna inräknade)' : ''}.`;
    tw.innerHTML = `<table class="tbl"><thead><tr><th>År</th><th>Skuld före</th><th>Ränta</th><th>Betalar</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.k}</td><td>${fmt(Math.round(r.debt))}</td><td>${fmt(Math.round(r.int))}</td><td>${fmt(Math.round(r.pay))}</td></tr>`).join('')}</tbody></table>`;
  }
  return {
    free() { el.classList.remove('idle'); C.lock([]); C.set({ loan: 100000, rate: 6, years: 5, fee: 0 }); draw(); note.textContent = 'Ändra lånet. Belopp i kronor. Tabellen visar varje års betalning.'; },
    idle() { el.classList.add('idle'); note.textContent = 'Modellen vilar medan du tänker. Efter svaret visar den uppgiften.'; },
    set(st, { lock = [] } = {}) { el.classList.remove('idle'); C.set(st); C.lock(lock); draw(); note.textContent = lock.length ? 'Du kan ändra de reglage som inte är låsta.' : ''; },
    note(t) { note.textContent = t; },
    get() { const d = data(); return { ...d.s, cost: d.int + d.fees, eff: d.eff }; },
    chart: () => body.querySelector('.chartwrap'),
  };
}

// =========================================================================================
// Model: prices and purchasing power (station 4)
// =========================================================================================
function PowerModel(el) {
  const body = el.querySelector('.mbody');
  body.innerHTML = `<p class="tlabel">10 000 kr på ett konto – och priserna</p><div class="chartwrap"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kontot och priserna år för år"></svg></div>
    <div class="legend"><span><i class="sw line acc"></i>Kontot (kronor)</span><span><i class="sw line dash"></i>Det som kostade 10 000 kr</span></div>
    <p class="summary" aria-live="polite"></p><div class="ctls"></div><p class="mnote"></p>`;
  const svg = body.querySelector('svg'), sum = body.querySelector('.summary'), note = body.querySelector('.mnote');
  const S = 10000;
  const C = controls(body.querySelector('.ctls'), [
    { k: 'infl', label: 'Inflation per år', min: 0, max: 10, step: 0.5, fmt: (v) => pct(v) },
    { k: 'rate', label: 'Ränta på kontot', min: 0, max: 10, step: 0.5, fmt: (v) => pct(v) },
    { k: 'years', label: 'Antal år', min: 1, max: 40, step: 1, fmt: (v) => `${v} år` },
  ], draw);
  function draw() {
    const s = C.get(); const acc = [], price = [];
    for (let k = 0; k <= s.years; k++) { acc.push(S * q(s.rate) ** k); price.push(S * q(s.infl) ** k); }
    const ymax = niceMax(Math.max(acc[s.years], price[s.years])), xs = (k) => PL + (W - PL - PR) * k / s.years;
    let g = axes(ymax, [[xs(0), '0'], [xs(s.years), `${s.years} år`]]);
    g += `<polyline class="pline dash" points="${price.map((v, k) => `${xs(k)},${yOf(v, ymax)}`).join(' ')}"/><polyline class="pline acc" points="${acc.map((v, k) => `${xs(k)},${yOf(v, ymax)}`).join(' ')}"/>`;
    const ya = yOf(acc[s.years], ymax), yp = yOf(price[s.years], ymax), sep = Math.abs(ya - yp) < 16 ? 9 : 0;
    g += `<text class="tag" x="${W - PR - 2}" y="${ya + (ya <= yp ? -6 - sep : 16 + sep)}" text-anchor="end">kontot</text><text class="tag" x="${W - PR - 2}" y="${yp + (yp < ya ? -6 - sep : 16 + sep)}" text-anchor="end">priserna</text>`;
    svg.innerHTML = g;
    const real = acc[s.years] / price[s.years];
    sum.innerHTML = `Efter ${s.years} år: <b>${kr(acc[s.years])}</b> på kontot. Det som kostade 10 000 kr kostar nu <b>${kr(price[s.years])}</b>.<br>I dagens priser är pengarna värda <b>${kr(S * real)}</b> – du kan köpa <b>${pct(100 * real, 0)}</b> av det du kunde från början.`;
  }
  return {
    free() { el.classList.remove('idle'); C.lock([]); C.set({ infl: 4, rate: 2, years: 20 }); draw(); note.textContent = 'Den heldragna linjen är kontot, den streckade är priserna. Var ligger kontot – över eller under?'; },
    idle() { el.classList.add('idle'); note.textContent = 'Modellen vilar medan du tänker. Efter svaret visar den uppgiften.'; },
    set(st, { lock = [] } = {}) { el.classList.remove('idle'); C.set(st); C.lock(lock); draw(); note.textContent = ''; },
    note(t) { note.textContent = t; },
    get: () => C.get(),
    chart: () => body.querySelector('.chartwrap'),
  };
}

// =========================================================================================
// Station 1: Ränta på ränta
// =========================================================================================
const showSave = (st) => (m) => m.set({ start: 0, dep: 0, ...st });
function gOneYear() {
  const S = pick([2000, 5000, 8000, 12000, 20000, 25000]), r = pick([2, 3, 4, 5, 6]), A = S * q(r);
  return numT({ prompt: `Du har <b>${kr(S)}</b> på ett sparkonto med <b>${r} %</b> ränta per år. Hur mycket finns på kontot efter ett år?`, ans: A, unit: 'kr',
    hints: [`Räntan är ${r} % av ${kr(S)}. Hur mycket är 1 % av ${kr(S)}?`, `1 % av ${kr(S)} är ${kr(S / 100)}, så ${r} % är ${kr(S * r / 100)}.`, `Lägg räntan till beloppet – eller multiplicera direkt med förändringsfaktorn: ${fmt(S)} · ${fac(r)}.`],
    why: `${fmt(S)} · ${fac(r)} = ${kr(A)}. Att multiplicera med ${fac(r)} är samma sak som att ta 100 % + ${r} %.`, sol: `${kr(A)}.`,
    miss: (v) => (v === S * r / 100 ? 'Det där är bara räntan – hur mycket finns på kontot totalt?' : v === S ? 'Det är startbeloppet – räntan saknas.' : null),
    show: showSave({ start: S, rate: r, years: 1 }) });
}
function gTwoYears() {
  const S = pick([1000, 2000, 5000, 10000]), r = pick([2, 4, 5, 10]), A = S * q(r) ** 2, simple = S * (1 + 2 * r / 100);
  return numT({ prompt: `<b>${kr(S)}</b> står på ett konto med <b>${r} %</b> ränta per år. Räntan läggs till varje år. Hur mycket finns efter <b>två år</b>? Avrunda till hela kronor.`, ans: Math.round(A), tol: 0.51, unit: 'kr',
    hints: ['Räkna ett år i taget. Hur mycket finns efter första året?', `Efter år 1: ${fmt(S)} · ${fac(r)} = ${kr(S * q(r))}. Andra årets ränta räknas på det nya beloppet.`, `${fmt(S)} · ${fac(r)} · ${fac(r)} = ${fmt(S)} · ${fac(r)}${sup(2)}.`],
    why: `${fmt(S)} · ${fac(r)}${sup(2)} = ${nd(A, 2)} kr ≈ ${kr(A)}. Andra året får du ränta också på första årets ränta – det är ränta på ränta. Det gav ${nd(A - simple, 2)} kr extra.`, sol: `${kr(A)}.`,
    miss: (v) => (near(v, simple, 0.6) ? `Du räknade ${r} % av ${kr(S)} två gånger (enkel ränta). Men år 2 får du ränta även på förra årets ränta.` : near(v, S * q(r), 0.6) ? 'Det är efter ett år. Ett år till!' : null),
    show: showSave({ start: S, rate: r, years: 2 }) });
}
function gExpr() {
  const S = pick([3000, 5000, 8000]), r = pick([3, 4, 6, 8]), n = pick([5, 8, 10, 12]), rd = nd(r / 100, 2);
  return choiceT({ prompt: `Du sätter in <b>${kr(S)}</b> med <b>${r} %</b> ränta per år och rör inte pengarna. Vilket uttryck ger beloppet efter <b>${n} år</b>?`,
    options: [`${fmt(S)} · ${fac(r)}${sup(n)}`,
      { t: `${fmt(S)} · (1 + ${n} · ${rd})`, miss: 'Det är enkel ränta: räntan räknas bara på startbeloppet, aldrig på räntan.' },
      { t: `${fmt(S)} · ${nd(1 + r / 10, 1)}${sup(n)}`, miss: `${r} % är ${rd} – faktorn blir ${fac(r)}, inte ${nd(1 + r / 10, 1)}.` },
      { t: `${fmt(S)} · ${rd}${sup(n)}`, miss: `${rd} är bara räntan. Multiplicerar du med den krymper beloppet. Faktorn är 1 + ${rd}.` }],
    hints: ['Vad händer med beloppet under ett enda år? Skriv det som en multiplikation.', `Ett år: · ${fac(r)}. Två år: · ${fac(r)} · ${fac(r)}.`, `${n} år: ${fac(r)} gånger sig självt ${n} gånger – en potens.`],
    why: `Varje år multipliceras beloppet med ${fac(r)}. Efter ${n} år har du multiplicerat ${n} gånger: ${fmt(S)} · ${fac(r)}${sup(n)} ≈ ${kr(fv(S, 0, r, n))}.`,
    show: showSave({ start: S, rate: r, years: n }) });
}
function gEstimate() {
  const S = 10000, [r, n] = pick([[7, 10], [5, 20], [10, 10], [8, 15], [6, 20]]), A = fv(S, 0, r, n), simple = S * (1 + r * n / 100), r1000 = (x) => `ca ${kr(Math.round(x / 100) * 100)}`;
  return choiceT({ prompt: `${kr(S)} växer med <b>${r} %</b> ränta per år i <b>${n} år</b>. Ungefär hur mycket blir det?`,
    options: [r1000(A), { t: r1000(simple), miss: 'Så mycket blir det med enkel ränta – men räntan får ju ränta själv.' },
      { t: r1000(S * q(r)), miss: 'Det är bara efter ett år.' }, { t: r1000(S * r * n / 100), miss: 'Det är bara räntan, utan startbeloppet – och dessutom enkel ränta.' }],
    hints: ['Enkel ränta ger lika mycket ränta varje år. Ger ränta på ränta mer eller mindre än det?', `Med enkel ränta blir det ${kr(simple)}. Ränta på ränta ger mer, eftersom räntan också får ränta.`, `Tumregeln om 72: med ${r} % fördubblas pengarna på ungefär 72 / ${r} ≈ ${nd(72 / r, 1)} år.`],
    why: `${fmt(S)} · ${fac(r)}${sup(n)} ≈ ${kr(A)}. Enkel ränta hade gett ${kr(simple)} – skillnaden, ${kr(A - simple)}, är ränta på ränta.`,
    show: showSave({ start: S, rate: r, years: n }) });
}
function gDouble() {
  const r = pick([3, 4, 6, 8, 9, 12]), n0 = firstYearTo(2, r), r72 = 72 / r;
  return numT({ prompt: `Ungefär hur många år tar det innan pengar på ett konto har <b>fördubblats</b>, med <b>${r} %</b> ränta per år? Svara med ett heltal.`, ans: n0,
    ok: (v) => Math.abs(v - r72) <= 1 || Math.abs(v - n0) <= 1,
    hints: ['Testa: hur mycket är 100 kr värda efter 5 år, 10 år …?', 'Det finns en tumregel för fördubbling: dela 72 med räntesatsen.', `72 / ${r} = ${nd(r72, 1)}.`],
    why: `Tumregeln: 72 / ${r} ≈ ${nd(r72, 1)} år. Exakt: ${fac(r)}${sup(n0 - 1)} ≈ ${nd(q(r) ** (n0 - 1), 3)} och ${fac(r)}${sup(n0)} ≈ ${nd(q(r) ** n0, 3)}, så pengarna har fördubblats efter ${n0} år.`, sol: `Ungefär ${nd(r72, 0)} år.`,
    miss: (v) => (near(v, Math.ceil(100 / r), 0.01) ? `${Math.ceil(100 / r)} år tar det med enkel ränta. Med ränta på ränta går det fortare.` : v > n0 ? 'Det går fortare än så.' : 'Det går inte riktigt så fort.'),
    show: showSave({ start: 1000, rate: r, years: n0 }) });
}
function gLastYear() {
  const r = pick([4, 5, 6]), n = pick([20, 25, 30]), S = 10000;
  return choiceT({ prompt: `Du har ${kr(S)} på ett konto med ${r} % ränta i ${n} år och tar inte ut något. Vilket år får du <b>mest ränta i kronor</b>?`,
    options: ['Det sista året', { t: 'Det första året', miss: 'Räntesatsen är lika varje år – men beloppet den räknas på växer.' }, { t: 'Lika mycket varje år', miss: 'Så är det med enkel ränta. Här räknas räntan på ett växande belopp.' }, { t: 'Ungefär mitt i tiden', miss: 'Beloppet växer hela tiden – då växer räntan också hela tiden.' }],
    hints: ['Räntan är en procentsats av beloppet. Vad händer med beloppet år för år?', 'Beloppet blir större varje år.', `År 1: ${r} % av ${kr(S)}. Sista året: ${r} % av ett mycket större belopp.`],
    why: `År 1: ${kr(S * r / 100)}. År ${n}: ${kr(S * q(r) ** (n - 1) * r / 100)}. Räntan räknas på ett belopp som växer – därför växer räntan också. Det är exponentiell tillväxt.`,
    show: showSave({ start: S, rate: r, years: n }) });
}
function gHeadStart() {
  const r = pick([7, 8, 10]), f = q(r) ** 10;
  return choiceT({ prompt: `Alva och Bo sätter in ${kr(10000)} var med ${r} % ränta per år och rör sedan aldrig pengarna. Alva gör det när hon är 15, Bo när han är 25. Hur mycket har Alva jämfört med Bo när båda är 65?`,
    options: [`ungefär ${nd(f, 1)} gånger så mycket`, { t: `ungefär ${nd(1 + r / 10, 1)} gånger så mycket`, miss: 'Det vore enkel ränta under de tio extra åren: 10 · ' + r + ' % = ' + 10 * r + ' %.' }, { t: 'lika mycket – de satte ju in lika mycket', miss: 'Alvas pengar har växt i tio år till.' }, { t: '10 gånger så mycket', miss: 'Tio år till betyder inte tio gånger så mycket.' }],
    hints: ['Från 25 till 65 växer båda kontona på samma sätt. Vad skiljer?', `Alvas pengar har 10 extra år: från 15 till 25 multipliceras de med ${fac(r)} tio gånger.`, `${fac(r)}${sup(10)} ≈ ${nd(f, 2)}. Efter det växer båda lika.`],
    why: `Alvas konto är ${fac(r)}${sup(10)} ≈ ${nd(f, 2)} gånger Bos – redan vid 25 och sedan för alltid, eftersom båda därefter multipliceras med samma faktor. Vid 65: Alva ≈ ${kr(10000 * q(r) ** 50)}, Bo ≈ ${kr(10000 * q(r) ** 40)}.`,
    show: showSave({ start: 10000, rate: r, years: 50 }) });
}
function gFirstOver() {
  const S = 10000, [r, P] = pick([[4, 50], [5, 50], [6, 100], [8, 100], [5, 100], [3, 50]]), goal = S * (1 + P / 100), n0 = firstYearTo(1 + P / 100, r), simpleN = Math.ceil(P / r);
  return numT({ prompt: `${kr(S)} växer med <b>${r} %</b> per år. Efter hur många hela år har beloppet för första gången ökat med <b>minst ${P} %</b>? Du får använda modellen – men bara antalet år går att ändra.`, ans: n0,
    model: (m) => m.set({ start: S, dep: 0, rate: r, years: 1 }, { lock: ['start', 'dep', 'rate'] }),
    hints: [`Ökat med ${P} % betyder att beloppet är minst ${kr(goal)}.`, 'Ändra antalet år i modellen ett steg i taget och läs av beloppet.', `Efter ${n0 - 1} år: ${kr(S * q(r) ** (n0 - 1))}. Räcker det?`],
    why: `Efter ${n0 - 1} år: ${kr(S * q(r) ** (n0 - 1))} – inte nog. Efter ${n0} år: ${kr(S * q(r) ** n0)}, minst ${kr(goal)}.${simpleN > n0 ? ` Med enkel ränta hade det tagit ${simpleN} år.` : ''}`, sol: `${n0} år.`,
    miss: (v) => (v === simpleN && simpleN !== n0 ? 'Så lång tid tar det med enkel ränta. Med ränta på ränta går det fortare.' : v < n0 ? `Inte än: efter ${v} år är det ${kr(S * q(r) ** v)}.` : 'Det händer tidigare – titta på åren innan.'),
    show: showSave({ start: S, rate: r, years: n0 }) });
}
function gLowestRate(lv) {
  const Y = lv >= 4 ? pick([9, 6]) : pick([12, 18, 10]); let rmin = 0.5; while (q(rmin) ** Y < 2) rmin += 0.5;
  const trap = Math.abs(72 / Y - rmin) > 0.01;
  return { kind: 'live', prompt: `Utmaning: ${kr(1000)} ska bli <b>minst ${kr(2000)}</b> på <b>högst ${Y} år</b>. Hitta den <b>lägsta räntan</b> (i steg om 0,5 %) som räcker.`,
    model: (m) => m.set({ start: 1000, dep: 0, rate: 1, years: Y }, { lock: ['start', 'dep'] }),
    check(s) {
      if (s.years > Y) return `Högst ${Y} år.`;
      if (s.final < 2000) return `Bara ${kr(s.final)} – inte fördubblat än.`;
      if (s.rate > rmin) return `Det räcker – men går det med lägre ränta om du använder alla ${Y} år?`;
      return true;
    },
    target: { rate: rmin, years: Y },
    reveal: (m) => m.set({ start: 1000, dep: 0, rate: rmin, years: Y }, { lock: ['start', 'dep'] }),
    hints: [`Använd alla ${Y} år – då behövs minst ränta.`, `Tumregeln om 72 ger en första gissning: 72 / ${Y} ≈ ${nd(72 / Y, 1)} %. Kontrollera den i modellen!`, `Testa ${pct(rmin - 0.5)} och ${pct(rmin)} med ${Y} år.`],
    why: `Lägsta räntan är ${pct(rmin)}: ${fac(rmin)}${sup(Y)} ≈ ${nd(q(rmin) ** Y, 3)} ≥ 2, men ${fac(rmin - 0.5)}${sup(Y)} ≈ ${nd(q(rmin - 0.5) ** Y, 3)} < 2.${trap ? ` Tumregeln gav ${nd(72 / Y, 1)} % – en tumregel är en uppskattning, inte ett exakt svar.` : ''}`, solution: `${pct(rmin)} i ${Y} år.` };
}
function gHalfTime() {
  return choiceT({ prompt: 'Påstående: <i>»Om räntan fördubblas, halveras tiden det tar att fördubbla pengarna.»</i> Vad stämmer?',
    options: ['Det stämmer ungefär, men inte exakt', { t: 'Det stämmer exakt, alltid', miss: `Testa: med 4 % tar det ${firstYearTo(2, 4)} år, med 8 % tar det ${firstYearTo(2, 8)} år – inte ${firstYearTo(2, 4) / 2}.` }, { t: 'Tiden blir densamma', miss: 'Högre ränta gör att pengarna växer fortare.' }, { t: 'Tiden fördubblas också', miss: 'Tvärtom – högre ränta ger kortare tid.' }],
    hints: ['Testa med siffror i modellen: 4 % och 8 %.', `Med 4 %: ${firstYearTo(2, 4)} år. Med 8 %: ?`, 'Tumregeln 72 / r säger att tiden halveras – men tumregeln är en uppskattning.'],
    why: `Med 4 % fördubblas pengarna efter ${firstYearTo(2, 4)} år, med 8 % efter ${firstYearTo(2, 8)} år (${fac(8)}${sup(9)} ≈ ${nd(q(8) ** 9, 4)} – en hårsmån för lite). Tumregeln 72 / r gör att tiden nästan halveras, men inte exakt.`,
    show: showSave({ start: 1000, rate: 8, years: 10 }) });
}
function gRateFromDouble() {
  const N = pick([6, 9, 12, 18]), r = 72 / N;
  return numT({ prompt: `Ett belopp har <b>fördubblats på ${N} år</b> med samma ränta varje år. Ungefär vilken årlig ränta var det? Svara i hela procent.`, ans: r, tol: 1, unit: '%',
    hints: ['Tänk baklänges med tumregeln för fördubbling.', 'Tumregeln: antal år · räntesats ≈ 72.', `${N} · r ≈ 72, alltså r ≈ 72 / ${N}.`],
    why: `72 / ${N} = ${r}. Kontroll: ${fac(r)}${sup(N)} ≈ ${nd(q(r) ** N, 3)} – nästan exakt 2.`, sol: `Ungefär ${r} %.`,
    miss: (v) => (near(v, 100 / N, 0.6) ? 'Det vore enkel ränta: 100 % delat på åren. Med ränta på ränta räcker en lägre ränta.' : null),
    show: showSave({ start: 1000, rate: r, years: N }) });
}
function gTortoise() {
  const r = pick([2, 3, 5]);
  return choiceT({ prompt: `Vilket ger mest pengar: <b>${r} %</b> ränta i <b>20 år</b>, eller <b>${2 * r} %</b> ränta i <b>10 år</b> (och sedan ingen ränta alls)?`,
    options: [`${r} % i 20 år`, { t: `${2 * r} % i 10 år`, miss: `Jämför två år med ${r} % mot ett år med ${2 * r} %: ${fac(r)}${sup(2)} = ${nd(q(r) ** 2, 4)}.` }, { t: 'Exakt lika mycket', miss: 'Med enkel ränta hade det blivit lika – men inte med ränta på ränta.' }],
    hints: ['Med enkel ränta blir det lika: 20 · ' + r + ' % = 10 · ' + 2 * r + ' %. Men nu är det ränta på ränta.', `Jämför två år med ${r} % mot ett år med ${2 * r} %.`, `${fac(r)}${sup(2)} = ${nd(q(r) ** 2, 4)} och ${fac(2 * r)}. Vilket är störst?`],
    why: `${fac(r)}${sup(2)} = ${nd(q(r) ** 2, 4)} > ${fac(2 * r)}. Två år med ${r} % ger lite mer än ett år med ${2 * r} %, eftersom räntan hinner få ränta. Över hela tiden: ${fac(r)}${sup(20)} ≈ ${nd(q(r) ** 20, 3)} mot ${fac(2 * r)}${sup(10)} ≈ ${nd(q(2 * r) ** 10, 3)}.`,
    show: showSave({ start: 10000, rate: r, years: 20 }) });
}

// =========================================================================================
// Station 2: Procentkedjan (change factors in several steps)
// =========================================================================================
const showChain = (start, steps) => (m) => m.set({ start, steps });
const wordUp = (p) => (p > 0 ? 'höjs' : 'sänks');
function gFactor() {
  const p = pick([3, 7, 12, 15, 25, 40, 60]), up = Math.random() < 0.5, f = up ? q(p) : q(-p), pc = up ? 100 + p : 100 - p;
  return numT({ prompt: `Vilken <b>förändringsfaktor</b> betyder en <b>${up ? 'ökning' : 'minskning'} med ${p} %</b>? Skriv den som ett decimaltal.`, ans: f, comma: true,
    hints: ['Före förändringen är värdet 100 %. Hur många procent är det efter?', `100 % ${up ? '+' : '−'} ${p} % = ${pc} %.`, `${pc} % skrivet som decimaltal: ${pc} / 100.`],
    why: `${pc} % = ${nd(f, 2)}. Multiplicerar du med ${nd(f, 2)} har du ${up ? 'ökat' : 'minskat'} med ${p} % i ett enda steg.`, sol: nd(f, 2),
    miss: (v) => (near(v, p / 100, 1e-6) ? 'Det är bara förändringen. Faktorn är hela (100 %) plus eller minus förändringen.' : near(v, up ? q(-p) : q(p), 1e-6) ? `Det är faktorn för en ${up ? 'minskning' : 'ökning'}.${up ? ' Vid en ökning blir faktorn större än 1.' : ' Vid en minskning blir faktorn mindre än 1.'}` : v === p || v === pc ? 'Skriv faktorn som ett decimaltal, till exempel 1,05 för +5 %.' : null),
    show: showChain(100, [up ? p : -p].filter((x) => CHIPS.includes(x))) });
}
function gRea() {
  const P = pick([400, 600, 800, 1200, 1500]), p = pick([10, 20, 25, 30, 40]), A = P * q(-p);
  return numT({ prompt: `En jacka kostar ${kr(P)}. På rean är den <b>${p} % billigare</b>. Vad kostar den på rean?`, ans: A, unit: 'kr',
    hints: [`Hur många procent av ordinarie pris betalar du?`, `Du betalar 100 % − ${p} % = ${100 - p} %.`, `${fmt(P)} · ${fac(-p)}.`],
    why: `${fmt(P)} · ${fac(-p)} = ${kr(A)}. Rabatten är ${kr(P - A)}.`, sol: kr(A),
    miss: (v) => (v === P * p / 100 ? 'Det är rabatten. Vad kostar jackan?' : v === P * q(p) ? 'Det är priset efter en höjning.' : null),
    show: showChain(P >= 1500 ? 2000 : 800, []) });
}
function gFromFactor() {
  const f = pick([0.85, 1.15, 0.6, 1.6, 0.95, 2, 0.7]), p = Math.round(Math.abs(f - 1) * 100), up = f > 1;
  const opts = up ? [`ökning med ${p} %`, { t: `ökning med ${Math.round(f * 100)} %`, miss: `${nd(f, 2)} betyder ${Math.round(f * 100)} % av det gamla priset – ökningen är bara det som är över 100 %.` }, { t: `minskning med ${p} %`, miss: 'En faktor större än 1 betyder att värdet växer.' }, { t: `ökning med ${nd(f, 2)} %`, miss: 'Faktorn är inte procentsatsen. Skriv den som procent först.' }]
    : [`minskning med ${p} %`, { t: `minskning med ${Math.round(f * 100)} %`, miss: `${nd(f, 2)} betyder att ${Math.round(f * 100)} % är kvar – inte att ${Math.round(f * 100)} % försvann.` }, { t: `ökning med ${p} %`, miss: 'En faktor mindre än 1 betyder att värdet minskar.' }, { t: `ökning med ${Math.round(f * 100)} %`, miss: 'En faktor mindre än 1 betyder att värdet minskar.' }];
  return choiceT({ prompt: `Ett pris multipliceras med <b>${nd(f, 2)}</b>. Vad betyder det?`, options: opts,
    hints: ['Skriv faktorn i procent.', `${nd(f, 2)} = ${Math.round(f * 100)} %.`, `Jämför med 100 %: skillnaden är ${p} procentenheter.`],
    why: `${nd(f, 2)} = ${Math.round(f * 100)} % av det gamla priset, alltså en ${up ? 'ökning' : 'minskning'} med ${p} %.` });
}
const PAIRS = [[10, 10], [20, -20], [-25, -20], [50, -50], [-10, 10], [30, -30], [-50, 50], [20, 25], [-20, 25], [100, -50]];
function gTwoSteps() {
  const [a, b] = pick(PAIRS.filter(([x, y]) => q(x) * q(y) !== 1)), f = q(a) * q(b), ch = (f - 1) * 100;
  return numT({ prompt: `Ett pris ${wordUp(a)} med <b>${Math.abs(a)} %</b>. Sedan ${wordUp(b)} det nya priset med <b>${Math.abs(b)} %</b>. Hur många procent <b>${ch > 0 ? 'högre' : 'lägre'}</b> är priset nu än från början?`, ans: Math.abs(ch), unit: '%', comma: true,
    hints: ['Räkna med ett påhittat startpris, till exempel 100 kr.', `100 kr → ${nd(100 * q(a), 2)} kr → ${nd(100 * f, 2)} kr.`, `Med faktorer: ${fac(a)} · ${fac(b)} = ${nd(f, 4)}.`],
    why: `${fac(a)} · ${fac(b)} = ${nd(f, 4)}, alltså ${ch > 0 ? 'en ökning' : 'en minskning'} med ${pct(Math.abs(ch), 2)}. Procent i flera steg multipliceras – de läggs inte ihop, eftersom andra steget räknas på det nya priset.`, sol: pct(Math.abs(ch), 2),
    miss: (v) => (near(v, Math.abs(a + b), 1e-6) && a + b !== 0 ? 'Du lade ihop procenten. Men andra steget räknas på det nya priset.' : v === 0 ? `Testa med 100 kr: först ${nd(100 * q(a), 2)} kr, sedan ${nd(100 * f, 2)} kr.` : null),
    show: showChain(100, [a, b]) });
}
function gOrder() {
  const p = pick([10, 20, 50]);
  return choiceT({ prompt: `Butik A höjer ett pris med ${p} % och sänker sedan med ${p} %. Butik B sänker först med ${p} % och höjer sedan med ${p} %. Samma startpris. Vad stämmer?`,
    options: [`Båda slutar på samma pris – ${p * p / 100} % lägre än från början`, { t: 'A slutar högre än B', miss: `Ordningen spelar ingen roll: ${fac(p)} · ${fac(-p)} = ${fac(-p)} · ${fac(p)}.` }, { t: 'Båda kommer tillbaka till startpriset', miss: `${fac(p)} · ${fac(-p)} = ${nd(q(p) * q(-p), 4)} – inte 1.` }, { t: 'B slutar högre än A', miss: `Ordningen spelar ingen roll: a · b = b · a.` }],
    hints: ['Skriv båda butikernas förändringar som faktorer.', `A: ${fac(p)} · ${fac(-p)}. B: ${fac(-p)} · ${fac(p)}.`, `Spelar ordningen någon roll när man multiplicerar? Och vad blir ${fac(p)} · ${fac(-p)}?`],
    why: `Båda blir ${fac(p)} · ${fac(-p)} = ${nd(q(p) * q(-p), 4)}: ${p * p / 100} % lägre. Ordningen spelar ingen roll, men höjningen och sänkningen tar inte ut varandra – sänkningen räknas på ett annat belopp än höjningen.`,
    show: showChain(100, [p, -p]) });
}
function gReverse() {
  const [p, X] = pick([[20, 640], [25, 600], [40, 330], [30, 840], [15, 680], [10, 900]]), O = X / q(-p), wrongUp = X * q(p);
  return numT({ prompt: `Efter <b>${p} % rabatt</b> kostar ett par skor <b>${kr(X)}</b>. Vad kostade de före rean?`, ans: O, unit: 'kr',
    hints: ['Reapriset är en viss procent av det gamla priset. Hur många procent?', `${kr(X)} är ${100 - p} % av det gamla priset: gamla · ${fac(-p)} = ${fmt(X)}.`, `Gamla priset = ${fmt(X)} / ${fac(-p)}.`],
    why: `${fmt(X)} / ${fac(-p)} = ${kr(O)}. Kontroll: ${fmt(O)} · ${fac(-p)} = ${kr(X)}. Att lägga på ${p} % på reapriset ger ${kr(wrongUp)} – för lite, eftersom rabatten räknades på det högre priset.`, sol: kr(O),
    miss: (v) => (near(v, wrongUp, 0.6) ? `${fmt(X)} · ${fac(p)} = ${kr(wrongUp)} – men rabatten räknades på det gamla priset, inte på reapriset.` : null) });
}
function gReverseUp() {
  const [p, X] = pick([[25, 1000], [20, 1800], [50, 900], [60, 1200], [25, 500]]), O = X / q(p);
  return numT({ prompt: `Efter en prishöjning på <b>${p} %</b> kostar ett gymkort <b>${kr(X)}</b>. Vad kostade det före höjningen?`, ans: O, unit: 'kr',
    hints: ['Det nya priset är en viss procent av det gamla. Hur många procent?', `${kr(X)} är ${100 + p} % av det gamla: gamla · ${fac(p)} = ${fmt(X)}.`, `Gamla priset = ${fmt(X)} / ${fac(p)}.`],
    why: `${fmt(X)} / ${fac(p)} = ${kr(O)}. Kontroll: ${fmt(O)} · ${fac(p)} = ${kr(X)}.`, sol: kr(O),
    miss: (v) => (near(v, X * q(-p), 0.6) ? `Att dra av ${p} % från det nya priset ger inte det gamla – procenten räknades på det gamla, lägre priset.` : null) });
}
function gRecover() {
  const p = pick([20, 50, 25, 10, 40, 75]), f = 1 / q(-p), ans = (f - 1) * 100;
  return numT({ prompt: `En aktie faller <b>${p} %</b>. Med hur många procent måste den sedan <b>stiga</b> för att vara värd lika mycket som före? Svara med högst en decimal.`, ans, tol: 0.06, unit: '%', comma: true,
    hints: ['Testa med en aktie som är värd 100 kr.', `Efter fallet: ${100 - p} kr. Den ska tillbaka till 100 kr.`, `Faktorn som behövs: 100 / ${100 - p} ≈ ${nd(f, 4)}.`],
    why: `${fac(-p)} · x = 1 ger x = 1 / ${fac(-p)} ≈ ${nd(f, 4)}, alltså en ökning med ${pct(ans)}. Ökningen räknas på det lägre värdet, så det behövs fler procent. Vid ett fall på 50 % krävs +100 %.`, sol: pct(ans),
    miss: (v) => (v === p ? 'Samma procent räcker inte: ökningen räknas på det lägre värdet.' : v < p ? 'För lite – ökningen räknas på ett lägre värde.' : null),
    show: showChain(100, p === 75 ? [-50, -50, 100, 100] : p === 50 ? [-50, 100] : p === 20 ? [-20, 25] : p === 25 ? [-25] : p === 10 ? [-10] : [-20, -25]) });
}
function gRepeat() {
  const [p, n] = pick([[10, 3], [20, 2], [-10, 2], [50, 2], [20, 3], [-20, 2]]), f = q(p) ** n, ch = (f - 1) * 100;
  return numT({ prompt: `Ett pris ${wordUp(p)} med <b>${Math.abs(p)} %</b> per år i <b>${n} år</b>. Med hur många procent har det ${p > 0 ? 'ökat' : 'minskat'} totalt? Svara med högst en decimal.`, ans: Math.abs(ch), tol: 0.06, unit: '%', comma: true,
    hints: ['Varje år multipliceras priset med samma faktor.', `Faktorn är ${fac(p)} varje år, alltså ${fac(p)}${sup(n)} totalt.`, `${fac(p)}${sup(n)} = ${nd(f, 4)}.`],
    why: `${fac(p)}${sup(n)} = ${nd(f, 4)}, alltså ${p > 0 ? 'en ökning' : 'en minskning'} med ${pct(Math.abs(ch))}. ${p > 0 ? 'Mer' : 'Mindre'} än ${n} · ${Math.abs(p)} % = ${Math.abs(n * p)} %, eftersom varje steg räknas på det nya priset.`, sol: pct(Math.abs(ch)),
    miss: (v) => (v === Math.abs(n * p) ? `${n} · ${Math.abs(p)} % = ${Math.abs(n * p)} % – men varje år räknas på det nya priset.` : null),
    show: showChain(100, Array(n).fill(p)) });
}
function gAlways() {
  return choiceT({ prompt: 'Påstående: <i>»Höjer man ett pris med x % och sänker sedan med lika många procent, blir priset <b>alltid lägre</b> än från början (om x &gt; 0).»</i> Stämmer det?',
    options: ['Ja, alltid: (1 + x)(1 − x) = 1 − x², som är mindre än 1', { t: 'Nej – det beror på om man höjer eller sänker först', miss: 'Ordningen spelar ingen roll: a · b = b · a.' }, { t: 'Nej – ibland blir det exakt som från början', miss: 'Bara om x = 0, alltså ingen förändring alls.' }, { t: 'Bara om x är större än 50 %', miss: 'Testa x = 10 %: 1,1 · 0,9 = 0,99.' }],
    hints: ['Testa några värden på x: 10 %, 20 %, 50 %.', 'Skriv det med faktorer: (1 + x)(1 − x), där x är ett decimaltal.', 'Multiplicera ut: (1 + x)(1 − x) = 1 − x + x − x² = ?'],
    why: '(1 + x)(1 − x) = 1 − x². Eftersom x² är positivt när x ≠ 0 blir produkten alltid mindre än 1. Priset sjunker med x² – med 20 % blir det 0,2² = 0,04, alltså 4 % lägre.',
    show: showChain(100, [20, -20]) });
}
// a chain of steps from the chips that hits an exact target: there is always more than one way
const chainHits = (steps, T) => steps.reduce((a, p) => a * (100 + p), 1) * 100 === T * 100 ** steps.length;
function chainWays(k, T) {
  const ways = new Set();
  const rec = (pre, from) => { if (pre.length === k) { if (chainHits(pre, T)) ways.add(pre.join(',')); return; } for (let i = from; i < CHIPS.length; i++) rec([...pre, CHIPS[i]], i); };
  rec([], 0); return [...ways].map((w) => w.split(',').map(Number));
}
const GOALS = { 3: [{ T: 100, k: 2, text: 'ger <b>exakt samma pris</b> som från början' }, { T: 60, k: 2, text: 'ger en total <b>minskning med exakt 40 %</b>' }, { T: 150, k: 2, text: 'ger en total <b>ökning med exakt 50 %</b>' }],
  4: [{ T: 120, k: 3, text: 'ger en total <b>ökning med exakt 20 %</b>' }, { T: 90, k: 3, text: 'ger en total <b>minskning med exakt 10 %</b>' }, { T: 75, k: 3, text: 'ger en total <b>minskning med exakt 25 %</b>' }] };
function gChainGoal(lv) {
  const g = pick(GOALS[lv >= 4 ? 4 : 3]), ways = chainWays(g.k, g.T), sorted = (s) => [...s].sort((a, b) => CHIPS.indexOf(a) - CHIPS.indexOf(b)).join(',');
  let mine = null;
  return { kind: 'live', prompt: `Utmaning: bygg en kedja med <b>exakt ${g.k} steg</b> som ${g.text}.`,
    model: (m) => m.set({ start: 800, steps: [] }),
    check(s) {
      if (s.steps.length !== g.k) return `Kedjan har ${s.steps.length} steg – den ska ha exakt ${g.k}.`;
      if (!chainHits(s.steps, g.T)) return `${s.steps.map(fac).join(' · ')} = ${nd(s.factor, 4)} – målet är ${nd(g.T / 100, 2)}.`;
      mine = sorted(s.steps); return true;
    },
    target: ways[0],
    reveal: (m) => m.set({ start: 800, steps: ways[0] }, { lock: true }),
    hints: [`Skriv målet som en faktor: ${nd(g.T / 100, 2)}. Kedjans faktorer ska ha den produkten.`, 'Skriv knapparnas faktorer: 1,1 · 1,2 · 1,25 · 1,5 · 2 · 0,9 · 0,8 · 0,75 · 0,5. Vilka par blir enkla att multiplicera?', `Ett par som tar ut varandra: 1,25 · 0,8 = 1 och 2 · 0,5 = 1. ${g.T === 100 ? '' : `Vilken faktor behöver du för ${nd(g.T / 100, 2)}?`}`],
    why: () => { const other = ways.filter((w) => sorted(w) !== mine); return `Din kedja: produkten är ${nd(g.T / 100, 2)}. ${other.length ? `Andra vägar: ${other.slice(0, 3).map((w) => w.map(chipLabel).join(', ')).join(' · ')}.` : ''} Ordningen spelar ingen roll – bara produkten.`; },
    solution: `${ways[0].map(chipLabel).join(', ')}.` };
}

// =========================================================================================
// Station 3: Lånet (straight amortisation, interest, fees and the effective rate)
// =========================================================================================
const showLoan = (st) => (m) => m.set({ fee: 0, ...st });
function gInterest1() {
  const L = pick([20000, 50000, 80000, 100000, 150000, 200000]), r = pick([3, 4, 5, 6, 8, 10]), I = L * r / 100;
  return numT({ prompt: `Du lånar <b>${kr(L)}</b> med <b>${r} %</b> ränta per år. Hur mycket ränta betalar du det <b>första året</b>?`, ans: I, unit: 'kr',
    hints: ['Räntan är en procentsats av skulden.', `1 % av ${kr(L)} är ${kr(L / 100)}.`, `${r} % är ${r} · ${kr(L / 100)}.`],
    why: `${r} % av ${kr(L)} = ${fmt(L)} · ${nd(r / 100, 2)} = ${kr(I)}. Räntan är det lånet kostar – amorteringen är det du betalar tillbaka av själva lånet.`, sol: kr(I),
    miss: (v) => (v === L + I ? 'Det är lånet plus räntan. Frågan gäller bara räntan.' : null), show: showLoan({ loan: Math.min(L, 300000), rate: r, years: 5 }) });
}
function gAmort() {
  const [L, n] = pick([[60000, 3], [120000, 4], [90000, 3], [200000, 5], [150000, 6], [100000, 4], [300000, 10]]);
  return numT({ prompt: `Ett lån på <b>${kr(L)}</b> ska betalas tillbaka med <b>rak amortering</b> på <b>${n} år</b>. Hur mycket amorterar du varje år?`, ans: L / n, unit: 'kr',
    hints: ['Rak amortering betyder att du betalar tillbaka lika mycket av lånet varje år.', 'Hela lånet ska vara betalt efter alla år.', `${fmt(L)} / ${n}.`],
    why: `${fmt(L)} / ${n} = ${kr(L / n)} per år. Räntan kommer till utöver amorteringen.`, sol: kr(L / n),
    miss: (v) => (v === L ? 'Det är hela lånet – det delas upp på åren.' : null), show: showLoan({ loan: L, rate: 5, years: n }) });
}
function loanSet() { const n = pick([2, 4, 5]), k = ri(1, 4); return { n, L: n * k * 10000, r: pick([4, 5, 6, 10]) }; }
function gInterest2() {
  const { n, L, r } = loanSet(), A = L / n, I2 = (L - A) * r / 100;
  return numT({ prompt: `Du lånar <b>${kr(L)}</b> med <b>${r} %</b> ränta och rak amortering på <b>${n} år</b> (en betalning per år). Hur mycket ränta betalar du det <b>andra året</b>?`, ans: I2, unit: 'kr',
    hints: ['Vad är skulden när andra året börjar?', `Efter första året har du amorterat ${kr(A)}. Skulden är ${kr(L - A)}.`, `${r} % av ${kr(L - A)}.`],
    why: `Skulden år 2 är ${fmt(L)} − ${fmt(A)} = ${kr(L - A)}. Räntan: ${fmt(L - A)} · ${nd(r / 100, 2)} = ${kr(I2)}. Räntan blir mindre för varje år, eftersom skulden krymper.`, sol: kr(I2),
    miss: (v) => (v === L * r / 100 ? 'Det är första årets ränta. Efter ett år har du amorterat – skulden är mindre.' : null), show: showLoan({ loan: L, rate: r, years: n }) });
}
function gPay1() {
  const { n, L, r } = loanSet(), A = L / n, I = L * r / 100;
  return numT({ prompt: `Lån: <b>${kr(L)}</b>, <b>${r} %</b> ränta, rak amortering på <b>${n} år</b>, en betalning per år. Hur mycket betalar du totalt det <b>första året</b>?`, ans: A + I, unit: 'kr',
    hints: ['Betalningen består av två delar.', `Amortering: ${fmt(L)} / ${n} = ${kr(A)}.`, `Ränta: ${r} % av ${kr(L)} = ${kr(I)}. Lägg ihop.`],
    why: `Amortering ${kr(A)} + ränta ${kr(I)} = ${kr(A + I)}. Första året är det dyraste, eftersom räntan räknas på hela skulden.`, sol: kr(A + I),
    miss: (v) => (v === I ? 'Det är bara räntan – amorteringen saknas.' : v === A ? 'Det är bara amorteringen – räntan saknas.' : null), show: showLoan({ loan: L, rate: r, years: n }) });
}
function gEff1() {
  const [L, r, F] = pick([[10000, 5, 300], [5000, 6, 100], [20000, 4, 500], [10000, 8, 200], [20000, 5, 400], [5000, 4, 150]]), cost = L * r / 100 + F, eff = 100 * cost / L;
  return numT({ prompt: `Du lånar <b>${kr(L)}</b> i ett år. Räntan är <b>${r} %</b> och du betalar en avgift på <b>${kr(F)}</b> när du betalar tillbaka. Lånets hela kostnad i procent av lånet, per år, kallas <b>effektiv ränta</b>. Hur stor är den?`, ans: eff, tol: 0.06, unit: '%', comma: true,
    hints: ['Vad kostar lånet totalt i kronor?', `Ränta ${kr(L * r / 100)} + avgift ${kr(F)} = ${kr(cost)}.`, `Hur många procent är ${kr(cost)} av ${kr(L)}?`],
    why: `${fmt(cost)} / ${fmt(L)} = ${nd(eff / 100, 4)} = ${pct(eff)}. Den effektiva räntan visar vad lånet verkligen kostar per år, med avgifterna inräknade. Därför är det den man jämför lån med.`, sol: pct(eff),
    miss: (v) => (v === r ? `Det är den nominella räntan – avgiften räknas också.` : null), show: showLoan({ loan: L, rate: r, years: 1, fee: F }) });
}
function gLeast() {
  const n = pick([4, 5, 8]), r = pick([5, 6, 8]);
  return choiceT({ prompt: `Ett lån med <b>rak amortering</b> på ${n} år och ${r} % ränta. Vilket år blir betalningen <b>minst</b>?`,
    options: ['Det sista året', { t: 'Det första året', miss: 'Första året räknas räntan på hela skulden – då är betalningen störst.' }, { t: 'Lika mycket varje år', miss: 'Amorteringen är lika, men räntan räknas på en skuld som krymper.' }, { t: 'Mitt i lånetiden', miss: 'Skulden krymper hela tiden – då krymper räntan hela tiden.' }],
    hints: ['Betalningen = amortering + ränta. Vilken del ändras?', 'Amorteringen är lika stor varje år. Räntan räknas på skulden.', 'När är skulden minst?'],
    why: 'Amorteringen är lika varje år, men räntan räknas på skulden – och skulden är minst det sista året. Därför sjunker betalningen år för år.', show: showLoan({ loan: 100000, rate: r, years: n }) });
}
function gTotalSteps() {
  const n = pick([3, 4]), L = n * ri(1, 3) * 10000, r = pick([4, 5, 6, 10]), A = L / n, ints = Array.from({ length: n }, (_, j) => (L - j * A) * r / 100), tot = ints.reduce((a, b) => a + b, 0);
  const t = { kind: 'steps', prompt: `Lån: <b>${kr(L)}</b>, <b>${r} %</b> ränta, rak amortering på <b>${n} år</b>, en betalning per år. Räkna räntan år för år och sedan den totala räntan.`,
    steps: [...ints.map((I, j) => ({ ask: `Räntan år ${j + 1} (skulden är ${kr(L - j * A)})?`, answer: I, done: `År ${j + 1}: ${fmt(L - j * A)} · ${nd(r / 100, 2)} = ${kr(I)}`,
      miss: (v) => (v === L * r / 100 && j ? 'Det är första årets ränta – skulden har minskat.' : `${r} % av ${kr(L - j * A)}.`) })),
    { ask: 'Hur mycket ränta betalar du totalt?', answer: tot, done: `Totalt: ${ints.map(fmt).join(' + ')} = ${kr(tot)}`, miss: () => 'Lägg ihop alla årens ränta.' }],
    hints: [`Amorteringen är ${fmt(L)} / ${n} = ${kr(A)} per år. Skulden minskar med så mycket varje år.`, `Skulderna är ${Array.from({ length: n }, (_, j) => fmt(L - j * A)).join(', ')} kr.`, () => { const s = t.steps[t._k] || t.steps[n]; return s.ask.includes('totalt') ? `Summera: ${ints.map(fmt).join(' + ')}.` : `${r} % av skulden det året.`; }],
    why: `Total ränta: ${kr(tot)}. Lånet kostar alltså ${kr(tot)} utöver de ${kr(L)} du lånade.`, model: null, show: showLoan({ loan: L, rate: r, years: n }) };
  return t;
}
function gCompare() {
  const L = pick([20000, 50000]), rA = pick([6, 7, 8]), rB = rA - pick([1, 2]); let F; do F = pick([200, 300, 500, 600, 700, 900]); while (L * rB / 100 + F === L * rA / 100);
  const cA = L * rA / 100, cB = L * rB / 100 + F, aWins = cA < cB;
  return choiceT({ prompt: `Du ska låna ${kr(L)} i ett år. <b>Lån A:</b> ${rA} % ränta, inga avgifter. <b>Lån B:</b> ${rB} % ränta och en avgift på ${kr(F)}. Vilket lån är billigast?`,
    options: [aWins ? 'Lån A' : 'Lån B', { t: aWins ? 'Lån B' : 'Lån A', miss: aWins ? 'B har lägre ränta – men räkna med avgiften också.' : 'Räkna ut båda kostnaderna i kronor.' }, { t: 'De kostar lika mycket', miss: 'Räkna ut båda kostnaderna i kronor.' }],
    hints: ['Räkna ut vad varje lån kostar i kronor.', `A: ${rA} % av ${kr(L)} = ${kr(cA)}.`, `B: ${rB} % av ${kr(L)} = ${kr(L * rB / 100)}, plus avgiften ${kr(F)}.`],
    why: `A kostar ${kr(cA)} (effektiv ränta ${pct(100 * cA / L)}). B kostar ${kr(L * rB / 100)} + ${kr(F)} = ${kr(cB)} (effektiv ränta ${pct(100 * cB / L)}). Jämför den effektiva räntan – inte bara den nominella.`,
    show: showLoan({ loan: L, rate: rB, years: 1, fee: Math.min(F, 1200) }) });
}
function gLowerRate() {
  return choiceT({ prompt: 'Påstående: <i>»Ett lån med lägre ränta är <b>alltid</b> billigare.»</i> Stämmer det?',
    options: ['Nej – avgifter kan göra ett lån med lägre ränta dyrare', { t: 'Ja – räntan är det enda som kostar', miss: 'Avgifter (uppläggning, aviavgift) kostar också.' }, { t: 'Ja – om lånebeloppet är lika stort', miss: 'Testa: 10 000 kr, 4 % och 600 kr i avgift kostar 1 000 kr. 9 % utan avgift kostar 900 kr.' }, { t: 'Nej – högre ränta är alltid billigare', miss: 'Utan avgifter är lägre ränta billigare.' }],
    hints: ['Vad mer än räntan kan ett lån kosta?', 'Ett motexempel räcker för att visa att något inte alltid stämmer.', 'Jämför: 10 000 kr i ett år med 4 % ränta + 600 kr avgift, och med 9 % ränta utan avgift.'],
    why: 'Ett motexempel: 10 000 kr i ett år med 4 % ränta och 600 kr avgift kostar 1 000 kr (effektiv ränta 10 %). Med 9 % ränta utan avgift kostar det 900 kr. Därför ska man jämföra den effektiva räntan.',
    show: showLoan({ loan: 10000, rate: 4, years: 1, fee: 600 }) });
}
function gMonthly() {
  const m = pick([1, 2, 1.5]), f = q(m) ** 12, eff = (f - 1) * 100;
  return numT({ prompt: `Ett kreditkort tar <b>${pct(m)} ränta per månad</b> på skulden, och räntan läggs till skulden varje månad. Du betalar ingenting på ett år. Med hur många procent har skulden ökat? Svara med en decimal.`, ans: eff, tol: 0.06, unit: '%', comma: true,
    hints: ['Räntan läggs till varje månad. Hur många gånger på ett år?', `12 gånger: skulden multipliceras med ${fac(m)} tolv gånger.`, `${fac(m)}${sup(12)} ≈ ${nd(f, 4)}. Hur många procent är ökningen?`],
    why: `${fac(m)}${sup(12)} ≈ ${nd(f, 4)}, alltså en ökning med ${pct(eff)} per år – mer än 12 · ${nd(m)} % = ${nd(12 * m)} %. Räntan får ränta varje månad. Den effektiva räntan är därför högre än den nominella årsräntan ${nd(12 * m)} %.`, sol: pct(eff),
    miss: (v) => (near(v, 12 * m, 0.06) ? `Det är 12 · ${nd(m)} % – men räntan läggs till varje månad, så den växer på sig själv.` : null) });
}
function gTotalFormula() {
  const [L, n, r] = pick([[100000, 10, 5], [200000, 8, 4], [120000, 10, 6], [300000, 10, 4], [100000, 4, 8]]), A = L / n, sumDebt = n * (L + A) / 2, tot = sumDebt * r / 100;
  return numT({ prompt: `Ett lån på <b>${kr(L)}</b> betalas med rak amortering på <b>${n} år</b>, <b>${r} %</b> ränta, en betalning per år. Hur mycket ränta betalar du <b>totalt</b>? Leta efter ett mönster – du behöver inte räkna varje år för sig.`, ans: tot, unit: 'kr',
    hints: [`Skulden minskar med ${kr(A)} varje år. Vilka skulder betalar du ränta på?`, `Du betalar ränta på ${fmt(L)}, ${fmt(L - A)}, …, ${fmt(A)}. Para ihop första och sista, andra och näst sista … Varje par blir lika stort.`, `Summan av skulderna: ${n} · (${fmt(L)} + ${fmt(A)}) / 2 = ${fmt(sumDebt)}. Ta ${r} % av den.`],
    why: `Skulderna bildar en talföljd som minskar lika mycket varje år. Summan: ${n} · (${fmt(L)} + ${fmt(A)}) / 2 = ${fmt(sumDebt)}. Total ränta: ${r} % av ${fmt(sumDebt)} = ${kr(tot)}. Det är samma sak som ${r} % · ${fmt(L)} · (${n} + 1) / 2.`, sol: kr(tot),
    miss: (v) => (v === L * r / 100 * n ? 'Det vore om skulden aldrig minskade. Men du amorterar varje år.' : v === L * r / 100 * n / 2 ? 'Nästan! Men skulden når aldrig noll när du betalar ränta – sista året är skulden en hel amortering.' : null),
    show: showLoan({ loan: L, rate: r, years: n }) });
}
function gLoanGoal(lv) {
  const G4 = lv >= 4, maxCost = G4 ? 10000 : 20000, minRate = G4 ? 4 : 5, minYears = G4 ? 1 : 3;
  const cost = (r, n) => r / 100 * 100000 * (n + 1) / 2 + 600 * n;
  const ways = []; for (let r = minRate; r <= 20; r += 0.5) for (let n = minYears; n <= 10; n++) if (cost(r, n) < maxCost) ways.push([r, n]);
  let mine = null;
  return { kind: 'live', prompt: `Utmaning: ett lån på <b>${kr(100000)}</b> med en avgift på <b>${kr(600)} per år</b>. Lånets kostnad (ränta + avgifter) ska bli <b>under ${kr(maxCost)}</b>. Räntan är minst ${minRate} %${minYears > 1 ? ` och lånet löper minst ${minYears} år` : ''}. Hitta en kombination av ränta och antal år.`,
    model: (m) => m.set({ loan: 100000, rate: 10, years: 6, fee: 600 }, { lock: ['loan', 'fee'] }),
    check(s) {
      if (s.rate < minRate) return `Räntan ska vara minst ${minRate} %.`;
      if (s.years < minYears) return `Lånet ska löpa minst ${minYears} år.`;
      if (s.cost >= maxCost) return `Kostnaden är ${kr(s.cost)} – den ska vara under ${kr(maxCost)}.`;
      mine = [s.rate, s.years]; return true;
    },
    target: { rate: ways[ways.length - 1][0], years: ways[ways.length - 1][1] },
    reveal: (m) => m.set({ loan: 100000, rate: ways[0][0], years: ways[0][1], fee: 600 }, { lock: ['loan', 'fee'] }),
    hints: ['Två saker gör lånet dyrare: hög ränta och lång tid. Vilken kan du ändra mest på?', `Kostnaden = ränta + ${kr(600)} · antal år. Räntan blir mindre om lånet är kort.`, `Testa ${minRate} % och ${minYears} år, och öka sedan en sak i taget.`],
    why: () => { const other = ways.filter(([r, n]) => !(mine && r === mine[0] && n === mine[1])); const longest = Math.max(...ways.map(([, n]) => n)), highest = Math.max(...ways.map(([r]) => r));
      return `Det finns ${ways.length} kombinationer i modellen som klarar det${other.length ? `, till exempel ${pct(other[0][0])} i ${other[0][1]} år eller ${pct(other[other.length - 1][0])} i ${other[other.length - 1][1]} år` : ''}. Längst tid: ${longest} år. Högsta ränta: ${pct(highest)}. Kort tid och låg ränta drar båda ned kostnaden.`; },
    solution: `${pct(ways[0][0])} i ${ways[0][1]} år.` };
}

// =========================================================================================
// Station 4: Köpkraften (inflation and real value)
// =========================================================================================
const showPow = (st) => (m) => m.set({ rate: 0, ...st });
function gPrice1() {
  const [P, i] = pick([[50, 10], [200, 2], [80, 5], [500, 3], [40, 5], [20, 10], [300, 2]]), A = P * q(i);
  return numT({ prompt: `En vara kostar ${kr(P)}. Inflationen är <b>${i} %</b> på ett år, och varan blir lika mycket dyrare. Vad kostar den efter ett år?`, ans: A, tol: 0.01, unit: 'kr', comma: true,
    hints: ['Inflation betyder att priserna stiger med en viss procent.', `${i} % av ${kr(P)} är ${nd(P * i / 100, 2)} kr.`, `${fmt(P)} · ${fac(i)}.`],
    why: `${fmt(P)} · ${fac(i)} = ${nd(A, 2)} kr. Samma 100-lapp räcker alltså till lite mindre än förut.`, sol: `${nd(A, 2)} kr`,
    miss: (v) => (near(v, P * i / 100, 0.001) ? 'Det är prisökningen – vad kostar varan nu?' : null), show: showPow({ infl: i, years: 1 }) });
}
function gMeaning() {
  return choiceT({ prompt: 'Vad betyder det att inflationen i ett land är 5 % under ett år?',
    options: ['Priserna har i genomsnitt stigit med 5 %, så varje krona räcker till mindre', { t: 'Alla priser har stigit med exakt 5 %', miss: 'Inflationen är ett genomsnitt – vissa priser stiger mer, andra mindre eller sjunker.' }, { t: 'Pengarna på ditt konto har blivit 5 % färre', miss: 'Antalet kronor är detsamma – men de räcker till mindre.' }, { t: 'Lönerna har sjunkit med 5 %', miss: 'Inflationen handlar om priser, inte om löner.' }],
    hints: ['Inflation handlar om priser.', 'Statistiker följer priset på en korg av vanliga varor och tjänster.', 'Om korgen blir dyrare – vad händer med vad din krona räcker till?'],
    why: 'Inflation är hur mycket priserna stiger i genomsnitt, mätt med en korg av varor och tjänster. När priserna stiger räcker varje krona till mindre: pengarnas köpkraft sjunker.' });
}
function gTarget() {
  return choiceT({ prompt: 'Riksbanken försöker styra inflationen i Sverige mot ett mål. Vilket?',
    options: ['Ungefär 2 % per år', { t: '0 % – priserna ska stå still', miss: 'Målet är inte noll, utan en låg och stabil ökning.' }, { t: 'Att priserna ska sjunka varje år', miss: 'Sjunkande priser (deflation) försöker man undvika.' }, { t: 'Ungefär 10 % per år', miss: 'Det vore hög inflation – priserna skulle fördubblas på ungefär 7 år.' }],
    hints: ['Målet är en låg men inte noll inflation.', 'Det är ett ensiffrigt tal.', 'Tumregeln: med målet fördubblas priserna på ungefär 36 år.'],
    why: 'Riksbankens mål är att inflationen ska vara 2 % per år. Låg och förutsägbar inflation gör det lättare för hushåll och företag att planera. Med 2 % per år fördubblas priserna på ungefär 35 år.', show: showPow({ infl: 2, years: 36 }) });
}
function gPrice2() {
  const i = pick([2, 4, 5, 10]), A = 1000 * q(i) ** 2;
  return numT({ prompt: `En korg varor kostar ${kr(1000)}. Inflationen är <b>${i} %</b> per år i <b>två år</b>. Vad kostar korgen efter två år? Avrunda till hela kronor.`, ans: Math.round(A), tol: 0.51, unit: 'kr',
    hints: ['Andra årets prisökning räknas på det nya priset.', `Efter ett år: ${nd(1000 * q(i), 2)} kr.`, `1 000 · ${fac(i)}${sup(2)}.`],
    why: `1 000 · ${fac(i)}${sup(2)} = ${nd(A, 2)} kr. Precis som ränta på ränta – fast det är priserna som växer.`, sol: `${nd(A, 2)} kr`,
    miss: (v) => (v === 1000 + 20 * i ? 'Det vore om andra året räknades på det gamla priset. Inflationen räknas på det nya.' : null), show: showPow({ infl: i, years: 2 }) });
}
function gPower() {
  const [x, ans, lab] = pick([[25, 80, '80 %'], [100, 50, '50 %'], [60, 62.5, '62,5 %'], [50, 66.7, 'ungefär 67 %']]);
  return choiceT({ prompt: `Priserna har stigit med <b>${x} %</b> sedan förra året, men du har kvar samma 1 000 kr. Hur stor del av det du kunde köpa förut kan du köpa nu?`,
    options: [lab, { t: `${100 - x > 0 ? 100 - x : 0} %`, miss: `Du drog av procenten. Men 1 000 kr ska delas med ${fac(x)} – ökningen räknas på det gamla priset.` }, { t: '100 % – det är ju samma pengar', miss: 'Samma antal kronor, men varje sak kostar mer.' }, { t: `${100 + x} %`, miss: 'Pengarna räcker till mindre, inte mer.' }].filter((o, k, a) => a.findIndex((p) => (p.t || p) === (o.t || o)) === k),
    hints: ['Det som kostade 1 000 kr kostar nu mer. Hur mycket?', `Det kostar nu 1 000 · ${fac(x)} = ${fmt(1000 * q(x))} kr.`, `Du har 1 000 kr. Hur stor del är det av ${fmt(1000 * q(x))} kr?`],
    why: `1 000 / ${fmt(1000 * q(x))} = 1 / ${fac(x)} ≈ ${nd(1 / q(x), 3)}, alltså ${lab}. Köpkraften sjunker – men inte med ${x} %, eftersom man delar med ${fac(x)} i stället för att dra av.`, show: showPow({ infl: x === 100 ? 10 : 5, years: x === 100 ? 7 : 5 }) });
}
function gSlower() {
  return choiceT({ prompt: 'Inflationen sjunker från 5 % till 2 %. Vad händer med priserna?',
    options: ['De fortsätter att stiga, men långsammare', { t: 'De sjunker', miss: 'Inflationen är fortfarande positiv – priserna stiger med 2 %.' }, { t: 'De står still', miss: 'Det vore 0 % inflation.' }, { t: 'De går tillbaka till hur de var förut', miss: 'Priserna går inte tillbaka – de stiger bara långsammare.' }],
    hints: ['Inflationen är hur fort priserna ökar – inte hur höga de är.', 'Jämför med en bil som saktar in från 50 till 20 km/h. Kör den baklänges?', 'Med 2 % inflation: blir en vara dyrare eller billigare?'],
    why: 'Inflationen är förändringstakten. När den sjunker från 5 % till 2 % stiger priserna fortfarande – bara långsammare. Priserna sjunker först om inflationen blir negativ (deflation).', show: showPow({ infl: 2, years: 10 }) });
}
const REAL = [[1, 5], [3, 5], [6, 4], [5, 2], [2, 6], [4, 1]];
function gReal() {
  const [r, i] = pick(REAL), f = q(r) / q(i), real = (f - 1) * 100;
  return numT({ prompt: `Du har pengar på ett konto med <b>${r} %</b> ränta. Inflationen är <b>${i} %</b>. Med hur många procent ändras det du kan <b>köpa</b> för pengarna på ett år? Svara med en decimal – med minus (±) om det minskar.`, ans: real, tol: 0.06, unit: '%', comma: true, minus: true,
    hints: ['Två saker växer: pengarna och priserna. Vilken växer mest?', `Pengarna multipliceras med ${fac(r)}, priserna med ${fac(i)}.`, `Köpkraften: ${fac(r)} / ${fac(i)} ≈ ${nd(f, 4)}.`],
    why: `${fac(r)} / ${fac(i)} ≈ ${nd(f, 4)}, alltså ${real > 0 ? '+' : '−'}${pct(Math.abs(real))}. Det kallas <b>realränta</b>: räntan när inflationen är borträknad. ${r} − ${i} = ${r - i} är en bra uppskattning, men den exakta får man genom att dela.`, sol: `${real > 0 ? '+' : '−'}${pct(Math.abs(real))}`,
    miss: (v) => (near(v, -real, 0.06) ? 'Tecknet: kan du köpa mer eller mindre än förut?' : near(v, r - i, 0.001) ? `${r} − ${i} är en bra uppskattning – men exakt måste du dela: ${fac(r)} / ${fac(i)}.` : null),
    show: showPow({ infl: i, rate: r, years: 10 }) });
}
function gWage() {
  const [s, i] = pick([[3, 5], [4, 2], [2, 5], [6, 3]]), f = q(s) / q(i), real = (f - 1) * 100;
  return numT({ prompt: `Lönen höjs med <b>${s} %</b>, men priserna stiger med <b>${i} %</b>. Med hur många procent ändras det lönen räcker till (<b>reallönen</b>)? En decimal, med minus (±) om den minskar.`, ans: real, tol: 0.06, unit: '%', comma: true, minus: true,
    hints: ['Lönen och priserna växer var för sig. Vad räcker lönen till?', `Lönen · ${fac(s)}, priserna · ${fac(i)}.`, `${fac(s)} / ${fac(i)} ≈ ${nd(f, 4)}.`],
    why: `${fac(s)} / ${fac(i)} ≈ ${nd(f, 4)}: reallönen ${real > 0 ? 'ökar' : 'minskar'} med ${pct(Math.abs(real))}. Fler kronor betyder inte alltid mer att handla för.`, sol: `${real > 0 ? '+' : '−'}${pct(Math.abs(real))}`,
    miss: (v) => (near(v, -real, 0.06) ? 'Tecknet: räcker lönen till mer eller mindre?' : near(v, s - i, 0.001) ? `${s} − ${i} är en uppskattning – exakt: ${fac(s)} / ${fac(i)}.` : null), show: showPow({ infl: i, rate: s, years: 10 }) });
}
function gKeepUp() {
  const p = pick([8, 5, 10]);
  return choiceT({ prompt: `Priserna stiger med ${p} % på ett år. Med hur mycket måste din lön stiga för att den ska räcka till <b>exakt lika mycket</b> som förut?`,
    options: [`Exakt ${p} %`, { t: `Mer än ${p} %`, miss: `Lönen och priserna multipliceras med samma faktor ${fac(p)} – kvoten blir 1.` }, { t: `Mindre än ${p} %`, miss: 'Då växer priserna fortare än lönen.' }, { t: `${2 * p} %`, miss: 'Det vore för mycket – då räcker lönen till mer.' }],
    hints: ['Vad räcker lönen till? Lön delat med pris.', `Priserna · ${fac(p)}. Vad ska lönen multipliceras med för att kvoten ska bli densamma?`, `(lön · x) / (pris · ${fac(p)}) = lön / pris om x = ?`],
    why: `Om både lönen och priserna multipliceras med ${fac(p)} blir kvoten lön / pris oförändrad. Jämför med en aktie som fallit ${p} %: där krävs mer än ${p} % för att komma tillbaka, eftersom ökningen räknas på ett lägre värde. Här växer båda från samma läge.` });
}
function gInflDouble() {
  const i = pick([2, 3, 4]), n0 = firstYearTo(2, i), r72 = 72 / i;
  return numT({ prompt: `Inflationen är <b>${i} %</b> varje år. Ungefär hur många år tar det innan priserna har <b>fördubblats</b>? Svara med ett heltal.`, ans: n0,
    ok: (v) => Math.abs(v - r72) <= 1 || Math.abs(v - n0) <= 1,
    hints: ['Det är samma matematik som ränta på ränta.', 'Tumregeln för fördubbling: 72 delat med procentsatsen.', `72 / ${i} = ${r72}.`],
    why: `Tumregeln: 72 / ${i} = ${r72} år. Exakt: ${fac(i)}${sup(n0 - 1)} ≈ ${nd(q(i) ** (n0 - 1), 4)} och ${fac(i)}${sup(n0)} ≈ ${nd(q(i) ** n0, 4)}. ${i === 2 ? 'Med Riksbankens mål på 2 % kostar alltså allt dubbelt så mycket på ungefär 35 år – ungefär när du är 50.' : ''}`, sol: `Ungefär ${r72} år.`,
    miss: (v) => (v === 100 / i ? 'Det vore om priserna steg lika många kronor varje år. Men de stiger med procent på ett allt högre pris.' : null), show: showPow({ infl: i, years: n0 }) });
}
function gAvg() {
  const [a, b] = pick([[100, 121], [100, 144], [64, 100], [80, 100], [81, 100], [100, 169]]), x = Math.sqrt(b / a), ans = (x - 1) * 100, half = (b / a - 1) * 50;
  return numT({ prompt: `Ett pris har gått från <b>${a} kr</b> till <b>${b} kr</b> på två år. Det ökade med <b>samma procent båda åren</b>. Hur många procent per år? Svara med högst en decimal.`, ans, tol: 0.06, unit: '%', comma: true,
    hints: ['Kalla den årliga faktorn x. Vad är priset efter två år?', `${a} · x · x = ${b}, alltså x² = ${nd(b / a, 4)}.`, `x = √${nd(b / a, 4)} ≈ ${nd(x, 4)}.`],
    why: `x² = ${b} / ${a} = ${nd(b / a, 4)}, så x = √${nd(b / a, 4)} ≈ ${nd(x, 4)}: ${pct(ans)} per år. Kontroll: ${a} · ${nd(x, 4)}${sup(2)} ≈ ${nd(a * x * x, 1)}. Att dela den totala ökningen på två (${pct(half)}) ger för mycket, eftersom andra året räknas på ett högre pris.`, sol: pct(ans),
    miss: (v) => (near(v, half, 0.06) ? 'Du delade den totala ökningen på två år – men andra året räknas på det högre priset.' : null) });
}
function gMattress() {
  const n = pick([10, 20, 30]), v = 1000 / q(2) ** n, simple = 1000 * (1 - 0.02 * n), r10 = (x) => `ca ${kr(Math.round(x / 10) * 10)}`;
  return choiceT({ prompt: `Du gömmer 1 000 kr i en låda i <b>${n} år</b>. Inflationen är 2 % per år. Ungefär vad är pengarna värda <b>i dagens priser</b> när du tar fram dem?`,
    options: [r10(v), { t: r10(simple), miss: 'Du drog av 2 % av 1 000 kr varje år. Men varje år delas värdet med 1,02.' }, { t: '1 000 kr – det är samma sedlar', miss: 'Samma antal kronor – men de räcker till mindre.' }, { t: r10(1000 * q(2) ** n), miss: 'Så mycket kostar det som kostade 1 000 kr i dag. Pengarnas värde är tvärtom mindre.' }],
    hints: ['Priserna stiger varje år. Vad kostar det som kostar 1 000 kr i dag om ' + n + ' år?', `Det kostar 1 000 · 1,02${sup(n)} ≈ ${kr(1000 * q(2) ** n)}.`, `Dina 1 000 kr räcker till 1 000 / ${nd(q(2) ** n, 3)} av det.`],
    why: `1 000 / 1,02${sup(n)} ≈ ${kr(v)}. Pengarna har tappat ${nd(100 - v / 10, 0)} % av sin köpkraft, fast inget togs ur lådan.`, show: showPow({ infl: 2, years: n }) });
}

// =========================================================================================
// Station 5: Sparplanen (open challenges with more than one route)
// =========================================================================================
function gShare(lv) {
  const D = pick([6000, 12000, 3600]), r = pick([5, 7]), n = lv >= 2 ? pick([30, 40]) : pick([10, 20]), F = Math.round(fv(0, D, r, n)), int = F - D * n;
  if (lv >= 2) {
    const share = 100 * int / F;
    return numT({ prompt: `Du sparar <b>${kr(D)} per år</b> (${fmt(D / 12)} kr i månaden) i <b>${n} år</b> med ${r} % ränta. Slutsumman blir <b>${kr(F)}</b>. Hur många procent av slutsumman är <b>ränta</b>? Svara i hela procent.`, ans: Math.round(share), tol: 1, unit: '%',
      hints: ['Hur mycket har du själv satt in?', `${n} · ${fmt(D)} = ${kr(D * n)} – resten är ränta.`, `Räntan: ${fmt(F)} − ${fmt(D * n)} = ${kr(int)}. Hur stor andel av ${kr(F)} är det?`],
      why: `Insatt: ${kr(D * n)}. Ränta: ${kr(int)}, alltså ${nd(share, 0)} % av ${kr(F)}. Efter lång tid är det mesta av pengarna ränta – det är exponentiell tillväxt.`, sol: `${nd(share, 0)} %`,
      miss: (v) => (near(v, 100 * int / (D * n), 1) ? 'Du jämförde räntan med det du satte in. Frågan gäller andelen av slutsumman.' : null),
      show: (m) => m.set({ start: 0, dep: D, rate: r, years: n }) });
  }
  return numT({ prompt: `Du sparar <b>${kr(D)} per år</b> i <b>${n} år</b> med ${r} % ränta. Slutsumman blir <b>${kr(F)}</b>. Hur mycket av den är <b>ränta</b>?`, ans: int, unit: 'kr',
    hints: ['Hur mycket har du själv satt in?', `${n} år · ${kr(D)}.`, `${fmt(F)} − ${fmt(D * n)}.`],
    why: `Insatt: ${n} · ${fmt(D)} = ${kr(D * n)}. Resten, ${kr(int)}, är ränta.`, sol: kr(int),
    miss: (v) => (v === D * n ? 'Det är det du satte in. Hur mycket är ränta?' : null), show: (m) => m.set({ start: 0, dep: D, rate: r, years: n }) });
}
// an open goal: any setting of the model that meets the conditions is right; afterwards another route is shown
const PGOALS = {
  1: [{ text: 'Nå <b>minst 20 000 kr</b> efter <b>5 år</b>. Räntan får vara högst 4 %.', test: (s) => (s.years !== 5 ? 'Det ska vara exakt 5 år.' : s.rate > 4 ? 'Högst 4 % ränta.' : s.final < 20000 ? `Bara ${kr(s.final)}.` : true), start: { start: 0, dep: 0, rate: 2, years: 5 }, sol: () => ({ start: 17000, dep: 0, rate: 4, years: 5 }) },
    { text: 'Nå <b>minst 50 000 kr</b> på <b>högst 10 år</b> utan startbelopp. Räntan får vara högst 5 %.', lock: ['start'], test: (s) => (s.years > 10 ? 'Högst 10 år.' : s.rate > 5 ? 'Högst 5 % ränta.' : s.final < 50000 ? `Bara ${kr(s.final)}.` : true), start: { start: 0, dep: 1200, rate: 3, years: 10 }, sol: () => ({ start: 0, dep: 4800, rate: 5, years: 10 }) }],
  2: [{ text: 'Nå <b>minst 100 000 kr</b>. Räntan får vara högst 6 %, tiden högst 15 år, och du får sätta in <b>högst 60 000 kr totalt</b> (start + alla insättningar).', test: (s) => (s.rate > 6 ? 'Högst 6 % ränta.' : s.years > 15 ? 'Högst 15 år.' : s.start + s.dep * s.years > 60000 ? `Du sätter in ${kr(s.start + s.dep * s.years)} – högst 60 000 kr.` : s.final < 100000 ? `Bara ${kr(s.final)}.` : true), start: { start: 0, dep: 2400, rate: 4, years: 15 }, sol: () => ({ start: 20000, dep: 2400, rate: 6, years: 15 }) },
    { text: 'Nå <b>minst 200 000 kr</b> på <b>högst 20 år</b>. Räntan får vara högst 5 % och du får spara <b>högst 6 000 kr per år</b>.', test: (s) => (s.rate > 5 ? 'Högst 5 % ränta.' : s.years > 20 ? 'Högst 20 år.' : s.dep > 6000 ? 'Högst 6 000 kr per år.' : s.final < 200000 ? `Bara ${kr(s.final)}.` : true), start: { start: 0, dep: 2400, rate: 3, years: 20 }, sol: () => ({ start: 0, dep: 6000, rate: 5, years: 20 }) }],
  3: [{ text: `Spara <b>högst 2 400 kr per år</b> (200 kr i månaden) utan startbelopp, med <b>högst 8 %</b> ränta. Nå <b>minst 100 000 kr</b> på <b>så få år som möjligt</b>.`, lock: ['start'], best: () => { let n = 1; while (fv(0, 2400, 8, n) < 100000) n++; return n; },
    test(s) { const nb = this.best(); return s.dep > 2400 ? 'Högst 2 400 kr per år.' : s.rate > 8 ? 'Högst 8 % ränta.' : s.final < 100000 ? `Bara ${kr(s.final)}.` : s.years > nb ? 'Det går – men går det på färre år?' : true; }, start: { start: 0, dep: 1200, rate: 4, years: 30 }, sol() { return { start: 0, dep: 2400, rate: 8, years: this.best() }; } }],
  4: [{ text: 'Bli <b>miljonär på 40 år</b> med 7 % ränta, utan startbelopp – med <b>så liten insättning per år som möjligt</b>.', lock: ['start', 'rate', 'years'], best: () => { let d = 0; while (fv(0, d, 7, 40) < 1e6) d += 1200; return d; },
    test(s) { const db = this.best(); return s.final < 1e6 ? `Bara ${kr(s.final)}.` : s.dep > db ? 'Det går – men räcker det med mindre?' : true; }, start: { start: 0, dep: 12000, rate: 7, years: 40 }, sol() { return { start: 0, dep: this.best(), rate: 7, years: 40 }; } },
    { text: 'Nå <b>minst 200 000 kr</b> på 20 år med 5 % ränta när du sparar <b>3 600 kr per år</b>. Vilket är det <b>minsta startbeloppet</b> (i hela tusental) som räcker?', lock: ['dep', 'rate', 'years'], best: () => { let S = 0; while (fv(S, 3600, 5, 20) < 200000) S += 1000; return S; },
      test(s) { const sb = this.best(); return s.final < 200000 ? `Bara ${kr(s.final)}.` : s.start > sb ? 'Det går – men räcker det med ett mindre startbelopp?' : true; }, start: { start: 50000, dep: 3600, rate: 5, years: 20 }, sol() { return { start: this.best(), dep: 3600, rate: 5, years: 20 }; } }],
};
function gPlanGoal(lv) {
  const g = pick(PGOALS[lv]);
  return { kind: 'live', prompt: `Utmaning: ${g.text}`,
    model: (m) => m.set(g.start, { lock: g.lock || [] }),
    check: (s) => g.test(s),
    target: g.sol(),
    reveal: (m) => m.set(g.sol(), { lock: g.lock || [] }),
    hints: ['Vilka reglage hjälper mest? Testa att ändra ett i taget.', g.best ? 'Gå åt det håll villkoret säger tills det precis slutar räcka – ta då ett steg tillbaka.' : 'Tid och ränta gör mest nytta tillsammans: ränta på ränta behöver tid.', g.best ? `Svaret: ${lv === 3 ? `${g.best()} år` : g.lock.includes('rate') ? `${kr(g.best())} per år` : `${kr(g.best())} i start`}. Ställ in det och kontrollera.` : 'Ett stort startbelopp får växa längst – men ofta räcker en jämn insättning varje år.'],
    why: () => (lv === 3 ? `Med 2 400 kr per år och 8 % tar det ${g.best()} år: ${kr(fv(0, 2400, 8, g.best() - 1))} efter ${g.best() - 1} år och ${kr(fv(0, 2400, 8, g.best()))} efter ${g.best()} år. Högsta tillåtna sparande och ränta ger kortast tid.`
      : lv === 4 && g.lock.includes('rate') ? `${kr(g.best())} per år (${fmt(g.best() / 12)} kr i månaden) räcker: ${kr(fv(0, g.best(), 7, 40))}. Du sätter in ${kr(g.best() * 40)} – resten, ${kr(fv(0, g.best(), 7, 40) - g.best() * 40)}, är ränta.`
        : lv === 4 ? `Minsta startbeloppet är ${kr(g.best())}: det ger ${kr(fv(g.best(), 3600, 5, 20))}. Med ${kr(g.best() - 1000)} blir det ${kr(fv(g.best() - 1000, 3600, 5, 20))}.`
          : 'Det fungerar! Det finns flera vägar: ett större startbelopp, en högre insättning, längre tid eller högre ränta – och de går att byta mot varandra.'),
    solution: 'Modellen visar en möjlig lösning.' };
}
function gAliBea(lv) {
  const r = lv >= 4 ? 6 : pick([7, 8]), D = 12000, A = fv(0, D, r, 10) * q(r) ** 40, B = fv(0, D, r, 40), aliWins = A > B;
  const prompt = `Ali sparar ${kr(D)} per år från 15 till 25 år (10 år) och slutar sedan. Bea börjar vid 25 och sparar ${kr(D)} per år i 40 år. Båda får <b>${r} %</b> ränta. Vem har mest vid 65?${lv >= 4 ? ' (Vid 8 % har Ali mest. Gäller det även här?)' : ''}`;
  return choiceT({ prompt,
    options: [aliWins ? 'Ali – trots att han satte in en fjärdedel så mycket' : 'Bea – vid den här räntan hinner Alis försprång inte ikapp', { t: aliWins ? 'Bea – hon satte in fyra gånger så mycket' : 'Ali – tidig start vinner alltid', miss: aliWins ? 'Alis pengar har haft 40 extra år att växa.' : 'Inte alltid – det beror på räntan. Räkna!' }, { t: 'Ungefär lika mycket', miss: `Räkna: det skiljer ${kr(Math.abs(A - B))}.` }],
    hints: ['Vem har satt in mest? Vems pengar har växt längst?', `Ali har ${kr(fv(0, D, r, 10))} vid 25. Sedan växer det i 40 år: · ${fac(r)}${sup(40)} ≈ ${nd(q(r) ** 40, 2)}.`, `Ali vid 65: ≈ ${kr(A)}. Bea har satt in i 40 år – använd modellen eller räkna.`],
    why: `Ali: ${kr(D * 10)} insatt → ${kr(A)}. Bea: ${kr(D * 40)} insatt → ${kr(B)}. ${aliWins ? 'Tid slår belopp: Alis tidiga pengar får ränta på ränta i 50 år.' : `Vid ${r} % räcker inte Alis försprång. Vid 7 % och 8 % vinner Ali – det beror alltså på räntan. Ett exempel bevisar inte att något alltid gäller.`}`,
    show: (m) => m.set({ start: 0, dep: D, rate: r, years: 40 }) });
}

// =========================================================================================
// The stations
// =========================================================================================
const LEARN = {
  ranta: 'räkna med ränta på ränta, skriva tillväxten med förändringsfaktor i potensform och uppskatta fördubblingstiden med tumregeln om 72 (MA.7-9.5.3, MA.7-9.5.5).',
  kedja: 'använda förändringsfaktorer i flera steg, räkna baklänges från ett nytt pris och förklara varför procent i flera steg inte kan läggas ihop (MA.7-9.5.3).',
  lan: 'räkna ränta och amortering på ett lån, jämföra lån med effektiv ränta och hitta mönstret i den totala räntan (MA.7-9.5.3, SH.7-9.2.1).',
  kopkraft: 'förklara inflation och köpkraft, räkna realränta och reallön och se att priser växer exponentiellt (MA.7-9.5.3, SH.7-9.2.1).',
  plan: 'planera ett sparande med en matematisk modell, pröva olika vägar till samma mål och värdera dem (MA.7-9.6.3, MA.7-9.5.5).',
  quiz: 'kombinera ränta, förändringsfaktorer, lån och inflation i blandade problem (MA.7-9.5.3, MA.7-9.6.3).',
};
const ex4 = 10000 * (q(4) ** 30 - 1), ex8 = 10000 * (q(8) ** 30 - 1);
const exPow = (q(2) / q(4)) ** 20;
const exF = fv(0, 6000, 7, 40), exShare = 100 * (exF - 240000) / exF;
let M = {};
const G = game({ id: 'rantesnurran', stations: [
  { id: 'ranta', max: 7, start: () => round({ sid: 'ranta', model: M.ranta, learned: LEARN.ranta,
    discuss: 'Varför kan det löna sig att börja spara tidigt, även med små belopp? Och vad kan tala emot att spara allt?',
    gens: { 1: [gOneYear, gTwoYears], 2: [gExpr, gEstimate, gDouble, gLastYear], 3: [gHeadStart, gFirstOver, gLowestRate], 4: [gHalfTime, gRateFromDouble, gTortoise, gLowestRate] },
    explore: { text: 'Staplarna visar kontot år för år. Den fyllda delen är pengar du satt in, den randiga är ränta. Ändra reglagen – och tryck <b>Jämför med enkel ränta</b> för att se vad ränta på ränta gör.',
      q: `Du har 10 000 kr i 30 år. Om räntan är <b>8 %</b> i stället för <b>4 %</b> – hur mycket mer <b>ränta</b> i kronor får du?`, options: ['Ungefär fyra gånger så mycket', 'Ungefär dubbelt så mycket', 'Ungefär 1,5 gånger så mycket', 'Lika mycket'],
      why: `Med 4 % ger räntan ${kr(ex4)}, med 8 % ${kr(ex8)} – ungefär ${nd(ex8 / ex4, 1)} gånger så mycket. Dubbel ränta ger mer än dubbel tillväxt, eftersom räntan får ränta. Modellen visar nu 8 % – ändra till 4 % och jämför.`,
      example: `5 000 kr med 4 % ränta i 3 år: 5 000 · 1,04 · 1,04 · 1,04 = 5 000 · 1,04${sup(3)} ≈ ${kr(5000 * q(4) ** 3)}. Varje år multipliceras med samma faktor – det är exponentiell tillväxt.`,
      show: (m) => m.set({ start: 10000, dep: 0, rate: 8, years: 30 }) } }) },
  { id: 'kedja', max: 7, start: () => round({ sid: 'kedja', model: M.kedja, learned: LEARN.kedja,
    discuss: 'En butik skriver »upp till 70 % rabatt». Vad behöver du veta för att kunna jämföra med en annan butik?',
    gens: { 1: [gFactor, gRea, gFromFactor], 2: [gTwoSteps, gOrder, gReverseUp], 3: [gReverse, gRecover, gChainGoal], 4: [gRepeat, gAlways, gChainGoal] },
    explore: { text: 'Välj ett startpris och tryck på förändringar. Varje stapel är priset efter ett steg, och under den står förändringsfaktorn. Den streckade linjen är startpriset.',
      q: 'Ett pris höjs med 20 % och sänks sedan med 20 %. Var hamnar det?', options: ['Lägre än från början', 'Exakt där det började', 'Högre än från början'],
      why: '1,2 · 0,8 = 0,96 – priset blir 4 % lägre. Sänkningen räknas på det högre priset, så den tar bort fler kronor än höjningen lade till. Se kedjan i modellen!',
      example: 'Först +25 %, sedan −20 %: 1,25 · 0,8 = 1 – tillbaka på startpriset. Baklänges: efter 20 % rabatt kostar en tröja 400 kr. Före rean: 400 / 0,8 = 500 kr (inte 400 · 1,2 = 480 kr).',
      show: (m) => m.set({ start: 800, steps: [20, -20] }) } }) },
  { id: 'lan', max: 7, start: () => round({ sid: 'lan', model: M.lan, learned: LEARN.lan,
    discuss: 'När kan det vara klokt att låna – och när inte? Varför ska man jämföra den effektiva räntan och inte bara den nominella?',
    gens: { 1: [gInterest1, gAmort], 2: [gInterest2, gPay1, gEff1, gLeast], 3: [gTotalSteps, gCompare, gLowerRate, gLoanGoal], 4: [gMonthly, gTotalFormula, gLoanGoal] },
    explore: { text: 'Lånet betalas med <b>rak amortering</b>: lika mycket av lånet varje år (fylld del) plus ränta på det som är kvar (randig del). Ändra ränta, tid och avgift och se vad lånet kostar.',
      q: 'Du lånar 100 000 kr på 5 år med 6 % ränta och rak amortering. Vilket år betalar du mest?', options: ['Första året', 'Sista året', 'Lika mycket varje år'],
      why: 'Första året: 20 000 kr amortering + 6 000 kr ränta = 26 000 kr. Sista året: 20 000 kr + 1 200 kr = 21 200 kr. Räntan räknas på skulden, och skulden krymper.',
      example: '60 000 kr på 3 år med 5 % och rak amortering. Amortering: 60 000 / 3 = 20 000 kr per år. Ränta: år 1 5 % av 60 000 = 3 000 kr, år 2 5 % av 40 000 = 2 000 kr, år 3 5 % av 20 000 = 1 000 kr. Totalt 6 000 kr i ränta.',
      show: (m) => m.set({ loan: 100000, rate: 6, years: 5, fee: 0 }) } }) },
  { id: 'kopkraft', max: 7, start: () => round({ sid: 'kopkraft', model: M.kopkraft, learned: LEARN.kopkraft,
    discuss: 'Vem förlorar och vem vinner på inflation – den som har sparat pengar eller den som har ett lån? Varför?',
    gens: { 1: [gPrice1, gMeaning, gTarget], 2: [gPrice2, gPower, gSlower], 3: [gReal, gWage, gKeepUp], 4: [gInflDouble, gAvg, gMattress] },
    explore: { text: 'Du har 10 000 kr på ett konto. Den heldragna linjen är vad du har i kronor, den streckade vad samma saker kostar när priserna stiger. Ändra inflationen och räntan.',
      q: 'Kontot ger 2 % ränta och inflationen är 4 %. Vad händer med det du kan köpa för pengarna?', options: ['Det minskar', 'Det ökar', 'Det är oförändrat'],
      why: `Pengarna växer med 2 % men priserna med 4 %: 1,02 / 1,04 ≈ ${nd(q(2) / q(4), 3)}. Varje år kan du köpa ungefär 1,9 % mindre. Efter 20 år räcker pengarna till ungefär ${nd(100 * exPow, 0)} % av det de räckte till från början.`,
      example: `Ränta 3 %, inflation 5 %: pengarna · 1,03, priserna · 1,05. Köpkraften: 1,03 / 1,05 ≈ ${nd(q(3) / q(5), 3)} – efter ett år kan du köpa ungefär ${nd(100 * (1 - q(3) / q(5)), 1)} % mindre.`,
      show: (m) => m.set({ infl: 4, rate: 2, years: 20 }) } }) },
  { id: 'plan', max: 7, start: () => round({ sid: 'plan', model: M.plan, learned: LEARN.plan,
    discuss: 'Vilken väg till målet tycker du är klokast: mer tid, större belopp eller högre ränta? Varför brukar en hög möjlig avkastning hänga ihop med en högre risk?',
    gens: { 1: [gShare, gPlanGoal], 2: [gShare, gPlanGoal], 3: [gAliBea, gPlanGoal], 4: [gPlanGoal, gAliBea] },
    explore: { text: 'En fri sparplan: startbelopp, insättning per år, ränta och tid. Här är <b>dina</b> idéer som gäller – testa vad som händer med en liten insättning under lång tid, och med en stor under kort tid.',
      q: 'Du sparar 500 kr i månaden (6 000 kr per år) i 40 år med 7 % ränta. Ungefär hur stor del av slutsumman är ränta?', options: [`Ungefär ${Math.round(exShare / 10) * 10} %`, 'Ungefär 50 %', 'Ungefär 20 %', 'Ungefär 7 %'],
      why: `Slutsumman blir ${kr(exF)}. Du har satt in 240 000 kr – resten, ${kr(exF - 240000)}, är ränta: ${nd(exShare, 0)} %. Efter lång tid gör räntan det mesta av jobbet.`,
      example: `1 200 kr per år i 3 år med 5 %. År 1: (0 + 1 200) · 1,05 = 1 260 kr. År 2: (1 260 + 1 200) · 1,05 = ${kr(fv(0, 1200, 5, 2))}. År 3: (${fmt(fv(0, 1200, 5, 2))} + 1 200) · 1,05 ≈ ${kr(fv(0, 1200, 5, 3))}. Så räknar modellen varje år.`,
      show: (m) => m.set({ start: 0, dep: 6000, rate: 7, years: 40 }) } }) },
  { id: 'quiz', max: 9, start: () => round({ sid: 'quiz', n: 8, learned: LEARN.quiz,
    gens: { 1: [gOneYear, gRea, gInterest1, gPrice1], 2: [gExpr, gEstimate, gTwoSteps, gOrder, gInterest2, gEff1, gPower, gSlower, gShare],
      3: [gHeadStart, gReverse, gRecover, gCompare, gReal, gKeepUp, gAliBea, gTotalSteps, gWage], 4: [gTortoise, gRepeat, gAlways, gMonthly, gTotalFormula, gAvg, gHalfTime, gInflDouble, gMattress] } }) },
] });
M = { ranta: SaveModel($('ranta-model'), { maxRate: 15 }), kedja: ChainModel($('kedja-model')), lan: LoanModel($('lan-model')), kopkraft: PowerModel($('kopkraft-model')), plan: SaveModel($('plan-model'), { maxStart: 100000, maxRate: 15 }) };
showReach();
