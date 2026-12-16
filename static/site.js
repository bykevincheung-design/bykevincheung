// Play a short clip when hovering a work tile.
// If the tile's still was taken from the film (data-s), the clip starts on that exact frame and appears at once,
// so the picture simply starts moving. Photo stills fade softly into the clip instead.
(function () {
  if (!window.matchMedia('(hover: hover)').matches) return;
  document.querySelectorAll('.tile').forEach(function (tile) {
    var v = tile.querySelector('video');
    if (!v) return;
    var over = false;
    function start() { var s = parseFloat(v.dataset.s); return isNaN(s) ? 0 : s; }
    function reveal() {
      if (!over) return;
      var p = v.play();
      var on = function () { if (over) { tile.classList.toggle('matched', v.dataset.s !== undefined); tile.classList.add('playing'); } };
      if (p && p.then) p.then(on).catch(function () {}); else on();
    }
    tile.addEventListener('mouseenter', function () {
      over = true;
      var s = start();
      if (s && Math.abs(v.currentTime - s) > 0.05) {
        // wait for the frame to be ready before showing the clip, so the still never jumps
        var done = false, go = function () { if (done) return; done = true; v.removeEventListener('seeked', go); reveal(); };
        v.addEventListener('seeked', go);
        if (v.readyState < 1) { v.preload = 'auto'; v.addEventListener('loadedmetadata', function lm() { v.removeEventListener('loadedmetadata', lm); try { v.currentTime = s; } catch (e) { go(); } }); v.load(); }
        else { try { v.currentTime = s; } catch (e) { go(); } }
      } else reveal();
    });
    tile.addEventListener('mouseleave', function () {
      over = false;
      tile.classList.remove('playing');
      v.pause();
      try { v.currentTime = start(); } catch (e) {}
    });
  });
  // Load each clip (and park it on its first frame) as its tile comes near the screen,
  // so hovering starts the picture moving straight away instead of waiting for the download.
  var save = navigator.connection && navigator.connection.saveData;
  if (save || !('IntersectionObserver' in window)) return;
  // One clip at a time, only while the page is still, so loading never competes with scrolling
  var queue = [], busy = false, lastScroll = 0;
  addEventListener('scroll', function () { lastScroll = performance.now(); }, { passive: true });
  var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 60); };
  function pump() {
    if (busy || !queue.length) return;
    if (performance.now() - lastScroll < 250) { setTimeout(pump, 250); return; }
    idle(function () {
      if (busy || !queue.length) return;
      var v = queue.shift(); busy = true;
      var next = function () { if (!busy) return; busy = false; pump(); };
      var park = function () { var s = parseFloat(v.dataset.s); if (s && v.paused) { try { v.currentTime = s; } catch (e) {} } };
      v.preload = 'auto';
      v.addEventListener('canplaythrough', next, { once: true });
      v.addEventListener('error', next, { once: true });
      setTimeout(next, 3000);
      if (v.readyState >= 1) park(); else { v.addEventListener('loadedmetadata', park, { once: true }); v.load(); }
    }, { timeout: 1500 });
  }
  function warm(v) {
    if (v.dataset.warm) return; v.dataset.warm = '1';
    queue.push(v); pump();
  }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { warm(e.target.querySelector('video')); io.unobserve(e.target); } });
  }, { rootMargin: '400px 0px' });
  // Let the showreel have the connection first: hover clips start loading once it can play through (or after 4s)
  function observe() {
    if (observe.done) return; observe.done = true;
    document.querySelectorAll('.tile').forEach(function (t) { if (t.querySelector('video')) io.observe(t); });
  }
  addEventListener('load', function () {
    var reel = document.querySelector('video.reel-v');
    if (!reel || reel.readyState >= 4) return observe();
    reel.addEventListener('canplaythrough', observe, { once: true });
    setTimeout(observe, 4000);
  });
})();

// Credits filter
(function () {
  var pills = document.querySelectorAll('.pill');
  var rows = document.querySelectorAll('.table .row[data-type]');
  pills.forEach(function (p) {
    p.addEventListener('click', function () {
      var f = p.getAttribute('data-filter');
      pills.forEach(function (q) { q.setAttribute('aria-pressed', q === p ? 'true' : 'false'); });
      rows.forEach(function (r) { r.hidden = !(f === 'All' || r.getAttribute('data-type') === f); });
    });
  });
})();

// Motion: page morphs, scroll reveals, scroll-linked film
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;
  document.documentElement.classList.add('motion');

  // 1. The picture you click travels into the next page (tile -> campaign, campaign -> home, Next -> next campaign)
  function pageMedia() { return document.querySelector('.job-page .film, .job-page .first-media'); }
  function nameEl(el, on) { if (el) el.style.viewTransitionName = on ? 'job-media' : 'none'; }
  function nameTile(tile, on) { nameEl(tile && tile.querySelector('.tile-media'), on); }
  document.querySelectorAll('a.tile').forEach(function (t) {
    t.addEventListener('click', function () { nameTile(t, true); });
  });
  var nextLink = document.querySelector('.next-in');
  document.querySelectorAll('a.logo, a.wordmark').forEach(function (a) {
    a.addEventListener('click', function () { try { sessionStorage.setItem('vt-top', '1'); } catch (x) {} });
  });
  if (nextLink) nextLink.addEventListener('click', function () {
    nameEl(pageMedia(), false);                       // only one travelling picture per page
    nameEl(nextLink.querySelector('.next-media'), true);
  });
  // Direction: going deeper (home to campaign, campaign to next) moves up; going back or home moves down.
  function direction(act) {
    if (!act) return 'forward';
    var to = act.entry && act.entry.url ? new URL(act.entry.url).pathname : '';
    var from = act.from && act.from.url ? new URL(act.from.url).pathname : location.pathname;
    var isHome = function (p) { return p.indexOf('/work/') < 0; };
    if (act.navigationType === 'traverse' && act.entry && act.from && act.entry.index < act.from.index) return 'back';
    if (isHome(to) && !isHome(from)) return 'back';
    return 'forward';
  }
  window.addEventListener('pageswap', function (e) {
    if (e.viewTransition && e.activation) e.viewTransition.types.add(direction(e.activation));
  });
  var coarse = matchMedia('(pointer: coarse)').matches;
  window.addEventListener('pagereveal', function (e) {
    if (!e.viewTransition || !window.navigation || !navigation.activation) return;
    // Phones: back and forward are usually a swipe, which the browser already animates. Running our own
    // transition on top is what makes it feel doubled and jumpy, so swipes get a clean cut instead.
    if (coarse && navigation.activation.navigationType === 'traverse') { e.viewTransition.skipTransition(); return; }
    e.viewTransition.types.add(direction(navigation.activation));
  });
  // Leaving a campaign page for anywhere else: only morph if its film is on screen
  window.addEventListener('pageswap', function (e) {
    var m = pageMedia();
    if (!m || !e.viewTransition) return;
    var r = m.getBoundingClientRect();
    var top = false; try { top = sessionStorage.getItem('vt-top') === '1'; } catch (x) {}
    if (r.bottom < 0 || r.top > innerHeight) nameEl(m, false);   // logo: keep it named so the film can grow into the showreel
  });
  // Arriving: show what's on screen straight away (no fade-in lag), and line up the tile we came from
  function settleVisible() {
    document.querySelectorAll('.reveal:not(.in)').forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < innerHeight && r.bottom > 0) { el.style.transition = 'none'; el.classList.add('in'); el.offsetWidth; el.style.transition = ''; }
    });
  }
  // A fresh visit to a campaign page (Next, a tile, a link) always starts at the top; Back/Forward keeps your place
  function startAtTop() {
    var nav = window.navigation && navigation.activation;
    var type = nav ? nav.navigationType : (performance.getEntriesByType('navigation')[0] || {}).type;
    if (document.body.querySelector('.job-page') && !location.hash && type !== 'traverse' && type !== 'back_forward' && type !== 'reload') {
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (window.lenis) window.lenis.scrollTo(0, { immediate: true, force: true });
    }
  }
  startAtTop();
  window.addEventListener('pageshow', function (ev) { if (!ev.persisted) startAtTop(); });
  window.addEventListener('pagereveal', function (e) {
    startAtTop();
    if (!e.viewTransition) return;
    var from = window.navigation && navigation.activation && navigation.activation.from;
    var path = from && from.url ? new URL(from.url).pathname : '';
    var tile = path && document.querySelector('a.tile[href="' + path + '"]');
    var toTop = false;
    try { toTop = sessionStorage.getItem('vt-top') === '1'; sessionStorage.removeItem('vt-top'); } catch (x) {}
    if (toTop) {
      // logo: the campaign's film opens out into the showreel at the top of home
      tile = null;
      var reelEl = document.querySelector('.reel');
      if (reelEl && scrollY < innerHeight) {
        nameEl(reelEl, true);
        e.viewTransition.finished.finally(function () { reelEl.style.viewTransitionName = ''; });
      }
    }
    // On a campaign page we came back to: if its film is off screen, the Next banner (if it led to where we were) takes the morph
    var m = pageMedia();
    if (m) {
      var mr = m.getBoundingClientRect();
      if (mr.bottom < 0 || mr.top > innerHeight) {
        nameEl(m, false);
        if (nextLink && path === nextLink.getAttribute('href')) {
          var nm = nextLink.querySelector('.next-media');
          nameEl(nm, true);
          e.viewTransition.finished.finally(function () { nm.style.viewTransitionName = ''; m.style.viewTransitionName = ''; });
        } else e.viewTransition.finished.finally(function () { m.style.viewTransitionName = ''; });
      }
    }
    if (tile) {
      var r = tile.getBoundingClientRect();
      if (r.top < 60 || r.bottom > innerHeight) window.scrollTo({ top: scrollY + r.top - (innerHeight - r.height) / 2, behavior: 'instant' });
      nameTile(tile, true);
      e.viewTransition.finished.finally(function () { nameTile(tile, false); });
    }
    settleVisible();
  });
  window.addEventListener('pageshow', function () {
    document.querySelectorAll('a.tile').forEach(function (t) { t.querySelector('.tile-media') && (t.querySelector('.tile-media').style.viewTransitionName = ''); });
    var m = pageMedia(); if (m) m.style.viewTransitionName = '';
    var nm = document.querySelector('.next-media'); if (nm) nm.style.viewTransitionName = '';
  });

  // 2. Ease content in as it scrolls into view
  var els = [];
  document.querySelectorAll('.grid .tile').forEach(function (t, i) { t.style.transitionDelay = (i % 4) * 70 + 'ms'; els.push(t); });
  document.querySelectorAll('.job-panel, .gallery img, .about-text, .services, .contact-cols, .next-in, .table .row, .section-head, h2:not(.visually-hidden)')
    .forEach(function (el) { els.push(el); });
  els.forEach(function (el) { el.classList.add('reveal'); });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (el) { io.observe(el); });
  } else els.forEach(function (el) { el.classList.add('in'); });

  // 3. Campaign pages: film opens out and the title drifts as you scroll
  var film = document.querySelector('.job-page .film, .job-page .job-hero.first-media');
  var head = document.querySelector('.job-head');
  if (!head) return;
  var ticking = false;
  function update() {
    ticking = false;
    var y = window.scrollY, p = Math.min(1, y / 320);
    head.style.transform = 'translate3d(0,' + (y * 0.22).toFixed(1) + 'px,0)';
    head.style.opacity = Math.max(0.15, 1 - y / 520).toFixed(3);
    if (film && !document.body.classList.contains('theatre')) {
      film.style.transform = 'scale(' + (0.9 + 0.1 * p).toFixed(4) + ')';
      film.style.borderRadius = (18 * (1 - p)).toFixed(1) + 'px';
    }
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
})();

// Smooth, weighted scrolling on desktop (mouse/trackpad only, never on touch, off for reduced motion)
(function () {
  if (!window.Lenis) return;
  if (!matchMedia('(pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var lenis = new Lenis({ lerp: 0.15, wheelMultiplier: 1, smoothWheel: true, anchors: { offset: -72 } });
  window.lenis = lenis;
  function raf(t) { lenis.raf(t); requestAnimationFrame(raf); }
  requestAnimationFrame(raf);
})();

// Theatre mode: click the film cover, the page dims, the film grows and plays.
// Scroll away, press Esc or click the dark area to bring the page back (the film pauses).
// The grow is animated with a transform, then the player is set to its real size, so Vimeo/YouTube draw
// the film sharp at full size instead of the browser stretching every frame.
// The cover (still, silent loop and Play label) stays until the film is actually playing, then fades away,
// and the silent loop stops so only one video is being decoded.
(function () {
  var box = document.querySelector('.film-cinema');
  if (!box) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cover = box.querySelector('.cine-cover');
  var loop = box.querySelector('video.cine-loop');
  var scrim = document.createElement('div');
  scrim.className = 'theatre-scrim';
  // On phones the page sits in its own layer (.page, for the slide-out menu), so the dark scrim has to live
  // inside it too, otherwise it covers the film as well as the page
  (document.querySelector('.page') || document.body).appendChild(scrim);
  var ifr = null, on = false, y0 = null, sized = false, s = 1, timer = null, isVimeo = /vimeo/.test(box.dataset.play);

  function send(msg) { if (ifr && ifr.contentWindow) ifr.contentWindow.postMessage(JSON.stringify(msg), '*'); }
  function pause() { if (isVimeo) send({ method: 'pause' }); else send({ event: 'command', func: 'pauseVideo', args: [] }); }
  function showFilm() {
    if (box.classList.contains('playing')) return;
    box.classList.remove('loading'); box.classList.add('playing');
    if (loop) loop.pause();
  }

  function clearSize() { box.style.width = box.style.marginLeft = box.style.marginRight = ''; sized = false; }
  function measure() {
    clearSize(); box.style.transform = 'none';
    var r = box.getBoundingClientRect();
    s = Math.max(1, Math.min((innerWidth - 48) / r.width, (innerHeight - 96) / r.height));
    return r;
  }
  function setRealSize(r) {   // same footprint as scale(s) from the top centre, but at real size
    var extra = r.width * (s - 1) / 2;
    box.classList.remove('theatre-anim');
    box.style.width = (r.width * s) + 'px';
    box.style.marginLeft = box.style.marginRight = (-extra) + 'px';
    box.style.transform = 'none';
    sized = true;
  }
  function enter() {
    if (on) return; on = true; y0 = null;
    var r = measure();
    box.style.transform = '';
    window.dispatchEvent(new Event('scroll'));   // put the scroll scale back for a clean start
    box.offsetWidth;
    document.body.classList.add('theatre');
    box.classList.add('theatre-anim');
    box.style.borderRadius = '0px';
    box.style.transform = 'scale(' + s.toFixed(4) + ')';
    clearTimeout(timer);
    timer = setTimeout(function () { if (on) setRealSize(r); }, reduce ? 0 : 920);
    var top = r.top + scrollY;
    var target = top - Math.max(0, (innerHeight - r.height * s) / 2);
    if (window.lenis) window.lenis.scrollTo(target, { duration: reduce ? 0 : 1, onComplete: settle });
    else { scrollTo({ top: target, behavior: reduce ? 'auto' : 'smooth' }); setTimeout(settle, reduce ? 0 : 900); }
    function settle() { y0 = scrollY; }
  }
  function leave() {
    if (!on) return; on = false; y0 = null;
    clearTimeout(timer);
    pause();
    if (sized) {   // swap back to the scaled version in the same frame (looks identical), then animate down
      clearSize();
      box.style.transform = 'scale(' + s.toFixed(4) + ')';
      box.offsetWidth;
    }
    box.classList.add('theatre-anim');
    document.body.classList.remove('theatre');
    box.style.transform = ''; box.style.borderRadius = '';
    window.dispatchEvent(new Event('scroll'));
    setTimeout(function () { if (!on) box.classList.remove('theatre-anim'); }, 900);
  }
  cover.addEventListener('click', function () {
    if (ifr) { enter(); return; }
    box.classList.add('loading');
    ifr = document.createElement('iframe');
    ifr.src = box.dataset.play; ifr.title = 'Film';
    ifr.allow = 'autoplay; fullscreen; picture-in-picture'; ifr.setAttribute('allowfullscreen', '');
    ifr.addEventListener('load', function () {
      if (isVimeo) { send({ method: 'addEventListener', value: 'play' }); send({ method: 'addEventListener', value: 'playProgress' }); }
      else send({ event: 'listening', id: 1, channel: 'widget' });
      setTimeout(showFilm, 2500);   // if the browser blocks autoplay, still show the player so its play button can be pressed
    });
    box.appendChild(ifr);
    enter();
  });
  // The film is really playing: fade the cover away. Pressing play again in the player brings theatre mode back.
  addEventListener('message', function (ev) {
    if (!ifr || ev.source !== ifr.contentWindow) return;
    var d; try { d = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data; } catch (x) { return; }
    if (!d) return;
    var playing = d.event === 'play' || d.event === 'playProgress' ||
      (d.event === 'onStateChange' && d.info === 1) || (d.event === 'infoDelivery' && d.info && d.info.playerState === 1);
    if (!playing) return;
    showFilm();
    if (d.event === 'play' || d.event === 'onStateChange') enter();
  });
  addEventListener('scroll', function () { if (on && y0 !== null && Math.abs(scrollY - y0) > 140) leave(); }, { passive: true });
  addEventListener('keydown', function (ev) { if (ev.key === 'Escape') leave(); });
  scrim.addEventListener('click', leave);
  addEventListener('resize', function () { if (on) { var r = measure(); setRealSize(r); } });
})();

// Work categories: tiles leaving fade out, the rest glide to their new spots, new ones fade up
(function () {
  var bar = document.querySelector('.work-filters');
  var grid = document.querySelector('.grid');
  if (!bar || !grid) return;
  var btns = [].slice.call(bar.querySelectorAll('.wf'));
  var line = bar.querySelector('.wf-bar');
  var tiles = [].slice.call(grid.querySelectorAll('.tile'));
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ease = 'cubic-bezier(.65,0,.2,1)', busy = false, current = 'All';

  function moveLine(b, instant) {
    var r = b.getBoundingClientRect(), p = bar.getBoundingClientRect();
    if (instant) line.style.transition = 'none';
    line.style.width = r.width + 'px';
    line.style.transform = 'translate(' + (r.left - p.left + bar.scrollLeft) + 'px,' + (r.bottom - p.top - 3) + 'px)';
    if (!instant && b.scrollIntoView && bar.scrollWidth > bar.clientWidth) b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    if (instant) { line.offsetWidth; line.style.transition = ''; }
  }
  var active = bar.querySelector('[aria-pressed="true"]');
  requestAnimationFrame(function () { moveLine(active, true); });   // after first paint, so it doesn't force an early layout
  addEventListener('resize', function () { moveLine(bar.querySelector('[aria-pressed="true"]'), true); });
  if (document.fonts) document.fonts.ready.then(function () { moveLine(bar.querySelector('[aria-pressed="true"]'), true); });

  function show(cat) {
    if (busy || cat === current) return;
    busy = true; current = cat;
    var match = function (t) { return cat === 'All' ? !t.dataset.only : t.dataset.cat === cat; };   // some jobs only show under their category
    var visible = tiles.filter(function (t) { return !t.classList.contains('is-out'); });
    var first = new Map();
    visible.forEach(function (t) { first.set(t, t.getBoundingClientRect()); });
    var leaving = visible.filter(function (t) { return !match(t); });
    var outDur = reduce ? 0 : 180;
    var fades = leaving.map(function (t) {
      return t.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], { duration: outDur, easing: 'ease-in', fill: 'forwards' }).finished;
    });
    Promise.all(fades).then(function () {
      tiles.forEach(function (t) {
        t.getAnimations().forEach(function (a) { a.cancel(); });
        t.classList.toggle('is-out', !match(t));
        // some tiles open up big under one category (e.g. Music)
        if (t.dataset.featIn) {
          var big = t.dataset.featIn.split(' ').indexOf(cat) > -1;
          if (big !== t.classList.contains('feature')) {
            t.classList.toggle('feature', big);
            var v = t.querySelector('video[data-wide]');
            if (v) {
              v.pause(); t.classList.remove('playing'); v.src = big ? v.dataset.wide : v.dataset.narrow;
              var ns = big ? v.dataset.sWide : v.dataset.sNarrow;
              if (ns === undefined) delete v.dataset.s; else v.dataset.s = ns;
            }
          }
        }
        if (match(t) && !t.classList.contains('in')) {
          t.style.transition = 'none'; t.classList.add('in'); t.offsetWidth;
          setTimeout(function () { t.style.transition = ''; }, 50);
        }
      });
      var moveDur = reduce ? 0 : 650;
      tiles.forEach(function (t, i) {
        if (t.classList.contains('is-out')) return;
        var a = first.get(t), b = t.getBoundingClientRect();
        // only glide tiles that were on screen; anything coming from off screen fades up instead of flying in
        if (a && (a.bottom < 0 || a.top > innerHeight)) a = null;
        if (a) {
          var dx = a.left - b.left, dy = a.top - b.top, sx = a.width / b.width, sy = a.height / b.height;
          if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || Math.abs(sx - 1) > .01) {
            t.style.transformOrigin = '0 0';
            t.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')' }, { transform: 'none' }], { duration: moveDur, easing: ease });
          }
        } else {
          t.animate([{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: reduce ? 0 : 520, delay: reduce ? 0 : (i % 4) * 40, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
        }
      });
      setTimeout(function () { busy = false; }, reduce ? 0 : 420);
      // keep the grid in view if the page got shorter
      var top = grid.getBoundingClientRect().top;
      if (top < 0) {
        var y = scrollY + bar.getBoundingClientRect().top - 90;
        if (window.lenis) window.lenis.scrollTo(y, { duration: 0.9 }); else scrollTo({ top: y, behavior: 'smooth' });
      }
    });
  }
  btns.forEach(function (b) {
    b.addEventListener('click', function () {
      if (busy) return;
      btns.forEach(function (q) { q.setAttribute('aria-pressed', q === b ? 'true' : 'false'); });
      moveLine(b);
      show(b.dataset.cat);
    });
  });
})();

// Analytics: send named clicks (Play film, filters, CV, email, Instagram) to Google Analytics,
// and let visitors switch counting off from the footer.
(function () {
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest && ev.target.closest('[data-ev]');
    if (!el || typeof window.gtag !== 'function') return;
    var params = {};
    for (var k in el.dataset) if (k.indexOf('ev') === 0 && k.length > 2) params[k.slice(2).toLowerCase()] = el.dataset[k];
    window.gtag('event', el.dataset.ev.toLowerCase().replace(/\s+/g, '_'), params);
  }, true);
  var note = document.querySelector('.ga-note');
  if (!note || !/(^|\.)bykevincheung\.com$/.test(location.hostname)) return;
  var btn = note.querySelector('.ga-toggle');
  function off() { try { return localStorage.getItem('ga-off') === '1'; } catch (e) { return false; } }
  function paint() {
    note.firstChild.nodeValue = off() ? 'Visit counting is off. ' : 'Visits counted with Google Analytics, no ad tracking. ';
    btn.textContent = off() ? 'Turn on' : 'Turn off';
  }
  note.hidden = false; paint();
  btn.addEventListener('click', function () {
    try { if (off()) localStorage.removeItem('ga-off'); else localStorage.setItem('ga-off', '1'); } catch (e) {}
    if (window.__gaId) window['ga-disable-' + window.__gaId] = off();
    if (off()) { document.cookie.split(';').forEach(function (c) { var n = c.split('=')[0].trim(); if (/^_ga/.test(n)) document.cookie = n + '=; Max-Age=0; path=/; domain=.bykevincheung.com'; }); }
    paint();
    if (!off()) location.reload();
  });
})();


// Scroll rail: a fine line down the right edge with a marker that travels as you move through the work,
// naming the campaign in view. Plus a gentle depth effect on the tile pictures.
(function () {
  var grid = document.querySelector('.grid');
  if (!grid) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = matchMedia('(pointer: fine) and (min-width: 1000px)');

  // depth: pictures drift slightly against the scroll
  var media = [].slice.call(grid.querySelectorAll('.tile-media'));
  var seen = new Set();
  if (!reduce && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle('vis', e.isIntersecting); e.isIntersecting ? seen.add(e.target) : seen.delete(e.target); }); }, { rootMargin: '100px 0px' });
    media.forEach(function (m) { io.observe(m); });
  }

  // rail
  var rail = document.createElement('div');
  rail.className = 'rail mono';
  rail.setAttribute('aria-hidden', 'true');
  rail.innerHTML = '<span class="rail-line"></span><span class="rail-mark"><span class="rail-tick"></span><span class="rail-lab"><span class="rail-txt"></span></span></span>';
  document.body.appendChild(rail);
  var mark = rail.querySelector('.rail-mark'), lab = rail.querySelector('.rail-lab');
  var current = null;

  // One label at a time: wait until the scroll settles on a campaign, then roll the old name out and the new one in
  var labTimer = null, shown = '';
  function setLabel(text) {
    clearTimeout(labTimer);
    labTimer = setTimeout(function () {
      if (text === shown) return;
      shown = text;
      [].slice.call(lab.querySelectorAll('.rail-txt')).forEach(function (o) {
        if (o.classList.contains('out')) { o.remove(); return; }
        o.classList.add('out');
        setTimeout(function () { o.remove(); }, 340);
      });
      var nu = document.createElement('span');
      nu.className = 'rail-txt in'; nu.textContent = text;
      lab.appendChild(nu);
      nu.offsetWidth; nu.classList.remove('in');
    }, 30);
  }

  var ticking = false;
  function update() {
    ticking = false;
    var vh = innerHeight;
    // depth
    var moves = [];
    seen.forEach(function (m) { var r = m.getBoundingClientRect(); moves.push([m, (r.top + r.height / 2 - vh / 2) / vh]); });
    var reelBottom = reelEl ? reelEl.getBoundingClientRect().bottom : 0;
    var aboutTop = aboutEl ? aboutEl.getBoundingClientRect().top : 1e9;
    var name = sections[0].name;
    sections.forEach(function (sec) { if (sec.el.getBoundingClientRect().top <= vh * 0.88) name = sec.name; });
    var max = Math.max(1, document.documentElement.scrollHeight - vh), sy = scrollY;   // all reads done before any writes
    moves.forEach(function (mv) { mv[0].style.setProperty('--py', (-mv[1] * 3).toFixed(2) + '%'); });
    if (!fine.matches) { rail.classList.remove('on'); return; }
    // keep clear of the showreel: the rail starts below it and only shows once most of it has gone
    rail.classList.toggle('on', reelBottom < vh * 0.5);
    rail.classList.toggle('inv', aboutTop < vh * 0.5);   // light rail over the dark About section
    var top = Math.max(70, reelBottom + 16), bottom = vh - 40;
    rail.style.setProperty('--rail-top', top + 'px');
    // tick travels with the whole page; the label names the section you're in
    var prog = Math.min(1, Math.max(0, sy / max));
    var y = top + prog * (bottom - top);
    mark.style.transform = 'translate3d(0,' + y.toFixed(1) + 'px,0)';
    mark.classList.toggle('below', y < top + 260);   // near the top, the label hangs below the tick so the header never covers it
    setLabel(name);   // switches as soon as the section comes into view
  }
  var reelEl = document.querySelector('.reel'), aboutEl = document.getElementById('about');
  var sections = [['Portfolio', '.reel, #work'], ['Credits', '#credits'], ['About', '#about']]
    .map(function (p) { return { name: p[0], el: document.querySelector(p[1]) }; })
    .filter(function (p) { return p.el; });
  function req() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', req);
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.wf')) setTimeout(req, 750); });
  update();
})();

// ---- Decode effects (inspired by data-sheet title cards) ----
// flip(el): letters start mirrored and flicker into place. decode(el): mono text resolves out of random digits.
var Decode = (function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function split(el) {
    if (el.dataset.split) return [].slice.call(el.querySelectorAll('.ch'));
    var text = el.textContent;
    el.setAttribute('aria-label', text.trim());
    el.textContent = '';
    var out = [];
    text.split(/(\s+)/).forEach(function (word) {
      if (!word) return;
      if (/^\s+$/.test(word)) { el.appendChild(document.createTextNode(' ')); return; }
      var wr = document.createElement('span'); wr.className = 'wd'; wr.setAttribute('aria-hidden', 'true');
      word.split('').forEach(function (c) { var s = document.createElement('span'); s.className = 'ch'; s.textContent = c; wr.appendChild(s); out.push(s); });
      el.appendChild(wr);
    });
    el.dataset.split = '1';
    return out;
  }
  function flip(el, delay) {
    if (!el || reduce) return;
    var chars = split(el);
    chars.forEach(function (c, i) {
      c.animate([
        { transform: 'scaleX(-1)', opacity: 0 },
        { transform: 'scaleX(-1)', opacity: 1, offset: 0.35 },
        { transform: 'scaleX(-1)', opacity: 0.25, offset: 0.5 },
        { transform: 'scaleX(1)', opacity: 1 }
      ], { duration: 620, delay: (delay || 0) + i * 38 + Math.random() * 120, easing: 'steps(1, end)', fill: 'backwards' });
      // steps keeps the flips crisp; a soft settle follows
      c.animate([{ filter: 'blur(2px)' }, { filter: 'blur(0)' }], { duration: 380, delay: (delay || 0) + i * 38 + 420, easing: 'ease-out', fill: 'backwards' });
    });
  }
  function decode(el, delay, dur) {
    if (!el || reduce) return;
    var nodes = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) if (w.currentNode.nodeValue.trim()) nodes.push({ n: w.currentNode, t: w.currentNode.nodeValue });
    if (!nodes.length) return;
    dur = dur || 700;
    var start = null, digits = '0123456789';
    nodes.forEach(function (o) { o.when = o.t.split('').map(function () { return Math.random(); }); o.n.nodeValue = o.t.replace(/\S/g, function () { return digits[Math.random() * 10 | 0]; }); });
    el.style.visibility = 'hidden';
    setTimeout(function () {
      el.style.visibility = '';
      (function tick(ts) {
        if (start === null) start = ts;
        var p = Math.min(1, (ts - start) / dur), done = true;
        nodes.forEach(function (o) {
          var s = '';
          for (var i = 0; i < o.t.length; i++) {
            var c = o.t[i];
            if (c === ' ' || o.when[i] * 0.8 < p - 0.2) s += c;
            else { s += digits[Math.random() * 10 | 0]; done = false; }
          }
          o.n.nodeValue = s;
        });
        if (!done && p < 1) requestAnimationFrame(tick); else nodes.forEach(function (o) { o.n.nodeValue = o.t; });
      })(performance.now());
    }, delay || 0);
  }
  return { flip: flip, decode: decode, split: split };
})();

// 1. Homepage intro: the reel opens like data loading in. Rows of production readouts type in and tick over
//    (timecode, frame rate, campaign count, London coordinates, a load percentage), then drop away,
//    leaving your roles in place while your name flips in. Once per visit, under two seconds.
(function () {
  var root = document.documentElement;
  var reel = document.querySelector('.reel');
  if (!reel || !root.classList.contains('intro')) return;
  var variant = (location.search.match(/intro=([abc])/) || [])[1] || 'a';
  if (variant !== 'a') return;
  try { sessionStorage.setItem('intro-done', '1'); } catch (e) {}
  var mobile = innerWidth < 700;
  var cols = mobile ? 3 : 6, rows = mobile ? 16 : 12;
  var wordRow = mobile ? rows - 6 : rows - 3;
  var words = mobile
    ? [[wordRow, 0, 'Production Manager', 3], [wordRow + 1, 0, 'Producer', 3], [wordRow + 2, 0, 'Fixer', 3], [wordRow + 3, 0, 'London', 3]]
    : [[wordRow, 0, 'Production Manager', 2], [wordRow, 2, 'Producer', 1], [wordRow, 3, 'Fixer', 1], [wordRow, 4, 'London', 2]];
  // brands you've worked with, mixed through a sheet of countdown numbers
  var brands = ['Nike', 'Chanel', 'adidas', 'Apple', 'Jaeger-LeCoultre', 'Burberry', "Levi's", 'McLaren',
    'Primark', 'Moncler', 'Bvlgari', 'Arsenal', 'Gentle Monster', 'Williams F1', 'Puma', 'Lucozade', 'Gap',
    'Corteiz', 'Atlassian', 'New Era', 'Aston Martin', 'Ocado', 'C.P. Company', 'OUAI', 'Axel Arigato', 'Vogue',
    'Interview', 'Camperlab', 'GlenDronach', 'Ottolinger', 'Mowalola', 'Coldplay'];
  var bi = 0;
  function p3(n) { return ('00' + Math.max(0, n)).slice(-3); }
  var feeds = [
    function (r, c, el) { el.dataset.v = (el.dataset.v || (199 - c * 31 - r * 2)) - (Math.random() < .5 ? 1 : 0); return p3(+el.dataset.v); },
    function (r, c, el) { return el.dataset.b || (el.dataset.b = brands[bi++ % brands.length]); }
  ];
  var sheet = document.createElement('div');
  sheet.className = 'reel-code mono';
  sheet.setAttribute('aria-hidden', 'true');
  sheet.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
  sheet.style.gridTemplateRows = 'repeat(' + rows + ', 1fr)';
  var cells = [], wordEls = [];
  for (var r = 0; r < rows; r++) {
    var c = 0;
    while (c < cols) {
      var w = null;
      words.forEach(function (x) { if (x[0] === r && x[1] === c) w = x; });
      var el = document.createElement('span');
      if (w) {
        el.textContent = w[2]; el.className = 'rc-word'; el.style.gridColumn = 'span ' + w[3];
        wordEls.push(el); c += w[3];
      } else {
        var f = ((r * 5 + c * 3) % 7 < 3) ? 1 : 0;   // a little under half the cells are brands
        el.dataset.f = f; el.dataset.r = r; el.dataset.c = c; el.className = 'rc-cell' + (f ? ' rc-brand' : '');
        el.style.visibility = 'hidden';
        cells.push(el); c += 1;
      }
      el.dataset.row = r;
      sheet.appendChild(el);
    }
  }
  reel.appendChild(sheet);
  function paint(el) { el.textContent = feeds[el.dataset.f](+el.dataset.r, +el.dataset.c, el); }
  cells.forEach(paint);
  wordEls.forEach(function (el) { el.style.visibility = 'hidden'; });

  // 0 to 0.45s: rows load in from the top, like a readout filling
  var rowStep = 450 / rows;
  for (var rr = 0; rr < rows; rr++) (function (rr) {
    setTimeout(function () {
      sheet.querySelectorAll('[data-row="' + rr + '"]').forEach(function (el) {
        el.style.visibility = '';
        if (el.classList.contains('rc-brand')) Decode.decode(el, 0, 260);   // brand names resolve out of digits
      });
    }, rr * rowStep);
  })(rr);
  // live values tick while loading
  var live = setInterval(function () {
    cells.forEach(function (el) { if (!el.dataset.gone && el.dataset.f === '0') paint(el); });
  }, 50);
  // 0.75 to 1.35s: readouts drop out at random, roles stay
  setTimeout(function () {
    var order = cells.slice().sort(function () { return Math.random() - .5; });
    var step = 600 / order.length;
    order.forEach(function (el, i) {
      setTimeout(function () {
        el.dataset.gone = '1';
        var t = el.textContent;
        el.textContent = t.replace(/\S/g, function (ch) { return Math.random() < .5 ? ' ' : ch; });
        setTimeout(function () { el.textContent = ''; }, 90 + Math.random() * 120);
      }, i * step);
    });
  }, 750);
  // 1.2s: name flips in, role line rises, roles and sheet fade
  setTimeout(function () {
    root.classList.remove('intro');
    Decode.flip(document.querySelector('.reel-name'), 0);
    var role = document.querySelector('.reel-role');
    if (role) role.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 650, delay: 350, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
  }, 1200);
  setTimeout(function () { clearInterval(live); sheet.classList.add('rc-out'); }, 1500);
  setTimeout(function () { sheet.remove(); }, 2600);
})();

// Intro variants B (terminal readout) and C (slate), for comparison
(function () {
  var root = document.documentElement, reel = document.querySelector('.reel');
  if (!reel || !root.classList.contains('intro')) return;
  var variant = (location.search.match(/intro=([abc])/) || [])[1] || 'a';
  if (variant === 'a') return;
  try { sessionStorage.setItem('intro-done', '1'); } catch (e) {}
  function p2(n) { return ('0' + n).slice(-2); }
  var t0 = performance.now();
  function tc() { var f = Math.floor((performance.now() - t0) / 40); return p2(0) + ':' + p2(0) + ':' + p2(Math.floor(f / 25) % 60) + ':' + p2(f % 25); }
  var box = document.createElement('div');
  box.className = 'reel-code mono intro-' + variant;
  box.setAttribute('aria-hidden', 'true');
  reel.appendChild(box);
  function finish(at) {
    setTimeout(function () {
      root.classList.remove('intro');
      Decode.flip(document.querySelector('.reel-name'), 0);
      var role = document.querySelector('.reel-role');
      if (role) role.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 650, delay: 350, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
    }, at);
    setTimeout(function () { box.classList.add('rc-out'); }, at + 300);
    setTimeout(function () { box.remove(); }, at + 1400);
  }
  if (variant === 'b') {
    // Terminal: lines type in at the bottom left, values tick, then clear to leave the roles
    var load = 0;
    var lines = [
      function () { return 'Loading showreel ' + ('00' + Math.min(100, load | 0)).slice(-3) + '%'; },
      function () { return 'TC ' + tc() + '  ·  25 fps'; },
      function () { return '34 campaigns  ·  2018 to 2026'; },
      function () { return 'London  ·  51.5072 N  0.1276 W'; }
    ];
    var els = lines.map(function () { var d = document.createElement('div'); d.className = 'tl'; box.appendChild(d); return d; });
    var roles = document.createElement('div'); roles.className = 'rc-word tl-roles'; roles.textContent = 'Production Manager  ·  Producer  ·  Fixer'; roles.style.visibility = 'hidden'; box.appendChild(roles);
    var shown = 0;
    var tick = setInterval(function () { load = Math.min(100, load + 8 + Math.random() * 6); els.forEach(function (el, i) { if (i < shown && !el.dataset.gone) el.textContent = lines[i](); }); }, 45);
    els.forEach(function (el, i) { setTimeout(function () { shown = i + 1; el.textContent = lines[i](); }, i * 160); });
    setTimeout(function () { roles.style.visibility = ''; Decode.decode(roles, 0, 380); }, 700);
    setTimeout(function () { els.forEach(function (el, i) { setTimeout(function () { el.dataset.gone = 1; el.classList.add('tl-gone'); }, i * 70); }); }, 1050);
    setTimeout(function () { clearInterval(tick); }, 1500);
    finish(1250);
  } else {
    // Slate: a clapperboard readout in the centre decodes, then collapses to the roles
    var rows = [['Prod', 'Kevin Cheung'], ['Roll', '034'], ['Scene', '01'], ['Take', '01'], ['Date', '2018 to 2026'], ['TC', '']];
    var grid = document.createElement('div'); grid.className = 'slate';
    rows.forEach(function (r) {
      var k = document.createElement('span'); k.className = 'sl-k'; k.textContent = r[0];
      var v = document.createElement('span'); v.className = 'sl-v'; v.textContent = r[1] || tc();
      grid.appendChild(k); grid.appendChild(v);
    });
    box.appendChild(grid);
    var tcEl = grid.querySelectorAll('.sl-v')[5];
    var tick2 = setInterval(function () { tcEl.textContent = tc(); }, 40);
    [].slice.call(grid.querySelectorAll('.sl-v')).slice(0, 5).forEach(function (v, i) { Decode.decode(v, i * 70, 420); });
    var roles2 = document.createElement('div'); roles2.className = 'rc-word sl-roles'; roles2.textContent = 'Production Manager  ·  Producer  ·  Fixer'; roles2.style.visibility = 'hidden'; box.appendChild(roles2);
    setTimeout(function () { grid.classList.add('sl-out'); roles2.style.visibility = ''; Decode.decode(roles2, 0, 380); }, 850);
    setTimeout(function () { clearInterval(tick2); }, 1400);
    finish(1250);
  }
})();

// 2. Campaign pages: the client name flips in and the details decode out of digits
(function () {
  var page = document.querySelector('.job-page');
  if (!page) return;
  var head = page.querySelector('.job-head');
  function run() {
    Decode.flip(head.querySelector('.job-title'), 150);
    Decode.decode(head.querySelector('.mono'), 100, 650);
    Decode.decode(head.querySelector('.job-meta'), 350, 800);
  }
  var ran = false, touch = matchMedia('(pointer: coarse)').matches;
  function once() { if (!ran) { ran = true; run(); } }
  addEventListener('pagereveal', function (e) {
    // on phones, let the page transition land first, then decode the title, so the two don't compete
    // phones: the page transition carries the motion; titles arrive solid rather than flickering in afterwards
    if (touch) { ran = true; return; }
    once();
  });
  setTimeout(function () { if (!touch) once(); }, 60);   // browsers without pagereveal
})();

// ---- On-set details ----
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hover = matchMedia('(hover: hover)').matches;
  function p2(n) { return ('0' + Math.floor(n)).slice(-2); }
  function tcOf(sec) { var f = Math.floor(sec * 25); return p2(f / 90000) + ':' + p2((f / 1500) % 60) + ':' + p2((f / 25) % 60) + ':' + p2(f % 25); }

  // 6. Live London clock in the footer
  var clock = document.querySelector('.clock-t');
  if (clock) {
    var fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
    var tickC = function () {
      var parts = fmt.formatToParts(new Date()), h = '', mi = '', z = '';
      parts.forEach(function (p) { if (p.type === 'hour') h = p.value; if (p.type === 'minute') mi = p.value; if (p.type === 'timeZoneName') z = p.value; });
      if (z === 'GMT+1') z = 'BST';
      clock.innerHTML = h + '<span class="clock-colon">:</span>' + mi + ' ' + z;
    };
    tickC(); setInterval(tickC, 15000);
  }

  // 7. Click an email to copy it (on a computer); a quick "Copied" decodes in its place
  if (hover && navigator.clipboard) document.querySelectorAll('a[href^="mailto:"]').forEach(function (a) {
    a.setAttribute('title', 'Click to copy');
    a.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;   // modifier click still opens your mail app
      e.preventDefault();
      var addr = a.getAttribute('href').replace(/^mailto:/, '').split('?')[0];
      navigator.clipboard.writeText(addr).then(function () {
        if (a.dataset.copying) return; a.dataset.copying = '1';
        var keep = a.textContent, w = a.getBoundingClientRect().width;
        a.style.display = 'inline-block'; a.style.minWidth = w + 'px';
        a.textContent = 'Copied to clipboard';
        if (window.Decode) Decode.decode(a, 0, 300);
        setTimeout(function () { a.textContent = keep; a.style.minWidth = ''; a.style.display = ''; delete a.dataset.copying; }, 1600);
      });
    });
  });
})();

// Film loops: wait until the arrival transition has finished and the video is really playing, then fade it in
(function () {
  var landed = new Promise(function (res) {
    var done = false; function go() { if (!done) { done = true; res(); } }
    window.addEventListener('pagereveal', function (e) {
      if (e.viewTransition) e.viewTransition.finished.then(go, go); else go();
    }, { once: true });
    setTimeout(go, 1200);   // browsers without pagereveal, or no transition
  });
  document.querySelectorAll('video.cine-loop').forEach(function (v) {
    var playing = new Promise(function (res) {
      if (!v.paused && v.readyState > 2) res(); else v.addEventListener('playing', res, { once: true });
    });
    Promise.all([landed, playing]).then(function () { v.classList.add('live'); });
  });
})();

// The showreel only plays while you can see it, so scrolling the grid isn't also decoding video
(function () {
  var v = document.querySelector('.reel-v');
  if (!v || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); });
  }).observe(v);
})();

// Phone menu: tap Menu, the page slides aside and the menu rolls in; tap the page, a link or Esc to close
(function () {
  var btn = document.querySelector('.top .mm-btn'), menu = document.getElementById('mmenu'), page = document.querySelector('.page');
  if (!btn || !menu || !page) return;
  var root = document.documentElement, lab = btn.querySelector('.mm-lab');
  // mark the section you're on
  menu.querySelectorAll('.mm-list a').forEach(function (a) {
    var h = a.getAttribute('href') || '';
    if (h.indexOf('/#') === 0 && location.pathname === '/' ) return;
    if (h === '#work' || h === '/#work') { if (document.querySelector('.job-page')) a.classList.add('is-here'); }
  });
  function open() {
    page.style.setProperty('--mm-oy', (scrollY + innerHeight / 2) + 'px');   // shrink around what you're looking at
    root.classList.add('mm-open'); root.classList.remove('mm-closing');
    btn.setAttribute('aria-expanded', 'true'); menu.setAttribute('aria-hidden', 'false'); lab.textContent = 'Close';
  }
  function close(instant) {
    if (!root.classList.contains('mm-open')) return;
    if (instant) { page.style.transition = 'none'; }
    root.classList.remove('mm-open'); root.classList.add('mm-closing');
    btn.setAttribute('aria-expanded', 'false'); menu.setAttribute('aria-hidden', 'true'); lab.textContent = 'Menu';
    if (instant) { page.offsetWidth; page.style.transition = ''; root.classList.remove('mm-closing'); }
    else setTimeout(function () { if (!root.classList.contains('mm-open')) root.classList.remove('mm-closing'); }, 800);
  }
  btn.addEventListener('click', function () { root.classList.contains('mm-open') ? close() : open(); });
  menu.querySelector('.mm-x').addEventListener('click', function () { close(); });
  page.addEventListener('click', function (e) { if (root.classList.contains('mm-open') && !btn.contains(e.target)) { e.preventDefault(); e.stopPropagation(); close(); } }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  menu.querySelectorAll('a').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var h = a.getAttribute('href') || '';
      if (h.charAt(0) === '#') {   // same page: let the page slide back, then glide to the section
        e.preventDefault(); close();
        setTimeout(function () { var t = document.querySelector(h); if (t) t.scrollIntoView({ behavior: 'smooth' }); }, 650);
      } else if (a.target !== '_blank' && h.indexOf('mailto:') && h.indexOf('tel:')) close(true);   // leaving: snap back so the page transition starts clean
    });
  });
  window.addEventListener('pageshow', function () { close(true); });
})();

// Coming back to the work from a campaign page (the Work link, or Back to the work) lands on the tile you opened,
// not the top of the grid.
(function () {
  document.querySelectorAll('a.tile').forEach(function (t) {
    t.addEventListener('click', function () { try { sessionStorage.setItem('last-tile', t.getAttribute('href')); } catch (e) {} });
  });
  if (document.querySelector('.job-page')) {
    try { sessionStorage.setItem('last-tile', location.pathname); } catch (e) {}   // also covers arriving by Next project
    return;
  }
  var grid = document.querySelector('.grid');
  if (!grid || location.hash !== '#work') return;
  var from = document.referrer ? new URL(document.referrer, location.href) : null;
  if (!from || from.origin !== location.origin || from.pathname.indexOf('/work/') !== 0) return;
  var href = null; try { href = sessionStorage.getItem('last-tile'); } catch (e) {}
  var tile = href && grid.querySelector('a.tile[href="' + href + '"]:not(.is-out)');
  if (!tile) return;
  function land() {
    var r = tile.getBoundingClientRect();
    var y = scrollY + r.top - Math.max(90, (innerHeight - r.height) / 2);
    if (window.lenis) window.lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo({ top: y, behavior: 'instant' });
    tile.classList.add('in', 'was-here');
    setTimeout(function () { tile.classList.remove('was-here'); }, 1800);
  }
  if (document.readyState === 'complete') requestAnimationFrame(land);
  else addEventListener('load', function () { requestAnimationFrame(land); });
})();

// Films: warm up the connection to Vimeo or YouTube as soon as someone heads for the play button,
// so the film starts faster when they click.
(function () {
  var box = document.querySelector('.film-cinema');
  if (!box) return;
  var hosts = /vimeo/.test(box.dataset.play)
    ? ['https://player.vimeo.com', 'https://i.vimeocdn.com', 'https://f.vimeocdn.com', 'https://vod-adaptive-ak.vimeocdn.com']
    : ['https://www.youtube-nocookie.com', 'https://www.youtube.com', 'https://i.ytimg.com'];
  var warmed = false;
  function warm() {
    if (warmed) return; warmed = true;
    hosts.forEach(function (h) { var l = document.createElement('link'); l.rel = 'preconnect'; l.href = h; l.crossOrigin = ''; document.head.appendChild(l); });
  }
  var cover = box.querySelector('.cine-cover');
  ['pointerenter', 'focus', 'touchstart'].forEach(function (ev) { cover.addEventListener(ev, warm, { passive: true, once: true }); });
  // most people play the film: warm up shortly after the page settles anyway
  addEventListener('load', function () { setTimeout(warm, 1500); });
})();

// ---- Small details, Dec 2026 ----

// Leave the tab and its title calls out to you; come back and it goes back to normal
(function () {
  if (!matchMedia('(hover: hover)').matches) return;   // phones show the title in the tab switcher, so leave it alone there
  var calls = ['Still rolling…', 'Back to one?', 'Holding for you…'];
  var real = document.title, i = Math.floor(Math.random() * calls.length);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { real = document.title; document.title = '● ' + calls[i]; i = (i + 1) % calls.length; }
    else document.title = real;
  });
})();

// Full-screen stills: click a still on a campaign page and it grows out of its spot to fill the screen.
// Arrows (or a swipe on a phone) step through, with a frame counter. Esc, a click or the Close button puts it back.
(function () {
  var page = document.querySelector('.job-page');
  if (!page) return;
  var imgs = [].slice.call(page.querySelectorAll('.job-hero, .gallery img'));
  if (!imgs.length) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var total = imgs.length, at = 0, open = false, busy = false;
  var caption = (imgs[0].getAttribute('alt') || '').replace(', ', ' · ');
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  var lb = document.createElement('div');
  lb.className = 'lb' + (total < 2 ? ' single' : '');
  lb.setAttribute('role', 'dialog'); lb.tabIndex = -1; lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', 'Stills');
  lb.innerHTML = '<div class="lb-top mono"><span class="lb-count"></span><button class="lb-x" type="button">Close</button></div>' +
    '<div class="lb-stage"><img class="lb-img" alt=""></div>' +
    '<button class="lb-arr lb-prev" type="button" aria-label="Previous still">←</button>' +
    '<button class="lb-arr lb-next" type="button" aria-label="Next still">→</button>' +
    '<div class="lb-bot mono"><span class="lb-cap"></span><span class="lb-hint"></span></div>';
  document.body.appendChild(lb);
  var big = lb.querySelector('.lb-img'), count = lb.querySelector('.lb-count');
  lb.querySelector('.lb-cap').textContent = caption;
  if (matchMedia('(hover: hover)').matches && total > 1) lb.querySelector('.lb-hint').textContent = '← → to step through · Esc to close';

  // the largest version the page knows about for this still, in the same format the browser is already using
  function largest(img) {
    var pic = img.parentNode, cur = img.currentSrc || img.src, ext = (cur.match(/\.(avif|webp|jpg)/) || [])[1];
    var best = img.src, bw = 0;
    if (pic && pic.tagName === 'PICTURE') [].forEach.call(pic.querySelectorAll('source'), function (s) {
      if (ext && s.type.indexOf(ext) < 0) return;
      s.srcset.split(',').forEach(function (part) {
        var p = part.trim().split(/\s+/), w = parseInt(p[1], 10);
        if (w > bw) { bw = w; best = p[0]; }
      });
    });
    return best;
  }
  function setCount() {
    count.innerHTML = '<b>' + pad(at + 1) + '</b> / ' + pad(total);
  }
  // show the small version straight away (already loaded), then swap in the big one when it arrives
  function load(img) {
    big.src = img.currentSrc || img.src;
    var url = largest(img);
    if (url && url !== big.src) {
      var pre = new Image();
      pre.onload = function () { if (imgs[at] === img) big.src = url; };
      pre.src = url;
    }
    big.alt = img.alt;
  }
  // where the still will sit once full size
  function fitRect(img) {
    var stage = lb.querySelector('.lb-stage').getBoundingClientRect();
    var nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
    var s = Math.min(stage.width / nw, stage.height / nh);
    var w = nw * s, h = nh * s;
    return { left: stage.left + (stage.width - w) / 2, top: stage.top + (stage.height - h) / 2, width: w, height: h };
  }
  function fly(from, to, back) {
    var sx = from.width / to.width;
    var dx = (from.left + from.width / 2) - (to.left + to.width / 2), dy = (from.top + from.height / 2) - (to.top + to.height / 2);
    var a = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ')', b = 'none';
    return big.animate(back ? [{ transform: b }, { transform: a, opacity: 0.6 }] : [{ transform: a }, { transform: b }],
      { duration: reduce ? 0 : 560, easing: 'cubic-bezier(.65,0,.2,1)', fill: 'forwards' });
  }

  // size the big still to its full-screen spot (the small version would otherwise stay at its own pixel size)
  function size(img) { var r = fitRect(img); big.style.width = r.width + 'px'; big.style.height = r.height + 'px'; return r; }
  function show(i) {
    at = i; open = true;
    var img = imgs[i];
    load(img); setCount();
    document.body.classList.add('lb-open');
    if (window.lenis) window.lenis.stop(); else document.documentElement.style.overflow = 'hidden';
    lb.classList.add('on');
    var from = img.getBoundingClientRect();
    img.style.visibility = 'hidden';
    var go = function () { var anim = fly(from, size(img)); anim.finished.then(function () { img.style.visibility = ''; anim.cancel(); }).catch(function () {}); };
    if (img.complete) go(); else img.addEventListener('load', go, { once: true });
    lb.focus({ preventScroll: true });
  }
  function close() {
    if (!open || busy) return;
    open = false;
    var img = imgs[at], r = img.getBoundingClientRect();
    var onScreen = r.bottom > 0 && r.top < innerHeight;
    lb.classList.remove('on');
    if (onScreen && !reduce) {
      img.style.visibility = 'hidden';
      var anim = fly(r, fitRect(img), true);
      anim.finished.then(function () { img.style.visibility = ''; anim.cancel(); }).catch(function () {});
    }
    document.body.classList.remove('lb-open');
    if (window.lenis) window.lenis.start(); else document.documentElement.style.overflow = '';
  }
  function step(d) {
    if (!open || busy || total < 2) return;
    busy = true;
    var next = (at + d + total) % total;
    var out = big.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(' + (-d * 40) + 'px)' }],
      { duration: reduce ? 0 : 200, easing: 'ease-in', fill: 'forwards' });
    out.finished.then(function () {
      at = next; load(imgs[at]); size(imgs[at]); setCount();
      out.cancel();
      big.animate([{ opacity: 0, transform: 'translateX(' + (d * 40) + 'px)' }, { opacity: 1, transform: 'none' }],
        { duration: reduce ? 0 : 320, easing: 'cubic-bezier(.2,.8,.2,1)' }).finished.then(function () { busy = false; });
    });
  }

  imgs.forEach(function (img, i) {
    img.addEventListener('click', function () { show(i); });
  });
  lb.querySelector('.lb-prev').addEventListener('click', function (e) { e.stopPropagation(); step(-1); });
  lb.querySelector('.lb-next').addEventListener('click', function (e) { e.stopPropagation(); step(1); });
  lb.querySelector('.lb-x').addEventListener('click', close);
  lb.addEventListener('click', function (e) { if (!e.target.closest('button')) close(); });
  addEventListener('keydown', function (e) {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  });
  var sx = null, sy = 0;
  lb.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  lb.addEventListener('touchend', function (e) {
    if (sx === null) return;
    var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
    else if (dy > 80) close();   // swipe down to close
  });
  addEventListener('resize', function () { if (open) { big.getAnimations().forEach(function (a) { a.finish(); }); size(imgs[at]); } });
})();

// Campaign pages: left and right arrow keys go to the previous and next project
(function () {
  var page = document.querySelector('.job-page');
  if (!page || !page.dataset.next) return;
  addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    if (document.body.classList.contains('lb-open') || document.body.classList.contains('theatre')) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.key === 'ArrowRight') {
      var next = document.querySelector('a.next-in');
      if (next) next.click(); else location.href = page.dataset.next;   // clicking the banner keeps its picture morph
    } else if (e.key === 'ArrowLeft') location.href = page.dataset.prev;
  });
})();

// Credits: hover a row and a still of that job follows the cursor, swapping softly between rows
(function () {
  var table = document.querySelector('.table');
  if (!table || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  var rows = [].slice.call(table.querySelectorAll('a.row[data-img]'));
  if (!rows.length) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var box = document.createElement('div');
  box.className = 'cpv'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<div class="cpv-in"></div>';
  document.body.appendChild(box);
  var inner = box.firstChild, cache = {}, shown = null;
  var mx = 0, my = 0, x = 0, y = 0, vx = 0, run = false, on = false;

  function imgFor(src) {
    if (!cache[src]) { var im = new Image(); im.decoding = 'async'; im.src = src; im.alt = ''; inner.appendChild(im); cache[src] = im; }
    return cache[src];
  }
  // fetch the stills once the credits are close, so they're ready on first hover
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) { rows.forEach(function (r) { imgFor(r.dataset.img); }); io.disconnect(); }
    }, { rootMargin: '600px 0px' });
    io.observe(table);
  }
  function swap(src) {
    var im = imgFor(src);
    if (shown === im) return;
    if (shown) shown.classList.remove('show');
    im.classList.add('show'); shown = im;
  }
  var bw = 0, bh = 0;
  addEventListener('resize', function () { bw = 0; });
  function tick() {
    var k = reduce ? 1 : 0.16;
    var px = x;
    x += (mx - x) * k; y += (my - y) * k;
    vx = x - px;
    if (!bw) { bw = box.offsetWidth; bh = box.offsetHeight; }
    var w = bw, h = bh;
    var left = mx + 28 + w > innerWidth - 16 ? x - w - 28 : x + 28;   // flip to the left near the right edge
    var top = Math.min(Math.max(y - h / 2, 76), innerHeight - h - 16);
    var tilt = reduce ? 0 : Math.max(-6, Math.min(6, vx * 0.35));
    box.style.transform = 'translate3d(' + left.toFixed(1) + 'px,' + top.toFixed(1) + 'px,0) rotate(' + tilt.toFixed(2) + 'deg)';
    if (on || Math.abs(mx - x) > 0.5 || Math.abs(my - y) > 0.5) requestAnimationFrame(tick); else run = false;
  }
  function start() { if (!run) { run = true; requestAnimationFrame(tick); } }
  table.addEventListener('mousemove', function (e) { mx = e.clientX; my = e.clientY; start(); }, { passive: true });
  rows.forEach(function (r) {
    r.addEventListener('mouseenter', function (e) {
      if (!on) { x = mx = e.clientX; y = my = e.clientY; }   // first appearance: start right at the cursor, no slide in from nowhere
      on = true; swap(r.dataset.img); box.classList.add('on'); start();
    });
    r.addEventListener('mouseleave', function (e) {
      var to = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('a.row[data-img]');
      if (!to) { on = false; box.classList.remove('on'); }
    });
  });
  addEventListener('scroll', function () { if (on && !table.matches(':hover')) { on = false; box.classList.remove('on'); } }, { passive: true });
})();


// Each picture carries a blurred stand-in while it loads. Once the real one is in, drop it,
// so the browser isn't redrawing a hidden blur behind every image as the page moves.
(function () {
  function done(im) { if (im.classList && im.classList.contains('lq')) { im.style.backgroundImage = 'none'; im.classList.remove('lq'); } }
  document.addEventListener('load', function (e) { if (e.target.tagName === 'IMG') done(e.target); }, true);
  document.querySelectorAll('img.lq').forEach(function (im) { if (im.complete && im.naturalWidth) done(im); });
})();
