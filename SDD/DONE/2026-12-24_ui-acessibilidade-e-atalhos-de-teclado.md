# [UI] Acessibilidade WCAG 2.2 AA e atalhos de teclado descobríveis

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-26
> **Nota de conclusão:** Revalidada em 2026-12-26: `accessibility-shortcuts.test.ts` (6/6), `arena-accessibility.test.ts`, `typecheck`, `lint`, 501 testes unitários e `build:static` passaram com 0 erros. Itens diferidos para `SDD/2026-12-25_chore-validacao-manual-das-features.md`: leitor de tela real (`CA04`, `CA07`, `CA13` / `CT08`, `CT09`), auditoria `axe` na tela do aluno e sala ao vivo (`CA01`, `CA14` / `CT10`), fluxo completo de importação só por teclado (`CA08` / `CT10`) e contraste no hover. A checagem de navegador local ficou bloqueada por permissão do macOS no Chrome DevTools (`EPERM`).

> **Nota de implementação (2026-12-25):** RF02–RF10 implementados e conferidos no navegador local, sem Firebase (ver "Reauditoria" no relatório). Faltam: leitor de tela (CA04, CA07, CA13), tela do aluno e sala ao vivo (CA01), importar só pelo teclado (CA08), contraste com o ponteiro sobre os botões (CA14) e descrição do conteúdo das imagens das perguntas (CA07). A ajuda de atalhos fica na Arena, única tela com atalhos próprios. O painel e o link "pular" usam componentes já aprovados; não houve mockup.

## Detalhes da Atividade

- **O que precisa ser feito:** auditar as rotas contra WCAG 2.2 AA, corrigir os desvios, padronizar foco e anúncios e mostrar uma ajuda com os atalhos de cada tela.
- **Problema e evidência:** auditoria de 2026-12-24 (`docs/auditoria-acessibilidade-2026-12-24.md`): na Arena, a barra de espaço pausa o jogo mesmo com o foco em outro botão; 20 campos de alternativa sem rótulo na revisão de perguntas; atalhos de uma tecla sem como desligar; o mesmo título em todas as rotas; contraste de 3,76:1 e 4,46:1; controle dentro de controle nos Flash Cards; nomes acessíveis diferentes do texto visível.
- **Impacto de não fazer:** pessoas que usam teclado ou leitor de tela ficam de fora; atalhos existentes não são usados.
- **Para quem é destinado:** alunos e professores com deficiência; professor que conduz pelo teclado ou controle de apresentação.
- **História de usuário:** Como professor, quero ver os atalhos da tela atual e operar tudo pelo teclado, para conduzir o jogo sem mouse.
- **Como saberemos que deu certo:** achados A01–A09 do relatório resolvidos, 0 violações críticas ou sérias no axe nas rotas auditadas; fluxo importar → lobby → partida → resultado completo só com teclado.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|---|---|---|---|
| RF01 | Completar o relatório em `docs/` com o que ficou sem auditar (leitor de tela, teclado completo, telas do aluno, sala ao vivo) | P0 | CA01 |
| RF02 | Link "pular para o conteúdo" e anel de foco único baseado em token | P1 | CA02, CA03 |
| RF03 | Anunciar mudanças de fase, resultado de resposta, erros e conexão perdida por `aria-live` | P0 | CA04 |
| RF04 | Painel de atalhos (tecla `?` e item no menu) gerado da mesma fonte que trata as teclas | P1 | CA05, CA06 |
| RF05 | Nome acessível e alternativa textual em ícones, imagens das perguntas e gráfico BNCC | P0 | CA07 |
| RF06 | Espaço e Enter acionam o controle focado; atalhos do jogo só agem quando o foco não está em um controle (A01) | P0 | CA10 |
| RF07 | Opção para desligar os atalhos de uma tecla (A03) | P0 | CA11 |
| RF08 | Título de página próprio por rota (A04) | P0 | CA12 |
| RF09 | Rotular os campos das alternativas e desfazer o controle aninhado dos Flash Cards (A02, A07) | P0 | CA13 |
| RF10 | Corrigir contraste, nomes acessíveis e `aria-label` indevido (A05, A06, A08, A09) | P0 | CA14 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|---|---|---|---|
| RNF01 | WCAG 2.2 AA nas rotas de professor e aluno | P0 | CA01, CA08 |
| RNF02 | Ferramenta de auditoria só como dependência de desenvolvimento; `pnpm typecheck`, `pnpm lint`, `pnpm test` e `pnpm --filter @lousa-viva/web build:static` com 0 erros | P1 | CA09 |

### Dependências técnicas

- SDDs `2026-12-24_ui-fundacao-design-tokens.md` e `2026-12-24_ui-componentes-formulario-e-dialogo.md`
- `mapArenaKeyToCommand` em `apps/lousa-viva/src/lib/game-engine.ts` e `handleArenaKeyPress` em `apps/lousa-viva/src/lib/arena-view-model.ts`

### Recursos necessários

- VoiceOver (macOS/iOS) e TalkBack (Android)
- axe (extensão ou pacote de teste)

## Critérios de Aceitação / Entregas

- [ ] **CA01:** Dado que a auditoria é executada nas rotas listadas no relatório, quando as correções terminam, então não há violação crítica ou séria.
- [x] **CA02:** Dado que o usuário carrega uma página e pressiona Tab, quando o primeiro item recebe foco, então é o link para pular ao conteúdo.
- [x] **CA03:** Dado que o usuário navega por teclado nos dois temas, quando qualquer controle recebe foco, então o anel é visível com contraste >= 3:1.
- [ ] **CA04:** Dado que um aluno usa leitor de tela, quando a fase muda ou a resposta é avaliada, então ouve a mensagem uma única vez, sem precisar mover o foco.
- [x] **CA05:** Dado que o professor está na Arena, quando pressiona `?`, então vê os atalhos válidos para a dinâmica atual e Esc fecha o painel.
- [x] **CA06:** Dado que o foco está em um campo de texto, quando o usuário digita `?`, `m` ou `f`, então o caractere é digitado e nenhum atalho dispara.
- [ ] **CA07:** Dado que há ícone, imagem ou gráfico com informação, quando lido por leitor de tela, então há nome ou texto equivalente; decorativos são ignorados.
- [ ] **CA08:** Dado que o professor usa só o teclado, quando percorre importar, lobby, partida e resultado, então conclui o fluxo sem ficar preso.
- [x] **CA09:** Dado que as correções foram feitas, quando os comandos de verificação rodam, então terminam com 0 erros e os atalhos atuais continuam iguais.
- [x] **CA10:** Dado que o foco está em um botão da Arena, quando o usuário pressiona Espaço ou Enter, então o botão é acionado e o jogo não pausa nem revela.
- [x] **CA11:** Dado que o usuário desligou os atalhos, quando pressiona M, F ou um número, então nada acontece e os botões continuam funcionando.
- [x] **CA12:** Dado que o usuário troca de rota, quando lê o título da aba, então ele identifica a tela (ex.: "Resultados — AulaPlay"), no idioma ativo.
- [ ] **CA13:** Dado que o leitor de tela percorre a revisão de perguntas e os Flash Cards, quando chega a cada controle, então ouve um nome próprio e não há controle dentro de controle.
- [ ] **CA14:** Dado que o axe roda nas telas e estados do relatório, quando as correções terminam, então não há `color-contrast`, `label-content-name-mismatch` nem `aria-prohibited-attr`, inclusive com o ponteiro sobre os botões.

## O que a atividade não inclui

- Certificação formal de acessibilidade: motivo: exige avaliação externa
- Narração em áudio das perguntas: motivo: outra iniciativa
- Atalhos configuráveis ou estilo Vim (opção `vim` do SearXNG): motivo: baixo impacto

### Considerado para o futuro (P2)

- Auditoria automática na CI
- Teste com usuários com deficiência

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|---|---|---|---|---|
| D01 | Há exigência legal ou de rede de ensino além de WCAG 2.2 AA (ex.: eMAG)? | PO | Não | Em aberto | — |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---|---|---|---|---|
| CT01 | Auditoria axe | integração | CA01 | Rodar nas rotas | 0 críticas/sérias |
| CT02 | Pular ao conteúdo | manual | CA02 | Carregar e Tab | Link aparece e funciona |
| CT03 | Foco visível | manual | CA03 | Tab por todas as telas | Anel sempre visível |
| CT04 | Anúncios | manual | CA04 | VoiceOver/TalkBack numa partida | Uma mensagem por evento |
| CT05 | Ajuda de atalhos | unit | CA05 | Abrir em cada dinâmica | Lista confere com o mapeamento |
| CT06 | Digitação em campo | unit | CA06 | Eventos com alvo INPUT | Sem ação |
| CT07 | Alternativas textuais | manual | CA07 | Leitor de tela em cartas e gráfico | Informação equivalente |
| CT08 | Só teclado | e2e | CA08 | Fluxo completo | Concluído |
| CT09 | Regressão | integração | CA09 | Verificação e atalhos | 0 erros; iguais |
| CT10 | Espaço no botão focado | unit | CA10 | Evento de teclado com alvo em botão | Sem ação do jogo |
| CT11 | Atalhos desligados | unit | CA11 | Desligar e pressionar M, F, 1 | Sem efeito |
| CT12 | Título por rota | unit | CA12 | Abrir cada rota em pt-BR e en-US | Títulos distintos |
| CT13 | Rótulos e aninhamento | integração | CA13 | axe + leitor de tela | Nomes corretos |
| CT14 | Reauditoria | integração | CA14 | axe nos mesmos estados | 0 ocorrências |

## URL Complementar

- Documentação técnica: `docs/auditoria-acessibilidade-2026-12-24.md`, `apps/lousa-viva/src/lib/game-engine.ts`, `apps/lousa-viva/src/lib/arena-view-model.ts`, `apps/lousa-viva/src/components/ui/ShortcutLabel.tsx`
- Protótipo / mockup: a produzir na fase de revisão, quando a atividade mudar aparência; anexar aqui a opção aprovada
- Discussões relacionadas: `SDD/DONE/2026-12-23_ui-cabo-de-guerra-e-dicas-de-teclado-no-toque.md`
- Referências de design: [WCAG 2.2](https://www.w3.org/TR/WCAG22/) (fonte própria; as três referências pedidas não detalham acessibilidade); [documentação do SearXNG](https://docs.searxng.org/) (opção `hotkeys`); [awesome-design-systems](https://github.com/alexpate/awesome-design-systems) (ex.: USWDS, GOV da França DSFR, NHS para padrões acessíveis)
- Requisitos originais: pedido de 2026-12-24 — melhoria e padronização da interface web (desktop e mobile)
- Issue / PR relacionado: [PR #33](https://github.com/nfbrentano/AulaPlay/pull/33)
