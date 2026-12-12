(() => {
  const sources = {
    slash: ['assets/audio/sword-swing.wav'],
    hit: ['assets/audio/slime-hit-1.ogg', 'assets/audio/slime-hit-2.ogg'],
    dash: ['assets/audio/footstep.ogg'],
  };
  const levels = { slash: 0.52, hit: 0.38, dash: 0.35, ui: 0.18, chest: 0.38, purchase: 0.28 };
  const soundPools = new Map();
  const POOL_SIZE = 4;
  let volume = 0.55;
  const nextSound = new Map();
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
    if (!['ui', 'chest', 'purchase'].includes(name)) return;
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
      const notes = name === 'purchase'
        ? [{ frequency: 523, delay: 0 }, { frequency: 784, delay: 0.07 }, { frequency: 1047, delay: 0.14 }]
        : name === 'ui'
          ? [{ frequency: 660, delay: 0 }, { frequency: 880, delay: 0.035 }]
          : [{ frequency: 130, delay: 0 }, { frequency: 196, delay: 0.055 }];
      for (const note of notes) {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const start = now + note.delay;
        const duration = name === 'chest' ? 0.24 : 0.12;
        oscillator.type = name === 'chest' ? 'triangle' : 'sine';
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
    const pool = getPool(name);
    if (!pool) {
      playSynth(name);
      return;
    }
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
