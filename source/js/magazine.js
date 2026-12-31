(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.getElementById('asciiRiver');
  if (canvas) {
    // Native picture selection handles first paint. A saved manual choice
    // (including changes in another tab) takes precedence over the OS.
    const hero = canvas.parentElement;
    const nightSources = hero.querySelectorAll('source[data-night]');
    const syncStill = () => {
      const dark = document.documentElement.dataset.theme === 'dark';
      nightSources.forEach(source => {
        const media = dark ? source.dataset.night : 'not all';
        if (source.media !== media) source.media = media;
      });
    };
    syncStill();
    window.addEventListener('themechange', syncStill);

    // One control for both layers, even when WebGL falls back to the still.
    const button = hero.querySelector('.hero-motion');
    button.hidden = reducedMotion.matches;
    reducedMotion.addEventListener('change', event => { button.hidden = event.matches; });
    button.addEventListener('click', () => {
      const paused = button.toggleAttribute('data-paused');
      button.setAttribute('aria-label', paused ? '继续动画' : '暂停动画');
      hero.dispatchEvent(new Event('heropausechange'));
    });

    const params = new URLSearchParams(location.search);
    let requested = false;
    const loadHero = () => {
      if (requested || reducedMotion.matches || params.has('riverStatic')) return;
      requested = true;
      // Software-only browsers keep the preloaded still without downloading
      // the shaders. The scene reuses this same WebGL context.
      const gl = canvas.getContext('webgl', {
        antialias: false, alpha: false, failIfMajorPerformanceCaveat: !params.has('riverLive')
      });
      if (!gl) {
        canvas.hidden = true;
        window.__riverLive = false;
        return;
      }
      import('/hero/river-hero.js').catch(console.error);
    };
    const queueHero = () => {
      if (requested || reducedMotion.matches) return;
      if ('requestIdleCallback' in window) requestIdleCallback(loadHero, { timeout: 1600 });
      else requestAnimationFrame(loadHero);
    };
    reducedMotion.addEventListener('change', queueHero);
    if (document.readyState === 'complete') queueHero();
    else addEventListener('load', queueHero, { once: true });
  }
  const dialogTriggers = new WeakMap();
  document.querySelectorAll('dialog').forEach(dialog => {
    dialog.addEventListener('close', () => dialogTriggers.get(dialog)?.focus());
    dialog.addEventListener('click', event => {
      if (event.target.closest('[data-close-dialog]')) dialog.close();
      if (event.target === dialog) {
        const bounds = dialog.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
      }
    });
  });
  const openDialog = (id, trigger) => {
    const dialog = document.getElementById(id);
    if (!dialog || dialog.open) return;
    // 从抽屉里打开搜索：先收起抽屉，关闭搜索后焦点回到菜单按钮。
    const parent = trigger?.closest('dialog[open]');
    if (parent) {
      dialogTriggers.set(dialog, dialogTriggers.get(parent));
      dialogTriggers.delete(parent);
      parent.close();
    } else {
      dialogTriggers.set(dialog, trigger || document.activeElement);
    }
    dialog.showModal();
    if (dialog.id === 'site-search') {
      import('/js/magazine-search.js').then(() => {
        dialog.dispatchEvent(new Event('dialog-open'));
      }).catch(() => {
        document.getElementById('search-summary').textContent = '搜索暂时不可用，重新打开可重试。';
      });
    }
  };
  document.querySelectorAll('[data-open-dialog]').forEach(button => {
    button.addEventListener('click', () => openDialog(button.dataset.openDialog, button));
  });
  const searchDialog = document.getElementById('site-search');
  if (searchDialog) {
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    if (mac) document.querySelectorAll('[data-shortcut]').forEach(key => {
      key.textContent = '⌘ K';
      key.closest('button')?.setAttribute('aria-label', '搜索 ⌘ K');
    });
    addEventListener('keydown', event => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      if (searchDialog.open) searchDialog.close();
      else openDialog('site-search', document.activeElement);
    });
    const query = new URLSearchParams(location.search).get('q');
    if (query) {
      document.getElementById('search-query').value = query.slice(0, 80);
      openDialog('site-search');
    }
  }

  // 更新热图的鼠标、触摸和键盘操作在 glass.js 中增强。
  const daily = document.querySelector('[data-today]');
  if (daily) {
    const options = [...daily.querySelectorAll('[role="tab"]')];
    const heading = daily.querySelector('[data-today-label]');
    const select = (tab, focus) => {
      const previous = options.findIndex(option => option.getAttribute('aria-selected') === 'true');
      daily.style.setProperty('--turn', options.indexOf(tab) > previous ? '8px' : '-8px');
      for (const option of options) {
        const panel = document.getElementById(option.getAttribute('aria-controls'));
        option.setAttribute('aria-selected', String(option === tab));
        option.tabIndex = option === tab ? 0 : -1;
        panel.hidden = option !== tab;
        if (option === tab) {
          heading.textContent = panel.dataset.label;
          heading.dateTime = panel.dataset.iso;
        }
      }
      if (focus) tab.focus();
    };
    options.forEach((button, i) => {
      button.addEventListener('click', () => select(button));
      button.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const step = event.key === 'ArrowLeft' ? -1 : 1;
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
          : (i + step + options.length) % options.length;
        select(options[next], true);
      });
    });
  }

  // 文章库：类型胶囊筛选。没有脚本时列表完整显示，胶囊不起作用也不影响阅读。
  const chips = document.querySelector('[data-list-chips]');
  if (chips) {
    const buttons = [...chips.querySelectorAll('[data-chip]')];
    const years = [...document.querySelectorAll('[data-article-year]')];
    const empty = document.querySelector('[data-list-empty]');
    const apply = value => {
      buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.chip === value)));
      for (const year of years) {
        const rows = [...year.querySelectorAll('[data-list-post]')];
        rows.forEach(row => { row.hidden = !!value && row.dataset.type !== value; });
        const visible = rows.filter(row => !row.hidden).length;
        year.hidden = visible === 0;
        year.querySelector('.article-year-label span').textContent = visible + ' 篇';
      }
      if (empty) empty.hidden = !years.every(year => year.hidden);
    };
    chips.addEventListener('click', event => {
      const button = event.target.closest('[data-chip]');
      if (button) apply(button.dataset.chip);
    });
  }

  // 只切换真正位于河谷上方的文字。无需读取画布，也不用整条磨砂背景。
  const top = document.querySelector('[data-site-top]');
  if (top) {
    const valley = document.querySelector('[data-hero-card]');
    const still = document.getElementById('heroStill');
    const labels = [...top.querySelectorAll('.wordmark, .nav-links a, .site-actions button')];
    const overlays = valley ? [...valley.querySelectorAll('.hero-caption, .hero-meta, .hero-motion')] : [];
    let ticking = false;
    const mark = () => {
      ticking = false;
      top.toggleAttribute('data-scrolled', scrollY > 8);
      if (!valley) return;
      const rect = valley.getBoundingClientRect();
      const barHeight = top.offsetHeight;
      const crossing = rect.top < barHeight && rect.bottom > 0;
      // 双栏时导航下方同时有河谷和文字。柔化层从卡片右缘开始，避开河面的细节。
      const edge = crossing ? Math.round(rect.right) + 'px' : '';
      if (top.style.getPropertyValue('--reading-edge') !== edge) top.style.setProperty('--reading-edge', edge);
      const swept = crossing && overlays.map(item => item.getBoundingClientRect().top < barHeight + 12);
      const night = document.documentElement.dataset.theme === 'dark';
      // 静态封面按 cover 裁切，实时场景按卡片高度投影。用同一坐标系估计亮天空的范围。
      const frameH = still?.classList.contains('is-shown') && still.naturalWidth
        ? Math.max(rect.height, rect.width * still.naturalHeight / still.naturalWidth) : rect.height;
      const frameTop = rect.top - (frameH - rect.height) * (innerWidth < 768 ? .40 : .38);
      let split, cut;
      const over = crossing ? labels.map(label => {
        const box = label.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        if (!box.width || x < rect.left || box.left >= rect.right || y < rect.top || y > rect.bottom) return false;
        const sceneY = (y - frameTop) / frameH;
        const sceneX = (x - rect.left - rect.width / 2) / frameH;
        const ridge = Math.min(.51, .57 - .58 * Math.abs(sceneX - .06));
        const dim = night || sceneY < .245 || sceneY > ridge || sceneX < -.36;
        if (dim && !night && box.right > rect.right && label.parentElement.matches('.nav-links')) {
          // 镜心放大后边界也会向外偏移。与 glass-maps 的水平采样倍率保持一致。
          const nav = label.parentElement;
          const lens = nav.getBoundingClientRect();
          const offset = rect.right - lens.left - lens.width / 2;
          const refracts = getComputedStyle(nav).backdropFilter?.includes('url(');
          cut = rect.right - box.left + (refracts ? offset * 8 / (lens.width - 8) : 0);
          split = label;
        }
        return x <= rect.right && dim;
      }) : [];
      top.toggleAttribute('data-scenic', crossing);
      labels.forEach((label, i) => {
        label.toggleAttribute('data-over-valley', !!over[i]);
        if (label.toggleAttribute('data-split', label === split)) label.style.setProperty('--cut', cut + 'px');
        else label.style.removeProperty('--cut');
      });
      overlays.forEach((item, i) => item.toggleAttribute('data-swept', crossing && swept[i]));
    };
    addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(mark); }
    }, { passive: true });
    if (valley) {
      addEventListener('resize', mark);
      addEventListener('themechange', mark);
      still?.addEventListener('load', mark);
      still?.addEventListener('transitionend', mark);
      if (typeof ResizeObserver === 'function') new ResizeObserver(mark).observe(valley);
    }
    mark();
  }

  // 相对时间：构建时写的是日期，打开页面时换成「N 天前」。
  const relative = date => {
    const minutes = Math.round((Date.now() - date) / 60000);
    if (minutes < 60) return Math.max(1, minutes) + ' 分钟前';
    const hours = Math.round(minutes / 60);
    if (hours < 48) return hours + ' 小时前';
    const days = Math.round(hours / 24);
    if (days < 60) return days + ' 天前';
    return Math.round(days / 30) + ' 个月前';
  };
  document.querySelectorAll('time[data-relative]').forEach(node => {
    const date = Date.parse(node.dateTime);
    if (Number.isNaN(date) || date > Date.now() + 60000) return;
    node.textContent = relative(date) + (node.dataset.relative || '');
  });

  // 首页「在学」：西语进度存在本地（工作流 C 定义的 v2 结构），读到就换成上次学到的单元。
  const learn = document.querySelector('[data-now="learn"]');
  if (learn) {
    try {
      const progress = JSON.parse(localStorage.getItem('espanol_progress') || 'null');
      const units = progress && progress.v === 2 && progress.units ? Object.entries(progress.units) : [];
      const valid = units.filter(([id, unit]) => /^[abc][12]-\d+$/i.test(id) && unit && Number.isFinite(unit.at));
      if (valid.length) {
        const [id, unit] = valid.sort((a, b) => b[1].at - a[1].at)[0];
        const done = valid.filter(([, item]) => item.done).length;
        const [level, number] = id.toUpperCase().split('-');
        const link = learn.querySelector('.now-title');
        link.textContent = '西语 ' + level + ' · 第 ' + Number(number) + ' 单元';
        link.href = '/espanol/#' + id.toLowerCase();
        const note = learn.querySelector('[data-now-note]');
        if (note) note.textContent = (unit.done ? '已学完 · ' : '学习中 · ') + relative(unit.at) + (done ? ' · 共 ' + done + ' 单元' : '');
      }
    } catch {}
  }

  // 入场：每块只播一次。没有脚本、减少动态效果、打印时内容都直接可见。
  const revealTargets = document.querySelectorAll('.home-column, .article-year, .library-auto, .taxonomy-group, .not-found-guess, .post-neighbors');
  if (revealTargets.length && 'IntersectionObserver' in window && !reducedMotion.matches) {
    document.documentElement.classList.add('motion-ready');
    const observer = new IntersectionObserver(entries => {
      entries.forEach(({ target, isIntersecting }) => {
        if (!isIntersecting) return;
        target.classList.add('is-in');
        observer.unobserve(target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    revealTargets.forEach(target => {
      if (target.getBoundingClientRect().top < innerHeight * 0.92) return;
      target.setAttribute('data-reveal', '');
      target.querySelectorAll(':scope .ds-row').forEach((row, i) => row.style.setProperty('--i', String(Math.min(i, 7))));
      observer.observe(target);
    });
  }

  // 横向可滚动的表格：两侧渐隐只在确实还有内容时出现。
  document.querySelectorAll('.table-scroll').forEach(box => {
    const sync = () => {
      const max = box.scrollWidth - box.clientWidth;
      box.toggleAttribute('data-more-left', box.scrollLeft > 2);
      box.toggleAttribute('data-more-right', max - box.scrollLeft > 2);
    };
    box.addEventListener('scroll', sync, { passive: true });
    new ResizeObserver(sync).observe(box);
    sync();
  });

  // 文章页：回到顶部，滚过一屏半后出现。
  const backTop = document.querySelector('[data-back-to-top]');
  if (backTop) {
    let shown = false;
    const sync = () => {
      const next = scrollY > innerHeight * 1.5;
      if (next !== shown) { shown = next; backTop.hidden = !next; }
    };
    addEventListener('scroll', sync, { passive: true });
    backTop.addEventListener('click', event => {
      event.preventDefault();
      scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
      document.getElementById('main')?.focus({ preventScroll: true });
    });
    sync();
  }

  // 404：按地址里的关键词把最可能的栏目排到第一。
  const guesses = document.querySelector('[data-guess-list]');
  if (guesses) {
    const pathname = decodeURIComponent(location.pathname).toLowerCase();
    const rules = [['football', /football|team|足球|日报/], ['espanol', /espanol|spanish|西语|西班牙/], ['tools', /tool|工具/], ['articles', /20\d\d|post|article|archive|categor|tag/]];
    const hit = rules.find(([, pattern]) => pattern.test(pathname));
    const row = hit && guesses.querySelector('[data-guess="' + hit[0] + '"]');
    if (row) {
      row.classList.add('is-match');
      guesses.prepend(row);
    }
    document.querySelector('[data-404-search]')?.addEventListener('submit', event => {
      event.preventDefault();
      const value = document.getElementById('not-found-q').value.trim();
      document.getElementById('search-query').value = value;
      openDialog('site-search');
    });
  }

  const progress = document.querySelector('.reading-progress div');
  const article = document.querySelector('#article-container');
  const links = [...document.querySelectorAll('.post-toc a, .toc-compact a')];
  if (progress && article) {
    const headings = [...article.querySelectorAll('h2[id], h3[id]')];
    const toc = document.querySelector('.post-toc');
    const targets = links.map(link => decodeURIComponent(link.hash.slice(1)));
    let scheduled = false;
    let lastHeading;
    let lastProgress = -1;
    const alignToc = () => {
      if (!toc?.offsetWidth) return;
      const current = toc.querySelector('[aria-current]');
      if (!current) return;
      const y = current.offsetTop;
      const h = current.offsetHeight;
      toc.style.setProperty('--row-y', y + 'px');
      toc.style.setProperty('--row-h', h + 'px');
      toc.setAttribute('data-marked', '');
      if (y < toc.scrollTop || y + h > toc.scrollTop + toc.clientHeight) {
        toc.scrollTop = Math.max(0, y - toc.clientHeight / 3);
      }
    };
    const update = () => {
      scheduled = false;
      const bounds = article.getBoundingClientRect();
      const start = Math.max(bounds.top + scrollY - 120, 0);
      const end = Math.max(start + 1, bounds.bottom + scrollY - innerHeight + 40);
      const pct = Math.max(0, Math.min(100, (scrollY - start) / (end - start) * 100));
      if (lastProgress !== pct) {
        progress.style.width = pct + '%';
        backTop?.style.setProperty('--read', pct + '%');
        lastProgress = pct;
      }
      if (!links.length) return;
      const active = pct === 100 ? headings.at(-1)
        : headings.findLast(heading => heading.getBoundingClientRect().top <= 134) || headings[0];
      if (lastHeading === active) return;
      lastHeading = active;
      links.forEach((link, i) => {
        if (active && targets[i] === active.id) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
      alignToc();
    };
    const queueUpdate = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(update);
    };
    addEventListener('scroll', queueUpdate, { passive: true });
    addEventListener('resize', queueUpdate);
    if (toc && typeof ResizeObserver === 'function') new ResizeObserver(alignToc).observe(toc);
    document.fonts?.ready.then(alignToc);
    update();
  }

  // 复制：[data-copy="#id"] 复制该输入框的值（订阅赛程），文章代码块的按钮复制代码本身。
  // 按钮默认 hidden，没有脚本或没有剪贴板时不出现。
  const canCopy = !!(navigator.clipboard && window.isSecureContext);
  const copyText = async (text, button, done = '已复制') => {
    const label = button.dataset.label || button.textContent;
    button.dataset.label = label;
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = done;
      button.setAttribute('data-copied', '');
    } catch {
      button.textContent = '复制失败';
    }
    clearTimeout(button._copyTimer);
    button._copyTimer = setTimeout(() => { button.textContent = label; button.removeAttribute('data-copied'); }, 1800);
  };
  document.querySelectorAll('[data-copy]').forEach(button => {
    const field = document.querySelector(button.dataset.copy);
    if (!field) return;
    if (canCopy) button.hidden = false;
    button.addEventListener('click', () => copyText(field.value || field.textContent, button));
    field.addEventListener('focus', () => field.select?.());
  });

  // 赛程订阅保留原生 details，窄屏接近底边时向上打开。
  document.querySelectorAll('.fb-cal').forEach(calendar => {
    const summary = calendar.querySelector('summary');
    const panel = calendar.querySelector('.fb-cal-panel');
    const fit = () => {
      if (!calendar.open) return;
      const rect = summary.getBoundingClientRect();
      const above = rect.top - (top?.offsetHeight || 0) - 16;
      const below = window.innerHeight - rect.bottom - 16;
      const flip = below < panel.scrollHeight + 2 && above > below;
      calendar.toggleAttribute('data-above', flip);
      panel.style.maxHeight = Math.max(96, Math.floor(flip ? above : below)) + 'px';
    };
    const dismiss = event => {
      if (calendar.open && !calendar.contains(event.target)) calendar.open = false;
    };
    // 原生 toggle 会异步派发，连续点击或立即切换焦点不能错过关闭事件。
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    calendar.addEventListener('toggle', () => {
      if (calendar.open) {
        fit();
        window.addEventListener('resize', fit);
      } else {
        window.removeEventListener('resize', fit);
      }
    });
    calendar.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !calendar.open) return;
      calendar.open = false;
      summary.focus({ preventScroll: true });
    });
  });

  const prose = document.querySelector('#article-container');
  if (prose && !prose.closest('.football-post')) {
    // 代码块：右上角「复制」，行号栏不进剪贴板
    if (canCopy) {
      prose.querySelectorAll('figure.highlight, pre').forEach(block => {
        if (block.tagName === 'PRE' && block.closest('figure.highlight')) return;
        const source = block.querySelector('td.code pre') || block.querySelector('pre') || block;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'code-copy';
        button.textContent = '复制';
        button.setAttribute('aria-label', '复制代码');
        button.addEventListener('click', () => copyText(source.innerText.replace(/\n$/, ''), button));
        const holder = block.tagName === 'PRE' ? Object.assign(document.createElement('div'), { className: 'code-block' }) : block;
        if (holder !== block) { block.before(holder); holder.append(block); }
        holder.classList.add('has-copy');
        holder.append(button);
      });
    }

    // 图片：点开看大图。原生 <dialog>，Esc、点击任意处或关闭按钮收起；减少动态效果时不做过渡。
    const images = [...prose.querySelectorAll('img')].filter(img => !img.closest('a, button, picture[data-no-zoom]') && !img.hasAttribute('data-no-zoom'));
    if (images.length && typeof HTMLDialogElement === 'function') {
      const viewer = document.createElement('dialog');
      viewer.className = 'img-zoom';
      viewer.setAttribute('aria-label', '查看大图');
      viewer.innerHTML = '<button type="button" class="img-zoom-close" aria-label="关闭大图"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"></path></svg></button><img alt=""><p class="img-zoom-cap"></p>';
      document.body.append(viewer);
      const big = viewer.querySelector('img'), cap = viewer.querySelector('.img-zoom-cap');
      let opener = null;
      const close = () => { if (viewer.open) viewer.close(); };
      viewer.addEventListener('click', close);
      viewer.addEventListener('close', () => { big.removeAttribute('src'); opener?.focus({ preventScroll: true }); });
      images.forEach(img => {
        img.classList.add('is-zoomable');
        img.tabIndex = 0;
        img.setAttribute('role', 'button');
        img.setAttribute('aria-label', '查看大图' + (img.alt ? '：' + img.alt : ''));
        const open = () => {
          opener = img;
          big.src = img.currentSrc || img.src;
          big.alt = img.alt || '';
          cap.textContent = img.alt || '';
          cap.hidden = !img.alt;
          // 放大到视口能容纳的尺寸，最多原图的两倍，避免小图糊成一片
          const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
          const scale = Math.min((innerWidth - 48) / nw, (innerHeight - 140) / nh, 2);
          big.style.width = Math.round(nw * scale) + 'px';
          viewer.showModal();
        };
        img.addEventListener('click', open);
        img.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); }
        });
      });
    }
  }

  function play(container, id, label, height, type = 'playlist') {
    if (!/^[A-Za-z0-9]{22}$/.test(id)) return;
    const player = document.createElement('iframe');
    player.src = 'https://open.spotify.com/embed/' + (type === 'track' ? 'track' : 'playlist') + '/' + id;
    player.title = label;
    player.height = height;
    player.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
    player.referrerPolicy = 'no-referrer';
    container.replaceChildren(player);
  }

  let playerButton = document.querySelector('[data-mini-player]');
  if (playerButton) {
    // 没有悬浮按钮：入口在首页「此刻」和手机抽屉里。播放条贴底，
    // 打开时给页面底部留出同样的高度，不遮挡正文。
    const triggers = [...document.querySelectorAll('[data-mini-player]')];
    const player = document.getElementById('mini-player');
    const panel = player.querySelector('[data-spotify-player]');
    const compact = matchMedia('(max-width: 767px)');
    const toggle = open => {
      player.hidden = !open;
      document.documentElement.toggleAttribute('data-player-open', open);
      triggers.forEach(trigger => {
        trigger.setAttribute('aria-expanded', String(open));
        trigger.toggleAttribute('data-playing', open);
      });
      if (open) play(panel, '6T6g0jNwBR1YLNfCO5miEo', 'Axtrivc 的歌单', compact.matches ? '80' : '152');
      else panel.replaceChildren();
    };
    triggers.forEach(trigger => trigger.addEventListener('click', () => {
      playerButton = trigger.closest('dialog') ? document.querySelector('.menu-button') || trigger : trigger;
      toggle(player.hidden);
    }));
    player.querySelector('[data-close-player]').addEventListener('click', () => {
      toggle(false);
      playerButton.focus();
    });
  }
})();
