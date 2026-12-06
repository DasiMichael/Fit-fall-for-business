/* Footfall: the street map.
 *
 * A full-screen halftone field centred on the site. The dotted ring marks 800 m, about a 10-minute walk;
 * ground past it is dimmer. Roads are dark channels where no dots fall. Three layers share the same dots:
 *   rivals    dim ground, rivals as warm glowing points sized by their sales
 *   buyers    dot size and brightness follow how many homes are there
 *   friction  flood-prone ground turns blue, jam spots pulse on the road
 * Each layer's dots are drawn once to an offscreen canvas; switching layers crossfades them.
 */
(function () {
  var TAU = Math.PI * 2, DEG = Math.PI / 180;
  var LAYERS = ['rivals', 'buyers', 'friction'];
  var WATER = '100,170,255';
  var FONT = 'Inter, -apple-system, "Segoe UI", sans-serif';
  var SPACING = 7.4;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function seeded(seed) {
    return function () {
      seed += 0x6D2B79F5;
      var t = seed;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function StreetMap(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.layer = 'rivals';
    this.w = { rivals: 1, buyers: 0, friction: 0 };
    this.selected = -1;
    this.onSelect = null;
    this.running = false;
    this._tick = this._tick.bind(this);
    canvas.addEventListener('click', this._click.bind(this));
    var self = this;
    window.addEventListener('resize', function () {
      if (!self.r || (self.canvas.clientWidth === self.W && self.canvas.clientHeight === self.H)) return;
      self.build();
      self.draw(performance.now());
    });
  }

  /* Neighbourhoods with a share of the catchment's homes (about 70% live in them; the rest are spread out). */
  StreetMap.areas = function (r) {
    var A = r.location.map.areas;
    var total = A.reduce(function (s, a) { return s + a.w; }, 0);
    return A.map(function (a) {
      return { label: a.label, seg: a.seg, bearing: a.bearing, dist: a.dist, homes: r.location.households * 0.7 * a.w / total };
    }).sort(function (x, y) { return y.homes - x.homes; });
  };

  StreetMap.prototype.set = function (result) {
    this.r = result;
    this.selected = -1;
    this.build();
  };

  /* Compass bearing and metres to canvas pixels. */
  StreetMap.prototype.at = function (bearing, dist) {
    return { x: this.cx + Math.sin(bearing * DEG) * dist * this.k, y: this.cy - Math.cos(bearing * DEG) * dist * this.k };
  };

  StreetMap.prototype.build = function () {
    var W = this.canvas.clientWidth || 393, H = this.canvas.clientHeight || 852;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = W; this.H = H; this.dpr = dpr;
    this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr);
    var cx = this.cx = W / 2, cy = this.cy = H / 2;
    var R = this.R = Math.min(W * 0.44, 176);
    var k = this.k = R / 800;
    var map = this.r.location.map;
    var self = this;

    /* Roads, in canvas terms: a unit vector along the road, one across it, and how far it sits from the site. */
    this.roads = map.roads.map(function (rd) {
      var a = rd.angle * DEG;
      return {
        u: { x: Math.sin(a), y: -Math.cos(a) }, n: { x: Math.cos(a), y: Math.sin(a) },
        off: rd.offset * k, half: rd.major ? 6.5 : rd.rail ? 3 : 3.6,
        angle: rd.angle, name: rd.name, major: rd.major, rail: rd.rail
      };
    });

    var rand = seeded(7 + this.r.location.id.length * 131);
    var areas = map.areas.map(function (a) {
      return { x: Math.sin(a.bearing * DEG) * a.dist, y: -Math.cos(a.bearing * DEG) * a.dist, s: a.spread, w: a.w };
    });
    /* Unlabelled neighbourhoods past the ring, so the city carries on to the edges of the screen. */
    for (var f = 0; f < 9; f++) {
      var fb = rand() * TAU, fd = 950 + rand() * 900;
      areas.push({ x: Math.sin(fb) * fd, y: -Math.cos(fb) * fd, s: 150 + rand() * 170, w: 0.3 + rand() * 0.35 });
    }
    var floods = map.flood.map(function (f) {
      return { x: Math.sin(f.bearing * DEG) * f.dist, y: -Math.cos(f.bearing * DEG) * f.dist, r: f.r };
    });

    /* The dots: a hex grid over the whole screen, minus the roads. */
    var s = SPACING, dots = [];
    for (var row = 0, y = -cy; y <= H - cy; row++, y += s * 0.866) {
      for (var x = -cx + (row % 2 ? s / 2 : 0); x <= W - cx; x += s) {
        var onRoad = false;
        for (var i = 0; i < this.roads.length; i++) {
          var rd = this.roads[i];
          if (Math.abs(x * rd.n.x + y * rd.n.y - rd.off) < rd.half + 1.2) { onRoad = true; break; }
        }
        if (onRoad) continue;
        var mx = x / k, my = y / k, dens = 0, wet = 0;
        areas.forEach(function (a) {
          var dx = mx - a.x, dy = my - a.y;
          dens += a.w * Math.exp(-(dx * dx + dy * dy) / (2 * a.s * a.s));
        });
        floods.forEach(function (f) {
          var dx = mx - f.x, dy = my - f.y;
          wet = Math.max(wet, 1 - (dx * dx + dy * dy) / (f.r * f.r));
        });
        dots.push({
          x: cx + x, y: cy + y,
          dens: clamp(0.12 + dens * 0.88 + (rand() - 0.5) * 0.14, 0, 1),
          wet: clamp(wet, 0, 1),
          fade: 1 - 0.35 * smooth(R * 0.97, R * 1.12, Math.sqrt(x * x + y * y))
        });
      }
    }

    /* Draw each layer's dots once. */
    this.sheets = {};
    LAYERS.forEach(function (layer) {
      var sheet = document.createElement('canvas');
      sheet.width = self.canvas.width; sheet.height = self.canvas.height;
      var g = sheet.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      dots.forEach(function (d) {
        var a, rad, col = '255,255,255';
        if (layer === 'rivals') { a = 0.09 + 0.17 * d.dens; rad = 1.05; }
        else if (layer === 'buyers') { a = 0.07 + 0.8 * Math.pow(d.dens, 1.4); rad = 0.75 + 1.25 * d.dens; }
        else if (d.wet > 0.02) { a = 0.25 + 0.65 * d.wet; rad = 1.1 + 0.7 * d.wet; col = WATER; }
        else { a = 0.07 + 0.1 * d.dens; rad = 1; }
        g.fillStyle = 'rgba(' + col + ',' + (a * d.fade).toFixed(3) + ')';
        g.beginPath(); g.arc(d.x, d.y, rad, 0, TAU); g.fill();
      });
      self.sheets[layer] = sheet;
    });

    /* Things drawn on top. */
    var spots = this.r.spots;
    this.maxV = spots.reduce(function (m, sp) { return Math.max(m, sp.v); }, 1);
    this.spots = spots.map(function (sp) { var p = self.at(sp.bearing, sp.d); p.v = sp.v; p.name = sp.name; p.d = sp.d; return p; });
    this.areaLabels = StreetMap.areas(this.r).map(function (a) { var p = self.clampIn(self.at(a.bearing, a.dist), 0.74); p.label = a.label; p.homes = a.homes; return p; });
    this.floodLabels = map.flood.map(function (f) { var p = self.clampIn(self.at(f.bearing, f.dist), 0.78); p.label = f.label; return p; });
    this.jams = map.jams.map(function (j) { var p = self.at(j.bearing, j.dist); p.label = j.label; return p; });
    this.landmarks = map.landmarks.map(function (l) { var p = self.at(l.bearing, l.dist); p.name = l.name; return p; });

    /* An area label that would sit on the site moves just above or below it. */
    var mctx = this.ctx;
    mctx.font = '600 11px ' + FONT;
    var r200 = this.at(135, 200), rb = { x: r200.x + 2, y: r200.y - 1, w: 34, h: 14 };
    this.areaLabels.forEach(function (p) {
      p.hw = mctx.measureText(p.label).width / 2 + 4;
      if (Math.abs(p.x - cx) >= p.hw + 24 || Math.abs(p.y - cy) >= 26) return;
      var dirs = p.y < cy - 2 ? [-30, 30] : [30, -30];
      var clear = dirs.filter(function (dy) {
        return !(p.x + p.hw > rb.x && p.x - p.hw < rb.x + rb.w && cy + dy + 14 > rb.y && cy + dy - 14 < rb.y + rb.h);
      });
      p.y = cy + (clear[0] || dirs[0]);
    });

    /* The main road's name goes where it hits the fewest marks and labels: a few spots along either
       half of the road, nearer the middle preferred. Distances along it are measured from the point
       on the road nearest the site (a dropped pin can sit off the road). */
    var main = this.roads[0], half = 0;
    var bx = this.roadX = cx + main.n.x * main.off, by = this.roadY = cy + main.n.y * main.off;
    this.roadAlong = null;
    if (main.name) {
      mctx.font = '700 8.5px ' + FONT;
      if ('letterSpacing' in mctx) mctx.letterSpacing = '1.4px';
      half = mctx.measureText(main.name.toUpperCase()).width / 2;
      if ('letterSpacing' in mctx) mctx.letterSpacing = '0px';
      /* Points along every label's full width, so a wide label counts wherever it reaches. */
      var samples = [];
      this.areaLabels.forEach(function (p) {
        for (var sx = -p.hw; sx <= p.hw; sx += 7) { samples.push({ x: p.x + sx, y: p.y - 7 }); samples.push({ x: p.x + sx, y: p.y + 7 }); }
      });
      mctx.font = '500 10px ' + FONT;
      this.landmarks.forEach(function (p) {
        var right = p.x > cx + R * 0.3, tw = mctx.measureText(p.name).width + 7;
        for (var sx = 0; sx <= tw; sx += 7) samples.push({ x: p.x + (right ? -sx : sx), y: p.y });
      });
      this.jams.concat(this.floodLabels).forEach(function (p) { samples.push({ x: p.x, y: p.y }); });
      var marks = this.areaLabels.concat(this.landmarks, this.jams, this.floodLabels);
      /* How far along the road the name can go before it runs off the side, or well past the ring. */
      var reach = function (sign) {
        var lim = Infinity, dx = main.u.x * sign, dy = main.u.y * sign;
        if (dx > 0.01) lim = Math.min(lim, (W - 12 - bx) / dx); else if (dx < -0.01) lim = Math.min(lim, (12 - bx) / dx);
        if (dy > 0.01) lim = Math.min(lim, (cy + R + 50 - by) / dy); else if (dy < -0.01) lim = Math.min(lim, (cy - R - 50 - by) / dy);
        return lim;
      };
      var bestCost = Infinity, offSite = Math.abs(main.off);
      [0.55, 0.45, 0.65, 0.35, 0.75].forEach(function (f, rank) {
        [1, -1].forEach(function (sign) {
          var mag = Math.min(Math.max(R * f, half + 20), reach(sign) - half), along = sign * mag;
          if (mag < half) return;   /* the road leaves the screen too soon */
          if (Math.hypot(offSite, Math.max(0, mag - half)) < 18) return;   /* never over the site */
          var cost = rank * 0.3;
          samples.forEach(function (p) {
            var dx = p.x - bx, dy = p.y - by;
            var a = dx * main.u.x + dy * main.u.y, perp = Math.abs(dy * main.u.x - dx * main.u.y);
            if (Math.abs(a - along) < half + 10 && perp < 13) cost += 1;
          });
          marks.forEach(function (p) {
            if (Math.hypot(p.x - bx - main.u.x * along, p.y - by - main.u.y * along) < R * 0.35) cost += 0.25;
          });
          if (cost < bestCost) { bestCost = cost; self.roadAlong = along; }
        });
      });
    }

    /* Friction labels: each tries a few spots and keeps the first that clears the site, the ring labels,
       the jam marks, the road name and the labels already placed; if none is clear, the one that overlaps least. */
    var taken = [{ x: cx - 12, y: cy - 12, w: 24, h: 24 }];
    [200, 400, 800].forEach(function (d) { var p = self.at(135, d); taken.push({ x: p.x + 2, y: p.y - 1, w: 34, h: 14 }); });
    this.jams.forEach(function (p) { taken.push({ x: p.x - 11, y: p.y - 11, w: 22, h: 22 }); });
    for (var pos = this.roadAlong - half; this.roadAlong !== null && pos <= this.roadAlong + half; pos += 6) {
      taken.push({ x: bx + main.u.x * pos - 6, y: by + main.u.y * pos - 6, w: 12, h: 12 });
    }
    mctx.font = '600 10.5px ' + FONT;
    var place = function (p, tries) {
      var tw = mctx.measureText(p.label).width, h = 15, best = null, least = Infinity;
      for (var t = 0; t < tries.length; t++) {
        var o = tries[t], x = p.x + o.dx;
        var left = o.align === 'right' ? x - tw : o.align === 'left' ? x : x - tw / 2;
        var box = { x: left - 3, y: p.y + o.dy - h / 2, w: tw + 6, h: h };
        var cost = box.x < 8 || box.x + box.w > W - 8 || Math.abs(box.y + h / 2 - cy) > R + 24 ? 1e6 : 0;
        taken.forEach(function (b) {
          cost += Math.max(0, Math.min(box.x + box.w, b.x + b.w) - Math.max(box.x, b.x)) *
                  Math.max(0, Math.min(box.y + box.h, b.y + b.h) - Math.max(box.y, b.y));
        });
        if (cost < least) { least = cost; best = { o: o, box: box }; }
        if (cost === 0) break;
      }
      taken.push(best.box);
      p.lx = p.x + best.o.dx; p.ly = p.y + best.o.dy; p.align = best.o.align;
    };
    this.jams.forEach(function (p) {
      var a = [12, -12, 0, 26, -26].map(function (dy) { return { dx: dy ? 10 : 14, dy: dy, align: 'left' }; });
      var b = a.map(function (o) { return { dx: -o.dx, dy: o.dy, align: 'right' }; });
      place(p, p.x > cx + R * 0.3 ? b.concat(a) : a.concat(b));
    });
    this.floodLabels.forEach(function (p) {
      place(p, [0, -16, 16, -30, 30].map(function (dy) { return { dx: 0, dy: dy, align: 'center' }; })
        .concat([{ dx: 14, dy: 0, align: 'left' }, { dx: -14, dy: 0, align: 'right' }]));
    });
  };

  /* Keep labels inside the catchment. */
  StreetMap.prototype.clampIn = function (p, share) {
    var dx = p.x - this.cx, dy = p.y - this.cy, r = Math.sqrt(dx * dx + dy * dy), max = this.R * share;
    if (r <= max) return p;
    return { x: this.cx + dx / r * max, y: this.cy + dy / r * max };
  };

  StreetMap.prototype.setLayer = function (layer, instant) {
    this.layer = layer;
    if (instant || reduced) LAYERS.forEach(function (l) { this.w[l] = l === layer ? 1 : 0; }, this);
    this.start();
  };

  StreetMap.prototype.select = function (i) {
    this.selected = i;
    if (!this.running) this.draw(performance.now());
  };

  StreetMap.prototype.start = function () {
    if (this.running) return;
    this.running = true;
    requestAnimationFrame(this._tick);
  };
  StreetMap.prototype.stop = function () { this.running = false; };

  StreetMap.prototype._tick = function (now) {
    if (!this.running) return;
    var settled = true;
    LAYERS.forEach(function (l) {
      var target = l === this.layer ? 1 : 0;
      this.w[l] += (target - this.w[l]) * 0.18;
      if (Math.abs(target - this.w[l]) < 0.004) this.w[l] = target; else settled = false;
    }, this);
    this.draw(now);
    if (reduced && settled) { this.running = false; return; }
    requestAnimationFrame(this._tick);
  };

  StreetMap.prototype._click = function (e) {
    if (!this.spots || this.w.rivals < 0.5) return;
    var rect = this.canvas.getBoundingClientRect();
    var x = (e.clientX - rect.left) * this.W / rect.width;
    var y = (e.clientY - rect.top) * this.H / rect.height;
    var best = -1, bestD = 16;
    this.spots.forEach(function (p, i) {
      var d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = i; }
    });
    this.select(best);
    if (this.onSelect) this.onSelect(best);
  };

  /* ---------- drawing ---------- */

  function label(ctx, text, x, y, color, weight, size, align) {
    ctx.font = (weight || 600) + ' ' + (size || 11) + 'px ' + FONT;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function warm(t) { return Math.round(79 - 55 * t) + ',' + Math.round(205 - 60 * t) + ',' + Math.round(138 - 40 * t); }

  StreetMap.prototype.draw = function (now) {
    if (!this.sheets) return;
    var ctx = this.ctx, W = this.W, H = this.H, cx = this.cx, cy = this.cy, R = this.R, k = this.k, w = this.w, self = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.shadowBlur = 0;

    /* Ground. */
    LAYERS.forEach(function (l) {
      if (w[l] < 0.01) return;
      ctx.globalAlpha = w[l];
      ctx.drawImage(self.sheets[l], 0, 0, W, H);
    });
    ctx.globalAlpha = 1;

    /* Distance rings, drawn as dots like everything else. */
    [200, 400, 800].forEach(function (d) {
      var r = d * k, n = Math.round(TAU * r / 5);
      ctx.fillStyle = d === 800 ? 'rgba(255,255,255,0.38)' : 'rgba(255,255,255,0.22)';
      for (var i = 0; i < n; i++) {
        var a = i / n * TAU;
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, d === 800 ? 0.95 : 0.75, 0, TAU); ctx.fill();
      }
      var p = self.at(135, d);
      label(ctx, d + ' m', p.x + 4, p.y + 6, 'rgba(235,235,245,0.45)', 500, 9.5, 'left');
    });

    /* Rail lines: a dashed line inside their channel. */
    var reach = Math.hypot(W, H);
    this.roads.forEach(function (rd) {
      if (!rd.rail) return;
      var ox = cx + rd.n.x * rd.off, oy = cy + rd.n.y * rd.off;
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(ox - rd.u.x * reach, oy - rd.u.y * reach); ctx.lineTo(ox + rd.u.x * reach, oy + rd.u.y * reach); ctx.stroke();
      ctx.restore();
    });

    /* The main road's name, written along it. */
    var main = this.roads[0];
    if (main && main.name && this.roadAlong !== null) {
      ctx.font = '700 8.5px ' + FONT;
      if ('letterSpacing' in ctx) ctx.letterSpacing = '1.4px';
      var rot = (main.angle - 90) % 360;
      if (rot > 90) rot -= 180; else if (rot < -90) rot += 180;
      ctx.save();
      ctx.translate(this.roadX + main.u.x * this.roadAlong, this.roadY + main.u.y * this.roadAlong);
      ctx.rotate(rot * DEG);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillText(main.name.toUpperCase(), 0, 0.5);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      ctx.restore();
    }

    /* Landmarks: small diamonds. Their names step back when another layer has labels of its own. */
    var lmText = 1 - Math.max(w.buyers, w.friction);
    this.landmarks.forEach(function (p) {
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(45 * DEG);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(-2.2, -2.2, 4.4, 4.4);
      ctx.restore();
      if (lmText > 0.05) {
        var right = p.x > cx + R * 0.3;
        label(ctx, p.name, p.x + (right ? -7 : 7), p.y, 'rgba(235,235,245,' + (0.75 * lmText).toFixed(3) + ')', 500, 10, right ? 'right' : 'left');
      }
    });

    /* Rivals. */
    if (w.rivals > 0.01) {
      ctx.globalAlpha = w.rivals;
      this.spots.forEach(function (p, i) {
        if (i === self.selected) return;
        var t = p.v / self.maxV, col = warm(t);
        ctx.shadowColor = 'rgba(' + col + ',0.9)';
        ctx.shadowBlur = 8;
        ctx.fillStyle = 'rgba(' + col + ',0.95)';
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.2 + 2.2 * t, 0, TAU); ctx.fill();
      });
      ctx.shadowBlur = 0;
      var sel = this.spots[this.selected];
      if (sel) {
        var t = sel.v / this.maxV, rad = 2.2 + 2.2 * t;
        ctx.shadowColor = 'rgba(' + warm(t) + ',1)'; ctx.shadowBlur = 14;
        ctx.fillStyle = 'rgba(' + warm(t) + ',1)';
        ctx.beginPath(); ctx.arc(sel.x, sel.y, rad + 1, 0, TAU); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(sel.x, sel.y, rad + 4.5, 0, TAU); ctx.stroke();
        this.pill(sel.name ? sel.name + ' · ' + Math.round(sel.d / 10) * 10 + ' m' : Math.round(sel.d / 10) * 10 + ' m away', sel.x, sel.y - rad - 18);
      }
      ctx.globalAlpha = 1;
    }

    /* Buyers: where the homes are. */
    if (w.buyers > 0.01) {
      ctx.globalAlpha = w.buyers;
      this.areaLabels.forEach(function (p) {
        label(ctx, p.label, p.x, p.y - 7, 'rgba(255,255,255,0.95)', 600, 11);
        label(ctx, FF.fmt.count(p.homes) + ' homes', p.x, p.y + 7, 'rgba(235,235,245,0.7)', 500, 10);
      });
      ctx.globalAlpha = 1;
    }

    /* Friction: flood ground is already blue; jams pulse on the road. */
    if (w.friction > 0.01) {
      ctx.globalAlpha = w.friction;
      var beat = reduced ? 1 : 0.6 + 0.4 * Math.sin(now / 260);
      this.jams.forEach(function (p) {
        var u = self.nearestRoad(p).u;
        ctx.strokeStyle = 'rgba(255,95,80,' + beat.toFixed(3) + ')';
        ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(255,80,70,0.9)'; ctx.shadowBlur = 8;
        for (var i = -1; i <= 1; i++) {
          var jx = p.x + u.x * i * 7, jy = p.y + u.y * i * 7;
          ctx.beginPath(); ctx.moveTo(jx - u.x * 2, jy - u.y * 2); ctx.lineTo(jx + u.x * 2, jy + u.y * 2); ctx.stroke();
        }
        ctx.shadowBlur = 0;
        label(ctx, p.label, p.lx, p.ly, 'rgba(255,150,135,0.95)', 600, 10.5, p.align);
      });
      this.floodLabels.forEach(function (p) { label(ctx, p.label, p.lx, p.ly, 'rgba(165,205,255,0.98)', 600, 10.5, p.align); });
      ctx.globalAlpha = 1;
    }

    /* The site you're checking: a white dot with a green pulse. */
    var t2 = reduced ? 0.35 : (now % 2000) / 2000;
    ctx.strokeStyle = 'rgba(79,197,138,' + (0.75 * (1 - t2)).toFixed(3) + ')';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, 6 + 16 * t2, 0, TAU); ctx.stroke();
    ctx.shadowColor = 'rgba(255,255,255,0.9)'; ctx.shadowBlur = 10;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;

    /* North, on the 800 m ring. */
    label(ctx, 'N', cx, cy - R - 1, 'rgba(235,235,245,0.6)', 700, 9.5);
  };

  StreetMap.prototype.nearestRoad = function (p) {
    var x = p.x - this.cx, y = p.y - this.cy, best = this.roads[0], bestD = Infinity;
    this.roads.forEach(function (rd) {
      var d = Math.abs(x * rd.n.x + y * rd.n.y - rd.off);
      if (d < bestD) { bestD = d; best = rd; }
    });
    return best;
  };

  /* A dark rounded label, kept on screen. */
  StreetMap.prototype.pill = function (text, x, y) {
    var ctx = this.ctx;
    ctx.font = '600 11px ' + FONT;
    var w = ctx.measureText(text).width + 18, h = 24;
    var left = clamp(x - w / 2, 8, this.W - w - 8), top = clamp(y - h / 2, 4, this.H - h - 4);
    ctx.fillStyle = 'rgba(28,28,30,0.94)';
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(left, top, w, h, 12); else ctx.rect(left, top, w, h);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, left + w / 2, top + h / 2 + 0.5);
  };

  window.FF = window.FF || {};
  window.FF.StreetMap = StreetMap;
})();
