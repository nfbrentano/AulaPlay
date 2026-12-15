# Título da Atividade
[UI] Remover seção "Alternativas sem extensão (Console F12 ou Favorito)" da tela inicial

## Detalhes da Atividade
- **Status:** Concluída
- **Contexto:** Na tela inicial do AulaPlay (`apps/lousa-viva/src/components/LauncherClient.tsx`), o Bloco 2 ("Conectar Slides do Navegador") exibe um acordeão secundário intitulado "Alternativas sem extensão (Console F12 ou Favorito)", contendo botão de cópia de script para Console F12, link arrastável do bookmarklet ("Abrir no AulaPlay"), nota de bloqueio CSP e botão de cópia da URL `javascript:`. Para simplificar a experiência do professor e evitar fluxos avançados propensos a bloqueio de navegador, essa seção deve ser removida da UI.
- **Arquivos afetados:**
  - `apps/lousa-viva/src/components/LauncherClient.tsx`
  - `apps/lousa-viva/src/__tests__/arena-accessibility.test.ts`

## Requisitos da Atividade
1. Remover o acordeão `<details>` "Alternativas sem extensão (Console F12 ou Favorito)" e todos os controles internos (botão de script F12, link arrastável do bookmarklet, aviso `bookmarkletHint` e botão de copiar URL do favorito) em `LauncherClient.tsx`.
2. Remover estados, refs, efeitos, handlers e imports agora sem uso (`buildBookmarkletCode` e `buildBookmarkletHref` de `@lousa-viva/stacy-connector`) em `LauncherClient.tsx`.
3. Manter intacta a compatibilidade de ingestão por fragmento de URL em `LaunchClient.tsx`, `@lousa-viva/contracts` e `@lousa-viva/stacy-connector`.
4. Atualizar os testes automatizados em `arena-accessibility.test.ts` para garantir que a seção e os símbolos do bookmarklet/console não retornem ao `LauncherClient.tsx`.

## Critérios de Aceitação / Entregas
- [x] Dado que o professor acessa a tela inicial do AulaPlay, quando visualiza o Bloco 2 ("Conectar Slides do Navegador"), então não vê mais a opção "Alternativas sem extensão (Console F12 ou Favorito)", botões de Console F12 ou bookmarklet.
- [x] Dado que o código do `LauncherClient.tsx` foi limpo, quando `typecheck` e `lint` são executados, então não há imports, variáveis ou handlers não utilizados e todos os checks passam.
- [x] Dado que a suíte de testes é executada, quando os testes de regressão rodam, então o teste confirma ausência dos textos/controles removidos em `LauncherClient.tsx` mantendo os demais fluxos verdes.

## O que a atividade não inclui
- Remoção do pacote `@lousa-viva/stacy-connector` ou das funções `buildBookmarkletCode`/`buildBookmarkletHref` da biblioteca compartilhada.
- Alteração no suporte interno de recebimento de payloads em `/launch` (`LaunchClient.tsx`).

## Considerado para o futuro (P2)
N/A — limpeza pontual de interface.

## Dúvidas em aberto
N/A — escopo definido diretamente pelo usuário.

## Sugestões de casos de teste
1. Verificar via teste estático em `apps/lousa-viva/src/__tests__/arena-accessibility.test.ts` que `LauncherClient.tsx` não contém `"Alternativas sem extensão"`, `"Console (F12)"`, `"Favorito"`, `"buildBookmarkletCode"` ou `"buildBookmarkletHref"`.
2. Rodar `corepack pnpm -r typecheck`, `corepack pnpm -r lint`, `corepack pnpm -r test`, `corepack pnpm --filter @lousa-viva/web build:static` e `node apps/lousa-viva/scripts/scan-static-secrets.mjs`.

## URL Complementar
N/A
