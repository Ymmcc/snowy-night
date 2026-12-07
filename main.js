(function () {
  'use strict';

  /* ========================================================================
     1. Configuration & Performance Presets
     ======================================================================== */

  var CONFIG = {
    opening: {
      delaySec: 2.5,
      fadeDurationSec: 1.5,
      titleRevealRatio: 0.72
    },
    messages: {
      star: '这颗星，只为你亮着。'
    },
    colors: {
      horizonRose: 0x4b2944,
      horizonViolet: 0x201d47,
      auroraTeal: 0x2da698,
      auroraViolet: 0x6c4899,
      pinkSnow: 0xffb7ce,
      dedicatedStar: 0xfff1c9,
      footprintShadow: 0x091428,
      footprintRim: 0x89acd4,
      footprintWarm: 0xffc670,
      windowDark: 0x131f33,
      fireplaceTint: 0xff9234,
      stringLightA: 0xffe49e,
      stringLightB: 0xffb962
    },
    snow: {
      pinkRatio: 0.05
    },
    smokeHeart: {
      minIntervalSec: 25,
      maxIntervalSec: 40,
      durationSec: 5.2
    },
    chime: {
      volume: 0.042
    }
  };

  var CABIN_POS = { x: 5.4, z: -10.5 };
  var HERO_CEDAR_POS = { x: CABIN_POS.x + 4.35, z: CABIN_POS.z - 0.55 };

  var TIER_PRESETS = {
    high: {
      snowCount: 2400,
      heartParticles: 250,
      trailSparkCount: 180,
      starCount: 820,
      treeCount: 104,
      mistCount: 12,
      smokeCount: 24,
      maxDpr: 2.0,
      terrainSegX: 96,
      terrainSegZ: 76,
      enableAurora: true,
      treeStringBulbs: 11,
      eaveFairyStep: 1,
      footprintPairs: 9
    },
    medium: {
      snowCount: 1400,
      heartParticles: 185,
      trailSparkCount: 120,
      starCount: 540,
      treeCount: 74,
      mistCount: 9,
      smokeCount: 18,
      maxDpr: 1.5,
      terrainSegX: 72,
      terrainSegZ: 58,
      enableAurora: true,
      treeStringBulbs: 8,
      eaveFairyStep: 1,
      footprintPairs: 8
    },
    low: {
      snowCount: 820,
      heartParticles: 130,
      trailSparkCount: 80,
      starCount: 360,
      treeCount: 52,
      mistCount: 6,
      smokeCount: 14,
      maxDpr: 1.0,
      terrainSegX: 52,
      terrainSegZ: 42,
      enableAurora: false,
      treeStringBulbs: 5,
      eaveFairyStep: 2,
      footprintPairs: 6
    }
  };

  function detectPerformanceTier() {
    var ua = navigator.userAgent || '';
    var isMobile = /Android|iPhone|iPad|iPod|Mobile|MicroMessenger/i.test(ua) ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    var cores = navigator.hardwareConcurrency || 4;
    var memory = navigator.deviceMemory || 4;
    var smallScreen = Math.min(window.innerWidth, window.innerHeight) < 520;

    if (isMobile) {
      if (cores <= 4 || memory <= 3 || (smallScreen && cores <= 6)) {
        return 'low';
      }
      return 'medium';
    }
    if (cores <= 2 || memory <= 2) {
      return 'low';
    }
    if (cores <= 4 || memory <= 4) {
      return 'medium';
    }
    return 'high';
  }

  /* ========================================================================
     2. Quiet Interaction Hint, Dedicated Star Message & BGM + Crystal Chime
     ======================================================================== */

  function initInteractionUI(prefersReducedMotion) {
    var hintEl = document.getElementById('interaction-hint');
    var starMsgEl = document.getElementById('star-message');
    var interactionCount = 0;
    var starMsgTimer = 0;

    var hintDelayMs = prefersReducedMotion
      ? 1600
      : Math.round((CONFIG.opening.delaySec + CONFIG.opening.fadeDurationSec + 1.4) * 1000);

    window.setTimeout(function () {
      if (interactionCount === 0 && hintEl) {
        hintEl.classList.add('is-visible');
      }
    }, hintDelayMs);

    return {
      revealTitle: function () {
        document.documentElement.classList.remove('opening-pending');
      },
      recordInteraction: function () {
        if (!hintEl) return;
        interactionCount++;
        if (interactionCount === 1) {
          hintEl.classList.remove('is-visible');
          hintEl.classList.add('is-soft');
        } else if (interactionCount >= 3) {
          hintEl.classList.remove('is-visible', 'is-soft');
          hintEl.classList.add('is-dismissed');
        }
      },
      showStarMessage: function (screenX, screenY) {
        if (!starMsgEl) return;
        starMsgEl.textContent = CONFIG.messages.star;
        var vw = window.innerWidth;
        var vh = window.innerHeight;
        var clampedX = Math.max(92, Math.min(vw - 92, screenX));
        var clampedY = Math.max(66, Math.min(vh * 0.24, screenY + 22));
        starMsgEl.style.left = clampedX + 'px';
        starMsgEl.style.top = clampedY + 'px';
        starMsgEl.classList.add('is-visible');

        if (starMsgTimer) window.clearTimeout(starMsgTimer);
        starMsgTimer = window.setTimeout(function () {
          starMsgEl.classList.remove('is-visible');
          starMsgTimer = 0;
        }, 3600);
      }
    };
  }

  var bgmController = null;

  function initBgmPlayer() {
    if (bgmController) return bgmController;

    var bgm = document.getElementById('bgm-audio');
    var musicBtn = document.getElementById('music-btn');
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    var chimeCtx = null;
    var chimeIndex = 0;
    var CHIME_NOTES = [1046.5, 1174.66, 1318.51, 1567.98];

    var TARGET_VOLUME = 0.5;
    var FADE_IN_MS = 2000;
    var FADE_OUT_MS = 200;

    var isPlaying = false;
    var isStarting = false;
    var userPaused = false;
    var hasStartedOnce = false;
    var fadeTimerId = 0;

    if (bgm) {
      bgm.loop = true;
      try {
        bgm.volume = 0;
      } catch (e) {
        // Ignore read-only volume on iOS Safari
      }
    }

    function syncButtonState() {
      if (!musicBtn) return;
      musicBtn.classList.toggle('is-playing', isPlaying);
      musicBtn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
      musicBtn.setAttribute('aria-label', isPlaying ? '暂停背景音乐' : '播放背景音乐');
    }

    function cancelFade() {
      if (fadeTimerId) {
        window.clearInterval(fadeTimerId);
        fadeTimerId = 0;
      }
    }

    function fadeVolumeTo(targetVol, durationMs, onDone) {
      if (!bgm) {
        if (onDone) onDone();
        return;
      }
      cancelFade();
      var startVol = 0;
      try {
        startVol = bgm.volume;
      } catch (e) {
        if (onDone) onDone();
        return;
      }
      var startTime = performance.now();

      fadeTimerId = window.setInterval(function () {
        var progress = Math.min(1, (performance.now() - startTime) / Math.max(1, durationMs));
        var eased = 1 - Math.pow(1 - progress, 2.2);
        try {
          bgm.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * eased));
        } catch (e) {
          cancelFade();
          if (onDone) onDone();
          return;
        }
        if (progress >= 1) {
          cancelFade();
          if (onDone) onDone();
        }
      }, 45);
    }

    function removeUnlockListeners() {
      window.removeEventListener('pointerdown', handleFirstGesture, true);
      window.removeEventListener('touchstart', handleFirstGesture, true);
      window.removeEventListener('click', handleFirstGesture, true);
      window.removeEventListener('keydown', handleFirstGesture, true);
    }

    function startPlayback(useFullFade) {
      if (!bgm || userPaused || isPlaying || isStarting) return;
      isStarting = true;
      cancelFade();
      try {
        if (!hasStartedOnce || bgm.paused) {
          bgm.volume = 0;
        }
      } catch (e) {
        // Ignore read-only volume
      }

      var playPromise;
      try {
        playPromise = bgm.play();
      } catch (e) {
        isStarting = false;
        return;
      }

      var onPlaySuccess = function () {
        isStarting = false;
        if (userPaused) {
          bgm.pause();
          return;
        }
        isPlaying = true;
        hasStartedOnce = true;
        removeUnlockListeners();
        syncButtonState();
        fadeVolumeTo(TARGET_VOLUME, useFullFade ? FADE_IN_MS : 800);
      };

      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(onPlaySuccess).catch(function () {
          isStarting = false;
          isPlaying = false;
          syncButtonState();
        });
      } else {
        onPlaySuccess();
      }
    }

    function pausePlayback() {
      userPaused = true;
      isStarting = false;
      isPlaying = false;
      removeUnlockListeners();
      syncButtonState();
      if (bgm) {
        fadeVolumeTo(0, FADE_OUT_MS, function () {
          bgm.pause();
        });
      }
    }

    function handleFirstGesture(e) {
      if (userPaused || isPlaying || isStarting) {
        if (isPlaying || userPaused) removeUnlockListeners();
        return;
      }
      if (e && e.target && e.target.closest && e.target.closest('#music-btn')) {
        return;
      }
      startPlayback(true);
    }

    // Soft Web Audio crystal wind-chime played when a snowflake heart forms (strictly muted when music is paused/muted)
    function playHeartChime() {
      if (userPaused || !isPlaying || !AudioCtx) return;
      try {
        if (!chimeCtx) {
          chimeCtx = new AudioCtx();
        }
        if (chimeCtx.state === 'suspended') {
          chimeCtx.resume();
        }
        var now = chimeCtx.currentTime;
        var baseFreq = CHIME_NOTES[chimeIndex % CHIME_NOTES.length];
        chimeIndex++;

        var oscMain = chimeCtx.createOscillator();
        var oscSpark = chimeCtx.createOscillator();
        var gainMain = chimeCtx.createGain();
        var gainSpark = chimeCtx.createGain();

        oscMain.type = 'sine';
        oscMain.frequency.setValueAtTime(baseFreq, now);
        oscSpark.type = 'sine';
        oscSpark.frequency.setValueAtTime(baseFreq * 2.0, now);

        var peak = CONFIG.chime.volume;
        gainMain.gain.setValueAtTime(0.0001, now);
        gainMain.gain.linearRampToValueAtTime(peak, now + 0.015);
        gainMain.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);

        gainSpark.gain.setValueAtTime(0.0001, now);
        gainSpark.gain.linearRampToValueAtTime(peak * 0.28, now + 0.01);
        gainSpark.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

        oscMain.connect(gainMain);
        oscSpark.connect(gainSpark);
        gainMain.connect(chimeCtx.destination);
        gainSpark.connect(chimeCtx.destination);

        oscMain.start(now);
        oscSpark.start(now);
        oscMain.stop(now + 1.9);
        oscSpark.stop(now + 0.78);
      } catch (e) {
        // Ignore Web Audio errors silently
      }
    }

    window.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('click', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });

    document.addEventListener('WeixinJSBridgeReady', function () {
      if (!userPaused && !isPlaying) {
        startPlayback(true);
      }
    }, false);

    if (musicBtn) {
      musicBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (isPlaying) {
          pausePlayback();
        } else {
          userPaused = false;
          startPlayback(!hasStartedOnce);
        }
      });
    }

    if (bgm) {
      bgm.addEventListener('pause', function () {
        if (!fadeTimerId && isPlaying) {
          isPlaying = false;
          syncButtonState();
        }
      });

      bgm.addEventListener('play', function () {
        if (!isPlaying && !userPaused) {
          isPlaying = true;
          syncButtonState();
        }
      });
    }

    syncButtonState();
    startPlayback(true);

    bgmController = {
      isPlaying: function () {
        return isPlaying && !userPaused;
      },
      playHeartChime: playHeartChime
    };
    return bgmController;
  }

  /* ========================================================================
     3. Deterministic Noise & Low Rolling Snowfield Terrain Math
     ======================================================================== */

  function seededRandom(seed) {
    var s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function smoothstep(edge0, edge1, x) {
    var t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function getGroundHeight(x, z) {
    var gentleWaves =
      Math.sin(x * 0.08 + 0.5) * 0.58 +
      Math.cos(z * 0.085 - 0.4) * 0.42 +
      Math.sin(x * 0.18 - z * 0.15) * 0.24;

    var outerSideBank = smoothstep(14, 38, Math.abs(x - 1.0)) * 1.85;
    var horizonSlope = smoothstep(-8, -46, z) * -0.55;

    var h = -2.45 + gentleWaves + outerSideBank + horizonSlope;

    var pathCenterX = CABIN_POS.x - 1.1 - Math.max(0, z - CABIN_POS.z) * 0.2;
    if (z > CABIN_POS.z + 1.0 && z < 16) {
      var pDist = Math.abs(x - pathCenterX);
      h -= (1 - smoothstep(0.55, 2.5, pDist)) * 0.18;
    }

    var dx = x - CABIN_POS.x;
    var dz = z - CABIN_POS.z;
    var distCabin = Math.sqrt(dx * dx + dz * dz);
    var padBlend = 1 - smoothstep(2.4, 7.0, distCabin);
    var cabinKnollY = -2.18;
    h = h * (1 - padBlend) + cabinKnollY * padBlend;

    return h;
  }

  /* ========================================================================
     4. Procedural Canvas Textures
     ======================================================================== */

  function createRadialGlowTexture(stops, size) {
    var dim = size || 256;
    var canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    var ctx = canvas.getContext('2d');
    var half = dim * 0.5;
    var grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    for (var i = 0; i < stops.length; i++) {
      grad.addColorStop(stops[i][0], stops[i][1]);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, dim, dim);

    var tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createSoftRingTexture(size) {
    var dim = size || 256;
    var canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    var ctx = canvas.getContext('2d');
    var half = dim * 0.5;
    var grad = ctx.createRadialGradient(half, half, half * 0.52, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 240, 236, 0.0)');
    grad.addColorStop(0.45, 'rgba(255, 224, 214, 0.22)');
    grad.addColorStop(0.72, 'rgba(255, 242, 228, 0.72)');
    grad.addColorStop(0.86, 'rgba(220, 232, 255, 0.28)');
    grad.addColorStop(1.0, 'rgba(200, 220, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, dim, dim);

    var tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createMoonTexture() {
    var size = 512;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    var cx = size * 0.5;
    var cy = size * 0.5;
    var r = size * 0.5;

    var baseGrad = ctx.createRadialGradient(cx * 0.9, cy * 0.88, r * 0.08, cx, cy, r);
    baseGrad.addColorStop(0, '#fffdf5');
    baseGrad.addColorStop(0.54, '#f3efe2');
    baseGrad.addColorStop(0.84, '#dce2ec');
    baseGrad.addColorStop(1.0, '#becbdf');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, size, size);

    var rand = seededRandom(202612);
    var maria = [
      { x: 0.36, y: 0.35, rx: 0.19, ry: 0.15, a: 0.14 },
      { x: 0.57, y: 0.38, rx: 0.14, ry: 0.12, a: 0.12 },
      { x: 0.44, y: 0.54, rx: 0.16, ry: 0.13, a: 0.11 },
      { x: 0.65, y: 0.56, rx: 0.13, ry: 0.16, a: 0.11 },
      { x: 0.33, y: 0.59, rx: 0.11, ry: 0.10, a: 0.09 },
      { x: 0.50, y: 0.25, rx: 0.12, ry: 0.08, a: 0.09 }
    ];

    maria.forEach(function (m) {
      var mx = m.x * size;
      var my = m.y * size;
      var mr = Math.max(m.rx, m.ry) * size;
      var mg = ctx.createRadialGradient(mx, my, mr * 0.12, mx, my, mr);
      mg.addColorStop(0, 'rgba(124, 142, 168, ' + m.a + ')');
      mg.addColorStop(0.65, 'rgba(138, 154, 178, ' + (m.a * 0.45) + ')');
      mg.addColorStop(1, 'rgba(138, 154, 178, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(mx, my, m.rx * size, m.ry * size, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    });

    for (var i = 0; i < 40; i++) {
      var x = (0.14 + rand() * 0.72) * size;
      var y = (0.14 + rand() * 0.72) * size;
      var cr = (0.01 + rand() * 0.045) * size;
      var alpha = 0.025 + rand() * 0.05;
      var cg = ctx.createRadialGradient(x, y, cr * 0.1, x, y, cr);
      cg.addColorStop(0, 'rgba(122, 138, 162, ' + alpha + ')');
      cg.addColorStop(0.8, 'rgba(148, 162, 182, ' + (alpha * 0.35) + ')');
      cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(x, y, cr, 0, Math.PI * 2);
      ctx.fill();
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createLogWallTexture() {
    var w = 256;
    var h = 256;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#1e130e';
    ctx.fillRect(0, 0, w, h);

    var logCount = 10;
    var logH = h / logCount;
    var rand = seededRandom(8842);

    for (var i = 0; i < logCount; i++) {
      var y0 = i * logH;
      var g = ctx.createLinearGradient(0, y0, 0, y0 + logH);
      g.addColorStop(0, '#120b08');
      g.addColorStop(0.24, '#362218');
      g.addColorStop(0.55, '#291a13');
      g.addColorStop(0.88, '#170e0a');
      g.addColorStop(1, '#0e0806');
      ctx.fillStyle = g;
      ctx.fillRect(0, y0, w, logH);

      ctx.strokeStyle = 'rgba(14, 8, 5, 0.35)';
      ctx.lineWidth = 1;
      for (var k = 0; k < 4; k++) {
        var gy = y0 + (0.2 + rand() * 0.6) * logH;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(w * 0.33, gy + (rand() - 0.5) * 3, w * 0.66, gy + (rand() - 0.5) * 3, w, gy);
        ctx.stroke();
      }
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createWarmWindowTexture(panesX, panesY) {
    var w = 256;
    var h = 256;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');

    var grad = ctx.createRadialGradient(w * 0.5, h * 0.54, w * 0.06, w * 0.5, h * 0.5, w * 0.72);
    grad.addColorStop(0.0, '#fff6d8');
    grad.addColorStop(0.32, '#ffdc86');
    grad.addColorStop(0.66, '#f6a13e');
    grad.addColorStop(1.0, '#c25e18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(98, 38, 10, 0.3)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.28, 0);
    ctx.quadraticCurveTo(w * 0.15, h * 0.42, 0, h * 0.62);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w, 0);
    ctx.lineTo(w * 0.72, 0);
    ctx.quadraticCurveTo(w * 0.85, h * 0.42, w, h * 0.62);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 246, 224, 0.22)';
    ctx.fillRect(0, h - 20, w, 20);

    ctx.strokeStyle = '#20130d';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, w - 18, h - 18);

    ctx.fillStyle = '#20130d';
    var barThickness = 11;
    for (var ix = 1; ix < panesX; ix++) {
      var bx = (w / panesX) * ix - barThickness * 0.5;
      ctx.fillRect(bx, 0, barThickness, h);
    }
    for (var iy = 1; iy < panesY; iy++) {
      var by = (h / panesY) * iy - barThickness * 0.5;
      ctx.fillRect(0, by, w, barThickness);
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createMistTexture() {
    var size = 256;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    var rand = seededRandom(4099);

    ctx.clearRect(0, 0, size, size);
    for (var i = 0; i < 9; i++) {
      var px = size * (0.28 + rand() * 0.44);
      var py = size * (0.34 + rand() * 0.32);
      var pr = size * (0.18 + rand() * 0.22);
      var g = ctx.createRadialGradient(px, py, 0, px, py, pr);
      g.addColorStop(0, 'rgba(156, 188, 226, 0.20)');
      g.addColorStop(0.55, 'rgba(116, 152, 200, 0.08)');
      g.addColorStop(1, 'rgba(90, 128, 178, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createStarFlareTexture() {
    var size = 256;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    var c = size * 0.5;
    ctx.clearRect(0, 0, size, size);

    var halo = ctx.createRadialGradient(c, c, 0, c, c, c);
    halo.addColorStop(0.0, 'rgba(255, 253, 240, 1.0)');
    halo.addColorStop(0.14, 'rgba(255, 240, 198, 0.72)');
    halo.addColorStop(0.36, 'rgba(220, 232, 255, 0.20)');
    halo.addColorStop(0.7, 'rgba(160, 194, 240, 0.04)');
    halo.addColorStop(1.0, 'rgba(120, 160, 220, 0.0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);

    function drawRay(angle, length, width) {
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate(angle);
      var rg = ctx.createLinearGradient(-length, 0, length, 0);
      rg.addColorStop(0.0, 'rgba(255, 246, 220, 0)');
      rg.addColorStop(0.38, 'rgba(255, 246, 220, 0.28)');
      rg.addColorStop(0.5, 'rgba(255, 253, 242, 0.92)');
      rg.addColorStop(0.62, 'rgba(255, 246, 220, 0.28)');
      rg.addColorStop(1.0, 'rgba(255, 246, 220, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(0, 0, length, width, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawRay(0, c * 0.86, 2.6);
    drawRay(Math.PI * 0.5, c * 0.86, 2.6);
    drawRay(Math.PI * 0.25, c * 0.42, 1.6);
    drawRay(-Math.PI * 0.25, c * 0.42, 1.6);

    var tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function createFootprintTexture() {
    var size = 128;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    // Green channel = soft raised moonlit snow rim; Red channel = recessed boot depression shadow
    ctx.fillStyle = 'rgba(0, 255, 0, 0.58)';
    ctx.beginPath();
    ctx.ellipse(size * 0.46, size * 0.37, size * 0.22, size * 0.27, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(size * 0.48, size * 0.72, size * 0.16, size * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();

    var soleGrad = ctx.createRadialGradient(size * 0.52, size * 0.42, 2, size * 0.52, size * 0.42, size * 0.26);
    soleGrad.addColorStop(0, 'rgba(255, 0, 0, 0.95)');
    soleGrad.addColorStop(0.72, 'rgba(255, 0, 0, 0.65)');
    soleGrad.addColorStop(1, 'rgba(255, 0, 0, 0)');
    ctx.fillStyle = soleGrad;
    ctx.beginPath();
    ctx.ellipse(size * 0.52, size * 0.40, size * 0.19, size * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    var heelGrad = ctx.createRadialGradient(size * 0.52, size * 0.74, 2, size * 0.52, size * 0.74, size * 0.18);
    heelGrad.addColorStop(0, 'rgba(255, 0, 0, 0.9)');
    heelGrad.addColorStop(0.75, 'rgba(255, 0, 0, 0.58)');
    heelGrad.addColorStop(1, 'rgba(255, 0, 0, 0)');
    ctx.fillStyle = heelGrad;
    ctx.beginPath();
    ctx.ellipse(size * 0.52, size * 0.74, size * 0.14, size * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();

    var tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  /* ========================================================================
     5. Geometry Merge Helper (Single-Draw-Call Instanced Cedar Silhouettes)
     ======================================================================== */

  function mergeColoredGeometries(geometries) {
    var totalVerts = 0;
    var nonIndexedList = [];

    for (var i = 0; i < geometries.length; i++) {
      var g = geometries[i].index ? geometries[i].toNonIndexed() : geometries[i];
      nonIndexedList.push(g);
      totalVerts += g.attributes.position.count;
    }

    var positions = new Float32Array(totalVerts * 3);
    var normals = new Float32Array(totalVerts * 3);
    var colors = new Float32Array(totalVerts * 3);

    var offset = 0;
    for (var j = 0; j < nonIndexedList.length; j++) {
      var geo = nonIndexedList[j];
      var count = geo.attributes.position.count;
      positions.set(geo.attributes.position.array, offset * 3);
      normals.set(geo.attributes.normal.array, offset * 3);
      colors.set(geo.attributes.color.array, offset * 3);
      offset += count;
    }

    var merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return merged;
  }

  /* ========================================================================
     6. Main Scene Initialization
     ======================================================================== */

  var hasInitialized = false;

  function initSnowyNight() {
    if (hasInitialized || typeof window.THREE === 'undefined') return;
    hasInitialized = true;

    var prefersReducedMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var ui = initInteractionUI(prefersReducedMotion);
    var bgmCtrl = initBgmPlayer();
    var canvas = document.getElementById('snowy-canvas');
    var stage = document.getElementById('scene-stage');

    // Opening sequence state: dark snowy night for 2.5s, then 1.5s warm cabin bloom, then title reveal
    var cabinLightReveal = prefersReducedMotion ? 1.0 : 0.0;
    var titleRevealed = prefersReducedMotion;
    if (prefersReducedMotion) {
      ui.revealTitle();
    }

    var tierName = detectPerformanceTier();
    var preset = TIER_PRESETS[tierName];

    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: tierName !== 'low',
        alpha: false,
        powerPreference: 'high-performance'
      });
    } catch (err) {
      var fallback = document.createElement('div');
      fallback.className = 'fallback-notice';
      fallback.textContent = '当前浏览器暂不支持 WebGL，无法渲染三维下雪夜景。';
      document.body.appendChild(fallback);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxDpr));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040a18);
    scene.fog = new THREE.FogExp2(0x0a1832, 0.0115);

    var camera = new THREE.PerspectiveCamera(
      44,
      window.innerWidth / window.innerHeight,
      0.5,
      440
    );

    var cameraBasePos = new THREE.Vector3(0.0, 3.6, 25.0);
    var cameraBaseLook = new THREE.Vector3(0.0, 5.2, -20.0);
    var moonBasePos = new THREE.Vector3(-44.0, 39.5, -96.0);
    var dedicatedStarBasePos = new THREE.Vector3(44.0, 38.5, -94.0);

    // Shared glow & ripple textures
    var softMoonHaloTex = createRadialGlowTexture([
      [0.0, 'rgba(255, 251, 240, 1.0)'],
      [0.16, 'rgba(222, 236, 255, 0.58)'],
      [0.42, 'rgba(128, 170, 224, 0.18)'],
      [0.72, 'rgba(62, 108, 174, 0.04)'],
      [1.0, 'rgba(32, 62, 114, 0.0)']
    ], 256);

    var warmAmberGlowTex = createRadialGlowTexture([
      [0.0, 'rgba(255, 244, 206, 1.0)'],
      [0.2, 'rgba(255, 202, 118, 0.72)'],
      [0.48, 'rgba(244, 144, 52, 0.24)'],
      [0.76, 'rgba(192, 92, 24, 0.05)'],
      [1.0, 'rgba(140, 54, 10, 0.0)']
    ], 256);

    var heartAuraTex = createRadialGlowTexture([
      [0.0, 'rgba(255, 236, 226, 0.96)'],
      [0.24, 'rgba(255, 176, 196, 0.52)'],
      [0.56, 'rgba(240, 142, 170, 0.15)'],
      [1.0, 'rgba(210, 108, 142, 0.0)']
    ], 256);

    var softRingTex = createSoftRingTexture(256);
    var mistTex = createMistTexture();
    var starFlareTex = createStarFlareTexture();
    var footprintTex = createFootprintTexture();

    /* --------------------------------------------------------------------
       A. Deep Midnight Sky Dome + Rose-Violet Horizon & Subtle Flowing Aurora
       -------------------------------------------------------------------- */
    var skyUniforms = {
      uTime: { value: 0 },
      uMoonDir: { value: moonBasePos.clone().normalize() },
      uHorizonRose: { value: new THREE.Color(CONFIG.colors.horizonRose) },
      uHorizonViolet: { value: new THREE.Color(CONFIG.colors.horizonViolet) },
      uAuroraTeal: { value: new THREE.Color(CONFIG.colors.auroraTeal) },
      uAuroraViolet: { value: new THREE.Color(CONFIG.colors.auroraViolet) },
      uAuroraStrength: { value: preset.enableAurora ? 1.0 : 0.0 }
    };

    var skyGeo = new THREE.SphereGeometry(230, 32, 24);
    var skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyUniforms,
      vertexShader: [
        'varying vec3 vWorldDir;',
        'void main() {',
        '  vWorldDir = normalize(position);',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform vec3 uMoonDir;',
        'uniform vec3 uHorizonRose;',
        'uniform vec3 uHorizonViolet;',
        'uniform vec3 uAuroraTeal;',
        'uniform vec3 uAuroraViolet;',
        'uniform float uAuroraStrength;',
        'varying vec3 vWorldDir;',
        '',
        'float hash(vec2 p) {',
        '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);',
        '}',
        '',
        'float noise(vec2 p) {',
        '  vec2 i = floor(p);',
        '  vec2 f = fract(p);',
        '  vec2 u = f * f * (3.0 - 2.0 * f);',
        '  return mix(',
        '    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),',
        '    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),',
        '    u.y',
        '  );',
        '}',
        '',
        'float fbm(vec2 p) {',
        '  float v = 0.0;',
        '  float a = 0.5;',
        '  for (int i = 0; i < 4; i++) {',
        '    v += a * noise(p);',
        '    p = p * 2.04 + vec2(13.2, 7.8);',
        '    a *= 0.5;',
        '  }',
        '  return v;',
        '}',
        '',
        'void main() {',
        '  vec3 dir = normalize(vWorldDir);',
        '  float h = clamp(dir.y, 0.0, 1.0);',
        '',
        '  vec3 horizonCol = vec3(0.055, 0.118, 0.232);',
        '  vec3 midSkyCol  = vec3(0.020, 0.052, 0.132);',
        '  vec3 zenithCol  = vec3(0.008, 0.020, 0.062);',
        '  vec3 col = mix(horizonCol, midSkyCol, smoothstep(0.0, 0.30, h));',
        '  col = mix(col, zenithCol, smoothstep(0.24, 0.85, h));',
        '',
        '  // Very delicate rose-pink to soft twilight-violet whisper along the horizon',
        '  float roseBand = smoothstep(0.14, 0.0, h) * smoothstep(-0.02, 0.03, dir.y);',
        '  float violetBand = smoothstep(0.01, 0.11, h) * smoothstep(0.29, 0.11, h);',
        '  col = mix(col, uHorizonRose, roseBand * 0.20);',
        '  col = mix(col, uHorizonViolet, violetBand * 0.19);',
        '',
        '  float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);',
        '  float wideScatter = pow(moonDot, 3.6) * 0.16;',
        '  float tightScatter = pow(moonDot, 14.0) * 0.24;',
        '  col += vec3(0.32, 0.48, 0.74) * wideScatter;',
        '  col += vec3(0.68, 0.78, 0.94) * tightScatter;',
        '',
        '  if (dir.y > 0.02) {',
        '    // Subtle diagonal winter Milky Way stardust band across the starry sky',
        '    float bandCoord = dir.x * 0.58 - dir.y * 0.82 + 0.24;',
        '    float bandMask = exp(-bandCoord * bandCoord * 11.5) * smoothstep(0.06, 0.34, dir.y) * smoothstep(0.95, 0.45, dir.y);',
        '    float dust = fbm(vec2(dir.x * 4.5 + dir.z * 2.2, dir.y * 4.2 + uTime * 0.004));',
        '    vec3 milkyCol = mix(vec3(0.18, 0.28, 0.48), vec3(0.42, 0.46, 0.62), dust);',
        '    col += milkyCol * bandMask * smoothstep(0.32, 0.78, dust) * 0.24;',
        '',
        '    // One to two ultra-weak flowing teal-to-violet aurora ribbons (never obscures stars)',
        '    if (uAuroraStrength > 0.01 && dir.y > 0.08 && dir.z < 0.2) {',
        '      float ax = dir.x * 2.4;',
        '      float wave1 = sin(ax * 1.45 + uTime * 0.09) * 0.055 + sin(ax * 3.1 - uTime * 0.05) * 0.025;',
        '      float r1 = exp(-pow((dir.y - (0.30 + wave1)) * 12.5, 2.0));',
        '      float wave2 = cos(ax * 1.15 - uTime * 0.075 + 1.4) * 0.065;',
        '      float r2 = exp(-pow((dir.y - (0.42 + wave2)) * 11.0, 2.0)) * 0.75;',
        '      float curtain = smoothstep(0.28, 0.82, noise(vec2(ax * 3.4 + uTime * 0.045, dir.y * 2.6)));',
        '      float moonQuiet = 1.0 - pow(moonDot, 4.0) * 0.65;',
        '      float auroraMask = (r1 + r2) * curtain * smoothstep(0.08, 0.22, dir.y) * smoothstep(0.72, 0.36, dir.y) * moonQuiet;',
        '      vec3 auroraCol = mix(uAuroraTeal, uAuroraViolet, smoothstep(0.22, 0.48, dir.y));',
        '      col += auroraCol * auroraMask * 0.13 * uAuroraStrength;',
        '    }',
        '',
        '    vec2 uv = dir.xz / (dir.y + 0.35) * 1.15;',
        '    uv.x += uTime * 0.007;',
        '    uv.y -= uTime * 0.0025;',
        '    float cloud = fbm(uv);',
        '    float veil = smoothstep(0.48, 0.80, cloud) * smoothstep(0.03, 0.22, dir.y) * (1.0 - smoothstep(0.55, 0.92, dir.y));',
        '    vec3 cloudCol = mix(vec3(0.09, 0.17, 0.30), vec3(0.48, 0.62, 0.82), pow(moonDot, 3.0));',
        '    col = mix(col, cloudCol, veil * 0.20);',
        '  }',
        '',
        '  float below = smoothstep(-0.04, 0.04, dir.y);',
        '  col = mix(vec3(0.039, 0.094, 0.196), col, below);',
        '',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    /* --------------------------------------------------------------------
       B. Delicate Twinkling Starfield (with Soft Warm/Ice Star Tints)
       -------------------------------------------------------------------- */
    var starRand = seededRandom(5102);
    var starPositions = new Float32Array(preset.starCount * 3);
    var starSizes = new Float32Array(preset.starCount);
    var starPhases = new Float32Array(preset.starCount);
    var starTints = new Float32Array(preset.starCount);

    for (var si = 0; si < preset.starCount; si++) {
      var theta = starRand() * Math.PI * 2;
      var phi = Math.acos(0.07 + starRand() * 0.93);
      var sr = 195;
      starPositions[si * 3] = sr * Math.sin(phi) * Math.cos(theta);
      starPositions[si * 3 + 1] = sr * Math.cos(phi);
      starPositions[si * 3 + 2] = sr * Math.sin(phi) * Math.sin(theta);
      starSizes[si] = 0.78 + Math.pow(starRand(), 2.25) * 2.25;
      starPhases[si] = starRand() * Math.PI * 2;
      starTints[si] = starRand();
    }

    var starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
    starGeo.setAttribute('aTint', new THREE.BufferAttribute(starTints, 1));

    var starUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uMoonDir: { value: moonBasePos.clone().normalize() }
    };

    var starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: starUniforms,
      vertexShader: [
        'attribute float aSize;',
        'attribute float aPhase;',
        'attribute float aTint;',
        'uniform float uTime;',
        'uniform float uPixelRatio;',
        'uniform vec3 uMoonDir;',
        'varying float vAlpha;',
        'varying float vTint;',
        'void main() {',
        '  vTint = aTint;',
        '  vec3 dir = normalize(position);',
        '  float horizonFade = smoothstep(0.05, 0.30, dir.y);',
        '  float moonProximity = smoothstep(0.996, 0.94, dot(dir, normalize(uMoonDir)));',
        '  float twinkle = 0.60 + 0.40 * sin(uTime * (0.85 + fract(aPhase) * 1.45) + aPhase);',
        '  vAlpha = horizonFade * moonProximity * twinkle * 0.86;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '  gl_PointSize = aSize * uPixelRatio * 1.72;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'varying float vAlpha;',
        'varying float vTint;',
        'void main() {',
        '  float d = length(gl_PointCoord - vec2(0.5));',
        '  float glow = smoothstep(0.5, 0.04, d);',
        '  glow = pow(glow, 1.7);',
        '  vec3 iceStar = vec3(0.80, 0.90, 1.0);',
        '  vec3 warmStar = vec3(1.0, 0.93, 0.80);',
        '  vec3 col = mix(iceStar, warmStar, smoothstep(0.55, 0.95, vTint));',
        '  gl_FragColor = vec4(col, glow * vAlpha);',
        '}'
      ].join('\n')
    });
    scene.add(new THREE.Points(starGeo, starMat));

    /* --------------------------------------------------------------------
       C. Full Moon + Interactive Halo & Shooting Stars
       -------------------------------------------------------------------- */
    var moonGroup = new THREE.Group();
    moonGroup.position.copy(moonBasePos);
    scene.add(moonGroup);

    var moonTex = createMoonTexture();
    var moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(4.3, 36, 36),
      new THREE.MeshBasicMaterial({
        map: moonTex,
        color: 0xfefaf0,
        fog: false
      })
    );
    moonMesh.rotation.y = -0.35;
    moonGroup.add(moonMesh);

    // Invisible generous hit-sphere for easy clicking/tapping on the moon
    var moonHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(9.2, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    moonGroup.add(moonHitMesh);

    var moonCorona = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softMoonHaloTex,
        color: 0xfff5e0,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
      })
    );
    moonCorona.scale.set(17.5, 17.5, 1);
    moonGroup.add(moonCorona);

    var moonMidHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softMoonHaloTex,
        color: 0xb2d1f4,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
      })
    );
    moonMidHalo.scale.set(42, 42, 1);
    moonGroup.add(moonMidHalo);

    var moonWideHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softMoonHaloTex,
        color: 0x709bd4,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
      })
    );
    moonWideHalo.scale.set(84, 84, 1);
    moonGroup.add(moonWideHalo);

    var moonPulseRing = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softRingTex,
        color: 0xd8ebff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
      })
    );
    moonPulseRing.scale.set(14, 14, 1);
    moonGroup.add(moonPulseRing);

    var moonHoverBoost = 0;
    var moonPulseAge = 99;

    // Pre-allocated Shooting Star Pool (summoned by clicking moon + rare ambient glide)
    var SHOOTING_STAR_POOL_SIZE = 3;
    var shootingStars = [];

    for (var ms = 0; ms < SHOOTING_STAR_POOL_SIZE; ms++) {
      var tailVerts = new Float32Array(2 * 3);
      var tailColors = new Float32Array([
        1.0, 0.97, 0.90,
        0.55, 0.78, 1.0
      ]);
      var tailGeo = new THREE.BufferGeometry();
      tailGeo.setAttribute('position', new THREE.BufferAttribute(tailVerts, 3));
      tailGeo.setAttribute('color', new THREE.BufferAttribute(tailColors, 3));
      var tailMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
      });
      var tailLine = new THREE.Line(tailGeo, tailMat);
      tailLine.frustumCulled = false;
      tailLine.visible = false;
      scene.add(tailLine);

      var headSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: softMoonHaloTex,
          color: 0xfff8e6,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false
        })
      );
      headSprite.scale.set(3.2, 3.2, 1);
      headSprite.visible = false;
      scene.add(headSprite);

      shootingStars.push({
        active: false,
        age: 0,
        duration: 1.5,
        start: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        tailLen: 14,
        line: tailLine,
        head: headSprite
      });
    }

    var nextAmbientMeteorTime = 16.0;

    function launchShootingStar(fromMoon) {
      var slot = null;
      for (var i = 0; i < shootingStars.length; i++) {
        if (!shootingStars[i].active) {
          slot = shootingStars[i];
          break;
        }
      }
      if (!slot) slot = shootingStars[0];

      var aspect = window.innerWidth / Math.max(1, window.innerHeight);
      slot.active = true;
      slot.age = 0;
      slot.duration = 1.35 + Math.random() * 0.45;
      slot.tailLen = 13 + Math.random() * 7;

      if (fromMoon) {
        // Arc gracefully away from near the moon across the starry upper sky
        var startX = moonGroup.position.x + 8 + Math.random() * 14;
        var startY = moonGroup.position.y + 4 + Math.random() * 11;
        slot.start.set(startX, startY, -90);
        var vx = aspect < 0.8 ? 24 + Math.random() * 10 : 44 + Math.random() * 16;
        var vy = -(11 + Math.random() * 7);
        slot.vel.set(vx, vy, 0);
      } else {
        var dirSign = Math.random() > 0.5 ? 1 : -1;
        slot.start.set(-dirSign * (18 + Math.random() * 24), 38 + Math.random() * 16, -92);
        slot.vel.set(dirSign * (36 + Math.random() * 16), -(10 + Math.random() * 7), 0);
      }

      slot.line.visible = true;
      slot.head.visible = true;
    }

    function updateShootingStars(dt) {
      for (var i = 0; i < shootingStars.length; i++) {
        var s = shootingStars[i];
        if (!s.active) continue;
        s.age += dt;
        var p = s.age / s.duration;
        if (p >= 1.0) {
          s.active = false;
          s.line.visible = false;
          s.head.visible = false;
          continue;
        }

        // Smooth curved parabolic glide
        var t = p;
        var hx = s.start.x + s.vel.x * t;
        var hy = s.start.y + s.vel.y * t - t * t * 3.8;
        var hz = s.start.z;

        var vLen = Math.max(0.01, Math.sqrt(s.vel.x * s.vel.x + s.vel.y * s.vel.y));
        var curTail = s.tailLen * Math.sin(p * Math.PI);
        var tx = hx - (s.vel.x / vLen) * curTail;
        var ty = hy - ((s.vel.y - 2 * t * 3.8) / vLen) * curTail;

        var posArr = s.line.geometry.attributes.position.array;
        posArr[0] = hx;
        posArr[1] = hy;
        posArr[2] = hz;
        posArr[3] = tx;
        posArr[4] = ty;
        posArr[5] = hz;
        s.line.geometry.attributes.position.needsUpdate = true;

        var alpha = smoothstep(0.0, 0.14, p) * (1.0 - smoothstep(0.58, 1.0, p));
        s.line.material.opacity = alpha * 0.88;
        s.head.position.set(hx, hy, hz + 0.2);
        s.head.material.opacity = alpha * 0.96;
        var hs = 2.6 + alpha * 2.2;
        s.head.scale.set(hs, hs, 1);
      }
    }

    /* --------------------------------------------------------------------
       C2. Dedicated Breathing Star (Click to Reveal CONFIG.messages.star)
       -------------------------------------------------------------------- */
    var dedicatedStarGroup = new THREE.Group();
    dedicatedStarGroup.position.copy(dedicatedStarBasePos);
    scene.add(dedicatedStarGroup);

    var dedicatedStarSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: starFlareTex,
        color: CONFIG.colors.dedicatedStar,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
      })
    );
    dedicatedStarSprite.scale.set(5.6, 5.6, 1);
    dedicatedStarGroup.add(dedicatedStarSprite);

    var dedicatedStarHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softMoonHaloTex,
        color: CONFIG.colors.dedicatedStar,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
      })
    );
    dedicatedStarHalo.scale.set(14.5, 14.5, 1);
    dedicatedStarGroup.add(dedicatedStarHalo);

    var dedicatedStarHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(7.8, 10, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    dedicatedStarGroup.add(dedicatedStarHitMesh);

    var starHoverBoost = 0;
    var starClickPulseAge = 99;

    /* --------------------------------------------------------------------
       D. Nocturnal Lighting
       -------------------------------------------------------------------- */
    var hemiLight = new THREE.HemisphereLight(0x3a5c8f, 0x071022, 0.48);
    scene.add(hemiLight);

    var moonLight = new THREE.DirectionalLight(0x8cb4e6, 0.72);
    moonLight.position.set(-34, 40, -45);
    scene.add(moonLight);

    var frontMoonFill = new THREE.DirectionalLight(0x4b6e9e, 0.22);
    frontMoonFill.position.set(-14, 16, 26);
    scene.add(frontMoonFill);

    /* --------------------------------------------------------------------
       E. Layered Distant Alpine Mountain Silhouettes
       -------------------------------------------------------------------- */
    function buildMountainRidge(opts) {
      var segs = opts.segments || 160;
      var width = opts.width;
      var baseY = opts.baseY;
      var geo = new THREE.BufferGeometry();
      var verts = [];
      var colors = [];
      var indices = [];

      var bottomCol = new THREE.Color(opts.bottomColor);
      var crestCol = new THREE.Color(opts.crestColor);
      var moonRimCol = new THREE.Color(opts.moonRimColor);

      for (var i = 0; i <= segs; i++) {
        var u = i / segs;
        var x = (u - 0.5) * width;
        var edgeTaper = 1.0 - Math.pow((u - 0.5) * 2.0, 4.0) * 0.35;
        var ridgeH = opts.profile(x, u) * edgeTaper;
        var topY = baseY + Math.max(0.4, ridgeH);

        verts.push(x, baseY - 14, 0);
        verts.push(x, topY, 0);

        var nextX = ((i + 1) / segs - 0.5) * width;
        var nextH = opts.profile(nextX, (i + 1) / segs);
        var slope = nextH - ridgeH;
        var moonSide = smoothstep(-0.25, 0.55, slope) * smoothstep(2.0, 12.0, ridgeH);
        var topCol = crestCol.clone().lerp(moonRimCol, moonSide * 0.72);

        colors.push(bottomCol.r, bottomCol.g, bottomCol.b);
        colors.push(topCol.r, topCol.g, topCol.b);

        if (i < segs) {
          var a = i * 2;
          var b = a + 1;
          var c = a + 2;
          var d = a + 3;
          indices.push(a, c, b);
          indices.push(b, c, d);
        }
      }

      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      var mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          fog: true,
          side: THREE.DoubleSide
        })
      );
      mesh.position.z = opts.z;
      scene.add(mesh);
      return mesh;
    }

    buildMountainRidge({
      z: -132,
      width: 340,
      baseY: -4.2,
      bottomColor: 0x071327,
      crestColor: 0x112442,
      moonRimColor: 0x355888,
      profile: function (x) {
        var valleySaddle = 1.0 - 0.56 * Math.exp(-Math.pow((x - 1.5) / 38, 2));
        var h =
          17.5 +
          Math.sin(x * 0.034 + 0.85) * 7.8 +
          Math.cos(x * 0.068 - 1.2) * 4.8 +
          Math.abs(Math.sin(x * 0.11 + 0.35)) * 4.2 +
          Math.sin(x * 0.22) * 1.2;
        return h * valleySaddle;
      }
    });

    buildMountainRidge({
      z: -88,
      width: 250,
      baseY: -4.0,
      bottomColor: 0x061022,
      crestColor: 0x0d1e38,
      moonRimColor: 0x2a4870,
      profile: function (x) {
        var valleySaddle = 1.0 - 0.62 * Math.exp(-Math.pow((x - 0.5) / 29, 2));
        var h =
          11.2 +
          Math.sin(x * 0.052 - 0.45) * 4.6 +
          Math.cos(x * 0.108 + 1.3) * 2.8 +
          Math.abs(Math.cos(x * 0.16)) * 2.1;
        return h * valleySaddle;
      }
    });

    buildMountainRidge({
      z: -52,
      width: 175,
      baseY: -3.8,
      bottomColor: 0x050e1e,
      crestColor: 0x0b1930,
      moonRimColor: 0x1f395e,
      profile: function (x) {
        var valleySaddle = 1.0 - 0.68 * Math.exp(-Math.pow((x - 0.5) / 22, 2));
        var h =
          5.8 +
          Math.sin(x * 0.072 + 2.1) * 2.2 +
          Math.cos(x * 0.145 - 0.5) * 1.25;
        return h * valleySaddle;
      }
    });

    /* --------------------------------------------------------------------
       F. Moonlit Midnight Snow Terrain, Dynamic Warm Light Spill & Side-by-Side Footprints
       -------------------------------------------------------------------- */
    var terrainGeo = new THREE.PlaneGeometry(132, 92, preset.terrainSegX, preset.terrainSegZ);
    terrainGeo.rotateX(-Math.PI / 2);

    var tPos = terrainGeo.attributes.position;
    var tColors = new Float32Array(tPos.count * 3);
    var snowDeep = new THREE.Color(0x13223b);
    var snowMoonlit = new THREE.Color(0x3a5880);
    var tmpColor = new THREE.Color();

    for (var vi = 0; vi < tPos.count; vi++) {
      var tx = tPos.getX(vi);
      var tz = tPos.getZ(vi) - 10.0;
      tPos.setZ(vi, tz);
      var ty = getGroundHeight(tx, tz);
      tPos.setY(vi, ty);

      var lift = smoothstep(-3.1, -0.8, ty);
      var foreDarken = smoothstep(8, 22, tz) * 0.35;
      tmpColor.copy(snowDeep).lerp(snowMoonlit, Math.max(0.08, 0.28 + lift * 0.46 - foreDarken));

      tColors[vi * 3] = tmpColor.r;
      tColors[vi * 3 + 1] = tmpColor.g;
      tColors[vi * 3 + 2] = tmpColor.b;
    }

    terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
    terrainGeo.computeVertexNormals();

    var terrainMesh = new THREE.Mesh(
      terrainGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02
      })
    );
    scene.add(terrainMesh);

    // Dynamic warm snow-spill glow layer conforming to snow terrain (blooms softly as cabin lights turn on!)
    var spillCenterX = CABIN_POS.x - 1.6;
    var spillCenterZ = CABIN_POS.z + 2.4;
    var warmSpillGeo = new THREE.PlaneGeometry(28, 24, 34, 30);
    warmSpillGeo.rotateX(-Math.PI / 2);
    var wsPos = warmSpillGeo.attributes.position;
    for (var wsi = 0; wsi < wsPos.count; wsi++) {
      var wx = wsPos.getX(wsi) + spillCenterX;
      var wz = wsPos.getZ(wsi) + spillCenterZ;
      wsPos.setX(wsi, wx);
      wsPos.setZ(wsi, wz);
      wsPos.setY(wsi, getGroundHeight(wx, wz) + 0.045);
    }

    var pathLanternWorldX = CABIN_POS.x - 3.35;
    var pathLanternWorldZ = CABIN_POS.z + 3.85;
    var warmSpillUniforms = {
      uReveal: { value: cabinLightReveal },
      uBoost: { value: 1.0 },
      uCabinCenter: { value: new THREE.Vector2(CABIN_POS.x - 0.85, CABIN_POS.z + 1.95) },
      uLanternCenter: { value: new THREE.Vector2(pathLanternWorldX + 0.35, pathLanternWorldZ) },
      uWarmColor: { value: new THREE.Color(0xf6be6c) }
    };

    var warmSpillMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: warmSpillUniforms,
      vertexShader: [
        'varying vec2 vWorldXZ;',
        'void main() {',
        '  vWorldXZ = position.xz;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uReveal;',
        'uniform float uBoost;',
        'uniform vec2 uCabinCenter;',
        'uniform vec2 uLanternCenter;',
        'uniform vec3 uWarmColor;',
        'varying vec2 vWorldXZ;',
        'void main() {',
        '  if (uReveal <= 0.001) discard;',
        '  float dC = length(vWorldXZ - uCabinCenter);',
        '  float dL = length(vWorldXZ - uLanternCenter);',
        '  float gC = exp(-dC * dC / 32.0) * 0.56;',
        '  float gL = exp(-dL * dL / 14.5) * 0.44;',
        '  float alpha = clamp((gC + gL) * uReveal * uBoost, 0.0, 0.72);',
        '  if (alpha < 0.004) discard;',
        '  gl_FragColor = vec4(uWarmColor, alpha);',
        '}'
      ].join('\n')
    });
    scene.add(new THREE.Mesh(warmSpillGeo, warmSpillMat));

    // Side-by-side snow footprints (two slightly different sizes walking together from foreground past path lantern to cabin porch)
    var footprintUniforms = {
      uMap: { value: footprintTex },
      uShadowColor: { value: new THREE.Color(CONFIG.colors.footprintShadow) },
      uRimColor: { value: new THREE.Color(CONFIG.colors.footprintRim) },
      uWarmColor: { value: new THREE.Color(CONFIG.colors.footprintWarm) },
      uLanternXZ: { value: new THREE.Vector2(pathLanternWorldX + 0.35, pathLanternWorldZ) },
      uCabinXZ: { value: new THREE.Vector2(CABIN_POS.x + 0.3, CABIN_POS.z + 2.2) },
      uReveal: { value: cabinLightReveal }
    };

    var footprintMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      uniforms: footprintUniforms,
      vertexShader: [
        'varying vec2 vUv;',
        'varying vec2 vWorldXZ;',
        'void main() {',
        '  vUv = uv;',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorldXZ = wp.xz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uMap;',
        'uniform vec3 uShadowColor;',
        'uniform vec3 uRimColor;',
        'uniform vec3 uWarmColor;',
        'uniform vec2 uLanternXZ;',
        'uniform vec2 uCabinXZ;',
        'uniform float uReveal;',
        'varying vec2 vUv;',
        'varying vec2 vWorldXZ;',
        'void main() {',
        '  vec4 tex = texture2D(uMap, vUv);',
        '  float shadowMask = tex.r;',
        '  float rimMask = tex.g * (1.0 - shadowMask * 0.85);',
        '  float dL = length(vWorldXZ - uLanternXZ);',
        '  float dC = length(vWorldXZ - uCabinXZ);',
        '  float warmFactor = clamp(exp(-dL * dL / 10.5) * 1.15 + exp(-dC * dC / 16.0) * 0.65, 0.0, 1.0) * uReveal;',
        '  vec3 rimCol = mix(uRimColor, uWarmColor, warmFactor * 0.88);',
        '  vec3 shadowCol = mix(uShadowColor, vec3(0.20, 0.14, 0.11), warmFactor * 0.45);',
        '  float alpha = clamp(shadowMask * 0.46 + rimMask * (0.34 + warmFactor * 0.38), 0.0, 0.82);',
        '  if (alpha < 0.02) discard;',
        '  vec3 col = mix(shadowCol, rimCol, clamp(rimMask * 1.5, 0.0, 1.0));',
        '  gl_FragColor = vec4(col, alpha);',
        '}'
      ].join('\n')
    });

    function sampleFootprintPath(t) {
      // Smooth cubic curve from foreground snowfield past the warm path lantern to the cabin steps
      var p0x = CABIN_POS.x - 4.8, p0z = 5.4;
      var p1x = CABIN_POS.x - 3.6, p1z = -1.2;
      var p2x = CABIN_POS.x - 2.1, p2z = -5.6;
      var p3x = CABIN_POS.x + 0.55, p3z = CABIN_POS.z + 2.45;
      var u = 1 - t;
      var x = u * u * u * p0x + 3 * u * u * t * p1x + 3 * u * t * t * p2x + t * t * t * p3x;
      var z = u * u * u * p0z + 3 * u * u * t * p1z + 3 * u * t * t * p2z + t * t * t * p3z;
      return { x: x, z: z };
    }

    var footprintGroup = new THREE.Group();
    scene.add(footprintGroup);
    var pairCount = preset.footprintPairs;
    var fpBaseGeo = new THREE.PlaneGeometry(1, 1);
    fpBaseGeo.rotateX(-Math.PI * 0.5);

    for (var fpStep = 0; fpStep < pairCount; fpStep++) {
      var frac = (fpStep + 0.35) / (pairCount + 0.3);
      var pt = sampleFootprintPath(frac);
      var ptNext = sampleFootprintPath(Math.min(1, frac + 0.04));
      var dirX = ptNext.x - pt.x;
      var dirZ = ptNext.z - pt.z;
      var dirLen = Math.max(0.001, Math.hypot(dirX, dirZ));
      var nx = dirX / dirLen;
      var nz = dirZ / dirLen;
      // Right-hand perpendicular vector
      var perpX = -nz;
      var perpZ = nx;
      var yaw = Math.atan2(nx, nz);
      var footSide = (fpStep % 2 === 0) ? 1 : -1;

      // Two companions walking side-by-side: left slightly larger, right slightly smaller
      var walkers = [
        { sideOffset: -0.34, strideLag: 0.0, scaleW: 0.30, scaleL: 0.50 },
        { sideOffset: 0.32, strideLag: 0.025, scaleW: 0.24, scaleL: 0.41 }
      ];

      for (var wIdx = 0; wIdx < walkers.length; wIdx++) {
        var wk = walkers[wIdx];
        var wFrac = Math.min(0.98, frac + wk.strideLag);
        var wPt = sampleFootprintPath(wFrac);
        var fx = wPt.x + perpX * (wk.sideOffset + footSide * 0.085);
        var fz = wPt.z + perpZ * (wk.sideOffset + footSide * 0.085);
        var fy = getGroundHeight(fx, fz);

        // Estimate local slope normal so footprint hugs the snowdrift cleanly
        var hL = getGroundHeight(fx - 0.15, fz);
        var hR = getGroundHeight(fx + 0.15, fz);
        var hB = getGroundHeight(fx, fz - 0.15);
        var hF = getGroundHeight(fx, fz + 0.15);
        var slopeX = Math.atan2(hL - hR, 0.3);
        var slopeZ = Math.atan2(hB - hF, 0.3);

        var fpMesh = new THREE.Mesh(fpBaseGeo, footprintMat);
        fpMesh.position.set(fx, fy + 0.04, fz);
        fpMesh.rotation.order = 'YXZ';
        fpMesh.rotation.set(slopeZ * 0.55, yaw + Math.PI + footSide * 0.08, slopeX * 0.55);
        fpMesh.scale.set(wk.scaleW, 1, wk.scaleL);
        footprintGroup.add(fpMesh);
      }
    }

    // Delicate powder-snow surface diamond glints twinkling gently in moonlight & cabin glow
    var glintCount = tierName === 'high' ? 160 : (tierName === 'medium' ? 100 : 55);
    var glintPos = new Float32Array(glintCount * 3);
    var glintPhase = new Float32Array(glintCount);
    var glintWarm = new Float32Array(glintCount);
    var glintRand = seededRandom(3119);

    for (var giIdx = 0; giIdx < glintCount; giIdx++) {
      var gx = (glintRand() - 0.5) * 44;
      var gz = -22 + glintRand() * 34;
      glintPos[giIdx * 3] = gx;
      glintPos[giIdx * 3 + 1] = getGroundHeight(gx, gz) + 0.08;
      glintPos[giIdx * 3 + 2] = gz;
      glintPhase[giIdx] = glintRand() * Math.PI * 2;
      var dgC = Math.hypot(gx - (CABIN_POS.x - 1.5), gz - (CABIN_POS.z + 2.2));
      glintWarm[giIdx] = Math.exp(-dgC * dgC / 48.0);
    }

    var glintGeo = new THREE.BufferGeometry();
    glintGeo.setAttribute('position', new THREE.BufferAttribute(glintPos, 3));
    glintGeo.setAttribute('aPhase', new THREE.BufferAttribute(glintPhase, 1));
    glintGeo.setAttribute('aWarm', new THREE.BufferAttribute(glintWarm, 1));

    var glintUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() }
    };

    var glintMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: glintUniforms,
      vertexShader: [
        'attribute float aPhase;',
        'attribute float aWarm;',
        'uniform float uTime;',
        'uniform float uPixelRatio;',
        'varying float vAlpha;',
        'varying float vWarm;',
        'void main() {',
        '  vWarm = aWarm;',
        '  float wave = pow(max(0.0, sin(uTime * (0.9 + fract(aPhase) * 0.9) + aPhase)), 10.0);',
        '  vAlpha = wave * (0.55 + aWarm * 0.35);',
        '  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);',
        '  float dist = max(1.0, -mvPos.z);',
        '  gl_PointSize = clamp((68.0 / dist) * uPixelRatio, 1.5, 9.0 * uPixelRatio);',
        '  gl_Position = projectionMatrix * mvPos;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'varying float vAlpha;',
        'varying float vWarm;',
        'void main() {',
        '  if (vAlpha < 0.01) discard;',
        '  vec2 p = gl_PointCoord - vec2(0.5);',
        '  float r = length(p);',
        '  if (r > 0.5) discard;',
        '  float crossSpark = exp(-abs(p.x) * 14.0) * exp(-abs(p.y) * 4.5) + exp(-abs(p.y) * 14.0) * exp(-abs(p.x) * 4.5);',
        '  float core = exp(-r * r * 18.0);',
        '  vec3 col = mix(vec3(0.84, 0.93, 1.0), vec3(1.0, 0.88, 0.66), vWarm);',
        '  gl_FragColor = vec4(col, clamp(core + crossSpark * 0.35, 0.0, 1.0) * vAlpha);',
        '}'
      ].join('\n')
    });
    scene.add(new THREE.Points(glintGeo, glintMat));

    /* --------------------------------------------------------------------
       G. Softly Snow-Frosted Slender Nordic Cedar Silhouettes
       -------------------------------------------------------------------- */
    function buildCedarGeometry() {
      var parts = [];
      var darkPine = new THREE.Color(0x050c1b);
      var midPine = new THREE.Color(0x0a1932);
      var frostRim = new THREE.Color(0x4c719e);
      var snowCrown = new THREE.Color(0x88abcf);

      function colorizeGeo(geo, bottomC, topC, yMin, yMax) {
        var pos = geo.attributes.position;
        var cols = new Float32Array(pos.count * 3);
        var c = new THREE.Color();
        for (var i = 0; i < pos.count; i++) {
          var y = pos.getY(i);
          var t = Math.max(0, Math.min(1, (y - yMin) / Math.max(0.001, yMax - yMin)));
          c.copy(bottomC).lerp(topC, Math.pow(t, 1.65));
          cols[i * 3] = c.r;
          cols[i * 3 + 1] = c.g;
          cols[i * 3 + 2] = c.b;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        return geo;
      }

      var trunk = new THREE.CylinderGeometry(0.08, 0.16, 1.5, 8);
      trunk.translate(0, 0.75, 0);
      parts.push(colorizeGeo(trunk, new THREE.Color(0x07080e), new THREE.Color(0x10121c), 0, 1.5));

      var tiers = [
        { r: 1.32, h: 1.95, y: 1.85 },
        { r: 1.14, h: 1.85, y: 2.85 },
        { r: 0.96, h: 1.72, y: 3.82 },
        { r: 0.76, h: 1.58, y: 4.72 },
        { r: 0.54, h: 1.42, y: 5.54 },
        { r: 0.34, h: 1.24, y: 6.26 }
      ];
      var rRand = seededRandom(7731);

      for (var ti = 0; ti < tiers.length; ti++) {
        var tCfg = tiers[ti];
        var cone = new THREE.ConeGeometry(tCfg.r, tCfg.h, 12, 2, false);
        var cp = cone.attributes.position;
        for (var k = 0; k < cp.count; k++) {
          var vy = cp.getY(k);
          if (vy < 0.05) {
            var jitter = 0.88 + rRand() * 0.24;
            cp.setX(k, cp.getX(k) * jitter);
            cp.setZ(k, cp.getZ(k) * jitter);
            cp.setY(k, vy - rRand() * 0.18);
          }
        }
        cone.translate(0, tCfg.y, 0);
        cone.computeVertexNormals();
        var topTint = ti >= 4 ? snowCrown : (ti >= 2 ? frostRim : midPine.clone().lerp(frostRim, 0.45));
        parts.push(colorizeGeo(cone, darkPine, topTint, tCfg.y - tCfg.h * 0.5, tCfg.y + tCfg.h * 0.5));
      }

      return mergeColoredGeometries(parts);
    }

    var cedarGeo = buildCedarGeometry();
    var cedarMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.01,
      flatShading: false
    });

    var treeRand = seededRandom(1206);
    var treePlacements = [];

    function addCedarCandidate(x, z, scaleMin, scaleMax) {
      var dxC = x - CABIN_POS.x;
      var dzC = z - CABIN_POS.z;
      if (dxC * dxC + dzC * dzC < 24.0) return;
      if (z > -26 && z < 16 && x > -9.2 && x < 10.6) return;
      if (z <= -26 && Math.abs(x) < 6.8) return;

      var s = scaleMin + treeRand() * (scaleMax - scaleMin);
      treePlacements.push({
        x: x,
        y: getGroundHeight(x, z) - 0.16,
        z: z,
        scaleX: s * (0.82 + treeRand() * 0.24),
        scaleY: s * (0.94 + treeRand() * 0.36),
        rotY: treeRand() * Math.PI * 2,
        leanX: (treeRand() - 0.5) * 0.045,
        leanZ: (treeRand() - 0.5) * 0.045
      });
    }

    var tries = 0;
    while (treePlacements.length < Math.floor(preset.treeCount * 0.42) && tries < 650) {
      tries++;
      addCedarCandidate(-34 + treeRand() * 24.5, -34 + treeRand() * 44, 0.85, 1.68);
    }
    tries = 0;
    while (treePlacements.length < Math.floor(preset.treeCount * 0.78) && tries < 650) {
      tries++;
      addCedarCandidate(10.8 + treeRand() * 25, -34 + treeRand() * 42, 0.82, 1.65);
    }
    tries = 0;
    while (treePlacements.length < preset.treeCount && tries < 650) {
      tries++;
      addCedarCandidate(-36 + treeRand() * 72, -42 + treeRand() * 18, 0.58, 1.12);
    }

    // Dedicated nearest snow-cedar beside the cabin right flank (anchors cabin-to-cedar string lights)
    treePlacements.push({
      x: HERO_CEDAR_POS.x,
      y: getGroundHeight(HERO_CEDAR_POS.x, HERO_CEDAR_POS.z) - 0.16,
      z: HERO_CEDAR_POS.z,
      scaleX: 0.96,
      scaleY: 1.04,
      rotY: 0.4,
      leanX: 0.0,
      leanZ: 0.0
    });

    var cedarInstanced = new THREE.InstancedMesh(cedarGeo, cedarMat, treePlacements.length);
    var dummy = new THREE.Object3D();
    for (var idx = 0; idx < treePlacements.length; idx++) {
      var tp = treePlacements[idx];
      dummy.position.set(tp.x, tp.y, tp.z);
      dummy.rotation.set(tp.leanX, tp.rotY, tp.leanZ);
      dummy.scale.set(tp.scaleX, tp.scaleY, tp.scaleX);
      dummy.updateMatrix();
      cedarInstanced.setMatrixAt(idx, dummy.matrix);
    }
    cedarInstanced.instanceMatrix.needsUpdate = true;
    scene.add(cedarInstanced);

    /* --------------------------------------------------------------------
       H. Cozy Interactive Wooden Cabin (Click for Warm Surge & Chimney Sparks!)
       -------------------------------------------------------------------- */
    var cabinGroup = new THREE.Group();
    var cabinY = getGroundHeight(CABIN_POS.x, CABIN_POS.z);
    cabinGroup.position.set(CABIN_POS.x, cabinY, CABIN_POS.z);
    cabinGroup.rotation.y = -0.4;
    cabinGroup.scale.setScalar(1.06);
    scene.add(cabinGroup);

    // Invisible generous hit-sphere for easy clicking/tapping on the cabin
    var cabinHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(3.4, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    cabinHitMesh.position.set(0, 1.9, 0.2);
    cabinGroup.add(cabinHitMesh);

    var logTex = createLogWallTexture();
    logTex.repeat.set(1.4, 1.0);
    var woodWallMat = new THREE.MeshStandardMaterial({
      map: logTex,
      roughness: 0.9,
      metalness: 0.04
    });
    var darkTimberMat = new THREE.MeshStandardMaterial({
      color: 0x160e0a,
      roughness: 0.92,
      metalness: 0.05
    });
    var snowRoofMat = new THREE.MeshStandardMaterial({
      color: 0x8da9cc,
      roughness: 0.88,
      metalness: 0.03
    });
    var stoneMat = new THREE.MeshStandardMaterial({
      color: 0x222938,
      roughness: 0.95,
      metalness: 0.05
    });

    var foundation = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.65, 3.35), stoneMat);
    foundation.position.set(0, 0.08, 0);
    cabinGroup.add(foundation);

    var bodyW = 3.6;
    var bodyH = 2.25;
    var bodyD = 3.1;
    var cabinBody = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyD), woodWallMat);
    cabinBody.position.set(0, 0.35 + bodyH * 0.5, 0);
    cabinGroup.add(cabinBody);

    var gableShape = new THREE.Shape();
    gableShape.moveTo(-bodyW * 0.5, 0);
    gableShape.lineTo(bodyW * 0.5, 0);
    gableShape.lineTo(0, 1.65);
    gableShape.closePath();

    var gableGeo = new THREE.ExtrudeGeometry(gableShape, {
      depth: bodyD,
      bevelEnabled: false
    });
    gableGeo.translate(0, 0.35 + bodyH, -bodyD * 0.5);
    cabinGroup.add(new THREE.Mesh(gableGeo, woodWallMat));

    var roofSlopeLen = 2.84;
    var roofDepth = 4.08;
    var roofAngle = Math.atan2(1.65, bodyW * 0.5);

    function createRoofSide(sideSign) {
      var sideGroup = new THREE.Group();
      sideGroup.position.set(0, 0.35 + bodyH + 1.68, 0);
      sideGroup.rotation.z = -sideSign * roofAngle;

      var timberPlank = new THREE.Mesh(
        new THREE.BoxGeometry(roofSlopeLen, 0.14, roofDepth),
        darkTimberMat
      );
      timberPlank.position.set(sideSign * (roofSlopeLen * 0.5 - 0.08), -0.02, 0);
      sideGroup.add(timberPlank);

      var snowSlabGeo = new THREE.BoxGeometry(roofSlopeLen + 0.14, 0.28, roofDepth + 0.14, 12, 2, 16);
      var sp = snowSlabGeo.attributes.position;
      for (var i = 0; i < sp.count; i++) {
        var sx = sp.getX(i);
        var sy = sp.getY(i);
        var sz = sp.getZ(i);
        if (sy > 0) {
          var mound = Math.sin(sz * 1.45 + sx * 1.8) * 0.045 + Math.cos(sx * 2.1) * 0.03;
          sp.setY(i, sy + mound);
        }
      }
      snowSlabGeo.computeVertexNormals();
      var snowSlab = new THREE.Mesh(snowSlabGeo, snowRoofMat);
      snowSlab.position.set(sideSign * (roofSlopeLen * 0.5 - 0.05), 0.15, 0);
      sideGroup.add(snowSlab);

      return sideGroup;
    }

    cabinGroup.add(createRoofSide(-1));
    cabinGroup.add(createRoofSide(1));

    var apexSnow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, roofDepth + 0.12, 10),
      snowRoofMat
    );
    apexSnow.rotation.x = Math.PI * 0.5;
    apexSnow.position.set(0, 0.35 + bodyH + 1.84, 0);
    cabinGroup.add(apexSnow);

    // Front Porch & Hanging Lantern
    var porchDeck = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.24, 1.05), darkTimberMat);
    porchDeck.position.set(0.75, 0.24, bodyD * 0.5 + 0.45);
    cabinGroup.add(porchDeck);

    var postGeo = new THREE.CylinderGeometry(0.06, 0.065, 1.85, 8);
    var postL = new THREE.Mesh(postGeo, darkTimberMat);
    postL.position.set(0.12, 1.24, bodyD * 0.5 + 0.84);
    cabinGroup.add(postL);

    var postR = new THREE.Mesh(postGeo, darkTimberMat);
    postR.position.set(1.4, 1.24, bodyD * 0.5 + 0.84);
    cabinGroup.add(postR);

    var porchRoof = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.11, 1.18), darkTimberMat);
    porchRoof.position.set(0.76, 2.24, bodyD * 0.5 + 0.48);
    porchRoof.rotation.x = 0.24;
    cabinGroup.add(porchRoof);

    var porchSnow = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.17, 1.22), snowRoofMat);
    porchSnow.position.set(0.76, 2.35, bodyD * 0.5 + 0.48);
    porchSnow.rotation.x = 0.24;
    cabinGroup.add(porchSnow);

    var doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.56, 0.1), darkTimberMat);
    doorFrame.position.set(0.76, 1.12, bodyD * 0.5 + 0.02);
    cabinGroup.add(doorFrame);

    var smallWinTex = createWarmWindowTexture(2, 2);
    var mainWinTex = createWarmWindowTexture(2, 2);

    var windowSharedUniforms = {
      uTime: { value: 0 },
      uReveal: { value: cabinLightReveal },
      uDarkColor: { value: new THREE.Color(CONFIG.colors.windowDark) },
      uFireColor: { value: new THREE.Color(CONFIG.colors.fireplaceTint) },
      uFireBoost: { value: 1.0 }
    };

    function makeGlowingWindowMat(tex) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: tex },
          uTime: windowSharedUniforms.uTime,
          uReveal: windowSharedUniforms.uReveal,
          uDarkColor: windowSharedUniforms.uDarkColor,
          uFireColor: windowSharedUniforms.uFireColor,
          uFireBoost: windowSharedUniforms.uFireBoost
        },
        vertexShader: [
          'varying vec2 vUv;',
          'void main() {',
          '  vUv = uv;',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform sampler2D uMap;',
          'uniform float uTime;',
          'uniform float uReveal;',
          'uniform vec3 uDarkColor;',
          'uniform vec3 uFireColor;',
          'uniform float uFireBoost;',
          'varying vec2 vUv;',
          'void main() {',
          '  vec4 tex = texture2D(uMap, vUv);',
          '  float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));',
          '  float isGlass = smoothstep(0.16, 0.34, luma);',
          '  // Soft organic interior fireplace flicker dancing gently across the lower panes',
          '  float fireWave = 0.5 + 0.5 * sin(uTime * 3.8 + vUv.x * 4.2) * cos(uTime * 6.3 - vUv.y * 3.0);',
          '  float firePulse = 0.88 + 0.18 * sin(uTime * 2.7) + 0.12 * fireWave;',
          '  float hearthGrad = smoothstep(0.95, 0.05, vUv.y) * smoothstep(0.65, 0.05, abs(vUv.x - 0.5));',
          '  vec3 litCol = tex.rgb * (0.94 + 0.12 * firePulse * uFireBoost);',
          '  litCol += uFireColor * hearthGrad * (0.14 + 0.18 * fireWave) * uFireBoost * isGlass;',
          '  vec3 unlitGlass = mix(tex.rgb * 0.35, uDarkColor, isGlass);',
          '  vec3 finalCol = mix(unlitGlass, litCol, uReveal);',
          '  gl_FragColor = vec4(finalCol, 1.0);',
          '}'
        ].join('\n')
      });
    }

    var doorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.48),
      makeGlowingWindowMat(smallWinTex)
    );
    doorGlass.position.set(0.76, 1.44, bodyD * 0.5 + 0.08);
    cabinGroup.add(doorGlass);

    var lanternCord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6), darkTimberMat);
    lanternCord.position.set(1.18, 2.02, bodyD * 0.5 + 0.68);
    cabinGroup.add(lanternCord);

    var lanternCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe6a0, fog: false });
    var lanternCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 12, 12),
      lanternCoreMat
    );
    lanternCore.position.set(1.18, 1.84, bodyD * 0.5 + 0.68);
    cabinGroup.add(lanternCore);

    function addCabinWindow(opts) {
      var wGroup = new THREE.Group();
      wGroup.position.set(opts.x, opts.y, opts.z);
      wGroup.rotation.y = opts.rotY || 0;

      wGroup.add(
        new THREE.Mesh(
          new THREE.BoxGeometry(opts.w + 0.14, opts.h + 0.14, 0.1),
          darkTimberMat
        )
      );

      var pane = new THREE.Mesh(
        new THREE.PlaneGeometry(opts.w, opts.h),
        makeGlowingWindowMat(opts.tex || mainWinTex)
      );
      pane.position.z = 0.056;
      wGroup.add(pane);

      if (opts.withSill) {
        var sill = new THREE.Mesh(
          new THREE.BoxGeometry(opts.w + 0.26, 0.1, 0.22),
          darkTimberMat
        );
        sill.position.set(0, -opts.h * 0.5 - 0.06, 0.06);
        wGroup.add(sill);

        var sillSnow = new THREE.Mesh(
          new THREE.BoxGeometry(opts.w + 0.22, 0.09, 0.18),
          snowRoofMat
        );
        sillSnow.position.set(0, -opts.h * 0.5 + 0.01, 0.08);
        wGroup.add(sillSnow);
      }

      cabinGroup.add(wGroup);
    }

    addCabinWindow({ x: -0.78, y: 1.48, z: bodyD * 0.5 + 0.01, w: 0.98, h: 0.92, withSill: true });
    addCabinWindow({ x: 0.0, y: 3.12, z: bodyD * 0.5 + 0.01, w: 0.56, h: 0.58, tex: smallWinTex, withSill: true });
    addCabinWindow({ x: -bodyW * 0.5 - 0.01, y: 1.48, z: 0.05, rotY: -Math.PI * 0.5, w: 1.04, h: 0.9, withSill: true });

    var cabinGlowSprites = [];

    function addWarmGlowSprite(x, y, z, scale, baseOpacity) {
      var sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: warmAmberGlowTex,
          color: 0xffc66e,
          transparent: true,
          opacity: baseOpacity,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      sprite.position.set(x, y, z);
      sprite.scale.set(scale, scale, 1);
      sprite.userData.baseOpacity = baseOpacity;
      sprite.userData.baseScale = scale;
      cabinGroup.add(sprite);
      cabinGlowSprites.push(sprite);
    }

    addWarmGlowSprite(-0.78, 1.48, bodyD * 0.5 + 0.35, 4.9, 0.64);
    addWarmGlowSprite(0.0, 3.12, bodyD * 0.5 + 0.3, 2.8, 0.42);
    addWarmGlowSprite(1.18, 1.84, bodyD * 0.5 + 0.72, 3.0, 0.58);
    addWarmGlowSprite(-bodyW * 0.5 - 0.35, 1.48, 0.05, 4.6, 0.54);
    addWarmGlowSprite(-0.15, 1.65, 0.65, 12.6, 0.28);

    // Expanding warm golden snow-ripple decal when cabin is clicked
    var cabinWarmRipple = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: softRingTex,
        color: 0xffcf7a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    cabinWarmRipple.rotation.x = -Math.PI * 0.5;
    cabinWarmRipple.position.set(CABIN_POS.x, cabinY + 0.12, CABIN_POS.z + 0.6);
    scene.add(cabinWarmRipple);

    var cabinHoverBoost = 0;
    var cabinWarmthBurst = 0;
    var cabinRippleAge = 99;

    var lightBeamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uIntensity: { value: 1.0 }
      },
      vertexShader: [
        'varying vec2 vUv;',
        'void main() {',
        '  vUv = uv;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uIntensity;',
        'varying vec2 vUv;',
        'void main() {',
        '  float edgeX = smoothstep(0.0, 0.36, vUv.x) * smoothstep(1.0, 0.64, vUv.x);',
        '  float along = pow(1.0 - vUv.y, 1.8) * smoothstep(0.0, 0.08, vUv.y);',
        '  float alpha = edgeX * along * 0.24 * uIntensity;',
        '  vec3 col = mix(vec3(1.0, 0.66, 0.26), vec3(1.0, 0.90, 0.62), 1.0 - vUv.y);',
        '  gl_FragColor = vec4(col, alpha);',
        '}'
      ].join('\n')
    });

    function addWindowSpillBeam(x, y, z, rotY) {
      var beamGeo = new THREE.PlaneGeometry(1.95, 3.9);
      beamGeo.translate(0, 1.95, 0);
      var beam = new THREE.Mesh(beamGeo, lightBeamMat);
      beam.position.set(x, y, z);
      beam.rotation.order = 'YXZ';
      beam.rotation.y = rotY;
      beam.rotation.x = 1.18;
      cabinGroup.add(beam);
    }

    addWindowSpillBeam(-0.78, 1.42, bodyD * 0.5 + 0.08, 0);
    addWindowSpillBeam(-bodyW * 0.5 - 0.08, 1.42, 0.05, -Math.PI * 0.5);

    var cabinMainLight = new THREE.PointLight(0xffa846, 3.8, 24, 1.55);
    cabinMainLight.position.set(-0.6, 1.85, bodyD * 0.5 + 1.4);
    cabinGroup.add(cabinMainLight);

    var cabinSideLight = new THREE.PointLight(0xff9636, 2.5, 18, 1.6);
    cabinSideLight.position.set(-bodyW * 0.5 - 1.35, 1.75, 0.2);
    cabinGroup.add(cabinSideLight);

    var chimney = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.45, 0.54), stoneMat);
    chimney.position.set(-0.92, 0.35 + bodyH + 1.42, -0.58);
    cabinGroup.add(chimney);

    var chimneyRim = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.14, 0.64), snowRoofMat);
    chimneyRim.position.set(-0.92, 0.35 + bodyH + 2.16, -0.58);
    cabinGroup.add(chimneyRim);

    var chimneyTopWorld = new THREE.Vector3(-0.92, 0.35 + bodyH + 2.25, -0.58);
    cabinGroup.updateMatrixWorld(true);
    cabinGroup.localToWorld(chimneyTopWorld);

    var smokePuffs = [];
    var smokeRand = seededRandom(6610);
    for (var sm = 0; sm < preset.smokeCount; sm++) {
      var smSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: mistTex,
          color: sm % 3 === 0 ? 0xc2c8dc : 0x9ab4d4,
          transparent: true,
          opacity: 0,
          depthWrite: false
        })
      );
      scene.add(smSprite);
      smokePuffs.push({
        sprite: smSprite,
        age: (sm / preset.smokeCount) * 7.5,
        life: 6.4 + smokeRand() * 2.4,
        phase: smokeRand() * Math.PI * 2,
        driftSpeed: 0.24 + smokeRand() * 0.15,
        riseSpeed: 0.44 + smokeRand() * 0.16
      });
    }

    // Occasional chimney smoke fuzzy heart (forms gently every 25-40s then dissolves)
    var SMOKE_HEART_PUFFS = 18;
    var smokeHeartSprites = [];
    var smokeHeartOffsets = [];
    for (var sh = 0; sh < SMOKE_HEART_PUFFS; sh++) {
      var shSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: mistTex,
          color: 0xb9cce2,
          transparent: true,
          opacity: 0,
          depthWrite: false
        })
      );
      shSprite.visible = false;
      scene.add(shSprite);
      smokeHeartSprites.push(shSprite);

      var sht = (sh / SMOKE_HEART_PUFFS) * Math.PI * 2;
      var shSin = Math.sin(sht);
      var shx = (16 * shSin * shSin * shSin) * 0.068;
      var shy = (13 * Math.cos(sht) - 5 * Math.cos(2 * sht) - 2 * Math.cos(3 * sht) - Math.cos(4 * sht)) * 0.064;
      smokeHeartOffsets.push({
        x: shx,
        y: shy,
        jitterX: (smokeRand() - 0.5) * 0.35,
        jitterY: (smokeRand() - 0.5) * 0.35,
        phase: smokeRand() * Math.PI * 2
      });
    }
    var smokeHeartState = {
      active: false,
      age: 0,
      nextTrigger: CONFIG.smokeHeart.minIntervalSec + Math.random() * (CONFIG.smokeHeart.maxIntervalSec - CONFIG.smokeHeart.minIntervalSec)
    };

    // Warm golden fairy string lights draped along front roof eaves & porch roof (simplified on low tier)
    var fairyLightSprites = [];
    var fairyBulbMeshes = [];
    var bulbGeo = new THREE.SphereGeometry(0.045, 8, 8);
    var bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff0be, fog: false });
    var fairyCoords = [];
    for (var fl = 0; fl < 6; fl++) {
      var ft = fl / 5;
      fairyCoords.push([-2.05 + ft * 1.98, 2.52 + ft * 1.66, bodyD * 0.5 + 0.48]);
    }
    for (var fr = 1; fr <= 5; fr++) {
      var frt = fr / 5;
      fairyCoords.push([frt * 2.02, 4.18 - frt * 1.66, bodyD * 0.5 + 0.48]);
    }
    for (var fp = 0; fp < 5; fp++) {
      var fpt = fp / 4;
      fairyCoords.push([0.0 + fpt * 1.52, 2.08 + Math.sin(fpt * Math.PI) * -0.05, bodyD * 0.5 + 1.04]);
    }

    for (var fi = 0; fi < fairyCoords.length; fi += preset.eaveFairyStep) {
      var fc = fairyCoords[fi];
      var bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(fc[0], fc[1], fc[2]);
      cabinGroup.add(bulb);
      fairyBulbMeshes.push(bulb);

      var bHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: warmAmberGlowTex,
          color: 0xffd782,
          transparent: true,
          opacity: 0.54 * cabinLightReveal,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      bHalo.position.set(fc[0], fc[1], fc[2] + 0.04);
      bHalo.scale.set(0.66, 0.66, 1);
      bHalo.userData.phase = fi * 0.85;
      cabinGroup.add(bHalo);
      fairyLightSprites.push(bHalo);
    }

    // String lights draped from cabin right eave to the nearest snow cedar (alternating twinkle, matching eave brightness)
    var eaveAnchorWorld = new THREE.Vector3(2.02, 2.55, bodyD * 0.5 + 0.42);
    cabinGroup.updateMatrixWorld(true);
    cabinGroup.localToWorld(eaveAnchorWorld);

    var cedarGroundY = getGroundHeight(HERO_CEDAR_POS.x, HERO_CEDAR_POS.z);
    var cedarAnchorWorld = new THREE.Vector3(HERO_CEDAR_POS.x - 0.52, cedarGroundY + 3.55, HERO_CEDAR_POS.z + 0.35);

    var cordPoints = [];
    var cordSegments = 20;
    for (var ci = 0; ci <= cordSegments; ci++) {
      var ct = ci / cordSegments;
      var cx = eaveAnchorWorld.x + (cedarAnchorWorld.x - eaveAnchorWorld.x) * ct;
      var cy = eaveAnchorWorld.y + (cedarAnchorWorld.y - eaveAnchorWorld.y) * ct - Math.sin(ct * Math.PI) * 0.52;
      var cz = eaveAnchorWorld.z + (cedarAnchorWorld.z - eaveAnchorWorld.z) * ct;
      cordPoints.push(new THREE.Vector3(cx, cy, cz));
    }
    var cordGeo = new THREE.BufferGeometry().setFromPoints(cordPoints);
    var cordLine = new THREE.Line(
      cordGeo,
      new THREE.LineBasicMaterial({
        color: 0x182133,
        transparent: true,
        opacity: 0.72
      })
    );
    scene.add(cordLine);

    var treeStringLights = [];
    var bulbMatA = new THREE.MeshBasicMaterial({ color: CONFIG.colors.stringLightA, fog: false });
    var bulbMatB = new THREE.MeshBasicMaterial({ color: CONFIG.colors.stringLightB, fog: false });
    var stringCount = preset.treeStringBulbs;

    for (var ts = 0; ts < stringCount; ts++) {
      var st = (ts + 0.5) / stringCount;
      var sx = eaveAnchorWorld.x + (cedarAnchorWorld.x - eaveAnchorWorld.x) * st;
      var sy = eaveAnchorWorld.y + (cedarAnchorWorld.y - eaveAnchorWorld.y) * st - Math.sin(st * Math.PI) * 0.52 - 0.04;
      var sz = eaveAnchorWorld.z + (cedarAnchorWorld.z - eaveAnchorWorld.z) * st;
      var isEven = (ts % 2 === 0);

      var sBulb = new THREE.Mesh(bulbGeo, isEven ? bulbMatA : bulbMatB);
      sBulb.position.set(sx, sy, sz);
      scene.add(sBulb);

      var sHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: warmAmberGlowTex,
          color: isEven ? CONFIG.colors.stringLightA : CONFIG.colors.stringLightB,
          transparent: true,
          opacity: 0.52 * cabinLightReveal,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      sHalo.position.set(sx, sy, sz + 0.04);
      sHalo.scale.set(0.64, 0.64, 1);
      scene.add(sHalo);

      treeStringLights.push({
        bulb: sBulb,
        halo: sHalo,
        isEven: isEven,
        offset: ts * 0.22
      });
    }

    // Cozy Snow-Capped Wooden Path Lantern beside the winding trail leading to the cabin
    var pathLanternPos = { x: CABIN_POS.x - 3.35, z: CABIN_POS.z + 3.85 };
    var pathLanternY = getGroundHeight(pathLanternPos.x, pathLanternPos.z);
    var pathLanternGroup = new THREE.Group();
    pathLanternGroup.position.set(pathLanternPos.x, pathLanternY, pathLanternPos.z);
    scene.add(pathLanternGroup);

    var lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 1.78, 8), darkTimberMat);
    lanternPost.position.set(0, 0.85, 0);
    pathLanternGroup.add(lanternPost);

    var lanternArm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.06), darkTimberMat);
    lanternArm.position.set(0.2, 1.66, 0);
    pathLanternGroup.add(lanternArm);

    var lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.14, 6), darkTimberMat);
    lanternCap.position.set(0.38, 1.54, 0);
    pathLanternGroup.add(lanternCap);

    var lanternSnowCap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.1, 6), snowRoofMat);
    lanternSnowCap.position.set(0.38, 1.59, 0);
    pathLanternGroup.add(lanternSnowCap);

    var pathLanternBulbMat = new THREE.MeshBasicMaterial({ color: 0xffebb0, fog: false });
    var pathLanternBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 10),
      pathLanternBulbMat
    );
    pathLanternBulb.position.set(0.38, 1.38, 0);
    pathLanternGroup.add(pathLanternBulb);

    var pathLanternHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: warmAmberGlowTex,
        color: 0xffc86e,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    pathLanternHalo.position.set(0.38, 1.38, 0.05);
    pathLanternHalo.scale.set(2.9, 2.9, 1);
    pathLanternGroup.add(pathLanternHalo);

    var pathLanternLight = new THREE.PointLight(0xffb452, 1.65, 12, 1.75);
    pathLanternLight.position.set(0.38, 1.45, 0.25);
    pathLanternGroup.add(pathLanternLight);

    // Rustic snow-dusted wooden garden fence nestled to the right of the cabin
    var fenceGroup = new THREE.Group();
    fenceGroup.position.set(CABIN_POS.x + 2.6, getGroundHeight(CABIN_POS.x + 2.6, CABIN_POS.z + 1.2), CABIN_POS.z + 1.2);
    fenceGroup.rotation.y = -0.58;
    scene.add(fenceGroup);

    for (var fpIdx = 0; fpIdx < 4; fpIdx++) {
      var fx = fpIdx * 0.72;
      var fPost = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.78, 0.09), darkTimberMat);
      fPost.position.set(fx, 0.32, 0);
      fenceGroup.add(fPost);

      var fCap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.11), snowRoofMat);
      fCap.position.set(fx, 0.72, 0);
      fenceGroup.add(fCap);
    }
    var railTop = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.065, 0.05), darkTimberMat);
    railTop.position.set(1.08, 0.54, 0);
    fenceGroup.add(railTop);
    var railSnow = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.045, 0.055), snowRoofMat);
    railSnow.position.set(1.08, 0.59, 0);
    fenceGroup.add(railSnow);
    var railLow = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.065, 0.05), darkTimberMat);
    railLow.position.set(1.08, 0.28, 0);
    fenceGroup.add(railLow);

    // Dreamy warm golden glow-motes drifting softly around the cabin & path lantern
    var warmMotes = [];
    var moteCount = tierName === 'low' ? 12 : 22;
    var moteRand = seededRandom(8088);
    for (var wm = 0; wm < moteCount; wm++) {
      var moteSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: warmAmberGlowTex,
          color: 0xffdfa0,
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      var nearLantern = wm < moteCount * 0.36;
      var baseX = (nearLantern ? pathLanternPos.x : CABIN_POS.x - 0.4) + (moteRand() - 0.5) * (nearLantern ? 3.2 : 6.4);
      var baseZ = (nearLantern ? pathLanternPos.z : CABIN_POS.z + 1.6) + (moteRand() - 0.5) * (nearLantern ? 3.2 : 5.4);
      var baseY = getGroundHeight(baseX, baseZ) + 0.6 + moteRand() * 3.0;
      var ms = 0.24 + moteRand() * 0.34;
      moteSprite.position.set(baseX, baseY, baseZ);
      moteSprite.scale.set(ms, ms, 1);
      scene.add(moteSprite);
      warmMotes.push({
        sprite: moteSprite,
        baseX: baseX,
        baseY: baseY,
        baseZ: baseZ,
        phase: moteRand() * Math.PI * 2,
        speed: 0.35 + moteRand() * 0.45,
        amp: 0.22 + moteRand() * 0.35
      });
    }

    /* --------------------------------------------------------------------
       I. Subtle Drifting Valley Mist
       -------------------------------------------------------------------- */
    var mistLayers = [];
    var mistRand = seededRandom(9941);
    for (var mi = 0; mi < preset.mistCount; mi++) {
      var mSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: mistTex,
          color: 0x4d709e,
          transparent: true,
          opacity: 0.06 + mistRand() * 0.07,
          depthWrite: false
        })
      );
      var mx = (mistRand() - 0.5) * 64;
      var mz = -44 + mistRand() * 32;
      var my = getGroundHeight(mx, mz) + 1.2 + mistRand() * 2.4;
      mSprite.position.set(mx, my, mz);
      mSprite.scale.set(18 + mistRand() * 18, 5.5 + mistRand() * 4.5, 1);
      scene.add(mSprite);
      mistLayers.push({
        sprite: mSprite,
        speed: 0.2 + mistRand() * 0.28,
        baseY: my,
        phase: mistRand() * Math.PI * 2
      });
    }

    /* --------------------------------------------------------------------
       J. Interactive Shimmer Sparks Pool (Pointer Snow Wake, Vortex Bursts, Cabin Embers)
       -------------------------------------------------------------------- */
    var maxSparks = preset.trailSparkCount;
    var sparkPos = new Float32Array(maxSparks * 3);
    var sparkVel = new Float32Array(maxSparks * 3);
    var sparkLife = new Float32Array(maxSparks);
    var sparkMaxLife = new Float32Array(maxSparks);
    var sparkSize = new Float32Array(maxSparks);
    var sparkWarm = new Float32Array(maxSparks); // 0 = ice-silver, 1 = warm hearth amber, 0.5 = champagne-rose
    var sparkCursor = 0;

    for (var sk = 0; sk < maxSparks; sk++) {
      sparkLife[sk] = 0;
      sparkMaxLife[sk] = 1;
      sparkPos[sk * 3 + 1] = -999;
    }

    var sparkGeo = new THREE.BufferGeometry();
    var sparkPosAttr = new THREE.BufferAttribute(sparkPos, 3);
    var sparkAlphaAttr = new THREE.BufferAttribute(new Float32Array(maxSparks), 1);
    var sparkSizeAttr = new THREE.BufferAttribute(sparkSize, 1);
    var sparkWarmAttr = new THREE.BufferAttribute(sparkWarm, 1);
    sparkPosAttr.setUsage(THREE.DynamicDrawUsage);
    sparkAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    sparkSizeAttr.setUsage(THREE.DynamicDrawUsage);
    sparkWarmAttr.setUsage(THREE.DynamicDrawUsage);

    sparkGeo.setAttribute('position', sparkPosAttr);
    sparkGeo.setAttribute('aAlpha', sparkAlphaAttr);
    sparkGeo.setAttribute('aSize', sparkSizeAttr);
    sparkGeo.setAttribute('aWarm', sparkWarmAttr);

    var sparkUniforms = {
      uPixelRatio: { value: renderer.getPixelRatio() }
    };

    var sparkMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: sparkUniforms,
      vertexShader: [
        'attribute float aAlpha;',
        'attribute float aSize;',
        'attribute float aWarm;',
        'uniform float uPixelRatio;',
        'varying float vAlpha;',
        'varying float vWarm;',
        'void main() {',
        '  vAlpha = aAlpha;',
        '  vWarm = aWarm;',
        '  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);',
        '  float dist = max(1.0, -mvPos.z);',
        '  gl_PointSize = clamp(aSize * (190.0 / dist) * uPixelRatio, 1.5, 34.0 * uPixelRatio);',
        '  gl_Position = projectionMatrix * mvPos;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'varying float vAlpha;',
        'varying float vWarm;',
        'void main() {',
        '  if (vAlpha <= 0.004) discard;',
        '  vec2 p = gl_PointCoord - vec2(0.5);',
        '  float r = length(p);',
        '  if (r > 0.5) discard;',
        '  float glow = exp(-r * r * 14.0) + smoothstep(0.24, 0.0, r) * 0.45;',
        '  vec3 iceCol = vec3(0.84, 0.93, 1.0);',
        '  vec3 roseCol = vec3(1.0, 0.80, 0.86);',
        '  vec3 emberCol = vec3(1.0, 0.78, 0.42);',
        '  vec3 col = vWarm < 0.5 ? mix(iceCol, roseCol, vWarm * 2.0) : mix(roseCol, emberCol, (vWarm - 0.5) * 2.0);',
        '  gl_FragColor = vec4(col, clamp(glow, 0.0, 1.0) * vAlpha);',
        '}'
      ].join('\n')
    });
    var sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    sparkPoints.frustumCulled = false;
    scene.add(sparkPoints);

    function emitSpark(x, y, z, vx, vy, vz, size, life, warmVal) {
      var sIdx = sparkCursor;
      sparkCursor = (sparkCursor + 1) % maxSparks;
      sparkPos[sIdx * 3] = x;
      sparkPos[sIdx * 3 + 1] = y;
      sparkPos[sIdx * 3 + 2] = z;
      sparkVel[sIdx * 3] = vx;
      sparkVel[sIdx * 3 + 1] = vy;
      sparkVel[sIdx * 3 + 2] = vz;
      sparkSize[sIdx] = size;
      sparkLife[sIdx] = life;
      sparkMaxLife[sIdx] = life;
      sparkWarm[sIdx] = warmVal;
    }

    function updateSparks(dt, ambientWindX) {
      var alphaArr = sparkAlphaAttr.array;
      for (var i = 0; i < maxSparks; i++) {
        if (sparkLife[i] <= 0) {
          alphaArr[i] = 0;
          continue;
        }
        sparkLife[i] -= dt;
        if (sparkLife[i] <= 0) {
          alphaArr[i] = 0;
          continue;
        }
        var p = sparkLife[i] / sparkMaxLife[i];
        var i3 = i * 3;
        sparkVel[i3] *= Math.exp(-dt * 1.45);
        sparkVel[i3 + 1] *= Math.exp(-dt * 1.35);
        sparkVel[i3 + 2] *= Math.exp(-dt * 1.45);

        // Warm hearth embers float gently upward; frost trail drifts softly
        var buoyancy = sparkWarm[i] > 0.7 ? 0.65 : -0.18;
        sparkPos[i3] += (sparkVel[i3] + ambientWindX * 0.35) * dt;
        sparkPos[i3 + 1] += (sparkVel[i3 + 1] + buoyancy) * dt;
        sparkPos[i3 + 2] += sparkVel[i3 + 2] * dt;

        alphaArr[i] = smoothstep(0.0, 0.2, 1.0 - p) * smoothstep(0.0, 0.55, p) * 0.92;
      }
      sparkPosAttr.needsUpdate = true;
      sparkAlphaAttr.needsUpdate = true;
      sparkSizeAttr.needsUpdate = true;
      sparkWarmAttr.needsUpdate = true;
    }

    // Pool of Expanding Tap Light Ripples (0ms tactile feedback on click/release)
    var ripplePool = [];
    for (var rp = 0; rp < 5; rp++) {
      var rSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: softRingTex,
          color: 0xffd8dc,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      rSprite.visible = false;
      scene.add(rSprite);
      ripplePool.push({
        active: false,
        age: 0,
        duration: 0.85,
        maxScale: 6.2,
        sprite: rSprite
      });
    }

    function spawnTapRipple(worldPos, colorHex, maxScale) {
      var slot = ripplePool[0];
      for (var i = 0; i < ripplePool.length; i++) {
        if (!ripplePool[i].active) {
          slot = ripplePool[i];
          break;
        }
      }
      slot.active = true;
      slot.age = 0;
      slot.duration = 0.88;
      slot.maxScale = maxScale || 6.4;
      slot.sprite.material.color.setHex(colorHex || 0xffd6dc);
      slot.sprite.position.copy(worldPos);
      slot.sprite.scale.set(0.6, 0.6, 1);
      slot.sprite.visible = true;
    }

    function updateTapRipples(dt) {
      for (var i = 0; i < ripplePool.length; i++) {
        var r = ripplePool[i];
        if (!r.active) continue;
        r.age += dt;
        var p = r.age / r.duration;
        if (p >= 1.0) {
          r.active = false;
          r.sprite.visible = false;
          continue;
        }
        var ease = 1.0 - Math.pow(1.0 - p, 2.6);
        var sc = 0.5 + ease * r.maxScale;
        r.sprite.scale.set(sc, sc, 1);
        r.sprite.material.opacity = (1.0 - p) * (1.0 - p) * 0.55;
      }
    }

    /* --------------------------------------------------------------------
       K. Multi-Layered Interactive Snow Particle System
       -------------------------------------------------------------------- */
    var maxSnow = preset.snowCount;
    var activeSnowCount = maxSnow;

    var SNOW_BOUNDS = {
      minX: -32,
      maxX: 32,
      minY: -4.0,
      maxY: 26.5,
      minZ: -32,
      maxZ: 21.5
    };

    var snowPositions = new Float32Array(maxSnow * 3);
    var snowSizes = new Float32Array(maxSnow);
    var snowAlphas = new Float32Array(maxSnow);
    var snowHeartMix = new Float32Array(maxSnow);
    var snowSeeds = new Float32Array(maxSnow);
    var snowPink = new Float32Array(maxSnow);

    var fallSpeed = new Float32Array(maxSnow);
    var swayAmp = new Float32Array(maxSnow);
    var swayFreq = new Float32Array(maxSnow);
    var swayPhase = new Float32Array(maxSnow);
    var windVelX = new Float32Array(maxSnow);
    var windVelY = new Float32Array(maxSnow);
    var windVelZ = new Float32Array(maxSnow);
    var particleOwner = new Int16Array(maxSnow); // -1 = free, >0 = heartId
    particleOwner.fill(-1);

    var snowRand = seededRandom(2026);
    for (var i = 0; i < maxSnow; i++) {
      var layerRoll = snowRand();
      var zPos, sizeVal, alphaVal, speedVal;

      if (layerRoll < 0.42) {
        zPos = -32 + snowRand() * 20;
        sizeVal = 0.26 + snowRand() * 0.26;
        alphaVal = 0.36 + snowRand() * 0.28;
        speedVal = 0.65 + snowRand() * 0.55;
      } else if (layerRoll < 0.86) {
        zPos = -12 + snowRand() * 24;
        sizeVal = 0.44 + snowRand() * 0.38;
        alphaVal = 0.58 + snowRand() * 0.34;
        speedVal = 0.95 + snowRand() * 0.7;
      } else {
        zPos = 12 + snowRand() * 9.5;
        sizeVal = 0.86 + snowRand() * 0.58;
        alphaVal = 0.28 + snowRand() * 0.22;
        speedVal = 1.2 + snowRand() * 0.72;
      }

      snowPositions[i * 3] = SNOW_BOUNDS.minX + snowRand() * (SNOW_BOUNDS.maxX - SNOW_BOUNDS.minX);
      snowPositions[i * 3 + 1] = SNOW_BOUNDS.minY + snowRand() * (SNOW_BOUNDS.maxY - SNOW_BOUNDS.minY);
      snowPositions[i * 3 + 2] = zPos;

      snowSizes[i] = sizeVal;
      snowAlphas[i] = alphaVal;
      snowHeartMix[i] = 0;
      snowSeeds[i] = snowRand() * 100.0;
      snowPink[i] = snowRand() < CONFIG.snow.pinkRatio ? 1.0 : 0.0;

      fallSpeed[i] = speedVal;
      swayAmp[i] = 0.22 + snowRand() * 0.52;
      swayFreq[i] = 0.35 + snowRand() * 0.72;
      swayPhase[i] = snowRand() * Math.PI * 2;
    }

    var snowGeo = new THREE.BufferGeometry();
    var snowPosAttr = new THREE.BufferAttribute(snowPositions, 3);
    var snowHeartAttr = new THREE.BufferAttribute(snowHeartMix, 1);
    snowPosAttr.setUsage(THREE.DynamicDrawUsage);
    snowHeartAttr.setUsage(THREE.DynamicDrawUsage);

    snowGeo.setAttribute('position', snowPosAttr);
    snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSizes, 1));
    snowGeo.setAttribute('aAlpha', new THREE.BufferAttribute(snowAlphas, 1));
    snowGeo.setAttribute('aHeartMix', snowHeartAttr);
    snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(snowSeeds, 1));
    snowGeo.setAttribute('aPink', new THREE.BufferAttribute(snowPink, 1));

    var cabinLightWorld = new THREE.Vector3(CABIN_POS.x - 0.6, cabinY + 1.85, CABIN_POS.z + 1.3);

    var snowUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uCabinPos: { value: cabinLightWorld },
      uCabinBoost: { value: cabinLightReveal },
      uPinkSnowColor: { value: new THREE.Color(CONFIG.colors.pinkSnow) },
      uFogColor: { value: scene.fog.color },
      uFogDensity: { value: scene.fog.density }
    };

    var snowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: snowUniforms,
      vertexShader: [
        'attribute float aSize;',
        'attribute float aAlpha;',
        'attribute float aHeartMix;',
        'attribute float aSeed;',
        'attribute float aPink;',
        'uniform float uTime;',
        'uniform float uPixelRatio;',
        'uniform vec3 uCabinPos;',
        'uniform float uCabinBoost;',
        'varying float vAlpha;',
        'varying float vHeartMix;',
        'varying float vWarmth;',
        'varying float vBokeh;',
        'varying float vSeed;',
        'varying float vPink;',
        'varying float vFogDepth;',
        '',
        'void main() {',
        '  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);',
        '  float dist = max(1.0, -mvPos.z);',
        '  vFogDepth = dist;',
        '  vHeartMix = aHeartMix;',
        '  vSeed = aSeed;',
        '  vPink = aPink;',
        '',
        '  float dCabin = length(position - uCabinPos);',
        '  vWarmth = clamp(exp(-dCabin * dCabin / 46.0) * uCabinBoost, 0.0, 1.0);',
        '  vBokeh = smoothstep(10.5, 3.0, dist) * (1.0 - aHeartMix * 0.78);',
        '',
        '  float sparkle = 0.84 + 0.16 * sin(uTime * (2.2 + fract(aSeed) * 2.5) + aSeed);',
        '  vAlpha = mix(aAlpha * sparkle, 1.0, aHeartMix);',
        '',
        '  float heartScale = 1.0 + aHeartMix * 0.92;',
        '  float heartDistNorm = mix(1.0, clamp(dist / 17.5, 0.42, 1.0), aHeartMix);',
        '  float pointSize = aSize * heartScale * heartDistNorm * (215.0 / dist) * uPixelRatio;',
        '  gl_PointSize = clamp(pointSize, 1.8, 46.0 * uPixelRatio);',
        '  gl_Position = projectionMatrix * mvPos;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uFogColor;',
        'uniform float uFogDensity;',
        'uniform vec3 uPinkSnowColor;',
        'varying float vAlpha;',
        'varying float vHeartMix;',
        'varying float vWarmth;',
        'varying float vBokeh;',
        'varying float vSeed;',
        'varying float vPink;',
        'varying float vFogDepth;',
        '',
        'void main() {',
        '  vec2 p = gl_PointCoord - vec2(0.5);',
        '  float r = length(p);',
        '  if (r > 0.5) discard;',
        '',
        '  float softDisc = exp(-r * r * mix(14.0, 7.2, vBokeh));',
        '  float core = smoothstep(0.26, 0.0, r);',
        '  float angle = atan(p.y, p.x) + vSeed;',
        '  float crystal = (0.5 + 0.5 * cos(angle * 6.0)) * smoothstep(0.45, 0.08, r) * (1.0 - vBokeh) * 0.14;',
        '  float shape = clamp(softDisc + core * 0.42 + crystal, 0.0, 1.0);',
        '',
        '  vec3 coolSnow = mix(vec3(0.84, 0.92, 1.0), uPinkSnowColor, vPink * 0.68);',
        '  vec3 cabinSnow = vec3(1.0, 0.84, 0.58);',
        '  vec3 baseCol = mix(coolSnow, cabinSnow, vWarmth * 0.78);',
        '',
        '  vec3 heartOuter = vec3(1.0, 0.64, 0.74);',
        '  vec3 heartCore  = vec3(1.0, 0.95, 0.88);',
        '  vec3 heartCol = mix(heartOuter, heartCore, smoothstep(0.38, 0.04, r));',
        '  vec3 finalCol = mix(baseCol, heartCol, vHeartMix);',
        '',
        '  float fogFactor = exp(-pow(uFogDensity * vFogDepth * 0.8, 2.0));',
        '  float finalAlpha = shape * vAlpha * mix(fogFactor, 1.0, vHeartMix * 0.92);',
        '',
        '  gl_FragColor = vec4(finalCol, finalAlpha);',
        '}'
      ].join('\n')
    });

    var snowPoints = new THREE.Points(snowGeo, snowMat);
    snowPoints.frustumCulled = false;
    scene.add(snowPoints);

    /* --------------------------------------------------------------------
       L. Long-Press Swirling Snow Vortex Aura & State
       -------------------------------------------------------------------- */
    var vortexCoreSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softMoonHaloTex,
        color: 0xffdfbe,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    vortexCoreSprite.scale.set(1, 1, 1);
    vortexCoreSprite.visible = false;
    scene.add(vortexCoreSprite);

    var vortexState = {
      active: false,
      holdDuration: 0,
      center: new THREE.Vector3(),
      strength: 0,
      count: 0,
      indices: null,
      angles: null,
      radii: null,
      speeds: null,
      zOffsets: null
    };

    /* --------------------------------------------------------------------
       M. Click / Tap Glowing Snowflake Heart Choreography
       -------------------------------------------------------------------- */
    var activeHearts = [];
    var MAX_CONCURRENT_HEARTS = 3;
    var nextHeartId = 1;
    var lastTapActionMs = 0;

    var raycaster = new THREE.Raycaster();
    var ndcVec = new THREE.Vector2();
    var camForward = new THREE.Vector3();
    var camRight = new THREE.Vector3();
    var camUp = new THREE.Vector3();
    var planePoint = new THREE.Vector3();
    var dynamicPlane = new THREE.Plane();
    var intersectPoint = new THREE.Vector3();
    var projScratch = new THREE.Vector3();

    function projectClientToFocalPlane(clientX, clientY, outVec) {
      var rect = canvas.getBoundingClientRect();
      ndcVec.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      ndcVec.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

      var planeDist = 19.0;
      camera.getWorldDirection(camForward);
      planePoint.copy(camera.position).addScaledVector(camForward, planeDist);
      dynamicPlane.setFromNormalAndCoplanarPoint(camForward, planePoint);

      raycaster.setFromCamera(ndcVec, camera);
      if (!raycaster.ray.intersectPlane(dynamicPlane, outVec)) {
        return false;
      }

      // Keep hearts, vortices & pointer trails above the snow terrain near the bottom of the screen
      var planeHitDist = outVec.distanceTo(camera.position);
      var groundHits = raycaster.intersectObject(terrainMesh, false);
      if (groundHits.length > 0 && groundHits[0].distance < planeHitDist) {
        var safeDist = Math.max(4.6, groundHits[0].distance * 0.64);
        outVec.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, safeDist);
      }
      return true;
    }

    function triggerMoonReaction() {
      ui.recordInteraction();
      moonPulseAge = 0;
      launchShootingStar(true);
      // Emit subtle silver lunar shimmer near the moon
      for (var k = 0; k < 10; k++) {
        var ang = Math.random() * Math.PI * 2;
        var sp = 1.6 + Math.random() * 2.8;
        emitSpark(
          moonGroup.position.x + Math.cos(ang) * 4.5,
          moonGroup.position.y + Math.sin(ang) * 4.5,
          moonGroup.position.z + 2,
          Math.cos(ang) * sp,
          Math.sin(ang) * sp,
          0,
          1.4 + Math.random() * 1.0,
          1.0 + Math.random() * 0.5,
          0.0
        );
      }
    }

    function triggerCabinReaction() {
      ui.recordInteraction();
      cabinWarmthBurst = 1.0;
      cabinRippleAge = 0;

      // Extra cozy rising hearth embers curling up from the chimney
      for (var k = 0; k < 24; k++) {
        emitSpark(
          chimneyTopWorld.x + (Math.random() - 0.5) * 0.4,
          chimneyTopWorld.y + Math.random() * 0.4,
          chimneyTopWorld.z + (Math.random() - 0.5) * 0.4,
          (Math.random() - 0.25) * 1.4,
          1.2 + Math.random() * 1.9,
          (Math.random() - 0.5) * 0.9,
          0.42 + Math.random() * 0.42,
          1.6 + Math.random() * 1.4,
          0.95
        );
      }
      // Refresh several chimney smoke puffs so an extra warm plume rises
      for (var sm = 0; sm < Math.min(5, smokePuffs.length); sm++) {
        smokePuffs[sm].age = sm * 0.25;
      }
    }

    function triggerDedicatedStarReaction(clientX, clientY) {
      ui.recordInteraction();
      starClickPulseAge = 0;
      ui.showStarMessage(clientX, clientY);
      for (var k = 0; k < 8; k++) {
        var ang = (k / 8) * Math.PI * 2 + Math.random() * 0.35;
        var sp = 1.4 + Math.random() * 2.1;
        emitSpark(
          dedicatedStarGroup.position.x + Math.cos(ang) * 1.8,
          dedicatedStarGroup.position.y + Math.sin(ang) * 1.8,
          dedicatedStarGroup.position.z + 1.5,
          Math.cos(ang) * sp,
          Math.sin(ang) * sp,
          0,
          1.2 + Math.random() * 0.7,
          0.95 + Math.random() * 0.45,
          0.72
        );
      }
    }

    function startVortexAtClientPos(clientX, clientY) {
      if (!projectClientToFocalPlane(clientX, clientY, vortexState.center)) {
        return false;
      }

      var desired = Math.min(155, Math.floor(activeSnowCount * 0.2));
      var candidates = [];
      for (var i = 0; i < activeSnowCount; i++) {
        if (particleOwner[i] !== -1) continue;
        var px = snowPositions[i * 3];
        var py = snowPositions[i * 3 + 1];
        var pz = snowPositions[i * 3 + 2];
        projScratch.set(px, py, pz).project(camera);
        if (projScratch.z > 1.0 || projScratch.z < -1.0) continue;
        var sdx = projScratch.x - ndcVec.x;
        var sdy = projScratch.y - ndcVec.y;
        candidates.push({ index: i, score: sdx * sdx + sdy * sdy + Math.abs(pz - vortexState.center.z) * 0.008 });
      }
      candidates.sort(function (a, b) {
        return a.score - b.score;
      });

      var count = Math.min(desired, candidates.length);
      if (count < 20) return false;

      var indices = new Uint16Array(count);
      var angles = new Float32Array(count);
      var radii = new Float32Array(count);
      var speeds = new Float32Array(count);
      var zOffsets = new Float32Array(count);

      for (var k = 0; k < count; k++) {
        var idx = candidates[k].index;
        particleOwner[idx] = -2; // Claimed by swirling snow vortex
        indices[k] = idx;
        // 3 spiral arms radiating cleanly from a luminous core
        var arm = k % 3;
        var tFrac = k / count;
        angles[k] = (arm / 3) * Math.PI * 2 + tFrac * Math.PI * 3.2 + (Math.random() - 0.5) * 0.25;
        radii[k] = 0.65 + Math.pow(tFrac, 0.72) * 2.75 + (Math.random() - 0.5) * 0.25;
        speeds[k] = 2.6 + (1.0 - tFrac) * 2.4;
        zOffsets[k] = (Math.random() - 0.5) * 0.7;
      }

      vortexState.active = true;
      vortexState.holdDuration = 0;
      vortexState.strength = 0;
      vortexState.count = count;
      vortexState.indices = indices;
      vortexState.angles = angles;
      vortexState.radii = radii;
      vortexState.speeds = speeds;
      vortexState.zOffsets = zOffsets;
      return true;
    }

    function releaseVortexBurst() {
      if (!vortexState.active) return;
      ui.recordInteraction();
      var cx = vortexState.center.x;
      var cy = vortexState.center.y;
      var cz = vortexState.center.z;

      spawnTapRipple(vortexState.center, 0xffe4c4, 8.8);

      camera.getWorldDirection(camForward);
      camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();

      // Release all claimed vortex snowflakes into a radiant spiral starlight blossom
      for (var k = 0; k < vortexState.count; k++) {
        var idx = vortexState.indices[k];
        particleOwner[idx] = -1;
        var ang = vortexState.angles[k];
        var cosA = Math.cos(ang);
        var sinA = Math.sin(ang);
        var radialSpeed = 2.8 + Math.random() * 3.4;
        var swirlSpeed = 1.6 + Math.random() * 1.4;
        var vx = (camRight.x * cosA + camUp.x * sinA) * radialSpeed + (-camRight.x * sinA + camUp.x * cosA) * swirlSpeed;
        var vy = (camRight.y * cosA + camUp.y * sinA) * radialSpeed + (-camRight.y * sinA + camUp.y * cosA) * swirlSpeed + 0.4;
        var vz = (camRight.z * cosA + camUp.z * sinA) * radialSpeed + (Math.random() - 0.5) * 1.2;
        windVelX[idx] = vx;
        windVelY[idx] = vy;
        windVelZ[idx] = vz;
        snowHeartMix[idx] = 0.92;
      }

      for (var s = 0; s < 26; s++) {
        var sAng = (s / 26) * Math.PI * 2 + Math.random() * 0.2;
        var speed = 2.4 + Math.random() * 3.2;
        var svx = (camRight.x * Math.cos(sAng) + camUp.x * Math.sin(sAng)) * speed;
        var svy = (camRight.y * Math.cos(sAng) + camUp.y * Math.sin(sAng)) * speed;
        var svz = (camRight.z * Math.cos(sAng) + camUp.z * Math.sin(sAng)) * speed;
        emitSpark(cx, cy, cz, svx, svy, svz, 0.55 + Math.random() * 0.38, 1.2 + Math.random() * 0.65, 0.55);
      }

      vortexState.active = false;
      vortexState.holdDuration = 0;
      vortexState.count = 0;
      vortexState.indices = null;
    }

    function spawnHeartAtClientPos(clientX, clientY) {
      ui.recordInteraction();

      if (!projectClientToFocalPlane(clientX, clientY, intersectPoint)) {
        return;
      }

      var distRatio = Math.max(0.32, Math.min(1.0, intersectPoint.distanceTo(camera.position) / 19.0));

      // Immediate tactile ripple right where the user tapped
      spawnTapRipple(intersectPoint, 0xffd2dc, 6.2 * distRatio);

      var aspect = window.innerWidth / Math.max(1, window.innerHeight);
      var heartRadius = (aspect < 0.85 ? 2.25 : 2.75) * distRatio;

      camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();

      if (activeHearts.length >= MAX_CONCURRENT_HEARTS) {
        var oldest = activeHearts[0];
        if (oldest.age < 2.9) {
          oldest.age = 2.9;
        }
      }

      var desiredCount = Math.min(preset.heartParticles, Math.floor(activeSnowCount * 0.34));
      var candidates = [];

      for (var i = 0; i < activeSnowCount; i++) {
        if (particleOwner[i] !== -1) continue;
        var px = snowPositions[i * 3];
        var py = snowPositions[i * 3 + 1];
        var pz = snowPositions[i * 3 + 2];

        projScratch.set(px, py, pz).project(camera);
        if (projScratch.z > 1.0 || projScratch.z < -1.0) continue;

        var sdx = projScratch.x - ndcVec.x;
        var sdy = projScratch.y - ndcVec.y;
        var screenDistSq = sdx * sdx + sdy * sdy;
        var dzWeight = Math.abs(pz - intersectPoint.z) * 0.01;
        candidates.push({ index: i, score: screenDistSq + dzWeight });
      }

      candidates.sort(function (a, b) {
        return a.score - b.score;
      });

      var count = Math.min(desiredCount, candidates.length);
      if (count < 24) return;

      var heartId = nextHeartId++;
      var indices = new Uint16Array(count);
      var startPos = new Float32Array(count * 3);
      var targetOffset = new Float32Array(count * 3);
      var swirlAngle = new Float32Array(count);
      var disperseDelay = new Float32Array(count);
      var disperseDir = new Float32Array(count * 3);

      var heartScale = heartRadius / 16.5;

      for (var k = 0; k < count; k++) {
        var idx = candidates[k].index;
        particleOwner[idx] = heartId;
        indices[k] = idx;

        startPos[k * 3] = snowPositions[idx * 3];
        startPos[k * 3 + 1] = snowPositions[idx * 3 + 1];
        startPos[k * 3 + 2] = snowPositions[idx * 3 + 2];

        var isContour = k < count * 0.82;
        var t = isContour
          ? (k / (count * 0.82)) * Math.PI * 2 + (Math.random() - 0.5) * 0.025
          : Math.random() * Math.PI * 2;
        var fillFactor = isContour
          ? 0.98 + Math.random() * 0.045
          : 0.24 + Math.sqrt(Math.random()) * 0.68;

        var sinT = Math.sin(t);
        var localX = 16 * sinT * sinT * sinT * fillFactor * heartScale;
        var localY = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * fillFactor * heartScale;
        var localZ = (Math.random() - 0.5) * (isContour ? 0.35 : 0.75) * distRatio;

        var ox = camRight.x * localX + camUp.x * localY + camForward.x * localZ;
        var oy = camRight.y * localX + camUp.y * localY + camForward.y * localZ;
        var oz = camRight.z * localX + camUp.z * localY + camForward.z * localZ;

        targetOffset[k * 3] = ox;
        targetOffset[k * 3 + 1] = oy;
        targetOffset[k * 3 + 2] = oz;

        swirlAngle[k] = (Math.random() > 0.5 ? 1 : -1) * (0.45 + Math.random() * 0.7);
        disperseDelay[k] = Math.random() * 0.42;

        var len = Math.max(0.25, Math.sqrt(ox * ox + oy * oy));
        disperseDir[k * 3] = (ox / len) * (1.2 + Math.random() * 1.4) + 0.5;
        disperseDir[k * 3 + 1] = (oy / len) * (0.9 + Math.random() * 1.2) + 0.4;
        disperseDir[k * 3 + 2] = (Math.random() - 0.5) * 1.3;
      }

      var auraSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: heartAuraTex,
          color: 0xffb8cc,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      auraSprite.position.copy(intersectPoint).addScaledVector(camForward, 0.22 * distRatio);
      auraSprite.scale.set(heartRadius * 3.2, heartRadius * 3.0, 1);
      scene.add(auraSprite);

      activeHearts.push({
        id: heartId,
        age: 0,
        center: intersectPoint.clone(),
        radius: heartRadius,
        count: count,
        indices: indices,
        startPos: startPos,
        targetOffset: targetOffset,
        swirlAngle: swirlAngle,
        disperseDelay: disperseDelay,
        disperseDir: disperseDir,
        auraSprite: auraSprite
      });

      window.setTimeout(function () {
        bgmCtrl.playHeartChime();
      }, 220);
    }

    function handleSceneTap(clientX, clientY) {
      var nowMs = performance.now();
      if (nowMs - lastTapActionMs < 240) return;
      lastTapActionMs = nowMs;

      var rect = canvas.getBoundingClientRect();
      ndcVec.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      ndcVec.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(ndcVec, camera);

      // 1. Did user tap the dedicated breathing star?
      if (raycaster.intersectObject(dedicatedStarHitMesh, false).length > 0) {
        triggerDedicatedStarReaction(clientX, clientY);
        return;
      }
      // 2. Did user tap the full moon?
      if (raycaster.intersectObject(moonHitMesh, false).length > 0) {
        triggerMoonReaction();
        return;
      }
      // 3. Did user tap the cozy wooden cabin?
      if (raycaster.intersectObject(cabinHitMesh, false).length > 0) {
        triggerCabinReaction();
        return;
      }
      // 4. Otherwise, gather nearby snowflakes into a glowing heart!
      spawnHeartAtClientPos(clientX, clientY);
    }

    function updateHearts(dt, elapsed) {
      var gatherDur = 1.1;
      var holdEnd = 2.95;
      var totalDur = 4.9;

      for (var h = activeHearts.length - 1; h >= 0; h--) {
        var heart = activeHearts[h];
        heart.age += dt;
        var age = heart.age;

        var floatY = Math.sin(age * 1.65) * 0.14;
        var beatPhase = (age - gatherDur) * 3.8;
        var beat = age > gatherDur && age < holdEnd + 0.3
          ? (Math.pow(Math.max(0, Math.sin(beatPhase)), 6) * 0.052 +
             Math.pow(Math.max(0, Math.sin(beatPhase - 0.72)), 8) * 0.034)
          : 0;
        var pulseScale = 1.0 + beat;

        var auraAlpha = 0;
        if (age < gatherDur) {
          auraAlpha = smoothstep(0.22, gatherDur, age) * 0.42;
        } else if (age < holdEnd) {
          auraAlpha = 0.42 + beat * 1.5;
        } else {
          auraAlpha = (1.0 - smoothstep(holdEnd, totalDur - 0.3, age)) * 0.42;
        }
        heart.auraSprite.material.opacity = Math.max(0, auraAlpha);
        heart.auraSprite.position.y = heart.center.y + 0.1 + floatY;
        var aScale = heart.radius * (3.0 + beat * 4.5);
        heart.auraSprite.scale.set(aScale, aScale * 0.94, 1);

        for (var k = 0; k < heart.count; k++) {
          var idx = heart.indices[k];
          var i3 = idx * 3;
          var k3 = k * 3;

          var tx = heart.center.x + heart.targetOffset[k3] * pulseScale;
          var ty = heart.center.y + floatY + heart.targetOffset[k3 + 1] * pulseScale;
          var tz = heart.center.z + heart.targetOffset[k3 + 2];

          if (age < gatherDur) {
            var p = age / gatherDur;
            var ease = 1.0 - Math.pow(1.0 - p, 3.0);
            var sx = heart.startPos[k3];
            var sy = heart.startPos[k3 + 1];
            var sz = heart.startPos[k3 + 2];

            var lx = sx + (tx - sx) * ease;
            var ly = sy + (ty - sy) * ease;
            var lz = sz + (tz - sz) * ease;

            var arc = Math.sin(p * Math.PI) * (1.0 - ease * 0.45);
            var dx = lx - heart.center.x;
            var dy = ly - heart.center.y;
            var ang = heart.swirlAngle[k] * arc * 0.42;
            var cosA = Math.cos(ang);
            var sinA = Math.sin(ang);

            snowPositions[i3] = heart.center.x + dx * cosA - dy * sinA;
            snowPositions[i3 + 1] = heart.center.y + dx * sinA + dy * cosA;
            snowPositions[i3 + 2] = lz;

            snowHeartMix[idx] = smoothstep(0.06, 0.88, p);
          } else if (age < holdEnd) {
            var shimmerX = Math.sin(elapsed * 2.4 + snowSeeds[idx]) * 0.035;
            var shimmerY = Math.cos(elapsed * 2.1 + snowSeeds[idx]) * 0.035;
            snowPositions[i3] = tx + shimmerX;
            snowPositions[i3 + 1] = ty + shimmerY;
            snowPositions[i3 + 2] = tz;
            snowHeartMix[idx] = 1.0;
          } else {
            var localAge = age - holdEnd - heart.disperseDelay[k];
            if (localAge <= 0) {
              snowPositions[i3] = tx;
              snowPositions[i3 + 1] = ty;
              snowPositions[i3 + 2] = tz;
              snowHeartMix[idx] = 1.0;
            } else {
              var dp = Math.min(1.0, localAge / (totalDur - holdEnd - heart.disperseDelay[k] + 0.01));
              var driftEase = 1.0 - Math.pow(1.0 - dp, 2.0);
              var gravityDrop = dp * dp * fallSpeed[idx] * 1.45;

              snowPositions[i3] = tx + heart.disperseDir[k3] * driftEase * 1.85;
              snowPositions[i3 + 1] = ty + heart.disperseDir[k3 + 1] * driftEase * 1.35 - gravityDrop;
              snowPositions[i3 + 2] = tz + heart.disperseDir[k3 + 2] * driftEase * 1.25;

              snowHeartMix[idx] = 1.0 - smoothstep(0.05, 0.85, dp);
            }
          }
        }

        if (age >= totalDur) {
          for (var r = 0; r < heart.count; r++) {
            var rIdx = heart.indices[r];
            particleOwner[rIdx] = -1;
            snowHeartMix[rIdx] = 0;
            windVelX[rIdx] = heart.disperseDir[r * 3] * 0.35;
            windVelY[rIdx] = heart.disperseDir[r * 3 + 1] * 0.15;
          }
          scene.remove(heart.auraSprite);
          heart.auraSprite.material.dispose();
          activeHearts.splice(h, 1);
        }
      }
    }

    /* --------------------------------------------------------------------
       N. Pointer Parallax, Snow Wake Trail, Long-Press Vortex & Object Hover
       -------------------------------------------------------------------- */
    var pointerTarget = { x: 0, y: 0 };
    var pointerSmooth = { x: 0, y: 0 };
    var pointerVel = { x: 0, y: 0 };
    var lastPointerNdc = { x: 0, y: 0, active: false };
    var pointerWorldPos = new THREE.Vector3(0, 4, 5);
    var trailScratch = new THREE.Vector3();
    var pointerDownInfo = null;
    var longPressTimer = null;
    var suppressNextClick = false;
    var hoveringStar = false;
    var hoveringMoon = false;
    var hoveringCabin = false;
    var lastTrailEmitMs = 0;

    function isInteractiveUiTarget(target) {
      return !!(target && target.closest && target.closest('#music-btn'));
    }

    function cancelLongPressTimer() {
      if (longPressTimer) {
        window.clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    }

    function updatePointerState(clientX, clientY, allowTrail) {
      var rect = canvas.getBoundingClientRect();
      var nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      var ny = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

      pointerTarget.x = Math.max(-1, Math.min(1, nx));
      pointerTarget.y = Math.max(-1, Math.min(1, ny));

      var moveMag = 0;
      if (lastPointerNdc.active) {
        var dvx = Math.max(-0.26, Math.min(0.26, nx - lastPointerNdc.x));
        var dvy = Math.max(-0.26, Math.min(0.26, ny - lastPointerNdc.y));
        moveMag = Math.sqrt(dvx * dvx + dvy * dvy);
        pointerVel.x = pointerVel.x * 0.5 + dvx * 24.0;
        pointerVel.y = pointerVel.y * 0.5 + dvy * 20.0;
      }
      lastPointerNdc.x = nx;
      lastPointerNdc.y = ny;
      lastPointerNdc.active = true;

      if (projectClientToFocalPlane(clientX, clientY, trailScratch)) {
        pointerWorldPos.copy(trailScratch);

        if (vortexState.active) {
          vortexState.center.lerp(trailScratch, 0.35);
        }

        // Emit delicate shimmering frost-stardust wake along pointer/finger stroke
        var nowMs = performance.now();
        if (allowTrail && moveMag > 0.004 && nowMs - lastTrailEmitMs > 28) {
          lastTrailEmitMs = nowMs;
          var count = moveMag > 0.03 ? 2 : 1;
          for (var t = 0; t < count; t++) {
            emitSpark(
              trailScratch.x + (Math.random() - 0.5) * 0.45,
              trailScratch.y + (Math.random() - 0.5) * 0.45,
              trailScratch.z + (Math.random() - 0.5) * 0.6,
              pointerVel.x * 0.14 + (Math.random() - 0.5) * 0.45,
              pointerVel.y * 0.12 + (Math.random() - 0.5) * 0.45,
              (Math.random() - 0.5) * 0.35,
              0.34 + Math.random() * 0.32,
              0.75 + Math.random() * 0.55,
              Math.random() < 0.3 ? 0.35 : 0.0
            );
          }
        }
      }

      // Check subtle hover glow on Dedicated Star, Moon & Cabin
      ndcVec.set(nx, ny);
      raycaster.setFromCamera(ndcVec, camera);
      hoveringStar = raycaster.intersectObject(dedicatedStarHitMesh, false).length > 0;
      hoveringMoon = !hoveringStar && raycaster.intersectObject(moonHitMesh, false).length > 0;
      hoveringCabin = !hoveringStar && !hoveringMoon && raycaster.intersectObject(cabinHitMesh, false).length > 0;
    }

    stage.addEventListener('pointermove', function (e) {
      updatePointerState(e.clientX, e.clientY, true);

      if (pointerDownInfo && !vortexState.active) {
        var mdx = e.clientX - pointerDownInfo.x;
        var mdy = e.clientY - pointerDownInfo.y;
        if (mdx * mdx + mdy * mdy > 28 * 28) {
          cancelLongPressTimer();
        }
      }
    }, { passive: true });

    stage.addEventListener('pointerdown', function (e) {
      if (isInteractiveUiTarget(e.target)) return;
      updatePointerState(e.clientX, e.clientY, false);

      pointerDownInfo = {
        x: e.clientX,
        y: e.clientY,
        time: performance.now()
      };

      // Start long-press swirling snow vortex if user holds on open sky
      cancelLongPressTimer();
      var startX = e.clientX;
      var startY = e.clientY;
      longPressTimer = window.setTimeout(function () {
        if (!pointerDownInfo) return;
        if (hoveringStar || hoveringMoon || hoveringCabin) return;
        if (startVortexAtClientPos(startX, startY)) {
          suppressNextClick = true;
        }
      }, 320);
    }, { passive: true });

    function handlePointerEnd(e) {
      cancelLongPressTimer();

      if (vortexState.active) {
        releaseVortexBurst();
        pointerDownInfo = null;
        window.setTimeout(function () {
          suppressNextClick = false;
        }, 450);
        return;
      }

      if (!pointerDownInfo || isInteractiveUiTarget(e.target)) {
        pointerDownInfo = null;
        return;
      }

      var dx = e.clientX - pointerDownInfo.x;
      var dy = e.clientY - pointerDownInfo.y;
      var dtClick = performance.now() - pointerDownInfo.time;
      pointerDownInfo = null;

      if (dx * dx + dy * dy < 20 * 20 && dtClick < 750) {
        handleSceneTap(e.clientX, e.clientY);
      }
    }

    stage.addEventListener('pointerup', handlePointerEnd, { passive: true });
    stage.addEventListener('pointercancel', function () {
      cancelLongPressTimer();
      if (vortexState.active) releaseVortexBurst();
      pointerDownInfo = null;
    }, { passive: true });

    // Fallback click listener (deduped via lastTapActionMs & suppressNextClick)
    stage.addEventListener('click', function (e) {
      if (suppressNextClick || isInteractiveUiTarget(e.target)) return;
      handleSceneTap(e.clientX, e.clientY);
    });

    stage.addEventListener('pointerleave', function () {
      cancelLongPressTimer();
      if (vortexState.active) releaseVortexBurst();
      lastPointerNdc.active = false;
      hoveringStar = false;
      hoveringMoon = false;
      hoveringCabin = false;
      pointerTarget.x = 0;
      pointerTarget.y = 0;
    });

    /* --------------------------------------------------------------------
       O. Responsive Layout Framing (Desktop Landscape & Mobile Portrait)
       -------------------------------------------------------------------- */
    function updateResponsiveLayout() {
      var w = window.innerWidth;
      var h = Math.max(1, window.innerHeight);
      var aspect = w / h;

      camera.aspect = aspect;
      if (aspect < 0.78) {
        camera.fov = 56;
        cameraBasePos.set(1.25, 3.8, 28.5);
        cameraBaseLook.set(1.25, 5.6, -20.0);
        moonBasePos.set(-12.2, 53.0, -96.0);
        dedicatedStarBasePos.set(16.5, 51.5, -94.0);
      } else if (aspect < 1.15) {
        camera.fov = 49;
        cameraBasePos.set(0.8, 3.7, 26.5);
        cameraBaseLook.set(0.8, 5.3, -20.0);
        moonBasePos.set(-28.0, 42.5, -96.0);
        dedicatedStarBasePos.set(28.0, 42.0, -94.0);
      } else {
        camera.fov = 44;
        cameraBasePos.set(0.0, 3.6, 25.0);
        cameraBaseLook.set(0.0, 5.2, -20.0);
        moonBasePos.set(-44.0, 39.5, -96.0);
        dedicatedStarBasePos.set(44.0, 38.5, -94.0);
      }

      camera.updateProjectionMatrix();
      moonGroup.position.copy(moonBasePos);
      dedicatedStarGroup.position.copy(dedicatedStarBasePos);
      var moonDir = moonBasePos.clone().normalize();
      skyUniforms.uMoonDir.value.copy(moonDir);
      starUniforms.uMoonDir.value.copy(moonDir);

      var dpr = Math.min(window.devicePixelRatio || 1, preset.maxDpr);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h);
      snowUniforms.uPixelRatio.value = dpr;
      starUniforms.uPixelRatio.value = dpr;
      sparkUniforms.uPixelRatio.value = dpr;
      glintUniforms.uPixelRatio.value = dpr;
    }

    updateResponsiveLayout();
    window.addEventListener('resize', updateResponsiveLayout);

    /* --------------------------------------------------------------------
       P. Runtime Adaptive FPS Scaler for Smooth Mobile Performance
       -------------------------------------------------------------------- */
    var fpsFrames = 0;
    var fpsAccum = 0;
    var lowFpsStrikes = 0;
    var minAdaptiveSnow = 480;

    function monitorPerformance(dt) {
      fpsFrames++;
      fpsAccum += dt;
      if (fpsAccum >= 2.0) {
        var avgFps = fpsFrames / fpsAccum;
        if (avgFps < 36 && activeSnowCount > minAdaptiveSnow) {
          lowFpsStrikes++;
          if (lowFpsStrikes >= 2) {
            activeSnowCount = Math.max(minAdaptiveSnow, Math.floor(activeSnowCount * 0.76));
            snowGeo.setDrawRange(0, activeSnowCount);
            lowFpsStrikes = 0;
          }
        } else {
          lowFpsStrikes = 0;
        }
        fpsFrames = 0;
        fpsAccum = 0;
      }
    }

    /* --------------------------------------------------------------------
       Q. Main Animation Loop
       -------------------------------------------------------------------- */
    var clock = new THREE.Clock();
    var elapsed = 0;
    var animFrameId = 0;
    var isPaused = false;
    var lookTarget = new THREE.Vector3();

    var unlitBulbColor = new THREE.Color(0x1b2436);
    var litLanternCoreColor = new THREE.Color(0xffe6a0);
    var litPathLanternColor = new THREE.Color(0xffebb0);
    var litEaveBulbColor = new THREE.Color(0xfff0be);
    var litStringAColor = new THREE.Color(CONFIG.colors.stringLightA);
    var litStringBColor = new THREE.Color(CONFIG.colors.stringLightB);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        isPaused = true;
      } else {
        isPaused = false;
        clock.getDelta();
      }
    });

    function animate() {
      animFrameId = window.requestAnimationFrame(animate);
      if (isPaused) return;

      var dt = Math.min(clock.getDelta(), 0.05);
      elapsed += dt;
      monitorPerformance(dt);

      // Opening sequence: ~2.5s dim quiet snowy night -> 1.5s warm cabin glow -> title fade-in
      if (!prefersReducedMotion) {
        var openStart = CONFIG.opening.delaySec;
        var openDur = CONFIG.opening.fadeDurationSec;
        if (elapsed <= openStart) {
          cabinLightReveal = 0.0;
        } else if (elapsed < openStart + openDur) {
          var tOpen = (elapsed - openStart) / openDur;
          cabinLightReveal = tOpen * tOpen * (3.0 - 2.0 * tOpen);
        } else {
          cabinLightReveal = 1.0;
        }
        if (!titleRevealed && cabinLightReveal >= CONFIG.opening.titleRevealRatio) {
          titleRevealed = true;
          ui.revealTitle();
        }
      }
      hemiLight.intensity = 0.34 + 0.14 * cabinLightReveal;

      skyUniforms.uTime.value = elapsed;
      starUniforms.uTime.value = elapsed;
      snowUniforms.uTime.value = elapsed;
      glintUniforms.uTime.value = elapsed;

      // Occasional quiet natural shooting star in the starry sky
      if (elapsed >= nextAmbientMeteorTime) {
        launchShootingStar(false);
        nextAmbientMeteorTime = elapsed + 18 + Math.random() * 14;
      }
      updateShootingStars(dt);

      var lerpRate = 1.0 - Math.exp(-dt * 3.8);
      pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * lerpRate;
      pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * lerpRate;

      var velDecay = Math.exp(-dt * 4.2);
      pointerVel.x *= velDecay;
      pointerVel.y *= velDecay;

      // Subtle breathing camera motion + parallax (muted under prefers-reduced-motion)
      var motionScale = prefersReducedMotion ? 0.0 : 1.0;
      var breathX = (Math.sin(elapsed * 0.24) * 0.26 + Math.cos(elapsed * 0.15) * 0.13) * motionScale;
      var breathY = Math.sin(elapsed * 0.34 + 0.8) * 0.14 * motionScale;
      var breathZ = Math.cos(elapsed * 0.21) * 0.2 * motionScale;

      var parallaxX = pointerSmooth.x * 1.4 * motionScale;
      var parallaxY = pointerSmooth.y * 0.68 * motionScale;

      camera.position.set(
        cameraBasePos.x + breathX + parallaxX,
        cameraBasePos.y + breathY + parallaxY,
        cameraBasePos.z + breathZ
      );

      lookTarget.set(
        cameraBaseLook.x + pointerSmooth.x * 0.52 * motionScale + Math.sin(elapsed * 0.19) * 0.12 * motionScale,
        cameraBaseLook.y + pointerSmooth.y * 0.32 * motionScale + Math.cos(elapsed * 0.27) * 0.07 * motionScale,
        cameraBaseLook.z
      );
      camera.lookAt(lookTarget);

      // Smooth hover & burst responses on Dedicated Star, Moon and Cabin
      starHoverBoost += ((hoveringStar ? 1 : 0) - starHoverBoost) * (1 - Math.exp(-dt * 6));
      moonHoverBoost += ((hoveringMoon ? 1 : 0) - moonHoverBoost) * (1 - Math.exp(-dt * 6));
      cabinHoverBoost += ((hoveringCabin ? 1 : 0) - cabinHoverBoost) * (1 - Math.exp(-dt * 6));
      cabinWarmthBurst *= Math.exp(-dt * 1.15);

      var flicker =
        1.0 +
        Math.sin(elapsed * 1.9) * 0.04 +
        Math.sin(elapsed * 3.7 + 1.2) * 0.025 +
        Math.cos(elapsed * 5.8) * 0.015;
      var cabinEnergy = flicker * (1.0 + cabinHoverBoost * 0.16 + cabinWarmthBurst * 0.72);
      var revealedEnergy = cabinEnergy * cabinLightReveal;

      // Sync fireplace window glow, snow warm spill, footprint lighting & cabin point lights
      windowSharedUniforms.uTime.value = elapsed;
      windowSharedUniforms.uReveal.value = cabinLightReveal;
      windowSharedUniforms.uFireBoost.value = 1.0 + cabinHoverBoost * 0.18 + cabinWarmthBurst * 0.72;
      warmSpillUniforms.uReveal.value = cabinLightReveal;
      warmSpillUniforms.uBoost.value = 1.0 + cabinHoverBoost * 0.12 + cabinWarmthBurst * 0.55;
      footprintUniforms.uReveal.value = cabinLightReveal;

      cabinMainLight.intensity = 3.8 * revealedEnergy;
      cabinSideLight.intensity = 2.5 * revealedEnergy;
      lightBeamMat.uniforms.uIntensity.value = revealedEnergy;
      snowUniforms.uCabinBoost.value = cabinLightReveal * (1.0 + cabinWarmthBurst * 0.85);

      lanternCoreMat.color.copy(unlitBulbColor).lerp(litLanternCoreColor, cabinLightReveal);
      pathLanternBulbMat.color.copy(unlitBulbColor).lerp(litPathLanternColor, cabinLightReveal);
      bulbMat.color.copy(unlitBulbColor).lerp(litEaveBulbColor, cabinLightReveal);

      for (var gi = 0; gi < cabinGlowSprites.length; gi++) {
        var gs = cabinGlowSprites[gi];
        gs.material.opacity = Math.min(1.0, gs.userData.baseOpacity * (0.94 + cabinEnergy * 0.09 + cabinWarmthBurst * 0.32)) * cabinLightReveal;
        var sc = gs.userData.baseScale * (0.985 + cabinEnergy * 0.015 + cabinWarmthBurst * 0.2);
        gs.scale.set(sc, sc, 1);
      }

      // Delicate warm twinkle along roof eave fairy lights & path lantern
      for (var fli = 0; fli < fairyLightSprites.length; fli++) {
        var fls = fairyLightSprites[fli];
        var tw = 0.78 + 0.22 * Math.sin(elapsed * 2.1 + fls.userData.phase);
        fls.material.opacity = Math.min(0.95, (0.48 + cabinWarmthBurst * 0.32) * tw) * cabinLightReveal;
        var flSc = (0.62 + cabinWarmthBurst * 0.22) * (0.9 + tw * 0.14);
        fls.scale.set(flSc, flSc, 1);
      }

      // Cabin-to-cedar string lights alternating gently at the same brightness as eave lights
      var altEven = prefersReducedMotion ? 0.82 : (0.5 + 0.5 * Math.sin(elapsed * 1.9));
      var altOdd = prefersReducedMotion ? 0.82 : (1.0 - altEven);
      bulbMatA.color.copy(unlitBulbColor).lerp(litStringAColor, cabinLightReveal * (0.58 + 0.42 * altEven));
      bulbMatB.color.copy(unlitBulbColor).lerp(litStringBColor, cabinLightReveal * (0.58 + 0.42 * altOdd));
      for (var tsi = 0; tsi < treeStringLights.length; tsi++) {
        var tsl = treeStringLights[tsi];
        var phaseWave = prefersReducedMotion
          ? 0.82
          : (0.5 + 0.5 * Math.sin(elapsed * 1.9 + (tsl.isEven ? 0.0 : Math.PI) + tsl.offset * 0.35));
        var tsTw = 0.58 + 0.42 * phaseWave;
        tsl.halo.material.opacity = Math.min(0.92, (0.46 + cabinWarmthBurst * 0.3) * tsTw) * cabinLightReveal;
        var tsSc = (0.6 + cabinWarmthBurst * 0.2) * (0.86 + tsTw * 0.22);
        tsl.halo.scale.set(tsSc, tsSc, 1);
      }

      var lanternFlicker = 1.0 + Math.sin(elapsed * 2.4 + 0.7) * 0.06 + cabinWarmthBurst * 0.45;
      pathLanternLight.intensity = 1.65 * lanternFlicker * cabinLightReveal;
      pathLanternHalo.material.opacity = Math.min(0.95, 0.72 * lanternFlicker) * cabinLightReveal;
      var lSc = 2.85 * (0.96 + lanternFlicker * 0.05);
      pathLanternHalo.scale.set(lSc, lSc, 1);

      for (var wmi = 0; wmi < warmMotes.length; wmi++) {
        var wm = warmMotes[wmi];
        wm.sprite.position.set(
          wm.baseX + Math.sin(elapsed * wm.speed + wm.phase) * wm.amp,
          wm.baseY + Math.cos(elapsed * wm.speed * 0.8 + wm.phase) * wm.amp * 0.7,
          wm.baseZ + Math.sin(elapsed * wm.speed * 0.6 + wm.phase) * wm.amp * 0.6
        );
        wm.sprite.material.opacity =
          (0.28 + 0.34 * (0.5 + 0.5 * Math.sin(elapsed * 1.4 + wm.phase))) * (1.0 + cabinWarmthBurst * 0.4) * cabinLightReveal;
      }

      // Dedicated breathing star slow pulse + hover & click flare
      var starClickFlare = 0;
      if (starClickPulseAge < 1.35) {
        starClickPulseAge += dt;
        var spNorm = Math.min(1.0, starClickPulseAge / 1.35);
        starClickFlare = Math.sin(spNorm * Math.PI) * (1.0 - spNorm * 0.35);
      }
      var starBreath = prefersReducedMotion ? 0.5 : (0.5 + 0.5 * Math.sin(elapsed * 1.15));
      var starScale = (5.0 + starBreath * 1.35) * (1.0 + starHoverBoost * 0.16 + starClickFlare * 0.42);
      dedicatedStarSprite.scale.set(starScale, starScale, 1);
      dedicatedStarSprite.material.opacity = Math.min(1.0, 0.78 + starBreath * 0.2 + starHoverBoost * 0.12 + starClickFlare * 0.22);
      var starHaloSc = (12.8 + starBreath * 3.4) * (1.0 + starHoverBoost * 0.18 + starClickFlare * 0.45);
      dedicatedStarHalo.scale.set(starHaloSc, starHaloSc, 1);
      dedicatedStarHalo.material.opacity = Math.min(0.75, 0.2 + starBreath * 0.14 + starHoverBoost * 0.12 + starClickFlare * 0.28);

      // Expanding warm golden snow-ripple around cabin on click
      if (cabinRippleAge < 1.8) {
        cabinRippleAge += dt;
        var crp = cabinRippleAge / 1.8;
        if (crp >= 1.0) {
          cabinWarmRipple.material.opacity = 0;
        } else {
          var crEase = 1.0 - Math.pow(1.0 - crp, 2.4);
          var crScale = 4.0 + crEase * 18.0;
          cabinWarmRipple.scale.set(crScale, crScale, 1);
          cabinWarmRipple.material.opacity = (1.0 - crp) * (1.0 - crp) * 0.52;
        }
      }

      // Moon breathing halo + hover/click lunar ripple
      var moonEnergy = 1.0 + moonHoverBoost * 0.14;
      if (moonPulseAge < 1.6) {
        moonPulseAge += dt;
        var mp = moonPulseAge / 1.6;
        if (mp >= 1.0) {
          moonPulseRing.material.opacity = 0;
        } else {
          var mEase = 1.0 - Math.pow(1.0 - mp, 2.2);
          var mRingSc = 11.0 + mEase * 44.0;
          moonPulseRing.scale.set(mRingSc, mRingSc, 1);
          moonPulseRing.material.opacity = (1.0 - mp) * (1.0 - mp) * 0.58;
          moonEnergy += (1.0 - mp) * 0.32;
        }
      }

      var moonPulse = (1.0 + Math.sin(elapsed * 0.45) * 0.028) * moonEnergy;
      moonCorona.scale.set(17.5 * moonPulse, 17.5 * moonPulse, 1);
      moonMidHalo.material.opacity = Math.min(0.85, (0.41 + Math.sin(elapsed * 0.35 + 1.0) * 0.025) * moonEnergy);

      // Update long-press swirling snow vortex aura & spiral-orbit claimed snowflakes
      if (vortexState.active) {
        vortexState.holdDuration += dt;
        vortexState.strength = Math.min(1.0, vortexState.holdDuration / 0.55);
        var vDistRatio = Math.max(0.32, Math.min(1.0, vortexState.center.distanceTo(camera.position) / 19.0));
        vortexCoreSprite.visible = true;
        vortexCoreSprite.position.copy(vortexState.center);
        var vScale = (2.4 + vortexState.strength * 5.2 + Math.sin(elapsed * 6.0) * 0.28) * vDistRatio;
        vortexCoreSprite.scale.set(vScale, vScale, 1);
        vortexCoreSprite.material.opacity = vortexState.strength * 0.5;

        camera.getWorldDirection(camForward);
        camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
        camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();

        var orbitPull = 1.0 - Math.exp(-dt * 5.6);
        var pulseRing = 1.0 + Math.sin(elapsed * 4.5) * 0.06;
        for (var vk = 0; vk < vortexState.count; vk++) {
          var vIdx = vortexState.indices[vk];
          var vi3 = vIdx * 3;
          vortexState.angles[vk] += vortexState.speeds[vk] * dt;
          var vang = vortexState.angles[vk];
          var vrad = vortexState.radii[vk] * (0.85 + vortexState.strength * 0.25) * pulseRing * vDistRatio;
          var lx = Math.cos(vang) * vrad;
          var ly = Math.sin(vang) * vrad;
          var lz = vortexState.zOffsets[vk] * vDistRatio;

          var targetX = vortexState.center.x + camRight.x * lx + camUp.x * ly + camForward.x * lz;
          var targetY = vortexState.center.y + camRight.y * lx + camUp.y * ly + camForward.y * lz;
          var targetZ = vortexState.center.z + camRight.z * lx + camUp.z * ly + camForward.z * lz;

          snowPositions[vi3] += (targetX - snowPositions[vi3]) * orbitPull;
          snowPositions[vi3 + 1] += (targetY - snowPositions[vi3 + 1]) * orbitPull;
          snowPositions[vi3 + 2] += (targetZ - snowPositions[vi3 + 2]) * orbitPull;
          snowHeartMix[vIdx] += (0.92 - snowHeartMix[vIdx]) * Math.min(1, dt * 4.5);
        }

        if (Math.random() < 0.55) {
          var va = Math.random() * Math.PI * 2;
          var vr = (1.0 + Math.random() * 2.4) * vDistRatio;
          emitSpark(
            vortexState.center.x + camRight.x * Math.cos(va) * vr + camUp.x * Math.sin(va) * vr,
            vortexState.center.y + camRight.y * Math.cos(va) * vr + camUp.y * Math.sin(va) * vr,
            vortexState.center.z,
            (-camRight.x * Math.sin(va) + camUp.x * Math.cos(va)) * 2.2 * vDistRatio,
            (-camRight.y * Math.sin(va) + camUp.y * Math.cos(va)) * 2.2 * vDistRatio,
            0,
            0.44 + Math.random() * 0.28,
            0.6,
            0.48
          );
        }
      } else if (vortexCoreSprite.visible) {
        vortexCoreSprite.material.opacity *= Math.exp(-dt * 8.0);
        if (vortexCoreSprite.material.opacity < 0.01) {
          vortexCoreSprite.visible = false;
        }
      }

      var ambientWindX = 0.5 + Math.sin(elapsed * 0.28) * 0.32 + pointerSmooth.x * 0.42;
      var ambientWindZ = Math.cos(elapsed * 0.22) * 0.13;

      for (var sm = 0; sm < smokePuffs.length; sm++) {
        var puff = smokePuffs[sm];
        puff.age += dt;
        if (puff.age >= puff.life) puff.age = 0;
        var pNorm = puff.age / puff.life;
        var curlX = Math.sin(elapsed * 0.6 + puff.phase + pNorm * 3.0) * 0.36 * pNorm;
        var windPush = ambientWindX * puff.age * puff.driftSpeed * 1.22;
        puff.sprite.position.set(
          chimneyTopWorld.x + windPush + curlX,
          chimneyTopWorld.y + puff.age * puff.riseSpeed,
          chimneyTopWorld.z + Math.cos(elapsed * 0.45 + puff.phase) * 0.2 * pNorm
        );
        var puffScale = 0.58 + pNorm * 2.7;
        puff.sprite.scale.set(puffScale, puffScale * 0.85, 1);
        puff.sprite.material.opacity =
          smoothstep(0.0, 0.16, pNorm) * (1.0 - smoothstep(0.46, 1.0, pNorm)) * (0.22 + cabinWarmthBurst * 0.12);
      }

      // Occasional fuzzy chimney smoke heart (every 25-40s) curling gently upward then dissolving
      if (!prefersReducedMotion) {
        if (!smokeHeartState.active && elapsed >= smokeHeartState.nextTrigger && cabinLightReveal > 0.85) {
          smokeHeartState.active = true;
          smokeHeartState.age = 0;
        }
        if (smokeHeartState.active) {
          smokeHeartState.age += dt;
          var shDur = CONFIG.smokeHeart.durationSec;
          var shNorm = smokeHeartState.age / shDur;
          if (shNorm >= 1.0) {
            smokeHeartState.active = false;
            smokeHeartState.nextTrigger =
              elapsed +
              CONFIG.smokeHeart.minIntervalSec +
              Math.random() * (CONFIG.smokeHeart.maxIntervalSec - CONFIG.smokeHeart.minIntervalSec);
            for (var shReset = 0; shReset < smokeHeartSprites.length; shReset++) {
              smokeHeartSprites[shReset].visible = false;
              smokeHeartSprites[shReset].material.opacity = 0;
            }
          } else {
            var formEase = smoothstep(0.0, 0.38, shNorm);
            var dissolve = 1.0 - smoothstep(0.58, 1.0, shNorm);
            var driftX = ambientWindX * smokeHeartState.age * 0.32 + 0.25;
            var riseY = 0.55 + smokeHeartState.age * 0.62;
            var spread = 0.28 + formEase * 0.78 + Math.max(0, shNorm - 0.58) * 0.75;
            var puffBaseAlpha = smoothstep(0.0, 0.24, shNorm) * dissolve * 0.19;
            for (var shi = 0; shi < smokeHeartSprites.length; shi++) {
              var shS = smokeHeartSprites[shi];
              var shO = smokeHeartOffsets[shi];
              shS.visible = true;
              var wispX = Math.sin(elapsed * 0.9 + shO.phase) * 0.12 * shNorm;
              var wispY = Math.cos(elapsed * 0.8 + shO.phase) * 0.1 * shNorm;
              shS.position.set(
                chimneyTopWorld.x + driftX + (shO.x + shO.jitterX * shNorm) * spread + wispX,
                chimneyTopWorld.y + riseY + (shO.y + shO.jitterY * shNorm) * spread + wispY,
                chimneyTopWorld.z + Math.sin(shO.phase) * 0.18 * spread
              );
              var shSc = 0.62 + shNorm * 1.15;
              shS.scale.set(shSc, shSc * 0.9, 1);
              shS.material.opacity = puffBaseAlpha;
            }
          }
        }
      }

      for (var mi = 0; mi < mistLayers.length; mi++) {
        var ml = mistLayers[mi];
        ml.sprite.position.x += ml.speed * dt;
        if (ml.sprite.position.x > 42) ml.sprite.position.x = -42;
        ml.sprite.position.y = ml.baseY + Math.sin(elapsed * 0.22 + ml.phase) * 0.24;
      }

      updateTapRipples(dt);
      updateSparks(dt, ambientWindX);

      // Update free snowflakes: ambient drift + lively pointer swirl breeze
      var hasPointerGust = (pointerVel.x * pointerVel.x + pointerVel.y * pointerVel.y) > 0.002;
      var gustRadiusSq = 78.0;
      var damp = Math.exp(-dt * 2.15);

      for (var i = 0; i < activeSnowCount; i++) {
        if (particleOwner[i] !== -1) continue;

        var i3 = i * 3;
        var x = snowPositions[i3];
        var y = snowPositions[i3 + 1];
        var z = snowPositions[i3 + 2];

        if (snowHeartMix[i] > 0.001) {
          // Smoothly fade residual glow after vortex starlight release
          snowHeartMix[i] *= Math.exp(-dt * 1.35);
          if (snowHeartMix[i] < 0.004) snowHeartMix[i] = 0;
        }

        // Lively localized winter breeze & soft curl along cursor/finger movement
        if (hasPointerGust) {
          var dxW = x - pointerWorldPos.x;
          var dyW = y - pointerWorldPos.y;
          var dzW = (z - pointerWorldPos.z) * 0.45;
          var dSq = dxW * dxW + dyW * dyW + dzW * dzW;
          if (dSq < gustRadiusSq) {
            var falloff = 1.0 - dSq / gustRadiusSq;
            var strength = falloff * falloff * dt * 3.4;
            windVelX[i] += pointerVel.x * strength + (-dyW * 0.24 * falloff * dt);
            windVelY[i] += pointerVel.y * strength + (dxW * 0.22 * falloff * dt);
            windVelZ[i] += (Math.sin(elapsed * 2.4 + snowSeeds[i]) * 0.35) * falloff * dt;
          }
        }

        windVelX[i] *= damp;
        windVelY[i] *= damp;
        windVelZ[i] *= damp;

        var swayX = Math.sin(elapsed * swayFreq[i] + swayPhase[i]) * swayAmp[i];
        var swayZ = Math.cos(elapsed * swayFreq[i] * 0.78 + swayPhase[i]) * swayAmp[i] * 0.6;

        x += (ambientWindX + swayX + windVelX[i]) * dt;
        y += (-fallSpeed[i] + windVelY[i]) * dt;
        z += (ambientWindZ + swayZ + windVelZ[i]) * dt;

        if (y < SNOW_BOUNDS.minY) {
          y = SNOW_BOUNDS.maxY;
          x = SNOW_BOUNDS.minX + Math.random() * (SNOW_BOUNDS.maxX - SNOW_BOUNDS.minX);
          windVelX[i] = 0;
          windVelY[i] = 0;
          snowHeartMix[i] = 0;
        } else if (y > SNOW_BOUNDS.maxY + 2.0) {
          y = SNOW_BOUNDS.minY + 1.0;
        }
        if (x > SNOW_BOUNDS.maxX) x = SNOW_BOUNDS.minX;
        else if (x < SNOW_BOUNDS.minX) x = SNOW_BOUNDS.maxX;
        if (z > SNOW_BOUNDS.maxZ) z = SNOW_BOUNDS.minZ;
        else if (z < SNOW_BOUNDS.minZ) z = SNOW_BOUNDS.maxZ;

        snowPositions[i3] = x;
        snowPositions[i3 + 1] = y;
        snowPositions[i3 + 2] = z;
      }

      if (activeHearts.length > 0) {
        updateHearts(dt, elapsed);
      }

      snowPosAttr.needsUpdate = true;
      snowHeartAttr.needsUpdate = true;

      renderer.render(scene, camera);
    }

    animate();

    window.addEventListener('beforeunload', function () {
      window.cancelAnimationFrame(animFrameId);
      renderer.dispose();
    });
  }

  function bootApp() {
    initBgmPlayer();
    initSnowyNight();
  }

  window.__initSnowyNight = initSnowyNight;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootApp);
  } else {
    bootApp();
  }
})();
