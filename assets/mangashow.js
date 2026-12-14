/* 化粧品PRアニメの全カットを、1枚の大きな壁として見せる(Three.js r128)。
   動いているカットは動き、静止して見ればそのまま静止画。近くのカットだけを再生して軽さを保つ。 */
(function () {
  var sec = document.getElementById('showcase');
  if (!sec || !window.THREE) { if (sec) sec.classList.add('nogl'); return; }
  var T = THREE, cv = document.getElementById('ms-canvas'), end = sec.querySelector('.ms-end') || document.createElement('div');
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { sec.classList.add('nogl'); return; }
  var renderer;
  try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch (e) { sec.classList.add('nogl'); return; }
  renderer.outputEncoding = T.sRGBEncoding; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  var FOV = 38, TAN = Math.tan(FOV * Math.PI / 360), N = 29, ROWS = [10, 10, 9];
  var scene = new T.Scene(), cam = new T.PerspectiveCamera(FOV, 1, 0.1, 120);
  scene.fog = new T.Fog(0x0a1030, 45, 110);
  function cl(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function sm(x) { x = cl(x); return x * x * (3 - 2 * x); }
  function rnd(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  var loader = new T.TextureLoader(), plane = new T.PlaneGeometry(1, 1);
  function soft() {
    var c = document.createElement('canvas'); c.width = c.height = 128; var g = c.getContext('2d');
    var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
  }
  var SOFT = soft();
  function add(color, op) { return new T.MeshBasicMaterial({ map: SOFT, color: color, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, fog: false }); }

  /* 壁:3段の弧。カメラ側へ向かって湾曲させ、段ごとに半コマずらす */
  var PW = 1.8, PH = PW * 16 / 9, PITCH = 2.15, GAPY = PH + .35, R = 17;
  var shots = [], idx = 0;
  ROWS.forEach(function (n, r) {
    for (var c = 0; c < n; c++, idx++) {
      var x = (c - (n - 1) / 2) * PITCH + (r % 2 ? PITCH * .25 : -PITCH * .25), th = x / R, i = idx;
      var pt = loader.load('assets/shots/s' + (i < 10 ? '0' : '') + i + '.jpg'); pt.encoding = T.sRGBEncoding; pt.anisotropy = 4;
      var g = new T.Group();
      var fr = new T.Mesh(plane, new T.MeshBasicMaterial({ color: 0xf6f9ff })); fr.scale.set(PW + .1, PH + .1, 1); fr.position.z = -.01;
      var vm = new T.Mesh(plane, new T.MeshBasicMaterial({ map: pt })); vm.scale.set(PW, PH, 1);
      var halo = new T.Mesh(plane, add(0x7fb4ff, 0)); halo.scale.set(PW * 1.6, PH * 1.4, 1); halo.position.z = -.3;
      g.add(halo, fr, vm); scene.add(g);
      var v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'none';
      var vt = new T.VideoTexture(v); vt.encoding = T.sRGBEncoding; vt.minFilter = T.LinearFilter; vt.generateMipmaps = false;
      shots.push({ g: g, vm: vm, halo: halo, v: v, vt: vt, pt: pt, i: i, bx: R * Math.sin(th), by: (1 - r) * GAPY, bz: R * (1 - Math.cos(th)) + rnd(i + 3) * .5, yaw: -th, foc: 0, hasSrc: false, ndc: new T.Vector3() });
    }
  });
  var dust = [];
  for (var k = 0; k < 110; k++) {
    var m = new T.Mesh(plane, add(k % 3 === 0 ? 0xffd1e8 : 0xbcd8ff, .35)), sz = .06 + rnd(k + 3) * .2; m.scale.set(sz, sz, 1);
    m.userData = { x: (rnd(k * 3 + 1) - .5) * 50, y: (rnd(k * 3 + 2) - .5) * 26, z: -8 + rnd(k * 3 + 3) * 18, ph: rnd(k + 90) * 6.28 };
    scene.add(m); dust.push(m);
  }

  var W = 1, H = 1, inView = false, raf = 0, cur = 0, target = 0, mx = 0, my = 0, tmx = 0, tmy = 0, t0 = performance.now(), hover = -1, wv = new T.Vector3(), dWide = 24, dClose = 10;
  function resize() {
    var r = cv.parentElement.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
    var wallW = (ROWS[0] - 1) * PITCH + PW + 2, wallH = 3 * GAPY;
    dWide = 1.3 * Math.max(wallH / (.9 * 2 * TAN), wallW / (.94 * 2 * TAN * cam.aspect));
    dClose = Math.max(PH * 2.9 / (.9 * 2 * TAN), 7);
    if (cam.aspect < 1) { dWide = Math.max(wallH * 1.1 / (.9 * 2 * TAN), 4.5 * PITCH / (.94 * 2 * TAN * cam.aspect)); dClose = 2.4 * PITCH / (.94 * 2 * TAN * cam.aspect); }
  }
  function progress() { var r = sec.getBoundingClientRect(), total = sec.offsetHeight - innerHeight; return cl(-r.top / Math.max(1, total)); }

  function render(p, now) {
    var tm = (now - t0) / 1000;
    var zin = sm((p - .08) / .22) * (1 - sm((p - .84) / .16));
    var d = dWide + (dClose - dWide) * zin;
    var half = (ROWS[0] - 1) * PITCH / 2, vis = TAN * d * cam.aspect;
    var span = Math.max(0, half - vis * .55);
    var cx = (sm((p - .28) / .5) - .5) * 2 * span * zin, cy = -.2 * zin;
    cam.position.set(cx + mx * .5, cy + my * .35, d); cam.lookAt(cx, cy, 0); cam.updateMatrixWorld();
    var playing = [];
    shots.forEach(function (o) {
      wv.set(o.bx, o.by, o.bz).project(cam); o.ndc.copy(wv);
      o.dist = wv.x * wv.x + wv.y * wv.y;
    });
    var order = shots.slice().sort(function (a, b) { return a.dist - b.dist; }).slice(0, 8);
    shots.forEach(function (o) {
      var on = o.i === hover; o.foc += ((on ? 1 : 0) - o.foc) * .14;
      o.g.position.set(o.bx, o.by + Math.sin(tm * .7 + o.i * 1.3) * .05, o.bz + 1.6 * o.foc);
      o.g.rotation.y = o.yaw * (1 - .8 * o.foc);
      var sc = 1 + .1 * o.foc; o.g.scale.set(sc, sc, 1);
      o.halo.material.opacity = .12 + .55 * o.foc;
      var want = (order.indexOf(o) >= 0 || on) && inView && Math.abs(o.ndc.x) < 1.2 && Math.abs(o.ndc.y) < 1.2 && FORCE === null;
      if (want) {
        if (!o.hasSrc) { o.hasSrc = true; o.v.preload = 'auto'; o.v.src = 'assets/shots/s' + (o.i < 10 ? '0' : '') + o.i + '.mp4'; }
        if (o.v.paused) o.v.play().catch(function () {});
      } else if (!o.v.paused) o.v.pause();
      var ready = o.v.readyState >= 2 && o.v.currentTime > 0 && !o.v.paused, tx = ready ? o.vt : o.pt;
      if (o.vm.material.map !== tx) { o.vm.material.map = tx; o.vm.material.needsUpdate = true; }
    });
    dust.forEach(function (m) { var u = m.userData; m.position.set(u.x + Math.sin(tm * .3 + u.ph) * .4, u.y + Math.sin(tm * .25 + u.ph * 2) * .3, u.z); m.material.opacity = .45 * (.4 + .6 * Math.abs(Math.sin(tm * .8 + u.ph))); });
    var e = cl((p - .88) / .1); end.style.opacity = e; end.style.pointerEvents = e > .6 ? 'auto' : 'none';
    renderer.render(scene, cam);
  }
  var FORCE = (function () { var m = /[?&]ms=([0-9.]+)/.exec(location.search); return m ? cl(parseFloat(m[1])) : null; })();
  function loop(now) {
    raf = 0; if (!inView) return;
    target = FORCE !== null ? FORCE : progress(); cur = FORCE !== null ? target : cur + (target - cur) * .1; if (Math.abs(target - cur) < .0003) cur = target;
    mx += (tmx - mx) * .06; my += (tmy - my) * .06;
    render(cur, now); raf = requestAnimationFrame(loop);
  }
  new IntersectionObserver(function (es) {
    inView = es[0].isIntersecting;
    if (inView) { if (!raf) raf = requestAnimationFrame(loop); } else shots.forEach(function (o) { o.v.pause(); });
  }, { rootMargin: '20% 0px' }).observe(sec);
  var ray = new T.Raycaster(), v2 = new T.Vector2();
  cv.parentElement.addEventListener('pointermove', function (e) {
    var r = cv.getBoundingClientRect(); tmx = (e.clientX - r.left) / r.width * 2 - 1; tmy = -((e.clientY - r.top) / r.height * 2 - 1);
    if (e.pointerType !== 'mouse') { hover = -1; return; }
    v2.set(tmx, tmy); ray.setFromCamera(v2, cam);
    var h = ray.intersectObjects(shots.map(function (o) { return o.vm; }))[0];
    hover = h ? shots.findIndex(function (o) { return o.vm === h.object; }) : -1;
  });
  cv.parentElement.addEventListener('pointerleave', function () { hover = -1; });
  if (FORCE !== null) { document.documentElement.style.scrollBehavior = 'auto'; addEventListener('load', function () { sec.scrollIntoView(); }); }
  addEventListener('resize', resize); resize(); render(0, performance.now());
})();
