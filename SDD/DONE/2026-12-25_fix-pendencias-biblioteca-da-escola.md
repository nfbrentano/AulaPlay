# [FIX] Pendências de código, testes e documentação da Biblioteca da escola

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-25 · **Atualizada em:** 2026-12-25
> **Nota de conclusão:** `typecheck` e 491 testes unitários passaram no agente; regras do Firestore e suíte do emulador (incluindo 200 publicações e reenvio de aviso após troca de título) foram executadas localmente pelo usuário. A saída bruta do emulador não foi anexada. Pendências manuais/produção seguem em `SDD/2026-12-25_chore-validacao-manual-das-features.md` (CT11, CT14–CT17, CT32).

## Detalhes da Atividade

- **O que precisa ser feito:** Corrigir as lacunas de código encontradas na auditoria da `origin/main` (`ef127fe`) contra `SDD/2026-12-24_feat-biblioteca-da-escola.md`, ampliar a cobertura automatizada (incluindo o CT06 com 200 publicações no emulador) e atualizar a documentação da especificação original.
- **Problema e evidência:**
  - **Imagens ocultas sem identificação (CA07 / RF04):** `countHiddenImages` em `apps/lousa-viva/src/lib/library-publication.ts` retorna apenas o total; o diálogo de publicação não informa quais perguntas têm imagem que não aparecerá para os colegas.
  - **Rollback silencioso na exclusão de conta (RF17 / CA23):** em `apps/lousa-viva/src/components/AdminClient.tsx`, se `deleteTeacherAccountAsAdmin` falha, `restoreName?.().catch(() => {})` ignora falhas ao restaurar nomes ou remover o marcador `removedAuthors/{uid}`.
  - **Regra de pergunta incompleta duplicada (RF16 / CA22):** `library-publication.ts` não reutiliza `getQuestionIssues` de `apps/lousa-viva/src/lib/question-rules.ts` (entregue no PR #36).
  - **Alvo de toque menor que 44 px nas abas da administração (RNF07 / CA21):** os botões `role="tab"` em `AdminClient.tsx` usam `py-2 text-sm` sem `min-h-[44px]`.
  - **Reenvio de aviso após troca de título (RF14 / CA18):** `reportProblem` em `apps/lousa-viva/src/lib/library-moderation.ts` envia o `title` carregado na tela; se o autor renomear o jogo antes do reenvio, `firestore.rules` recusa a escrita (`data.title == get(...).data.title`).
  - **Busca sem resultado sem ação de limpeza (RF10 / CA14):** em `apps/lousa-viva/src/components/LibraryClient.tsx`, quando não há correspondência após varrer a biblioteca, aparece apenas a linha de status, sem bloco de estado vazio nem botão "Limpar filtros".
  - **Cobertura do CT06 no emulador:** `school-library.emulator.test.ts` testa paginação com 21 jogos e não testa busca/filtros combinados com 200 publicações.
  - **SDD original desatualizado:** `SDD/2026-12-24_feat-biblioteca-da-escola.md` ainda consta como `Em revisão`, com todos os CAs desmarcados e sem links dos PRs #29, #31, #35, #38 e #41.
- **Impacto de não fazer:** O professor não sabe qual pergunta corrigir quando há imagem bloqueada; uma falha de rede no rollback pode deixar o nome de um professor removido indevidamente; reenviar aviso após renomeação falha com erro genérico; abas do admin ficam abaixo do alvo de 44 px; e a especificação não reflete o estado real do código.
- **Para quem é destinado:** Professores que publicam/buscam jogos na biblioteca, administrador geral e equipe de manutenção.
- **História de usuário:** Como professor ou administrador, quero ver exatamente quais imagens serão ocultas, conseguir reenviar avisos mesmo após troca de título, limpar filtros rapidamente e ter retorno claro se o rollback de exclusão falhar.
- **Como saberemos que deu certo:** 0 erros em `typecheck`, `test` unitários, `test-firestore-rules.mjs` e `school-library.emulator.test.ts` (incluindo 200 publicações no CT06).

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Na tela de publicação, listar os números (1-based) das perguntas cujas imagens não aparecerão para os colegas, além da quantidade | P0 | CA01 |
| RF02 | Reutilizar `getQuestionIssues` de `question-rules.ts` na validação de publicação (`library-publication.ts`), sem duplicar avisos para a mesma pergunta | P0 | CA02 |
| RF03 | Garantir `min-h-[44px]` nas abas `role="tab"` da administração (`AdminClient.tsx`) | P0 | CA03 |
| RF04 | Em `reportProblem`, ler o cartão atual dentro da transação para enviar o título vigente da publicação ao criar ou atualizar um aviso (e recusar se o jogo não existir) | P0 | CA04 |
| RF05 | Em `removeAuthorName` (`undo`) e `AdminClient.tsx`, tentar restaurar todos os nomes mesmo se uma atualização falhar, propagar erros do rollback e avisar o administrador em pt-BR e en-US | P0 | CA05 |
| RF06 | Em `LibraryClient.tsx`, exibir botão "Limpar filtros" quando houver filtros ativos e um estado vazio claro quando a busca terminar sem resultados | P1 | CA06 |
| RF07 | Ampliar `school-library.emulator.test.ts` para cobrir o CT06 com 200 publicações (ordenações sem duplicação e sem `gameDeckJson`, e busca combinada encontrando o item mais antigo) | P1 | CA07 |
| RF08 | Atualizar `SDD/2026-12-24_feat-biblioteca-da-escola.md` com o status atual, CAs validados por teste automatizado, pendências manuais/D01 e links dos PRs #29, #31, #35, #38 e #41 | P1 | CA08 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Não altera `firestore.rules`, `firestore.indexes.json` nem Cloud Functions | P0 | CA04, CA05 |
| RNF02 | Textos novos disponíveis em pt-BR e en-US | P0 | CA01, CA05, CA06 |
| RNF03 | Não altera o comportamento de quem não usa a biblioteca | P0 | CA02, CA03 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/library-publication.ts` e `apps/lousa-viva/src/lib/question-rules.ts`
- `apps/lousa-viva/src/components/DeckLibrary.tsx`
- `apps/lousa-viva/src/lib/library-moderation.ts`
- `apps/lousa-viva/src/components/AdminClient.tsx`
- `apps/lousa-viva/src/components/LibraryClient.tsx`
- `apps/lousa-viva/src/lib/i18n/pt-br.ts` e `apps/lousa-viva/src/lib/i18n/en-us.ts`
- `apps/lousa-viva/src/__tests__/library-publication.test.ts` e `apps/lousa-viva/src/__tests__/school-library.emulator.test.ts`

### Recursos necessários

- Emulador local do Firestore (`cloud-firestore-emulator-v1.22.0.jar`) com Java 21

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que um jogo tem imagens externas ou `blob:` nas perguntas 2 e 5 (e `data:` na 1), quando abro o diálogo de publicação, então vejo a contagem e que as perguntas 2 e 5 terão imagem oculta para os colegas.
- [x] **CA02:** Dado que uma pergunta está sem enunciado, com alternativa vazia, sem resposta certa ou com texto padrão do app, quando valido para publicação, então `getPublishIssues` reutiliza `getQuestionIssues` e retorna cada problema sem duplicação.
- [x] **CA03:** Dado que abro a administração em pt-BR ou en-US, quando inspeciono as abas `role="tab"`, então cada aba tem altura mínima de 44 px (`min-h-[44px]`).
- [x] **CA04:** Dado que um autor renomeou o jogo enquanto a lista do colega estava aberta, quando o colega envia ou atualiza um aviso de problema, então o aviso usa o título atual da publicação e é salvo sem erro; se a publicação foi retirada, o aviso falha.
- [x] **CA05:** Dado que `deleteTeacherAccountAsAdmin` falha após `removeAuthorName`, quando o rollback também falha ao restaurar um nome ou remover o marcador, então todos os itens possíveis são tentados e o administrador vê o alerta de falha no rollback em vez de erro silencioso.
- [x] **CA06:** Dado que aplico filtros na biblioteca e toda a biblioteca é verificada sem resultados, quando olho a tela, então vejo o estado vazio com a confirmação e um botão "Limpar filtros" que restaura a listagem.
- [x] **CA07:** Dado que uma escola tem 200 publicações no emulador, quando percorro cada ordenação e aplico busca combinada por título, disciplina sem acento, ano e código BNCC, então todos os 200 jogos são paginados sem repetição nem `gameDeckJson`, e o jogo mais antigo é encontrado.
- [x] **CA08:** Dado que reviso `SDD/2026-12-24_feat-biblioteca-da-escola.md`, quando abro o arquivo, então status, CAs comprovados, pendências manuais/D01 e PRs #29, #31, #35, #38 e #41 estão atualizados.

## O que a atividade não inclui

- Publicar ou implementar a Cloud Function `deleteTeacherAccount`: motivo: depende do plano/habilitação de API no projeto `aulaplay-web` (CT17 / D01).
- Executar validação manual em produção e com leitor de tela real (VoiceOver/TalkBack/NVDA): motivo: fora do ambiente local; segue em `SDD/2026-12-25_chore-validacao-manual-das-features.md`.
- Alterar rótulos de "Salvar alterações"/"Substituir" no lobby ou criar baralho em modo API: motivo: fluxo atual já garante novo `deckId` sem tocar no jogo do colega; mudar `DeckTranslationModal` e `QuestionReviewDrawer` afetaria outros fluxos fora deste `[FIX]`.
- Alterar `firestore.rules` para `150000` -> `145000` ou validação de itens de `bnccCodes`: motivo: margem de 5.000 caracteres é intencional e evita deploy desnecessário de regras.

### Considerado para o futuro (P2)

- Validação de endereço de imagem em tempo real e hospedagem própria de imagens nas perguntas.
- Botão específico de salvar como nova cópia para jogos abertos diretamente pela biblioteca no lobby.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Qual texto final deve orientar o administrador caso o rollback de `removeAuthorName` falhe? | dev | Não | Mensagem clara indicando que a exclusão falhou e que pode haver nomes ou marcador pendentes para conferência | 2026-12-25 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Imagens ocultas por pergunta | unit | CA01 | Chamar `getHiddenImageQuestions` e `countHiddenImages` com `data:`, `/relativo`, `googleusercontent`, `https://externo` e `blob:` | Retorna apenas os números 1-based das perguntas ocultas |
| CT02 | Reuso de `getQuestionIssues` | unit | CA02 | Validar perguntas com enunciado vazio, padrão, alternativa vazia/padrão e sem resposta certa | Problemas esperados sem duplicatas |
| CT03 | Altura das abas do admin | unit / inspeção | CA03 | Conferir `min-h-[44px]` nas abas de `AdminClient.tsx` | Todas com `min-h-[44px]` |
| CT04 | Aviso após troca de título | integração (emulador) | CA04 | Publicar, avisar, renomear o título e avisar de novo com título antigo no cliente; tentar avisar jogo retirado | Aviso atualizado com título novo; jogo retirado falha |
| CT05 | Rollback de `removeAuthorName` | unit | CA05 | Simular erro no `updateDoc` durante `undo()` | Tenta todos os refs e lança erro para o admin exibir aviso |
| CT06 | Busca sem resultado e limpar | unit / manual | CA06 | Verificar renderização/lógica de `clearFilters` e i18n pt-BR/en-US | Chaves existem nos dois idiomas e resetam filtros |
| CT07 | Biblioteca com 200 publicações | integração (emulador) | CA07 | Criar 200 publicações, paginar em `recent`, `used` e `liked`, e filtrar pelo mais antigo com disciplina sem acento | 200 únicos, sem `gameDeckJson`, mais antigo encontrado |
| CT08 | Rastreabilidade do SDD | revisão | CA08 | Conferir `SDD/2026-12-24_feat-biblioteca-da-escola.md` | Status, CAs e links dos PRs conferem com `origin/main` |

## URL Complementar

- Documentação técnica: `SDD/2026-12-24_feat-biblioteca-da-escola.md`, `apps/lousa-viva/src/lib/library-publication.ts`, `apps/lousa-viva/src/lib/library-moderation.ts`, `apps/lousa-viva/src/components/LibraryClient.tsx`, `apps/lousa-viva/src/components/AdminClient.tsx`
- Protótipo / mockup: N/A, sem nova tela
- Discussões relacionadas: auditoria da biblioteca sobre `origin/main` (`ef127fe`)
- Referências de design: componentes `GameButton` e `EmptyState` em `apps/lousa-viva/src/components/ui/`
- Requisitos originais: `SDD/2026-12-24_feat-biblioteca-da-escola.md`
- Issue / PR relacionado: a preencher após abrir o PR
