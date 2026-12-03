/* SuViar — front-end (SPA em JavaScript puro, rotas por hash) */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app');

/* ---------- Utilitários ---------- */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const fdata = (s) => (s ? new Date(s.length <= 10 ? s + 'T12:00' : s).toLocaleDateString('pt-BR') : '—');
const fhora = (s) => new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const dur = (m) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
const stars = (n) => { const r = Math.round(n || 0); return `<span class="stars" aria-hidden="true">${ico('star', 15).repeat(r)}<i>${ico('star', 15).repeat(5 - r)}</i></span>`; };
const rating = (n, t) => (t ? `<span class="rating">${stars(n)} ${Number(n).toFixed(1)} <span class="muted">(${t})</span></span>` : '<span class="muted small">Sem avaliações</span>');
const cover = (d, lg) => {
  const nome = d.nome || d.destino_nome;
  const img = d.imagem ? `<img src="${esc(d.imagem)}" alt="${esc(nome)}" loading="${lg ? 'eager' : 'lazy'}" decoding="async" onerror="this.remove()">` : '';
  return `<div class="cover${lg ? ' cover--lg' : ''}" style="background:linear-gradient(135deg,${esc(d.cor1)},${esc(d.cor2)})"${img ? '' : ` role="img" aria-label="Ilustração de ${esc(nome)}"`}>${img}<span aria-hidden="true">${ico(d.icone, lg ? 96 : 56)}</span></div>`;
};
let MANIFEST = null;
async function manifest() {
  if (!MANIFEST) MANIFEST = await fetch('/img/manifest.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return MANIFEST;
}
const foto = (src, alt, cls = '') => (src ? `<img class="${cls}" src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async" onerror="this.remove()">` : '');
const loading = () => { app.innerHTML = '<div class="loading"><div class="spin"></div>Carregando…</div>'; };
const ICONES = { destino: 'pin', hospedagem: 'bed', passagem: 'plane', atividade: 'ticket' };

function toast(msg, erro) {
  const t = document.createElement('div');
  t.className = 'toast' + (erro ? ' err' : '');
  t.textContent = msg;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 3800);
}

/* ---------- API e sessão ---------- */
const store = {
  get(k, def) { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* armazenamento indisponível */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignora */ } },
};
let token = store.get('suviar_token', null);
let user = null;

async function api(url, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try { res = await fetch(url, { ...opts, headers, body: opts.body ? JSON.stringify(opts.body) : undefined }); }
  catch { throw new Error('Não foi possível conectar ao servidor.'); }
  const dados = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) { sair(true); }
    throw new Error(dados.erro || 'Algo deu errado.');
  }
  return dados;
}

async function carregarUsuario() {
  if (!token) return;
  try { user = (await api('/api/auth/me')).usuario; } catch { user = null; }
}
function entrar(dados) { token = dados.token; user = dados.usuario; store.set('suviar_token', token); renderNavUser(); }
function sair(silencioso) {
  token = null; user = null; store.del('suviar_token'); renderNavUser();
  if (!silencioso) { toast('Você saiu da sua conta.'); location.hash = '#/'; }
}
function renderNavUser() {
  const box = $('#navUser');
  box.innerHTML = user
    ? `${user.perfil === 'admin' ? '<a href="#/admin" data-route="admin">Painel admin</a>' : ''}<span class="small">Olá, <b>${esc(user.nome.split(' ')[0])}</b></span><button class="btn btn--ghost btn--sm" data-act="sair">Sair</button>`
    : '<a href="#/login">Entrar</a><a class="btn btn--sm" href="#/cadastro" style="color:#fff">Criar conta</a>';
}

/* ---------- Comparação (guardada no navegador) ---------- */
const cmp = {
  get: () => store.get('suviar_cmp', { tipo: 'hospedagem', ids: [] }),
  has(tipo, id) { const c = this.get(); return c.tipo === tipo && c.ids.includes(id); },
  toggle(tipo, id) {
    let c = this.get();
    if (c.tipo !== tipo) c = { tipo, ids: [] };
    if (c.ids.includes(id)) c.ids = c.ids.filter((i) => i !== id);
    else if (c.ids.length >= 4) { toast('Você pode comparar até 4 opções.', true); return false; }
    else c.ids.push(id);
    store.set('suviar_cmp', c); this.paint(); return true;
  },
  clear() { store.set('suviar_cmp', { tipo: 'hospedagem', ids: [] }); this.paint(); },
  paint() {
    const c = this.get(), n = c.ids.length, b = $('#cmpCount'), tray = $('#tray');
    b.hidden = !n; b.textContent = n;
    const rota = (location.hash.split('?')[0] || '#/');
    if (n && rota !== '#/comparar') {
      tray.hidden = false;
      tray.innerHTML = `<span><b>${n}</b> ${c.tipo === 'hospedagem' ? 'hospedage' + (n > 1 ? 'ns' : 'm') : 'passage' + (n > 1 ? 'ns' : 'm')} para comparar</span><a class="btn btn--sm btn--teal" href="#/comparar">Comparar</a><button class="btn btn--sm btn--ghost" style="color:#fff;border-color:#ffffff55" data-act="cmp-limpar">Limpar</button>`;
    } else tray.hidden = true;
  },
};
const cmpBox = (tipo, id) => `<label class="cmp"><input type="checkbox" data-cmp="${tipo}:${id}" ${cmp.has(tipo, id) ? 'checked' : ''}> Comparar</label>`;

/* ---------- Modal ---------- */
let modalFocus = null;
function abrirModal(html) {
  modalFocus = document.activeElement;
  $('#modalBody').innerHTML = html;
  $('#modal').hidden = false;
  document.body.style.overflow = 'hidden';
  const f = $('#modalBody input, #modalBody select, #modalBody textarea, #modalBody button');
  (f || $('#modalX')).focus();
}
function fecharModal() {
  $('#modal').hidden = true; $('#modalBody').innerHTML = ''; document.body.style.overflow = '';
  if (modalFocus && modalFocus.focus) modalFocus.focus();
}
// Confirmação própria (diálogos nativos como confirm() podem ser bloqueados em páginas embutidas)
function confirmar(msg) {
  return new Promise((resolve) => {
    abrirModal(`<h2 id="modalTitle" style="font-size:1.4rem">Confirmar ação</h2><p class="muted">${esc(msg)}</p><div style="display:flex;gap:.6rem;justify-content:flex-end;flex-wrap:wrap"><button class="btn btn--ghost" type="button" id="cfNo">Cancelar</button><button class="btn btn--danger" type="button" id="cfYes">Confirmar</button></div>`);
    let feito = false;
    const fim = (v) => { if (feito) return; feito = true; obs.disconnect(); resolve(v); };
    const obs = new MutationObserver(() => { if ($('#modal').hidden) fim(false); });
    obs.observe($('#modal'), { attributes: true, attributeFilter: ['hidden'] });
    $('#cfYes').addEventListener('click', () => { fim(true); fecharModal(); });
    $('#cfNo').addEventListener('click', () => { fim(false); fecharModal(); });
  });
}
$('#modalX').addEventListener('click', fecharModal);
$('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') fecharModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) fecharModal(); });

/* ---------- Componentes de cartão ---------- */
const cardDestino = (d) => `
  <article class="card">
    <a class="cardlink" href="#/destino/${d.id}">${cover(d)}
      <div class="card__body">
        <span class="small muted">${esc(d.pais)} · ${esc(d.categoria)}</span>
        <h3>${esc(d.nome)}</h3>
        ${rating(d.nota_media, d.total_avaliacoes)}
        <p>${esc(d.descricao.slice(0, 95))}…</p>
        <div class="card__foot"><span class="price"><small>Hospedagem a partir de</small><br>${d.diaria_a_partir ? brl(d.diaria_a_partir) + '<small>/noite</small>' : '—'}</span><span class="btn btn--sm btn--teal">Ver destino</span></div>
      </div>
    </a>
  </article>`;

const cardHospedagem = (h) => `
  <article class="card">
    ${cover(h)}
    <div class="card__body">
      <span class="small muted">${esc(h.destino_nome)}, ${esc(h.destino_pais)} · ${esc(h.tipo)}</span>
      <h3><a href="#/hospedagem/${h.id}" style="color:inherit;text-decoration:none">${esc(h.nome)}</a></h3>
      <span>${stars(h.estrelas)} <span class="small muted">${h.estrelas} estrelas</span></span>
      ${rating(h.nota_media, h.total_avaliacoes)}
      <div class="amen">${(h.comodidades || '').split(',').filter(Boolean).slice(0, 3).map((c) => `<span>${esc(c)}</span>`).join('')}</div>
      <div class="card__foot"><span class="price">${brl(h.preco_diaria)}<small>/noite</small></span>${cmpBox('hospedagem', h.id)}</div>
      <div class="card__foot" style="padding-top:.4rem"><a class="btn btn--sm btn--ghost" href="#/hospedagem/${h.id}">Detalhes</a><button class="btn btn--sm" data-add="hospedagem:${h.id}">+ Roteiro</button></div>
    </div>
  </article>`;

const cardPassagem = (p) => `
  <div class="flight">
    <div><div class="flight__co">${esc(p.companhia)}</div><span class="small muted">${fhora(p.data_saida)}</span></div>
    <div class="flight__route">
      <div><strong>${esc(p.origem)}</strong></div>
      <div class="flight__line">${dur(p.duracao_min)} · ${p.escalas === 0 ? '<span class="tag">Direto</span>' : `<span class="tag tag--warn">${p.escalas} escala${p.escalas > 1 ? 's' : ''}</span>`}</div>
      <div><strong><a href="#/destino/${p.destino_id}" style="color:inherit">${esc(p.destino_nome)}</a></strong></div>
    </div>
    <div class="flight__act"><span class="price">${brl(p.preco)}</span><span style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap">${cmpBox('passagem', p.id)}<button class="btn btn--sm" data-add="passagem:${p.id}">+ Roteiro</button></span></div>
  </div>`;

const vazio = (msg) => `<div class="empty"><div class="big">${ico('compass', 56)}</div><h3>Nada por aqui</h3><p class="muted">${msg}</p></div>`;

/* ---------- Roteador ---------- */
function parseHash() {
  const raw = location.hash.slice(1) || '/';
  const [path, qs] = raw.split('?');
  return { partes: path.split('/').filter(Boolean), q: Object.fromEntries(new URLSearchParams(qs || '')) };
}

const ROTAS = {
  '': viewHome, buscar: viewBuscar, destino: viewDestino, hospedagem: viewHospedagem, comparar: viewComparar,
  roteiros: viewRoteiros, roteiro: viewRoteiro, login: () => viewAuth('login'), cadastro: () => viewAuth('cadastro'), admin: viewAdmin, creditos: viewCreditos,
};

/* ---------- Créditos das imagens ---------- */
async function viewCreditos() {
  document.title = 'Créditos das imagens';
  const M = await manifest(), lista = M.creditos || [];
  app.innerHTML = `<div class="wrap section"><h1 style="font-size:clamp(1.9rem,4vw,2.8rem)">Créditos das imagens</h1>
    <p class="muted" style="max-width:70ch">As fotos deste site vêm do <a href="https://commons.wikimedia.org" target="_blank" rel="noopener">Wikimedia Commons</a> e são usadas conforme as licenças livres indicadas abaixo. Cada título leva à página original, com o autor e a licença completa.</p>
    ${lista.length ? `<div class="tablewrap"><table><thead><tr><th>Foto</th><th>Título</th><th>Autor</th><th>Licença</th></tr></thead><tbody>${lista.map((c) => `<tr><td><img src="${esc(c.arquivo)}" alt="" width="72" height="48" loading="lazy" style="object-fit:cover;border-radius:8px"></td><td><a href="${esc(c.fonte)}" target="_blank" rel="noopener">${esc(c.titulo)}</a></td><td>${esc(c.autor)}</td><td>${esc(c.licenca)}</td></tr>`).join('')}</tbody></table></div>` : vazio('Nenhuma imagem cadastrada.')}</div>`;
}

let rotaId = 0;
async function rotear() {
  const meu = ++rotaId;
  const { partes, q } = parseHash();
  const nome = partes[0] || '';
  $('#nav').classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false');
  $$('.nav a[data-route]').forEach((a) => a.classList.toggle('on', a.dataset.route === nome));
  const view = ROTAS[nome];
  loading();
  try {
    if (!view) { app.innerHTML = vazio('Página não encontrada. <a href="#/">Voltar ao início</a>'); }
    else await view(partes[1], q, () => meu === rotaId);
  } catch (e) {
    if (meu === rotaId) app.innerHTML = `<div class="wrap section">${vazio(esc(e.message))}</div>`;
  }
  if (meu === rotaId) { cmp.paint(); window.scrollTo({ top: 0, behavior: 'instant' }); if (window.Motion) Motion.init(); app.focus({ preventScroll: true }); document.title = (document.title.split(' — ')[0] || 'SuViar') + ' — SuViar'; }
}
window.addEventListener('hashchange', rotear);

/* ---------- Início ---------- */
async function viewHome() {
  const [destinos, cats, depoimentos, resumo] = await Promise.all([api('/api/destinos'), api('/api/categorias'), api('/api/depoimentos'), api('/api/resumo')]);
  const ordenados = destinos.slice().sort((a, b) => (b.nota_media || 0) - (a.nota_media || 0));
  const dest = ordenados.slice(0, 6);
  const splitW = (t, i0) => t.split(' ').map((w, k) => `<span class="w"><span style="--i:${i0 + k}">${esc(w)}</span></span>`).join(' ');
  const destaques = ordenados.filter((d) => d.imagem).slice(0, 5);
  const exemplo = dest[0];
  const G = (await manifest()).grupos || {};
  const heroImg = (G.hero || [])[0], extras = G.extras || [];
  // Mosaico "Inspire-se": 2 fotos da galeria de cada destino
  const mosaico = destinos.flatMap((d) => (d.galeria || '').split(',').filter(Boolean).slice(0, 2).map((src) => ({ src, d }))).slice(0, 12);
  document.title = 'Início';
  app.innerHTML = `
  <section class="hero">
    <div class="wrap hero__grid">
      <div>
        <span class="eyebrow">A melhor agência para planejar sua viagem</span>
        <h1 aria-label="Viaje, aproveite e viva uma nova experiência.">${splitW('Viaje, aproveite e viva uma', 0)} <em>${splitW('nova', 5)}</em> ${splitW('experiência.', 6)}</h1>
        <p>Destinos, hospedagens, passagens e avaliações reais reunidos em um só lugar, com comparação de preços e roteiros prontos para você montar.</p>
        <div class="hero__cta">
          <a class="btn" href="#/buscar?tab=destinos">Explorar destinos</a>
          <a class="play" href="#/cadastro"><i aria-hidden="true">${ico('play', 20)}</i> Criar meu roteiro</a>
        </div>
      </div>
      <div class="hero__art" aria-hidden="true">
        ${heroImg ? `<div class="hero__photo" data-parallax="0.07">${foto(heroImg, 'Viajante aproveitando a viagem')}</div>` : `<div class="hero__sun">${ico('luggage', 170)}</div>`}
        <div class="float float--b"><span class="ico">${ico('plane', 28)}</span><span><b>Passagens</b>a partir de ${brl(Math.min(...dest.map((d) => d.passagem_a_partir || Infinity)))}</span></div>
        <div class="float float--a"><span class="ico">${ico('star', 28)}</span><span><b>${esc(exemplo.nome)}</b>nota ${exemplo.nota_media ? Number(exemplo.nota_media).toFixed(1) : '—'} dos viajantes</span></div>
      </div>
    </div>
  </section>
  <div class="wrap">
    <div class="searchbox">
      <div class="tabs" role="tablist" aria-label="O que você procura?">
        <button class="tab" role="tab" aria-selected="true" data-st="destinos">${ico('pin', 18)} Destinos</button>
        <button class="tab" role="tab" aria-selected="false" data-st="hospedagens">${ico('bed', 18)} Hospedagens</button>
        <button class="tab" role="tab" aria-selected="false" data-st="passagens">${ico('plane', 18)} Passagens</button>
      </div>
      <form id="homeSearch"></form>
    </div>
  </div>
  <section class="stats-strip"><div class="wrap stats-strip__in">
    ${[['destinos', 'Destinos'], ['hospedagens', 'Hospedagens'], ['passagens', 'Passagens'], ['avaliacoes', 'Avaliações']].map(([k, l]) => `<div class="stats-strip__item"><b data-count="${resumo[k]}">0</b><span>${l}</span></div>`).join('')}
  </div></section>
  <div class="marquee" aria-hidden="true"><div class="marquee__track">${[0, 1].map(() => destinos.map((d) => `<span class="marquee__item">${ico(d.icone, 18)} ${esc(d.nome)}</span>`).join('')).join('')}</div></div>
  ${destaques.length ? `<section class="section"><div class="wrap">
    <div class="section__head"><div><p class="kicker">Em destaque</p><h2>Destinos para se encantar</h2></div></div>
    <div class="slider" data-slider tabindex="0" role="region" aria-roledescription="carrossel" aria-label="Destinos em destaque">
      <div class="slider__viewport"><div class="slider__track">
        ${destaques.map((d, i) => `<article class="slide" role="group" aria-roledescription="slide" aria-label="${i + 1} de ${destaques.length}">
          <img src="${esc(d.imagem)}" alt="" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" draggable="false">
          <div class="slide__shade"></div>
          <div class="slide__txt">
            <span class="slide__tag">${ico(d.icone, 16)} ${esc(d.categoria)} · ${esc(d.pais)}</span>
            <h3>${esc(d.nome)}</h3>
            <p>${esc(d.descricao.slice(0, 130))}…</p>
            <div class="slide__foot"><a class="btn" href="#/destino/${d.id}">Ver destino ${ico('arrow-right', 18)}</a><span class="slide__price">${d.diaria_a_partir ? `a partir de <b>${brl(d.diaria_a_partir)}</b>/noite` : ''}</span></div>
          </div></article>`).join('')}
      </div></div>
      <button class="slider__arrow slider__arrow--prev" data-prev type="button" aria-label="Destino anterior">${ico('arrow-left', 22)}</button>
      <button class="slider__arrow slider__arrow--next" data-next type="button" aria-label="Próximo destino">${ico('arrow-right', 22)}</button>
      <div class="slider__dots">${destaques.map((d, i) => `<button class="slider__dot" type="button" aria-label="Ir para ${esc(d.nome)}"></button>`).join('')}</div>
      <div class="slider__barwrap" aria-hidden="true"><i class="slider__bar"></i></div>
    </div>
  </div></section>` : ''}
  <section class="section"><div class="wrap">
    <div class="center-head"><p class="kicker">Categorias</p><h2>Oferecemos os melhores serviços</h2></div>
    <div class="services">
      <div class="service"><span class="ico" aria-hidden="true">${ico('search', 32)}</span><h3>Busca integrada</h3><p>Destinos, hospedagens e passagens na mesma pesquisa.</p></div>
      <div class="service"><span class="ico" aria-hidden="true">${ico('scale', 32)}</span><h3>Comparação de preços</h3><p>Até 4 opções lado a lado, com o melhor valor destacado.</p></div>
      <div class="service"><span class="ico" aria-hidden="true">${ico('star', 32)}</span><h3>Avaliações reais</h3><p>Notas e comentários de quem já viajou.</p></div>
      <div class="service"><span class="ico" aria-hidden="true">${ico('map', 32)}</span><h3>Roteiros personalizados</h3><p>Organize tudo por dia e veja o custo total.</p></div>
    </div>
  </div></section>
  <section class="section"><div class="wrap">
    <div class="section__head"><div><p class="kicker">Destinos</p><h2>Principais destinos</h2></div><a class="btn btn--ghost" href="#/buscar?tab=destinos">Ver todos</a></div>
    <div class="hscroll-wrap">
      <button class="hscroll__btn hscroll__btn--prev" data-hs-prev type="button" aria-label="Anterior">${ico('arrow-left', 20)}</button>
      <div class="hscroll" data-hscroll>${ordenados.map(cardDestino).join('')}</div>
      <button class="hscroll__btn hscroll__btn--next" data-hs-next type="button" aria-label="Próximo">${ico('arrow-right', 20)}</button>
    </div>
    <div class="chips" style="margin-top:1.5rem">${cats.map((c) => `<a class="chip" href="#/buscar?tab=destinos&categoria=${encodeURIComponent(c)}">${esc(c)}</a>`).join('')}</div>
  </div></section>
  <section class="section"><div class="wrap trip">
    <div>
      <p class="kicker">Fácil e rápido</p><h2>Planeje sua próxima viagem em 3 passos simples</h2>
      <div style="margin-top:1.8rem">
        <div class="tstep"><span class="ico" aria-hidden="true">${ico('compass', 26)}</span><div><h3>Escolha o destino</h3><p>Navegue por praias, cidades, montanhas e muito mais, com notas dos viajantes.</p></div></div>
        <div class="tstep"><span class="ico" aria-hidden="true">${ico('scale', 26)}</span><div><h3>Compare hospedagens e passagens</h3><p>Veja preços, estrelas, duração e escalas lado a lado.</p></div></div>
        <div class="tstep"><span class="ico" aria-hidden="true">${ico('map', 26)}</span><div><h3>Monte seu roteiro</h3><p>Organize cada dia e acompanhe quanto vai gastar.</p></div></div>
      </div>
    </div>
    <div class="tripcard" aria-hidden="true">${cover(exemplo)}<h3>Roteiro: ${esc(exemplo.nome)}</h3><span class="small muted">&nbsp;&nbsp;${esc(exemplo.pais)} · custo médio ${brl(exemplo.custo_medio_dia)}/dia</span><div class="bar"><i></i></div></div>
  </div></section>
  ${mosaico.length ? `<section class="section"><div class="wrap">
    <div class="center-head"><p class="kicker">Galeria</p><h2>Inspire-se para a próxima viagem</h2></div>
    <div class="mosaic">${mosaico.map((m, i) => `<a class="mosaic__item m${i % 6}" href="#/destino/${m.d.id}" aria-label="Ver ${esc(m.d.nome)}">${foto(m.src, `${m.d.nome} — foto`)}<span>${esc(m.d.nome)}</span></a>`).join('')}</div>
  </div></section>` : ''}
  ${extras[0] ? `<section class="banner" data-parallax="0.12" style="background-image:linear-gradient(90deg,rgba(24,30,75,.88),rgba(24,30,75,.35)),url('${esc(extras[0])}')"><div class="wrap banner__in">
    <p class="kicker" style="color:var(--gold)">Sua aventura começa aqui</p>
    <h2>Do primeiro clique ao embarque, o SuViar acompanha você.</h2>
    <a class="btn" href="#/cadastro">Criar minha conta grátis</a>
  </div></section>` : ''}
  <section class="section section--alt"><div class="wrap">
    <div class="center-head"><p class="kicker">Depoimentos</p><h2>O que os viajantes dizem sobre nós</h2></div>
    <div class="depo">${depoimentos.map((d) => `<blockquote class="quote" style="margin:0"><p>“${esc(d.comentario)}”</p><footer><span class="avatar">${esc(d.autor[0])}</span><span><b>${esc(d.autor)}</b><br><span class="muted">${esc(d.destino_nome)} · ${stars(d.nota)}</span></span></footer></blockquote>`).join('')}</div>
  </div></section>
  <section class="section"><div class="wrap"><div class="news">
    <h2>Receba novidades e ofertas dos melhores destinos</h2>
    <form id="newsForm"><label class="sr" for="newsMail" style="position:absolute;left:-999px">Seu e-mail</label><input id="newsMail" type="email" required placeholder="Seu e-mail"><button class="btn" type="submit">Inscrever-se</button></form>
  </div></div></section>`;
  $('#newsForm').addEventListener('submit', (e) => { e.preventDefault(); e.target.reset(); toast('Obrigado! Você receberá nossas novidades (demonstração).'); });

  const form = $('#homeSearch');
  const [dOpts, origens] = [destinos.map((d) => `<option value="${d.id}">${esc(d.nome)}</option>`).join(''), await api('/api/origens')];
  const formas = {
    destinos: '<div class="field" style="grid-column:span 2"><label for="hq">Para onde você quer ir?</label><input id="hq" name="q" placeholder="Ex.: Lisboa, praia, montanha…"></div><button class="btn" type="submit">Buscar destinos</button>',
    hospedagens: `<div class="field"><label for="hd">Destino</label><select id="hd" name="destino"><option value="">Qualquer</option>${dOpts}</select></div><div class="field"><label for="hm">Diária máxima (R$)</label><input id="hm" name="max" type="number" min="0" placeholder="Ex.: 500"></div><button class="btn" type="submit">Buscar hospedagens</button>`,
    passagens: `<div class="field"><label for="po">Saindo de</label><select id="po" name="origem"><option value="">Qualquer</option>${origens.map((o) => `<option>${esc(o)}</option>`).join('')}</select></div><div class="field"><label for="pd">Indo para</label><select id="pd" name="destino"><option value="">Qualquer</option>${dOpts}</select></div><button class="btn" type="submit">Buscar passagens</button>`,
  };
  let atual = 'destinos';
  const pintar = () => { form.innerHTML = formas[atual]; $$('.tab').forEach((t) => t.setAttribute('aria-selected', t.dataset.st === atual)); };
  pintar();
  $$('.tab').forEach((t) => t.addEventListener('click', () => { atual = t.dataset.st; pintar(); }));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const p = new URLSearchParams({ tab: atual });
    new FormData(form).forEach((v, k) => { if (v) p.set(k, v); });
    location.hash = `#/buscar?${p}`;
  });
}

/* ---------- Busca ---------- */
async function viewBuscar(_x, q) {
  const tab = ['destinos', 'hospedagens', 'passagens'].includes(q.tab) ? q.tab : 'destinos';
  document.title = 'Buscar';
  const [destinos, cats, origens] = await Promise.all([api('/api/destinos'), api('/api/categorias'), api('/api/origens')]);
  const dOpts = (sel) => destinos.map((d) => `<option value="${d.id}" ${String(sel) === String(d.id) ? 'selected' : ''}>${esc(d.nome)}</option>`).join('');
  const opt = (arr, sel) => arr.map(([v, l]) => `<option value="${v}" ${sel === v ? 'selected' : ''}>${l}</option>`).join('');
  const tabsHtml = `<div class="tabs" role="tablist">${[['destinos', `${ico('pin', 18)} Destinos`], ['hospedagens', `${ico('bed', 18)} Hospedagens`], ['passagens', `${ico('plane', 18)} Passagens`]].map(([k, l]) => `<a class="tab" role="tab" aria-selected="${k === tab}" href="#/buscar?tab=${k}" style="text-decoration:none">${l}</a>`).join('')}</div>`;

  let filtros = '', url = '', render;
  if (tab === 'destinos') {
    filtros = `<div class="field"><label for="fq">Buscar</label><input id="fq" name="q" value="${esc(q.q || '')}" placeholder="Nome, país…"></div>
      <div class="field"><label for="fc">Categoria</label><select id="fc" name="categoria"><option value="">Todas</option>${cats.map((c) => `<option ${q.categoria === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>`;
    url = '/api/destinos'; render = (l) => `<div class="grid">${l.map(cardDestino).join('')}</div>`;
  } else if (tab === 'hospedagens') {
    filtros = `<div class="field"><label for="fd">Destino</label><select id="fd" name="destino"><option value="">Todos</option>${dOpts(q.destino)}</select></div>
      <div class="field"><label for="ft">Tipo</label><select id="ft" name="tipo"><option value="">Todos</option>${opt([['Hotel', 'Hotel'], ['Pousada', 'Pousada'], ['Hostel', 'Hostel'], ['Chalé', 'Chalé'], ['Apartamento', 'Apartamento']], q.tipo)}</select></div>
      <div class="field"><label for="fe">Estrelas (mínimo)</label><select id="fe" name="estrelas"><option value="">Qualquer</option>${opt([['2', '2+'], ['3', '3+'], ['4', '4+'], ['5', '5']], q.estrelas)}</select></div>
      <div class="field"><label for="fm">Diária máxima (R$)</label><input id="fm" name="max" type="number" min="0" value="${esc(q.max || '')}"></div>
      <div class="field"><label for="fo">Ordenar por</label><select id="fo" name="ordem">${opt([['', 'Nome'], ['preco', 'Menor preço'], ['preco_desc', 'Maior preço'], ['nota', 'Melhor avaliação'], ['estrelas', 'Mais estrelas']], q.ordem || '')}</select></div>`;
    url = '/api/hospedagens'; render = (l) => `<div class="grid">${l.map(cardHospedagem).join('')}</div>`;
  } else {
    filtros = `<div class="field"><label for="fo1">Saindo de</label><select id="fo1" name="origem"><option value="">Qualquer</option>${origens.map((o) => `<option ${q.origem === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>
      <div class="field"><label for="fd">Indo para</label><select id="fd" name="destino"><option value="">Qualquer</option>${dOpts(q.destino)}</select></div>
      <div class="field"><label for="fa">A partir de</label><input id="fa" type="date" name="a_partir" value="${esc(q.a_partir || '')}"></div>
      <div class="field"><label for="fm">Preço máximo (R$)</label><input id="fm" name="max" type="number" min="0" value="${esc(q.max || '')}"></div>
      <div class="field"><label class="cmp" style="font-size:.95rem"><input type="checkbox" name="direto" value="1" ${q.direto === '1' ? 'checked' : ''}> Somente voos diretos</label></div>
      <div class="field"><label for="fo">Ordenar por</label><select id="fo" name="ordem">${opt([['preco', 'Menor preço'], ['duracao', 'Menor duração'], ['data', 'Data de saída']], q.ordem || 'preco')}</select></div>`;
    url = '/api/passagens'; render = (l) => l.map(cardPassagem).join('');
  }

  const params = new URLSearchParams(); Object.entries(q).forEach(([k, v]) => { if (k !== 'tab' && v) params.set(k, v); });
  const lista = await api(`${url}?${params}`);
  const nomes = { destinos: 'destino', hospedagens: 'hospedagem', passagens: 'passagem' };

  app.innerHTML = `<div class="wrap section">
    <h1 style="font-size:clamp(1.9rem,4vw,2.8rem)">Encontre sua viagem</h1>${tabsHtml}
    <div class="layout">
      <aside class="filters" aria-label="Filtros"><h3>Filtros</h3>
        <form id="filtros">${filtros}<button class="btn btn--teal" style="width:100%" type="submit">Aplicar filtros</button><a class="btn btn--ghost btn--sm" style="width:100%;margin-top:.5rem" href="#/buscar?tab=${tab}">Limpar</a></form>
      </aside>
      <section aria-label="Resultados">
        <div class="results__bar"><strong>${lista.length} ${nomes[tab]}${lista.length === 1 ? '' : tab === 'passagens' ? 's' : 's'} encontrad${tab === 'destinos' ? 'o' : 'a'}${lista.length === 1 ? '' : 's'}</strong>${tab !== 'destinos' ? '<span class="small muted">Marque “Comparar” para ver lado a lado.</span>' : ''}</div>
        ${lista.length ? render(lista) : vazio('Nenhum resultado com esses filtros. Tente ampliar a busca.')}
      </section>
    </div></div>`;
  $('#filtros').addEventListener('submit', (e) => {
    e.preventDefault();
    const p = new URLSearchParams({ tab });
    new FormData(e.target).forEach((v, k) => { if (v) p.set(k, v); });
    location.hash = `#/buscar?${p}`;
  });
}

/* ---------- Avaliações (compartilhado) ---------- */
async function blocoAvaliacoes(tipo, id) {
  const lista = await api(`/api/avaliacoes?tipo=${tipo}&ref_id=${id}`);
  const minha = user && lista.find((a) => a.usuario_id === user.id);
  const form = user
    ? `<form id="formAval" class="panel" style="background:var(--sand)"><h3 style="font-size:1.05rem">${minha ? 'Atualizar sua avaliação' : 'Deixe sua avaliação'}</h3>
        <fieldset class="starpick"><legend class="small muted" style="float:left;width:100%;margin-bottom:.3rem;padding:0">Sua nota</legend>
        ${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="nota" id="n${n}" value="${n}" ${minha && minha.nota === n ? 'checked' : ''}><label for="n${n}" title="${n} estrela${n > 1 ? 's' : ''}"><span class="sr" style="position:absolute;left:-999px">${n} estrelas</span>${ico('star', 34)}</label>`).join('')}</fieldset>
        <div class="field"><label for="comentario">Comentário (opcional)</label><textarea id="comentario" maxlength="600">${esc(minha ? minha.comentario : '')}</textarea></div>
        <div class="err-msg" id="avalErr" role="alert"></div>
        <button class="btn" type="submit">Publicar avaliação</button></form>`
    : '<p class="panel"><a href="#/login">Entre na sua conta</a> para avaliar.</p>';
  return `<h2 style="font-size:1.5rem">Avaliações</h2>
    ${lista.length ? lista.map((a) => `<div class="review"><div class="review__top"><span style="display:flex;align-items:center"><span class="avatar">${esc(a.autor[0])}</span><b>${esc(a.autor)}</b></span>${stars(a.nota)}</div><p style="margin:.5rem 0 0">${esc(a.comentario) || '<span class="muted">Sem comentário.</span>'}</p><span class="small muted">${fdata(a.criado_em.slice(0, 10))}</span> ${user && (user.id === a.usuario_id || user.perfil === 'admin') ? `<button class="btn btn--sm btn--danger" data-del-aval="${a.id}">Excluir</button>` : ''}</div>`).join('') : '<p class="muted">Ainda não há avaliações. Seja o primeiro!</p>'}
    ${form}`;
}
function ligarAvaliacoes(tipo, id) {
  const f = $('#formAval'); if (!f) return;
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nota = new FormData(f).get('nota');
    if (!nota) { $('#avalErr').textContent = 'Escolha uma nota de 1 a 5 estrelas.'; return; }
    try { await api('/api/avaliacoes', { method: 'POST', body: { tipo, ref_id: id, nota: Number(nota), comentario: $('#comentario').value } }); toast('Avaliação publicada!'); rotear(); }
    catch (er) { $('#avalErr').textContent = er.message; }
  });
}

/* ---------- Destino ---------- */
async function viewDestino(id) {
  const d = await api(`/api/destinos/${Number(id)}`);
  document.title = d.nome;
  const aval = await blocoAvaliacoes('destino', d.id);
  const fotos = (d.galeria || '').split(',').filter(Boolean);
  app.innerHTML = `
  ${cover(d, true)}
  <div class="wrap">
    <p class="crumbs"><a href="#/">Início</a> › <a href="#/buscar?tab=destinos">Destinos</a> › ${esc(d.nome)}</p>
    <div class="detail">
      <div>
        <span class="chip on" style="cursor:default">${esc(d.categoria)}</span>
        <h1 style="margin-top:.6rem">${esc(d.nome)} <small class="muted" style="font-size:.45em;font-family:var(--font-b)">${esc(d.pais)}</small></h1>
        ${rating(d.nota_media, d.total_avaliacoes)}
        <p style="margin-top:1rem;font-size:1.1rem">${esc(d.descricao)}</p>
        ${fotos.length ? `<h2 style="font-size:1.5rem;margin-top:2rem">Galeria de fotos</h2><div class="gallery">${fotos.map((f, i) => `<button type="button" class="gallery__item g${i % 5}" data-lightbox="${esc(f)}" data-alt="${esc(d.nome)} — foto ${i + 1}" aria-label="Ampliar foto ${i + 1} de ${esc(d.nome)}">${foto(f, `${d.nome} — foto ${i + 1}`)}</button>`).join('')}</div>` : ''}
        <h2 style="font-size:1.5rem;margin-top:2rem">Onde ficar</h2>
        ${d.hospedagens.length ? `<div class="grid">${d.hospedagens.map((h) => cardHospedagem({ ...h })).join('')}</div>` : '<p class="muted">Nenhuma hospedagem cadastrada ainda.</p>'}
        <h2 style="font-size:1.5rem;margin-top:2rem">Como chegar</h2>
        ${d.passagens.length ? d.passagens.map(cardPassagem).join('') : '<p class="muted">Nenhuma passagem cadastrada ainda.</p>'}
        <div style="margin-top:2rem">${aval}</div>
      </div>
      <aside>
        <div class="panel"><h3>Resumo da viagem</h3>
          <ul class="facts">
            <li><span class="muted">Melhor época</span><b style="text-align:right">${esc(d.melhor_epoca || '—')}</b></li>
            <li><span class="muted">Custo médio/dia</span><b>${brl(d.custo_medio_dia)}</b></li>
            <li><span class="muted">Hospedagem desde</span><b>${d.diaria_a_partir ? brl(d.diaria_a_partir) : '—'}</b></li>
            <li><span class="muted">Passagem desde</span><b>${d.passagem_a_partir ? brl(d.passagem_a_partir) : '—'}</b></li>
          </ul>
          <button class="btn" style="width:100%;margin-top:1rem" data-add="destino:${d.id}">+ Adicionar ao roteiro</button>
        </div>
      </aside>
    </div></div>`;
  ligarAvaliacoes('destino', d.id);
}

/* ---------- Hospedagem ---------- */
async function viewHospedagem(id) {
  const h = await api(`/api/hospedagens/${Number(id)}`);
  document.title = h.nome;
  const aval = await blocoAvaliacoes('hospedagem', h.id);
  app.innerHTML = `
  ${cover(h, true)}
  <div class="wrap">
    <p class="crumbs"><a href="#/">Início</a> › <a href="#/destino/${h.destino_id}">${esc(h.destino_nome)}</a> › ${esc(h.nome)}</p>
    <div class="detail"><div>
      <span class="chip on" style="cursor:default">${esc(h.tipo)}</span>
      <h1 style="margin-top:.6rem">${esc(h.nome)}</h1>
      <p>${stars(h.estrelas)} ${h.estrelas} estrelas · ${esc(h.destino_nome)}, ${esc(h.destino_pais)}</p>
      ${rating(h.nota_media, h.total_avaliacoes)}
      <p style="margin-top:1rem;font-size:1.1rem">${esc(h.descricao)}</p>
      <h3>Comodidades</h3><div class="amen">${(h.comodidades || '').split(',').filter(Boolean).map((c) => `<span>${ico('check', 13)} ${esc(c)}</span>`).join('')}</div>
      <div style="margin-top:2rem">${aval}</div>
    </div>
    <aside><div class="panel"><div class="price" style="font-size:2rem">${brl(h.preco_diaria)}<small> /noite</small></div>
      <button class="btn" style="width:100%;margin:1rem 0 .6rem" data-add="hospedagem:${h.id}">+ Adicionar ao roteiro</button>
      ${cmpBox('hospedagem', h.id)}
    </div></aside></div></div>`;
  ligarAvaliacoes('hospedagem', h.id);
}

/* ---------- Comparar ---------- */
async function viewComparar() {
  const c = cmp.get();
  document.title = 'Comparar';
  if (!c.ids.length) { app.innerHTML = `<div class="wrap section"><h1>Comparar opções</h1>${vazio('Você ainda não escolheu nada. Marque “Comparar” em hospedagens ou passagens. <br><br><a class="btn btn--teal" href="#/buscar?tab=hospedagens">Buscar hospedagens</a>')}</div>`; return; }
  let itens;
  if (c.tipo === 'hospedagem') { itens = (await Promise.all(c.ids.map((i) => api(`/api/hospedagens/${i}`).catch(() => null)))).filter(Boolean); }
  else { const todas = await api('/api/passagens'); itens = c.ids.map((i) => todas.find((p) => p.id === i)).filter(Boolean); }
  const melhor = (campo, tipo) => { const vals = itens.map((i) => i[campo]).filter((v) => v != null); return vals.length ? (tipo === 'min' ? Math.min(...vals) : Math.max(...vals)) : null; };
  const cel = (it, campo, fmt, tipo) => { const b = melhor(campo, tipo); return `<td class="${itens.length > 1 && it[campo] === b && b !== null ? 'best' : ''}">${fmt(it[campo], it)}</td>`; };
  const linhas = c.tipo === 'hospedagem' ? [
    ['Destino', (i) => `<td>${esc(i.destino_nome)}</td>`],
    ['Tipo', (i) => `<td>${esc(i.tipo)}</td>`],
    ['Preço da diária', (i) => cel(i, 'preco_diaria', brl, 'min')],
    ['Estrelas', (i) => cel(i, 'estrelas', (v) => stars(v), 'max')],
    ['Nota dos viajantes', (i) => cel(i, 'nota_media', (v, x) => (v ? `${v.toFixed(1)} ${ico('star', 14)} (${x.total_avaliacoes})` : '—'), 'max')],
    ['Comodidades', (i) => `<td>${esc((i.comodidades || '').split(',').join(' · '))}</td>`],
  ] : [
    ['Companhia', (i) => `<td>${esc(i.companhia)}</td>`],
    ['Rota', (i) => `<td>${esc(i.origem)} → ${esc(i.destino_nome)}</td>`],
    ['Saída', (i) => `<td>${fhora(i.data_saida)}</td>`],
    ['Preço', (i) => cel(i, 'preco', brl, 'min')],
    ['Duração', (i) => cel(i, 'duracao_min', dur, 'min')],
    ['Escalas', (i) => cel(i, 'escalas', (v) => (v === 0 ? 'Direto' : v), 'min')],
  ];
  const titulo = (i) => (c.tipo === 'hospedagem' ? `<a href="#/hospedagem/${i.id}">${esc(i.nome)}</a>` : `${esc(i.companhia)} · ${esc(i.origem)}`);
  app.innerHTML = `<div class="wrap section">
    <div class="section__head"><div><h1 style="margin:0">Comparar ${c.tipo === 'hospedagem' ? 'hospedagens' : 'passagens'}</h1><p class="muted" style="margin:0">Os melhores valores de cada linha aparecem em <span class="best" style="padding:0 .4rem;border-radius:6px">verde</span>.</p></div>
      <div style="display:flex;gap:.5rem;flex-wrap:wrap"><a class="btn btn--ghost" href="#/buscar?tab=${c.tipo}s">+ Adicionar mais</a><button class="btn btn--danger" data-act="cmp-limpar">Limpar tudo</button></div></div>
    <div class="tablewrap"><table class="cmp-table"><thead><tr><th scope="col"></th>${itens.map((i) => `<th scope="col" style="text-transform:none;font-size:.95rem;color:var(--ink)">${titulo(i)}<br><button class="btn btn--sm btn--ghost" style="margin-top:.4rem" data-cmp-rm="${i.id}">Remover</button></th>`).join('')}</tr></thead>
    <tbody>${linhas.map(([l, f]) => `<tr><th scope="row">${l}</th>${itens.map(f).join('')}</tr>`).join('')}
    <tr><th scope="row">Roteiro</th>${itens.map((i) => `<td><button class="btn btn--sm" data-add="${c.tipo}:${i.id}">+ Roteiro</button></td>`).join('')}</tr></tbody></table></div></div>`;
}

/* ---------- Adicionar ao roteiro ---------- */
async function adicionarAoRoteiro(tipo, id) {
  if (!user) { toast('Entre na sua conta para montar roteiros.', true); location.hash = '#/login'; return; }
  const roteiros = await api('/api/roteiros');
  abrirModal(`<h2 id="modalTitle" style="font-size:1.5rem">Adicionar ao roteiro</h2>
    <form id="formAdd">
      <div class="field"><label for="ar">Roteiro</label><select id="ar" name="roteiro">${roteiros.map((r) => `<option value="${r.id}">${esc(r.titulo)}</option>`).join('')}<option value="novo">+ Criar novo roteiro…</option></select></div>
      <div class="field" id="novoT" ${roteiros.length ? 'hidden' : ''}><label for="at">Título do novo roteiro</label><input id="at" name="titulo" maxlength="100" placeholder="Ex.: Férias de julho"></div>
      <div class="row">
        <div class="field"><label for="ad">Dia da viagem</label><input id="ad" name="dia" type="number" min="1" max="365" value="1"></div>
        ${tipo === 'hospedagem' ? '<div class="field"><label for="an">Número de diárias</label><input id="an" name="diarias" type="number" min="1" max="60" value="3"></div>' : ''}
      </div>
      <div class="err-msg" id="addErr" role="alert"></div>
      <button class="btn" type="submit">Adicionar</button></form>`);
  const sel = $('#ar'); if (!roteiros.length) sel.value = 'novo';
  sel.addEventListener('change', () => { $('#novoT').hidden = sel.value !== 'novo'; });
  $('#formAdd').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      let rid = f.roteiro;
      if (rid === 'novo') {
        if (!f.titulo.trim()) { $('#addErr').textContent = 'Dê um título ao novo roteiro.'; return; }
        rid = (await api('/api/roteiros', { method: 'POST', body: { titulo: f.titulo } })).id;
      }
      await api(`/api/roteiros/${rid}/itens`, { method: 'POST', body: { tipo, ref_id: Number(id), dia: f.dia, diarias: f.diarias } });
      fecharModal(); toast('Adicionado ao roteiro!');
    } catch (er) { $('#addErr').textContent = er.message; }
  });
}

/* ---------- Roteiros ---------- */
async function viewRoteiros() {
  document.title = 'Meus roteiros';
  if (!user) { location.hash = '#/login'; return; }
  const lista = await api('/api/roteiros');
  app.innerHTML = `<div class="wrap section"><div class="section__head"><div><h1 style="margin:0">Meus roteiros</h1><p class="muted" style="margin:0">Organize sua viagem dia a dia e acompanhe o custo.</p></div></div>
    <div class="layout" style="grid-template-columns:1fr 340px">
      <div>${lista.length ? lista.map((r) => `<article class="item" style="padding:1.1rem"><span class="item__ico">${ico('map', 26)}</span><div class="item__txt"><strong style="font-size:1.1rem"><a href="#/roteiro/${r.id}">${esc(r.titulo)}</a></strong><span class="small muted">${r.data_inicio ? `${fdata(r.data_inicio)} a ${fdata(r.data_fim)} · ` : ''}${r.itens} ite${r.itens === 1 ? 'm' : 'ns'}</span></div><b>${brl(r.total)}</b><a class="btn btn--sm btn--teal" href="#/roteiro/${r.id}">Abrir</a></article>`).join('') : vazio('Você ainda não criou nenhum roteiro. Crie o primeiro ao lado!')}</div>
      <aside class="panel"><h3>Novo roteiro</h3><form id="novoRot">
        <div class="field"><label for="rt">Título</label><input id="rt" name="titulo" required maxlength="100" placeholder="Ex.: Lua de mel em Paris"></div>
        <div class="field"><label for="ri">Início</label><input id="ri" type="date" name="data_inicio"></div>
        <div class="field"><label for="rf">Fim</label><input id="rf" type="date" name="data_fim"></div>
        <div class="err-msg" id="rotErr" role="alert"></div><button class="btn" style="width:100%" type="submit">Criar roteiro</button></form></aside></div></div>`;
  $('#novoRot').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { const r = await api('/api/roteiros', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); location.hash = `#/roteiro/${r.id}`; }
    catch (er) { $('#rotErr').textContent = er.message; }
  });
}

async function viewRoteiro(id) {
  if (!user) { location.hash = '#/login'; return; }
  const r = await api(`/api/roteiros/${Number(id)}`);
  document.title = r.titulo;
  const dias = {}; r.itens.forEach((i) => (dias[i.dia] ||= []).push(i));
  const porTipo = r.itens.reduce((a, i) => ((a[i.tipo] = (a[i.tipo] || 0) + i.valor), a), {});
  app.innerHTML = `<div class="wrap section">
    <p class="crumbs" style="margin-top:0"><a href="#/roteiros">${ico('arrow-left', 16)} Meus roteiros</a></p>
    <div class="section__head"><div><h1 style="margin:0">${esc(r.titulo)}</h1><p class="muted" style="margin:0">${r.data_inicio ? `${fdata(r.data_inicio)} a ${fdata(r.data_fim)}` : 'Sem datas definidas'}</p></div>
    <button class="btn btn--danger" data-del-rot="${r.id}">Excluir roteiro</button></div>
    <div class="layout" style="grid-template-columns:1fr 340px">
      <div>${r.itens.length ? Object.keys(dias).sort((a, b) => a - b).map((d) => `<div class="day"><h3><span>Dia ${d}</span></h3>${dias[d].map((i) => `<div class="item"><span class="item__ico">${ico(ICONES[i.tipo], 24)}</span><div class="item__txt"><strong>${esc(i.titulo)}</strong><span class="small muted">${esc(i.detalhe || '')}</span></div><b>${i.valor ? brl(i.valor) : 'Grátis'}</b><button class="btn btn--sm btn--danger" aria-label="Remover ${esc(i.titulo)}" data-del-item="${r.id}:${i.id}">${ico('x', 16)}</button></div>`).join('')}</div>`).join('') : vazio('Roteiro vazio. Adicione destinos, hospedagens e passagens pelo botão “+ Roteiro”, ou crie uma atividade ao lado.')}</div>
      <aside>
        <div class="panel"><span class="muted small">Custo total estimado</span><div class="total">${brl(r.total)}</div>
          <ul class="facts small">${Object.entries(porTipo).map(([t, v]) => `<li><span>${ico(ICONES[t], 16)} ${t[0].toUpperCase() + t.slice(1)}</span><b>${brl(v)}</b></li>`).join('') || '<li class="muted">Nada adicionado ainda.</li>'}</ul></div>
        <div class="panel"><h3>Adicionar atividade</h3><form id="formAtv">
          <div class="field"><label for="vt">O que você vai fazer?</label><input id="vt" name="titulo" required maxlength="120" placeholder="Ex.: Passeio de barco"></div>
          <div class="row"><div class="field"><label for="vd">Dia</label><input id="vd" name="dia" type="number" min="1" value="1"></div><div class="field"><label for="vv">Custo (R$)</label><input id="vv" name="valor" type="number" min="0" step="0.01" value="0"></div></div>
          <div class="err-msg" id="atvErr" role="alert"></div><button class="btn btn--teal" style="width:100%" type="submit">Adicionar</button></form></div>
        <a class="btn btn--ghost" style="width:100%;margin-top:1rem" href="#/buscar?tab=hospedagens">Buscar mais opções</a>
      </aside></div></div>`;
  $('#formAtv').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api(`/api/roteiros/${r.id}/itens`, { method: 'POST', body: { tipo: 'atividade', ...Object.fromEntries(new FormData(e.target)) } }); toast('Atividade adicionada!'); rotear(); }
    catch (er) { $('#atvErr').textContent = er.message; }
  });
}

/* ---------- Login e cadastro ---------- */
async function viewAuth(modo) {
  const cad = modo === 'cadastro';
  document.title = cad ? 'Criar conta' : 'Entrar';
  const G = (await manifest()).grupos || {};
  const lado = (G.hero || [])[cad ? 2 : 1] || (G.extras || [])[1];
  app.innerHTML = `<div class="wrap authwrap${lado ? ' authwrap--img' : ''}">${lado ? `<div class="authimg">${foto(lado, 'Paisagem de viagem')}<p>Viaje com mais clareza.<br><small>Destinos, hospedagens e passagens em um só lugar.</small></p></div>` : ''}<div class="authbox">
    <h1 style="font-size:2rem">${cad ? 'Crie sua conta' : 'Bem-vindo de volta'}</h1>
    <p class="muted">${cad ? 'Salve roteiros e avalie destinos.' : 'Entre para acessar seus roteiros.'}</p>
    <form id="formAuth" novalidate>
      ${cad ? '<div class="field"><label for="un">Nome</label><input id="un" name="nome" autocomplete="name" required></div>' : ''}
      <div class="field"><label for="ue">E-mail</label><input id="ue" name="email" type="email" autocomplete="email" required></div>
      <div class="field"><label for="us">Senha ${cad ? '(mínimo 6 caracteres)' : ''}</label><input id="us" name="senha" type="password" autocomplete="${cad ? 'new-password' : 'current-password'}" required minlength="6"></div>
      <div class="err-msg" id="authErr" role="alert"></div>
      <button class="btn" style="width:100%" type="submit">${cad ? 'Criar conta' : 'Entrar'}</button>
    </form>
    <p class="center small" style="margin:1rem 0 0">${cad ? 'Já tem conta? <a href="#/login">Entrar</a>' : 'Novo por aqui? <a href="#/cadastro">Criar conta</a>'}</p>
    ${cad ? '' : '<div class="hint"><b>Contas de demonstração</b><br>Usuário: ana@email.com / 123456<br>Administrador: admin@suviar.com / admin123</div>'}
  </div></div>`;
  $('#formAuth').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter || $('button[type="submit"]', e.target); btn.disabled = true;
    try {
      const dados = await api(`/api/auth/${cad ? 'cadastro' : 'login'}`, { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      entrar(dados); toast(`Olá, ${dados.usuario.nome.split(' ')[0]}!`);
      location.hash = dados.usuario.perfil === 'admin' && !cad ? '#/admin' : '#/roteiros';
    } catch (er) { $('#authErr').textContent = er.message; btn.disabled = false; }
  });
}

/* ---------- Painel administrativo ---------- */
const ADMIN = {
  destinos: {
    titulo: 'Destinos', lista: '/api/destinos',
    cols: [['nome', 'Nome'], ['pais', 'País'], ['categoria', 'Categoria'], ['custo_medio_dia', 'Custo/dia', brl]],
    campos: [['nome', 'Nome'], ['pais', 'País'], ['categoria', 'Categoria', 'text', 'Ex.: Praia, Cidade, Montanha'], ['descricao', 'Descrição', 'textarea'], ['melhor_epoca', 'Melhor época'], ['custo_medio_dia', 'Custo médio por dia (R$)', 'number'], ['icone', 'Ícone', 'icone'], ['imagem', 'Imagem de capa (caminho ou URL)'], ['galeria', 'Galeria (caminhos separados por vírgula)', 'textarea'], ['cor1', 'Cor 1', 'color'], ['cor2', 'Cor 2', 'color']],
  },
  hospedagens: {
    titulo: 'Hospedagens', lista: '/api/hospedagens',
    cols: [['nome', 'Nome'], ['destino_nome', 'Destino'], ['tipo', 'Tipo'], ['estrelas', 'Estrelas'], ['preco_diaria', 'Diária', brl]],
    campos: [['destino_id', 'Destino', 'destino'], ['nome', 'Nome'], ['tipo', 'Tipo', 'text', 'Hotel, Pousada, Hostel…'], ['estrelas', 'Estrelas (1 a 5)', 'number'], ['preco_diaria', 'Preço da diária (R$)', 'number'], ['descricao', 'Descrição', 'textarea'], ['comodidades', 'Comodidades (separadas por vírgula)'], ['imagem', 'Imagem (caminho ou URL)']],
  },
  passagens: {
    titulo: 'Passagens', lista: '/api/passagens',
    cols: [['origem', 'Origem'], ['destino_nome', 'Destino'], ['companhia', 'Companhia'], ['data_saida', 'Saída', (v) => fhora(v)], ['preco', 'Preço', brl]],
    campos: [['origem', 'Origem'], ['destino_id', 'Destino', 'destino'], ['companhia', 'Companhia'], ['data_saida', 'Data e hora de saída', 'datetime-local'], ['duracao_min', 'Duração (minutos)', 'number'], ['escalas', 'Escalas', 'number'], ['preco', 'Preço (R$)', 'number']],
  },
};

async function viewAdmin(_x, q) {
  document.title = 'Painel admin';
  if (!user) { location.hash = '#/login'; return; }
  if (user.perfil !== 'admin') { app.innerHTML = `<div class="wrap section">${vazio('Acesso restrito a administradores.')}</div>`; return; }
  const aba = ['destinos', 'hospedagens', 'passagens', 'usuarios'].includes(q.aba) ? q.aba : 'destinos';
  const stats = await api('/api/admin/stats');
  const rotulos = { usuarios: 'Usuários', destinos: 'Destinos', hospedagens: 'Hospedagens', passagens: 'Passagens', roteiros: 'Roteiros', avaliacoes: 'Avaliações' };
  let corpo;
  if (aba === 'usuarios') {
    const us = await api('/api/admin/usuarios');
    corpo = `<div class="tablewrap"><table><thead><tr><th>ID</th><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Criado em</th><th></th></tr></thead><tbody>${us.map((u) => `<tr><td>${u.id}</td><td>${esc(u.nome)}</td><td>${esc(u.email)}</td><td>${u.perfil === 'admin' ? '<span class="tag">admin</span>' : 'usuário'}</td><td>${fdata(u.criado_em.slice(0, 10))}</td><td>${u.id === user.id ? '' : `<button class="btn btn--sm btn--danger" data-adm-del="usuarios:${u.id}">Excluir</button>`}</td></tr>`).join('')}</tbody></table></div>`;
  } else {
    const cfg = ADMIN[aba], linhas = await api(cfg.lista);
    corpo = `<div class="section__head" style="margin-bottom:1rem"><h2 style="font-size:1.4rem;margin:0">${cfg.titulo} (${linhas.length})</h2><button class="btn" data-adm-new="${aba}">+ Novo</button></div>
      <div class="tablewrap"><table><thead><tr>${cfg.cols.map((c) => `<th>${c[1]}</th>`).join('')}<th></th></tr></thead><tbody>${linhas.map((l) => `<tr>${cfg.cols.map(([k, , f]) => `<td>${f ? f(l[k]) : esc(l[k])}</td>`).join('')}<td class="actions"><button class="btn btn--sm btn--ghost" data-adm-edit="${aba}:${l.id}">Editar</button><button class="btn btn--sm btn--danger" data-adm-del="${aba}:${l.id}">Excluir</button></td></tr>`).join('')}</tbody></table></div>`;
    window.__admDados = { aba, linhas };
  }
  app.innerHTML = `<div class="wrap section"><h1>Painel administrativo</h1>
    <div class="stats">${Object.entries(stats).map(([k, v]) => `<div class="stat"><b>${v}</b><span class="muted small">${rotulos[k]}</span></div>`).join('')}</div>
    <div class="tabs" role="tablist">${['destinos', 'hospedagens', 'passagens', 'usuarios'].map((a) => `<a class="tab" role="tab" aria-selected="${a === aba}" href="#/admin?aba=${a}" style="text-decoration:none;text-transform:capitalize">${a === 'usuarios' ? 'Usuários' : a}</a>`).join('')}</div>
    ${corpo}</div>`;
}

async function formAdmin(aba, id) {
  const cfg = ADMIN[aba];
  const reg = id ? window.__admDados.linhas.find((l) => l.id === Number(id)) : {};
  const destinos = cfg.campos.some((c) => c[2] === 'destino') ? await api('/api/destinos') : [];
  const campo = ([k, rot, tipo = 'text', dica]) => {
    const v = reg[k] ?? (k === 'cor1' ? '#0e7c86' : k === 'cor2' ? '#f4a259' : k === 'estrelas' ? 3 : k === 'escalas' ? 0 : k === 'icone' ? 'globe' : '');
    let inp;
    if (tipo === 'textarea') inp = `<textarea id="f_${k}" name="${k}">${esc(v)}</textarea>`;
    else if (tipo === 'destino') inp = `<select id="f_${k}" name="${k}" required>${destinos.map((d) => `<option value="${d.id}" ${d.id === v ? 'selected' : ''}>${esc(d.nome)}</option>`).join('')}</select>`;
    else if (tipo === 'icone') inp = `<select id="f_${k}" name="${k}">${ICON_NAMES.map((n) => `<option value="${n}" ${n === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    else inp = `<input id="f_${k}" name="${k}" type="${tipo}" value="${esc(v)}" ${tipo === 'number' ? 'step="any" min="0"' : ''} ${tipo === 'color' ? 'style="padding:.2rem;height:46px"' : ''} placeholder="${esc(dica || '')}">`;
    return `<div class="field"><label for="f_${k}">${rot}</label>${inp}</div>`;
  };
  abrirModal(`<h2 id="modalTitle" style="font-size:1.5rem">${id ? 'Editar' : 'Novo'} — ${cfg.titulo}</h2><form id="formAdm">${cfg.campos.map(campo).join('')}<div class="err-msg" id="admErr" role="alert"></div><button class="btn" type="submit">Salvar</button></form>`);
  $('#formAdm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api(`/api/admin/${aba}${id ? '/' + id : ''}`, { method: id ? 'PUT' : 'POST', body: Object.fromEntries(new FormData(e.target)) });
      fecharModal(); toast('Salvo com sucesso!'); rotear();
    } catch (er) { $('#admErr').textContent = er.message; }
  });
}

/* ---------- Eventos globais (delegação) ---------- */
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act],[data-add],[data-del-aval],[data-del-rot],[data-del-item],[data-adm-new],[data-adm-edit],[data-adm-del],[data-cmp-rm],[data-lightbox]');
  if (!el) return;
  try {
    const d = el.dataset;
    if (d.lightbox) abrirModal(`<img class="lightbox" src="${esc(d.lightbox)}" alt="${esc(d.alt || '')}"><p class="small muted" id="modalTitle" style="margin:.6rem 0 0">${esc(d.alt || '')}</p>`);
    else if (d.act === 'sair') sair();
    else if (d.act === 'cmp-limpar') { cmp.clear(); if (location.hash.startsWith('#/comparar')) rotear(); }
    else if (d.add) { const [t, i] = d.add.split(':'); await adicionarAoRoteiro(t, Number(i)); }
    else if (d.cmpRm) { const c = cmp.get(); cmp.toggle(c.tipo, Number(d.cmpRm)); rotear(); }
    else if (d.delAval) { if (await confirmar('Excluir esta avaliação?')) { await api(`/api/avaliacoes/${d.delAval}`, { method: 'DELETE' }); toast('Avaliação excluída.'); rotear(); } }
    else if (d.delRot) { if (await confirmar('Excluir este roteiro e todos os seus itens?')) { await api(`/api/roteiros/${d.delRot}`, { method: 'DELETE' }); toast('Roteiro excluído.'); location.hash = '#/roteiros'; } }
    else if (d.delItem) { const [r, i] = d.delItem.split(':'); await api(`/api/roteiros/${r}/itens/${i}`, { method: 'DELETE' }); rotear(); }
    else if (d.admNew) await formAdmin(d.admNew);
    else if (d.admEdit) { const [a, i] = d.admEdit.split(':'); await formAdmin(a, i); }
    else if (d.admDel) {
      const [a, i] = d.admDel.split(':');
      if (await confirmar('Excluir este registro? Itens relacionados também serão removidos e isso não pode ser desfeito.')) { await api(`/api/admin/${a}/${i}`, { method: 'DELETE' }); toast('Registro excluído.'); rotear(); }
    }
  } catch (er) { toast(er.message, true); }
});

document.addEventListener('change', (e) => {
  const c = e.target.closest('[data-cmp]'); if (!c) return;
  const [tipo, id] = c.dataset.cmp.split(':');
  if (!cmp.toggle(tipo, Number(id))) c.checked = false;
  // Sincroniza outras caixas do mesmo item e desmarca se o tipo mudou
  $$('[data-cmp]').forEach((x) => { const [t, i] = x.dataset.cmp.split(':'); x.checked = cmp.has(t, Number(i)); });
});

$('#burger').addEventListener('click', () => {
  const n = $('#nav'); const aberto = n.classList.toggle('open');
  $('#burger').setAttribute('aria-expanded', aberto);
});

/* ---------- Início ---------- */
(async function iniciar() {
  await carregarUsuario();
  renderNavUser();
  cmp.paint();
  rotear();
})();
