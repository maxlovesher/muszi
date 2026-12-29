// A crate of record sleeves seen from the front: every sleeve stands on its
// edge facing the centre of the view, so you see the covers fanned out on both
// sides and the spines nearest you. On tall screens the crate turns on its side
// and runs top to bottom. Scroll, drag or use the arrow keys to dig.

import { luminance } from './color.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// The view rests in the gap between two sleeves, so none is seen edge-on.
const snap = (v) => Math.round(v - 0.5) + 0.5;

export class Crate3D {
  constructor(root, { onOpen } = {}) {
    this.root = root;
    this.onOpen = onOpen;
    root.innerHTML = '<div class="c3-stage"></div>';
    this.stage = root.firstElementChild;
    this.items = [];
    this.els = [];
    this.offset = 0;
    this.target = 0;
    this.active = false;
    this.dirty = true;
    this.#bind();
    new ResizeObserver(() => this.#measure()).observe(root);
    this.#measure();
  }

  setItems(items, { keepPosition = false } = {}) {
    const prevKey = this.items[Math.round(snap(this.target) + 0.5)]?.key;
    this.items = items;
    this.els = items.map((it) => this.#make(it));
    this.stage.replaceChildren(...this.els);
    let start = snap(items.length / 2 - 0.5);
    if (keepPosition && prevKey) {
      const i = items.findIndex((it) => it.key === prevKey);
      if (i >= 0) start = i - 0.5;
    }
    this.offset = this.target = this.#clampT(start);
    this.#measure();
  }

  // Spine/face colour can arrive later (e.g. once remote cover art is analysed).
  setColor(key, color) {
    const i = this.items.findIndex((it) => it.key === key);
    const el = this.els[i];
    if (!el) return;
    this.items[i].color = color;
    el.querySelector('.c3-face').style.setProperty('--c', color);
    const spine = el.querySelector('.c3-spine');
    spine.style.setProperty('--c', color);
    spine.style.setProperty('--ink', luminance(color) > 0.45 ? '#111' : '#fff');
  }

  show() {
    if (this.active) return;
    this.active = true;
    this.last = performance.now();
    requestAnimationFrame(this.#tick);
  }

  hide() {
    this.active = false;
  }

  step(dir) {
    this.target = this.#clampT(snap(this.target) + dir);
  }

  // The sleeve just right of centre is the one "in hand".
  openCurrent() {
    const i = Math.round(snap(this.target) + 0.5);
    if (this.items[i]) this.#open(i);
  }

  // Hands over where the sleeve is, so the album page can lift it out of here.
  #open(i) {
    const el = this.els[i];
    const r = el.querySelector('.c3-face').getBoundingClientRect();
    const from = { x: r.left + r.width / 2, y: r.top + r.height / 2, size: this.size, vertical: this.vertical, angle: el.classList.contains('is-left') ? 78 : -78 };
    this.onOpen?.(this.items[i], from);
    el.classList.add('is-taken');
  }

  #clampT(v) {
    return clamp(v, -0.5, Math.max(-0.5, this.items.length - 0.5));
  }

  #measure() {
    const w = this.root.clientWidth || innerWidth;
    const h = this.root.clientHeight || innerHeight;
    this.vertical = h > w * 1.15;
    this.size = this.vertical ? Math.min(w * 0.68, 520) : Math.min(h * 0.76, w * 0.8, 820);
    this.half = (this.vertical ? h : w) / 2;
    // A handful of records would look lost packed tight, so let them fan open.
    this.fan = clamp((9 - this.items.length) / 7, 0, 1);
    this.spacing = this.size * ((this.vertical ? 0.2 : 0.125) + 0.4 * this.fan);
    this.root.classList.toggle('is-vertical', this.vertical);
    this.root.style.setProperty('--S', `${this.size.toFixed(1)}px`);
    this.stage.style.perspective = `${(this.size * 2.5).toFixed(0)}px`;
    this.dirty = true;
    this.#render();
  }

  #make(it) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'c3';
    el.setAttribute('aria-label', `${it.title}${it.sub ? `, ${it.sub}` : ''}`);

    const inner = document.createElement('span');
    inner.className = 'c3-in';

    const face = document.createElement('span');
    face.className = 'c3-face';
    face.style.setProperty('--c', it.color);
    if (it.mosaic?.length >= 4) {
      face.classList.add('is-mosaic');
      for (const src of it.mosaic.slice(0, 4)) face.append(img(src));
    } else if (it.cover) {
      face.append(img(it.cover));
    } else {
      const gen = document.createElement('span');
      gen.className = 'c3-gen';
      gen.textContent = it.title;
      face.append(gen);
    }

    const spine = document.createElement('span');
    spine.className = 'c3-spine';
    spine.style.setProperty('--c', it.color);
    spine.style.setProperty('--ink', luminance(it.color) > 0.45 ? '#111' : '#fff');
    const text = document.createElement('span');
    text.className = 'c3-spine-text';
    const b = document.createElement('b');
    b.textContent = it.title;
    text.append(b, ` ${it.sub || ''}`);
    spine.append(text);

    inner.append(face, spine);
    el.append(inner);
    return el;
  }

  #bind() {
    let drag = null;
    let suppressClick = false;
    let snapTimer;

    const snapSoon = () => {
      clearTimeout(snapTimer);
      snapTimer = setTimeout(() => (this.target = this.#clampT(snap(this.target))), 140);
    };

    this.root.addEventListener(
      'wheel',
      (e) => {
        if (!this.items.length) return;
        e.preventDefault();
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        const unit = e.deltaMode === 1 ? 1 / 3 : 1 / 110;
        this.target = clamp(this.target + delta * unit, -0.9, this.items.length - 0.1);
        snapSoon();
      },
      { passive: false },
    );

    this.root.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !this.items.length) return;
      const x = this.vertical ? e.clientY : e.clientX;
      drag = { x, off: this.target, t: performance.now(), v: 0, lastX: x, lastT: performance.now(), moved: false };
    });
    window.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const x = this.vertical ? e.clientY : e.clientX;
      const dx = x - drag.x;
      if (Math.abs(dx) > 6) drag.moved = true;
      if (!drag.moved) return;
      const now = performance.now();
      drag.v = (x - drag.lastX) / Math.max(1, now - drag.lastT);
      drag.lastX = x;
      drag.lastT = now;
      this.target = this.offset = clamp(drag.off - dx / this.spacing, -1, this.items.length);
      this.dirty = true;
    });
    window.addEventListener('pointerup', () => {
      if (!drag) return;
      if (drag.moved) {
        suppressClick = true;
        setTimeout(() => (suppressClick = false), 0);
        const fling = (-drag.v * 220) / this.spacing;
        this.target = this.#clampT(snap(this.target + fling));
      }
      drag = null;
    });

    this.stage.addEventListener('click', (e) => {
      if (suppressClick) return;
      const el = e.target.closest('.c3');
      if (!el) return;
      const i = this.els.indexOf(el);
      if (i >= 0) this.#open(i);
    });
  }

  #tick = (now) => {
    if (!this.active) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const d = this.target - this.offset;
    if (Math.abs(d) > 0.0005) {
      this.offset += d * (1 - Math.exp(-dt * 11));
      this.dirty = true;
    }
    this.#render();
    requestAnimationFrame(this.#tick);
  };

  #render() {
    if (!this.dirty) return;
    this.dirty = false;
    const { spacing, vertical } = this;
    // Near edges come towards you and appear this much further out.
    const near = 2.5 / 2;
    // All sleeves stand parallel; perspective alone fans them open. With only a
    // few, turn them towards you a little as well.
    const a = 90 - 30 * this.fan;
    this.els.forEach((el, i) => {
      const d = i - this.offset;
      const at = Math.abs(d) * spacing * near;
      const gone = at > this.half + this.size * 0.6;
      el.style.display = gone ? 'none' : '';
      if (gone) return;
      const left = d < 0;
      el.classList.toggle('is-left', left);
      el.classList.toggle('is-far', at > this.half * 0.86);
      const pos = (d * spacing).toFixed(1);
      el.style.transform = vertical
        ? `translate3d(0, ${pos}px, 0) rotateX(${left ? -a : a}deg)`
        : `translate3d(${pos}px, 0, 0) rotateY(${left ? a : -a}deg)`;
    });
  }
}

function img(src) {
  const i = new Image();
  i.src = src;
  i.alt = '';
  i.decoding = 'async';
  i.draggable = false;
  return i;
}
