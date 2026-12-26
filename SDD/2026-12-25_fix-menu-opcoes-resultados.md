# [FIX] Menu Opções deslocado na tela de resultados

> **Status:** Integrada na `main` (PR #44), aguardando conferência visual em produção (CT02)
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-25 · **Atualizada em:** 2026-12-26
> **Validação:** `tsc --noEmit`, `eslint` nos arquivos alterados, `page-structure.test.ts` (11/11) e CI do PR #44 (2/2) passaram; mergeado na `main` em `641f35d`. Falta CT02 (conferência visual em produção após deploy).

## Detalhes da Atividade

- **O que precisa ser feito:** Fazer o menu suspenso do botão "Opções" (`Baixar CSV` e `Imprimir / salvar PDF`) abrir alinhado logo abaixo do próprio botão na tela de resultados, em vez de flutuar na extremidade direita da página.
- **Problema e evidência:** Na validação manual em produção (`https://aulaplay-web.web.app`, em 2026-12-25), ao abrir o menu `≡ Opções` no desktop, o popover apareceu no lado direito sobre o card "Pontos de atenção". Em `apps/lousa-viva/src/components/ResultsClient.tsx`, o popover usa `absolute right-3 top-full sm:right-0` diretamente dentro da linha de ações inteira (`div.relative.flex.w-full`), porque `PageHeader` não restringe a largura da linha e o botão `Opções` não tem o próprio contêiner `relative` (diferente de `LobbyClient.tsx`).
- **Impacto de não fazer:** O professor procura `Baixar CSV` e `Imprimir / salvar PDF` longe do botão que clicou, e o menu cobre o card de "Pontos de atenção".
- **Para quem é destinado:** Professores que abrem a tela de resultados de uma partida no desktop, tablet ou celular.
- **História de usuário:** Como professor, quero que o menu "Opções" dos resultados abra junto do botão clicado, para acessar CSV e impressão sem procurar na tela inteira.
- **Como saberemos que deu certo:** Em desktop (`>= 1024px`), tablet (`768px`) e celular (`360px`), o popover abre logo abaixo do botão "Opções" sem sair da viewport nem encobrir a lateral oposta; `typecheck`, `lint` e `test` passam sem erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Posicionar o popover `#results-options` relativo ao próprio botão "Opções" em tablet e desktop, sem deslocá-lo para a extremidade direita da linha | P0 | CA01 |
| RF02 | Manter o popover dentro da largura visível da tela em celular (`360px`), tablet (`768px`) e desktop (`>= 1024px`) | P0 | CA02 |
| RF03 | Preservar o fechamento por clique fora e tecla `Esc` e as ações `Baixar CSV` e `Imprimir / salvar PDF` | P0 | CA03 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Não altera `LobbyClient.tsx`, `ArenaHeader.tsx`, `firestore.rules` nem Cloud Functions | P0 | CA01 |
| RNF02 | Mantém contraste, foco e alvos de toque de 44 px | P0 | CA03 |

### Dependências técnicas

- `apps/lousa-viva/src/components/ResultsClient.tsx`
- `apps/lousa-viva/src/__tests__/page-structure.test.ts`

### Recursos necessários

- N/A — correção de layout local com teste unitário.

## Critérios de Aceitação / Entregas

- [ ] **CA01:** Dado que estou na tela de resultados em desktop (`>= 1024px`), quando clico em "Opções", então o popover com `Baixar CSV` e `Imprimir / salvar PDF` abre alinhado abaixo do botão "Opções" (e não na borda direita da página).
- [ ] **CA02:** Dado que estou na tela de resultados em tablet (`768px`) ou celular (`360px`), quando clico em "Opções", então o popover abre logo abaixo da área do botão sem gerar rolagem horizontal nem vazar da tela.
- [ ] **CA03:** Dado que o popover está aberto, quando clico fora, pressiono `Esc`, ou escolho uma ação, então o popover fecha e a ação executa normalmente.

## O que a atividade não inclui

- Alterar o popover de `LobbyClient.tsx` ou `ArenaHeader.tsx`: motivo: ambos já estão posicionados dentro do próprio contêiner `relative` no canto direito do cabeçalho.
- Reorganizar o layout dos demais botões da tela de resultados: motivo: fora do escopo do defeito relatado.

### Considerado para o futuro (P2)

- Extrair um componente compartilhado de menu suspenso (`ActionMenu`) com posicionamento automático contra as bordas da tela.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Alinhar o popover à esquerda do botão no desktop (`lg:left-0`) ou à direita (`right-0`)? | dev | Não | `md:right-0 lg:left-0 lg:right-auto` mantém o menu diretamente sob o botão sem vazar em tablet nem em desktop | 2026-12-25 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Estrutura do menu Opções | unit | CA01, CA02 | Verificar em `ResultsClient.tsx` que o botão "Opções" e `#results-options` compartilham um wrapper `md:relative` com alinhamento `md:right-0 lg:left-0 lg:right-auto` | Regressão bloqueada |
| CT02 | Conferência visual após deploy | manual | CA01, CA02, CA03 | Abrir resultados em desktop, tablet e celular, clicar em "Opções", testar `Esc`, clique fora e as duas ações | Menu junto ao botão, sem vazar nem perder ações |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/components/ResultsClient.tsx`, `apps/lousa-viva/src/components/LobbyClient.tsx`
- Protótipo / mockup: N/A — correção de alinhamento do popover existente
- Discussões relacionadas: validação manual da biblioteca em 2026-12-25
- Referências de design: menu de opções em `apps/lousa-viva/src/components/LobbyClient.tsx`
- Requisitos originais: relato do PO com print em 2026-12-25 ("baixar e imprimir ficaram deslocados")
- Issue / PR relacionado: PR #44 (merge `641f35dabf89673f62bc8e6ccd599248d103be3d`)
