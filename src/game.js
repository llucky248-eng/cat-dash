/* Cat Dash — single-file canvas prototype
   Goals:
   - instant play in browser
   - tiny codebase
   - easy to iterate
*/

(() => {
  const canvas = document.getElementById('game');
  if (!canvas) throw new Error('Missing canvas');
  const ctx = canvas.getContext('2d');

  const W = canvas.width;
  const H = canvas.height;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const dist2 = (ax, ay, bx, by) => {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  };

  // Input
  const keys = new Set();
  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    // prevent page scroll
    if ([
      'ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'
    ].includes(e.code)) e.preventDefault();
  }, { passive: false });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  // Game state
  const state = {
    t: 0,
    dt: 0,
    last: performance.now(),
    score: 0,
    best: Number(localStorage.getItem('catdash_best') || '0'),
    alive: true,
    msg: 'Collect fish. Don\'t get blobbed.',
  };

  const player = {
    x: W * 0.5,
    y: H * 0.65,
    r: 18,
    vx: 0,
    vy: 0,
    speed: 340,
    dashSpeed: 840,
    dashCooldown: 0,
    dashTime: 0,
    invuln: 0,
  };

  const fish = {
    x: rand(80, W - 80),
    y: rand(90, H - 90),
    r: 14,
    wobble: rand(0, Math.PI * 2),
  };

  const blobs = [];
  const spawnBlob = () => {
    const edge = Math.floor(rand(0, 4));
    const pad = 50;
    let x = rand(pad, W - pad);
    let y = rand(pad, H - pad);
    if (edge === 0) { x = -pad; y = rand(0, H); }
    if (edge === 1) { x = W + pad; y = rand(0, H); }
    if (edge === 2) { x = rand(0, W); y = -pad; }
    if (edge === 3) { x = rand(0, W); y = H + pad; }

    const r = rand(18, 32);
    const sp = rand(90, 170) + Math.min(160, state.score * 3);

    blobs.push({
      x, y, r,
      vx: 0, vy: 0,
      speed: sp,
      wob: rand(0, Math.PI * 2),
    });
  };

  for (let i = 0; i < 3; i++) spawnBlob();

  const reset = () => {
    state.score = 0;
    state.alive = true;
    state.msg = 'Collect fish. Don\'t get blobbed.';
    player.x = W * 0.5;
    player.y = H * 0.65;
    player.vx = 0; player.vy = 0;
    player.dashCooldown = 0;
    player.dashTime = 0;
    player.invuln = 0;
    fish.x = rand(80, W - 80);
    fish.y = rand(90, H - 90);
    blobs.length = 0;
    for (let i = 0; i < 3; i++) spawnBlob();
  };

  const tryDash = () => {
    if (!state.alive) return;
    if (player.dashCooldown > 0 || player.dashTime > 0) return;

    const dirX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const dirY = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);

    let dx = dirX, dy = dirY;
    if (dx === 0 && dy === 0) {
      // dash in current velocity direction, else upward-ish
      dx = player.vx; dy = player.vy;
      const mag = Math.hypot(dx, dy);
      if (mag < 0.01) { dx = 0; dy = -1; }
    }
    const mag = Math.hypot(dx, dy) || 1;
    dx /= mag; dy /= mag;

    player.vx = dx * player.dashSpeed;
    player.vy = dy * player.dashSpeed;
    player.dashTime = 0.12;
    player.invuln = 0.12;
    player.dashCooldown = 0.55;
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') tryDash();
    if (!state.alive && e.code === 'Enter') reset();
  });

  const update = (dt) => {
    state.t += dt;

    if (player.dashCooldown > 0) player.dashCooldown -= dt;
    if (player.dashTime > 0) player.dashTime -= dt;
    if (player.invuln > 0) player.invuln -= dt;

    // Movement
    if (state.alive) {
      const ax = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const ay = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);

      const mag = Math.hypot(ax, ay);
      const nx = mag > 0 ? ax / mag : 0;
      const ny = mag > 0 ? ay / mag : 0;

      const targetSpeed = player.dashTime > 0 ? player.dashSpeed : player.speed;
      const tvx = nx * targetSpeed;
      const tvy = ny * targetSpeed;

      // Smooth acceleration
      const k = player.dashTime > 0 ? 20 : 10;
      player.vx += (tvx - player.vx) * (1 - Math.exp(-k * dt));
      player.vy += (tvy - player.vy) * (1 - Math.exp(-k * dt));

      player.x += player.vx * dt;
      player.y += player.vy * dt;
      player.x = clamp(player.x, player.r, W - player.r);
      player.y = clamp(player.y, player.r + 40, H - player.r);
    } else {
      // drift to a stop
      player.vx *= Math.pow(0.001, dt);
      player.vy *= Math.pow(0.001, dt);
      player.x += player.vx * dt;
      player.y += player.vy * dt;
    }

    // Fish wobble
    fish.wobble += dt * 3.2;

    // Blobs chase
    for (const b of blobs) {
      b.wob += dt * 2.0;
      const dx = player.x - b.x;
      const dy = player.y - b.y;
      const mag = Math.hypot(dx, dy) || 1;
      const nx = dx / mag;
      const ny = dy / mag;
      const wiggle = Math.sin(b.wob) * 0.15;
      const tx = nx * b.speed + (-ny) * b.speed * wiggle;
      const ty = ny * b.speed + (nx) * b.speed * wiggle;
      b.vx += (tx - b.vx) * (1 - Math.exp(-6 * dt));
      b.vy += (ty - b.vy) * (1 - Math.exp(-6 * dt));
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }

    // Collect fish
    if (state.alive) {
      const r = player.r + fish.r;
      if (dist2(player.x, player.y, fish.x, fish.y) < r * r) {
        state.score += 1;
        fish.x = rand(80, W - 80);
        fish.y = rand(90, H - 90);

        if (state.score % 4 === 0 && blobs.length < 20) spawnBlob();
        if (state.score === 1) state.msg = 'Nice. Fish are points.';
        if (state.score === 6) state.msg = 'Blobs speed up. Dash through tight spots.';
        if (state.score === 12) state.msg = 'You\'re cooking. Keep it clean.';
      }
    }

    // Hit detection
    if (state.alive && player.invuln <= 0) {
      for (const b of blobs) {
        const r = player.r + b.r;
        if (dist2(player.x, player.y, b.x, b.y) < r * r) {
          state.alive = false;
          state.msg = 'Blobbed. Press Enter to restart.';
          state.best = Math.max(state.best, state.score);
          localStorage.setItem('catdash_best', String(state.best));
          break;
        }
      }
    }
  };

  const draw = () => {
    // background
    ctx.clearRect(0, 0, W, H);

    // stars-ish dots
    ctx.globalAlpha = 0.8;
    for (let i = 0; i < 60; i++) {
      const x = (i * 997) % W;
      const y = (i * 613 + Math.floor(state.t * 10)) % H;
      ctx.fillStyle = `rgba(180, 220, 255, ${0.15 + (i % 7) * 0.01})`;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;

    // header bar
    ctx.fillStyle = 'rgba(10, 14, 20, 0.85)';
    ctx.fillRect(0, 0, W, 44);
    ctx.strokeStyle = 'rgba(30, 42, 54, 1)';
    ctx.beginPath();
    ctx.moveTo(0, 44.5);
    ctx.lineTo(W, 44.5);
    ctx.stroke();

    // score
    ctx.fillStyle = '#e8edf2';
    ctx.font = '600 16px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.fillText(`Score: ${state.score}`, 16, 28);
    ctx.fillStyle = '#8aa0b3';
    ctx.font = '13px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.fillText(`Best: ${state.best}`, 120, 28);

    // message
    ctx.fillStyle = '#8aa0b3';
    ctx.fillText(state.msg, 220, 28);

    // fish
    {
      const bob = Math.sin(fish.wobble) * 6;
      const x = fish.x;
      const y = fish.y + bob;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(fish.wobble * 0.7) * 0.2);

      // fish body
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // tail
      ctx.fillStyle = '#fca311';
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(-26, -8);
      ctx.lineTo(-26, 8);
      ctx.closePath();
      ctx.fill();

      // eye
      ctx.fillStyle = '#0b0f14';
      ctx.beginPath();
      ctx.arc(7, -2, 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // blobs
    for (const b of blobs) {
      const wob = Math.sin(b.wob) * 3;
      const g = ctx.createRadialGradient(b.x - 6, b.y - 6, 6, b.x, b.y, b.r + 8);
      g.addColorStop(0, '#7c3aed');
      g.addColorStop(1, '#3b0764');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + wob, 0, Math.PI * 2);
      ctx.fill();

      // eyes
      ctx.fillStyle = 'rgba(232, 237, 242, 0.9)';
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.25, b.y - b.r * 0.15, 3, 0, Math.PI * 2);
      ctx.arc(b.x + b.r * 0.15, b.y - b.r * 0.1, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // player cat (simple)
    {
      const inv = player.invuln > 0;
      const dash = player.dashTime > 0;
      const pulse = 0.8 + Math.sin(state.t * 12) * 0.08;

      ctx.save();
      ctx.translate(player.x, player.y);

      // shadow
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(0, player.r * 0.75, 18, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // body
      ctx.fillStyle = inv ? '#38bdf8' : '#cbd5e1';
      ctx.beginPath();
      ctx.ellipse(0, 0, player.r * 0.95 * pulse, player.r * 0.8 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();

      // stripes
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-4, 0, 10, -0.4, 0.2);
      ctx.arc(6, 2, 8, 2.6, 3.4);
      ctx.stroke();

      // ears
      ctx.fillStyle = inv ? '#0ea5e9' : '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(-10, -10);
      ctx.lineTo(-4, -22);
      ctx.lineTo(0, -10);
      ctx.closePath();
      ctx.moveTo(4, -10);
      ctx.lineTo(10, -22);
      ctx.lineTo(14, -10);
      ctx.closePath();
      ctx.fill();

      // face
      ctx.fillStyle = '#0b0f14';
      ctx.beginPath();
      ctx.arc(-4, -2, 2.2, 0, Math.PI * 2);
      ctx.arc(6, -2, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // dash ring
      if (dash) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, player.r + 10, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }

    // game over overlay
    if (!state.alive) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, 44, W, H - 44);
      ctx.fillStyle = '#e8edf2';
      ctx.font = '700 34px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      ctx.fillText('Game Over', W * 0.5 - 88, H * 0.5 - 10);
      ctx.font = '16px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText('Press Enter to restart', W * 0.5 - 92, H * 0.5 + 22);
    }
  };

  const tick = () => {
    const now = performance.now();
    let dt = (now - state.last) / 1000;
    state.last = now;
    dt = clamp(dt, 0, 0.05);
    update(dt);
    draw();
    requestAnimationFrame(tick);
  };

  tick();
})();
