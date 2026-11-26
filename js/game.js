// Core Game Engine: Physics, Enemies, Boss AI, Rendering, HUD & Progress Save
(() => {
  const TILE = 18;
  const VIEW_W = 360;
  const VIEW_H = 216;
  const SCALE = 2;
  const SAVE_KEY = 'srijita_quest_save_v1';

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // Input state
  const keys = { left: false, right: false, up: false, down: false, jump: false };
  let jumpJustPressed = false;
  let jumpBuffer = 0;

  // Progress state
  let save = loadSave();
  let currentLevelIdx = 0;
  let gameState = 'title'; // title, story, playing, paused, result
  let level = null;
  let world = null;

  // Entities
  let player = null;
  let enemies = [];
  let movingPlatforms = [];
  let projectiles = [];
  let particles = [];
  let floatTexts = [];
  let boss = null;
  let wormCage = null;

  let camera = { x: 0, y: 0, shake: 0 };
  let tick = 0;
  let lastTime = 0;

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { unlockedLevel: 0, completed: {}, bestScore: 0 };
  }

  function writeSave() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (_) {}
  }

  // ================= LEVEL PARSING =================
  function startLevel(idx) {
    currentLevelIdx = idx;
    const def = window.GameLevels.LEVELS[idx];
    world = window.GameLevels.getWorld(def.world);

    const grid = def.map.map((row) => row.split(''));
    const h = grid.length;
    const w = grid[0].length;

    enemies = [];
    movingPlatforms = [];
    projectiles = [];
    particles = [];
    floatTexts = [];
    boss = null;
    wormCage = null;

    const isBlocking = (ch) => ch === '#' || ch === '=' || ch === 'B' || ch === '?' || ch === 'Q' || ch === 'D';

    let spawnX = 2 * TILE;
    let spawnY = 9 * TILE;

    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        const ch = grid[r][c];
        const wx = c * TILE;
        const wy = r * TILE;

        if (ch === 'S') {
          spawnX = wx;
          spawnY = wy;
          grid[r][c] = '.';
        } else if (ch === '1' || ch === '2' || ch === '3' || ch === '4') {
          enemies.push({
            type: ch,
            x: wx + 1,
            y: ch === '3' ? wy - 2 : wy + (TILE - 16),
            w: 16,
            h: 16,
            vx: ch === '2' ? 54 : ch === '4' ? 62 : ch === '3' ? 46 : 36,
            dir: -1,
            baseY: wy - 2,
            phase: c * 0.7,
            alive: true,
            squishTimer: 0
          });
          grid[r][c] = '.';
        } else if (ch === '>') {
          let lc = c;
          while (lc > 0 && lc > c - 5 && !isBlocking(grid[r][lc - 1])) lc--;
          let rc = c;
          while (rc < w - 1 && rc < c + 5 && !isBlocking(grid[r][rc + 1])) rc++;
          let startX = lc * TILE + 2;
          let endX = (rc + 1) * TILE - 2;
          if (endX - startX < TILE * 6) {
            startX = Math.max(0, wx - TILE * 2);
            endX = Math.min(w * TILE, wx + TILE * 4);
          }
          movingPlatforms.push({
            x: wx,
            y: wy,
            w: TILE * 3,
            h: 10,
            startX,
            endX,
            vx: 38,
            pauseTimer: 0
          });
          grid[r][c] = '.';
        } else if (ch === 'Z') {
          boss = {
            x: wx,
            y: wy,
            w: 26,
            h: 28,
            hp: 5,
            maxHp: 5,
            vx: 65,
            vy: 0,
            baseY: wy - 10,
            timer: 0,
            shootTimer: 1.8,
            swoopTimer: 4.5,
            swooping: false,
            invuln: 0,
            alive: true
          };
          grid[r][c] = '.';
        } else if (ch === 'J') {
          wormCage = { x: wx - 4, y: wy - 8, w: 28, h: 28, freed: false };
          grid[r][c] = '.';
        }
      }
    }

    level = {
      def,
      grid,
      w,
      h,
      pxW: w * TILE,
      pxH: h * TILE,
      hasKey: false,
      doorOpen: false,
      checkpoint: { x: spawnX, y: spawnY },
      coinsCollected: 0,
      gemsCollected: 0
    };

    player = {
      x: spawnX,
      y: spawnY,
      w: 14,
      h: 16,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: false,
      onLadder: false,
      coyote: 0,
      hp: 3,
      maxHp: 3,
      invuln: 0,
      score: 0,
      animTime: 0
    };

    camera.x = Math.max(0, player.x - VIEW_W / 2);
    camera.y = Math.max(0, Math.min(level.pxH - VIEW_H, player.y - VIEW_H / 2));
    camera.shake = 0;

    hideAllOverlays();
    gameState = 'playing';
    window.GameAudio.startBgm(def.bgm || world.bgm);
  }

  // ================= TILE HELPERS =================
  function tileAt(c, r) {
    if (!level || r < 0 || r >= level.h || c < 0 || c >= level.w) return '.';
    return level.grid[r][c];
  }

  function isSolid(ch) {
    if (ch === '#' || ch === '=' || ch === 'B' || ch === '?' || ch === 'Q' || ch === 'u') return true;
    if (ch === 'D' && !level.doorOpen) return true;
    return false;
  }

  function isOneWay(ch) {
    return ch === 'P' || ch === 'N' || ch === 'm';
  }

  function spawnFloatText(x, y, text, color = '#ffd166') {
    floatTexts.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  function spawnParticles(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 40 + Math.random() * 70;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 30,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        color,
        size: 2 + Math.floor(Math.random() * 2)
      });
    }
  }

  function hurtPlayer(fallRespawn = false) {
    if (player.invuln > 0) return;
    player.hp--;
    window.GameAudio.sfx.hurt();
    camera.shake = 0.22;
    spawnParticles(player.x + player.w / 2, player.y + player.h / 2, '#ff477e', 10);

    if (player.hp <= 0) {
      showResult(false, 'Oh no! Srijita ran out of hearts!', 'Try again—Vansh is counting on you!');
      return;
    }

    player.invuln = 1.4;
    if (fallRespawn) {
      player.x = level.checkpoint.x;
      player.y = level.checkpoint.y;
      player.vx = 0;
      player.vy = 0;
    } else {
      player.vy = -170;
    }
  }

  // ================= UPDATE =================
  function update(dt) {
    tick++;
    if (gameState !== 'playing' || !level) return;

    const p = player;
    if (p.invuln > 0) p.invuln -= dt;
    if (camera.shake > 0) camera.shake = Math.max(0, camera.shake - dt);
    if (jumpBuffer > 0) jumpBuffer -= dt;

    // Ladder check
    const cx = Math.floor((p.x + p.w / 2) / TILE);
    const cy = Math.floor((p.y + p.h / 2) / TILE);
    const footR = Math.floor((p.y + p.h + 1) / TILE);
    const onLadderTile = tileAt(cx, cy) === 'L' || tileAt(cx, Math.floor((p.y + p.h - 2) / TILE)) === 'L';
    const aboveLadderTop = tileAt(cx, footR) === 'L' && tileAt(cx, footR - 1) !== 'L';

    if ((onLadderTile && (keys.up || keys.down)) || (aboveLadderTop && keys.down)) {
      p.onLadder = true;
    } else if (!onLadderTile) {
      p.onLadder = false;
    }

    // Horizontal movement
    const maxSpeed = 118;
    const accel = p.onGround ? (world.friction > 0.9 ? 420 : 950) : 650;
    if (keys.left) {
      p.vx = Math.max(-maxSpeed, p.vx - accel * dt);
      p.facing = -1;
    } else if (keys.right) {
      p.vx = Math.min(maxSpeed, p.vx + accel * dt);
      p.facing = 1;
    } else {
      const decel = p.onGround ? world.friction : 0.9;
      p.vx *= Math.pow(decel, dt * 60);
      if (Math.abs(p.vx) < 4) p.vx = 0;
    }

    // Vertical / Jump / Ladder
    if (p.onLadder) {
      p.vy = 0;
      if (keys.up) p.vy = -78;
      if (keys.down) p.vy = 78;
      if (jumpJustPressed) {
        p.onLadder = false;
        p.vy = -280;
        window.GameAudio.sfx.jump();
      }
    } else {
      p.vy += 700 * dt;
      if (p.vy > 360) p.vy = 360;

      if (p.onGround) p.coyote = 0.12;
      else p.coyote = Math.max(0, p.coyote - dt);

      if (jumpBuffer > 0 && p.coyote > 0) {
        p.vy = -295;
        p.onGround = false;
        p.coyote = 0;
        jumpBuffer = 0;
        window.GameAudio.sfx.jump();
      }

      // Variable jump height
      if (!keys.jump && p.vy < -120) {
        p.vy *= 0.65;
      }
    }
    jumpJustPressed = false;

    // Move X & resolve solid tiles
    p.x += p.vx * dt;
    if (p.x < 0) {
      p.x = 0;
      p.vx = 0;
    }
    if (p.x + p.w > level.pxW) {
      p.x = level.pxW - p.w;
      p.vx = 0;
    }
    resolveX(p);

    // Update moving platforms before Y
    for (const mp of movingPlatforms) {
      mp.prevX = mp.x;
      if (mp.pauseTimer > 0) {
        mp.pauseTimer -= dt;
        continue;
      }
      mp.x += mp.vx * dt;
      if (mp.x < mp.startX) {
        mp.x = mp.startX;
        mp.vx = Math.abs(mp.vx);
        mp.pauseTimer = 0.35;
      } else if (mp.x + mp.w > mp.endX) {
        mp.x = mp.endX - mp.w;
        mp.vx = -Math.abs(mp.vx);
        mp.pauseTimer = 0.35;
      }
    }

    // Move Y & resolve solid / one-way / moving platforms
    const prevBottom = p.y + p.h;
    p.y += p.vy * dt;
    p.onGround = false;
    resolveY(p, prevBottom);

    // Moving platform riding
    if (p.vy >= 0) {
      for (const mp of movingPlatforms) {
        if (
          p.x + p.w > mp.x + 2 &&
          p.x < mp.x + mp.w - 2 &&
          prevBottom <= mp.y + 4 &&
          p.y + p.h >= mp.y
        ) {
          p.y = mp.y - p.h;
          p.vy = 0;
          p.onGround = true;
          p.x += mp.x - mp.prevX;
        }
      }
    }

    if (Math.abs(p.vx) > 8 && p.onGround) {
      p.animTime += dt * 10;
    }

    // Fall out of map
    if (p.y > level.pxH + 18) {
      hurtPlayer(true);
      return;
    }

    // Interact with tiles (collectibles, hazards, checkpoints, goal)
    checkTileInteractions();

    // Update enemies
    updateEnemies(dt);

    // Update boss
    if (boss) updateBoss(dt);

    // Update projectiles
    updateProjectiles(dt);

    // Update particles & floating text
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 220 * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.y -= 22 * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatTexts.splice(i, 1);
    }

    // Smooth camera
    const targetCamX = Math.max(0, Math.min(level.pxW - VIEW_W, p.x + p.w / 2 - VIEW_W / 2));
    const targetCamY = Math.max(0, Math.min(level.pxH - VIEW_H, p.y + p.h / 2 - VIEW_H / 2));
    camera.x += (targetCamX - camera.x) * Math.min(1, dt * 8);
    camera.y += (targetCamY - camera.y) * Math.min(1, dt * 8);
  }

  function resolveX(ent) {
    const left = Math.floor(ent.x / TILE);
    const right = Math.floor((ent.x + ent.w - 0.01) / TILE);
    const top = Math.floor(ent.y / TILE);
    const bottom = Math.floor((ent.y + ent.h - 0.01) / TILE);

    for (let r = top; r <= bottom; r++) {
      for (let c = left; c <= right; c++) {
        if (isSolid(tileAt(c, r))) {
          if (ent.vx > 0) {
            ent.x = c * TILE - ent.w;
            ent.vx = 0;
          } else if (ent.vx < 0) {
            ent.x = (c + 1) * TILE;
            ent.vx = 0;
          }
        }
      }
    }
  }

  function resolveY(ent, prevBottom) {
    const left = Math.floor(ent.x / TILE);
    const right = Math.floor((ent.x + ent.w - 0.01) / TILE);
    const top = Math.floor(ent.y / TILE);
    const bottom = Math.floor((ent.y + ent.h - 0.01) / TILE);

    for (let r = top; r <= bottom; r++) {
      for (let c = left; c <= right; c++) {
        const ch = tileAt(c, r);
        const isTopLadder = ch === 'L' && tileAt(c, r - 1) !== 'L' && ent === player && !keys.down && !player.onLadder;
        if (isSolid(ch)) {
          if (ent.vy > 0) {
            ent.y = r * TILE - ent.h;
            ent.vy = 0;
            ent.onGround = true;
          } else if (ent.vy < 0) {
            ent.y = (r + 1) * TILE;
            ent.vy = 0;
            if (ent === player && (ch === '?' || ch === 'Q')) {
              level.grid[r][c] = 'u';
              window.GameAudio.sfx.bump();
              const bx = c * TILE + TILE / 2;
              const by = r * TILE;
              if (ch === '?') {
                player.score += 25;
                spawnParticles(bx, by, '#ffd166', 8);
                spawnFloatText(bx, by - 4, '+25', '#ffd166');
              } else {
                player.hp = Math.min(player.maxHp, player.hp + 1);
                player.score += 25;
                spawnParticles(bx, by, '#ff477e', 10);
                spawnFloatText(bx, by - 4, '+1 HEART!', '#ff7eb6');
              }
            }
          }
        } else if ((isOneWay(ch) || isTopLadder) && ent.vy >= 0 && prevBottom <= r * TILE + 5) {
          ent.y = r * TILE - ent.h;
          ent.vy = 0;
          ent.onGround = true;
        }
      }
    }
  }

  function checkTileInteractions() {
    const p = player;
    const left = Math.floor(p.x / TILE);
    const right = Math.floor((p.x + p.w - 0.01) / TILE);
    const top = Math.floor(p.y / TILE);
    const bottom = Math.floor((p.y + p.h - 0.01) / TILE);

    for (let r = top; r <= bottom; r++) {
      for (let c = left; c <= right; c++) {
        const ch = tileAt(c, r);
        const cx = c * TILE + TILE / 2;
        const cy = r * TILE + TILE / 2;

        if (ch === 'C') {
          level.grid[r][c] = '.';
          level.coinsCollected++;
          p.score += 10;
          window.GameAudio.sfx.coin();
          spawnParticles(cx, cy, '#ffd166', 6);
        } else if (ch === 'G') {
          level.grid[r][c] = '.';
          level.gemsCollected++;
          p.score += 50;
          window.GameAudio.sfx.gem();
          spawnParticles(cx, cy, '#4cc9f0', 10);
        } else if (ch === 'H') {
          level.grid[r][c] = '.';
          p.hp = Math.min(p.maxHp, p.hp + 1);
          p.score += 25;
          window.GameAudio.sfx.gem();
          spawnParticles(cx, cy, '#ff477e', 8);
        } else if (ch === 'K') {
          level.grid[r][c] = '.';
          level.hasKey = true;
          level.doorOpen = true;
          window.GameAudio.sfx.key();
          spawnParticles(cx, cy, '#ffd166', 14);
          spawnFloatText(cx, cy - 6, 'GATE UNLOCKED!', '#ffd166');
        } else if (ch === 'X') {
          if (level.checkpoint.x !== c * TILE) {
            level.checkpoint = { x: c * TILE, y: r * TILE - 2 };
            window.GameAudio.sfx.checkpoint();
            spawnParticles(cx, cy, '#ff9ecd', 10);
            spawnFloatText(cx, cy - 6, 'CHECKPOINT!', '#ff9ecd');
          }
        } else if (ch === 'U') {
          if (p.vy >= 0) {
            p.vy = -385;
            p.onGround = false;
            window.GameAudio.sfx.spring();
            spawnParticles(cx, cy, '#ff477e', 10);
          }
        } else if (ch === '^') {
          hurtPlayer(false);
        } else if (ch === '~') {
          hurtPlayer(true);
          return;
        } else if (ch === 'F') {
          completeLevel();
          return;
        }
      }
    }
  }

  function updateEnemies(dt) {
    const p = player;
    for (const e of enemies) {
      if (!e.alive) {
        if (e.squishTimer > 0) e.squishTimer -= dt;
        continue;
      }

      if (e.type === '3') {
        // Flying bat
        e.phase += dt * 4;
        e.x += e.vx * e.dir * dt;
        e.y = e.baseY + Math.sin(e.phase) * 14;
        const aheadC = Math.floor((e.dir > 0 ? e.x + e.w + 2 : e.x - 2) / TILE);
        const midR = Math.floor((e.y + e.h / 2) / TILE);
        if (aheadC <= 0 || aheadC >= level.w - 1 || isSolid(tileAt(aheadC, midR))) {
          e.dir *= -1;
        }
      } else {
        // Ground patrollers (1, 2, 4)
        const nextX = e.x + e.vx * e.dir * dt;
        const probeX = e.dir > 0 ? nextX + e.w + 1 : nextX - 1;
        const aheadC = Math.floor(probeX / TILE);
        const midR = Math.floor((e.y + e.h / 2) / TILE);
        const belowR = Math.floor((e.y + e.h + 4) / TILE);
        const hitWall = aheadC < 0 || aheadC >= level.w || isSolid(tileAt(aheadC, midR));
        const noFloor = !isSolid(tileAt(aheadC, belowR)) && !isOneWay(tileAt(aheadC, belowR));
        if (hitWall || noFloor) {
          e.dir *= -1;
        } else {
          e.x = nextX;
        }
      }

      // Collision with player
      if (rectsOverlap(p.x, p.y, p.w, p.h, e.x + 2, e.y + 2, e.w - 4, e.h - 4)) {
        const canStomp = e.type !== '4' && p.vy > 0 && p.y + p.h - p.vy * dt <= e.y + e.h * 0.55;
        if (canStomp) {
          e.alive = false;
          e.squishTimer = 0.35;
          p.vy = -215;
          p.score += 30;
          window.GameAudio.sfx.stomp();
          spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '#ffd166', 8);
        } else {
          hurtPlayer(false);
        }
      }
    }
  }

  function updateBoss(dt) {
    if (!boss.alive) {
      if (wormCage && rectsOverlap(player.x, player.y, player.w, player.h, wormCage.x, wormCage.y, wormCage.w, wormCage.h)) {
        completeLevel();
      }
      return;
    }

    if (boss.invuln > 0) boss.invuln -= dt;
    boss.timer += dt;

    const enraged = boss.hp <= 2;
    const speedMult = enraged ? 1.45 : 1;

    boss.x += boss.vx * speedMult * dt;
    if (boss.x < TILE * 2) {
      boss.x = TILE * 2;
      boss.vx = Math.abs(boss.vx);
    } else if (boss.x + boss.w > level.pxW - TILE * 2) {
      boss.x = level.pxW - TILE * 2 - boss.w;
      boss.vx = -Math.abs(boss.vx);
    }

    // Swoop cycle so player can stomp her!
    boss.swoopTimer -= dt;
    if (boss.swoopTimer <= 0) {
      boss.swooping = !boss.swooping;
      boss.swoopTimer = boss.swooping ? 2.4 : (enraged ? 2.8 : 3.5);
    }

    const targetY = boss.swooping ? TILE * 9.8 : boss.baseY + Math.sin(boss.timer * 3) * 14;
    boss.y += (targetY - boss.y) * Math.min(1, dt * 4);

    // Cast magic orbs (with spread so shots are not overly accurate)
    boss.shootTimer -= dt;
    if (boss.shootTimer <= 0) {
      boss.shootTimer = enraged ? 1.5 : 2.1;
      const dx = player.x + player.w / 2 - (boss.x + boss.w / 2);
      const dy = player.y + player.h / 2 - (boss.y + boss.h / 2);
      const baseAngle = Math.atan2(dy, dx);
      const spread = (Math.random() - 0.5) * 0.76; // +/- ~22 deg inaccuracy
      const angle = baseAngle + spread;
      const spd = enraged ? 105 : 86;
      projectiles.push({
        x: boss.x + boss.w / 2,
        y: boss.y + boss.h / 2,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        r: 4
      });
      window.GameAudio.sfx.spell();
    }

    // Player vs Boss
    if (rectsOverlap(player.x, player.y, player.w, player.h, boss.x + 2, boss.y + 2, boss.w - 4, boss.h - 4)) {
      if (player.vy > 0 && player.y + player.h - player.vy * dt <= boss.y + 14 && boss.invuln <= 0) {
        boss.hp--;
        boss.invuln = 0.9;
        boss.shootTimer = Math.max(boss.shootTimer, 3.2); // Hold fire for >= 3 seconds on hit
        boss.swooping = false;
        boss.swoopTimer = 2.8;
        player.vy = -245;
        player.score += 100;
        camera.shake = 0.3;
        window.GameAudio.sfx.bossHit();
        spawnParticles(boss.x + boss.w / 2, boss.y + boss.h / 2, '#ff006e', 14);

        if (boss.hp <= 0) {
          boss.alive = false;
          projectiles = [];
          if (wormCage) wormCage.freed = true;
          window.GameAudio.sfx.win();
          spawnParticles(boss.x + boss.w / 2, boss.y + boss.h / 2, '#ffd166', 24);
        }
      } else if (boss.invuln <= 0) {
        hurtPlayer(false);
      }
    }
  }

  function updateProjectiles(dt) {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.x < 0 || pr.x > level.pxW || pr.y < 0 || pr.y > level.pxH) {
        projectiles.splice(i, 1);
        continue;
      }
      if (rectsOverlap(player.x, player.y, player.w, player.h, pr.x - pr.r, pr.y - pr.r, pr.r * 2, pr.r * 2)) {
        projectiles.splice(i, 1);
        hurtPlayer(false);
      }
    }
  }

  function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  // ================= LEVEL COMPLETE & PROGRESSION =================
  function completeLevel() {
    gameState = 'result';
    window.GameAudio.stopBgm();
    window.GameAudio.sfx.win();

    save.completed[currentLevelIdx] = true;
    if (currentLevelIdx + 1 > save.unlockedLevel && currentLevelIdx + 1 < window.GameLevels.LEVELS.length) {
      save.unlockedLevel = currentLevelIdx + 1;
    }
    if (player.score > save.bestScore) save.bestScore = player.score;
    writeSave();

    const isFinal = currentLevelIdx === window.GameLevels.LEVELS.length - 1;
    if (isFinal) {
      window.GameStory.play('ending', () => {
        showResult(
          true,
          'You Saved Vansh!',
          'Witch Malvora is defeated, Vansh is human again, and you conquered all 4 worlds!',
          true
        );
      });
    } else {
      showResult(
        true,
        `${level.def.code}: ${level.def.title} Clear!`,
        'Great job, Srijita! Ready for the next stage?',
        false
      );
    }
  }

  function showResult(won, title, desc, isFinal = false) {
    gameState = 'result';
    window.GameAudio.stopBgm();
    document.getElementById('result-title').textContent = title;
    document.getElementById('result-desc').textContent = desc;
    document.getElementById('result-stats').innerHTML = `
      <span>Coins: ${level.coinsCollected}</span>
      <span>Gems: ${level.gemsCollected}</span>
      <span>Score: ${player.score}</span>
    `;

    const primary = document.getElementById('btn-result-primary');
    const secondary = document.getElementById('btn-result-secondary');

    if (won && !isFinal) {
      primary.textContent = 'Next Level →';
      primary.onclick = () => advanceFromLevel(currentLevelIdx);
    } else if (won && isFinal) {
      primary.textContent = 'Play Again';
      primary.onclick = () => startLevel(0);
    } else {
      primary.textContent = 'Retry Level';
      primary.onclick = () => startLevel(currentLevelIdx);
    }

    secondary.textContent = 'World Select';
    secondary.onclick = () => openWorldSelect();

    document.getElementById('overlay-result').classList.add('active');
  }

  function advanceFromLevel(idx) {
    const nextIdx = idx + 1;
    if (nextIdx >= window.GameLevels.LEVELS.length) return;
    const prevWorld = window.GameLevels.LEVELS[idx].world;
    const nextWorld = window.GameLevels.LEVELS[nextIdx].world;

    if (nextWorld !== prevWorld) {
      const storyKey = 'world' + nextWorld;
      hideAllOverlays();
      window.GameStory.play(storyKey, () => startLevel(nextIdx));
    } else {
      startLevel(nextIdx);
    }
  }

  // ================= RENDER =================
  function render() {
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.imageSmoothingEnabled = false;

    if (!level) {
      ctx.fillStyle = '#140e24';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      return;
    }

    const S = window.GameSprites;
    const shakeX = camera.shake > 0 ? (Math.random() - 0.5) * 5 : 0;
    const shakeY = camera.shake > 0 ? (Math.random() - 0.5) * 5 : 0;
    const cx = Math.floor(camera.x + shakeX);
    const cy = Math.floor(camera.y + shakeY);

    // Sky fill
    ctx.fillStyle = world.skyColor;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Parallax Kenney background tiles
    const bgParallax = Math.floor(cx * 0.25);
    const bgCols = world.bgColCount;
    for (let bx = -(bgParallax % 24); bx < VIEW_W; bx += 24) {
      const tileCol = world.bgColStart + (Math.floor((bx + bgParallax) / 24) % bgCols);
      S.drawBgTile(ctx, tileCol, 0, bx, VIEW_H - 96, 24, 24);
      S.drawBgTile(ctx, tileCol, 1, bx, VIEW_H - 72, 24, 24);
      S.drawBgTile(ctx, tileCol, 2, bx, VIEW_H - 48, 24, 24);
      S.drawBgTile(ctx, tileCol, 2, bx, VIEW_H - 24, 24, 24);
    }

    if (world.theme === 'citadel') {
      ctx.fillStyle = 'rgba(22, 10, 42, 0.58)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    // Visible tile bounds
    const cStart = Math.max(0, Math.floor(cx / TILE) - 1);
    const cEnd = Math.min(level.w - 1, Math.ceil((cx + VIEW_W) / TILE) + 1);
    const rStart = Math.max(0, Math.floor(cy / TILE) - 1);
    const rEnd = Math.min(level.h - 1, Math.ceil((cy + VIEW_H) / TILE) + 1);

    const animFrame = Math.floor(tick / 15) % 2;

    for (let r = rStart; r <= rEnd; r++) {
      for (let c = cStart; c <= cEnd; c++) {
        const ch = level.grid[r][c];
        if (ch === '.') continue;
        const dx = c * TILE - cx;
        const dy = r * TILE - cy;

        if (ch === '#' || ch === '=') {
          const above = tileAt(c, r - 1);
          const aboveCovered = isSolid(above) || above === '~';
          if (aboveCovered) {
            S.drawTile(ctx, world.fillTile[0], world.fillTile[1], dx, dy);
          } else {
            const leftSolid = isSolid(tileAt(c - 1, r));
            const rightSolid = isSolid(tileAt(c + 1, r));
            let tc = world.topTiles[2];
            if (!leftSolid && !rightSolid) tc = world.topTiles[0];
            else if (!leftSolid) tc = world.topTiles[1];
            else if (!rightSolid) tc = world.topTiles[3];
            S.drawTile(ctx, tc, world.platformRow, dx, dy);
          }
        } else if (ch === 'B') {
          S.drawTile(ctx, 6, 0, dx, dy);
        } else if (ch === '?') {
          S.drawTile(ctx, 10, 0, dx, dy);
        } else if (ch === 'Q') {
          S.drawTile(ctx, 11, 0, dx, dy);
        } else if (ch === 'u') {
          S.drawTile(ctx, 9, 1, dx, dy);
        } else if (ch === 'P') {
          const leftP = tileAt(c - 1, r) === 'P';
          const rightP = tileAt(c + 1, r) === 'P';
          const pc = !leftP ? 8 : !rightP ? 10 : 9;
          S.drawTile(ctx, pc, 2, dx, dy);
        } else if (ch === 'N') {
          const leftN = tileAt(c - 1, r) === 'N';
          const rightN = tileAt(c + 1, r) === 'N';
          const nc = !leftN ? 13 : !rightN ? 15 : 14;
          S.drawTile(ctx, nc, 7, dx, dy);
        } else if (ch === 'm') {
          const leftM = tileAt(c - 1, r) === 'm';
          const rightM = tileAt(c + 1, r) === 'm';
          const mc = !leftM ? 12 : !rightM ? 15 : 13;
          S.drawTile(ctx, mc, 0, dx, dy);
        } else if (ch === 's') {
          const stemRow = tileAt(c, r - 1) === 'm' ? 1 : 2;
          S.drawTile(ctx, 12, stemRow, dx, dy);
        } else if (ch === 'w') {
          const wRow = tileAt(c, r - 1) === 'w' ? 2 : 1;
          S.drawTile(ctx, 14 + animFrame, wRow, dx, dy);
        } else if (ch === 'V') {
          const upV = tileAt(c, r - 1) === 'V';
          const downV = tileAt(c, r + 1) === 'V';
          const leftV = tileAt(c - 1, r) === 'V';
          const rightV = tileAt(c + 1, r) === 'V';
          const vc = !leftV ? 17 : !rightV ? 19 : 18;
          const vr = !upV ? 0 : !downV ? 2 : 1;
          S.drawTile(ctx, vc, vr, dx, dy);
        } else if (ch === 'T') {
          const trunkRow = tileAt(c, r - 1) === 'V' ? 5 : 6;
          S.drawTile(ctx, 17, trunkRow, dx, dy);
        } else if (ch === 't') {
          S.drawTile(ctx, 4 + (c % 2), 6, dx, dy);
        } else if (ch === 'f') {
          S.drawTile(ctx, 5, 5, dx, dy);
        } else if (ch === 'a') {
          S.drawTile(ctx, 8, 4, dx, dy);
        } else if (ch === 'r') {
          S.drawTile(ctx, 8, 6, dx, dy);
        } else if (ch === 'c') {
          S.drawTile(ctx, 7, 6, dx, dy);
        } else if (ch === 'p') {
          S.drawTile(ctx, 6, 6, dx, dy);
        } else if (ch === 'o') {
          S.drawTile(ctx, 5, 7, dx, dy);
        } else if (ch === 'i') {
          S.drawTile(ctx, 9, 6, dx, dy);
          ctx.fillStyle = animFrame === 0 ? '#ffbe0b' : '#ff4d00';
          ctx.fillRect(dx + 7, dy + 2, 4, 4);
        } else if (ch === 'U') {
          S.drawTile(ctx, 8, 5, dx, dy);
        } else if (ch === 'L') {
          const ladderRow = tileAt(c, r - 1) === 'L' ? 3 : 2;
          S.drawTile(ctx, 11, ladderRow, dx, dy);
        } else if (ch === '^') {
          S.drawTile(ctx, 8, 3, dx, dy);
        } else if (ch === '~') {
          if (world.hazardType === 'lava') {
            ctx.fillStyle = '#ff4d00';
            ctx.fillRect(dx, dy + 4, TILE, TILE - 4);
            ctx.fillStyle = '#ffbe0b';
            ctx.fillRect(dx, dy + 4, TILE, 3);
          } else {
            const waterRow = tileAt(c, r - 1) === '~' ? 2 : 1;
            S.drawTile(ctx, 13, waterRow, dx, dy);
          }
        } else if (ch === 'C') {
          S.drawTile(ctx, 11 + animFrame, 7, dx, dy);
        } else if (ch === 'G') {
          S.drawTile(ctx, 7, 3, dx, dy);
        } else if (ch === 'H') {
          S.drawTile(ctx, 4, 2, dx, dy);
        } else if (ch === 'K') {
          S.drawTile(ctx, 7, 1, dx, dy);
        } else if (ch === 'D') {
          if (!level.doorOpen) {
            const topD = tileAt(c, r - 1) !== 'D';
            S.drawTile(ctx, topD ? 8 : 10, topD ? 1 : 7, dx, dy);
          }
        } else if (ch === 'X') {
          const active = level.checkpoint.x === c * TILE;
          S.drawTile(ctx, active ? 11 + animFrame : 10, 5, dx, dy);
        } else if (ch === 'F') {
          S.drawTile(ctx, 11 + animFrame, 5, dx, dy);
        }
      }
    }

    // Moving platforms + guide track
    for (const mp of movingPlatforms) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      for (let tx = mp.startX + 8; tx < mp.endX - 8; tx += 8) {
        ctx.fillRect(Math.floor(tx - cx), Math.floor(mp.y - cy + 4), 4, 2);
      }
      for (let i = 0; i < 3; i++) {
        S.drawTile(ctx, i === 0 ? 8 : i === 2 ? 10 : 9, 2, Math.floor(mp.x - cx) + i * TILE, Math.floor(mp.y - cy));
      }
    }

    // Worm Vansh in cage (Boss level)
    if (wormCage) {
      const wx = Math.floor(wormCage.x - cx);
      const wy = Math.floor(wormCage.y - cy);
      S.drawCustom(ctx, 'worm_' + animFrame, wx + 2, wy + 4, 24, 24);
      if (!wormCage.freed) {
        S.drawCustom(ctx, 'cage', wx, wy, 28, 28);
      } else {
        S.drawTile(ctx, 4, 2, wx + 8, wy - 12, 12, 12);
      }
    }

    // Enemies
    for (const e of enemies) {
      if (!e.alive && e.squishTimer <= 0) continue;
      const ex = Math.floor(e.x - cx) - 4;
      const ey = Math.floor(e.y - cy) - 8;
      const flip = e.dir > 0;
      if (!e.alive) {
        const row = e.type === '2' ? 1 : 2;
        const col = e.type === '2' ? 8 : 2;
        S.drawChar(ctx, col, row, ex, ey, 24, 24, flip);
      } else if (e.type === '1') {
        S.drawChar(ctx, animFrame, 2, ex, ey, 24, 24, flip);
      } else if (e.type === '2') {
        S.drawChar(ctx, 6 + animFrame, 1, ex, ey, 24, 24, flip);
      } else if (e.type === '3') {
        S.drawChar(ctx, 6 + animFrame, 2, ex, ey, 24, 24, flip);
      } else if (e.type === '4') {
        S.drawChar(ctx, 8, 0, ex, ey, 24, 24, flip);
      }
    }

    // Boss
    if (boss && boss.alive) {
      if (boss.invuln <= 0 || Math.floor(tick / 4) % 2 === 0) {
        S.drawCustom(
          ctx,
          'witch_' + animFrame,
          Math.floor(boss.x - cx) - 3,
          Math.floor(boss.y - cy) - 2,
          32,
          32,
          boss.vx < 0
        );
      }
      // Boss HP Bar
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(VIEW_W / 2 - 62, 32, 124, 10);
      ctx.fillStyle = '#ff006e';
      ctx.fillRect(VIEW_W / 2 - 60, 34, Math.floor((boss.hp / boss.maxHp) * 120), 6);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 7px monospace';
      ctx.fillText('WITCH MALVORA', VIEW_W / 2 - 30, 29);
    }

    // Projectiles
    for (const pr of projectiles) {
      ctx.fillStyle = '#ff006e';
      ctx.beginPath();
      ctx.arc(pr.x - cx, pr.y - cy, pr.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffbe0b';
      ctx.beginPath();
      ctx.arc(pr.x - cx, pr.y - cy, pr.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player (Srijita - pink hero)
    if (player.invuln <= 0 || Math.floor(tick / 4) % 2 === 0) {
      const pFrame = Math.floor(player.animTime) % 2;
      S.drawChar(
        ctx,
        4 + pFrame,
        0,
        Math.floor(player.x - cx) - 5,
        Math.floor(player.y - cy) - 8,
        24,
        24,
        player.facing < 0
      );
    }

    // Particles
    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.floor(pt.x - cx), Math.floor(pt.y - cy), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // Floating feedback text
    for (const ft of floatTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, Math.floor(ft.x - cx), Math.floor(ft.y - cy));
      ctx.textAlign = 'left';
    }
    ctx.globalAlpha = 1;

    // HUD
    drawHud();
  }

  function drawHud() {
    const S = window.GameSprites;
    ctx.fillStyle = 'rgba(18, 12, 34, 0.72)';
    ctx.fillRect(4, 4, VIEW_W - 8, 16);

    // Hearts
    for (let i = 0; i < player.maxHp; i++) {
      S.drawTile(ctx, i < player.hp ? 4 : 6, 2, 8 + i * 13, 5, 13, 13);
    }

    // Key indicator
    if (level.hasKey) {
      S.drawTile(ctx, 7, 1, 52, 5, 13, 13);
    }

    // Level & Score
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 8px monospace';
    ctx.fillText(`${level.def.code} ${level.def.title}`, 72, 14);

    ctx.fillStyle = '#ff9ecd';
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE ${player.score}`, VIEW_W - 10, 14);
    ctx.textAlign = 'left';
  }

  // ================= MAIN LOOP =================
  function loop(ts) {
    if (!lastTime) lastTime = ts;
    const dt = Math.min(0.033, (ts - lastTime) / 1000);
    lastTime = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // ================= UI & INPUT WIRING =================
  function hideAllOverlays() {
    document.querySelectorAll('.overlay').forEach((el) => el.classList.remove('active'));
  }

  function openWorldSelect() {
    hideAllOverlays();
    const grid = document.getElementById('worlds-grid');
    grid.innerHTML = '';

    for (const w of window.GameLevels.WORLDS) {
      const box = document.createElement('div');
      box.className = 'world-box';
      box.innerHTML = `<h3>${w.name}</h3>`;
      const list = document.createElement('div');
      list.className = 'level-btns';

      const wLevels = window.GameLevels.LEVELS.filter((l) => l.world === w.id);
      for (const lv of wLevels) {
        const btn = document.createElement('button');
        btn.className = 'level-btn';
        const unlocked = lv.index <= save.unlockedLevel;
        const done = !!save.completed[lv.index];
        btn.disabled = !unlocked;
        btn.innerHTML = `<span>${lv.code}: ${lv.title}</span><span>${done ? '★' : unlocked ? 'Play' : '🔒'}</span>`;
        btn.onclick = () => startLevel(lv.index);
        list.appendChild(btn);
      }

      box.appendChild(list);
      grid.appendChild(box);
    }

    document.getElementById('overlay-worlds').classList.add('active');
  }

  function setupEvents() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        keys.up = true;
        if (!keys.jump) {
          jumpJustPressed = true;
          jumpBuffer = 0.12;
        }
        keys.jump = true;
      }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = true;
      if (e.code === 'Space') {
        if (!keys.jump) {
          jumpJustPressed = true;
          jumpBuffer = 0.12;
        }
        keys.jump = true;
      }
      if (e.code === 'KeyR' && gameState === 'playing') startLevel(currentLevelIdx);
      if (e.code === 'KeyM') toggleMuteUi();
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        keys.up = false;
        keys.jump = false;
      }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = false;
      if (e.code === 'Space') keys.jump = false;
    });

    // Touch controls
    document.querySelectorAll('.touch-btn').forEach((btn) => {
      const k = btn.dataset.key;
      const press = (e) => {
        e.preventDefault();
        if (k === 'jump') {
          jumpJustPressed = true;
          jumpBuffer = 0.12;
        }
        keys[k] = true;
      };
      const release = (e) => {
        e.preventDefault();
        keys[k] = false;
      };
      btn.addEventListener('touchstart', press);
      btn.addEventListener('touchend', release);
      btn.addEventListener('mousedown', press);
      btn.addEventListener('mouseup', release);
    });

    document.getElementById('btn-start-story').onclick = () => {
      window.GameAudio.ensureCtx();
      hideAllOverlays();
      window.GameStory.play('intro', () => startLevel(0));
    };

    const continueBtn = document.getElementById('btn-continue');
    if (save.unlockedLevel > 0) {
      continueBtn.style.display = 'inline-block';
      continueBtn.onclick = () => {
        window.GameAudio.ensureCtx();
        startLevel(save.unlockedLevel);
      };
    }

    document.getElementById('btn-open-worlds').onclick = openWorldSelect;
    document.getElementById('btn-worlds').onclick = openWorldSelect;
    document.getElementById('btn-unlock-all').onclick = () => {
      save.unlockedLevel = window.GameLevels.LEVELS.length - 1;
      writeSave();
      openWorldSelect();
    };
    document.getElementById('btn-close-worlds').onclick = () => {
      hideAllOverlays();
      if (!level) document.getElementById('overlay-title').classList.add('active');
    };
    document.getElementById('btn-restart').onclick = () => {
      if (level) startLevel(currentLevelIdx);
    };
    document.getElementById('btn-mute').onclick = toggleMuteUi;
    document.getElementById('btn-story-next').onclick = () => window.GameStory.next();
    document.getElementById('btn-story-skip').onclick = () => window.GameStory.close();
  }

  function toggleMuteUi() {
    const m = window.GameAudio.toggleMute();
    document.getElementById('btn-mute').textContent = m ? 'Sound: OFF' : 'Sound: ON';
  }

  // Boot
  window.GameSprites.loadAll().then(() => {
    setupEvents();
    requestAnimationFrame(loop);
  });
})();
