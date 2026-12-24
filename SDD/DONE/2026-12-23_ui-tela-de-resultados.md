# [UI] Resultados com uma ação principal

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-23 · **Atualizada em:** 2026-12-24
> **Nota:** conferida no navegador local em 375, 320 e 1211px, sem Firebase. **Publicada em 2026-12-24 pelo PR 13.**

## Detalhes da Atividade

- **O que precisa ser feito:** Organizar o topo da tela de resultados como foi feito no lobby.
- **Problema e evidência:** O cabeçalho tem 8 controles (idioma, tema, revisar, jogar novamente, CSV, imprimir, nova aula). Em 375px ocupa a primeira tela inteira antes do pódio, e a página tem cerca de 3.500px.
- **Impacto de não fazer:** Ao fim do jogo, com a turma olhando, o professor precisa procurar o próximo passo e o pódio fica escondido no celular.
- **Para quem é destinado:** Professor, no fim da partida.
- **História de usuário:** Como professor, quero ver o pódio e um próximo passo claro, para encerrar a aula sem procurar botões.
- **Como saberemos que deu certo:** Em 375x812 o título do pódio aparece sem rolar, e há um único botão primário.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Idioma, tema, CSV e imprimir vão para um menu "Opções" | P0 | CA01 |
| RF02 | Uma ação primária: revisar as mais erradas quando houver; senão, abrir nova aula | P0 | CA02, CA03 |
| RF03 | Pódio em lista compacta no celular | P1 | CA04 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | A impressão continua sem botões e com o relatório completo | P0 | CA05 |
| RNF02 | Sem rolagem horizontal em 320px | P0 | CA04 |

### Dependências técnicas

- `ResultsClient.tsx`
- Fazer depois de `[FIX] Pergunta sem resposta não é pergunta errada`, que mexe na mesma tela

### Recursos necessários

- N/A: só código do repositório

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que abro os resultados, quando olho o cabeçalho, então CSV, imprimir, idioma e tema estão dentro de "Opções".
- [x] **CA02:** Dado que houve perguntas com erro, quando abro os resultados, então o único botão primário é revisar as mais erradas.
- [x] **CA03:** Dado que a turma acertou tudo, quando abro os resultados, então o botão primário é abrir nova aula. _(conferido no navegador, com 100% de acerto)_
- [x] **CA04:** Dado uma tela de 375x812, quando abro os resultados, então o título do pódio aparece sem rolar.
- [x] **CA05:** Dado que imprimo o relatório, quando vejo a prévia, então o menu não aparece e a tabela está completa. _(conferido aplicando na tela os estilos de impressão, sem abrir a prévia do sistema; as etiquetas do topo ficam pouco legíveis no tema escuro e não foram alteradas aqui)_

## O que a atividade não inclui

- Mudar o conteúdo do relatório ou do CSV: motivo: fora do problema de organização

### Considerado para o futuro (P2)

- Modo "projetar pódio" em tela cheia, com animação

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | "Jogar Novamente" deve continuar visível ou ir para "Opções"? | design | Não | Continua visível, como ação secundária (decisão adotada na implementação) | 2026-12-24 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Menu de opções | manual | CA01 | Abrir o menu | Quatro itens |
| CT02 | Ação primária | unit | CA02, CA03 | Renderizar com e sem erros | Um botão primário |
| CT03 | Celular | manual | CA04 | Abrir em 375x812 | Pódio visível |
| CT04 | Impressão | manual | CA05 | Prévia de impressão | Sem botões |

## URL Complementar

- **Documentação técnica:** `apps/lousa-viva/src/components/ResultsClient.tsx`
- **Protótipo / mockup:** N/A
- **Discussões relacionadas:** Revisão de UI/UX no navegador local em 2026-12-23
- **Referências de design:** Cabeçalho do lobby (`SDD/DONE/2026-12-23_ui-lobby-e-arena.md`)
- **Requisitos originais:** Pedido de sugestões de melhoria de UI/UX
- **Issue / PR relacionado:** N/A até abrir o PR
