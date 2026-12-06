(() => {
  const sources = {
    slash: ['assets/audio/sword-swing.wav'],
    hit: ['assets/audio/slime-hit-1.ogg', 'assets/audio/slime-hit-2.ogg'],
    dash: ['assets/audio/footstep.ogg'],
  };
  const levels = { slash: 0.52, hit: 0.38, dash: 0.35 };
  const soundPools = new Map();
  const POOL_SIZE = 4;
  let volume = 0.55;
  const nextSound = new Map();
  let saveTimer = 0;

  try {
    const savedValue = localStorage.getItem('swordsman.volume');
    const savedVolume = Number(savedValue);
    if (savedValue !== null && Number.isFinite(savedVolume)) volume = Math.max(0, Math.min(1, savedVolume));
  } catch (error) {
    console.error('Unable to read saved audio volume.', error);
  }

  function getPool(name) {
    if (soundPools.has(name)) return soundPools.get(name);
    const variants = sources[name];
    if (!variants) return null;
    const pool = Array.from({ length: POOL_SIZE }, (_, index) => {
      const audio = new Audio(variants[index % variants.length]);
      audio.preload = 'auto';
      audio.volume = volume * levels[name];
      return audio;
    });
    soundPools.set(name, pool);
    return pool;
  }

  function setVolume(value) {
    if (!Number.isFinite(value)) return;
    volume = Math.max(0, Math.min(1, value));
    for (const [name, pool] of soundPools) {
      for (const audio of pool) audio.volume = volume * levels[name];
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveVolume, 250);
  }

  function saveVolume() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    try {
      localStorage.setItem('swordsman.volume', String(volume));
    } catch (error) {
      console.error('Unable to save audio volume.', error);
    }
  }

  window.addEventListener('pagehide', saveVolume);

  function play(name) {
    if (volume <= 0) return;
    const pool = getPool(name);
    if (!pool) return;
    const index = nextSound.get(name) || 0;
    nextSound.set(name, index + 1);
    const audio = pool[index % pool.length];
    audio.playbackRate = name === 'slash' ? 0.94 + Math.random() * 0.12 : 1;
    audio.currentTime = 0;
    audio.play().catch(error => {
      if (error.name !== 'NotAllowedError') console.error(`Unable to play ${name} sound.`, error);
    });
  }

  window.GAME_AUDIO = {
    getVolume: () => volume,
    setVolume,
    play,
  };
})();
