// Menu + Lobby: ưu tiên asset pixel có sẵn, bỏ khung bo tròn/chữ thừa.
(() => {
  const overlay = !!document.getElementById('menu');
  const canvas = document.getElementById(overlay ? 'menu' : 'game');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const APP_VERSION = 'v' + (document.documentElement.dataset.appVersion || '1.0.0');

  // --- Fullscreen: browsers require a user gesture and may reject the initial request. ---
  const fullscreenGate = document.createElement('div');
  fullscreenGate.id = 'fullscreen-gate';
  fullscreenGate.innerHTML = '<div class="fullscreen-gate__panel"><p>Nh\u1EA5n \u0111\u1EC3 ch\u01A1i to\u00E0n m\u00E0n h\u00ECnh</p><button type="button">B\u1EACT TO\u00C0N M\u00C0N H\u00CCNH</button><small>N\u1EBFu tr\u00ECnh duy\u1EC7t kh\u00F4ng h\u1ED7 tr\u1EE3, nh\u1EA5n F11.</small></div>';
  document.body.appendChild(fullscreenGate);
  const fullscreenButton = fullscreenGate.querySelector('button');
  let fullscreenRequest = null;
  let wasFullscreen = false;
  const isTouchDevice = navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches;
  const isAndroidDevice = /Android/i.test(navigator.userAgent || '');
  const isStandalonePwa = !!(window.__PWA_STANDALONE__ ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true);
  const isMobileDevice = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || isTouchDevice;
  if (isTouchDevice) document.documentElement.classList.add('touch-device');
  if (isAndroidDevice) document.documentElement.classList.add('android-device');
  if (isStandalonePwa) document.documentElement.classList.add('pwa-standalone');
  if (isMobileDevice) document.documentElement.classList.add('mobile-device');
  window.__PWA_STANDALONE__ = isStandalonePwa;
  window.__IS_MOBILE_DEVICE__ = isMobileDevice;

  // --- PWA update: auto-update when safe, never interrupt active gameplay. ---
  function initPwaAutoUpdate() {
    if (!('serviceWorker' in navigator)) return;
    let reloading = false;
    let waitingWorker = null;
    const safeToApply = () => {
      // Safe when in menu/lobby/title flow (no active run) or page hidden.
      return !!window.MENU_VISIBLE || document.hidden;
    };
    const applyWaiting = () => {
      if (!waitingWorker) return;
      if (!safeToApply()) return;
      try { waitingWorker.postMessage({ type: 'SKIP_WAITING' }); } catch (_) {}
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return;
      reloading = true;
      // Reload to pick up the new version (only triggered when safe).
      window.location.reload();
    });

    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
      // If an update is already waiting (e.g. opened after deploy), apply only when safe.
      if (reg.waiting) { waitingWorker = reg.waiting; applyWaiting(); }

      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            waitingWorker = reg.waiting || nw;
            applyWaiting(); // will no-op during active gameplay
          }
        });
      });

      // Check for updates when app becomes visible / comes online / returns to menu.
      const check = () => {
        reg.update().then(() => {
          if (reg.waiting) {
            waitingWorker = reg.waiting;
            applyWaiting();
          }
        }).catch((error) => console.warn('PWA update check failed.', error));
      };
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) { check(); applyWaiting(); }
      });
      window.addEventListener('online', check);
      window.addEventListener('focus', applyWaiting);
      window.addEventListener('pageshow', () => { check(); applyWaiting(); });
      // Periodic check. Also re-try applying when gameplay ends (MENU_VISIBLE becomes true).
      setInterval(() => { check(); applyWaiting(); }, 60 * 1000);
      setInterval(() => { if (window.MENU_VISIBLE) applyWaiting(); }, 5000);
      check();
    }).catch((error) => console.error('PWA service worker registration failed.', error));
  }
  initPwaAutoUpdate();
  let landscapeLockUnavailable = false;
  const rotatePrompt = document.createElement('div');
  rotatePrompt.id = 'rotate-prompt';
  rotatePrompt.innerHTML = '<div class="rotate-prompt__panel"><p>Vui lòng xoay điện thoại ngang</p><button type="button">THỬ XOAY NGANG</button><small>Nếu máy không tự xoay, hãy bật Tự động xoay rồi xoay ngang thiết bị.</small></div>';
  document.body.appendChild(rotatePrompt);
  const rotateButton = rotatePrompt.querySelector('button');

  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement);
  }

  function ensureFullscreen(showGateOnFail = false) {
    if (isFullscreen()) {
      fullscreenGate.classList.remove('is-visible');
      return Promise.resolve(true);
    }
    if (fullscreenRequest) return fullscreenRequest;
    const el = document.documentElement;
    const fn = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
    if (!fn) {
      // iOS Safari (especially iPhone) often has no Fullscreen API on normal elements.
      // Best-effort fallback: scroll to hide bars; orientation lock handled separately.
      try { window.scrollTo(0, 1); } catch (_) {}
      if (showGateOnFail) fullscreenGate.classList.add('is-visible');
      return Promise.resolve(false);
    }
    try {
      const request = fn.call(el, { navigationUI: 'hide' });
      fullscreenRequest = Promise.resolve(request).then(() => {
        fullscreenGate.classList.remove('is-visible');
        try { window.scrollTo(0, 1); } catch (_) {}
        return true;
      }).catch(() => {
        try { window.scrollTo(0, 1); } catch (_) {}
        if (showGateOnFail) fullscreenGate.classList.add('is-visible');
        return false;
      }).finally(() => { fullscreenRequest = null; });
      return fullscreenRequest;
    } catch {
      if (showGateOnFail) fullscreenGate.classList.add('is-visible');
      return Promise.resolve(false);
    }
  }
  async function lockLandscape() {
    const orientation = window.screen && window.screen.orientation;
    if (!isTouchDevice || landscapeLockUnavailable || !orientation || typeof orientation.lock !== 'function') return false;
    try {
      await orientation.lock('landscape');
      return true;
    } catch (error) {
      landscapeLockUnavailable = true;
      console.warn('Could not lock landscape orientation.', error);
      return false;
    }
  }
  async function requestLandscape() {
    if (isStandalonePwa && !isAndroidDevice) {
      await lockLandscape();
      return;
    }
    const fullscreen = await ensureFullscreen(!isTouchDevice || isAndroidDevice);
    if (fullscreen) await lockLandscape();
    else {
      // iPhone Safari fallback: no real fullscreen API, but still try orientation lock + hide bars.
      await lockLandscape();
      try { window.scrollTo(0, 1); } catch (_) {}
      // Keep gate for users who need manual action, but don't block gameplay.
    }
  }
  fullscreenButton.addEventListener('click', async () => {
    if (await ensureFullscreen(true)) await lockLandscape();
  });
  rotateButton.addEventListener('click', requestLandscape);
  document.addEventListener('fullscreenchange', () => {
    if (isFullscreen()) {
      wasFullscreen = true;
      fullscreenGate.classList.remove('is-visible');
    } else if (wasFullscreen) {
      // In installed PWA there is no browser fullscreen to recover; don't nag.
      if (!isStandalonePwa) fullscreenGate.classList.add('is-visible');
    }
  });
  // Auto-try on load; browsers usually block this, so fail silently then retry on first gesture.
  if (!isStandalonePwa && !isTouchDevice) ensureFullscreen(false);
  const nudgeMobileViewport = () => {
    try { window.scrollTo(0, 1); } catch (_) {}
    updateSocialViewport();
  };
  window.addEventListener('pointerdown', e => {
    if (isTouchDevice) {
      if (!rotatePrompt.contains(e.target)) requestLandscape();
      nudgeMobileViewport();
    } else if (!isFullscreen()) {
      ensureFullscreen(false);
    }
  }, { passive: true });
  window.addEventListener('keydown', () => { if (!isFullscreen()) ensureFullscreen(false); }, { passive: true });

  // Prevent mobile browser/PWA "rubber band" scroll during gameplay.
  if (isMobileDevice) {
    document.addEventListener('touchmove', (e) => {
      if (e.target && e.target.closest && e.target.closest('#social-dialog input, #social-dialog textarea')) return;
      e.preventDefault();
    }, { passive: false });
    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  }

  // --- Social dialog (name / invite / join) ---
  const socialDialog = document.createElement('div');
  socialDialog.id = 'social-dialog';
  socialDialog.innerHTML = `
    <div class="social-dialog__panel">
      <h2></h2>
      <p class="social-dialog__message"></p>
      <div class="social-dialog__fields">
        <label></label>
        <input type="text" autocomplete="off" spellcheck="false" />
        <div class="social-dialog__error"></div>
      </div>
      <div class="social-dialog__actions">
        <button type="button" class="social-dialog__cancel">HỦY</button>
        <button type="button" class="social-dialog__submit">OK</button>
      </div>
    </div>`;
  document.body.appendChild(socialDialog);
  const socialTitle = socialDialog.querySelector('h2');
  const socialMessage = socialDialog.querySelector('.social-dialog__message');
  const socialFields = socialDialog.querySelector('.social-dialog__fields');
  const socialLabel = socialDialog.querySelector('label');
  const socialInput = socialDialog.querySelector('input');
  const socialError = socialDialog.querySelector('.social-dialog__error');
  const socialCancel = socialDialog.querySelector('.social-dialog__cancel');
  const socialSubmit = socialDialog.querySelector('.social-dialog__submit');
  let socialResolve = null;
  let socialMode = 'input';
  let socialViewportFrame = 0;

  function updateSocialViewport() {
    if (socialViewportFrame) return;
    socialViewportFrame = requestAnimationFrame(() => {
      socialViewportFrame = 0;
      const viewport = window.visualViewport;
      if (!viewport) return;
      document.documentElement.style.setProperty('--visual-viewport-height', `${viewport.height}px`);
      document.documentElement.style.setProperty('--visual-viewport-width', `${viewport.width}px`);
      document.documentElement.style.setProperty('--visual-viewport-top', `${viewport.offsetTop}px`);
      document.documentElement.style.setProperty('--visual-viewport-left', `${viewport.offsetLeft}px`);
    });
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', updateSocialViewport);
    window.visualViewport.addEventListener('scroll', updateSocialViewport);
    updateSocialViewport();
  }
  window.addEventListener('orientationchange', () => setTimeout(nudgeMobileViewport, 60));
  window.addEventListener('resize', () => setTimeout(nudgeMobileViewport, 60));

  function closeSocialDialog(value) {
    if (!socialDialog.classList.contains('is-visible') && !socialResolve) return;
    socialDialog.classList.remove('is-visible');
    const resolve = socialResolve;
    socialResolve = null;
    if (resolve) resolve(value);
  }

  function askSocialInput({ title, message, label, placeholder = '', initial = '', submit = 'OK' }) {
    socialMode = 'input';
    socialTitle.textContent = title || '';
    socialMessage.textContent = message || '';
    socialLabel.textContent = label || '';
    socialInput.placeholder = placeholder || '';
    socialInput.value = initial || '';
    socialError.textContent = '';
    socialFields.style.display = '';
    socialCancel.textContent = 'HỦY';
    socialSubmit.textContent = submit || 'OK';
    socialDialog.classList.add('is-visible');
    setTimeout(() => {
      socialInput.focus();
      socialInput.select();
      if (typeof socialInput.scrollIntoView === 'function') {
        socialInput.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }, 0);
    return new Promise(resolve => { socialResolve = resolve; });
  }

  function askSocialConfirmation({ title, message, accept = 'CHẤP NHẬN', cancel = 'HỦY' }) {
    socialMode = 'confirm';
    socialTitle.textContent = title || '';
    socialMessage.textContent = message || '';
    socialFields.style.display = 'none';
    socialError.textContent = '';
    socialCancel.textContent = cancel;
    socialSubmit.textContent = accept;
    socialDialog.classList.add('is-visible');
    socialSubmit.focus();
    return new Promise(resolve => { socialResolve = resolve; });
  }

  socialCancel.addEventListener('click', () => closeSocialDialog(socialMode === 'confirm' ? false : null));
  socialSubmit.addEventListener('click', () => {
    if (socialMode === 'confirm') return closeSocialDialog(true);
    const value = socialInput.value.normalize('NFKC').trim();
    if (!value) { socialError.textContent = 'Vui lòng nhập giá trị.'; socialInput.focus(); return; }
    closeSocialDialog(value);
  });
  socialInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); socialSubmit.click(); }
  });
  socialDialog.addEventListener('keydown', e => e.stopPropagation());
  const bg = new Image(); bg.src = 'assets/menu/00-background.png';
  const lobbyBg = new Image(); lobbyBg.src = 'assets/menu/background-lobby.png';
  const plat = new Image(); plat.src = 'assets/menu/foreground-stone-platform.png';
  const mono = new Image(); mono.src = 'assets/menu/glowing-rune-monolith.png';
  const logoTitle = new Image(); logoTitle.src = 'assets/menu/menu-title.png';
  const playImg = new Image(); playImg.src = 'assets/menu/play-button.png';

  const ui = {
    logo: Object.assign(new Image(), { src: 'assets/menu/ui/logo-project-overbreak.png' }),
    start: Object.assign(new Image(), { src: 'assets/menu/ui/start-button.png' }),
    badge: Object.assign(new Image(), { src: 'assets/menu/ui/badge-leader.png' }),
    character: Object.assign(new Image(), { src: 'assets/menu/ui/btn-character.png' }),
    modeHd: Object.assign(new Image(), { src: 'assets/menu/ui/btn-mode-hd.png' }),
    outfit: Object.assign(new Image(), { src: 'assets/menu/ui/btn-outfit.png' }),
    chest: Object.assign(new Image(), { src: 'assets/menu/ui/btn-chest.png' }),
    inv: Object.assign(new Image(), { src: 'assets/menu/ui/btn-inventory.png' }),
    train: Object.assign(new Image(), { src: 'assets/menu/ui/btn-training.png' }),
  };

  const modePanels = [
    'panel_select_mode_1_stage_clearing.png',
    'panel_select_mode_2_boss_rush.png',
    'panel_select_mode_3_guild_trials.png',
    'panel_select_mode_4_endless_tower.png',
  ].map(name => Object.assign(new Image(), { src: 'assets/menu/ui/' + name }));

  const modes = [
    { key: 'stage',  name: 'STAGE CLEARING' },
    { key: 'boss',   name: 'BOSS RUSH' },
    { key: 'guild',  name: 'GUILD TRIALS' },
    { key: 'tower',  name: 'ENDLESS TOWER' },
  ];

  const BW = 2672, BH = 1488, PAD = 8;
  const sx = W / BW, sy = H / BH;
  const Pm = {
    plat: { x: 569, y: 1175, w: 1541, h: 313 },
    mono: { x: 1048, y: 143, w: 583, h: 1153 },
    play: { x: 1067, y: 1263, w: 544, h: 161 },
  };
  const rect = r => ({ x: r.x * sx, y: r.y * sy, w: r.w * sx, h: r.h * sy });
  const Rm = { plat: rect(Pm.plat), mono: rect(Pm.mono), play: rect(Pm.play) };
  const titlePlayRect = () => isTouchDevice
    ? { ...Rm.play, y: canvasViewport().bottom - Rm.play.h - 18 }
    : Rm.play;

  const M = window.SPRITE_MANIFEST, A = window.ARCHER_MANIFEST;
  const mageStaffIdle = Object.assign(new Image(), { src: 'assets/sprites/mage/staff.png' });
  const axeIdle = Object.assign(new Image(), { src: 'assets/sprites/axe/axe.png' });
  const charImgs = {};
  function preloadManifest(manifest, prefix) {
    if (!manifest) return;
    for (const dir of manifest.anims.idle.frames) {
      for (const layer of ['body', 'coat', 'belt', 'head', 'weapon']) {
        const k = prefix + ':' + dir + '/' + layer;
        if (charImgs[k]) continue;
        const img = new Image();
        img.src = dir + '/' + layer + '.png';
        charImgs[k] = img;
      }
    }
    const restWeaponKey = prefix + ':' + manifest.restWeapon + '/weapon';
    if (!charImgs[restWeaponKey]) {
      const img = new Image();
      img.src = manifest.restWeapon + '/weapon.png';
      charImgs[restWeaponKey] = img;
    }
  }
  preloadManifest(M, 's');
  preloadManifest(A, 'a');

  let pixelFontReady = true;
  // UI uses Vietnamese-safe fonts; Silkscreen is optional decorative only.
  if (document.fonts && document.fonts.load) {
    document.fonts.load('700 12px "Silkscreen"').catch(() => {});
  }

  const imgs = [bg, lobbyBg, plat, mono, logoTitle, playImg, mageStaffIdle, axeIdle,
    ...Object.values(ui), ...modePanels, ...Object.values(charImgs)];
  let ready = 0;
  imgs.forEach(img => {
    if (img.complete) { ready++; return; }
    img.addEventListener('load', () => { ready++; }, { once: true });
    img.addEventListener('error', () => { ready++; }, { once: true });
  });
  const loaded = () => ready >= imgs.length && pixelFontReady;

  let mx = W / 2, my = H / 2, ox = 0, oy = 0;
  let hover = null, press = null, running = true;
  let screen = 'title';
  let selected = window.SELECTED_HERO || 'swordsman';
  let modeKey = 'stage';
  window.SELECTED_MODE = 'STAGE CLEARING';
  let modeOpen = false;
  let characterOpen = false;
  let characterDetail = selected;
  let characterScrollX = 0;
  let characterDetailStarted = 0;
  let characterPointer = null;
  let outfitOpen = false;
  let activeNav = 'character';
  let notif = 'Sảnh đã sẵn sàng.';
  let playerName = '';
  let onlinePromise = null;
  try { playerName = localStorage.getItem('swordsman.player-name') || localStorage.getItem('sw_player_name') || ''; } catch (_) {}
  const inviteQueue = [];
  let invitePromptActive = false;
  let inviteDialogActive = false;
  let pendingInviteGameStart = null;

  const colorOptions = {
    coat: ['#5579b8', '#b64f58', '#548b69', '#bd9144'],
    belt: ['#956341', '#565b68', '#8a4c91', '#497d89'],
  };
  const colorLabels = { coat: 'ÁO CHOÀNG', belt: 'DÂY NỊT', hand: 'GĂNG TAY', shoe: 'GIÀY' };
  let outfitColors = { ...window.SPRITE_APPEARANCE.defaults };
  try {
    const savedColors = JSON.parse(localStorage.getItem('swordsman.outfit') || 'null');
    if (savedColors && typeof savedColors === 'object') {
      for (const key of Object.keys(colorOptions)) {
        if (colorOptions[key].includes(savedColors[key])) outfitColors[key] = savedColors[key];
      }
    }
  } catch (error) {
    console.error('Unable to read saved outfit colors.', error);
  }
  window.SPRITE_APPEARANCE.setPalette(outfitColors);
  window.SELECTED_COLORS = { ...outfitColors };

  const C = {
    text: '#f2ead8', muted: '#b9ab8f', dim: '#7f7664',
    gold: '#d6b46a', line: 'rgba(214,180,106,.22)',
    panel: 'rgba(14,18,28,.62)',
  };
  const F = {
    xs: '11px "Segoe UI", Tahoma, Arial, sans-serif',
    sm: '12px "Segoe UI", Tahoma, Arial, sans-serif',
    ui: '13px "Segoe UI", Tahoma, Arial, sans-serif',
    title: '700 20px "Segoe UI", Tahoma, Arial, sans-serif',
    name: '700 24px "Segoe UI", Tahoma, Arial, sans-serif',
    party: '700 13px "Segoe UI", Tahoma, Arial, sans-serif',
  };
  const chars = {
    swordsman: {
      name: 'KIẾM SĨ', cls: 'Swordsman', lv: 12, rank: 'BẬC I', role: 'Cận chiến, đánh nhanh',
      stats: [
        { header: 'CƠ BẢN' },
        { label: 'DI CHUYỂN', value: '240' },
        { label: 'SÁT THƯƠNG CƠ BẢN', value: '1' },
        { label: 'TẦM ĐÁNH', value: 'Cận chiến' },
        { label: 'TỐC ĐỘ ĐÁNH', value: '0.79s / đòn' },
        { label: 'TỈ LỆ CHÍ MẠNG', value: '10%' },
        { header: 'NỘI TẠI' },
        { desc: [
          'Dồn lực càng lâu, nhát chém càng nặng và uy lực hơn.',
          'Tích lực 100% (1.75s): ×2 sát thương,',
          '+10% tỉ lệ chí mạng (→20%).',
        ] },
      ],
      manifest: M, prefix: 's',
    },
    archer: {
      name: 'CUNG THỦ', cls: 'Archer', lv: 11, rank: 'BẬC I', role: 'Tầm xa, cơ động',
      stats: [
        { header: 'CƠ BẢN' },
        { label: 'DI CHUYỂN', value: '300' },
        { label: 'SÁT THƯƠNG CƠ BẢN', value: '1' },
        { label: 'TẦM BẮN', value: '320' },
        { label: 'TỐC ĐỘ ĐÁNH', value: '1.1s / đòn' },
        { label: 'TỈ LỆ CHÍ MẠNG', value: '10%' },
        { header: 'NỘI TẠI' },
        { desc: [
          'Kéo cung càng lâu, mũi tên bay càng xa, nhanh và mạnh hơn.',
          'Tích lực 100% (1.75s): ×1.5 sát thương, tầm 900,',
          '+10% tỉ lệ chí mạng (→20%), xuyên 30%.',
        ] },
      ],
      manifest: A, prefix: 'a',
    },
    mage: {
      name: 'PHÁP SƯ', cls: 'Mage', lv: 10, rank: 'BẬC I', role: 'Tầm xa, sát thương phép',
      stats: [
        { header: 'CƠ BẢN' },
        { label: 'DI CHUYỂN', value: '240' },
        { label: 'SÁT THƯƠNG CƠ BẢN', value: '2.5' },
        { label: 'TẦM BẮN', value: '700' },
        { label: 'TỐC ĐỘ ĐÁNH', value: '2.0s / đòn' },
        { label: 'TỈ LỆ CHÍ MẠNG', value: '10%' },
        { header: 'NỘI TẠI' },
        { desc: [
          'Bắn cầu năng lượng theo hướng ngắm.',
          'Không tích lực; sát thương cao,',
          'nhưng tốc độ đánh chậm.',
        ] },
      ],
      manifest: M, prefix: 's',
    },
    axeman: {
      name: 'CHIẾN BINH RÌU', cls: 'Axeman', lv: 12, rank: 'BẬC I', role: 'Cận chiến, uy lực',
      stats: [
        { header: 'CƠ BẢN' },
        { label: 'DI CHUYỂN', value: '240' },
        { label: 'SÁT THƯƠNG CƠ BẢN', value: '1' },
        { label: 'TẦM ĐÁNH', value: 'Cận chiến' },
        { label: 'TỐC ĐỘ ĐÁNH', value: '0.79s / đòn' },
        { label: 'TỈ LỆ CHÍ MẠNG', value: '25%' },
        { header: 'NỘI TẠI' },
        { desc: [
          'Tỉ lệ chí mạng 25% (tích lực đầy 35%).',
          '10% cơ hội rỉ máu; gây 20% sát thương',
          'mỗi 0,5s trong 3s, không cộng dồn.',
        ] },
      ],
      manifest: M, prefix: 's',
    },
  };

  function heroLabel(hero) {
    return hero === 'archer' ? 'CUNG THỦ'
      : hero === 'mage' ? 'PHÁP SƯ'
        : hero === 'axeman' ? 'CHIẾN BINH RÌU' : 'KIẾM SĨ';
  }
  function heroInitial(hero) {
    return hero === 'archer' ? 'A'
      : hero === 'mage' ? 'M'
        : hero === 'axeman' ? 'R' : 'S';
  }

  if (overlay) window.MENU_VISIBLE = true;

  function canvasViewport() {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / W;
    const scaleY = rect.height / H;
    if (!scaleX || !scaleY) return { rect, scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0, right: W, bottom: H };
    return {
      rect, scaleX, scaleY, offsetX: 0, offsetY: 0, right: W, bottom: H,
    };
  }
  const pointer = e => {
    const view = canvasViewport();
    return {
      x: view.offsetX + (e.clientX - view.rect.left) / view.scaleX,
      y: view.offsetY + (e.clientY - view.rect.top) / view.scaleY,
    };
  };
  const inR = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  const hitR = (p, r, padX = 10, padY = 10) => inR(p, isTouchDevice
    ? { x: r.x - padX, y: r.y - padY, w: r.w + padX * 2, h: r.h + padY * 2 }
    : r);

  function pxPanel(x, y, w, h, fill = C.panel, border = C.line) {
    ctx.save();
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
    ctx.fillStyle = 'rgba(214,180,106,.55)';
    [[x, y], [x + w - 2, y], [x, y + h - 2], [x + w - 2, y + h - 2]].forEach(([cx, cy]) => ctx.fillRect(cx, cy, 2, 2));
    ctx.restore();
  }



  const navItems = [
    { id: 'character', icon: ui.character },
    { id: 'mode', icon: ui.modeHd || ui.mode },
    { id: 'outfit', icon: ui.outfit },
    { id: 'chest', icon: ui.chest },
    { id: 'inv', icon: ui.inv },
    { id: 'train', icon: ui.train },
  ];
  function canSelectMode() {
    const mp = window.MULTIPLAYER;
    const room = mp && mp.room;
    return !room || !Array.isArray(room.players) || room.players.length < 2 ||
      room.ownerId === mp.playerId;
  }
  function visibleNavItems() {
    return canSelectMode() ? navItems : navItems.filter(item => item.id !== 'mode');
  }

  const UI = {
    nav: i => {
      if (!isTouchDevice) return { x: 18, y: 118 + i * 62, w: 56, h: 56 };
      const view = canvasViewport();
      const top = view.offsetY + 10;
      const size = Math.max(44, Math.min(64, (view.bottom - top - 10 - 40) / 6));
      return { x: view.offsetX + 14, y: top + i * (size + 8), w: size, h: size };
    },
    get start() {
      const view = canvasViewport();
      return {
        x: isTouchDevice ? view.right - 246 : 714,
        y: isTouchDevice ? view.bottom - 82 : 450,
        w: 208, h: 74,
      };
    },
    get party() {
      return {
        x: isTouchDevice ? canvasViewport().right - 226 : W - 226,
        y: 100, w: 212, h: 292,
      };
    },
    pickS: { x: W / 2 - 250, y: H / 2 - 40, w: 60, h: 120 },
    pickA: { x: W / 2 + 190, y: H / 2 - 40, w: 60, h: 120 },
  };
  const modePanelRect = { x: W / 2 - 372, y: H / 2 - 150, w: 744, h: 300 };
  const modeRects = () => modes.map((_, i) => {
    const gap = 14;
    const totalW = 744;
    const w = Math.floor((totalW - gap * 3) / 4);
    return { x: modePanelRect.x + i * (w + gap), y: modePanelRect.y, w, h: 300 };
  });
  const partyInviteRects = () => [1, 2, 3].map(i => ({
    x: UI.party.x + (isTouchDevice ? 106 : 118),
    y: UI.party.y + 49 + i * 50 + (isTouchDevice ? 6 : 12),
    w: isTouchDevice ? 92 : 76,
    h: isTouchDevice ? 32 : 20,
  }));
  const joinRoomRect = isTouchDevice
    ? { x: UI.party.x + 8, y: UI.party.y + 256, w: 84, h: 32 }
    : { x: UI.party.x + 12, y: UI.party.y + 266, w: 72, h: 18 };
  const copyRoomRect = isTouchDevice
    ? { x: UI.party.x + 100, y: UI.party.y + 256, w: 104, h: 32 }
    : { x: UI.party.x + 92, y: UI.party.y + 266, w: 110, h: 18 };
  const modeCloseRect = { x: 904, y: 194, w: 26, h: 26 };
  const characterModalRect = { x: 70, y: 74, w: 820, h: 392 };
  const characterStripRect = { x: 92, y: 145, w: 300, h: 274 };
  const characterDetailBaseRect = { x: 430, y: 142, w: 438, h: 278 };
  const characterCloseRect = { x: 856, y: 84, w: 26, h: 26 };
  const characterCards = Object.keys(chars).map((key, index) => ({ key, index }));
  const CHARACTER_CARD_W = 160, CHARACTER_CARD_GAP = 12;
  function characterCardRows() { return characterCards.length > 2 ? 2 : 1; }
  function characterCardHeight() {
    const rows = characterCardRows();
    return Math.min(170, Math.floor((characterStripRect.h - 16 - (rows - 1) * CHARACTER_CARD_GAP) / rows));
  }
  function characterCardRect(index) {
    const rows = characterCardRows();
    const height = characterCardHeight();
    return {
      x: characterStripRect.x + 8 + Math.floor(index / rows) * (CHARACTER_CARD_W + CHARACTER_CARD_GAP) - characterScrollX,
      y: characterStripRect.y + 8 + (index % rows) * (height + CHARACTER_CARD_GAP) +
        (rows === 1 ? (characterStripRect.h - 16 - height) / 2 : 0),
      w: CHARACTER_CARD_W,
      h: height,
    };
  }
  function maxCharacterScroll() {
    const columns = Math.ceil(characterCards.length / characterCardRows());
    const contentWidth = 16 + columns * (CHARACTER_CARD_W + CHARACTER_CARD_GAP) - CHARACTER_CARD_GAP;
    return Math.max(0, contentWidth - characterStripRect.w);
  }
  function characterDetailOffset() {
    const progress = Math.max(0, Math.min(1, (performance.now() - characterDetailStarted) / 220));
    return Math.round((1 - progress) * 28);
  }
  function characterDetailRect() {
    return { ...characterDetailBaseRect, x: characterDetailBaseRect.x + characterDetailOffset() };
  }
  function characterSelectButtonRect() {
    const panel = characterDetailRect();
    return { x: panel.x + 232, y: panel.y + 228, w: 180, h: 34 };
  }
  function showCharacterDetails(key) {
    if (!chars[key]) return;
    characterDetail = key;
    characterDetailStarted = performance.now();
  }
  function confirmCharacterSelection() {
    selected = characterDetail;
    window.SELECTED_HERO = selected;
    characterOpen = false;
    characterPointer = null;
    window.MULTIPLAYER.setProfile(selected, outfitColors);
    notif = 'Đã chọn ' + chars[selected].name + '.';
  }
  const outfitPanel = { x: 168, y: 104, w: 624, h: 300 };
  const outfitCloseRect = { x: 758, y: 110, w: 26, h: 26 };
  const outfitColorRects = () => Object.keys(colorOptions).flatMap((key, row) =>
    colorOptions[key].map((color, column) => ({
      key,
      color,
      x: outfitPanel.x + 24 + column * 42,
      y: 220 + row * 64,
      w: 30,
      h: 30,
    }))
  );
  function currentMode() { return modes.find(m => m.key === modeKey) || modes[0]; }

  function launchGame(modeOverride) {
    if (!running) return;
    if (isAndroidDevice && !isStandalonePwa) requestLandscape();
    running = false;
    const requestedMode = typeof modeOverride === 'string' && modeOverride.trim()
      ? modeOverride.trim().toUpperCase() : currentMode().name;
    const modeEntry = modes.find(candidate =>
      candidate.name === requestedMode || candidate.key.toUpperCase() === requestedMode);
    const mode = modeEntry ? modeEntry.name : 'STAGE CLEARING';
    window.MENU_VISIBLE = false;
    window.SELECTED_HERO = selected;
    window.SELECTED_MODE = mode;
    window.SELECTED_COLORS = { ...outfitColors };
    canvas.style.display = 'none';
    if (overlay) document.getElementById('game').style.display = '';
    window.dispatchEvent(new CustomEvent('menu:start', {
      detail: { hero: selected, mode }
    }));
    if (!overlay) location.href = 'index.html';
  }

  function returnToLobby() {
    screen = 'lobby';
    running = true;
    window.MENU_VISIBLE = true;
    canvas.style.display = '';
    if (overlay) document.getElementById('game').style.display = 'none';
    notif = 'Đã trở về sảnh chờ.';
    requestAnimationFrame(loop);
  }

  window.addEventListener('game:back-to-lobby', () => {
    if (window.STAGE_SUMMARY_ACTIVE) return;
    returnToLobby();
  });

  function playerPalette() {
    return window.SPRITE_APPEARANCE && window.SPRITE_APPEARANCE.getPalette ? window.SPRITE_APPEARANCE.getPalette() : { ...outfitColors };
  }

  function ensureOnline() {
    if (onlinePromise) return onlinePromise;
    onlinePromise = (async () => {
      const mp = window.MULTIPLAYER;
      if (!mp) { notif = 'Multiplayer chưa sẵn sàng.'; return false; }
      if (mp.connected) {
        if (!mp.room) {
          try { await mp.createRoom(); } catch (e) { /* may already be in room */ }
        }
        mp.setProfile(selected, playerPalette());
        return true;
      }
      let name = playerName || '';
      try { name = name || localStorage.getItem('swordsman.player-name') || localStorage.getItem('sw_player_name') || ''; } catch (_) {}
      if (!/^[\p{L}\p{N}_ -]{2,16}$/u.test(name)) {
        const entered = await askSocialInput({
          title: 'TÊN NHÂN VẬT',
          message: 'Tên này sẽ hiển thị trong sảnh và dùng để bạn bè mời bạn vào phòng P2P.',
          label: 'TÊN HIỂN THỊ (2-16 KÝ TỰ)',
          placeholder: 'Nhập tên nhân vật',
          initial: name || 'Player',
          submit: 'KẾT NỐI',
        });
        if (!entered) return false;
        name = entered;
      }
      try {
        await mp.connect(name, selected, playerPalette());
        playerName = mp.playerName || name;
        try {
          localStorage.setItem('swordsman.player-name', playerName);
          localStorage.setItem('sw_player_name', playerName);
        } catch (_) {}
        if (!mp.room) await mp.createRoom();
        mp.setProfile(selected, playerPalette());
        notif = 'Online: ' + playerName;
        return true;
      } catch (err) {
        notif = err && err.message ? err.message : 'Không kết nối được multiplayer.';
        return false;
      }
    })().finally(() => { onlinePromise = null; });
    return onlinePromise;
  }

  async function startGame() {
    if (onlinePromise) await onlinePromise;
    const mp = window.MULTIPLAYER;
    if (mp && mp.connected && mp.room) {
      try {
        if (mp.room.ownerId === mp.playerId) {
          await mp.startGame(currentMode().name);
          launchGame(currentMode().name);
        } else {
          notif = 'Chờ chủ phòng bắt đầu.';
        }
      } catch (error) {
        notif = error && error.message ? error.message : 'Không thể bắt đầu.';
      }
      return;
    }
    // Chơi đơn.
    launchGame();
  }

  async function invitePlayerDialog(initial = '') {
    if (inviteDialogActive) return;
    inviteDialogActive = true;
    try {
      let name = initial;
      const ok = await ensureOnline();
      if (!ok) return;
      while (true) {
        if (!name) {
          name = await askSocialInput({
            title: 'MỜI NGƯỜI CHƠI',
            message: 'Người chơi cần đang mở game và dùng đúng tên này. Dữ liệu truyền trực tiếp P2P.',
            label: 'TÊN NGƯỜI CHƠI',
            placeholder: 'Nhập tên bạn bè',
            submit: 'GỬI LỜI MỜI',
          });
        }
        if (!name) return;
        try {
          await window.MULTIPLAYER.invitePlayer(name);
          notif = 'Đã gửi lời mời đến ' + name + '.';
          return;
        } catch (error) {
          name = await askSocialInput({
            title: 'KHÔNG GỬI ĐƯỢC LỜI MỜI',
            message: error.message,
            label: 'TÊN NGƯỜI CHƠI',
            placeholder: 'Nhập tên bạn bè',
            initial: name,
            submit: 'THỬ LẠI',
          });
        }
      }
    } finally {
      inviteDialogActive = false;
    }
  }

  async function joinRoomDialog(initial = '') {
    let code = initial;
    const ok = await ensureOnline();
    if (!ok) return;
    while (true) {
      if (!code) {
        code = await askSocialInput({
        title: 'VÀO PHÒNG',
        message: 'Nhập mã phòng bạn bè đã chia sẻ.',
        label: 'MÃ PHÒNG',
        placeholder: 'Mã phòng P2P',
        submit: 'VÀO PHÒNG',
        });
      }
      if (!code) return;
      try {
        await window.MULTIPLAYER.joinRoom(code);
        notif = 'Đã kết nối với phòng.';
        if (window.MULTIPLAYER.room && window.MULTIPLAYER.room.started) {
          launchGame(window.MULTIPLAYER.room.mode);
        }
        return;
      } catch (error) {
        code = await askSocialInput({
          title: 'KHÔNG VÀO ĐƯỢC PHÒNG',
          message: error.message,
          label: 'MÃ PHÒNG',
          placeholder: 'Mã phòng P2P',
          initial: name,
          submit: 'THỬ LẠI',
        });
      }
    }
  }

  async function copyRoomCode() {
    const mp = window.MULTIPLAYER;
    if (!mp || !mp.connected || !mp.room) {
      const ok = await ensureOnline();
      if (!ok) return;
    }
    const code = window.MULTIPLAYER && window.MULTIPLAYER.room && window.MULTIPLAYER.room.code;
    if (!code) {
      notif = 'Chưa có mã phòng.';
      return;
    }
    try {
      await navigator.clipboard.writeText(code);
      notif = 'Đã sao chép mã phòng.';
    } catch (error) {
      console.error('Unable to copy the room code.', error);
      notif = 'Mã phòng: ' + code;
    }
  }

  async function enterLobby() {
    let name = playerName || '';
    let replacementName = null;
    try { name = name || localStorage.getItem('swordsman.player-name') || localStorage.getItem('sw_player_name') || ''; } catch (_) {}
    while (true) {
      let onlineError = '';
      const entered = replacementName === null
        ? await askSocialInput({
          title: 'TÊN NHÂN VẬT',
          message: 'Nhập tên để hiển thị trong sảnh. Tên cần duy nhất để bạn bè có thể tìm và mời bạn.',
          label: 'TÊN HIỂN THỊ (2-16 KÝ TỰ)',
          placeholder: 'Nhập tên nhân vật',
          initial: name || '',
          submit: 'VÀO SẢNH',
        })
        : replacementName;
      replacementName = null;
      if (entered === null) return;
      name = entered.trim();
      if (!/^[\p{L}\p{N}_ -]{2,16}$/u.test(name)) {
        notif = 'Tên không hợp lệ (2-16 ký tự).';
        continue;
      }

      const mp = window.MULTIPLAYER;
      if (mp && !mp.connected) {
        notif = 'Đang kiểm tra tên và kết nối để nhận lời mời...';
        try {
          await mp.connect(name, selected, playerPalette());
        } catch (error) {
          if (error && error.code === 'name_taken') {
            replacementName = await askSocialInput({
              title: 'TÊN ĐÃ ĐƯỢC SỬ DỤNG',
              message: 'Tên này đang được người khác dùng. Hãy chọn một tên khác.',
              label: 'TÊN HIỂN THỊ (2-16 KÝ TỰ)',
              placeholder: 'Nhập tên khác',
              initial: name,
              submit: 'THỬ TÊN NÀY',
            });
            if (replacementName === null) return;
            continue;
          }
          onlineError = error && error.message ? error.message : 'Lỗi kết nối.';
        }
      }

      playerName = mp && mp.connected ? mp.playerName : name;
      try {
        localStorage.setItem('swordsman.player-name', playerName);
        localStorage.setItem('sw_player_name', playerName);
      } catch (_) {}
      if (mp && mp.connected) {
        mp.setProfile(selected, playerPalette());
        notif = 'Đang trực tuyến với tên ' + playerName + '; bạn bè có thể mời bạn.';
      }
      screen = 'lobby';
      modeOpen = characterOpen = outfitOpen = false;
      hover = press = null;
      if (!mp || !mp.connected) {
        notif = onlineError
          ? `Chưa kết nối online: ${onlineError} Bạn bè chưa thể mời bạn.`
          : 'Chào ' + playerName + '! Đang ngoại tuyến.';
      }
      return;
    }
  }

  async function processInviteQueue() {
    if (invitePromptActive) return;
    invitePromptActive = true;
    try {
      while (inviteQueue.length) {
        const invitation = inviteQueue.shift();
        pendingInviteGameStart = null;
        const accepted = await askSocialConfirmation({
          title: 'LỜI MỜI VÀO PHÒNG',
          message: (invitation.from && invitation.from.name ? invitation.from.name : 'Người chơi') + ' mời bạn vào phòng. Kết nối sẽ truyền trực tiếp P2P.',
          accept: 'CHẤP NHẬN',
          cancel: 'HỦY',
        });
        try {
          if (accepted) {
            await window.MULTIPLAYER.acceptInvite(invitation.roomCode, invitation.invitationId);
            screen = 'lobby';
            notif = 'Đã vào phòng.';
            const room = window.MULTIPLAYER.room;
            const startMessage = pendingInviteGameStart;
            pendingInviteGameStart = null;
            if ((room && room.started) || startMessage) {
              const mode = (startMessage && startMessage.room && startMessage.room.mode) ||
                (room && room.mode);
              launchGame(mode);
            }
          } else {
            pendingInviteGameStart = null;
            await window.MULTIPLAYER.declineInvite(invitation.invitationId);
          }
        } catch (error) {
          notif = error && error.message ? error.message : 'Không xử lý được lời mời.';
        }
      }
    } finally {
      invitePromptActive = false;
    }
  }

  window.addEventListener('multiplayer:event', event => {
    const data = (event && event.detail) || {};
    if (data.type === 'room-created' || data.type === 'room-joined') {
      notif = 'Phòng P2P đã sẵn sàng.';
    } else if (data.type === 'room-update') {
      const count = data.room ? ((data.room.players ? data.room.players.length : 0) + ((data.room.invitedPlayers || []).length)) : 0;
      notif = 'Thành viên: ' + count + '/4.';
    } else if (data.type === 'invite-sent') {
      notif = 'Đã gửi lời mời đến ' + (data.name || 'người chơi') + '.';
    } else if (data.type === 'invite-received') {
      inviteQueue.push(data);
      processInviteQueue();
    } else if (data.type === 'player-joined' && data.player) {
      notif = (data.player.name || 'Người chơi') + ' đã vào sảnh.';
    } else if (data.type === 'game-start') {
      if (screen === 'lobby') {
        launchGame(data.room && data.room.mode);
      } else if (invitePromptActive) {
        pendingInviteGameStart = data;
      }
    } else if (data.type === 'game-ended') {
      if (window.STAGE_SUMMARY_ACTIVE) return;
      returnToLobby();
    } else if (data.type === 'disconnected' && screen === 'lobby') {
      notif = 'Mất kết nối với chủ phòng.';
    } else if (data.type === 'signaling-disconnected' && screen === 'lobby') {
      notif = 'Mất kết nối tín hiệu WebRTC.';
    }
  });

  function getHover(p) {
    if (screen === 'title') return hitR(p, titlePlayRect(), 16, 16) ? 'playTitle' : null;
    if (modeOpen && !canSelectMode()) modeOpen = false;
    if (characterOpen) {
      if (hitR(p, characterCloseRect, 10, 10)) return 'characterClose';
      if (hitR(p, characterSelectButtonRect(), 10, 10)) return 'characterSelect';
      if (inR(p, characterStripRect)) {
        for (const card of characterCards) {
          if (hitR(p, characterCardRect(card.index), 6, 6)) return 'characterCard:' + card.key;
        }
      }
      return inR(p, characterModalRect) ? 'characterInside' : 'characterBackdrop';
    }
    if (outfitOpen) {
      if (hitR(p, outfitCloseRect, 10, 10)) return 'outfitClose';
      const color = outfitColorRects().find(r => hitR(p, r, 5, 5));
      if (color) return 'color:' + color.key + ':' + color.color;
      return 'outfitBackdrop';
    }
    if (modeOpen) {
      if (hitR(p, modeCloseRect, 10, 10)) return 'modeClose';
      const rects = modeRects();
      for (let i = 0; i < rects.length; i++) {
        if (hitR(p, rects[i], 6, 6)) return 'modePanel' + i;
      }
      return 'modeBackdrop';
    }
    if (hitR(p, UI.start, 12, 12)) return 'start';
    if (hitR(p, joinRoomRect, 4, 12)) return 'joinRoom';
    if (hitR(p, copyRoomRect, 4, 12)) return 'copyRoom';
    const invites = partyInviteRects();
    for (let i = 0; i < invites.length; i++) {
      if (hitR(p, invites[i], 8, 12)) return 'invite' + (i + 2);
    }
    const items = visibleNavItems();
    for (let i = 0; i < items.length; i++) {
      if (hitR(p, UI.nav(i), 8, 4)) return items[i].id;
    }
    return null;
  }

  canvas.addEventListener('pointermove', e => {
    const p = pointer(e);
    mx = p.x; my = p.y;
    hover = getHover(p);
    canvas.style.cursor = hover ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerdown', e => {
    if (!characterOpen || e.button !== 0 || !inR(pointer(e), characterStripRect)) return;
    const p = pointer(e);
    characterPointer = { id: e.pointerId, startX: p.x, startScroll: characterScrollX, moved: false };
    e.preventDefault();
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!characterPointer || characterPointer.id !== e.pointerId) return;
    const p = pointer(e);
    if (Math.abs(p.x - characterPointer.startX) > 5) characterPointer.moved = true;
    if (characterPointer.moved) {
      characterScrollX = Math.max(0, Math.min(maxCharacterScroll(),
        characterPointer.startScroll - (p.x - characterPointer.startX)));
    }
    e.preventDefault();
  });
  canvas.addEventListener('pointerup', e => {
    if (!characterPointer || characterPointer.id !== e.pointerId) return;
    const drag = characterPointer;
    characterPointer = null;
    if (!drag.moved) {
      const p = pointer(e);
      const card = inR(p, characterStripRect) &&
        characterCards.find(item => inR(p, characterCardRect(item.index)));
      if (card) showCharacterDetails(card.key);
    }
    e.preventDefault();
  });
  canvas.addEventListener('pointercancel', e => {
    if (characterPointer && characterPointer.id === e.pointerId) characterPointer = null;
  });
  canvas.addEventListener('wheel', e => {
    if (!characterOpen || maxCharacterScroll() <= 0 || !inR(pointer(e), characterStripRect)) return;
    characterScrollX = Math.max(0, Math.min(maxCharacterScroll(),
      characterScrollX + (Math.abs(e.deltaX) > 0 ? e.deltaX : e.deltaY)));
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('mouseleave', () => { hover = press = null; canvas.style.cursor = 'default'; });
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    if (characterPointer && characterPointer.id === e.pointerId) {
      press = null;
      return;
    }
    press = getHover(pointer(e));
  });
  window.addEventListener('pointerup', e => {
    const h = getHover(pointer(e));
    if (press && h === press) {
      if (screen === 'title' && press === 'playTitle') {
        enterLobby();
      } else if (screen === 'lobby') {
        if (press === 'start') startGame();
        else if (press.startsWith('characterCard:')) {
          showCharacterDetails(press.slice('characterCard:'.length));
        }
        else if (press === 'characterSelect') confirmCharacterSelection();
        else if (press === 'characterClose' || press === 'characterBackdrop') characterOpen = false;
        else if (press.startsWith('color:')) {
          const [, key, color] = press.split(':');
          outfitColors[key] = color;
          window.SPRITE_APPEARANCE.setPalette(outfitColors);
          window.SELECTED_COLORS = { ...outfitColors };
          window.MULTIPLAYER.setProfile(selected, outfitColors);
          try {
            localStorage.setItem('swordsman.outfit', JSON.stringify(outfitColors));
          } catch (error) {
            console.error('Unable to save outfit colors.', error);
            notif = 'Không thể lưu màu trang phục.';
          }
        }
        else if (press === 'outfitClose' || press === 'outfitBackdrop') outfitOpen = false;
        else if (press === 'character') {
          characterOpen = true;
          characterDetail = selected;
          characterScrollX = 0;
          characterDetailStarted = performance.now();
          modeOpen = false;
          outfitOpen = false;
          activeNav = 'character';
        }
        else if (press === 'mode' && canSelectMode()) {
          modeOpen = true;
          characterOpen = false;
          outfitOpen = false;
          activeNav = 'mode';
        }
        else if (press === 'outfit') {
          outfitOpen = true;
          characterOpen = false;
          modeOpen = false;
          activeNav = 'outfit';
        }
        else if (press === 'modeClose' || press === 'modeBackdrop') {
          modeOpen = false;
        }
        else if (press.startsWith('modePanel')) {
          const idx = Number(press.slice(9));
          if (modes[idx]) {
            modeKey = modes[idx].key;
            modeOpen = false;
            notif = 'Đã chọn chế độ ' + modes[idx].name + '.';
          }
        }
        else if (press.startsWith('invite')) invitePlayerDialog();
        else if (press === 'joinRoom') joinRoomDialog();
        else if (press === 'copyRoom') copyRoomCode();
        else if (['chest', 'inv', 'train'].includes(press)) notif = 'Mục này sẽ sớm mở.';
      }
    }
    press = null;
  });
  window.addEventListener('pointercancel', () => { press = null; });
  window.addEventListener('keydown', e => {
    if (socialDialog.classList.contains('is-visible')) return;
    if (e.key === 'Escape') {
      if (modeOpen) { modeOpen = false; return; }
      if (characterOpen) { characterOpen = false; return; }
      if (outfitOpen) { outfitOpen = false; return; }
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (screen === 'title') enterLobby();
      else if (modeOpen || characterOpen || outfitOpen) {
        modeOpen = characterOpen = outfitOpen = false;
      }
      else startGame();
    }
    if (screen === 'lobby' && !modeOpen && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const heroes = Object.keys(chars);
      selected = heroes[(heroes.indexOf(selected) + 1) % heroes.length];
      activeNav = 'character';
    }
  });

  function drawImageCover(img, dx, dy, dw, dh, opts = {}) {
    if (!img.complete || !img.naturalWidth) { ctx.fillStyle = '#111'; ctx.fillRect(dx, dy, dw, dh); return; }
    const ir = img.width / img.height, r = dw / dh;
    let sw = img.width, sh = img.height, sx0 = 0, sy0 = 0;
    if (ir > r) { sw = sh * r; sx0 = (img.width - sw) / 2; }
    else { sh = sw / r; sy0 = (img.height - sh) / 2; }
    const driftX = opts.driftX || 0;
    const driftY = opts.driftY || 0;
    const zoom = opts.zoom || 1;
    if (zoom !== 1) {
      const cx = sx0 + sw / 2 + driftX;
      const cy = sy0 + sh / 2 + driftY;
      sw /= zoom; sh /= zoom;
      sx0 = cx - sw / 2;
      sy0 = cy - sh / 2;
    } else {
      sx0 += driftX;
      sy0 += driftY;
    }
    const maxX = Math.max(0, img.width - sw);
    const maxY = Math.max(0, img.height - sh);
    sx0 = Math.max(0, Math.min(maxX, sx0));
    sy0 = Math.max(0, Math.min(maxY, sy0));
    ctx.drawImage(img, sx0, sy0, sw, sh, dx, dy, dw, dh);
  }

  function drawTitle(t) {
    ctx.clearRect(0, 0, W, H);
    const view = canvasViewport();
    const tx = -(mx / W - 0.5) * 2, ty = -(my / H - 0.5) * 2;
    ox += (tx - ox) * 0.06; oy += (ty - oy) * 0.06;
    ctx.imageSmoothingEnabled = true;
    // subtle ambient drift so menu feels alive even when idle
    const bgDriftX = Math.sin(t * 0.00010) * 10 + Math.sin(t * 0.00004) * 4;
    const bgDriftY = Math.cos(t * 0.00008) * 6;
    ctx.drawImage(bg, -PAD + ox * 5 + bgDriftX, -PAD + oy * 3 + bgDriftY, W + PAD * 2, H + PAD * 2);
    const idleX = Math.sin(t * 0.00035) * 6 + Math.sin(t * 0.00018) * 2;
    const idleY = Math.max(0, Math.sin(t * 0.00055) * 4.5 + Math.sin(t * 0.00028) * 1.5);
    const rsx = ox * 3 + idleX, rsy = Math.max(0, oy * 2) + idleY;
    if (plat.complete) ctx.drawImage(plat, Rm.plat.x + rsx, Rm.plat.y + rsy, Rm.plat.w, Rm.plat.h);
    if (mono.complete) ctx.drawImage(mono, Rm.mono.x + rsx, Rm.mono.y + 12 + rsy, Rm.mono.w, Rm.mono.h);
    if (logoTitle.complete) ctx.drawImage(logoTitle, view.offsetX + 20, view.offsetY + 20, 300, 105);

    const b = titlePlayRect();
    const hot = hover === 'playTitle', down = press === 'playTitle';
    const sc = down ? 0.99 : hot ? 1.03 : 1;
    const dw = b.w * sc, dh = b.h * sc;
    const dx = b.x + (b.w - dw) / 2, dy = b.y + (b.h - dh) / 2;
    ctx.save();
    ctx.globalAlpha = hot ? 0.92 : 0.96;
    if (playImg.complete) ctx.drawImage(playImg, dx, dy, dw, dh);
    ctx.restore();
  }

  function drawLobby(t) {
    ctx.clearRect(0, 0, W, H);
    const view = canvasViewport();
    ctx.imageSmoothingEnabled = true;
    const driftX = Math.sin(t * 0.00008) * 18;
    const driftY = Math.cos(t * 0.00006) * 10;
    drawImageCover(lobbyBg, 0, 0, W, H, { driftX, driftY, zoom: 1.04 });

    ctx.fillStyle = 'rgba(8,12,20,.22)';
    ctx.fillRect(0, 0, W, H);
    const vg = ctx.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, 'rgba(8,12,20,.38)');
    vg.addColorStop(.35, 'rgba(8,12,20,.04)');
    vg.addColorStop(1, 'rgba(8,12,20,.48)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(214,180,106,.12)';
    ctx.fillRect(0, view.offsetY + 74, W, 1);

    const brandX = view.offsetX + (isTouchDevice ? 92 : 16);
    const brandTextX = view.offsetX + (isTouchDevice ? 100 : 24);
    if (ui.logo.complete) ctx.drawImage(ui.logo, brandX, view.offsetY + 10, 176, 54);
    ctx.fillStyle = C.dim;
    ctx.font = F.xs;
    ctx.textAlign = 'left';
    ctx.fillText("ADVENTURERS' GUILD HALL", brandTextX, view.offsetY + 68);

    ctx.textAlign = 'right';
    ctx.fillStyle = C.text;
    ctx.font = '700 14px "Segoe UI", Tahoma, Arial, sans-serif';
    let storedName = '';
    try { storedName = localStorage.getItem('swordsman.player-name') || localStorage.getItem('sw_player_name') || ''; } catch (_) {}
    const displayName = (window.MULTIPLAYER && window.MULTIPLAYER.playerName) || playerName || storedName || 'PLAYER';
    ctx.fillText(displayName.toUpperCase(), view.right - 24, view.offsetY + 28);
    ctx.fillStyle = C.muted;
    ctx.font = F.xs;
    ctx.fillText('LV.' + chars[selected].lv + '  |  ' + chars[selected].rank, view.right - 24, view.offsetY + 44);
    ctx.fillStyle = C.gold;
    ctx.fillText('GOLD 1240   GEM 86', view.right - 24, view.offsetY + 60);

    // Icon-only nav: không vẽ chữ thừa dưới icon; dùng asset có sẵn.
    if (modeOpen && !canSelectMode()) modeOpen = false;
    visibleNavItems().forEach((it, i) => {
      const r = UI.nav(i);
      const hot = hover === it.id, down = press === it.id;
      const isActive = activeNav === it.id || (modeOpen && it.id === 'mode');
      const y = r.y + (down ? 1 : 0);
      const img = it.icon;
      if (!img) return;
      const iconSize = isTouchDevice ? r.w : 58;
      const iw = iconSize, ih = img.complete && img.width ? iconSize * img.height / img.width : iconSize;
      const ix = r.x + (r.w - iw) / 2;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = isActive ? 1 : hot ? 0.96 : 0.78;
      if (hot || isActive) {
        ctx.shadowColor = isActive ? 'rgba(214,180,106,.28)' : 'rgba(255,235,180,.16)';
        ctx.shadowBlur = isActive ? 10 : 6;
      }
      if (img.complete) ctx.drawImage(img, ix, y, iw, ih);
      ctx.restore();

      if (isActive) {
        ctx.fillStyle = C.gold;
        ctx.fillRect(ix + iw / 2 - 8, y + ih + 4, 16, 2);
      }
    });

    drawCharacter(t);
    drawPartyPanel();
    drawModeStrip();

    const sb = UI.start, hotS = hover === 'start', downS = press === 'start';
    const sc = downS ? 0.985 : hotS ? 1.02 : 1;
    const sw = sb.w * sc, sh = sb.h * sc;
    const sx0 = sb.x + (sb.w - sw) / 2, sy0 = sb.y + (sb.h - sh) / 2;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = hotS ? 1 : 0.96;
    if (ui.start.complete) ctx.drawImage(ui.start, sx0, sy0, sw, sh);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = C.dim;
    ctx.font = F.xs;
    ctx.fillText('1/4 READY', sb.x + sb.w / 2, sb.y - 8);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(242,234,216,.45)';
    ctx.font = F.xs;
    ctx.fillText('SYS: ' + notif, view.offsetX + (isTouchDevice ? 90 : 24), view.bottom - 18);

    if (modeOpen) drawModeSelect();
    if (characterOpen) drawCharacterSelect(t);
    if (outfitOpen) drawOutfitSelect(t);
  }

  function drawPartyPanel(x, y, w, h) {
    ctx.fillStyle = 'rgba(7,10,18,.35)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(214,180,106,.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);

    ctx.textAlign = 'left';
    ctx.fillStyle = C.gold;
    ctx.font = F.party;
    ctx.fillText('PARTY', x + 14, y + 27);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.muted;
    ctx.font = F.xs;
    const room = window.MULTIPLAYER && window.MULTIPLAYER.room;
    const members = room ? room.players : [];
    const invitedPlayers = room ? (room.invitedPlayers || []) : [];
    let entries = [
      ...members.map(member => ({ ...member, invited: false })),
      ...invitedPlayers.map(invited => ({ ...invited, invited: true })),
    ];
    if (!entries.length) {
      const meId = (window.MULTIPLAYER && window.MULTIPLAYER.playerId) || 'local';
      let meName = (window.MULTIPLAYER && window.MULTIPLAYER.playerName) || playerName || '';
      if (!meName) {
        try { meName = localStorage.getItem('swordsman.player-name') || localStorage.getItem('sw_player_name') || ''; } catch (_) {}
      }
      entries = [{
        id: meId,
        name: meName || 'Player',
        hero: selected,
        palette: (window.SPRITE_APPEARANCE && window.SPRITE_APPEARANCE.getPalette && window.SPRITE_APPEARANCE.getPalette()) || outfitColors,
        invited: false,
        self: true,
      }];
    }
    ctx.fillText(`${Math.min(entries.length, 4)} / 4`, x + w - 14, y + 26);
    ctx.fillStyle = 'rgba(214,180,106,.45)';
    ctx.fillRect(x + 12, y + 37, w - 24, 2);

    const rows = Array.from({ length: 4 }, (_, i) => {
      const member = entries[i];
      if (!member) return { name: 'TRỐNG', sub: 'Mời đồng đội', empty: true };
      if (member.invited) {
        return { name: member.name, sub: 'ĐÃ GỬI LỜI MỜI', empty: false, invited: true };
      }
      const heroName = heroLabel(member.hero);
      const selfId = (window.MULTIPLAYER && window.MULTIPLAYER.playerId) || 'local';
      return {
        name: member.name || playerName || 'Player',
        sub: heroName,
        empty: false,
        self: !!member.self || member.id === selfId,
        hero: member.hero || selected,
      };
    });
    const invites = partyInviteRects();
    rows.forEach((row, i) => {
      const ry = y + 48 + i * 50;
      ctx.fillStyle = row.empty ? 'rgba(255,255,255,.035)' : 'rgba(214,180,106,.10)';
      ctx.fillRect(x + 10, ry, w - 20, 44);
      ctx.strokeStyle = row.empty ? 'rgba(116,142,176,.3)' : 'rgba(214,180,106,.56)';
      ctx.strokeRect(x + 10.5, ry + .5, w - 21, 43);
      ctx.fillStyle = row.empty ? 'rgba(116,142,176,.24)' : 'rgba(214,180,106,.20)';
      ctx.fillRect(x + 16, ry + 8, 28, 28);
      ctx.strokeStyle = row.empty ? 'rgba(116,142,176,.55)' : C.gold;
      ctx.strokeRect(x + 16.5, ry + 8.5, 27, 27);
      ctx.textAlign = 'center';
      ctx.fillStyle = row.empty ? C.dim : C.gold;
      ctx.font = F.xs;
      ctx.fillText(row.empty ? '+' : row.invited ? '\u2026' :
        heroInitial(row.hero), x + 30, ry + 27);
      ctx.textAlign = 'left';
      ctx.fillStyle = row.empty ? C.muted : C.text;
      ctx.font = '700 11px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillText(row.name, x + 50, ry + 18);
      ctx.fillStyle = row.empty ? 'rgba(242,234,216,.38)' : C.muted;
      ctx.font = F.xs;
      const sub = row.sub.length > 18 ? row.sub.slice(0, 17) + '.' : row.sub;
      ctx.fillText(sub, x + 50, ry + 33);
      ctx.textAlign = 'right';
      if (row.empty) {
        const b = invites[Math.max(0, i - 1)] || { x: x + 118, y: ry + 12, w: 76, h: 20 };
        const hot = hover === 'invite' + (i + 1);
        ctx.fillStyle = hot ? 'rgba(214,180,106,.28)' : 'rgba(214,180,106,.12)';
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = hot ? C.gold : 'rgba(214,180,106,.55)';
        ctx.strokeRect(b.x + .5, b.y + .5, b.w - 1, b.h - 1);
        ctx.textAlign = 'center';
        ctx.fillStyle = hot ? C.text : C.gold;
        ctx.font = '700 9px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.fillText('+ MỜI', b.x + b.w / 2, b.y + 14);
      } else if (row.self) {
        ctx.fillStyle = '#7ccf95';
        ctx.font = '700 9px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.fillText('SẴN SÀNG', x + w - 14, ry + 27);
      } else if (row.invited) {
        ctx.fillStyle = C.muted;
        ctx.font = '700 9px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.fillText('M\u1EDCI', x + w - 14, ry + 27);
      } else if (row.invited) {
        ctx.textAlign = 'right';
        ctx.fillStyle = C.muted;
        ctx.font = '700 8px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.fillText('CHỜ', x + w - 14, ry + 27);
      }
    });

    const roomAction = getRoomAction();
    if (roomAction) {
      const roomBtn = roomAction === 'join' ? joinRoomRect : copyRoomRect;
      const hot = hover === roomAction;
      ctx.textAlign = 'center';
      ctx.fillStyle = hot ? 'rgba(214,180,106,.18)' : 'rgba(10,14,22,.3)';
      ctx.fillRect(roomBtn.x, roomBtn.y, roomBtn.w, roomBtn.h);
      ctx.strokeStyle = hot ? C.gold : 'rgba(214,180,106,.35)';
      ctx.strokeRect(roomBtn.x + .5, roomBtn.y + .5, roomBtn.w - 1, roomBtn.h - 1);
      ctx.fillStyle = hot ? C.text : C.muted;
      ctx.font = '700 9px "Segoe UI", Tahoma, Arial, sans-serif';
      const shortRoomCode = room && room.code ? room.code.slice(0, 6).toUpperCase() : '';
      ctx.fillText(roomAction === 'join' ? 'V\u00C0O PH\u00D2NG' : 'M\u00E3: ' + shortRoomCode, roomBtn.x + roomBtn.w / 2, roomBtn.y + 13, roomBtn.w - 6);
    }
    ctx.textAlign = 'left';
  }

  function drawLobby(t) {
    ctx.clearRect(0, 0, W, H);
    const view = canvasViewport();
    ctx.imageSmoothingEnabled = true;
    const driftX = Math.sin(t * 0.00008) * 18;
    const driftY = Math.cos(t * 0.00006) * 10;
    drawImageCover(lobbyBg, 0, 0, W, H, { driftX, driftY, zoom: 1.04 });

    ctx.fillStyle = 'rgba(8,12,20,.22)';
    ctx.fillRect(0, 0, W, H);
    const vg = ctx.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, 'rgba(8,12,20,.38)');
    vg.addColorStop(.35, 'rgba(8,12,20,.04)');
    vg.addColorStop(1, 'rgba(8,12,20,.48)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(214,180,106,.12)';
    ctx.fillRect(0, view.offsetY + 74, W, 1);

    const brandX = view.offsetX + (isTouchDevice ? 92 : 16);
    const brandTextX = view.offsetX + (isTouchDevice ? 100 : 24);
    if (ui.logo.complete) ctx.drawImage(ui.logo, brandX, view.offsetY + 10, 176, 54);
    ctx.fillStyle = C.dim;
    ctx.font = F.xs;
    ctx.textAlign = 'left';
    ctx.fillText("ADVENTURERS' GUILD HALL", brandTextX, view.offsetY + 68);

    ctx.textAlign = 'right';
    ctx.fillStyle = C.text;
    ctx.font = '700 14px "Segoe UI", Tahoma, Arial, sans-serif';
    let storedName = '';
    try { storedName = localStorage.getItem('swordsman.player-name') || localStorage.getItem('sw_player_name') || ''; } catch (_) {}
    const displayName = (window.MULTIPLAYER && window.MULTIPLAYER.playerName) || playerName || storedName || 'PLAYER';
    ctx.fillText(displayName.toUpperCase(), view.right - 24, view.offsetY + 28);
    ctx.fillStyle = C.muted;
    ctx.font = F.xs;
    ctx.fillText('LV.' + chars[selected].lv + '  |  ' + chars[selected].rank, view.right - 24, view.offsetY + 44);
    ctx.fillStyle = C.gold;
    ctx.fillText('GOLD 1240   GEM 86', view.right - 24, view.offsetY + 60);

    // Icon-only nav: không vẽ chữ thừa bên dưới vì asset đã có sẵn.
    if (modeOpen && !canSelectMode()) modeOpen = false;
    visibleNavItems().forEach((it, i) => {
      const r = UI.nav(i);
      const hot = hover === it.id, down = press === it.id;
      const isActive = activeNav === it.id || (modeOpen && it.id === 'mode');
      const y = r.y + (down ? 1 : 0);
      const img = it.icon;
      if (!img) return;
      const iconSize = isTouchDevice ? r.w : 58;
      const iw = iconSize, ih = img.complete && img.width ? iconSize * img.height / img.width : iconSize;
      const ix = r.x + (r.w - iw) / 2;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = isActive ? 1 : hot ? 0.96 : 0.78;
      if (hot || isActive) {
        ctx.shadowColor = isActive ? 'rgba(214,180,106,.28)' : 'rgba(255,235,180,.16)';
        ctx.shadowBlur = isActive ? 10 : 6;
      }
      if (img.complete) ctx.drawImage(img, ix, y, iw, ih);
      ctx.restore();

      if (isActive) {
        ctx.fillStyle = C.gold;
        ctx.fillRect(ix + iw / 2 - 8, y + ih + 4, 16, 2);
      }
    });

    drawCharacter(t);
    drawPartyPanel();
    drawModeStrip();

    const sb = UI.start, hotS = hover === 'start', downS = press === 'start';
    const sc = downS ? 0.985 : hotS ? 1.02 : 1;
    const sw = sb.w * sc, sh = sb.h * sc;
    const sx0 = sb.x + (sb.w - sw) / 2, sy0 = sb.y + (sb.h - sh) / 2;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = hotS ? 1 : 0.96;
    if (ui.start.complete) ctx.drawImage(ui.start, sx0, sy0, sw, sh);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = C.dim;
    ctx.font = F.xs;
    ctx.fillText('1/4 READY', sb.x + sb.w / 2, sb.y - 8);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(242,234,216,.45)';
    ctx.font = F.xs;
    ctx.fillText('SYS: ' + notif, view.offsetX + (isTouchDevice ? 90 : 24), view.bottom - 18);

    if (modeOpen) drawModeSelect();
    if (characterOpen) drawCharacterSelect(t);
    if (outfitOpen) drawOutfitSelect(t);
  }

  function drawPartyPanel() {
    const { x, y, w, h } = UI.party;
    const multiplayer = window.MULTIPLAYER;
    const room = multiplayer && multiplayer.room;
    const invitedPlayers = room ? room.invitedPlayers || [] : [];
    const entries = [
      ...(room ? room.players : []).map(member => ({ ...member, invited: false })),
      ...invitedPlayers.map(invited => ({ ...invited, invited: true })),
    ];
    if (!entries.length) {
      entries.push({
        id: multiplayer && multiplayer.playerId || 'local',
        name: playerName || 'Player',
        hero: selected,
        invited: false,
        self: true,
      });
    }

    const selfId = multiplayer && multiplayer.playerId || 'local';
    const roomCode = room && room.code || '------';
    const shortRoomCode = roomCode.length > 12
      ? roomCode.slice(0, 5) + '...' + roomCode.slice(-5)
      : roomCode;
    const rows = Array.from({ length: 4 }, (_, i) => {
      const member = entries[i];
      if (!member) return { name: 'TRỐNG', sub: 'Mời đồng đội', empty: true };
      if (member.invited) {
        return { name: member.name, sub: 'ĐÃ GỬI LỜI MỜI', empty: false, invited: true };
      }
      return {
        name: member.name || playerName || 'Player',
        sub: heroLabel(member.hero),
        hero: member.hero || selected,
        empty: false,
        self: member.id === selfId || member.self,
      };
    });

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = 'rgba(10,16,27,.94)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(214,180,106,.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.strokeStyle = 'rgba(116,142,176,.62)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
    ctx.fillStyle = C.gold;
    [[x + 7, y + 7], [x + w - 11, y + 7], [x + 7, y + h - 11], [x + w - 11, y + h - 11]]
      .forEach(([cx, cy]) => ctx.fillRect(cx, cy, 4, 4));

    ctx.textAlign = 'left';
    ctx.fillStyle = C.gold;
    ctx.font = F.party;
    ctx.fillText('PARTY', x + 14, y + 27);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.muted;
    ctx.font = F.xs;
    ctx.fillText(`${Math.min(entries.length, 4)} / 4`, x + w - 14, y + 26);
    ctx.fillStyle = 'rgba(214,180,106,.45)';
    ctx.fillRect(x + 12, y + 37, w - 24, 2);

    const invites = partyInviteRects();
    rows.forEach((row, i) => {
      const ry = y + 48 + i * 50;
      ctx.fillStyle = row.empty ? 'rgba(255,255,255,.035)' : 'rgba(214,180,106,.10)';
      ctx.fillRect(x + 10, ry, w - 20, 44);
      ctx.strokeStyle = row.empty ? 'rgba(116,142,176,.3)' : 'rgba(214,180,106,.56)';
      ctx.strokeRect(x + 10.5, ry + .5, w - 21, 43);
      ctx.fillStyle = row.empty ? 'rgba(116,142,176,.24)' : 'rgba(214,180,106,.20)';
      ctx.fillRect(x + 16, ry + 8, 28, 28);
      ctx.strokeStyle = row.empty ? 'rgba(116,142,176,.55)' : C.gold;
      ctx.strokeRect(x + 16.5, ry + 8.5, 27, 27);
      ctx.textAlign = 'center';
      ctx.fillStyle = row.empty ? C.muted : row.invited ? C.muted : C.gold;
      ctx.font = '700 13px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillText(row.empty ? '+' : row.invited ? '!' :
        heroInitial(row.hero), x + 30, ry + 27);
      ctx.textAlign = 'left';
      ctx.fillStyle = row.empty ? 'rgba(242,234,216,.42)' : C.text;
      ctx.fillText(row.name, x + 50, ry + 18);
      ctx.fillStyle = row.empty ? 'rgba(242,234,216,.38)' : C.muted;
      ctx.font = F.xs;
      const sub = row.sub.length > 18 ? row.sub.slice(0, 17) + '.' : row.sub;
      ctx.fillText(sub, x + 50, ry + 33);
      if (row.empty) {
        const hot = hover === 'invite' + (i + 1);
        const b = invites[Math.max(0, i - 1)] || { x: x + 118, y: ry + 12, w: 76, h: 20 };
        ctx.fillStyle = hot ? 'rgba(214,180,106,.28)' : 'rgba(214,180,106,.12)';
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = hot ? C.gold : 'rgba(214,180,106,.55)';
        ctx.strokeRect(b.x + .5, b.y + .5, b.w - 1, b.h - 1);
        ctx.textAlign = 'center';
        ctx.fillStyle = hot ? C.text : C.gold;
        ctx.font = isTouchDevice
          ? '700 12px "Segoe UI", Tahoma, Arial, sans-serif'
          : '700 9px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.fillText('+ MỜI', b.x + b.w / 2, b.y + (isTouchDevice ? 21 : 13));
      } else if (row.self) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#7ccf95';
        ctx.font = '700 9px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.fillText('SẴN SÀNG', x + w - 14, ry + 27);
      } else if (row.invited) {
        ctx.textAlign = 'right';
        ctx.fillStyle = C.muted;
        ctx.font = '700 8px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.fillText('CHỜ', x + w - 14, ry + 27);
      }
    });
    const joinHot = hover === 'joinRoom', copyHot = hover === 'copyRoom';
    ctx.fillStyle = joinHot ? 'rgba(214,180,106,.28)' : 'rgba(214,180,106,.12)';
    ctx.fillRect(joinRoomRect.x, joinRoomRect.y, joinRoomRect.w, joinRoomRect.h);
    ctx.strokeStyle = C.gold;
    ctx.strokeRect(joinRoomRect.x + .5, joinRoomRect.y + .5, joinRoomRect.w - 1, joinRoomRect.h - 1);
    ctx.fillStyle = C.text;
    ctx.font = isTouchDevice
      ? '700 11px "Segoe UI", Tahoma, Arial, sans-serif'
      : '700 8px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VÀO PHÒNG', joinRoomRect.x + joinRoomRect.w / 2, joinRoomRect.y + (isTouchDevice ? 21 : 13));
    ctx.fillStyle = copyHot ? 'rgba(214,180,106,.28)' : 'rgba(116,142,176,.16)';
    ctx.fillRect(copyRoomRect.x, copyRoomRect.y, copyRoomRect.w, copyRoomRect.h);
    ctx.strokeStyle = 'rgba(116,142,176,.65)';
    ctx.strokeRect(copyRoomRect.x + .5, copyRoomRect.y + .5, copyRoomRect.w - 1, copyRoomRect.h - 1);
    ctx.fillStyle = C.muted;
    ctx.fillText('MÃ: ' + shortRoomCode, copyRoomRect.x + copyRoomRect.w / 2,
      copyRoomRect.y + (isTouchDevice ? 21 : 13), copyRoomRect.w - 6);
    ctx.restore();
  }

  function drawLobbyActor(heroKey, palette, x, y, scale, t, name, isSelf) {
    const c = chars[heroKey] || chars.swordsman;
    const man = c.manifest;
    if (!man) return;
    const frame = man.anims.idle.frames[Math.floor((t + (isSelf ? 0 : 180)) / 520) % man.anims.idle.frames.length];
    const { crop, anchor, layers } = man;
    const bob = Math.sin(t * 0.0013 + (isSelf ? 0 : x * 0.01)) * 2;
    const footY = y + (crop.h - anchor.y) * scale;

    ctx.save();
    const shadowW = 58 * (scale / 5.3);
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.fillRect(x - shadowW / 2, footY + 2, shadowW, 7);
    ctx.restore();

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.imageSmoothingEnabled = false;
    const bw = -anchor.x * scale, bh = -anchor.y * scale;
    const actorLayers = heroKey === 'mage' || heroKey === 'axeman'
      ? layers.filter(layer => layer !== 'weapon')
      : ['weapon', ...layers.filter(layer => layer !== 'weapon')];
    if (heroKey === 'axeman' && axeIdle.complete && axeIdle.naturalWidth) {
      ctx.drawImage(axeIdle, bw + 16 * scale, bh + 32 * scale, 40 * scale, 40 * scale);
    }
    for (const layer of actorLayers) {
      const dir = layer === 'weapon' ? man.restWeapon : frame;
      const k = c.prefix + ':' + dir + '/' + layer;
      const img = charImgs[k];
      if (img && img.complete && img.naturalWidth) {
        const sprite = window.SPRITE_APPEARANCE.tint(img, layer, palette);
        ctx.drawImage(sprite, crop.x, crop.y, crop.w, crop.h, bw, bh, crop.w * scale, crop.h * scale);
      }
    }
    if (heroKey === 'mage' && mageStaffIdle.complete && mageStaffIdle.naturalWidth) {
      const staffSize = 44 * scale;
      ctx.drawImage(mageStaffIdle, -19 * scale, -48 * scale, staffSize, staffSize);
    }
    ctx.restore();

    if (name) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '700 10px "Segoe UI", Tahoma, Arial, sans-serif';
      const label = name.length > 14 ? name.slice(0, 13) + '…' : name;
      const tw = ctx.measureText(label).width;
      const labelBaseline = footY + bob + 18;
      const labelTop = labelBaseline - 12;
      const labelX = x - 26;
      ctx.fillStyle = isSelf ? 'rgba(214,180,106,.18)' : 'rgba(12,18,30,.58)';
      ctx.fillRect(labelX - tw / 2 - 6, labelTop, tw + 12, 16);
      ctx.strokeStyle = isSelf ? 'rgba(214,180,106,.55)' : 'rgba(160,180,210,.35)';
      ctx.strokeRect(labelX - tw / 2 - 6 + .5, labelTop + .5, tw + 11, 15);
      ctx.fillStyle = C.gold;
      ctx.fillText(label, labelX, labelBaseline);
      ctx.restore();
    }
  }

  function drawCharacter(t) {
    const c = chars[selected], man = c.manifest;
    if (!man) return;
    const cx = W / 2, cy = H / 2 + 136;

    ctx.save();
    const rg = ctx.createRadialGradient(cx, cy + 8, 10, cx, cy + 8, 220);
    rg.addColorStop(0, 'rgba(170,210,255,.10)');
    rg.addColorStop(.5, 'rgba(120,150,190,.03)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(cx - 260, cy - 60, 520, 150);
    ctx.restore();

    // draw other players standing in lobby
    const mp = window.MULTIPLAYER;
    const members = (mp && mp.room && mp.room.players ? mp.room.players : []).filter(m => m && m.id !== mp.playerId);
    const slots = [cx - 170, cx + 170, cx - 300, cx + 300];
    members.slice(0, 3).forEach((m, i) => {
      const hero = m.hero === 'archer' || m.hero === 'mage' || m.hero === 'axeman'
        ? m.hero : 'swordsman';
      drawLobbyActor(hero, m.palette || null, slots[i], cy + 2, 5.3, t, m.name || 'Player', false);
    });

    // local player
    drawLobbyActor(selected, outfitColors, cx, cy, 6.0, t, playerName || (mp && mp.playerName) || 'Bạn', true);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = C.text;
    ctx.font = F.name;
    ctx.fillText(c.name, cx, 118);
    ctx.fillStyle = C.muted;
    ctx.font = F.sm;
    const count = (mp && mp.room && mp.room.players ? mp.room.players.length : 1);
    ctx.fillText(c.cls + '  |  LV.' + c.lv + '  |  ' + c.rank + '  |  PHÒNG ' + count + '/4', cx, 138);
    ctx.restore();

  }

  function drawCharacterSelect(t) {
    ctx.save();
    ctx.fillStyle = 'rgba(5,8,14,.78)';
    ctx.fillRect(0, 0, W, H);
    pxPanel(characterModalRect.x, characterModalRect.y, characterModalRect.w, characterModalRect.h,
      'rgba(11,17,29,.98)', 'rgba(214,180,106,.78)');
    ctx.textAlign = 'left';
    ctx.fillStyle = C.text;
    ctx.font = F.title;
    ctx.fillText('CHỌN NHÂN VẬT', characterModalRect.x + 24, characterModalRect.y + 38);
    ctx.fillStyle = C.muted;
    ctx.font = F.xs;
    ctx.fillText('KÉO NGANG ĐỂ XEM THÊM', characterStripRect.x + 4, characterModalRect.y + 61);
    pxPanel(characterStripRect.x, characterStripRect.y, characterStripRect.w, characterStripRect.h,
      'rgba(8,13,23,.84)', 'rgba(116,142,176,.4)');
    ctx.save();
    ctx.beginPath();
    ctx.rect(characterStripRect.x, characterStripRect.y, characterStripRect.w, characterStripRect.h);
    ctx.clip();
    for (const card of characterCards) {
      const { x, y, w, h } = characterCardRect(card.index);
      if (x + w < characterStripRect.x || x > characterStripRect.x + characterStripRect.w) continue;
      const c = chars[card.key];
      const hot = hover === 'characterCard:' + card.key;
      pxPanel(x, y, w, h, 'rgba(11,17,29,.97)',
        hot || characterDetail === card.key ? 'rgba(214,180,106,.85)' : 'rgba(116,142,176,.55)');
      if (selected === card.key) {
        ctx.fillStyle = C.gold;
        ctx.font = '700 9px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.fillText('ĐANG DÙNG', x + 8, y + 17);
      }
      const previewScale = Math.min(1.08, Math.max(0.8, (h - 46) / 80));
      drawLobbyActor(card.key, outfitColors, x + w / 2, y + h - 50, previewScale, t, null, false);
      ctx.fillStyle = C.text;
      ctx.font = '700 12px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(c.name, x + w / 2, y + h - 26);
      ctx.fillStyle = C.muted;
      ctx.font = '10px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillText('LV.' + c.lv + '  ·  ' + c.rank, x + w / 2, y + h - 10);
    }
    if (maxCharacterScroll() > 0) {
      const trackX = characterStripRect.x + 12, trackY = characterStripRect.y + characterStripRect.h - 10;
      const trackW = characterStripRect.w - 24;
      const thumbW = trackW * characterStripRect.w / (characterStripRect.w + maxCharacterScroll());
      const thumbX = trackX + (trackW - thumbW) * characterScrollX / maxCharacterScroll();
      ctx.fillStyle = 'rgba(116,142,176,.3)';
      ctx.fillRect(trackX, trackY, trackW, 3);
      ctx.fillStyle = C.gold;
      ctx.fillRect(thumbX, trackY, thumbW, 3);
    }
    ctx.restore();

    const detail = chars[characterDetail];
    const panel = characterDetailRect();
    pxPanel(panel.x, panel.y, panel.w, panel.h, 'rgba(15,22,36,.98)', 'rgba(214,180,106,.62)');
    ctx.textAlign = 'left';
    ctx.fillStyle = C.text;
    ctx.font = '700 15px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText(detail.name, panel.x + 18, panel.y + 28);
    ctx.fillStyle = C.muted;
    ctx.font = '12px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText(detail.role, panel.x + 18, panel.y + 47);
    drawLobbyActor(characterDetail, outfitColors, panel.x + 80, panel.y + 196, 1.75, t, null, false);

    const statsX = panel.x + 165;
    const statsRight = panel.x + panel.w - 16;
    let statsY = panel.y + 68;
    detail.stats.forEach(stat => {
      if (stat.header) {
        ctx.textAlign = 'left';
        ctx.fillStyle = C.gold;
        ctx.font = '700 10px "Segoe UI", Tahoma, Arial, sans-serif';
        ctx.fillText(stat.header, statsX, statsY);
        ctx.fillStyle = 'rgba(214,180,106,.35)';
        ctx.fillRect(statsX, statsY + 5, statsRight - statsX, 1);
        statsY += 18;
        return;
      }
      if (stat.desc) {
        ctx.textAlign = 'left';
        ctx.fillStyle = C.muted;
        ctx.font = '10px "Segoe UI", Tahoma, Arial, sans-serif';
        stat.desc.forEach(line => {
          ctx.fillText(line, statsX, statsY);
          statsY += 14;
        });
        return;
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = C.muted;
      ctx.font = '700 10px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillText(stat.label, statsX, statsY);
      ctx.textAlign = 'right';
      ctx.fillStyle = C.text;
      ctx.font = '700 12px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillText(stat.value, statsRight, statsY);
      statsY += 15;
    });
    ctx.textAlign = 'left';

    const selectRect = characterSelectButtonRect();
    pxPanel(selectRect.x, selectRect.y, selectRect.w, selectRect.h,
      'rgba(66,53,30,.9)', 'rgba(214,180,106,.85)');
    ctx.textAlign = 'center';
    ctx.fillStyle = C.text;
    ctx.font = '700 9px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText(selected === characterDetail ? 'ĐANG ĐƯỢC CHỌN' : 'CHỌN NHÂN VẬT',
      selectRect.x + selectRect.w / 2, selectRect.y + 21);

    drawModalClose(characterCloseRect);
    ctx.restore();
  }

  function drawOutfitSelect(t) {
    ctx.save();
    ctx.fillStyle = 'rgba(5,8,14,.78)';
    ctx.fillRect(0, 0, W, H);
    pxPanel(outfitPanel.x, outfitPanel.y, outfitPanel.w, outfitPanel.h, 'rgba(11,17,29,.98)', 'rgba(214,180,106,.78)');
    ctx.textAlign = 'left';
    ctx.fillStyle = C.text;
    ctx.font = F.title;
    ctx.fillText('TÙY CHỈNH TRANG PHỤC', outfitPanel.x + 24, outfitPanel.y + 38);

    Object.keys(colorOptions).forEach((key, row) => {
      const y = 199 + row * 64;
      ctx.fillStyle = C.muted;
      ctx.font = '700 10px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillText(colorLabels[key], outfitPanel.x + 24, y);
      colorOptions[key].forEach((color, column) => {
        const r = outfitColorRects().find(item => item.key === key && item.color === color);
        const active = outfitColors[key] === color;
        const hot = hover === 'color:' + key + ':' + color;
        ctx.fillStyle = color;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = active || hot ? C.text : 'rgba(230,220,200,.55)';
        ctx.lineWidth = active ? 2 : 1;
        ctx.strokeRect(r.x + .5, r.y + .5, r.w - 1, r.h - 1);
        if (active) {
          ctx.fillStyle = '#101827';
          ctx.font = '700 11px "Segoe UI", Tahoma, Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('✓', r.x + r.w / 2, r.y + 23);
          ctx.textAlign = 'left';
        }
      });
    });

    ctx.fillStyle = C.dim;
    ctx.font = '700 9px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('XEM TRƯỚC', 686, 177);
    const c = chars[selected], frame = c.manifest.anims.idle.frames[0];
    const scale = 2.2, cx = 686, cy = 337;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.imageSmoothingEnabled = false;
    for (const layer of c.manifest.layers) {
      const img = charImgs[c.prefix + ':' + frame + '/' + layer];
      if (img && img.complete && img.naturalWidth) {
        const sprite = window.SPRITE_APPEARANCE.tint(img, layer);
        ctx.drawImage(sprite, c.manifest.crop.x, c.manifest.crop.y, c.manifest.crop.w, c.manifest.crop.h,
          -c.manifest.anchor.x * scale, -c.manifest.anchor.y * scale,
          c.manifest.crop.w * scale, c.manifest.crop.h * scale);
      }
    }
    ctx.restore();
    drawModalClose(outfitCloseRect);
    ctx.restore();
  }

  function drawModalClose(rect) {
    ctx.fillStyle = 'rgba(214,180,106,.14)';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = C.gold;
    ctx.strokeRect(rect.x + .5, rect.y + .5, rect.w - 1, rect.h - 1);
    ctx.fillStyle = C.text;
    ctx.font = '700 13px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('X', rect.x + rect.w / 2, rect.y + 18);
  }

  function drawModeStrip() {
    const x = W / 2, y = H - 52;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = C.gold;
    ctx.font = '700 9px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText('SELECTED MODE', x, y + 14);
    ctx.fillStyle = C.text;
    ctx.font = '700 16px "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.fillText(currentMode().name, x, y + 40);
    ctx.restore();
  }

  function drawModeSelect() {
    ctx.save();
    ctx.fillStyle = 'rgba(5,8,14,.72)';
    ctx.fillRect(0, 0, W, H);
    const activeIndex = Math.max(0, modes.findIndex(m => m.key === modeKey));
    const hoveredIndex = typeof hover === 'string' && hover.startsWith('modePanel')
      ? Number(hover.slice(9))
      : activeIndex;
    const panel = modePanels[hoveredIndex] || modePanels[activeIndex];
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if (panel.complete && panel.naturalWidth) {
      const height = modePanelRect.w * panel.naturalHeight / panel.naturalWidth;
      const y = modePanelRect.y + (modePanelRect.h - height) / 2;
      ctx.shadowColor = 'rgba(0,0,0,.7)';
      ctx.shadowBlur = 18;
      ctx.drawImage(panel, modePanelRect.x, y, modePanelRect.w, height);
    }
    ctx.restore();
    ctx.restore();
  }

  function draw(t = 0) {
    if (!loaded()) {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#0b1018';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(230,220,200,.85)';
      ctx.font = '16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ĐANG TẢI...', W / 2, H / 2);
      ctx.fillStyle = 'rgba(230,220,200,.45)';
      ctx.font = '11px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillText(ready + '/' + imgs.length + ' assets', W / 2, H / 2 + 24);
      ctx.textAlign = 'left';
      return;
    }
    if (screen === 'title') drawTitle(t);
    else drawLobby(t);
    ctx.save();
    const playButton = screen === 'title' ? titlePlayRect() : null;
    ctx.textAlign = playButton ? 'center' : 'right';
    if (playButton) {
      const centerX = playButton.x + playButton.w / 2;
      const centerY = playButton.y - 18;
      ctx.font = 'bold 12px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.textBaseline = 'middle';
      const labelWidth = ctx.measureText(APP_VERSION).width + 16;
      ctx.fillStyle = 'rgba(8,12,20,.82)';
      ctx.fillRect(centerX - labelWidth / 2, centerY - 10, labelWidth, 20);
      ctx.strokeStyle = 'rgba(242,234,216,.65)';
      ctx.lineWidth = 1;
      ctx.strokeRect(centerX - labelWidth / 2, centerY - 10, labelWidth, 20);
      ctx.fillStyle = '#f2ead8';
      ctx.fillText(APP_VERSION, centerX, centerY);
    } else {
      ctx.textBaseline = 'bottom';
      ctx.font = '10px "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillStyle = 'rgba(242,234,216,.7)';
      ctx.fillText(APP_VERSION, W - 10, H - 8);
    }
    ctx.restore();
  }

  function loop(t) {
    if (!running) return;
    requestAnimationFrame(loop);
    draw(t || 0);
  }
  requestAnimationFrame(loop);

  window.MENU_TEST = {
    get loaded() { return loaded(); },
    get hover() { return hover === 'playTitle'; },
    get mode() { return overlay ? 'overlay' : 'standalone'; },
    get visible() { return running; },
    get screen() { return screen; },
    get modeOpen() { return modeOpen; },
    get characterOpen() { return characterOpen; },
    get outfitOpen() { return outfitOpen; },
    get selectedMode() { return modeKey; },
    get selectedHero() { return selected; },
    get outfitColors() { return { ...outfitColors }; },
    button: () => ({ ...titlePlayRect() }),
    hit: (x, y) => inR({ x, y }, titlePlayRect()),
  };
})();
