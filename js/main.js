(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const map = (v, a, b) => clamp((v - a) / (b - a));
  const mqMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const mqTransp = matchMedia('(prefers-reduced-transparency: reduce)');
  let reduce = mqMotion.matches;
  mqMotion.addEventListener?.('change', e => { reduce = e.matches; frame(); });

  /* ───── Liquid Glass refraction (Chromium: SVG displacement in backdrop-filter) ───── */
  const chromium = !!(navigator.userAgentData && navigator.userAgentData.brands.some(b => /Chromium/i.test(b.brand)));
  // Nur Desktop mit Maus, ohne reduzierte Bewegung/Transparenz; startet erst nach dem Laden in einer Leerlaufzeit.
  const idle = fn => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 400));
  const afterLoad = fn => (document.readyState === 'complete' ? idle(fn) : addEventListener('load', () => idle(fn), { once: true }));
  const refractOk = chromium && !mqTransp.matches && !mqMotion.matches && matchMedia('(min-width: 901px) and (hover: hover)').matches;
  if (refractOk) afterLoad(() => {
    document.documentElement.classList.add('lg-refract');
    const defs = $('#lgDefs');
    const NS = 'http://www.w3.org/2000/svg';
    $$('[data-refract]').forEach((el, idx) => {
      const id = 'lg' + idx;
      const f = document.createElementNS(NS, 'filter');
      f.setAttribute('id', id);
      f.setAttribute('filterUnits', 'userSpaceOnUse');
      f.setAttribute('color-interpolation-filters', 'sRGB');
      const img = document.createElementNS(NS, 'feImage');
      img.setAttribute('result', 'map');
      img.setAttribute('preserveAspectRatio', 'none');
      const dm = document.createElementNS(NS, 'feDisplacementMap');
      dm.setAttribute('in', 'SourceGraphic');
      dm.setAttribute('in2', 'map');
      dm.setAttribute('xChannelSelector', 'R');
      dm.setAttribute('yChannelSelector', 'G');
      f.append(img, dm);
      defs.append(f);
      let timer, lastKey = '';
      const build = () => {
        const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
        if (!w || !h) return;
        const key = w + 'x' + h;
        if (key === lastKey) return;
        lastKey = key;
        const r = Math.min(h / 2, parseFloat(getComputedStyle(el).borderTopLeftRadius) || h / 2);
        const bezel = Math.min(h * 0.42, 22);
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d');
        const data = ctx.createImageData(w, h);
        const d = data.data;
        const hw = w / 2, hh = h / 2;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const px = x + .5 - hw, py = y + .5 - hh;
            const qx = Math.abs(px) - (hw - r), qy = Math.abs(py) - (hh - r);
            const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
            const sd = Math.min(Math.max(qx, qy), 0) + Math.hypot(ox, oy) - r;
            const dist = -sd;
            let dx = 0, dy = 0;
            if (dist > 0 && dist < bezel) {
              let nx, ny;
              if (qx > 0 && qy > 0) { const l = Math.hypot(ox, oy) || 1; nx = ox / l; ny = oy / l; }
              else if (qx > qy) { nx = 1; ny = 0; } else { nx = 0; ny = 1; }
              nx *= Math.sign(px) || 1; ny *= Math.sign(py) || 1;
              const t = 1 - dist / bezel;
              const mag = t * t * (3 - 2 * t);
              dx = -nx * mag; dy = -ny * mag;
            }
            const i = (y * w + x) * 4;
            d[i] = 128 + dx * 127; d[i + 1] = 128 + dy * 127; d[i + 2] = 128; d[i + 3] = 255;
          }
        }
        ctx.putImageData(data, 0, 0);
        f.setAttribute('x', 0); f.setAttribute('y', 0);
        f.setAttribute('width', w); f.setAttribute('height', h);
        img.setAttribute('x', 0); img.setAttribute('y', 0);
        img.setAttribute('width', w); img.setAttribute('height', h);
        img.setAttribute('href', c.toDataURL());
        dm.setAttribute('scale', Math.round(bezel * 1.6));
        el.style.setProperty('--lg-filter', `url(#${id})`);
      };
      build();
      new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => requestAnimationFrame(build), 140); }).observe(el);
    });
  });

  /* ───── Pointer sheen on glass ───── */
  if (matchMedia('(hover: hover)').matches) {
    $$('.glass').forEach(el => el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      el.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }));
  }

  /* ───── Reveal on scroll ───── */
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in');
    io.unobserve(e.target);
  }), { threshold: .14, rootMargin: '0px 0px -6% 0px' });
  $$('.reveal').forEach(el => io.observe(el));

  /* ───── Morphing lens (selection indicator) ───── */
  function moveLens(lens, target) {
    if (!target) { lens.classList.remove('on'); lens._x = null; return; }
    const x = target.offsetLeft, w = target.offsetWidth;
    const px = lens._x, pw = lens._w;
    lens.style.width = w + 'px';
    lens.style.transform = `translateX(${x}px)`;
    const wasOn = lens.classList.contains('on');
    lens.classList.add('on');
    if (wasOn && px != null && px !== x && !reduce) {
      const left = Math.min(px, x), span = Math.abs(x - px) + (x > px ? w : pw);
      lens.animate([
        { transform: `translateX(${px}px) scaleX(${pw / w})` },
        { transform: `translateX(${left}px) scaleX(${span / w * .92}) scaleY(.9)`, offset: .42 },
        { transform: `translateX(${x}px) scaleX(1.04) scaleY(.98)`, offset: .78 },
        { transform: `translateX(${x}px)` }
      ], { duration: 620, easing: 'cubic-bezier(.3,.8,.3,1)' });
    }
    lens._x = x; lens._w = w;
  }

  const topLinks = $('.toplinks'), topLens = $('.lens', topLinks);
  const tabbar = $('.tabbar'), tabLens = $('.lens', tabbar);
  let curNav = null, curTab = null;
  function setNav(key) {
    if (key === curNav) return; curNav = key;
    $$('a', topLinks).forEach(a => a.toggleAttribute('aria-current', a.dataset.key === key));
    $$('a[aria-current]', topLinks).forEach(a => a.setAttribute('aria-current', 'location'));
    moveLens(topLens, key ? $(`a[data-key="${key}"]`, topLinks) : null);
  }
  function setTab(key) {
    if (key === curTab) return; curTab = key;
    $$('a', tabbar).forEach(a => a.dataset.key === key ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'));
    moveLens(tabLens, $(`a[data-key="${key}"]`, tabbar));
  }
  const spySections = $$('main > [data-tab]');
  function spy(vh) {
    let cur = spySections[0];
    for (const s of spySections) if (s.getBoundingClientRect().top <= vh * .42) cur = s;
    setNav(cur.dataset.nav || null);
    setTab(cur.dataset.tab || null);
  }
  function relayoutLenses() {
    const a = curNav && $(`a[data-key="${curNav}"]`, topLinks);
    if (a) { topLens._x = null; topLens.style.width = a.offsetWidth + 'px'; topLens.style.transform = `translateX(${a.offsetLeft}px)`; }
    const b = curTab && $(`a[data-key="${curTab}"]`, tabbar);
    if (b) { tabLens.style.width = b.offsetWidth + 'px'; tabLens.style.transform = `translateX(${b.offsetLeft}px)`; tabLens._x = b.offsetLeft; tabLens._w = b.offsetWidth; }
  }
  // the tab bar changes size while minimizing → keep the lens glued to its tab
  new ResizeObserver(relayoutLenses).observe(tabbar);

  /* ───── Hero parallax ───── */
  const heroEl = $('.hero'), heroInner = $('.hero-inner');
  let heroTop = null;   // erst beim Scrollen messen (kein erzwungenes Layout beim Start)
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { heroEl.classList.add('go'); o.disconnect(); } }, { threshold: .12 }).observe(heroEl);
  function hero(y, vh) {
    if (heroTop === null) { if (y < 4) return; heroTop = heroEl.offsetTop; }
    y -= heroTop;
    if (y > vh * 1.3) return;
    // stacked hero (tablet/phone) is taller than the screen: fading it would hide the film
    if (reduce || innerWidth <= 900) { heroInner.style.transform = ''; heroInner.style.opacity = ''; return; }
    const p = clamp(y / (vh * .9));
    heroInner.style.transform = `translate3d(0,${p * vh * .16}px,0) scale(${1 - p * .06})`;
    heroInner.style.opacity = 1 - p * 1.1;
  }

  /* ───── Word-by-word highlight ───── */
  const lead = $('#aboutLead');
  const words = lead.textContent.trim().split(/\s+/);
  lead.innerHTML = words.map(w => `<span class="w">${w}</span>`).join(' ');
  const wEls = $$('.w', lead);
  let wOn = -1;
  function wordsFrame(vh) {
    const r = lead.getBoundingClientRect();
    const n = reduce ? wEls.length : Math.round(map(vh * .88 - r.top, 0, r.height + vh * .3) * wEls.length);
    if (n === wOn) return; wOn = n;
    wEls.forEach((w, i) => w.classList.toggle('on', i < n));
  }

  /* ───── Bars: compact top bar + minimizing tab bar ───── */
  let lastY = scrollY;
  function bars(y) {
    document.documentElement.classList.toggle('scrolled', y > 24);
    const dy = y - lastY;
    if (y < 80 || dy < -6) tabbar.classList.remove('min');
    else if (dy > 6) tabbar.classList.add('min');
    lastY = y;
  }

  /* ───── Frame loop (scroll-driven, rAF-throttled) ───── */
  let ticking = false;
  function frame() {
    ticking = false;
    const y = scrollY, vh = innerHeight;
    bars(y); hero(y, vh); spy(vh); wordsFrame(vh);
  }
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', () => { heroTop = null; relayoutLenses(); req(); });
  frame();
  if (document.fonts) document.fonts.ready.then(() => { heroTop = null; relayoutLenses(); });

  /* ───── Café EisBar: die Website, die im Film aufgeht ───── */
  // Café EisBar (echte Kundenseite): Bausteine für Laptop und Handy, Texte und Sorten wie auf der Seite
  const EIS = {
    pin: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    tel: '<svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
    milk: [['01', 'Vanille', '#F3E2B3'], ['02', 'Schokolade', '#6B3E2E'], ['03', 'Haselnuss', '#B98A5E'], ['04', 'Malaga', '#D9B48A'],
      ['05', 'Stracciatella', 'radial-gradient(circle at 68% 42%,#3B241D 0 5%,transparent 6%),radial-gradient(circle at 40% 66%,#3B241D 0 6%,transparent 7%),radial-gradient(circle at 70% 76%,#3B241D 0 4%,transparent 5%),#FBF7EE'],
      ['06', 'Schoko-Minz', '#A8DCC4'], ['07', 'Amarena', '#EFC6CF'], ['08', 'Cappuccino / Mokka', '#A47551'], ['09', 'Pistazie', '#B5C98A'], ['10', 'Cookies', '#E6D6BB'],
      ['11', 'Griech.-Joghurt', '#FBF7EE'], ['12', 'Joghurt Frucht', '#F6C6D0'], ['13', 'Bubble Gum', '#7EC8F2'], ['14', 'Gianduia', '#8A5A3C'], ['15', 'Tiramisu', '#D8BE96'], ['16', 'Walnuss', '#C9A77C']],
    fruit: [['31', 'Erdbeer', '#F28C9B'], ['32', 'Zitrone', '#F7EA8A'], ['33', 'Banane', '#F5E7A1'], ['34', 'Heidelbeer', '#8C7BC7'], ['35', 'Melone', '#F7C08A'],
      ['36', 'Ananas', '#F6DD7A'], ['37', 'Maracuja', '#F2B94B'], ['38', 'Mango', '#F5B547'], ['39', 'Kirsch', '#B8263F'], ['40', 'Wassermelone', '#F37C82'],
      ['41', 'Himbeere', '#E8678A'], ['42', 'Granatapfel', '#C73E5A'], ['43', 'Waldmeister', '#8FD19E'], ['44', 'Sanddorn', '#F29A3A'], ['45', 'Blutorange', '#E8573F']],
    list: l => l.map(([n, name, c], i) => `<li style="--c:${c};--n:${i}"><i></i><span><small>${n}</small>${name}</span></li>`).join('')
  };
  EIS.brand = '<span class="e-brand"><img src="assets/img/eisbar-logo.webp" alt="" decoding="async"><small>Gelateria<br>Caféteria</small></span>';
  EIS.bar = '<div class="e-bar" style="--k:0"><b>Heute geöffnet</b> bis 21 Uhr · Ruhrpromenade, Mülheim</div>';
  EIS.hero = `<div class="e-hero" style="--k:1"><div class="e-photo"><img src="assets/img/eisbar-terrasse-900.webp" alt="" decoding="async"></div>
          <div class="e-copy"><small class="e-kick">Gelateria · Caféteria</small><h4>Italienisches Eis <em>direkt an der Ruhr</em> in Mülheim</h4><p>Jeden Tag frisch im Haus gemacht, nach unveränderter Familienrezeptur. Dazu Eisbecher, Riesen-Waffeln und Kaffee unter unseren türkisen Schirmen.</p><div class="e-acts"><span class="ss-btn e-go">34 Sorten</span><span class="e-ghost">${EIS.tel}Anrufen</span></div></div>
          <div class="e-status"><b><i></i>Jetzt geöffnet</b><span>Heute bis 21 Uhr. Komm vorbei, die Theke ist voll.</span><span class="e-addr">${EIS.pin}<span>Ruhrpromenade 1, 45468 Mülheim an der Ruhr · <u>Route</u></span></span></div></div>`;
  const SITES = {
    eis: {
      url: 'eisbar-muelheim.de', name: 'Café EisBar', title: 'Italienisches Eis direkt an der Ruhr in Mülheim',
      vars: '--sb:#F6F0E3;--si:#3B241D;--sa:#19C6DA;--so:#2B1A14;--sf:var(--font);--sr:999px',
      imgs: ['eisbar-terrasse-900.webp', 'eisbar-logo.webp'],
      desk: () => `
        ${EIS.bar}
        <div class="e-head" style="--k:0">${EIS.brand}<span class="e-links"><span>Sorten</span><span>Eisbecher &amp; Karte</span><span>Feiern</span><span>Über uns</span><span>Jobs</span><span>Anfahrt</span></span><span class="ss-btn">${EIS.pin}Route planen</span></div>
        ${EIS.hero}`,
      phone: () => `
        <i class="e-sb"></i>
        <div class="e-page">
          ${EIS.bar}
          ${EIS.hero}
          <div class="e-sorten" style="--k:2">
            <small class="e-kick">Aus eigener Herstellung</small>
            <h5>34 Sorten in der Theke</h5>
            <p>19 Milcheis- und 15 Fruchteissorten, alle bei uns im Haus gemacht. Sorten mit „Saison“ gibt es abwechselnd, wenn die Früchte reif sind.</p>
            <div class="e-chips"><span class="on">Alle</span><span>Milcheis</span><span>Fruchteis</span><span>Nur in der Saison</span></div>
            <ul class="e-list">${EIS.list(EIS.milk)}</ul>
          </div>
        </div>
        <div class="e-head" style="--k:0">${EIS.brand}<span class="e-menu">Menü</span></div>`
    }
  };

  /* ───── Intro-Film: eine Suche am Handy, wie eine Bildschirmaufnahme ───── */
  // Runs on its own clock so pause/resume freezes the whole scene; it only plays while on screen.
  const fm = $('#suche');
  if (fm) {
    const fp = $('.fp', fm), scr = $('.fp-screen', fm), qEl = $('.fp-qtext', fm), sugg = $('.fp-sugg', fm), touch = $('.fp-touch', fm);
    const resIn = $('.fp-res-in', fm), resBox = $('.fp-scroll', fm), load = $('.fp-load', fm), wload = $('.fp-wload', fm), site = $('.fp-site', fm);
    const segs = $$('.fm-segs b', fm), playBtn = $('.fm-play', fm), lapSite = $('.fl-site', fm);
    const lapUrl = $('.fl-url', fm);
    const lapWeb = () => { const s = SITES.eis; lapUrl.textContent = s.url; lapSite.setAttribute('style', s.vars); lapSite.innerHTML = s.desk(); };
    const MAG = '<svg class="icon" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>';

    // German keyboard
    const ROWS = ['qwertzuiopü', 'asdfghjklöä', 'yxcvbnm'];
    $('.fp-kb', fm).innerHTML =
      ROWS.map((r, i) => `<div class="fp-row r${i + 1}">${i === 2 ? '<span class="fp-key fn l"><svg class="icon" viewBox="0 0 24 24"><path d="M12 4.5 4.5 12.5h4.2v6.5h6.6v-6.5h4.2z"/></svg></span>' : ''}${[...r].map(k => `<span class="fp-key" data-k="${k}"></span>`).join('')}${i === 2 ? '<span class="fp-key fn r"><svg class="icon" viewBox="0 0 24 24"><path d="M9.2 5.5h10a1.6 1.6 0 0 1 1.6 1.6v9.8a1.6 1.6 0 0 1-1.6 1.6h-10L3.4 12z"/><path d="m11.6 9.4 5.2 5.2m0-5.2-5.2 5.2"/></svg></span>' : ''}</div>`).join('') +
      `<div class="fp-row r4"><span class="fp-key fn"><small>123</small></span><span class="fp-key fn"><svg class="icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.6"/><path d="M8.6 14.2c.8 1.2 2 1.9 3.4 1.9s2.6-.7 3.4-1.9"/><circle cx="9.2" cy="10" r=".5" fill="currentColor"/><circle cx="14.8" cy="10" r=".5" fill="currentColor"/></svg></span><span class="fp-key fp-space" data-k=" "><small>Leerzeichen</small></span><span class="fp-key go"><small>Öffnen</small></span></div>` +
      `<div class="fp-kbx"><svg class="icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17"/></svg><svg class="icon" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg></div>`;
    const keys = {};
    $$('.fp-key[data-k]', fm).forEach(k => { keys[k.dataset.k] = k; });
    const goKey = $('.fp-key.go', fm);
    SITES.eis.imgs.forEach(f => { new Image().src = 'assets/img/' + f; });   // the last scene must not wait for its photo or its font
    if (document.fonts) document.fonts.load('800 1em "Saira Condensed"').catch(() => {});

    // one search, typed once; then the trade word is marked and flips over (Friseur → Metallbau → Eiscafé), the last one is opened
    const NEAR = ' in der nähe';
    const TRADES = [
      ['friseur', ['ohne termin', 'geöffnet', 'günstig']],
      ['metallbau', ['geländer', 'treppe', 'tor']],
      ['eiscafé', ['geöffnet', 'mit terrasse', 'an der ruhr']]
    ];
    const listFor = w => [w + NEAR, ...TRADES.find(x => x[0] === w)[1].map(x => w + NEAR + ' ' + x)];
    const CH = [0, 9200, 14800, 22000];   // chapter starts, then the end of the film

    /* the film clock */
    let t = 0, playing = false, last = 0, raf = 0, waiters = [], inView = false, userPaused = reduce, started = false, resY = 0;
    const bar = () => segs.forEach((s, i) => { s.style.transform = `scaleX(${clamp((t - CH[i]) / (CH[i + 1] - CH[i]))})`; });
    const loop = now => {
      t += Math.min(50, now - last); last = now;
      waiters = waiters.filter(w => (t >= w.t ? (w.r(), false) : true));
      bar();
      raf = playing ? requestAnimationFrame(loop) : 0;
    };
    const setPlaying = on => {
      fm.classList.toggle('paused', !on);
      playBtn.setAttribute('aria-label', on ? 'Animation pausieren' : 'Animation abspielen');
      if (on === playing) return;
      playing = on;
      if (on) { last = performance.now(); raf = requestAnimationFrame(loop); } else cancelAnimationFrame(raf);
    };
    const sync = () => {
      const on = inView && !userPaused && !document.hidden;
      if (on && !started) { started = true; film(); }
      setPlaying(on);
    };
    const at = ms => new Promise(r => waiters.push({ t: ms, r }));
    const wait = ms => at(t + ms);

    /* fingers on glass */
    const pos = el => {   // centre of el in screen pixels (ignores transforms, so scrolling is added by hand)
      let x = el.offsetWidth / 2, y = el.offsetHeight / 2, n = el;
      while (n && n !== scr) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
      return { x, y };
    };
    const touchAt = (x, y) => { touch.style.left = x + 'px'; touch.style.top = y + 'px'; };
    async function tap(el, dy = 0, hold = 120) {
      const p = pos(el);
      touchAt(p.x, p.y + dy);
      touch.classList.add('on'); el.classList.add('down');
      await wait(hold);
      touch.classList.remove('on'); el.classList.remove('down');
      await wait(160);
    }
    async function swipe(x, y1, y2, ms = 280) {
      touch.style.transition = 'none'; touchAt(x, y1); void touch.offsetWidth;
      touch.style.transition = ''; touch.classList.add('on');
      await wait(80);
      touch.style.transition = `left ${ms}ms, top ${ms}ms cubic-bezier(.3,.6,.4,1), opacity .16s, transform .16s`;
      touchAt(x, y2);
      await wait(ms);
      touch.classList.remove('on');
      await wait(180);
      touch.style.transition = '';
    }
    const suggest = (s, list, w) => {
      sugg.innerHTML = s.length < 2 || !list ? '' :
        list.filter(x => x.startsWith(s)).map((x, i) => `<div style="--n:${i}">${MAG}<span>${w ? `<mark>${w}</mark>${s.slice(w.length)}` : s}<b>${x.slice(s.length)}</b></span></div>`).join('');
    };
    function setQ(s, list) {
      qEl.textContent = s;
      fp.classList.toggle('has-q', s.length > 0);
      suggest(s, list);
    }
    async function type(s, list) {
      for (let i = 0; i < s.length; i++) {
        const k = keys[s[i]], p = pos(k);
        touchAt(p.x, p.y); touch.classList.add('on'); k.classList.add('down');
        setQ(qEl.textContent + s[i], list);
        await wait(65);
        touch.classList.remove('on'); k.classList.remove('down');
        await wait(55 + ((i * 7) % 5) * 20);   // a calm human rhythm, but the same every time
      }
    }
    // a double tap selects the trade word, as on a phone; from then on it is marked
    async function pick(w) {
      qEl.innerHTML = `<span class="fp-sel"><span class="fp-roll"><span><span>${w}</span></span></span></span>${NEAR}`;
      const sel = qEl.firstChild, p = pos(sel), dy = new DOMMatrixReadOnly(getComputedStyle($('.sf-bar', fm)).transform).m42;
      for (let i = 0; i < 2; i++) {
        touchAt(p.x, p.y + dy); touch.classList.add('on');
        await wait(70);
        touch.classList.remove('on');
        await wait(i ? 140 : 90);
      }
      fp.classList.add('sel'); sel.classList.add('on');
      suggest(w + NEAR, listFor(w), w);
    }
    // the marked word flips over like a split-flap board and pops, while "in der nähe" stays put
    async function roll(from, to) {
      const sel = qEl.firstChild, box = sel.firstChild;
      box.innerHTML = `<span><span>${from}</span><span>${to}</span></span>`;
      const stack = box.firstChild, [a, b] = stack.children;
      box.style.width = a.offsetWidth + 'px'; void box.offsetWidth;
      box.style.width = b.offsetWidth + 'px';
      stack.style.transform = 'translateY(-50%)';
      sel.classList.remove('pop'); void sel.offsetWidth; sel.classList.add('pop');
      sugg.classList.add('flip');
      suggest(to + NEAR, listFor(to), to);
      await wait(520);
      box.innerHTML = `<span><span>${to}</span></span>`;
      box.style.width = '';
    }
    const bar0 = (el, w, ms) => { el.style.transition = ms ? `width ${ms}ms var(--ease-out), opacity .3s` : 'none'; el.style.width = w; };

    function reset() {
      scr.classList.add('cut');
      fm.dataset.ch = 0; fm.dataset.view = 'home';
      fp.classList.remove('focus', 'sel'); sugg.classList.remove('flip'); setQ('', null);
      resY = 0; resIn.style.transform = '';
      site.innerHTML = ''; lapSite.innerHTML = ''; lapUrl.textContent = 'suche.de'; fm.classList.remove('lap');
      bar0(load, '0', 0); load.style.opacity = 0; bar0(wload, '0', 0); wload.style.opacity = '';
      void scr.offsetWidth;
      scr.classList.remove('cut');
    }

    async function scene() {
      /* 1 · sucht er online */
      await wait(700);
      await tap($('.sf-pill', fm), 0, 110);
      fp.classList.add('focus');
      await wait(480);
      await type(TRADES[0][0] + NEAR, listFor(TRADES[0][0]));
      await wait(420);
      await pick(TRADES[0][0]);
      await wait(560);
      for (let i = 1; i < TRADES.length; i++) {
        await roll(TRADES[i - 1][0], TRADES[i][0]);
        await wait(i < TRADES.length - 1 ? 1000 : 700);
      }
      await at(CH[1] - 350);
      await tap(goKey, 0, 110);

      /* 2 · die Treffer */
      fm.dataset.ch = 1;
      fp.classList.remove('focus', 'sel');
      load.style.opacity = 1; bar0(load, '72%', 600);
      await wait(420);
      fm.dataset.view = 'res';
      fm.classList.add('lap');   // the same search on the big screen: people look on every device
      bar0(load, '100%', 220);
      await wait(260); load.style.opacity = 0;
      await wait(1500);
      const hit = $('.fp-hit', fm);
      resY = -Math.max(0, Math.min(hit.offsetTop - 8, resIn.offsetHeight - resBox.offsetHeight));
      const sx = scr.offsetWidth * .62, sy = resBox.offsetTop + resBox.offsetHeight * .66;
      const flick = swipe(sx, sy, sy - resBox.offsetHeight * .42);
      await wait(90);
      resIn.style.transform = `translateY(${resY}px)`;
      await flick;
      await at(CH[2] - 420);
      await tap($('.fp-title', hit), resY, 150);

      /* 3 · die Website */
      fm.dataset.ch = 2;
      lapWeb();
      bar0(wload, '65%', 500);
      await wait(260);   // the results stay until the new page paints, as in a real browser
      const s = SITES.eis;
      site.innerHTML = `<div class="ss s-eis" style="${s.vars}">${s.phone()}</div>`;
      fm.dataset.view = 'web';
      bar0(wload, '100%', 500);
      await wait(600); wload.style.opacity = 0;
      await wait(2000);
      // "34 Sorten": the page scrolls to the counter, then the finger picks "Fruchteis"
      const page = $('.s-eis', site), go = $('.e-go', site), sorten = $('.e-sorten', site);
      if (go && sorten) {
        await tap(go, 0, 170);
        const y = sorten.offsetTop - $('.e-sb', site).offsetHeight - $('.e-head', site).offsetHeight;
        page.style.setProperty('--y', -y / parseFloat(getComputedStyle(page).fontSize) + 'em');   // em: stays right if the phone is resized
        page.classList.add('scrolled');
        await wait(1300);
        const chips = $$('.e-chips span', site), fruit = chips[2], ul = $('.e-list', site);
        await tap(fruit, -y, 150);
        chips.forEach(c => c.classList.toggle('on', c === fruit));
        ul.innerHTML = EIS.list(EIS.fruit); ul.classList.add('swap');
      }
      await at(CH[3]);
    }
    async function film() {
      for (;;) {
        await scene();
        fp.classList.add('blank');
        await wait(420);
        reset(); t = 0;
        await wait(250);
        fp.classList.remove('blank');
        await wait(350);
      }
    }

    playBtn.addEventListener('click', () => { userPaused = !userPaused; sync(); });
    const filmIO = new IntersectionObserver(([e]) => { inView = e.isIntersecting; sync(); }, { threshold: .15 });
    filmIO.observe(fm);
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; sync(); }, { threshold: .15 }).observe(fm);

    if (reduce) {
      // no autoplay: show the last frame; the play button starts the film on request
      fm.dataset.ch = 2; fm.dataset.view = 'web';
      site.innerHTML = `<div class="ss s-eis" style="${SITES.eis.vars}">${SITES.eis.phone()}</div>`;
      lapWeb(); fm.classList.add('lap');
      segs.forEach(b => { b.style.transform = 'scaleX(1)'; });
      fm.classList.add('paused');
      playBtn.setAttribute('aria-label', 'Animation abspielen');
      playBtn.addEventListener('click', () => { if (!started) reset(); }, { once: true, capture: true });
    }
  }

  /* ───── Galleries (apple.com/apps style): paddles, autoplay with pause ───── */
  $$('.gallery').forEach(g => {
    const track = $('.g-track', g), items = $$('.g-item', track);
    const prev = $('[data-dir="-1"]', g), next = $('[data-dir="1"]', g), play = $('.g-play', g);
    const step = () => items[0].offsetWidth + (parseFloat(getComputedStyle(track).columnGap) || 20);
    const atEnd = () => track.scrollLeft >= track.scrollWidth - track.clientWidth - 4;
    const update = () => { prev.disabled = track.scrollLeft <= 4; next.disabled = atEnd(); };
    let stopAuto = () => {};
    const go = dir => track.scrollBy({ left: dir * step(), behavior: reduce ? 'auto' : 'smooth' });
    prev.addEventListener('click', () => { stopAuto(); go(-1); });
    next.addEventListener('click', () => { stopAuto(); go(1); });
    track.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
    addEventListener('resize', update);
    update();
    if (!play) return;
    if (reduce) { play.hidden = true; return; }
    let playing = true, visible = false, timer = null;
    const tick = () => atEnd() ? track.scrollTo({ left: 0, behavior: 'smooth' }) : go(1);
    const sync = () => {
      clearInterval(timer); timer = null;
      if (playing && visible && !document.hidden) timer = setInterval(tick, 5000);
      play.setAttribute('aria-label', playing ? 'Automatisches Weiterblättern pausieren' : 'Automatisches Weiterblättern starten');
      $('use', play).setAttribute('href', playing ? '#i-pause' : '#i-play');
    };
    stopAuto = () => { playing = false; sync(); };
    play.addEventListener('click', () => { playing = !playing; sync(); });
    track.addEventListener('pointerdown', stopAuto);
    track.addEventListener('wheel', e => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) stopAuto(); }, { passive: true });
    track.addEventListener('focusin', stopAuto);
    document.addEventListener('visibilitychange', sync);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }, { threshold: .5 }).observe(track);
  });

  /* ───── Theme switch: Automatisch · Hell · Dunkel ───── */
  const seg = $('.theme-seg'), segLens = $('.lens', seg), segBtns = $$('button', seg);
  function markSeg(opt) {
    segBtns.forEach(b => {
      const on = b.dataset.opt === opt;
      b.setAttribute('aria-checked', on);
      b.tabIndex = on ? 0 : -1;
    });
  }
  function syncSeg(animate) {
    const pref = window.__theme.get();
    markSeg(pref);
    if (!animate) { segLens._x = null; segLens.classList.remove('on'); }
    moveLens(segLens, segBtns.find(b => b.dataset.opt === pref));
  }
  function choose(opt, btn) {
    if (opt === window.__theme.get()) return;
    // the lens glides first, then the new appearance sweeps in from the tapped button
    markSeg(opt);
    moveLens(segLens, btn);
    const from = document.documentElement.dataset.theme, to = window.__theme.resolve(opt);
    if (!document.startViewTransition || reduce || from === to) { window.__theme.set(opt); return; }
    const r = btn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(() => window.__theme.set(opt));
    vt.ready.then(() => document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
      { duration: 700, easing: 'cubic-bezier(.32,.72,0,1)', pseudoElement: '::view-transition-new(root)' }
    )).catch(() => {});
  }
  segBtns.forEach(b => b.addEventListener('click', () => choose(b.dataset.opt, b)));
  seg.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const i = segBtns.findIndex(b => b.dataset.opt === window.__theme.get());
    const n = segBtns[(i + (e.key === 'ArrowRight' ? 1 : segBtns.length - 1)) % segBtns.length];
    n.focus(); n.click();
  });
  syncSeg(false);
  addEventListener('resize', () => { segLens._x = null; syncSeg(true); });

  /* ───── FAQ disclosure with spring height ───── */
  $$('.faq details').forEach(d => {
    const s = $('summary', d), a = $('.ans', d);
    let anim = null;
    s.addEventListener('click', e => {
      e.preventDefault();
      if (reduce) { d.open = !d.open; return; }
      anim?.cancel();
      if (d.open) {
        const h = a.offsetHeight;
        d.classList.add('closing');
        $('.icon', s).style.transform = 'rotate(0deg)';
        anim = a.animate([{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 340, easing: 'cubic-bezier(.32,.72,0,1)' });
        anim.onfinish = () => { d.open = false; d.classList.remove('closing'); $('.icon', s).style.transform = ''; anim = null; };
      } else {
        d.open = true;
        const h = a.offsetHeight;
        anim = a.animate([{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2,1.1,.3,1)' });
        anim.onfinish = () => { anim = null; };
      }
    });
  });
})();

/* Kosten-Rechner */
(() => {
  const calc = document.getElementById('calc');
  if (!calc) return;
  const fmt = n => new Intl.NumberFormat('de-DE').format(Math.round(n)) + ' €';
  const v = id => Number(document.getElementById(id).value);
  const set = (id, t) => { document.getElementById(id).textContent = t; };
  const update = () => {
    set('oKunde', fmt(v('cKunde')));
    set('oVerlust', String(v('cVerlust')));
    set('oSumme', fmt(v('cKunde') * v('cVerlust') * 12));
  };
  calc.addEventListener('input', update);
  update();
})();
