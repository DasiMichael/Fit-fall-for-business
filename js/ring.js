/* Footfall: the dot ring.
 *
 * A band of small dots, textured like halftone. In "fill" mode the dots light clockwise from 12 o'clock up
 * to the score, and a cluster of warm dots marks the head. In "scan" mode a lit tail sweeps round and round.
 */
(function () {
  var TAU = Math.PI * 2;
  var ROWS = 8;
  var HEAD = 0.075;                    // the warm cluster, as a share of the full turn
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function seeded(seed) {
    return function () {
      seed += 0x6D2B79F5;
      var t = seed;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

  function Ring(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mode = 'idle';
    this.p = 0;
    this.running = false;
    this.wanted = false;               // asked to animate; it only runs while the canvas is on screen
    this.visible = true;
    this.last = 0;
    this.onProgress = null;
    this._tick = this._tick.bind(this);
    this.build();
    var self = this;
    window.addEventListener('resize', function () { self.build(); self.drawOnce(); });
    /* Off screen (scrolled away, or on another screen) there is nothing to draw: don't take frames from scrolling. */
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        self.visible = entries[entries.length - 1].isIntersecting;
        if (self.visible && self.wanted) self.start();
      }).observe(canvas);
    }
  }

  /* Dot colours by opacity (in 1/50ths), so the hot loop builds no strings. */
  var WHITES = [];
  for (var s = 0; s <= 50; s++) WHITES.push('rgba(255,255,255,' + (s / 50) + ')');

  Ring.prototype.build = function () {
    var size = this.canvas.clientWidth || 300;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.size = size; this.dpr = dpr;
    this.canvas.width = Math.round(size * dpr);
    this.canvas.height = Math.round(size * dpr);
    var rand = seeded(20251204);
    var r0 = size * 0.335, r1 = size * 0.485, mid = (ROWS - 1) / 2;
    var dots = [];
    for (var k = 0; k < ROWS; k++) {
      var r = r0 + (r1 - r0) * k / (ROWS - 1);
      var n = Math.round(TAU * r / (size * 0.031));
      var off = rand() * TAU / n;
      var centre = 1 - Math.abs(k - mid) / mid;            // 1 on the middle rows, 0 at the edges
      for (var i = 0; i < n; i++) {
        var a = off + i / n * TAU;
        var tex = 0.5 + 0.5 * Math.sin(a * 3 + k * 0.9) * Math.cos(a * 5 - k * 0.5);
        dots.push({
          x: Math.cos(a) * r, y: Math.sin(a) * r, k: k,
          f: ((a + Math.PI / 2) % TAU + TAU) % TAU / TAU,   // 0 at 12 o'clock, clockwise
          base: 0.07 + 0.2 * tex * (0.45 + 0.55 * centre) + rand() * 0.07,
          size: 0.75 + rand() * 0.55 + centre * 0.35,
          ph: rand() * TAU,
          pick: rand()
        });
      }
    }
    this.dots = dots;
  };

  /* Sweep a lit tail round while the street is checked. */
  Ring.prototype.scan = function () {
    this.mode = 'scan';
    this.scanStart = performance.now();
    this.start();
  };

  /* Light the ring from 12 o'clock to the score. */
  Ring.prototype.fill = function (score, duration) {
    this.mode = 'fill';
    this.from = 0;
    this.target = score / 100;
    this.t0 = performance.now();
    this.dur = reduced ? 0 : (duration || 1400);
    this.p = reduced ? this.target : 0;
    this.start();
  };

  Ring.prototype.start = function () {
    this.wanted = true;
    if (this.running || !this.visible) return;
    this.running = true;
    requestAnimationFrame(this._tick);
  };
  Ring.prototype.stop = function () { this.wanted = false; this.running = false; };

  Ring.prototype._tick = function (now) {
    if (!this.running) return;
    if (!this.visible) { this.running = false; return; }   // restarts when it scrolls back into view
    var settled = this.mode === 'fill' && now - this.t0 >= this.dur;
    /* Once the fill is done only the faint twinkle is left: a slower pace is plenty, and leaves the frames to scrolling. */
    if (settled && now - this.last < 66) { requestAnimationFrame(this._tick); return; }
    this.last = now;
    if (this.mode === 'fill' && this.dur > 0) {
      var t = Math.min(1, (now - this.t0) / this.dur);
      this.p = this.from + (this.target - this.from) * easeOut(t);
      if (this.onProgress) this.onProgress(t >= 1 ? 1 : easeOut(t));
    }
    this.draw(now);
    /* Keep drawing for the twinkle unless motion is reduced and the fill has finished. */
    if (reduced && settled) { this.running = false; if (this.onProgress) this.onProgress(1); return; }
    requestAnimationFrame(this._tick);
  };

  Ring.prototype.drawOnce = function () { this.draw(performance.now()); };

  Ring.prototype.draw = function (now) {
    var ctx = this.ctx, size = this.size, c = size / 2, dots = this.dots;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    var scanning = this.mode === 'scan';
    var head = scanning ? ((now - this.scanStart) / 1700) % 1 : this.p;
    var tail = 0.3;
    var showHead = scanning || this.p > 0.004;

    for (var i = 0; i < dots.length; i++) {
      var d = dots[i];
      var alpha = d.base + (reduced ? 0 : 0.035 * Math.sin(now / 650 + d.ph));
      var rad = d.size;
      var warm = 0;

      var behind = scanning ? (head - d.f + 1) % 1 : (d.f <= head ? head - d.f : -1);
      if (this.mode !== 'idle' && behind >= 0 && (!scanning || behind < tail)) {
        var lit = scanning ? Math.pow(1 - behind / tail, 1.6) : 1;
        alpha += (0.58 + 0.12 * (d.k % 2) - alpha) * lit;
        if (showHead && behind < HEAD) {
          var h = 1 - behind / HEAD;
          if (d.pick < 0.25 + 0.65 * h) warm = h;
        }
      }

      var x = c + d.x, y = c + d.y;
      if (warm > 0) {
        /* Bright green on the inner rows, deeper corporate green on the outer ones. */
        var mix = d.k / (ROWS - 1);
        var r = Math.round(79 - 60 * mix), g = Math.round(205 - 70 * mix), b = Math.round(138 - 50 * mix);
        ctx.shadowColor = 'rgba(' + r + ',' + g + ',' + b + ',0.9)';
        ctx.shadowBlur = 10 * warm;
        ctx.fillStyle = 'rgba(' + r + ',' + g + ',' + b + ',' + (0.55 + 0.45 * warm) + ')';
        rad = rad * (1.25 + 0.6 * warm);
      } else {
        ctx.shadowBlur = 0;
        ctx.fillStyle = WHITES[Math.round(Math.max(0, Math.min(1, alpha)) * 50)];
      }
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, TAU);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  };

  window.FF = window.FF || {};
  window.FF.Ring = Ring;
})();
