/* Footfall: screens, cards and flow. */
(function () {
  const D = FF.data, M = FF.model, F = FF.fmt;
  const $ = (id) => document.getElementById(id);

  const ICONS = {
    pharmacy: '<rect x="3.6" y="8.6" width="16.8" height="6.8" rx="3.4" transform="rotate(-45 12 12)"/><path d="M9.6 9.6l4.8 4.8"/>',
    laundry: '<rect x="4" y="3" width="16" height="18" rx="3"/><circle cx="12" cy="13" r="4.5"/><path d="M7.5 6.5h2M10 14.3c1.2-.9 2.8-.9 4 0"/>',
    quickfood: '<path d="M4 11c0-3.9 3.6-6.5 8-6.5s8 2.6 8 6.5z"/><path d="M3 14.5h18"/><path d="M4.5 17.5h15v.5a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 18z"/>',
    salon: '<circle cx="6.5" cy="17.5" r="2.6"/><circle cx="17.5" cy="17.5" r="2.6"/><path d="M8.4 15.6L18 4M15.6 15.6L6 4"/>',
    minimart: '<path d="M3.5 9.5h17l-1.7 8.9a2 2 0 0 1-2 1.6H7.2a2 2 0 0 1-2-1.6z"/><path d="M8.5 9.5L12 4l3.5 5.5M9.5 13v3.5M14.5 13v3.5"/>',
    phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.8"/><path d="M10.5 18.5h3"/>',
    pos: '<rect x="5.5" y="2.5" width="13" height="19" rx="2.8"/><rect x="8.2" y="5.5" width="7.6" height="4" rx="1"/><path stroke-width="2.6" d="M8.8 13.2h.01M12 13.2h.01M15.2 13.2h.01M8.8 16.6h.01M12 16.6h.01M15.2 16.6h.01"/>',
    demand: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19.5a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 13.6a4.6 4.6 0 0 1 4.5 4.9"/>',
    spending: '<rect x="3" y="6.5" width="18" height="13" rx="3"/><path d="M16 13h2M5.5 6.5l9-3a1.6 1.6 0 0 1 2 1.2l.3 1.8"/>',
    competition: '<path d="M4.5 10.5V19a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-8.5"/><path d="M3 10l1.7-5.3A1 1 0 0 1 5.6 4h12.8a1 1 0 0 1 .9.7L21 10a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z"/><path d="M10 20v-4.5h4V20"/>',
    friction: '<path d="M13.5 2.5L5 13.5h6.5l-1 8 8.5-11h-6.5z"/>',
    payback: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    pin: '<path d="M12 21s-7-6.1-7-11.4a7 7 0 0 1 14 0C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.6" r="2.5"/>',
    ideas: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  const icon = (name) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>';
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const find = (list, id) => list.find((x) => x.id === id);
  const biz = (id) => find(D.BUSINESSES, id);
  const iconOf = (b) => b.base || b.id;
  const listWords = (words) => words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1];

  /* The built-in businesses, before any of the user's own are added. */
  const BUILT_IN = D.BUSINESSES.slice();

  /* Nothing is picked until you pick it. follow: the pin goes where you are until you put it somewhere else. */
  const state = { bizs: [], loc: null, follow: true, budget: 8, results: [], result: null, active: 0, timer: null, run: 0 };
  const LV = FF.live, FIELD = FF.field;

  const app = $('app'), report = $('report'), mapScreen = $('mapScreen');
  const ring = new FF.Ring($('ring'));
  ring.drawOnce();
  const smap = new FF.StreetMap($('map'));

  /* ---------- fit the phone frame to the window ---------- */
  const shell = document.querySelector('.device-shell');
  let scale = 1;
  function fit() {
    scale = window.innerWidth <= 520 ? 1 : Math.min(1, (window.innerHeight - 40) / 852, (window.innerWidth - 40) / 393);
    shell.style.setProperty('--s', scale.toFixed(4));
  }
  fit();
  window.addEventListener('resize', fit);

  /* ---------- status bar clock ---------- */
  function clock() {
    const d = new Date();
    $('sbTime').textContent = (d.getHours() % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  clock();
  setInterval(clock, 30000);

  /* ---------- screens ---------- */
  /* A push stack. Screens that aren't current are inert (and hidden once they've slid away); focus moves into the
     screen being shown as soon as it's current, since a hidden screen can't take focus. */
  const ORDER = ['what', 'where', 'cash', 'report', 'details', 'map'];
  const screens = { what: $('stepWhat'), where: $('stepWhere'), cash: $('stepCash'), report: report, details: $('details'), map: mapScreen };
  const firstFocus = { what: 'whatTitle', where: 'whereTitle', cash: 'cashTitle', report: 'backBtn', details: 'detailsTitle', map: 'mapBack' };
  function show(name) {
    const at = ORDER.indexOf(name);
    screens[name].inert = false;
    ORDER.forEach((k, i) => {
      screens[k].dataset.pos = i === at ? 'current' : i === at - 1 ? 'past' : i < at ? 'far' : 'next';
      if (k !== name) screens[k].inert = true;
    });
    $(firstFocus[name]).focus({ preventScroll: true });
    app.dataset.screen = name;
    /* The ring only animates on the report. */
    if (name === 'report') ring.start(); else ring.stop();
    if (name === 'where') { fitCard(); setTimeout(fitCard, 600); startLive(); }
    else if (where.ok) where.unwatch();   // only track you while you're choosing a spot
  }

  /* ---------- step 1: what ---------- */
  function renderPills() {
    $('bizPills').innerHTML = BUILT_IN.map((b) =>
      `<button class="pill" type="button" role="checkbox" aria-checked="${state.bizs.includes(b.id)}" data-biz="${b.id}">${icon(b.id)}<span>${esc(b.name)}</span></button>`
    ).join('');
  }

  $('bizPills').addEventListener('click', (e) => {
    const b = e.target.closest('[data-biz]');
    if (!b) return;
    const id = b.dataset.biz;
    state.bizs = state.bizs.includes(id) ? state.bizs.filter((x) => x !== id) : state.bizs.concat(id);
    syncSelection();
  });

  /* Your own business. It's scored like the built-in business it works most like: a guess from its name, which you can change. */
  const GUESS = [
    ['pharmacy', /pharm|chemist|drug|medic|clinic|\blab\b|optic|hospital|dental|health/],
    ['phone', /phone|gadget|repair|accessor|computer|laptop|electronic|cyber|print|tech|game/],
    ['pos', /\bpos\b|cash|money|agent|bank|transfer|recharge|airtime|bill/],
    ['laundry', /laund|dry ?clean|wash|ironing/],
    ['salon', /salon|barb|hair|nail|\bspa\b|beauty|make ?up|lash|brow|tailor|fashion|boutique|cloth|shoe/],
    ['quickfood', /food|restaurant|buka|suya|bak|bread|cafe|café|coffee|shawarma|grill|kitchen|chop|eatery|juice|smoothie|snack|pizza|burger|chicken|\bbar\b|drink|lounge|cater|cake|ice ?cream/],
    ['minimart', /mart|store|shop|provision|grocer|supermarket|water|gas|kiosk|market|stall|frozen|meat|fish|farm/]
  ];
  const guessBase = (name) => (GUESS.find(([, re]) => re.test(name)) || ['minimart'])[0];
  const titleCase = (s) => s.replace(/(^|\s)(\S)/g, (m, sp, ch) => sp + ch.toUpperCase());
  function pluralize(phrase) {
    return phrase.replace(/(\S+)$/, (w) => {
      if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'ies';
      if (/(ss|x|z|ch|sh)$/.test(w)) return w + 'es';
      if (/s$/.test(w)) return w;
      return w + 's';
    });
  }
  const RIVAL_NAMES = ['Grace', 'Royal', 'Unity', 'Prime', 'Sunrise', 'Divine', 'Topline', 'Everyday', 'Blessed', 'Jubilee', 'Goodness', 'Ade-Ola', 'Corner', 'Mama Tolu’s'];

  function makeCustom(id, typed, baseId) {
    const base = find(BUILT_IN, baseId);
    const unit = typed.toLowerCase();
    return Object.assign({}, base, {
      id: id, name: typed.charAt(0).toUpperCase() + typed.slice(1), typed: typed,
      unit: unit, plural: pluralize(unit), base: baseId, custom: true,
      rivals: RIVAL_NAMES.map((p) => p + ' ' + titleCase(typed))
    });
  }

  let customSeq = 0;
  function addCustom(raw) {
    const typed = raw.trim().replace(/\s+/g, ' ').slice(0, 32);
    if (!typed) return;
    const key = typed.toLowerCase();
    const same = D.BUSINESSES.find((b) => b.name.toLowerCase() === key || b.unit === key || b.plural === key);
    if (same) {
      if (!state.bizs.includes(same.id)) state.bizs = state.bizs.concat(same.id);
      syncSelection();
      toast(`${same.name} is picked`);
      return;
    }
    const id = 'custom-' + (++customSeq);
    D.BUSINESSES.push(makeCustom(id, typed, guessBase(key)));
    state.bizs = state.bizs.concat(id);
    renderCustom();
    syncSelection();
  }

  function renderCustom() {
    $('customRows').innerHTML = D.BUSINESSES.filter((b) => b.custom).map((b) =>
      `<div class="row on" data-id="${b.id}">
        <span class="row-ico">${icon(b.base)}</span>
        <span class="row-main"><span class="row-title">${esc(b.name)}</span>
          <span class="row-sub like">Scored like <select data-like="${b.id}" aria-label="Score ${esc(b.name)} like">${BUILT_IN.map((x) =>
            `<option value="${x.id}"${x.id === b.base ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></span></span>
        <button class="row-x" type="button" data-remove="${b.id}" aria-label="Remove ${esc(b.name)}">${icon('close')}</button>
      </div>`
    ).join('');
  }

  const addInput = $('addInput');
  addInput.addEventListener('input', () => { $('addBtn').disabled = !addInput.value.trim(); });
  $('addForm').addEventListener('submit', (e) => {
    e.preventDefault();
    addCustom(addInput.value);
    addInput.value = '';
    $('addBtn').disabled = true;
  });
  $('customRows').addEventListener('change', (e) => {
    const sel = e.target.closest('[data-like]');
    if (!sel) return;
    const i = D.BUSINESSES.findIndex((b) => b.id === sel.dataset.like);
    D.BUSINESSES[i] = makeCustom(D.BUSINESSES[i].id, D.BUSINESSES[i].typed, sel.value);
    sel.closest('.row').querySelector('.row-ico').innerHTML = icon(sel.value);
  });
  $('customRows').addEventListener('click', (e) => {
    const x = e.target.closest('[data-remove]');
    if (!x) return;
    const id = x.dataset.remove;
    D.BUSINESSES.splice(D.BUSINESSES.findIndex((b) => b.id === id), 1);
    state.bizs = state.bizs.filter((b) => b !== id);
    renderCustom();
    syncSelection();
    addInput.focus();
  });

  $('whatNext').addEventListener('click', () => { if (state.bizs.length) show('where'); });

  /* ---------- step 2: where ---------- */
  /* A real map. Your pin uses the nearest sample street's data, moved to where the pin is
     (see FF.model.pinLocation); further out than that, there's no data yet. */
  const SAMPLES = D.LOCATIONS.filter((l) => !l.custom);
  const round10 = (m) => Math.round(m / 10) * 10;
  const km = (m) => m < 1000 ? round10(m) + ' m' : (m / 1000).toFixed(1) + ' km';
  const card = $('whereCard');
  let openH = 300;   // the drawer's height when it's fully open: the map aims its views above this
  const where = new FF.WhereMap($('whereMap'), {
    spots: SAMPLES.map((l) => ({ lat: l.lat, lng: l.lng, label: l.area })),
    cover: M.COVER,
    inset: () => openH,
    onPick: pickSpot,
    onName: nameSpot
  });
  /* The map credit rides on the drawer's top edge. */
  if (where.ok) card.appendChild(where.map.attributionControl.getContainer());

  /* ---------- the Where drawer ---------- */
  /* Drag it down (or tap the handle) to fold the title and the sample streets away, leaving the street and
     Next; drag up to open it. It follows your finger, springs back past its ends, and settles by speed. */
  const folds = [...card.querySelectorAll('.fold')], grabber = $('drawerGrab');
  let drawer = 'open', foldH = 0, dd = null;
  const stretch = (d, max) => (1 - 1 / (d / max + 1)) * max;

  function setDrawer(state) {
    drawer = state;
    card.dataset.state = state;
    folds.forEach((f) => { f.inert = state === 'closed'; });
    grabber.setAttribute('aria-expanded', String(state === 'open'));
    grabber.setAttribute('aria-label', state === 'open' ? 'Show less' : 'Show more');
    card.classList.remove('dragging');
    card.style.transform = '';
    card.style.setProperty('--c', state === 'closed' ? 1 : 0);
  }

  card.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || !foldH) return;
    if (e.target.closest('.spot-chips, .where-fabs, #whereNext, .go-btn')) return;
    dd = { id: e.pointerId, y: e.clientY, c0: drawer === 'closed' ? 1 : 0, c: drawer === 'closed' ? 1 : 0, lastY: e.clientY, t: performance.now(), v: 0, moved: false, grab: !!e.target.closest('#drawerGrab') };
    try { card.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is already gone */ }
  });
  card.addEventListener('pointermove', (e) => {
    if (!dd || e.pointerId !== dd.id) return;
    const dy = (e.clientY - dd.y) / scale;
    if (!dd.moved) {
      if (Math.abs(dy) < 4) return;
      dd.moved = true;
      card.classList.add('dragging');
    }
    const now = performance.now();
    if (now > dd.t) dd.v = 0.8 * dd.v + 0.2 * ((e.clientY - dd.lastY) / scale) / (now - dd.t);
    dd.lastY = e.clientY; dd.t = now;
    const raw = dd.c0 + dy / foldH;                  // 0 open ... 1 closed
    dd.c = Math.max(0, Math.min(1, raw));
    card.style.setProperty('--c', dd.c);
    card.style.transform = raw > 1 ? `translateY(${stretch((raw - 1) * foldH, 56)}px)` : '';
  });
  function endDrawerDrag(e) {
    if (!dd || e.pointerId !== dd.id) return;
    const d = dd; dd = null;
    if (!d.moved) { if (d.grab) setDrawer(drawer === 'open' ? 'closed' : 'open'); return; }   // a tap on the handle
    setDrawer(Math.abs(d.v) > 0.35 ? (d.v > 0 ? 'closed' : 'open') : d.c > 0.5 ? 'closed' : 'open');
  }
  card.addEventListener('pointerup', endDrawerDrag);
  card.addEventListener('pointercancel', endDrawerDrag);
  /* Enter or Space on the handle (a keyboard "click" has no pointer behind it). */
  grabber.addEventListener('click', (e) => { if (e.detail === 0) setDrawer(drawer === 'open' ? 'closed' : 'open'); });

  /* The map fills the screen behind the drawer, so only the drawer's own size needs measuring. */
  function fitCard() {
    foldH = 0;
    folds.forEach((f) => {
      const h = f.firstElementChild.offsetHeight;
      f.style.setProperty('--fh', h + 'px');
      foldH += h;
    });
    openH = card.offsetHeight + (drawer === 'closed' ? foldH : 0);
    if (where.ok) where.refresh();
  }

  function registerPin(L) {
    const i = D.LOCATIONS.findIndex((l) => l.id === 'pin');
    if (i >= 0) D.LOCATIONS[i] = L; else D.LOCATIONS.push(L);
  }

  /* A pin within a few steps of a sample street is that street. */
  function pickSpot(lat, lng, name, how) {
    const near = M.nearest(lat, lng);
    if (how !== 'live') setFollow(false);
    state.place = { lat, lng, name: name || null, live: how === 'live' };
    state.outside = null;
    if (how === 'spot' || near.dist <= 60) {
      state.loc = near.location.id;
      state.place = null;
      where.setPin(near.location.lat, near.location.lng);
      if (how === 'spot') where.flyTo(near.location.lat, near.location.lng, 16);
    } else {
      const L = M.pinLocation(lat, lng, placeName());
      if (L) { registerPin(L); state.loc = 'pin'; }
      else { state.loc = null; state.outside = near; }
    }
    closeResults();
    syncSelection();
  }

  /* The street a dropped pin is on arrives a moment later. A searched place keeps its own name, but the
     street still decides whether the pin is on the main road. */
  function nameSpot(name, road) {
    const p = state.place;
    if (!p) return;
    if (!p.name) p.name = name;
    if (state.loc === 'pin') {
      const L = M.pinLocation(p.lat, p.lng, placeName(), road);
      if (L) registerPin(L);
    }
    syncSelection();
  }

  /* What to call the spot before (or without) a street name. */
  const placeName = () => state.place && state.place.name || (state.place && state.place.live ? 'Your location' : 'Dropped pin');

  /* ---------- you, live ---------- */
  /* While you're on this step the map follows the device's position. The pin goes where you are until you
     tap, drag, search or pick a sample street; the locate button puts it back on you. */
  let live = null, livePicked = null, liveFailed = false;
  const metres = (a, b) => Math.hypot((b.lng - a.lng) * 111320 * Math.cos(a.lat * Math.PI / 180), (b.lat - a.lat) * 110540);
  function setFollow(on) {
    state.follow = on;
    $('locateBtn').classList.toggle('on', on && !!live);
    $('locateBtn').setAttribute('aria-pressed', String(on && !!live));
  }
  function startLive() {
    if (!where.ok) return;
    if (!live && state.follow && !liveFailed) renderPlace();
    where.watch(onLiveFix, onLiveFail);
  }
  function onLiveFix(p) {
    const first = !live;
    live = p; liveFailed = false;
    setFollow(state.follow);
    if (!state.follow || app.dataset.screen !== 'where') return;
    if (livePicked && metres(livePicked, p) < 50) return;   // GPS wobbles; only move for a real step
    livePicked = p;
    if (first) where.flyTo(p.lat, p.lng, 16); else where.panTo(p.lat, p.lng);
    where.pick(p.lat, p.lng, null, 'live');
  }
  function onLiveFail(err) {
    if (live || liveFailed) return;     // a missed fix after a good one keeps the last; say it once
    liveFailed = true;
    if (state.follow && !state.loc && !state.outside) {
      toast(err && err.code === 1 ? 'Location is off. Tap the map to pick a spot.' : 'Couldn’t find you. Tap the map to pick a spot.');
      renderPlace();
    }
  }

  /* Moving to a sample street from elsewhere (the report's "other streets"). */
  function moveToSample(id) {
    const l = find(SAMPLES, id);
    setFollow(false);
    state.loc = id; state.place = null; state.outside = null;
    if (where.ok) where.setPin(l.lat, l.lng, true);
  }

  function placeSub(L) {
    if (!L.custom) return `${L.area} · sample street`;
    let on;
    if (L.onMain || (L.offRoad < 40 && !L.road)) on = L.street === L.road ? 'On the main road' : `On ${L.onStreet}`;
    else on = `${km(Math.max(10, L.offRoad))} off ${L.onStreet}`;
    return `${on} · ${L.area}`;
  }

  function renderPlace() {
    const row = $('placeRow'), L = state.loc && find(D.LOCATIONS, state.loc);
    row.classList.toggle('outside', !L);
    if (L) {
      row.innerHTML = `<span class="row-ico">${icon('pin')}</span>
        <span class="row-main"><span class="row-title">${esc(L.street)}</span><span class="row-sub">${esc(placeSub(L))}</span></span>
        <span class="row-side"><span class="row-value">${F.count(L.households)}</span><span class="row-note">homes nearby</span></span>`;
    } else if (state.outside) {
      const o = state.outside;
      row.innerHTML = `<span class="row-ico">${icon('pin')}</span>
        <span class="row-main"><span class="row-title">${esc(placeName())}</span><span class="row-sub">No sample data here yet. Nearest: ${esc(o.location.area)}, ${km(o.dist)}</span></span>
        <button class="go-btn" type="button" data-go-sample="${o.location.id}">Go there</button>`;
    } else {
      const finding = where.ok && state.follow && !live && !liveFailed && app.dataset.screen === 'where';
      row.innerHTML = `<span class="row-ico">${icon('pin')}</span>
        <span class="row-main"><span class="row-title">${finding ? 'Finding your location…' : 'Tap the map to pick a spot'}</span></span>`;
    }
    $('spotChips').querySelectorAll('[data-loc]').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.loc === state.loc)));
  }
  $('placeRow').addEventListener('click', (e) => {
    const b = e.target.closest('[data-go-sample]');
    if (!b) return;
    const l = find(SAMPLES, b.dataset.goSample);
    if (where.ok) where.pick(l.lat, l.lng, null, 'spot'); else { moveToSample(l.id); syncSelection(); }
  });

  $('spotChips').innerHTML = SAMPLES.map((l) => `<button class="spot-chip" type="button" data-loc="${l.id}" aria-pressed="false">${esc(l.area)}</button>`).join('');
  $('spotChips').addEventListener('click', (e) => {
    const c = e.target.closest('[data-loc]');
    if (!c) return;
    const l = find(SAMPLES, c.dataset.loc);
    if (where.ok) where.pick(l.lat, l.lng, null, 'spot'); else { moveToSample(l.id); syncSelection(); }
  });

  $('zoomIn').addEventListener('click', () => where.ok && where.zoom(1));
  $('zoomOut').addEventListener('click', () => where.ok && where.zoom(-1));
  $('locateBtn').addEventListener('click', () => {
    if (!where.ok) return;
    setFollow(true);
    if (live) {
      livePicked = live;
      where.flyTo(live.lat, live.lng, 16);
      where.pick(live.lat, live.lng, null, 'live');
    } else {
      liveFailed = false;
      toast('Finding you…');
      startLive();
    }
  });

  /* Search: the sample streets match as you type; the map's places come when you press search. */
  const searchInput = $('searchInput'), results = $('searchResults');
  let found = [], searching = 0, searched = null;   // searched: the words the map was last searched for
  function closeResults() { results.hidden = true; searchInput.setAttribute('aria-expanded', 'false'); }
  function resultHtml(r, i) {
    return `<button class="result" type="button" role="option" data-r="${i}">
      <span class="row-ico">${icon(r.sample ? 'pin' : 'pin')}</span>
      <span class="result-main"><span class="result-title">${esc(r.title)}</span><span class="result-sub">${esc(r.sub)}</span></span>
    </button>`;
  }
  function showResults(note) {
    const q = searchInput.value.trim();
    let html = found.map(resultHtml).join('');
    if (note) html += `<p class="result-note">${esc(note)}</p>`;
    if (q && !note && where.ok && q !== searched) html += `<button class="result more" type="button" data-search><span class="row-ico">${'<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:none;stroke:var(--warm-text);stroke-width:2.2;stroke-linecap:round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/></svg>'}</span><span class="result-main"><span class="result-title">Search the map for “${esc(q)}”</span></span></button>`;
    results.innerHTML = html;
    results.hidden = !html;
    searchInput.setAttribute('aria-expanded', String(!results.hidden));
  }
  function localMatches(q) {
    q = q.toLowerCase();
    return SAMPLES.filter((l) => (l.street + ' ' + l.area).toLowerCase().includes(q))
      .map((l) => ({ lat: l.lat, lng: l.lng, title: l.street, sub: `${l.area} · sample street`, sample: l.id }));
  }
  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim();
    $('searchClear').hidden = !q;
    found = q ? localMatches(q) : []; searched = null;
    if (q) showResults(); else closeResults();
  });
  searchInput.addEventListener('focus', () => { if (searchInput.value.trim()) showResults(); });
  searchInput.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeResults(); searchInput.blur(); } });
  $('searchClear').addEventListener('click', () => { searchInput.value = ''; $('searchClear').hidden = true; closeResults(); searchInput.focus(); });

  function searchMap() {
    const q = searchInput.value.trim();
    if (!q || !where.ok) return;
    const n = ++searching, local = localMatches(q);
    found = local;
    showResults('Searching…');
    where.search(q).then((list) => {
      if (n !== searching) return;
      found = local.concat(list); searched = q;
      showResults(found.length ? '' : 'No places found in Lagos');
    }, () => { if (n === searching) { found = local; showResults('Search isn’t available right now'); } });
  }
  $('searchForm').addEventListener('submit', (e) => { e.preventDefault(); searchMap(); });
  results.addEventListener('click', (e) => {
    if (e.target.closest('[data-search]')) return searchMap();
    const b = e.target.closest('[data-r]');
    if (!b) return;
    const r = found[+b.dataset.r];
    searchInput.value = r.title;
    $('searchClear').hidden = false;
    closeResults();
    searchInput.blur();
    where.flyTo(r.lat, r.lng, 16);
    where.pick(r.lat, r.lng, r.sample ? null : r.title, r.sample ? 'spot' : 'search');
  });
  if (where.ok) where.onMove = () => { if (document.activeElement !== searchInput) closeResults(); };

  if (where.ok) {
    requestAnimationFrame(() => { fitCard(); where.fitAll(); });
  } else {
    $('whereFallback').hidden = false;
  }
  window.addEventListener('resize', fitCard);
  $('whereNext').addEventListener('click', () => {
    if (!state.loc) return;
    const L = find(D.LOCATIONS, state.loc);
    LV.load(L.lat, L.lng);            // start reading the map while you set your budget
    show('cash');
  });

  /* ---------- step 3: cash ---------- */
  function budgetLabel(m) { return '₦' + (m % 1 ? m.toFixed(1) : m) + 'M'; }
  function syncBudget() {
    const input = $('budget');
    $('budgetValue').textContent = budgetLabel(state.budget);
    input.style.setProperty('--fill', ((state.budget - input.min) / (input.max - input.min) * 100) + '%');
  }
  $('budget').addEventListener('input', (e) => { state.budget = parseFloat(e.target.value); syncBudget(); });

  function renderSummary() {
    const L = find(D.LOCATIONS, state.loc), picked = state.bizs.map(biz);
    if (!L) return;
    const one = picked.length === 1;
    $('summaryRows').innerHTML =
      `<button class="row" type="button" data-go="what">
        <span class="row-ico">${icon(one ? iconOf(picked[0]) : 'ideas')}</span>
        <span class="row-main"><span class="row-title">${esc(listWords(picked.map((b) => b.name)))}</span><span class="row-sub">${one ? '1 idea' : picked.length + ' ideas, ranked for you'}</span></span>
        <span class="row-change">Change</span>
      </button>
      <button class="row" type="button" data-go="where">
        <span class="row-ico">${icon('pin')}</span>
        <span class="row-main"><span class="row-title">${esc(L.street)}</span><span class="row-sub">${esc(L.custom ? placeSub(L) : `${L.area} · ${F.count(L.households)} homes`)}</span></span>
        <span class="row-change">Change</span>
      </button>`;
    $('checkBtn').textContent = one ? 'Check this street' : `Check ${picked.length} ideas`;
  }
  $('summaryRows').addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (b) show(b.dataset.go);
  });
  $('checkBtn').addEventListener('click', () => check(false));

  document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => show(b.dataset.back)));

  /* Read the map around a spot once it's settled, so it's ready by the time you check. */
  let prefetchTimer = 0;
  function prefetch() {
    clearTimeout(prefetchTimer);
    prefetchTimer = setTimeout(() => {
      const L = state.loc && find(D.LOCATIONS, state.loc);
      if (L) LV.load(L.lat, L.lng);
    }, 1500);
  }

  /* Every view of the choices updates in place, so the glow can fade between them. */
  function syncSelection() {
    prefetch();
    $('bizPills').querySelectorAll('[data-biz]').forEach((el) => el.setAttribute('aria-checked', String(state.bizs.includes(el.dataset.biz))));
    const n = state.bizs.length;
    $('whatNext').disabled = !n;
    $('whatNext').textContent = !n ? 'Pick at least one' : n === 1 ? 'Next' : `Next · ${n} ideas`;
    $('whereNext').disabled = !state.loc;
    $('whereNext').textContent = state.loc ? 'Next' : state.outside ? 'Pick a spot in a sample area' : 'Pick a spot';
    renderPlace();
    renderSummary();
  }

  /* ---------- report ---------- */
  $('backBtn').addEventListener('click', () => {
    clearInterval(state.timer);
    state.run++;
    show('cash');
    setTimeout(() => { if (!['report', 'details', 'map'].includes(app.dataset.screen)) ring.stop(); }, 600);
  });

  /* Check: read the map around the spot (once; it's kept for a week), scan, score every idea, then reveal
     the best fit (or the one asked for). If OpenStreetMap doesn't answer in time, sample data stands in. */
  function check(quick, focusId) {
    const L = find(D.LOCATIONS, state.loc), picked = state.bizs.map(biz), many = picked.length > 1;
    const run = ++state.run;
    clearInterval(state.timer);

    show('report');
    $('reportScroll').scrollTo({ top: 0, behavior: quick ? 'smooth' : 'auto' });
    report.dataset.state = 'scanning';
    ring.onProgress = null;
    ring.scan();

    const plurals = picked.map((b) => b.plural);
    const known = LV.status(L.lat, L.lng) === 'ready';
    const steps = [
      `Counting ${F.count(L.households)} homes within 800 m`,
      known ? 'Reading the map around the spot' : 'Reading OpenStreetMap around the spot',
      many
        ? (plurals.length <= 3 ? `Finding ${listWords(plurals)} nearby` : `Finding rivals for all ${plurals.length} ideas`)
        : `Finding ${plurals[0]} nearby`,
      'Checking the road, power, flooding and traffic',
      many ? 'Working out rent and payback for each' : 'Working out rent and payback'
    ];

    let stepsDone = false, liveDone = known, liveMissed = false;
    const finish = () => {
      if (!stepsDone || !liveDone || run !== state.run) return;
      const results = state.bizs.map((id) => M.evaluate(state.loc, id, state.budget * 1e6)).sort((a, b) => b.score - a.score);
      state.results = results;
      state.result = results.find((x) => x.business.id === focusId) || results[0];
      reveal(state.result);
      if (liveMissed) toast('OpenStreetMap is slow. Showing sample data for now.');
    };
    if (!known) {
      const read = LV.load(L.lat, L.lng);
      const late = new Promise((res) => setTimeout(() => res(null), 20000));
      Promise.race([read, late]).then((s) => { liveDone = true; liveMissed = !s; finish(); });
      /* Arrived after the report showed sample numbers: check again with it, if you're still looking. */
      read.then((s) => {
        if (s && liveMissed && run === state.run && app.dataset.screen === 'report') {
          toast('Live map data arrived. Updated.');
          check(true, state.result && state.result.business.id);
        }
      });
    }

    let i = 0;
    step(steps[0]);
    state.timer = setInterval(() => {
      i++;
      if (i < steps.length) return step(steps[i]);
      clearInterval(state.timer);
      stepsDone = true;
      if (!liveDone) step('Still reading the map…');
      finish();
    }, quick ? 240 : 520);
  }

  function step(text) {
    const el = $('scanStep');
    el.textContent = text;
    el.classList.remove('step-in');
    void el.offsetWidth;
    el.classList.add('step-in');
  }

  function reveal(r) {
    state.active = 0;
    renderCards(r);
    renderList(r, false);
    renderField(r);
    renderAlternatives(r);

    $('verdictTitle').textContent = r.verdict;
    report.dataset.state = 'done';

    const num = $('scoreNum');
    num.textContent = '0';
    ring.onProgress = (t) => { num.textContent = Math.round(t * r.score); };
    ring.fill(r.score);
  }

  /* Your other ideas are listed in the details; tap one to see its report. */
  function showIdea(id) {
    const r = state.results.find((x) => x.business.id === id);
    if (!r || r === state.result) return;
    state.result = r;
    $('reportScroll').scrollTo({ top: 0 });
    reveal(r);
    show('report');
  }
  $('mine').addEventListener('click', (e) => {
    const b = e.target.closest('[data-biz]');
    if (b) showIdea(b.dataset.biz);
  });

  /* When the idea doesn't fit, say what does. */
  function suggestion(r) {
    if (r.score >= 60) return '';
    const alt = M.alternatives(r.location.id, r.business.id, r.budget).here[0];
    if (!alt || alt.score < 70) return '';
    return ` A ${alt.business.unit} scores ${alt.score} on this street.`;
  }

  /* ---------- pillar cards ---------- */
  const cards = $('cards');

  function renderCards(r) {
    cards.innerHTML = r.pillars.map((p, i) => {
      const v = p.value;
      return `<article class="card" data-i="${i}" aria-roledescription="slide" aria-label="${esc(p.label)}, ${p.score} out of 100">
        <div class="card-glow"></div>
        <div class="card-head"><span class="card-ico">${icon(p.key)}</span><span class="card-label">${esc(p.label)}</span><span class="card-score">${p.score}</span></div>
        <div class="card-body">
          <div class="card-value">${v.pre ? `<span class="pre">${v.pre}</span>` : ''}${esc(v.num)}${v.suf ? `<span class="suf">${esc(v.suf)}</span>` : ''}</div>
          <div class="card-caption">${esc(p.caption)}</div>
          <div class="card-sub">${esc(p.sub)}</div>
        </div>
      </article>`;
    }).join('');
    $('pager').innerHTML = r.pillars.map((p, i) =>
      `<button type="button" role="tab" aria-selected="${i === 0}" aria-label="${esc(p.label)}" data-i="${i}"></button>`
    ).join('');
    cards.scrollLeft = 0;
    focusCards();
  }

  function focusCards() {
    const els = cards.children;
    if (!els.length) return;
    /* Layout units throughout, so the frame's scale doesn't skew the maths. */
    const mid = cards.scrollLeft + cards.clientWidth / 2;
    let best = 0, bestD = Infinity;
    for (let i = 0; i < els.length; i++) {
      const el = els[i];
      const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid) / (el.offsetWidth + 12);
      els[i].style.setProperty('--f', Math.max(0, 1 - d).toFixed(3));
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best !== state.active) {
      state.active = best;
      renderList(state.result, true);
      $('pager').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-selected', String(i === best)));
    }
  }

  function goToCard(i) {
    const el = cards.children[i];
    if (!el) return;
    cards.scrollTo({ left: el.offsetLeft - (cards.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' });
  }

  let raf = 0;
  cards.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(focusCards);
  }, { passive: true });

  $('pager').addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (b) goToCard(+b.dataset.i);
  });
  $('pager').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const next = Math.max(0, Math.min(cards.children.length - 1, state.active + (e.key === 'ArrowRight' ? 1 : -1)));
    goToCard(next);
    $('pager').children[next].focus();
  });

  /* Mouse: drag the cards sideways; a click on a side card brings it to the middle. */
  let drag = null;
  cards.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    drag = { x: e.clientX, left: cards.scrollLeft, moved: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = (e.clientX - drag.x) / scale;
    if (!drag.moved && Math.abs(dx) > 4) { drag.moved = true; cards.classList.add('dragging'); }
    if (drag.moved) cards.scrollLeft = drag.left - dx;
  });
  window.addEventListener('pointerup', () => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    if (moved) {
      cards.classList.remove('dragging');
      goToCard(state.active);
      cards.addEventListener('click', (e) => e.stopPropagation(), { capture: true, once: true });
    }
  });
  cards.addEventListener('click', (e) => {
    const c = e.target.closest('.card');
    if (c && +c.dataset.i !== state.active) goToCard(+c.dataset.i);
  });

  /* ---------- the list under the cards ---------- */
  function rowHtml(row) {
    const side = row.value || row.note
      ? `<span class="row-side"><span class="row-value">${esc(row.value)}</span>${row.note ? `<span class="row-note">${esc(row.note)}</span>` : ''}</span>`
      : '';
    return `<div class="row${row.hi ? ' hi' : ''}">
      <span class="row-main"><span class="row-title">${esc(row.title)}</span>${row.sub ? `<span class="row-sub">${esc(row.sub)}</span>` : ''}</span>${side}
    </div>`;
  }

  let listTimer = 0;
  function renderList(r, animate) {
    const p = r.pillars[state.active];
    const list = $('pillarRows');
    const paint = () => {
      $('listTitle').textContent = p.listTitle;
      list.innerHTML = p.rows.map(rowHtml).join('');
      $('listSources').innerHTML = (p.sources || []).map((s) => `<span class="src src-${s.kind}">${esc(s.text)}</span>`).join('');
      list.classList.remove('fading');
    };
    clearTimeout(listTimer);
    if (!animate) return paint();
    list.classList.add('fading');
    listTimer = setTimeout(paint, 170);
  }

  /* ---------- field checks: what you saw on the street ---------- */
  const kindOf = (b) => b.base || b.id;
  const capFirst = (t) => t.charAt(0).toUpperCase() + t.slice(1);

  function renderField(r) {
    const L = r.location, f = FIELD.get(L.lat, L.lng), kind = kindOf(r.business);
    $('fieldRivalsLabel').textContent = `${capFirst(r.business.plural)} you counted within a 10-minute walk`;
    $('fieldRivals').value = f && f.rivals && f.rivals[kind] != null ? f.rivals[kind] : '';
    $('fieldRent').value = f && f.rent ? Number(f.rent).toLocaleString('en-NG') : '';
    $('fieldNote').value = f && f.note || '';
    $('fieldClear').hidden = !f;
    $('fieldError').hidden = true;
    $('fieldLead').textContent = f
      ? `Your check from ${new Date(f.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} is in use here. Change it any time.`
      : 'Maps miss informal shops, and rents change fast. Count what’s there and ask the rent: your numbers replace the estimates.';
  }

  /* "2.5m", "2,500,000" and "800k" all read as naira. */
  function readNumber(v) {
    v = String(v).trim().toLowerCase().replace(/[,\s₦]/g, '');
    if (!v) return null;
    const mult = /m$/.test(v) ? 1e6 : /k$/.test(v) ? 1e3 : 1;
    const n = Number(v.replace(/[mk]$/, '')) * mult;
    return isFinite(n) && n >= 0 ? n : NaN;
  }

  $('fieldForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const r = state.result;
    if (!r) return;
    const L = r.location, kind = kindOf(r.business);
    const count = readNumber($('fieldRivals').value), rent = readNumber($('fieldRent').value), note = $('fieldNote').value.trim();
    const error =
      Number.isNaN(count) || (count != null && (count % 1 || count > 500)) ? 'Enter how many you counted as a whole number, for example 4.'
      : Number.isNaN(rent) || (rent != null && rent > 0 && rent < 50000) ? 'Enter a year’s rent in naira, for example 2,500,000 or 2.5m.'
      : count == null && !rent && !note ? 'Add a count, a rent or a note first.'
      : '';
    if (error) {
      $('fieldError').textContent = error;
      $('fieldError').hidden = false;
      return;
    }
    const old = FIELD.get(L.lat, L.lng) || {};
    const rivals = Object.assign({}, old.rivals);
    if (count != null) rivals[kind] = count; else delete rivals[kind];
    FIELD.save(L.lat, L.lng, { rivals, rent: rent || null, note });
    toast('Saved on this device');
    check(true, r.business.id);
  });
  $('fieldClear').addEventListener('click', () => {
    const r = state.result;
    if (!r) return;
    FIELD.clear(r.location.lat, r.location.lng);
    toast('Your check is removed');
    check(true, r.business.id);
  });

  /* ---------- better fits ---------- */
  function altRow(alt, kind, current) {
    const up = alt.score > current;
    const title = kind === 'biz' ? alt.business.name : alt.location.street;
    const sub = kind === 'biz' ? alt.verdict : `${alt.location.area} · ${alt.verdict.toLowerCase()}`;
    const data = kind === 'biz' ? `data-biz="${alt.business.id}"` : `data-loc="${alt.location.id}"`;
    return `<button class="row" type="button" ${data}>
      <span class="row-ico">${icon(kind === 'biz' ? iconOf(alt.business) : 'pin')}</span>
      <span class="row-main"><span class="row-title">${esc(title)}</span><span class="row-sub">${esc(sub)}</span></span>
      <span class="row-side"><span class="row-score${up ? ' up' : ''}">${alt.score}</span><span class="row-note">fit score</span></span>
    </button>`;
  }

  function renderAlternatives(r) {
    const mine = state.results.filter((x) => x !== r);
    $('mineTitle').hidden = !mine.length;
    $('mine').innerHTML = mine.map((x) => altRow(x, 'biz', r.score)).join('');
    const alts = M.alternatives(r.location.id, r.business.id, r.budget);
    const here =alts.here.filter((a) => !state.bizs.includes(a.business.id)).slice(0, 3);
    $('altHereTitle').hidden = !here.length;
    $('altHere').innerHTML = here.map((a) => altRow(a, 'biz', r.score)).join('');
    $('altElse').innerHTML = alts.elsewhere.slice(0, 3).map((a) => altRow(a, 'loc', r.score)).join('');
    $('altElseTitle').textContent = `${r.business.name} on other streets`;
  }

  /* Another idea for this street joins your list; another street re-checks all your ideas there. */
  $('altHere').addEventListener('click', (e) => {
    const b = e.target.closest('[data-biz]');
    if (!b) return;
    state.bizs = state.bizs.concat(b.dataset.biz);
    syncSelection();
    check(true, b.dataset.biz);
  });
  $('altElse').addEventListener('click', (e) => {
    const b = e.target.closest('[data-loc]');
    if (!b) return;
    moveToSample(b.dataset.loc);
    syncSelection();
    check(true, state.result.business.id);
  });

  /* ---------- street map ---------- */
  const LAYER_FOR = { demand: 'buyers', spending: 'buyers', competition: 'rivals', friction: 'friction', payback: 'rivals' };
  const LAYERS = ['rivals', 'buyers', 'friction'];
  const whereIs = (bearing, dist) => `${round10(dist)} m ${F.direction(bearing)}`;

  function openMap(layer) {
    const r = state.result;
    if (!r || report.dataset.state !== 'done') return;
    $('mapContext').textContent = `${r.business.name} · ${r.location.street}`;
    $('sheetScroll').scrollTop = 0;
    show('map');
    smap.set(r);
    setLayer(layer, true);
    snapSheet('peek', true);
    ring.stop();
    smap.start();
  }

  const openMapHere = () => state.result && openMap(LAYER_FOR[state.result.pillars[state.active].key]);
  $('mapLink').addEventListener('click', openMapHere);
  $('mapBack').addEventListener('click', () => {
    show('details');
    setTimeout(() => { if (app.dataset.screen !== 'map') smap.stop(); }, 600);
  });

  /* ---------- details ---------- */
  /* The rows behind the open check (they follow the card you're on), where the numbers come from,
     and other ideas and streets. */
  $('detailsBtn').addEventListener('click', () => {
    if (!state.result || report.dataset.state !== 'done') return;
    renderList(state.result, false);
    $('detailsScroll').scrollTop = 0;
    show('details');
  });
  $('detailsBack').addEventListener('click', () => {
    show('report');
    ring.start();
  });

  $('layers').addEventListener('click', (e) => {
    const b = e.target.closest('[data-layer]');
    if (b) setLayer(b.dataset.layer, false);
  });
  $('layers').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = LAYERS.indexOf(smap.layer) + (e.key === 'ArrowRight' ? 1 : -1);
    const next = LAYERS[(i + LAYERS.length) % LAYERS.length];
    setLayer(next, false);
    $('layers').querySelector(`[data-layer="${next}"]`).focus();
  });

  function setLayer(layer, instant) {
    $('layers').style.setProperty('--i', LAYERS.indexOf(layer));
    $('layers').querySelectorAll('[data-layer]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.layer === layer)));
    smap.select(-1);
    smap.setLayer(layer, instant);
    renderMapPanel(layer, !instant);
  }

  /* Legend, three stats and a list for the layer on show. */
  function renderMapPanel(layer, animate) {
    const r = state.result, L = r.location, B = r.business, map = L.map;
    let legend, stats, title, rows, label;

    if (layer === 'rivals') {
      const spots = r.spots;
      const near = spots.filter((s) => s.d <= 300).length;
      legend = [['lg-rival', B.plural[0].toUpperCase() + B.plural.slice(1)], ['lg-site', 'Your site'], ['lg-ring', '200 m rings']];
      stats = [[spots.length, spots.length === 1 ? B.unit : B.plural], [near, 'within 300 m'], [spots.length ? round10(spots[0].d) + ' m' : '—', 'to the nearest']];
      title = 'Nearest ' + B.plural;
      const named = spots.map((s, i) => ({ s, i })).filter((x) => x.s.name).slice(0, 8);
      rows = named.map(({ s, i }) =>
        `<button class="row" type="button" data-i="${i}">
          <span class="row-main"><span class="row-title">${esc(s.name)}</span><span class="row-sub">${whereIs(s.bearing, s.d)}</span></span>
          <span class="row-side"><span class="row-value">~${Math.round(s.v)}</span><span class="row-note">sales a day</span></span>
        </button>`);
      if (spots.length > named.length) rows.push(rowHtml({ title: `And ${spots.length - named.length} more`, sub: 'tap any warm dot on the map' }));
      if (!spots.length) rows.push(rowHtml({ title: `No ${B.plural} yet`, sub: 'within 800 m' }));
      label = `Map of 800 metres around the site on ${L.street}: ${spots.length} ${B.plural}` + (spots.length ? `, the nearest ${whereIs(spots[0].bearing, spots[0].d)}.` : '.');
    } else if (layer === 'buyers') {
      const areas = FF.StreetMap.areas(r);
      const top = Object.keys(L.segments).sort((a, b) => L.segments[b] - L.segments[a])[0];
      legend = [['lg-ramp', 'Fewer to more homes'], ['lg-site', 'Your site']];
      stats = [[F.count(L.households), 'homes'], [F.count(L.footfall), 'pass each day'], [Math.round(L.segments[top] * 100) + '%', D.SEGMENTS[top].toLowerCase()]];
      title = 'Where buyers live';
      rows = areas.map((a) => rowHtml({ title: a.label, sub: `Mostly ${D.SEGMENTS[a.seg].toLowerCase()} · ${whereIs(a.bearing, a.dist)}`, value: F.count(a.homes), note: 'homes' }));
      rows.push(rowHtml({ title: 'Passers-by', sub: `on ${L.street}`, value: F.count(L.footfall), note: 'a day' }));
      label = `Map of where homes are around ${L.street}. Most buyers live ${areas[0].label.toLowerCase()}, about ${F.count(areas[0].homes)} homes.`;
    } else {
      legend = [['lg-flood', 'Floods'], ['lg-jam', 'Jams'], ['lg-mark', 'Landmarks']];
      stats = [[map.flood.length, map.flood.length === 1 ? 'flood zone' : 'flood zones'], [map.jams.length, 'jam spots'], [L.grid + ' h', 'grid power a day']];
      title = 'Trouble spots';
      rows = map.flood.map((f) => rowHtml({ title: f.label, sub: 'Floods in heavy rain', value: round10(f.dist) + ' m', note: F.direction(f.bearing), hi: true }))
        .concat(map.jams.map((j) => rowHtml({ title: j.label, sub: 'Jams ' + j.note, value: round10(j.dist) + ' m', note: F.direction(j.bearing), hi: true })))
        .concat([
          rowHtml({ title: 'Grid power', sub: 'a generator covers the rest', value: L.grid + ' h', note: 'a day' }),
          rowHtml({ title: 'Street & association dues', sub: 'collected weekly', value: F.naira(L.levies), note: 'a week' })
        ]);
      label = `Map of trouble spots around ${L.street}. Floods: ${map.flood.map((f) => f.label).join(', ')}. Jams: ${map.jams.map((j) => j.label).join(', ')}.`;
    }

    $('map').setAttribute('aria-label', label);
    $('legend').innerHTML = legend.map(([cls, text]) => `<span><i class="${cls}"></i>${esc(text)}</span>`).join('');
    $('mapStats').innerHTML = stats.map(([v, l]) => `<div class="stat"><span class="stat-value">${esc(v)}</span><span class="stat-label">${esc(l)}</span></div>`).join('');

    const list = $('mapRows');
    const paint = () => {
      $('mapListTitle').textContent = title;
      list.innerHTML = rows.join('');
      list.classList.remove('fading');
    };
    clearTimeout(renderMapPanel.timer);
    if (!animate) return paint();
    list.classList.add('fading');
    renderMapPanel.timer = setTimeout(paint, 170);
  }

  /* A rival picked on the map lights its row; a row picked in the list lights its dot. */
  function markRow(i) {
    $('mapRows').querySelectorAll('[data-i]').forEach((el) => el.classList.toggle('sel', +el.dataset.i === i));
  }
  smap.onSelect = markRow;
  $('mapRows').addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    const i = +b.dataset.i;
    const next = smap.selected === i ? -1 : i;
    smap.select(next);
    markRow(next);
    if (next >= 0 && sheetState === 'full') snapSheet('half');
  });

  /* ---------- the map's sheet ---------- */
  /* Three resting heights: peek (layers and stats), half, and full (the list, under the top bar).
     The map glides up as the sheet grows so the site stays in the middle of the map that's left. */
  const sheet = $('sheet'), stage = $('mapStage'), grab = $('sheetGrab');
  const SNAPS = ['peek', 'half', 'full'];
  let sheetState = 'peek';

  function sheetHeights() {
    const H = mapScreen.clientHeight;
    const top = $('mapTop').offsetTop + $('mapTop').offsetHeight + 8;
    const t = $('mapListTitle');
    const peek = Math.round(t.offsetTop + t.offsetHeight + 24);
    const full = H - top - 4;
    return { peek: peek, half: Math.min(full, Math.max(peek + 140, Math.round(H * 0.56))), full: full, top: top };
  }
  function setSheetHeight(h) {
    const hs = sheetHeights();
    h = Math.max(hs.peek - 40, Math.min(hs.full, h));
    sheet.style.height = h + 'px';
    stage.style.transform = `translateY(${-Math.max(0, (h - hs.top) / 2)}px)`;
  }
  function snapSheet(name, instant) {
    sheetState = name;
    if (instant) mapScreen.classList.add('no-anim');
    setSheetHeight(sheetHeights()[name]);
    if (instant) { void sheet.offsetHeight; mapScreen.classList.remove('no-anim'); }
    grab.setAttribute('aria-expanded', String(name !== 'peek'));
    grab.setAttribute('aria-label', name === 'full' ? 'Show less' : 'Show more');
  }

  let sdrag = null, dragged = false;
  grab.addEventListener('pointerdown', (e) => {
    sdrag = { y: e.clientY, h: sheet.offsetHeight, lastY: e.clientY, t: performance.now(), v: 0, moved: false };
    grab.setPointerCapture(e.pointerId);
  });
  grab.addEventListener('pointermove', (e) => {
    if (!sdrag) return;
    const dy = (e.clientY - sdrag.y) / scale;
    if (!sdrag.moved && Math.abs(dy) > 4) { sdrag.moved = true; mapScreen.classList.add('dragging'); }
    if (!sdrag.moved) return;
    const now = performance.now();
    sdrag.v = (e.clientY - sdrag.lastY) / scale / Math.max(1, now - sdrag.t);
    sdrag.lastY = e.clientY; sdrag.t = now;
    setSheetHeight(sdrag.h - dy);
  });
  const endDrag = () => {
    if (!sdrag) return;
    const d = sdrag;
    sdrag = null;
    if (!d.moved) return;
    dragged = true;
    mapScreen.classList.remove('dragging');
    const hs = sheetHeights(), h = sheet.offsetHeight;
    let pick;
    if (Math.abs(d.v) > 0.4) {
      /* A flick goes one stop in its direction. */
      pick = d.v < 0 ? SNAPS.find((s) => hs[s] > h + 4) || 'full' : SNAPS.slice().reverse().find((s) => hs[s] < h - 4) || 'peek';
    } else {
      pick = SNAPS.reduce((a, b) => Math.abs(hs[b] - h) < Math.abs(hs[a] - h) ? b : a);
    }
    snapSheet(pick);
  };
  grab.addEventListener('pointerup', endDrag);
  grab.addEventListener('pointercancel', endDrag);
  /* A tap (or Enter) steps up through the heights, and from full back to peek. */
  grab.addEventListener('click', () => {
    if (dragged) { dragged = false; return; }
    snapSheet(SNAPS[(SNAPS.indexOf(sheetState) + 1) % SNAPS.length]);
  });
  /* A scroll wheel over the sheet opens it before it scrolls it, and closes it from the top. */
  let wheelAt = 0;
  sheet.addEventListener('wheel', (e) => {
    const now = performance.now(), scroller = $('sheetScroll');
    if (now - wheelAt < 450) { if (sheetState !== 'full') e.preventDefault(); return; }
    if (e.deltaY > 0 && sheetState !== 'full') {
      e.preventDefault(); wheelAt = now;
      snapSheet(SNAPS[SNAPS.indexOf(sheetState) + 1]);
    } else if (e.deltaY < 0 && sheetState !== 'peek' && scroller.scrollTop <= 0) {
      e.preventDefault(); wheelAt = now;
      snapSheet(SNAPS[SNAPS.indexOf(sheetState) - 1]);
    }
  }, { passive: false });
  window.addEventListener('resize', () => { if (app.dataset.screen === 'map') snapSheet(sheetState, true); });

  /* ---------- copy a summary ---------- */
  function toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove('show'), 1800);
  }

  $('shareBtn').addEventListener('click', () => {
    const r = state.result;
    if (!r || report.dataset.state !== 'done') return;
    const lines = [
      `Footfall: ${r.business.name} on ${r.location.street}, ${r.location.area}`,
      `Fit score ${r.score}/100 · ${r.verdict}`,
      r.summary + suggestion(r),
      ''
    ].concat(r.pillars.map((p) => `${p.label} (${p.score}): ${p.value.pre}${p.value.num}${p.value.suf} ${p.caption}, ${p.sub}`));
    if (state.results.length > 1) lines.push('', 'All your ideas here: ' + state.results.map((x) => `${x.business.name} ${x.score}`).join(', '));
    lines.push('', r.live ? 'Shops, banks and roads from OpenStreetMap; the rest is sample data.' : 'Sample data for a prototype.');
    const text = lines.join('\n');
    if (!navigator.clipboard) return toast('Couldn’t copy here');
    navigator.clipboard.writeText(text).then(() => toast('Summary copied'), () => toast('Couldn’t copy here'));
  });

  /* ---------- start ---------- */
  renderPills();
  syncBudget();
  syncSelection();
})();
