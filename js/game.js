// SWORDSMAN_WEB — top-down: đi 4 hướng, chém, lướt + quái đơn giản.
// Asset gốc Ruin Of Rift. Nhân vật CHỈ lật trái/phải (ctx.scale(-1,1)), không xoay góc.
// Layer cố định: weapon -> body -> coat -> belt -> head (kiếm luôn dưới cùng, coat trên body).
'use strict';
(() => {
  const M = window.SPRITE_MANIFEST;
  const A = window.ARCHER_MANIFEST;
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
    const scale = Math.max(rect.width / VIEW_W, rect.height / VIEW_H);
    if (!scale) return { rect, scale: 1, offsetX: 0, offsetY: 0, right: VIEW_W, bottom: VIEW_H };
    const visibleWidth = rect.width / scale;
    const visibleHeight = rect.height / scale;
    const offsetX = (VIEW_W - visibleWidth) / 2;
    const offsetY = (VIEW_H - visibleHeight) / 2;
    return {
      rect, scale, offsetX, offsetY,
      right: VIEW_W - offsetX,
      bottom: VIEW_H - offsetY,
    };
  }
  function pointerCanvasPoint(event) {
    const view = canvasViewport();
    return {
      x: view.offsetX + (event.clientX - view.rect.left) / view.scale,
      y: view.offsetY + (event.clientY - view.rect.top) / view.scale,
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
    ctx.font = '700 8px "Silkscreen", "Segoe UI", Tahoma, Arial, sans-serif';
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
    img.onload = () => loaded++;
    img.onerror = () => { failed = true; loaded++; };
    img.src = `assets/ui/crit_gem/frame_${i}.png`;
    total++;
    return img;
  });
  const CRIT_EXPLOSION_FRAMES = [0,1,2,3,4,5].map(i => {
    const img = new Image();
    img.onload = () => loaded++;
    img.onerror = () => { failed = true; loaded++; };
    img.src = `assets/fx/crit_explosion/frame_${i}.png`;
    total++;
    return img;
  });
  const FIRE_RING_FRAMES = [0,1,2,3,4,5].map(i => {
    const img = new Image();
    img.onload = () => loaded++;
    img.onerror = () => { failed = true; loaded++; };
    img.src = `assets/ui/fire_ring/frame_${i}.png`;
    total++;
    return img;
  });
  const FIRE_REFLECT_CHARM_FRAMES = [0,1,2,3,4,5].map(i => {
    const img = new Image();
    img.onload = () => loaded++;
    img.onerror = () => { failed = true; loaded++; };
    img.src = `assets/ui/fire_reflect_charm/frame_${i}.png`;
    total++;
    return img;
  });
  function loadFrameSequence(path, count) {
    return Array.from({ length: count }, (_, i) => {
      const img = new Image();
      img.onload = () => loaded++;
      img.onerror = () => { failed = true; loaded++; };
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
    img.onload = () => loaded++;
    img.onerror = () => { failed = true; loaded++; };
    img.src = `assets/fx/fire_aura/frame_${i}.png`;
    total++;
    return img;
  });
  const BURN_FX_FRAMES = Array.from({length:42}, (_,i) => {
    const img = new Image();
    img.onload = () => loaded++;
    img.onerror = () => { failed = true; loaded++; };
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
      // pickup: wait 1s after drop so player doesn't instantly re-pick
      if ((!d.ownerId || d.ownerId === localPlayerId()) &&
          d.t > (Number.isFinite(d.pickupDelay) ? d.pickupDelay : 1.0)) {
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
    const steps = Math.max(28, Math.round((rrx + rry) * 4));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const px = Math.round(cx + Math.cos(a) * rrx);
      const py = Math.round(cy + Math.sin(a) * rry);
      ctx.fillRect(px - Math.floor(t / 2), py - Math.floor(t / 2), t, t);
    }
  }

  function drawWorldDrops() {
    for (const d of worldDrops) {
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
      for (let i = 0; i < 3; i++) {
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
        ['T\u1ea6M \u0110\u00c1NH', `${ARROW_RANGE}`],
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
        ctx.fillText('X\u00D3A', tx + 22, ty + 40);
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
    ctx.font = '700 22px "Silkscreen", "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillStyle = '#f2ead8';
    ctx.fillText('RUN OVER', x + w / 2, y + 38);
    ctx.font = '400 10px "Silkscreen", "Segoe UI", Tahoma, Arial, sans-serif';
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
      ctx.font = '400 10px "Silkscreen", "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillStyle = '#b7c1d1';
      ctx.fillText(label, x + 28, rowY);
      ctx.textAlign = 'right';
      ctx.font = '700 14px "Silkscreen", "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillStyle = label === 'GOLD EARNED' ? '#ffd86a' : '#d6b46a';
      ctx.fillText(String(value), x + w - 28, rowY);
    });

    ctx.fillStyle = '#d6b46a';
    ctx.fillRect(button.x, button.y, button.w, button.h);
    ctx.fillStyle = '#101827';
    ctx.fillRect(button.x + 3, button.y + 3, button.w - 6, button.h - 6);
    ctx.textAlign = 'center';
    ctx.font = '700 10px "Silkscreen", "Segoe UI", Tahoma, Arial, sans-serif';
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
    drawMerchantWorld();
    drawChestAndCoins();
    drawSpawnBeams();
    drawFireAuras();
    for (const e of enemies) drawEnemy(e);
    for (const g of ghosts) {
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
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = '700 18px "Silkscreen", "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillText('WAVE ' + stageWave, VIEW_W / 2 + 1, 17);
      ctx.fillStyle = '#f2ead8';
      ctx.fillText('WAVE ' + stageWave, VIEW_W / 2, 16);

      // money (top-right, left of minimap)
      ctx.textAlign = 'right';
      ctx.font = '700 12px "Silkscreen", "Segoe UI", Tahoma, Arial, sans-serif';
      const goldX = MINIMAP.x - 12;
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillText('GOLD ' + playerMoney, goldX + 1, 17);
      ctx.fillStyle = '#ffd86a';
      ctx.fillText('GOLD ' + playerMoney, goldX, 16);
      ctx.textAlign = 'center';

      if (stagePhase === 'intermission' || stagePhase === 'merchant') {
        ctx.font = '400 10px "Silkscreen", "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.fillStyle = '#d6b46a';
        ctx.fillText(stagePhase === 'merchant'
          ? 'THƯƠNG NHÂN - TẤT CẢ NGƯỜI CHƠI CẦN SKIP'
          : 'NEXT WAVE IN ' + Math.ceil(Math.max(0, stageTransition)), VIEW_W / 2, 40);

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
        ctx.font = '700 9px "Silkscreen", "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.fillStyle = info.myVoted ? '#fff3c2' : '#f2ead8';
        const label = info.required > 1
          ? (info.myVoted ? `DA SKIP (${info.voted}/${info.required})` : `SKIP (${info.voted}/${info.required})`)
          : (info.myVoted ? 'DA SKIP' : 'SKIP');
        ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
        if (info.required > 1) {
          ctx.font = '400 8px "Segoe UI", Tahoma, Arial, sans-serif';
          ctx.fillStyle = '#c7d3e3';
          ctx.fillText(info.myVoted ? '\u0110ang ch\u1edd ng\u01b0\u1eddi ch\u01a1i kh\u00e1c b\u1ea5m Skip' : 'T\u1ea5t c\u1ea3 ng\u01b0\u1eddi ch\u01a1i c\u1ea7n b\u1ea5m Skip', VIEW_W / 2, b.y + b.h + 12);
        }
      }
      if (poisonRemaining > 0 && playerHealth > 0) {
        ctx.font = '400 9px "Silkscreen", "Segoe UI", Tahoma, Arial, sans-serif';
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
  }

  /* ---------------- loop ---------------- */
  function loop() {
    let last = performance.now(), acc = 0;
    const STEP = 1 / 60;
    let fatalErr = null;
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
        return;
      }
      try {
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
            mageAttackT: active === 'mage' && local.state === 'attack'
              ? Math.max(0, local.t) : 0,
            attackT: local.state === 'attack' ? Math.max(0, local.t) : 0,
            health: playerHealth,
            maxHealth: PLAYER_MAX_HEALTH,
            mode: local.state === 'walk' ? 'walk'
              : local.state === 'dash' ? 'dash'
                : local.state === 'attack' || local.state === 'charge' ? 'attack' : 'idle',
            palette: window.SPRITE_APPEARANCE ? window.SPRITE_APPEARANCE.getPalette() : {},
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
        console.error('GAME LOOP ERROR', err);
        fatalErr = err;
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
    // subtle vignette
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
    ctx.fillText(pendingMenuStart ? 'Dang vao tran...' : 'Dang tai tai nguyen...', w / 2, y + 58);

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
    ctx.fillText(Math.round(pct * 100) + '%', w / 2, barY + barH / 2 + 1);

    if (failed > 0) {
      ctx.fillStyle = '#ff9a9a';
      ctx.font = '12px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillText('Mot so tai nguyen loi, van dang thu tiep tuc...', w / 2, y + panelH - 14);
    }
    ctx.restore();
  }

  window.addEventListener('menu:start', event => {
    const detail = event && event.detail || {};
    if (!gameReady) {
      pendingMenuStart = detail;
      started = true;
      window.MENU_VISIBLE = false;
      drawBootLoading();
      return;
    }
    startGameFromMenu(detail);
  });

  function boot() {
    if (loaded < total) {
      drawBootLoading();
      requestAnimationFrame(boot);
      return;
    }
    if (failed) {
      drawBootLoading();
      ctx.save();
      ctx.setTransform(1,0,0,1,0,0);
      ctx.fillStyle = '#ff5d73';
      ctx.font = '18px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Loi tai asset. Tai lai trang de thu lai.', canvas.width/2, canvas.height/2 + 86);
      ctx.restore();
      return;
    }
    buildHitMasks();
    barSprites();
    ARROW_IMG = makeArrowSprite();
    if (window.SELECTED_HERO) { active = window.SELECTED_HERO; }
    gameReady = true;
    if (pendingMenuStart) {
      const detail = pendingMenuStart;
      pendingMenuStart = null;
      startGameFromMenu(detail);
    } else if (started) {
      startGameMode(window.SELECTED_MODE || 'STAGE CLEARING');
    }
    requestAnimationFrame(loop);
  }
  boot();
})();
