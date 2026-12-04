/* Footfall: live data around a spot, and what you saw there yourself.
 *
 * FF.live reads OpenStreetMap around a spot through the Overpass API (free, no key):
 *   rivals    shops of each kind within 800 m, with names and where they are
 *   anchors   banks, supermarkets, clinics, fuel stations and places to eat within 1 km
 *             (a sign of how much money moves here)
 *   transit   bus stops within 400 m
 *   road      the road the spot is on: its class (expressway, main road, side street) and surface
 * Results are kept on the device for a week, so a spot is read once.
 *
 * FF.field keeps field checks: what you counted and the rent you were quoted at a spot. They are kept
 * on this device only, and they replace the estimates they cover.
 */
(function () {
  /* The main public server first (it can be slow when busy); a mirror if it fails outright. */
  var HOSTS = [
    { url: 'https://overpass-api.de/api/interpreter', wait: 40000 },
    { url: 'https://overpass.kumi.systems/api/interpreter', wait: 15000 }
  ];
  var WEEK = 7 * 24 * 3600 * 1000;
  var RIVAL_R = 800, ANCHOR_R = 1000, STOP_R = 400, ROAD_R = 60;
  var DEG = Math.PI / 180;

  /* Which OpenStreetMap tags count as a rival for each kind of business. */
  var KINDS = {
    pharmacy: { amenity: ['pharmacy'], shop: ['chemist'], healthcare: ['pharmacy'] },
    laundry: { shop: ['laundry', 'dry_cleaning'] },
    quickfood: { amenity: ['fast_food', 'restaurant', 'food_court'] },
    salon: { shop: ['hairdresser', 'beauty'] },
    minimart: { shop: ['convenience', 'supermarket', 'general'] },
    phone: { shop: ['mobile_phone', 'electronics'] },
    pos: { amenity: ['money_transfer', 'payment_terminal'], shop: ['mobile_money'] }
  };
  /* Places that show money moving through an area, and how much each one says. */
  var ANCHORS = {
    bank: { w: 3, tags: { amenity: ['bank'] } },
    supermarket: { w: 3, tags: { shop: ['supermarket', 'mall', 'department_store'] } },
    clinic: { w: 2, tags: { amenity: ['clinic', 'hospital', 'doctors', 'dentist'] } },
    fuel: { w: 1, tags: { amenity: ['fuel'] } },
    eatery: { w: 0.5, tags: { amenity: ['restaurant', 'cafe', 'bar'] } }
  };
  var EXTRA = { amenity: ['school', 'university', 'college', 'place_of_worship', 'marketplace', 'bus_station'] };
  var ROADS = 'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link';
  var UNPAVED = /^(unpaved|dirt|ground|sand|gravel|fine_gravel|earth|mud|compacted|grass|pebblestone|rock)$/;
  var PAVED = /^(asphalt|paved|concrete|concrete:plates|concrete:lanes|paving_stones|sett|chipseal|cobblestone|metal|wood|bricks)$/;

  function matches(tags, spec) {
    for (var k in spec) if (tags[k] && spec[k].indexOf(tags[k]) >= 0) return true;
    return false;
  }
  function key(lat, lng) { return lat.toFixed(4) + ',' + lng.toFixed(4); }
  function store(name, k, v) { try { localStorage.setItem('footfall.' + name + '.' + k, JSON.stringify(v)); } catch (e) { /* private mode or full */ } }
  function recall(name, k) { try { return JSON.parse(localStorage.getItem('footfall.' + name + '.' + k)); } catch (e) { return null; } }
  function offset(lat, lng, lat2, lng2) { return { e: (lng2 - lng) * 111320 * Math.cos(lat * DEG), n: (lat2 - lat) * 110540 }; }

  /* One request for everything: places with their centres, then the roads right by the spot with their lines. */
  function query(lat, lng) {
    var at = '(around:' + ANCHOR_R + ',' + lat.toFixed(6) + ',' + lng.toFixed(6) + ')';
    var byKey = {};
    var add = function (spec) { Object.keys(spec).forEach(function (k) { byKey[k] = (byKey[k] || []).concat(spec[k]); }); };
    Object.keys(KINDS).forEach(function (k) { add(KINDS[k]); });
    Object.keys(ANCHORS).forEach(function (k) { add(ANCHORS[k].tags); });
    add(EXTRA);
    var parts = Object.keys(byKey).map(function (k) {
      var vals = byKey[k].filter(function (v, i, a) { return a.indexOf(v) === i; });
      return ' nw' + at + '["' + k + '"~"^(' + vals.join('|') + ')$"];';
    });
    parts.push(' node(around:' + STOP_R + ',' + lat.toFixed(6) + ',' + lng.toFixed(6) + ')["highway"="bus_stop"];');
    return '[out:json][timeout:30];(\n' + parts.join('\n') + '\n);out center tags;\n' +
      'way(around:' + ROAD_R + ',' + lat.toFixed(6) + ',' + lng.toFixed(6) + ')["highway"~"^(' + ROADS + ')$"];out tags geom;';
  }

  /* When the main server is full it turns requests away at once and asks for a retry after a growing
     wait. So: the main server, the mirror, then the main server again after 3, 8 and 15 seconds. */
  var TRIES = [{ host: 0, after: 0 }, { host: 1, after: 0 }, { host: 0, after: 3000 }, { host: 0, after: 8000 }, { host: 0, after: 15000 }];

  function ask(body) {
    var i = 0;
    var next = function () {
      if (i >= TRIES.length) return Promise.reject(new Error('OpenStreetMap is busy'));
      var t = TRIES[i++];
      return new Promise(function (res) { setTimeout(res, t.after); }).then(function () { return attempt(HOSTS[t.host]); });
    };
    var attempt = function (host) {
      var ctrl = window.AbortController ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, host.wait);
      return fetch(host.url, { method: 'POST', body: 'data=' + encodeURIComponent(body), signal: ctrl && ctrl.signal })
        .then(function (res) { if (!res.ok) throw new Error('overpass ' + res.status); return res.json(); })
        .then(function (j) { clearTimeout(timer); return j; }, function () { clearTimeout(timer); return next(); });
    };
    return next();
  }

  /* The raw answer, boiled down to what the model uses. */
  function summarise(lat, lng, elements) {
    var out = { at: Date.now(), rivals: {}, anchors: {}, anchorIndex: 0, busStops: 0, schools: 0, worship: 0, markets: 0, places: 0, road: null };
    Object.keys(KINDS).forEach(function (k) { out.rivals[k] = []; });
    Object.keys(ANCHORS).forEach(function (k) { out.anchors[k] = 0; });
    var bestRoad = null;

    elements.forEach(function (el) {
      var t = el.tags || {};
      if (el.geometry) {
        /* A road: how far the spot is from its nearest stretch. */
        var d = Infinity;
        for (var i = 0; i < el.geometry.length - 1; i++) {
          var a = offset(lat, lng, el.geometry[i].lat, el.geometry[i].lon), b = offset(lat, lng, el.geometry[i + 1].lat, el.geometry[i + 1].lon);
          var dx = b.e - a.e, dy = b.n - a.n, l2 = dx * dx + dy * dy || 1;
          var u = Math.max(0, Math.min(1, -(a.e * dx + a.n * dy) / l2));
          d = Math.min(d, Math.hypot(a.e + u * dx, a.n + u * dy));
        }
        if (!bestRoad || d < bestRoad.d) bestRoad = { d: d, highway: t.highway, surface: t.surface || null, name: t.name || null, lanes: +t.lanes || null };
        return;
      }
      var plat = el.lat != null ? el.lat : el.center && el.center.lat, plng = el.lon != null ? el.lon : el.center && el.center.lon;
      if (plat == null) return;
      var v = offset(lat, lng, plat, plng), dist = Math.hypot(v.e, v.n);
      var bearing = (Math.atan2(v.e, v.n) / DEG + 360) % 360;
      out.places++;
      if (t.highway === 'bus_stop' || t.amenity === 'bus_station') { if (dist <= STOP_R) out.busStops++; }
      if (/^(school|university|college)$/.test(t.amenity)) out.schools++;
      if (t.amenity === 'place_of_worship') out.worship++;
      if (t.amenity === 'marketplace') out.markets++;
      Object.keys(ANCHORS).forEach(function (k) {
        if (matches(t, ANCHORS[k].tags)) { out.anchors[k]++; out.anchorIndex += ANCHORS[k].w; }
      });
      if (dist <= RIVAL_R) Object.keys(KINDS).forEach(function (k) {
        if (matches(t, KINDS[k])) out.rivals[k].push({ name: t.name || t.brand || null, d: Math.max(5, Math.round(dist)), bearing: bearing });
      });
    });
    Object.keys(out.rivals).forEach(function (k) { out.rivals[k].sort(function (a, b) { return a.d - b.d; }); });
    if (bestRoad) {
      bestRoad.d = Math.round(bestRoad.d);
      bestRoad.paved = bestRoad.surface ? (UNPAVED.test(bestRoad.surface) ? false : PAVED.test(bestRoad.surface) ? true : null) : null;
      out.road = bestRoad;
    }
    return out;
  }

  var loading = {}, failed = {};
  var live = {
    /* What's known about a spot already: the summary, or null. */
    get: function (lat, lng) {
      if (lat == null) return null;
      var s = recall('live', key(lat, lng));
      return s && Date.now() - s.at < WEEK ? s : null;
    },
    status: function (lat, lng) {
      var k = key(lat, lng);
      return live.get(lat, lng) ? 'ready' : loading[k] ? 'loading' : failed[k] ? 'failed' : 'none';
    },
    /* Read the spot (once). Resolves with the summary, or null if OpenStreetMap couldn't be reached. */
    load: function (lat, lng) {
      if (lat == null) return Promise.resolve(null);
      var k = key(lat, lng), have = live.get(lat, lng);
      if (have) return Promise.resolve(have);
      if (loading[k]) return loading[k];
      delete failed[k];
      loading[k] = ask(query(lat, lng)).then(function (j) {
        var s = summarise(lat, lng, j.elements || []);
        store('live', k, s);
        return s;
      }).catch(function () { failed[k] = true; return null; }).then(function (s) { delete loading[k]; return s; });
      return loading[k];
    },
    RIVAL_R: RIVAL_R, ANCHOR_R: ANCHOR_R, STOP_R: STOP_R
  };

  var field = {
    /* { rent (₦ a year), rivals: { kind: count }, note, at } or null */
    get: function (lat, lng) { return lat == null ? null : recall('field', key(lat, lng)); },
    save: function (lat, lng, data) { store('field', key(lat, lng), Object.assign({ at: Date.now() }, data)); },
    clear: function (lat, lng) { try { localStorage.removeItem('footfall.field.' + key(lat, lng)); } catch (e) { /* nothing to do */ } }
  };

  window.FF = window.FF || {};
  window.FF.live = live;
  window.FF.field = field;
})();
