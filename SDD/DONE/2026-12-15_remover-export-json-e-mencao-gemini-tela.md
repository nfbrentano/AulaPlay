# [UI] Remover opção "Exportar .aulaplay.json" e menções ao Gemini em tela

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-15 · **Atualizada em:** 2026-12-15

## Detalhes da Atividade

- **O que precisa ser feito:**
  1. Remover o botão/opção **Exportar `.aulaplay.json`** das telas do professor (`LauncherClient`, `LobbyClient` e `QuestionReviewDrawer`), simplificando os textos de importação para `.json`.
  2. Remover das telas e mensagens exibidas ao professor durante o carregamento/geração de perguntas qualquer menção ao provedor/modelo (`Gemini`, `gemini-*`, `aiKey.model`).
- **Problema e evidência:**
  - Solicitação direta do usuário em 2026-12-15: *"Exportar .aulaplay.json — Tirar essa opção, remover também o momento que cita que está pesquisando com gemini em tela"*.
  - Auditoria no código encontrou:
    - Botão `Exportar .aulaplay.json` exposto em `LauncherClient.tsx` (lista *Meus baralhos recentes*), `LobbyClient.tsx` (cabeçalho) e `QuestionReviewDrawer.tsx` (cabeçalho do editor).
    - Mensagens de carregamento exibindo `${aiKey.model}` (ex.: `(gemini-3.5-flash-lite)`) em `LauncherClient.tsx:431, 465, 476` e `LaunchClient.tsx:714`, além de referências nominais a `Gemini` em avisos/erros ao professor em `ResultsClient.tsx:249` e `client-ingest.ts:37, 242, 671, 674, 692, 959`.
- **Impacto de não fazer:** A interface exibe opções avançadas desnecessárias (`Exportar .aulaplay.json`) e expõe detalhes internos de provedor/modelo de IA para o professor durante o uso em sala de aula.
- **Para quem é destinado:** Professores utilizando o AulaPlay em sala de aula ou preparando jogos.
- **História de usuário:** Como professor usando o AulaPlay, quero uma interface limpa sem botões de exportação `.aulaplay.json` e com mensagens de carregamento neutras, sem citar o modelo ou serviço Gemini na tela.
- **Como saberemos que deu certo:**
  - `0` ocorrências do botão/texto `Exportar .aulaplay.json` nos componentes de interface.
  - `0` exibições de `aiKey.model` ou `Gemini` nas telas/mensagens do fluxo do professor (`LauncherClient`, `LaunchClient`, `LobbyClient`, `ResultsClient`, `client-ingest.ts`).
  - `pnpm -r typecheck`, `pnpm -r lint`, `pnpm -r test`, `build:static` e `scan-static-secrets.mjs` passando sem erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Remoção da opção `Exportar .aulaplay.json`:** remover os botões `Exportar .aulaplay.json` de `LauncherClient.tsx`, `LobbyClient.tsx` e `QuestionReviewDrawer.tsx` (e a prop `onExportDeck` / imports não utilizados), mantendo compatibilidade passiva para leitura de `.json` importados se necessário. | P0 | CA01 |
| RF02 | **Remoção de menções a `Gemini` e `aiKey.model` em tela:** substituir mensagens de carregamento e erro voltadas ao professor em `LauncherClient.tsx`, `LaunchClient.tsx`, `ResultsClient.tsx` e `client-ingest.ts` por textos neutros (ex.: `"Lendo slides e gerando N perguntas..."`, `"Extraindo perguntas e montando o jogo..."`, `"Analisando slides e montando o Lobby..."`, `"serviço de IA"` / `"chave de IA"`). | P0 | CA02 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Zero regressão funcional e testes atualizados:** manter toda a ingestão multimodal, extração, salvamento no Firestore e fluxo de reforço funcionando normalmente, com verificação automatizada de regressão e build estático limpo. | P0 | CA03 |

### Dependências técnicas

- `apps/lousa-viva/src/components/{LauncherClient.tsx,LobbyClient.tsx,QuestionReviewDrawer.tsx,LaunchClient.tsx,ResultsClient.tsx}`
- `apps/lousa-viva/src/lib/client-ingest.ts`
- `apps/lousa-viva/src/__tests__/arena-accessibility.test.ts`

### Recursos necessários

- Node 20+ / `corepack pnpm` e Firebase CLI.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o professor acessando Home (`/`), Lobby (`/lobby/[sessionId]`) ou Editor do Baralho (`QuestionReviewDrawer`), então nenhum botão ou opção `Exportar .aulaplay.json` é exibido na interface.
- [x] **CA02:** Dado o professor importando imagens, documentos ou abrindo slides pela extensão/reforço, quando a tela exibe status de processamento ou mensagens de orientação/erro, então não exibe `${aiKey.model}` nem o nome `Gemini` nas mensagens ao professor.
- [x] **CA03:** Testes automatizados validam a ausência de `Exportar .aulaplay.json` e de citações a `Gemini`/`aiKey.model` nas telas do professor, e `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs` passam com exit code `0`.

## O que a atividade não inclui

- Remoção da configuração técnica do provedor/modelo no painel administrativo (`/admin`) nem dos nomes de funções internas de backend: motivo: o painel `/admin` é restrito ao administrador para cadastrar a chave de API e o backend não exibe texto em tela.

### Considerado para o futuro (P2)

- N/A.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | N/A | Dev | Não | Escopo direto na UI do professor. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Ausência do botão `Exportar .aulaplay.json` na UI | unit | CA01 | Inspecionar `LauncherClient`, `LobbyClient` e `QuestionReviewDrawer`. | Nenhuma ocorrência de `Exportar .aulaplay.json` ou `onExportDeck`. |
| CT02 | Ausência de `Gemini` / `aiKey.model` nas telas e mensagens do professor | unit | CA02 | Inspecionar `LauncherClient`, `LaunchClient`, `ResultsClient` e mensagens de usuário em `client-ingest.ts`. | Mensagens neutras sem citar `Gemini` ou `${aiKey.model}`. |
| CT03 | Pipeline completo e export estático | CI / CLI | CA03 | Executar `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs`. | Todos passam com exit code `0`. |

## URL Complementar

- Componentes alterados: [LauncherClient.tsx](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/components/LauncherClient.tsx), [LobbyClient.tsx](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/components/LobbyClient.tsx), [QuestionReviewDrawer.tsx](file:///Users/natanaelfernandogattibrentano/stacy-addons/apps/lousa-viva/src/components/QuestionReviewDrawer.tsx)
