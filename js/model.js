/* Footfall: the scoring model.
 *
 * evaluate(street, business, budget) answers one question: should this business open on this street?
 * It scores five things, each 0–100, and blends them into one fit score:
 *   demand       how much of this is bought within a 10-minute walk, each week
 *   spending     whether homes here spend enough on this category to be regular buyers
 *   competition  how many shops of this kind the street can carry, against how many are open
 *   friction     what power, flooding, traffic and street dues cost, against the profit they eat
 *   payback      how long it takes to earn back the cash needed to open
 *
 * Live data (FF.live, from OpenStreetMap) and your field checks (FF.field) refine the sample data where
 * they have something to say; every check lists where its numbers came from.
 */
(function () {
  var D = window.FF.data;
  var BASE_SPEND = 45000;      // weekly household spend the tickets in data.js are priced for
  var REF_HOMES = 12000;       // the typical street demand is compared against
  var REF_FOOTFALL = 30000;
  var NEWCOMER = 0.9;          // a new shop wins a little less than an even share at first
  var WEIGHTS = { demand: 0.22, spending: 0.18, competition: 0.22, friction: 0.15, payback: 0.23 };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function round(n) { return Math.round(n); }

  /* Same street and business always give the same rival names and distances. */
  function seeded(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () {
      h += 0x6D2B79F5;
      var t = h;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- formatting ---------- */
  function trim(s) { return s.replace(/\.0$/, ''); }
  function nairaParts(n) {
    var neg = n < 0; n = Math.abs(n);
    var p;
    if (n < 1000) p = { num: String(round(n)), suf: '' };
    else if (n < 1e6) p = { num: trim((n / 1e3).toFixed(n < 1e4 ? 1 : 0)), suf: 'k' };
    else p = { num: trim((n / 1e6).toFixed(n < 1e7 ? 1 : 0)), suf: 'M' };
    p.pre = (neg ? '−' : '') + '₦';
    return p;
  }
  function countParts(n) {
    if (n < 1000) return { pre: '', num: String(round(n)), suf: '' };
    return { pre: '', num: trim((n / 1e3).toFixed(n < 1e4 ? 1 : 0)), suf: 'k' };
  }
  function naira(n) { var p = nairaParts(n); return p.pre + p.num + p.suf; }
  function count(n) { var p = countParts(n); return p.num + p.suf; }
  function plural(n, one, many) { return n === 1 ? one : many; }
  /* Compass bearing (0 = north, clockwise) to words: 'north-east'. */
  function direction(bearing) {
    var names = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
    return names[Math.round(((bearing % 360) + 360) % 360 / 45) % 8];
  }

  function ROAD_WORDS(h) {
    h = String(h || '').replace(/_link$/, '');
    return { motorway: 'an expressway', trunk: 'an expressway', primary: 'a main road', secondary: 'a main road', tertiary: 'a through street',
      residential: 'a residential street', living_street: 'a residential street', unclassified: 'a minor road', road: 'a minor road', service: 'a service lane' }[h] || 'a road';
  }

  /* ---------- the model ---------- */
  function evaluate(locId, bizId, budget) {
    var L = find(D.LOCATIONS, locId), B = find(D.BUSINESSES, bizId);
    var kind = B.base || B.id;
    var FFG = window.FF;
    var live = FFG.live ? FFG.live.get(L.lat, L.lng) : null;
    var field = FFG.field ? FFG.field.get(L.lat, L.lng) : null;

    /* Live: banks, supermarkets and clinics nearby lift spending a little; a bare area lowers it. */
    var anchorLift = live ? clamp(0.9 + 0.06 * Math.log(1 + live.anchorIndex) / Math.LN2, 0.9, 1.2) : 1;
    var spendHome = L.spend * anchorLift;
    /* Live: on an expressway many passers-by are in vehicles going somewhere else; bus stops bring
       people out on foot. */
    var road = live && live.road;
    var through = road && /^(motorway|trunk)/.test(road.highway);
    var stops = live ? Math.min(live.busStops, 4) : 0;
    var footfall = L.footfall * (through ? 0.85 : 1) * (1 + 0.05 * stops);
    var unpaved = !!road && road.paved === false;

    var income = spendHome / BASE_SPEND;
    var incomeLift = clamp(Math.pow(income, B.elastic), 0.4, 2.2);
    var ticket = B.ticket * clamp(Math.pow(income, 0.35), 0.75, 1.5);
    var cashLift = B.usesCash ? L.cashUse / 0.6 : 1;
    var freq = B.freq * cashLift;

    /* Spending power: what a home spends on this category, against what a regular buyer spends. */
    var catSpend = spendHome * L.mix[B.category];
    var regular = freq * ticket;
    var afford = catSpend / regular;
    var affordCap = Math.pow(Math.min(1, afford), 0.7);

    /* Demand: purchases from homes in the catchment, plus passers-by. */
    var segRows = [], homePurchases = 0;
    Object.keys(L.segments).forEach(function (s) {
      var share = L.segments[s];
      var n = L.households * share * freq * B.affinity[s] * incomeLift * B.local * affordCap;
      homePurchases += n;
      segRows.push({ key: s, n: n, share: share });
    });
    var passers = footfall * 7 * B.capture * cashLift;
    var weekly = homePurchases + passers;
    var market = weekly * ticket;

    /* Demand index: buying here against a typical street (12,000 homes, 30,000 passers-by a day). */
    var typical = REF_HOMES * B.freq * B.local + REF_FOOTFALL * 7 * B.capture;
    var demandIndex = weekly / typical;

    /* Friction: what the street costs you that a spreadsheet usually leaves out. */
    var genHours = B.open * (1 - L.grid / 24);
    var power = genHours * 30 * B.power;
    var dues = L.levies * 4.33 * (B.duesShare || 1);
    var floodRisk = Math.min(1, L.flood + (unpaved ? 0.1 : 0)) * B.floodHit;
    var floodDays = floodRisk * 14;
    var floodDamage = floodRisk * 15000;               // stock and clean-up, averaged over the year
    var trafficRisk = Math.min(1, L.traffic * (unpaved ? 1.3 : 1)) * B.trafficHit;
    var traffic = trafficRisk * 60000;                 // late supplies, extra trips, lost hours
    var fieldRent = field && field.rent > 0 ? field.rent : 0;
    var rentYear = fieldRent || L.rent * B.rentSize;

    /* Room: how many shops can break even on this street, at this street's rent and running costs. */
    var fixedHere = rentYear / 12 + B.staff + power + dues + traffic + floodDamage;
    var breakEven = fixedHere / B.margin / 4.33;
    var room = market / breakEven;
    /* Rivals: what you counted, else what OpenStreetMap shows, else the estimate. Maps miss informal
       shops, so a short map count never lowers the estimate. */
    var mapped = live && live.rivals[kind] || [];
    var estimate = L.competitors[kind];
    var fieldRivals = field && field.rivals && field.rivals[kind] != null ? field.rivals[kind] : null;
    var rivalSrc = fieldRivals != null ? 'field' : live && mapped.length >= estimate ? 'live' : 'estimate';
    var rivals = rivalSrc === 'field' ? fieldRivals : rivalSrc === 'live' ? mapped.length : estimate;
    var saturation = rivals / Math.max(room, 0.1);

    /* Your shop. */
    var yourWeekly = market / (rivals + 1) * NEWCOMER;
    var sales = yourWeekly * 4.33;
    var gross = sales * B.margin;
    var flood = floodDays * (yourWeekly / 7) * B.margin / 12 + floodDamage;
    var hidden = power + dues + flood + traffic;

    /* Payback. Lagos landlords usually want a year upfront, plus agency and legal fees. */
    var rentUpfront = rentYear * 1.2;
    var startup = B.setup + rentUpfront;
    var running = rentYear / 12 + B.staff + hidden;
    var profit = gross - running;
    var months = profit > 0 ? startup / profit : Infinity;

    /* Scores. */
    var s = {
      demand: clamp(100 * (1 - Math.exp(-1.1 * demandIndex)), 3, 100),
      spending: clamp(100 * (1 - Math.exp(-afford * 0.9)), 3, 100),
      competition: clamp(120 - 60 * saturation, 3, 100),
      friction: clamp(100 - 110 * hidden / Math.max(gross, rentYear / 12 + B.staff + hidden), 3, 100),
      payback: profit > 0 ? clamp(118 - 1.5 * months, 3, 100) : 3
    };
    var score = 0;
    Object.keys(WEIGHTS).forEach(function (k) { score += s[k] * WEIGHTS[k]; });
    /* Deal-breakers: a shop that loses money is never better than risky, and one that takes more than
       three years to earn back its cash is never a strong fit, however good the street looks. */
    if (profit <= 0) score = Math.min(score, 52);
    else if (months > 36) score = Math.min(score, 72);
    score = round(score);

    var verdict = score >= 75 ? 'Strong fit' : score >= 60 ? 'Workable, with conditions' : score >= 45 ? 'Risky' : 'Mismatch';

    /* ---------- what the screens show ---------- */
    var blockers = {
      power: power > 0.15 * gross,
      flood: floodRisk > 0.35,
      traffic: trafficRisk > 0.6,
      dues: dues > 0.06 * gross
    };
    var blockerCount = Object.keys(blockers).filter(function (k) { return blockers[k]; }).length;

    segRows.sort(function (a, b) { return b.n - a.n; });
    var demandRows = segRows.map(function (r) {
      return { title: D.SEGMENTS[r.key], sub: round(r.share * 100) + '% of homes', value: count(r.n), note: 'a week' };
    });
    demandRows.push({ title: 'Passers-by', sub: count(footfall) + ' people a day' + (through ? ', many in vehicles' : ''), value: count(passers), note: 'a week' });
    if (live) demandRows.push({ title: 'Bus stops', sub: 'within ' + (FFG.live.STOP_R || 400) + ' m, on OpenStreetMap', value: String(live.busStops), note: live.busStops ? 'bring walkers' : '' });

    var mixKeys = Object.keys(L.mix).filter(function (k) { return k !== 'other'; });
    mixKeys.sort(function (a, b) { return L.mix[b] - L.mix[a]; });
    var spendRows = [{ title: 'Average home', sub: anchorLift !== 1 ? 'everything it buys, ' + (anchorLift > 1 ? 'up ' : 'down ') + Math.abs(round((anchorLift - 1) * 100)) + '% for what’s nearby' : 'everything it buys', value: naira(spendHome), note: 'a week' }];
    if (live) {
      var a = live.anchors;
      spendRows.push({ title: 'Banks, supermarkets & clinics', sub: a.bank + ' ' + plural(a.bank, 'bank', 'banks') + ' · ' + a.supermarket + ' ' + plural(a.supermarket, 'supermarket', 'supermarkets') + ' · ' + a.clinic + ' ' + plural(a.clinic, 'clinic', 'clinics') + ' within 1 km', value: String(a.bank + a.supermarket + a.clinic), note: 'on the map' });
    }
    mixKeys.slice(0, 6).concat(mixKeys.slice(0, 6).indexOf(B.category) < 0 ? [B.category] : []).forEach(function (k) {
      spendRows.push({ title: D.CATEGORIES[k], sub: round(L.mix[k] * 100) + '% of spend', value: naira(spendHome * L.mix[k]), note: 'a week', hi: k === B.category });
    });

    /* Rivals: most line the main road (just off its edge), the rest sit on side streets. */
    var rand = seeded((L.seed || L.id) + ':' + B.id);
    var perRival = market / (rivals + 1) / 7 / ticket;
    var main = L.map.roads[0], ra = main.angle * Math.PI / 180, roadOff = main.offset || 0;
    var onMap = mapped.slice(0, rivals).map(function (m) { return { d: m.d, bearing: m.bearing, v: perRival * (0.55 + rand() * 0.9), mapName: m.name, live: true }; });
    var rivalList = [];
    for (var i = onMap.length; i < rivals; i++) {
      var d = 40 + rand() * 760, bearing, dist = d;
      if (rand() < 0.6 && Math.abs(roadOff) < 650) {
        /* Just off the main road's edge, somewhere along it inside the 800 m. */
        var across = roadOff + (rand() < 0.5 ? -1 : 1) * (35 + rand() * 20);
        var t = (rand() < 0.5 ? 1 : -1) * Math.min(d, Math.sqrt(Math.max(0, 790 * 790 - across * across)));
        var east = Math.sin(ra) * t + Math.cos(ra) * across, north = Math.cos(ra) * t - Math.sin(ra) * across;
        bearing = Math.atan2(east, north) * 180 / Math.PI;
        dist = Math.max(30, Math.sqrt(east * east + north * north));
      } else {
        bearing = rand() * 360;
      }
      rivalList.push({ d: dist, bearing: (bearing % 360 + 360) % 360, v: perRival * (0.55 + rand() * 0.9) });
    }
    var names = B.rivals.slice();
    for (var j = names.length - 1; j > 0; j--) { var k = Math.floor(rand() * (j + 1)); var t = names[j]; names[j] = names[k]; names[k] = t; }
    rivalList.sort(function (a, b) { return a.d - b.d; });
    rivalList.forEach(function (rv, n) { rv.name = names[n] || null; });
    onMap.forEach(function (rv) { rv.name = rv.mapName || 'Unnamed ' + B.unit; });
    rivalList = onMap.concat(rivalList).sort(function (a, b) { return a.d - b.d; });
    var shown = Math.min(rivals, 6);
    var compRows = [];
    for (var r = 0; r < shown; r++) {
      var rv = rivalList[r];
      if (!rv.name) continue;
      compRows.push({ title: rv.name, sub: round(rv.d / 10) * 10 + ' m ' + direction(rv.bearing) + (rv.live ? ' · on the map' : ' · estimated'), value: '~' + round(rv.v), note: 'sales a day' });
    }
    var listed = compRows.length;
    if (rivals > listed) compRows.push({ title: 'And ' + (rivals - listed) + ' more', sub: 'within 800 m', value: '', note: '' });
    if (rivals === 0) compRows.push({ title: 'No ' + B.plural + ' yet', sub: 'within 800 m', value: '', note: '' });

    var frictionRows = [
      { title: 'Power', sub: L.notes.power, value: naira(power), note: 'a month on fuel', hi: blockers.power },
      { title: 'Flooding', sub: L.notes.flood, value: round(floodDays) + ' ' + plural(round(floodDays), 'day', 'days'), note: 'lost a year', hi: blockers.flood },
      { title: 'Traffic', sub: L.notes.traffic, value: naira(traffic), note: 'a month in delays', hi: blockers.traffic },
      { title: 'Street & association dues', sub: naira(L.levies) + ' collected weekly', value: naira(dues), note: 'a month', hi: blockers.dues },
      road ? { title: 'The road', sub: (road.name ? road.name + ', ' + ROAD_WORDS(road.highway) : ROAD_WORDS(road.highway).replace(/^a/, 'A')) + (unpaved ? ': slow deliveries, worse in rain' : ''), value: road.paved === false ? 'Unpaved' : road.paved ? 'Paved' : 'Surface not mapped', note: 'on the map', hi: unpaved } : null,
      { title: B.licence.title, sub: B.licence.note, value: 'Before', note: 'you open' }
    ].filter(Boolean);

    var short = budget - startup;
    var paybackRows = [
      { title: 'Rent upfront', sub: fieldRent ? 'the ' + naira(fieldRent) + ' a year you were quoted, plus fees' : '1 year, plus agency & legal fees', value: naira(rentUpfront), note: '' },
      { title: 'Fit-out, equipment & stock', sub: 'to open the doors', value: naira(B.setup), note: '' },
      { title: 'Cash needed to open', sub: short >= 0 ? 'your ' + naira(budget) + ' covers it' : 'your ' + naira(budget) + ' is ' + naira(-short) + ' short', value: naira(startup), note: '', hi: short < 0 },
      { title: 'Sales a month', sub: 'your share of ' + (rivals + 1) + ' ' + B.plural, value: naira(sales), note: '' },
      { title: 'Running costs', sub: 'rent, staff, power, dues', value: naira(running), note: 'a month' },
      { title: profit > 0 ? 'Profit a month' : 'Loss a month', sub: 'after every cost above', value: naira(Math.abs(profit)), note: '', hi: profit <= 0 }
    ];

    var monthsLabel = !isFinite(months) ? { pre: '', num: 'Never', suf: '' }
      : months > 99 ? { pre: '', num: '99+', suf: ' mo' } : { pre: '', num: String(Math.max(1, round(months))), suf: ' mo' };

    /* Where each check's numbers came from: live (OpenStreetMap), field (you), or sample. */
    var SAMPLE = { kind: 'sample', text: 'Sample data' };
    var src = {
      demand: live ? [{ kind: 'live', text: 'Road & bus stops: OpenStreetMap' }, { kind: 'sample', text: 'Homes & passers-by: sample' }] : [SAMPLE],
      spending: live ? [{ kind: 'live', text: 'Banks, shops & clinics: OpenStreetMap' }, { kind: 'sample', text: 'Household spending: sample' }] : [SAMPLE],
      competition: rivalSrc === 'field' ? [{ kind: 'field', text: 'Rival count: your field check' }]
        : rivalSrc === 'live' ? [{ kind: 'live', text: mapped.length + ' found on OpenStreetMap' }]
        : live ? [{ kind: 'sample', text: 'Estimate: sample' }, { kind: 'live', text: mapped.length + ' on OpenStreetMap' }] : [SAMPLE],
      friction: road ? [{ kind: 'live', text: 'Road: OpenStreetMap' }, { kind: 'sample', text: 'Power, flooding, traffic, dues: sample' }] : [SAMPLE],
      payback: fieldRent ? [{ kind: 'field', text: 'Rent: your field check' }, { kind: 'sample', text: 'Setup costs: sample' }] : [SAMPLE]
    };

    var pillars = [
      { key: 'demand', sources: src.demand, label: 'Demand', score: round(s.demand), value: countParts(weekly), caption: 'purchases a week', sub: naira(market) + ' spent weekly', rows: demandRows, listTitle: 'Who buys' },
      { key: 'spending', sources: src.spending, label: 'Spending power', score: round(s.spending), value: nairaParts(catSpend), caption: 'per home, weekly', sub: 'on ' + D.CATEGORIES[B.category].toLowerCase(), rows: spendRows, listTitle: 'Where the money goes' },
      { key: 'competition', sources: src.competition, label: 'Competition', score: round(s.competition), value: countParts(rivals), caption: B.plural + ' within 800 m', sub: 'room for about ' + Math.max(0, round(room)), rows: compRows, listTitle: 'Nearest ' + B.plural },
      { key: 'friction', sources: src.friction, label: 'Friction', score: round(s.friction), value: nairaParts(hidden), caption: 'hidden costs a month', sub: blockerCount ? blockerCount + ' serious ' + plural(blockerCount, 'risk', 'risks') : 'no serious risks', rows: frictionRows, listTitle: 'What this street costs you' },
      { key: 'payback', sources: src.payback, label: 'Payback', score: round(s.payback), value: monthsLabel, caption: isFinite(months) ? 'to earn it back' : 'at these numbers', sub: naira(startup) + ' to open', rows: paybackRows, listTitle: 'The money' }
    ];

    /* One-line read: the strongest reason to do it, then the catch. */
    var strong = {
      demand: 'About ' + count(weekly) + ' ' + B.unit + ' purchases happen within a 10-minute walk each week.',
      spending: 'Homes here spend ' + naira(catSpend) + ' a week on ' + D.CATEGORIES[B.category].toLowerCase() + ', more than a regular buyer needs.',
      competition: rivals === 0 ? 'No ' + B.plural + ' within 800 m yet.' : 'The street has room for about ' + round(room) + ' ' + B.plural + ', and only ' + rivals + ' are open.',
      friction: 'Running costs on this street are low.',
      payback: 'You could earn back ' + naira(startup) + ' in about ' + round(months) + ' months.'
    };
    var weak = {
      demand: 'too few people nearby buy this often enough.',
      spending: 'homes spend only ' + naira(catSpend) + ' a week on ' + D.CATEGORIES[B.category].toLowerCase() + ', less than a regular buyer needs.',
      competition: rivals + ' ' + B.plural + ' already split buyers the street can only carry about ' + Math.max(1, round(room)) + ' of.',
      friction: 'power, flooding, traffic and dues take about ' + naira(hidden) + ' a month.',
      payback: isFinite(months) ? 'it takes about ' + (months > 99 ? '8+ years' : round(months) + ' months') + ' to earn back ' + naira(startup) + '.' : 'at this rent and competition, it doesn’t make a profit.'
    };
    var order = Object.keys(s).sort(function (a, b) { return s[b] - s[a]; });
    var best = order[0], worst = order[order.length - 1];
    var summary = (s[best] >= 55 ? strong[best] : '') + (s[worst] < 60 ? ' The catch: ' + weak[worst] : ' Nothing here is a deal-breaker.');
    if (short < 0 && profit > 0) summary += ' You’d need ' + naira(-short) + ' more than your budget to open.';
    summary = summary.trim();

    return {
      location: L, business: B, budget: budget, live: !!live, field: field,
      score: score, verdict: verdict, summary: summary, scores: s, pillars: pillars, spots: rivalList,
      numbers: { weekly: weekly, market: market, room: room, rivals: rivals, sales: sales, gross: gross, hidden: hidden, running: running, profit: profit, startup: startup, months: months, afford: afford }
    };
  }

  /* Other businesses on the same street, and the same business on other streets, best first. */
  function alternatives(locId, bizId, budget) {
    var here = D.BUSINESSES.filter(function (b) { return b.id !== bizId && !b.custom; }).map(function (b) { return evaluate(locId, b.id, budget); });
    var elsewhere = D.LOCATIONS.filter(function (l) { return l.id !== locId && !l.custom; }).map(function (l) { return evaluate(l.id, bizId, budget); });
    var desc = function (a, b) { return b.score - a.score; };
    return { here: here.sort(desc), elsewhere: elsewhere.sort(desc) };
  }

  /* ---------- a spot dropped on the map ---------- */

  var COVER = 2500;            // how far from a sample street a pin can be and still use its data
  var DEG = Math.PI / 180;

  /* Metres east and north from one point to another (fine at city scale). */
  function offset(from, lat, lng) {
    return { e: (lng - from.lng) * 111320 * Math.cos(from.lat * DEG), n: (lat - from.lat) * 110540 };
  }

  /* The sample street nearest a point, and how far it is in metres. */
  function nearest(lat, lng) {
    var best = null, bestD = Infinity;
    D.LOCATIONS.forEach(function (l) {
      if (l.custom || l.lat == null) return;
      var v = offset(l, lat, lng), d = Math.sqrt(v.e * v.e + v.n * v.n);
      if (d < bestD) { bestD = d; best = l; }
    });
    return best && { location: best, dist: bestD };
  }

  /* A street's data, moved to a pin. The pin keeps the area's people and spending, but:
       off the main road     fewer passers-by, cheaper rent
       nearer dense streets  more homes in the 10-minute walk (and a few more rivals)
       in a flood zone       more flooding; by a jam spot, more traffic
     The street map is the sample street's sketch, redrawn around the pin.
     road is the street the map says the pin is on, when known: if that is the main road itself, the pin
     is on it, however the road bends away from the sketch's straight line. */
  function sameRoad(a, b) {
    var core = function (x) { return String(x || '').toLowerCase().replace(/\b(street|road|avenue|way|close|crescent|drive|st|rd)\b\.?/g, '').replace(/[^a-z]/g, ''); };
    return !!a && !!b && core(a) === core(b);
  }

  function pinLocation(lat, lng, name, road) {
    var near = nearest(lat, lng);
    if (!near || near.dist > COVER) return null;
    var L0 = near.location, m0 = L0.map, v = offset(L0, lat, lng);
    var a = m0.roads[0].angle * DEG;
    var onMain = sameRoad(road, m0.roads[0].name || L0.street);
    var across = v.e * Math.cos(a) - v.n * Math.sin(a);
    var off = onMain ? 0 : Math.abs(across);

    var moved = function (x) {
      var e = Math.sin(x.bearing * DEG) * x.dist - v.e, n = Math.cos(x.bearing * DEG) * x.dist - v.n;
      return Object.assign({}, x, { bearing: (Math.atan2(e, n) / DEG + 360) % 360, dist: Math.sqrt(e * e + n * n) });
    };
    var prox = function (d) { var x = Math.max(0, d - 300); return Math.exp(-x * x / (2 * 450 * 450)); };

    var areas0 = m0.areas, areas1 = areas0.map(moved);
    var at0 = areas0.reduce(function (s, x) { return s + x.w * prox(x.dist); }, 0);
    var at1 = areas1.reduce(function (s, x) { return s + x.w * prox(x.dist); }, 0);
    var homes = clamp(0.35 + 0.65 * at1 / at0, 0.35, 1.4);

    /* Flooding and traffic change against where the street's own spot sits. */
    var wetness = function (list) {
      var edge = list.reduce(function (m, f) { return Math.min(m, f.dist - f.r); }, Infinity);
      return edge < 0 ? 2.5 : edge < 250 ? 1.3 : 0.75;
    };
    var jamness = function (list) { return list.some(function (j) { return j.dist < 150; }) ? 1.2 : 1; };
    var floods = m0.flood.map(moved), jams = m0.jams.map(moved);
    var onRoad = Math.exp(-off / 150);

    var areasNear = areas1.map(function (x) { return Object.assign({}, x, { w: x.w * prox(x.dist) }); }).filter(function (x) { return x.w > 0.12; });
    if (!areasNear.length) {
      var closest = areas1.slice().sort(function (x, y) { return x.dist - y.dist; })[0];
      areasNear = [Object.assign({}, closest, { w: 0.15 })];
    }

    var competitors = {};
    Object.keys(L0.competitors).forEach(function (k) { competitors[k] = Math.max(0, round(L0.competitors[k] * clamp(0.5 + 0.5 * at1 / at0, 0.4, 1.3))); });

    return Object.assign({}, L0, {
      id: 'pin', custom: true, base: L0.id, lat: lat, lng: lng,
      seed: 'pin:' + lat.toFixed(4) + ',' + lng.toFixed(4),
      street: name || 'Your pin', area: L0.area,
      offRoad: off, onMain: onMain, road: road || null, fromBase: near.dist, onStreet: L0.street,
      households: round(L0.households * homes / 100) * 100,
      footfall: round(L0.footfall * (0.25 + 0.75 * onRoad) / 100) * 100,
      rent: round(L0.rent * (0.55 + 0.45 * Math.exp(-off / 200)) / 50000) * 50000,
      flood: clamp(L0.flood * wetness(floods) / wetness(m0.flood), 0.05, 0.95),
      traffic: clamp(L0.traffic * jamness(jams) / jamness(m0.jams) * (0.8 + 0.2 * onRoad), 0.05, 0.95),
      competitors: competitors,
      map: {
        roads: m0.roads.map(function (rd) {
          var ra = rd.angle * DEG, shift = v.e * Math.cos(ra) - v.n * Math.sin(ra);
          if (onMain) shift -= across * Math.cos(ra - a);   // on the main road: it runs through the pin
          return Object.assign({}, rd, { offset: rd.offset - shift });
        }),
        areas: areasNear,
        flood: floods.filter(function (f) { return f.dist < 1100; }),
        jams: jams.filter(function (j) { return j.dist < 1000; }),
        landmarks: m0.landmarks.map(moved).filter(function (l) { return l.dist < 1000; })
      }
    });
  }

  window.FF.model = { evaluate: evaluate, alternatives: alternatives, nearest: nearest, pinLocation: pinLocation, COVER: COVER };
  window.FF.fmt = { naira: naira, count: count, nairaParts: nairaParts, countParts: countParts, direction: direction };
})();
