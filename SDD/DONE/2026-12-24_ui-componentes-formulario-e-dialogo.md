# [UI] Componentes padronizados de formulário, botão e diálogo

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-25
> **Teste no emulador (2026-12-25):** Build estático do código da `main` (sem o PR 26), Firebase emulado, navegador do computador; celular emulado em 375x812. CA07: nas telas medidas (PIN, login, conclusão de cadastro, início, lobby e administração), os campos de texto têm fonte de 16px e 44px de altura. Ausência de zoom ao focar confirmada num iPhone em 2026-12-25.

## Detalhes da Atividade

- **O que precisa ser feito:** criar componentes base de campo (rótulo, ajuda, erro), seleção e diálogo, e migrar para eles e para o `GameButton` os controles hoje escritos à mão.
- **Problema e evidência:** em 2026-12-24 há 162 usos de `GameButton` e 95 `<button>` crus em 24 arquivos (19 em `AdminClient`, 17 em `QrLiveArenaClient`); 33 `<input>`, 7 `<select>` e 2 `<textarea>` sem componente comum, cada um com classes próprias; há `<dialog>` nativo em parte das telas, mas `DeckTranslationModal` e o modal de QR Code de `QrLiveArenaClient` são `div` com `role="dialog"`, sem tratamento de Esc nem de foco; a auditoria de 2026-12-24 achou 20 campos de alternativa sem rótulo na revisão de perguntas (o drawer em si devolve o foco corretamente).
- **Impacto de não fazer:** teclado e leitor de tela escapam para trás de modais; estados de erro, foco e carregamento variam entre telas.
- **Para quem é destinado:** professores (formulários e revisão), alunos (PIN e apelido) e quem desenvolve.
- **História de usuário:** Como professor, quero que campos, botões e janelas se comportem sempre igual, para não reaprender a cada tela.
- **Como saberemos que deu certo:** 100% dos modais com foco preso, Esc e retorno de foco; `<button>` cru apenas em exceções documentadas (peças de jogo); 0 campo sem rótulo associado.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|---|---|---|---|
| RF01 | Componente `Field` (rótulo, controle, ajuda, erro ligados por `id`/`aria-describedby`) para texto, senha, seleção, área de texto e arquivo | P0 | CA01, CA02 |
| RF02 | Componente `Dialog` sobre `<dialog>` + `useAccessibleDialog`, com título, corpo rolável e rodapé de ações; em telas < 640px abre como folha inferior | P0 | CA03, CA04 |
| RF03 | Migrar todos os modais para `Dialog`, incluindo tradução de baralho e QR Code | P0 | CA03 |
| RF04 | Migrar botões de ação para `GameButton`, mantendo crus só os que são peça de jogo | P1 | CA05 |
| RF05 | Padronizar ações destrutivas (excluir, encerrar) com confirmação em `Dialog` | P1 | CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|---|---|---|---|
| RNF01 | Alvo de toque >= 44px, fonte >= 16px em campos no celular e foco visível | P0 | CA07 |
| RNF02 | Textos em `lib/i18n` (pt-BR e en-US); sem mudança de validações, limites ou envio; `pnpm typecheck`, `pnpm lint`, `pnpm test` e `pnpm --filter @lousa-viva/web build:static` com 0 erros | P0 | CA08 |

### Dependências técnicas

- SDD `2026-12-24_ui-fundacao-design-tokens.md` (tokens)
- `apps/lousa-viva/src/components/ui/GameButton.tsx`, `apps/lousa-viva/src/lib/use-accessible-dialog.ts`

### Recursos necessários

- Acesso de professor de teste para percorrer as telas autenticadas

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que um campo tem erro, quando o erro aparece, então o texto fica visível junto ao campo e é anunciado por leitor de tela como descrição do campo.
- [x] **CA02:** Dado que qualquer formulário está aberto, quando o usuário clica no rótulo, então o controle correspondente recebe foco.
- [x] **CA03:** Dado que um modal está aberto, quando o usuário usa Tab e depois Esc, então o foco não sai do modal, ele fecha e o foco volta ao botão que o abriu.
- [x] **CA04:** Dado que a tela tem 360px de largura, quando um modal com conteúdo longo abre, então ele sobe de baixo, o corpo rola e as ações ficam visíveis.
- [x] **CA05:** Dado que a migração terminou, quando os `<button>` são listados, então cada um restante consta como exceção no guia.
- [x] **CA06:** Dado que o usuário aciona uma ação destrutiva, quando cancela a confirmação, então nada é apagado nem encerrado.
- [x] **CA07:** Dado que o aparelho é de toque, quando o usuário foca um campo, então o navegador não aplica zoom automático e o alvo tem ao menos 44px.
- [x] **CA08:** Dado que o idioma é en-US, quando os formulários e modais são percorridos, então não há texto em português e as validações são as mesmas de antes.

### Validação (2026-12-24)

- Comandos: `pnpm typecheck`, `pnpm lint`, `pnpm test` (360 testes no app) e `build:static` com 0 erros.
- Navegador, com banco local de teste: login, cadastro por convite, tela inicial, lobby, revisão, admin, sala ao vivo com um aluno, resultados, histórico e dashboard. Contraste medido nos dois temas; textos em inglês percorridos na tela inicial, lobby, admin, lousa e aluno; larguras de 360, 375, 768 e 1280px.
- Janelas testadas com abrir, fechar e volta do foco: tradução (idioma e prévia, com resposta de IA simulada), revisão, QR Code, encerrar partida, voltar ao lobby, respostas incompletas, sair do jogo, carta da memória, revisão de erros e as confirmações de exclusão e encerramento. Tab e Esc por teclado foram usados em parte delas; todas usam o mesmo componente.
- **CA07:** campos medidos com 16px e 44px; em 2026-12-25 o autor testou num iPhone, na pré-visualização do PR 28, e não houve zoom ao focar. O PR 28 corrigiu o campo de nome da escola, que caía para 14px a partir de 640px de largura.
- Não testado: leitor de tela real, lousa de toque, projetor e janela de imagem ampliada da pergunta com imagem.

## O que a atividade não inclui

- Novos campos ou regras de negócio: motivo: escopo de padronização
- Divisão dos arquivos grandes (`LobbyClient`, `LauncherClient`) além do necessário: motivo: refatoração própria

### Considerado para o futuro (P2)

- Notificações temporárias (toast) compartilhadas
- Testes visuais dos componentes

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|---|---|---|---|---|
| D01 | Quais ações destrutivas hoje sem confirmação devem passar a pedir uma? | PO | Não (excluir e encerrar) | Excluir aula salva, pasta, chave de IA e pergunta na revisão; encerrar sala pela lista de salas. Desativar professor ou escola continua direto (reversível) | 2026-12-24 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---|---|---|---|---|
| CT01 | Erro associado ao campo | unit | CA01 | Renderizar `Field` com erro | `aria-describedby` aponta para o erro |
| CT02 | Rótulo foca controle | unit | CA02 | Verificar `for`/`id` em cada tipo | Associação presente |
| CT03 | Teclado no modal | manual | CA03 | Abrir tradução e QR Code, usar Tab e Esc | Foco preso e devolvido |
| CT04 | Folha inferior | manual | CA04 | 360x740, abrir revisão e tradução | Ações visíveis, corpo rola |
| CT05 | Botões crus restantes | unit | CA05 | Teste que lista `<button>` por arquivo | Só exceções |
| CT06 | Cancelar exclusão | manual | CA06 | Excluir baralho e cancelar | Baralho permanece |
| CT07 | Campo no celular | manual | CA07 | iPhone ou emulador, focar PIN e e-mail | Sem zoom; alvo >= 44px |
| CT08 | Idioma e regressão | integração | CA08 | en-US + comandos de verificação | Sem texto pt; 0 erros |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/components/ui/GameButton.tsx`, `apps/lousa-viva/src/lib/use-accessible-dialog.ts`, `apps/lousa-viva/src/components/DeckTranslationModal.tsx`, `apps/lousa-viva/src/components/QrLiveArenaClient.tsx`
- Protótipo / mockup: `docs/mockups/formulario-e-dialogo.html` (aprovado pelo PO em 2026-12-24)
- Discussões relacionadas: `SDD/DONE/2026-12-22_frontend-botoes-padronizados-e-icones-por-jogo.md`, `SDD/DONE/2026-12-15_fix-fechar-drawer-revisao-dialog.md`
- Referências de design: [awesome-design-systems](https://github.com/alexpate/awesome-design-systems) (ex.: GitLab Pajamas, AWS Cloudscape, USWDS para anatomia de campo e modal)
- Requisitos originais: pedido de 2026-12-24 — melhoria e padronização da interface web (desktop e mobile)
- Issue / PR relacionado: [PR 22](https://github.com/nfbrentano/AulaPlay/pull/22) (implementação) e [PR 28](https://github.com/nfbrentano/AulaPlay/pull/28) (correção do CA07)
