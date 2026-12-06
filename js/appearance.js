(() => {
  const defaultPalette = Object.freeze({
    coat: '#5579b8',
    belt: '#956341',
  });
  const cache = new Map();
  let palette = { ...defaultPalette };

  function tint(image, layer, override) {
    const color = override ? override[layer] : palette[layer];
    if (!color || !image.complete || !image.naturalWidth) return image;
    const key = `${image.src}|${layer}|${color}`;
    if (cache.has(key)) return cache.get(key);

    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const red = parseInt(color.slice(1, 3), 16);
    const green = parseInt(color.slice(3, 5), 16);
    const blue = parseInt(color.slice(5, 7), 16);

    for (let i = 0; i < pixels.data.length; i += 4) {
      if (pixels.data[i + 3] === 0) continue;
      const brightness = (pixels.data[i] + pixels.data[i + 1] + pixels.data[i + 2]) / 3;
      const shade = 0.48 + 0.52 * brightness / 255;
      pixels.data[i] = Math.round(red * shade);
      pixels.data[i + 1] = Math.round(green * shade);
      pixels.data[i + 2] = Math.round(blue * shade);
    }

    context.putImageData(pixels, 0, 0);
    cache.set(key, canvas);
    return canvas;
  }

  window.SPRITE_APPEARANCE = {
    defaults: defaultPalette,
    getPalette: () => ({ ...palette }),
    setPalette(next) {
      palette = { ...defaultPalette, ...next };
    },
    tint,
  };
})();
