/* 玻璃控件只负责反馈。选中状态、键盘导航由各自的原生按钮和业务脚本管理。 */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const plain = matchMedia('(forced-colors: active), (prefers-reduced-transparency: reduce), (prefers-contrast: more)');

  // 轨道是定位容器。用 offset 坐标避免弹窗入场、页面滚动干扰测量。
  function glide(track) {
    const current = '[aria-selected="true"], [aria-pressed="true"], [aria-current="page"], [aria-current="true"]';
    const itemOf = node => {
      const item = node?.closest('button, a');
      if (item?.parentElement?.parentElement === track && item.parentElement.matches('li')) return item.parentElement;
      return item?.parentElement === track ? item : null;
    };
    let over = null;
    function place() {
      const active = itemOf(track.querySelector(current));
      const item = over || itemOf(track.querySelector(':focus-visible')) || active;
      if (!item?.offsetWidth) {
        track.removeAttribute('data-ready');
        return;
      }
      track.style.setProperty('--slide-x', item.offsetLeft + 'px');
      track.style.setProperty('--slide-y', item.offsetTop + 'px');
      track.style.setProperty('--slide-w', item.offsetWidth + 'px');
      track.style.setProperty('--slide-h', item.offsetHeight + 'px');
      track.toggleAttribute('data-preview', item !== active);
      track.setAttribute('data-ready', '');
    }
    track.addEventListener('pointerover', event => {
      if (!fine.matches || event.pointerType === 'touch') return;
      const item = itemOf(event.target);
      if (item && over !== item) { over = item; place(); }
    });
    track.addEventListener('pointerleave', () => { over = null; place(); });
    track.addEventListener('focusin', () => { over = null; place(); });
    track.addEventListener('focusout', () => queueMicrotask(place));
    const changes = new MutationObserver(place);
    changes.observe(track, { subtree: true, attributes: true, attributeFilter: ['aria-selected', 'aria-pressed', 'aria-current'] });
    const sizes = new ResizeObserver(place);
    sizes.observe(track);
    for (const child of track.children) sizes.observe(child);
    place();
  }
  // 课文的语速按钮由后加载的 lesson.js 插入，一并等 defer 脚本就绪后测量。
  if (typeof ResizeObserver === 'function') {
    document.addEventListener('DOMContentLoaded', () => {
      document.querySelectorAll('[data-glide]').forEach(glide);
    }, { once: true });
  }

  // 一张小位移图只编码采样偏移。直接折射浏览器合成的背景，不抓屏、不复制底下的文字。
  const svg = (tag, attrs) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  };
  const optics = window.CSS?.supports('backdrop-filter', 'url("#dusk-optics")');
  const filters = new Map();
  let defs;
  // 简报的两片纹理对角对称。直接在位移后的坐标上画等高线，得到可翻转复用的
  // 透明蒙版。这样浏览器不必对包含多个 SVG 的图层分别做滤镜裁切。
  function contourMask(image, w, h, power) {
    const { width, height, data } = image;
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i += 4) {
        const u = (x + .5) / width + (data[i] - 128) * power / (255 * w);
        const v = (y + .5) / height + (data[i + 1] - 128) * power / (255 * h);
        const distance = ((u - .72) / .34) ** 2 + ((v - .22) / .46) ** 2;
        data[i + 3] = 0;
        if (distance >= 1) continue;
        const r = Math.sqrt(((u - .42) * w / 13) ** 2 + ((v - .68) * h / 10) ** 2);
        const line = Math.max(0, 1 - 6.5 * Math.abs(r - Math.round(r)));
        data[i] = data[i + 1] = data[i + 2] = 255;
        data[i + 3] = 186 * line * Math.min(1, (1 - distance) * 1.5);
      }
    }
  }
  function displacement(id, w, h, radius, rim, power, contours = false) {
    const old = filters.get(id);
    if (old?.w === w && old.h === h && old.radius === radius) return old.url;
    // 让整页弹窗的映射也保持轻量。用实测 CSS 像素标定 feImage，避免缩放时镜心偏移。
    const scale = Math.min(2, (contours ? 590 : 384) / Math.sqrt(w * h));
    const map = document.createElement('canvas');
    const cw = map.width = Math.ceil(w * scale);
    const ch = map.height = Math.ceil(h * scale);
    const ctx = map.getContext('2d');
    if (!ctx) return;
    const pixels = ctx.createImageData(cw, ch);
    const rgba = pixels.data;
    const halfX = w / 2 - radius, halfY = h / 2 - radius;
    for (let y = 0; y < ch; y++) {
      const py = (y + .5) * h / ch - h / 2;
      const dy = Math.max(0, Math.abs(py) - halfY);
      for (let x = 0; x < cw; x++) {
        const px = (x + .5) * w / cw - w / 2;
        const dx = Math.max(0, Math.abs(px) - halfX);
        const i = (y * cw + x) * 4;
        rgba[i] = rgba[i + 1] = 128;
        rgba[i + 3] = 255;
        if (!rim) {
          // 球面透镜：中心放大，外圈压缩。
          const r = Math.min(1, (px * px + py * py) / (radius * radius));
          const bend = 255 * (-.38 + .58 * r * r * r) / radius;
          rgba[i] += px * bend;
          rgba[i + 1] += py * bend;
        } else if (dx + dy > radius - rim) {
          // 圆角矩形距外沿的距离。肩部将纹理向内卷起，再平滑返回平面。
          const len = Math.sqrt(dx * dx + dy * dy);
          const depth = (radius - len) / rim;
          if (depth >= 1 || !len) continue;
          const t = Math.max(0, depth);
          const bend = (1 - t) ** 2 * (74 + 110 * Math.sin(t * Math.PI)) / len;
          rgba[i] -= Math.sign(px) * dx * bend;
          rgba[i + 1] -= Math.sign(py) * dy * bend;
        }
      }
    }
    if (contours) contourMask(pixels, w, h, power);
    ctx.putImageData(pixels, 0, 0);
    if (contours) {
      const url = 'url("' + map.toDataURL() + '")';
      filters.set(id, { w, h, radius, url });
      return url;
    }
    if (!defs) {
      defs = svg('svg', { width: 0, height: 0, 'aria-hidden': 'true' });
      defs.style.position = 'absolute';
      document.body.append(defs);
    }
    const filter = svg('filter', { id, x: 0, y: 0, width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' });
    filter.append(svg('feImage', { width: w, height: h, href: map.toDataURL(), preserveAspectRatio: 'none', result: 'map' }),
      svg('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', xChannelSelector: 'R', yChannelSelector: 'G', scale: power }));
    if (old) old.filter.replaceWith(filter);
    else defs.append(filter);
    const url = 'url("#' + id + '")';
    filters.set(id, { filter, w, h, radius, url });
    return url;
  }

  function makeLens(target) {
    if (plain.matches || !optics) return;
    const d = parseFloat(getComputedStyle(target, '::after').width);
    if (!d) return;
    const url = displacement('dusk-optics-' + Math.round(d), d, d, d / 2, 0, d / 2);
    if (url) target.style.setProperty('--lens-filter', url);
  }

  // 每个控件只有一个可替换的滤镜。隐藏的抽屉和弹窗在真正打开时才分配资源。
  if (optics && typeof ResizeObserver === 'function') {
    const surfaces = [...document.querySelectorAll('[data-glass]')];
    const refresh = target => {
      if (plain.matches) return;
      const w = target.offsetWidth, h = target.offsetHeight;
      if (!w || !h) return;
      const radius = Math.min(parseFloat(getComputedStyle(target).borderTopLeftRadius), w / 2, h / 2);
      if (!radius) return;
      const seam = Math.min(radius, Number(target.dataset.glass) || 10);
      try {
        const field = target.querySelector(':scope > .today-light');
        const url = displacement('dusk-rim-' + surfaces.indexOf(target), w, h, radius, seam, 3.9 * seam, !!field);
        if (url && field) field.style.setProperty('--contours', url);
        else if (url) target.style.setProperty('--rim-filter', url);
      } catch {
        // 用户禁用 Canvas 导出时仍有 CSS 反射和清晰的可点击表面。
      }
    };
    const observer = new ResizeObserver(entries => entries.forEach(({ target }) => refresh(target)));
    surfaces.forEach(target => observer.observe(target));
    plain.addEventListener('change', () => surfaces.forEach(refresh));

    // 桌面原生选择器仍由浏览器处理定位、键盘和选择。选项变化后按本次内容建图。
    if (CSS.supports('appearance', 'base-select') && CSS.supports('selector(::picker(select))')) {
      document.querySelectorAll('select.pg-input').forEach((field, i) => {
        const open = () => {
          if (!fine.matches || plain.matches) return;
          const width = Math.max(180, field.offsetWidth);
          const height = 14 + Math.min(8, field.options.length) * 36;
          try {
            const url = displacement('dusk-picker-' + i, width, height, 18, 11, 34);
            if (url) field.style.setProperty('--picker-filter', url);
          } catch {}
        };
        field.addEventListener('pointerdown', open, { passive: true });
        field.addEventListener('keydown', open);
      });
    }
  }

  function activity(grid) {
    const tip = grid.parentElement.querySelector('.river-tip');
    const compact = matchMedia('(max-width: 767px)');
    const all = [...grid.querySelectorAll('i:not([data-future])')];
    if (!tip || !all.length) return;
    const labels = all.map(cell => cell.title);
    const summary = grid.getAttribute('aria-label');
    const firstCompact = all.findIndex(cell => !cell.hasAttribute('data-wide'));
    // 只重画镜下的九格。Firefox 和 WebKit 能解析 backdrop-filter: url(...)
    // 但未必合成位移；直接过滤这九格的图形可保留同样的光学效果。
    const sample = document.createElement('span');
    sample.className = 'river-sample';
    sample.setAttribute('aria-hidden', 'true');
    const pixels = Array.from({ length: 9 }, () => sample.appendChild(document.createElement('span')));
    grid.append(sample);
    let start = 0;
    let index = all.length - 1;
    let prepared = false;
    all.forEach(cell => cell.removeAttribute('title'));
    grid.setAttribute('role', 'slider');
    grid.setAttribute('aria-describedby', 'river-help');
    grid.setAttribute('aria-valuemin', '1');
    grid.tabIndex = 0;
    function dismiss() {
      tip.hidden = true;
      grid.removeAttribute('data-tracking');
    }
    function select(next, show = true) {
      index = Math.max(start, Math.min(all.length - 1, next));
      grid.setAttribute('aria-valuenow', index - start + 1);
      grid.setAttribute('aria-valuetext', labels[index]);
      if (!show) return;
      const cell = all[index];
      grid.style.setProperty('--lens-x', cell.offsetLeft + cell.offsetWidth / 2 + 'px');
      grid.style.setProperty('--lens-y', cell.offsetTop + cell.offsetHeight / 2 + 'px');
      pixels.forEach((pixel, i) => {
        const row = i % 3 - 1, col = Math.floor(i / 3) - 1;
        const n = index + 7 * col + row;
        const source = n < start || index % 7 + row < 0 || index % 7 + row > 6 ? null : all[n];
        pixel.dataset.level = source?.dataset.level || '';
        pixel.dataset.count = source?.dataset.count || '';
      });
      tip.textContent = labels[index];
      tip.hidden = false;
      grid.setAttribute('data-tracking', '');
      if (!prepared && !plain.matches) {
        prepared = true;
        // 禁止 Canvas 或 SVG 滤镜时退回普通选中圈，日期和计数照常可读。
        try { makeLens(grid); } catch {}
      }
    }
    function fit() {
      start = compact.matches ? Math.max(firstCompact, 0) : 0;
      grid.setAttribute('aria-label', compact.matches ? grid.dataset.compactLabel : summary);
      grid.setAttribute('aria-valuemax', all.length - start);
      select(index, !tip.hidden);
    }
    function point(event) {
      const box = grid.getBoundingClientRect();
      const gap = parseFloat(getComputedStyle(grid).gap);
      const pitch = (box.height + gap) / 7;
      const x = Math.floor((event.clientX - box.left + gap / 2) / pitch);
      const y = Math.floor((event.clientY - box.top + gap / 2) / pitch);
      const next = start + x * 7 + y;
      if (x < 0 || y < 0 || y >= 7 || next >= all.length) return dismiss();
      if (next !== index || tip.hidden) select(next);
    }
    grid.addEventListener('pointerdown', point);
    grid.addEventListener('pointermove', point, { passive: true });
    grid.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'touch' && !grid.matches(':focus-visible')) dismiss();
    });
    grid.addEventListener('pointercancel', dismiss);
    document.addEventListener('pointerdown', event => {
      if (!grid.contains(event.target)) dismiss();
    }, { passive: true });
    grid.addEventListener('focus', () => { if (grid.matches(':focus-visible')) select(index); });
    grid.addEventListener('blur', dismiss);
    grid.addEventListener('keydown', event => {
      if (event.key === 'Escape') return dismiss();
      const byKey = { ArrowUp: index - 1, ArrowDown: index + 1, ArrowLeft: index - 7,
        ArrowRight: index + 7, Home: start, End: all.length - 1 };
      if (!Object.hasOwn(byKey, event.key) || event.altKey || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      select(byKey[event.key]);
    });
    compact.addEventListener('change', fit);
    if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(grid);
    fit();
  }
  const grid = document.querySelector('.river-grid');
  if (grid) activity(grid);

  // 只在指针所在的小区域更新高光。静止时不运行逐帧循环。
  function reflect(surface, art) {
    let frame = 0;
    let x, y;
    surface.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch' || !fine.matches || reduced.matches || plain.matches) return;
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        const rect = surface.getBoundingClientRect();
        const local = x - rect.left;
        if (art) art.style.setProperty('--shift', Math.round(42 * (local / rect.width - .5)) + 'px');
        else {
          surface.style.setProperty('--glint-x', Math.round(local) + 'px');
          if (surface.matches('.today-card, .hero-meta')) surface.style.setProperty('--glint-y', Math.round(y - rect.top) + 'px');
          if (surface.matches('.today-card')) surface.style.setProperty('--drift', Math.round(22 * (local / rect.width - .5)) + 'px');
        }
      });
    }, { passive: true });
    surface.addEventListener('pointerleave', () => {
      cancelAnimationFrame(frame);
      frame = 0;
      surface.style.removeProperty('--glint-x');
      surface.style.removeProperty('--glint-y');
      surface.style.removeProperty('--drift');
      art?.style.removeProperty('--shift');
    });
  }
  document.querySelectorAll('[data-glint]').forEach(surface => reflect(surface));
  const artHosts = document.querySelectorAll('[data-section-art]');
  if (artHosts.length) {
    import('/js/section-art.js').then(({ illustrate }) => {
      const refresh = plate => {
        if (plate.offsetWidth) {
          try { makeLens(plate); } catch {}
        }
      };
      const resize = typeof ResizeObserver === 'function' &&
        new ResizeObserver(entries => entries.forEach(entry => refresh(entry.target)));
      illustrate(artHosts, plate => {
        reflect(plate.parentElement, plate);
        if (resize) resize.observe(plate);
        else refresh(plate);
      });
    }).catch(() => { /* 装饰脚本缺失时保留原版式。 */ });
  }
})();
