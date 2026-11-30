// Project an endless staggered sheet into the viewport. The middle stays flat.
// Compression of both tile edges uses the same curve, so adjacent tiles never cross.
export function mountWall(view, styles, makeCard) {
  const tiles = new Map();
  const camera = { x: 0, y: .32 };
  const target = { ...camera };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let width, height, columns, tileW, tileH, frame = 0, lastTime = 0;
  let pointer = null, suppressClick = false;
  const mod = (n, base) => ((n % base) + base) % base;

  function project(v) {
    const magnitude = Math.abs(v);
    if (magnitude < .70) return v;
    return Math.sign(v) * (.70 + .32 * (1 - Math.exp(-((magnitude - .70) / .32))));
  }

  function paint() {
    if (!width || !height || view.hidden) return;
    const visible = new Set();
    const cx = camera.x + (columns - 1) / 2;
    const cy = camera.y;
    const rowRange = Math.ceil(height * .85 / tileH);
    const colRange = Math.ceil(width * .86 / tileW);
    const gap = width < 550 ? 8 : 13;
    for (let row = Math.floor(cy) - rowRange; row <= Math.ceil(cy) + rowRange; row++) {
      const rowShift = mod(row, 2) * .45;
      for (let col = Math.floor(cx) - colRange; col <= Math.ceil(cx) + colRange; col++) {
        const x = (col - cx + rowShift) * tileW;
        const y = (row - cy) * tileH;
        const px = v => width * (1 + project(2 * v / width)) / 2;
        const py = v => height * (1 + project(2 * v / height)) / 2;
        const left = px(x - (tileW - gap) / 2);
        const top = py(y - (tileH - gap) / 2);
        const w = px(x + (tileW - gap) / 2) - left;
        const h = py(y + (tileH - gap) / 2) - top;
        if (w < 13 || h < 11) continue;
        const key = row + '/' + col;
        const style = styles[mod(row * columns + col, styles.length)];
        visible.add(key);
        let card = tiles.get(key);
        if (!card || card.dataset.id !== style.id) {
          card?.remove();
          card = makeCard(style);
          tiles.set(key,card);
          view.append(card);
        }
        // Clip the artwork as space narrows, keeping the lettering proportional.
        const ratio = Math.min(w / (tileW - gap), h / (tileH - gap));
        const scale = Math.min(1, Math.max(.54, Math.sqrt(ratio)));
        card.style.width = (w / scale).toFixed(2) + 'px';
        card.style.height = (h / scale).toFixed(2) + 'px';
        card.style.transform = 'translate3d(' + left.toFixed(2) + 'px,' + top.toFixed(2) + 'px,0) scale(' + scale.toFixed(4) + ')';
        card.classList.toggle('peripheral', w < (tileW-gap)*.50 || h < (tileH-gap)*.58);
        const edge = Math.max(Math.abs(x) * 2 / width, Math.abs(y) * 2 / height);
        card.style.opacity = Math.max(.22, 1 - Math.max(0, edge - .70) * .88).toFixed(2);
        const tiny = w < 60 || h < 44;
        card.tabIndex = tiny ? -1 : 0;
        card.setAttribute('aria-hidden',String(tiny));
      }
    }
    for (const [key, card] of tiles) {
      if (!visible.has(key)) {
        if (card === document.activeElement) view.focus({ preventScroll: true });
        card.remove();
        tiles.delete(key);
      }
    }
  }

  function step(now) {
    frame = 0;
    if (view.hidden || !view.clientWidth) return;
    const elapsed = Math.min(60, now - (lastTime || now - 16));
    lastTime = now;
    const factor = reduced.matches ? 1 : 1 - Math.exp(-elapsed / (pointer ? 32 : 85));
    camera.x += (target.x - camera.x) * factor;
    camera.y += (target.y - camera.y) * factor;
    if (Math.abs(target.x - camera.x) + Math.abs(target.y - camera.y) > .001) {
      frame = requestAnimationFrame(step);
    } else {
      Object.assign(camera,target);
      lastTime = 0;
    }
    paint();
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(step);
  }
  function resize() {
    width = view.clientWidth;
    height = view.clientHeight;
    if (!width || !height) return;
    columns = width < 550 ? 2 : width < 870 ? 3 : width < 1470 ? 4 : 5;
    tileW = width / (columns - .52);
    tileH = Math.min(Math.max(144,tileW * .72), Math.max(120,height * .56));
    paint();
  }
  new ResizeObserver(resize).observe(view);
  view.addEventListener('wheel', e => {
    if (e.ctrlKey) return;
    e.preventDefault();
    let unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? height : 1;
    target.x += e.deltaX * unit / tileW;
    target.y += e.deltaY * unit / tileH;
    schedule();
  },{ passive: false });
  view.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    suppressClick = false;
    pointer = { id:e.pointerId, x:e.clientX, y:e.clientY, prevX:e.clientX, prevY:e.clientY, at:performance.now(), vx:0, vy:0, dragging:false };
  });
  view.addEventListener('pointermove', e => {
    if (!pointer || e.pointerId !== pointer.id) return;
    if (!pointer.dragging && Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y) < 5) return;
    if (!pointer.dragging) {
      view.setPointerCapture(e.pointerId);
      pointer.dragging = true;
      view.classList.add('dragging');
    }
    const now = performance.now(), dt = Math.max(8,now-pointer.at);
    const dx = (pointer.prevX-e.clientX)/tileW, dy = (pointer.prevY-e.clientY)/tileH;
    target.x += dx; target.y += dy;
    Object.assign(pointer,{ prevX:e.clientX,prevY:e.clientY,at:now,vx:dx/dt,vy:dy/dt });
    schedule();
  });
  function release(e) {
    if (!pointer || e.pointerId !== pointer.id) return;
    if (pointer.dragging) {
      suppressClick = true;
      if (e.type === 'pointerup' && !reduced.matches && performance.now()-pointer.at < 85) {
        const glide = v => Math.max(-1.35,Math.min(1.35,v*115));
        target.x += glide(pointer.vx); target.y += glide(pointer.vy);
      }
      schedule();
    }
    view.classList.remove('dragging');
    pointer = null;
  }
  window.addEventListener('pointerup',release);
  window.addEventListener('pointercancel',release);
  view.addEventListener('click',e => {
    if (suppressClick && e.detail !== 0) { e.stopPropagation(); suppressClick = false }
  },true);
  view.addEventListener('keydown',e => {
    const delta = {ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],PageDown:[0,2],PageUp:[0,-2]}[e.key];
    if (!delta) return;
    e.preventDefault();
    view.focus({ preventScroll:true });
    target.x += delta[0]; target.y += delta[1]; schedule();
  });
  return resize;
}
