# [UI] Seletor de idioma exclusivo na tela de login

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** · **Criada em:** 2026-12-27 · **Atualizada em:** 2026-12-27
> **Nota de conclusão:** Implementada e validada com `typecheck`, `lint`, `vitest` (62 arquivos / 514 testes aprovados, incluindo `login-language-selector.test.ts` com `axe-core` nos temas claro e escuro), `build:static` (18/18 páginas) e conferência visual via prints em desktop e mobile (`/login`).

## Detalhes da Atividade

- **O que precisa ser feito:** Remover o botão `Preferências` do cabeçalho da tela de entrada (`/login`) e substituí-lo por um seletor exclusivo de idioma (`PT-BR` / `EN-US`).
- **Problema e evidência:** Em `apps/lousa-viva/src/components/LoginClient.tsx`, o cabeçalho exibe `<PreferencesButton />`, expondo opções de jogo e palco (som, leitura automática, atalhos de uma tecla, animações e aparência) em um momento em que o usuário precisa apenas autenticar-se no idioma de preferência.
- **Impacto de não fazer:** A tela de login mantém controles desnecessários para o fluxo de autenticação, desviando a atenção de quem precisa apenas escolher o idioma e entrar.
- **Para quem é destinado:** Professor e administrador que acessam `/login` antes de iniciar a aula.
- **História de usuário:** Como professor, quero trocar o idioma diretamente na tela de login sem abrir uma janela completa de preferências de jogo.
- **Como saberemos que deu certo:** `/login` não exibe o botão `Preferências`, oferece um seletor compacto de idioma (`PT-BR` e `EN-US`) funcional em 1–2 toques sem rolagem horizontal em `320px`, e todos os testes, lint, typecheck e build estático passam com 0 erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Remover `<PreferencesButton />` do cabeçalho de `LoginClient.tsx`. | P0 | CA01 |
| RF02 | Criar componente `LanguageSelector` usando `useLocale()` (`locale`, `setLocale`), `GameButton` e ícones de `UiIcons.tsx` (`LanguagesIcon`, `ChevronDownIcon`, `CheckIcon`) para alternar entre `pt-BR` e `en-US`. | P0 | CA02, CA03 |
| RF03 | Suportar abertura/fechamento acessível (clique fora, tecla `Esc` com retorno de foco ao botão gatilho, e fechamento ao escolher o idioma) mantendo a preferência persistida via `LocaleProvider`. | P0 | CA03, CA04 |
| RF04 | Adicionar textos de acessibilidade do seletor em `pt-br.ts` e `en-us.ts` com paridade 1:1. | P1 | CA02, CA05 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Estilização exclusivamente com tokens de `design-tokens.ts` (`bg-surface`, `border-line`, `text-content`, `rounded-card`, `shadow-raised`, `z-popover`), alvos `>= 44×44px` e 0 violações no `axe-core`. | P0 | CA04, CA05 |
| RNF02 | Compatibilidade com `hydration-safety.test.ts`, `form-and-dialog.test.ts`, `design-tokens.test.ts`, `page-structure.test.ts`, `typecheck`, `lint`, `test` e `build:static`. | P0 | CA05 |

### Dependências técnicas

- `apps/lousa-viva/src/components/LoginClient.tsx`
- `apps/lousa-viva/src/components/LocaleProvider.tsx`
- `apps/lousa-viva/src/components/ui/GameButton.tsx` e `UiIcons.tsx`
- `apps/lousa-viva/src/lib/i18n/pt-br.ts` e `en-us.ts`

### Recursos necessários

- N/A: alteração local de UI sem novas dependências externas.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o usuário acessa `/login`, quando observa o cabeçalho, então o botão `Preferências` não é exibido e a janela de preferências completas não é acionada a partir dele.
- [x] **CA02:** Dado que o usuário está em `/login`, quando ativa o seletor de idioma e escolhe `EN-US` (ou `PT-BR`), então toda a interface da tela de login traduz imediatamente e o idioma escolhido permanece salvo no `LocaleProvider`.
- [x] **CA03:** Dado que o seletor de idioma está aberto, quando o usuário pressiona `Esc` ou clica fora do popover, então o menu fecha e, no caso de `Esc`, o foco retorna ao botão gatilho.
- [x] **CA04:** Dado que a página está em tema claro ou escuro ou em largura `320px`, quando o seletor é renderizado e aberto, então não há violações de acessibilidade (`axe-core`), todos os alvos têm `>= 44px` e não ocorre rolagem horizontal.
- [x] **CA05:** Dado que as mudanças foram concluídas, quando rodamos `typecheck`, `lint`, `test` e `build:static`, então todos passam com 0 erros e a paridade entre `pt-BR` e `en-US` é preservada.

## O que a atividade não inclui

- Remoção de `PreferencesButton` de `UserMenu`, `CompleteSignupClient`, `LobbyClient`, `StudentPinEntryClient`, `ArenaHeader` ou telas de erro: motivo: essas telas precisam de tema, som, leitura em voz alta ou atalhos de jogo.

### Considerado para o futuro (P2)

- Reutilizar `LanguageSelector` em outros fluxos que precisem apenas de troca de idioma.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Nenhuma dúvida em aberto; requisito direto do usuário em 2026-12-27. | PO | Não | N/A | 2026-12-27 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Ausência de Preferências e presença do seletor no login | unit | CA01, CA02 | Renderizar `LoginClient` e inspecionar cabeçalho. | Não contém botão `Preferências`; exibe seletor de idioma com `PT-BR` e `EN-US`. |
| CT02 | Troca de idioma, fechamento por `Esc`/clique fora e `axe-core` | integração | CA02, CA03, CA04 | Abrir seletor em `happy-dom`, selecionar `EN-US`, testar `Esc` e clique fora, rodar `axe-core`. | Textos do `LoginClient` mudam para inglês; `Esc` fecha e foca o gatilho; 0 violações no `axe-core`. |
| CT03 | Hidratação, tokens e build | build / unit | CA04, CA05 | Rodar `typecheck`, `lint`, `test` e `build:static`. | 0 erros em todos os comandos. |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/components/LoginClient.tsx`, `apps/lousa-viva/src/components/LocaleProvider.tsx`
- Protótipo / mockup: N/A: ajuste direto no cabeçalho de `/login` solicitado pelo usuário.
- Discussões relacionadas: `SDD/DONE/2026-12-27_ui-navegabilidade-e-menu-principal.md`
- Referências de design: `docs/design-system.md`
- Requisitos originais: solicitação do usuário em 2026-12-27 ("no login remover botao de preferencias, e criar um seletor de idioma somente").
- Issue / PR relacionado: preencher após abrir o PR.
