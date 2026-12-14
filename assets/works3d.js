/* 制作事例を3Dの奥行きギャラリーにする(Three.js r128)。
   スクロールすると、カメラが空間の奥へ進み、作品が1本ずつ正面に止まって再生される。
   WebGLが使えない/動きを減らす設定のときは何もせず、従来のグリッド表示のまま。 */
(function () {
  var sec = document.getElementById('works');
  if (!sec || !window.THREE) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var T = THREE, figs = [].slice.call(sec.querySelectorAll('.w'));
  if (!figs.length) return;
  var stage = document.createElement('div'); stage.className = 'w3-st';
  var cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); stage.appendChild(cv);
  var renderer;
  try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch (e) { return; }
  renderer.outputEncoding = T.sRGBEncoding; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  var N = figs.length, FOV = 38, TAN = Math.tan(FOV * Math.PI / 360);
  var FORCE = (function () { var m = /[?&]w3=([0-9.]+)/.exec(location.search); return m ? Math.max(0, Math.min(1, parseFloat(m[1]))) : null; })();
  function cl(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function sm(x) { x = cl(x); return x * x * (3 - 2 * x); }
  function rnd(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  var scene = new T.Scene(), cam = new T.PerspectiveCamera(FOV, 1, 0.1, 160);
  scene.fog = new T.Fog(0x0a1030, 30, 90);
  var loader = new T.TextureLoader(), plane = new T.PlaneGeometry(1, 1);
  function soft() {
    var c = document.createElement('canvas'); c.width = c.height = 128; var g = c.getContext('2d');
    var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
  }
  var SOFT = soft();
  function add(color, op) { return new T.MeshBasicMaterial({ map: SOFT, color: color, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, fog: false }); }

  var works = [], caps = [], dots = [];
  var capWrap = document.createElement('div'); capWrap.className = 'w3-caps';
  var nav = document.createElement('div'); nav.className = 'w3-nav';
  var head = document.createElement('div'); head.className = 'w3-head'; head.innerHTML = '<span>WORKS</span><b>制作事例</b>';
  var hint = document.createElement('div'); hint.className = 'w3-hint'; hint.innerHTML = 'SCROLL<i></i>';

  figs.forEach(function (fig, i) {
    var pb = fig.querySelector('.pb'), pv = pb.querySelector('video');
    var horiz = /16:9/.test(fig.textContent);
    var asp = horiz ? 16 / 9 : 9 / 16, h = horiz ? 2.5 : 3.6, w = h * asp;
    var pt = loader.load(pv.getAttribute('poster')); pt.encoding = T.sRGBEncoding; pt.anisotropy = 4;
    var g = new T.Group();
    var fr = new T.Mesh(plane, new T.MeshBasicMaterial({ color: 0xf2f6ff })); fr.scale.set(w + .1, h + .1, 1); fr.position.z = -.01;
    var vm = new T.Mesh(plane, new T.MeshBasicMaterial({ map: pt })); vm.scale.set(w, h, 1);
    var halo = new T.Mesh(plane, add(0x7fb4ff, 0)); halo.scale.set(w * 1.7, h * 1.5, 1); halo.position.z = -.3;
    g.add(halo, fr, vm); scene.add(g);
    var v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'none';
    var loopEnd = parseFloat(pv.dataset.loopEnd || 0);
    if (loopEnd) v.addEventListener('timeupdate', function () { if (v.currentTime >= loopEnd) v.currentTime = 0; });
    var vt = new T.VideoTexture(v); vt.encoding = T.sRGBEncoding; vt.minFilter = T.LinearFilter; vt.generateMipmaps = false;
    works.push({ g: g, vm: vm, halo: halo, v: v, vt: vt, pt: pt, w: w, h: h, src: pv.getAttribute('src').replace('assets/', 'assets/wp/'), bx: 0, by: 0, bz: 0, yaw: 0, foc: 0, pb: pb, ndc: new T.Vector3() });

    var cap = document.createElement('div'); cap.className = 'w3-cap';
    cap.innerHTML = '<span class="n">' + (fig.querySelector('.no') || {}).textContent + '</span>' + fig.querySelector('figcaption').innerHTML +
      '<button type="button" class="w3-play">▶ 全編を再生</button>';
    cap.querySelector('.w3-play').addEventListener('click', function () { pb.click(); });
    capWrap.appendChild(cap); caps.push(cap);
    var d = document.createElement('button'); d.type = 'button'; d.setAttribute('aria-label', '作品' + (i + 1) + 'へ');
    d.addEventListener('click', function () { focusIdx = i; pinned = i; setTimeout(function () { pinned = -1; }, 2500); }); nav.appendChild(d); dots.push(d);
  });
  stage.appendChild(head); stage.appendChild(capWrap); stage.appendChild(nav); stage.appendChild(hint);
  sec.appendChild(stage); sec.classList.add('gl3');

  /* 光の粒 */
  var dust = [];
  for (var k = 0; k < 120; k++) {
    var m = new T.Mesh(plane, add(k % 3 === 0 ? 0xffd1e8 : 0xbcd8ff, .35)), sz = .06 + rnd(k + 3) * .2; m.scale.set(sz, sz, 1);
    m.userData = { x: (rnd(k * 3 + 1) - .5) * 44, y: (rnd(k * 3 + 2) - .5) * 24, z: -10 + rnd(k * 3 + 3) * 16, ph: rnd(k + 90) * 6.28 };
    scene.add(m); dust.push(m);
  }

  var W = 1, H = 1, inView = false, raf = 0, cur = 0, target = 0, mx = 0, my = 0, tmx = 0, tmy = 0, t0 = performance.now();
  var focusIdx = 0, hover = -1, pinned = -1, portrait = false, camCx = 0, camCy = 0, dWide = 20, dClose = 12, span = 8;
  var wide = new T.Vector3();

  /* 配置:横画面は一枚の大きな壁(ずらして重ね、奥行きに差をつける)、縦画面は縦にジグザグ */
  function layout() {
    portrait = cam.aspect < 1;
    var P;
    if (!portrait) P = [[-8.6, -.2, .6, .32], [-3.9, .5, 1.5, .16], [1.7, 1.6, 0, .02], [6.0, -1.2, 1.2, -.18], [-.4, -2.6, -.6, .06], [10.9, 1.4, -.4, -.3]];
    else { P = []; var y = 0; works.forEach(function (o, i) { P.push([(i % 2 ? .9 : -.9), y - o.h / 2, (i % 2 ? .5 : 0), (i % 2 ? -.12 : .12)]); y -= o.h + .5; }); }
    works.forEach(function (o, i) { var q = P[i % P.length]; o.bx = q[0]; o.by = q[1]; o.bz = q[2]; o.yaw = q[3]; });
    if (!portrait) { camCx = 1.2; camCy = 0; span = 7.5; dWide = Math.max(17, 25 / (2 * TAN * cam.aspect)); dClose = 13.5; }
    else { var top = P[0][1] + works[0].h / 2, bot = P[N - 1][1] - works[N - 1].h / 2; camCx = 0; camCy = (top + bot) / 2; span = top - bot - 9; dWide = dClose = 15.5; }
  }
  function resize() {
    var r = stage.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); layout();
  }
  function progress() { var r = sec.getBoundingClientRect(), total = sec.offsetHeight - innerHeight; return cl(-r.top / Math.max(1, total)); }

  function render(p, now) {
    var tm = (now - t0) / 1000, d, cx, cy;
    if (!portrait) {
      var zin = sm(p / .28) * (1 - sm((p - .86) / .14) * .8);
      d = dWide + (dClose - dWide) * zin;
      cx = camCx + (sm((p - .12) / .76) - .5) * span * 2 * zin; cy = camCy;
    } else { d = dClose; cx = camCx; cy = camCy + (.5 - p) * span; }
    var ly = cy - (portrait ? .12 : .13) * 2 * TAN * d; cam.position.set(cx + mx * .6, ly + my * .4, d); cam.lookAt(cx, ly, 0);
    cam.updateMatrixWorld();
    /* 注目する作品:ホバー中の作品、なければ画面の中心にいちばん近い作品 */
    var best = focusIdx, bd = 9;
    works.forEach(function (o, i) { wide.set(o.bx, o.by, o.bz).project(cam); o.ndc.copy(wide); var dd = wide.x * wide.x + wide.y * wide.y * (portrait ? .6 : 1.4); if (dd < bd) { bd = dd; best = i; } });
    var cd = (function () { var o = works[focusIdx]; return o.ndc.x * o.ndc.x + o.ndc.y * o.ndc.y * (portrait ? .6 : 1.4); })();
    if (best !== focusIdx && bd < cd - .06) focusIdx = best;
    var fi = pinned >= 0 ? pinned : hover >= 0 ? hover : focusIdx;
    works.forEach(function (o, i) {
      var on = i === fi; o.foc += ((on ? 1 : 0) - o.foc) * .12;
      var visible = Math.abs(o.ndc.x) < 1.6 && Math.abs(o.ndc.y) < 1.6;
      o.g.position.set(o.bx, o.by + Math.sin(tm * .8 + i * 1.7) * .06, o.bz + .9 * o.foc);
      o.g.rotation.y = o.yaw * (1 - .75 * o.foc) + Math.sin(tm * .5 + i) * .012;
      var sc = 1 + .05 * o.foc; o.g.scale.set(sc, sc, 1);
      o.halo.material.opacity = .15 + .5 * o.foc;
      if (visible && inView && FORCE === null) { if (!o.v.src) { o.v.preload = 'auto'; o.v.src = o.src; } if (o.v.paused) o.v.play().catch(function () {}); } else if (!o.v.paused) o.v.pause();
      var ready = o.v.readyState >= 2 && o.v.currentTime > 0, want = ready ? o.vt : o.pt;
      if (o.vm.material.map !== want) { o.vm.material.map = want; o.vm.material.needsUpdate = true; }
      var cap = caps[i]; cap.style.opacity = on ? 1 : 0; cap.style.transform = 'translateY(' + (on ? 0 : 14) + 'px)'; cap.style.pointerEvents = on ? 'auto' : 'none';
      cap.setAttribute('aria-hidden', on ? 'false' : 'true'); dots[i].classList.toggle('on', on);
    });
    dust.forEach(function (m) { var u = m.userData; m.position.set(u.x + Math.sin(tm * .3 + u.ph) * .4, u.y + Math.sin(tm * .25 + u.ph * 2) * .3, u.z); m.material.opacity = .45 * (.4 + .6 * Math.abs(Math.sin(tm * .8 + u.ph))); });
    hint.style.opacity = 1 - cl(p / .04);
    renderer.render(scene, cam);
  }

  function loop(now) {
    raf = 0; if (!inView) return;
    target = FORCE !== null ? FORCE : progress(); cur = FORCE !== null ? target : cur + (target - cur) * .1; if (Math.abs(target - cur) < .0003) cur = target;
    mx += (tmx - mx) * .06; my += (tmy - my) * .06;
    render(cur, now); raf = requestAnimationFrame(loop);
  }
  new IntersectionObserver(function (es) {
    inView = es[0].isIntersecting;
    if (inView) { if (!raf) raf = requestAnimationFrame(loop); } else works.forEach(function (o) { o.v.pause(); });
  }, { rootMargin: '20% 0px' }).observe(sec);
  var ray = new T.Raycaster(), v2 = new T.Vector2();
  function pick(e) {
    var r = cv.getBoundingClientRect(); v2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(v2, cam); var hits = ray.intersectObjects(works.map(function (o) { return o.vm; }));
    return hits.length ? works.findIndex(function (o) { return o.vm === hits[0].object; }) : -1;
  }
  stage.addEventListener('pointermove', function (e) { tmx = (e.clientX / W - .5) * 2; tmy = -(e.clientY / H - .5) * 2; hover = e.pointerType === 'mouse' ? pick(e) : -1; cv.style.cursor = hover >= 0 ? 'pointer' : ''; });
  stage.addEventListener('pointerleave', function () { hover = -1; });
  cv.addEventListener('click', function (e) { var i = pick(e); if (i >= 0) { if (i === focusIdx || hover === i) works[i].pb.click(); else { pinned = i; focusIdx = i; setTimeout(function () { pinned = -1; }, 2500); } } });
  if (FORCE !== null) { document.documentElement.style.scrollBehavior = 'auto'; addEventListener('load', function () { sec.scrollIntoView(); }); }
  addEventListener('resize', resize); resize(); render(0, performance.now());
})();
