// Camada de aplicação: API REST (Express) + servidor do front-end estático
import express from 'express';
import { createHmac, scryptSync, timingSafeEqual, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { db, hashSenha } from './db.js';

const app = express();
const PORT = process.env.PORT || 3000;
const SEGREDO = process.env.JWT_SECRET || 'suviar-segredo-de-desenvolvimento-troque-em-producao';
const dir = path.dirname(fileURLToPath(import.meta.url));

app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(dir, 'public')));

// ---------- Utilitários ----------
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function criarToken(u) {
  const corpo = b64({ id: u.id, perfil: u.perfil, exp: Date.now() + 7 * 24 * 3600 * 1000 });
  return `${corpo}.${createHmac('sha256', SEGREDO).update(corpo).digest('base64url')}`;
}
function lerToken(token) {
  if (!token) return null;
  const [corpo, ass] = token.split('.');
  if (!corpo || !ass) return null;
  const esperado = createHmac('sha256', SEGREDO).update(corpo).digest('base64url');
  const a = Buffer.from(ass), b = Buffer.from(esperado);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString());
  return dados.exp > Date.now() ? dados : null;
}
function conferirSenha(senha, guardada) {
  const [salt, hash] = guardada.split(':');
  const calc = scryptSync(senha, salt, 64);
  const orig = Buffer.from(hash, 'hex');
  return calc.length === orig.length && timingSafeEqual(calc, orig);
}
const usuarioPublico = (u) => ({ id: u.id, nome: u.nome, email: u.email, perfil: u.perfil });

function auth(req, res, next) {
  const t = (req.headers.authorization || '').replace('Bearer ', '');
  const dados = lerToken(t);
  if (!dados) return res.status(401).json({ erro: 'Faça login para continuar.' });
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(dados.id);
  if (!u) return res.status(401).json({ erro: 'Sessão inválida.' });
  req.user = u;
  next();
}
const admin = (req, res, next) => (req.user.perfil === 'admin' ? next() : res.status(403).json({ erro: 'Acesso restrito a administradores.' }));
const wrap = (fn) => (req, res) => { try { fn(req, res); } catch (e) { console.error(e); res.status(500).json({ erro: 'Erro interno do servidor.' }); } };
const txt = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v) => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v));

// Limite simples de tentativas de login (por IP)
const tentativas = new Map();
function limitarLogin(req, res, next) {
  const ip = req.ip, agora = Date.now();
  const lista = (tentativas.get(ip) || []).filter((t) => agora - t < 15 * 60 * 1000);
  if (lista.length >= 10) return res.status(429).json({ erro: 'Muitas tentativas. Aguarde alguns minutos.' });
  lista.push(agora); tentativas.set(ip, lista);
  next();
}

// ---------- Autenticação ----------
app.post('/api/auth/cadastro', limitarLogin, wrap((req, res) => {
  const nome = txt(req.body.nome, 80), email = txt(req.body.email, 120).toLowerCase(), senha = String(req.body.senha || '');
  if (nome.length < 2) return res.status(400).json({ erro: 'Informe seu nome.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ erro: 'E-mail inválido.' });
  if (senha.length < 6) return res.status(400).json({ erro: 'A senha deve ter pelo menos 6 caracteres.' });
  if (db.prepare('SELECT 1 FROM usuarios WHERE email = ?').get(email)) return res.status(409).json({ erro: 'Este e-mail já está cadastrado.' });
  const id = db.prepare('INSERT INTO usuarios (nome,email,senha) VALUES (?,?,?)').run(nome, email, hashSenha(senha)).lastInsertRowid;
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
  res.status(201).json({ token: criarToken(u), usuario: usuarioPublico(u) });
}));

app.post('/api/auth/login', limitarLogin, wrap((req, res) => {
  const email = txt(req.body.email, 120).toLowerCase(), senha = String(req.body.senha || '');
  const u = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
  if (!u || !conferirSenha(senha, u.senha)) return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
  res.json({ token: criarToken(u), usuario: usuarioPublico(u) });
}));

app.get('/api/auth/me', auth, (req, res) => res.json({ usuario: usuarioPublico(req.user) }));

// ---------- Destinos ----------
const SQL_DESTINO = `
  SELECT d.*,
    (SELECT ROUND(AVG(nota),1) FROM avaliacoes WHERE tipo='destino' AND ref_id=d.id) AS nota_media,
    (SELECT COUNT(*) FROM avaliacoes WHERE tipo='destino' AND ref_id=d.id) AS total_avaliacoes,
    (SELECT MIN(preco_diaria) FROM hospedagens WHERE destino_id=d.id) AS diaria_a_partir,
    (SELECT MIN(preco) FROM passagens WHERE destino_id=d.id) AS passagem_a_partir
  FROM destinos d`;

app.get('/api/destinos', wrap((req, res) => {
  const q = `%${txt(req.query.q, 60)}%`, cat = txt(req.query.categoria, 40);
  const linhas = db.prepare(`${SQL_DESTINO} WHERE (d.nome LIKE ? OR d.pais LIKE ? OR d.descricao LIKE ?) AND (? = '' OR d.categoria = ?) ORDER BY d.nome`).all(q, q, q, cat, cat);
  res.json(linhas);
}));

app.get('/api/destinos/:id', wrap((req, res) => {
  const d = db.prepare(`${SQL_DESTINO} WHERE d.id = ?`).get(req.params.id);
  if (!d) return res.status(404).json({ erro: 'Destino não encontrado.' });
  d.hospedagens = db.prepare(HOSP_SQL + ' WHERE h.destino_id = ? ORDER BY h.preco_diaria').all(d.id);
  d.passagens = db.prepare(PASS_SQL + ' WHERE p.destino_id = ? ORDER BY p.preco').all(d.id);
  res.json(d);
}));

app.get('/api/categorias', wrap((_req, res) => res.json(db.prepare('SELECT DISTINCT categoria FROM destinos ORDER BY categoria').all().map((r) => r.categoria))));

app.get('/api/resumo', wrap((_req, res) => {
  const n = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
  res.json({ destinos: n('destinos'), hospedagens: n('hospedagens'), passagens: n('passagens'), avaliacoes: n('avaliacoes') });
}));

app.get('/api/depoimentos', wrap((_req, res) => {
  res.json(db.prepare(`SELECT a.nota, a.comentario, u.nome AS autor, d.nome AS destino_nome FROM avaliacoes a JOIN usuarios u ON u.id=a.usuario_id JOIN destinos d ON d.id=a.ref_id WHERE a.tipo='destino' AND a.nota >= 4 AND length(a.comentario) > 10 ORDER BY a.id DESC LIMIT 3`).all());
}));

// ---------- Hospedagens ----------
const HOSP_SQL = `
  SELECT h.*, d.nome AS destino_nome, d.pais AS destino_pais, d.cor1, d.cor2, d.icone,
    (SELECT ROUND(AVG(nota),1) FROM avaliacoes WHERE tipo='hospedagem' AND ref_id=h.id) AS nota_media,
    (SELECT COUNT(*) FROM avaliacoes WHERE tipo='hospedagem' AND ref_id=h.id) AS total_avaliacoes
  FROM hospedagens h JOIN destinos d ON d.id = h.destino_id`;

app.get('/api/hospedagens', wrap((req, res) => {
  const where = [], p = [];
  if (req.query.destino) { where.push('h.destino_id = ?'); p.push(Number(req.query.destino)); }
  if (req.query.tipo) { where.push('h.tipo = ?'); p.push(txt(req.query.tipo, 30)); }
  if (num(req.query.min) !== null) { where.push('h.preco_diaria >= ?'); p.push(num(req.query.min)); }
  if (num(req.query.max) !== null) { where.push('h.preco_diaria <= ?'); p.push(num(req.query.max)); }
  if (num(req.query.estrelas) !== null) { where.push('h.estrelas >= ?'); p.push(num(req.query.estrelas)); }
  const ordem = { preco: 'h.preco_diaria ASC', preco_desc: 'h.preco_diaria DESC', nota: 'nota_media DESC', estrelas: 'h.estrelas DESC' }[req.query.ordem] || 'h.nome ASC';
  res.json(db.prepare(`${HOSP_SQL} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${ordem}`).all(...p));
}));

app.get('/api/hospedagens/:id', wrap((req, res) => {
  const h = db.prepare(`${HOSP_SQL} WHERE h.id = ?`).get(req.params.id);
  return h ? res.json(h) : res.status(404).json({ erro: 'Hospedagem não encontrada.' });
}));

// ---------- Passagens ----------
const PASS_SQL = `SELECT p.*, d.nome AS destino_nome, d.pais AS destino_pais FROM passagens p JOIN destinos d ON d.id = p.destino_id`;

app.get('/api/passagens', wrap((req, res) => {
  const where = [], p = [];
  if (txt(req.query.origem, 60)) { where.push('p.origem LIKE ?'); p.push(`%${txt(req.query.origem, 60)}%`); }
  if (req.query.destino) { where.push('p.destino_id = ?'); p.push(Number(req.query.destino)); }
  if (txt(req.query.a_partir, 10)) { where.push('p.data_saida >= ?'); p.push(txt(req.query.a_partir, 10)); }
  if (num(req.query.max) !== null) { where.push('p.preco <= ?'); p.push(num(req.query.max)); }
  if (req.query.direto === '1') where.push('p.escalas = 0');
  const ordem = { preco: 'p.preco ASC', duracao: 'p.duracao_min ASC', data: 'p.data_saida ASC' }[req.query.ordem] || 'p.preco ASC';
  res.json(db.prepare(`${PASS_SQL} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${ordem}`).all(...p));
}));

app.get('/api/origens', wrap((_req, res) => res.json(db.prepare('SELECT DISTINCT origem FROM passagens ORDER BY origem').all().map((r) => r.origem))));

// ---------- Avaliações ----------
app.get('/api/avaliacoes', wrap((req, res) => {
  const tipo = req.query.tipo === 'hospedagem' ? 'hospedagem' : 'destino';
  res.json(db.prepare(`SELECT a.id, a.nota, a.comentario, a.criado_em, a.usuario_id, u.nome AS autor FROM avaliacoes a JOIN usuarios u ON u.id = a.usuario_id WHERE a.tipo = ? AND a.ref_id = ? ORDER BY a.id DESC`).all(tipo, Number(req.query.ref_id)));
}));

app.post('/api/avaliacoes', auth, wrap((req, res) => {
  const tipo = req.body.tipo === 'hospedagem' ? 'hospedagem' : 'destino';
  const ref = Number(req.body.ref_id), nota = Number(req.body.nota), comentario = txt(req.body.comentario, 600);
  if (!Number.isInteger(nota) || nota < 1 || nota > 5) return res.status(400).json({ erro: 'A nota deve ser de 1 a 5.' });
  const existe = db.prepare(`SELECT 1 FROM ${tipo === 'destino' ? 'destinos' : 'hospedagens'} WHERE id = ?`).get(ref);
  if (!existe) return res.status(404).json({ erro: 'Item não encontrado.' });
  const ja = db.prepare('SELECT id FROM avaliacoes WHERE usuario_id=? AND tipo=? AND ref_id=?').get(req.user.id, tipo, ref);
  if (ja) db.prepare('UPDATE avaliacoes SET nota=?, comentario=?, criado_em=datetime(\'now\') WHERE id=?').run(nota, comentario, ja.id);
  else db.prepare('INSERT INTO avaliacoes (usuario_id,tipo,ref_id,nota,comentario) VALUES (?,?,?,?,?)').run(req.user.id, tipo, ref, nota, comentario);
  res.status(201).json({ ok: true });
}));

app.delete('/api/avaliacoes/:id', auth, wrap((req, res) => {
  const a = db.prepare('SELECT * FROM avaliacoes WHERE id = ?').get(req.params.id);
  if (!a) return res.status(404).json({ erro: 'Avaliação não encontrada.' });
  if (a.usuario_id !== req.user.id && req.user.perfil !== 'admin') return res.status(403).json({ erro: 'Sem permissão.' });
  db.prepare('DELETE FROM avaliacoes WHERE id = ?').run(a.id);
  res.json({ ok: true });
}));

// ---------- Roteiros ----------
function meuRoteiro(req, res) {
  const r = db.prepare('SELECT * FROM roteiros WHERE id = ?').get(req.params.id);
  if (!r || r.usuario_id !== req.user.id) { res.status(404).json({ erro: 'Roteiro não encontrado.' }); return null; }
  return r;
}

app.get('/api/roteiros', auth, wrap((req, res) => {
  res.json(db.prepare(`SELECT r.*, (SELECT COUNT(*) FROM roteiro_itens WHERE roteiro_id=r.id) AS itens, (SELECT COALESCE(SUM(valor),0) FROM roteiro_itens WHERE roteiro_id=r.id) AS total FROM roteiros r WHERE usuario_id = ? ORDER BY r.id DESC`).all(req.user.id));
}));

app.post('/api/roteiros', auth, wrap((req, res) => {
  const titulo = txt(req.body.titulo, 100);
  if (!titulo) return res.status(400).json({ erro: 'Dê um título ao roteiro.' });
  const ini = txt(req.body.data_inicio, 10) || null, fim = txt(req.body.data_fim, 10) || null;
  if (ini && fim && fim < ini) return res.status(400).json({ erro: 'A data final deve ser depois da inicial.' });
  const id = db.prepare('INSERT INTO roteiros (usuario_id,titulo,data_inicio,data_fim) VALUES (?,?,?,?)').run(req.user.id, titulo, ini, fim).lastInsertRowid;
  res.status(201).json({ id });
}));

app.get('/api/roteiros/:id', auth, wrap((req, res) => {
  const r = meuRoteiro(req, res); if (!r) return;
  r.itens = db.prepare('SELECT * FROM roteiro_itens WHERE roteiro_id = ? ORDER BY dia, id').all(r.id);
  r.total = r.itens.reduce((s, i) => s + i.valor, 0);
  res.json(r);
}));

app.put('/api/roteiros/:id', auth, wrap((req, res) => {
  const r = meuRoteiro(req, res); if (!r) return;
  const titulo = txt(req.body.titulo, 100) || r.titulo;
  db.prepare('UPDATE roteiros SET titulo=?, data_inicio=?, data_fim=? WHERE id=?').run(titulo, txt(req.body.data_inicio, 10) || null, txt(req.body.data_fim, 10) || null, r.id);
  res.json({ ok: true });
}));

app.delete('/api/roteiros/:id', auth, wrap((req, res) => {
  const r = meuRoteiro(req, res); if (!r) return;
  db.prepare('DELETE FROM roteiros WHERE id = ?').run(r.id);
  res.json({ ok: true });
}));

app.post('/api/roteiros/:id/itens', auth, wrap((req, res) => {
  const r = meuRoteiro(req, res); if (!r) return;
  const tipo = ['destino', 'hospedagem', 'passagem', 'atividade'].includes(req.body.tipo) ? req.body.tipo : 'atividade';
  const ref = num(req.body.ref_id);
  let titulo = txt(req.body.titulo, 120), detalhe = txt(req.body.detalhe, 200), valor = num(req.body.valor) ?? 0;
  // Quando o item vem do catálogo, os dados são lidos do banco (o cliente não define preço)
  if (tipo === 'hospedagem' && ref) {
    const h = db.prepare('SELECT * FROM hospedagens WHERE id = ?').get(ref);
    if (!h) return res.status(404).json({ erro: 'Hospedagem não encontrada.' });
    const diarias = Math.max(1, Math.min(60, parseInt(req.body.diarias) || 1));
    titulo = h.nome; detalhe = `${diarias} diária${diarias > 1 ? 's' : ''}`; valor = h.preco_diaria * diarias;
  } else if (tipo === 'passagem' && ref) {
    const p = db.prepare(`${PASS_SQL} WHERE p.id = ?`).get(ref);
    if (!p) return res.status(404).json({ erro: 'Passagem não encontrada.' });
    titulo = `Voo ${p.origem} → ${p.destino_nome}`; detalhe = p.companhia; valor = p.preco;
  } else if (tipo === 'destino' && ref) {
    const d = db.prepare('SELECT * FROM destinos WHERE id = ?').get(ref);
    if (!d) return res.status(404).json({ erro: 'Destino não encontrado.' });
    titulo = d.nome; detalhe = d.pais; valor = 0;
  }
  if (!titulo) return res.status(400).json({ erro: 'Informe um título para o item.' });
  if (valor < 0) valor = 0;
  const dia = Math.max(1, Math.min(365, parseInt(req.body.dia) || 1));
  const id = db.prepare('INSERT INTO roteiro_itens (roteiro_id,tipo,ref_id,titulo,detalhe,dia,valor) VALUES (?,?,?,?,?,?,?)').run(r.id, tipo, ref, titulo, detalhe, dia, valor).lastInsertRowid;
  res.status(201).json({ id });
}));

app.delete('/api/roteiros/:id/itens/:itemId', auth, wrap((req, res) => {
  const r = meuRoteiro(req, res); if (!r) return;
  db.prepare('DELETE FROM roteiro_itens WHERE id = ? AND roteiro_id = ?').run(req.params.itemId, r.id);
  res.json({ ok: true });
}));

// ---------- Administração (CRUD) ----------
const ENTIDADES = {
  destinos: { campos: { nome: 's', pais: 's', categoria: 's', descricao: 's', melhor_epoca: 's', custo_medio_dia: 'n', cor1: 's', cor2: 's', icone: 's', imagem: 's', galeria: 's' }, obrig: ['nome', 'pais', 'categoria', 'descricao'] },
  hospedagens: { campos: { destino_id: 'n', nome: 's', tipo: 's', estrelas: 'n', preco_diaria: 'n', descricao: 's', comodidades: 's', imagem: 's' }, obrig: ['destino_id', 'nome', 'tipo', 'preco_diaria'] },
  passagens: { campos: { origem: 's', destino_id: 'n', companhia: 's', data_saida: 's', duracao_min: 'n', escalas: 'n', preco: 'n' }, obrig: ['origem', 'destino_id', 'companhia', 'data_saida', 'duracao_min', 'preco'] },
};

function lerCampos(ent, body) {
  const dados = {};
  for (const [c, t] of Object.entries(ENTIDADES[ent].campos)) {
    if (body[c] === undefined) continue;
    dados[c] = t === 'n' ? num(body[c]) : txt(body[c], c === 'descricao' || c === 'galeria' ? 1500 : 200);
  }
  return dados;
}
function validar(ent, dados, parcial) {
  for (const c of ENTIDADES[ent].obrig) if (!parcial || c in dados) if (dados[c] === undefined || dados[c] === null || dados[c] === '') return `Campo obrigatório: ${c}`;
  if (dados.estrelas != null && (dados.estrelas < 1 || dados.estrelas > 5)) return 'Estrelas devem ser de 1 a 5.';
  for (const c of ['preco', 'preco_diaria', 'custo_medio_dia', 'duracao_min']) if (dados[c] != null && dados[c] < 0) return `Valor inválido em ${c}.`;
  return null;
}

app.use('/api/admin', auth, admin);

app.get('/api/admin/stats', wrap((_req, res) => {
  const n = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
  res.json({ usuarios: n('usuarios'), destinos: n('destinos'), hospedagens: n('hospedagens'), passagens: n('passagens'), roteiros: n('roteiros'), avaliacoes: n('avaliacoes') });
}));

app.get('/api/admin/usuarios', wrap((_req, res) => res.json(db.prepare('SELECT id,nome,email,perfil,criado_em FROM usuarios ORDER BY id').all())));

app.get('/api/admin/avaliacoes', wrap((_req, res) => res.json(db.prepare(`SELECT a.*, u.nome AS autor FROM avaliacoes a JOIN usuarios u ON u.id=a.usuario_id ORDER BY a.id DESC LIMIT 100`).all())));

for (const ent of Object.keys(ENTIDADES)) {
  app.post(`/api/admin/${ent}`, wrap((req, res) => {
    const dados = lerCampos(ent, req.body), erro = validar(ent, dados, false);
    if (erro) return res.status(400).json({ erro });
    const cols = Object.keys(dados);
    const id = db.prepare(`INSERT INTO ${ent} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...cols.map((c) => dados[c])).lastInsertRowid;
    res.status(201).json({ id });
  }));
  app.put(`/api/admin/${ent}/:id`, wrap((req, res) => {
    const dados = lerCampos(ent, req.body), erro = validar(ent, dados, true), cols = Object.keys(dados);
    if (erro) return res.status(400).json({ erro });
    if (!cols.length) return res.status(400).json({ erro: 'Nada para atualizar.' });
    const r = db.prepare(`UPDATE ${ent} SET ${cols.map((c) => `${c}=?`).join(',')} WHERE id=?`).run(...cols.map((c) => dados[c]), req.params.id);
    return r.changes ? res.json({ ok: true }) : res.status(404).json({ erro: 'Registro não encontrado.' });
  }));
  app.delete(`/api/admin/${ent}/:id`, wrap((req, res) => {
    const r = db.prepare(`DELETE FROM ${ent} WHERE id=?`).run(req.params.id);
    return r.changes ? res.json({ ok: true }) : res.status(404).json({ erro: 'Registro não encontrado.' });
  }));
}

app.delete('/api/admin/usuarios/:id', wrap((req, res) => {
  if (Number(req.params.id) === req.user.id) return res.status(400).json({ erro: 'Você não pode excluir a si mesmo.' });
  const r = db.prepare('DELETE FROM usuarios WHERE id=?').run(req.params.id);
  return r.changes ? res.json({ ok: true }) : res.status(404).json({ erro: 'Usuário não encontrado.' });
}));

app.use('/api', (_req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

app.listen(PORT, () => console.log(`SuViar rodando em http://localhost:${PORT}`));
