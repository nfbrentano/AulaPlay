# [FEAT] Baralhos Favoritos e Pastas no Launcher

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** No `LauncherClient.tsx`, permitir que o professor marque baralhos salvos como favoritos (estrela) e organize-os em pastas (ex.: "Português 7º Ano", "Revisão ENEM"). Favoritos aparecem fixados no topo da lista. A estrutura de pastas e favoritos é persistida por `uid` no Firestore (`/teachers/{uid}/preferences/default`), sem quebrar a listagem atual de sessões/baralhos.
- **Problema e evidência:** O `LauncherClient.tsx` lista todas as aulas salvas em ordem cronológica plana. Professores com mais de 10 aulas salvas precisam rolar a lista para encontrar a aula do dia, sem forma de fixar as mais usadas ou agrupá-las por turma/disciplina.
- **Impacto de não fazer:** Professores com histórico longo perdem tempo procurando aulas na lista plana. A falta de organização reduz a adoção do AulaPlay como ferramenta principal do professor.
- **Para quem é destinado:** Professores logados que usam o AulaPlay regularmente e têm ao menos 5 aulas salvas.
- **História de usuário:** Como professor, quero marcar minhas aulas favoritas e organizá-las em pastas por turma ou disciplina, para encontrar e iniciar a aula certa em menos de 5 segundos.
- **Como saberemos que deu certo:** Marcar/desmarcar favorito em `< 1s` sem reload; criar pasta e mover aula em `≤ 3 cliques`; favoritos aparecem no topo ao reabrir o `LauncherClient`; `typecheck`, `lint`, `test` passam com `0` erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Marcar/desmarcar favorito:** ícone de estrela em cada card de baralho no `LauncherClient`. Ao clicar, alterna o estado `isFavorite` do `deckId` correspondente (limite de 50 favoritos). Baralhos favoritos aparecem em seção "Favoritos" fixada acima das pastas e da lista geral. | P0 | CA01, CA02 |
| RF02 | **Persistência em Firestore:** criar/atualizar documento `/teachers/{uid}/preferences/default` com campos `favorites: string[]` (array de `deckId`, máx. 50) e `folders: Array<{ id: string; name: string; deckIds: string[] }>` (máx. 20 pastas), além de `updatedAt`. Leitura no mount do `LauncherClient` via nova função `loadTeacherPreferences(uid)` em `teacher-firestore.ts`; escrita via `saveTeacherPreferences(uid, preferences)`. | P0 | CA01, CA02, CA03 |
| RF03 | **Criar e renomear pastas:** botão "Nova Pasta" no `LauncherClient`. Ao criar, pede nome (input inline ou modal simples). Pastas aparecem como seções colapsáveis abaixo dos favoritos. Renomear por clique duplo no nome da pasta (e opção acessível de renomear). | P1 | CA03 |
| RF04 | **Mover baralhos para pastas:** menu de contexto (3 pontos) em cada card de baralho com opção "Mover para pasta →" (submenu com pastas existentes) e "Remover da pasta" (quando estiver em uma pasta). Ao mover para uma pasta, o baralho sai da lista geral ("Sem pasta") e aparece apenas na pasta (e em Favoritos, se favoritado). | P1 | CA04 |
| RF05 | **Regras Firestore para `/teachers/{uid}/preferences/{prefId}`:** o documento de preferências (`prefId == 'default'`) só pode ser lido (`get`) e escrito pelo próprio `uid` autenticado e ativo. Adicionar regra em `firestore.rules`. | P0 | CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Desempenho:** marcar favorito e criar pasta devem refletir na UI em `< 500ms` (otimistic update com rollback em erro do Firestore). | P0 | CA01, CA03 |
| RNF02 | **100% Firebase Spark Free:** uso de apenas 1 documento de preferências por `uid`, sem subcoleções extras; total de leituras adicionais: 1 por mount do `LauncherClient`. | P0 | CA01–CA05 |
| RNF03 | **Sem quebra da listagem existente:** `listTeacherSessions` não é alterada; `listRecentTeacherDecks` amplia o limite padrão para até 50 baralhos (respeitando o limite das regras do Firestore) mantendo a ordenação cronológica atual. | P0 | CA05 |
| RNF04 | **Zero regressão:** `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs` passam com `0` erros. | P0 | CA05 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/teacher-firestore.ts` — novas funções `loadTeacherPreferences`, `saveTeacherPreferences`; novo tipo `TeacherPreferences`
- `apps/lousa-viva/src/lib/teacher-preferences.ts` — helpers puros de normalização, atualização otimista com rollback, CRUD de pastas/favoritos e particionamento dos baralhos
- `apps/lousa-viva/src/components/SavedDecksOrganizer.tsx` e `apps/lousa-viva/src/components/LauncherClient.tsx` — seções de favoritos, pastas colapsáveis e menu de contexto
- `firestore.rules` — regra de leitura/escrita para `/teachers/{uid}/preferences/{prefId}` (`prefId == 'default'`)
- `packages/contracts/src/teacher-preferences.ts` — schemas Zod `TeacherPreferencesSchema` e `TeacherFolderSchema` e limites (`MAX_TEACHER_FOLDERS = 20`, `MAX_TEACHER_FAVORITES = 50`)

### Recursos necessários

- Acesso ao projeto Firebase `aulaplay-web` para publicar atualização de `firestore.rules`.
- Nenhuma nova dependência de biblioteca externa.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor está logado no `LauncherClient` com ao menos 1 aula salva, quando clica no ícone de estrela de uma aula, então a aula aparece imediatamente na seção "Favoritos" no topo da lista e o estado persiste ao recarregar a página.
- [x] **CA02:** Dado que o professor marcou 3 aulas como favoritas e desmarca uma, quando a seção "Favoritos" é exibida, então apenas as 2 restantes aparecem nela e a aula desmarcada retorna à lista geral, sem perda das outras aulas.
- [x] **CA03:** Dado que o professor clica em "Nova Pasta" e digita "Português 7º Ano", quando confirma, então a pasta aparece como seção colapsável no `LauncherClient` e pode ser renomeada com duplo clique; a pasta vazia é exibida com mensagem "Nenhuma aula nesta pasta".
- [x] **CA04:** Dado que o professor abre o menu de contexto (3 pontos) de um baralho e seleciona "Mover para pasta → Português 7º Ano", quando confirma, então o baralho aparece dentro da pasta correspondente e sai da lista geral (mantendo-se também em "Favoritos" caso esteja favoritado).
- [x] **CA05 (segurança e não regressão):** Dado um usuário tentando ler `/teachers/{outroUid}/preferences/default`, quando consulta o Firestore, então recebe `PERMISSION_DENIED`; e as telas `/history`, `/lobby` e `/play` continuam funcionando sem alterações. (Regra validada estaticamente em `firestore.rules`; deploy/emulador Firebase pendente de CLI em ambiente com credenciais.)

## O que a atividade não inclui

- Compartilhamento de pastas entre professores: motivo: escopo de colaboração entre contas é uma feature separada que requer modelo de permissão mais complexo.
- Drag-and-drop para reorganizar cards: motivo: aumenta complexidade de acessibilidade e mobile; o menu de contexto cobre o caso de uso com menos risco.
- Pastas aninhadas (pasta dentro de pasta): motivo: aumenta complexidade do modelo de dados sem benefício claro para o perfil de usuário atual.

### Considerado para o futuro (P2)

- Drag-and-drop para mover aulas entre pastas visualmente.
- Pastas compartilhadas entre professores da mesma escola.
- Ordenação manual dentro de uma pasta por prioridade.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Ao mover uma aula para uma pasta, ela some da lista geral ou aparece em ambos os lugares? "Apenas na pasta" é mais limpo; "nos dois" é mais seguro para não perder aulas. | PO | Sim | Apenas na pasta — ao mover um baralho para uma pasta, ele sai da lista geral e aparece somente na pasta (e em Favoritos, se favoritado). | 2026-12-22 |
| D02 | Qual o limite de pastas e de favoritos por professor? Sem limite pode inflar o documento de preferências no Firestore. Sugestão: 20 pastas e 50 favoritos. | Dev | Não | Sim, limite de 20 pastas e 50 favoritos por professor (validado no cliente e em `firestore.rules`). | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Marcar e desmarcar favorito com persistência | integração / manual | CA01, CA02 | Marcar aula como favorita, recarregar a página, verificar seção Favoritos; desmarcar e recarregar. | Favorito persiste após reload; ao desmarcar, some da seção Favoritos. |
| CT02 | Criar e renomear pasta | integração / manual | CA03 | Criar pasta "Teste", verificar seção colapsável; renomear com duplo clique para "Revisão". | Pasta aparece com nome correto e pode ser renomeada sem reload. |
| CT03 | Mover aula para pasta via menu de contexto | integração / manual | CA04 | Abrir menu de 3 pontos de uma aula, selecionar "Mover para pasta → Revisão". | Aula aparece dentro da pasta; comportamento conforme decisão da D01. |
| CT04 | Regras Firestore para preferências | integração (Firestore Emulator) | CA05 | Testar leitura de `/teachers/{outroUid}/preferences` com uid diferente. | `PERMISSION_DENIED`; leitura e escrita do próprio `uid` são permitidas. |
| CT05 | Otimistic update e rollback em erro | unit | CA01 | Simular erro do Firestore ao salvar favorito; verificar UI. | UI reverte o ícone de estrela para o estado anterior; mensagem de erro discreta exibida. |
| CT06 | Build estático e não regressão | build | CA05 | Executar `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs`. | `0` erros em todos. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/lib/teacher-firestore.ts`
  - `apps/lousa-viva/src/components/LauncherClient.tsx`
  - `firestore.rules`
- Protótipo / mockup: N/A
- Discussões relacionadas: Proposta de novas features do AulaPlay em 2026-12-22.
- Referências de design: `SDD/DONE/2026-12-07_login-firebase-e-firestore-free.md`
- Requisitos originais: N/A
- Issue / PR relacionado: <!-- preencha após abrir o PR, ex.: PR #42 -->
