/* Footfall: the "where" map.
 *
 * A real map you can pan, zoom, search and drop a pin on: OpenStreetMap's tiles, darkened in CSS, drawn
 * by Leaflet. The sample streets are marked, each with the ring of ground its data covers. Place search
 * and the name of a dropped pin come from OpenStreetMap's Nominatim service (at most one request a second).
 */
(function () {
  var TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  var ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  var NOMINATIM = 'https://nominatim.openstreetmap.org/';
  var LAGOS_BOX = '3.05,6.75,3.75,6.38';   // left, top, right, bottom

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* Nominatim asks for no more than one request a second. */
  var lastAsk = 0;
  function ask(path) {
    var wait = Math.max(0, lastAsk + 1100 - Date.now());
    lastAsk = Date.now() + wait;
    return new Promise(function (resolve) { setTimeout(resolve, wait); })
      .then(function () { return fetch(NOMINATIM + path + '&accept-language=en'); })
      .then(function (res) { if (!res.ok) throw new Error('search ' + res.status); return res.json(); });
  }

  /* opts: spots [{ lat, lng, label }], cover (metres), onPick(lat, lng, name, how), onName(name) */
  function WhereMap(el, opts) {
    this.ok = !!window.L;
    if (!this.ok) return;
    var self = this;
    this.opts = opts;
    this.token = 0;

    var map = this.map = L.map(el, { zoomControl: false, minZoom: 10, maxZoom: 19, zoomSnap: 0.5 });
    map.setView([6.52, 3.42], 11);   // a first view right away, so flying to a spot works before the fit runs
    map.attributionControl.setPrefix(false);
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(map);

    /* The sample streets, and how far their data reaches. */
    opts.spots.forEach(function (s) {
      L.circle([s.lat, s.lng], {
        radius: opts.cover, interactive: false,
        color: '#ff8a3d', weight: 1, opacity: 0.5, dashArray: '2 6',
        fillColor: '#ff8a3d', fillOpacity: 0.05
      }).addTo(map);
      L.marker([s.lat, s.lng], {
        keyboard: false,
        icon: L.divIcon({ className: 'spot-marker', html: '<span class="spot-dot"></span><span class="spot-label">' + esc(s.label) + '</span>', iconSize: [14, 14], iconAnchor: [7, 7] })
      }).on('click', function () { self.pick(s.lat, s.lng, null, 'spot'); }).addTo(map);
    });

    /* Your pin: tap the map to drop it, drag it to move it. It stays off the map until there's a spot. */
    this.pin = L.marker([opts.spots[0].lat, opts.spots[0].lng], {
      draggable: true, keyboard: false, zIndexOffset: 1000,
      icon: L.divIcon({ className: 'pin-marker', html: '<span class="pin-body"><span class="pin-head"><i></i></span></span><span class="pin-shadow"></span>', iconSize: [34, 46], iconAnchor: [17, 42] })
    });
    this.pin.on('dragend', function () { var p = self.pin.getLatLng(); self.pick(p.lat, p.lng, null, 'drag'); });

    /* A single tap drops the pin; a double tap zooms, as maps do. */
    var tapTimer = 0;
    map.on('click', function (e) {
      clearTimeout(tapTimer);
      tapTimer = setTimeout(function () { self.pick(e.latlng.lat, e.latlng.lng, null, 'tap'); }, 260);
    });
    map.on('dblclick', function () { clearTimeout(tapTimer); });
    map.on('movestart', function () { if (self.onMove) self.onMove(); });
  }

  /* The map fills the screen and the drawer covers its bottom (opts.inset() px): views aim at the part left free. */
  WhereMap.prototype.inset = function () { return this.opts.inset ? this.opts.inset() : 0; };

  WhereMap.prototype.aim = function (lat, lng, zoom) {
    var inset = this.inset();
    if (!inset) return [lat, lng];
    var p = this.map.project([lat, lng], zoom);
    p.y += inset / 2;                       // centre the map lower, so the spot sits mid-way in what's visible
    var c = this.map.unproject(p, zoom);
    return [c.lat, c.lng];
  };

  WhereMap.prototype.fitAll = function () {
    this.map.fitBounds(L.latLngBounds(this.opts.spots.map(function (s) { return [s.lat, s.lng]; })),
      { paddingTopLeft: [36, 36], paddingBottomRight: [36, 36 + this.inset()] });
  };

  WhereMap.prototype.panTo = function (lat, lng) {
    this.map.panTo(this.aim(lat, lng, this.map.getZoom()));
  };

  WhereMap.prototype.refresh = function () { this.map.invalidateSize(); };

  /* Move the pin without telling anyone (the app already knows). */
  WhereMap.prototype.setPin = function (lat, lng, fly) {
    this.pin.setLatLng([lat, lng]);
    if (!this.map.hasLayer(this.pin)) this.pin.addTo(this.map);
    if (fly) this.flyTo(lat, lng);
  };

  WhereMap.prototype.flyTo = function (lat, lng, zoom) {
    var z = zoom || Math.max(this.map.getZoom(), 15.5);
    this.map.flyTo(this.aim(lat, lng, z), z, { duration: 0.8 });
  };

  WhereMap.prototype.zoom = function (by) { this.map.setZoom(this.map.getZoom() + by); };

  /* Drop the pin, tell the app, then look up the street it landed on. */
  WhereMap.prototype.pick = function (lat, lng, name, how) {
    var self = this, token = ++this.token;
    this.setPin(lat, lng);
    var el = this.pin.getElement();
    if (el && how !== 'drag') { el.classList.remove('dropping'); void el.offsetWidth; el.classList.add('dropping'); }
    this.opts.onPick(lat, lng, name, how);
    if (how === 'spot') return;
    this.reverse(lat, lng).then(function (found) {
      if (token === self.token && found) self.opts.onName(found.name, found.road);
    }, function () {});
  };

  /* { name: what to call the spot, road: the street it is on, if any } */
  WhereMap.prototype.reverse = function (lat, lng) {
    return ask('reverse?format=jsonv2&zoom=17&lat=' + lat.toFixed(6) + '&lon=' + lng.toFixed(6)).then(function (j) {
      var a = j && j.address || {}, road = a.road || a.pedestrian || null;
      var name = road || j.name || a.neighbourhood || a.suburb || null;
      return name && { name: name, road: road };
    });
  };

  WhereMap.prototype.search = function (q) {
    return ask('search?format=jsonv2&limit=6&countrycodes=ng&bounded=1&viewbox=' + LAGOS_BOX + '&q=' + encodeURIComponent(q)).then(function (list) {
      return (list || []).map(function (r) {
        var parts = String(r.display_name || '').split(',').map(function (x) { return x.trim(); });
        return { lat: +r.lat, lng: +r.lon, title: r.name || parts[0], sub: parts.slice(1, 4).join(', ') };
      });
    });
  };

  /* Follow the device's position as it changes: a blue dot, and a faint ring for how sure the fix is.
     onFix({ lat, lng, accuracy }) on every fix; onFail(error) if location is off or blocked. */
  WhereMap.prototype.watch = function (onFix, onFail) {
    var self = this;
    if (this.watchId != null) return;
    if (!navigator.geolocation) { onFail(new Error('no geolocation')); return; }
    this.watchId = navigator.geolocation.watchPosition(function (p) {
      var at = [p.coords.latitude, p.coords.longitude], acc = p.coords.accuracy || 0;
      if (!self.me) {
        self.meRing = L.circle(at, { radius: acc, interactive: false, stroke: false, fillColor: '#0a84ff', fillOpacity: 0.12 }).addTo(self.map);
        self.me = L.marker(at, {
          interactive: false, keyboard: false, zIndexOffset: 900,
          icon: L.divIcon({ className: 'me-marker', html: '<span class="me-dot"></span>', iconSize: [18, 18], iconAnchor: [9, 9] })
        }).addTo(self.map);
      } else {
        self.me.setLatLng(at);
        self.meRing.setLatLng(at).setRadius(acc);
      }
      onFix({ lat: at[0], lng: at[1], accuracy: acc });
    }, function (err) {
      if (err.code === 1) self.unwatch();   // refused: stop asking
      onFail(err);
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 });
  };

  WhereMap.prototype.unwatch = function () {
    if (this.watchId != null) navigator.geolocation.clearWatch(this.watchId);
    this.watchId = null;
  };

  window.FF = window.FF || {};
  window.FF.WhereMap = WhereMap;
})();
