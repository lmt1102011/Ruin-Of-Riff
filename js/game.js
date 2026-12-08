// SWORDSMAN_WEB — top-down: đi 4 hướng, chém, lướt + quái đơn giản.
// Asset gốc Ruin Of Rift. Nhân vật CHỈ lật trái/phải (ctx.scale(-1,1)), không xoay góc.
// Layer cố định: weapon -> body -> coat -> belt -> head (kiếm luôn dưới cùng, coat trên body).
'use strict';
(() => {
  const M = window.SPRITE_MANIFEST;
  const A = window.ARCHER_MANIFEST;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  const VIEW_W = 960, VIEW_H = 540, SCALE = 3;
  const ZOOM_BASE = 0.8, ZOOM_MIN = 0.62; // zoom động, mức vừa phải khi cung đã căng
  const SETTINGS_BUTTON = { x: 18, y: 18, size: 44 };
  const SETTINGS_PANEL = { x: 316, y: 154, w: 328, h: 232 };
  const SETTINGS_CLOSE = { x: 606, y: 166, w: 24, h: 24 };
  const VOLUME_SLIDER = { x: 374, y: 278, w: 212, h: 12 };
  const SETTINGS_EXIT = { x: 380, y: 326, w: 200, h: 42 };
  const STAGE_SUMMARY_PANEL = { x: 300, y: 128, w: 360, h: 284 };
  let zoom = ZOOM_BASE, seeW = VIEW_W / zoom, seeH = VIEW_H / zoom;
  const WORLD_W = 1920, WORLD_H = 1440;
  const SPEED = 240, ARCHER_SPEED = 300; // cung thủ đi nhanh hơn kiếm sĩ một chút
  const DASH_SPEED = 780, DASH_TIME = 0.16, DASH_CD = 0.6;
  const BOUND = { x0: 60, x1: WORLD_W - 60, y0: 150, y1: WORLD_H - 60 };
  if (M && M.anims && M.anims.idle) M.anims.idle.fps = 2.5;
  if (A && A.anims && A.anims.idle) A.anims.idle.fps = 2.5;
  const LAYER_ORDER = ['weapon', 'body', 'coat', 'belt', 'head'];
  const ATTACK_DUR = M.anims.attack.frames.length / M.anims.attack.fps;
  const ATTACK_CD = .35; // nghỉ sau khi chém xong mới chém tiếp (0.25–0.5s)
  const CHARGE_MAX = 1.75;                       // giữ chuột tối đa 1.75s -> damage x2
  const CHARGE_FRAME = M.anims.attack.frames[1]; // player + kiếm đứng ở frame TRƯỚC frame chém (frame 1) lúc sạc
  const ATTACK_START_FRAME = 1;                  // đòn chém luôn chạy từ frame 1, không lùi về frame 0
  const REST_WEAPON = CHARGE_FRAME;              // kiếm nghỉ cũng dùng frame 1 -> không nhảy về frame 0
  const HOLD_THRESHOLD = .09;                    // quá ngưỡng này mới tính là GIỮ (sạc), dưới là CLICK (chém luôn)
  const HIT_FROM = 0.07, HIT_TO = 0.34; // frame 1..5 — đúng đoạn vệt chém
  const PLAYER_R = 17;
  const PLAYER_H = 52; // hitbox kéo xuống gần chân để quái có thể đánh trúng
  const HIT_MASKS = Object.create(null); // mỗi frame attack: các điểm pixel của kiếm (offset tính từ chân player)
  // Hợp bbox alpha của 6 frame effect (64x64): vệt đi từ dưới-trái (frame 0) lên trên-phải (frame 5).
  const FX_UNION = { x0: 5, x1: 54, y0: 0, y1: 62 };
  const SLASH_LIFE = .3;   // chạy đủ 6 frame effect + mờ dần trên quái (nhanh hơn)

  // Cung thủ — asset "archer attack" 0..11: 0..1 lấy cung, 2..8 kéo căng, 9..11 buông.
  const ARCHER_FPS = A.anims.attack.fps;
  const ARCHER_ATTACK_DUR = A.anims.attack.frames.length / ARCHER_FPS;
  const ARCHER_DRAW_FRAME = 8;                       // frame căng cung tối đa
  const ARCHER_DRAW_HOLD = ARCHER_DRAW_FRAME / ARCHER_FPS; // 0.5s — từ đây mới bắt đầu zoom
  const ARROW_FIRE_AT = 9 / ARCHER_FPS;              // buông tên lúc sang frame 9
  const STOW_RETURN = 0.15;  // bắn xong: xoay cung về gốc nhanh trong 0.15s
  const STOW_FPS = 20;       // xong thì chạy tiếp 2→1→0, không khựng lại
  const STOW_DUR = STOW_RETURN + 3 / STOW_FPS; // 0.3s tổng: 0.15s xoay + 0.15s thu
  const ARCHER_TOP_ORDER = ['body', 'coat', 'belt', 'head', 'weapon']; // lúc giương/bắn: cung TRÊN CÙNG
  const ARROW_MIN_RANGE = 320, ARROW_MAX_RANGE = 900, ARROW_SPEED = 1700;
  const STUCK_ARROW_LIFE = 2.5; // mũi tên cắm trên quái: tự mờ dần rồi biến mất sau 2.5s
  const STICK_MIN = 6; // click nhanh: cắm nông
  // Mũi tên được tách thẳng từ weapon.png frame 8 (chỉ lấy phần trắng của tên).
  const ARROW_SRC = { x: 67, y: 52, w: 22, h: 3 };
  const ARROW_W = ARROW_SRC.w * SCALE, ARROW_H = ARROW_SRC.h * SCALE;
  const STICK_MAX = ARROW_W * 2.75 / 4; // sạc tối đa: cắm sâu 2,75/4 chiều dài tên (~45px)
  // Đúng vị trí mũi tên đã căng trong cung, tính theo anchor của asset (chân nhân vật = 0).
  const ARROW_NOCK_X = (ARROW_SRC.x - M.crop.x - M.anchor.x) * SCALE;              // -15
  const ARROW_TIP_X = (ARROW_SRC.x + ARROW_SRC.w - M.crop.x - M.anchor.x) * SCALE;  // 48
  const ARROW_BOW_X = (ARROW_NOCK_X + ARROW_TIP_X) / 2;                             // 16.5
  const ARROW_BOW_Y = (ARROW_SRC.y + 1 - M.crop.y - M.anchor.y) * SCALE;            // -78
  // Tâm xoay của RIÊNG cây cung: ngay dây cung (source x=75), người vẫn đứng thẳng.
  const BOW_PIVOT_X = (75 - M.crop.x - M.anchor.x) * SCALE;                            // 9
  const BOW_PIVOT_Y = ARROW_BOW_Y;                                                     // -78
  const zoomFromHold = t => clamp((t - ARCHER_DRAW_HOLD) / (CHARGE_MAX - ARCHER_DRAW_HOLD), 0, 1);

  const MONSTER_SPRITES = {
    slime: {
      animations: {
        idle: ['assets/sprites/monster/slime/idle/0/body.png'],
        walk: [0, 1, 2, 3, 4].map(i => `assets/sprites/monster/slime/walk/${i}/body.png`),
      },
      anchor: { x: 32, y: 56 },
      w: 64, h: 64,
    },
    bat: {
      animations: {
        fly: [0, 1, 2, 3].map(i => `assets/sprites/monster/bat/fly/${i}/body.png`),
        attack: [0, 1, 2, 3, 4, 5].map(i => `assets/sprites/monster/bat/attack/${i}/body.png`),
      },
      anchor: { x: 32, y: 49 },
      w: 64, h: 64,
    },
    goblin: {
      animations: {
        idle: ['assets/sprites/monster/goblin/idle/0/body.png'],
        walk: [0, 1, 2, 3, 4, 5].map(i => `assets/sprites/monster/goblin/walk/${i}/body.png`), // frame 6 tr?ng t? th? idle n?n b? kh?i walk
        attack: [0, 1, 2, 3].map(i => `assets/sprites/monster/goblin/attack/${i}/body.png`),
      },
      anchor: { x: 32, y: 56 },
      w: 64, h: 66,
    },
  };

  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Mọi thứ từng vẽ bằng fillRect/arc được render SỐM 1 lần ra canvas riêng, rồi chỉ drawImage.
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    c.getContext('2d').imageSmoothingEnabled = false; // giữ nét pixel như canvas chính
    return c;
  }

  /* ---------------- input ---------------- */
  const keys = Object.create(null);
  const queue = { attack: 0, dash: 0 };
  const moveStick = { pointerId: null, x: 0, y: 0, strength: 0 };
  const aimStick = { pointerId: null, x: 0, y: 0, strength: 0, engaged: false };
  let touchControlsUsed = false, touchAimActive = false, touchAimX = 1, touchAimY = 0;
  let settingsOpen = false;
  let volumeSliderDragging = false;
  let settingsNotice = '';
  const ATTACK_KEYS = ['KeyJ', 'KeyX'];
  const DASH_KEYS = ['ShiftLeft', 'ShiftRight', 'KeyK'];
  let mouseHeld = false, mousePending = false, mousePressT = 0;
  let mouseX = null, mouseY = null; // tọa độ chuột trên canvas (để cung thủ ngắm 360°)
  let active = window.SELECTED_HERO || 'swordsman', pressTarget = null;
  function hero() { return active === 'archer' ? a : p; }
  function touchControlsAvailable() {
    return touchControlsUsed || navigator.maxTouchPoints > 0 ||
      !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }
  function touchStickLayout() {
    const bounds = canvas.getBoundingClientRect();
    const unit = bounds.width > 0 ? canvas.width / bounds.width : 1;
    const radius = 56 * unit;
    const margin = 22 * unit;
    const labelGap = 16 * unit;
    const centerY = canvas.height - margin - radius - labelGap;
    return {
      unit, radius, hitRadius: radius + 30 * unit,
      move: { x: margin + radius, y: centerY },
      aim: { x: canvas.width - margin - radius, y: centerY },
    };
  }
  function clearTouchControls() {
    moveStick.pointerId = null; moveStick.x = moveStick.y = moveStick.strength = 0;
    aimStick.pointerId = null; aimStick.x = aimStick.y = aimStick.strength = 0;
    aimStick.engaged = false;
    touchAimActive = false;
  }
  function switchChar(name) {
    if (name === active) return;
    const from = hero();
    mouseHeld = false; mousePending = false; pressTarget = null;
    queue.attack = queue.dash = 0;
    clearTouchControls();
    for (const o of [p, a]) { o.pendingRelease = false; o.chargeT = 0; o.chargeRatio = 0; }
    from.state = 'idle'; from.t = 0;
    active = name;
    window.SELECTED_HERO = name;
    const to = hero();
    to.x = from.x; to.y = from.y; to.dx = from.dx; to.dy = from.dy; to.facing = from.facing;
    to.state = 'idle'; to.t = 0; to.attackCd = 0; to.dashCd = 0; to.vx = to.vy = 0;
    to.chargeT = 0; to.chargeRatio = 0; to.pendingRelease = false; to.hitDamage = 1;
    if (to === a) { a.shotRatio = 0; a.zoomRatio = 0; a.shotFired = false; }
    cam.x = to.x - seeW / 2; cam.y = to.y + BODY_CY - seeH / 2;
  }

  function openSettings() {
    settingsOpen = true;
    volumeSliderDragging = false;
    settingsNotice = '';
    mouseHeld = false;
    mousePending = false;
    pressTarget = null;
    queue.attack = queue.dash = 0;
    clearTouchControls();
    for (const key in keys) keys[key] = false;
  }

  function getSummaryButton() {
    return {
      x: STAGE_SUMMARY_PANEL.x + 32,
      y: STAGE_SUMMARY_PANEL.y + STAGE_SUMMARY_PANEL.h - 58,
      w: STAGE_SUMMARY_PANEL.w - 64,
      h: 38,
    };
  }

  function setVolumeFromPointer(event) {
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * canvas.width / bounds.width;
    const volume = clamp((x - VOLUME_SLIDER.x) / VOLUME_SLIDER.w, 0, 1);
    if (window.GAME_AUDIO) window.GAME_AUDIO.setVolume(volume);
  }

  async function returnToLobbyFromSettings() {
    settingsOpen = false;
    settingsNotice = '';
    const multiplayer = window.MULTIPLAYER;
    const room = multiplayer && multiplayer.room;
    if (multiplayer && multiplayer.connected && room) {
      try {
        if (room.ownerId !== multiplayer.playerId) {
          await multiplayer.leaveRoom();
          window.dispatchEvent(new Event('game:back-to-lobby'));
          return;
        }
        if (room.players.length > 1) {
          await multiplayer.transferHost();
          window.dispatchEvent(new Event('game:back-to-lobby'));
          return;
        }
        await multiplayer.returnToLobby();
      } catch (error) {
        settingsOpen = true;
        settingsNotice = error.message;
        console.error('Unable to return to the lobby.', error);
      }
      return;
    }
    window.dispatchEvent(new Event('game:back-to-lobby'));
  }

  addEventListener('keydown', e => {
    if (stageSummary) {
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape') {
        e.preventDefault();
        confirmStageSummary();
      }
      return;
    }
    if (settingsOpen) {
      if (e.code === 'Escape') settingsOpen = false;
      else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        const volume = window.GAME_AUDIO ? window.GAME_AUDIO.getVolume() : 0;
        if (window.GAME_AUDIO) window.GAME_AUDIO.setVolume(volume + (e.code === 'ArrowRight' ? .05 : -.05));
      }
      e.preventDefault();
      return;
    }
    if (e.code === 'Escape') {
      openSettings();
      e.preventDefault();
      return;
    }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    if (e.code === 'Digit1') switchChar('swordsman');
    if (e.code === 'Digit2' || e.code === 'Tab') switchChar('archer');
    if (ATTACK_KEYS.includes(e.code) && hero().attackCd <= 0) queue.attack++;
    if (DASH_KEYS.includes(e.code)) queue.dash++;
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    mouseHeld = false; mousePending = false;
    clearTouchControls();
    for (const o of [p, a]) {
      o.pendingRelease = false; o.chargeRatio = 0; o.chargeT = 0;
      if (o.state === 'charge') o.state = 'idle';
    }
  });
  canvas.addEventListener('mousedown', e => {
    e.preventDefault();
    if (e.button !== 0) {
      if (!settingsOpen && !stageSummary && e.button === 2) queue.dash++;
      return;
    }
    const bounds = canvas.getBoundingClientRect();
    const point = {
      x: (e.clientX - bounds.left) * canvas.width / bounds.width,
      y: (e.clientY - bounds.top) * canvas.height / bounds.height,
    };
    const inside = (rect) => point.x >= rect.x && point.x <= rect.x + rect.w &&
      point.y >= rect.y && point.y <= rect.y + rect.h;
    if (stageSummary) {
      const b = getSummaryButton();
      if (inside(b)) confirmStageSummary();
      return;
    }
    if (settingsOpen) {
      if (inside(SETTINGS_CLOSE)) {
        settingsOpen = false;
      } else if (inside(SETTINGS_EXIT)) {
        returnToLobbyFromSettings();
      } else if (point.x >= VOLUME_SLIDER.x && point.x <= VOLUME_SLIDER.x + VOLUME_SLIDER.w &&
          point.y >= VOLUME_SLIDER.y - 14 && point.y <= VOLUME_SLIDER.y + VOLUME_SLIDER.h + 14) {
        volumeSliderDragging = true;
        setVolumeFromPointer(e);
      } else if (!inside(SETTINGS_PANEL)) {
        settingsOpen = false;
      }
      return;
    }
    if (point.x >= SETTINGS_BUTTON.x && point.x <= SETTINGS_BUTTON.x + SETTINGS_BUTTON.size &&
        point.y >= SETTINGS_BUTTON.y && point.y <= SETTINGS_BUTTON.y + SETTINGS_BUTTON.size) {
      openSettings();
      return;
    }
    mouseHeld = true;
    pressTarget = hero();
    // Chưa quyết định ngay: click nhanh -> chém/bắn, giữ quá HOLD_THRESHOLD -> tích lực.
    if (pressTarget.state === 'idle' || pressTarget.state === 'walk' ||
        (pressTarget === a && pressTarget.state === 'stow')) {
      pressTarget.pendingRelease = false;
      if (pressTarget === a) { a.shotRatio = 0; a.zoomRatio = 0; a.shotFired = false; }
      mousePending = true; mousePressT = 0;
    }
  });
  canvas.addEventListener('mousemove', e => {
    if (volumeSliderDragging) setVolumeFromPointer(e);
    if (settingsOpen) {
      canvas.style.cursor = 'pointer';
      return;
    }
    const bounds = canvas.getBoundingClientRect();
    const x = (e.clientX - bounds.left) * canvas.width / bounds.width;
    const y = (e.clientY - bounds.top) * canvas.height / bounds.height;
    canvas.style.cursor = x >= SETTINGS_BUTTON.x && x <= SETTINGS_BUTTON.x + SETTINGS_BUTTON.size &&
      y >= SETTINGS_BUTTON.y && y <= SETTINGS_BUTTON.y + SETTINGS_BUTTON.size ? 'pointer' : 'default';
  });
  canvas.addEventListener('mouseleave', () => { canvas.style.cursor = 'default'; });
  addEventListener('mouseup', e => {
    if (volumeSliderDragging) {
      volumeSliderDragging = false;
      return;
    }
    if (settingsOpen) return;
    if (e.button !== 0 || !mouseHeld) return;
    mouseHeld = false;
    const obj = pressTarget || hero();
    if (mousePending) {
      mousePending = false;          // CLICK: chém/bắn luôn, không qua trạng thái tích lực
      obj.chargeT = 0; obj.chargeRatio = 0;
      if (obj === a) { a.shotRatio = 0; a.zoomRatio = 0; } else obj.hitDamage = 1;
      if (obj.attackCd <= 0) { obj.pendingRelease = false; setStateFor(obj, 'attack'); }
      else obj.pendingRelease = true;
      return;
    }
    if (obj.state !== 'charge') return;
    obj.chargeRatio = clamp(obj.chargeT / CHARGE_MAX, 0, 1);
    if (obj === a) { a.shotRatio = obj.chargeRatio; a.zoomRatio = zoomFromHold(obj.chargeT); }
    else obj.hitDamage = 1 + obj.chargeRatio;
    if (obj.attackCd <= 0) {
      obj.pendingRelease = false;
      setStateFor(obj, 'attack');    // vào thẳng đòn, không render qua idle
    } else {
      obj.pendingRelease = true;     // chờ hết hồi chiêu mới đánh, không tự bắn
      setStateFor(obj, 'idle');
    }
  });
  // Chuột ngắm 360°: đổi tọa độ CSS sang tọa độ canvas thật (canvas bị scale bởi CSS).
  function trackMouse(e) {
    const r = canvas.getBoundingClientRect();
    mouseX = (e.clientX - r.left) * canvas.width / r.width;
    mouseY = (e.clientY - r.top) * canvas.height / r.height;
  }
  canvas.addEventListener('mousemove', trackMouse);
  canvas.addEventListener('mouseenter', trackMouse);
  canvas.addEventListener('mousedown', trackMouse);
  document.addEventListener('contextmenu', e => e.preventDefault());
  function pointerCanvasPoint(event) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * canvas.width / bounds.width,
      y: (event.clientY - bounds.top) * canvas.height / bounds.height,
    };
  }
  function updateMoveStick(point) {
    const layout = touchStickLayout();
    const dx = point.x - layout.move.x, dy = point.y - layout.move.y;
    const distance = Math.hypot(dx, dy);
    const magnitude = clamp(distance / layout.radius, 0, 1);
    const strength = magnitude <= 0.18 ? 0 : (magnitude - 0.18) / 0.82;
    moveStick.strength = strength;
    moveStick.x = distance ? (dx / distance) * strength : 0;
    moveStick.y = distance ? (dy / distance) * strength : 0;
  }
  function updateAimStick(point) {
    const layout = touchStickLayout();
    const dx = point.x - layout.aim.x, dy = point.y - layout.aim.y;
    const distance = Math.hypot(dx, dy);
    const magnitude = clamp(distance / layout.radius, 0, 1);
    aimStick.strength = magnitude;
    if (magnitude < 0.24 || distance < 1) {
      aimStick.x = aimStick.y = 0;
      aimStick.engaged = false;
      touchAimActive = false;
      return;
    }
    const nx = dx / distance, ny = dy / distance;
    aimStick.x = nx * magnitude;
    aimStick.y = ny * magnitude;
    aimStick.engaged = true;
    if (active === 'archer') {
      touchAimX = nx; touchAimY = ny; touchAimActive = true;
    } else {
      p.aimAngle = Math.atan2(ny, nx);
      p.facing = nx < 0 ? -1 : 1;
    }
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
    touchControlsUsed = true;
    if (settingsOpen) return;
    const point = pointerCanvasPoint(event);
    const layout = touchStickLayout();
    if (moveStick.pointerId === null &&
        Math.hypot(point.x - layout.move.x, point.y - layout.move.y) <= layout.hitRadius) {
      event.preventDefault();
      moveStick.pointerId = event.pointerId;
      updateMoveStick(point);
    } else if (aimStick.pointerId === null &&
        Math.hypot(point.x - layout.aim.x, point.y - layout.aim.y) <= layout.hitRadius) {
      event.preventDefault();
      aimStick.pointerId = event.pointerId;
      updateAimStick(point);
    } else {
      return;
    }
    if (event.isTrusted && canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId === moveStick.pointerId) {
      event.preventDefault();
      updateMoveStick(pointerCanvasPoint(event));
    } else if (event.pointerId === aimStick.pointerId) {
      event.preventDefault();
      updateAimStick(pointerCanvasPoint(event));
    }
  });
  function releaseTouchStick(event) {
    if (event.pointerId === moveStick.pointerId) {
      moveStick.pointerId = null;
      moveStick.x = moveStick.y = moveStick.strength = 0;
    }
    if (event.pointerId === aimStick.pointerId) {
      aimStick.pointerId = null;
      aimStick.x = aimStick.y = aimStick.strength = 0;
      aimStick.engaged = false;
      touchAimActive = false;
    }
  }
  addEventListener('pointerup', releaseTouchStick);
  addEventListener('pointercancel', releaseTouchStick);
  const held = (...codes) => codes.some(c => keys[c]);

  /* ---------------- load original layer PNGs ---------------- */
  const IMG = Object.create(null);
  let loaded = 0, failed = false, total = 0;
  function loadDir(dir, manifest = M) {
    for (const layer of manifest.layers) {
      const img = new Image();
      img.onload = () => loaded++;
      img.onerror = () => { failed = true; loaded++; };
      img.src = dir + '/' + layer + '.png';
      IMG[dir + '/' + layer] = img;
      total++;
    }
  }
  for (const anim of Object.values(M.anims)) for (const dir of anim.frames) loadDir(dir);
  loadDir(M.restWeapon); // kiếm "nghỉ" luôn có, dù idle/walk/dash weapon.png rỗng
  for (const anim of Object.values(A.anims)) for (const dir of anim.frames) loadDir(dir, A);
  loadDir(A.restWeapon, A); // cung nghỉ lấy từ frame attack/0
  const SLASH_IMG = M.slash.frames.map(dir => {
    const img = new Image();
    img.onload = () => loaded++;
    img.onerror = () => { failed = true; loaded++; };
    img.src = dir + '/slash-slash.png';
    total++;
    return img;
  });
  const MONSTER_IMG = Object.create(null);
  function loadMonsterSprites() {
    for (const sprite of Object.values(MONSTER_SPRITES)) {
      for (const frames of Object.values(sprite.animations)) {
        for (const src of frames) {
          if (MONSTER_IMG[src]) continue;
          const img = new Image();
          img.onload = () => loaded++;
          img.onerror = () => { failed = true; loaded++; };
          img.src = src;
          MONSTER_IMG[src] = img;
          total++;
        }
      }
    }
  }
  loadMonsterSprites();

  // Tách riêng mũi tên từ weapon.png frame 8 (toàn bộ là pixel trắng), không dùng asset ngoài.
  let ARROW_IMG = null;
  function makeArrowSprite() {
    const src = IMG[A.anims.attack.frames[ARCHER_DRAW_FRAME] + '/weapon'];
    const c = document.createElement('canvas');
    c.width = ARROW_SRC.w; c.height = ARROW_SRC.h;
    const g = c.getContext('2d');
    g.drawImage(src, ARROW_SRC.x, 53, ARROW_SRC.w, 1, 0, 1, ARROW_SRC.w, 1); // thân tên
    g.drawImage(src, ARROW_SRC.x, 52, 2, 3, 0, 0, 2, 3);                     // lông/đuôi
    g.drawImage(src, ARROW_SRC.x + ARROW_SRC.w - 2, 52, 2, 3, ARROW_SRC.w - 2, 0, 2, 3); // mũi tên
    return c;
  }

  /* ---------------- floor ---------------- */
  const bg = document.createElement('canvas');
  bg.width = WORLD_W; bg.height = WORLD_H;
  const b = bg.getContext('2d');
  b.fillStyle = '#241d36'; b.fillRect(0, 0, WORLD_W, WORLD_H);
  for (let ty = 0; ty < Math.ceil(WORLD_H / 64); ty++) {
    for (let tx = 0; tx < Math.ceil(WORLD_W / 64); tx++) {
      const x = tx * 64, y = ty * 64;
      b.fillStyle = (tx + ty) % 2 === 0 ? '#2b2340' : '#281f3b';
      b.fillRect(x + 1, y + 1, 62, 62);
      b.fillStyle = 'rgba(159,216,255,.05)';
      b.fillRect(x + 1, y + 1, 62, 1);
      if ((tx * 7 + ty * 13) % 5 === 0) { b.fillStyle = '#1f1932'; b.fillRect(x + 12, y + 38, 21, 2); b.fillRect(x + 30, y + 40, 12, 1); }
    }
  }
  b.strokeStyle = '#4b3a6b'; b.lineWidth = 6; b.strokeRect(3, 3, WORLD_W - 6, WORLD_H - 6);

  /* ---------------- player ---------------- */
  const p = {
    x: WORLD_W / 2, y: WORLD_H / 2, dx: 1, dy: 0, facing: 1,
    aimAngle: null, attackAngle: 0, attackUsesAim: false,
    state: 'idle', t: 0, dashCd: 0, attackCd: 0, vx: 0, vy: 0,
    chargeT: 0, chargeRatio: 0, hitDamage: 1, pendingRelease: false, attackHits: new Set(),
  };
  // Cung thủ — cùng shape với kiếm sĩ để dùng chung va chạm/camera.
  const a = {
    x: WORLD_W / 2 + 90, y: WORLD_H / 2, dx: 1, dy: 0, facing: 1,
    state: 'idle', t: 0, dashCd: 0, attackCd: 0, vx: 0, vy: 0,
    chargeT: 0, chargeRatio: 0, shotRatio: 0, zoomRatio: 0, shotFired: false,
    aim: 0, aimDx: 1, aimDy: 0, bowAngle: 0, stowRot: 0, // góc cung mượt + góc lúc bắt đầu thu
    pendingRelease: false, hitDamage: 1,
  };
  const BODY_CY = (M.crop.h / 2 - M.anchor.y) * SCALE; // -102: tâm thân so với chân
  const cam = { x: p.x - seeW / 2, y: p.y + BODY_CY - seeH / 2 };
  const GHOST_LIFE = 0.22, GHOST_MAX = 4, GHOST_EVERY = 2;
  const DASH_FRAME = M.anims.dash.frames[0];
  const ARCHER_DASH_FRAME = A.anims.dash.frames[0];
  const ghosts = [], particles = [], rings = [], slashHits = [], arrows = [], stuckArrows = [], enemies = [], deathFx = [], damageNumbers = [];
  const remotePlayerHealth = new Map();
  let arrowSequence = 0;
  let ghostTick = 0, shake = 0, freeze = 0, respawnT = 3, slashHitFxFrames = 0, lastShot = null, tickCount = 0;
  const PLAYER_MAX_HEALTH = 100;
  const CRITICAL_HIT_CHANCE = 0.1, CRITICAL_HIT_MULTIPLIER = 2;
  const CHARGE_CRIT_BONUS = 0.1; // tích lực 100%: +10% tỉ lệ chí mạng (10% -> 20%)
  let playerHealth = PLAYER_MAX_HEALTH, playerInvulnerability = 0;
  const POISON_DURATION = 5, POISON_INTERVAL = 1.5, POISON_MAX_DAMAGE = 5;
  let poisonRemaining = 0, poisonTickTimer = 0, poisonDamage = 0;
  let stageClearing = false, stageWave = 0, stagePhase = 'inactive', stageTransition = 0, stageEnding = false;
  let stageKills = 0, stageWavesCleared = 0, stageSummary = null, stageEndDelay = 0;

  function setState(s) {
    if (p.state === s) return;
    if (p.state === 'attack' && s !== 'attack') {
      p.attackCd = ATTACK_CD; // nghỉ sau khi chém xong
      p.hitDamage = 1; p.chargeRatio = 0; p.chargeT = 0;
    }
    p.state = s; p.t = 0;
    if (s === 'attack') {
      p.attackUsesAim = Number.isFinite(p.aimAngle);
      p.attackAngle = p.attackUsesAim ? p.aimAngle : (p.facing < 0 ? Math.PI : 0);
      p.t = ATTACK_START_FRAME / M.anims.attack.fps; // bắt đầu ngay frame 1 (khớp thế sạc)
      p.pendingRelease = false; mousePending = false;
      p.attackHits = new Set();
      shake = Math.max(shake, 1.6 + (p.hitDamage - 1) * 5); // càng sạc, tung đòn càng rung
    }
  }
  function animFrame() {
    if (p.state === 'charge') return CHARGE_FRAME; // đứng frame 1 cho cả player lẫn kiếm (không phải frame chém)
    const a = M.anims[p.state];
    const f = Math.floor(p.t * a.fps);
    if (p.state === 'attack' || p.state === 'dash') return a.frames[Math.min(f, a.frames.length - 1)];
    return a.frames[f % a.frames.length];
  }
  // Kiếm nhịp chậm (2.5 lần/giây), chỉ khi đi/lướt.
  function swordBob() {
    if (p.state !== 'walk' && p.state !== 'dash') return 0;
    return Math.round(Math.sin(p.t * (M.anims.walk.fps / 4) * Math.PI * 2) * 2);
  }

  function setArcherState(s) {
    if (a.state === s) return;
    if (a.state === 'attack' && s !== 'attack') {
      a.attackCd = ATTACK_CD; a.shotRatio = 0; a.zoomRatio = 0; a.chargeRatio = 0; a.chargeT = 0;
    }
    const fromCharge = a.state === 'charge';
    // Lưu góc THẾ GIỚI đang ngắm để đoạn đầu stow xoay nhanh về gốc (không nhảy lập tức).
    if (s === 'stow' && a.state === 'attack') a.stowRot = bowAim();
    a.state = s;
    // Buông từ thế đã căng thì TIẾP TỤC animation từ frame đó (bắn ngay), không tua lại frame 0.
    if (!(s === 'attack' && fromCharge)) a.t = 0;
    if (s === 'charge') a.bowAngle = 0; // bắt đầu căng: cung xoay mượt từ thế cất sang chuột
    if (s === 'attack') {
      a.shotFired = false; a.pendingRelease = false; mousePending = false;
      shake = Math.max(shake, 1.6 + a.shotRatio * 3);
    }
  }
  function setStateFor(obj, s) {
    const previous = obj.state;
    if (obj === a) setArcherState(s); else setState(s);
    if (previous !== s && window.GAME_AUDIO) {
      if (s === 'attack') window.GAME_AUDIO.play('slash');
      if (s === 'dash') window.GAME_AUDIO.play('dash');
    }
  }
  // Giữ chuột: chạy animation 0..8 (kéo cung) rồi ĐỨNG ở frame căng; từ frame 2 cung lên TRÊN.
  function archerFrameIndex() {
    const anim = A.anims[a.state] || A.anims.attack;
    // Xoay về gốc xong (0.15s) thì chạy NGAY frame 2→1→0, không đứng im chờ.
    if (a.state === 'stow') return Math.max(0, 2 - Math.floor(Math.max(0, a.t - STOW_RETURN) * STOW_FPS));
    const f = Math.floor(a.t * anim.fps);
    if (a.state === 'charge') return Math.min(f, ARCHER_DRAW_FRAME);
    if (a.state === 'attack' || a.state === 'dash') return Math.min(f, anim.frames.length - 1);
    return f % anim.frames.length;
  }
  function archerBowOnTop() {
    return (a.state === 'charge' || a.state === 'attack') && archerFrameIndex() >= 2;
  }
  function archerAnimFrame() {
    const anim = A.anims[a.state] || A.anims.attack;
    return anim.frames[archerFrameIndex()];
  }
  // Mỗi bên chỉ xoay trong vòng 180°: facing phải -> ±90° quanh hướng phải;
  // facing trái -> ±90° quanh hướng trái. Không bao giờ vòng sang bên kia.
  function bowAim() {
    const ang = Math.atan2(Math.sin(a.aim), Math.cos(a.aim));
    if (a.facing > 0) return clamp(ang, -Math.PI / 2, Math.PI / 2);
    const d = clamp(Math.atan2(Math.sin(ang - Math.PI), Math.cos(ang - Math.PI)), -Math.PI / 2, Math.PI / 2);
    return Math.PI + d;
  }
  // Cung đuổi chuột mượt mà: nội suy theo góc ngắn nhất, có trễ nhẹ (~0.12s) thay vì giật lập tức.
  const BOW_LAG = 0.12;
  function smoothBowAngle(dt) {
    const diff = Math.atan2(Math.sin(bowAim() - a.bowAngle), Math.cos(bowAim() - a.bowAngle));
    a.bowAngle += diff * (1 - Math.exp(-dt / BOW_LAG));
    a.bowAngle = Math.atan2(Math.sin(a.bowAngle), Math.cos(a.bowAngle));
  }
  function fireArrow() {
    a.shotFired = true;
    const aim = a.bowAngle; // mũi tên bay đúng hướng cung đang ngắm (đã làm mượt)
    const ux = Math.cos(aim), uy = Math.sin(aim); // bay đúng hướng cung đang ngắm
    const ratio = a.shotRatio;
    const range = ARROW_MIN_RANGE + (ARROW_MAX_RANGE - ARROW_MIN_RANGE) * ratio;
    const speed = ARROW_SPEED + 600 * ratio;
    const stickDepth = STICK_MIN + (STICK_MAX - STICK_MIN) * ratio;
    const damage = 1 + 0.5 * ratio; // tối đa 1.5x
    const pierceChance = 0.3 * ratio; // 0% -> 30%
    lastShot = { ratio: +ratio.toFixed(3), zoom: +a.zoomRatio.toFixed(3), range: Math.round(range), speed: Math.round(speed), angle: +aim.toFixed(3), dx: +ux.toFixed(2), dy: +uy.toFixed(2), stickDepth: +stickDepth.toFixed(1), damage: +damage.toFixed(2), pierce: +pierceChance.toFixed(2) };
    // Bắn đúng từ chỗ mũi tên đang căng trong cung (cùng phép biến đổi với lúc vẽ).
    const f = a.facing < 0 ? -1 : 1;
    const r = f < 0 ? Math.PI - aim : aim;
    const d = ARROW_BOW_X - BOW_PIVOT_X; // vị trí mũi tên so với tay cầm cung
    const bx = a.x + f * (BOW_PIVOT_X + d * Math.cos(r));
    const by = a.y + BOW_PIVOT_Y + d * Math.sin(r);
    arrows.push({
      id: ++arrowSequence,
      x: bx, y: by, dx: ux, dy: uy,
      angle: aim, speed,
      range, travelled: 0, damage, pierceChance, pierced: 0, dead: false, stickDepth, ratio,
      hit: new Set(),
    });
    spark(bx, by, '#ffe9a8', 4);
  }

  /* ---------------- enemies ---------------- */
  // Kích thước đã nhân 3 để cùng world scale với sprite player (vẽ ở SCALE=3).
  const TYPES = {
    slime: { r: 52, h: 92, speed: 72, hp: 2.5, range: 68, body: '#7bd35a', eye: '#f3ffd2', sprite: true },
    bat: { r: 18, h: 32, speed: 138, hp: 1.5, range: 84, body: '#403149', eye: '#ff7691', sprite: true },
    goblin: { r: 34, h: 78, speed: 165, hp: 2, range: 70, body: '#6a8a42', eye: '#ffd36a', sprite: true },
  };
  const SLIME_COLORS = ['#7bd35a', '#66cfff', '#ff8ad1', '#ffd35a', '#b17cff', '#ff7a7a'];
  let enemySequence = 0;
  const REMOTE_ENEMY_INTERPOLATION_MS = 140;
  function makeEnemy(type, x, y, opts = {}) {
    const def = TYPES[type];
    const scale = opts.scale ?? 1;
    const hpMultiplier = opts.hpMultiplier ?? 1;
    const damageMultiplier = opts.damageMultiplier ?? 1;
    const color = opts.color || (type === 'slime' ? SLIME_COLORS[(Math.random() * SLIME_COLORS.length) | 0] : def.body);
    let baseHp = def.hp;
    if (type === 'slime') baseHp = def.hp * (0.8 + scale * 0.7);
    else if (type === 'bat') baseHp = def.hp * (0.8 + scale * 0.15); // paper HP
    else if (type === 'goblin') baseHp = def.hp * (0.9 + scale * 0.18); // low-ish HP
    const hp = opts.hp != null
      ? Math.max(1, Math.round(opts.hp))
      : Math.max(1, Math.round(baseHp * hpMultiplier));
    const bodyW = type === 'slime' ? 38 * scale : type === 'goblin' ? 30 * scale : def.r * 2;
    const bodyH = type === 'slime' ? 28 * scale : type === 'goblin' ? 56 * scale : def.h * scale;
    const speedMult = type === 'slime'
      ? (0.9 + (1.2 - scale) * 0.35)
      : type === 'goblin'
        ? (1.0 + Math.random() * 0.12) // fast
        : (0.98 + Math.random() * 0.08);
    const e = {
      id: opts.id || `${window.MULTIPLAYER && window.MULTIPLAYER.playerId || 'solo'}:${++enemySequence}`,
      type, def, x, y,
      r: bodyW / 2, h: bodyH,
      hp, maxHp: hp,
      speed: def.speed * speedMult,
      range: def.range * scale,
      scale, color,
      damage: opts.damage ?? (type === 'bat' ? 5 : type === 'goblin' ? 6 : 8) * damageMultiplier,
      damageMultiplier,
      facing: x < hero().x ? 1 : -1, state: 'chase', t: rnd(0, 1), cd: rnd(0, .4),
      attackTarget: null, attackHitPlayer: false,
      flash: 0, kx: 0, ky: 0, dead: false, invuln: 0,
    };
    if (type === 'slime') {
      e.hop = 'idle';      // idle | hop
      e.hopT = 0;
      e.hopDur = 0.42;
      e.hopWait = rnd(0.25, 0.75);
      e.hopDx = 0; e.hopDy = 0;
      e.atkDx = 0; e.atkDy = 0;
    }
    if (type === 'goblin') {
      e.cd = rnd(0.03, 0.2); // quick first strike
      e.packJitter = rnd(0, Math.PI * 2);
    }
    if (type === 'bat') {
      e.cd = rnd(0.03, 0.18);
      e.flutter = rnd(0, Math.PI * 2);
    }
    return e;
  }
  function spawnSlime(x, y, scale) {
    enemies.push(makeEnemy('slime', x, y, { scale }));
  }
  function killEnemy(e, hitX, hitY, color) {
    if (e.dead) return;
    e.dead = true;
    if (stageClearing) stageKills += 1;
    const cx = hitX ?? e.x, cy = hitY ?? e.y - e.h * 0.4;
    if (e.def.sprite) {
      const spr = enemySprite({ ...e, flash: 0 });
      const c = spr.img;
      const g = c.getContext('2d');
      const id = g.getImageData(0, 0, c.width, c.height).data;
      const px = 4;
      const blocks = [];
      for (let by = 0; by < c.height; by += px) {
        for (let bx = 0; bx < c.width; bx += px) {
          let ok = false;
          for (let yy = by; yy < Math.min(by + px, c.height) && !ok; yy++) {
            for (let xx = bx; xx < Math.min(bx + px, c.width); xx++) {
              if (id[(yy * c.width + xx) * 4 + 3] > 20) { ok = true; break; }
            }
          }
          if (ok) blocks.push({ x: bx, y: by });
        }
      }
      deathFx.push({
        x: e.x, y: e.y, x0: spr.x0, y0: spr.y0, lean: spr.lean || 0,
        life: 0, max: 0.9, px, blocks,
      });
      ring(cx, cy);
    } else {
      spark(cx, cy, color || '#ffb46b', 16);
    }
    if (e.type === 'slime' && e.scale > 0.9) {
      const n = e.scale > 1.25 ? 3 : 2;
      const childScale = clamp(e.scale * 0.68, 0.72, 1.05);
      const childHp = Math.max(1, Math.round((e.maxHp || 1) / n));
      for (let i = 0; i < n; i++) {
        const ang = (Math.PI * 2 * i) / n + rnd(-0.25, 0.25);
        const d = 34 + e.r * 0.9;
        const cx2 = clamp(e.x + Math.cos(ang) * d, BOUND.x0, BOUND.x1);
        const cy2 = clamp(e.y + Math.sin(ang) * d, BOUND.y0, BOUND.y1);
        const child = makeEnemy('slime', cx2, cy2, {
          scale: childScale, color: e.color, hp: childHp, damage: e.damage,
          damageMultiplier: e.damageMultiplier,
        });
        child.kx = Math.cos(ang) * 220; child.ky = Math.sin(ang) * 160;
        child.t = rnd(0, 1);
        child.hop = 'idle'; child.hopWait = rnd(0.2, 0.5);
        child.invuln = 0.5;
        enemies.push(child);
      }
    }
  }
  const SPAWNS = [
    ['slime', 720, 620, 1.4], ['slime', 980, 500, 1.7], ['goblin', 1320, 980, 1.0],
    ['slime', 640, 1000, 1.3], ['bat', 1180, 820, 1.0], ['goblin', 900, 1200, 1.0],
  ];

  function spawnRandom() {
    for (let tries = 0; tries < 12; tries++) {
      const x = rnd(BOUND.x0 + 40, BOUND.x1 - 40);
      const y = rnd(BOUND.y0 + 40, BOUND.y1 - 40);
      if (Math.hypot(x - hero().x, y - hero().y) > 360) {
        const roll = Math.random();
        if (roll < 0.28) {
          for (let i = 0; i < 4; i++) {
            enemies.push(makeEnemy('bat', clamp(x + rnd(-30, 30), BOUND.x0, BOUND.x1), clamp(y + rnd(-30, 30), BOUND.y0, BOUND.y1), { scale: rnd(0.95, 1.1) }));
          }
        } else if (roll < 0.58) {
          for (let i = 0; i < 3; i++) {
            enemies.push(makeEnemy('goblin', clamp(x + rnd(-34, 34), BOUND.x0, BOUND.x1), clamp(y + rnd(-34, 34), BOUND.y0, BOUND.y1), { scale: rnd(0.95, 1.05) }));
          }
        } else {
          spawnSlime(x, y, rnd(1.15, 1.75));
        }
        return;
      }
    }
  }

  function getPlayerTargets() {
    const multiplayer = window.MULTIPLAYER;
    const playerId = multiplayer && multiplayer.connected ? multiplayer.playerId : 'local';
    const local = hero();
    const targets = [{
      id: playerId, x: local.x, y: local.y, health: playerHealth, local: true,
    }];
    const room = multiplayer && multiplayer.room;
    if (stageClearing && room && room.ownerId === multiplayer.playerId) {
      for (const remote of multiplayer.remotePlayers) {
        targets.push({
          id: remote.id, x: remote.x, y: remote.y,
          health: Number.isFinite(remote.health) ? remote.health : PLAYER_MAX_HEALTH,
          local: false,
        });
      }
    }
    return targets;
  }

  function selectEnemyTarget(enemy) {
    const targets = getPlayerTargets();
    if (enemy.state === 'attack' && enemy.attackTarget) {
      const current = targets.find(target => target.id === enemy.attackTarget);
      if (current) return current;
    }
    return targets
      .filter(target => target.health > 0)
      .sort((a, b) => Math.hypot(a.x - enemy.x, a.y - enemy.y) -
        Math.hypot(b.x - enemy.x, b.y - enemy.y))[0] || null;
  }

  function stageEnemyCount(wave, players) {
    return Math.min(12, 3 + Math.min(wave - 1, 9) +
      Math.floor(Math.max(0, players - 1) / 2));
  }

  function startStageWave(wave) {
    stageWave = wave;
    stagePhase = 'active';
    stageTransition = 0;
    stageEnding = false;
    if (playerHealth <= 0) {
      playerHealth = PLAYER_MAX_HEALTH;
      playerInvulnerability = 1;
      poisonRemaining = poisonTickTimer = poisonDamage = 0;
      const local = hero();
      local.state = 'idle'; local.t = 0; local.vx = local.vy = 0;
    }
    const multiplayer = window.MULTIPLAYER;
    const room = multiplayer && multiplayer.room;
    const ownsWorld = !room || room.ownerId === multiplayer.playerId;
    if (!ownsWorld) return;

    enemies.length = 0;
    damageNumbers.length = 0;
    const players = getPlayerTargets().filter(target => target.health > 0);
    const hpMultiplier = Math.min(2.2, 1 + (wave - 1) * 0.12);
    const damageMultiplier = Math.min(1.6, 1 + (wave - 1) * 0.07);
    const count = stageEnemyCount(wave, players.length);
    const batChance = wave < 2 ? 0 : Math.min(0.34, 0.18 + (wave - 2) * 0.02);
    const goblinChance = Math.min(0.55, 0.24 + (wave - 1) * 0.035);
    const batLimit = wave < 2 ? 0 : Math.min(Math.ceil(count * 0.45), 2 + Math.floor((wave - 2) / 2));
    let batsSpawned = 0;
    let i = 0;
    while (i < count) {
      let x = BOUND.x0 + 40, y = BOUND.y0 + 40;
      for (let tries = 0; tries < 16; tries++) {
        x = rnd(BOUND.x0 + 40, BOUND.x1 - 40);
        y = rnd(BOUND.y0 + 40, BOUND.y1 - 40);
        if (players.every(target => Math.hypot(x - target.x, y - target.y) > 340)) break;
      }
      const canBat = batsSpawned < batLimit && wave >= 2;
      const roll = Math.random();
      let type = 'slime';
      if (canBat && roll < batChance) type = 'bat';
      else if (roll < batChance + goblinChance) type = 'goblin';

      if (type === 'bat') {
        batsSpawned++;
        const pack = Math.min(3 + (Math.random() < 0.45 ? 1 : 0), count - i); // bats swarm in packs
        for (let p = 0; p < pack; p++) {
          enemies.push(makeEnemy('bat', clamp(x + rnd(-34, 34), BOUND.x0, BOUND.x1), clamp(y + rnd(-26, 26), BOUND.y0, BOUND.y1), {
            scale: rnd(0.95, 1.08),
            hpMultiplier,
            damageMultiplier,
          }));
        }
        i += pack;
        continue;
      }

      if (type === 'goblin') {
        const pack = Math.min(2 + (Math.random() < 0.5 ? 1 : 0), count - i); // goblin pack
        for (let p = 0; p < pack; p++) {
          enemies.push(makeEnemy('goblin', clamp(x + rnd(-36, 36), BOUND.x0, BOUND.x1), clamp(y + rnd(-24, 24), BOUND.y0, BOUND.y1), {
            scale: rnd(0.96, 1.04),
            hpMultiplier,
            damageMultiplier,
          }));
        }
        i += pack;
        continue;
      }

      enemies.push(makeEnemy('slime', x, y, {
        scale: rnd(1.15, 1.75),
        hpMultiplier,
        damageMultiplier,
      }));
      i += 1;
    }
  }

  function startGameMode(mode) {
    stageClearing = String(mode || '').toUpperCase() === 'STAGE CLEARING';
    stageWave = 0;
    stagePhase = stageClearing ? 'active' : 'inactive';
    stageTransition = 0;
    stageEnding = false;
    stageKills = 0;
    stageWavesCleared = 0;
    stageSummary = null;
    stageEndDelay = 0;
    window.STAGE_SUMMARY_ACTIVE = false;
    window.STAGE_SUMMARY_DISMISSED = false;
    playerHealth = PLAYER_MAX_HEALTH;
    playerInvulnerability = 0;
    poisonRemaining = poisonTickTimer = poisonDamage = 0;
    respawnT = 3;
    enemies.length = 0;
    damageNumbers.length = 0;
    enemySequence = 0;
    if (stageClearing) {
      startStageWave(1);
    } else {
      for (const [type, x, y, scale] of SPAWNS) {
        enemies.push(makeEnemy(type, x, y, scale ? { scale } : {}));
      }
    }
  }

  function applySharedStageState(state) {
    if (!stageClearing || !state || !Number.isSafeInteger(state.wave) || state.wave < 1) return;
    if (state.wave > stageWave && playerHealth <= 0) {
      playerHealth = PLAYER_MAX_HEALTH;
      playerInvulnerability = 1;
      poisonRemaining = poisonTickTimer = poisonDamage = 0;
      const local = hero();
      local.state = 'idle'; local.t = 0; local.vx = local.vy = 0;
    }
    stageWave = state.wave;
    stagePhase = state.phase === 'intermission' ? 'intermission' : 'active';
    stageTransition = Number.isFinite(state.transition)
      ? clamp(state.transition, 0, 5) : 0;
  }

  function applySharedEnemyWorld(states, ownerId, stageState, allowOwner = false) {
    const multiplayer = window.MULTIPLAYER;
    const room = multiplayer && multiplayer.room;
    if (!room || room.ownerId !== ownerId ||
        (!allowOwner && room.ownerId === multiplayer.playerId)) return;
    applySharedStageState(stageState);
    const currentEnemies = [...enemies];
    const current = new Map(currentEnemies.map(enemy => [enemy.id, enemy]));
    const next = [];
    for (const state of states) {
      if (!Object.prototype.hasOwnProperty.call(TYPES, state.type) || typeof state.id !== 'string') continue;
      const enemy = current.get(state.id) || makeEnemy(state.type, state.x, state.y, {
        id: state.id,
        scale: state.scale,
        color: state.color,
        hp: Math.max(1, state.hp),
      });
      const fromX = current.has(state.id) ? enemy.x : state.x;
      const fromY = current.has(state.id) ? enemy.y : state.y;
      const previousState = enemy.state;
      const previousTarget = enemy.attackTarget;
      Object.assign(enemy, state, { def: TYPES[state.type] || TYPES.slime, dead: state.hp <= 0 });
      if (enemy.state !== previousState ||
          (enemy.state === 'attack' && enemy.attackTarget !== previousTarget)) {
        enemy.attackHitPlayer = false;
      }
      enemy.netFromX = fromX;
      enemy.netFromY = fromY;
      enemy.netTargetX = state.x;
      enemy.netTargetY = state.y;
      enemy.netUpdatedAt = performance.now();
      enemy.x = fromX;
      enemy.y = fromY;
      next.push(enemy);
    }
    const nextIds = new Set(next.map(enemy => enemy.id));
    for (const enemy of currentEnemies) {
      if (enemy.netUpdatedAt != null && !nextIds.has(enemy.id) && !enemy.dead) {
        killEnemy(enemy, enemy.x, enemy.y - enemy.def.h / 2, '#ffb46b');
      }
    }
    enemies.splice(0, enemies.length, ...next);
  }

  function updateRemoteEnemyPositions() {
    const now = performance.now();
    for (const enemy of enemies) {
      if (enemy.netUpdatedAt == null) continue;
      const progress = clamp((now - enemy.netUpdatedAt) / REMOTE_ENEMY_INTERPOLATION_MS, 0, 1);
      const blend = progress * progress * (3 - 2 * progress);
      enemy.x = enemy.netFromX + (enemy.netTargetX - enemy.netFromX) * blend;
      enemy.y = enemy.netFromY + (enemy.netTargetY - enemy.netFromY) * blend;
    }
  }

  function applyRemoteEnemyHit(message) {
    const multiplayer = window.MULTIPLAYER;
    const room = multiplayer && multiplayer.room;
    if (!room || room.ownerId !== multiplayer.playerId) return;
    const enemy = enemies.find(item => item.id === message.enemyId);
    const remote = multiplayer.remotePlayers.find(item => item.id === message.playerId);
    const damage = Number(message.damage);
    if (!enemy || !remote || enemy.dead || enemy.invuln > 0 || !Number.isFinite(damage) ||
        damage <= 0 || damage > 4 || (damage > 2 && message.critical !== true)) return;
    const range = message.kind === 'arrow' ? 1000 : 280;
    if (Math.hypot(remote.x - enemy.x, remote.y - enemy.y) > range) return;
    enemy.hp -= damage;
    addDamageNumber(enemy.x, enemy.y - enemy.h - 10, damage, '#f2ead8', message.critical === true);
    enemy.flash = .18;
    if (window.GAME_AUDIO) window.GAME_AUDIO.play('hit');
    const knockbackDamage = message.critical === true ? damage / CRITICAL_HIT_MULTIPLIER : damage;
    enemy.kx += remote.facing * (message.kind === 'arrow' ? 200 : 260) * knockbackDamage;
    enemy.ky -= message.kind === 'arrow' ? 40 : 70;
    spark(enemy.x, enemy.y - enemy.def.h / 2, message.kind === 'arrow' ? '#ffe9a8' : '#bff4ff', 8);
    ring(enemy.x, enemy.y - enemy.def.h / 2);
    if (enemy.hp <= 0) killEnemy(enemy, enemy.x, enemy.y - enemy.def.h / 2, '#ffb46b');
  }

  function sendEnemyHit(enemy, damage, kind, critical = false) {
    const multiplayer = window.MULTIPLAYER;
    const room = multiplayer && multiplayer.room;
    if (room && room.ownerId !== multiplayer.playerId) {
      multiplayer.sendEnemyHit(enemy.id, damage, kind, critical);
    }
  }

  function addDamageNumber(x, y, amount, color, critical = false) {
    const rounded = Math.round(amount * 10) / 10;
    damageNumbers.push({
      x, y, text: Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1),
      color: critical ? '#ffd35a' : color, critical, life: 0, max: 0.8, drift: rnd(-10, 10),
    });
  }

  function updateDamageNumbers(dt) {
    for (let i = damageNumbers.length - 1; i >= 0; i--) {
      const number = damageNumbers[i];
      number.life += dt;
      number.y -= (number.critical ? 42 : 32) * dt;
      number.x += number.drift * dt;
      if (number.life >= number.max) damageNumbers.splice(i, 1);
    }
  }

  function drawDamageNumbers() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const number of damageNumbers) {
      const progress = number.life / number.max;
      ctx.globalAlpha = Math.min(1, (1 - progress) * 1.25);
      ctx.font = number.critical
        ? '700 15px "Silkscreen", monospace'
        : '700 12px "Silkscreen", monospace';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(16,24,39,.95)';
      ctx.strokeText(number.text, Math.round(number.x), Math.round(number.y));
      ctx.fillStyle = number.color;
      ctx.fillText(number.text, Math.round(number.x), Math.round(number.y));
    }
    ctx.restore();
  }

  function damageLocalPlayer(amount, color, invulnerability = 0, shakeAmount = 0) {
    if (playerHealth <= 0 || !Number.isFinite(amount) || amount <= 0) return;
    playerHealth = Math.max(0, playerHealth - amount);
    const local = hero();
    addDamageNumber(local.x, local.y - PLAYER_H - 10, amount, '#ff5d73');
    if (invulnerability > 0) playerInvulnerability = invulnerability;
    shake = Math.max(shake, shakeAmount);
    spark(local.x, local.y - PLAYER_H * 0.5, color, 7);
    if (playerHealth <= 0) {
      poisonRemaining = poisonTickTimer = poisonDamage = 0;
      if (!stageEnding && !stageSummary && stageEndDelay <= 0) addLocalPlayerDissolve(local);
      local.state = 'idle'; local.t = 0; local.vx = local.vy = 0;
      local.chargeT = 0; local.chargeRatio = 0; local.pendingRelease = false;
      mouseHeld = false; mousePending = false; pressTarget = null;
      queue.attack = queue.dash = 0;
    }
  }

  function applyBatPoison() {
    poisonRemaining = POISON_DURATION;
    poisonTickTimer = POISON_INTERVAL;
    poisonDamage = Math.min(
      POISON_MAX_DAMAGE,
      1 + Math.floor(Math.max(0, stageWave - 1) / 3),
    );
  }

  function updatePoison(dt) {
    if (poisonRemaining <= 0) return;
    if (!stageClearing || playerHealth <= 0) {
      poisonRemaining = poisonTickTimer = poisonDamage = 0;
      return;
    }
    poisonRemaining = Math.max(0, poisonRemaining - dt);
    poisonTickTimer -= dt;
    while (poisonTickTimer <= 0 && poisonRemaining > 0 && playerHealth > 0) {
      damageLocalPlayer(poisonDamage, '#a8e35e', 0, 1.5);
      poisonTickTimer += POISON_INTERVAL;
    }
    if (poisonRemaining <= 0) {
      poisonTickTimer = 0;
      poisonDamage = 0;
    }
  }

  function applyEnemyAttackToLocalPlayer(enemy) {
    if (!stageClearing || playerHealth <= 0 || enemy.dead ||
        enemy.state !== 'attack' || enemy.attackHitPlayer) return;
    const activeWindow = enemy.type === 'slime'
      ? enemy.t >= 0.28 && enemy.t <= 0.44
      : enemy.type === 'bat'
        ? enemy.t >= 0.10 && enemy.t <= 0.24
        : enemy.type === 'goblin'
          ? enemy.t >= 0.24 && enemy.t <= 0.48
          : enemy.t <= 0.14;
    const multiplayer = window.MULTIPLAYER;
    const localId = multiplayer && multiplayer.connected ? multiplayer.playerId : 'local';
    if (!activeWindow || enemy.attackTarget !== localId) return;
    const local = hero();
    // Hurtbox: distance from enemy base point to player's body capsule (feet->upper body).
    const bodyTop = local.y - PLAYER_H;
    const bodyBottom = local.y - 4;
    const closestY = clamp(enemy.y, bodyTop, bodyBottom);
    const hitRange = enemy.type === 'goblin'
      ? enemy.r + PLAYER_R + 16
      : enemy.type === 'bat'
        ? enemy.r + PLAYER_R + 12
        : enemy.r + PLAYER_R + 12;
    if (Math.hypot(enemy.x - local.x, enemy.y - closestY) > hitRange) return;

    enemy.attackHitPlayer = true;
    if (playerInvulnerability > 0) return;
    damageLocalPlayer(enemy.damage, '#ff7373', 0.9, 4);
    if (enemy.type === 'bat' && playerHealth > 0) applyBatPoison();
  }

  function showStageSummary() {
    if (stageSummary || stageEndDelay > 0 || window.STAGE_SUMMARY_DISMISSED) return;
    stageEnding = true;
    stagePhase = 'summary';
    stageEndDelay = 1.4; // wait for death dissolve animation
    shake = 0;
  }

  function showStageSummaryNow() {
    if (stageSummary) return;
    stageSummary = {
      kills: stageKills,
      wavesCleared: stageWavesCleared,
      waveReached: stageWave,
    };
    window.STAGE_SUMMARY_ACTIVE = true;
  }

  function confirmStageSummary() {
    if (!stageSummary) return;
    window.STAGE_SUMMARY_ACTIVE = false;
    window.STAGE_SUMMARY_DISMISSED = true;
    const multiplayer = window.MULTIPLAYER;
    const room = multiplayer && multiplayer.room;
    stageSummary = null;
    stageEndDelay = 0;
    stageEnding = true;
    if (room && room.ownerId === multiplayer.playerId) {
      multiplayer.returnToLobby().catch(error => {
        console.error('Could not return the multiplayer room to the lobby.', error);
        window.dispatchEvent(new CustomEvent('game:back-to-lobby'));
      });
    } else {
      window.dispatchEvent(new CustomEvent('game:back-to-lobby'));
    }
  }

  function endStageRun() {
    showStageSummary();
  }

  function updateStageProgress(dt) {
    if (!stageClearing || stageEnding || stageSummary || stageEndDelay > 0) return;
    const multiplayer = window.MULTIPLAYER;
    const room = multiplayer && multiplayer.room;
    if (room && room.ownerId !== multiplayer.playerId) return;
    const livingPlayers = getPlayerTargets().filter(target => target.health > 0).length;
    if (livingPlayers === 0) {
      showStageSummary();
      return;
    }
    if (stagePhase === 'active' && enemies.every(enemy => enemy.dead)) {
      stageWavesCleared = Math.max(stageWavesCleared, stageWave);
      stagePhase = 'intermission';
      stageTransition = 3;
    } else if (stagePhase === 'intermission') {
      stageTransition = Math.max(0, stageTransition - dt);
      if (stageTransition <= 0) startStageWave(stageWave + 1);
    }
  }

  window.addEventListener('multiplayer:event', event => {
    const data = event.detail;
    if (data.type === 'world-state') {
      applySharedEnemyWorld(data.enemies || [], data.ownerId, data.stage);
    }
    if (data.type === 'host-migrated' && data.world) {
      applySharedEnemyWorld(
        data.world.enemies || [],
        data.room && data.room.ownerId,
        data.world.stage,
        true,
      );
    }
    if (data.type === 'migration-failed') {
      settingsOpen = true;
      settingsNotice = data.message || 'Không thể chuyển chủ phòng.';
      console.error('Multiplayer host migration failed:', settingsNotice);
    }
    if (data.type === 'enemy-hit') applyRemoteEnemyHit(data);
  });

  function packAdjust(enemy, dx, dy, dist) {
    let ax = dx / dist, ay = dy / dist;
    let count = 0, cx = 0, cy = 0;
    const isBat = enemy.type === 'bat';
    const neighborRadius = isBat ? 260 : 220;
    const sepRadius = isBat ? 34 : 38;
    const cohesion = isBat ? 0.34 : 0.22;
    for (const other of enemies) {
      if (other === enemy || other.dead || other.type !== enemy.type) continue;
      const ox = other.x - enemy.x;
      const oy = other.y - enemy.y;
      const d = Math.hypot(ox, oy) || 1;
      if (d < neighborRadius) { cx += other.x; cy += other.y; count++; }
      if (d < sepRadius) { ax -= (ox / d) * 0.9; ay -= (oy / d) * 0.9; }
    }
    if (count > 0) {
      const mx = (cx / count) - enemy.x;
      const my = (cy / count) - enemy.y;
      const md = Math.hypot(mx, my) || 1;
      // cohesion when spread out, but not too sticky
      ax += (mx / md) * cohesion;
      ay += (my / md) * cohesion;
    }
    const l = Math.hypot(ax, ay) || 1;
    return { x: ax / l, y: ay / l };
  }

  function updateEnemy(e, dt) {
    e.flash = Math.max(0, e.flash - dt);
    e.invuln = Math.max(0, (e.invuln || 0) - dt);
    e.kx *= Math.pow(0.02, dt); e.ky *= Math.pow(0.02, dt);
    e.x += e.kx * dt; e.y += e.ky * dt;

    const target = stageClearing
      ? selectEnemyTarget(e)
      : { id: 'local', ...hero(), health: PLAYER_MAX_HEALTH };
    if (!target) return;
    const tcy = target.y - PLAYER_H * 0.45;
    const dx = target.x - e.x, dy = tcy - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    e.facing = dx > 0 ? 1 : -1; // quái cũng chỉ lật trái/phải

    if (e.state === 'attack') {
      if (e.type === 'slime') {
        // Slime attack: windup -> lunge -> recover
        e.t += dt;
        const windup = 0.28, rush = 0.16, recover = 0.32;
        const total = windup + rush + recover;
        if (e.t < windup) {
          // windup hold
        } else if (e.t < windup + rush) {
          const sp = e.speed * 6.5;
          e.x += e.atkDx * sp * dt;
          e.y += e.atkDy * sp * dt;
        } else {
          // recover
        }
        if (e.t >= total) {
          e.state = 'chase'; e.t = 0; e.cd = 1.15; e.hop = 'idle';
          e.hopWait = rnd(0.25, 0.55); e.attackTarget = null; e.attackHitPlayer = false;
        }
      } else if (e.type === 'goblin') {
        // Goblin: stop in place, windup (idle), then swing while standing
        e.t += dt;
        const windup = 0.22;
        const strike = 0.28;
        const recover = 0.12;
        const total = windup + strike + recover;
        // no movement during attack
        if (e.t >= total) {
          e.state = 'idle'; e.t = 0; e.cd = 0.26 + rnd(0, 0.14); // quick follow-up
          e.attackTarget = null; e.attackHitPlayer = false;
        }
      } else {
        // Bat: quick swoop
        e.t += dt;
        const lungeDuration = e.type === 'bat' ? 0.16 : 0.14;
        const lungeSpeed = e.type === 'bat' ? 245 : 46;
        if (e.t < lungeDuration) {
          e.x += e.facing * lungeSpeed * dt;
          e.y += (dy / dist) * (e.type === 'bat' ? 120 : 30) * dt;
        }
        if (e.t >= (e.type === 'bat' ? 0.34 : 0.5)) {
          e.state = 'chase'; e.t = 0; e.cd = e.type === 'bat' ? 0.45 + rnd(0, 0.2) : 1.05;
          e.attackTarget = null; e.attackHitPlayer = false;
        }
      }
    } else if (e.type === 'slime') {
      // Slime di chuy?n ki?u nh?y
      e.cd = Math.max(0, e.cd - dt);
      if (e.hop === 'hop') {
        e.hopT += dt;
        const pHop = clamp(e.hopT / e.hopDur, 0, 1);
        const moveK = Math.sin(pHop * Math.PI);
        const sp = e.speed * 2.8 * moveK;
        e.x += e.hopDx * sp * dt;
        e.y += e.hopDy * sp * dt;
        e.t = pHop;
        if (pHop >= 1) {
          e.hop = 'idle';
          e.hopWait = rnd(0.35, 0.9);
          e.t = 0;
        }
      } else {
        e.hopWait -= dt;
        e.t = 0;
        if (dist <= e.range) {
          if (e.cd <= 0) {
            e.state = 'attack'; e.t = 0; e.hop = 'idle'; e.hopWait = 0.2;
            e.attackTarget = target.id; e.attackHitPlayer = false;
            e.atkDx = dx / dist; e.atkDy = dy / dist;
            e.facing = dx > 0 ? 1 : -1;
          }
        } else if (e.hopWait <= 0) {
          e.hop = 'hop';
          e.hopT = 0;
          e.hopDur = rnd(0.34, 0.48);
          e.hopDx = dx / dist; e.hopDy = dy / dist;
          e.facing = dx > 0 ? 1 : -1;
        }
      }
    } else {
      e.cd = Math.max(0, e.cd - dt);
      const dir = (e.type === 'goblin' || e.type === 'bat') ? packAdjust(e, dx, dy, dist) : { x: dx / dist, y: dy / dist };
      const attackRange = e.type === 'goblin' ? e.range : e.range;
      if (dist <= attackRange) {
        if (e.cd <= 0) {
          // Goblin only commits to attack when close enough to connect.
          if (e.type === 'goblin' && dist > e.r + PLAYER_R + 14) {
            e.x += dir.x * e.speed * dt;
            e.y += dir.y * e.speed * dt;
            e.state = 'chase'; e.t += dt;
          } else {
            e.state = 'attack'; e.t = 0;
            e.attackTarget = target.id; e.attackHitPlayer = false;
            e.atkDx = dir.x; e.atkDy = dir.y;
            e.facing = dx > 0 ? 1 : -1;
          }
        } else {
          e.t += dt;
          // bats hover/pace in packs; goblins stand idle while waiting cooldown
          if (e.type === 'bat') {
            // keep flocking toward the pack/target while orbiting
            e.x += dir.x * e.speed * 0.35 * dt;
            e.y += dir.y * e.speed * 0.35 * dt;
            e.x += (-dir.y) * e.speed * 0.22 * Math.sin(e.t * 6 + (e.flutter || 0)) * dt;
            e.y += (dir.x) * e.speed * 0.22 * Math.cos(e.t * 6 + (e.flutter || 0)) * dt;
            e.state = 'chase';
          } else if (e.type === 'goblin') {
            if (dist > e.r + PLAYER_R + 12) {
              // inch closer so the hit can actually connect, but no lunge-attack
              e.x += dir.x * e.speed * 0.45 * dt;
              e.y += dir.y * e.speed * 0.45 * dt;
              e.state = 'chase';
            } else {
              e.state = 'idle'; // ??ng y?n ch? h?i ??n -> d?ng idle, kh?ng d?ng walk
            }
          }
        }
      } else {
        const sp = e.speed * ((e.type === 'goblin' || e.type === 'bat') ? 1.0 : 1);
        e.x += dir.x * sp * dt;
        e.y += dir.y * sp * dt;
        e.state = 'chase'; e.t += dt;
      }
    }
    e.x = clamp(e.x, BOUND.x0, BOUND.x1);
    e.y = clamp(e.y, BOUND.y0, BOUND.y1);
  }

  /* ---------------- FX ---------------- */
  function spark(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), sp = rnd(90, 260);
      const life = rnd(.18, .42);
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life, max: life, color, size: rnd(2, 4) });
    }
  }
  function ring(x, y) { rings.push({ x, y, t: 0, life: .22 }); }
  // Vệt chém "trúng": khởi tạo ngay trên thân quái, rộng bằng đường kính quái,
  // lật theo phía quái (không xoay), chạy đủ 6 frame từ dưới lên rồi mờ dần.
  function slashImpact(x, y, width, facing, angle = null) {
    slashHits.push({ x, y, w: width, facing, angle, t: 0, life: SLASH_LIFE });
  }

  // Khi mở bằng file://, getImageData bị chặn -> dùng đường chém dự phòng theo bbox đã đo.
  const FALLBACK_BBOX = {
    0: [32, 83, 58, 73], 1: [33, 88, 58, 68], 2: [37, 111, 10, 78], 3: [68, 111, 9, 70],
    4: [68, 107, 9, 51], 5: [68, 99, 9, 51], 6: [69, 92, 9, 49],
  };
  function fallbackMask(name) {
    const q = FALLBACK_BBOX[name] || FALLBACK_BBOX[2];
    const sx0 = q[0] - M.crop.x, sx1 = q[1] - M.crop.x;
    const sy0 = q[2] - M.crop.y, sy1 = q[3] - M.crop.y;
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const k = i / 16;
      const sx = sx0 + (sx1 - sx0) * k;
      const sy = sy1 + (sy0 - sy1) * k; // từ dưới-trái lên trên-phải
      pts.push({ x: (sx - M.anchor.x) * SCALE, y: (sy - M.anchor.y) * SCALE, r: 10 });
    }
    return pts;
  }
  function buildHitMasks() {
    const STEP = 2;
    for (const dir of M.anims.attack.frames) {
      const img = IMG[dir + '/weapon'];
      const c = document.createElement('canvas');
      c.width = M.crop.w; c.height = M.crop.h;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, M.crop.x, M.crop.y, M.crop.w, M.crop.h, 0, 0, M.crop.w, M.crop.h);
      let pts = null;
      try {
        const data = g.getImageData(0, 0, M.crop.w, M.crop.h).data;
        pts = [];
        for (let sy = 0; sy < M.crop.h; sy += STEP) {
          for (let sx = 0; sx < M.crop.w; sx += STEP) {
            if (data[(sy * M.crop.w + sx) * 4 + 3] > 40) {
              pts.push({ x: (sx - M.anchor.x) * SCALE, y: (sy - M.anchor.y) * SCALE, r: 4 });
            }
          }
        }
        if (!pts.length) pts = null;
      } catch (_) { pts = null; }
      HIT_MASKS[dir] = pts || fallbackMask(dir.split('/').pop());
    }
  }

  function tryAttackHits() {
    if (p.state !== 'attack' || p.t < HIT_FROM || p.t > HIT_TO) return;
    const mask = HIT_MASKS[animFrame()];
    if (!mask) return;
    const facingAngle = p.facing < 0 ? Math.PI : 0;
    const aimOffset = p.attackAngle - facingAngle;
    const cos = Math.cos(aimOffset), sin = Math.sin(aimOffset);
    for (const e of enemies) {
      if (e.dead || e.invuln > 0 || p.attackHits.has(e)) continue;
      const ex = e.x, ey = e.y - e.def.h / 2;
      let hit = false;
      for (const pt of mask) {
        const localX = p.facing < 0 ? -pt.x : pt.x;
        const x = p.x + (p.attackUsesAim ? localX * cos - pt.y * sin : p.facing * pt.x);
        const y = p.y + (p.attackUsesAim ? localX * sin + pt.y * cos : pt.y);
        const rr = e.r + pt.r, dx = x - ex, dy = y - ey;
        if (dx * dx + dy * dy <= rr * rr) { hit = true; break; }
      }
      if (!hit) continue;

      p.attackHits.add(e);
      const power = p.hitDamage;         // 1x (chém thường) .. 2x (sạc 1.75s)
      const critChance = CRITICAL_HIT_CHANCE + CHARGE_CRIT_BONUS * clamp(p.chargeRatio || 0, 0, 1);
      const critical = Math.random() < critChance;
      const damage = power * (critical ? CRITICAL_HIT_MULTIPLIER : 1);
      e.hp -= damage;
      addDamageNumber(ex, e.y - e.h - 10, damage, '#f2ead8', critical);
      if (window.GAME_AUDIO) window.GAME_AUDIO.play('hit');
      sendEnemyHit(e, damage, 'sword', critical);
      e.flash = .18;
      e.kx += p.facing * 260 * power; e.ky -= 70;
      freeze = Math.max(freeze, .055 + (power - 1) * .03); // đứng khung hình lâu hơn khi sạc
      shake = Math.max(shake, 4.5 + (power - 1) * 8);      // trúng càng mạnh, rung càng dữ (4.5 -> 12.5)
      spark(ex, ey, '#bff4ff', 10 + Math.round((power - 1) * 10)); ring(ex, ey);
      const side = ex >= p.x ? 1 : -1; // vệt quét về phía quái, chỉ lật trái/phải như asset gốc
      slashImpact(ex, ey, e.r * 2, side, p.attackUsesAim ? p.attackAngle : null);
      if (e.hp <= 0) { killEnemy(e, ex, ey, '#ffb46b'); if (!stageEnding && stageEndDelay <= 0 && !stageSummary) shake = Math.max(shake, 6); }
    }
  }

  // Mũi tên bay thẳng theo hướng đang nhìn; tầm bay tỉ lệ thời gian giữ chuột.
  function updateArrows(dt) {
    for (let i = arrows.length - 1; i >= 0; i--) {
      const ar = arrows[i];
      const step = ar.speed * dt;
      ar.x += ar.dx * step; ar.y += ar.dy * step;
      ar.travelled += step;
      if (ar.travelled >= ar.range) {
        // Hết đà mà không trúng quái: cắm xuống đất, mất đầu mũi tên, rồi mờ dần.
        stuckArrows.push({ x: ar.x, y: ar.y, angle: ar.angle, life: STUCK_ARROW_LIFE,
          depth: 0, ground: true, enemy: null, ox: 0, oy: 0 });
        arrows.splice(i, 1); continue;
      }
      for (const e of enemies) {
        if (e.dead || e.invuln > 0) continue;
        if (ar.hit && ar.hit.has(e)) continue;
        const ex = e.x, ey = clamp(ar.y, e.y - e.h, e.y);
        // Mũi tên bay ngang ở độ cao đã căng trong cung -> so với toàn thân quái, không chỉ tâm.
        if (ar.x < e.x - e.r - 8 || ar.x > e.x + e.r + 8 ||
            ar.y < e.y - e.h - 8 || ar.y > e.y + 8) continue;
        if (ar.hit) ar.hit.add(e);
        const critChance = CRITICAL_HIT_CHANCE + CHARGE_CRIT_BONUS * clamp(ar.ratio || 0, 0, 1);
        const critical = Math.random() < critChance;
        const damage = ar.damage * (critical ? CRITICAL_HIT_MULTIPLIER : 1);
        e.hp -= damage;
        addDamageNumber(ex, e.y - e.h - 10, damage, '#f2ead8', critical);
        e.flash = .18;
        if (window.GAME_AUDIO) window.GAME_AUDIO.play('hit');
        sendEnemyHit(e, damage, 'arrow', critical);
        e.kx += ar.dx * 200; e.ky += ar.dy * 200 - 40;
        spark(ex, ey, '#ffe9a8', 8); ring(ex, ey);
        if (!stageEnding && stageEndDelay <= 0 && !stageSummary) shake = Math.max(shake, 3);
        const willPierce = (ar.pierceChance || 0) > 0 && Math.random() < ar.pierceChance && (ar.pierced || 0) < 1;
        if (!willPierce) {
          // Càng căng thì cắm càng sâu (tối đa 2,75/4 chiều dài tên), vẫn tính từ mép thân phía tên tới.
          const dep = clamp(ar.stickDepth || STICK_MIN, 1, e.r * 2 - 4);
          const sx = ar.dx >= 0 ? e.x - e.r + dep : e.x + e.r - dep;
          const sy = clamp(ar.y, e.y - e.def.h + 4, e.y - 4);
          const sprHit = enemySprite(e);
          const lx = Math.round(sx - (e.x + sprHit.lean + sprHit.x0));
          const ly = Math.round(sy - (e.y + sprHit.y0));
          const hitImg = sprHit.img, hw = hitImg.width, hh = hitImg.height;
          const hlx = clamp(lx, 0, hw - 1);
          const hcol = hitImg.getContext('2d').getImageData(hlx, 0, 1, hh).data;
          let top = -1, bot = -1;
          for (let py = 0; py < hh; py++) { if (hcol[py * 4 + 3] > 20) { if (top < 0) top = py; bot = py; } }
          const span = Math.max(1, bot - top);
          const u = hlx / Math.max(1, hw - 1);
          const v = top >= 0 ? clamp((ly - top) / span, 0, 1) : 0.5;
          stuckArrows.push({ x: sx, y: sy, angle: ar.angle, life: STUCK_ARROW_LIFE, depth: dep,
            enemy: e, ox: sx - e.x, oy: sy - e.y, lx: hlx, ly, u, v });
        } else {
          ar.pierced = (ar.pierced || 0) + 1;
          spark(ex, ey, '#ffffff', 4);
        }
        const killed = e.hp <= 0;
        if (killed) killEnemy(e, ex, ey, '#ffb46b');
        if (willPierce) {
          // xuyên qua: kể cả quái chết vẫn giữ mũi tên bay tiếp
        } else {
          arrows.splice(i, 1); break;
        }
      }
    }
  }

  // Mũi tên đã cắm: đi theo quái (kể cả lúc bị đẩy), mờ dần rồi mất sau 2.5s.
  // Quái chết thì mất cùng quái — không để mũi tên lơ lửng khi đã không còn thân để cắm.
  function updateStuckArrows(dt) {
    for (let i = stuckArrows.length - 1; i >= 0; i--) {
      const s = stuckArrows[i];
      s.life -= dt;
      if (s.life <= 0 || (s.enemy && s.enemy.dead)) { stuckArrows.splice(i, 1); continue; }
      if (!s.ground && s.enemy) {
        let dy = 0;
        if (s.enemy.type === 'slime' && s.enemy.state === 'attack') {
          const windup = 0.28, rush = 0.16, recover = 0.32;
          const tA = s.enemy.t;
          if (tA < windup) dy = 0;
          else if (tA < windup + rush) dy = -Math.sin(((tA - windup) / rush) * Math.PI) * (10 * (s.enemy.scale || 1));
          else dy = -Math.sin((1 - clamp((tA - windup - rush) / recover, 0, 1)) * Math.PI) * (4 * (s.enemy.scale || 1));
        }
        if (s.enemy.type === 'slime' && s.lx != null) {
          const spr = enemySprite(s.enemy);
          const img = spr.img, w = img.width, h = img.height;
          const lx = clamp(Math.round((s.u != null ? s.u * (w - 1) : s.lx)), 0, w - 1);
          const g = img.getContext('2d');
          const col = g.getImageData(lx, 0, 1, h).data;
          let top = -1, bot = -1;
          for (let py = 0; py < h; py++) { if (col[py * 4 + 3] > 20) { if (top < 0) top = py; bot = py; } }
          if (top >= 0) {
            const span = Math.max(1, bot - top);
            const py = clamp(Math.round(top + (s.v != null ? s.v : 0.5) * span), 0, h - 1);
            s.x = s.enemy.x + spr.lean + spr.x0 + lx;
            s.y = s.enemy.y + spr.y0 + py + dy;
          } else {
            s.x = s.enemy.x + s.ox; s.y = s.enemy.y + s.oy + dy;
          }
        } else {
          s.x = s.enemy.x + s.ox; s.y = s.enemy.y + s.oy + dy;
        }
      }
    }
  }

  /* ---------------- update ---------------- */
  // State machine chung — giữ nguyên hành vi kiếm sĩ, thêm nhánh bắn cung.
  function updateHero(o, dt, wantAttack, wantDash, ix, iy, movementStrength = 1) {
    if (stageClearing && playerHealth <= 0) {
      o.state = 'idle'; o.t = 0; o.vx = o.vy = 0;
      o.chargeT = 0; o.chargeRatio = 0; o.pendingRelease = false;
      return;
    }
    const archer = o === a;
    o.dashCd = Math.max(0, o.dashCd - dt);
    o.attackCd = Math.max(0, o.attackCd - dt);
    const px0 = o.x, py0 = o.y;

    if (ix || iy) {
      const len = Math.hypot(ix, iy); ix /= len; iy /= len;
      // Đang chém/bắn/lướt/sạc/thu (hoặc vừa bấm) thì KHÔNG đổi hướng theo phím đi.
      // (Lúc sạc, hướng trái/phải do chuột quyết định — xem updateAim(). Lúc thu: khóa hẳn.)
      if (o.state !== 'attack' && o.state !== 'dash' && o.state !== 'charge' &&
          o.state !== 'stow' && !wantAttack && !wantDash) {
        o.dx = ix; o.dy = iy;
        if (ix !== 0) o.facing = ix > 0 ? 1 : -1;
      }
    }

    if (wantDash && o.dashCd <= 0 && o.state !== 'dash') {
      if (o.state === 'charge') { mouseHeld = false; o.chargeRatio = 0; }
      mousePending = false; mouseHeld = false;
      o.pendingRelease = false; o.hitDamage = 1; // lướt hủy cả đòn đang sạc chờ
      if (archer) { o.shotRatio = 0; o.zoomRatio = 0; o.shotFired = false; }
      ghosts.length = 0; ghostTick = 0;
      setStateFor(o, 'dash'); o.dashCd = DASH_CD; o.attackCd = 0; // lướt được cả khi đang đánh
    }

    if (o.state === 'charge') {
      o.chargeT = Math.min(CHARGE_MAX, o.chargeT + dt);
      o.chargeRatio = o.chargeT / CHARGE_MAX;
      shake = Math.max(shake, o.chargeRatio * 1.4); // rung nhỏ dần lên theo thời gian giữ
      // Kiếm đứng frame 1; cung chạy tới frame căng rồi ĐỨNG đó, zoom mới bắt đầu.
      if (archer) {
        o.t = Math.min(o.t + dt, ARCHER_DRAW_HOLD);
        o.zoomRatio = zoomFromHold(o.chargeT);
      } else o.t += dt;
    } else if (o.state === 'dash') {
      o.x += o.dx * DASH_SPEED * dt; o.y += o.dy * DASH_SPEED * dt;
      o.t += dt;
      if (++ghostTick % GHOST_EVERY === 0) {
        ghosts.push({ x: o.x, y: o.y, facing: o.facing, archer, life: GHOST_LIFE });
        if (ghosts.length > GHOST_MAX) ghosts.shift();
      }
      if (o.t >= DASH_TIME) setStateFor(o, 'idle');
    } else if (o.state === 'attack') {
      o.t += dt;
      if (archer) {
        if (!o.shotFired && o.t >= ARROW_FIRE_AT) fireArrow();
      } else tryAttackHits();
      const dur = archer ? ARCHER_ATTACK_DUR : ATTACK_DUR;
      // Bắn xong thì chạy ngược animation đưa cung về sau lưng, rồi mới về idle.
      if (o.t >= dur) setStateFor(o, archer ? 'stow' : 'idle');
    } else if (archer && o.state === 'stow') {
      o.t += dt;
      if (o.t >= STOW_DUR) setStateFor(o, 'idle');
      else if ((wantAttack || o.pendingRelease) && o.attackCd <= 0) setStateFor(o, 'attack');
    } else {
      if (ix || iy) {
        const sp = archer ? ARCHER_SPEED : SPEED;
        setStateFor(o, 'walk');
        o.x += ix * sp * dt * movementStrength;
        o.y += iy * sp * dt * movementStrength;
      }
      else setStateFor(o, 'idle');
      o.t += dt;
      if ((wantAttack || o.pendingRelease) && o.attackCd <= 0) setStateFor(o, 'attack');
    }

    o.x = clamp(o.x, BOUND.x0, BOUND.x1);
    o.y = clamp(o.y, BOUND.y0, BOUND.y1);
    o.vx = (o.x - px0) / dt; o.vy = (o.y - py0) / dt;
  }

  // Cung thủ xoay 360° theo chuột; kiếm sĩ vẫn chỉ lật trái/phải như cũ.
  function updateAim() {
    if (active !== 'archer') return;
    let dx, dy;
    if (touchAimActive) {
      dx = touchAimX; dy = touchAimY;
    } else {
      if (mouseX === null || mouseY === null) return;
      const wx = mouseX / zoom + cam.x, wy = mouseY / zoom + cam.y;
      dx = wx - a.x; dy = wy - (a.y + BOW_PIVOT_Y);
      if (Math.hypot(dx, dy) < 8) return; // quá gần tâm thì giữ hướng cũ, tránh giật
    }
    a.aim = Math.atan2(dy, dx);
    a.aimDx = Math.cos(a.aim); a.aimDy = Math.sin(a.aim);
    // Lúc căng/bắn: player đứng yên nhưng lật trái/phải THEO CHUỘT.
    // Lúc thu cung: KHÓA hướng, chỉ được xoay lại sau khi animation kết thúc (idle/walk).
    // Vùng chết gần hướng thẳng đứng để không giật qua lại liên tục.
    if (a.state === 'charge' || a.state === 'attack') {
      if (a.aimDx > 0.15) a.facing = 1;
      else if (a.aimDx < -0.15) a.facing = -1;
    }
  }

  function update(dt) {
    if (stageSummary) {
      aimStick.pointerId = null; aimStick.engaged = false; aimStick.x = aimStick.y = 0;
      moveStick.pointerId = null; moveStick.x = moveStick.y = 0;
      mouseHeld = false; mousePending = false;
      pressTarget = null;
      keys['KeyW']=keys['KeyA']=keys['KeyS']=keys['KeyD']=keys['ArrowUp']=keys['ArrowDown']=keys['ArrowLeft']=keys['ArrowRight']=false;
      shake = Math.max(0, shake - dt * 22);
      return;
    }
    if (stageEndDelay > 0) {
      stageEndDelay = Math.max(0, stageEndDelay - dt);
      aimStick.pointerId = null; aimStick.engaged = false; aimStick.x = aimStick.y = 0;
      moveStick.pointerId = null; moveStick.x = moveStick.y = 0;
      mouseHeld = false; mousePending = false;
      pressTarget = null;
      keys['KeyW']=keys['KeyA']=keys['KeyS']=keys['KeyD']=keys['ArrowUp']=keys['ArrowDown']=keys['ArrowLeft']=keys['ArrowRight']=false;
      shake = Math.max(0, shake - dt * 22);
      for (let i = deathFx.length - 1; i >= 0; i--) {
        deathFx[i].life += dt;
        if (deathFx[i].life >= deathFx[i].max) deathFx.splice(i, 1);
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const q = particles[i];
        q.life -= dt;
        q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 320 * dt;
        if (q.life <= 0) particles.splice(i, 1);
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        rings[i].t += dt;
        if (rings[i].t >= rings[i].life) rings.splice(i, 1);
      }
      if (stageEndDelay <= 0) showStageSummaryNow();
      return;
    }
    // Failsafe: if ending was triggered but delay got lost, show summary.
    if (stageClearing && stageEnding && !stageSummary && stageEndDelay <= 0) {
      shake = Math.max(0, shake - dt * 22);
      showStageSummaryNow();
      return;
    }
    if (freeze > 0) {
      freeze = Math.max(0, freeze - dt);
      shake = Math.max(0, shake - dt * 18);
      return;
    }
    updateDamageNumbers(dt);
    playerInvulnerability = Math.max(0, playerInvulnerability - dt);
    updatePoison(dt);
    if (stageClearing && playerHealth <= 0) {
      mouseHeld = false; mousePending = false; pressTarget = null;
      queue.attack = queue.dash = 0;
    }
    const touchPlayer = hero();
    if ((!stageClearing || playerHealth > 0) && aimStick.engaged &&
        touchPlayer.attackCd <= 0 && touchPlayer.state !== 'attack' &&
        touchPlayer.state !== 'charge' && touchPlayer.state !== 'dash') {
      queue.attack++;
    }
    const wantAttack = queue.attack > 0, wantDash = queue.dash > 0;
    queue.attack = queue.dash = 0;
    if (mousePending && mouseHeld && pressTarget) {
      mousePressT += dt;
      if (mousePressT >= HOLD_THRESHOLD) { // đủ lâu -> chuyển hẳn sang sạc
        mousePending = false;
        pressTarget.pendingRelease = false;
        pressTarget.chargeT = 0; pressTarget.chargeRatio = 0;
        if (pressTarget !== a) pressTarget.hitDamage = 1;
        setStateFor(pressTarget, 'charge');
      }
    }

    const keyX = (held('ArrowRight', 'KeyD') ? 1 : 0) - (held('ArrowLeft', 'KeyA') ? 1 : 0);
    const keyY = (held('ArrowDown', 'KeyS') ? 1 : 0) - (held('ArrowUp', 'KeyW') ? 1 : 0);
    const ix = clamp(keyX + moveStick.x, -1, 1);
    const iy = clamp(keyY + moveStick.y, -1, 1);
    const movementStrength = keyX || keyY ? 1 : moveStick.strength;
    if (active === 'swordsman' && (keyX || keyY) && !aimStick.engaged) p.aimAngle = null;
    tickCount++;
    updateAim();
    const o = hero();
    updateHero(o, dt, wantAttack, wantDash, ix, iy, movementStrength);
    if (active === 'archer' && (a.state === 'charge' || a.state === 'attack')) smoothBowAngle(dt);

    const room = window.MULTIPLAYER && window.MULTIPLAYER.room;
    const ownsEnemyWorld = !room || room.ownerId === window.MULTIPLAYER.playerId;
    if (ownsEnemyWorld) {
      if (!stageClearing || stagePhase === 'active') {
        for (const e of enemies) if (!e.dead) updateEnemy(e, dt);
      }

      // Quái đẩy nhau nhẹ để không chồng lên nhau.
      for (let i = 0; i < enemies.length; i++) {
        const e1 = enemies[i]; if (e1.dead) continue;
        for (let j = i + 1; j < enemies.length; j++) {
          const e2 = enemies[j]; if (e2.dead) continue;
          const dx = e2.x - e1.x, dy = e2.y - e1.y;
          const raw = Math.hypot(dx, dy), d = raw || 1, min = e1.r + e2.r;
          if (d < min) {
            const push = (min - d) * 0.5;
            const nx = raw > .001 ? dx / d : 1, ny = raw > .001 ? dy / d : 0;
            e1.x -= nx * push; e1.y -= ny * push;
            e2.x += nx * push; e2.y += ny * push;
          }
        }
      }

      // Quái KHÔNG chặn player: player đi qua sẽ đẩy quái ra.
      for (const e of enemies) {
        if (e.dead) continue;
        applyEnemyAttackToLocalPlayer(e);
        if (stageClearing && playerHealth <= 0) continue;
        const py = clamp(e.y, o.y - PLAYER_H, o.y);
        const dx = e.x - o.x, dy = e.y - py;
        const raw = Math.hypot(dx, dy), d = raw || 1, min = PLAYER_R + e.r;
        if (d < min) {
          const nx = raw > .001 ? dx / d : (e.facing || 1), ny = raw > .001 ? dy / d : 0;
          e.x = o.x + nx * min; e.y = py + ny * min;
          e.kx += nx * 70 + o.vx * .18;
          e.ky += ny * 70 + o.vy * .18;
        }
      }

      if (!stageClearing) {
        respawnT -= dt;
        if (respawnT <= 0 && enemies.length < 5) { spawnRandom(); respawnT = 2.5; }
      }
    } else {
      updateRemoteEnemyPositions();
      for (const e of enemies) applyEnemyAttackToLocalPlayer(e);
      for (let i = enemies.length - 1; i >= 0; i--) {
        if (enemies[i].dead) enemies.splice(i, 1);
      }
    }

    for (let i = deathFx.length - 1; i >= 0; i--) {
      deathFx[i].life += dt;
      if (deathFx[i].life >= deathFx[i].max) deathFx.splice(i, 1);
    }

    for (let i = ghosts.length - 1; i >= 0; i--) {
      ghosts[i].life -= dt;
      if (ghosts[i].life <= 0) ghosts.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i];
      q.life -= dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 320 * dt;
      if (q.life <= 0) particles.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      rings[i].t += dt;
      if (rings[i].t >= rings[i].life) rings.splice(i, 1);
    }
    for (let i = slashHits.length - 1; i >= 0; i--) {
      slashHits[i].t += dt;
      if (slashHits[i].t >= slashHits[i].life) slashHits.splice(i, 1);
    }
    updateArrows(dt);
    updateStuckArrows(dt);
    updateStageProgress(dt);
    if (stageClearing && !stageSummary && stageEndDelay <= 0) {
      const livingPlayers = getPlayerTargets().filter(target => target.health > 0).length;
      if (livingPlayers === 0) showStageSummary();
    }
    if (stageEnding || stageEndDelay > 0 || stageSummary) {
      shake = 0;
    }

    // Chỉ BẮT ĐẦU zoom sau khi đã kéo cung xong (frame 8); mức lùi vừa phải, về zoom gốc sau khi bắn.
    let targetZoom = ZOOM_BASE;
    if (active === 'archer' && (a.state === 'charge' || a.state === 'attack')) {
      const ratio = a.state === 'charge' ? zoomFromHold(a.chargeT) : a.zoomRatio;
      targetZoom = ZOOM_BASE - (ZOOM_BASE - ZOOM_MIN) * ratio;
    }
    zoom += (targetZoom - zoom) * Math.min(1, dt * 12);
    seeW = VIEW_W / zoom; seeH = VIEW_H / zoom;

    const tx = clamp(o.x - seeW / 2, 0, WORLD_W - seeW);
    const ty = clamp(o.y + BODY_CY - seeH / 2, 0, WORLD_H - seeH);
    cam.x += (tx - cam.x) * Math.min(1, dt * 8);
    cam.y += (ty - cam.y) * Math.min(1, dt * 8);
    shake = Math.max(0, shake - dt * 22);
  }

  /* ---------------- sprite cache: render 1 lần, sau này chỉ drawImage ---------------- */
  const BODY_SPRITE = Object.create(null), ENEMY_SPRITE = Object.create(null);
  const PARTICLE_SPRITE = Object.create(null), RING_SPRITE = Object.create(null);
  const HP_SPRITE = Object.create(null);
  let BAR_BG = null, BAR_FG = null;
  const BAR_W = 100, BAR_H = 10;

  // Ghép sẵn 4 layer thân (body/coat/belt/head) thành 1 ảnh; vũ khí vẽ riêng để còn xoay/bob.
  function bodySprite(dir, order, manifest, paletteOverride = null) {
    const palette = paletteOverride || (window.SPRITE_APPEARANCE ? window.SPRITE_APPEARANCE.getPalette() : {});
    const paletteKey = [palette.coat || '', palette.belt || ''].join(',');
    const key = (manifest === A ? 'A|' : 'M|') + dir + '|' + order.filter(l => l !== 'weapon').join('') + '|' + paletteKey;
    let c = BODY_SPRITE[key];
    if (c) return c;
    const { crop } = manifest;
    c = makeCanvas(crop.w * SCALE, crop.h * SCALE);
    const g = c.getContext('2d');
    for (const layer of order) {
      if (layer === 'weapon') continue;
      const source = IMG[dir + '/' + layer];
      const sprite = window.SPRITE_APPEARANCE ? window.SPRITE_APPEARANCE.tint(source, layer, palette) : source;
      g.drawImage(sprite, crop.x, crop.y, crop.w, crop.h,
        0, 0, crop.w * SCALE, crop.h * SCALE);
    }
    BODY_SPRITE[key] = c;
    return c;
  }

  function addCharacterDissolve({ x, y, facing, manifest, frameDir, weaponDir, order, palette, bowRotation = 0 }) {
    const { crop, anchor } = manifest;
    const sprite = makeCanvas(crop.w * SCALE * 2, crop.h * SCALE);
    const g = sprite.getContext('2d');
    const bx = -anchor.x * SCALE, by = -anchor.y * SCALE;
    const body = bodySprite(frameDir, order, manifest, palette);
    const drawWeapon = () => {
      const weapon = IMG[weaponDir + '/weapon'];
      if (!weapon || !weapon.complete || !weapon.naturalWidth) return;
      g.save();
      if (manifest === A) {
        g.translate(BOW_PIVOT_X, BOW_PIVOT_Y);
        g.rotate(bowRotation);
        g.translate(-BOW_PIVOT_X, -BOW_PIVOT_Y);
      }
      g.drawImage(weapon, crop.x, crop.y, crop.w, crop.h,
        bx, by, crop.w * SCALE, crop.h * SCALE);
      g.restore();
    };
    g.translate(crop.w * SCALE, anchor.y * SCALE);
    g.scale(facing < 0 ? -1 : 1, 1);
    if (order[0] === 'weapon') drawWeapon();
    g.drawImage(body, bx, by);
    if (order[0] !== 'weapon') drawWeapon();

    const pixels = g.getImageData(0, 0, sprite.width, sprite.height).data;
    const blocks = [];
    const pixelSize = 4;
    for (let py = 0; py < sprite.height; py += pixelSize) {
      for (let px = 0; px < sprite.width; px += pixelSize) {
        let visible = false;
        for (let sy = py; sy < Math.min(py + pixelSize, sprite.height) && !visible; sy++) {
          for (let sx = px; sx < Math.min(px + pixelSize, sprite.width); sx++) {
            if (pixels[(sy * sprite.width + sx) * 4 + 3] > 20) {
              visible = true;
              break;
            }
          }
        }
        if (visible) blocks.push({ x: px, y: py });
      }
    }
    deathFx.push({
      x, y, x0: -crop.w * SCALE, y0: -anchor.y * SCALE, lean: 0,
      life: 0, max: 0.9, px: pixelSize, blocks,
    });
  }

  function addLocalPlayerDissolve(player) {
    const isArcher = player === a;
    const manifest = isArcher ? A : M;
    const frameDir = isArcher ? archerAnimFrame() : animFrame();
    const weaponDir = isArcher
      ? (a.state === 'attack' || a.state === 'charge' || a.state === 'stow' ? frameDir : A.restWeapon)
      : (p.state === 'attack' || p.state === 'charge' ? frameDir : REST_WEAPON);
    const order = isArcher && archerBowOnTop() ? ARCHER_TOP_ORDER : LAYER_ORDER;
    addCharacterDissolve({
      x: player.x, y: player.y, facing: player.facing, manifest,
      frameDir, weaponDir, order,
      palette: window.SPRITE_APPEARANCE ? window.SPRITE_APPEARANCE.getPalette() : null,
      bowRotation: isArcher ? archerBowRot() : 0,
    });
  }

  // Quái: cache theo type/flash/hướng/trạng thái + frame chân/lean — cùng kích thước, cùng màu.
  function enemySprite(e) {
    const d = e.def, flash = e.flash > 0, fx = e.facing > 0 ? 1 : -1;
    const attacking = e.state === 'attack';
    const step = attacking ? 0 : (e.state === 'chase' ? Math.round(Math.sin(e.t * 11) * 6) : 0);
    const lean = attacking ? Math.round(Math.min(14, e.t * 90)) : 0;
    if (e.type === 'goblin') {
      const sprite = MONSTER_SPRITES.goblin;
      const moving = e.state === 'chase';
      const windup = 0.22;
      const strike = 0.28;
      const inStrike = attacking && e.t >= windup && e.t < (windup + strike);
      const inWindup = attacking && e.t < windup;
      // walk ch? khi ?ang di chuy?n (chase). ??ng y?n/ch? ??nh = idle.
      const frames = inStrike ? sprite.animations.attack : (moving ? sprite.animations.walk : sprite.animations.idle);
      const frame = inStrike
        ? Math.min(frames.length - 1, Math.floor(clamp((e.t - windup) / strike, 0, 0.999) * frames.length))
        : moving
          ? Math.floor(e.t * 12) % frames.length
          : Math.floor(e.t * 4) % frames.length; // idle animation when standing still
      const sourcePath = frames[frame];
      const sc = (e.scale || 1) * 1.35;
      const w = Math.round(sprite.w * sc), h = Math.round(sprite.h * sc);
      const animKey = inStrike ? 'a' : (moving ? 'w' : 'i');
      const key = `goblin|${flash ? 1 : 0}|${fx}|${animKey}${frame}|${Math.round(sc * 100)}`;
      let cached = ENEMY_SPRITE[key];
      if (cached) return cached;
      const canvas = makeCanvas(w, h);
      const g = canvas.getContext('2d');
      const source = MONSTER_IMG[sourcePath];
      if (source && source.complete && source.naturalWidth > 0) {
        g.save();
        g.translate(fx > 0 ? 0 : w, 0);
        g.scale(fx > 0 ? 1 : -1, 1);
        g.drawImage(source, 0, 0, sprite.w, sprite.h, 0, 0, w, h);
        if (flash) {
          g.globalCompositeOperation = 'source-atop';
          g.fillStyle = '#fff';
          g.fillRect(0, 0, w, h);
        }
        g.restore();
      }
      cached = {
        img: canvas,
        x0: -Math.round(sprite.anchor.x * sc),
        y0: -Math.round(sprite.anchor.y * sc),
        lean: 0,
      };
      ENEMY_SPRITE[key] = cached;
      return cached;
    }
    if (e.type === 'bat') {
      const sprite = MONSTER_SPRITES.bat;
      const frames = sprite.animations[attacking ? 'attack' : 'fly'];
      const frame = attacking
        ? Math.min(frames.length - 1, Math.floor(clamp(e.t / 0.34, 0, 0.999) * frames.length))
        : Math.floor(e.t * 10) % frames.length;
      const sourcePath = frames[frame];
      const sc = e.scale || 1;
      const w = Math.round(sprite.w * sc), h = Math.round(sprite.h * sc);
      const key = `bat|${flash ? 1 : 0}|${fx}|${attacking ? 'a' : 'f'}${frame}|${Math.round(sc * 100)}`;
      let cached = ENEMY_SPRITE[key];
      if (cached) return cached;

      const canvas = makeCanvas(w, h);
      const imageContext = canvas.getContext('2d');
      const source = MONSTER_IMG[sourcePath];
      if (source && source.complete && source.naturalWidth > 0) {
        imageContext.save();
        imageContext.translate(fx > 0 ? 0 : w, 0);
        imageContext.scale(fx > 0 ? 1 : -1, 1);
        imageContext.drawImage(source, 0, 0, sprite.w, sprite.h, 0, 0, w, h);
        if (flash) {
          imageContext.globalCompositeOperation = 'source-atop';
          imageContext.fillStyle = '#fff';
          imageContext.fillRect(0, 0, w, h);
        }
        imageContext.restore();
      }
      cached = {
        img: canvas,
        x0: -Math.round(sprite.anchor.x * sc),
        y0: -Math.round(sprite.anchor.y * sc),
        lean: 0,
      };
      ENEMY_SPRITE[key] = cached;
      return cached;
    }
    if (e.type === 'slime') {
      const slime = MONSTER_SPRITES.slime;
      const frameList = slime.animations.walk;
      const nF = frameList.length;
      const idleFrame = slime.animations.idle[0];
      let fi = 0, useIdle = false, animKey = 'i', hopLift = 0;
      if (e.state === 'attack') {
        // Attack: giữ frame đầu (gồng) -> chạy frames thật nhanh (húc) -> chạy ngược về frame đầu (hồi)
        const windup = 0.28, rush = 0.16, recover = 0.32;
        const tA = e.t;
        if (tA < windup) {
          fi = 0; animKey = 'aw0';
        } else if (tA < windup + rush) {
          const p = (tA - windup) / rush;
          fi = Math.min(nF - 1, Math.floor(p * nF));
          animKey = 'ar' + fi;
        } else {
          const p = clamp((tA - windup - rush) / recover, 0, 1);
          fi = Math.max(0, Math.round((1 - p) * (nF - 1)));
          animKey = 'ac' + fi;
        }
      } else if (e.hop === 'hop') {
        const pHop = clamp(e.t, 0, 1);
        const up = pHop <= 0.5;
        const k = up ? (pHop / 0.5) : ((1 - pHop) / 0.5);
        fi = Math.min(nF - 1, Math.floor(k * nF));
        animKey = 'h' + fi;
      } else {
        useIdle = true; fi = 0; animKey = 'i';
      }
      const key = 'slime|' + (flash?1:0) + '|' + fx + '|' + animKey + '|' + (e.color||'#7bd35a') + '|' + Math.round((e.scale||1)*100);
      let s = ENEMY_SPRITE[key];
      if (s) return s;
      const sc = e.scale || 1;
      const w = Math.round(slime.w * sc), h = Math.round(slime.h * sc);
      const ax = Math.round(slime.anchor.x * sc), ay = Math.round(slime.anchor.y * sc);
      const c = makeCanvas(w, h);
      const g = c.getContext('2d');
      const src = (useIdle ? (MONSTER_IMG[idleFrame] || MONSTER_IMG[frameList[0]]) : (MONSTER_IMG[frameList[fi]] || MONSTER_IMG[idleFrame]));
      if (src && src.complete && src.naturalWidth > 0) {
        g.save();
        g.translate(fx > 0 ? 0 : w, 0); g.scale(fx > 0 ? 1 : -1, 1);
        g.drawImage(src, 0, 0, slime.w, slime.h, 0, 0, w, h);
        if (flash) {
          g.globalCompositeOperation = 'source-atop';
          g.fillStyle = '#fff';
          g.fillRect(0, 0, w, h);
        } else if (e.color && e.color !== '#7bd35a') {
          g.globalCompositeOperation = 'source-atop'; g.fillStyle = e.color; g.globalAlpha = 0.55; g.fillRect(0,0,w,h);
        }
        g.restore();
      } else {
        g.fillStyle = flash ? '#fff' : (e.color || '#7bd35a');
        g.fillRect(0, h*0.2, w, h*0.8);
      }
      s = { img: c, x0: -ax, y0: -ay, lean: 0 };
      ENEMY_SPRITE[key] = s;
      return s;
    }
    const key = e.type + '|' + (flash?1:0) + '|' + fx + '|' + (attacking ? 'a'+lean : 'c'+step);
    let s = ENEMY_SPRITE[key];
    if (s) return s;
    const eye = Math.max(4, Math.round(d.r * .2)), leg = Math.max(6, Math.round(d.r * .34));
    const x0 = -d.r - 32, y0 = -d.h - eye - 2;
    const c = makeCanvas(d.r * 2 + 64, d.h + eye + 4);
    const g = c.getContext('2d');
    g.translate(-x0, -y0);
    g.fillStyle = flash ? '#fff' : '#1d1730';
    g.beginPath(); g.ellipse(-leg/2, -3 + step, leg/2, 3, 0, 0, Math.PI*2); g.fill();
    g.beginPath(); g.ellipse(2 + leg/2, -3 - step, leg/2, 3, 0, 0, Math.PI*2); g.fill();
    g.fillStyle = flash ? '#fff' : d.body;
    g.beginPath(); g.ellipse(0, -d.h/2, d.r, d.h/2, 0, 0, Math.PI*2); g.fill();
    g.fillStyle = flash ? '#fff' : d.eye;
    const ex0 = fx > 0 ? d.r - eye : -d.r + eye;
    g.beginPath(); g.ellipse(ex0, -d.h - eye/2, eye, eye/2, 0, 0, Math.PI*2); g.fill();
    if (attacking) {
      const cw = Math.round(d.r * .55);
      g.fillStyle = flash ? '#fff' : d.body;
      g.fillRect(fx > 0 ? d.r - 4 : -d.r - cw + 4, -d.h + d.r, cw, 4);
    }
    s = { img: c, x0, y0, lean: fx * lean };
    ENEMY_SPRITE[key] = s;
    return s;
  }

  function hpSprite(r) {
    let s = HP_SPRITE[r];
    if (s) return s;
    const bg = makeCanvas(r * 2, 3), fg = makeCanvas(r * 2, 3);
    bg.getContext('2d').fillStyle = 'rgba(0,0,0,.6)'; bg.getContext('2d').fillRect(0, 0, r * 2, 3);
    fg.getContext('2d').fillStyle = '#ff5d73'; fg.getContext('2d').fillRect(0, 0, r * 2, 3);
    s = { bg, fg }; HP_SPRITE[r] = s; return s;
  }
  function particleSprite(color, size) {
    const key = color + '|' + size;
    let c = PARTICLE_SPRITE[key];
    if (c) return c;
    c = makeCanvas(size, size);
    const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, size, size);
    PARTICLE_SPRITE[key] = c; return c;
  }
  function ringSprite(radius) {
    let c = RING_SPRITE[radius];
    if (c) return c;
    const size = radius * 2 + 6;
    c = makeCanvas(size, size);
    const g = c.getContext('2d');
    g.translate(size / 2, size / 2);
    g.strokeStyle = '#bff4ff'; g.lineWidth = 2;
    g.beginPath(); g.arc(0, 0, radius, 0, 7); g.stroke();
    RING_SPRITE[radius] = c; return c;
  }
  function barSprites() {
    if (BAR_BG) return;
    BAR_BG = makeCanvas(BAR_W, BAR_H); BAR_FG = makeCanvas(BAR_W, BAR_H);
    BAR_BG.getContext('2d').fillStyle = 'rgba(255,180,107,.25)';
    BAR_BG.getContext('2d').fillRect(0, 0, BAR_W, BAR_H);
    BAR_FG.getContext('2d').fillStyle = '#ffb46b';
    BAR_FG.getContext('2d').fillRect(0, 0, BAR_W, BAR_H);
  }

  function drawPlayerHpBar(x, y, health, maxHealth, alpha = 1) {
    const w = 52;
    const h = 6;
    const ratio = clamp(health / maxHealth, 0, 1);
    const bx = Math.round(x - w / 2);
    const by = Math.round(y + 10);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);
    ctx.fillStyle = '#273449';
    ctx.fillRect(bx, by, w, h);
    ctx.fillStyle = ratio > 0.5 ? '#7bd35a' : ratio > 0.25 ? '#ffd35a' : '#ff5d73';
    ctx.fillRect(bx, by, Math.round(w * ratio), h);
    ctx.strokeStyle = 'rgba(242,234,216,.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx - 0.5, by - 0.5, w + 1, h + 1);
    ctx.restore();
  }

  function drawTouchControls() {
    if (!touchControlsAvailable() || settingsOpen) return;
    const layout = touchStickLayout();
    const drawStick = (center, stick, label, activeNow) => {
      const { x, y } = center;
      const r = layout.radius;
      const cut = r * 0.24;
      const unit = layout.unit;
      ctx.save();
      ctx.globalAlpha = activeNow ? 0.88 : 0.54;
      ctx.beginPath();
      ctx.moveTo(x - r + cut, y - r);
      ctx.lineTo(x + r - cut, y - r);
      ctx.lineTo(x + r, y - r + cut);
      ctx.lineTo(x + r, y + r - cut);
      ctx.lineTo(x + r - cut, y + r);
      ctx.lineTo(x - r + cut, y + r);
      ctx.lineTo(x - r, y + r - cut);
      ctx.lineTo(x - r, y - r + cut);
      ctx.closePath();
      ctx.fillStyle = '#101827';
      ctx.fill();
      ctx.strokeStyle = '#d6b46a';
      ctx.lineWidth = 2 * unit;
      ctx.stroke();
      ctx.fillStyle = 'rgba(116,142,176,.38)';
      ctx.fillRect(x - 2 * unit, y - r + 12 * unit, 4 * unit, 8 * unit);
      ctx.fillRect(x - 2 * unit, y + r - 20 * unit, 4 * unit, 8 * unit);
      ctx.fillRect(x - r + 12 * unit, y - 2 * unit, 8 * unit, 4 * unit);
      ctx.fillRect(x + r - 20 * unit, y - 2 * unit, 8 * unit, 4 * unit);

      const thumbX = x + stick.x * r * 0.62;
      const thumbY = y + stick.y * r * 0.62;
      const thumb = 23 * unit;
      ctx.fillStyle = '#26354c';
      ctx.fillRect(thumbX - thumb, thumbY - thumb, thumb * 2, thumb * 2);
      ctx.strokeStyle = activeNow ? '#fff1bd' : '#9a8458';
      ctx.lineWidth = 2 * unit;
      ctx.strokeRect(thumbX - thumb + unit, thumbY - thumb + unit,
        thumb * 2 - 2 * unit, thumb * 2 - 2 * unit);
      ctx.fillStyle = '#d6b46a';
      ctx.fillRect(thumbX - 3 * unit, thumbY - 3 * unit, 6 * unit, 6 * unit);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${9 * unit}px "Segoe UI", Tahoma, Arial, sans-serif`;
      ctx.fillStyle = '#f2ead8';
      ctx.fillText(label, x, y + r + 14 * unit);
      ctx.restore();
    };
    drawStick(layout.move, moveStick, 'MOVE', moveStick.pointerId !== null);
    drawStick(layout.aim, aimStick, 'AIM / ATTACK', aimStick.engaged);
  }

  function drawSettingsButton() {
    const { x, y, size } = SETTINGS_BUTTON;
    ctx.save();
    ctx.fillStyle = 'rgba(10,16,27,.94)';
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = settingsOpen ? '#f2ead8' : '#d6b46a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);
    ctx.fillStyle = 'rgba(116,142,176,.65)';
    ctx.strokeStyle = 'rgba(116,142,176,.65)';
    [[x + 5, y + 5], [x + size - 9, y + 5], [x + 5, y + size - 9], [x + size - 9, y + size - 9]]
      .forEach(([cx, cy]) => ctx.fillRect(cx, cy, 4, 4));
    ctx.fillStyle = '#d6b46a';
    const cx = x + size / 2, cy = y + size / 2;
    ctx.fillRect(cx - 3, cy - 14, 6, 28);
    ctx.fillRect(cx - 14, cy - 3, 28, 6);
    ctx.fillRect(cx - 10, cy - 10, 6, 6);
    ctx.fillRect(cx + 4, cy - 10, 6, 6);
    ctx.fillRect(cx - 10, cy + 4, 6, 6);
    ctx.fillRect(cx + 4, cy + 4, 6, 6);
    ctx.fillStyle = '#101827';
    ctx.fillRect(cx - 4, cy - 4, 8, 8);
    ctx.strokeStyle = '#f2ead8';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 3.5, cy - 3.5, 7, 7);
    ctx.restore();
  }

  function drawSettingsPanel() {
    if (!settingsOpen) return;
    const { x, y, w, h } = SETTINGS_PANEL;
    const volume = window.GAME_AUDIO ? window.GAME_AUDIO.getVolume() : 0;
    ctx.save();
    ctx.fillStyle = 'rgba(4,7,12,.76)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#101827';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#d6b46a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.strokeStyle = 'rgba(116,142,176,.78)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 7, y + 7, w - 14, h - 14);
    ctx.fillStyle = '#d6b46a';
    [[x + 8, y + 8], [x + w - 12, y + 8], [x + 8, y + h - 12], [x + w - 12, y + h - 12]]
      .forEach(([cx, cy]) => ctx.fillRect(cx, cy, 4, 4));

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2ead8';
    ctx.font = '700 17px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText('CÀI ĐẶT', x + w / 2, y + 34);
    ctx.fillStyle = 'rgba(214,180,106,.55)';
    ctx.fillRect(x + 24, y + 58, w - 48, 2);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#b9ab8f';
    ctx.font = '700 10px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText('ÂM LƯỢNG', x + 34, y + 91);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f2ead8';
    ctx.fillText(`${Math.round(volume * 100)}%`, x + w - 34, y + 91);
    ctx.fillStyle = '#273449';
    ctx.fillRect(VOLUME_SLIDER.x, VOLUME_SLIDER.y, VOLUME_SLIDER.w, VOLUME_SLIDER.h);
    ctx.fillStyle = '#d6b46a';
    ctx.fillRect(VOLUME_SLIDER.x, VOLUME_SLIDER.y,
      Math.round(VOLUME_SLIDER.w * volume), VOLUME_SLIDER.h);
    ctx.strokeStyle = '#f2ead8';
    ctx.lineWidth = 2;
    ctx.strokeRect(VOLUME_SLIDER.x + .5, VOLUME_SLIDER.y + .5,
      VOLUME_SLIDER.w - 1, VOLUME_SLIDER.h - 1);
    const handleX = VOLUME_SLIDER.x + VOLUME_SLIDER.w * volume;
    ctx.fillStyle = '#f2ead8';
    ctx.fillRect(handleX - 5, VOLUME_SLIDER.y - 5, 10, VOLUME_SLIDER.h + 10);
    ctx.fillStyle = 'rgba(214,180,106,.45)';
    ctx.fillRect(SETTINGS_EXIT.x, SETTINGS_EXIT.y, SETTINGS_EXIT.w, SETTINGS_EXIT.h);
    ctx.strokeStyle = '#d6b46a';
    ctx.lineWidth = 2;
    ctx.strokeRect(SETTINGS_EXIT.x + .5, SETTINGS_EXIT.y + .5,
      SETTINGS_EXIT.w - 1, SETTINGS_EXIT.h - 1);
    ctx.fillStyle = '#f2ead8';
    ctx.textAlign = 'center';
    ctx.font = '700 10px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText('THOÁT VỀ SẢNH', SETTINGS_EXIT.x + SETTINGS_EXIT.w / 2,
      SETTINGS_EXIT.y + SETTINGS_EXIT.h / 2);
    if (settingsNotice) {
      ctx.fillStyle = '#ff8585';
      ctx.font = '8px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillText(settingsNotice.slice(0, 44), x + w / 2, y + h - 13);
    }
    ctx.fillStyle = '#d6b46a';
    ctx.fillRect(SETTINGS_CLOSE.x, SETTINGS_CLOSE.y, SETTINGS_CLOSE.w, SETTINGS_CLOSE.h);
    ctx.fillStyle = '#101827';
    ctx.font = '700 13px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText('X', SETTINGS_CLOSE.x + SETTINGS_CLOSE.w / 2, SETTINGS_CLOSE.y + SETTINGS_CLOSE.h / 2);
    ctx.restore();
  }

  /* ---------------- draw ---------------- */
  function drawHeroSprite(obj, x, y, facing, dir, weaponDir, order, bob, alpha, manifest, palette = null) {
    const { crop, anchor } = manifest;
    const bx = -anchor.x * SCALE, by = -anchor.y * SCALE;
    const weaponFirst = order[0] === 'weapon';
    const drawWeapon = () => ctx.drawImage(IMG[weaponDir + '/weapon'], crop.x, crop.y, crop.w, crop.h,
      bx, by + bob, crop.w * SCALE, crop.h * SCALE);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(facing, 1); // CHỈ lật trái/phải, không xoay
    if (weaponFirst) drawWeapon();
    ctx.drawImage(bodySprite(dir, order, manifest, palette), bx, by);
    if (!weaponFirst) drawWeapon();
    ctx.restore();
  }
  function drawSprite(x, y, facing, dir, weaponDir, bob, alpha) {
    drawHeroSprite(p, x, y, facing, dir, weaponDir, LAYER_ORDER, bob, alpha, M);
  }

  function drawRemoteArcher(remote) {
    const action = remote.action || remote.mode;
    const animated = action === 'attack' || action === 'charge' || action === 'stow';
    const animation = animated ? A.anims.attack
      : remote.mode === 'dash' ? A.anims.dash
        : remote.mode === 'walk' ? A.anims.walk
          : A.anims.idle;
    const frameIndex = animated && Number.isFinite(remote.archerFrame)
      ? clamp(Math.round(remote.archerFrame), 0, animation.frames.length - 1)
      : Math.floor(performance.now() / (remote.mode === 'walk' ? 120 : 520)) % animation.frames.length;
    const frameDir = animation.frames[frameIndex];
    const weaponDir = animated ? frameDir : A.restWeapon;
    const weaponOnTop = (action === 'attack' || action === 'charge') && frameIndex >= 2;
    const order = weaponOnTop ? ARCHER_TOP_ORDER : LAYER_ORDER;
    const { crop, anchor } = A;
    const bx = -anchor.x * SCALE, by = -anchor.y * SCALE;
    const body = bodySprite(frameDir, order, A, remote.palette);

    ctx.save();
    ctx.translate(Math.round(remote.x), Math.round(remote.y));
    ctx.scale(remote.facing < 0 ? -1 : 1, 1);
    if (order[0] !== 'weapon') ctx.drawImage(body, bx, by);
    ctx.save();
    ctx.translate(BOW_PIVOT_X, BOW_PIVOT_Y);
    ctx.rotate(Number.isFinite(remote.bowRotation) ? remote.bowRotation : 0);
    ctx.translate(-BOW_PIVOT_X, -BOW_PIVOT_Y);
    ctx.drawImage(IMG[weaponDir + '/weapon'], crop.x, crop.y, crop.w, crop.h,
      bx, by, crop.w * SCALE, crop.h * SCALE);
    ctx.restore();
    if (order[0] === 'weapon') ctx.drawImage(body, bx, by);
    ctx.restore();
  }

  function addRemotePlayerDissolve(remote, manifest) {
    const action = remote.action || remote.mode;
    const animated = action === 'attack' || action === 'charge' || action === 'stow';
    const animation = manifest === A
      ? (animated ? A.anims.attack
        : remote.mode === 'dash' ? A.anims.dash
          : remote.mode === 'walk' ? A.anims.walk : A.anims.idle)
      : (remote.mode === 'dash' ? M.anims.dash
        : remote.mode === 'walk' ? M.anims.walk
          : remote.mode === 'attack' ? M.anims.attack : M.anims.idle);
    const frameIndex = manifest === A
      ? (animated && Number.isFinite(remote.archerFrame)
        ? clamp(Math.round(remote.archerFrame), 0, animation.frames.length - 1)
        : Math.floor(performance.now() / (remote.mode === 'walk' ? 120 : 520)) % animation.frames.length)
      : (remote.mode === 'attack'
        ? Math.floor((performance.now() / 100) % animation.frames.length)
        : Math.floor((performance.now() / (remote.mode === 'walk' ? 120 : 520)) % animation.frames.length));
    const frameDir = animation.frames[frameIndex];
    const weaponDir = manifest === A
      ? (animated ? frameDir : A.restWeapon)
      : (remote.mode === 'attack' ? frameDir : M.restWeapon);
    const order = manifest === A && (action === 'attack' || action === 'charge') && frameIndex >= 2
      ? ARCHER_TOP_ORDER : LAYER_ORDER;
    addCharacterDissolve({
      x: remote.x, y: remote.y, facing: remote.facing, manifest,
      frameDir, weaponDir, order, palette: remote.palette,
      bowRotation: manifest === A && Number.isFinite(remote.bowRotation) ? remote.bowRotation : 0,
    });
  }

  function drawMultiplayerPlayers() {
    if (!window.MULTIPLAYER || !window.MULTIPLAYER.connected) return;
    const remotes = window.MULTIPLAYER.remotePlayers;
    const connectedIds = new Set(remotes.map(remote => remote.id));
    for (const id of remotePlayerHealth.keys()) {
      if (!connectedIds.has(id)) remotePlayerHealth.delete(id);
    }
    for (const remote of remotes) {
      const manifest = remote.hero === 'archer' ? A : M;
      const down = Number.isFinite(remote.health) && remote.health <= 0;
      const previousHealth = remotePlayerHealth.get(remote.id);
      if (down && previousHealth !== 0) addRemotePlayerDissolve(remote, manifest);
      remotePlayerHealth.set(remote.id, down ? 0 : remote.health);
      if (down) {
        ctx.save();
        ctx.font = '10px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = '#ff8585';
        ctx.fillText(`${remote.name} - DOWN`, remote.x, remote.y - 150);
        ctx.restore();
        continue;
      }
      if (manifest === A) {
        drawRemoteArcher(remote);
        ctx.save();
        ctx.font = '10px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = '#f2ead8';
        ctx.fillText(remote.name, remote.x, remote.y - 150);
        ctx.restore();
        continue;
      }
      const animation = remote.mode === 'dash' ? manifest.anims.dash
        : remote.mode === 'walk' ? manifest.anims.walk
          : remote.mode === 'attack' ? manifest.anims.attack
            : manifest.anims.idle;
      const frameIndex = remote.mode === 'attack'
        ? Math.floor((performance.now() / 100) % animation.frames.length)
        : Math.floor((performance.now() / (remote.mode === 'walk' ? 120 : 520)) % animation.frames.length);
      const frameDir = animation.frames[frameIndex];
      const weaponDir = remote.mode === 'attack' ? frameDir : manifest.restWeapon;
      drawHeroSprite(remote, remote.x, remote.y, remote.facing, frameDir, weaponDir,
        LAYER_ORDER, 0, 1, manifest, remote.palette);
      ctx.save();
      ctx.font = '10px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#f2ead8';
      ctx.fillText(remote.name, remote.x, remote.y - 150);
      ctx.restore();
    }
  }
  // Chỉ CÂY CUNG xoay theo chuột (lúc giữ/click); người vẫn lật trái/phải theo hướng đi.
  // Frame 0..1 là thế cất: giữ nguyên góc asset. Từ frame 2 mới xoay quanh đúng dây cung.
  function archerBowRot() {
    if (a.state === 'charge' || a.state === 'attack') {
      if (archerFrameIndex() < 2) return 0; // frame 0..1: vẫn là thế cất
      const aim = a.bowAngle;
      return a.facing < 0 ? Math.PI - aim : aim;
    }
    if (a.state === 'stow') {
      // Xoay NHANH về góc asset trong 0.15s (ease-out), rồi tiếp tục animation thu cung.
      const k = clamp(a.t / STOW_RETURN, 0, 1);
      const from = a.facing < 0 ? Math.PI - a.stowRot : a.stowRot; // đổi hướng vẫn không bị giật
      return from * (1 - k) * (1 - k); // không đuổi chuột, chỉ về gốc
    }
    return 0; // idle/walk/dash: cung cất sau lưng đúng asset
  }
  function drawArcher() {
    const fi = archerFrameIndex();
    const dir = archerAnimFrame();
    const order = archerBowOnTop() ? ARCHER_TOP_ORDER : LAYER_ORDER;
    // idle/walk/dash không có weapon.png -> dùng cung frame 0; lúc giữ/chạy animation thì dùng ĐÚNG frame hiện tại.
    const animated = a.state === 'attack' || a.state === 'charge' || a.state === 'stow';
    const weaponDir = animated ? dir : A.restWeapon;
    const { crop, anchor } = A;
    const bx = -anchor.x * SCALE, by = -anchor.y * SCALE;
    const body = bodySprite(dir, order, A);
    ctx.save();
    ctx.translate(Math.round(a.x), Math.round(a.y));
    ctx.scale(a.facing, 1);
    if (order[0] !== 'weapon') ctx.drawImage(body, bx, by);
    ctx.save();
    ctx.translate(BOW_PIVOT_X, BOW_PIVOT_Y); // xoay quanh dây cung, không xoay cả người
    ctx.rotate(archerBowRot());
    ctx.translate(-BOW_PIVOT_X, -BOW_PIVOT_Y);
    ctx.drawImage(IMG[weaponDir + '/weapon'], crop.x, crop.y, crop.w, crop.h,
      bx, by, crop.w * SCALE, crop.h * SCALE);
    ctx.restore();
    if (order[0] === 'weapon') ctx.drawImage(body, bx, by);
    ctx.restore();
  }
  function drawArrows() {
    if (!ARROW_IMG) return;
    const drawArrow = arrow => {
      if (!Number.isFinite(arrow.x) || !Number.isFinite(arrow.y) || !Number.isFinite(arrow.angle)) return;
      ctx.save();
      ctx.translate(Math.round(arrow.x), Math.round(arrow.y));
      ctx.rotate(arrow.angle);
      ctx.drawImage(ARROW_IMG, -ARROW_W / 2, -ARROW_H / 2, ARROW_W, ARROW_H);
      ctx.restore();
    };
    for (const ar of arrows) {
      drawArrow(ar);
    }
    const multiplayer = window.MULTIPLAYER;
    if (multiplayer && multiplayer.connected) {
      for (const remote of multiplayer.remotePlayers) {
        for (const arrow of remote.arrows || []) drawArrow(arrow);
      }
    }
  }

  // Mũi tên cắm VÀO quái: vẽ trước thân quái để phần trong bị che, mờ dần trong 0.4s cuối.
  function drawStuckArrows() {
    if (!ARROW_IMG) return;
    ctx.save();
    for (const s of stuckArrows) {
      ctx.globalAlpha = Math.min(1, s.life / 0.4);
      ctx.save();
      ctx.translate(Math.round(s.x), Math.round(s.y));
      ctx.rotate(s.angle);
      if (s.ground) {
        // Cắm xuống đất: mất đầu mũi tên, chỉ còn thân + lông.
        const shaftW = ARROW_W - 2 * SCALE;
        ctx.drawImage(ARROW_IMG, 0, 0, ARROW_SRC.w - 2, ARROW_SRC.h, -shaftW, -ARROW_H / 2, shaftW, ARROW_H);
      } else {
        // s.x là ĐẦU MŨI: đặt nó tại độ sâu đã tính; phần từ mép thân trở ra là đuôi nhô ngoài.
        ctx.drawImage(ARROW_IMG, -ARROW_W, -ARROW_H / 2, ARROW_W, ARROW_H);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawEnemy(e) {
    if (e.dead) return;
    const s = enemySprite(e);
    let dy = 0;
    if (e.type === 'slime' && e.state === 'attack') {
      const windup = 0.28, rush = 0.16, recover = 0.32;
      const tA = e.t;
      if (tA < windup) dy = 0;
      else if (tA < windup + rush) dy = -Math.sin(((tA - windup) / rush) * Math.PI) * (10 * (e.scale || 1));
      else dy = -Math.sin((1 - clamp((tA - windup - rush) / recover, 0, 1)) * Math.PI) * (4 * (e.scale || 1));
    }
    ctx.drawImage(s.img, Math.round(e.x) + s.lean + s.x0, Math.round(e.y + dy) + s.y0);
    if (e.hp < e.maxHp) {
      const r = Math.max(8, Math.round(e.r));
      const hp = hpSprite(r), w = r * 2, x = e.x - w / 2, y = e.y + dy - e.h - 12;
      const fill = w * Math.max(0, e.hp) / e.maxHp;
      ctx.drawImage(hp.bg, x, y);
      if (fill > 0) ctx.drawImage(hp.fg, 0, 0, fill, 3, x, y, fill, 3);
    }
  }

  // Vệt slash KHI TRÚNG: MỘT phép đặt cố định cho cả 6 frame nên vệt thật sự đi từ dưới lên
  // (không căn lại bbox từng frame). Rộng đúng đường kính quái, lật theo phía quái, vẽ SAU CÙNG.
  function drawSlashHit(h) {
    const k = clamp(h.t / h.life, 0, 1);
    const idx = Math.min(SLASH_IMG.length - 1, Math.floor(k * SLASH_IMG.length));
    const img = SLASH_IMG[idx];
    if (!img || !img.complete) return;
    const s = h.w / (FX_UNION.x1 - FX_UNION.x0);
    const dx = -((FX_UNION.x0 + FX_UNION.x1) / 2) * s;
    const dy = -((FX_UNION.y0 + FX_UNION.y1) / 2) * s;
    const alpha = k < .12 ? 1 : 1 - (k - .12) / .88;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.translate(Math.round(h.x), Math.round(h.y));
    if (Number.isFinite(h.angle)) ctx.rotate(h.angle);
    else ctx.scale(h.facing, 1); // Giữ hướng vệt chém trái/phải mặc định.
    ctx.drawImage(img, 0, 0, 64, 64, dx, dy, 64 * s, 64 * s);
    ctx.restore();
    slashHitFxFrames++;
  }

  function drawDeathFx() {
    for (const fx of deathFx) {
      const k = clamp(fx.life / fx.max, 0, 1);
      const ox = Math.round(fx.x) + fx.lean + fx.x0;
      const oy = Math.round(fx.y) + fx.y0;
      // Dissolve body-shape pixels upward (no solid block left behind).
      for (let i = 0; i < fx.blocks.length; i++) {
        const b = fx.blocks[i];
        const h = (i * 1103515245 + 12345) >>> 0;
        const r01 = (h % 1000) / 1000;
        const start = r01 * 0.35;
        const dur = 0.35 + ((h >>> 10) % 1000) / 1000 * 0.35;
        const pk = clamp((k - start) / dur, 0, 1);
        if (pk <= 0 || pk >= 1) continue;
        const drift = (((h >>> 20) % 1000) / 1000 - 0.5) * 10;
        const rise = pk * pk * (38 + ((h >>> 5) % 25));
        const a = (1 - pk);
        if (a <= 0.02) continue;
        const x = Math.round(ox + b.x + drift * pk);
        const y = Math.round(oy + b.y - rise);
        const size = Math.max(1, fx.px - (pk > 0.7 ? 1 : 0));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = '#fff';
        ctx.fillRect(x, y, size, size);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawFx() {
    drawDeathFx();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const q of particles) {
      const size = clamp(Math.round(q.size), 1, 8);
      ctx.globalAlpha = q.life / q.max;
      ctx.drawImage(particleSprite(q.color, size), Math.round(q.x), Math.round(q.y));
    }
    for (const r of rings) {
      const k = r.t / r.life;
      const img = ringSprite(Math.round(clamp(6 + k * 34, 1, 60)));
      ctx.globalAlpha = 1 - k;
      ctx.drawImage(img, r.x - img.width / 2, r.y - img.height / 2);
    }
    ctx.restore();
  }

  function drawStageSummary() {
    if (!stageSummary) return;
    const { x, y, w, h } = STAGE_SUMMARY_PANEL;
    const button = getSummaryButton();
    ctx.save();
    ctx.fillStyle = 'rgba(4,7,12,.82)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#101827';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#d6b46a';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ctx.strokeStyle = 'rgba(116,142,176,.78)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 8.5, y + 8.5, w - 17, h - 17);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 22px "Silkscreen", monospace';
    ctx.fillStyle = '#f2ead8';
    ctx.fillText('RUN OVER', x + w / 2, y + 38);
    ctx.font = '400 10px "Silkscreen", monospace';
    ctx.fillStyle = '#ff8585';
    ctx.fillText('ALL PARTY MEMBERS DOWN', x + w / 2, y + 65);

    ctx.strokeStyle = 'rgba(214,180,106,.45)';
    ctx.beginPath();
    ctx.moveTo(x + 28, y + 84);
    ctx.lineTo(x + w - 28, y + 84);
    ctx.stroke();

    const stats = [
      ['WAVE REACHED', stageSummary.waveReached],
      ['WAVES CLEARED', stageSummary.wavesCleared],
      ['ENEMIES DEFEATED', stageSummary.kills],
    ];
    stats.forEach(([label, value], index) => {
      const rowY = y + 108 + index * 36;
      ctx.textAlign = 'left';
      ctx.font = '400 10px "Silkscreen", monospace';
      ctx.fillStyle = '#b7c1d1';
      ctx.fillText(label, x + 28, rowY);
      ctx.textAlign = 'right';
      ctx.font = '700 14px "Silkscreen", monospace';
      ctx.fillStyle = '#d6b46a';
      ctx.fillText(String(value), x + w - 28, rowY);
    });

    ctx.fillStyle = '#d6b46a';
    ctx.fillRect(button.x, button.y, button.w, button.h);
    ctx.fillStyle = '#101827';
    ctx.fillRect(button.x + 3, button.y + 3, button.w - 6, button.h - 6);
    ctx.textAlign = 'center';
    ctx.font = '700 10px "Silkscreen", monospace';
    ctx.fillStyle = '#f2ead8';
    ctx.fillText('RETURN TO LOBBY', button.x + button.w / 2, button.y + button.h / 2);
    ctx.restore();
  }

  function render() {
    const sh = (stageSummary || stageEndDelay > 0 || stageEnding || a.state === 'stow') ? 0 : shake;
    const sx = (Math.random() - .5) * sh * 2;
    const sy = (Math.random() - .5) * sh * 2;
    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-Math.round(cam.x) + sx, -Math.round(cam.y) + sy);
    ctx.drawImage(bg, 0, 0);

    // Mũi tên cắm VẼ TRƯỚC thân quái: phần nằm trong thân bị che, chỉ phần đuôi nhô ra là thấy.
    drawStuckArrows();
    for (const e of enemies) drawEnemy(e);
    for (const g of ghosts) {
      if (g.archer) {
        drawHeroSprite(a, g.x, g.y, g.facing, ARCHER_DASH_FRAME, A.restWeapon,
          LAYER_ORDER, 0, .42 * (g.life / GHOST_LIFE), A);
      } else {
        drawSprite(g.x, g.y, g.facing, DASH_FRAME, REST_WEAPON, 0, .42 * (g.life / GHOST_LIFE));
      }
    }
    if (!stageClearing || playerHealth > 0) {
      if (active === 'archer') {
        drawArcher();
      } else {
        const attacking = p.state === 'attack' || p.state === 'charge'; // sạc dùng kiếm frame 1
        const dir = animFrame();
        drawSprite(p.x, p.y, p.facing, dir, attacking ? dir : REST_WEAPON, swordBob(), 1);
      }
    }
    drawMultiplayerPlayers();
    for (const h of slashHits) drawSlashHit(h); // CH? slash tr?ng m?i v?, ?? l?n qu?i + player
    drawArrows();
    drawFx();
    drawDamageNumbers();

    // Player HP bars follow characters (world-space, under feet)
    if (stageClearing && playerHealth > 0) {
      const ho = hero();
      drawPlayerHpBar(ho.x, ho.y, playerHealth, PLAYER_MAX_HEALTH, 1);
      // Charge bar under HP bar
      barSprites();
      const bw = 52, bh = 5;
      const bx = Math.round(ho.x - bw / 2);
      const by = Math.round(ho.y + 18);
      const ratio = ho.state === 'charge' ? clamp(ho.chargeRatio, 0, 1) : 0;
      ctx.save();
      ctx.drawImage(BAR_BG, 0, 0, BAR_W, BAR_H, bx, by, bw, bh);
      const fill = Math.round(bw * ratio);
      if (fill > 0) ctx.drawImage(BAR_FG, 0, 0, Math.round(BAR_W * ratio), BAR_H, bx, by, fill, bh);
      ctx.strokeStyle = 'rgba(242,234,216,.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - 0.5, by - 0.5, bw + 1, bh + 1);
      ctx.restore();
    }
    if (stageClearing && window.MULTIPLAYER && window.MULTIPLAYER.connected) {
      for (const remote of window.MULTIPLAYER.remotePlayers) {
        if (Number.isFinite(remote.health) && remote.health > 0) {
          drawPlayerHpBar(remote.x, remote.y, remote.health, remote.maxHealth || PLAYER_MAX_HEALTH, 0.9);
        }
      }
    }

    ctx.restore(); // h?t camera

    // Stage/wave label top-center
    if (stageClearing) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = '700 18px "Silkscreen", monospace';
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillText('WAVE ' + stageWave, VIEW_W / 2 + 1, 17);
      ctx.fillStyle = '#f2ead8';
      ctx.fillText('WAVE ' + stageWave, VIEW_W / 2, 16);
      if (stagePhase === 'intermission' && stageTransition > 0) {
        ctx.font = '400 10px "Silkscreen", monospace';
        ctx.fillStyle = '#d6b46a';
        ctx.fillText('NEXT WAVE IN ' + Math.ceil(stageTransition), VIEW_W / 2, 40);
      }
      if (poisonRemaining > 0 && playerHealth > 0) {
        ctx.font = '400 9px "Silkscreen", monospace';
        ctx.fillStyle = '#a8e35e';
        ctx.fillText(
          `POISONED -${poisonDamage} HP / 1.5S (${Math.ceil(poisonRemaining)}S)`,
          VIEW_W / 2,
          60,
        );
      }
      ctx.restore();
    }

    // charge bar drawn under HP bar in world-space pass below
    drawTouchControls();
    drawSettingsButton();
    drawSettingsPanel();
    if (stageClearing && !stageSummary && stageEnding && stageEndDelay <= 0) {
      showStageSummaryNow();
    }
    drawStageSummary();
  }

  /* ---------------- loop ---------------- */
  function loop() {
    let last = performance.now(), acc = 0;
    const STEP = 1 / 60;
    function frame(now) {
      requestAnimationFrame(frame);
      if (window.MENU_VISIBLE) { last = now; return; } // menu đang hiện: game đứng yên, không tốn CPU
      let dt = (now - last) / 1000; last = now;
      if (dt > .15) dt = .15;
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 8) { update(STEP); acc -= STEP; n++; }
      if (n === 8) acc = Math.min(acc, STEP * .5);
      const local = hero();
      if (window.MULTIPLAYER && window.MULTIPLAYER.connected) {
        window.MULTIPLAYER.publishState({
          x: local.x,
          y: local.y,
          hero: active,
          facing: local.facing,
          action: local.state,
          archerFrame: active === 'archer' ? archerFrameIndex() : 0,
          bowRotation: active === 'archer' ? archerBowRot() : 0,
          health: playerHealth,
          maxHealth: PLAYER_MAX_HEALTH,
          mode: local.state === 'walk' ? 'walk'
            : local.state === 'dash' ? 'dash'
              : local.state === 'attack' || local.state === 'charge' ? 'attack' : 'idle',
          palette: window.SPRITE_APPEARANCE ? window.SPRITE_APPEARANCE.getPalette() : {},
          arrows: arrows.slice(0, 16).map(({ id, x, y, angle }) => ({ id, x, y, angle })),
        });
        const room = window.MULTIPLAYER.room;
        if (room && room.ownerId === window.MULTIPLAYER.playerId) {
          window.MULTIPLAYER.publishWorld(enemies.filter(enemy => !enemy.dead).map(enemy => ({
            id: enemy.id,
            type: enemy.type,
            x: enemy.x,
            y: enemy.y,
            hp: enemy.hp,
            maxHp: enemy.maxHp,
            damage: enemy.damage,
            scale: enemy.scale,
            color: enemy.color,
            facing: enemy.facing,
            state: enemy.state,
            attackTarget: enemy.attackTarget,
            t: enemy.t,
            cd: enemy.cd,
            flash: enemy.flash,
            invuln: enemy.invuln,
            kx: enemy.kx,
            ky: enemy.ky,
            hop: enemy.hop,
            hopT: enemy.hopT,
            hopWait: enemy.hopWait,
            hopDx: enemy.hopDx,
            hopDy: enemy.hopDy,
            atkDx: enemy.atkDx,
            atkDy: enemy.atkDy,
          })), stageClearing ? {
            wave: stageWave,
            phase: stagePhase,
            transition: stageTransition,
          } : null);
        }
      }
      render();
    }
    requestAnimationFrame(frame);
  }

  window.SW_TEST = {
    p, a, cam, ghosts, enemies, particles, rings, slashHits, arrows, stuckArrows, keys, queue, M, A,
    hero, switchChar,
    layerOrder: () => LAYER_ORDER, archerLayerOrder: () => ARCHER_TOP_ORDER,
    swordBob, spriteFrame: animFrame, archerFrame: archerAnimFrame,
    arrowImage: () => ARROW_IMG,
    archerWeaponDir: () => {
      if (a.state !== 'attack' && a.state !== 'charge' && a.state !== 'stow') return A.restWeapon;
      return archerAnimFrame();
    },
    archerBowRot, bowAim, smoothBowAngle, setArcherState, updateAim,
    weaponFrame: () => (p.state === 'attack' || p.state === 'charge' ? animFrame() : REST_WEAPON),
    metrics: () => ({
      active, tickCount, zoom: +zoom.toFixed(3), seeW: Math.round(seeW), seeH: Math.round(seeH),
      stage: { enabled: stageClearing, wave: stageWave, phase: stagePhase, transition: stageTransition,
        health: playerHealth, invulnerability: playerInvulnerability },
      mouse: [mouseX === null ? null : Math.round(mouseX), mouseY === null ? null : Math.round(mouseY)],
      freeze, shake, enemies: enemies.length, particles: particles.length, rings: rings.length,
      deathFx: deathFx.length,
      arrows: arrows.length, stuckArrows: stuckArrows.length, lastShot, slashHitFxFrames,
      chargeT: +p.chargeT.toFixed(3), chargeRatio: +p.chargeRatio.toFixed(3),
      hitDamage: +p.hitDamage.toFixed(3), mousePending, pressT: +mousePressT.toFixed(3),
      archer: {
        state: a.state, chargeRatio: +a.chargeRatio.toFixed(3), shotRatio: +a.shotRatio.toFixed(3),
        zoomRatio: +a.zoomRatio.toFixed(3), drawFrame: archerFrameIndex(),
        aim: +a.aim.toFixed(3), bowAim: +bowAim().toFixed(3), bowAngle: +a.bowAngle.toFixed(3),
        stowRot: +a.stowRot.toFixed(3),
        aimDx: +a.aimDx.toFixed(2), aimDy: +a.aimDy.toFixed(2),
        shotFired: a.shotFired, frame: archerAnimFrame().split('/').pop(),
        bowTop: archerBowOnTop(),
        arrowRanges: arrows.map(q => Math.round(q.range)),
        arrowPos: arrows.map(q => ({ x: Math.round(q.x), y: Math.round(q.y) })),
        stuck: stuckArrows.map(q => ({ x: Math.round(q.x), y: Math.round(q.y), angle: +q.angle.toFixed(2), depth: +q.depth.toFixed(1), life: +q.life.toFixed(2) })),
        arrowSprite: ARROW_IMG ? `${ARROW_IMG.width}x${ARROW_IMG.height}` : null,
        bowOffset: { x: +ARROW_BOW_X.toFixed(1), y: ARROW_BOW_Y },
      },
    }),
    spriteCache: () => ({
      body: Object.keys(BODY_SPRITE).length, enemy: Object.keys(ENEMY_SPRITE).length,
      particle: Object.keys(PARTICLE_SPRITE).length, ring: Object.keys(RING_SPRITE).length,
      hp: Object.keys(HP_SPRITE).length,
      settingsOpen,
      volume: window.GAME_AUDIO ? window.GAME_AUDIO.getVolume() : 0,
    }),
    maskInfo: () => Object.fromEntries(Object.entries(HIT_MASKS).map(([k, v]) => [k.split('/').pop(), v.length])),
    slashHitInfo: () => slashHits.map(h => ({ x: Math.round(h.x), y: Math.round(h.y), w: Math.round(h.w), facing: h.facing, t: +h.t.toFixed(3) })),
  };

  let started = !window.MENU_VISIBLE;
  function boot() {
    if (loaded < total) { requestAnimationFrame(boot); return; }
    if (failed) { ctx.fillStyle = '#ff5d73'; ctx.font = '18px Consolas, monospace'; ctx.fillText('Loi tai asset', 20, 30); return; }
    buildHitMasks();
    barSprites();
    ARROW_IMG = makeArrowSprite();
    if (window.SELECTED_HERO) { active = window.SELECTED_HERO; }
    if (started) startGameMode(window.SELECTED_MODE || 'STAGE CLEARING');
    window.addEventListener('menu:start', (e) => {
      const heroName = e && e.detail && e.detail.hero;
      if (heroName === 'archer' || heroName === 'swordsman') { active = heroName; window.SELECTED_HERO = heroName; }
      const mode = e && e.detail && e.detail.mode || window.SELECTED_MODE || 'STAGE CLEARING';
      window.SELECTED_MODE = mode;
      const room = window.MULTIPLAYER && window.MULTIPLAYER.room;
      if (room) {
        const index = Math.max(0, room.players.findIndex(player => player.id === window.MULTIPLAYER.playerId));
        const positions = [[-32, -24], [32, -24], [-32, 24], [32, 24]];
        const [offsetX, offsetY] = positions[index % positions.length];
        p.x = a.x = WORLD_W / 2 + offsetX;
        p.y = a.y = WORLD_H / 2 + offsetY;
        cam.x = p.x - seeW / 2;
        cam.y = p.y + BODY_CY - seeH / 2;
      }
      startGameMode(mode);
    });
    requestAnimationFrame(loop);
  }
  boot();
})();
