import { EVIDENCE, GHOSTS } from '../ghosts/ghost.js';

export function createJournal(ghost, onClose, onSubmit) {
  const el = document.createElement('div');
  el.hidden = true;
  el.style.cssText = 'position:fixed;inset:3vh 4vw;overflow:auto;background:linear-gradient(145deg,#e8dfca,#cfc1a5);color:#211b16;padding:clamp(12px,2vw,24px);z-index:8;border:2px solid #6d5745;border-radius:12px;box-shadow:0 18px 70px #000c;font-family:Georgia,serif';
  el.innerHTML = `<header style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border-bottom:2px solid #8b7862;padding-bottom:10px;margin-bottom:12px"><div><div style="font-size:clamp(22px,3vw,34px);font-weight:900;letter-spacing:.12em">INVESTIGATION JOURNAL</div><small style="letter-spacing:.12em">PHANTOM — BEYOND THE FEAR</small></div><button id="shut" type="button">✕ CLOSE</button></header>
    <nav style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:12px"><button data-tab="evidence" type="button">Evidence</button><button data-tab="types" type="button">Ghost types</button><button data-tab="gear" type="button">Equipment</button><button data-tab="photos" type="button">Photos</button></nav>
    <section id="evidence"><h3 style="margin:8px 0">Collected evidence</h3><p>${EVIDENCE.map((e, i) => `<label style="display:inline-flex;align-items:center;gap:5px;margin:5px 12px 5px 0"><input type="checkbox" value="${i}">${e}</label>`).join('')}</p>
    <div id="matches" style="padding:10px;background:#211c1a12;border:1px solid #8b786255;border-radius:8px"></div>
    <textarea rows="3" style="width:100%;box-sizing:border-box;margin-top:10px;padding:9px;background:#f4eddf;color:#211b16;border:1px solid #8b7862;border-radius:6px" placeholder="Investigation notes..."></textarea>
    <div style="position:sticky;bottom:0;margin-top:14px;padding:10px 0 2px;background:linear-gradient(0deg,#d8cbb2 80%,transparent);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap"><span id="selection-status" style="font-weight:bold">Select the ghost you identified.</span><button id="submit-investigation" type="button" disabled style="font-weight:900;letter-spacing:.05em;padding:11px 18px;border:2px solid #8d1426;background:#310b12;color:#fff;border-radius:7px">SUBMIT INVESTIGATION</button></div></section>
    <section id="photos" hidden></section>
    <section id="types" hidden>${GHOSTS.map(g => `<p style="border-bottom:1px solid #8b786255;padding-bottom:8px"><b>${g.name}</b><br>${g.info}<br><i>${g.ev.map(i => EVIDENCE[i]).join(', ')}</i></p>`).join('')}</section>
    <section id="gear" hidden><p>Pick up equipment from the table. You have three inventory slots.</p><p><b>On/Off:</b> M · <b>Drop/place:</b> B · <b>Switch slot:</b> 1–3.</p><p>EMF and Thermometer: hold while on. UV: hold while on and inspect doors and switches.</p><p>Spirit Box: turn it on, then press R and type a question. The ghost replies YES or NO. Writing Book: place it in the ghost room. D.O.T.S. and Camera: turn on, then place them. V watches the camera.</p></section>`;
  document.body.append(el);
  let picked = null, over = false;

  function end(title, extra = '', result = {}) {
    over = true;
    el.hidden = false;
    document.exitPointerLock?.();
    const correct = !!result.correct;
    const earned = Number(result.earned ?? 0);
    el.innerHTML = `<div style="max-width:760px;margin:4vh auto;text-align:center"><div style="font-size:12px;letter-spacing:.25em;color:#8d1426;font-weight:bold">PHANTOM — INVESTIGATION REPORT</div><h1 style="font-size:clamp(27px,5vw,44px);margin:12px 0;color:#261b18">${title}</h1><p style="font-size:16px">${extra}</p><div style="margin:22px auto;padding:20px;max-width:520px;background:#211c1a12;border:1px solid #8b7862;border-radius:10px;text-align:left"><p><b>Identified ghost:</b> ${picked || 'No ghost selected'}</p><p><b>Actual ghost:</b> ${ghost.type.name}</p><p><b>Identification:</b> <span style="color:${correct ? '#176b36' : '#9b1727'};font-weight:bold">${correct ? 'CORRECT' : 'INCORRECT'}</span></p><p><b>Objectives completed:</b> ${result.done ?? 0}/3</p><p style="font-size:22px;border-top:1px solid #8b7862;padding-top:12px"><b>Points earned: ${earned}</b></p><p><b>Cash earned:</b> $${result.cash ?? earned}</p><p><b>Total balance:</b> $${result.balance ?? '—'}</p><p><b>Total XP:</b> ${result.xp ?? '—'}</p></div><p style="font-size:12px;letter-spacing:.12em">MADE BY SIDDHARTH SADHWANI</p><button id="back-lobby" type="button" style="margin-top:18px;padding:13px 24px;background:#310b12;color:#fff;border:2px solid #a91b32;font-weight:900;letter-spacing:.08em">BACK TO LOBBY</button></div>`;
    el.querySelector('#back-lobby').onclick = () => location.reload();
  }

  function render() {
    if (over) return;
    const found = [...el.querySelectorAll('#evidence input:checked')].map(i => Number(i.value));
    const matches = GHOSTS.filter(g => found.every(i => g.ev.includes(i)));
    el.querySelector('#matches').innerHTML = `<p style="margin:0 0 7px"><b>${matches.length} possible ghost${matches.length === 1 ? '' : 's'}</b> — choose your final identification:</p>` + (matches.map(g =>
      `<button type="button" data-name="${g.name}" aria-pressed="${picked === g.name}" style="margin:3px;padding:7px 10px;${picked === g.name ? 'background:#35101a;color:#fff;border:2px solid #a51d35' : ''}">${picked === g.name ? '✓ ' : ''}${g.name}</button>`).join('') || '<p>No ghost matches. Recheck your evidence.</p>');
    const submit = el.querySelector('#submit-investigation');
    submit.disabled = !picked;
    submit.style.opacity = picked ? '1' : '.45';
    el.querySelector('#selection-status').textContent = picked ? `Selected ghost: ${picked}` : 'Select the ghost you identified.';
  }
  el.addEventListener('change', render);
  el.addEventListener('click', e => {
    const { tab, name } = e.target.dataset;
    if (tab) for (const s of el.querySelectorAll('section')) s.hidden = s.id !== tab;
    if (e.target.id === 'shut') { el.hidden = true; onClose(); }
    if (e.target.id === 'submit-investigation' && picked && !over) { onSubmit?.(); return; }
    if (name) { picked = name; render(); }
  });
  render();
  return { el, end, get picked() { return picked; },
    addPhoto(url) { const img = new Image(); img.src = url; img.style.width = '45%'; const s = el.querySelector('#photos'); s?.prepend(img); if (s?.children.length > 6) s.lastChild.remove(); },
    toggle() { if (over) return; el.hidden = !el.hidden; if (!el.hidden) document.exitPointerLock?.(); } };
}
