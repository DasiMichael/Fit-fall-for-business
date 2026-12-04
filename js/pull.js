/* Footfall: pull past the end of a page.
 *
 * Pages scroll inside the app, not the browser's document, so the browser's own pull-to-refresh and its
 * overscroll never see the gesture. This does it here, the same on every phone browser:
 *  - pull down from the top: the page follows your finger with growing resistance, and letting go past a
 *    point reloads the app (a spinner shows); letting go earlier springs back;
 *  - pull up past the bottom: the same stretch and spring, with no reload.
 * Sideways drags, sliders and text fields are left alone. Touch only.
 */
(function () {
  var APP = document.getElementById('app');
  var PULL_AT = 64;        // stretch (px) that counts as a reload: about 100 px of finger travel
  var MAX_TOP = 170, MAX_BOTTOM = 110;
  var SPRING = 'transform 0.45s cubic-bezier(0.32, 0.72, 0, 1)';

  var ind = document.createElement('div');
  ind.className = 'ptr';
  ind.setAttribute('aria-hidden', 'true');
  ind.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 5v13M6.5 12.5L12 18l5.5-5.5"/></svg>';
  APP.appendChild(ind);

  /* Resistance: the stretch grows more slowly the further you pull, and never passes max. */
  function rubber(d, max) { return (1 - 1 / (d / max + 1)) * max; }

  function showIndicator(stretch, ready) {
    var y = Math.max(14, stretch - 44);
    ind.style.transition = 'none';
    ind.style.opacity = String(Math.min(1, stretch / 46));
    ind.style.transform = 'translateY(' + y + 'px)';
    ind.classList.toggle('ready', ready);
  }
  function hideIndicator() {
    ind.style.transition = 'opacity 0.25s, transform 0.25s';
    ind.style.opacity = '0';
    ind.classList.remove('ready', 'busy');
  }

  FF.reload = function () { location.reload(); };

  function watch(el) {
    var s = null;

    el.addEventListener('touchstart', function (e) {
      s = null;
      if (e.touches.length !== 1) return;
      if (e.target.closest('input, textarea, select')) return;
      var t = e.touches[0];
      s = {
        x: t.clientX, y: t.clientY, mode: null, off: false, stretch: 0,
        top: el.scrollTop <= 0,
        bottom: el.scrollTop + el.clientHeight >= el.scrollHeight - 1
      };
      el.style.transition = 'none';
    }, { passive: true });

    el.addEventListener('touchmove', function (e) {
      if (!s || s.off) return;
      var t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
      if (!s.mode) {
        if (Math.abs(dx) + Math.abs(dy) < 8) return;
        if (Math.abs(dx) > Math.abs(dy)) { s.off = true; return; }          // sideways: the cards, not this
        if (dy > 0 && s.top) s.mode = 'top';
        else if (dy < 0 && s.bottom) s.mode = 'bottom';
        else { s.off = true; return; }                                      // ordinary scrolling
      }
      if (e.cancelable) e.preventDefault();
      var d = s.mode === 'top' ? Math.max(0, dy) : Math.max(0, -dy);
      s.stretch = rubber(d, s.mode === 'top' ? MAX_TOP : MAX_BOTTOM);
      el.style.transform = 'translate3d(0,' + (s.mode === 'top' ? s.stretch : -s.stretch) + 'px,0)';
      if (s.mode === 'top') showIndicator(s.stretch, s.stretch >= PULL_AT);
    }, { passive: false });

    function end() {
      if (!s || !s.mode) { s = null; return; }
      var go = s.mode === 'top' && s.stretch >= PULL_AT;
      el.style.transition = SPRING;
      if (go) {
        el.style.transform = 'translate3d(0,56px,0)';
        ind.style.transition = 'transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)';
        ind.style.transform = 'translateY(14px)';
        ind.classList.remove('ready');
        ind.classList.add('busy');
        setTimeout(FF.reload, 450);
      } else {
        el.style.transform = '';
        hideIndicator();
      }
      s = null;
    }
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
  }

  Array.prototype.forEach.call(document.querySelectorAll('.scroll'), watch);
})();
