import { EVIDENCE, GHOSTS } from '../ghosts/ghost.js';

export function createJournal(ghost, onClose) {
  const el = document.createElement('div');
  el.hidden = true;
  el.style.cssText = 'position:fixed;inset:3vh 4vw;overflow:auto;background:#e6dcc3;color:#2a2118;padding:14px;z-index:5;border-radius:8px';
  el.innerHTML = `<button data-tab="evidence">Evidence</button> <button data-tab="types">Ghost types</button> <button data-tab="gear">Equipment</button> <button data-tab="photos">Photos</button> <button id="shut">✕</button>
    <section id="evidence"><p>${EVIDENCE.map((e, i) => `<label style="display:inline-block;margin:4px 10px 4px 0"><input type="checkbox" value="${i}">${e}</label>`).join('')}</p>
    <div id="matches"></div><textarea rows="3" style="width:95%" placeholder="Your notes"></textarea></section>
    <section id="photos" hidden></section>
    <section id="types" hidden>${GHOSTS.map(g => `<p><b>${g.name}</b><br>${g.info}<br><i>${g.ev.map(i => EVIDENCE[i]).join(', ')}</i></p>`).join('')}</section>
    <section id="gear" hidden><p>Pick up from the table. Three slots. On/Off (M), Drop (B).</p><p>EMF, Thermometer: hold while on. UV: hold while on, look at doors and switches.</p>
    <p>Spirit Box: turn on, then Ask (R). Book: drop in the cold room. D.O.T.S. and Camera: turn on, then drop. Watch (V) shows the camera.</p></section>`;
  document.body.append(el);
  let picked, over;

  function end(title, extra = '') {
    over = true; el.hidden = false;
    document.exitPointerLock?.();
    el.innerHTML = `<h2>${title}</h2><p>${extra}</p><p>The ghost was <b>${ghost.type.name}</b>.</p><p>${ghost.type.ev.map(i => EVIDENCE[i]).join(', ')}</p>
      <button onclick="location.reload()">New investigation</button><p>MADE BY SIDDHARTH SADHWANI</p>`;
  }
  function render() {
    const found = [...el.querySelectorAll('input:checked')].map(i => Number(i.value));
    const matches = GHOSTS.filter(g => found.every(i => g.ev.includes(i)));
    el.querySelector('#matches').innerHTML = `<p>${matches.length} possible</p>` + (matches.map(g =>
      `<button data-name="${g.name}" style="margin:3px">${picked === g.name ? '✓ ' : ''}${g.name}</button>`).join('') || '<p>No ghost matches. Recheck.</p>');
  }
  el.addEventListener('change', render);
  el.addEventListener('click', e => {
    const { tab, name } = e.target.dataset;
    if (tab) for (const s of el.querySelectorAll('section')) s.hidden = s.id !== tab;
    if (e.target.id === 'shut') { el.hidden = true; onClose(); }
    if (!name) return;
    picked = name; render();
  });
  render();
  return { el, end, get picked() { return picked; },
    addPhoto(url) { const img = new Image(); img.src = url; img.style.width = '45%'; const s = el.querySelector('#photos'); s?.prepend(img); if (s?.children.length > 6) s.lastChild.remove(); }, toggle() { if (over) return; el.hidden = !el.hidden; if (!el.hidden) document.exitPointerLock?.(); } };
}
