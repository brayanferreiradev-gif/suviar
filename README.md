# SuViar — Site de agência de viagens

Projeto Integrador (Técnico em Informática integrado ao Ensino Médio, 2026).
Plataforma web que centraliza destinos, hospedagens, passagens e avaliações, com comparação de opções e roteiros personalizados.

## Como executar

Requer **Node.js 22.13 ou superior** (usa o SQLite embutido do Node).

```bash
npm install
npm start
```

Abra http://localhost:3000. O banco `suviar.db` é criado e populado automaticamente na primeira execução (`npm run seed` recria do zero).

## Contas de demonstração

| Perfil | E-mail | Senha |
|---|---|---|
| Administrador | admin@suviar.com | admin123 |
| Usuário | ana@email.com | 123456 |

## Arquitetura (cliente-servidor, 3 camadas)

| Camada | Tecnologia | Arquivos |
|---|---|---|
| Apresentação | HTML, CSS e JavaScript (SPA com rotas por hash) | `public/` |
| Aplicação | Node.js + Express (API REST, autenticação por token assinado, senhas com scrypt) | `server.js` |
| Dados | SQLite | `db.js` (esquema + dados iniciais) |

Tabelas: `usuarios`, `destinos`, `hospedagens`, `passagens`, `roteiros`, `roteiro_itens`, `avaliacoes`.

## Requisitos funcionais atendidos

- Cadastro e login (usuário comum e administrador)
- Busca de destinos, hospedagens e passagens com filtros e ordenação
- Avaliações (nota de 1 a 5 e comentário)
- Comparação de até 4 hospedagens ou passagens, com o melhor valor destacado
- Roteiros personalizados organizados por dia, com custo total
- Painel administrativo: CRUD de destinos, hospedagens e passagens; gestão de usuários

## Interface

- Fotos dos destinos com galeria ampliada (setas e teclado)
- Carrossel de destaques, rolagem horizontal de cards, revelação ao rolar, parallax e contadores
- Layout responsivo, ícones SVG e respeito à preferência "reduzir movimento"

## Créditos

- Layout adaptado do template [Travel Website Landing Page](https://www.figma.com/community/file/993910904620677970), de Convertica Studio, licenciado sob CC BY 4.0.
- Fotos do [Wikimedia Commons](https://commons.wikimedia.org), em licenças livres. Autor, licença e fonte de cada foto estão em `public/img/manifest.json` e na página `/#/creditos`. As fotos de hospedagens são ilustrativas.
- Ícones no estilo [Lucide](https://lucide.dev) (licença ISC).

Preços, hospedagens, usuários e avaliações são fictícios, para demonstração.
