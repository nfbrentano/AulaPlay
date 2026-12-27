# [FEAT] Arrastar aula para dentro da pasta

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-26 · **Atualizada em:** 2026-12-26
> **Nota de conclusão:** Revalidada em 2026-12-26 na `main` (PR #49, `3036941`): `teacher-preferences.test.ts`, `typecheck`, `lint`, 501 testes unitários e `build:static` passaram com 0 erros. Conferência manual de arraste no navegador (`CA01`, `CA03` / `CT02`) ficou diferida para `SDD/2026-12-25_chore-validacao-manual-das-features.md` (checagem local bloqueada por `EPERM` no Chrome DevTools).
> **Validação:** `tsc --noEmit`, `eslint` e 37/37 testes (`teacher-preferences`, `form-and-dialog`, `i18n`, `page-structure`) passaram localmente; falta CT02 (arraste real no navegador).

## Detalhes da Atividade

- **O que precisa ser feito:** Permitir que o professor arraste e solte (drag-and-drop) um cartão de aula/baralho salvo para dentro de uma pasta — e também de volta para a área geral (fora das pastas) — em `SavedDecksOrganizer.tsx`.
- **Problema e evidência:** Hoje, para colocar uma aula em uma pasta, é preciso abrir o menu `⋮` de cada cartão e clicar em "Mover para pasta". Com várias aulas salvas, organizar por arrastar e soltar é mais rápido e natural no computador.
- **Impacto de não fazer:** A organização de baralhos em pastas fica mais lenta para professores com muitos jogos salvos.
- **Para quem é destinado:** Professores usando o AulaPlay no computador com pastas criadas.
- **História de usuário:** Como professor, quero arrastar uma aula diretamente para dentro de uma pasta, para organizar meus jogos mais rápido.
- **Como saberemos que deu certo:** Arrastar um baralho para uma pasta (inclusive recolhida) destaca a pasta de destino, move o baralho ao soltar, expande a pasta se estiver recolhida e salva nas preferências do professor; arrastar de uma pasta para "Outros baralhos" remove da pasta; o menu acessível `⋮` continua funcionando igual.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Tornar os cartões de aula em `SavedDecksOrganizer.tsx` arrastáveis (`draggable`) quando houver pelo menos uma pasta e não estiver carregando | P0 | CA01, CA02 |
| RF02 | Permitir soltar um baralho sobre qualquer pasta (expandida ou recolhida), destacando visualmente a pasta de destino durante o arraste e chamando `handleMoveToFolder` (que expande a pasta e persiste a mudança) | P0 | CA01, CA03 |
| RF03 | Permitir soltar um baralho que está em uma pasta sobre a seção geral (fora das pastas) para removê-lo da pasta via `handleRemoveFromFolder` | P1 | CA04 |
| RF04 | Ignorar solturas inválidas (mesma pasta, texto/arquivo externo, baralho inexistente ou estado `isLoading`) sem alterar as preferências | P0 | CA05 |
| RF05 | Manter intacto o menu `⋮` ("Mover para pasta" / "Tirar da pasta") para teclado, toque e leitor de tela | P0 | CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Usar HTML5 Drag and Drop nativo, sem adicionar dependências | P0 | CA01 |
| RNF02 | Sem flicker de destaque ao passar o cursor por elementos filhos dentro da pasta (`contains(relatedTarget)`) | P1 | CA03 |
| RNF03 | Não altera `firestore.rules`, `firestore.indexes.json` nem contratos | P0 | CA05 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/teacher-preferences.ts` (helper puro opcional `applyDeckDrop` / validação do movimento)
- `apps/lousa-viva/src/components/SavedDecksOrganizer.tsx`
- `apps/lousa-viva/src/__tests__/teacher-preferences.test.ts`

### Recursos necessários

- N/A — recurso nativo do navegador, coberto por testes unitários.

## Critérios de Aceitação / Entregas

- [ ] **CA01:** Dado que tenho pastas criadas, quando arrasto um baralho e solto sobre uma pasta diferente, então ele é movido para essa pasta e salvo. *(Implementado e helper coberto por teste unitário; falta conferência manual no preview — CT02.)*
- [x] **CA02:** Dado que não há pastas criadas ou `isLoading` é `true`, quando tento arrastar um baralho, então os cartões não ficam arrastáveis.
- [ ] **CA03:** Dado que arrasto um baralho sobre uma pasta (inclusive recolhida), quando o cursor entra e passa pelos filhos da pasta, então ela exibe destaque contínuo; ao soltar em uma pasta recolhida, ela é expandida mostrando o baralho. *(Implementado com `contains(relatedTarget)` e reutilizando `handleMoveToFolder`; falta conferência manual no preview — CT02.)*
- [x] **CA04:** Dado que um baralho está dentro de uma pasta, quando o arrasto e solto na seção geral (fora das pastas), então ele é removido da pasta e salvo.
- [x] **CA05:** Dado que solto um baralho na mesma pasta em que já está, ou solto um arquivo/texto externo, ou um `deckId` inexistente, quando ocorre o `drop`, então nada muda e nenhum erro aparece.
- [x] **CA06:** Dado que uso teclado, celular ou leitor de tela, quando movo ou removo um baralho pelo menu `⋮`, então continua funcionando exatamente como antes.

## O que a atividade não inclui

- Reordenar pastas por arrastar e soltar: motivo: escopo focado em mover aulas para pastas.
- Drag-and-drop por toque personalizado (polyfill mobile): motivo: no celular o menu `⋮` é mais confiável e já atende com alvos de 44 px.
- Arrastar múltiplos baralhos de uma vez: motivo: baixo impacto agora.

### Considerado para o futuro (P2)

- Reordenar aulas dentro da pasta e pastas entre si.
- Anúncio `aria-live` adicional quando um baralho é movido por arraste.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Arrastar para a seção geral deve tirar da pasta? | dev | Não | Sim, reutilizando `handleRemoveFromFolder` já existente | 2026-12-26 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Decisão de drop (`resolveDeckDropAction`) | unit | CA01, CA04, CA05 | Testar: geral -> pasta, pasta A -> pasta B, pasta A -> pasta A (noop), pasta A -> geral, geral -> geral (noop), deck inexistente | Retorna ação correta ou `null` nos casos inválidos |
| CT02 | Interação no navegador | manual | CA01, CA03, CA04, CA06 | Arrastar aula para pasta expandida, recolhida, de volta para geral e conferir destaque sem flicker; repetir pelo menu `⋮` | Move, expande e salva em todos os casos |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/components/SavedDecksOrganizer.tsx`, `apps/lousa-viva/src/lib/teacher-preferences.ts`
- Protótipo / mockup: N/A — destaque sutil de borda/fundo no destino existente
- Discussões relacionadas: solicitação do PO em 2026-12-26 ("permitir arrastar a aula para dentro da pasta")
- Referências de design: tokens de foco/índigo já usados em `SavedDecksOrganizer.tsx`
- Requisitos originais: `SDD/DONE/2026-12-22_baralhos-favoritos-e-pastas.md`
- Issue / PR relacionado: a preencher após abrir o PR
