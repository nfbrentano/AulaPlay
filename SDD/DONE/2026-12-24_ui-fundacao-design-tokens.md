# [UI] Fundação do design system: tokens e guia de interface

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-24

## Detalhes da Atividade

- **O que precisa ser feito:** definir um conjunto único de tokens semânticos (cor, tipografia, espaçamento, raio, sombra, camada) para os temas claro e escuro, aplicá-los nos componentes base e documentar o uso em um guia curto no repositório.
- **Problema e evidência:** as cores e formas são escolhidas tela a tela. Medição de 2026-12-24 em `apps/lousa-viva/src`: cerca de 80 cores em hexadecimal escritas em 10 arquivos `.tsx` (só `#162036` aparece 30 vezes); os tokens da Arena existem em duplicidade (`lib/option-palette.ts` e `app/globals.css`); 4 raios de borda usados em larga escala (`rounded-xl` 170, `rounded-lg` 116, `rounded-2xl` 108, `rounded-full` 104); `tailwind.config.ts` com `theme.extend` vazio. A auditoria de 2026-12-24 mediu branco sobre `#059669` em 3,76:1 e sobre `#6366f1` (hover do botão primário) em 4,46:1, abaixo de 4,5:1.
- **Impacto de não fazer:** cada tela nova repete escolhas e diverge; mudar a identidade ou corrigir contraste exige editar dezenas de arquivos.
- **Para quem é destinado:** quem desenvolve a interface; indiretamente professores e alunos.
- **História de usuário:** Como dev, quero nomes de token para cor, texto e forma, para montar telas consistentes sem decidir valores a cada vez.
- **Como saberemos que deu certo:** 0 cores hexadecimais em `.tsx` fora dos arquivos de token e das exceções listadas no guia; 1 única fonte para os tokens da Arena.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|---|---|---|---|
| RF01 | Definir tokens semânticos como variáveis CSS (superfície, texto, texto secundário, borda, primária, sucesso, atenção, erro, foco) para claro e escuro e expô-los no `tailwind.config.ts` | P0 | CA01, CA02 |
| RF02 | Definir escala tipográfica (mínimo de 12px para texto informativo), 3 raios (controle, cartão, pílula), sombras e camadas (`z-index`) | P0 | CA03 |
| RF03 | Unificar os tokens da Arena (`--arena-*` e `ARENA_THEME_TOKENS`) em uma única fonte | P0 | CA04 |
| RF04 | Migrar `components/ui`, as cores hexadecimais dos `.tsx` e os cascos de página para os tokens | P0 | CA02, CA05 |
| RF05 | Escrever `docs/design-system.md` com tokens, quando usar cada componente e exceções permitidas | P1 | CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|---|---|---|---|
| RNF01 | Pares texto/fundo dos tokens com contraste WCAG 2.2 AA (4,5:1 texto normal; 3:1 texto grande e componentes), verificado por teste | P0 | CA07 |
| RNF02 | Sem nova dependência de execução e sem mudança de comportamento; `pnpm typecheck`, `pnpm lint`, `pnpm test` e `pnpm --filter @lousa-viva/web build:static` com 0 erros | P0 | CA08 |

### Dependências técnicas

- `apps/lousa-viva/tailwind.config.ts`, `apps/lousa-viva/src/app/globals.css`, `apps/lousa-viva/src/lib/option-palette.ts`
- Base das demais SDDs de interface de 2026-12-24; recomenda-se implementar primeiro

### Recursos necessários

- Aprovação da paleta pelo PO/design (partindo da atual: índigo, ardósia, esmeralda, âmbar)
- Consulta à documentação de 2 ou 3 design systems da lista (ex.: IBM Carbon, Shopify Polaris, USWDS) para nomear tokens

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o tema claro ou escuro está ativo, quando um componente usa um token semântico, então a cor muda com o tema sem classe `dark:` adicional no componente.
- [x] **CA02:** Dado que a busca por `#[0-9A-Fa-f]{6}` é executada nos `.tsx`, quando a migração termina, então só restam as exceções listadas no guia (ex.: `themeColor`, cores de equipes).
- [x] **CA03:** Dado que um texto informativo é exibido, quando seu tamanho é medido, então é de pelo menos 12px (hoje há usos de `text-[10px]`).
- [x] **CA04:** Dado que um token da Arena é alterado, quando a Arena é aberta nos dois temas, então a mudança aparece em CSS e nos cálculos de contraste a partir do mesmo valor.
- [x] **CA05:** Dado que as alternativas A–D são exibidas, quando a migração termina, então mantêm cor e forma atuais (não dependem só de cor para serem distinguidas).
- [x] **CA06:** Dado que um dev cria uma tela nova, quando consulta `docs/design-system.md`, então encontra o token e o componente para cada caso descrito.
- [x] **CA07:** Dado que os testes rodam, quando um par de tokens fica abaixo do contraste mínimo, então o teste falha apontando o par.
- [x] **CA08:** Dado que a migração foi feita, quando os comandos de verificação rodam, então terminam com 0 erros e uma partida completa roda sem erro no console.

### Registro da validação (2026-12-24)

- Fonte única: `apps/lousa-viva/src/lib/design-tokens.ts`; testes em `src/__tests__/design-tokens.test.ts` (CT02, CT03, CT04, CT05, CT07).
- `pnpm typecheck`, `pnpm lint`, `pnpm test` e `build:static` com 0 erros.
- Navegador: 12 rotas nos dois temas, nos dois idiomas e em 320, 375, 768, 1366 e 1920px, sem rolagem lateral; lobby, revisão de perguntas e as 12 dinâmicas nos dois temas; partida na lousa e partida ao vivo com um aluno, até o resultado, em emuladores locais do Firebase.
- CA06: conferido por quem implementou, com teste de que as classes citadas no guia existem. Falta a leitura por outra pessoa (CT06).
- CA08: a partida na lousa não gerou erro no console. Em `/j/PIN` há um erro de hidratação anterior a esta atividade (o PIN da URL difere do da página estática), a tratar na SDD de preferências (CA08).
- Fica para a SDD de acessibilidade: marcador das lacunas vazias do Anagrama e do Desembaralhar com contraste de 2,45:1.
- Não testado: Crypto Hack em partida, impressão, projetor e celular físicos.

## O que a atividade não inclui

- Nova identidade visual ou logotipo: motivo: decisão de marca, fora deste escopo
- Adotar biblioteca de componentes de terceiros: motivo: complexo demais agora; os tokens não devem impedir
- Redesenhar os palcos dos jogos: motivo: já tratado em SDDs anteriores

### Considerado para o futuro (P2)

- Temas por rede de ensino (white-label)
- Exportar tokens para ferramenta de design

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|---|---|---|---|---|
| D01 | A paleta atual é mantida e apenas nomeada, ou o design quer revisá-la? | PO / design | Não (manter) | Mantida, com os ajustes de contraste, borda de campo e texto mínimo de 12px do mockup aprovado pelo PO | 2026-12-24 |
| D02 | O guia fica só em markdown ou também em uma rota interna de demonstração? | dev | Não (markdown) | Só markdown | 2026-12-24 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---|---|---|---|---|
| CT01 | Troca de tema com componentes migrados | manual | CA01 | Abrir login, `/j` e início nos dois temas | Cores trocam sem resíduo claro no escuro |
| CT02 | Varredura de hexadecimais | unit | CA02 | Teste que lê os `.tsx` | Só exceções listadas |
| CT03 | Tamanho mínimo de texto | unit | CA03 | Varrer classes `text-[9px]`/`[10px]`/`[11px]` | Nenhuma em texto informativo |
| CT04 | Fonte única da Arena | unit | CA04 | Comparar CSS gerado e `ARENA_THEME_TOKENS` | Valores idênticos |
| CT05 | Alternativas preservadas | unit | CA05 | Comparar cor e forma de A–D | Inalteradas |
| CT06 | Guia utilizável | manual | CA06 | Revisor monta um cartão com botão só com o guia | Sem dúvidas sobre token/componente |
| CT07 | Contraste dos tokens | unit | CA07 | Usar `getContrastRatio` em todos os pares | Todos >= mínimo |
| CT08 | Regressão | integração | CA08 | Rodar verificação e uma partida | 0 erros |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/app/globals.css`, `apps/lousa-viva/src/lib/option-palette.ts`, `apps/lousa-viva/tailwind.config.ts`
- Protótipo / mockup: `docs/mockups/paleta-design-tokens.html` (coluna "Proposta" aprovada pelo PO em 2026-12-24)
- Discussões relacionadas: `SDD/DONE/2026-12-15_paleta-cores-foco-engajamento.md`, `SDD/DONE/2026-12-15_modo-escuro-global.md`, `SDD/DONE/2026-12-22_frontend-consistencia-telas-de-jogo.md`
- Referências de design: [awesome-design-systems](https://github.com/alexpate/awesome-design-systems) (lista de design systems com componentes, voz e tom e kits; a lista não informa tokens nem acessibilidade, que devem ser conferidos no site de cada um)
- Requisitos originais: pedido de 2026-12-24 — melhoria e padronização da interface web (desktop e mobile)
- Issue / PR relacionado: preencher após abrir o PR
