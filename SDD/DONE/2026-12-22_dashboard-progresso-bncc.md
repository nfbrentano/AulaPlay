# [FEAT] Dashboard de Progresso da Turma por Competência BNCC

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** Criar a rota `/dashboard` com um novo componente `DashboardClient.tsx` que exibe a evolução do desempenho da turma ao longo do tempo, agrupada por código BNCC. O professor vê um gráfico de acerto por competência entre as sessões salvas, com filtro de período e de código BNCC.
- **Problema e evidência:** A função `aggregateBnccHistorySummary` já existe em `apps/lousa-viva/src/lib/pedagogical-report.ts` e agrega dados históricos por BNCC, mas nenhuma tela do AulaPlay a utiliza com visualização gráfica. O `HistoryClient.tsx` lista sessões passadas em texto mas não mostra tendências nem comparação por competência. Professores que jogam com a mesma turma em semanas diferentes não conseguem ver a curva de evolução.
- **Impacto de não fazer:** O AulaPlay coleta dados pedagógicos valiosos (acerto por BNCC por sessão) mas não os devolve ao professor de forma útil para planejamento. Reduz o valor percebido do histórico e da integração BNCC.
- **Para quem é destinado:** Professores logados que realizaram ao menos 2 sessões salvas no Firestore.
- **História de usuário:** Como professor, quero ver um painel com a evolução do acerto da minha turma por competência BNCC ao longo das sessões, para identificar quais conteúdos evoluíram e quais ainda precisam de reforço.
- **Como saberemos que deu certo:** A rota `/dashboard` carrega em `< 3s` para um professor com 10 sessões salvas; exibe ao menos um gráfico de acerto por BNCC; filtro de período funciona sem reload; `typecheck`, `lint` e `test` passam com `0` erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Nova rota `/dashboard` e componente `DashboardClient.tsx`:** criar `apps/lousa-viva/src/app/dashboard/page.tsx` (Server Component) e `apps/lousa-viva/src/components/DashboardClient.tsx` (Client Component). A rota exige autenticação (`useAuth`); sem login, redireciona para `/login`. | P0 | CA01 |
| RF02 | **Carregamento de sessões históricas:** usar `listTeacherSessions(uid, 50)` de `teacher-firestore.ts` para buscar as últimas 50 sessões salvas e passar ao `aggregateBnccHistorySummary` de `pedagogical-report.ts`, obtendo a lista de competências BNCC com acerto acumulado por sessão. | P0 | CA01, CA02 |
| RF03 | **Gráfico de evolução por BNCC:** exibir um gráfico de linhas (ou barras agrupadas) com eixo X = data da sessão e eixo Y = % de acerto, com uma série por código BNCC encontrado nas sessões. Implementado como SVG gerado inline (sem biblioteca externa gráfica — usar `<svg>` direto ou uma lib leve já presente) para manter o build estático sem nova dependência. | P0 | CA02 |
| RF04 | **Filtro de período:** seletor de período (Última semana / Último mês / Últimos 3 meses / Tudo) que filtra as sessões usadas no gráfico sem recarregar a página. | P1 | CA03 |
| RF05 | **Filtro de competência BNCC:** lista de checkboxes com os códigos BNCC presentes nas sessões, permitindo exibir/ocultar séries do gráfico individualmente. | P1 | CA03 |
| RF06 | **Link de acesso:** adicionar link "📊 Dashboard" no `LauncherClient.tsx` (menu superior) e no `HistoryClient.tsx` (botão secundário). | P0 | CA01 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Desempenho:** o componente carrega e renderiza em `< 3s` para 50 sessões no Firestore Spark Free; o gráfico SVG renderiza sem travar a UI. | P0 | CA01, CA02 |
| RNF02 | **Responsividade:** layout funciona em desktop wide (1280px+) e tablet (768px+); gráfico redimensiona com `viewBox` proporcional. | P0 | CA02 |
| RNF03 | **100% compatível com build estático:** sem nova rota de API; `build:static` e `scan-static-secrets.mjs` passam com `0` erros; nenhuma nova variável de ambiente. | P0 | CA01–CA05 |
| RNF04 | **Zero regressão:** `typecheck`, `lint` e `test` passam integralmente; `HistoryClient` e `LauncherClient` não regridem. | P0 | CA05 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/teacher-firestore.ts` — `listTeacherSessions`, `SavedTeacherSessionEntry` (teto ampliado para até 50 sessões, mantendo padrão 20 no histórico)
- `apps/lousa-viva/src/lib/pedagogical-report.ts` — `aggregateBnccHistorySummary`, `filterHistorySessions`, `filterSessionsByPeriod`, `buildBnccEvolutionSeries`
- `apps/lousa-viva/src/app/dashboard/page.tsx`, `apps/lousa-viva/src/components/DashboardClient.tsx`, `apps/lousa-viva/src/components/BnccEvolutionChart.tsx` — nova rota `/dashboard` e gráfico de linhas em SVG inline
- `apps/lousa-viva/src/lib/firebase-auth-shared.ts` — proteção da rota `/dashboard` em `isProtectedTeacherPage`
- `packages/contracts/src/game.ts` — `GameSessionSummary`, `GameSessionQuestionStat`
- `apps/lousa-viva/src/components/LauncherClient.tsx` — link "📊 Dashboard" no menu superior
- `apps/lousa-viva/src/components/HistoryClient.tsx` — botão secundário "📊 Dashboard"
- `apps/lousa-viva/src/components/AuthProvider.tsx` — `useAuth` para guard de rota

### Recursos necessários

- Acesso ao projeto Firebase `aulaplay-web` com ao menos 2 sessões salvas para validação manual.
- Nenhuma nova dependência de biblioteca externa (gráfico implementado em SVG inline).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está logado e acessa `/dashboard`, quando a página carrega, então o `DashboardClient` exibe o título "Dashboard de Progresso", carrega as sessões do Firestore e renderiza o gráfico em `< 3s`; professores não autenticados são redirecionados para `/login`.
- [x] **CA02:** Dado que o professor tem ao menos 2 sessões salvas com questões vinculadas a códigos BNCC, quando o dashboard renderiza, então o gráfico exibe ao menos uma linha/série por código BNCC com eixo X em datas e eixo Y em percentual de acerto (0–100%), com legenda legível.
- [x] **CA03:** Dado que o professor usa o filtro de período "Último mês", quando seleciona a opção, então o gráfico atualiza sem reload exibindo apenas as sessões do período selecionado; ao marcar/desmarcar um código BNCC no filtro de competências, a série correspondente aparece ou desaparece do gráfico.
- [x] **CA04 (caso-limite: sem sessões BNCC):** Dado que o professor não tem sessões com código BNCC nas questões, quando o dashboard carrega, então exibe mensagem amigável "Nenhuma competência BNCC registrada ainda" sem quebrar a renderização nem gerar erro no console.
- [x] **CA05 (caso negativo / não regressão):** Dado que o professor navega por `/history` e `/launch`, quando interage com essas telas, então o comportamento existente permanece intacto e nenhum link ou import do `DashboardClient` causa erro de build ou regressão no `HistoryClient`.

## O que a atividade não inclui

- Comparação entre turmas diferentes: motivo: o AulaPlay não tem conceito de turma cadastrada ainda; toda a agregação é por `uid` do professor.
- Exportação do gráfico como imagem/PDF: motivo: o escopo desta entrega é a visualização; a exportação pode ser adicionada como botão futuro sem mudar a arquitetura.
- Dados em tempo real (listener `onSnapshot` no dashboard): motivo: o dashboard é analítico e retrospectivo; uma leitura sob demanda é suficiente e mais barata no Firestore Spark Free.

### Considerado para o futuro (P2)

- Filtro por baralho/aula específica para ver a evolução de um único conteúdo.
- Exportação do gráfico como PNG ou inclusão no relatório PDF.
- Comparação de desempenho entre duas turmas (quando o conceito de turma for implementado).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | O gráfico deve ser de **linhas** (evolução contínua) ou de **barras agrupadas** (comparação entre sessões)? Ambos são viáveis em SVG inline. | PO / Design | Não | Gráfico de linhas em SVG inline com pontos clicáveis/focáveis por sessão e linha de referência em 70%. | 2026-12-22 |
| D02 | Qual o limite de sessões a carregar? `listTeacherSessions` aceita um `limit`; usar 50 pode ser excessivo para o Firestore Spark Free se o professor tiver muitos alunos por sessão. | Dev | Não | `MAX_HISTORY_SESSIONS_LIMIT` ampliado para `50` (respeitando o teto `<= 50` de `firestore.rules`), mantendo o padrão `20` no `HistoryClient` e usando `50` no `DashboardClient` (1 leitura por sessão em documento único sem PII de alunos). | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Agregação de BNCC a partir de sessões mockadas | unit | CA02 | Chamar `aggregateBnccHistorySummary` com array de 3 `SavedTeacherSessionEntry` com BNCCs distintos e sobrepostos. | Retorna mapa de código → array de `{date, accuracy}` ordenado por data. |
| CT02 | Filtro de período em cliente | unit | CA03 | Passar array de sessões com datas variadas ao `filterHistorySessions` com período "Último mês". | Apenas sessões dos últimos 30 dias são retornadas. |
| CT03 | Dashboard sem sessões com BNCC | integração / manual | CA04 | Logar com conta sem sessões BNCC e acessar `/dashboard`. | Mensagem "Nenhuma competência BNCC registrada ainda" aparece; nenhum erro no console. |
| CT04 | Redirecionamento sem autenticação | integração | CA01 | Acessar `/dashboard` sem login (Firebase Auth `user = null`). | Redireciona para `/login` sem render do `DashboardClient`. |
| CT05 | Build estático e não regressão | build | CA05 | Executar `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs`. | `0` erros e `0` vazamentos. |
| CT06 | Verificação visual do gráfico em desktop e tablet | manual | CA02, CA03 | Acessar `/dashboard` em 1280px e 768px com 5 sessões contendo BNCC; testar filtros. | Gráfico redimensiona corretamente, séries são legíveis, filtros atualizam sem reload. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/lib/pedagogical-report.ts` (`aggregateBnccHistorySummary`, `filterHistorySessions`)
  - `apps/lousa-viva/src/lib/teacher-firestore.ts` (`listTeacherSessions`)
  - `apps/lousa-viva/src/components/HistoryClient.tsx`
  - `apps/lousa-viva/src/components/LauncherClient.tsx`
- Protótipo / mockup: N/A
- Discussões relacionadas: Proposta de novas features do AulaPlay em 2026-12-22.
- Referências de design: `SDD/DONE/2026-12-14_evolucao-pedagogica-historico-edicao-e-arena.md`
- Requisitos originais: N/A
- Issue / PR relacionado: <!-- preencha após abrir o PR, ex.: PR #42 -->
