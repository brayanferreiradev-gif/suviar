/* SuViar — animações e interações (JavaScript puro, sem bibliotecas) */
'use strict';
window.Motion = (function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DELAY = 6000;
  let observers = [], timers = [], parallaxEls = [], ticking = false;

  /* ---------- Barra de progresso, cabeçalho e botão "voltar ao topo" ---------- */
  let bar, topBtn;
  function chrome() {
    bar = document.createElement('div'); bar.className = 'progress'; bar.setAttribute('aria-hidden', 'true');
    topBtn = document.createElement('button'); topBtn.className = 'totop'; topBtn.type = 'button'; topBtn.setAttribute('aria-label', 'Voltar ao topo');
    topBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>';
    topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' }));
    document.body.append(bar, topBtn);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = window.scrollY, max = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
      $('.topbar').classList.toggle('scrolled', y > 24);
      topBtn.classList.toggle('show', y > 700);
      if (!reduce()) parallaxEls.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > innerHeight + 200) return;
        const speed = parseFloat(el.dataset.parallax) || 0.1;
        el.style.setProperty('--py', `${((r.top + r.height / 2 - innerHeight / 2) * -speed).toFixed(1)}px`);
      });
    });
  }

  /* ---------- Revelação ao rolar ---------- */
  const REVEAL = '.section__head, .center-head, .service, .tstep, .tripcard, .quote, .mosaic__item, .gallery__item, .news, .stat, .stats-strip__item, .panel, .flight, .item, .review, .tablewrap, .filters, .slider, .banner__in > *, .layout > section > .grid > .card, .detail .grid > .card, .results__bar, .empty, .authbox, .authimg, .cover--lg + .wrap h1';
  function reveal() {
    if (reduce() || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) {
        const el = e.target; el.classList.add('in'); io.unobserve(el);
        // depois de revelado, devolve ao elemento seus estilos originais (hover, sombras etc.)
        setTimeout(() => el.classList.remove('reveal', 'reveal--left', 'in'), 1100 + (parseInt(el.style.getPropertyValue('--d')) || 0));
      }
    }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    observers.push(io);
    $$(REVEAL, $('#app')).forEach((el) => {
      if (el.closest('[data-hscroll]')) return;
      const idx = [...el.parentElement.children].indexOf(el);
      el.style.setProperty('--d', `${Math.min(idx, 7) * 70}ms`);
      el.classList.add('reveal');
      if (el.matches('.quote:nth-child(odd), .tstep')) el.classList.add('reveal--left');
      io.observe(el);
    });
  }

  /* ---------- Contadores animados ---------- */
  function counters() {
    const els = $$('[data-count]');
    if (!els.length) return;
    const run = (el) => {
      const to = Number(el.dataset.count) || 0, suf = el.dataset.suffix || '';
      if (reduce()) { el.textContent = to.toLocaleString('pt-BR') + suf; return; }
      const t0 = performance.now(), dur = 1600;
      const tick = (t) => {
        const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(to * e).toLocaleString('pt-BR') + suf;
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    if (!('IntersectionObserver' in window)) return els.forEach(run);
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { run(e.target); io.unobserve(e.target); } }), { threshold: 0.5 });
    observers.push(io); els.forEach((el) => io.observe(el));
  }

  /* ---------- Carrossel (autoplay, setas, bolinhas, arrastar, teclado) ---------- */
  function sliders() {
    $$('[data-slider]').forEach((root) => {
      const track = $('.slider__track', root), slides = $$('.slide', root), dots = $$('.slider__dot', root), barEl = $('.slider__bar', root);
      let i = 0, paused = false, timer = null, startX = null, dx = 0, moved = false;
      const restart = () => {
        clearTimeout(timer);
        if (barEl) { barEl.style.animation = 'none'; void barEl.offsetWidth; barEl.style.animation = ''; }
        if (!reduce() && !paused && slides.length > 1) timer = setTimeout(() => go(i + 1), DELAY);
      };
      const go = (n) => {
        i = (n + slides.length) % slides.length;
        track.style.transition = ''; track.style.transform = `translateX(${-i * 100}%)`;
        slides.forEach((s, k) => { s.classList.toggle('is-active', k === i); s.setAttribute('aria-hidden', k !== i); });
        dots.forEach((d, k) => { d.classList.toggle('on', k === i); d.setAttribute('aria-current', k === i ? 'true' : 'false'); });
        restart();
      };
      $('[data-prev]', root)?.addEventListener('click', () => go(i - 1));
      $('[data-next]', root)?.addEventListener('click', () => go(i + 1));
      dots.forEach((d, k) => d.addEventListener('click', () => go(k)));
      root.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') go(i - 1); if (e.key === 'ArrowRight') go(i + 1); });
      const pause = (v) => { paused = v; root.classList.toggle('is-paused', v); if (v) clearTimeout(timer); else restart(); };
      root.addEventListener('mouseenter', () => pause(true)); root.addEventListener('mouseleave', () => pause(false));
      root.addEventListener('focusin', () => pause(true)); root.addEventListener('focusout', () => pause(false));
      const vp = $('.slider__viewport', root);
      vp.addEventListener('pointerdown', (e) => { if (e.target.closest('a,button')) return; startX = e.clientX; dx = 0; moved = false; track.style.transition = 'none'; });
      vp.addEventListener('pointermove', (e) => {
        if (startX === null) return;
        dx = e.clientX - startX; if (Math.abs(dx) > 6) { moved = true; vp.setPointerCapture?.(e.pointerId); }
        track.style.transform = `translateX(calc(${-i * 100}% + ${dx}px))`;
      });
      const end = () => { if (startX === null) return; const d = dx; startX = null; if (Math.abs(d) > 60) go(i + (d < 0 ? 1 : -1)); else go(i); };
      vp.addEventListener('pointerup', end); vp.addEventListener('pointercancel', end);
      vp.addEventListener('click', (e) => { if (moved) { e.preventDefault(); moved = false; } }, true);
      // pausa fora da tela
      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver(([en]) => { if (!en.isIntersecting) { clearTimeout(timer); } else restart(); }, { threshold: 0.2 });
        observers.push(io); io.observe(root);
      }
      go(0);
      timers.push(() => clearTimeout(timer));
    });
  }

  /* ---------- Faixa de cards com rolagem horizontal ---------- */
  function hscrolls() {
    $$('[data-hscroll]').forEach((sc) => {
      const wrap = sc.closest('.hscroll-wrap'), prev = $('[data-hs-prev]', wrap), next = $('[data-hs-next]', wrap);
      const upd = () => { prev.disabled = sc.scrollLeft < 8; next.disabled = sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 8; };
      const by = (dir) => sc.scrollBy({ left: dir * Math.max(280, sc.clientWidth * 0.8), behavior: reduce() ? 'auto' : 'smooth' });
      prev.addEventListener('click', () => by(-1)); next.addEventListener('click', () => by(1));
      sc.addEventListener('scroll', upd, { passive: true }); upd();
      // arrastar com o mouse
      let down = false, sx = 0, sl = 0, drag = false;
      sc.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; down = true; drag = false; sx = e.clientX; sl = sc.scrollLeft; });
      window.addEventListener('pointermove', (e) => { if (!down) return; const d = e.clientX - sx; if (Math.abs(d) > 5) { drag = true; sc.classList.add('dragging'); } sc.scrollLeft = sl - d; });
      window.addEventListener('pointerup', () => { down = false; setTimeout(() => sc.classList.remove('dragging'), 0); });
      sc.addEventListener('click', (e) => { if (drag) { e.preventDefault(); e.stopPropagation(); drag = false; } }, true);
    });
  }

  /* ---------- Galeria ampliada com navegação ---------- */
  let lbItems = [], lbIdx = 0;
  function lbShow(n) {
    lbIdx = (n + lbItems.length) % lbItems.length;
    const el = lbItems[lbIdx], esc = (s) => String(s).replace(/"/g, '&quot;');
    window.abrirModal(`<div class="lb"><img class="lightbox" src="${esc(el.dataset.lightbox)}" alt="${esc(el.dataset.alt || '')}">
      ${lbItems.length > 1 ? `<button type="button" class="lb__nav lb__nav--prev" data-lb="-1" aria-label="Foto anterior"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg></button><button type="button" class="lb__nav lb__nav--next" data-lb="1" aria-label="Próxima foto"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg></button>` : ''}</div>
      <p class="small muted" id="modalTitle" style="margin:.7rem 0 0;text-align:center">${esc(el.dataset.alt || '')} · ${lbIdx + 1}/${lbItems.length}</p>`);
  }
  function lightbox() {
    document.addEventListener('click', (e) => {
      const nav = e.target.closest('[data-lb]');
      if (nav) { e.stopImmediatePropagation(); lbShow(lbIdx + Number(nav.dataset.lb)); return; }
      const it = e.target.closest('[data-lightbox]');
      if (it) { e.stopImmediatePropagation(); lbItems = $$('[data-lightbox]'); lbShow(lbItems.indexOf(it)); }
    }, true);
    document.addEventListener('keydown', (e) => {
      if ($('#modal').hidden || !$('.lb')) return;
      if (e.key === 'ArrowRight') lbShow(lbIdx + 1); if (e.key === 'ArrowLeft') lbShow(lbIdx - 1);
    });
  }

  /* ---------- API pública ---------- */
  function init() {
    observers.forEach((o) => o.disconnect()); observers = [];
    timers.forEach((t) => t()); timers = [];
    parallaxEls = $$('[data-parallax]');
    const app = $('#app');
    if (!reduce()) { app.classList.remove('page-in'); void app.offsetWidth; app.classList.add('page-in'); }
    reveal(); counters(); sliders(); hscrolls(); onScroll();
  }
  chrome(); lightbox();
  return { init };
})();
