# (UI) Cabeçalho com menu, home em duas colunas, caminho do aluno e telas de erro

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** · **Criada em:** 2026-12-23 · **Atualizada em:** 2026-12-23
> **Nota de conclusão:** conferida no navegador local (320, 375 e 1366px) e por testes. **Site ainda não publicado.** As telas de erro e carregamento não foram provocadas no navegador, e falta testar em aparelho real.

## Detalhes da Atividade

- **O que precisa ser feito:** Simplificar o cabeçalho das telas do professor, deixar o envio da aula sempre à mão, aproveitar a largura no desktop, dar ao aluno um caminho até o PIN e trocar as telas de erro padrão por telas do app.
- **Problema e evidência (app local, 2026-12-23):**
  - Cabeçalho da home quebra em três linhas em 1366×768; em 375×812 o formulário só começa a 517px.
  - O botão de envio fica a 1426px em 375×812 (página de 2796px) e fora da primeira tela no desktop.
  - "Importar e gerar jogo" no topo apenas rola até o formulário logo abaixo.
  - "Histórico" aparece duas vezes no Dashboard.
  - O seletor de arquivo mostra "Choose File" na interface em português.
  - A tela de login não leva ao PIN (o link foi removido em 14/12, com o modo do aluno desligado; o modo foi reativado em 17/12).
  - O 404 é o padrão do Next.js, em inglês, e erros de tela não têm recuperação.
- **Impacto de não fazer:** Professor rola muito para concluir a tarefa principal; aluno que abre o endereço do site fica sem saída.
- **Para quem é destinado:** Professor (celular, notebook e lousa) e aluno.
- **História de usuário:** Como professor, quero chegar ao envio da aula sem procurar; como aluno, quero entrar na sala a partir de qualquer tela inicial.
- **Como saberemos que deu certo:** Botão de envio visível sem rolar em 375×812 e 1366×768; cabeçalho em uma linha no desktop; 0 rolagem horizontal em 320px.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Um menu de conta reúne navegação (Dashboard, Histórico, Admin), idioma, tema e sair, nas telas Home, Dashboard, Histórico e Admin. | P0 | CA01, CA02 |
| RF02 | A home mantém a entrada por PIN visível no cabeçalho e remove o botão que só rolava até o formulário. | P0 | CA03 |
| RF03 | O botão de envio do formulário fica fixo no rodapé enquanto o formulário está na tela. | P0 | CA03 |
| RF04 | A partir de 1024px a home usa duas colunas: formulário à esquerda; salas, baralhos e extensão à direita. | P1 | CA04 |
| RF05 | Seletor de arquivo com texto no idioma do app. | P1 | CA05 |
| RF06 | A tela de login tem link para `/j`. | P0 | CA06 |
| RF07 | Telas próprias para página não encontrada, erro e carregamento, em pt-BR e en-US. | P1 | CA07 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Alvos de toque de pelo menos 44px; sem rolagem horizontal a partir de 320px. | P0 | CA08 |
| RNF02 | Menu fecha com Esc e clique fora, e informa `aria-expanded`. | P0 | CA02 |
| RNF03 | Nenhuma mudança nos campos, limites ou envio da importação. | P0 | CA05 |
| RNF04 | `typecheck`, `lint`, `test` e `build:static` com 0 erros. | P0 | CA09 |

### Dependências técnicas

- `apps/lousa-viva/src/components/`: `UserMenu.tsx`, `LauncherClient.tsx`, `DashboardClient.tsx`, `HistoryClient.tsx`, `AdminClient.tsx`, `LoginClient.tsx`, `SavedDecksOrganizer.tsx`
- `apps/lousa-viva/src/app/`: `not-found.tsx`, `error.tsx`, `loading.tsx`
- `apps/lousa-viva/src/lib/i18n/pt-br.ts` e `en-us.ts`

### Recursos necessários

- Sessão de professor no navegador local para conferir as telas protegidas.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado um professor logado, quando abre Home, Dashboard, Histórico ou Admin, então o cabeçalho mostra um botão de menu no lugar dos controles de idioma, tema e conta, sem "Histórico" repetido.
- [x] **CA02:** Dado o menu aberto, quando pressiono Esc ou clico fora, então ele fecha; sem usuário logado, mostra apenas idioma e tema.
- [x] **CA03:** Dada a home em 375×812 ou 1366×768, quando carrega, então o botão de envio está visível sem rolar e há uma única ação primária.
- [x] **CA04:** Dada uma largura de 1024px ou mais, quando abro a home, então vejo duas colunas; abaixo disso, uma coluna na ordem formulário, salas, baralhos, extensão.
- [x] **CA05:** Dada a interface em português, quando olho o seletor de arquivo, então o texto está em português e o arquivo escolhido é enviado como antes.
- [x] **CA06:** Dado um aluno na tela de login, quando toca no link do PIN, então chega em `/j` sem precisar de conta.
- [x] **CA07:** Dado um endereço inexistente, quando abro, então vejo a tela do app com caminho de volta e para o PIN.
- [x] **CA08:** Dada uma largura de 320px, quando percorro home e login, então não há rolagem horizontal.
- [x] **CA09:** Dada a entrega, quando rodo `typecheck`, `lint`, `test` e `build:static`, então passam com 0 erros.

## O que a atividade não inclui

- Navegação inferior no celular e origem da aula em abas: motivo: o menu e o botão fixo resolvem o essencial; avaliar depois de usar.
- Manter a tela acesa (`wakeLock`) e PWA instalável: motivo: atividade separada; exige teste em aparelho real.
- Redesign de Lobby, Arena e telas do aluno em jogo: motivo: não avaliadas no navegador.
- Publicar o site: motivo: exige autorização explícita.

### Considerado para o futuro (P2)

- Os itens acima.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Remover o botão do topo revê a Opção A da SDD da home. Confirma? | PO | Não | Pedido de melhorias de UI/UX após a avaliação que propôs a remoção; o envio fixo mantém a ação primária visível. | 2026-12-23 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Cabeçalho e menu | manual | CA01, CA02 | Abrir as quatro telas, abrir o menu, usar Esc e clique fora. | Menu único; fecha nos dois casos. |
| CT02 | Envio visível | manual | CA03 | Abrir a home em 375×812 e 1366×768. | Botão visível sem rolar. |
| CT03 | Colunas | manual | CA04 | Abrir em 1366px e 375px. | Duas colunas e uma coluna, na ordem definida. |
| CT04 | Estrutura da home e do login | unit | CA03, CA05, CA06 | Renderizar no servidor. | Uma ação primária, seletor traduzido, link `/j` no login. |
| CT05 | 404 | manual | CA07 | Abrir `/pagina-inexistente`. | Tela do app com os dois links. |
| CT06 | Largura mínima | manual | CA08 | Medir home e login em 320px. | Sem rolagem horizontal. |
| CT07 | Não regressão | build | CA09 | Rodar as quatro checagens. | 0 erros. |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/components/LauncherClient.tsx`, `apps/lousa-viva/src/components/UserMenu.tsx`
- Protótipo / mockup: N/A: ajustes sobre a interface existente, conferidos no navegador.
- Discussões relacionadas: `SDD/DONE/2026-12-22_frontend-home-disposicao-visual.md`, `SDD/DONE/2026-12-14_estabilizacao-producao-realtime-extensao-e-ia.md`, `SDD/DONE/2026-12-17_compartilhamento-jogos-qrcode-pin-e-ranking.md`
- Referências de design: `SDD/DONE/2026-12-15_otimizacao-dispositivos-moveis-frontend.md`
- Requisitos originais: avaliação do projeto e pedido "quero melhorias de UI e UX" de 2026-12-23.
- Issue / PR relacionado: preencher após abrir o PR.
