# [UI] Estrutura de página e navegação consistente no celular, tablet, desktop e projetor

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-26
> **Nota de conclusão:** Revalidada em 2026-12-26: `page-structure.test.ts` (11/11), `typecheck`, `lint`, 501 testes unitários e `build:static` passaram com 0 erros. Itens diferidos para `SDD/2026-12-25_chore-validacao-manual-das-features.md`: aparelho físico com notch (`CA02` / `CT01`), projetor/lousa em `1920×1080` e `1366×768` (`CA05`, `CA08` / `CT02`), telas logadas em `768×1024` e `360px` (`CT03`), zoom de 200% e `320px` (`CA07` / `CT04`) e impressão (`CA08` / `CT05`). A checagem de navegador local ficou bloqueada por permissão do macOS no Chrome DevTools (`EPERM`).

## Detalhes da Atividade

- **O que precisa ser feito:** criar um casco de página comum (cabeçalho, conteúdo, ações) com larguras por tipo de tela e regras para celular, tablet, desktop e projetor.
- **Problema e evidência:** cada tela monta o próprio casco: larguras `max-w-md`, `lg`, `xl`, `3xl`, `4xl`, `5xl`, `6xl` e `7xl`; cabeçalhos repetidos com variações em Dashboard, Histórico, Resultados e Lobby; no login há seletor de idioma e tema, em `/j` e na página 404 não há. Classes responsivas: `sm:` 383, `md:` 25, `lg:` 60, `xl:` 6, `2xl:` 0, o que indica tablet e telas grandes pouco tratados (inferência, a confirmar no navegador).
- **Impacto de não fazer:** navegação imprevisível e espaço mal usado em tablet e em projetor Full HD.
- **Para quem é destinado:** professor (desktop, tablet, projetor) e aluno (celular).
- **História de usuário:** Como professor, quero o mesmo cabeçalho e a mesma posição das ações em todas as telas, para me orientar sem procurar.
- **Como saberemos que deu certo:** 3 a 4 larguras de página nomeadas no lugar de 8; 0 rolagem horizontal entre 320px e 1920px; ação principal visível sem rolar em 360x740 nas telas de formulário.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|---|---|---|---|
| RF01 | Componente `PageShell` com larguras nomeadas (foco, leitura, painel, palco), margens seguras e um único `<main>` | P0 | CA01, CA02 |
| RF02 | Componente `PageHeader` (marca, título `h1`, voltar, menu de conta/preferências) para telas fora do jogo | P0 | CA03 |
| RF03 | Regras de layout para 768–1023px (tablet) em Dashboard, Histórico, Resultados e Lobby | P1 | CA04 |
| RF04 | Regras para >= 1536px e projetor: tipografia e palco crescem em vez de ficar numa coluna estreita | P1 | CA05 |
| RF05 | Tabelas viram lista de cartões em telas estreitas, como o termômetro já faz | P1 | CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|---|---|---|---|
| RNF01 | Reflow sem perda de conteúdo em 320px e zoom de 200% (WCAG 1.4.10 e 1.4.4) | P0 | CA07 |
| RNF02 | Modo projetor (>= 1024px) e impressão sem regressão; `pnpm typecheck`, `pnpm lint`, `pnpm test` e `pnpm --filter @lousa-viva/web build:static` com 0 erros | P0 | CA08 |

### Dependências técnicas

- SDD `2026-12-24_ui-fundacao-design-tokens.md`
- `.mobile-safe-shell` em `apps/lousa-viva/src/app/globals.css`

### Recursos necessários

- Mockup com celular, tablet e desktop antes do código
- Um aparelho real Android ou iOS e um projetor ou monitor 1920x1080

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que uma rota fora do jogo é aberta, quando o HTML é inspecionado, então há exatamente um `<main>` e um `h1`. *(Estrutura validada em `page-structure.test.ts`.)*
- [ ] **CA02:** Dado que um aparelho tem área de recorte (notch), quando a página abre em retrato ou paisagem, então nenhum controle fica sob o recorte ou a barra de gestos.
- [ ] **CA03:** Dado que o professor navega entre Início, Dashboard, Histórico, Resultados e Admin, quando olha o cabeçalho, então marca, título, voltar e menu estão na mesma posição.
- [ ] **CA04:** Dado que a largura é 768x1024, quando essas telas abrem, então o conteúdo usa a largura em grade, sem coluna única esticada nem rolagem horizontal.
- [ ] **CA05:** Dado que a Arena está em 1920x1080, quando uma pergunta é exibida, então enunciado e alternativas ocupam o palco e são legíveis do fundo da sala (critério validado pelo PO).
- [ ] **CA06:** Dado que a tela tem menos de 640px, quando há uma tabela de dados, então ela aparece como cartões com o rótulo de cada valor.
- [ ] **CA07:** Dado que a largura é 320px ou o zoom é 200%, quando cada rota é percorrida, então não há rolagem horizontal nem texto cortado.
- [ ] **CA08:** Dado que o professor imprime os resultados ou joga em 1366x768, quando compara com o comportamento atual, então não há perda de conteúdo nem rolagem nova na Arena.

## O que a atividade não inclui

- Navegação inferior fixa no celular: motivo: adiada em SDD anterior até haver uso que justifique
- Mudança nas regras dos jogos: motivo: escopo visual
- Aplicativo nativo: motivo: outra iniciativa

### Considerado para o futuro (P2)

- Manter a tela acesa e instalação como app (PWA)
- Layout específico para lousa interativa de toque

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|---|---|---|---|---|
| D01 | Quais aparelhos e resoluções a escola realmente usa (projetor, lousa, tablet)? | PO | Sim, para o CA05 | Celular, tablet, projetor/TV Full HD, projetor ou notebook HD e lousa interativa de toque | 2026-12-24 |
| D02 | O `/admin` entra na mesma migração? | PO | Não (entra) | Sim, entrou | 2026-12-25 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---|---|---|---|---|
| CT01 | Um main e um h1 | unit | CA01 | Renderizar cada rota | Um de cada |
| CT02 | Área segura | manual | CA02 | Aparelho com notch, retrato e paisagem | Nada encoberto |
| CT03 | Cabeçalho constante | manual | CA03 | Navegar entre as cinco telas | Mesmas posições |
| CT04 | Tablet | manual | CA04 | 768x1024 | Grade sem rolagem lateral |
| CT05 | Projetor | manual | CA05 | 1920x1080 em sala | Aprovação do PO |
| CT06 | Tabela em cartões | manual | CA06 | 360px em Histórico/Resultados/Admin | Cartões rotulados |
| CT07 | Reflow e zoom | manual | CA07 | 320px e zoom 200% | Sem corte |
| CT08 | Regressão projetor e impressão | manual | CA08 | 1366x768 e imprimir resultados | Igual ou melhor |

## Registro da implementação (2026-12-25)

- **Componentes:** `PageShell` e `PageHeader` em `apps/lousa-viva/src/components/ui/`; larguras em `tailwind.config.ts`; teste em `src/__tests__/page-structure.test.ts`.
- **Conferido no navegador, sem Firebase e com dados de exemplo:** Início, Histórico, Login, Resultados, Lobby e Arena, em tamanhos entre 320px e 1920px (não todas as telas em todos os tamanhos).
- **Falta conferir:** Dashboard, Admin e concluir cadastro no navegador; zoom de 200% (CA07); aparelho com notch (CA02); impressão dos resultados (CA08); leitura do fundo da sala no projetor (CA05); jogos além da Batalha de Equipes em 1920x1080.
- **Tabelas (RF05):** só Resultados tem tabela; Histórico e Admin já usam listas.

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/app/globals.css`, `apps/lousa-viva/src/components/`
- Protótipo / mockup: `docs/mockups/estrutura-de-pagina.html` (aprovado em 2026-12-25)
- Discussões relacionadas: `SDD/DONE/2026-12-15_otimizacao-dispositivos-moveis-frontend.md`, `SDD/DONE/2026-12-23_ui-ux-cabecalho-home-e-caminho-do-aluno.md`, `SDD/DONE/2026-12-23_ui-lobby-e-arena.md`
- Referências de design: [awesome-design-systems](https://github.com/alexpate/awesome-design-systems) (ex.: Atlassian, USWDS, DSFR para grades e cabeçalhos); [documentação do SearXNG](https://docs.searxng.org/) (opção `center_alignment`, que só altera o layout de desktop, a partir do ponto de quebra de tablet)
- Requisitos originais: pedido de 2026-12-24 — melhoria e padronização da interface web (desktop e mobile)
- Issue / PR relacionado: preencher após abrir o PR
