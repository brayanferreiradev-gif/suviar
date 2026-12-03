// Camada de dados: SQLite (módulo nativo node:sqlite) — esquema + dados iniciais
import { DatabaseSync } from 'node:sqlite';
import { scryptSync, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const dbFile = path.join(dir, 'suviar.db');

export function hashSenha(senha) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(senha, salt, 64).toString('hex')}`;
}

const schema = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  senha TEXT NOT NULL,
  perfil TEXT NOT NULL DEFAULT 'usuario' CHECK (perfil IN ('usuario','admin')),
  criado_em TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS destinos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome TEXT NOT NULL,
  pais TEXT NOT NULL,
  categoria TEXT NOT NULL,
  descricao TEXT NOT NULL,
  melhor_epoca TEXT,
  custo_medio_dia REAL,
  cor1 TEXT DEFAULT '#0e7c86',
  cor2 TEXT DEFAULT '#f4a259',
  icone TEXT DEFAULT 'globe',
  imagem TEXT,
  galeria TEXT
);
CREATE TABLE IF NOT EXISTS hospedagens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  destino_id INTEGER NOT NULL REFERENCES destinos(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL,
  estrelas INTEGER NOT NULL DEFAULT 3,
  preco_diaria REAL NOT NULL,
  descricao TEXT,
  comodidades TEXT,
  imagem TEXT
);
CREATE TABLE IF NOT EXISTS passagens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  origem TEXT NOT NULL,
  destino_id INTEGER NOT NULL REFERENCES destinos(id) ON DELETE CASCADE,
  companhia TEXT NOT NULL,
  data_saida TEXT NOT NULL,
  duracao_min INTEGER NOT NULL,
  escalas INTEGER NOT NULL DEFAULT 0,
  preco REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS roteiros (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  data_inicio TEXT,
  data_fim TEXT,
  criado_em TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS roteiro_itens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  roteiro_id INTEGER NOT NULL REFERENCES roteiros(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('destino','hospedagem','passagem','atividade')),
  ref_id INTEGER,
  titulo TEXT NOT NULL,
  detalhe TEXT,
  dia INTEGER NOT NULL DEFAULT 1,
  valor REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS avaliacoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('destino','hospedagem')),
  ref_id INTEGER NOT NULL,
  nota INTEGER NOT NULL CHECK (nota BETWEEN 1 AND 5),
  comentario TEXT,
  criado_em TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_aval ON avaliacoes(tipo, ref_id);
`;

const reset = process.argv.includes('--reset');
if (reset && fs.existsSync(dbFile)) fs.rmSync(dbFile);

export const db = new DatabaseSync(dbFile);
db.exec(schema);

function seed() {
  const ins = (sql, ...p) => db.prepare(sql).run(...p).lastInsertRowid;

  // Usuários de demonstração
  const admin = ins('INSERT INTO usuarios (nome,email,senha,perfil) VALUES (?,?,?,?)', 'Administrador', 'admin@suviar.com', hashSenha('admin123'), 'admin');
  const ana = ins('INSERT INTO usuarios (nome,email,senha) VALUES (?,?,?)', 'Ana Souza', 'ana@email.com', hashSenha('123456'));
  const caio = ins('INSERT INTO usuarios (nome,email,senha) VALUES (?,?,?)', 'Caio Mendes', 'caio@email.com', hashSenha('123456'));

  // Destinos
  const D = [
    ['Rio de Janeiro', 'Brasil', 'Cidade', 'A Cidade Maravilhosa une praias famosas, o Cristo Redentor, o Pão de Açúcar e uma vida cultural vibrante, do samba às rodas de chorinho na Lapa.', 'Abril a junho e setembro a novembro', 420, '#0e7c86', '#f4a259', 'umbrella'],
    ['Fernando de Noronha', 'Brasil', 'Praia', 'Arquipélago de águas cristalinas, ideal para mergulho e observação de golfinhos. Patrimônio Natural da Humanidade, com visitação controlada.', 'Agosto a janeiro', 780, '#1d4e89', '#7bdff2', 'waves'],
    ['Gramado', 'Brasil', 'Montanha', 'Cidade serrana de arquitetura europeia, chocolates, fondue e o charmoso Natal Luz. Perfeita para casais e famílias no inverno.', 'Maio a setembro', 450, '#5b3a29', '#e9c46a', 'tree'],
    ['Foz do Iguaçu', 'Brasil', 'Natureza', 'Lar das Cataratas do Iguaçu, uma das Sete Maravilhas da Natureza, com a Usina de Itaipu e o Parque das Aves por perto.', 'Março a maio e agosto a outubro', 380, '#2d6a4f', '#95d5b2', 'droplets'],
    ['Salvador', 'Brasil', 'Cultura', 'Berço da cultura afro-brasileira, com o Pelourinho, a culinária baiana e um litoral cheio de festas e história.', 'Setembro a março', 360, '#c1121f', '#ffb703', 'music'],
    ['Lençóis Maranhenses', 'Brasil', 'Natureza', 'Dunas brancas e lagoas azul-esverdeadas que surgem na época das chuvas, um cenário único no planeta.', 'Julho a setembro', 400, '#e9c46a', '#264653', 'sun'],
    ['Lisboa', 'Portugal', 'Cidade', 'Capital das colinas e dos bondes amarelos, com fado, pastéis de nata e miradouros inesquecíveis sobre o Rio Tejo.', 'Março a maio e setembro a outubro', 620, '#f77f00', '#003049', 'tram'],
    ['Paris', 'França', 'Cidade', 'A Cidade Luz reúne a Torre Eiffel, o Louvre, a gastronomia e a elegância de seus bulevares e cafés.', 'Abril a junho e setembro a outubro', 950, '#3a0ca3', '#f72585', 'landmark'],
    ['Buenos Aires', 'Argentina', 'Cultura', 'Tango, carnes, livrarias históricas e bairros como Palermo e San Telmo fazem da capital argentina um destino acessível e charmoso.', 'Março a maio e setembro a novembro', 520, '#4cc9f0', '#3f37c9', 'music'],
    ['Santiago', 'Chile', 'Montanha', 'Cercada pela Cordilheira dos Andes, é base para vinícolas, estações de esqui e uma cena gastronômica em crescimento.', 'Junho a setembro (esqui) e outubro a março', 560, '#7209b7', '#b5179e', 'mountain'],
  ];
  // Imagens: public/img/manifest.json é gerado ao baixar as fotos (grupos por destino e por tipo de hospedagem)
  let grupos = {};
  try { grupos = JSON.parse(fs.readFileSync(path.join(dir, 'public', 'img', 'manifest.json'), 'utf8')).grupos || {}; } catch { /* sem imagens: o site usa os gradientes */ }
  const SLUGS = ['rio', 'noronha', 'gramado', 'foz', 'salvador', 'lencois', 'lisboa', 'paris', 'buenos', 'santiago'];
  const dId = D.map((d, i) => {
    const g = grupos[SLUGS[i]] || [];
    return ins('INSERT INTO destinos (nome,pais,categoria,descricao,melhor_epoca,custo_medio_dia,cor1,cor2,icone,imagem,galeria) VALUES (?,?,?,?,?,?,?,?,?,?,?)', ...d, g[0] || null, g.slice(1).join(',') || null);
  });
  const POOL = { Hotel: 'hotel', Pousada: 'pousada', Hostel: 'hostel', 'Chalé': 'chale', Apartamento: 'apto' };
  const usados = {};
  const imgHosp = (tipo) => { const p = grupos[POOL[tipo]] || []; if (!p.length) return null; usados[tipo] = (usados[tipo] || 0) + 1; return p[(usados[tipo] - 1) % p.length]; };

  // Hospedagens [destinoIdx, nome, tipo, estrelas, preco, descricao, comodidades]
  const H = [
    [0, 'Hotel Copa Vista', 'Hotel', 5, 890, 'Frente à praia de Copacabana, com piscina no terraço e vista para o mar.', 'Wi-Fi,Café da manhã,Piscina,Academia'],
    [0, 'Pousada Santa Teresa', 'Pousada', 3, 340, 'Casarão charmoso no alto de Santa Teresa, perto dos bondes e do centro.', 'Wi-Fi,Café da manhã,Jardim'],
    [0, 'Ipanema Hostel', 'Hostel', 2, 120, 'Hostel animado a duas quadras da praia, ideal para mochileiros.', 'Wi-Fi,Cozinha,Área comum'],
    [1, 'Pousada Mar Azul', 'Pousada', 4, 1450, 'Pousada com vista para a Baía do Sueste e traslado incluso.', 'Wi-Fi,Café da manhã,Traslado,Ar-condicionado'],
    [1, 'Refúgio do Atobá', 'Pousada', 3, 980, 'Acomodação simples e acolhedora, a poucos passos da praia da Conceição.', 'Wi-Fi,Café da manhã'],
    [2, 'Hotel Serra Nevada', 'Hotel', 5, 1050, 'Resort com spa, lareira nos quartos e café colonial completo.', 'Wi-Fi,Café da manhã,Spa,Piscina aquecida,Estacionamento'],
    [2, 'Chalé Pinheiros', 'Chalé', 4, 520, 'Chalé aconchegante para casais, com banheira e vista para o vale.', 'Wi-Fi,Lareira,Banheira,Estacionamento'],
    [3, 'Hotel Cataratas Palace', 'Hotel', 4, 610, 'Hotel confortável a 10 minutos do Parque Nacional do Iguaçu.', 'Wi-Fi,Café da manhã,Piscina,Traslado'],
    [3, 'Hostel Vila Iguaçu', 'Hostel', 2, 95, 'Hostel com ótimo custo-benefício e passeios organizados.', 'Wi-Fi,Cozinha,Área comum'],
    [4, 'Pelourinho Boutique Hotel', 'Hotel', 4, 480, 'Casarão restaurado no centro histórico, com restaurante de culinária baiana.', 'Wi-Fi,Café da manhã,Restaurante,Ar-condicionado'],
    [4, 'Pousada Barra Sol', 'Pousada', 3, 260, 'A uma quadra do Farol da Barra, ótima para ver o pôr do sol.', 'Wi-Fi,Café da manhã,Ar-condicionado'],
    [5, 'Pousada das Dunas', 'Pousada', 3, 390, 'Pousada em Barreirinhas com passeios guiados pelas lagoas.', 'Wi-Fi,Café da manhã,Piscina,Passeios'],
    [6, 'Lisboa Tejo Hotel', 'Hotel', 4, 710, 'Hotel moderno na Baixa, a pé do Rossio e da Praça do Comércio.', 'Wi-Fi,Café da manhã,Ar-condicionado,Bar'],
    [6, 'Alfama Guesthouse', 'Pousada', 3, 380, 'Guesthouse familiar nas ruelas de Alfama, com terraço e vista do rio.', 'Wi-Fi,Café da manhã,Terraço'],
    [7, 'Hôtel Montmartre', 'Hotel', 4, 1280, 'Hotel boutique em Montmartre, a poucos minutos da Basílica do Sacré-Cœur.', 'Wi-Fi,Café da manhã,Ar-condicionado'],
    [7, 'Paris Budget Inn', 'Hostel', 2, 320, 'Opção econômica perto da Gare du Nord, com metrô na porta.', 'Wi-Fi,Área comum'],
    [8, 'Palermo Soho Suites', 'Apartamento', 4, 540, 'Suítes com cozinha no coração de Palermo, perto de bares e restaurantes.', 'Wi-Fi,Cozinha,Ar-condicionado'],
    [9, 'Andes View Hotel', 'Hotel', 4, 690, 'Hotel com vista para a cordilheira e transfer para estações de esqui.', 'Wi-Fi,Café da manhã,Spa,Transfer'],
  ];
  const hId = H.map(([i, ...r]) => ins('INSERT INTO hospedagens (destino_id,nome,tipo,estrelas,preco_diaria,descricao,comodidades,imagem) VALUES (?,?,?,?,?,?,?,?)', dId[i], ...r, imgHosp(r[1])));

  // Passagens [origem, destinoIdx, companhia, dataOffsetDias, duracaoMin, escalas, preco]
  const hoje = new Date();
  const dt = (off, h = 8) => { const d = new Date(hoje); d.setDate(d.getDate() + off); d.setHours(h, 0, 0, 0); return d.toISOString().slice(0, 16); };
  const P = [
    ['São Paulo', 0, 'LATAM', 20, 70, 0, 480], ['Porto Alegre', 0, 'GOL', 25, 120, 0, 620], ['Brasília', 0, 'Azul', 30, 110, 0, 540],
    ['Recife', 1, 'Azul', 40, 85, 0, 890], ['São Paulo', 1, 'GOL', 45, 280, 1, 1190],
    ['São Paulo', 2, 'LATAM', 35, 105, 0, 530], ['Rio de Janeiro', 2, 'Azul', 38, 150, 1, 610],
    ['São Paulo', 3, 'Azul', 22, 120, 0, 510], ['Curitiba', 3, 'GOL', 28, 85, 0, 430],
    ['São Paulo', 4, 'LATAM', 18, 165, 0, 640], ['Belo Horizonte', 4, 'Azul', 26, 130, 0, 590],
    ['Fortaleza', 5, 'Azul', 50, 95, 0, 470], ['São Paulo', 5, 'GOL', 52, 360, 1, 980],
    ['São Paulo', 6, 'TAP', 60, 600, 0, 3890], ['Rio de Janeiro', 6, 'LATAM', 62, 610, 0, 4120], ['Porto Alegre', 6, 'TAP', 66, 780, 1, 3650],
    ['São Paulo', 7, 'Air France', 70, 705, 0, 4890], ['São Paulo', 7, 'LATAM', 72, 840, 1, 4320],
    ['São Paulo', 8, 'Aerolíneas Argentinas', 15, 150, 0, 1250], ['Porto Alegre', 8, 'GOL', 17, 110, 0, 980],
    ['São Paulo', 9, 'LATAM', 55, 245, 0, 1890], ['Porto Alegre', 9, 'SKY Airline', 58, 270, 1, 1540],
  ];
  P.forEach(([o, i, c, off, dur, esc, preco], k) => ins('INSERT INTO passagens (origem,destino_id,companhia,data_saida,duracao_min,escalas,preco) VALUES (?,?,?,?,?,?,?)', o, dId[i], c, dt(off, 6 + (k % 12)), dur, esc, preco));

  // Avaliações de exemplo
  const A = [
    [ana, 'destino', dId[0], 5, 'Cidade incrível! O Pão de Açúcar ao pôr do sol vale cada minuto.'],
    [caio, 'destino', dId[0], 4, 'Lindo, mas vá preparado para lugares cheios na alta temporada.'],
    [ana, 'destino', dId[1], 5, 'O mergulho em Noronha foi a melhor experiência da minha vida.'],
    [caio, 'destino', dId[2], 5, 'Chocolate quente, lareira e luzes de Natal. Perfeito.'],
    [ana, 'destino', dId[6], 5, 'Lisboa é encantadora e muito acolhedora para brasileiros.'],
    [caio, 'destino', dId[7], 4, 'Maravilhosa, só um pouco cara. Planeje os museus com antecedência.'],
    [ana, 'hospedagem', hId[0], 5, 'Vista espetacular e café da manhã farto.'],
    [caio, 'hospedagem', hId[0], 4, 'Ótima localização, quartos confortáveis.'],
    [ana, 'hospedagem', hId[5], 5, 'O spa é maravilhoso, atendimento impecável.'],
    [caio, 'hospedagem', hId[2], 4, 'Barato e animado, conheci gente de todo o mundo.'],
    [ana, 'hospedagem', hId[12], 4, 'Quartos modernos e bem localizado.'],
  ];
  A.forEach((a) => ins('INSERT INTO avaliacoes (usuario_id,tipo,ref_id,nota,comentario) VALUES (?,?,?,?,?)', ...a));

  // Roteiro de exemplo para a Ana
  const r = ins('INSERT INTO roteiros (usuario_id,titulo,data_inicio,data_fim) VALUES (?,?,?,?)', ana, 'Férias no Rio', dt(20).slice(0, 10), dt(25).slice(0, 10));
  ins('INSERT INTO roteiro_itens (roteiro_id,tipo,ref_id,titulo,detalhe,dia,valor) VALUES (?,?,?,?,?,?,?)', r, 'passagem', 1, 'Voo São Paulo → Rio de Janeiro', 'LATAM', 1, 480);
  ins('INSERT INTO roteiro_itens (roteiro_id,tipo,ref_id,titulo,detalhe,dia,valor) VALUES (?,?,?,?,?,?,?)', r, 'hospedagem', hId[0], 'Hotel Copa Vista', '5 diárias', 1, 890 * 5);
  ins('INSERT INTO roteiro_itens (roteiro_id,tipo,ref_id,titulo,detalhe,dia,valor) VALUES (?,?,?,?,?,?,?)', r, 'atividade', null, 'Cristo Redentor', 'Subida de trem do Corcovado', 2, 110);
  console.log('Banco populado com dados de demonstração.');
}

if (db.prepare('SELECT COUNT(*) AS n FROM destinos').get().n === 0) seed();
if (process.argv[1] && process.argv[1].endsWith('db.js')) console.log('OK:', dbFile);
