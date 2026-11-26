// Story cutscenes with live pixel-art scenes on the story canvas
window.GameStory = (() => {
  const scenes = {
    intro: [
      {
        speaker: 'Narrator',
        text: 'One sunny afternoon in Whispering Meadows, Srijita and Vansh were enjoying a peaceful picnic...',
        scene: 'picnic'
      },
      {
        speaker: 'Evil Witch Malvora',
        text: 'Mwahahaha! Too much happiness! Let us see how you like it when I turn your boyfriend into a WORM!',
        scene: 'zap'
      },
      {
        speaker: 'Worm Vansh',
        text: 'Wriggle?! Hey!! I have no arms! Srijita, help! She is taking me to her Citadel!',
        scene: 'kidnap'
      },
      {
        speaker: 'Srijita',
        text: 'Hold on, Vansh! No witch is keeping us apart—I am coming to rescue you!',
        scene: 'hero'
      }
    ],
    world2: [
      {
        speaker: 'Srijita',
        text: 'We made it past the Meadows! Look—tiny worm-shaped tracks leading into Sunset Canyon!',
        scene: 'hero'
      }
    ],
    world3: [
      {
        speaker: 'Worm Vansh (Note)',
        text: '"Dear Srijita, it is freezing up here in Frostbite Peaks! Stay warm & watch out for the slippery ice! - Love, Worm Vansh"',
        scene: 'worm_note'
      }
    ],
    world4: [
      {
        speaker: 'Evil Witch Malvora',
        text: 'You actually made it to my Citadel?! You will never defeat me and my shadow guards!',
        scene: 'witch_taunt'
      },
      {
        speaker: 'Srijita',
        text: 'Watch me! Give Vansh back right now!',
        scene: 'hero'
      }
    ],
    ending: [
      {
        speaker: 'Evil Witch Malvora',
        text: 'Nooo! My magic! How could a single jump-kicking hero defeat me?! *POOF!*',
        scene: 'witch_defeat'
      },
      {
        speaker: 'Vansh',
        text: 'I am human again!! Thank you, Srijita! You crossed four whole worlds just to save me!',
        scene: 'reunion'
      },
      {
        speaker: 'Vansh (For Srijita)',
        text: 'You are my favorite player two, my hero, and my whole world. Happy adventure, Srijita!',
        scene: 'reunion_hearts'
      }
    ]
  };

  let activeSlides = [];
  let slideIdx = 0;
  let onDone = null;
  let animFrame = null;
  let tick = 0;

  function drawScene(ctx, w, h, sceneName) {
    tick++;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);

    // Sky / backdrop
    const dark = sceneName.includes('witch') || sceneName === 'zap' || sceneName === 'kidnap';
    ctx.fillStyle = dark ? '#24143b' : '#9fe3f7';
    ctx.fillRect(0, 0, w, h);

    // Ground strip
    ctx.fillStyle = dark ? '#3c2459' : '#52b788';
    ctx.fillRect(0, h - 26, w, 26);

    const S = window.GameSprites;
    const bounce = Math.sin(tick * 0.12) * 3;
    const frame = Math.floor(tick / 15) % 2;

    if (sceneName === 'picnic') {
      S.drawChar(ctx, 4 + frame, 0, 110, h - 74, 48, 48); // Srijita
      S.drawCustom(ctx, 'vansh', 180, h - 74, 48, 48);
      S.drawTile(ctx, 4, 2, 158, h - 98 + bounce, 24, 24); // Heart
    } else if (sceneName === 'zap') {
      S.drawChar(ctx, 4, 0, 70, h - 74, 48, 48);
      S.drawCustom(ctx, 'worm_' + frame, 165, h - 68, 42, 42);
      S.drawCustom(ctx, 'witch_' + frame, 240, 26 + bounce, 64, 64, true);
      // Magic zap beam
      ctx.strokeStyle = '#ff006e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(245, 56 + bounce);
      ctx.lineTo(185, h - 50);
      ctx.stroke();
    } else if (sceneName === 'kidnap') {
      S.drawChar(ctx, 4 + frame, 0, 60, h - 74, 48, 48);
      const flyX = 210 + Math.sin(tick * 0.06) * 20;
      S.drawCustom(ctx, 'witch_' + frame, flyX, 18 + bounce, 64, 64);
      S.drawCustom(ctx, 'worm_' + frame, flyX - 30, 50 + bounce, 36, 36);
    } else if (sceneName === 'hero') {
      S.drawChar(ctx, 4 + frame, 0, 150, h - 74, 48, 48);
    } else if (sceneName === 'worm_note') {
      ctx.fillStyle = '#d9f2fa';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, h - 26, w, 26);
      S.drawCustom(ctx, 'worm_' + frame, 155, h - 68, 48, 48);
    } else if (sceneName === 'witch_taunt') {
      S.drawCustom(ctx, 'witch_' + frame, 148, 22 + bounce, 68, 68);
    } else if (sceneName === 'witch_defeat') {
      ctx.fillStyle = '#ffbe0b';
      for (let i = 0; i < 6; i++) {
        const px = 180 + Math.cos(tick * 0.1 + i) * 45;
        const py = 65 + Math.sin(tick * 0.1 + i) * 28;
        ctx.fillRect(px, py, 6, 6);
      }
      S.drawCustom(ctx, 'worm_' + frame, 158, h - 68, 44, 44);
    } else if (sceneName === 'reunion' || sceneName === 'reunion_hearts') {
      S.drawChar(ctx, 4 + frame, 0, 120, h - 74, 48, 48);
      S.drawCustom(ctx, 'vansh', 185, h - 74, 48, 48);
      S.drawTile(ctx, 4, 2, 165, h - 100 + bounce, 28, 28);
      if (sceneName === 'reunion_hearts') {
        for (let i = 0; i < 5; i++) {
          const hx = 60 + i * 60;
          const hy = 20 + ((tick + i * 17) % 50);
          S.drawTile(ctx, 4, 2, hx, h - 70 - hy * 0.5, 18, 18);
        }
      }
    }
  }

  function play(key, callback) {
    activeSlides = scenes[key] || [];
    if (!activeSlides.length) {
      if (callback) callback();
      return;
    }
    slideIdx = 0;
    onDone = callback;
    document.getElementById('overlay-story').classList.add('active');
    renderSlide();

    const canvas = document.getElementById('story-canvas');
    const ctx = canvas.getContext('2d');
    if (animFrame) cancelAnimationFrame(animFrame);
    const loop = () => {
      const slide = activeSlides[slideIdx];
      if (slide) drawScene(ctx, canvas.width, canvas.height, slide.scene);
      animFrame = requestAnimationFrame(loop);
    };
    animFrame = requestAnimationFrame(loop);
  }

  function renderSlide() {
    const slide = activeSlides[slideIdx];
    if (!slide) return;
    document.getElementById('story-speaker').textContent = slide.speaker;
    document.getElementById('story-text').textContent = slide.text;
    const nextBtn = document.getElementById('btn-story-next');
    nextBtn.textContent = slideIdx === activeSlides.length - 1 ? 'Let’s Go!' : 'Next →';
  }

  function next() {
    if (slideIdx < activeSlides.length - 1) {
      slideIdx++;
      renderSlide();
    } else {
      close();
    }
  }

  function close() {
    if (animFrame) {
      cancelAnimationFrame(animFrame);
      animFrame = null;
    }
    document.getElementById('overlay-story').classList.remove('active');
    if (onDone) {
      const cb = onDone;
      onDone = null;
      cb();
    }
  }

  return { play, next, close };
})();
