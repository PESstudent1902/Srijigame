// Sprite sheet loader + procedural pixel-art sprites for Worm Vansh, Human Vansh & Evil Witch
window.GameSprites = (() => {
  const sheets = {
    tiles: new Image(),
    chars: new Image(),
    bg: new Image()
  };

  let loaded = false;
  const custom = {};

  function createPixelCanvas(w, h, drawFn) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    drawFn(ctx, w, h);
    return c;
  }

  function buildCustomSprites() {
    // Worm Vansh (24x24, 2 frames)
    for (let frame = 0; frame < 2; frame++) {
      custom['worm_' + frame] = createPixelCanvas(24, 24, (ctx) => {
        const dy = frame === 0 ? 0 : -1;
        // Dark outline
        ctx.fillStyle = '#3d1c2e';
        ctx.fillRect(3, 15 + dy, 5, 6);
        ctx.fillRect(7, 14 - dy, 5, 7);
        ctx.fillRect(11, 13 + dy, 6, 8);
        ctx.fillRect(14, 8 + dy, 7, 9);

        // Worm body (cute coral-pink segments)
        ctx.fillStyle = '#ff7eb6';
        ctx.fillRect(4, 16 + dy, 3, 4);
        ctx.fillRect(8, 15 - dy, 3, 5);
        ctx.fillRect(12, 14 + dy, 4, 6);
        ctx.fillRect(15, 9 + dy, 5, 7);

        // Belly highlight
        ctx.fillStyle = '#ffb8d9';
        ctx.fillRect(16, 10 + dy, 3, 3);
        ctx.fillRect(12, 15 + dy, 2, 2);

        // Cute eyes
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(16, 10 + dy, 2, 2);
        ctx.fillRect(19, 10 + dy, 2, 2);
        ctx.fillStyle = '#1b1124';
        ctx.fillRect(17, 11 + dy, 1, 1);
        ctx.fillRect(20, 11 + dy, 1, 1);

        // Tiny blush
        ctx.fillStyle = '#ff477e';
        ctx.fillRect(15, 13 + dy, 2, 1);
      });
    }

    // Human Vansh (24x24)
    custom.vansh = createPixelCanvas(24, 24, (ctx) => {
      // Outline & hair
      ctx.fillStyle = '#241930';
      ctx.fillRect(7, 3, 10, 18);
      ctx.fillRect(6, 5, 12, 11);
      // Hair
      ctx.fillStyle = '#3d2817';
      ctx.fillRect(7, 4, 10, 4);
      ctx.fillRect(7, 7, 2, 3);
      // Face
      ctx.fillStyle = '#f5c29b';
      ctx.fillRect(8, 7, 8, 6);
      // Eyes / Glasses
      ctx.fillStyle = '#1d1d2b';
      ctx.fillRect(9, 9, 2, 2);
      ctx.fillRect(13, 9, 2, 2);
      ctx.fillRect(11, 9, 2, 1);
      // Smile
      ctx.fillStyle = '#c96f5b';
      ctx.fillRect(11, 11, 2, 1);
      // Hoodie (blue)
      ctx.fillStyle = '#3a86ff';
      ctx.fillRect(7, 13, 10, 6);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(11, 14, 2, 3);
      // Pants & shoes
      ctx.fillStyle = '#2b2d42';
      ctx.fillRect(8, 19, 3, 3);
      ctx.fillRect(13, 19, 3, 3);
    });

    // Evil Witch Malvora (32x32, 2 frames)
    for (let frame = 0; frame < 2; frame++) {
      custom['witch_' + frame] = createPixelCanvas(32, 32, (ctx) => {
        const hover = frame === 0 ? 0 : 1;
        // Pointed hat
        ctx.fillStyle = '#1b1129';
        ctx.fillRect(13, 2 + hover, 6, 3);
        ctx.fillRect(11, 5 + hover, 10, 4);
        ctx.fillRect(7, 9 + hover, 18, 3);
        // Hat purple band
        ctx.fillStyle = '#9d4edd';
        ctx.fillRect(10, 8 + hover, 12, 2);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(15, 8 + hover, 2, 2);

        // Face (wicked pale green)
        ctx.fillStyle = '#80ed99';
        ctx.fillRect(11, 12 + hover, 10, 7);
        // Glowing eyes
        ctx.fillStyle = '#ff006e';
        ctx.fillRect(12, 14 + hover, 2, 2);
        ctx.fillRect(18, 14 + hover, 2, 2);
        // Grin
        ctx.fillStyle = '#1b1129';
        ctx.fillRect(14, 17 + hover, 4, 1);

        // Cloak
        ctx.fillStyle = '#3c096c';
        ctx.fillRect(9, 19 + hover, 14, 9);
        ctx.fillStyle = '#5a189a';
        ctx.fillRect(11, 19 + hover, 10, 8);

        // Magic Staff
        ctx.fillStyle = '#7f4f24';
        ctx.fillRect(25, 10 + hover, 2, 19);
        ctx.fillStyle = frame === 0 ? '#ff006e' : '#ffbe0b';
        ctx.fillRect(24, 7 + hover, 4, 4);
      });
    }

    // Cage bars for Worm Vansh in Boss Arena
    custom.cage = createPixelCanvas(28, 28, (ctx) => {
      ctx.fillStyle = '#2b2d42';
      ctx.fillRect(0, 0, 28, 3);
      ctx.fillRect(0, 25, 28, 3);
      ctx.fillRect(0, 0, 3, 28);
      ctx.fillRect(25, 0, 3, 28);
      ctx.fillStyle = '#8d99ae';
      for (let x = 6; x < 24; x += 6) {
        ctx.fillRect(x, 3, 2, 22);
      }
    });
  }

  function loadAll() {
    buildCustomSprites();
    const paths = {
      tiles: 'Tilemap/tilemap_packed.png',
      chars: 'Tilemap/tilemap-characters_packed.png',
      bg: 'Tilemap/tilemap-backgrounds_packed.png'
    };
    const promises = Object.keys(paths).map((key) => new Promise((resolve) => {
      sheets[key].onload = resolve;
      sheets[key].onerror = resolve;
      sheets[key].src = paths[key];
    }));
    return Promise.all(promises).then(() => {
      loaded = true;
    });
  }

  function drawTile(ctx, col, row, dx, dy, dw = 18, dh = 18, flipX = false) {
    if (!loaded) return;
    ctx.save();
    if (flipX) {
      ctx.translate(dx + dw, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(sheets.tiles, col * 18, row * 18, 18, 18, 0, 0, dw, dh);
    } else {
      ctx.drawImage(sheets.tiles, col * 18, row * 18, 18, 18, dx, dy, dw, dh);
    }
    ctx.restore();
  }

  function drawChar(ctx, col, row, dx, dy, dw = 24, dh = 24, flipX = false) {
    if (!loaded) return;
    ctx.save();
    if (flipX) {
      ctx.translate(dx + dw, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(sheets.chars, col * 24, row * 24, 24, 24, 0, 0, dw, dh);
    } else {
      ctx.drawImage(sheets.chars, col * 24, row * 24, 24, 24, dx, dy, dw, dh);
    }
    ctx.restore();
  }

  function drawBgTile(ctx, col, row, dx, dy, dw = 24, dh = 24) {
    if (!loaded) return;
    ctx.drawImage(sheets.bg, col * 24, row * 24, 24, 24, dx, dy, dw, dh);
  }

  function drawCustom(ctx, name, dx, dy, dw, dh, flipX = false) {
    const img = custom[name];
    if (!img) return;
    const w = dw || img.width;
    const h = dh || img.height;
    ctx.save();
    if (flipX) {
      ctx.translate(dx + w, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, w, h);
    } else {
      ctx.drawImage(img, dx, dy, w, h);
    }
    ctx.restore();
  }

  return { loadAll, drawTile, drawChar, drawBgTile, drawCustom };
})();
