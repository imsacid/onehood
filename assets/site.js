(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var home = document.body.classList.contains('home');
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var phone = matchMedia('(max-width:820.98px)');
  var probe = $('#probe');
  var unit = function () { return probe.getBoundingClientRect().width / 100; };
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* ---------- stencil lettering ---------- */
  var V = '90deg', H = '180deg';
  var CUTS = { W:[V,50], O:[V,50], R:[V,29], K:[V,27], U:[V,50], T:[H,21], F:[V,29], E:[V,29], S:[V,50],
               H:[V,29], I:[H,52], Y:[H,50], N:[V,29], X:[H,50], C:[V,52], A:[H,62],
               D:[V,29], B:[V,29], P:[V,29], L:[V,29], G:[V,50] };
  function letter(c, stencil) {
    var s = document.createElement('span');
    s.textContent = c === ' ' ? '\u00a0' : c;
    if (stencil && CUTS[c]) {
      s.className = 'cut';
      s.style.setProperty('--dir', CUTS[c][0]);
      s.style.setProperty('--at', CUTS[c][1] + '%');
    }
    return s;
  }
  function split(node, stencil) {
    Array.prototype.slice.call(node.childNodes).forEach(function (n) {
      if (n.nodeType === 3) {
        var f = document.createDocumentFragment();
        n.data.split('').forEach(function (c) { var s = letter(c, stencil); s.classList.add('ch'); f.appendChild(s); });
        node.replaceChild(f, n);
      } else split(n, stencil || n.classList.contains('st'));
    });
  }
  $$('.ln').forEach(function (l) { split(l, false); });

  var rows = $$('.row');
  rows.forEach(function (row) {
    for (var i = 0; i < 6; i++) {
      (row.dataset.text + ' ').split('').forEach(function (c) {
        var s;
        if (c === ' ') { s = document.createElement('span'); s.className = 'gap'; }
        else { s = letter(c, true); s.style.display = 'inline-block'; }
        row.appendChild(s);
      });
    }
  });

  /* ---------- sheet crops ---------- */
  var SHEETS = {
    collage: { w: 2048, h: 2048, url: 'assets/collage.webp' },
    marquee: { w: 1744, h: 2336, url: 'assets/marquee.webp' },
    model:   { w: 1528, h: 2048, url: 'assets/model.webp' }
  };
  var crops = [];
  function addCrop(el) {
    var p = el.dataset.crop.split(' ');
    el.style.backgroundImage = 'url("' + SHEETS[p[0]].url + '")';
    crops.push({ el: el, sheet: SHEETS[p[0]], n: p.slice(1).map(Number) });
  }
  $$('[data-crop]').forEach(addCrop);
  function layoutCrops() {
    crops.forEach(function (c) {
      var b = c.el.getBoundingClientRect(), ew = b.width - 2 * c.el.clientLeft, eh = b.height - 2 * c.el.clientTop;
      var cx = c.n[0], cy = c.n[1], cw = c.n[2], ch = c.n[3], fx = c.n[4], fy = c.n[5];
      var s = Math.max(ew / cw, eh / ch);
      c.el.style.backgroundSize = c.sheet.w * s + 'px ' + c.sheet.h * s + 'px';
      c.el.style.backgroundPosition = (-(cx * s) - (cw * s - ew) * fx) + 'px ' + (-(cy * s) - (ch * s - eh) * fy) + 'px';
    });
  }

  /* ---------- outlined word: fit to an exact width ---------- */
  var word = $('#word');
  function fitWord() {
    if (!word) return;
    word.style.letterSpacing = '0px';
    var natural = word.getBoundingClientRect().width;
    word.style.letterSpacing = ((phone.matches ? (home ? 370 : 350) : 1384) * unit() - natural) / (word.textContent.length - 1) + 'px';
  }

  var U = 1, rowW = [1, 1];
  function layout() {
    U = unit();
    layoutCrops();
    fitWord();
    rowW = rows.map(function (r) { return r.getBoundingClientRect().width / 6; });
    placeRows();
  }

  /* ---------- motion helpers ---------- */
  function bezier(x1, y1, x2, y2) {
    var f = function (a, b, t) { var m = 1 - t; return 3 * m * m * t * a + 3 * m * t * t * b + t * t * t; };
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      var lo = 0, hi = 1, t = x;
      for (var i = 0; i < 24; i++) { if (f(x1, x2, t) < x) lo = t; else hi = t; t = (lo + hi) / 2; }
      return f(y1, y2, t);
    };
  }
  function fade(el, delay, dur, easing) {
    el.animate([{ opacity: 0 }, { opacity: 1 }], { delay: delay, duration: dur, fill: 'both', easing: easing || 'cubic-bezier(.25,.6,.3,1)' });
  }
  /* Bands of pitch P each grow downward from their own top edge. The mask box is one pitch taller
     than the element and starts at phase - P, so the pattern covers it without a tiling seam. */
  function strips(el, dur, pitch, phase, curve) {
    return new Promise(function (done) {
      var P = pitch * U, y = (phase * U) % P - P, st = el.style, t0 = null;
      function set(k, v) { st.setProperty('-webkit-mask-' + k, v); st.setProperty('mask-' + k, v); }
      function draw(f) {
        var a = Math.max(0.6, f * P);
        set('image', 'repeating-linear-gradient(180deg,#000 0,#000 ' + a + 'px,transparent ' + a + 'px,transparent ' + P + 'px)');
      }
      set('repeat', 'no-repeat'); set('size', '100% calc(100% + ' + P + 'px)'); set('position', '0 ' + y + 'px');
      draw(0);
      requestAnimationFrame(function step(now) {
        if (t0 === null) t0 = now;
        var x = (now - t0) / dur;
        if (x < 1) { draw(curve(x)); requestAnimationFrame(step); return; }
        ['image', 'repeat', 'size', 'position'].forEach(function (k) { st.removeProperty('-webkit-mask-' + k); st.removeProperty('mask-' + k); });
        done();
      });
    });
  }
  /* returns the time (ms from now) at which the last letter finishes */
  function wipe(line, start, step) {
    var ch = $$('.ch', line);
    ch.forEach(function (c, i) {
      var a = c.animate([{ clipPath: 'inset(0 0 100% 0)', opacity: .35 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }],
        { delay: start + i * step, duration: 110, fill: 'forwards', easing: 'cubic-bezier(.3,.6,.4,1)' });
      a.onfinish = function () { c.classList.add('on'); a.cancel(); };
    });
    return start + (ch.length - 1) * step + 110;
  }

  /* ---------- hero intro ---------- */
  function intro() {
    if (root.classList.contains('show')) return;
    clearTimeout(window.siteFailsafe);
    if (!home) { subIntro(); return; }
    var athlete = $('.athlete'), img = $('#athlete'), mob = phone.matches;

    $$('.hero .nav').forEach(function (n) { fade(n, 0, 550); });
    var slide = img.animate(
      [{ transform: 'translateY(calc(var(--u) * ' + (mob ? -150 : -236) + '))' }, { transform: 'translateY(0)' }],
      { delay: 1020, duration: 620, fill: 'both', easing: 'cubic-bezier(.3,0,.15,1)' });
    slide.onfinish = function () { slide.cancel(); };
    athlete.style.visibility = 'visible';
    strips(athlete, 650, mob ? 50 : 83, mob ? 90 : 98, bezier(.3, 0, .2, 1));

    fade($('.rays'), 1100, 600);
    fade($('.video'), 1130, 550);
    fade($('.avatars'), 1240, 350);
    fade($('.copy'), 1240, 350);
    fade($('.ctas'), 1370, 500);

    var lines = $$('#headline .ln');
    wipe(lines[0], 1540, 18);
    var end = wipe(lines[1], 1570, 40);
    setTimeout(retype, end + 150);
  }
  /* shop / men / explore: hero plays on load, everything below reveals as it scrolls in */
  function reveal(el, i) {
    if (el.classList.contains('ln')) wipe(el, 0, 22);
    else if (el.classList.contains('veil')) { el.style.visibility = 'visible'; strips(el, 470, 40, 0, bezier(.3, 0, .2, 1)); }
    else fade(el, (i || 0) * 90, 500);
  }
  function subIntro() {
    var hero = $('.hero');
    $$('.nav', hero).forEach(function (n) { fade(n, 0, 550); });
    $$('.veil', hero).forEach(function (el) { el.style.visibility = 'visible'; strips(el, 650, phone.matches ? 50 : 83, 0, bezier(.3, 0, .2, 1)); });
    $$('.ln', hero).forEach(function (l, i) { wipe(l, 380 + i * 120, 34); });
    $$('.hid:not(.nav)', hero).forEach(function (el, i) { fade(el, 620 + i * 110, 500); });
    drifting = true;
    var io = new IntersectionObserver(function (entries) {
      entries.filter(function (e) { return e.isIntersecting; }).forEach(function (e, i) { io.unobserve(e.target); reveal(e.target, i); });
    }, { threshold: .12 });
    $$('main .ln, main .veil, main .hid').forEach(function (el) { if (!hero.contains(el)) io.observe(el); });
  }
  /* WORKOUT! -> WOR -> WORKOUT!, once */
  function retype() {
    var tail = $$('#headline .st .ch').slice(3), n = tail.length;
    tail.forEach(function (c, i) {
      setTimeout(function () { c.style.visibility = 'hidden'; }, (n - 1 - i) * 45);
      setTimeout(function () { c.style.visibility = ''; }, (n - 1) * 45 + 450 + i * 50);
    });
  }

  /* ---------- scroll triggers ---------- */
  var collage = $('#collage'), fits = $('#fits'), collageRan = false, fitsRan = false;
  function reached(el, topAt, bottomAt) {
    var r = el.getBoundingClientRect(), vh = window.innerHeight;
    return (r.top < topAt * vh && r.bottom > bottomAt * vh) || (r.top >= -1 && r.bottom <= vh + 1);
  }
  function runCollage() {
    collageRan = true;
    if (root.classList.contains('show')) return;
    var photo = $('#midPhoto');
    photo.style.visibility = 'visible';
    strips(photo, 470, 40, 0, bezier(.3, 0, .2, 1));
    $$('.hid', collage).forEach(function (el) { fade(el, 0, 500, 'cubic-bezier(.45,0,.35,1)'); });
  }
  function runFits() {
    fitsRan = true;
    var end = 0;
    if (!root.classList.contains('show')) {
      fade($('.tag'), 0, 150);
      var l = $$('#fitsTitle .ln');
      end = Math.max(wipe(l[0], 150, 18), wipe(l[1], 180, 40));
    }
    wait(end + 400).then(function () { drifting = true; setInterval(nextLook, 1270); });
  }

  /* ---------- look cycle ---------- */
  var looks = $$('.look'), current = 0, busy = false, lookCurve = bezier(.3, 0, .3, 1);
  function nextLook() {
    if (busy || document.hidden) return;
    busy = true;
    var prev = looks[current];
    current = (current + 1) % looks.length;
    var next = looks[current];
    prev.style.zIndex = 1;
    next.style.zIndex = 2;
    next.style.opacity = 1;
    strips(next, 200, 34, 0, lookCurve).then(function () { prev.style.opacity = 0; busy = false; });
  }

  /* ---------- marquee rows ---------- */
  var drift = 0, drifting = false, last = 0;
  var mod = function (a, n) { return ((a % n) + n) % n; };
  function placeRows() {
    rows.forEach(function (row, i) {
      var host = row.closest('section'), w = rowW[i], o = -6 * U;
      var d = mod(reduced ? 0 : -host.getBoundingClientRect().top * 0.45 + drift, w);
      row.style.transform = 'translate3d(' + (row.classList.contains('row-2') ? o - d : d - w + o) + 'px,0,0)';
    });
  }
  function frame(now) {
    var dt = Math.min(100, now - (last || now));
    last = now;
    if (drifting) drift += 0.05 * U * dt;
    placeRows();
    if (home && !collageRan && reached(collage, .18, .30)) runCollage();
    if (home && !fitsRan && reached(fits, .15, .40)) runFits();
    requestAnimationFrame(frame);
  }

  /* ---------- wheel smoothing (touch, keys and scrollbar stay native) ---------- */
  function smoothWheel() {
    var target = 0, pos = 0, running = false, prevT = 0, raf = 0;
    var stop = function () { running = false; cancelAnimationFrame(raf); };
    function step(now) {
      if (!running) return;
      var dt = prevT ? now - prevT : 16.67;
      prevT = now;
      pos += (target - pos) * (1 - Math.pow(0.9, dt / 16.67));
      if (Math.abs(target - pos) < 0.5) { pos = target; running = false; }
      window.scrollTo(0, pos);
      if (running) raf = requestAnimationFrame(step);
    }
    window.addEventListener('wheel', function (e) {
      if (e.ctrlKey || !e.deltaY) return;
      e.preventDefault();
      var max = root.scrollHeight - window.innerHeight;
      var delta = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? window.innerHeight : 1);
      if (!running) pos = target = window.scrollY;
      target = Math.max(0, Math.min(max, target + delta));
      if (!running) { running = true; prevT = 0; raf = requestAnimationFrame(step); }
    }, { passive: false });
    ['keydown', 'pointerdown', 'touchstart'].forEach(function (t) { window.addEventListener(t, stop, { passive: true }); });
  }

  /* ---------- cart (kept on this device) ---------- */
  var PRODUCTS = {
    "funnel": {
        "name": "Funnel Knit Full-Zip",
        "price": 148,
        "crop": "model 200 230 1130 1412 .5 0",
        "alt": "Blue ribbed full-zip with a tall funnel collar"
    },
    "halfzip-w": {
        "name": "Brushed Half-Zip",
        "price": 118,
        "crop": "collage 1180 28 640 800 .5 0",
        "alt": "Light blue brushed fleece half-zip"
    },
    "nightset": {
        "name": "Night Fleece Set",
        "price": 196,
        "crop": "marquee 130 1240 600 750 .5 .3",
        "alt": "Navy fleece half-zip and joggers"
    },
    "gloves": {
        "name": "Fingerless Gloves",
        "price": 38,
        "crop": "collage 300 1220 580 725 .5 .5",
        "alt": "Light blue fingerless gloves"
    },
    "ribzip": {
        "name": "Ribbed Half-Zip",
        "price": 124,
        "crop": "marquee 1070 262 460 575 .5 0",
        "alt": "Pale blue ribbed knit half-zip"
    },
    "heavyzip": {
        "name": "Heavy Half-Zip",
        "price": 132,
        "crop": "marquee 120 372 530 662 .5 0",
        "alt": "Mid-blue heavyweight half-zip"
    },
    "jogger": {
        "name": "Cloud Jogger",
        "price": 96,
        "crop": "collage 1230 370 510 638 .5 .5",
        "alt": "Light blue fleece joggers"
    },
    "duffel": {
        "name": "Knit Duffel",
        "price": 88,
        "crop": "marquee 110 1690 360 450 .5 .5",
        "alt": "Light blue soft duffel bag"
    },
    "cropzip": {
        "name": "Cropped Knit Zip",
        "price": 112,
        "crop": "marquee 1050 1262 460 575 .5 0",
        "alt": "Blue cropped knit zip top"
    },
    "storm": {
        "name": "Storm Fleece",
        "price": 128,
        "crop": "collage 1038 1080 440 550 .5 0",
        "alt": "Navy fleece quarter-zip"
    },
    "beanie": {
        "name": "Rib Beanie",
        "price": 32,
        "crop": "collage 1610 1105 300 375 .5 .2",
        "alt": "Light blue ribbed beanie"
    },
    "legging": {
        "name": "Second-Skin Legging",
        "price": 84,
        "crop": "marquee 1030 1610 500 625 .5 .3",
        "alt": "Blue knit leggings"
    }
  };
  function read(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; } }
  function store(key, v) { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }
  var cart = read('onehood-cart', {});
  Object.keys(cart).forEach(function (id) { if (!PRODUCTS[id] || !(cart[id] > 0)) delete cart[id]; });
  function setQty(id, n) {
    if (n > 0) cart[id] = Math.min(n, 20); else delete cart[id];
    store('onehood-cart', cart); paintCount();
  }
  function paintCount() {
    var n = Object.keys(cart).reduce(function (s, id) { return s + cart[id]; }, 0);
    $$('[data-cart-count]').forEach(function (b) { b.textContent = n; b.hidden = !n; b.parentNode.setAttribute('aria-label', 'Cart, ' + n + (n === 1 ? ' item' : ' items')); });
    if ($('#cartCount')) $('#cartCount').textContent = n;
  }

  /* ---------- shop ---------- */
  function shop() {
    var items = $$('.grid li'), chips = $$('.chip');
    function filter(f) {
      if (!chips.some(function (c) { return c.dataset.f === f; })) f = 'all';
      chips.forEach(function (c) { c.setAttribute('aria-pressed', c.dataset.f === f); });
      items.forEach(function (li) { li.hidden = f !== 'all' && li.dataset.tags.split(' ').indexOf(f) < 0; });
      layoutCrops();
    }
    chips.forEach(function (c) { c.addEventListener('click', function () { history.replaceState(null, '', '#' + c.dataset.f); filter(c.dataset.f); }); });
    items.forEach(function (li) {
      var id = li.dataset.id, b = $('.add', li);
      function paint() {
        var n = cart[id] || 0;
        b.textContent = n ? 'ADDED (' + n + ')' : 'ADD';
        b.classList.toggle('in', !!n);
        b.setAttribute('aria-label', n ? 'Added (' + n + ') ' + PRODUCTS[id].name + ', add another' : 'Add ' + PRODUCTS[id].name + ' to cart');
      }
      b.addEventListener('click', function () { setQty(id, (cart[id] || 0) + 1); paint(); });
      paint();
    });
    window.addEventListener('hashchange', function () { filter(location.hash.slice(1)); });
    filter(location.hash.slice(1));
  }

  /* ---------- cart page ---------- */
  function cartPage() {
    var list = $('.lines'), note = $('#checkoutNote');
    function money(n) { return '$' + n.toLocaleString('en-US'); }
    function line(id) {
      var p = PRODUCTS[id], li = document.createElement('li');
      li.innerHTML = '<div class="shot"><div class="crop" role="img"></div></div><div class="info"><h2></h2><p></p><button class="remove" type="button">Remove</button></div>' +
        '<div class="qty"><button type="button">\u2212</button><span aria-live="polite"></span><button type="button">+</button></div><div class="sum"></div>';
      $('h2', li).textContent = p.name;
      $('p', li).textContent = money(p.price) + ' each';
      var shot = $('.crop', li); shot.dataset.crop = p.crop; shot.setAttribute('aria-label', p.alt);
      if (p.crop.indexOf('model') === 0) shot.classList.add('cutout');
      addCrop(shot);
      var q = $$('.qty button', li);
      q[0].setAttribute('aria-label', 'One less ' + p.name); q[1].setAttribute('aria-label', 'One more ' + p.name);
      $('.remove', li).setAttribute('aria-label', 'Remove ' + p.name);
      function paint() { $('.qty span', li).textContent = cart[id]; $('.sum', li).textContent = money(cart[id] * p.price); totals(); }
      function change(n) { setQty(id, n); if (cart[id]) paint(); else { li.remove(); totals(); } }
      q[0].onclick = function () { change(cart[id] - 1); };
      q[1].onclick = function () { change(cart[id] + 1); };
      $('.remove', li).onclick = function () { change(0); };
      list.appendChild(li); paint();
    }
    function totals() {
      var ids = Object.keys(cart), t = ids.reduce(function (s, id) { return s + cart[id] * PRODUCTS[id].price; }, 0);
      $('#cartFull').hidden = !ids.length; $('#cartEmpty').hidden = !!ids.length;
      $('#subtotal').textContent = $('#total').textContent = money(t);
      note.textContent = '';
    }
    totals();
    Object.keys(cart).forEach(line);
    $('#checkout').onclick = function () { note.textContent = 'Checkout is not open yet. Your cart is saved on this device.'; };
  }

  /* ---------- account: front-end demo only. Keeps name and email, never the password. ---------- */
  var user = read('onehood-user', null);
  function paintAccount() { $$('[data-account]').forEach(function (a) { a.textContent = user ? 'ACCOUNT' : a.classList.contains('sign') ? 'SIGN  IN / UP' : 'SIGN IN'; }); }
  function signPage() {
    var form = $('#signForm'), tabs = $$('.tabs .chip'), mode = 'in';
    var name = $('#name'), email = $('#email'), pass = $('#password');
    function err(input, msg) {
      $('#' + input.id + 'Err').textContent = msg;
      if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
      return !msg;
    }
    function setMode(m) {
      mode = m;
      tabs.forEach(function (t) { t.setAttribute('aria-pressed', t.dataset.m === m); });
      $('#nameField').hidden = m === 'in';
      pass.autocomplete = m === 'in' ? 'current-password' : 'new-password';
      $('#submit').textContent = m === 'in' ? 'SIGN IN' : 'CREATE ACCOUNT';
      [name, email, pass].forEach(function (i) { err(i, ''); });
    }
    function view() {
      $('#signOutView').hidden = !!user; $('#signInView').hidden = !user;
      if (user) $('#who').textContent = 'Signed in as ' + (user.name ? user.name + ' (' + user.email + ')' : user.email) + '.';
      paintAccount();
    }
    tabs.forEach(function (t) { t.onclick = function () { setMode(t.dataset.m); }; });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = [
        mode === 'in' || err(name, name.value.trim() ? '' : 'Enter your name.'),
        err(email, /^\S+@\S+\.\S+$/.test(email.value.trim()) ? '' : 'Enter an email address like name@example.com.'),
        err(pass, pass.value.length >= 8 ? '' : 'Use at least 8 characters.')
      ];
      if (ok.indexOf(false) >= 0) { $('[aria-invalid]', form).focus(); return; }
      user = { name: mode === 'in' ? '' : name.value.trim(), email: email.value.trim() };
      store('onehood-user', user); form.reset(); view(); $('#who').focus();
    });
    $('#signOut').onclick = function () { user = null; store('onehood-user', null); setMode('in'); view(); email.focus(); };
    setMode(location.hash === '#new' ? 'up' : 'in'); view();
  }

  /* ---------- boot ---------- */
  paintCount(); paintAccount();
  if ($('.grid')) shop();
  if ($('.lines')) cartPage();
  if ($('#signForm')) signPage();
  layout();
  window.addEventListener('resize', layout);
  var fonts = document.fonts ? document.fonts.load('400 20px Archivo').then(function () { return document.fonts.ready; }).catch(function () {}) : Promise.resolve();
  fonts.then(layout);

  if (reduced) {
    clearTimeout(window.siteFailsafe);
    root.classList.add('show');
    return;
  }
  smoothWheel();
  requestAnimationFrame(frame);
  var lead = $('#athlete');
  var decoded = lead ? lead.decode().catch(function () {}) : Promise.resolve();
  Promise.race([Promise.all([decoded, fonts]), wait(4000)]).then(intro);
})();
