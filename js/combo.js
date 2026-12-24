// ── A text field with its own list of choices ──
// The browser's suggestion lists (datalist) only show what matches the text
// already in the field, and on some phones draw half see-through over the
// page. This one shows every choice when the field is tapped, narrows them
// as you type, and closes (putting the keyboard away) once one is picked.
//   comboAttach(input, { options: () => [string], onPick: (value) => {}, max })

function comboAttach(input, opts) {
  if (!input || input._combo) return;
  // the list hangs right under the field: the field gets a wrapper of its own
  const wrap = document.createElement('div');
  wrap.className = 'combo-wrap';
  input.insertAdjacentElement('beforebegin', wrap);
  wrap.appendChild(input);
  const list = document.createElement('div');
  list.className = 'combo-list';
  list.hidden = true;
  list.setAttribute('role', 'listbox');
  input.insertAdjacentElement('afterend', list);
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'false');
  let typed = false;   // narrow the list only once something's been typed since the tap
  let active = -1;

  // ── Clear of the keyboard ──
  // (the user, 24 Dec 2026: "the keyboard I think almost hides the list of
  // places") A phone's keyboard covers the page without making it smaller, so
  // a list under a low field opens behind it. While the field is in use, its
  // panel gets that much more room to scroll, the field moves up near the
  // top, and the list takes what's left above the keyboard.
  let room = null;   // { el, pad }: the scrolling panel, as it was
  const scroller = () => {
    for (let el = wrap.parentElement; el && el !== document.body; el = el.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(el).overflowY)) return el;
    }
    return null;
  };
  const fit = () => {
    list.style.maxHeight = '';
    list.classList.remove('up');
    const vv = window.visualViewport;
    if (list.hidden || !vv) return;
    const el = scroller(), bottom = vv.offsetTop + vv.height;
    const box = () => input.getBoundingClientRect();
    if (bottom - box().bottom < 230 && el) {
      if (!room) room = { el, pad: el.style.paddingBottom };
      const er = el.getBoundingClientRect();
      const need = Math.max(0, er.bottom - bottom) + 260;
      el.style.paddingBottom = `calc(${parseFloat(room.base || (room.base = getComputedStyle(el).paddingBottom)) || 0}px + ${Math.round(need)}px)`;
      el.scrollTop += box().top - Math.max(er.top, vv.offsetTop) - 46;
    }
    const below = bottom - box().bottom - 12, above = box().top - vv.offsetTop - 12;
    if (below < 140 && above > below) { list.classList.add('up'); list.style.maxHeight = `${Math.max(110, Math.min(300, above))}px`; }
    else list.style.maxHeight = `${Math.max(110, Math.min(300, below))}px`;
  };
  const unfit = () => { if (room) { room.el.style.paddingBottom = room.pad; room = null; } };
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { if (document.activeElement === input) fit(); });

  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const render = () => {
    const q = typed ? fold(input.value.trim()) : '';
    const all = (opts.options() || []).filter(Boolean);
    const shown = (q ? all.filter(o => fold(o).includes(q)) : all).slice(0, opts.max || 200);
    active = -1;
    // something not in the list yet: offered as a new one, in so many words (opts.add: what to call it)
    const own = typed && opts.add ? input.value.trim().replace(/\s+/g, ' ') : '';
    const fresh = own && !all.some(o => fold(o) === fold(own)) ? own : '';
    list.innerHTML = shown.map((o, i) => `<button type="button" class="combo-opt" role="option" data-i="${i}" tabindex="-1">${_escapeHtml(o)}</button>`).join('')
      + (fresh ? `<button type="button" class="combo-opt combo-new" role="option" data-i="${shown.length}" tabindex="-1"><b>+</b> ${_escapeHtml(opts.add)} &ldquo;${_escapeHtml(fresh)}&rdquo;</button>` : '');
    if (fresh) shown.push(fresh);
    list._shown = shown;
    list.hidden = !shown.length;
    input.setAttribute('aria-expanded', String(!list.hidden));
  };
  const close = () => { unfit(); list.hidden = true; input.setAttribute('aria-expanded', 'false'); };
  const pick = (value) => {
    input.value = value;
    close();
    input.blur();   // the choice is made: put the keyboard away
    input.dispatchEvent(new Event('input', { bubbles: true }));
    if (opts.onPick) opts.onPick(value);
  };

  // (the keyboard takes a moment to come up: once now, and again when it has)
  input.addEventListener('focus', () => { typed = false; render(); fit(); setTimeout(() => { if (document.activeElement === input) fit(); }, 350); });
  input.addEventListener('click', () => { if (list.hidden) { typed = false; render(); } });
  input.addEventListener('input', (e) => { if (e.isTrusted) { typed = true; render(); fit(); } });
  input.addEventListener('blur', () => setTimeout(close, 150));
  input.addEventListener('keydown', (e) => {
    const opts2 = [...list.querySelectorAll('.combo-opt')];
    if (e.key === 'Escape' && !list.hidden) { e.stopPropagation(); close(); return; }
    if (!opts2.length || list.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + opts2.length) % opts2.length;
      opts2.forEach((b, i) => b.classList.toggle('on', i === active));
      opts2[active].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && (active >= 0 || typed)) {
      // Return takes the one highlighted, or the top match for what was typed
      // ("Stiv" → "Stiv's Home"), not the half-typed text
      e.preventDefault();
      e.stopPropagation();
      pick(list._shown[active >= 0 ? active : 0]);
    }
  });
  // a press on a choice mustn't blur the field first (that would close the list)
  list.addEventListener('pointerdown', (e) => e.preventDefault());
  list.addEventListener('click', (e) => {
    const b = e.target.closest('.combo-opt');
    if (b) pick(list._shown[Number(b.dataset.i)]);
  });
  input._combo = { close, render, fit };
}
