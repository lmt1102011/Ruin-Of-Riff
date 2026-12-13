// SWORDSMAN_WEB — top-down: đi 4 hướng, chém, lướt + quái đơn giản.
// Asset gốc Ruin Of Rift. Nhân vật CHỈ lật trái/phải (ctx.scale(-1,1)), không xoay góc.
// Layer cố định: weapon -> body -> coat -> belt -> head (kiếm luôn dưới cùng, coat trên body).
'use strict';
(() => {
  const M = window.SPRITE_MANIFEST;
  const A = window.ARCHER_MANIFEST;
  const APP_VERSION = 'v' + (document.documentElement.dataset.appVersion || '1.0.0');
  const MAGE_BODY_FRAME = M.anims.idle.frames[0];
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  const VIEW_W = 960, VIEW_H = 540, SCALE = 3;
  const TOUCH_UI = navigator.maxTouchPoints > 0 ||
    !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const IS_STANDALONE_PWA = !!(window.__PWA_STANDALONE__ ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true);
  const IS_MOBILE_DEVICE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || TOUCH_UI;

  // Mobile/PWA only: pause the game when it is hidden/backgrounded so it doesn't keep running.
  let autoPausedByVisibility = false;
  function pauseForMobileBackground() {
    if (!IS_MOBILE_DEVICE) return;
    if (window.MENU_VISIBLE) return;
    try { resetInputState(); } catch (_) {}
    if (!settingsOpen) {
      settingsOpen = true;
      settingsNotice = 'TAM DUNG (APP O NEN)';
    }
    autoPausedByVisibility = true;
  }
  if (IS_MOBILE_DEVICE) {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pauseForMobileBackground();
    });
    window.addEventListener('pagehide', pauseForMobileBackground);
    window.addEventListener('blur', () => {
      // On mobile/PWA, blur often means switched app.
      pauseForMobileBackground();
    });
  }
  function canvasViewport() {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / VIEW_W;
    const scaleY = rect.height / VIEW_H;
    if (!scaleX || !scaleY) return { rect, scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0, right: VIEW_W, bottom: VIEW_H };
    const viewport = window.visualViewport;
    const left = viewport ? viewport.offsetLeft : 0;
    const top = viewport ? viewport.offsetTop : 0;
    const width = viewport ? viewport.width : window.innerWidth;
    const height = viewport ? viewport.height : window.innerHeight;
    return {
      rect,
      scaleX,
      scaleY,
      offsetX: clamp((left - rect.left) / scaleX, 0, VIEW_W),
      offsetY: clamp((top - rect.top) / scaleY, 0, VIEW_H),
      right: clamp((left + width - rect.left) / scaleX, 0, VIEW_W),
      bottom: clamp((top + height - rect.top) / scaleY, 0, VIEW_H),
    };
  }
  function pointerCanvasPoint(event) {
    const view = canvasViewport();
    const viewport = window.visualViewport;
    return {
      x: (event.clientX + (viewport ? viewport.offsetLeft : 0) - view.rect.left) / view.scaleX,
      y: (event.clientY + (viewport ? viewport.offsetTop : 0) - view.rect.top) / view.scaleY,
    };
  }
  const ZOOM_BASE = 0.8, ZOOM_MIN = 0.62; // zoom động, mức vừa phải khi cung đã căng
  const SETTINGS_BUTTON = {
    get x() { return TOUCH_UI ? canvasViewport().offsetX + 18 : 18; },
    get y() { return TOUCH_UI ? canvasViewport().offsetY + 18 : 18; },
    size: TOUCH_UI ? 56 : 44,
  };
  const SETTINGS_PANEL = { x: 316, y: 154, w: 328, h: 232 };
  const SETTINGS_CLOSE = TOUCH_UI
    ? { x: 600, y: 160, w: 34, h: 34 }
    : { x: 606, y: 166, w: 24, h: 24 };
  const VOLUME_SLIDER = { x: 374, y: 278, w: 212, h: 12 };
  const SETTINGS_EXIT = TOUCH_UI
    ? { x: 370, y: 322, w: 220, h: 50 }
    : { x: 380, y: 326, w: 200, h: 42 };
  const STAGE_SUMMARY_PANEL = { x: 300, y: 118, w: 360, h: 320 };
  let zoom = ZOOM_BASE, seeW = VIEW_W / zoom, seeH = VIEW_H / zoom;
  const WORLD_W = 1920, WORLD_H = 1440;
  const MINIMAP = {
    w: 170, h: 128, margin: 14,
    get x() { return canvasViewport().right - this.w - this.margin; },
    get y() { return TOUCH_UI ? canvasViewport().offsetY + this.margin : this.margin; },
    scaleX: 0, scaleY: 0,
  };
  MINIMAP.scaleX = MINIMAP.w / WORLD_W;
  MINIMAP.scaleY = MINIMAP.h / WORLD_H;
  const inventoryButtonSize = TOUCH_UI ? 50 : 36;
  const INVENTORY_BUTTON = {
    get x() { return MINIMAP.x + MINIMAP.w - inventoryButtonSize; },
    get y() { return MINIMAP.y + MINIMAP.h + 8; },
    w: inventoryButtonSize,
    h: inventoryButtonSize,
  };
  const INVENTORY_PANEL = { x: 64, y: 40, w: 832, h: 460 };
  const SPEED = 240, ARCHER_SPEED = 300; // cung thủ đi nhanh hơn kiếm sĩ một chút
  const DASH_SPEED = 780, DASH_TIME = 0.16, DASH_CD = 0.6;
  const BOUND = { x0: 60, x1: WORLD_W - 60, y0: 150, y1: WORLD_H - 60 };
  if (M && M.anims && M.anims.idle) M.anims.idle.fps = 2.5;
  if (A && A.anims && A.anims.idle) A.anims.idle.fps = 2.5;
  const LAYER_ORDER = ['weapon', 'body', 'coat', 'belt', 'head'];
  const AXEMAN_BODY_ORDER = ['body', 'coat', 'belt', 'head'];
  const ATTACK_DUR = M.anims.attack.frames.length / M.anims.attack.fps;
  const ATTACK_CD = .35; // nghỉ sau khi chém xong mới chém tiếp (0.25–0.5s)
  const MAGE_BASE_DAMAGE = 2.5;
  const AXEMAN_BASE_CRITICAL_CHANCE = 0.25;
  const AXEMAN_BLEED_CHANCE = 0.1;
  const AXEMAN_BLEED_DURATION = 3;
  const AXEMAN_BLEED_INTERVAL = 0.5;
  const AXEMAN_BLEED_DAMAGE_RATIO = 0.2;
  const MAGE_SPLASH_RADIUS = 88;
  const MAGE_SPLASH_DAMAGE_RATIO = 0.4;
  const MAGE_STAFF_ATTACK_DURATIONS = [130, 120, 140, 80, 110, 140]; // updated from new staff attack gif
  const MAGE_ORB_DURATIONS = [90, 90, 90, 90];
  const MAGE_EXPLOSION_DURATIONS = [80, 80, 90, 90, 100, 100];
  const AXE_ATTACK_DURATIONS = [150, 120, 70, 110, 110, 140];
  const AXE_ATTACK_ANIMATION_DUR =
    AXE_ATTACK_DURATIONS.reduce((sum, duration) => sum + duration, 0) / 1000;
  const MAGE_STAFF_ATTACK_ANIMATION_DUR =
    MAGE_STAFF_ATTACK_DURATIONS.reduce((sum, duration) => sum + duration, 0) / 1000;
  const MAGE_STAFF_SHOT_FRAME = MAGE_STAFF_ATTACK_DURATIONS.length - 2;
  const MAGE_STAFF_SHOT_AT =
    MAGE_STAFF_ATTACK_DURATIONS.slice(0, MAGE_STAFF_SHOT_FRAME)
      .reduce((sum, duration) => sum + duration, 0) / 1000;
  const MAGE_STAFF_ATTACK_SPEED = 2;
  const MAGE_ATTACK_CD = 1.5;
  const MAGE_PROJECTILE_LAUNCH_HOLD = 0.12;
  const MAGE_EXPLOSION_DURATION = MAGE_EXPLOSION_DURATIONS.reduce((sum, duration) => sum + duration, 0) / 1000;
  const MAGE_PROJECTILE_SPEED = 620, MAGE_PROJECTILE_RANGE = 700;
  const MAGE_STAFF_SIZE = 44, MAGE_STAFF_X = 25, MAGE_STAFF_Y = 26;
  const MAGE_STAFF_CRYSTAL_X = 47.9, MAGE_STAFF_CRYSTAL_Y = 21.2; // tuned to new staff_attack shot-frame crystal
  const AXE_SIZE = 40, AXE_ATTACK_SIZE = 58, AXE_BACK_X = 16, AXE_BACK_Y = 32;
  const AXE_ATTACK_FORWARD_X = 8, AXE_ATTACK_OFFSET_Y = 5;
  const CHARGE_MAX = 1.75;                       // giữ chuột tối đa 1.75s -> damage x2
  const CHARGE_FRAME = M.anims.attack.frames[1]; // player + kiếm đứng ở frame TRƯỚC frame chém (frame 1) lúc sạc
  const ATTACK_START_FRAME = 1;                  // đòn chém luôn chạy từ frame 1, không lùi về frame 0
  const REST_WEAPON = CHARGE_FRAME;              // kiếm nghỉ cũng dùng frame 1 -> không nhảy về frame 0
  const HOLD_THRESHOLD = .09;                    // quá ngưỡng này mới tính là GIỮ (sạc), dưới là CLICK (chém luôn)
  const HIT_FROM = 0.07, HIT_TO = 0.34; // frame 1..5 — đúng đoạn vệt chém
  const PLAYER_R = 17;
  const PLAYER_H = 52; // hitbox kéo xuống gần chân để quái có thể đánh trúng
  const HIT_MASKS = Object.create(null); // mỗi frame attack: các điểm pixel của kiếm (offset tính từ chân player)
  const AXE_ATTACK_MASKS = [];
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
    skeleton: {
      animations: {
        idle: ['assets/sprites/monster/skeleton/idle/0/body.png'],
        walk: [0, 1, 2, 3].map(i => `assets/sprites/monster/skeleton/walk/${i}/body.png`),
        attack: [0, 1, 2, 3, 4, 5, 6, 7].map(i => `assets/sprites/monster/skeleton/attack/${i}/body.png`),
      },
      bow: {
        idle: ['assets/sprites/monster/skeleton/idle/0/bow.png'],
        walk: [0, 1, 2, 3].map(i => `assets/sprites/monster/skeleton/walk/${i}/bow.png`),
        attack: [0, 1, 2, 3, 4, 5, 6, 7].map(i => `assets/sprites/monster/skeleton/attack/${i}/bow.png`),
      },
      arrow: 'assets/sprites/monster/skeleton/arrow_projectile.png',
      anchor: { x: 32, y: 56 },
      w: 64, h: 64,
    },
    skeletonBoss: {
      animations: {
        idle: [0, 1, 2, 3].map(i => `assets/sprites/monster/skeleton/boss/idle/${i}.png`),
        cast: [0, 1, 2, 3, 4, 5].map(i => `assets/sprites/monster/skeleton/boss/cast/${i}.png`),
        lightning: [0, 1, 2, 3, 4, 5].map(i => `assets/sprites/monster/skeleton/boss/lightning/${i}.png`),
        beam: [0, 1, 2, 3, 4, 5].map(i => `assets/sprites/monster/skeleton/boss/beam/${i}.png`),
      },
      anchor: { x: 32, y: 56 },
      w: 64, h: 64,
    },
    golem: {
      animations: {
        idle: ['assets/sprites/monster/golem/idle/0.png'],
        walk: [0, 1, 2, 3].map(i => `assets/sprites/monster/golem/walk/${i}.png`),
        attack: [0, 1, 2, 3].map(i => `assets/sprites/monster/golem/attack/${i}.png`),
      },
      walkFps: 6.67,
      attackWindup: 0.38,
      attackDurations: [130, 80, 110, 110],
      anchor: { x: 32, y: 56 },
      w: 64, h: 64,
    },
  };
  const SKELETON_BOSS_FRAME_DURATIONS = {
    idle: [180, 180, 180, 180],
    cast: [130, 120, 140, 180, 130, 130],
    lightning: [90, 70, 110, 90, 90, 90],
    beam: [130, 140, 120, 180, 120, 140],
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
  const moveStick = { pointerId: null, x: 0, y: 0, strength: 0, center: null };
  const aimStick = { pointerId: null, x: 0, y: 0, strength: 0, engaged: false };
  let dashPointerId = null, attackPointerId = null, volumeSliderPointerId = null;
  let footstepTimer = 0;
  let touchControlsUsed = false, touchAimActive = false, touchAimX = 1, touchAimY = 0;
  let settingsOpen = false;
  let inventoryOpen = false;
  let volumeSliderDragging = false;
  let settingsNotice = '';
  let inventoryScroll = 0;
  let inventoryScrollDrag = null;
  let invDrag = null; // {item, from:{kind,index}, offsetX,offsetY}
  let invHoverSlot = null;
  let invPointer = { x: VIEW_W/2, y: VIEW_H/2, overCanvas: false, touch:false };
  let invTooltip = null; // {item,x,y,pinned}
  let suppressNextClick = false;
  const worldDrops = []; // {uid,type,x,y,vx,vy,t,bob,groundY,ownerId}
  const critExplosions = []; // {x,y,t,life}
  const fireAuras = []; // {x,y,t,life,r}
  const ATTACK_KEYS = ['KeyJ', 'KeyX'];
  const DASH_KEYS = ['ShiftLeft', 'ShiftRight', 'KeyK'];
  let mouseHeld = false, mousePending = false, mousePressT = 0;
  let mouseX = null, mouseY = null; // tọa độ chuột trên canvas (để cung thủ ngắm 360°)
  let active = window.SELECTED_HERO || 'swordsman', pressTarget = null;
  function hero() { return active === 'archer' ? a : p; }
  function touchControlsAvailable() {
    return touchControlsUsed || TOUCH_UI;
  }
  function touchStickLayout() {
    const view = canvasViewport();
    const unit = view.scale > 0 ? 1 / view.scale : 1;
    const radius = 76 * unit;
    const moveRadius = 60 * unit;
    const margin = 22 * unit;
    const labelGap = 16 * unit;
    const centerY = view.bottom - margin - radius - labelGap;
    return {
      unit, radius, moveRadius,
      hitRadius: radius + 38 * unit,
      moveHitRadius: moveRadius + 38 * unit,
      move: { x: view.offsetX + margin + moveRadius, y: centerY },
      aim: { x: view.right - margin - radius, y: centerY },
    };
  }
  function touchMoveZone() {
    const layout = touchStickLayout();
    const view = canvasViewport();
    const margin = 22 * layout.unit;
    const left = view.offsetX + margin;
    const right = view.offsetX + (view.right - view.offsetX) * 0.48;
    return {
      left,
      right,
      top: view.offsetY + margin,
      bottom: view.bottom - margin,
      centerLeft: left + layout.moveRadius,
      centerRight: Math.max(left + layout.moveRadius, right - layout.moveRadius),
      centerTop: view.offsetY + margin + layout.moveRadius,
      centerBottom: Math.max(
        view.offsetY + margin + layout.moveRadius,
        view.bottom - margin - layout.moveRadius - 16 * layout.unit,
      ),
    };
  }
  function moveStickCenter() {
    return moveStick.center || touchStickLayout().move;
  }
  function touchAttackLayout() {
    const layout = touchStickLayout();
    return {
      x: layout.aim.x,
      y: layout.aim.y,
      radius: 60 * layout.unit,
      hitRadius: 82 * layout.unit,
      unit: layout.unit,
    };
  }
  function touchDashLayout() {
    const layout = touchStickLayout();
    return {
      x: layout.aim.x - layout.radius * 2.35,
      y: layout.aim.y - layout.radius * 1.1,
      radius: 40 * layout.unit,
      hitRadius: 54 * layout.unit,
      unit: layout.unit,
    };
  }
  function clearTouchControls() {
    const pointerIds = new Set([
      moveStick.pointerId, aimStick.pointerId, dashPointerId, attackPointerId,
    ].filter(id => id !== null));
    for (const id of pointerIds) {
      try {
        if (canvas.hasPointerCapture && canvas.hasPointerCapture(id)) {
          canvas.releasePointerCapture(id);
        }
      } catch (_) {}
    }
    moveStick.pointerId = null; moveStick.x = moveStick.y = moveStick.strength = 0;
    moveStick.center = null;
    aimStick.pointerId = null; aimStick.x = aimStick.y = aimStick.strength = 0;
    dashPointerId = null;
    if (attackPointerId !== null) {
      attackPointerId = null;
      cancelChargeAttack();
    }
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
    if (to === p) p.mageShotFired = false;
    cam.x = to.x - seeW / 2; cam.y = to.y + BODY_CY - seeH / 2;
  }

  function openSettings() {
    settingsOpen = true;
    inventoryOpen = false;
    volumeSliderDragging = false;
    settingsNotice = '';
    mouseHeld = false;
    mousePending = false;
    pressTarget = null;
    queue.attack = queue.dash = 0;
    clearTouchControls();
    for (const key in keys) keys[key] = false;
  }

  function openInventory() {
    settingsOpen = false;
    volumeSliderDragging = false;
    inventoryScroll = 0;
    inventoryOpen = true;
    invDrag = null;
    invTooltip = null;
    inventoryScrollDrag = null;
    mouseHeld = false;
    mousePending = false;
    pressTarget = null;
    queue.attack = queue.dash = 0;
    clearTouchControls();
    for (const key in keys) keys[key] = false;
  }

  function closeInventory() {
    inventoryOpen = false;
    inventoryScrollDrag = null;
    invDrag = null;
    invTooltip = null;
  }

  function getInventoryCloseRect() {
    return { x: INVENTORY_PANEL.x + INVENTORY_PANEL.w - 34, y: INVENTORY_PANEL.y + 10, w: 24, h: 24 };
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
    const x = pointerCanvasPoint(event).x;
    const volume = clamp((x - VOLUME_SLIDER.x) / VOLUME_SLIDER.w, 0, 1);
    if (window.GAME_AUDIO) window.GAME_AUDIO.setVolume(volume);
  }

  function beginChargeAttack(target) {
    mouseHeld = true;
    pressTarget = target;
    if (active === 'mage') {
      if (target.state === 'idle' || target.state === 'walk') {
        if (target.attackCd <= 0) setStateFor(target, 'attack');
        else target.pendingRelease = true;
      }
      return;
    }
    if (target.state === 'idle' || target.state === 'walk' ||
        (target === a && target.state === 'stow')) {
      target.pendingRelease = false;
      if (target === a) { a.shotRatio = 0; a.zoomRatio = 0; a.shotFired = false; }
      mousePending = true;
      mousePressT = 0;
    }
  }

  function cancelChargeAttack() {
    mouseHeld = false;
    mousePending = false;
    const target = pressTarget || hero();
    pressTarget = null;
    target.pendingRelease = false;
    target.chargeT = 0;
    target.chargeRatio = 0;
    if (target === a) {
      a.shotRatio = 0;
      a.zoomRatio = 0;
    } else {
      target.hitDamage = 1;
    }
    if (target.state === 'charge') setStateFor(target, 'idle');
  }

  function finishChargeAttack() {
    if (!mouseHeld) return;
    mouseHeld = false;
    const obj = pressTarget || hero();
    pressTarget = null;
    if (mousePending) {
      mousePending = false;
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
      setStateFor(obj, 'attack');
    } else {
      obj.pendingRelease = true;
      setStateFor(obj, 'idle');
    }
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
    if (inventoryOpen) {
      if (e.code === 'Escape' || e.code === 'KeyI' || e.code === 'KeyB') inventoryOpen = false;
      e.preventDefault();
      return;
    }
    if (e.code === 'Escape') {
      openSettings();
      e.preventDefault();
      return;
    }
    if ((e.code === 'KeyI' || e.code === 'KeyB') && !stageSummary) {
      openInventory();
      e.preventDefault();
      return;
    }
    if (stageClearing && playerHealth <= 0 &&
        (e.code === 'BracketLeft' || e.code === 'BracketRight')) {
      cycleSpectator(e.code === 'BracketRight' ? 1 : -1);
      e.preventDefault();
      return;
    }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    if (e.code === 'Digit1') switchChar('swordsman');
    if (e.code === 'Digit2' || e.code === 'Tab') switchChar('archer');
    if (e.code === 'Digit3') switchChar('mage');
    if (e.code === 'Digit4') switchChar('axeman');
    if (ATTACK_KEYS.includes(e.code) && hero().attackCd <= 0) queue.attack++;
    if (DASH_KEYS.includes(e.code)) queue.dash++;
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    mouseHeld = false; mousePending = false;
    invDrag = null;
    inventoryScrollDrag = null;
    clearTouchControls();
    for (const o of [p, a]) {
      o.pendingRelease = false; o.chargeRatio = 0; o.chargeT = 0;
      if (o.state === 'charge') o.state = 'idle';
    }
  });
  canvas.addEventListener('mousedown', e => {
    e.preventDefault();
    if (e.button !== 0) {
      if (!settingsOpen && !inventoryOpen && !stageSummary && e.button === 2) queue.dash++;
      return;
    }
    const point = pointerCanvasPoint(e);
    invPointer.x = point.x; invPointer.y = point.y; invPointer.touch = false; invPointer.overCanvas = true;
    const inside = (rect) => point.x >= rect.x && point.x <= rect.x + rect.w &&
      point.y >= rect.y && point.y <= rect.y + rect.h;
    if (stageSummary) {
      const b = getSummaryButton();
      if (inside(b)) confirmStageSummary();
      return;
    }
    if (stageClearing && playerHealth <= 0) {
      const spectatorButton = getSpectatorButtons().find(button => inside(button));
      if (spectatorButton) cycleSpectator(spectatorButton.direction);
      return;
    }
    if (started && stageClearing &&
        (stagePhase === 'intermission' || stagePhase === 'merchant') &&
        !inventoryOpen && !settingsOpen && inside(getSkipWaveButton())) {
      toggleWaveSkipVote();
      return;
    }
    if (merchantPopupIndex >= 0 && !inventoryOpen && !settingsOpen &&
        inside(getMerchantBuyButton())) {
      buyMerchantItem();
      return;
    }
    if (inventoryOpen) {
      const close = getInventoryCloseRect();
      if (inside(close)) { closeInventory(); return; }
      if (!inside(INVENTORY_PANEL)) { closeInventory(); return; }
      // inside panel: pointer events handle drag/tooltip/scroll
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
    if (point.x >= INVENTORY_BUTTON.x && point.x <= INVENTORY_BUTTON.x + INVENTORY_BUTTON.w &&
        point.y >= INVENTORY_BUTTON.y && point.y <= INVENTORY_BUTTON.y + INVENTORY_BUTTON.h) {
      if (inventoryOpen) closeInventory();
      else openInventory();
      return;
    }
    if (point.x >= SETTINGS_BUTTON.x && point.x <= SETTINGS_BUTTON.x + SETTINGS_BUTTON.size &&
        point.y >= SETTINGS_BUTTON.y && point.y <= SETTINGS_BUTTON.y + SETTINGS_BUTTON.size) {
      openSettings();
      return;
    }
    beginChargeAttack(hero());
  });
  canvas.addEventListener('mousemove', e => {
    if (volumeSliderDragging) setVolumeFromPointer(e);
    const point = pointerCanvasPoint(e);
    const x = point.x, y = point.y;
    const onSettings = x >= SETTINGS_BUTTON.x && x <= SETTINGS_BUTTON.x + SETTINGS_BUTTON.size &&
      y >= SETTINGS_BUTTON.y && y <= SETTINGS_BUTTON.y + SETTINGS_BUTTON.size;
    const onInventory = x >= INVENTORY_BUTTON.x && x <= INVENTORY_BUTTON.x + INVENTORY_BUTTON.w &&
      y >= INVENTORY_BUTTON.y && y <= INVENTORY_BUTTON.y + INVENTORY_BUTTON.h;
    if (settingsOpen || inventoryOpen) {
      canvas.style.cursor = 'pointer';
      return;
    }
    canvas.style.cursor = (onSettings || onInventory) ? 'pointer' : 'default';
  });
  canvas.addEventListener('mouseleave', () => { canvas.style.cursor = 'default'; });
  canvas.addEventListener('wheel', e => {
    if (!inventoryOpen) return;
    inventoryScroll += Math.sign(e.deltaY) * 24;
    e.preventDefault();
  }, { passive: false });
  addEventListener('mouseup', e => {
    if (volumeSliderDragging) {
      volumeSliderDragging = false;
      volumeSliderPointerId = null;
      return;
    }
    if (settingsOpen || inventoryOpen) {
      cancelChargeAttack();
      return;
    }
    if (e.button !== 0 || !mouseHeld) return;
    finishChargeAttack();
  });
  // Chuột ngắm 360°: đổi tọa độ CSS sang tọa độ canvas thật (canvas bị scale bởi CSS).
  function trackMouse(e) {
    const point = pointerCanvasPoint(e);
    mouseX = point.x;
    mouseY = point.y;
  }
  canvas.addEventListener('mousemove', trackMouse);
  canvas.addEventListener('mouseenter', trackMouse);
  canvas.addEventListener('mousedown', trackMouse);
  document.addEventListener('contextmenu', e => e.preventDefault());
  function pointInRect(point, rect, padding = 0) {
    return point.x >= rect.x - padding && point.x <= rect.x + rect.w + padding &&
      point.y >= rect.y - padding && point.y <= rect.y + rect.h + padding;
  }
  function updateMoveStick(point) {
    const layout = touchStickLayout();
    const center = moveStickCenter();
    const dx = point.x - center.x, dy = point.y - center.y;
    const distance = Math.hypot(dx, dy);
    const magnitude = clamp(distance / layout.moveRadius, 0, 1);
    const strength = magnitude <= 0.13 ? 0 : (magnitude - 0.13) / 0.87;
    moveStick.strength = strength;
    moveStick.x = distance ? (dx / distance) * strength : 0;
    moveStick.y = distance ? (dy / distance) * strength : 0;
  }
  function getMobileAimAssistAngle(aimAngle, originX, originY) {
    if (!TOUCH_UI || !Number.isFinite(aimAngle)) return aimAngle;
    const maxRange = active === 'archer' ? 560 : (active === 'mage' ? 520 : 360);
    const cone = active === 'swordsman' || active === 'axeman' ? 0.55 : 0.34;
    let best = null;
    for (const e of enemies) {
      if (!e || e.dead) continue;
      const dx = e.x - originX;
      const dy = (e.y - e.h * 0.45) - originY;
      const dist = Math.hypot(dx, dy);
      if (dist < 20 || dist > maxRange) continue;
      const ang = Math.atan2(dy, dx);
      const diff = Math.abs(Math.atan2(Math.sin(ang - aimAngle), Math.cos(ang - aimAngle)));
      if (diff > cone) continue;
      const score = diff + dist / (maxRange * 4);
      if (!best || score < best.score) best = { ang, score, dist, diff };
    }
    if (!best) return aimAngle;
    const t = active === 'swordsman' || active === 'axeman'
      ? clamp(0.45 - best.diff * 0.45, 0.16, 0.42)
      : clamp(0.35 - best.diff * 0.5, 0.12, 0.32);
    return aimAngle + Math.atan2(Math.sin(best.ang - aimAngle), Math.cos(best.ang - aimAngle)) * t;
  }

  function updateAimStick(point) {
    const layout = touchStickLayout();
    const dx = point.x - layout.aim.x, dy = point.y - layout.aim.y;
    const distance = Math.hypot(dx, dy);
    const magnitude = clamp(distance / layout.radius, 0, 1);
    aimStick.strength = magnitude;
    if (magnitude < 0.18 || distance < 1) {
      aimStick.x = aimStick.y = 0;
      aimStick.engaged = false;
      touchAimActive = false;
      return;
    }
    const nx = dx / distance, ny = dy / distance;
    aimStick.x = nx * magnitude;
    aimStick.y = ny * magnitude;
    aimStick.engaged = true;
    const rawAim = Math.atan2(ny, nx);
    const originX = active === 'archer' ? a.x : p.x;
    const originY = active === 'archer' ? (a.y + BOW_PIVOT_Y) : (p.y - 78);
    const assisted = getMobileAimAssistAngle(rawAim, originX, originY);
    const ax = Math.cos(assisted), ay = Math.sin(assisted);
    if (active === 'archer') {
      touchAimX = ax; touchAimY = ay; touchAimActive = true;
    } else if (active === 'mage') {
      touchAimX = ax; touchAimY = ay; touchAimActive = true;
      p.aimAngle = assisted;
      if (ax > 0.15) p.facing = 1;
      else if (ax < -0.15) p.facing = -1;
    } else {
      p.aimAngle = assisted;
      p.facing = ax < 0 ? -1 : 1;
    }
  }
  canvas.addEventListener('pointerdown', event => {
    const isTouch = event.pointerType === 'touch' || event.pointerType === 'pen';
    if (inventoryOpen) {
      const point = pointerCanvasPoint(event);
      invPointer.x = point.x; invPointer.y = point.y; invPointer.touch = event.pointerType === 'touch';
      if (isTouch && pointInRect(point, getInventoryCloseRect(), 12)) {
        closeInventory();
        event.preventDefault();
        return;
      }
      if (isTouch && !pointInRect(point, INVENTORY_PANEL)) {
        closeInventory();
        event.preventDefault();
        return;
      }
      const r = getInventoryRects().stats;
      if (point.x >= r.x && point.x <= r.x + r.w && point.y >= r.y && point.y <= r.y + r.h) {
        inventoryScrollDrag = { id: event.pointerId, startY: point.y, startScroll: inventoryScroll };
        if (event.isTrusted && canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
        event.preventDefault();
        return;
      }
      // item drag start
      const slot = getSlotAtPoint(point.x, point.y);
      const item = getItemAtSlot(slot);
      if (item) {
        invDrag = { item, from: { kind: slot.kind, index: slot.index }, pointerId: event.pointerId, startX: point.x, startY: point.y, moved: false };
        invTooltip = null;
        if (event.isTrusted && canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
        event.preventDefault();
        return;
      }
      // tap outside panel closes on pointerup/click logic; keep going
    }
    if (!isTouch) return;
    touchControlsUsed = true;
    const point = pointerCanvasPoint(event);
    if (stageSummary) {
      if (pointInRect(point, getSummaryButton(), 14)) confirmStageSummary();
      event.preventDefault();
      return;
    }
    if (stageClearing && playerHealth <= 0) {
      const spectatorButton = getSpectatorButtons().find(button => pointInRect(point, button, 12));
      if (spectatorButton) cycleSpectator(spectatorButton.direction);
      event.preventDefault();
      return;
    }
    if (merchantPopupIndex >= 0 && !inventoryOpen && !settingsOpen &&
        pointInRect(point, getMerchantBuyButton(), 12)) {
      buyMerchantItem();
      event.preventDefault();
      return;
    }
    if (stageClearing && (stagePhase === 'intermission' || stagePhase === 'merchant') &&
        !inventoryOpen && !settingsOpen &&
        pointInRect(point, getSkipWaveButton(), 12)) {
      toggleWaveSkipVote();
      event.preventDefault();
      return;
    }
    if (settingsOpen) {
      if (pointInRect(point, SETTINGS_CLOSE, 12)) {
        settingsOpen = false;
      } else if (pointInRect(point, SETTINGS_EXIT, 12)) {
        returnToLobbyFromSettings();
      } else if (pointInRect(point, {
        x: VOLUME_SLIDER.x, y: VOLUME_SLIDER.y - 14,
        w: VOLUME_SLIDER.w, h: VOLUME_SLIDER.h + 28,
      }, 8)) {
        volumeSliderDragging = true;
        volumeSliderPointerId = event.pointerId;
        setVolumeFromPointer(event);
        if (event.isTrusted && canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
      } else if (!pointInRect(point, SETTINGS_PANEL)) {
        settingsOpen = false;
      }
      event.preventDefault();
      return;
    }
    if (pointInRect(point, INVENTORY_BUTTON, 8)) {
      openInventory();
      event.preventDefault();
      return;
    }
    if (pointInRect(point, SETTINGS_BUTTON, 8)) {
      openSettings();
      event.preventDefault();
      return;
    }
    if (inventoryOpen) return;
    const dash = touchDashLayout();
    if (dashPointerId === null &&
        Math.hypot(point.x - dash.x, point.y - dash.y) <= dash.hitRadius) {
      dashPointerId = event.pointerId;
      queue.dash++;
      event.preventDefault();
      if (event.isTrusted && canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
      return;
    }
    const layout = touchStickLayout();
    const melee = active === 'swordsman' || active === 'axeman';
    const attack = touchAttackLayout();
    if (melee && attackPointerId === null &&
        Math.hypot(point.x - attack.x, point.y - attack.y) <= attack.hitRadius) {
      attackPointerId = event.pointerId;
      beginChargeAttack(hero());
      event.preventDefault();
      if (event.isTrusted && canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
      return;
    }
    const fixedStickHit =
      Math.hypot(point.x - layout.move.x, point.y - layout.move.y) <= layout.moveHitRadius;
    const zone = touchMoveZone();
    const insideMoveZone = point.x >= zone.left && point.x <= zone.right &&
      point.y >= zone.top && point.y <= zone.bottom;
    if (moveStick.pointerId === null && (fixedStickHit || insideMoveZone)) {
      event.preventDefault();
      moveStick.pointerId = event.pointerId;
      moveStick.center = fixedStickHit ? layout.move : {
        x: clamp(point.x, zone.centerLeft, zone.centerRight),
        y: clamp(point.y, zone.centerTop, zone.centerBottom),
      };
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
  addEventListener('pointermove', event => {
    const pp = pointerCanvasPoint(event);
    invPointer.x = pp.x; invPointer.y = pp.y; invPointer.overCanvas = true; invPointer.touch = event.pointerType === 'touch';
    if (volumeSliderDragging && event.pointerId === volumeSliderPointerId) {
      setVolumeFromPointer(event);
      event.preventDefault();
      return;
    }
    if (inventoryOpen && invDrag && event.pointerId === invDrag.pointerId) {
      const dx = pp.x - invDrag.startX;
      const dy = pp.y - invDrag.startY;
      if (Math.hypot(dx, dy) > 4) invDrag.moved = true;
      event.preventDefault();
      return;
    }
    if (inventoryScrollDrag && event.pointerId === inventoryScrollDrag.id) {
      event.preventDefault();
      const p = pp;
      inventoryScroll = inventoryScrollDrag.startScroll + (inventoryScrollDrag.startY - p.y);
      return;
    }
    if (event.pointerId === moveStick.pointerId) {
      event.preventDefault();
      updateMoveStick(pointerCanvasPoint(event));
    } else if (event.pointerId === aimStick.pointerId) {
      event.preventDefault();
      updateAimStick(pointerCanvasPoint(event));
    }
  });
  function finishInventoryDrag(event, cancelled) {
    if (!invDrag) return false;
    if (event.pointerId !== undefined && invDrag.pointerId !== undefined && event.pointerId !== invDrag.pointerId) return false;
    try { if (canvas.releasePointerCapture) canvas.releasePointerCapture(event.pointerId); } catch (_) {}
    const point = pointerCanvasPoint(event);
    invPointer.x = point.x; invPointer.y = point.y; invPointer.touch = event.pointerType === 'touch';
    const dragItem = invDrag.item;
    const from = invDrag.from;
    const movedByDist = Math.hypot((point.x - (invDrag.startX || 0)), (point.y - (invDrag.startY || 0))) > 4;
    const moved = !!invDrag.moved || movedByDist;
    // Always clear drag state first so it never gets stuck.
    invDrag = null;
    suppressNextClick = true;

    if (!dragItem || !from || getItemAtSlot(from) !== dragItem) return true;
    if (cancelled || !moved) {
      if (!moved && !cancelled) {
        invTooltip = { item: dragItem, x: point.x + 12, y: point.y + 12, pinned: event.pointerType === 'touch' };
      }
      return true;
    }

    const slot = getSlotAtPoint(point.x, point.y);
    const panel = INVENTORY_PANEL;
    const overPanel = point.x >= panel.x && point.x <= panel.x + panel.w && point.y >= panel.y && point.y <= panel.y + panel.h;
    if (!overPanel) {
      const h = hero();
      const dropX = h.x + (h.facing || 1) * 44;
      const dropY = (h.y || 0) - 10;
      const dropped = spawnDroppedItem(dragItem, dropX, dropY, {
        vx: (h.facing || 1) * 140 + (Math.random() - 0.5) * 30,
        vy: -260 - Math.random() * 60,
        pickupDelay: 1.5,
      });
      if (dropped) {
        setItemAtSlot(from, null);
        spark(dropX, dropY - 20, '#ffd36a', 8);
        try { if (window.GAME_AUDIO) window.GAME_AUDIO.play('ui'); } catch (_) {}
      }
    } else if (slot) {
      const targetItem = getItemAtSlot(slot);
      if (!(slot.kind === from.kind && slot.index === from.index)) {
        setItemAtSlot(slot, dragItem);
        setItemAtSlot(from, targetItem);
      }
      // same slot => keep item where it is
    }
    // inside panel but not on slot => keep item where it is
    return true;
  }

  function releaseTouchStick(event) {
    if (inventoryScrollDrag && event.pointerId === inventoryScrollDrag.id) inventoryScrollDrag = null;
    if (volumeSliderDragging && event.pointerId === volumeSliderPointerId) {
      volumeSliderDragging = false;
      volumeSliderPointerId = null;
    }
    if (finishInventoryDrag(event, event.type === 'pointercancel')) return;
    if (event.pointerId === dashPointerId) dashPointerId = null;
    if (event.pointerId === attackPointerId) {
      attackPointerId = null;
      if (event.type === 'pointercancel') cancelChargeAttack();
      else finishChargeAttack();
    }
    if (event.pointerId === moveStick.pointerId) {
      moveStick.pointerId = null;
      moveStick.x = moveStick.y = moveStick.strength = 0;
      moveStick.center = null;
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
  canvas.addEventListener('pointerup', releaseTouchStick);
  canvas.addEventListener('pointercancel', releaseTouchStick);
  const held = (...codes) => codes.some(c => keys[c]);

  /* ---------------- load original layer PNGs ---------------- */
  const IMG = Object.create(null);
  let loaded = 0, failed = 0, total = 0;
  let lastAssetAt = 0, bootAt = 0;
  const failedAssets = [];

  function onAssetLoad() {
    loaded++;
    lastAssetAt = performance.now();
  }

  // Retry once (some phones abort requests when many images are queued), then give up
  // quietly: a missing sprite must never block entering the match.
  let retryActive = 0;
  const retryQueue = [];

  function pumpRetries() {
    while (retryActive < 4 && retryQueue.length) {
      const job = retryQueue.shift();
      retryActive++;
      setTimeout(() => {
        job.img.onload = () => { retryActive--; onAssetLoad(); pumpRetries(); };
        job.img.onerror = () => { retryActive--; onAssetError(job.img); pumpRetries(); };
        job.img.src = job.src;
      }, 150);
    }
  }

  function onAssetError(img) {
    const raw = img && img.getAttribute ? (img.getAttribute('src') || '') : '';
    if (img && !img.__retried && raw) {
      img.__retried = true;
      retryQueue.push({ img, src: raw + (raw.includes('?') ? '&' : '?') + 'retry=1' });
      pumpRetries();
      return;
    }
    failed++;
    if (raw) failedAssets.push(raw);
    loaded++;
    lastAssetAt = performance.now();
  }

  // Safari throws InvalidStateError when drawImage() gets a broken image. Skip those
  // instead of killing the render loop.
  (() => {
    const proto = CanvasRenderingContext2D.prototype;
    const original = proto.drawImage;
    if (original.__safe) return;
    const safe = function drawImageSafe(image, ...args) {
      if (image) {
        if (image.complete === false) return undefined;
        if (image.complete === true && image.naturalWidth === 0) return undefined;
      }
      try {
        return original.call(this, image, ...args);
      } catch (_) {
        return undefined;
      }
    };
    safe.__safe = true;
    proto.drawImage = safe;
  })();

  function loadDir(dir, manifest = M) {
    for (const layer of manifest.layers) {
      const img = new Image();
      img.onload = onAssetLoad;
      img.onerror = () => onAssetError(img);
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
    img.onload = onAssetLoad;
    img.onerror = () => onAssetError(img);
    img.src = dir + '/slash-slash.png';
    total++;
    return img;
  });
  const MAGE_STAFF_IMG = new Image();
  MAGE_STAFF_IMG.onload = onAssetLoad;
  MAGE_STAFF_IMG.onerror = () => onAssetError(MAGE_STAFF_IMG);
  MAGE_STAFF_IMG.src = 'assets/sprites/mage/staff.png';
  total++;
  const AXE_IDLE_IMG = new Image();
  AXE_IDLE_IMG.onload = onAssetLoad;
  AXE_IDLE_IMG.onerror = () => onAssetError(AXE_IDLE_IMG);
  AXE_IDLE_IMG.src = 'assets/sprites/axe/axe.png';
  total++;
  function loadAnimationFrames(directory, count) {
    return Array.from({ length: count }, (_, index) => {
      const img = new Image();
      img.onload = onAssetLoad;
      img.onerror = () => onAssetError(img);
      img.src = `${directory}/${index}.png`;
      total++;
      return img;
    });
  }
  const MAGE_STAFF_ATTACK_FRAMES = loadAnimationFrames(
    'assets/sprites/mage/staff_attack', MAGE_STAFF_ATTACK_DURATIONS.length);
  const MAGE_ORB_FRAMES = loadAnimationFrames(
    'assets/sprites/mage/energy_orb', MAGE_ORB_DURATIONS.length);
  const MAGE_ORB_EXPLOSION_FRAMES = loadAnimationFrames(
    'assets/sprites/mage/energy_orb_explosion', MAGE_EXPLOSION_DURATIONS.length);
  const AXE_ATTACK_FRAMES = loadAnimationFrames(
    'assets/sprites/axe/attack', AXE_ATTACK_DURATIONS.length);
  function getTimedAnimationFrameIndex(elapsed, durations, loop = true, frameCount = durations.length) {
    const cycleMs = durations.reduce((sum, duration) => sum + duration, 0);
    let timeMs = Math.max(0, Number.isFinite(elapsed) ? elapsed : 0) * 1000;
    timeMs = loop ? timeMs % cycleMs : Math.min(timeMs, cycleMs - 1);
    for (let i = 0; i < durations.length; i++) {
      if (timeMs < durations[i]) return i;
      timeMs -= durations[i];
    }
    return frameCount - 1;
  }
  function getTimedAnimationFrame(frames, durations, elapsed, loop = true) {
    if (!frames.length) return null;
    return frames[getTimedAnimationFrameIndex(elapsed, durations, loop, frames.length)];
  }
  const MONSTER_IMG = Object.create(null);
  function loadMonsterSprites() {
    for (const sprite of Object.values(MONSTER_SPRITES)) {
      const groups = [];
      if (sprite.animations) groups.push(sprite.animations);
      if (sprite.bow) groups.push(sprite.bow);
      for (const anims of groups) {
        for (const frames of Object.values(anims)) {
          for (const src of frames) {
            if (MONSTER_IMG[src]) continue;
            const img = new Image();
            img.onload = onAssetLoad;
            img.onerror = () => onAssetError(img);
            img.src = src;
            MONSTER_IMG[src] = img;
            total++;
          }
        }
      }
      if (typeof sprite.arrow === 'string' && !MONSTER_IMG[sprite.arrow]) {
        const img = new Image();
        img.onload = onAssetLoad;
        img.onerror = () => onAssetError(img);
        img.src = sprite.arrow;
        MONSTER_IMG[sprite.arrow] = img;
        total++;
      }
    }
  }
  loadMonsterSprites();

  // Reward chest (4 frames). Open once and stay open.
  const CHEST_FRAMES = [0,1,2,3].map(i => {
    const img = new Image();
    img.onload = onAssetLoad;
    img.onerror = () => onAssetError(img);
    img.src = `assets/ui/chest_${i}.png`;
    total++;
    return img;
  });
  const COIN_IMG = new Image();
  COIN_IMG.onload = onAssetLoad;
  COIN_IMG.onerror = () => onAssetError(COIN_IMG);
  COIN_IMG.src = 'assets/ui/coin.png';
  total++;

  const MERCHANT_IMG = new Image();
  MERCHANT_IMG.onload = onAssetLoad;
  MERCHANT_IMG.onerror = () => onAssetError(MERCHANT_IMG);
  MERCHANT_IMG.src = 'assets/merchant/merchant.gif';
  total++;
  const PEDESTAL_IMG = new Image();
  PEDESTAL_IMG.onload = onAssetLoad;
  PEDESTAL_IMG.onerror = () => onAssetError(PEDESTAL_IMG);
  PEDESTAL_IMG.src = 'assets/merchant/pedestal.png';
  total++;

  // Coin drop effect (sprite sheet + json). Used as visual burst around chest.
  const COIN_DROP_JSON = { frames: [], meta: { frameSize: [160,88], pivot: [80,78] } };
  const COIN_DROP_IMG = new Image();
  let coinDropJsonReady = false;
  // Try common filenames; user provided json (sheet png may be added later with same base name).
  COIN_DROP_IMG.onload = onAssetLoad;
  COIN_DROP_IMG.onerror = () => { loaded++; /* optional asset, don't block boot */ };
  COIN_DROP_IMG.src = 'assets/ui/coin-drop.png';
  total++;
  const readyFrameCache = new WeakMap();
  function getReadyFrames(frames) {
    if (!Array.isArray(frames)) return [];
    const cached = readyFrameCache.get(frames);
    if (cached && cached.complete) return cached.ready;
    const ready = frames.filter(img => img && img.complete && img.naturalWidth);
    const complete = frames.every(img => img && img.complete);
    if (complete) readyFrameCache.set(frames, { complete: true, ready });
    return ready;
  }
  fetch('assets/ui/coin-drop.json').then(r => r.ok ? r.json() : null).then(data => {
    if (!data || !Array.isArray(data.frames)) return;
    COIN_DROP_JSON.frames = data.frames.map(f => f.frame).filter(Boolean);
    if (data.meta && data.meta.frameSize) COIN_DROP_JSON.meta.frameSize = data.meta.frameSize;
    if (data.meta && data.meta.pivot) COIN_DROP_JSON.meta.pivot = data.meta.pivot;
    coinDropJsonReady = true;
  }).catch(() => {});

  const coinDropFx = []; // {x,y,t,dur,scale}

  // Sky strike beam spawn effect (frames). Applied to spawned enemies (not split children).
  const SKY_BEAM_FRAMES = Array.from({ length: 18 }, (_, i) => {
    const img = new Image();
    img.onload = onAssetLoad;
    img.onerror = () => onAssetError(img);
    img.src = `assets/fx/sky-beam/frame_${i}.png`;
    total++;
    return img;
  });
  const spawnBeams = []; // {x,y,t,dur,scale,w,h}

  function addSpawnBeam(enemy) {
    if (!enemy) return;
    const w = Math.max(68, (enemy.r || 20) * 4.8);
    const h = Math.max(180, (enemy.h || 40) * 4.6);
    addSpawnBeamAt(enemy.x, enemy.y, w, h);
  }

  function addSpawnBeamAt(x, y, w, h) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    spawnBeams.push({
      x,
      y,
      t: 0,
      dur: 0.55,
      w,
      h,
    });
  }

  function updateSpawnBeams(dt) {
    for (let i = spawnBeams.length - 1; i >= 0; i--) {
      const b = spawnBeams[i];
      b.t += dt;
      if (b.t >= b.dur) spawnBeams.splice(i, 1);
    }
  }

  function drawSpawnBeams() {
    if (!spawnBeams.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const b of spawnBeams) {
      const frames = getReadyFrames(SKY_BEAM_FRAMES);
      if (!frames.length) continue;
      const idx = Math.min(frames.length - 1, Math.floor((b.t / b.dur) * frames.length));
      const img = frames[idx];
      const dw = b.w;
      const dh = b.h;
      const dx = Math.round(b.x - dw / 2);
      const dy = Math.round(b.y - dh + 10);
      const alpha = 1 - Math.pow(clamp(b.t / b.dur, 0, 1), 2) * 0.35;
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, dx, dy, dw, dh);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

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
    mageShotFired: false,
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
  const ghosts = [], particles = [], rings = [], slashHits = [], arrows = [], stuckArrows = [], enemyArrows = [], enemyStuckArrows = [], enemies = [], deathFx = [], damageNumbers = [], lightningBolts = [], mageImpactFx = [];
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
  let playerMoney = 0, stageMoneyEarned = 0;
  let playerShield = 0, shieldLifetime = 0, shieldCooldown = 12;
  let revivalCooldown = 0, revivalHealRemaining = 0, lightningHitCount = 0;
  let fireReflectSeq = 0;
  let waveChests = [];
  const chestCoins = []; // {x,y,vx,vy,groundY,landed,age,life,value,trail:[]}
  const chestBurstSeen = new Set();
  let merchantStock = [];
  let merchantPosition = null;
  const merchantPurchased = new Set();
  let merchantPopupIndex = -1;
  let merchantPopupDismissed = false;
  let spectatorTargetId = null;
  let lastKillPos = null;
  const intermissionSkipVotes = new Set();
  const INTERMISSION_WAIT = 30;
  const SKIP_WAVE_BUTTON = { x: VIEW_W / 2 - 86, y: 62, w: 172, h: 30 };

  // Coin is a simple PNG asset (see assets/ui/coin.png).

  function localPlayerId() {
    const multiplayer = window.MULTIPLAYER;
    return multiplayer && multiplayer.connected ? multiplayer.playerId : 'local';
  }

  function getPlayerDisplayName(playerId, fallback = '') {
    const multiplayer = window.MULTIPLAYER;
    const cleanName = value => typeof value === 'string' ? value.trim() : '';
    let name = '';
    if (playerId === localPlayerId()) {
      name = cleanName(multiplayer && multiplayer.playerName);
      if (!name) {
        try {
          name = cleanName(localStorage.getItem('swordsman.player-name') ||
            localStorage.getItem('sw_player_name'));
        } catch (_) {}
      }
    }
    if (!name && multiplayer && multiplayer.room && Array.isArray(multiplayer.room.players)) {
      const member = multiplayer.room.players.find(player => player.id === playerId);
      name = cleanName(member && member.name);
    }
    if (!name && multiplayer && Array.isArray(multiplayer.remotePlayers)) {
      const remote = multiplayer.remotePlayers.find(player => player.id === playerId);
      name = cleanName(remote && remote.name);
    }
    return name || cleanName(fallback) || 'PLAYER';
  }

  function spawnWaveChests() {
    const multiplayer = window.MULTIPLAYER;
    const room = multiplayer && multiplayer.room;
    const members = room && Array.isArray(room.players) ? room.players : [];
    const roster = members.length ? members : [{
      id: localPlayerId(),
      name: getPlayerDisplayName(localPlayerId()),
    }];
    const multiplayerReward = roster.length > 1;
    const spawnOrigin = lastKillPos || hero();
    const chestSpacing = 128;
    const halfChestSpread = (roster.length - 1) * chestSpacing / 2;
    const chestCenterX = clamp(
      spawnOrigin.x,
      BOUND.x0 + 30 + halfChestSpread,
      BOUND.x1 - 30 - halfChestSpread
    );
    waveChests = roster.map((member, index) => {
      const ownerId = member.id || `player-${index + 1}`;
      const offset = (index - (roster.length - 1) / 2) * chestSpacing;
      const itemType = multiplayerReward
        ? rollChestItemType()
        : rollChestLootForWave(stageWave);
      const groundY = clamp(spawnOrigin.y, BOUND.y0 + 24, BOUND.y1 - 10);
      return {
        id: `${stageWave}:${ownerId}`,
        ownerId,
        ownerName: getPlayerDisplayName(ownerId, member.name),
        itemType,
        coinValue: 18 + stageWave * 10,
        coinCount: 9 + Math.min(6, stageWave),
        x: chestCenterX + offset,
        y: groundY - 40,
        vx: 0,
        vy: -360,
        groundY,
        spawnT: 0,
        openT: 0,
        opened: false,
        burstDone: false,
        landed: false,
        w: 38,
        h: 30,
      };
    });
  }

  function burstChestCoins(chest, syncItem = true) {
    const count = chest.coinCount || (9 + Math.min(6, stageWave));
    const totalValue = chest.coinValue || (18 + stageWave * 10);
    let remaining = totalValue;
    const mp = window.MULTIPLAYER;
    const room = mp && mp.room;
    const ownsWorld = !room || room.ownerId === mp.playerId;
    if (chest.ownerId === localPlayerId()) {
      for (let i = 0; i < count; i++) {
        const value = i === count - 1 ? remaining : Math.max(1, Math.round(totalValue / count));
        remaining -= value;
        const spread = (i - (count - 1) / 2) / Math.max(1, (count - 1) / 2);
        chestCoins.push({
          x: chest.x + rnd(-10, 10),
          y: chest.groundY - 46,
          vx: spread * rnd(80, 170) + rnd(-18, 18),
          vy: -rnd(280, 440),
          groundY: chest.groundY + rnd(-4, 10),
          age: 0,
          life: 999,
          value,
          trail: [],
          magnet: false,
          collected: false,
          settled: false,
          magnetT: 0,
        });
      }
    }
    if (syncItem && ownsWorld && chest.itemType) {
      const item = makeItem(chest.itemType);
      if (item) spawnDroppedItem(item, chest.x, chest.groundY - 10, {
        sync: true,
        ownerId: chest.ownerId,
        pickupDelay: 2.2,
        vx: rnd(-180, 180),
        vy: -420 - rnd(0, 80),
      });
    }
    coinDropFx.push({ x: chest.x, y: chest.groundY - 10, t: 0, dur: 0.9, scale: 1 });
    if (window.GAME_AUDIO) window.GAME_AUDIO.play('chest');
  }

  function updateChestAndCoins(dt) {
    const player = hero();
    const mp = window.MULTIPLAYER;
    const room = mp && mp.room;
    const ownsWorld = !room || room.ownerId === mp.playerId;
    if (ownsWorld) {
      for (const c of waveChests) {
        c.spawnT += dt;
        if (!c.landed) {
          c.vy += 980 * dt;
          c.y += c.vy * dt;
          c.x += c.vx * dt;
          c.vx *= Math.pow(0.05, dt);
          if (c.y >= c.groundY) {
            c.y = c.groundY;
            if (Math.abs(c.vy) > 80) { c.vy = -Math.abs(c.vy) * 0.28; }
            else { c.vy = 0; c.landed = true; c.openT = 0; }
          }
        } else {
          c.openT += dt;
          c.y = c.groundY;
          c.x += c.vx * dt;
          c.vx *= Math.pow(0.001, dt);
          if (Math.abs(c.vx) < 2) c.vx = 0;
          if (!c.opened && c.openT >= 0.12) c.opened = true;
          if (c.opened && !c.burstDone && c.openT >= 0.22) {
            burstChestCoins(c);
            c.burstDone = true;
            chestBurstSeen.add(c.id);
          }
        }

        if (c.ownerId === localPlayerId()) {
          const pr = PLAYER_R + 10;
          const halfW = c.w * 0.45;
          const top = c.y - c.h;
          const bottom = c.y + 6;
          const closestY = clamp(player.y - 6, top, bottom);
          const dx = c.x - player.x;
          const dy = closestY - (player.y - 6);
          const minX = halfW + pr;
          if (Math.abs(dx) < minX && Math.abs(dy) < (c.h * 0.55 + pr * 0.2)) {
            const push = minX - Math.abs(dx);
            const dir = dx === 0 ? (player.facing || 1) : Math.sign(dx);
            c.x += dir * push;
            c.vx = clamp(c.vx + dir * 55, -90, 90);
          }
        }
        c.x = clamp(c.x, BOUND.x0 + 24, BOUND.x1 - 24);
      }
    }

    const magnetRadius = 420; // wider activation
    const pickupRadius = 36;
    const forceMagnetAll = !!(stageClearing && stagePhase === 'intermission' &&
      stageTransition <= 0.25 && waveChests.some(c => c.burstDone));

    for (let i = chestCoins.length - 1; i >= 0; i--) {
      const coin = chestCoins[i];
      coin.age += dt;
      // trail (light)
      coin.trail.push({ x: coin.x, y: coin.y, a: 1 });
      if (coin.trail.length > 10) coin.trail.shift();
      for (const t of coin.trail) t.a -= dt * 2.8;
      for (let j = coin.trail.length - 1; j >= 0; j--) if (coin.trail[j].a <= 0) coin.trail.splice(j,1);

      const tx = player.x;
      const ty = player.y - PLAYER_H * 0.45;
      const dxm = tx - coin.x;
      const dym = ty - coin.y;
      const dm = Math.hypot(dxm, dym) || 1;

      if (!coin.magnet) {
        if (forceMagnetAll) coin.magnet = true;
        else if (dm < magnetRadius) coin.magnet = true; // activate even before fully settled
      }

      if (coin.magnet) {
        // fly toward player (very fast)
        coin.magnetT = (coin.magnetT || 0) + dt;
        const pull = (forceMagnetAll ? 2200 : 1900) + Math.min(2600, coin.magnetT * 2600);
        coin.vx += (dxm / dm) * pull * dt;
        coin.vy += (dym / dm) * pull * dt;
        coin.vx *= Math.pow(0.06, dt);
        coin.vy *= Math.pow(0.06, dt);
        coin.x += coin.vx * dt;
        coin.y += coin.vy * dt;
        if (dm < pickupRadius) {
          playerMoney += (coin.value || 0);
          stageMoneyEarned += (coin.value || 0);
          if (window.GAME_AUDIO) window.GAME_AUDIO.play('coin');
          spark(coin.x, coin.y, '#ffd86a', 4);
          chestCoins.splice(i, 1);
          continue;
        }
      } else {
        coin.vy += 900 * dt;
        coin.x += coin.vx * dt;
        coin.y += coin.vy * dt;
        coin.vx *= Math.pow(0.2, dt); // slight air drag
        if (coin.y >= coin.groundY) {
          coin.y = coin.groundY;
          if (Math.abs(coin.vy) > 90 && coin.age < coin.life) {
            coin.vy = -Math.abs(coin.vy) * 0.35;
            coin.vx *= 0.7;
          } else {
            coin.vy = 0;
            coin.vx *= Math.pow(0.02, dt);
            if (Math.abs(coin.vx) < 6) { coin.vx = 0; coin.settled = true; }
          }
        }
      }

      // safety cleanup (if somehow stuck far away)
      if (coin.age > 30) chestCoins.splice(i, 1);
    }
  }

  function updateCoinDropFx(dt) {
    for (let i = coinDropFx.length - 1; i >= 0; i--) {
      const fx = coinDropFx[i];
      fx.t += dt;
      if (fx.t >= fx.dur) coinDropFx.splice(i, 1);
    }
  }

  function drawCoinDropFx() {
    if (!coinDropFx.length) return;
    const img = COIN_DROP_IMG;
    const ready = img && img.complete && img.naturalWidth && coinDropJsonReady && COIN_DROP_JSON.frames.length;
    if (!ready) return; // needs coin-drop.png sheet matching coin-drop.json
    for (const fx of coinDropFx) {
      const frames = COIN_DROP_JSON.frames;
      const idx = Math.min(frames.length - 1, Math.floor((fx.t / fx.dur) * frames.length));
      const fr = frames[idx];
      if (!fr) continue;
      const [fw, fh] = COIN_DROP_JSON.meta.frameSize || [fr.w, fr.h];
      const [px, py] = COIN_DROP_JSON.meta.pivot || [fw / 2, fh - 10];
      const scale = 0.9 * (fx.scale || 1);
      const dw = fw * scale;
      const dh = fh * scale;
      const dx = Math.round(fx.x - px * scale);
      const dy = Math.round(fx.y - py * scale);
      ctx.save();
      ctx.globalAlpha = 0.95;
      ctx.drawImage(img, fr.x, fr.y, fr.w, fr.h, dx, dy, dw, dh);
      ctx.restore();
    }
  }

  function drawChestAndCoins() {
    drawCoinDropFx();
    // Draw chest first, then coins on top so chest doesn't cover coins.
    for (const c of waveChests) {
      let frame = 0;
      if (c.opened) {
        // animate 0->3 once, then hold last frame (do not close)
        const t = Math.max(0, c.openT - 0.12);
        frame = Math.min(3, Math.floor(t / 0.10));
      } else {
        frame = 0;
      }
      const img = CHEST_FRAMES[frame] || CHEST_FRAMES[0];
      if (img && img.complete && img.naturalWidth) {
        // New chest frames are 512x512; fit to a small in-world chest size.
        const targetH = 72;
        const scale = targetH / img.naturalHeight;
        const w = img.naturalWidth * scale;
        const h = img.naturalHeight * scale;
        ctx.globalAlpha = 1;
        ctx.drawImage(img, Math.round(c.x - w / 2), Math.round(c.y - h + 6), Math.round(w), Math.round(h));
      }
      ctx.save();
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,.8)';
      ctx.fillStyle = c.ownerId === localPlayerId() ? '#ffe38a' : '#d8d8d8';
      const label = c.ownerName || 'PLAYER';
      ctx.strokeText(label, Math.round(c.x), Math.round(c.groundY + 13));
      ctx.fillText(label, Math.round(c.x), Math.round(c.groundY + 13));
      ctx.restore();
    }

    for (const coin of chestCoins) {
      // light trail
      for (let i = 0; i < coin.trail.length; i++) {
        const t = coin.trail[i];
        const k = i / Math.max(1, coin.trail.length - 1);
        ctx.globalAlpha = Math.max(0, t.a * 0.25 * k);
        ctx.fillStyle = '#ffe88a';
        const s = 2 + k * 2;
        ctx.fillRect(Math.round(t.x - s / 2), Math.round(t.y - s / 2), Math.round(s), Math.round(s));
      }
      ctx.globalAlpha = 1;
      // slight spin squash for pixel feel
      const squash = 0.85 + Math.abs(Math.sin(coin.age * 10 + coin.x * 0.1)) * 0.3;
      const w = 16 * squash;
      const h = 16 / squash;
      const coinImg = (COIN_IMG && COIN_IMG.complete && COIN_IMG.naturalWidth) ? COIN_IMG : null;
      if (coinImg) ctx.drawImage(coinImg, Math.round(coin.x - w / 2), Math.round(coin.y - h / 2), Math.round(w), Math.round(h));
      else { ctx.fillStyle = '#ffd86a'; ctx.fillRect(Math.round(coin.x - w/2), Math.round(coin.y - h/2), Math.round(w), Math.round(h)); }
      ctx.globalAlpha = 1;
    }
  }

  function setState(s) {
    if (p.state === s) return;
    if (p.state === 'attack' && s !== 'attack') {
      p.attackCd = active === 'mage' ? MAGE_ATTACK_CD : ATTACK_CD;
      p.hitDamage = 1; p.chargeRatio = 0; p.chargeT = 0;
    }
    p.state = s; p.t = 0;
    if (s === 'attack') {
      p.attackUsesAim = Number.isFinite(p.aimAngle);
      p.attackAngle = p.attackUsesAim ? p.aimAngle : (p.facing < 0 ? Math.PI : 0);
      p.t = active === 'mage' ? 0 : ATTACK_START_FRAME / M.anims.attack.fps;
      p.pendingRelease = false; mousePending = false;
      p.attackHits = new Set();
      if (active === 'mage') p.mageShotFired = false;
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
      if (s === 'attack' && active !== 'mage') window.GAME_AUDIO.play('slash');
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
    if (window.GAME_AUDIO) window.GAME_AUDIO.play('arrow');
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
  function fireMageOrb() {
    p.mageShotFired = true;
    if (window.GAME_AUDIO) window.GAME_AUDIO.play('magic');
    const crystalX = -M.anchor.x + MAGE_STAFF_X +
      MAGE_STAFF_SIZE * MAGE_STAFF_CRYSTAL_X / 64;
    const crystalY = -M.anchor.y + MAGE_STAFF_Y +
      MAGE_STAFF_SIZE * MAGE_STAFF_CRYSTAL_Y / 64;
    const bx = p.x + p.facing * crystalX * SCALE;
    const by = p.y + crystalY * SCALE;
    // Aim precisely toward mouse world point (fallback to current aim).
    let aim = Number.isFinite(p.aimAngle) ? p.aimAngle : (p.facing < 0 ? Math.PI : 0);
    if (mouseX !== null && mouseY !== null) {
      const wx = mouseX / zoom + cam.x;
      const wy = mouseY / zoom + cam.y;
      const dx = wx - bx;
      const dy = wy - by;
      if (Math.hypot(dx, dy) > 0.001) aim = Math.atan2(dy, dx);
    }
    p.aimAngle = aim;
    const ux = Math.cos(aim), uy = Math.sin(aim);
    arrows.push({
      id: ++arrowSequence,
      kind: 'mage',
      x: bx, y: by, dx: ux, dy: uy, angle: aim,
      speed: MAGE_PROJECTILE_SPEED, range: MAGE_PROJECTILE_RANGE,
      travelled: 0, age: 0, launchHold: MAGE_PROJECTILE_LAUNCH_HOLD,
      damage: MAGE_BASE_DAMAGE, pierceChance: 0, pierced: 0,
      dead: false, hit: new Set(),
    });
    spark(bx, by, '#8cecff', 6);
  }

  /* ---------------- enemies ---------------- */
  // Kích thước đã nhân 3 để cùng world scale với sprite player (vẽ ở SCALE=3).
  const TYPES = {
    slime: { r: 52, h: 92, speed: 72, hp: 2.5, range: 68, body: '#7bd35a', eye: '#f3ffd2', sprite: true },
    bat: { r: 18, h: 32, speed: 138, hp: 1.5, range: 84, body: '#403149', eye: '#ff7691', sprite: true },
    goblin: { r: 34, h: 78, speed: 165, hp: 2, range: 70, body: '#6a8a42', eye: '#ffd36a', sprite: true },
    skeleton: { r: 42, h: 104, speed: 78, hp: 2.2, range: 320, minRange: 170, body: '#d8d2c8', eye: '#ff8a7a', sprite: true },
    skeletonBoss: { r: 74, h: 140, speed: 44, hp: 260, range: 250, body: '#d8d2c8', eye: '#65e8ff', sprite: true },
    golem: { r: 44, h: 92, speed: 34, hp: 18, range: 82, body: '#6d8390', eye: '#a9efff', sprite: true },
  };
  const SLIME_COLORS = ['#7bd35a', '#66cfff', '#ff8ad1', '#ffd35a', '#b17cff', '#ff7a7a'];
  let enemySequence = 0;
  const bossAttackHitByEnemy = new Map();
  const REMOTE_ENEMY_INTERPOLATION_MS = 140;
  function makeEnemy(type, x, y, opts = {}) {
    const def = TYPES[type];
    const scale = opts.scale ?? 1;
    const hpMultiplier = opts.hpMultiplier ?? 1;
    const damageMultiplier = opts.damageMultiplier ?? 1;
    const color = opts.color || (type === 'slime' ? SLIME_COLORS[(Math.random() * SLIME_COLORS.length) | 0] : def.body);
    let baseHp = def.hp;
    if (type === 'slime') baseHp = def.hp * (0.55 + scale * 0.45); // less tanky
    else if (type === 'bat') baseHp = def.hp * (0.8 + scale * 0.15); // paper HP
    else if (type === 'goblin') baseHp = def.hp * (0.9 + scale * 0.18); // low-ish HP
    else if (type === 'skeleton') baseHp = def.hp * (0.95 + scale * 0.12);
    else if (type === 'skeletonBoss') baseHp = def.hp;
    const hp = opts.hp != null
      ? Math.max(1, Math.round(opts.hp))
      : Math.max(1, Math.round(baseHp * hpMultiplier));
    const bodyW = type === 'slime' ? 38 * scale : type === 'goblin' ? 30 * scale : type === 'skeleton' ? 28 * scale : type === 'skeletonBoss' ? 74 * scale : def.r * 2;
    const bodyH = type === 'slime' ? 28 * scale : type === 'goblin' ? 56 * scale : type === 'skeleton' ? 58 * scale : type === 'skeletonBoss' ? 88 * scale : def.h * scale;
    const speedMult = type === 'slime'
      ? (0.9 + (1.2 - scale) * 0.35)
      : type === 'goblin'
        ? (1.0 + Math.random() * 0.12) // fast
        : type === 'skeleton'
          ? (0.96 + Math.random() * 0.08)
          : (0.98 + Math.random() * 0.08);
    const baseDamage = type === 'skeletonBoss' ? 16 : type === 'golem' ? 14 : type === 'bat' ? 5 : type === 'goblin' ? 6 : type === 'skeleton' ? 4 : 8;
    const sizeDamageMultiplier = type === 'slime' ? Math.min(1, scale) : 1;
    const damage = Math.max(1, Math.round((Number.isFinite(opts.damage)
      ? opts.damage : baseDamage * damageMultiplier * sizeDamageMultiplier) * 10) / 10);
    const e = {
      id: opts.id || `${window.MULTIPLAYER && window.MULTIPLAYER.playerId || 'solo'}:${++enemySequence}`,
      type, def, x, y,
      r: bodyW / 2, h: bodyH,
      hp, maxHp: hp,
      speed: def.speed * speedMult,
      range: def.range * scale,
      scale, color,
      damage,
      damageMultiplier,
      facing: x < hero().x ? 1 : -1, state: 'chase', t: rnd(0, 1), cd: rnd(0, .4),
      attackTarget: null, attackHitPlayer: false,
      flash: 0, kx: 0, ky: 0, dead: false, invuln: 0,
      critStacks: 0,
      lastHitDamage: 0,
      bleedT: 0,
      bleedTick: 0,
      bleedDmg: 0,
      burnT: 0,
      burnTick: 0,
      burnDmg: 0,
      burnMarks: [],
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
    if (type === 'skeleton') {
      e.cd = rnd(1.2, 1.8);
      e.minRange = (def.minRange || 170) * scale;
      e.aimDx = 1; e.aimDy = 0;
      e.shotFired = false;
    }
    if (type === 'skeletonBoss') {
      e.cd = 1.5;
      e.bossAttack = null;
      e.bossAttackSequence = 0;
      e.bossSkillIndex = 0;
    }
    return e;
  }
  function spawnSlime(x, y, scale) {
    const e = makeEnemy('slime', x, y, { scale });
    enemies.push(e);
    return e;
  }
  function killEnemy(e, hitX, hitY, color, critical = false, localKiller = true) {
    if (e.dead) return;
    e.dead = true;
    if (window.GAME_AUDIO) window.GAME_AUDIO.play('enemyDeath');
    if (stageClearing) stageKills += 1;
    const cx = hitX ?? e.x, cy = hitY ?? e.y - e.h * 0.4;
    lastKillPos = { x: e.x, y: e.y };
    if (localKiller && playerHealth > 0 && hasItem('blood_fang')) {
      const heal = PLAYER_MAX_HEALTH * (critical ? 0.08 : 0.05);
      playerHealth = Math.min(PLAYER_MAX_HEALTH, playerHealth + heal);
      if (window.GAME_AUDIO) window.GAME_AUDIO.play('heal');
      spark(hero().x, hero().y - PLAYER_H * 0.5, '#d94a64', 5);
    }
    if (localKiller && hasItem('greed_coin') && Math.random() < 0.25) {
      const groundY = clamp(e.y - 8, BOUND.y0, BOUND.y1);
      chestCoins.push({
        x: e.x, y: e.y - e.h * 0.5, vx: rnd(-65, 65), vy: -220, groundY,
        age: 0, life: 30, value: 10, trail: [], magnet: false, collected: false,
        settled: false, magnetT: 0,
      });
    }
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
          scale: childScale, color: e.color, hp: childHp,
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
    ['skeleton', 1100, 640, 1.22],
  ];

  function spawnRandom() {
    for (let tries = 0; tries < 12; tries++) {
      const x = rnd(BOUND.x0 + 40, BOUND.x1 - 40);
      const y = rnd(BOUND.y0 + 40, BOUND.y1 - 40);
      if (Math.hypot(x - hero().x, y - hero().y) > 360) {
        const roll = Math.random();
        if (roll < 0.20) {
          for (let i = 0; i < 4; i++) {
            const e = makeEnemy('bat', clamp(x + rnd(-30, 30), BOUND.x0, BOUND.x1), clamp(y + rnd(-30, 30), BOUND.y0, BOUND.y1), { scale: rnd(0.95, 1.1) });
            enemies.push(e); addSpawnBeam(e);
          }
        } else if (roll < 0.42) {
          for (let i = 0; i < 3; i++) {
            const e = makeEnemy('goblin', clamp(x + rnd(-34, 34), BOUND.x0, BOUND.x1), clamp(y + rnd(-34, 34), BOUND.y0, BOUND.y1), { scale: rnd(0.95, 1.05) });
            enemies.push(e); addSpawnBeam(e);
          }
        } else if (roll < 0.62) {
          const e = makeEnemy('skeleton', x, y, { scale: rnd(1.16, 1.24) });
          enemies.push(e); addSpawnBeam(e);
        } else {
          addSpawnBeam(spawnSlime(x, y, rnd(1.15, 1.75)));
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
      id: playerId, name: multiplayer && multiplayer.playerName || 'PLAYER',
      x: local.x, y: local.y, health: playerHealth, local: true,
    }];
    if (stageClearing && multiplayer && multiplayer.connected) {
      for (const remote of multiplayer.remotePlayers || []) {
        targets.push({
          id: remote.id,
          name: remote.name || 'PLAYER',
          x: remote.x,
          y: remote.y,
          health: Number.isFinite(remote.health) ? remote.health : PLAYER_MAX_HEALTH,
          local: false,
        });
      }
    }
    return targets;
  }

  function getSpectators() {
    return getPlayerTargets().filter(target => !target.local && target.health > 0);
  }
  function cycleSpectator(direction) {
    if (!stageClearing || playerHealth > 0) return;
    const targets = getSpectators();
    if (!targets.length) {
      spectatorTargetId = null;
      return;
    }
    const index = targets.findIndex(target => target.id === spectatorTargetId);
    const next = index < 0
      ? (direction > 0 ? 0 : targets.length - 1)
      : (index + direction + targets.length) % targets.length;
    spectatorTargetId = targets[next].id;
  }
  function getSpectatorButtons() {
    const view = canvasViewport();
    const centerX = (view.offsetX + view.right) / 2;
    return [
      { x: centerX - 88, y: view.bottom - 54, w: 42, h: 38, direction: -1 },
      { x: centerX + 46, y: view.bottom - 54, w: 42, h: 38, direction: 1 },
    ];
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

  function makeBossLightningMarker(x, y, size = 78) {
    return {
      x: clamp(x, BOUND.x0 + size / 2, BOUND.x1 - size / 2),
      y: clamp(y, BOUND.y0 + size / 2, BOUND.y1 - size / 2),
      w: size,
      h: size,
    };
  }

  function startSkeletonBossAttack(enemy, target) {
    const targets = getPlayerTargets().filter(player => player.health > 0);
    if (!targets.length) return false;
    const skills = ['lightningLine', 'lightningRain', 'beam'];
    const kind = skills[enemy.bossSkillIndex % skills.length];
    const markerSize = 78;
    const attack = {
      id: `${enemy.id}:boss:${++enemy.bossAttackSequence}`,
      kind,
      phase: 'warning',
      elapsed: 0,
      phaseElapsed: 0,
      warningDuration: kind === 'beam' ? 1.2 : 1.05,
      strikeDuration: kind === 'beam' ? 0.69 : 0.54,
      recoverDuration: 0.24,
      damage: enemy.damage,
      markers: [],
    };
    enemy.facing = target.x >= enemy.x ? 1 : -1;

    if (kind === 'lightningLine') {
      const count = 7;
      const spacing = 90;
      const span = (count - 1) * spacing;
      const firstX = clamp(
        target.x - span / 2,
        BOUND.x0 + markerSize / 2,
        BOUND.x1 - markerSize / 2 - span,
      );
      for (let i = 0; i < count; i++) {
        attack.markers.push(makeBossLightningMarker(
          firstX + i * spacing, target.y, markerSize));
      }
    } else if (kind === 'lightningRain') {
      for (let i = 0; i < 5; i++) {
        attack.markers.push(makeBossLightningMarker(
          rnd(BOUND.x0 + markerSize / 2, BOUND.x1 - markerSize / 2),
          rnd(BOUND.y0 + markerSize / 2, BOUND.y1 - markerSize / 2),
          markerSize,
        ));
      }
      for (const player of targets) {
        for (const offset of [-54, 0, 54]) {
          attack.markers.push(makeBossLightningMarker(
            player.x + offset,
            player.y + (offset === 0 ? 0 : (offset < 0 ? -34 : 34)),
            markerSize,
          ));
        }
      }
    } else {
      const beamScale = (enemy.scale || 1) * 1.25;
      attack.facing = enemy.facing;
      attack.beamStartOffset = 24 * beamScale;
      attack.beamLength = 132 * beamScale;
    }

    enemy.bossAttack = attack;
    enemy.state = 'attack';
    enemy.t = 0;
    enemy.attackTarget = target.id;
    enemy.attackHitPlayer = false;
    return true;
  }

  function updateSkeletonBoss(enemy, target, dx, dy, dist, dt, slowFactor) {
    if (enemy.bossAttack) {
      const attack = enemy.bossAttack;
      attack.elapsed += dt * slowFactor;
      attack.phaseElapsed += dt * slowFactor;
      enemy.t = attack.elapsed;
      if (attack.phase === 'warning' && attack.phaseElapsed >= attack.warningDuration) {
        attack.phase = 'strike';
        attack.phaseElapsed = 0;
      } else if (attack.phase === 'strike' && attack.phaseElapsed >= attack.strikeDuration) {
        attack.phase = 'recover';
        attack.phaseElapsed = 0;
      } else if (attack.phase === 'recover' && attack.phaseElapsed >= attack.recoverDuration) {
        enemy.bossAttack = null;
        enemy.bossSkillIndex = (enemy.bossSkillIndex + 1) % 3;
        enemy.state = 'idle';
        enemy.t = 0;
        enemy.cd = 0.9 + rnd(0, 0.35);
        enemy.attackTarget = null;
        enemy.attackHitPlayer = false;
      }
      return;
    }

    enemy.cd = Math.max(0, enemy.cd - dt * slowFactor);
    if (enemy.cd <= 0 && startSkeletonBossAttack(enemy, target)) return;
    if (dist > enemy.range) {
      enemy.x += (dx / dist) * enemy.speed * slowFactor * dt;
      enemy.y += (dy / dist) * enemy.speed * slowFactor * dt;
      enemy.state = 'chase';
    } else {
      enemy.state = 'idle';
    }
    enemy.t += dt * slowFactor;
  }

  function stageEnemyCount(wave, players) {
    // No hard cap: scale up gradually each wave.
    return 3 + (wave - 1) * 2 + Math.max(0, players - 1);
  }

  function stageSpawnPlan(wave) {
    // Rotating roster: new threats appear, old ones fade out, then return later.
    const cycle = ((wave - 1) % 5) + 1;
    const plans = {
      1: { pool: ['slime'], weights: { slime: 1 } },
      2: { pool: ['slime', 'bat'], weights: { slime: 0.65, bat: 0.35 } },
      3: { pool: ['bat', 'goblin'], weights: { bat: 0.45, goblin: 0.55 } }, // slime fades out
      4: { pool: ['goblin', 'skeleton', 'golem'], weights: { goblin: 0.45, skeleton: 0.4, golem: 0.15 } }, // bat fades out
      5: { pool: ['skeleton', 'slime', 'bat', 'golem'], weights: { skeleton: 0.35, slime: 0.3, bat: 0.2, golem: 0.15 } }, // goblin fades out
    };
    const plan = plans[cycle];
    // occasional extra pressure on late cycles
    if (wave > 5 && cycle === 5) return { pool: ['skeleton', 'slime', 'goblin', 'golem'], weights: { skeleton: 0.3, slime: 0.3, goblin: 0.25, golem: 0.15 } };
    if (wave > 5 && cycle === 2) return { pool: ['slime', 'bat', 'skeleton'], weights: { slime: 0.45, bat: 0.35, skeleton: 0.2 } };
    return plan;
  }

  function pickStageEnemyType(plan) {
    const total = plan.pool.reduce((sum, type) => sum + (plan.weights[type] || 0), 0) || 1;
    let roll = Math.random() * total;
    for (const type of plan.pool) {
      roll -= (plan.weights[type] || 0);
      if (roll <= 0) return type;
    }
    return plan.pool[plan.pool.length - 1] || 'slime';
  }

  function clearStageRuntimeState(preserveWorldDrops = false) {
    enemies.length = 0;
    bossAttackHitByEnemy.clear();
    damageNumbers.length = 0;
    enemyArrows.length = 0;
    enemyStuckArrows.length = 0;
    arrows.length = 0;
    stuckArrows.length = 0;
    mageImpactFx.length = 0;
    particles.length = 0;
    rings.length = 0;
    slashHits.length = 0;
    ghosts.length = 0;
    deathFx.length = 0;
    critExplosions.length = 0;
    fireAuras.length = 0;
    lightningBolts.length = 0;
    if (!preserveWorldDrops) worldDrops.length = 0;
    chestCoins.length = 0;
    coinDropFx.length = 0;
    spawnBeams.length = 0;
    waveChests = [];
    chestBurstSeen.clear();
    merchantStock = [];
    merchantPosition = null;
    merchantPopupIndex = -1;
    merchantPopupDismissed = false;
    merchantPurchased.clear();
    lastKillPos = null;
    intermissionSkipVotes.clear();
    shake = 0;
    freeze = 0;
  }

  function startStageWave(wave, preserveWorldDrops = false) {
    stageWave = wave;
    const multiplayer = window.MULTIPLAYER;
    const room = multiplayer && multiplayer.room;
    const ownsWorld = !room || room.ownerId === multiplayer.playerId;
    const previousWaveWasMerchant = stagePhase === 'merchant';
    const merchantWave = ownsWorld && wave !== 10 && wave > 1 && !previousWaveWasMerchant &&
      Math.random() < 0.3;
    stagePhase = merchantWave ? 'merchant' : 'active';
    stageTransition = 0;
    stageEnding = false;
    intermissionSkipVotes.clear();
    if (playerHealth <= 0) {
      playerHealth = PLAYER_MAX_HEALTH;
      playerInvulnerability = 1;
      poisonRemaining = poisonTickTimer = poisonDamage = 0;
      const local = hero();
      local.state = 'idle'; local.t = 0; local.vx = local.vy = 0;
      local.chargeT = 0; local.chargeRatio = 0; local.pendingRelease = false; local.attackCd = 0;
    }
    if (!ownsWorld) return;

    clearStageRuntimeState(preserveWorldDrops);
    if (merchantWave) {
      const living = getPlayerTargets().filter(target => target.health > 0);
      const centerX = living.length
        ? living.reduce((sum, target) => sum + target.x, 0) / living.length
        : WORLD_W / 2;
      const centerY = living.length
        ? living.reduce((sum, target) => sum + target.y, 0) / living.length
        : WORLD_H / 2;
      const merchantOffsetX = centerX + 140 <= BOUND.x1 - 100 ? 140 : -140;
      merchantPosition = {
        x: clamp(centerX + merchantOffsetX, BOUND.x0 + 200, BOUND.x1 - 200),
        y: clamp(centerY, BOUND.y0 + 80, BOUND.y1 - 80),
      };
      const pool = Object.keys(ITEM_DEFS);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      merchantStock = pool.slice(0, 3).map(type => ({ type, price: merchantItemPrice(type) }));
      addMerchantSpawnBeams();
      return;
    }

    const players = getPlayerTargets().filter(target => target.health > 0);
    const hpMultiplier = 1 + (wave - 1) * 0.35; // scales up each wave
    const damageMultiplier = Math.min(1.6, 1 + (wave - 1) * 0.07);
    if (wave === 10) {
      let x = WORLD_W / 2, y = WORLD_H / 2;
      for (let tries = 0; tries < 20; tries++) {
        x = rnd(BOUND.x0 + 80, BOUND.x1 - 80);
        y = rnd(BOUND.y0 + 80, BOUND.y1 - 80);
        if (players.every(player => Math.hypot(x - player.x, y - player.y) > 440)) break;
      }
      const boss = makeEnemy('skeletonBoss', x, y, {
        scale: 1.7,
        hp: 260 + Math.max(0, players.length - 1) * 110,
        damage: Math.min(22, 16 + Math.max(0, players.length - 1) * 2),
      });
      enemies.push(boss);
      addSpawnBeam(boss);
      return;
    }
    const count = stageEnemyCount(wave, players.length);
    const plan = stageSpawnPlan(wave);
    let i = 0;
    while (i < count) {
      let x = BOUND.x0 + 40, y = BOUND.y0 + 40;
      for (let tries = 0; tries < 16; tries++) {
        x = rnd(BOUND.x0 + 40, BOUND.x1 - 40);
        y = rnd(BOUND.y0 + 40, BOUND.y1 - 40);
        if (players.every(target => Math.hypot(x - target.x, y - target.y) > 340)) break;
      }
      const type = pickStageEnemyType(plan);

      if (type === 'bat') {
        const pack = Math.min(3 + (Math.random() < 0.45 ? 1 : 0), count - i); // bats swarm in packs
        for (let p = 0; p < pack; p++) {
          const e = makeEnemy('bat', clamp(x + rnd(-34, 34), BOUND.x0, BOUND.x1), clamp(y + rnd(-26, 26), BOUND.y0, BOUND.y1), {
            scale: rnd(0.95, 1.08),
            hpMultiplier,
            damageMultiplier,
          });
          enemies.push(e); addSpawnBeam(e);
        }
        i += pack;
        continue;
      }

      if (type === 'goblin') {
        const pack = Math.min(2 + (Math.random() < 0.5 ? 1 : 0), count - i); // goblin pack
        for (let p = 0; p < pack; p++) {
          const e = makeEnemy('goblin', clamp(x + rnd(-36, 36), BOUND.x0, BOUND.x1), clamp(y + rnd(-24, 24), BOUND.y0, BOUND.y1), {
            scale: rnd(0.96, 1.04),
            hpMultiplier,
            damageMultiplier,
          });
          enemies.push(e); addSpawnBeam(e);
        }
        i += pack;
        continue;
      }

      if (type === 'skeleton') {
        const e = makeEnemy('skeleton', x, y, {
          scale: rnd(1.16, 1.26),
          hpMultiplier,
          damageMultiplier,
        });
        enemies.push(e); addSpawnBeam(e);
        i += 1;
        continue;
      }

      if (type === 'golem') {
        const e = makeEnemy('golem', x, y, {
          scale: rnd(1.15, 1.3),
          hpMultiplier,
          damageMultiplier,
        });
        enemies.push(e); addSpawnBeam(e);
        i += 1;
        continue;
      }

      const e = makeEnemy('slime', x, y, {
        scale: rnd(1.15, 1.75),
        hpMultiplier,
        damageMultiplier,
      });
      enemies.push(e); addSpawnBeam(e);
      i += 1;
    }
  }

  function resetPlayerRuntimeState() {
    playerHealth = PLAYER_MAX_HEALTH;
    playerInvulnerability = 0;
    playerShield = 0; shieldLifetime = 0; shieldCooldown = 12;
    revivalCooldown = 0; revivalHealRemaining = 0; lightningHitCount = 0;
    poisonRemaining = poisonTickTimer = poisonDamage = 0;
    respawnT = 3;
    mouseHeld = false; mousePending = false; pressTarget = null;
    queue.attack = queue.dash = 0;
    moveStick.pointerId = null; moveStick.x = moveStick.y = 0; moveStick.strength = 0;
    aimStick.pointerId = null; aimStick.x = aimStick.y = 0; aimStick.active = false; aimStick.engaged = false; aimStick.strength = 0;
    for (const o of [p, a]) {
      o.state = 'idle'; o.t = 0; o.vx = 0; o.vy = 0; o.kx = 0; o.ky = 0;
      o.attackCd = 0; o.dashCd = 0; o.pendingRelease = false;
      o.chargeT = 0; o.chargeRatio = 0; o.shotRatio = 0; o.zoomRatio = 0; o.shotFired = false;
      o.hitDamage = 1;
    }
    p.x = WORLD_W / 2 - 90; p.y = WORLD_H / 2; p.facing = 1;
    a.x = WORLD_W / 2 + 90; a.y = WORLD_H / 2; a.facing = 1; a.aimAngle = 0;
  }

  function startGameMode(mode) {
    started = true;
    const modeName = String(mode || 'STAGE CLEARING').trim().toUpperCase();
    stageClearing = !['BOSS RUSH', 'GUILD TRIALS', 'ENDLESS TOWER'].includes(modeName);
    stageWave = 0;
    stagePhase = stageClearing ? 'active' : 'inactive';
    stageTransition = 0;
    stageEnding = false;
    stageKills = 0;
    stageWavesCleared = 0;
    stageSummary = null;
    stageEndDelay = 0;
    playerMoney = 0;
    stageMoneyEarned = 0;
    window.STAGE_SUMMARY_ACTIVE = false;
    window.STAGE_SUMMARY_DISMISSED = false;
    inventoryOpen = false;
    settingsOpen = false;
    inventoryScroll = 0;
    invDrag = null;
    invHoverSlot = null;
    invTooltip = null;
    resetInventoryForNewMatch();
    resetPlayerRuntimeState();
    clearStageRuntimeState();
    enemySequence = 0;
    arrowSequence = 0;
    if (stageClearing) {
      startStageWave(1);
    } else {
      for (const [type, x, y, scale] of SPAWNS) {
        const e = makeEnemy(type, x, y, scale ? { scale } : {});
        enemies.push(e);
        addSpawnBeam(e); // spawn only (not split)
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
    const prevWave = stageWave;
    const prevPhase = stagePhase;
    const enteredMerchantWave = state.phase === 'merchant' &&
      (prevPhase !== 'merchant' || prevWave !== state.wave || !merchantPosition);
    stageWave = state.wave;
    stagePhase = state.phase === 'merchant' ? 'merchant'
      : state.phase === 'intermission' ? 'intermission' : 'active';
    stageTransition = Number.isFinite(state.transition)
      ? clamp(state.transition, 0, INTERMISSION_WAIT) : 0;
    if (Array.isArray(state.chests)) {
      waveChests = state.chests.filter(chest =>
        chest && typeof chest.id === 'string' && typeof chest.ownerId === 'string' &&
        Number.isFinite(chest.x) && Number.isFinite(chest.y) &&
        Number.isFinite(chest.groundY) && (!chest.itemType || ITEM_DEFS[chest.itemType]))
        .map(chest => ({
          ...chest,
          ownerName: getPlayerDisplayName(chest.ownerId, chest.ownerName),
          w: 38,
          h: 30,
          vx: Number.isFinite(chest.vx) ? chest.vx : 0,
          vy: Number.isFinite(chest.vy) ? chest.vy : 0,
          openT: Number.isFinite(chest.openT) ? chest.openT : 0,
          burstDone: chest.burstDone === true,
        }));
      for (const chest of waveChests) {
        if (chest.burstDone && chest.ownerId === localPlayerId() &&
            !chestBurstSeen.has(chest.id)) {
          burstChestCoins(chest, false);
          chestBurstSeen.add(chest.id);
        }
      }
    }
    if (stagePhase === 'merchant' && state.merchant &&
        state.merchant.position &&
        Number.isFinite(state.merchant.position.x) &&
        Number.isFinite(state.merchant.position.y) &&
        Array.isArray(state.merchant.stock)) {
      merchantPosition = {
        x: state.merchant.position.x,
        y: state.merchant.position.y,
      };
      merchantStock = state.merchant.stock.filter(entry =>
        entry && ITEM_DEFS[entry.type] && Number.isFinite(entry.price) &&
        entry.price >= 0).slice(0, 3).map(entry => ({
        type: entry.type,
        price: entry.price,
      }));
      if (enteredMerchantWave) addMerchantSpawnBeams();
    } else if (stagePhase !== 'merchant') {
      merchantPosition = null;
      merchantStock = [];
      merchantPopupIndex = -1;
    }
    if (prevWave !== stageWave || (prevPhase === 'intermission' && stagePhase === 'active')) {
      intermissionSkipVotes.clear();
    }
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
      enemy.damage = Math.max(1, Number(enemy.damage) || 1);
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
        damage <= 0 || damage > 9 ||
        (damage > 2 && message.critical !== true && message.kind !== 'item-proc' &&
          message.itemBonus !== true)) return;
    const range = message.kind === 'arrow' || message.kind === 'mage-splash' ? 1000
      : message.kind === 'item-proc' ? 620 : 280;
    if (Math.hypot(remote.x - enemy.x, remote.y - enemy.y) > range) return;
    enemy.hp -= damage;
    applyRemoteItemHitEffects(enemy, damage, message.itemEffects, remote.hero);
    addDamageNumber(enemy.x, enemy.y - enemy.h - 10, damage, '#f2ead8', message.critical === true);
    enemy.flash = .18;
    if (window.GAME_AUDIO) window.GAME_AUDIO.play('hit');
    const knockbackDamage = message.critical === true ? damage / CRITICAL_HIT_MULTIPLIER : damage;
    const projectileHit = message.kind === 'arrow' || message.kind === 'mage-splash';
    enemy.kx += remote.facing * (projectileHit ? 200 : 260) * knockbackDamage;
    enemy.ky -= projectileHit ? 40 : 70;
    spark(enemy.x, enemy.y - enemy.def.h / 2, projectileHit ? '#ffe9a8' : '#bff4ff', 8);
    ring(enemy.x, enemy.y - enemy.def.h / 2);
    if (enemy.hp <= 0) {
      killEnemy(enemy, enemy.x, enemy.y - enemy.def.h / 2, '#ffb46b',
        message.critical === true, message.playerId === multiplayer.playerId);
    }
  }

  function sendEnemyHit(enemy, damage, kind, critical = false, itemEffects = null) {
    const multiplayer = window.MULTIPLAYER;
    const room = multiplayer && multiplayer.room;
    if (room && room.ownerId !== multiplayer.playerId) {
      multiplayer.sendEnemyHit(enemy.id, damage, kind, critical, itemEffects, damage > 2 && !critical);
    }
  }

  function addDamageNumber(x, y, amount, color, critical = false) {
    const isText = typeof amount === 'string';
    const rounded = isText ? 0 : Math.round(amount * 10) / 10;
    damageNumbers.push({
      x, y,
      text: isText ? amount : (Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)),
      color: critical ? '#ffd35a' : color,
      critical,
      life: 0, max: isText ? 0.7 : 0.8, drift: rnd(-10, 10),
    });
  }

  function applyMageSplashDamage(x, y, primaryTarget, damage) {
    const splashDamage = damage * MAGE_SPLASH_DAMAGE_RATIO;
    for (const enemy of enemies) {
      if (!enemy || enemy === primaryTarget || enemy.dead || enemy.invuln > 0) continue;
      const hitX = enemy.x;
      const hitY = enemy.y - enemy.h * 0.45;
      const dx = hitX - x;
      const dy = hitY - y;
      const distance = Math.hypot(dx, dy);
      if (distance > MAGE_SPLASH_RADIUS) continue;

      enemy.hp -= splashDamage;
      enemy.lastHitDamage = splashDamage;
      enemy.lastHitCritical = false;
      enemy.flash = 0.18;
      enemy.kx += (dx / (distance || 1)) * 80;
      enemy.ky += (dy / (distance || 1)) * 40 - 20;
      addDamageNumber(hitX, enemy.y - enemy.h - 10, splashDamage, '#9defff');
      sendEnemyHit(enemy, splashDamage, 'mage-splash');
      if (enemy.hp <= 0) killEnemy(enemy, hitX, hitY, '#bff4ff');
    }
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

  function updateLightningBolts(dt) {
    for (let i = lightningBolts.length - 1; i >= 0; i--) {
      const bolt = lightningBolts[i];
      bolt.life += dt;
      if (bolt.life >= bolt.maxLife) lightningBolts.splice(i, 1);
    }
  }

  function drawDamageNumbers() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const number of damageNumbers) {
      if (!inView(number.x, number.y, 40)) continue;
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
    amount = Math.max(1, amount); // avoid 0-damage hits from bad/old state
    const absorbed = Math.min(playerShield, amount);
    playerShield -= absorbed;
    amount -= absorbed;
    if (absorbed > 0 && window.GAME_AUDIO) window.GAME_AUDIO.play('shield');
    if (amount <= 0) {
      spark(hero().x, hero().y - PLAYER_H * 0.5, '#8fe8ff', 6);
      return;
    }
    if (window.GAME_AUDIO) window.GAME_AUDIO.play('playerHit');
    playerHealth = Math.max(0, playerHealth - amount);
    const local = hero();
    addDamageNumber(local.x, local.y - PLAYER_H - 10, amount, '#ff5d73');
    if (invulnerability > 0) playerInvulnerability = invulnerability;
    shake = Math.max(shake, shakeAmount);
    spark(local.x, local.y - PLAYER_H * 0.5, color, 7);
    if (hasFireReflectCharm() && Math.random() < 0.15) {
      triggerFireReflectNova();
    }
    if (playerHealth <= 0) {
      poisonRemaining = poisonTickTimer = poisonDamage = 0;
      if (!stageEnding && !stageSummary && stageEndDelay <= 0) addLocalPlayerDissolve(local);
      local.state = 'idle'; local.t = 0; local.vx = local.vy = 0;
      local.chargeT = 0; local.chargeRatio = 0; local.pendingRelease = false;
      mouseHeld = false; mousePending = false; pressTarget = null;
      queue.attack = queue.dash = 0;
    }
  }

  function updateSurvivalItems(dt) {
    if (!started) return;
    if (hasItem('ancient_shield')) {
      shieldCooldown = Math.max(0, shieldCooldown - dt);
      shieldLifetime = Math.max(0, shieldLifetime - dt);
      if (shieldLifetime <= 0) playerShield = 0;
      if (shieldCooldown <= 0 && playerShield <= 0) {
        playerShield = PLAYER_MAX_HEALTH * 0.15;
        shieldLifetime = 6;
        shieldCooldown = 12;
        if (window.GAME_AUDIO) window.GAME_AUDIO.play('shield');
        spark(hero().x, hero().y - PLAYER_H * 0.5, '#8fe8ff', 10);
      }
    } else {
      playerShield = 0;
      shieldLifetime = 0;
      shieldCooldown = 12;
    }

    if (hasItem('revival_potion')) {
      revivalCooldown = Math.max(0, revivalCooldown - dt);
      if (playerHealth > 0 && revivalHealRemaining <= 0 && playerHealth < PLAYER_MAX_HEALTH * 0.3 &&
          revivalCooldown <= 0) {
        revivalHealRemaining = 3;
        revivalCooldown = 45;
        if (window.GAME_AUDIO) window.GAME_AUDIO.play('heal');
        spark(hero().x, hero().y - PLAYER_H * 0.5, '#8de8b0', 12);
      }
      if (revivalHealRemaining > 0 && playerHealth > 0) {
        const healingTime = Math.min(dt, revivalHealRemaining);
        playerHealth = Math.min(PLAYER_MAX_HEALTH,
          playerHealth + PLAYER_MAX_HEALTH * 0.25 * (healingTime / 3));
        revivalHealRemaining = Math.max(0, revivalHealRemaining - dt);
      }
    } else {
      revivalCooldown = 0;
      revivalHealRemaining = 0;
    }
  }

  function tryDodgeEnemyAttack() {
    if (!hasItem('wind_charm') || Math.random() >= 0.12) return false;
    const local = hero();
    addDamageNumber(local.x, local.y - PLAYER_H - 10, 'NÉ', '#8fe8ff');
    spark(local.x, local.y - PLAYER_H * 0.5, '#8fe8ff', 8);
    return true;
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

  function applySkeletonBossAttackToLocalPlayer(enemy) {
    const attack = enemy.bossAttack;
    if (!attack || attack.phase !== 'strike') return;
    const hitId = bossAttackHitByEnemy.get(enemy.id);
    if (hitId === attack.id) return;

    const local = hero();
    let hit = false;
    if (attack.kind === 'beam') {
      const facing = attack.facing || enemy.facing || 1;
      const startX = enemy.x + facing * (attack.beamStartOffset || 0);
      const endX = startX + facing * (attack.beamLength || 0);
      const beamY = enemy.y - enemy.h * 0.35;
      const playerY = local.y - PLAYER_H * 0.55;
      hit = local.x + PLAYER_R >= Math.min(startX, endX) &&
        local.x - PLAYER_R <= Math.max(startX, endX) &&
        Math.abs(playerY - beamY) <= 68;
    } else {
      hit = (attack.markers || []).some(marker =>
        Math.abs(local.x - marker.x) <= marker.w / 2 + PLAYER_R &&
        Math.abs(local.y - marker.y) <= marker.h / 2 + PLAYER_R);
    }
    if (!hit) return;

    bossAttackHitByEnemy.set(enemy.id, attack.id);
    if (playerInvulnerability > 0) return;
    if (tryDodgeEnemyAttack()) return;
    damageLocalPlayer(attack.damage || enemy.damage, '#8cecff', 1, 8);
  }

  function applyEnemyAttackToLocalPlayer(enemy) {
    if (!stageClearing || playerHealth <= 0 || enemy.dead) return;
    if (enemy.type === 'skeletonBoss') {
      applySkeletonBossAttackToLocalPlayer(enemy);
      return;
    }
    if (enemy.state !== 'attack' || enemy.attackHitPlayer) return;
    if (enemy.type === 'skeleton') return; // ranged: arrow handles hit
    const activeWindow = enemy.type === 'slime'
      ? enemy.t >= 0.28 && enemy.t <= 0.44
      : enemy.type === 'bat'
        ? enemy.t >= 0.10 && enemy.t <= 0.24
        : enemy.type === 'goblin'
          ? enemy.t >= 0.24 && enemy.t <= 0.48
          : enemy.type === 'golem'
            ? enemy.t >= 0.52 && enemy.t <= 0.72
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
        : enemy.type === 'slime'
          ? enemy.r + PLAYER_R + 14
          : enemy.r + PLAYER_R + 12;
    if (Math.hypot(enemy.x - local.x, enemy.y - closestY) > hitRange) return;

    enemy.attackHitPlayer = true;
    if (playerInvulnerability > 0) return;
    if (tryDodgeEnemyAttack()) return;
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
      money: stageMoneyEarned,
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
    clearStageRuntimeState();
    resetPlayerRuntimeState();
    resetInventoryForNewMatch();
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

  function getIntermissionSkipInfo() {
    const multiplayer = window.MULTIPLAYER;
    const room = multiplayer && multiplayer.room;
    const myId = multiplayer && multiplayer.connected ? multiplayer.playerId : 'local';
    const requiredIds = new Set();
    const votedIds = new Set();
    requiredIds.add(myId);

    if (room) {
      for (const pl of (room.players || [])) {
        if (pl && pl.id) requiredIds.add(pl.id);
      }
      // include currently known remotes too (defensive)
      for (const remote of (multiplayer.remotePlayers || [])) {
        if (remote && remote.id) requiredIds.add(remote.id);
      }
    }

    for (const id of Array.from(intermissionSkipVotes)) {
      if (requiredIds.has(id)) votedIds.add(id);
    }

    return {
      myId,
      required: requiredIds.size,
      voted: votedIds.size,
      allVoted: requiredIds.size > 0 && votedIds.size >= requiredIds.size,
      myVoted: votedIds.has(myId),
    };
  }

  function getSkipWaveButton() {
    const view = canvasViewport();
    const centerX = (view.offsetX + view.right) / 2;
    return {
      ...SKIP_WAVE_BUTTON,
      x: centerX - SKIP_WAVE_BUTTON.w / 2,
      y: Math.max(SKIP_WAVE_BUTTON.y, view.offsetY + 62),
    };
  }
  function getMerchantPedestal(index) {
    if (!merchantPosition) return null;
    return { x: merchantPosition.x + (index - 1) * 150, y: merchantPosition.y + 28 };
  }
  function addMerchantSpawnBeams() {
    if (!merchantPosition) return;
    addSpawnBeamAt(merchantPosition.x, merchantPosition.y, 170, 300);
    for (let i = 0; i < merchantStock.length; i++) {
      const pedestal = getMerchantPedestal(i);
      addSpawnBeamAt(pedestal.x, pedestal.y, 130, 230);
    }
  }
  function getMerchantPopupRect() {
    return { x: VIEW_W / 2 - 160, y: 104, w: 320, h: 150 };
  }
  function getMerchantBuyButton() {
    const popup = getMerchantPopupRect();
    return { x: popup.x + 98, y: popup.y + 116, w: 124, h: 25 };
  }
  function updateMerchantInteraction() {
    if (stagePhase !== 'merchant' || !merchantPosition) {
      merchantPopupIndex = -1;
      return;
    }
    const player = hero();
    let nearest = -1;
    let nearestDistance = 140;
    for (let i = 0; i < merchantStock.length; i++) {
      const pedestal = getMerchantPedestal(i);
      const distance = Math.hypot(player.x - pedestal.x, player.y - pedestal.y);
      if (distance < nearestDistance) {
        nearest = i;
        nearestDistance = distance;
      }
    }
    merchantPopupIndex = nearest;
  }
  function buyMerchantItem() {
    if (stagePhase !== 'merchant' || merchantPopupIndex < 0) return false;
    const stock = merchantStock[merchantPopupIndex];
    if (!stock) return false;
    const purchaseId = `${stageWave}:${merchantPopupIndex}`;
    if (merchantPurchased.has(purchaseId) || playerMoney < stock.price) return false;
    const slot = inventory.bag.findIndex(item => !item);
    if (slot < 0) return false;
    const item = makeItem(stock.type);
    if (!item) return false;
    inventory.bag[slot] = item;
    playerMoney -= stock.price;
    merchantPurchased.add(purchaseId);
    if (window.GAME_AUDIO) window.GAME_AUDIO.play('purchase');
    return true;
  }
  function drawMerchantWorld() {
    if (stagePhase !== 'merchant' || !merchantPosition) return;
    const merchantW = 112, merchantH = 112;
    if (MERCHANT_IMG.complete && MERCHANT_IMG.naturalWidth) {
      ctx.drawImage(MERCHANT_IMG, merchantPosition.x - merchantW / 2,
        merchantPosition.y - merchantH - 4, merchantW, merchantH);
    }
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#ffe39a';
    ctx.fillText('THƯƠNG NHÂN', merchantPosition.x, merchantPosition.y - 122);
    for (let i = 0; i < merchantStock.length; i++) {
      const stock = merchantStock[i];
      const pedestal = getMerchantPedestal(i);
      if (PEDESTAL_IMG.complete && PEDESTAL_IMG.naturalWidth) {
        ctx.drawImage(PEDESTAL_IMG, pedestal.x - 42, pedestal.y - 66, 84, 78);
      }
      const definition = getItemDef(stock.type);
      const icon = definition && definition.frames && definition.frames[0];
      if (icon && icon.complete && icon.naturalWidth) {
        const iconSize = 54;
        const pedestalTop = pedestal.y - 66;
        ctx.drawImage(icon, pedestal.x - iconSize / 2,
          pedestalTop - iconSize + 4, iconSize, iconSize);
      }
      ctx.font = 'bold 11px sans-serif';
      ctx.fillStyle = getItemRarity(stock.type).color;
      ctx.fillText(definition ? definition.name : stock.type, pedestal.x, pedestal.y + 24);
      ctx.fillStyle = '#ffd86a';
      ctx.fillText(`${stock.price} VÀNG`, pedestal.x, pedestal.y + 40);
    }
    ctx.restore();
  }
  function drawMerchantPopup() {
    if (merchantPopupIndex < 0) return;
    const stock = merchantStock[merchantPopupIndex];
    const definition = stock && getItemDef(stock.type);
    if (!stock || !definition) return;
    const popup = getMerchantPopupRect();
    const button = getMerchantBuyButton();
    const purchaseId = `${stageWave}:${merchantPopupIndex}`;
    const purchased = merchantPurchased.has(purchaseId);
    ctx.save();
    ctx.fillStyle = 'rgba(12,17,26,.96)';
    ctx.fillRect(popup.x, popup.y, popup.w, popup.h);
    ctx.strokeStyle = getItemRarity(stock.type).color;
    ctx.lineWidth = 2;
    ctx.strokeRect(popup.x + 1, popup.y + 1, popup.w - 2, popup.h - 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = getItemRarity(stock.type).color;
    ctx.fillText(definition.name, popup.x + popup.w / 2, popup.y + 10);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#e2e6ee';
    const descriptionLines = [];
    let descriptionLine = '';
    for (const word of definition.desc.split(/\s+/)) {
      const candidate = descriptionLine ? `${descriptionLine} ${word}` : word;
      if (descriptionLine && ctx.measureText(candidate).width > popup.w - 24) {
        descriptionLines.push(descriptionLine);
        descriptionLine = word;
      } else {
        descriptionLine = candidate;
      }
    }
    if (descriptionLine) descriptionLines.push(descriptionLine);
    descriptionLines.slice(0, 3).forEach((line, index) => {
      ctx.fillText(line, popup.x + popup.w / 2, popup.y + 32 + index * 14);
    });
    ctx.fillText(`${stock.price} VÀNG`, popup.x + popup.w / 2, popup.y + 80);
    ctx.fillStyle = purchased ? '#353b45' : (playerMoney >= stock.price ? '#6d5929' : '#353b45');
    ctx.fillRect(button.x, button.y, button.w, button.h);
    ctx.strokeStyle = purchased ? '#727985' : '#ffd86a';
    ctx.strokeRect(button.x + .5, button.y + .5, button.w - 1, button.h - 1);
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillStyle = purchased ? '#a3a8b0' : '#fff3c2';
    ctx.fillText(purchased ? 'ĐÃ MUA' : 'MUA', button.x + button.w / 2, button.y + button.h / 2);
    ctx.restore();
  }
  function drawSpectatorOverlay() {
    if (!stageClearing || playerHealth > 0 || stageSummary || stageEnding) return;
    const target = getSpectators().find(entry => entry.id === spectatorTargetId);
    const buttons = getSpectatorButtons();
    const view = canvasViewport();
    const centerX = (view.offsetX + view.right) / 2;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(12,17,26,.86)';
    ctx.fillRect(centerX - 120, view.bottom - 52, 240, 34);
    ctx.font = 'bold 12px sans-serif';
    ctx.fillStyle = '#f2ead8';
    ctx.fillText(target ? `ĐANG THEO DÕI: ${target.name}` : 'KHÔNG CÓ ĐỒNG ĐỘI SỐNG', centerX, view.bottom - 35);
    for (const button of buttons) {
      ctx.fillStyle = 'rgba(34,45,62,.95)';
      ctx.fillRect(button.x, button.y, button.w, button.h);
      ctx.strokeStyle = '#d6b46a';
      ctx.strokeRect(button.x + .5, button.y + .5, button.w - 1, button.h - 1);
      ctx.font = 'bold 20px sans-serif';
      ctx.fillStyle = '#fff3c2';
      ctx.fillText(button.direction < 0 ? '<' : '>', button.x + button.w / 2, button.y + button.h / 2);
    }
    ctx.restore();
  }
  function toggleWaveSkipVote() {
    if (!started || !stageClearing ||
        (stagePhase !== 'intermission' && stagePhase !== 'merchant') ||
        stageSummary || stageEnding || window.MENU_VISIBLE) return;
    const info = getIntermissionSkipInfo();
    const next = !info.myVoted;
    if (next) intermissionSkipVotes.add(info.myId);
    else intermissionSkipVotes.delete(info.myId);
    const mp = window.MULTIPLAYER;
    if (mp && typeof mp.sendStageSkipVote === 'function') {
      try { mp.sendStageSkipVote(next); } catch (err) { console.error('sendStageSkipVote failed', err); }
    }
  }

  function canStartNextWaveNow() {
    if (waveChests.some(chest => !chest.burstDone)) return false;
    if (chestCoins.length > 0) return false;
    return true;
  }

  function beginNextWaveFromIntermission() {
    startStageWave(stageWave + 1, true);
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
    if (stagePhase === 'merchant') {
      if (getIntermissionSkipInfo().allVoted) beginNextWaveFromIntermission();
      return;
    }
    if (stagePhase === 'active' && enemies.every(enemy => enemy.dead)) {
      // spawn chest from last killed enemy
      if (!waveChests.length) spawnWaveChests();
      stageWavesCleared = Math.max(stageWavesCleared, stageWave);
      stagePhase = 'intermission';
      stageTransition = INTERMISSION_WAIT; // wait before next wave
      intermissionSkipVotes.clear();
    } else if (stagePhase === 'intermission') {
      // keep counting down, but don't start next wave before chest finished bursting
      if (waveChests.some(chest => !chest.burstDone)) {
        stageTransition = Math.max(stageTransition, 1.5);
      }

      const skipInfo = getIntermissionSkipInfo();
      const skipAll = skipInfo.allVoted;

      // when timer hits zero or everyone skips, pull remaining coins to player then start next wave
      if ((stageTransition <= 0 || skipAll) && chestCoins.length > 0 &&
          waveChests.some(chest => chest.burstDone)) {
        for (const c of chestCoins) c.magnet = true;
      }

      stageTransition = Math.max(0, stageTransition - dt);

      if ((stageTransition <= 0 || skipAll) && !waveChests.some(chest => !chest.burstDone)) {
        if (chestCoins.length > 0) {
          for (const c of chestCoins) c.magnet = true;
          // wait for coin pickup to complete
          return;
        }
        beginNextWaveFromIntermission();
      }
    }
  }

  window.addEventListener('multiplayer:event', event => {
    const data = event.detail;
    if (data.type === 'world-state') {
      applySharedEnemyWorld(data.enemies || [], data.ownerId, data.stage);
    }
    if (data.type === 'stage-skip-vote') {
      if (data.playerId) {
        if (data.active) intermissionSkipVotes.add(data.playerId);
        else intermissionSkipVotes.delete(data.playerId);
      }
    }
    if (data.type === 'game-start') {
      // host already started locally; guests/others should fully reset runtime
      const room = window.MULTIPLAYER && window.MULTIPLAYER.room;
      if (room && room.ownerId !== window.MULTIPLAYER.playerId) {
        startGameMode((data.room && data.room.mode) || 'STAGE CLEARING');
      }
    }
    if (data.type === 'player-left' && data.id) {
      intermissionSkipVotes.delete(data.id);
    }
    if (data.type === 'item-drop-spawn' && data.drop && data.drop.uid && data.drop.type) {
      if (!worldDrops.some(d => d.uid === data.drop.uid)) {
        const drop = {
          uid: data.drop.uid,
          type: data.drop.type,
          x: Number.isFinite(data.drop.x) ? data.drop.x : 0,
          y: Number.isFinite(data.drop.y) ? data.drop.y : 0,
          vx: Number.isFinite(data.drop.vx) ? data.drop.vx : 0,
          vy: Number.isFinite(data.drop.vy) ? data.drop.vy : 0,
          t: 0,
          bob: Math.random() * Math.PI * 2,
          groundY: Number.isFinite(data.drop.groundY) ? data.drop.groundY : (data.drop.y || 0),
          ownerId: data.drop.ownerId || null,
          pickupDelay: Number.isFinite(data.drop.pickupDelay) ? data.drop.pickupDelay : 1,
        };
        worldDrops.push(drop);
      }
    }
    if (data.type === 'item-drop-pickup' && data.uid) {
      // Remove by uid for everyone so a drop picked by any player disappears everywhere.
      const idx = worldDrops.findIndex(d => d.uid === data.uid);
      if (idx !== -1) worldDrops.splice(idx, 1);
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
    e.freezeT = Math.max(0, (e.freezeT || 0) - dt);
    const slowFactor = (e.freezeT || 0) > 0 ? 0.7 : 1;
    e.kx *= Math.pow(0.02, dt); e.ky *= Math.pow(0.02, dt);
    e.x += e.kx * dt; e.y += e.ky * dt;
    if ((e.bleedT || 0) > 0 && !e.dead) {
      const bleedStep = Math.min(dt, e.bleedT);
      e.bleedT = Math.max(0, e.bleedT - dt);
      e.bleedTick = (e.bleedTick || AXEMAN_BLEED_INTERVAL) - bleedStep;
      while (e.bleedTick <= 0 && bleedStep > 0 && !e.dead) {
        e.bleedTick += AXEMAN_BLEED_INTERVAL;
        const bleedDamage = Math.max(0.2, e.bleedDmg || 0);
        e.hp -= bleedDamage;
        e.flash = Math.max(e.flash, 0.08);
        addDamageNumber(e.x, e.y - e.h - 14, bleedDamage, '#d94a64');
        spark(e.x, e.y - e.h * 0.45, '#d94a64', 3);
        if (e.hp <= 0) {
          killEnemy(e, e.x, e.y - e.h * 0.4, '#d94a64');
          break;
        }
      }
      if (e.bleedT <= 0) {
        e.bleedT = 0;
        e.bleedTick = 0;
        e.bleedDmg = 0;
      }
      if (e.dead) return;
    }
    if ((e.poisonT || 0) > 0 && !e.dead) {
      e.poisonT = Math.max(0, e.poisonT - dt);
      e.poisonTick = (e.poisonTick || 1) - dt;
      while (e.poisonTick <= 0 && !e.dead) {
        e.poisonTick += 1;
        const poisonDamage = (e.poisonDmg || 0) * (e.poisonStacks || 0);
        e.hp -= poisonDamage;
        addDamageNumber(e.x, e.y - e.h - 14, poisonDamage, '#a8e35e');
        spark(e.x, e.y - e.h * 0.45, '#a8e35e', 4);
        if (e.hp <= 0) {
          killEnemy(e, e.x, e.y - e.h * 0.4, '#a8e35e');
          break;
        }
      }
      if (e.poisonT <= 0) {
        e.poisonT = 0;
        e.poisonStacks = 0;
        e.poisonTick = 0;
      }
      if (e.dead) return;
    }
    if ((e.burnT || 0) > 0 && !e.dead) {
      e.burnT = Math.max(0, e.burnT - dt);
      e.burnTick = (e.burnTick || 0) - dt;
      while ((e.burnTick || 0) <= 0 && e.burnT > 0 && !e.dead) {
        e.burnTick += 0.5;
        const bd = Math.max(0.2, e.burnDmg || 0.25);
        e.hp -= bd;
        e.flash = Math.max(e.flash, 0.08);
        addDamageNumber(e.x, e.y - e.h - 14, bd, '#ff8a3a', false);
        if (e.hp <= 0) { killEnemy(e, e.x, e.y - e.h * 0.4, '#ff8a3a'); break; }
      }
      if (Array.isArray(e.burnMarks)) {
        for (const m of e.burnMarks) m.life = Math.max(0, (m.life || 0) - dt);
        e.burnMarks = e.burnMarks.filter(m => (m.life || 0) > 0);
      }
      if (e.burnT <= 0) { e.burnT = 0; e.burnTick = 0; }
      if (e.dead) return;
    } else if (Array.isArray(e.burnMarks) && e.burnMarks.length) {
      for (const m of e.burnMarks) m.life = Math.max(0, (m.life || 0) - dt);
      e.burnMarks = e.burnMarks.filter(m => (m.life || 0) > 0);
    }

    const target = stageClearing
      ? selectEnemyTarget(e)
      : { id: 'local', ...hero(), health: PLAYER_MAX_HEALTH };
    if (!target) return;
    const tcy = target.y - PLAYER_H * 0.45;
    const dx = target.x - e.x, dy = tcy - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    e.facing = dx > 0 ? 1 : -1; // quái cũng chỉ lật trái/phải

    if (e.type === 'skeleton') {
      // keep aim updated toward target
      const adx = target.x - e.x;
      const ady = (target.y - PLAYER_H * 0.45) - (e.y - e.h * 0.52);
      const al = Math.hypot(adx, ady) || 1;
      e.aimDx = adx / al; e.aimDy = ady / al;
      e.facing = adx >= 0 ? 1 : -1;
    }

    if (e.type === 'skeletonBoss') {
      updateSkeletonBoss(e, target, dx, dy, dist, dt, slowFactor);
    } else if (e.state === 'attack') {
      if (e.type === 'slime') {
        // Slime attack: windup -> lunge -> recover
        e.t += dt * slowFactor;
        const windup = 0.28, rush = 0.16, recover = 0.32;
        const total = windup + rush + recover;
        if (e.t < windup) {
          // windup hold
        } else if (e.t < windup + rush) {
          const sp = e.speed * slowFactor * 6.5;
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
        e.t += dt * slowFactor;
        const windup = 0.22;
        const strike = 0.28;
        const recover = 0.12;
        const total = windup + strike + recover;
        // no movement during attack
        if (e.t >= total) {
          e.state = 'idle'; e.t = 0; e.cd = 0.26 + rnd(0, 0.14); // quick follow-up
          e.attackTarget = null; e.attackHitPlayer = false;
        }
      } else if (e.type === 'skeleton') {
        // Skeleton: stand still, aim bow, shoot once, recover. No lunge.
        e.t += dt * slowFactor;
        const windup = 0.55;
        const release = 0.18;
        const recover = 0.30;
        const total = windup + release + recover;
        // aim tracks target while winding up
        const adx = target.x - e.x;
        const ady = (target.y - PLAYER_H * 0.45) - (e.y - e.h * 0.52);
        const al = Math.hypot(adx, ady) || 1;
        e.aimDx = adx / al; e.aimDy = ady / al;
        e.facing = adx >= 0 ? 1 : -1;
        if (!e.shotFired && e.t >= windup) {
          fireEnemyArrow(e, target);
          e.shotFired = true;
        }
        if (e.t >= total) {
          e.state = 'idle'; e.t = 0; e.cd = 2.0 + rnd(0, 0.6);
          e.attackTarget = null; e.attackHitPlayer = false; e.shotFired = false;
        }
      } else if (e.type === 'golem') {
        e.t += dt * slowFactor;
        const sprite = MONSTER_SPRITES.golem;
        const attackDuration = sprite.attackWindup +
          sprite.attackDurations.reduce((sum, duration) => sum + duration, 0) / 1000;
        if (e.t >= attackDuration) {
          e.state = 'idle'; e.t = 0; e.cd = 1.5 + rnd(0, 0.4);
          e.attackTarget = null; e.attackHitPlayer = false;
        }
      } else {
        // Bat: quick swoop
        e.t += dt * slowFactor;
        const lungeDuration = e.type === 'bat' ? 0.16 : 0.14;
        const lungeSpeed = e.type === 'bat' ? 245 : 46;
        if (e.t < lungeDuration) {
          e.x += e.facing * lungeSpeed * slowFactor * dt;
          e.y += (dy / dist) * (e.type === 'bat' ? 120 : 30) * dt;
        }
        if (e.t >= (e.type === 'bat' ? 0.34 : 0.5)) {
          e.state = 'chase'; e.t = 0; e.cd = e.type === 'bat' ? 0.45 + rnd(0, 0.2) : 1.05;
          e.attackTarget = null; e.attackHitPlayer = false;
        }
      }
    } else if (e.type === 'slime') {
      // Slime di chuy?n ki?u nh?y
      e.cd = Math.max(0, e.cd - dt * slowFactor);
      if (e.hop === 'hop') {
        e.hopT += dt * slowFactor;
        const pHop = clamp(e.hopT / e.hopDur, 0, 1);
        const moveK = Math.sin(pHop * Math.PI);
        const sp = e.speed * slowFactor * 2.8 * moveK;
        e.x += e.hopDx * sp * dt;
        e.y += e.hopDy * sp * dt;
        e.t = pHop;
        if (pHop >= 1) {
          e.hop = 'idle';
          e.hopWait = rnd(0.35, 0.9);
          e.t = 0;
        }
      } else {
        e.hopWait -= dt * slowFactor;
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
    } else if (e.type === 'skeleton') {
      e.cd = Math.max(0, e.cd - dt * slowFactor);
      const dir = { x: dx / dist, y: dy / dist };
      const minR = e.minRange || 170;
      const maxR = e.range || 360;
      if (dist > maxR) {
        e.x += dir.x * e.speed * slowFactor * dt;
        e.y += dir.y * e.speed * slowFactor * dt;
        e.state = 'chase'; e.t += dt * slowFactor;
      } else if (dist < minR) {
        // keep distance, back away slowly (no rush into player)
        e.x -= dir.x * e.speed * slowFactor * 0.75 * dt;
        e.y -= dir.y * e.speed * slowFactor * 0.75 * dt;
        e.state = 'chase'; e.t += dt * slowFactor;
      } else {
        // in firing band: stop and shoot
        if (e.cd <= 0) {
          e.state = 'attack'; e.t = 0; e.shotFired = false;
          e.attackTarget = target.id; e.attackHitPlayer = false;
        } else {
          e.state = 'idle'; e.t += dt * slowFactor;
        }
      }
    } else {
      e.cd = Math.max(0, e.cd - dt * slowFactor);
      const dir = (e.type === 'goblin' || e.type === 'bat') ? packAdjust(e, dx, dy, dist) : { x: dx / dist, y: dy / dist };
      const attackRange = e.type === 'goblin' ? e.range : e.range;
      if (dist <= attackRange) {
        if (e.cd <= 0) {
          // Goblin only commits to attack when close enough to connect.
          if (e.type === 'goblin' && dist > e.r + PLAYER_R + 14) {
            e.x += dir.x * e.speed * slowFactor * dt;
            e.y += dir.y * e.speed * slowFactor * dt;
            e.state = 'chase'; e.t += dt * slowFactor;
          } else {
            e.state = 'attack'; e.t = 0;
            e.attackTarget = target.id; e.attackHitPlayer = false;
            e.atkDx = dir.x; e.atkDy = dir.y;
            e.facing = dx > 0 ? 1 : -1;
          }
        } else {
          e.t += dt * slowFactor;
          // bats hover/pace in packs; goblins stand idle while waiting cooldown
          if (e.type === 'bat') {
            // keep flocking toward the pack/target while orbiting
            e.x += dir.x * e.speed * slowFactor * 0.35 * dt;
            e.y += dir.y * e.speed * slowFactor * 0.35 * dt;
            e.x += (-dir.y) * e.speed * slowFactor * 0.22 * Math.sin(e.t * 6 + (e.flutter || 0)) * dt;
            e.y += (dir.x) * e.speed * slowFactor * 0.22 * Math.cos(e.t * 6 + (e.flutter || 0)) * dt;
            e.state = 'chase';
          } else if (e.type === 'goblin') {
            if (dist > e.r + PLAYER_R + 12) {
              // inch closer so the hit can actually connect, but no lunge-attack
              e.x += dir.x * e.speed * slowFactor * 0.45 * dt;
              e.y += dir.y * e.speed * slowFactor * 0.45 * dt;
              e.state = 'chase';
            } else {
              e.state = 'idle'; // ??ng y?n ch? h?i ??n -> d?ng idle, kh?ng d?ng walk
            }
          }
        }
      } else {
        const sp = e.speed * slowFactor * ((e.type === 'goblin' || e.type === 'bat') ? 1.0 : 1);
        e.x += dir.x * sp * dt;
        e.y += dir.y * sp * dt;
        e.state = 'chase'; e.t += dt * slowFactor;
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

  function getAxeAttackMask(frameIndex) {
    if (AXE_ATTACK_MASKS[frameIndex]) return AXE_ATTACK_MASKS[frameIndex];
    const img = AXE_ATTACK_FRAMES[frameIndex];
    if (!img || !img.complete || !img.naturalWidth || !img.naturalHeight) return null;

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    let data;
    try {
      g.drawImage(img, 0, 0);
      data = g.getImageData(0, 0, canvas.width, canvas.height).data;
    } catch (error) {
      console.error(`Unable to read axe attack frame ${frameIndex} for hit detection.`, error);
      AXE_ATTACK_MASKS[frameIndex] = [];
      return AXE_ATTACK_MASKS[frameIndex];
    }

    const STEP = 2;
    const drawSize = AXE_ATTACK_SIZE * SCALE;
    const bx = -M.anchor.x * SCALE;
    const by = -M.anchor.y * SCALE;
    const attackOffset = (M.crop.w - AXE_ATTACK_SIZE) * SCALE / 2;
    const drawX = bx + attackOffset + AXE_ATTACK_FORWARD_X * SCALE;
    const drawY = by + attackOffset + AXE_ATTACK_OFFSET_Y * SCALE;
    const points = [];
    for (let sy = 0; sy < canvas.height; sy += STEP) {
      for (let sx = 0; sx < canvas.width; sx += STEP) {
        if (data[(sy * canvas.width + sx) * 4 + 3] <= 40) continue;
        const sampleWidth = Math.min(STEP, canvas.width - sx);
        const sampleHeight = Math.min(STEP, canvas.height - sy);
        const scaleX = drawSize / canvas.width;
        const scaleY = drawSize / canvas.height;
        points.push({
          x: drawX + (sx + sampleWidth / 2) * scaleX,
          y: drawY + (sy + sampleHeight / 2) * scaleY,
          r: Math.hypot(sampleWidth * scaleX / 2, sampleHeight * scaleY / 2),
        });
      }
    }
    if (!points.length) {
      console.error(`Axe attack frame ${frameIndex} contains no opaque pixels for hit detection.`);
    }
    AXE_ATTACK_MASKS[frameIndex] = points;
    return points;
  }

  function tryAttackHits() {
    const isAxeman = active === 'axeman';
    if (p.state !== 'attack' || p.t < HIT_FROM ||
        p.t > (isAxeman ? ATTACK_DUR : HIT_TO)) return;
    let mask;
    if (isAxeman) {
      const axeElapsed = clamp(p.t / ATTACK_DUR, 0, 1) * AXE_ATTACK_ANIMATION_DUR;
      if (axeElapsed < AXE_ATTACK_DURATIONS[0] / 1000) return;
      const frame = getTimedAnimationFrame(
        AXE_ATTACK_FRAMES, AXE_ATTACK_DURATIONS, axeElapsed, false);
      mask = getAxeAttackMask(AXE_ATTACK_FRAMES.indexOf(frame));
    } else {
      mask = HIT_MASKS[animFrame()];
    }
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
        const x = isAxeman
          ? Math.round(p.x) + localX
          : p.x + (p.attackUsesAim ? localX * cos - pt.y * sin : p.facing * pt.x);
        const y = isAxeman
          ? Math.round(p.y) + pt.y
          : p.y + (p.attackUsesAim ? localX * sin + pt.y * cos : pt.y);
        const rr = e.r + pt.r, dx = x - ex, dy = y - ey;
        if (dx * dx + dy * dy <= rr * rr) { hit = true; break; }
      }
      if (!hit) continue;

      p.attackHits.add(e);
      const power = p.hitDamage;         // 1x (chém thường) .. 2x (sạc 1.75s)
      const longRange = Math.hypot(ex - p.x, ey - p.y) >= 220;
      const eagleEye = hasItem('eagle_eye') && longRange;
      const baseCritChance = active === 'axeman'
        ? AXEMAN_BASE_CRITICAL_CHANCE : CRITICAL_HIT_CHANCE;
      const critChance = baseCritChance + CHARGE_CRIT_BONUS * clamp(p.chargeRatio || 0, 0, 1) +
        (eagleEye ? 0.15 : 0);
      const critical = Math.random() < critChance;
      const criticalMultiplier = CRITICAL_HIT_MULTIPLIER * (eagleEye ? 1.25 : 1);
      const damage = power * getItemDamageMultiplier(e) * (critical ? criticalMultiplier : 1);
      e.hp -= damage;
      e.lastHitDamage = damage;
      e.lastHitCritical = critical;
      addDamageNumber(ex, e.y - e.h - 10, damage, '#f2ead8', critical);
      if (hasCritGem()) {
        e.critStacks = (e.critStacks || 0) + 1;
        if (e.critStacks >= 3) {
          const boomDmg = damage * 1.1;
          e.critStacks = 0;
          const boomX = ex;
          const boomY = e.y - e.h * 0.45;
          critExplosions.push({ x: boomX, y: boomY, t: 0, life: 0.42, r: 90 });
          shake = Math.max(shake, 5);
          spark(boomX, boomY, '#ffb06a', 14);
          ring(boomX, boomY);
          // AoE explosion damage
          for (const other of enemies) {
            if (!other || other.dead) continue;
            const ox = other.x;
            const oy = other.y - other.h * 0.45;
            if (Math.hypot(ox - boomX, oy - boomY) <= 95) {
              other.hp -= boomDmg;
              other.flash = 0.16;
              addDamageNumber(ox, other.y - other.h - 34, boomDmg, '#ff9a3c', true);
              if (other.hp <= 0) killEnemy(other, ox, oy, '#ffb06b');
            }
          }
        }
      }
      if (hasFireRing() && Math.random() < 0.10) {
        applyBurn(e, damage);
        addDamageNumber(ex, e.y - e.h - 26, 'CHÁY', '#ff8a2a', false);
        spark(ex, e.y - e.h * 0.4, '#ffb067', 10);
        spark(ex, e.y - e.h * 0.4, '#ff6a1f', 8);
      }
      const itemEffects = applyItemHitEffects(e, damage);
      if ((itemEffects.frost || itemEffects.poison) && window.GAME_AUDIO) {
        window.GAME_AUDIO.play('magic');
      }
      if (active === 'axeman' && Math.random() < AXEMAN_BLEED_CHANCE) {
        applyBleed(e, damage);
        itemEffects.bleed = true;
      }
      if (window.GAME_AUDIO) window.GAME_AUDIO.play('hit');
      sendEnemyHit(e, damage, 'sword', critical, itemEffects);
      e.flash = .18;
      e.kx += p.facing * 260 * power; e.ky -= 70;
      const hitStop = .055 + (power - 1) * .03;
      if (!TOUCH_UI) freeze = Math.max(freeze, hitStop);
      shake = Math.max(shake, 4.5 + (power - 1) * 8);      // trúng càng mạnh, rung càng dữ (4.5 -> 12.5)
      spark(ex, ey, '#bff4ff', 10 + Math.round((power - 1) * 10)); ring(ex, ey);
      const side = ex >= p.x ? 1 : -1; // vệt quét về phía quái, chỉ lật trái/phải như asset gốc
      slashImpact(ex, ey, e.r * 2, side, p.attackUsesAim ? p.attackAngle : null);
      if (e.hp <= 0) { killEnemy(e, ex, ey, '#ffb46b', critical); if (!stageEnding && stageEndDelay <= 0 && !stageSummary) shake = Math.max(shake, 6); }
    }
  }

  // Mũi tên bay thẳng theo hướng đang nhìn; tầm bay tỉ lệ thời gian giữ chuột.
  function updateArrows(dt) {
    for (let i = arrows.length - 1; i >= 0; i--) {
      const ar = arrows[i];
      if (ar.kind === 'mage' && ar.launchHold > 0) {
        ar.launchHold = Math.max(0, ar.launchHold - dt);
        continue;
      }
      if (ar.kind === 'mage') ar.age = (ar.age || 0) + dt;
      const step = ar.speed * dt;
      ar.x += ar.dx * step; ar.y += ar.dy * step;
      ar.travelled += step;
      if (ar.travelled >= ar.range) {
        if (ar.kind !== 'mage') {
          // Hết đà mà không trúng quái: cắm xuống đất, mất đầu mũi tên, rồi mờ dần.
          stuckArrows.push({ x: ar.x, y: ar.y, angle: ar.angle, life: STUCK_ARROW_LIFE,
            depth: 0, ground: true, enemy: null, ox: 0, oy: 0 });
        }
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
        const longRange = Math.hypot(ex - hero().x, ey - hero().y) >= 220;
        const eagleEye = hasItem('eagle_eye') && longRange;
        const critChance = CRITICAL_HIT_CHANCE + CHARGE_CRIT_BONUS * clamp(ar.ratio || 0, 0, 1) +
          (eagleEye ? 0.15 : 0);
        const critical = Math.random() < critChance;
        const criticalMultiplier = CRITICAL_HIT_MULTIPLIER * (eagleEye ? 1.25 : 1);
        const baseDamage = ar.kind === 'mage' ? MAGE_BASE_DAMAGE : ar.damage;
        const damage = baseDamage * getItemDamageMultiplier(e) * (critical ? criticalMultiplier : 1);
        e.hp -= damage;
        e.lastHitDamage = damage;
        e.lastHitCritical = critical;
        addDamageNumber(ex, e.y - e.h - 10, damage, '#f2ead8', critical);
        if (hasCritGem()) {
          e.critStacks = (e.critStacks || 0) + 1;
          if (e.critStacks >= 3) {
            const boomDmg = damage * 1.1;
            e.critStacks = 0;
            const boomX = ex;
            const boomY = e.y - e.h * 0.45;
            critExplosions.push({ x: boomX, y: boomY, t: 0, life: 0.42, r: 90 });
            shake = Math.max(shake, 5);
            spark(boomX, boomY, '#ffb06a', 14);
            ring(boomX, boomY);
            for (const other of enemies) {
              if (!other || other.dead) continue;
              const ox = other.x;
              const oy = other.y - other.h * 0.45;
              if (Math.hypot(ox - boomX, oy - boomY) <= 95) {
                other.hp -= boomDmg;
                other.flash = 0.16;
                addDamageNumber(ox, other.y - other.h - 34, boomDmg, '#ff9a3c', true);
                if (other.hp <= 0) killEnemy(other, ox, oy, '#ffb06b');
              }
            }
          }
        }
        if (hasFireRing() && Math.random() < 0.10) {
          applyBurn(e, damage);
          addDamageNumber(ex, e.y - e.h - 26, 'CHÁY', '#ff8a2a', false);
          spark(ex, e.y - e.h * 0.4, '#ffb067', 10);
          spark(ex, e.y - e.h * 0.4, '#ff6a1f', 8);
        }
        const itemEffects = applyItemHitEffects(e, damage);
        if ((itemEffects.frost || itemEffects.poison) && window.GAME_AUDIO) {
          window.GAME_AUDIO.play('magic');
        }
        e.flash = .18;
        if (window.GAME_AUDIO) window.GAME_AUDIO.play('hit');
        sendEnemyHit(e, damage, 'arrow', critical, itemEffects);
        e.kx += ar.dx * 200; e.ky += ar.dy * 200 - 40;
        if (ar.kind === 'mage') {
          applyMageSplashDamage(ar.x, ar.y, e, damage);
          mageImpactFx.push({
            x: ar.x, y: ar.y, age: 0,
            life: MAGE_EXPLOSION_DURATION, maxLife: MAGE_EXPLOSION_DURATION,
          });
        }
        spark(ex, ey, '#ffe9a8', 8); ring(ex, ey);
        if (!stageEnding && stageEndDelay <= 0 && !stageSummary) shake = Math.max(shake, 3);
        const willPierce = (ar.pierceChance || 0) > 0 && Math.random() < ar.pierceChance && (ar.pierced || 0) < 1;
        if (ar.kind === 'mage') {
          // Energy orbs burst on impact and do not stick to enemies.
        } else if (!willPierce) {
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
        if (killed) killEnemy(e, ex, ey, '#ffb46b', critical);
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
  function updateMageImpactFx(dt) {
    for (let i = mageImpactFx.length - 1; i >= 0; i--) {
      mageImpactFx[i].age += dt;
      mageImpactFx[i].life -= dt;
      if (mageImpactFx[i].life <= 0) mageImpactFx.splice(i, 1);
    }
  }

  /* ---------------- update ---------------- */
  // State machine chung: giữ hành vi kiếm/cung, thêm pháp sư bắn không tích lực.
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
        ghosts.push({
          x: o.x, y: o.y, facing: o.facing, archer,
          mage: active === 'mage', life: GHOST_LIFE,
        });
        if (ghosts.length > GHOST_MAX) ghosts.shift();
      }
      if (o.t >= DASH_TIME) setStateFor(o, 'idle');
    } else if (o.state === 'attack') {
      o.t += dt * (active === 'mage' && !archer ? MAGE_STAFF_ATTACK_SPEED : 1);
      if (active === 'mage' && !archer) {
        if (!o.mageShotFired && o.t >= MAGE_STAFF_SHOT_AT) {
          o.t = MAGE_STAFF_SHOT_AT;
          o.mageLaunchHold = MAGE_PROJECTILE_LAUNCH_HOLD;
          fireMageOrb();
        } else if (o.mageShotFired) {
          if (o.mageLaunchHold > 0) {
            o.t = MAGE_STAFF_SHOT_AT;
            o.mageLaunchHold = Math.max(0, o.mageLaunchHold - dt);
          } else if (o.t >= MAGE_STAFF_ATTACK_ANIMATION_DUR) {
            setStateFor(o, 'idle');
          }
        }
      } else if (archer) {
        if (!o.shotFired && o.t >= ARROW_FIRE_AT) fireArrow();
      } else tryAttackHits();
      if (!(active === 'mage' && !archer)) {
        const dur = archer ? ARCHER_ATTACK_DUR : ATTACK_DUR;
        // Bắn xong thì chạy ngược animation đưa cung về sau lưng, rồi mới về idle.
        if (o.t >= dur) setStateFor(o, archer ? 'stow' : 'idle');
      }
    } else if (archer && o.state === 'stow') {
      o.t += dt;
      if (o.t >= STOW_DUR) setStateFor(o, 'idle');
      else if ((wantAttack || o.pendingRelease) && o.attackCd <= 0) setStateFor(o, 'attack');
    } else {
      if (ix || iy) {
        const sp = (archer ? ARCHER_SPEED : SPEED) * (hasItem('wind_charm') ? 1.15 : 1);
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
    if (o.state === 'walk' && (ix || iy)) {
      footstepTimer -= dt;
      if (footstepTimer <= 0) {
        if (window.GAME_AUDIO) window.GAME_AUDIO.play('footstep');
        footstepTimer = 0.36;
      }
    } else {
      footstepTimer = 0;
    }
  }

  // Aim: mouse on desktop, aim stick on touch. Touch gets light assist for archer/mage.
  function updateAim() {
    if (active === 'mage') {
      let dx, dy;
      let fromTouch = false;
      if (touchAimActive) {
        dx = touchAimX; dy = touchAimY; fromTouch = true;
      } else {
        if (mouseX === null || mouseY === null) return;
        const wx = mouseX / zoom + cam.x, wy = mouseY / zoom + cam.y;
        dx = wx - p.x; dy = wy - (p.y - 78);
      }
      if (Math.hypot(dx, dy) < 0.001) return;
      let ang = Math.atan2(dy, dx);
      if (fromTouch) ang = getMobileAimAssistAngle(ang, p.x, p.y - 78);
      p.aimAngle = ang;
      const ax = Math.cos(ang);
      if (ax > 0.15) p.facing = 1;
      else if (ax < -0.15) p.facing = -1;
      return;
    }
    if (active !== 'archer') return;
    let dx, dy;
    let fromTouch = false;
    if (touchAimActive) {
      dx = touchAimX; dy = touchAimY; fromTouch = true;
    } else {
      if (mouseX === null || mouseY === null) return;
      const wx = mouseX / zoom + cam.x, wy = mouseY / zoom + cam.y;
      dx = wx - a.x; dy = wy - (a.y + BOW_PIVOT_Y);
      if (Math.hypot(dx, dy) < 8) return;
    }
    let ang = Math.atan2(dy, dx);
    if (fromTouch) ang = getMobileAimAssistAngle(ang, a.x, a.y + BOW_PIVOT_Y);
    a.aim = ang;
    a.aimDx = Math.cos(a.aim); a.aimDy = Math.sin(a.aim);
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
      updateChestAndCoins(dt);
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
    updateLightningBolts(dt);
    playerInvulnerability = Math.max(0, playerInvulnerability - dt);
    updateSurvivalItems(dt);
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
    if ((active === 'swordsman' || active === 'axeman') &&
        (keyX || keyY) && !aimStick.engaged) p.aimAngle = null;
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
      updateEnemyArrows(dt);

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
        // No hard cap; keep spawning gradually (faster when fewer enemies).
        const targetCount = 6 + Math.floor(performance.now() / 30000); // ramps over time
        const interval = enemies.length < targetCount ? 1.2 : 2.2;
        if (respawnT <= 0) { spawnRandom(); respawnT = interval; }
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
    updateMageImpactFx(dt);
    updateChestAndCoins(dt);
    updateCoinDropFx(dt);
    updateSpawnBeams(dt);
    updateCritExplosions(dt);
    updateFireAuras(dt);
    try { updateWorldDrops(dt); } catch (e) { console.error('updateWorldDrops error', e); }
    updateMerchantInteraction();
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

    let cameraTarget = o;
    if (stageClearing && playerHealth <= 0) {
      const living = getSpectators();
      if (!living.some(target => target.id === spectatorTargetId)) {
        spectatorTargetId = living.length ? living[0].id : null;
      }
      const target = living.find(entry => entry.id === spectatorTargetId);
      if (target) cameraTarget = target;
    }
    const tx = clamp(cameraTarget.x - seeW / 2, 0, WORLD_W - seeW);
    const ty = clamp(cameraTarget.y + BODY_CY - seeH / 2, 0, WORLD_H - seeH);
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
    let layersReady = true;
    for (const layer of order) {
      if (layer === 'weapon') continue;
      const source = IMG[dir + '/' + layer];
      if (!source || !source.complete || !source.naturalWidth) {
        layersReady = false;
        continue;
      }
      const sprite = window.SPRITE_APPEARANCE ? window.SPRITE_APPEARANCE.tint(source, layer, palette) : source;
      g.drawImage(sprite, crop.x, crop.y, crop.w, crop.h,
        0, 0, crop.w * SCALE, crop.h * SCALE);
    }
    if (layersReady) BODY_SPRITE[key] = c;
    return c;
  }

  function addCharacterDissolve({ x, y, facing, manifest, frameDir, weaponDir, order,
    palette, bowRotation = 0, mage = false, axeman = false }) {
    const { crop, anchor } = manifest;
    const sprite = makeCanvas(crop.w * SCALE * 2, crop.h * SCALE);
    const g = sprite.getContext('2d');
    const bx = -anchor.x * SCALE, by = -anchor.y * SCALE;
    const body = bodySprite(frameDir, order, manifest, palette);
    const drawWeapon = () => {
      const weapon = IMG[weaponDir + '/weapon'];
      if (mage || axeman || !weapon || !weapon.complete || !weapon.naturalWidth) return;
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
    if (axeman && AXE_IDLE_IMG.complete && AXE_IDLE_IMG.naturalWidth) {
      g.drawImage(AXE_IDLE_IMG,
        bx + AXE_BACK_X * SCALE, by + AXE_BACK_Y * SCALE,
        AXE_SIZE * SCALE, AXE_SIZE * SCALE);
    }
    if (order[0] === 'weapon') drawWeapon();
    g.drawImage(body, bx, by);
    if (order[0] !== 'weapon') drawWeapon();
    if (mage && MAGE_STAFF_IMG.complete && MAGE_STAFF_IMG.naturalWidth) {
      g.drawImage(MAGE_STAFF_IMG, bx + MAGE_STAFF_X * SCALE, by + MAGE_STAFF_Y * SCALE,
        MAGE_STAFF_SIZE * SCALE, MAGE_STAFF_SIZE * SCALE);
    }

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
    const isMage = player === p && active === 'mage';
    const isAxeman = player === p && active === 'axeman';
    const manifest = isArcher ? A : M;
    const frameDir = isArcher ? archerAnimFrame()
      : isMage && player.state === 'attack' ? MAGE_BODY_FRAME : animFrame();
    const weaponDir = isArcher
      ? (a.state === 'attack' || a.state === 'charge' || a.state === 'stow' ? frameDir : A.restWeapon)
      : (p.state === 'attack' || p.state === 'charge' ? frameDir : REST_WEAPON);
    const order = isArcher && archerBowOnTop() ? ARCHER_TOP_ORDER : LAYER_ORDER;
    addCharacterDissolve({
      x: player.x, y: player.y, facing: player.facing, manifest,
      frameDir, weaponDir, order,
      palette: window.SPRITE_APPEARANCE ? window.SPRITE_APPEARANCE.getPalette() : null,
      bowRotation: isArcher ? archerBowRot() : 0,
      mage: isMage,
      axeman: isAxeman,
    });
  }


  function fireEnemyArrow(e, target) {
    if (!target) return;
    const tcy = target.y - PLAYER_H * 0.45;
    const dx = target.x - e.x;
    const dy = tcy - (e.y - e.h * 0.52);
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist, uy = dy / dist;
    e.aimDx = ux; e.aimDy = uy;
    e.facing = dx >= 0 ? 1 : -1;
    const speed = 800;
    const range = 620;
    const damage = e.damage || 6;
    const bx = e.x + e.facing * 10;
    const by = e.y - e.h * 0.52;
    enemyArrows.push({
      x: bx, y: by, dx: ux, dy: uy,
      angle: Math.atan2(uy, ux), speed, range, travelled: 0,
      damage, dead: false, ownerId: e.id,
    });
  }

  function updateEnemyArrows(dt) {
    for (let i = enemyArrows.length - 1; i >= 0; i--) {
      const ar = enemyArrows[i];
      const step = ar.speed * dt;
      ar.x += ar.dx * step; ar.y += ar.dy * step;
      ar.travelled += step;
      if (ar.travelled >= ar.range || ar.x < BOUND.x0 - 40 || ar.x > BOUND.x1 + 40 || ar.y < BOUND.y0 - 40 || ar.y > BOUND.y1 + 40) {
        enemyStuckArrows.push({ x: ar.x, y: ar.y, angle: ar.angle, life: 1.6, maxLife: 1.6, ground: true, tipGone: true });
        enemyArrows.splice(i, 1); continue;
      }
      if (stageClearing && playerHealth > 0) {
        const local = hero();
        const top = local.y - PLAYER_H;
        const bottom = local.y - 4;
        const closestY = clamp(ar.y, top, bottom);
        if (Math.hypot(ar.x - local.x, ar.y - closestY) <= PLAYER_R + 8) {
          if (playerInvulnerability <= 0) {
            if (!tryDodgeEnemyAttack()) damageLocalPlayer(ar.damage, '#d8d2c8', 0.7, 3);
          }
          // Stick to player for a short moment.
          enemyStuckArrows.push({
            x: ar.x, y: ar.y, angle: ar.angle,
            life: 1.5, maxLife: 1.5,
            pinned: true, tipGone: false,
            ox: ar.x - local.x, oy: ar.y - local.y,
          });
          enemyArrows.splice(i, 1);
          continue;
        }
      }
    }
    for (let i = enemyStuckArrows.length - 1; i >= 0; i--) {
      const s = enemyStuckArrows[i];
      s.life -= dt;
      if (s.pinned && stageClearing && playerHealth > 0) {
        const local = hero();
        s.x = local.x + (s.ox || 0);
        s.y = local.y + (s.oy || 0);
      }
      if (s.life <= 0) enemyStuckArrows.splice(i, 1);
    }
  }

  function drawEnemyArrows() {
    const img = MONSTER_IMG[MONSTER_SPRITES.skeleton.arrow];
    if (!img || !img.complete || !img.naturalWidth) return;
    const sc = 1.7;
    const w = img.naturalWidth * sc;
    const h = img.naturalHeight * sc;
    const tipCut = Math.max(4, Math.round(img.naturalWidth * 0.28)); // hide head when embedded in ground
    ctx.save();
    for (const ar of enemyArrows) {
      ctx.save();
      ctx.translate(Math.round(ar.x), Math.round(ar.y));
      ctx.rotate(ar.angle);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
    for (const s of enemyStuckArrows) {
      ctx.globalAlpha = Math.min(1, (s.life || 0) / 0.3);
      ctx.save();
      ctx.translate(Math.round(s.x), Math.round(s.y));
      ctx.rotate(s.angle);
      if (s.tipGone) {
        // Arrow embedded in ground: cut off the head/tip.
        const sw = Math.max(1, img.naturalWidth - tipCut);
        const dw = sw * sc;
        ctx.drawImage(img, 0, 0, sw, img.naturalHeight, -w / 2, -h / 2, dw, h);
      } else {
        // Pinned on player: keep full arrow visible.
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
      }
      ctx.restore();
    }
    ctx.restore();
  }
  // Quái: cache theo type/flash/hướng/trạng thái + frame chân/lean — cùng kích thước, cùng màu.
  function enemySprite(e) {
    const d = e.def, flash = e.flash > 0, fx = e.facing > 0 ? 1 : -1;
    const attacking = e.state === 'attack';
    const step = attacking ? 0 : (e.state === 'chase' ? Math.round(Math.sin(e.t * 11) * 6) : 0);
    const lean = attacking ? Math.round(Math.min(14, e.t * 90)) : 0;
    if (e.type === 'skeletonBoss') {
      const sprite = MONSTER_SPRITES.skeletonBoss;
      const attack = e.bossAttack;
      let sourcePath;
      let animationKey;
      let sourceWidth = sprite.w;
      let sourceHeight = sprite.h;
      if (attack && attack.kind === 'beam') {
        let frame;
        if (attack.phase === 'warning') {
          frame = Math.floor(attack.elapsed / 0.14) % 2;
        } else if (attack.phase === 'strike') {
          frame = 2 + getTimedAnimationFrameIndex(
            attack.phaseElapsed, SKELETON_BOSS_FRAME_DURATIONS.beam.slice(2), false);
        } else {
          frame = 5;
        }
        sourcePath = sprite.animations.beam[frame];
        animationKey = `b${frame}`;
        sourceWidth = 192;
      } else if (attack) {
        const castDurations = SKELETON_BOSS_FRAME_DURATIONS.cast;
        const raisedPoseTime = castDurations
          .slice(0, -1).reduce((sum, duration) => sum + duration, 0) / 1000;
        const frame = attack.phase === 'recover'
          ? sprite.animations.cast.length - 1
          : getTimedAnimationFrameIndex(
            Math.min(attack.elapsed, raisedPoseTime - 0.001),
            castDurations, false);
        sourcePath = sprite.animations.cast[frame];
        animationKey = `c${frame}`;
      } else {
        const frame = getTimedAnimationFrameIndex(e.t, SKELETON_BOSS_FRAME_DURATIONS.idle);
        sourcePath = sprite.animations.idle[frame];
        animationKey = `i${frame}`;
      }

      const source = MONSTER_IMG[sourcePath];
      if (!source || !source.complete || source.naturalWidth <= 0) {
        return enemySprite({ ...e, type: 'skeleton', def: TYPES.skeleton });
      }
      sourceWidth = source.naturalWidth || sourceWidth;
      sourceHeight = source.naturalHeight || sourceHeight;
      const sc = (e.scale || 1) * 1.25;
      const w = Math.round(sourceWidth * sc), h = Math.round(sourceHeight * sc);
      const anchorX = animationKey[0] === 'b' && fx < 0 ? 160 : sprite.anchor.x;
      const key = `skeletonBoss|${flash ? 1 : 0}|${fx}|${animationKey}|${Math.round(sc * 100)}`;
      let cached = ENEMY_SPRITE[key];
      if (cached) return cached;
      const canvas = makeCanvas(w, h);
      const g = canvas.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.save();
      g.translate(fx > 0 ? 0 : w, 0);
      g.scale(fx > 0 ? 1 : -1, 1);
      g.drawImage(source, 0, 0, sourceWidth, sourceHeight, 0, 0, w, h);
      if (flash) {
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = '#fff';
        g.fillRect(0, 0, w, h);
      }
      g.restore();
      cached = {
        img: canvas,
        x0: -Math.round(anchorX * sc),
        y0: -Math.round(sprite.anchor.y * sc),
        lean: 0,
      };
      ENEMY_SPRITE[key] = cached;
      return cached;
    }
    if (e.type === 'golem') {
      const sprite = MONSTER_SPRITES.golem;
      const moving = e.state === 'chase';
      const windup = sprite.attackWindup;
      const attackFrames = sprite.animations.attack;
      const attackDurations = sprite.attackDurations;
      let frame = 0;
      let sourcePath = sprite.animations.idle[0];
      let animationKey = 'i';
      if (attacking && e.t >= windup) {
        let remaining = (e.t - windup) * 1000;
        frame = attackFrames.length - 1;
        for (let i = 0; i < attackDurations.length; i++) {
          if (remaining < attackDurations[i]) {
            frame = i;
            break;
          }
          remaining -= attackDurations[i];
        }
        sourcePath = attackFrames[frame];
        animationKey = `a${frame}`;
      } else if (moving) {
        const frames = sprite.animations.walk;
        frame = Math.floor(e.t * sprite.walkFps) % frames.length;
        sourcePath = frames[frame];
        animationKey = `w${frame}`;
      }

      const sc = (e.scale || 1) * 1.45;
      const w = Math.round(sprite.w * sc), h = Math.round(sprite.h * sc);
      const key = `golem|${flash ? 1 : 0}|${fx}|${animationKey}|${Math.round(sc * 100)}`;
      let cached = ENEMY_SPRITE[key];
      if (cached) return cached;
      const canvas = makeCanvas(w, h);
      const g = canvas.getContext('2d');
      const source = MONSTER_IMG[sourcePath];
      if (source && source.complete && source.naturalWidth > 0) {
        g.save();
        const renderFacing = -fx;
        g.translate(renderFacing > 0 ? 0 : w, 0);
        g.scale(renderFacing > 0 ? 1 : -1, 1);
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
    if (e.type === 'skeleton') {
      const sprite = MONSTER_SPRITES.skeleton;
      const moving = e.state === 'chase';
      const frames = attacking ? sprite.animations.attack : (moving ? sprite.animations.walk : sprite.animations.idle);
      const frame = attacking
        ? Math.min(frames.length - 1, Math.floor(clamp(e.t / 0.9, 0, 0.999) * frames.length))
        : (moving ? Math.floor(e.t * 8) % frames.length : 0);
      const sourcePath = frames[frame];
      const sc = (e.scale || 1) * 1.3; // slightly bigger look
      const w = Math.round(sprite.w * sc), h = Math.round(sprite.h * sc);
      const key = `skeleton|${flash ? 1 : 0}|${fx}|${attacking ? 'a' : (moving ? 'w' : 'i')}${frame}|${Math.round(sc * 100)}`;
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
      cached = { img: canvas, x0: -Math.round(sprite.anchor.x * sc), y0: -Math.round(sprite.anchor.y * sc), lean: 0, sourcePath, frame };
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
    if (!touchControlsAvailable() || settingsOpen || inventoryOpen || stageSummary) return;
    const layout = touchStickLayout();
    const drawStick = (center, stick, label, activeNow, radius = layout.radius) => {
      const { x, y } = center;
      const r = radius;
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
    drawStick(moveStickCenter(), moveStick, 'MOVE', moveStick.pointerId !== null, layout.moveRadius);
    if (active === 'swordsman' || active === 'axeman') {
      const attack = touchAttackLayout();
      const pressed = attackPointerId !== null;
      const charge = hero().state === 'charge' ? clamp(hero().chargeRatio, 0, 1) : 0;
      ctx.save();
      ctx.globalAlpha = pressed ? 0.98 : 0.82;
      ctx.beginPath();
      ctx.arc(attack.x, attack.y, attack.radius, 0, Math.PI * 2);
      ctx.fillStyle = pressed ? '#9a4a28' : '#672f26';
      ctx.fill();
      ctx.strokeStyle = pressed ? '#fff1bd' : '#e8a45a';
      ctx.lineWidth = 3 * attack.unit;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(attack.x, attack.y, attack.radius * 0.78, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,230,182,.42)';
      ctx.lineWidth = 1.5 * attack.unit;
      ctx.stroke();
      if (charge > 0) {
        ctx.beginPath();
        ctx.arc(attack.x, attack.y, attack.radius + 5 * attack.unit,
          -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
        ctx.strokeStyle = '#ffd36a';
        ctx.lineWidth = 4 * attack.unit;
        ctx.stroke();
      }
      ctx.fillStyle = '#fff1bd';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${10 * attack.unit}px "Segoe UI", Tahoma, Arial, sans-serif`;
      ctx.fillText(pressed && charge > 0 ? 'CHARGE' : 'ATTACK', attack.x, attack.y - 5 * attack.unit);
      ctx.font = `700 ${8 * attack.unit}px "Segoe UI", Tahoma, Arial, sans-serif`;
      ctx.fillStyle = '#f3c98d';
      ctx.fillText('HOLD', attack.x, attack.y + 10 * attack.unit);
      ctx.restore();
    } else {
      drawStick(layout.aim, aimStick, 'AIM / ATTACK', aimStick.engaged);
    }

    const dash = touchDashLayout();
    const ready = hero().dashCd <= 0;
    ctx.save();
    ctx.globalAlpha = dashPointerId !== null ? 0.96 : ready ? 0.78 : 0.48;
    ctx.beginPath();
    ctx.arc(dash.x, dash.y, dash.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#101827';
    ctx.fill();
    ctx.strokeStyle = ready ? '#d6b46a' : '#69758a';
    ctx.lineWidth = 3 * dash.unit;
    ctx.stroke();
    ctx.fillStyle = ready ? '#f2ead8' : '#b9ab8f';
    ctx.font = `700 ${11 * dash.unit}px "Segoe UI", Tahoma, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ready ? 'DASH' : Math.ceil(hero().dashCd), dash.x, dash.y);
    ctx.restore();
  }

  function drawSettingsButton() {
    const { x, y, size } = SETTINGS_BUTTON;
    ctx.save();
    ctx.fillStyle = settingsOpen ? 'rgba(214,180,106,.22)' : 'rgba(10,16,27,.94)';
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = settingsOpen ? '#f2ead8' : '#d6b46a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);
    ctx.strokeStyle = 'rgba(116,142,176,.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 5, y + 5, size - 10, size - 10);
    ctx.fillStyle = '#d6b46a';
    [[x+6,y+6],[x+size-8,y+6],[x+6,y+size-8],[x+size-8,y+size-8]].forEach(([cx,cy])=>ctx.fillRect(cx,cy,2,2));

    // cleaner pixel gear
    const cx = x + size / 2;
    const cy = y + size / 2;
    const dot = (dx,dy,w=2,h=2,color='#d6b46a') => { ctx.fillStyle=color; ctx.fillRect(cx+dx, cy+dy, w, h); };
    // outer teeth
    dot(-2,-9,4,3); dot(-2,6,4,3); dot(-9,-2,3,4); dot(6,-2,3,4);
    dot(-7,-7,3,3); dot(4,-7,3,3); dot(-7,4,3,3); dot(4,4,3,3);
    // ring
    ctx.strokeStyle = '#d6b46a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.stroke();
    // inner hole
    ctx.fillStyle = '#101827';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2ead8';
    ctx.fillRect(cx - 1, cy - 1, 2, 2);
    ctx.restore();
  }

  let minimapBase = null;
  function ensureMinimapBase() {
    if (minimapBase) return minimapBase;
    const c = document.createElement('canvas');
    c.width = MINIMAP.w;
    c.height = MINIMAP.h;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#141b28';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#24324a';
    g.fillRect(2, 2, c.width - 4, c.height - 4);
    // subtle terrain tint
    g.fillStyle = 'rgba(95, 140, 110, 0.18)';
    g.fillRect(3, 3, c.width - 6, c.height - 6);
    // border grid hint (cheap, static)
    g.strokeStyle = 'rgba(214,180,106,.12)';
    g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, c.width - 1, c.height - 1);
    minimapBase = c;
    return c;
  }

  function drawMinimap() {
    const { x, y, w, h } = MINIMAP;
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.drawImage(ensureMinimapBase(), x, y);
    // viewport
    const vx = x + cam.x * MINIMAP.scaleX;
    const vy = y + cam.y * MINIMAP.scaleY;
    const vw = seeW * MINIMAP.scaleX;
    const vh = seeH * MINIMAP.scaleY;
    ctx.strokeStyle = 'rgba(242,234,216,.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(vx + 0.5, vy + 0.5, vw, vh);

    // Chests
    for (const chest of waveChests) {
      const cx = x + chest.x * MINIMAP.scaleX;
      const cy = y + chest.groundY * MINIMAP.scaleY;
      ctx.fillStyle = '#ffd86a';
      ctx.fillRect(Math.round(cx) - 2, Math.round(cy) - 2, 4, 4);
    }

    // enemies
    for (const e of enemies) {
      if (e.dead) continue;
      const ex = x + e.x * MINIMAP.scaleX;
      const ey = y + e.y * MINIMAP.scaleY;
      ctx.fillStyle = e.type === 'bat' ? '#c08bff'
        : e.type === 'skeleton' ? '#d7dde8'
        : e.type === 'frog' ? '#7fd86a'
        : e.type === 'goblin' ? '#9ad06a'
        : '#d8a36a';
      ctx.fillRect(Math.round(ex) - 1, Math.round(ey) - 1, 2, 2);
    }

    // remote players
    if (window.MULTIPLAYER && window.MULTIPLAYER.connected) {
      for (const remote of window.MULTIPLAYER.remotePlayers) {
        if (!Number.isFinite(remote.x) || !Number.isFinite(remote.y)) continue;
        const down = Number.isFinite(remote.health) && remote.health <= 0;
        ctx.fillStyle = down ? '#777' : '#7fd0ff';
        ctx.fillRect(Math.round(x + remote.x * MINIMAP.scaleX) - 1, Math.round(y + remote.y * MINIMAP.scaleY) - 1, 3, 3);
      }
    }

    // local player
    const lp = hero();
    const px = x + lp.x * MINIMAP.scaleX;
    const py = y + lp.y * MINIMAP.scaleY;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(px) - 2, Math.round(py) - 2, 4, 4);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(px) - 2.5, Math.round(py) - 2.5, 5, 5);

    // label
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#d6b46a';
    ctx.font = '700 8px "Silkscreen", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('MAP', x + 6, y + 4);
    ctx.restore();
  }

  function drawInventoryButton() {
    const { x, y, w, h } = INVENTORY_BUTTON;
    ctx.save();
    ctx.fillStyle = inventoryOpen ? 'rgba(214,180,106,.28)' : 'rgba(10,16,27,.92)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = inventoryOpen ? '#f2ead8' : '#d6b46a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.strokeStyle = 'rgba(116,142,176,.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
    ctx.fillStyle = '#d6b46a';
    [[x+6,y+6],[x+w-8,y+6],[x+6,y+h-8],[x+w-8,y+h-8]].forEach(([cx,cy])=>ctx.fillRect(cx,cy,2,2));

    // chest/bag icon
    const ix = x + 9;
    const iy = y + 9;
    // handle
    ctx.strokeStyle = '#d6b46a';
    ctx.lineWidth = 2;
    ctx.strokeRect(ix + 5, iy + 2, 8, 5);
    // body
    ctx.fillStyle = '#b9852f';
    ctx.fillRect(ix + 2, iy + 7, 14, 10);
    ctx.fillStyle = '#e2b85a'; // lid
    ctx.fillRect(ix + 2, iy + 7, 14, 3);
    ctx.fillStyle = '#8a5f1e'; // shadow
    ctx.fillRect(ix + 2, iy + 14, 14, 3);
    ctx.fillStyle = '#6e4d21'; // straps
    ctx.fillRect(ix + 4, iy + 7, 2, 10);
    ctx.fillRect(ix + 12, iy + 7, 2, 10);
    ctx.fillStyle = '#f2ead8'; // clasp
    ctx.fillRect(ix + 8, iy + 10, 2, 3);
    ctx.fillStyle = '#d6b46a';
    ctx.fillRect(ix + 7, iy + 9, 4, 1);
    ctx.strokeStyle = '#f2d27a';
    ctx.lineWidth = 1;
    ctx.strokeRect(ix + 2.5, iy + 7.5, 13, 9);

    ctx.restore();
  }

  const CRIT_GEM_FRAMES = [0,1,2,3,4,5].map(i => {
    const img = new Image();
    img.onload = onAssetLoad;
    img.onerror = () => onAssetError(img);
    img.src = `assets/ui/crit_gem/frame_${i}.png`;
    total++;
    return img;
  });
  const CRIT_EXPLOSION_FRAMES = [0,1,2,3,4,5].map(i => {
    const img = new Image();
    img.onload = onAssetLoad;
    img.onerror = () => onAssetError(img);
    img.src = `assets/fx/crit_explosion/frame_${i}.png`;
    total++;
    return img;
  });
  const FIRE_RING_FRAMES = [0,1,2,3,4,5].map(i => {
    const img = new Image();
    img.onload = onAssetLoad;
    img.onerror = () => onAssetError(img);
    img.src = `assets/ui/fire_ring/frame_${i}.png`;
    total++;
    return img;
  });
  const FIRE_REFLECT_CHARM_FRAMES = [0,1,2,3,4,5].map(i => {
    const img = new Image();
    img.onload = onAssetLoad;
    img.onerror = () => onAssetError(img);
    img.src = `assets/ui/fire_reflect_charm/frame_${i}.png`;
    total++;
    return img;
  });
  function loadFrameSequence(path, count) {
    return Array.from({ length: count }, (_, i) => {
      const img = new Image();
      img.onload = onAssetLoad;
      img.onerror = () => onAssetError(img);
      img.src = `${path}/frame_${i}.png`;
      total++;
      return img;
    });
  }
  const loadItemFrames = (type, count = 6) => loadFrameSequence(`assets/ui/${type}`, count);
  const FREEZE_FX_FRAMES = loadFrameSequence('assets/fx/freeze', 8);
  const SHIELD_FX_FRAMES = loadFrameSequence('assets/fx/shield', 8);
  const BLOOD_FANG_FRAMES = loadItemFrames('blood_fang');
  const FROST_STONE_FRAMES = loadItemFrames('frost_stone');
  const STORM_SHARD_FRAMES = loadItemFrames('storm_shard');
  const WIND_CHARM_FRAMES = loadItemFrames('wind_charm');
  const ANCIENT_SHIELD_FRAMES = loadItemFrames('ancient_shield');
  const GREED_COIN_FRAMES = loadItemFrames('greed_coin');
  const EAGLE_EYE_FRAMES = loadItemFrames('eagle_eye');
  const REVIVAL_POTION_FRAMES = loadItemFrames('revival_potion');
  const POISON_SEAL_FRAMES = loadItemFrames('poison_seal');
  const EXECUTIONER_SCYTHE_FRAMES = loadItemFrames('executioner_scythe');
  const FIRE_AURA_FRAMES = [0,1,2,3,4,5,6,7].map(i => {
    const img = new Image();
    img.onload = onAssetLoad;
    img.onerror = () => onAssetError(img);
    img.src = `assets/fx/fire_aura/frame_${i}.png`;
    total++;
    return img;
  });
  const BURN_FX_FRAMES = Array.from({length:42}, (_,i) => {
    const img = new Image();
    img.onload = onAssetLoad;
    img.onerror = () => onAssetError(img);
    img.src = `assets/fx/burn/frame_${i}.png`;
    total++;
    return img;
  });

  const RARITY = {
    common:    { key:'common',    name:'Th\u00f4ng th\u01b0\u1eddng', color:'#d6d6d6', glow:'rgba(220,220,220,0.42)' },
    uncommon:  { key:'uncommon',  name:'Kh\u00f4ng ph\u1ed5 bi\u1ebfn', color:'#55e06a', glow:'rgba(85,224,106,0.42)' },
    rare:      { key:'rare',      name:'Hi\u1ebfm', color:'#4fb2ff', glow:'rgba(79,178,255,0.48)' },
    epic:      { key:'epic',      name:'C\u1ef1c hi\u1ebfm', color:'#c06bff', glow:'rgba(192,107,255,0.52)' },
    legendary: { key:'legendary', name:'Huy\u1ec1n tho\u1ea1i', color:'#ffd84a', glow:'rgba(255,216,74,0.56)' },
    mythic:    { key:'mythic',    name:'Th\u1ea7n tho\u1ea1i', color:'#ff4a3d', glow:'rgba(255,74,61,0.58)' },
  };

  const ITEM_DEFS = {
    crit_gem: {
      type: 'crit_gem',
      name: 'Ng\u1ecdc B\u1ea1o K\u00edch',
      rarity: 'epic',
      desc: 'C\u1ea7n trang b\u1ecb m\u1edbi c\u00f3 hi\u1ec7u l\u1ef1c. \u0110\u00f2n \u0111\u00e1nh t\u00edch 1 \u0111i\u1ec3m b\u1ea1o k\u00edch l\u00ean qu\u00e1i. \u0110\u1ee7 3 \u0111i\u1ec3m s\u1ebd n\u1ed5 lan, g\u00e2y s\u00e1t th\u01b0\u01a1ng b\u1eb1ng 110% s\u00e1t th\u01b0\u01a1ng c\u1ee7a \u0111\u00f2n \u0111\u00e1nh v\u1eeba k\u00edch n\u1ed5.',
      frames: CRIT_GEM_FRAMES,
      frameDur: 0.12,
    },
    fire_ring: {
      type: 'fire_ring',
      name: 'Nh\u1eabn H\u1ecfa Nh\u00e3n',
      rarity: 'rare',
      desc: 'C\u1ea7n trang b\u1ecb m\u1edbi c\u00f3 hi\u1ec7u l\u1ef1c. \u0110\u00f2n \u0111\u00e1nh c\u00f3 10% t\u1ec9 l\u1ec7 g\u00e2y ch\u00e1y qu\u00e1i (m\u1ea5t m\u00e1u theo th\u1eddi gian trong 3 gi\u00e2y).',
      frames: FIRE_RING_FRAMES,
      frameDur: 0.12,
    },
    fire_reflect_charm: {
      type: 'fire_reflect_charm',
      name: 'B\u00f9a Ph\u1ea3n H\u1ecfa',
      rarity: 'epic',
      desc: 'C\u1ea7n trang b\u1ecb m\u1edbi c\u00f3 hi\u1ec7u l\u1ef1c. Khi nh\u1eadn s\u00e1t th\u01b0\u01a1ng c\u00f3 15% t\u1ec9 l\u1ec7 ph\u00f3ng m\u1ed9t v\u00f2ng l\u1eeda xung quanh, g\u00e2y s\u00e1t th\u01b0\u01a1ng v\u00e0 \u0111\u1ed1t qu\u00e1i g\u1ea7n \u0111\u00f3.',
      frames: FIRE_REFLECT_CHARM_FRAMES,
      frameDur: 0.12,
    },
    blood_fang: {
      type: 'blood_fang', name: 'Nanh Huy\u1ebft T\u1ebf', rarity: 'epic',
      desc: 'Ti\u00eau di\u1ec7t k\u1ebb \u0111\u1ecbch h\u1ed3i 5% m\u00e1u t\u1ed1i \u0111a; t\u0103ng th\u00eam 3% n\u1ebfu k\u1ebft li\u1ec5u b\u1eb1ng ch\u00ed m\u1ea1ng.',
      frames: BLOOD_FANG_FRAMES, frameDur: 0.13,
    },
    frost_stone: {
      type: 'frost_stone', name: '\u0110\u00e1 B\u0103ng Gi\u00e1', rarity: 'rare',
      desc: '\u0110\u00f2n \u0111\u00e1nh c\u00f3 20% t\u1ec9 l\u1ec7 g\u00e2y T\u00ea C\u00f3ng, gi\u1ea3m 30% t\u1ed1c \u0111\u1ed9 di chuy\u1ec3n v\u00e0 t\u1ed1c \u0111\u1ed9 \u0111\u00e1nh trong 2,5 gi\u00e2y.',
      frames: FROST_STONE_FRAMES, frameDur: 0.13,
    },
    storm_shard: {
      type: 'storm_shard', name: 'M\u1ea3nh L\u00f4i V\u00e2n', rarity: 'epic',
      desc: 'M\u1ed7i 4 \u0111\u00f2n \u0111\u00e1nh tr\u00fang ph\u00f3ng tia s\u00e9t lan sang t\u1ed1i \u0111a 2 k\u1ebb \u0111\u1ecbch g\u1ea7n nh\u1ea5t, g\u00e2y 60% s\u00e1t th\u01b0\u01a1ng.',
      frames: STORM_SHARD_FRAMES, frameDur: 0.13,
    },
    wind_charm: {
      type: 'wind_charm', name: 'V\u0169 Phong Tho\u1ea3ng', rarity: 'legendary',
      desc: 'T\u0103ng 15% t\u1ed1c \u0111\u1ed9 di chuy\u1ec3n v\u00e0 c\u00f3 12% t\u1ec9 l\u1ec7 n\u00e9 ho\u00e0n to\u00e0n \u0111\u00f2n \u0111\u00e1nh th\u01b0\u1eddng c\u1ee7a k\u1ebb \u0111\u1ecbch.',
      frames: WIND_CHARM_FRAMES, frameDur: 0.13,
    },
    ancient_shield: {
      type: 'ancient_shield', name: 'Khi\u00ean B\u00e0n C\u1ed5', rarity: 'epic',
      desc: 'M\u1ed7i 12 gi\u00e2y t\u1ea1o gi\u00e1p \u1ea3o h\u1ea5p th\u1ee5 s\u00e1t th\u01b0\u01a1ng b\u1eb1ng 15% m\u00e1u t\u1ed1i \u0111a trong t\u1ed1i \u0111a 6 gi\u00e2y.',
      frames: ANCIENT_SHIELD_FRAMES, frameDur: 0.13,
    },
    greed_coin: {
      type: 'greed_coin', name: '\u0110\u1ed3ng Xu Tham Lam', rarity: 'epic',
      desc: 'K\u1ebb \u0111\u1ecbch b\u1ecb h\u1ea1 g\u1ee5c c\u00f3 25% t\u1ec9 l\u1ec7 r\u01a1i th\u00eam v\u00e0ng. M\u1ed7i 100 v\u00e0ng t\u0103ng 2% s\u00e1t th\u01b0\u01a1ng, t\u1ed1i \u0111a 20%.',
      frames: GREED_COIN_FRAMES, frameDur: 0.13,
    },
    eagle_eye: {
      type: 'eagle_eye', name: 'M\u1eaft \u01afu', rarity: 'epic',
      desc: 'Khi t\u1ea5n c\u00f4ng m\u1ee5c ti\u00eau \u1edf xa, t\u0103ng 15% t\u1ec9 l\u1ec7 ch\u00ed m\u1ea1ng v\u00e0 25% s\u00e1t th\u01b0\u01a1ng ch\u00ed m\u1ea1ng.',
      frames: EAGLE_EYE_FRAMES, frameDur: 0.13,
    },
    revival_potion: {
      type: 'revival_potion', name: 'B\u00ecnh S\u01b0\u01a1ng H\u1ed3i Sinh', rarity: 'legendary',
      desc: 'Khi m\u00e1u xu\u1ed1ng d\u01b0\u1edbi 30%, h\u1ed3i 25% m\u00e1u t\u1ed1i \u0111a trong 3 gi\u00e2y. H\u1ed3i chi\u00eau 45 gi\u00e2y.',
      frames: REVIVAL_POTION_FRAMES, frameDur: 0.13,
    },
    poison_seal: {
      type: 'poison_seal', name: '\u1ea4n \u0110\u1ed9c T\u1ed1', rarity: 'epic',
      desc: '\u0110\u00f2n \u0111\u00e1nh g\u00e2y Tr\u00fang \u0110\u1ed9c, r\u00fat m\u00e1u trong 3 gi\u00e2y, c\u00f3 th\u1ec3 c\u1ed9ng d\u1ed3n t\u1ed1i \u0111a 5 t\u1ea7ng.',
      frames: POISON_SEAL_FRAMES, frameDur: 0.13,
    },
    executioner_scythe: {
      type: 'executioner_scythe', name: 'L\u01b0\u1ee1i H\u00e1i K\u1ebft Li\u1ec5u', rarity: 'rare',
      desc: 'G\u00e2y th\u00eam 35% s\u00e1t th\u01b0\u01a1ng l\u00ean k\u1ebb \u0111\u1ecbch c\u00f2n d\u01b0\u1edbi 25% m\u00e1u.',
      frames: EXECUTIONER_SCYTHE_FRAMES, frameDur: 0.13,
    },
  };

  function makeItem(type) {
    const def = ITEM_DEFS[type];
    if (!def) return null;
    return { uid: `${type}_${Math.random().toString(36).slice(2, 10)}`, type };
  }

  function getItemDef(itemOrType) {
    const type = typeof itemOrType === 'string' ? itemOrType : itemOrType && itemOrType.type;
    return ITEM_DEFS[type] || null;
  }
  function getItemRarity(itemOrType) {
    const def = getItemDef(itemOrType);
    return (def && RARITY[def.rarity]) || RARITY.common;
  }
  function itemDropWeight(type) {
    const r = (ITEM_DEFS[type] && ITEM_DEFS[type].rarity) || 'common';
    switch (r) {
      case 'common': return 42;
      case 'uncommon': return 28;
      case 'rare': return 14;
      case 'epic': return 8;
      case 'legendary': return 4;
      case 'mythic': return 1.5;
      default: return 10;
    }
  }
  function rollChestLootForWave(wave) {
    // 35% on wave 1, increasing by 5 percentage points per wave up to 75%.
    const chance = Math.min(0.75, 0.35 + Math.max(0, wave - 1) * 0.05);
    if (Math.random() >= chance) return null;
    return rollChestItemType();
  }
  function rollChestItemType() {
    const pool = Object.keys(ITEM_DEFS);
    const total = pool.reduce((sum, type) => sum + itemDropWeight(type), 0) || 1;
    let roll = Math.random() * total;
    for (const type of pool) {
      roll -= itemDropWeight(type);
      if (roll <= 0) return type;
    }
    return pool[pool.length - 1] || null;
  }
  function merchantItemPrice(type) {
    const rarity = ITEM_DEFS[type] && ITEM_DEFS[type].rarity;
    return ({
      common: 55,
      uncommon: 90,
      rare: 145,
      epic: 230,
      legendary: 360,
      mythic: 520,
    })[rarity] || 55;
  }

  const inventory = { equip: Array(6).fill(null), bag: Array(32).fill(null) };

  function resetInventoryForNewMatch() {
    for (let i = 0; i < inventory.equip.length; i++) inventory.equip[i] = null;
    for (let i = 0; i < inventory.bag.length; i++) inventory.bag[i] = null;
    invDrag = null;
    invHoverSlot = null;
    invTooltip = null;
  }
  resetInventoryForNewMatch();

  function hasCritGem() {
    // must be equipped to take effect
    return inventory.equip.some(it => it && it.type === 'crit_gem');
  }
  function hasFireRing() {
    return inventory.equip.some(it => it && it.type === 'fire_ring');
  }
  function hasFireReflectCharm() {
    return inventory.equip.some(it => it && it.type === 'fire_reflect_charm');
  }
  function hasItem(type) {
    return inventory.equip.some(it => it && it.type === type);
  }
  function getItemDamageMultiplier(enemy) {
    let multiplier = hasItem('greed_coin')
      ? 1 + Math.min(0.2, Math.floor(playerMoney / 100) * 0.02)
      : 1;
    if (hasItem('executioner_scythe') && enemy.maxHp > 0 &&
        enemy.hp / enemy.maxHp < 0.25) multiplier *= 1.35;
    return multiplier;
  }
  function damageFromItemProc(enemy, damage) {
    if (!enemy || enemy.dead) return;
    enemy.hp -= damage;
    enemy.lastHitDamage = damage;
    enemy.flash = 0.16;
    addDamageNumber(enemy.x, enemy.y - enemy.h - 18, damage, '#8fe8ff');
    spark(enemy.x, enemy.y - enemy.h * 0.45, '#8fe8ff', 8);
    sendEnemyHit(enemy, damage, 'item-proc', false);
    if (enemy.hp <= 0) killEnemy(enemy, enemy.x, enemy.y - enemy.h * 0.45, '#8fe8ff');
  }
  function addLightningBolt(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy) || 1;
    const segments = clamp(Math.ceil(distance / 28), 4, 12);
    const normalX = -dy / distance;
    const normalY = dx / distance;
    const points = [{ x: from.x, y: from.y }];
    for (let i = 1; i < segments; i++) {
      const progress = i / segments;
      const jitter = rnd(-1, 1) * Math.min(18, distance * 0.12) *
        Math.sin(progress * Math.PI);
      points.push({
        x: from.x + dx * progress + normalX * jitter,
        y: from.y + dy * progress + normalY * jitter,
      });
    }
    points.push({ x: to.x, y: to.y });
    lightningBolts.push({ points, life: 0, maxLife: 0.24 });
  }
  function drawLightningBolts() {
    if (!lightningBolts.length) return;
    ctx.save();
    ctx.lineJoin = 'bevel';
    ctx.lineCap = 'square';
    for (const bolt of lightningBolts) {
      const alpha = Math.max(0, 1 - bolt.life / bolt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(bolt.points[0].x, bolt.points[0].y);
      for (let i = 1; i < bolt.points.length; i++) {
        ctx.lineTo(bolt.points[i].x, bolt.points[i].y);
      }
      ctx.shadowColor = '#54cfff';
      ctx.shadowBlur = 12;
      ctx.strokeStyle = '#54cfff';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#e9fcff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }
  function triggerStormChain(enemy, damage) {
    const struck = new Set([enemy]);
    let origin = enemy;
    for (let hop = 0; hop < 2; hop++) {
      let nearest = null, nearestDistance = 220;
      for (const candidate of enemies) {
        if (!candidate || candidate.dead || struck.has(candidate)) continue;
        const distance = Math.hypot(candidate.x - origin.x, candidate.y - origin.y);
        if (distance < nearestDistance) {
          nearest = candidate;
          nearestDistance = distance;
        }
      }
      if (!nearest) break;
      struck.add(nearest);
      addLightningBolt(origin, nearest);
      damageFromItemProc(nearest, damage * 0.6);
      origin = nearest;
    }
  }
  function applyItemHitEffects(enemy, damage) {
    const effects = {};
    if (hasItem('frost_stone') && Math.random() < 0.2) {
      enemy.freezeT = Math.max(enemy.freezeT || 0, 2.5);
      effects.frost = true;
      spark(enemy.x, enemy.y - enemy.h * 0.45, '#9deaff', 7);
    }
    if (hasItem('poison_seal')) {
      enemy.poisonStacks = Math.min(5, (enemy.poisonStacks || 0) + 1);
      enemy.poisonT = 3;
      enemy.poisonDmg = Math.max(enemy.poisonDmg || 0, damage * 0.2);
      enemy.poisonTick = Math.min(enemy.poisonTick || 1, 1);
      effects.poison = true;
    }
    if (!hasItem('storm_shard')) {
      lightningHitCount = 0;
      return effects;
    }
    lightningHitCount += 1;
    if (lightningHitCount >= 4) {
      lightningHitCount = 0;
      triggerStormChain(enemy, damage);
    }
    return effects;
  }
  function applyRemoteItemHitEffects(enemy, damage, effects, attackerHero) {
    if (!effects || typeof effects !== 'object') return;
    if (effects.frost === true) enemy.freezeT = Math.max(enemy.freezeT || 0, 2.5);
    if (effects.poison === true) {
      enemy.poisonStacks = Math.min(5, (enemy.poisonStacks || 0) + 1);
      enemy.poisonT = 3;
      enemy.poisonDmg = Math.max(enemy.poisonDmg || 0, damage * 0.2);
      enemy.poisonTick = Math.min(enemy.poisonTick || 1, 1);
    }
    if (attackerHero === 'axeman' && effects.bleed === true) applyBleed(enemy, damage);
  }
  function applyBleed(enemy, sourceDamage) {
    if (!enemy || enemy.dead) return;
    const wasBleeding = (enemy.bleedT || 0) > 0;
    enemy.bleedT = AXEMAN_BLEED_DURATION;
    enemy.bleedTick = wasBleeding
      ? Math.min(enemy.bleedTick || AXEMAN_BLEED_INTERVAL, AXEMAN_BLEED_INTERVAL)
      : AXEMAN_BLEED_INTERVAL;
    if (!wasBleeding) {
      enemy.bleedDmg = Math.max(0.2, (sourceDamage || 0) * AXEMAN_BLEED_DAMAGE_RATIO);
    }
    enemy.flash = Math.max(enemy.flash || 0, 0.12);
    spark(enemy.x, enemy.y - enemy.h * 0.45, '#d94a64', 5);
  }
  function applyBurn(enemy, sourceDamage) {
    if (!enemy || enemy.dead) return;
    const wasBurning = (enemy.burnT || 0) > 0;
    enemy.burnT = Math.max(enemy.burnT || 0, 3.0);
    enemy.burnTick = wasBurning ? Math.min(enemy.burnTick ?? 0.35, 0.35) : 0; // immediate tick for clear feedback
    enemy.burnDmg = Math.max(enemy.burnDmg || 0, Math.max(0.25, (sourceDamage || 1) * 0.2));
    enemy.flash = Math.max(enemy.flash || 0, 0.12);
    // attach a burn mark (for slime it "sticks" to body; for others it sits on body)
    if (!enemy.burnMarks) enemy.burnMarks = [];
    if (enemy.burnMarks.length < 4) {
      enemy.burnMarks.push({
        u: 0.25 + Math.random() * 0.5,
        v: 0.25 + Math.random() * 0.5,
        ox: (Math.random() - 0.5) * (enemy.r * 0.8),
        oy: -(Math.random() * enemy.h * 0.65 + enemy.h * 0.15),
        life: 3.0,
        maxLife: 3.0,
        phase: Math.random() * Math.PI * 2,
        size: 0.9 + Math.random() * 0.4,
      });
    } else {
      // refresh an existing mark
      const m = enemy.burnMarks[Math.floor(Math.random() * enemy.burnMarks.length)];
      m.life = 3.0; m.maxLife = 3.0;
    }
  }

  function getInventoryRects() {
    const p = INVENTORY_PANEL;
    const leftW = Math.floor(p.w * 0.28);
    const pad = 16;
    const lx = p.x + pad;
    const ly = p.y + 58;
    const lw = leftW - pad - 8;
    const lh = p.h - 74;
    const rx = p.x + leftW + 8;
    const ry = p.y + 58;
    const rw = p.w - leftW - pad - 8;
    const rh = p.h - 74;
    const preview = { x: lx + 18, y: ly + 34, w: lw - 36, h: 118 };
    const stats = { x: lx + 10, y: preview.y + preview.h + 30, w: lw - 20, h: lh - (preview.y + preview.h + 40 - ly) };

    const slotGap = 10;
    const equipSlotW = Math.floor((rw - 28 - slotGap * 5) / 6);
    const equipSlotH = 74;
    const equipY = ry + 36;
    const equip = [];
    for (let i = 0; i < 6; i++) {
      equip.push({ kind: 'equip', index: i, x: rx + 14 + i * (equipSlotW + slotGap), y: equipY, w: equipSlotW, h: equipSlotH });
    }

    const storageY = equipY + equipSlotH + 20;
    const cols = 8;
    const rows = 4;
    const cellGap = 8;
    const gridX = rx + 14;
    const gridY = storageY + 22;
    const gridW = rw - 28;
    const cellW = Math.floor((gridW - cellGap * (cols - 1)) / cols);
    const availH = rh - (gridY - ry) - 14;
    const cellH = Math.max(40, Math.floor((availH - cellGap * (rows - 1)) / rows));
    const bag = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        bag.push({ kind: 'bag', index: i, x: gridX + c * (cellW + cellGap), y: gridY + r * (cellH + cellGap), w: cellW, h: cellH });
      }
    }
    return { p, leftW, pad, lx, ly, lw, lh, rx, ry, rw, rh, preview, stats, equip, bag, storageY };
  }

  function getSlotAtPoint(px, py) {
    const r = getInventoryRects();
    for (const s of r.equip) if (px >= s.x && px <= s.x + s.w && py >= s.y && py <= s.y + s.h) return s;
    for (const s of r.bag) if (px >= s.x && px <= s.x + s.w && py >= s.y && py <= s.y + s.h) return s;
    return null;
  }
  function getItemAtSlot(slot) {
    if (!slot) return null;
    return (slot.kind === 'equip' ? inventory.equip : inventory.bag)[slot.index] || null;
  }
  function setItemAtSlot(slot, item) {
    (slot.kind === 'equip' ? inventory.equip : inventory.bag)[slot.index] = item || null;
  }

  function drawItemIcon(item, x, y, w, h, alpha = 1, inset = 2) {
    const def = ITEM_DEFS[item.type];
    if (!def) return;
    const frames = (def.frames || []).filter(Boolean);
    const img = frames.length ? frames[Math.floor(performance.now() / ((def.frameDur || 0.12) * 1000)) % frames.length] : null;
    const ix = Math.round(x + inset);
    const iy = Math.round(y + inset);
    const iw = Math.max(4, Math.round(w - inset * 2));
    const ih = Math.max(4, Math.round(h - inset * 2));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.rect(ix, iy, iw, ih);
    ctx.clip();
    if (img && img.complete && img.naturalWidth) {
      // fit inside slot with tiny overscan; keeps item visible without overflowing
      const overscan = 1.0;
      const scale = Math.min(iw / img.naturalWidth, ih / img.naturalHeight) * overscan;
      const dw = Math.round(img.naturalWidth * scale);
      const dh = Math.round(img.naturalHeight * scale);
      const dx = Math.round(ix + (iw - dw) / 2);
      const dy = Math.round(iy + (ih - dh) / 2);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, dx, dy, dw, dh);
    } else {
      ctx.fillStyle = '#ff9a3c';
      ctx.fillRect(ix, iy, iw, ih);
    }
    ctx.restore();
  }

  function makeWorldDrop(item, x, y, opts = {}) {
    if (!item || !item.type) return null;
    const gx = Number.isFinite(x) ? x : (hero().x || 100);
    const gy = Number.isFinite(y) ? y : (hero().y || 100);
    return {
      uid: item.uid || `${item.type}_${Math.random().toString(36).slice(2, 10)}`,
      type: item.type,
      x: clamp(gx + (Math.random() - 0.5) * 24, BOUND.x0, BOUND.x1),
      y: gy - 18,
      vx: (opts.vx !== undefined ? opts.vx : (Math.random() - 0.5) * 90),
      vy: (opts.vy !== undefined ? opts.vy : (-260 - Math.random() * 90)),
      t: 0,
      bob: Math.random() * Math.PI * 2,
      groundY: gy,
      ownerId: typeof opts.ownerId === 'string' ? opts.ownerId : null,
      pickupDelay: Number.isFinite(opts.pickupDelay) ? opts.pickupDelay : 1.0,
    };
  }

  function syncWorldDrop(drop) {
    const mp = window.MULTIPLAYER;
    if (mp && mp.connected && typeof mp.sendItemDropSpawn === 'function') {
      try { mp.sendItemDropSpawn(drop); } catch (err) { console.error('sendItemDropSpawn failed', err); }
    }
  }

  function spawnDroppedItem(item, x, y, opts = {}) {
    const drop = makeWorldDrop(item, x, y, opts);
    if (!drop) return null;
    worldDrops.push(drop);
    if (opts.sync !== false) syncWorldDrop(drop);
    return drop;
  }

  function updateWorldDrops(dt) {
    const h = hero();
    for (let i = worldDrops.length - 1; i >= 0; i--) {
      const d = worldDrops[i];
      d.t += dt;
      d.vy += 720 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= Math.pow(0.86, dt * 60);
      const gy = Number.isFinite(d.groundY) ? d.groundY : (h.y || 0);
      if (d.y >= gy) { d.y = gy; d.vy *= -0.25; if (Math.abs(d.vy) < 40) d.vy = 0; d.vx *= Math.pow(0.88, dt * 60); }
      d.x = clamp(d.x, BOUND.x0, BOUND.x1);
      d.y = Math.min(d.y, gy);
      // pickup: wait 1s after drop so player doesn't instantly re-pick.
      // Any player may pick up any drop (host included) — ownership is only cosmetic.
      if (d.t > (Number.isFinite(d.pickupDelay) ? d.pickupDelay : 1.0)) {
        const pickupR = 58;
        const dx = h.x - d.x;
        const dyBody = (h.y - 24) - d.y;
        const dyFeet = h.y - gy;
        if ((dx * dx + dyBody * dyBody) < pickupR * pickupR || Math.hypot(dx, dyFeet) < pickupR) {
          const slot = inventory.bag.findIndex(it => !it);
          if (slot !== -1) {
            inventory.bag[slot] = { uid: d.uid, type: d.type };
            worldDrops.splice(i, 1);
            if (window.GAME_AUDIO) window.GAME_AUDIO.play('ui');
            const mp = window.MULTIPLAYER;
            if (mp && mp.connected && typeof mp.sendItemDropPickup === 'function') {
              try { mp.sendItemDropPickup(d.uid); } catch (err) { console.error('sendItemDropPickup failed', err); }
            }
            continue;
          }
        }
      }
      // expire after long time
      if (d.t > 180) worldDrops.splice(i, 1);
    }
  }

  function updateCritExplosions(dt) {
    for (let i = critExplosions.length - 1; i >= 0; i--) {
      const fx = critExplosions[i];
      fx.t += dt;
      if (fx.t >= fx.life) critExplosions.splice(i, 1);
    }
  }
  function drawCritExplosions() {
    for (const fx of critExplosions) {
      const frames = getReadyFrames(CRIT_EXPLOSION_FRAMES);
      if (!frames.length) continue;
      const idx = Math.min(frames.length - 1, Math.floor((fx.t / fx.life) * frames.length));
      const img = frames[idx];
      const size = 220;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = 1;
      ctx.drawImage(img, Math.round(fx.x - size / 2), Math.round(fx.y - size / 2), size, size);
      ctx.restore();
    }
  }

  function updateFireAuras(dt) {
    for (let i = fireAuras.length - 1; i >= 0; i--) {
      const fx = fireAuras[i];
      fx.t += dt;
      if (fx.t >= fx.life) fireAuras.splice(i, 1);
    }
  }
  function drawFireAuras() {
    for (const fx of fireAuras) {
      const frames = getReadyFrames(FIRE_AURA_FRAMES);
      if (!frames.length) continue;
      const p = clamp(fx.t / Math.max(0.001, fx.life), 0, 1);
      const idx = Math.min(frames.length - 1, Math.floor(p * frames.length));
      const img = frames[idx];
      const size = Math.round((fx.r || 96) * 2.0);
      ctx.save();
      ctx.globalAlpha = 0.9 * (1 - p * 0.25);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, Math.round(fx.x - size / 2), Math.round(fx.y - size / 2), size, size);
      ctx.restore();
    }
  }

  function drawPlayerShieldEffect() {
    if (playerShield <= 0 || (stageClearing && playerHealth <= 0)) return;
    const frames = getReadyFrames(SHIELD_FX_FRAMES);
    if (!frames.length) return;
    const player = hero();
    const manifest = active === 'archer' ? A : M;
    const img = frames[Math.floor(performance.now() / 110) % frames.length];
    const size = Math.max(manifest.crop.w, manifest.crop.h) * SCALE;
    const x = Math.round(player.x - size / 2);
    const centerY = player.y + (manifest.crop.h / 2 - manifest.anchor.y) * SCALE;
    const y = Math.round(centerY - size / 2);
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, x, y, size, size);
    ctx.restore();
  }

  function triggerFireReflectNova() {
    const local = hero();
    const x = local.x;
    const y = local.y - PLAYER_H * 0.45;
    const r = 96;
    fireReflectSeq++;
    fireAuras.push({ x, y, t: 0, life: 0.42, r });
    spark(x, y, '#ffb067', 14);
    spark(x, y, '#ff6a2a', 10);
    ring(x, y);

    const room = window.MULTIPLAYER && window.MULTIPLAYER.room;
    const ownsWorld = !room || room.ownerId === window.MULTIPLAYER.playerId;

    for (const e of enemies) {
      if (!e || e.dead) continue;
      const ex = e.x;
      const ey = e.y - e.h * 0.45;
      if (Math.hypot(ex - x, ey - y) <= r + (e.r || 0) * 0.35) {
        const dmg = 1.0;
        if (ownsWorld) {
          e.hp -= dmg;
          e.flash = Math.max(e.flash || 0, 0.12);
          applyBurn(e, dmg);
          addDamageNumber(ex, e.y - e.h - 20, dmg, '#ff9a3c', false);
          if (e.hp <= 0) killEnemy(e, ex, ey, '#ff8a3a');
        } else {
          // guest: ask host to apply damage
          sendEnemyHit(e, dmg, 'burn', false);
          addDamageNumber(ex, e.y - e.h - 20, dmg, '#ff9a3c', false);
          spark(ex, ey, '#ff9a3c', 4);
        }
      }
    }
  }

  function drawPixelEllipseFilled(cx, cy, rx, ry) {
    const rrx = Math.max(1, Math.round(rx));
    const rry = Math.max(1, Math.round(ry));
    for (let yy = -rry; yy <= rry; yy++) {
      const ny = yy / rry;
      const span = Math.round(Math.sqrt(Math.max(0, 1 - ny * ny)) * rrx);
      if (span > 0) ctx.fillRect(cx - span, cy + yy, span * 2 + 1, 1);
    }
  }
  function drawPixelRing(cx, cy, rx, ry, thickness) {
    const rrx = Math.max(2, Math.round(rx));
    const rry = Math.max(2, Math.round(ry));
    const t = Math.max(1, Math.round(thickness || 2));
    const steps = Math.max(IS_MOBILE_DEVICE ? 16 : 28,
      Math.round((rrx + rry) * (IS_MOBILE_DEVICE ? 2.2 : 4)));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const px = Math.round(cx + Math.cos(a) * rrx);
      const py = Math.round(cy + Math.sin(a) * rry);
      ctx.fillRect(px - Math.floor(t / 2), py - Math.floor(t / 2), t, t);
    }
  }

  function drawWorldDrops() {
    for (const d of worldDrops) {
      if (!inView(d.x, d.y)) continue;
      const def = ITEM_DEFS[d.type];
      if (!def) continue;
      const rarity = getItemRarity(d.type);
      const bob = Math.sin(performance.now() * 0.004 + d.bob) * 3;
      const t = performance.now() * 0.003 + (d.bob || 0);
      const pulse = 0.55 + (Math.sin(t) * 0.5 + 0.5) * 0.45;
      const x = Math.round(d.x);
      const y = Math.round(d.y - 34 + bob);
      ctx.save();
      ctx.imageSmoothingEnabled = false;

      // Ground shadow (pixel)
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#000';
      drawPixelEllipseFilled(x, y + 14, 14, 3);

      // Rarity glow: pixel rings expanding outward (circle, slow)
      const ringCount = IS_MOBILE_DEVICE ? 1 : 3;
      for (let i = 0; i < ringCount; i++) {
        const phase = ((t * 0.35 + i * (1 / 3)) % 1 + 1) % 1;
        const rr = 6 + phase * 26;
        ctx.globalAlpha = (1 - phase) * 0.7 * pulse;
        ctx.fillStyle = rarity.color;
        drawPixelRing(x, y + 10, rr, rr, 2);
      }

      // Soft core glow (pixel)
      ctx.globalAlpha = 0.24 * pulse;
      ctx.fillStyle = rarity.color;
      drawPixelEllipseFilled(x, y + 10, 10, 10);

      // Icon (full opacity)
      const frames = getReadyFrames(def.frames);
      if (frames.length) {
        ctx.globalAlpha = 1;
        drawItemIcon({ type: d.type }, Math.round(d.x - 36), Math.round(d.y - 72 + bob), 72, 72, 1, 0);
      } else {
        ctx.globalAlpha = 1;
        ctx.fillStyle = rarity.color;
        ctx.fillRect(Math.round(x - 12), Math.round(y - 18), 24, 24);
        ctx.strokeStyle = '#f2ead8';
        ctx.lineWidth = 2;
        ctx.strokeRect(Math.round(x - 12) + 1, Math.round(y - 18) + 1, 22, 22);
      }
      ctx.restore();
    }
  }

  function drawInventoryPanel() {
    if (!inventoryOpen) return;
    const rects = getInventoryRects();
    const { p, lx, ly, lw, lh, rx, ry, rw, rh, preview, stats: statsRect, equip, bag, storageY } = rects;
    const close = getInventoryCloseRect();
    const isArcher = active === 'archer';
    const stats = isArcher
      ? [
        ['HP', `${Math.max(0, Math.ceil(playerHealth))}/${PLAYER_MAX_HEALTH}`],
        ['S\u00c1T TH\u01af\u01a0NG', '1-2 (l\u1ef1c b\u1eafn)'],
        ['T\u1ed0C \u0110\u1ed8', `${ARCHER_SPEED}`],
        ['T\u1ea6M \u0110\u00c1NH', `${ARROW_MIN_RANGE}-${ARROW_MAX_RANGE}`],
        ['LO\u1ea0I', 'Cung th\u1ee7'],
        ['N\u1ed8I T\u1ea0I', 'Gi\u1eef l\u00e2u c\u00e0ng m\u1ea1nh'],
        ['K\u1ef8 N\u0102NG', 'B\u1eafn t\u00ean / gi\u1eef chu\u1ed9t'],
      ]
      : active === 'mage'
      ? [
        ['HP', `${Math.max(0, Math.ceil(playerHealth))}/${PLAYER_MAX_HEALTH}`],
        ['S\u00c1T TH\u01af\u01a0NG', `${MAGE_BASE_DAMAGE} (ph\u00e9p)`],
        ['T\u1ed0C \u0110\u1ed8', `${SPEED}`],
        ['T\u1ea6M B\u1eaeN', `${MAGE_PROJECTILE_RANGE}`],
        ['LO\u1ea0I', 'Ph\u00e1p s\u01b0'],
        ['N\u1ed8I T\u1ea0I', 'M\u1ed7i \u0111\u00f2n kh\u00f4ng t\u00edch l\u1ef1c'],
        ['K\u1ef8 N\u0102NG', 'B\u1eafn c\u1ea7u n\u0103ng l\u01b0\u1ee3ng'],
      ]
      : [
        ['HP', `${Math.max(0, Math.ceil(playerHealth))}/${PLAYER_MAX_HEALTH}`],
        ['S\u00c1T TH\u01af\u01a0NG', '1-2 (l\u1ef1c ch\u00e9m)'],
        ['T\u1ed0C \u0110\u1ed8', `${SPEED}`],
        ['DASH', `${DASH_SPEED}`],
        ['LO\u1ea0I', 'Ki\u1ebfm s\u0129'],
        ['N\u1ed8I T\u1ea0I', '\u0110\u00e1nh \u0111\u00fang nh\u1ecbp m\u1ea1nh h\u01a1n'],
        ['K\u1ef8 N\u0102NG', 'Ch\u00e9m / gi\u1eef chu\u1ed9t'],
      ];
    const lineH = 20;
    const maxScroll = Math.max(0, stats.length * lineH - Math.max(20, statsRect.h - 10));
    if (!Number.isFinite(inventoryScroll)) inventoryScroll = 0;
    inventoryScroll = clamp(inventoryScroll, 0, maxScroll);

    const hoverSlot = getSlotAtPoint(invPointer.x, invPointer.y);
    invHoverSlot = hoverSlot;

    ctx.save();
    ctx.fillStyle = 'rgba(4,7,12,.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // panel frame
    ctx.fillStyle = '#101827';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = '#d6b46a';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
    ctx.strokeStyle = 'rgba(116,142,176,.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(p.x + 7, p.y + 7, p.w - 14, p.h - 14);
    ctx.fillStyle = '#d6b46a';
    [[p.x + 8, p.y + 8], [p.x + p.w - 12, p.y + 8], [p.x + 8, p.y + p.h - 12], [p.x + p.w - 12, p.y + p.h - 12]]
      .forEach(([cx, cy]) => ctx.fillRect(cx, cy, 4, 4));

    // title
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2ead8';
    ctx.font = '700 18px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText('T\u00daI \u0110\u1ed2', p.x + p.w / 2, p.y + 28);
    ctx.fillStyle = 'rgba(214,180,106,.55)';
    ctx.fillRect(p.x + 20, p.y + 46, p.w - 40, 2);

    // close
    ctx.fillStyle = '#d6b46a';
    ctx.fillRect(close.x, close.y, close.w, close.h);
    ctx.fillStyle = '#101827';
    ctx.font = '700 13px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText('X', close.x + close.w / 2, close.y + close.h / 2 + 0.5);

    // left column
    ctx.fillStyle = 'rgba(20,28,43,.9)';
    ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = 'rgba(214,180,106,.45)';
    ctx.strokeRect(lx + 0.5, ly + 0.5, lw - 1, lh - 1);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#d6b46a';
    ctx.font = '700 12px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText(isArcher ? 'ARCHER' : 'SWORDSMAN', lx + lw / 2, ly + 18);

    // character preview box
    ctx.fillStyle = '#0b111b';
    ctx.fillRect(preview.x, preview.y, preview.w, preview.h);
    ctx.strokeStyle = 'rgba(116,142,176,.55)';
    ctx.strokeRect(preview.x + 0.5, preview.y + 0.5, preview.w - 1, preview.h - 1);

    // draw character preview (smaller)
    ctx.save();
    ctx.beginPath();
    ctx.rect(preview.x + 2, preview.y + 2, preview.w - 4, preview.h - 4);
    ctx.clip();
    const px = preview.x + preview.w / 2;
    const py = preview.y + preview.h - 16;
    const scale = 0.72;
    if (isArcher) {
      const dir = A.anims.idle.frames[0];
      const { crop, anchor } = A;
      const body = bodySprite(dir, LAYER_ORDER, A);
      ctx.translate(Math.round(px), Math.round(py));
      ctx.scale(scale, scale);
      ctx.drawImage(body, -anchor.x * SCALE, -anchor.y * SCALE);
      ctx.drawImage(IMG[A.restWeapon + '/weapon'], crop.x, crop.y, crop.w, crop.h,
        -anchor.x * SCALE, -anchor.y * SCALE, crop.w * SCALE, crop.h * SCALE);
    } else {
      const dir = M.anims.idle.frames[0];
      const { crop, anchor } = M;
      const body = bodySprite(dir, LAYER_ORDER, M);
      ctx.translate(Math.round(px), Math.round(py));
      ctx.scale(scale, scale);
      ctx.drawImage(IMG[M.restWeapon + '/weapon'], crop.x, crop.y, crop.w, crop.h,
        -anchor.x * SCALE, -anchor.y * SCALE, crop.w * SCALE, crop.h * SCALE);
      ctx.drawImage(body, -anchor.x * SCALE, -anchor.y * SCALE);
    }
    ctx.restore();

    // stats header
    ctx.textAlign = 'left';
    ctx.fillStyle = '#b9ab8f';
    ctx.font = '700 10px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText('CH\u1ec8 S\u1ed0', lx + 12, preview.y + preview.h + 16);
    ctx.strokeStyle = 'rgba(214,180,106,.25)';
    ctx.beginPath();
    ctx.moveTo(lx + 10, preview.y + preview.h + 24);
    ctx.lineTo(lx + lw - 10, preview.y + preview.h + 24);
    ctx.stroke();

    // scrollable stats area
    ctx.save();
    ctx.beginPath();
    ctx.rect(statsRect.x, statsRect.y, statsRect.w, statsRect.h);
    ctx.clip();
    let sy = statsRect.y + 12 - inventoryScroll;
    for (const [label, value] of stats) {
      ctx.fillStyle = '#9fb0c8';
      ctx.font = '700 9px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, statsRect.x + 4, sy);
      ctx.fillStyle = '#f2ead8';
      ctx.textAlign = 'right';
      ctx.font = '700 9px "Segoe UI", Tahoma, Arial, sans-serif';
      const maxValueW = Math.floor(statsRect.w * 0.52);
      let text = String(value);
      while (ctx.measureText(text).width > maxValueW && text.length > 1) text = text.slice(0, -1);
      ctx.fillText(text, statsRect.x + statsRect.w - 4, sy);
      sy += lineH;
    }
    ctx.restore();

    // scrollbar hint
    if (maxScroll > 0) {
      const trackX = statsRect.x + statsRect.w - 3;
      const trackY = statsRect.y;
      const trackH = statsRect.h;
      const knobH = Math.max(18, Math.floor(trackH * (trackH / (stats.length * lineH))));
      const knobY = trackY + Math.floor((trackH - knobH) * (inventoryScroll / maxScroll));
      ctx.fillStyle = 'rgba(214,180,106,.15)';
      ctx.fillRect(trackX, trackY, 2, trackH);
      ctx.fillStyle = '#d6b46a';
      ctx.fillRect(trackX, knobY, 2, knobH);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#8f9db2';
      ctx.font = '700 8px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillText('L\u0102N CHU\u1ed8T \u0110\u1ec2 CU\u1ed8N', lx + lw - 10, ly + lh - 10);
    }

    // right side
    ctx.fillStyle = 'rgba(20,28,43,.55)';
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = 'rgba(214,180,106,.35)';
    ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

    // equipment row
    ctx.textAlign = 'left';
    ctx.fillStyle = '#d6b46a';
    ctx.font = '700 11px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText('TRANG B\u1eca', rx + 14, ry + 20);
    // slot labels removed (icons only)
    for (let i = 0; i < equip.length; i++) {
      const s = equip[i];
      const item = inventory.equip[i];
      const hovered = hoverSlot && hoverSlot.kind === 'equip' && hoverSlot.index === i;
      const draggingThis = invDrag && invDrag.from.kind === 'equip' && invDrag.from.index === i;
      ctx.fillStyle = hovered ? 'rgba(36,52,76,.95)' : 'rgba(10,16,27,.92)';
      ctx.fillRect(s.x, s.y, s.w, s.h);
      if (item && !draggingThis) {
        drawItemIcon(item, s.x, s.y, s.w, s.h, 1, 5);
      } else {
        ctx.fillStyle = 'rgba(116,142,176,.12)';
        ctx.fillRect(s.x + 2, s.y + 2, s.w - 4, s.h - 4);
        ctx.fillStyle = 'rgba(242,234,216,.18)';
        ctx.font = '700 14px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', s.x + s.w / 2, s.y + s.h / 2);
      }
      ctx.strokeStyle = hovered ? '#f2ead8' : 'rgba(214,180,106,.45)';
      ctx.lineWidth = hovered ? 2 : 1;
      ctx.strokeRect(s.x + 0.5, s.y + 0.5, s.w - 1, s.h - 1);
    }

    // storage
    ctx.textAlign = 'left';
    ctx.fillStyle = '#d6b46a';
    ctx.font = '700 11px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText('KHO \u0110\u1ed2', rx + 14, storageY);
    for (const s of bag) {
      const item = inventory.bag[s.index];
      const hovered = hoverSlot && hoverSlot.kind === 'bag' && hoverSlot.index === s.index;
      const draggingThis = invDrag && invDrag.from.kind === 'bag' && invDrag.from.index === s.index;
      ctx.fillStyle = hovered ? 'rgba(36,52,76,.95)' : 'rgba(10,16,27,.88)';
      ctx.fillRect(s.x, s.y, s.w, s.h);
      if (item && !draggingThis) drawItemIcon(item, s.x, s.y, s.w, s.h, 1, 9);
      ctx.strokeStyle = hovered ? '#f2ead8' : 'rgba(116,142,176,.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(s.x + 0.5, s.y + 0.5, s.w - 1, s.h - 1);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = '#8f9db2';
    ctx.font = '700 9px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText('K\u00c9O TH\u1ea2 \u0110\u1ec2 DI CHUY\u1ec2N / V\u1ee8T B\u1ece', rx + rw - 14, ry + rh - 10);

    // drag overlay / trash
    if (invDrag && invDrag.item) {
      const overPanel = invPointer.x >= p.x && invPointer.x <= p.x + p.w && invPointer.y >= p.y && invPointer.y <= p.y + p.h;
      if (!overPanel) {
        ctx.save();
        ctx.fillStyle = 'rgba(180, 35, 35, 0.35)';
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        // trash target near cursor
        const tx = clamp(invPointer.x + 16, 8, VIEW_W - 52);
        const ty = clamp(invPointer.y - 18, 8, VIEW_H - 52);
        ctx.fillStyle = 'rgba(20,8,8,0.9)';
        ctx.fillRect(tx, ty, 44, 44);
        ctx.strokeStyle = '#ff6b6b';
        ctx.lineWidth = 2;
        ctx.strokeRect(tx + 1, ty + 1, 42, 42);
        ctx.strokeStyle = '#ff8080';
        ctx.lineWidth = 2;
        ctx.strokeRect(tx + 14, ty + 16, 16, 18);
        ctx.beginPath();
        ctx.moveTo(tx + 11, ty + 16); ctx.lineTo(tx + 33, ty + 16);
        ctx.moveTo(tx + 18, ty + 12); ctx.lineTo(tx + 26, ty + 12);
        ctx.moveTo(tx + 18, ty + 20); ctx.lineTo(tx + 18, ty + 30);
        ctx.moveTo(tx + 22, ty + 20); ctx.lineTo(tx + 22, ty + 30);
        ctx.moveTo(tx + 26, ty + 20); ctx.lineTo(tx + 26, ty + 30);
        ctx.stroke();
        ctx.fillStyle = '#ffd0d0';
        ctx.font = '700 8px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('XÓA', tx + 22, ty + 40);
        ctx.restore();
      }

      drawItemIcon(invDrag.item, invPointer.x - 22, invPointer.y - 22, 44, 44, 0.96);
      ctx.strokeStyle = '#f2ead8';
      ctx.lineWidth = 1;
      ctx.strokeRect(invPointer.x - 22.5, invPointer.y - 22.5, 45, 45);
    }

    // tooltip (hover on desktop / pinned on tap)
    let tooltipItem = null;
    let tooltipX = invPointer.x + 14;
    let tooltipY = invPointer.y + 14;
    let pinned = false;
    if (invTooltip && invTooltip.item) {
      tooltipItem = invTooltip.item; tooltipX = invTooltip.x; tooltipY = invTooltip.y; pinned = !!invTooltip.pinned;
    } else if (!invDrag && hoverSlot && !invPointer.touch) {
      const item = getItemAtSlot(hoverSlot);
      if (item) tooltipItem = item;
    }
    if (tooltipItem) {
      const def = ITEM_DEFS[tooltipItem.type];
      if (def) {
        const pad = 10;
        const tw = 280;
        ctx.font = '400 11px "Segoe UI", Tahoma, Arial, sans-serif';
        const words = String(def.desc).split(/\s+/);
        const lines = [];
        let line = '';
        for (const w of words) {
          const test = line ? line + ' ' + w : w;
          if (ctx.measureText(test).width > tw - pad * 2 && line) { lines.push(line); line = w; }
          else if (ctx.measureText(test).width > tw - pad * 2 && !line) { lines.push(w); line = ''; }
          else line = test;
        }
        if (line) lines.push(line);
        const th = 46 + lines.length * 16 + (pinned ? 16 : 0);
        let bx = tooltipX, by = tooltipY;
        if (bx + tw > VIEW_W - 8) bx = VIEW_W - tw - 8;
        if (by + th > VIEW_H - 8) by = VIEW_H - th - 8;
        if (bx < 8) bx = 8;
        if (by < 8) by = 8;
        ctx.save();
        ctx.fillStyle = 'rgba(10,16,27,.96)';
        ctx.fillRect(bx, by, tw, th);
        ctx.strokeStyle = '#d6b46a';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, th - 1);
        ctx.fillStyle = '#ffb36a';
        ctx.font = '700 12px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(def.name, bx + pad, by + 8);
        ctx.fillStyle = '#d7e2f2';
        ctx.font = '400 11px "Segoe UI", Tahoma, Arial, sans-serif';
        for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], bx + pad, by + 30 + i * 16);
        if (pinned) {
          ctx.fillStyle = '#8f9db2';
          ctx.font = '400 10px "Segoe UI", Tahoma, Arial, sans-serif';
          ctx.fillText('Ch\u1ea1m ra ngo\u00e0i \u0111\u1ec3 \u0111\u00f3ng', bx + pad, by + th - 18);
        }
        ctx.restore();
      }
    }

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
  function drawMageSprite(player, x, y, facing, dir, alpha = 1, palette = null, bob = 0) {
    const { crop, anchor } = M;
    const bx = -anchor.x * SCALE, by = -anchor.y * SCALE;
    const attacking = player.state === 'attack' || player.mode === 'attack';
    const attackElapsed = player.state === 'attack' ? player.t : player.mageAttackT || 0;
    const staff = attacking
      ? getTimedAnimationFrame(MAGE_STAFF_ATTACK_FRAMES, MAGE_STAFF_ATTACK_DURATIONS, attackElapsed, false)
      : MAGE_STAFF_IMG;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(facing < 0 ? -1 : 1, 1);
    const bodyFrame = attacking ? MAGE_BODY_FRAME : dir;
    ctx.drawImage(bodySprite(bodyFrame, LAYER_ORDER, M, palette), bx, by + bob);
    if (staff && staff.complete && staff.naturalWidth) {
      ctx.drawImage(staff, bx + MAGE_STAFF_X * SCALE, by + MAGE_STAFF_Y * SCALE,
        MAGE_STAFF_SIZE * SCALE, MAGE_STAFF_SIZE * SCALE);
    }
    ctx.restore();
  }
  function drawAxemanSprite(player, x, y, facing, dir, alpha = 1, palette = null, bob = 0) {
    const { crop, anchor } = M;
    const bx = -anchor.x * SCALE, by = -anchor.y * SCALE;
    const attacking = player.state === 'attack' || player.action === 'attack';
    const body = bodySprite(dir, AXEMAN_BODY_ORDER, M, palette);
    const attackElapsed = Number.isFinite(player.t) ? player.t : player.attackT || 0;
    const attackFrame = attacking
      ? getTimedAnimationFrame(AXE_ATTACK_FRAMES, AXE_ATTACK_DURATIONS,
        clamp(attackElapsed / ATTACK_DUR, 0, 1) * AXE_ATTACK_ANIMATION_DUR, false)
      : null;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(facing < 0 ? -1 : 1, 1);
    if (!attacking && AXE_IDLE_IMG.complete && AXE_IDLE_IMG.naturalWidth) {
      ctx.drawImage(AXE_IDLE_IMG,
        bx + AXE_BACK_X * SCALE, by + AXE_BACK_Y * SCALE,
        AXE_SIZE * SCALE, AXE_SIZE * SCALE);
    }
    ctx.drawImage(body, bx, by + bob, crop.w * SCALE, crop.h * SCALE);
    if (attackFrame && attackFrame.complete && attackFrame.naturalWidth) {
      const attackOffset = (crop.w - AXE_ATTACK_SIZE) * SCALE / 2;
      ctx.drawImage(attackFrame, bx + attackOffset + AXE_ATTACK_FORWARD_X * SCALE,
        by + bob + attackOffset + AXE_ATTACK_OFFSET_Y * SCALE,
        AXE_ATTACK_SIZE * SCALE, AXE_ATTACK_SIZE * SCALE);
    }
    ctx.restore();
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
  function drawRemoteMage(remote) {
    const animation = remote.mode === 'dash' ? M.anims.dash
      : remote.mode === 'walk' ? M.anims.walk
        : remote.mode === 'attack' ? M.anims.attack : M.anims.idle;
    const frameIndex = remote.mode === 'attack'
      ? Math.min(animation.frames.length - 1,
        Math.floor((remote.mageAttackT || 0) * M.anims.attack.fps))
      : Math.floor(performance.now() / (remote.mode === 'walk' ? 120 : 520)) % animation.frames.length;
    drawMageSprite(remote, remote.x, remote.y, remote.facing,
      animation.frames[frameIndex], 1, remote.palette);
  }

  function drawRemoteAxeman(remote) {
    const animation = remote.mode === 'dash' ? M.anims.dash
      : remote.mode === 'walk' ? M.anims.walk
        : remote.mode === 'attack' ? M.anims.attack : M.anims.idle;
    const frameIndex = remote.mode === 'attack'
      ? clamp(Math.floor((remote.attackT || 0) * M.anims.attack.fps),
        0, animation.frames.length - 1)
      : Math.floor(performance.now() / (remote.mode === 'walk' ? 120 : 520)) % animation.frames.length;
    drawAxemanSprite(remote, remote.x, remote.y, remote.facing,
      animation.frames[frameIndex], 1, remote.palette);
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
    const frameDir = remote.hero === 'mage' && remote.mode === 'attack'
      ? MAGE_BODY_FRAME : animation.frames[frameIndex];
    const weaponDir = manifest === A
      ? (animated ? frameDir : A.restWeapon)
      : (remote.mode === 'attack' ? frameDir : M.restWeapon);
    const order = manifest === A && (action === 'attack' || action === 'charge') && frameIndex >= 2
      ? ARCHER_TOP_ORDER : LAYER_ORDER;
    addCharacterDissolve({
      x: remote.x, y: remote.y, facing: remote.facing, manifest,
      frameDir, weaponDir, order, palette: remote.palette,
      bowRotation: manifest === A && Number.isFinite(remote.bowRotation) ? remote.bowRotation : 0,
      mage: remote.hero === 'mage',
      axeman: remote.hero === 'axeman',
    });
  }

  const remoteFireSeq = new Map();
  function drawRemoteStatusFx(remote, manifest) {
    if (!manifest || !manifest.crop) return;
    const size = Math.max(manifest.crop.w, manifest.crop.h) * SCALE;
    const centerY = remote.y + (manifest.crop.h / 2 - manifest.anchor.y) * SCALE;
    if (remote.shield) {
      const frames = getReadyFrames(SHIELD_FX_FRAMES);
      if (frames.length) {
        const img = frames[Math.floor(performance.now() / 110) % frames.length];
        ctx.save();
        ctx.globalAlpha = 0.88;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, Math.round(remote.x - size / 2), Math.round(centerY - size / 2), size, size);
        ctx.restore();
      }
    }
    if (remote.reviving) {
      const k = (performance.now() % 900) / 900;
      ctx.save();
      ctx.globalAlpha = 0.28 + Math.sin(k * Math.PI) * 0.22;
      ctx.fillStyle = '#8de8b0';
      ctx.beginPath();
      ctx.ellipse(remote.x, remote.y - 6, 26, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (remote.poisoned) {
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#9dff6b';
      ctx.beginPath();
      ctx.ellipse(remote.x, remote.y - 6, 22, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const seq = Number(remote.fireSeq) || 0;
    const prev = remoteFireSeq.get(remote.id);
    if (prev !== undefined && seq > prev) {
      fireAuras.push({ x: remote.x, y: remote.y - PLAYER_H * 0.45, t: 0, life: 0.42, r: 96 });
    }
    remoteFireSeq.set(remote.id, seq);
  }

  function drawMultiplayerPlayers() {
    if (!window.MULTIPLAYER || !window.MULTIPLAYER.connected) return;
    const remotes = window.MULTIPLAYER.remotePlayers;
    const connectedIds = new Set(remotes.map(remote => remote.id));
    for (const id of remotePlayerHealth.keys()) {
      if (!connectedIds.has(id)) remotePlayerHealth.delete(id);
    }
    for (const id of remoteFireSeq.keys()) {
      if (!connectedIds.has(id)) remoteFireSeq.delete(id);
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
      drawRemoteStatusFx(remote, manifest);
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
      if (remote.hero === 'mage') {
        drawRemoteMage(remote);
        ctx.save();
        ctx.font = '10px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = '#f2ead8';
        ctx.fillText(remote.name, remote.x, remote.y - 150);
        ctx.restore();
        continue;
      }
      if (remote.hero === 'axeman') {
        drawRemoteAxeman(remote);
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
    const drawArrow = arrow => {
      if (!Number.isFinite(arrow.x) || !Number.isFinite(arrow.y) || !Number.isFinite(arrow.angle)) return;
      const mageOrb = arrow.kind === 'mage';
      const image = mageOrb
        ? getTimedAnimationFrame(MAGE_ORB_FRAMES, MAGE_ORB_DURATIONS, arrow.age || 0)
        : ARROW_IMG;
      if (!image || !image.complete || !image.naturalWidth) return;
      ctx.save();
      ctx.translate(Math.round(arrow.x), Math.round(arrow.y));
      ctx.rotate(arrow.angle);
      if (mageOrb) ctx.drawImage(image, -30, -30, 60, 60);
      else ctx.drawImage(image, -ARROW_W / 2, -ARROW_H / 2, ARROW_W, ARROW_H);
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
  function drawMageImpactFx() {
    for (const effect of mageImpactFx) {
      const image = getTimedAnimationFrame(
        MAGE_ORB_EXPLOSION_FRAMES, MAGE_EXPLOSION_DURATIONS, effect.age, false);
      if (!image || !image.complete || !image.naturalWidth) continue;
      ctx.save();
      ctx.globalAlpha = clamp(effect.life / effect.maxLife, 0, 1);
      ctx.drawImage(image, effect.x - 54, effect.y - 54, 108, 108);
      ctx.restore();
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

  function drawSkeletonBossTelegraphs() {
    const pulse = 0.72 + Math.sin(performance.now() * 0.018) * 0.12;
    for (const enemy of enemies) {
      const attack = enemy.bossAttack;
      if (enemy.type !== 'skeletonBoss' || !attack || attack.phase === 'recover') continue;
      ctx.save();
      if (attack.kind === 'beam') {
        if (attack.phase === 'warning') {
          const facing = attack.facing || enemy.facing || 1;
          const startX = enemy.x + facing * (attack.beamStartOffset || 0);
          const endX = startX + facing * (attack.beamLength || 0);
          const beamY = enemy.y - enemy.h * 0.35;
          const left = Math.min(startX, endX);
          const width = Math.abs(endX - startX);
          ctx.globalAlpha = pulse;
          ctx.fillStyle = 'rgba(255, 48, 48, 0.2)';
          ctx.strokeStyle = '#ff4545';
          ctx.lineWidth = 3;
          ctx.fillRect(left, beamY - 26, width, 52);
          ctx.strokeRect(left, beamY - 26, width, 52);
          ctx.font = 'bold 42px Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 5;
          ctx.strokeStyle = '#361018';
          ctx.strokeText('!', enemy.x, enemy.y - enemy.h - 48);
          ctx.fillStyle = '#ff3b35';
          ctx.fillText('!', enemy.x, enemy.y - enemy.h - 48);
        }
      } else {
        const warning = attack.phase === 'warning';
        ctx.globalAlpha = warning ? pulse : 0.48;
        ctx.fillStyle = 'rgba(255, 42, 48, 0.18)';
        ctx.strokeStyle = '#ff3945';
        ctx.lineWidth = 3;
        for (const marker of attack.markers || []) {
          const x = marker.x - marker.w / 2;
          const y = marker.y - marker.h / 2;
          ctx.fillRect(x, y, marker.w, marker.h);
          ctx.strokeRect(x, y, marker.w, marker.h);
        }
      }
      ctx.restore();
    }
  }

  function drawSkeletonBossLightningFx() {
    const frames = MONSTER_SPRITES.skeletonBoss.animations.lightning;
    for (const enemy of enemies) {
      const attack = enemy.bossAttack;
      if (enemy.type !== 'skeletonBoss' || !attack ||
          !attack.kind.startsWith('lightning') || attack.phase !== 'strike') continue;
      const frame = getTimedAnimationFrameIndex(
        attack.phaseElapsed, SKELETON_BOSS_FRAME_DURATIONS.lightning, false);
      const image = MONSTER_IMG[frames[frame]];
      if (!image || !image.complete || image.naturalWidth <= 0) continue;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = attack.phaseElapsed < 0.42
        ? 1 : clamp((attack.strikeDuration - attack.phaseElapsed) / 0.12, 0, 1);
      for (const marker of attack.markers || []) {
        const width = 100;
        const height = 300;
        ctx.drawImage(image, marker.x - width / 2, marker.y - height + 18, width, height);
      }
      ctx.restore();
    }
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
    const ex = Math.round(e.x) + s.lean + s.x0;
    const ey = Math.round(e.y + dy) + s.y0;
    ctx.drawImage(s.img, ex, ey);
    if (e.type === 'skeletonBoss') {
      ctx.save();
      ctx.font = 'bold 12px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#9cf3ff';
      ctx.fillText('SKELETON BOSS', e.x, e.y + dy - e.h - 17);
      ctx.restore();
    }

    if (e.freezeT > 0) {
      const frames = getReadyFrames(FREEZE_FX_FRAMES);
      if (frames.length) {
        const img = frames[Math.floor(performance.now() / 110) % frames.length];
        const size = Math.max(64, e.r * 2.4, e.h * 0.9);
        ctx.save();
        ctx.globalAlpha = 0.82;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, Math.round(e.x - size / 2),
          Math.round(e.y + dy - e.h * 0.52 - size / 2), size, size);
        ctx.restore();
      }
    }

    // Skeleton uses original full frames (user-separated arrow is used only for fired projectile).

    // Burn effect (bigger). Slime: stick marks to body like arrows.
    if ((e.burnT || 0) > 0) {
      const frames = getReadyFrames(BURN_FX_FRAMES);
      const bw = Math.max(64, e.r * 3.8);
      const bh = Math.max(76, e.h * 1.7);
      const bx = Math.round(e.x - bw / 2);
      const by = Math.round(e.y + dy - bh + 12);
      ctx.save();
      if (frames.length) {
        const idx = Math.floor(performance.now() * 0.014) % frames.length;
        const img = frames[idx];
        ctx.globalAlpha = 0.96;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, bx, by, Math.round(bw), Math.round(bh));
      } else {
        const pulse = 0.6 + Math.sin(performance.now() * 0.02) * 0.2;
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#ff7a2a';
        ctx.fillRect(bx + bw * 0.25, by + bh * 0.25, bw * 0.5, bh * 0.55);
        ctx.fillStyle = '#ffd06a';
        ctx.fillRect(bx + bw * 0.38, by + bh * 0.45, bw * 0.24, bh * 0.28);
      }
      ctx.restore();

      // extra "stuck to body" burn marks
      const marks = Array.isArray(e.burnMarks) ? e.burnMarks : [];
      for (const m of marks) {
        if ((m.life || 0) <= 0) continue;
        let mx, my;
        if (e.type === 'slime') {
          // anchor inside slime sprite/body using u/v (moves with slime body)
          const spr = s;
          const img = spr.img, w = img.width, h = img.height;
          const lx = clamp(Math.round((m.u ?? 0.5) * (w - 1)), 0, w - 1);
          const g = img.getContext('2d');
          const col = g.getImageData(lx, 0, 1, h).data;
          let top = -1, bot = -1;
          for (let py = 0; py < h; py++) { if (col[py * 4 + 3] > 20) { if (top < 0) top = py; bot = py; } }
          if (top >= 0) {
            const span = Math.max(1, bot - top);
            const py = clamp(Math.round(top + (m.v ?? 0.5) * span), 0, h - 1);
            mx = e.x + spr.lean + spr.x0 + lx;
            my = e.y + spr.y0 + py + dy;
          } else {
            mx = e.x + (m.ox || 0);
            my = e.y + (m.oy || -e.h * 0.4) + dy;
          }
        } else {
          mx = e.x + (m.ox || 0);
          my = e.y + (m.oy || -e.h * 0.45) + dy;
        }
        const flicker = 0.75 + Math.sin(performance.now() * 0.02 + (m.phase || 0)) * 0.2;
        const size = (e.type === 'slime' ? 26 : 20) * (m.size || 1);
        ctx.save();
        ctx.globalAlpha = 0.85 * flicker;
        if (frames.length) {
          const idx = (Math.floor(performance.now() * 0.018 + (m.phase || 0) * 10) % frames.length + frames.length) % frames.length;
          const img = frames[idx];
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, Math.round(mx - size / 2), Math.round(my - size * 0.75), Math.round(size), Math.round(size));
        } else {
          ctx.fillStyle = '#ff7a2a';
          ctx.beginPath();
          ctx.arc(mx, my - size * 0.2, size * 0.22, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Crit stacks (Ngọc Bạo Kích)
    const stacks = Math.max(0, Math.min(3, e.critStacks || 0));
    if (stacks > 0) {
      const dots = 3;
      const dotW = 7;
      const gap = 3;
      const total = dots * dotW + (dots - 1) * gap;
      const sx = Math.round(e.x - total / 2);
      const sy = Math.round(e.y + dy - e.h - 22);
      ctx.save();
      for (let i = 0; i < dots; i++) {
        ctx.fillStyle = i < stacks ? '#ff8a2a' : 'rgba(255,255,255,0.18)';
        ctx.fillRect(sx + i * (dotW + gap), sy, dotW, 5);
        if (i < stacks) {
          ctx.fillStyle = '#ffd08a';
          ctx.fillRect(sx + i * (dotW + gap), sy, dotW, 2);
        }
      }
      ctx.fillStyle = '#ffb35a';
      ctx.font = '700 10px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${stacks}/3`, e.x, sy - 2);
      ctx.restore();
    }

    if (e.hp < e.maxHp) {
      const r = Math.max(8, Math.round(e.r));
      const hp = hpSprite(r), bw = r * 2, x = e.x - bw / 2, y = e.y + dy - e.h - 12;
      ctx.drawImage(hp.bg, Math.round(x), Math.round(y));
      ctx.drawImage(hp.fg, 0, 0, Math.round(bw * (e.hp / e.maxHp)), 3, Math.round(x), Math.round(y), Math.round(bw * (e.hp / e.maxHp)), 3);
    }
  }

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
      ['GOLD EARNED', stageSummary.money || 0],
    ];
    stats.forEach(([label, value], index) => {
      const rowY = y + 106 + index * 34;
      ctx.textAlign = 'left';
      ctx.font = '400 10px "Silkscreen", monospace';
      ctx.fillStyle = '#b7c1d1';
      ctx.fillText(label, x + 28, rowY);
      ctx.textAlign = 'right';
      ctx.font = '700 14px "Silkscreen", monospace';
      ctx.fillStyle = label === 'GOLD EARNED' ? '#ffd86a' : '#d6b46a';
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

  function inView(x, y, pad = 140) {
    const w = VIEW_W / zoom, h = VIEW_H / zoom;
    return x >= cam.x - pad && x <= cam.x + w + pad &&
      y >= cam.y - pad - 80 && y <= cam.y + h + pad;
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
    drawMerchantWorld();
    drawChestAndCoins();
    drawSpawnBeams();
    drawSkeletonBossTelegraphs();
    drawFireAuras();
    for (const e of enemies) { if (inView(e.x, e.y)) drawEnemy(e); }
    for (const g of ghosts) {
      if (!inView(g.x, g.y)) continue;
      if (g.archer) {
        drawHeroSprite(a, g.x, g.y, g.facing, ARCHER_DASH_FRAME, A.restWeapon,
          LAYER_ORDER, 0, .42 * (g.life / GHOST_LIFE), A);
      } else if (g.mage) {
        drawMageSprite({ state: 'idle' }, g.x, g.y, g.facing,
          M.anims.dash.frames[0], .42 * (g.life / GHOST_LIFE));
      } else if (active === 'axeman') {
        drawAxemanSprite({ state: 'dash' }, g.x, g.y, g.facing,
          M.anims.dash.frames[0], .42 * (g.life / GHOST_LIFE));
      } else {
        drawSprite(g.x, g.y, g.facing, DASH_FRAME, REST_WEAPON, 0, .42 * (g.life / GHOST_LIFE));
      }
    }
    if (!stageClearing || playerHealth > 0) {
      if (active === 'archer') {
        drawArcher();
      } else if (active === 'mage') {
        drawMageSprite(p, p.x, p.y, p.facing, animFrame());
      } else if (active === 'axeman') {
        drawAxemanSprite(p, p.x, p.y, p.facing, animFrame(), 1, null, swordBob());
      } else {
        const attacking = p.state === 'attack' || p.state === 'charge'; // sạc dùng kiếm frame 1
        const dir = animFrame();
        drawSprite(p.x, p.y, p.facing, dir, attacking ? dir : REST_WEAPON, swordBob(), 1);
      }
    }
    drawPlayerShieldEffect();
    drawMultiplayerPlayers();
    drawWorldDrops();
    for (const h of slashHits) drawSlashHit(h); // CH? slash tr?ng m?i v?, ?? l?n qu?i + player
    drawArrows();
    drawMageImpactFx();
    drawEnemyArrows();
    drawLightningBolts();
    drawSkeletonBossLightningFx();
    drawFx();
    drawCritExplosions();
    drawDamageNumbers();

    // Player HP bars follow characters (world-space, under feet)
    if (stageClearing && playerHealth > 0) {
      const ho = hero();
      drawPlayerHpBar(ho.x, ho.y, playerHealth, PLAYER_MAX_HEALTH, 1);
      if (active !== 'mage') {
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
    }
    if (stageClearing && window.MULTIPLAYER && window.MULTIPLAYER.connected) {
      for (const remote of window.MULTIPLAYER.remotePlayers) {
        if (Number.isFinite(remote.health) && remote.health > 0) {
          drawPlayerHpBar(remote.x, remote.y, remote.health, remote.maxHealth || PLAYER_MAX_HEALTH, 0.9);
        }
      }
    }

    ctx.restore(); // h?t camera
    drawMerchantPopup();

    // Stage/wave label top-center
    if (stageClearing) {
      const view = canvasViewport();
      const centerX = (view.offsetX + view.right) / 2;
      const top = view.offsetY;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = '700 18px "Silkscreen", monospace';
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillText('WAVE ' + stageWave, centerX + 1, top + 17);
      ctx.fillStyle = '#f2ead8';
      ctx.fillText('WAVE ' + stageWave, centerX, top + 16);

      // money (top-right, left of minimap)
      ctx.textAlign = 'right';
      ctx.font = '700 12px "Silkscreen", monospace';
      const goldX = MINIMAP.x - 12;
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillText('GOLD ' + playerMoney, goldX + 1, top + 17);
      ctx.fillStyle = '#ffd86a';
      ctx.fillText('GOLD ' + playerMoney, goldX, top + 16);
      ctx.textAlign = 'center';

      if (stagePhase === 'intermission' || stagePhase === 'merchant') {
        ctx.font = '400 10px "Silkscreen", monospace';
        ctx.fillStyle = '#d6b46a';
        ctx.fillText(stagePhase === 'merchant'
          ? 'THƯƠNG NHÂN - TẤT CẢ NGƯỜI CHƠI CẦN SKIP'
          : 'NEXT WAVE IN ' + Math.ceil(Math.max(0, stageTransition)), centerX, top + 40);

        const info = getIntermissionSkipInfo();
        const b = getSkipWaveButton();
        const hover = !invPointer.touch && invPointer.x >= b.x && invPointer.x <= b.x + b.w && invPointer.y >= b.y && invPointer.y <= b.y + b.h;
        ctx.fillStyle = info.myVoted ? '#8a6a2a' : (hover ? '#2a3444' : '#1a2230');
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = info.myVoted ? '#ffd86a' : '#d6b46a';
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 9px "Silkscreen", monospace';
        ctx.fillStyle = info.myVoted ? '#fff3c2' : '#f2ead8';
        const label = info.required > 1
          ? (info.myVoted ? `DA SKIP (${info.voted}/${info.required})` : `SKIP (${info.voted}/${info.required})`)
          : (info.myVoted ? 'DA SKIP' : 'SKIP');
        ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
        if (info.required > 1) {
          ctx.font = '400 8px "Segoe UI", Tahoma, Arial, sans-serif';
          ctx.fillStyle = '#c7d3e3';
          ctx.fillText(info.myVoted ? '\u0110ang ch\u1edd ng\u01b0\u1eddi ch\u01a1i kh\u00e1c b\u1ea5m Skip' : 'T\u1ea5t c\u1ea3 ng\u01b0\u1eddi ch\u01a1i c\u1ea7n b\u1ea5m Skip', centerX, b.y + b.h + 12);
        }
      }
      if (poisonRemaining > 0 && playerHealth > 0) {
        const poisonY = top + (stagePhase === 'intermission' || stagePhase === 'merchant' ? 110 : 60);
        ctx.font = '400 9px "Silkscreen", monospace';
        ctx.fillStyle = '#a8e35e';
        ctx.fillText(
          `POISONED -${poisonDamage} HP / 1.5S (${Math.ceil(poisonRemaining)}S)`,
          centerX,
          poisonY,
        );
      }
      ctx.restore();
    }

    // charge bar drawn under HP bar in world-space pass below
    drawTouchControls();
    drawMinimap();
    drawInventoryButton();
    drawSettingsButton();
    drawSettingsPanel();
    drawInventoryPanel();
    if (stageClearing && !stageSummary && stageEnding && stageEndDelay <= 0) {
      showStageSummaryNow();
    }
    drawStageSummary();
    drawSpectatorOverlay();
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '10px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillStyle = 'rgba(242,234,216,.72)';
    ctx.fillText(APP_VERSION, 12, 80);
    ctx.restore();
  }

  /* ---------------- loop ---------------- */
  function loop() {
    let last = performance.now(), acc = 0;
    const STEP = 1 / 60;
    let fatalErr = null;
    let errorShownAt = 0;
    let lastErrorLogAt = 0;
    function frame(now) {
      requestAnimationFrame(frame);
      if (window.MENU_VISIBLE) { last = now; return; }
      if (IS_MOBILE_DEVICE && document.hidden) { last = now; return; }
      if (fatalErr) {
        try {
          ctx.save(); ctx.setTransform(1,0,0,1,0,0);
          ctx.fillStyle = '#120b10'; ctx.fillRect(0,0,VIEW_W,VIEW_H);
          ctx.fillStyle = '#ff7b7b'; ctx.font = '10px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
          ctx.fillText('LOI GAME:', 10, 10);
          const lines = String(fatalErr && (fatalErr.stack || fatalErr.message || fatalErr)).split('\n');
          for (let i = 0; i < lines.length && 28 + i * 14 < VIEW_H - 8; i++) ctx.fillText(lines[i].slice(0, 160), 10, 28 + i * 14);
          ctx.restore();
        } catch (_) {}
        // A render error must never brick the game: show the message briefly, then retry.
        if (now - errorShownAt > 1200) fatalErr = null;
        last = now;
        return;
      }
      try {
        let dt = (now - last) / 1000; last = now;
        if (dt > (IS_MOBILE_DEVICE ? .12 : .15)) dt = IS_MOBILE_DEVICE ? .12 : .15;
        acc += dt;
        const maxSteps = IS_MOBILE_DEVICE ? 4 : 8;
        let n = 0;
        while (acc >= STEP && n < maxSteps) { update(STEP); acc -= STEP; n++; }
        if (n === maxSteps) acc = Math.min(acc, STEP * .5);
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
            mageAttackT: active === 'mage' && local.state === 'attack'
              ? Math.max(0, local.t) : 0,
            attackT: local.state === 'attack' ? Math.max(0, local.t) : 0,
            health: playerHealth,
            maxHealth: PLAYER_MAX_HEALTH,
            mode: local.state === 'walk' ? 'walk'
              : local.state === 'dash' ? 'dash'
                : local.state === 'attack' || local.state === 'charge' ? 'attack' : 'idle',
            palette: window.SPRITE_APPEARANCE ? window.SPRITE_APPEARANCE.getPalette() : {},
            shield: playerShield > 0,
            reviving: revivalHealRemaining > 0,
            poisoned: poisonRemaining > 0,
            fireSeq: fireReflectSeq,
            arrows: arrows.slice(0, 16).map(({ id, x, y, angle, kind, age }) =>
              ({ id, x, y, angle, kind, age })),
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
              bossAttack: enemy.bossAttack,
              bossAttackSequence: enemy.bossAttackSequence,
              bossSkillIndex: enemy.bossSkillIndex,
              t: enemy.t,
              cd: enemy.cd,
              flash: enemy.flash,
              invuln: enemy.invuln,
              bleedT: enemy.bleedT,
              bleedTick: enemy.bleedTick,
              bleedDmg: enemy.bleedDmg,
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
              chests: waveChests.map(chest => ({
                id: chest.id,
                ownerId: chest.ownerId,
                ownerName: chest.ownerName,
                itemType: chest.itemType,
                coinValue: chest.coinValue,
                coinCount: chest.coinCount,
                x: chest.x,
                y: chest.y,
                groundY: chest.groundY,
                vx: chest.vx,
                vy: chest.vy,
                openT: chest.openT,
                opened: chest.opened,
                landed: chest.landed,
                burstDone: chest.burstDone,
              })),
              merchant: stagePhase === 'merchant' && merchantPosition ? {
                position: { ...merchantPosition },
                stock: merchantStock.map(entry => ({ ...entry })),
              } : null,
            } : null);
          }
        }
        render();
      } catch (err) {
        if (now - lastErrorLogAt > 2000) {
          lastErrorLogAt = now;
          console.error('GAME LOOP ERROR', err);
        }
        fatalErr = err;
        errorShownAt = now;
        last = now;
      }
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
  let gameReady = false;
  let pendingMenuStart = null;
  let enteringGame = false;

  function startGameFromMenu(detail) {
    const heroName = detail && detail.hero;
    if (heroName === 'archer' || heroName === 'mage' ||
        heroName === 'axeman' || heroName === 'swordsman') {
      active = heroName;
      window.SELECTED_HERO = heroName;
    }
    const mode = detail && detail.mode || window.SELECTED_MODE || 'STAGE CLEARING';
    window.SELECTED_MODE = mode;
    started = true;
    window.MENU_VISIBLE = false;
    startGameMode(mode);

    const room = window.MULTIPLAYER && window.MULTIPLAYER.room;
    if (room) {
      const index = Math.max(0, room.players.findIndex(player =>
        player.id === window.MULTIPLAYER.playerId));
      const positions = [[-32, -24], [32, -24], [-32, 24], [32, 24]];
      const [offsetX, offsetY] = positions[index % positions.length];
      p.x = a.x = WORLD_W / 2 + offsetX;
      p.y = a.y = WORLD_H / 2 + offsetY;
      cam.x = p.x - seeW / 2;
      cam.y = p.y + BODY_CY - seeH / 2;
    }
  }

  function drawBootLoading() {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#080610';
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w/2, h/2, 40, w/2, h/2, Math.max(w,h)*0.7);
    g.addColorStop(0, '#161227'); g.addColorStop(1, '#06040d');
    ctx.fillStyle = g; ctx.fillRect(0,0,w,h);

    const panelW = Math.min(520, w - 80);
    const panelH = 132;
    const x = (w - panelW) / 2;
    const y = (h - panelH) / 2;
    ctx.fillStyle = '#101827';
    ctx.fillRect(x, y, panelW, panelH);
    ctx.strokeStyle = '#d6b46a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, panelW - 2, panelH - 2);
    ctx.strokeStyle = 'rgba(116,142,176,.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 7, y + 7, panelW - 14, panelH - 14);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2ead8';
    ctx.font = '700 22px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText('LOADING', w / 2, y + 34);
    ctx.fillStyle = '#b9ab8f';
    ctx.font = '13px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText(pendingMenuStart ? 'Đang vào trận...' : 'Đang tải tài nguyên...', w / 2, y + 58);

    const barX = x + 28, barY = y + 82, barW = panelW - 56, barH = 14;
    ctx.fillStyle = '#0b101a';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.strokeStyle = '#56647a';
    ctx.strokeRect(barX + 0.5, barY + 0.5, barW - 1, barH - 1);
    const pct = total > 0 ? Math.max(0, Math.min(1, loaded / total)) : 0;
    const fillW = Math.max(0, Math.floor((barW - 4) * pct));
    if (fillW > 0) {
      const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      grad.addColorStop(0, '#7d5a1f');
      grad.addColorStop(1, '#ffd36a');
      ctx.fillStyle = grad;
      ctx.fillRect(barX + 2, barY + 2, fillW, barH - 4);
    }
    ctx.fillStyle = '#d6b46a';
    ctx.font = '700 12px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText(Math.round(pct * 100) + '%  (' + loaded + '/' + total + ')', w / 2, barY + barH / 2 + 1);

    if (failed > 0) {
      ctx.fillStyle = '#ff9a9a';
      ctx.font = '12px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillText('Một số tài nguyên lỗi, vẫn vào trận bình thường.', w / 2, y + panelH - 14);
    }
    ctx.restore();
  }

  function showPendingGameStart() {
    if (!gameReady || !pendingMenuStart || enteringGame) return;
    enteringGame = true;
    window.MENU_VISIBLE = true;
    drawBootLoading();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const detail = pendingMenuStart;
        pendingMenuStart = null;
        enteringGame = false;
        startGameFromMenu(detail);
      });
    });
  }

  window.addEventListener('menu:start', event => {
    const detail = event && event.detail || {};
    if (enteringGame) return;
    if (!gameReady) {
      pendingMenuStart = detail;
      started = true;
      window.MENU_VISIBLE = true;
      drawBootLoading();
      return;
    }
    pendingMenuStart = detail;
    started = true;
    showPendingGameStart();
  });

  function boot() {
    if (!bootAt) bootAt = performance.now();
    if (!lastAssetAt) lastAssetAt = bootAt;
    const settled = loaded >= total;
    // Some phones leave requests hanging forever; never trap the player on the loader.
    const stalled = performance.now() - lastAssetAt > 12000;
    if (!settled && !stalled) {
      drawBootLoading();
      requestAnimationFrame(boot);
      return;
    }
    if (!settled) {
      console.warn('[assets] loading stalled at ' + loaded + '/' + total + ', starting anyway');
    }
    if (failed > 0) {
      console.warn('[assets] ' + failed + ' asset(s) failed:', failedAssets.slice(0, 20));
    }
    buildHitMasks();
    barSprites();
    ARROW_IMG = makeArrowSprite();
    if (window.SELECTED_HERO) { active = window.SELECTED_HERO; }
    gameReady = true;
    if (pendingMenuStart) {
      showPendingGameStart();
    } else if (started) {
      startGameMode(window.SELECTED_MODE || 'STAGE CLEARING');
    }
    requestAnimationFrame(loop);
  }
  boot();
})();
