# [UI] Estados de tela padronizados (carregando, vazio, erro) e guia de voz e tom

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** PO · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-25

## Detalhes da Atividade

- **O que precisa ser feito:** criar componentes comuns para carregando, vazio, erro, sucesso e sem conexão, e um guia de escrita para os textos em pt-BR e en-US.
- **Problema e evidência:** o carregamento é montado em cada tela (`progress.loading-spinner` em várias, esqueleto com `animate-pulse` no início, `animate-spin` no botão); estados de erro em tela cheia são repetidos em Lobby, Arena, Resultados e Admin; a grafia varia (ex.: rótulo de topo em maiúsculas no login e não em `/j`); há símbolos de texto usados como ícone (`☰`, `✓`, `✕`, `★`); não há guia de escrita.
- **Impacto de não fazer:** o usuário não sabe se deve esperar, tentar de novo ou voltar; textos novos saem em tons diferentes.
- **Para quem é destinado:** professor e aluno; quem escreve textos de interface.
- **História de usuário:** Como aluno, quero entender o que está acontecendo e o que fazer quando algo falha, para não ficar parado.
- **Como saberemos que deu certo:** 100% dos estados de erro com uma ação de saída; guia aprovado e aplicado aos dicionários.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|---|---|---|---|
| RF01 | Componentes `LoadingState`, `EmptyState` e `ErrorState` (título, explicação, ação) | P0 | CA01, CA02, CA03 |
| RF02 | Aviso de conexão perdida e restabelecida nas telas ao vivo | P1 | CA04 |
| RF03 | Guia `docs/voz-e-tom.md`: tratamento, maiúsculas, verbos de botão, mensagens de erro e glossário (baralho, sala, PIN, dinâmica) | P0 | CA05 |
| RF04 | Revisar `lib/i18n/pt-br.ts` e `en-us.ts` conforme o guia | P1 | CA06 |
| RF05 | Trocar símbolos de texto usados como ícone por `UiIcons` | P1 | CA07 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|---|---|---|---|
| RNF01 | Indicador só aparece após ~300ms e não causa salto de layout | P1 | CA08 |
| RNF02 | Mensagens sem detalhe técnico interno (pilha, código do provedor); `pnpm typecheck`, `pnpm lint`, `pnpm test` e `pnpm --filter @lousa-viva/web build:static` com 0 erros | P0 | CA09 |

### Dependências técnicas

- SDD `2026-12-24_ui-fundacao-design-tokens.md`
- `app/error.tsx`, `app/loading.tsx`, `app/not-found.tsx`, `components/ui/UiIcons.tsx` em `apps/lousa-viva/src`

### Recursos necessários

- Revisão dos textos pelo PO (pt-BR) e por alguém com bom inglês

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que uma tela busca dados, quando a espera passa de ~300ms, então aparece o mesmo indicador, com nome acessível.
- [x] **CA02:** Dado que não há salas, baralhos ou histórico, quando a lista é exibida, então há explicação e a próxima ação sugerida.
- [x] **CA03:** Dado que uma requisição falha, quando o erro é exibido, então há texto compreensível e um botão para tentar de novo ou voltar.
- [x] **CA04:** Dado que o aparelho do aluno perde a rede numa partida, quando a conexão cai e volta, então um aviso aparece, some e a resposta já enviada não é duplicada.
- [x] **CA05:** Dado que alguém vai escrever um texto novo, quando consulta o guia, então encontra regra e exemplo para botão, erro e estado vazio.
- [x] **CA06:** Dado que os dicionários foram revisados, quando o glossário é conferido, então cada conceito usa um único termo por idioma e as chaves continuam iguais nos dois.
- [x] **CA07:** Dado que um ícone era um caractere (`☰`, `✓`, `✕`, `★`), quando a tela é exibida, então é um ícone vetorial com o mesmo significado e nome acessível quando necessário.
- [x] **CA08:** Dado que a resposta chega em menos de 300ms, quando a tela carrega, então não há indicador piscando nem salto de layout.
- [x] **CA09:** Dado que o servidor retorna erro interno, quando a mensagem é exibida, então não mostra pilha, chave ou nome de provedor.

### Validação (2026-12-25)

Feita com o Firebase emulado e dados de teste, nos temas claro e escuro, em pt-BR e en-US, em 375x812 e 1920x1080. `pnpm typecheck`, `pnpm lint`, `pnpm test` (392 testes no app) e `build:static` com 0 erros.

| Teste | Resultado |
|---|---|
| CT01 | Mesmo indicador, com nome acessível, no histórico com o banco pausado. As demais telas usam o mesmo componente. |
| CT02 | Passa em teste. No navegador: salas, histórico, dashboard e filtro sem resultado. |
| CT03 | Com o banco pausado, início e histórico mostram "Tentar de novo". No início, o botão recarregou os baralhos quando o banco voltou. |
| CT04 | Queda simulada numa partida: aviso âmbar, resposta marcada durante a queda, aviso verde que some em 3 s e uma única resposta gravada. |
| CT05 | Guia e glossário aprovados pelo PO em 2026-12-24. |
| CT06 a CT09 | Passam em `screen-states.test.ts`. |

**Corrigido na validação:** sem conexão, o Firestore devolve lista vazia em vez de erro, e a tela diria "nenhum baralho salvo" a quem tem baralhos. `assertListReachedServer` agora transforma isso em erro.

**Não testado:** modo avião em aparelho físico, leitor de tela real, projetor e lousa de toque. Os textos em inglês não passaram por alguém fluente.

**Fica para o SDD de estrutura de página:** em 375px, a lousa ao vivo (603px) e o resultado da partida (420px) rolam para o lado.

## O que a atividade não inclui

- Modo offline de partidas: motivo: complexo demais agora
- Textos de e-mail: motivo: tratados em SDD de convite
- Animações de celebração: motivo: escopo de movimento

### Considerado para o futuro (P2)

- Notificações temporárias com desfazer
- Ilustrações para estados vazios

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|---|---|---|---|---|
| D01 | O tom com o aluno é mais informal que com o professor? | PO / design | Sim, para o RF03 | Sim, mais informal com o aluno; tratamento por "você" para os dois | 2026-12-24 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---|---|---|---|---|
| CT01 | Indicador comum | manual | CA01 | Rede lenta em cada tela | Mesmo componente |
| CT02 | Listas vazias | unit | CA02 | Renderizar sem dados | Texto e ação |
| CT03 | Falha de rede | manual | CA03 | Bloquear requisições | Ação de saída |
| CT04 | Queda na partida | manual | CA04 | Modo avião e voltar | Aviso; sem duplicar |
| CT05 | Guia | manual | CA05 | Revisão do PO | Aprovado |
| CT06 | Dicionários | unit | CA06 | Teste de chaves e de termos proibidos | Passa |
| CT07 | Ícones | unit | CA07 | Varrer símbolos em `.tsx` | Nenhum como ícone |
| CT08 | Resposta rápida | unit | CA08 | Temporizadores falsos < 300ms | Sem indicador |
| CT09 | Erro interno | unit | CA09 | Simular 500 com detalhe | Detalhe não exibido |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/lib/i18n/pt-br.ts`, `apps/lousa-viva/src/lib/i18n/en-us.ts`, `apps/lousa-viva/src/components/ui/UiIcons.tsx`
- Protótipo / mockup: [`docs/mockups/estados-de-tela.html`](../../docs/mockups/estados-de-tela.html), aprovado pelo PO em 2026-12-24
- Discussões relacionadas: `SDD/DONE/2026-12-23_ui-ux-cabecalho-home-e-caminho-do-aluno.md`, `SDD/DONE/2026-12-22_frontend-consistencia-telas-de-jogo.md`
- Referências de design: [awesome-design-systems](https://github.com/alexpate/awesome-design-systems) (voz e tom: [Mailchimp](https://styleguide.mailchimp.com/), [NHS](https://service-manual.nhs.uk/), Shopify Polaris, Atlassian); [awesome-ux-ui](https://github.com/devigor/awesome-ux-ui) (bibliografia geral de UX em pt-BR, ex.: o livro *Não Me Faça Pensar*; não traz guias de acessibilidade nem de componentes)
- Requisitos originais: pedido de 2026-12-24 — melhoria e padronização da interface web (desktop e mobile)
- Issue / PR relacionado: [PR 26](https://github.com/nfbrentano/AulaPlay/pull/26)
