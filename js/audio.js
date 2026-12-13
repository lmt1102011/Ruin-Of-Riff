(() => {
  const sources = {
    slash: ['assets/audio/sword-swing.wav'],
    hit: ['assets/audio/slime-hit-1.ogg', 'assets/audio/slime-hit-2.ogg'],
    playerHit: ['assets/audio/slime-hit-1.ogg', 'assets/audio/slime-hit-2.ogg'],
    dash: ['assets/audio/knife_slice.ogg', 'assets/audio/knife_slice_2.ogg'],
    footstep: ['assets/audio/footstep.ogg'],
    coin: ['assets/audio/handle_coins.ogg', 'assets/audio/handle_coins_2.ogg'],
    enemyDeath: ['assets/audio/chop.ogg'],
  };
  const levels = {
    slash: 0.52, hit: 0.38, playerHit: 0.3, dash: 0.42, footstep: 0.13,
    coin: 0.25, enemyDeath: 0.28, ui: 0.18, chest: 0.38, purchase: 0.28,
    heal: 0.24, magic: 0.2, shield: 0.2, arrow: 0.15,
  };
  const synthProfiles = {
    ui: { notes: [{ frequency: 660, delay: 0 }, { frequency: 880, delay: 0.035 }], duration: 0.12 },
    chest: { notes: [{ frequency: 130, delay: 0 }, { frequency: 196, delay: 0.055 }], duration: 0.24, wave: 'triangle' },
    purchase: { notes: [{ frequency: 523, delay: 0 }, { frequency: 784, delay: 0.07 }, { frequency: 1047, delay: 0.14 }], duration: 0.2 },
    heal: { notes: [{ frequency: 523, delay: 0 }, { frequency: 659, delay: 0.07 }, { frequency: 784, delay: 0.14 }], duration: 0.25 },
    magic: { notes: [{ frequency: 330, delay: 0 }, { frequency: 660, delay: 0.045 }, { frequency: 990, delay: 0.09 }], duration: 0.18, wave: 'triangle' },
    shield: { notes: [{ frequency: 392, delay: 0 }, { frequency: 587, delay: 0.04 }], duration: 0.16, wave: 'triangle' },
    arrow: { notes: [{ frequency: 880, delay: 0 }, { frequency: 440, delay: 0.035 }], duration: 0.08, wave: 'triangle' },
  };
  const soundPools = new Map();
  const POOL_SIZE = 4;
  let volume = 0.55;
  const nextSound = new Map();
  const lastPlayedAt = new Map();
  const minimumIntervals = {
    coin: 55, footstep: 180, hit: 45, playerHit: 100, enemyDeath: 55,
    heal: 140, magic: 120, shield: 90,
  };
  let audioContext = null;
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

  function playSynth(name) {
    const profile = synthProfiles[name];
    if (!profile) return;
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) return;
    try {
      if (!audioContext) audioContext = new AudioContextConstructor();
      if (audioContext.state === 'suspended') {
        audioContext.resume().catch(error => {
          if (error.name !== 'NotAllowedError') console.error('Unable to resume game audio.', error);
        });
      }
      const now = audioContext.currentTime;
      for (const note of profile.notes) {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const start = now + note.delay;
        const duration = profile.duration;
        oscillator.type = profile.wave || 'sine';
        oscillator.frequency.setValueAtTime(note.frequency, start);
        if (name === 'chest') {
          oscillator.frequency.exponentialRampToValueAtTime(
            Math.max(45, note.frequency * 0.55), start + duration,
          );
        }
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(volume * levels[name], start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(start);
        oscillator.stop(start + duration + 0.01);
      }
      if (name === 'chest') {
        const length = Math.floor(audioContext.sampleRate * 0.12);
        const buffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
        const channel = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          channel[i] = (Math.random() * 2 - 1) * (1 - i / length);
        }
        const noise = audioContext.createBufferSource();
        const filter = audioContext.createBiquadFilter();
        const gain = audioContext.createGain();
        noise.buffer = buffer;
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(900, now);
        gain.gain.setValueAtTime(volume * levels.chest * 0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(audioContext.destination);
        noise.start(now);
      }
    } catch (error) {
      console.error(`Unable to synthesize ${name} sound.`, error);
    }
  }

  function play(name) {
    if (volume <= 0) return;
    const interval = minimumIntervals[name] || 0;
    const now = performance.now();
    const lastPlayed = lastPlayedAt.get(name);
    if (interval && lastPlayed !== undefined && now - lastPlayed < interval) return;
    if (interval) lastPlayedAt.set(name, now);
    const pool = getPool(name);
    if (!pool) {
      playSynth(name);
      return;
    }
    const index = nextSound.get(name) || 0;
    nextSound.set(name, index + 1);
    const audio = pool[index % pool.length];
    audio.playbackRate = name === 'slash' || name === 'dash'
      ? 0.94 + Math.random() * 0.12
      : name === 'playerHit' ? 0.9 + Math.random() * 0.08 : 1;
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
