# Título da Atividade
[UI] Remover seção "Aulas Demo (1 clique)" da tela inicial

## Detalhes da Atividade
- **Status:** Concluída
- **Contexto:** Na tela inicial do AulaPlay (`apps/lousa-viva/src/components/LauncherClient.tsx`), existe uma seção dedicada intitulada "Aulas Demo (1 clique)" que exibe os cards de `DEMO_LESSONS` e o handler `handleLaunchDemo`. Além disso, a mensagem orientativa `STATIC_VISION_GUIDANCE_MESSAGE` em `apps/lousa-viva/src/lib/client-ingest.ts` menciona testar "uma das Aulas Demo abaixo". O usuário solicitou remover as Aulas Demo da tela inicial.
- **Arquivos afetados:**
  - `apps/lousa-viva/src/components/LauncherClient.tsx`
  - `apps/lousa-viva/src/lib/client-ingest.ts`
  - `apps/lousa-viva/src/__tests__/arena-accessibility.test.ts`
  - `apps/lousa-viva/src/__tests__/static-export-and-client-ingest.test.ts`

## Requisitos da Atividade
1. Remover a `<section aria-labelledby="demo-lessons-heading">` ("Aulas Demo (1 clique)") e todos os cards e botões "Abrir Aula Demo" de `LauncherClient.tsx`.
2. Remover o handler `handleLaunchDemo`, os imports `DEMO_LESSONS`, `type DemoLessonEntry` e `ingestCanonicalPayloadClient` (sem outro uso no arquivo), além do literal `"demo"` da assinatura de `finishClientIngest` em `LauncherClient.tsx`.
3. Atualizar `STATIC_VISION_GUIDANCE_MESSAGE` em `apps/lousa-viva/src/lib/client-ingest.ts` para remover a referência a "uma das Aulas Demo abaixo".
4. Atualizar os testes em `arena-accessibility.test.ts` e `static-export-and-client-ingest.test.ts` para verificar que "Aulas Demo (1 clique)" e `DEMO_LESSONS` não estão mais presentes em `LauncherClient.tsx`, mantendo intactos `apps/lousa-viva/src/data/demo-lessons.ts` e os testes de ingestão/simulador que usam fixtures desse módulo.

## Critérios de Aceitação / Entregas
- [x] Dado que o professor acessa a tela inicial do AulaPlay, quando rola a página principal, então não vê mais a seção "Aulas Demo (1 clique)" nem botões para abrir aulas demonstrativas.
- [x] Dado que uma falha de visão estática exibe `STATIC_VISION_GUIDANCE_MESSAGE`, quando a mensagem é lida pelo usuário, então não cita "Aulas Demo abaixo".
- [x] Dado que `typecheck`, `lint` e `test` são executados, quando toda a suíte roda, então não há imports não utilizados e todas as verificações passam com saída `0`.

## O que a atividade não inclui
- Remoção do arquivo de fixtures `apps/lousa-viva/src/data/demo-lessons.ts`, do simulador `/dev/stacy-simulator` ou dos testes unitários de payload/documento que utilizam `DEMO_LESSONS` como massa de teste.

## Considerado para o futuro (P2)
N/A — remoção pontual de seção da tela inicial.

## Dúvidas em aberto
N/A — escopo definido diretamente pelo usuário.

## Sugestões de casos de teste
1. Verificar em `apps/lousa-viva/src/__tests__/arena-accessibility.test.ts` que `LauncherClient.tsx` não contém `"Aulas Demo (1 clique)"`, `"Abrir Aula Demo"`, `"DEMO_LESSONS"` ou `"handleLaunchDemo"`.
2. Verificar em `apps/lousa-viva/src/__tests__/static-export-and-client-ingest.test.ts` que `STATIC_VISION_GUIDANCE_MESSAGE` mantém orientações sobre `/admin` e `.pptx` sem mencionar `"Aulas Demo"`.
3. Executar `corepack pnpm -r typecheck`, `corepack pnpm -r lint`, `corepack pnpm -r test`, `corepack pnpm --filter @lousa-viva/web build:static` e `node apps/lousa-viva/scripts/scan-static-secrets.mjs`.

## URL Complementar
N/A
