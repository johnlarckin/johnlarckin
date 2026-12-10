// Animated model icons. Each icon is an abstract isometric figure made of light on a lattice of dots.
// The lattice runs along the three isometric axes, so the edges of a figure follow whole rows of dots.
// The icon describes the figure face by face (how lit the surface is, how much it flashes);
// every dot under a face takes its size and shade from it, like a halftone. On top of that: a soft halo under
// the bright dots, a slow band of light that crosses the figure, light under the pointer, and the way
// the figure lights up dot by dot when the card first comes into view.
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var frozen = false, icons = [];
  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var ease = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var smooth = function (t) { t = clamp(t); return t * t * (3 - 2 * t); };
  var hash = function (n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  // Register an icon: render(ms) draws one frame; still is the frame shown when motion is off.
  function mount(svg, field, render, opts) {
    var icon = { clock: (opts && opts.start) || 0, shown: 0, born: null, field: field, slot: icons.length % 4 };
    icon.render = function (ms) { icon.shown = ms; render(ms); };
    field.onfit = function () { render(icon.shown); };
    icons.push(icon);
    if (reduce) { field.intro = 99; icon.render((opts && opts.still) || 0); return icon; }
    icon.render(icon.clock);
    var onScreen = false, raf = 0, last = 0, hold = 0;
    function frame(now) {
      raf = 0;
      if (!onScreen || document.hidden || frozen) { last = 0; hold = 0; return; }
      raf = requestAnimationFrame(frame);
      if (!last) { if (!hold) hold = now + icon.slot * 7.5; if (now < hold) return; }   // neighbours draw on different frames
      if (last && now - last < 30) return;                 // about 30 redraws a second is enough for dots
      if (last) icon.clock += Math.min(now - last, 100);
      last = now;
      if (icon.born === null) icon.born = icon.clock;      // the figure lights up when it is first seen
      field.intro = (icon.clock - icon.born) / 1000;
      icon.render(icon.clock);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }
    new IntersectionObserver(function (e) { onScreen = e[0].isIntersecting; kick(); }, { threshold: 0.35 }).observe(svg);
    document.addEventListener('visibilitychange', kick);
    return icon;
  }
  // For checking single frames from the console: __micon.seek(ms) shows the finished figure at that moment,
  // __micon.seek(ms, seconds) shows it that many seconds after it started to light up.
  window.__micon = { seek: function (ms, intro) { frozen = true; icons.forEach(function (i) { i.field.intro = intro === undefined ? 99 : intro; i.render(ms); }); } };

  // ---- Dot field -----------------------------------------------------------------
  // Columns of dots, every second one shifted by half a step: neighbours lie at 30°, 90° and 150°,
  // the directions of the isometric axes. A dot stands exactly at (CX, CY).
  var PITCH = 14, COL = PITCH * 0.866, U = PITCH;
  var CELL = PITCH / 4;                     // how soft the edge of a figure is: a dot fades in over this distance
  var CX = 540, CY = 545;
  // Six shades, dark to light.
  var COLOURS = {
    white:  ['#303030', '#555555', '#7d7d7d', '#a8a8a8', '#d6d6d6', '#ffffff'],
    green:  ['#0f4f1c', '#158a29', '#1DCC2F', '#57e34b', '#a0f36d', '#ecffcf'],
    red:    ['#6b1226', '#a81e3c', '#e22b54', '#FF3862', '#ff7a96', '#ffd9e0'],
    purple: ['#4d0a66', '#7a0fa3', '#a312d9', '#BF00FF', '#d966ff', '#f6dcff'],
    blue:   ['#152a80', '#2340bf', '#3C5DFF', '#388EFF', '#7fb4ff', '#dcebff']
  };
  var ink = function (tone, flash) { return { t: clamp(tone), f: clamp(flash || 0) }; };
  // A figure stands on the lattice a third of a step off it: then every dot lies inside one face,
  // never on an edge, and the faces come out as clean rows.
  function snap(x, y) {
    var i = Math.round((x - CX) / COL), off = i % 2 ? PITCH / 2 : 0;
    return [CX + i * COL - COL / 3, CY + off + Math.round((y - CY - off) / PITCH) * PITCH + PITCH / 2];
  }

  // Dots are written straight into the pixels of the canvas: a dot is a small ready-made stamp
  // (one for every size and quarter-pixel position). The glow of the lit dots is gathered on a coarse
  // grid and blurred there; the grid is a second, tiny canvas that the browser stretches under the dots.
  // No CSS filters or blend modes: they made the page stutter.
  var LEVELS = 12, SUB = 4, stampSets = {};
  var GLOW = 150;                           // strength of the glow
  var PAD = 6;                              // spare cells around the glow grid, so the blur needs no edge checks
  function stampsFor(scale) {
    var key = scale.toFixed(4);
    if (stampSets[key]) return stampSets[key];
    var rmax = PITCH * 0.3 * scale, w = Math.ceil(rmax * 2) + 3, dots = [], i, j;
    for (var l = 0; l < LEVELS; l++) {
      var r = rmax * (l + 1) / LEVELS;
      for (var sy = 0; sy < SUB; sy++) for (var sx = 0; sx < SUB; sx++) {
        var d = new Uint8Array(w * w), cx = w / 2 + (sx + 0.5) / SUB, cy = w / 2 + (sy + 0.5) / SUB;
        for (j = 0; j < w; j++) for (i = 0; i < w; i++) d[j * w + i] = Math.round(255 * clamp(r - Math.hypot(i + 0.5 - cx, j + 0.5 - cy) + 0.5));
        dots.push(d);
      }
    }
    return (stampSets[key] = { w: w, dots: dots });
  }
  var bgr = function (hex) { return parseInt(hex.substr(5, 2), 16) << 16 | parseInt(hex.substr(3, 2), 16) << 8 | parseInt(hex.substr(1, 2), 16); };
  // Figures never leave this window of the 1080 canvas, so the lattice covers only it.
  var WIN0 = 96, WIN = 888;

  function dotField(svg) {
    var shades = COLOURS[svg.getAttribute('data-colour')] || COLOURS.white, INKS = shades.map(bgr), HALO = INKS[3];
    var wrap = svg.parentNode, host = svg.closest('.card') || wrap;
    function layer(name) { var c = document.createElement('canvas'); c.className = name; wrap.appendChild(c); return c; }
    var glowCanvas = layer('micon__glow'), gctx = glowCanvas.getContext('2d');
    var canvas = layer('micon__dots'), ctx = canvas.getContext('2d'), stamps = null, img = null, buf = null, dirty = null;
    var GC = 4, GW = 0, GN = 0, glow = null, blur = null, gimg = null, gbuf = null, gdirty = null;
    // The lattice, column by column: cols[] lets a figure find the dots under it without a search.
    var dots = [], cols = [], colX0 = 0;
    for (var i = -Math.ceil(CX / COL); CX + i * COL < 1080; i++) {
      var x = CX + i * COL, off = i % 2 ? PITCH / 2 : 0;
      if (x < WIN0 || x >= WIN0 + WIN) continue;
      if (!cols.length) colX0 = x;
      var column = { start: dots.length, y0: 0, n: 0 };
      for (var y = CY + off - Math.ceil((CY + off) / PITCH) * PITCH; y < 1080; y += PITCH) {
        if (y < WIN0 || y >= WIN0 + WIN) continue;
        if (!column.n) column.y0 = y;
        column.n++;
        var n = dots.length, far = Math.hypot(x - CX, y - CY) / 420;
        dots.push({
          x: x, y: y, across: x * 0.5 - y * 0.866,
          phase: hash(n) * 6.2832, speed: 0.35 + hash(n + 0.37) * 0.6, level: 0.84 + 0.16 * hash(n + 0.71),
          delay: far * 0.55 + hash(n + 0.13) * 0.35          // lights up from the centre outwards, unevenly
        });
      }
      cols.push(column);
    }

    // The figure is not drawn anywhere. The object below takes the few canvas calls the figures make
    // (paths of straight lines, full circles, two kinds of gradient, one clip) and applies every fill
    // straight to the dots under it: how much of the dot is covered, how lit it is, how much it flashes.
    var cov = new Float32Array(dots.length), ton = new Float32Array(dots.length), fla = new Float32Array(dots.length);
    var subs = [], cur = null, circle = null, clip = null, saved = [], sT = 0, sF = 0;
    function depth(paths, x, y) {            // how deep the point is inside the shape, negative outside (even-odd)
      var inside = false, best = 1e12;
      for (var p = 0; p < paths.length; p++) {
        var q = paths[p], len = q.length;
        for (var i = 0, j = len - 2; i < len; j = i, i += 2) {
          var ax = q[j], ay = q[j + 1], bx = q[i], by = q[i + 1];
          if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
          var ex = bx - ax, ey = by - ay, t = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1);
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          var dx = x - ax - ex * t, dy = y - ay - ey * t, d = dx * dx + dy * dy;
          if (d < best) best = d;
        }
      }
      best = Math.sqrt(best);
      return inside ? best : -best;
    }
    function stops(g, u) {                   // the gradient's tone and flash at position u
      var st = g.stops, last = st.length - 1;
      if (u <= st[0].p) { sT = st[0].t; sF = st[0].f; return; }
      for (var i = 1; i <= last; i++) {
        if (u <= st[i].p) { var a = st[i - 1], b = st[i], k = (u - a.p) / (b.p - a.p || 1); sT = a.t + (b.t - a.t) * k; sF = a.f + (b.f - a.f) * k; return; }
      }
      sT = st[last].t; sF = st[last].f;
    }
    function tint(style, x, y) {
      if (!style.kind) { sT = style.t; sF = style.f; return; }
      if (style.kind === 1) { stops(style, (x - style.x0) * style.ex + (y - style.y0) * style.ey); return; }
      var px = x - style.x0, py = y - style.y0, b = px * style.cx + py * style.cy + style.r0 * style.dr, c = px * px + py * py - style.r0 * style.r0;
      var a = style.a, u;
      if (Math.abs(a) < 1e-9) u = c / (2 * b || 1);
      else { var root = Math.sqrt(Math.max(0, b * b - a * c)), u1 = (b + root) / a, u2 = (b - root) / a; u = Math.max(u1, u2); if (style.r0 + u * style.dr < 0) u = Math.min(u1, u2); }
      stops(style, u);
    }
    var addStop = function (p, c) { this.stops.push({ p: p, t: c.t, f: c.f }); };
    var m = {
      globalAlpha: 1, fillStyle: null,
      createLinearGradient: function (x0, y0, x1, y1) {
        var ex = x1 - x0, ey = y1 - y0, l = ex * ex + ey * ey || 1;
        return { kind: 1, x0: x0, y0: y0, ex: ex / l, ey: ey / l, stops: [], addColorStop: addStop };
      },
      createRadialGradient: function (x0, y0, r0, x1, y1, r1) {
        var cx = x1 - x0, cy = y1 - y0, dr = r1 - r0;
        return { kind: 2, x0: x0, y0: y0, r0: r0, cx: cx, cy: cy, dr: dr, a: cx * cx + cy * cy - dr * dr, stops: [], addColorStop: addStop };
      },
      beginPath: function () { subs = []; cur = null; circle = null; },
      moveTo: function (x, y) { cur = [x, y]; subs.push(cur); },
      lineTo: function (x, y) { cur.push(x, y); },
      closePath: function () {},
      arc: function (x, y, r) { circle = [x, y, r]; },
      save: function () { saved.push([clip, m.globalAlpha]); },
      restore: function () { var q = saved.pop(); if (q) { clip = q[0]; m.globalAlpha = q[1]; } },
      clip: function () { clip = subs; },
      fill: function () {
        var alpha = clamp(m.globalAlpha), style = m.fillStyle;
        if (alpha <= 0 || !style) return;
        var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, p, i;
        if (circle) { x0 = circle[0] - circle[2]; x1 = circle[0] + circle[2]; y0 = circle[1] - circle[2]; y1 = circle[1] + circle[2]; }
        else for (p = 0; p < subs.length; p++) for (i = 0; i < subs[p].length; i += 2) {
          var qx = subs[p][i], qy = subs[p][i + 1];
          if (qx < x0) x0 = qx; if (qx > x1) x1 = qx; if (qy < y0) y0 = qy; if (qy > y1) y1 = qy;
        }
        x0 -= CELL / 2; y0 -= CELL / 2; x1 += CELL / 2; y1 += CELL / 2;
        var c0 = Math.max(0, Math.ceil((x0 - colX0) / COL - 1e-6)), c1 = Math.min(cols.length - 1, Math.floor((x1 - colX0) / COL + 1e-6));
        for (var c = c0; c <= c1; c++) {
          var column = cols[c];
          var r0 = Math.max(0, Math.ceil((y0 - column.y0) / PITCH)), r1 = Math.min(column.n - 1, Math.floor((y1 - column.y0) / PITCH));
          for (var r = r0; r <= r1; r++) {
            var at = column.start + r, d = dots[at];
            var k = circle ? circle[2] - Math.hypot(d.x - circle[0], d.y - circle[1]) : depth(subs, d.x, d.y);
            k = 0.5 + k / CELL;
            if (k <= 0) continue;
            if (k > 1) k = 1;
            if (clip) { var inside = 0.5 + depth(clip, d.x, d.y) / CELL; if (inside <= 0) continue; if (inside < 1) k *= inside; }
            k *= alpha;
            tint(style, d.x, d.y);
            var rest = 1 - k;
            cov[at] = k + cov[at] * rest; ton[at] = sT * k + ton[at] * rest; fla[at] = sF * k + fla[at] * rest;
          }
        }
      }
    };

    var shade = new Uint8Array(dots.length), radius = new Float32Array(dots.length), lit = new Float32Array(dots.length);
    var field = { onfit: null, intro: 0 };
    var scale = 0;
    function fit() {
      var w = svg.clientWidth || 366, dpr = Math.min(window.devicePixelRatio || 1, 2);
      var px = Math.min(720, Math.round(w * dpr));
      if (img && canvas.width === px) return;
      canvas.width = canvas.height = px;
      scale = px / 1080;
      stamps = stampsFor(scale);
      img = ctx.createImageData(px, px); buf = new Uint32Array(img.data.buffer); dirty = [0, 0, px, px];
      GC = Math.max(3, Math.round(px / 100)); GN = Math.ceil(px / GC); GW = GN + PAD * 2;
      glow = new Float32Array(GW * GW); blur = new Float32Array(GW * GW);
      glowCanvas.width = glowCanvas.height = GN;                       // one pixel of it is one cell of the grid
      glowCanvas.style.width = (GN * GC / px * 100) + '%';
      gimg = gctx.createImageData(GN, GN); gbuf = new Uint32Array(gimg.data.buffer); gdirty = [0, 0, GN, GN];
      for (var i = 0; i < dots.length; i++) {              // where each dot's stamp goes on this canvas
        var d = dots[i], cx = d.x * scale - stamps.w / 2, cy = d.y * scale - stamps.w / 2;
        d.bx = Math.floor(cx); d.by = Math.floor(cy);
        d.sub = Math.min(SUB - 1, Math.floor((cy - d.by) * SUB)) * SUB + Math.min(SUB - 1, Math.floor((cx - d.bx) * SUB));
        d.gx = Math.floor(d.x * scale / GC) + PAD; d.gy = Math.floor(d.y * scale / GC) + PAD;
      }
    }
    fit();
    if (window.ResizeObserver) new ResizeObserver(function () { fit(); if (field.onfit) field.onfit(); }).observe(svg);

    // Light under the pointer: follows it softly and fades when it leaves the card.
    var ptr = { x: CX, y: CY, tx: CX, ty: CY, a: 0, ta: 0 };
    if (!reduce) {
      host.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        var r = canvas.getBoundingClientRect();
        ptr.tx = (e.clientX - r.left) / r.width * 1080; ptr.ty = (e.clientY - r.top) / r.width * 1080; ptr.ta = 1;
        if (ptr.a < 0.02) { ptr.x = ptr.tx; ptr.y = ptr.ty; }
      });
      host.addEventListener('pointerleave', function () { ptr.ta = 0; });
    }

    // paint(m) describes the figure in canvas units, back to front, with ink(tone, flash).
    field.draw = function (paint, seconds) {
      cov.fill(0); ton.fill(0); fla.fill(0);
      m.globalAlpha = 1; clip = null; saved.length = 0;
      paint(m);

      ptr.x += (ptr.tx - ptr.x) * 0.22; ptr.y += (ptr.ty - ptr.y) * 0.22; ptr.a += (ptr.ta - ptr.a) * 0.1;
      // A band of light crosses the figure from the lower left to the upper right, then rests.
      var cycle = seconds % 8, band = cycle < 3.2 ? lerp(-760, 420, cycle / 3.2) : 1e6;
      var intro = field.intro;

      for (var i = 0; i < dots.length; i++) {
        var d = dots[i], body = cov[i];
        radius[i] = 0;
        if (body < 0.12 || intro <= d.delay) continue;
        var tone = ton[i] / body, flash = fla[i] / body;
        var born = intro - d.delay, grow = smooth(born / 0.45), spark = 1 - smooth(born / 1.1);
        var sweep = (d.across - band) / 130; sweep = Math.exp(-sweep * sweep);
        var near = 0;
        if (ptr.a > 0.01) { var dx = d.x - ptr.x, dy = d.y - ptr.y; near = ptr.a * Math.exp(-(dx * dx + dy * dy) / 52000); }
        var e = tone * d.level * (0.92 + 0.08 * Math.sin(seconds * d.speed + d.phase));
        e = clamp(e + flash * 0.3 + sweep * (0.1 + 0.3 * tone) + near * (0.14 + 0.3 * tone) + spark * 0.5);
        lit[i] = e;
        shade[i] = Math.min(5, Math.floor(e * 6));
        radius[i] = Math.min(PITCH * 0.3, PITCH * 0.3 * (0.3 + 0.7 * Math.pow(e, 0.62)) * (1 + 0.18 * near)) * Math.sqrt(body) * grow;
      }

      var N = canvas.width, w = stamps.w, rmax = PITCH * 0.3, j, k, o, q, a, d, level, x0, y0;
      for (j = dirty[1]; j < dirty[3]; j++) buf.fill(0, j * N + dirty[0], j * N + dirty[2]);   // wipe the last frame
      var bx0 = N, by0 = N, bx1 = 0, by1 = 0;
      // Glow: every lit dot adds light to its cell of the coarse grid, then the grid is blurred twice.
      var gx0 = GW, gy0 = GW, gx1 = -1, gy1 = -1, g, c, r;
      glow.fill(0); blur.fill(0);
      for (i = 0; i < dots.length; i++) {
        if (!radius[i] || lit[i] < 0.45) continue;
        g = (lit[i] - 0.45) / 0.55; d = dots[i];
        glow[d.gy * GW + d.gx] += g * g * radius[i] / rmax;
        if (d.gx < gx0) gx0 = d.gx; if (d.gx > gx1) gx1 = d.gx; if (d.gy < gy0) gy0 = d.gy; if (d.gy > gy1) gy1 = d.gy;
      }
      for (j = gdirty[1]; j < gdirty[3]; j++) gbuf.fill(0, j * GN + gdirty[0], j * GN + gdirty[2]);
      var now0 = 0, now1 = 0, now2 = 0, now3 = 0;
      if (gx1 >= gx0) {
        for (var pass = 1; pass <= 2; pass++) {
          var m0 = pass * 2, cx0 = gx0 - m0, cx1 = gx1 + m0, cy0 = gy0 - m0, cy1 = gy1 + m0;
          for (r = cy0; r <= cy1; r++) for (c = cx0, o = r * GW + cx0; c <= cx1; c++, o++) blur[o] = (glow[o - 2] + glow[o - 1] + glow[o] + glow[o + 1] + glow[o + 2]) * 0.2;
          for (r = cy0; r <= cy1; r++) for (c = cx0, o = r * GW + cx0; c <= cx1; c++, o++) glow[o] = (blur[o - 2 * GW] + blur[o - GW] + blur[o] + blur[o + GW] + blur[o + 2 * GW]) * 0.2;
        }
        now0 = Math.max(0, gx0 - 4 - PAD); now1 = Math.max(0, gy0 - 4 - PAD); now2 = Math.min(GN, gx1 + 5 - PAD); now3 = Math.min(GN, gy1 + 5 - PAD);
        for (r = now1; r < now3; r++) for (c = now0, o = r * GN + now0, q = (r + PAD) * GW + now0 + PAD; c < now2; c++, o++, q++) {
          a = glow[q] * GLOW;
          if (a >= 1) gbuf[o] = ((a > 150 ? 150 : a | 0) << 24) | HALO;
        }
      }
      var u0 = Math.min(now0, gdirty[0]), u1 = Math.min(now1, gdirty[1]), u2 = Math.max(now2, gdirty[2]), u3 = Math.max(now3, gdirty[3]);
      if (now2 <= now0) { u0 = gdirty[0]; u1 = gdirty[1]; } else if (gdirty[2] <= gdirty[0]) { u0 = now0; u1 = now1; }
      if (u2 > u0 && u3 > u1) gctx.putImageData(gimg, 0, 0, u0, u1, u2 - u0, u3 - u1);
      gdirty = [now0, now1, now2, now3];

      for (i = 0; i < dots.length; i++) {
        if (!radius[i]) continue;
        level = Math.round(radius[i] / rmax * LEVELS) - 1;
        if (level < 0) continue;
        var d2 = dots[i], D = stamps.dots[level * SUB * SUB + d2.sub], col = INKS[shade[i]];
        x0 = d2.bx; y0 = d2.by;
        if (x0 < 0 || y0 < 0 || x0 + w > N || y0 + w > N) continue;
        if (x0 < bx0) bx0 = x0; if (y0 < by0) by0 = y0; if (x0 + w > bx1) bx1 = x0 + w; if (y0 + w > by1) by1 = y0 + w;
        for (j = 0, q = 0; j < w; j++) {
          for (k = 0, o = (y0 + j) * N + x0; k < w; k++, o++, q++) {
            a = D[q];
            if (!a) continue;
            if (a > (buf[o] >>> 24)) buf[o] = (a << 24) | col;
          }
        }
      }
      if (bx1 <= bx0) bx0 = by0 = bx1 = by1 = 0;
      var was = dirty[2] > dirty[0], now = bx1 > bx0;         // redraw what was there and what is there now
      var ux0 = was && now ? Math.min(bx0, dirty[0]) : was ? dirty[0] : bx0, uy0 = was && now ? Math.min(by0, dirty[1]) : was ? dirty[1] : by0;
      var ux1 = Math.max(bx1, dirty[2]), uy1 = Math.max(by1, dirty[3]);
      if (ux1 > ux0 && uy1 > uy0) ctx.putImageData(img, 0, 0, ux0, uy0, ux1 - ux0, uy1 - uy0);
      dirty = [bx0, by0, bx1, by1];
    };
    return field;
  }

  // Isometric view: x runs to the lower right, y to the lower left, z up; sizes are whole steps of the lattice.
  // Light comes from the right and the front: the right face is the brightest, the top is the darkest,
  // and every face is brightest at the near top corner and fades away from it.
  var TOP = 0.44, LEFT = 0.62, RIGHT = 1, HOT = 1.3, COLD = 0.42;
  function view(ox, oy) {
    var o = snap(ox, oy);
    var P = function (x, y, z) { return [o[0] + (x - y) * 0.866, o[1] + (x + y) * 0.5 - z]; };
    function trace(m, pts) {
      pts.forEach(function (q, i) { var c = P(q[0], q[1], q[2]); if (i) m.lineTo(c[0], c[1]); else m.moveTo(c[0], c[1]); });
      m.closePath();
    }
    function light(m, tone, flash, hot, cold) {
      if (!hot) return ink(tone, flash);
      var a = P(hot[0], hot[1], hot[2]), b = P(cold[0], cold[1], cold[2]);
      var g = m.createLinearGradient(a[0], a[1], b[0], b[1]);
      g.addColorStop(0, ink(tone * HOT, flash)); g.addColorStop(1, ink(tone * COLD, flash));
      return g;
    }
    function face(m, pts, tone, flash, hot, cold) { m.fillStyle = light(m, tone, flash, hot, cold); m.beginPath(); trace(m, pts); m.fill(); }
    function box(m, x, y, z, dx, dy, dz, k, flash) {
      var x1 = x + dx, y1 = y + dy, z1 = z + dz, hot = [x1, y1, z1];
      face(m, [[x, y, z1], [x1, y, z1], [x1, y1, z1], [x, y1, z1]], TOP * k, flash, hot, [x, y, z1]);
      face(m, [[x, y1, z], [x1, y1, z], [x1, y1, z1], [x, y1, z1]], LEFT * k, flash, hot, [x, y1, z]);
      face(m, [[x1, y, z], [x1, y1, z], [x1, y1, z1], [x1, y, z1]], RIGHT * k, flash, hot, [x1, y, z]);
    }
    return { P: P, trace: trace, face: face, box: box, light: light };
  }

  // ---- Language models: a stack of sheets. They lift one after another, bottom to top.
  function languageIcon(svg) {
    var field = dotField(svg);
    var SIDE = 22 * U, THICK = 2 * U, STEP = 6 * U, N = 3;
    var v = view(CX, CY + (N - 1) * STEP / 2 + THICK / 2 - SIDE / 2);
    var T = 5200;
    function render(ms) {
      var t = (((ms % T) + T) % T) / 1000;
      field.draw(function (m) {
        for (var i = 0; i < N; i++) {
          var lift = Math.sin(Math.PI * clamp((t - 0.5 - i * 0.55) / 1.5));
          v.box(m, 0, 0, i * STEP + lift * 2 * U, SIDE, SIDE, THICK, 1, lift * 0.9);
        }
      }, ms / 1000);
    }
    mount(svg, field, render, { start: 300, still: 0 });
  }

  // ---- Speech models: five columns that swell and shrink with a voice, up and down from the middle.
  // Sound runs from right to left; in the pauses they settle short.
  function speechIcon(svg) {
    var field = dotField(svg);
    var N = 5, SIDE = 4 * U, GAP = 5 * U, LOW = 8 * U, HIGH = 28 * U;
    var v = view(CX, CY - SIDE / 2);
    var PHRASE = 2.7, PAUSE = 1.0, TAU = Math.PI * 2;
    function envelope(u) {       // 1 while speaking, 0 in a pause, soft edges
      var p = ((u % (PHRASE + PAUSE)) + PHRASE + PAUSE) % (PHRASE + PAUSE);
      return smooth(p / 0.35) * smooth((PHRASE - p) / 0.45);
    }
    function voice(u) {          // syllables with an uneven rhythm, 0..1
      var syll = 0.5 + 0.5 * Math.sin(TAU * 1.5 * u + 1.4 * Math.sin(TAU * 0.55 * u));
      return envelope(u) * clamp(0.1 + 0.9 * Math.pow(syll, 1.2));
    }
    function render(ms) {
      var t = ms / 1000;
      field.draw(function (m) {
        for (var i = 0; i < N; i++) {
          var a = voice(t - (N - 1 - i) * 0.13) * (0.62 + 0.38 * Math.sin(Math.PI * (i + 0.5) / N));
          var h = LOW + (HIGH - LOW) * a, at = (i - (N - 1) / 2) * GAP;
          v.box(m, at, -at, -h / 2, SIDE, SIDE, h, 1, a * 0.7);
        }
      }, t);
    }
    mount(svg, field, render, { start: 300, still: 1150 });
  }

  // ---- Image and video models: frames standing one behind another.
  // Each step the front frame leaves, the next one comes forward and a new one appears at the back.
  function visionIcon(svg) {
    var field = dotField(svg);
    var W = 24 * U, H = 18 * U, THICK = 3 * U, RIM = 4 * U, STEP = 14 * U;
    var v = view(CX + STEP * 0.433, CY + STEP * 0.25);
    var T_HOLD = 1700, T_STEP = 1300, T = T_HOLD + T_STEP;
    function frame(m, x1, k, alpha, flash) {
      if (alpha <= 0) return;
      var x0 = x1 - THICK, y0 = -W / 2, y1 = W / 2, z0 = -H / 2, z1 = H / 2;
      var hole = [[x1, y0 + RIM, z0 + RIM], [x1, y1 - RIM, z0 + RIM], [x1, y1 - RIM, z1 - RIM], [x1, y0 + RIM, z1 - RIM]];
      m.globalAlpha = alpha;
      v.face(m, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], TOP * k, flash, [x1, y1, z1], [x1, y0, z1]);
      v.face(m, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], LEFT * k, flash, [x1, y1, z1], [x1, y1, z0]);
      m.fillStyle = v.light(m, RIGHT * k, flash, [x1, y1, z1], [x1, y0, z0]);
      m.beginPath();
      v.trace(m, [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]);
      v.trace(m, hole);
      m.fill('evenodd');
      m.save();                                              // what is seen inside the opening
      m.beginPath(); v.trace(m, hole); m.clip();
      v.face(m, [[x0, y0 + RIM, z0 + RIM], [x1, y0 + RIM, z0 + RIM], [x1, y1 - RIM, z0 + RIM], [x0, y1 - RIM, z0 + RIM]], TOP * k, flash);
      v.face(m, [[x0, y0 + RIM, z0 + RIM], [x1, y0 + RIM, z0 + RIM], [x1, y0 + RIM, z1 - RIM], [x0, y0 + RIM, z1 - RIM]], LEFT * k, flash);
      m.restore();
      m.globalAlpha = 1;
    }
    function render(ms) {
      var t = ((ms % T) + T) % T, raw = t < T_HOLD ? 0 : (t - T_HOLD) / T_STEP, p = ease(raw);
      field.draw(function (m) {
        for (var i = 2; i >= 0; i--) {
          var u = i - p;
          var seen = u < 0 ? smooth(1 + u * 1.6) : smooth(2 - u);   // leaves at the front, appears at the back
          frame(m, -u * STEP, lerp(0.5, 1, smooth(1 - u)), seen, i === 1 ? Math.sin(Math.PI * raw) * 0.8 : 0);
        }
      }, ms / 1000);
    }
    mount(svg, field, render, { start: 500, still: 0 });
  }

  // ---- Predictive models: spheres along a rising curve.
  // The first three are known and bright, the next two are expected and dim.
  // Each step the nearest expected one becomes known and the row moves on.
  function forecastIcon(svg) {
    var field = dotField(svg);
    var R = 58, KNOWN = 2;
    var T_HOLD = 1700, T_STEP = 1300, T = T_HOLD + T_STEP;
    var at = function (s) { return { x: 316 + 112 * s, y: 672 - 250 * Math.pow(Math.max(s, 0) / 4, 1.5) + (s < 0 ? -10 * s : 0) }; };
    function sphere(m, c, k, alpha, flash) {
      if (alpha <= 0) return;
      var g = m.createRadialGradient(c.x + R * 0.3, c.y + R * 0.24, R * 0.2, c.x, c.y, R * 1.1);
      g.addColorStop(0, ink(k, flash)); g.addColorStop(0.55, ink(k * 0.8, flash)); g.addColorStop(1, ink(k * 0.24, flash));
      m.globalAlpha = alpha; m.fillStyle = g;
      m.beginPath(); m.arc(c.x, c.y, R, 0, 6.2832); m.fill();
      m.globalAlpha = 1;
    }
    function render(ms) {
      var t = ((ms % T) + T) % T, raw = t < T_HOLD ? 0 : (t - T_HOLD) / T_STEP, p = ease(raw);
      field.draw(function (m) {
        for (var i = 0; i <= 5; i++) {
          var s = i - p;
          var seen = s < 0 ? smooth(1 + s) : smooth(5 - s);
          sphere(m, at(s), lerp(0.5, 1, 1 - smooth(s - KNOWN)), seen, i === KNOWN + 1 ? Math.sin(Math.PI * raw) * 0.8 : 0);
        }
      }, ms / 1000);
    }
    mount(svg, field, render, { start: 500, still: 0 });
  }

  // ---- Figures of the other cards ------------------------------------------------
  // Each one is a few boxes, rings or balls on the same lattice, with a motion of its own.
  // Sizes below are in steps of the lattice; t runs from 0 to 1 over the figure's cycle.
  var S = U * 1.5;                           // one unit of a card figure: a step and a half of the lattice
  var seg = function (t, a, b) { return clamp((t - a) / (b - a)); };
  var io = function (t, a, b) { return ease(seg(t, a, b)); };
  var bump = function (t, a, b) { return Math.sin(Math.PI * seg(t, a, b)); };
  function ub(m, v, x, y, z, dx, dy, dz, k, flash, alpha) {
    if (alpha !== undefined) { if (alpha <= 0.01) return; m.globalAlpha = Math.min(1, alpha); }
    if (dx > 0.01 && dy > 0.01 && dz > 0.01) v.box(m, x * S, y * S, z * S, dx * S, dy * S, dz * S, k === undefined ? 1 : k, flash || 0);
    m.globalAlpha = 1;
  }
  function ring(m, v, half, w, z, k, flash, alpha) {       // a flat square ring around the centre
    if (alpha !== undefined) { if (alpha <= 0.01) return; m.globalAlpha = Math.min(1, alpha); }
    var a = half * S, b = (half - w) * S, h = z * S;
    m.fillStyle = ink(k, flash); m.beginPath();
    v.trace(m, [[-a, -a, h], [a, -a, h], [a, a, h], [-a, a, h]]);
    v.trace(m, [[-b, -b, h], [b, -b, h], [b, b, h], [-b, b, h]]);
    m.fill('evenodd'); m.globalAlpha = 1;
  }
  function ball(m, v, x, y, z, r, k, flash, alpha) {
    if (alpha !== undefined) { if (alpha <= 0.01) return; m.globalAlpha = Math.min(1, alpha); }
    var c = v.P(x * S, y * S, z * S), R = r * S;
    var g = m.createRadialGradient(c[0] + R * 0.3, c[1] + R * 0.24, R * 0.2, c[0], c[1], R * 1.1);
    g.addColorStop(0, ink(k, flash)); g.addColorStop(0.55, ink(k * 0.8, flash)); g.addColorStop(1, ink(k * 0.24, flash));
    m.fillStyle = g; m.beginPath(); m.arc(c[0], c[1], R, 0, 6.2832); m.fill(); m.globalAlpha = 1;
  }
  var TAU = 6.2832;
  var FIGS = {
    // -- how I work
    mistake: { T: 6000, down: 3, paint: function (m, v, t) {      // one of three slips out of line and is put back
      var out = io(t, 0.2, 0.38) - io(t, 0.6, 0.8);
      ub(m, v, -10, 4, 0, 6, 6, 6); ub(m, v, 4, -10, 0, 6, 6, 6);
      ub(m, v, -3 + out * 5, -3 + out * 5, 0, 6, 6, 6, lerp(1, 0.5, out), bump(t, 0.7, 0.96) * 0.9);
    } },
    comments: { T: 7000, down: 4, paint: function (m, v, t) {     // small pieces land on the block and become part of it
      var spots = [[-5, -5], [-1, 2], [2, -3]], hit = 0, j, a;
      for (j = 0; j < 3; j++) { a = j / 3; hit = Math.max(hit, bump(t, a + 0.14, a + 0.32)); }
      ub(m, v, -7, -7, 0, 14, 14, 5, 1, hit * 0.7);
      for (j = 0; j < 3; j++) {
        a = j / 3;
        ub(m, v, spots[j][0], spots[j][1], 5 + (1 - io(t, a, a + 0.16)) * 9, 3, 3, 3 * (1 - io(t, a + 0.22, a + 0.3)), 1, 0, seg(t, a, a + 0.05));
      }
    } },
    glass: { T: 6000, down: 7, paint: function (m, v, t) {        // what is inside is seen through the walls
      ub(m, v, -3, -3, 4 + Math.sin(t * TAU) * 1.5, 6, 6, 6, 1, (0.5 + 0.5 * Math.sin(t * TAU * 2)) * 0.5);
      ub(m, v, -7, -7, 0, 14, 14, 14, 0.7, 0, 0.3);
    } },
    focus: { T: 6000, down: 3, paint: function (m, v, t) {        // a border on the floor: what comes from outside stops at it
      var come = io(t, 0.15, 0.4) - io(t, 0.55, 0.8);
      ring(m, v, 9, 2, 0, 0.45, bump(t, 0.36, 0.62) * 0.9);
      ub(m, v, -3, -3, 0, 6, 6, 6);
      ub(m, v, 15 - come * 6, -2, 0, 4, 4, 4, 0.8, 0, seg(t, 0.08, 0.18) - seg(t, 0.8, 0.9));
    } },
    // -- a system made of parts
    data: { T: 8000, down: 3, paint: function (m, v, t) {         // a field of readings, each with a life of its own
      for (var a = 0; a < 3; a++) for (var b = 0; b < 3; b++) {
        var n = a * 3 + b, w = 0.5 + 0.5 * Math.sin(TAU * (t * (1 + n % 2) + hash(n + 5)));
        ub(m, v, a * 5 - 6, b * 5 - 6, 0, 2, 2, 2 + 7 * w, 1, w * 0.3);
      }
    } },
    model: { T: 6000, down: 6, paint: function (m, v, t) {        // one body in layers; a signal runs up through them
      var all = bump(t, 0.7, 0.95) * 0.6;
      for (var i = 0; i < 4; i++) ub(m, v, -6, -6, i * 3, 12, 12, 3, 1, Math.max(bump(t, 0.08 + i * 0.13, 0.34 + i * 0.13), all));
    } },
    chain: { T: 5000, down: 3, paint: function (m, v, t) {        // three linked blocks; a signal passes from one to the next
      var f = function (i) { return bump(t, 0.1 + i * 0.14, 0.36 + i * 0.14) * 0.9; };
      ub(m, v, -12, -3, 0, 6, 6, 6, 1, f(0)); ub(m, v, -6, -1, 2, 3, 2, 2, 0.8, f(1));
      ub(m, v, -3, -3, 0, 6, 6, 6, 1, f(2)); ub(m, v, 3, -1, 2, 3, 2, 2, 0.8, f(3));
      ub(m, v, 6, -3, 0, 6, 6, 6, 1, f(4));
    } },
    modules: { T: 7000, down: 5, paint: function (m, v, t) {      // four parts of one body: they come apart, one is taken out and put back
      var g = (io(t, 0.12, 0.3) - io(t, 0.72, 0.9)) * 2, up = (io(t, 0.34, 0.48) - io(t, 0.56, 0.7)) * 5;
      ub(m, v, -6 - g, -6 - g, 0, 6, 6, 8); ub(m, v, g, -6 - g, 0, 6, 6, 8); ub(m, v, -6 - g, g, 0, 6, 6, 8);
      ub(m, v, g, g, up, 6, 6, 8, 1, bump(t, 0.34, 0.7) * 0.8);
    } },
    // -- approach
    adapt: { T: 7500, down: 4, paint: function (m, v, t) {        // one body that changes its proportions
      var S = [[12, 12, 4], [6, 6, 14], [14, 6, 7], [12, 12, 4]], p = t * 3, i = Math.min(2, Math.floor(p));
      var u = ease(clamp((p - i) * 1.6 - 0.3)), a = S[i], b = S[i + 1];
      var w = lerp(a[0], b[0], u), d = lerp(a[1], b[1], u);
      ub(m, v, -w / 2, -d / 2, 0, w, d, lerp(a[2], b[2], u), 1, Math.sin(Math.PI * u) * 0.5);
    } },
    cases: { T: 9000, down: 2, paint: function (m, v, t) {        // every tile is checked in turn; one is not like the rest
      for (var n = 0; n < 9; n++) {
        var odd = n === 5, on = bump(t, n / 9.5, n / 9.5 + 0.16);
        ub(m, v, (n % 3) * 6 - 8, Math.floor(n / 3) * 6 - 8, 0, 4, 4, 1 + on * (odd ? 6 : 2), odd ? 0.55 : 1, on * (odd ? 1 : 0.6));
      }
    } },
    gate: { T: 6000, down: 5, paint: function (m, v, t) {         // the block has to fit the opening, and it does
      var x0 = 9 - (io(t, 0.15, 0.42) - io(t, 0.62, 0.88)) * 12, fit = bump(t, 0.38, 0.66);
      var cube = function () { ub(m, v, x0, -3, 0, 6, 6, 6, 1, fit * 0.6); };
      ub(m, v, -1, -6, 0, 2, 2, 9, 0.85);
      if (x0 < 1) cube();
      ub(m, v, -1, 4, 0, 2, 2, 9, 0.85);
      ub(m, v, -1, -6, 9, 2, 12, 2, 0.85, fit * 0.8);
      if (x0 >= 1) cube();
    } },
    bridge: { T: 6000, down: 3, paint: function (m, v, t) {       // a link grows from one block to the other
      var f = bump(t, 0.36, 0.66);
      ub(m, v, -10, -3, 0, 6, 6, 6, 1, f * 0.7);
      ub(m, v, -4, -1, 3, (io(t, 0.12, 0.4) - io(t, 0.66, 0.9)) * 8, 2, 2, 0.85, f * 0.5);
      ub(m, v, 4, -3, 0, 6, 6, 6, 1, f * 0.7);
    } },
    // -- principles of development
    func: { T: 6000, down: 4, paint: function (m, v, t) {         // something small goes in, something larger comes out
      var x = lerp(-15, 11, io(t, 0.08, 0.85)), a = seg(t, 0.05, 0.15) - seg(t, 0.85, 0.95), work = bump(t, 0.3, 0.62);
      ub(m, v, -13, -2, 0, 26, 4, 1, 1);
      if (x < -4) ub(m, v, x, -2, 1, Math.min(4, -4 - x), 4, 3, 0.75, 0, a);
      ub(m, v, -4, -4, 1, 8, 8, 8, 1, work * 0.7);
      if (x > 0) { var s = Math.max(x, 4); ub(m, v, s, -2, 1, x + 4 - s, 4, 6, 1, work * 0.4, a); }
    } },
    target: { T: 5000, down: 2, paint: function (m, v, t) {       // lands exactly in the middle
      var hit = bump(t, 0.36, 0.7);
      ring(m, v, 10, 2, 0, 0.4, hit * 0.5); ring(m, v, 5, 2, 0, 0.55, hit * 0.9);
      ub(m, v, -2, -2, (1 - io(t, 0.1, 0.4)) * 12, 4, 4, 4, 1, hit * 0.5, seg(t, 0.05, 0.15) - seg(t, 0.8, 0.95));
    } },
    layers: { T: 6500, down: 7, paint: function (m, v, t) {       // the body opens up and shows the layer inside
      var g = (io(t, 0.12, 0.36) - io(t, 0.64, 0.88)) * 4;
      for (var i = 0; i < 3; i++) ub(m, v, -6, -6, i * (3 + g), 12, 12, 3, i === 1 ? 1 : 0.8, i === 1 ? bump(t, 0.3, 0.7) * 0.9 : 0);
    } },
    scale: { T: 7000, down: 7, paint: function (m, v, t) {        // each next column is taller than the one before
      var back = io(t, 0.82, 0.98);
      for (var i = 0; i < 4; i++) {
        var c = i * 6 - 9, a = 0.06 + i * 0.15;
        ub(m, v, c - 2, -c - 2, 0, 4, 4, Math.max(1, (4 + i * 4) * (io(t, a, a + 0.24) - back)), 1, bump(t, a, a + 0.34) * 0.6);
      }
    } },
    // -- industries
    saas: { T: 6000, down: 3, paint: function (m, v, t) {         // many equal units; a wave passes over all of them
      for (var b = 0; b < 3; b++) for (var a = 0; a < 3; a++) {
        var w = bump((t + 1 - (a + b) * 0.09) % 1, 0.1, 0.45);
        ub(m, v, a * 6 - 8, b * 6 - 8, w * 2, 4, 4, 4, 1, w * 0.6);
      }
    } },
    corp: { T: 6500, down: 6, paint: function (m, v, t) {         // tiers; light comes down from the top one
      var S = [16, 10, 4];
      for (var i = 0; i < 3; i++) ub(m, v, -S[i] / 2, -S[i] / 2, i * 4, S[i], S[i], 4, 1, bump(t, 0.1 + (2 - i) * 0.16, 0.4 + (2 - i) * 0.16) * 0.8);
    } },
    startup: { T: 5000, down: 8, paint: function (m, v, t) {      // from a small thing to a tall one, fast
      var g = 1 - Math.pow(1 - seg(t, 0.1, 0.6), 3);
      ub(m, v, -5, -5, 0, 10, 10, 1, 0.6);
      ub(m, v, -2, -2, 1, 4, 4, 2 + g * 14, 1, bump(t, 0.45, 0.8) * 0.9, Math.min(seg(t, 0, 0.08), 1 - seg(t, 0.82, 0.97)));
    } },
    play: { T: 4200, down: 5, paint: function (m, v, t) {         // three balls, each bouncing in its own time
      ub(m, v, -8, -8, 0, 16, 16, 1, 0.6);
      for (var i = -1; i <= 1; i++) {
        var h = Math.abs(Math.sin(Math.PI * (t * 2 + (i + 1) * 0.31)));
        ball(m, v, i * 5, -i * 5, 3.5 + h * (7 + i), 2.5, 1, (1 - h) * 0.5);
      }
    } },
    // -- expertise
    years: { T: 8000, down: 8, paint: function (m, v, t) {        // layer after layer
      var out = 1 - seg(t, 0.88, 0.98);
      for (var i = 0; i < 6; i++) {
        var a = 0.04 + i * 0.12;
        ub(m, v, -6, -6, i * 3 + (1 - io(t, a, a + 0.14)) * 5, 12, 12, 2, 1, bump(t, a + 0.08, a + 0.3) * 0.7, Math.min(seg(t, a, a + 0.06), out));
      }
    } },
    align: { T: 7000, down: 3, paint: function (m, v, t) {        // scattered blocks come into one line
      var O = [4, -3, 3, -4], back = io(t, 0.82, 0.97);
      for (var i = 0; i < 4; i++) {
        var c = i * 6 - 9, s = 1 - (io(t, 0.1 + i * 0.13, 0.26 + i * 0.13) - back), o = O[i] * s;
        ub(m, v, c - 2 + o, -c - 2 + o, 0, 4, 4, 4, lerp(1, 0.6, s), bump(t, 0.2 + i * 0.13, 0.45 + i * 0.13) * 0.7);
      }
    } },
    socket: { T: 6000, down: 6, paint: function (m, v, t) {       // the block goes down into the place made for it
      var d = io(t, 0.12, 0.42) - io(t, 0.66, 0.9), f = bump(t, 0.38, 0.7);
      ub(m, v, -7, -7, 0, 14, 14, 2, 0.7, f * 0.5);
      ub(m, v, -7, -7, 2, 2, 14, 3, 0.8); ub(m, v, -5, -7, 2, 12, 2, 3, 0.8);
      ub(m, v, -4, -4, 2 + (1 - d) * 11, 8, 8, 8, 1, f * 0.6);
      ub(m, v, -5, 5, 2, 12, 2, 3, 0.8, f * 0.5); ub(m, v, 5, -5, 2, 2, 10, 3, 0.8, f * 0.5);
    } },
    ab: { T: 6000, down: 7, paint: function (m, v, t) {           // two variants are measured; one wins
      var g = io(t, 0.1, 0.5), back = 1 - io(t, 0.86, 0.97), win = io(t, 0.5, 0.64) * back;
      ub(m, v, -8, 2, 0, 6, 6, 1 + (2 + g * 6) * back, lerp(1, 0.5, win));
      ub(m, v, 2, -8, 0, 6, 6, 1 + (2 + g * 12) * back, 1, win * 0.9);
    } },
    // -- standards
    docs: { T: 6000, down: 8, paint: function (m, v, t) {         // sheets standing one behind another, lifted in turn
      for (var i = 0; i < 3; i++) {
        var up = bump(t, 0.1 + i * 0.2, 0.42 + i * 0.2);
        ub(m, v, i * 7 - 8, -6, up * 4, 2, 12, 16, 1, up * 0.7);
      }
    } },
    bricks: { T: 8000, down: 5, paint: function (m, v, t) {       // equal bricks laid one by one
      var B = [[-9, 0], [-3, 0], [3, 0], [-6, 1], [0, 1], [-9, 2], [-3, 2], [3, 2]], out = 1 - seg(t, 0.9, 0.98);
      B.forEach(function (b, n) {
        var a = 0.04 + n * 0.09;
        ub(m, v, b[0], -2, b[1] * 3 + (1 - io(t, a, a + 0.12)) * 6, 6, 4, 3, 1, bump(t, a + 0.06, a + 0.28) * 0.7, Math.min(seg(t, a, a + 0.05), out));
      });
    } },
    steps: { T: 6000, down: 5, paint: function (m, v, t) {        // a ball goes up step by step
      var H = [9, 6, 3], p = t * 3, i = Math.floor(p) % 3, hop = ease(clamp((p - Math.floor(p)) * 1.5 - 0.25));
      var from = 2 - i, to = (from + 2) % 3;
      for (var s = 0; s < 3; s++) ub(m, v, s * 6 - 9, -4, 0, 6, 8, H[s], 1, s === to ? smooth((hop - 0.8) * 5) * 0.5 : s === from ? (1 - smooth(hop * 4)) * 0.5 : 0);
      ball(m, v, lerp(from * 6 - 6, to * 6 - 6, hop), 0, lerp(H[from], H[to], hop) + Math.sin(Math.PI * hop) * 4 + 2.5, 2.5, 1, 0, i === 2 ? Math.abs(1 - 2 * hop) : 1);
    } },
    spec: { T: 7000, down: 4, paint: function (m, v, t) {         // the body is measured along its three sides
      var L = function (i) { return (io(t, 0.08 + i * 0.16, 0.24 + i * 0.16) - io(t, 0.84, 0.97)) * 8; };
      ub(m, v, -4, -4, 0, 8, 8, 8, 1, bump(t, 0.56, 0.86) * 0.7);
      ub(m, v, -4, 6, 0, L(0), 1, 1, 0.9); ub(m, v, 6, -4, 0, 1, L(1), 1, 0.9); ub(m, v, 6, -6, 0, 1, 1, L(2), 0.9);
    } },
    // -- projects
    alina: { T: 6000, down: 3, paint: function (m, v, t) {        // a voice: rings spread over the floor from under a ball
      for (var i = 0; i < 3; i++) { var u = (t + i / 3) % 1; ring(m, v, 3 + u * 7, 1.5, 0, 0.5, 0, Math.sin(Math.PI * u)); }
      ball(m, v, 0, 0, 7 + Math.sin(t * TAU), 4, 1, clamp(0.5 + 0.5 * Math.sin(t * TAU * 3)) * 0.5);
    } },
    social: { T: 6000, down: 4, paint: function (m, v, t) {       // a belt: pieces come one after another
      ub(m, v, -14, -4, 0, 28, 8, 1, 0.6);
      [0, 1, 2, 3].map(function (i) { return (t + i / 4) % 1; }).sort().forEach(function (u) {
        ub(m, v, lerp(-14, 12, u), -3, 1, 2, 6, 5, 1, bump(u, 0.38, 0.62) * 0.8, Math.min(seg(u, 0, 0.12), 1 - seg(u, 0.88, 1)));
      });
    } }
  };
  function figure(svg, spec) {
    var field = dotField(svg), v = view(CX, CY + (spec.down || 0) * S), T = spec.T;
    function render(ms) {
      var t = (((ms % T) + T) % T) / T;
      field.draw(function (m) { spec.paint(m, v, t); }, ms / 1000);
    }
    mount(svg, field, render, { start: 300, still: T * 0.5 });
  }
  Array.prototype.forEach.call(document.querySelectorAll('.micon[data-fig]'), function (svg) {
    var spec = FIGS[svg.getAttribute('data-fig')];
    if (spec) figure(svg, spec);
  });

  var lang = document.querySelector('.micon--lang'); if (lang) languageIcon(lang);
  var speech = document.querySelector('.micon--speech'); if (speech) speechIcon(speech);
  var vision = document.querySelector('.micon--vision'); if (vision) visionIcon(vision);
  var forecast = document.querySelector('.micon--forecast'); if (forecast) forecastIcon(forecast);
})();
