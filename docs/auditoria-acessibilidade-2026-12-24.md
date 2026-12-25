# Auditoria de acessibilidade — AulaPlay (2026-12-24)

Base da SDD `SDD/2026-12-24_ui-acessibilidade-e-atalhos-de-teclado.md`. Nenhum código foi alterado.

## Método

- axe-core 4.14.1 (regras WCAG 2.0, 2.1 e 2.2 A/AA e boas práticas), no servidor local de desenvolvimento, navegador embutido.
- Telas de professor abertas com o Firebase desligado (sem login e sem tocar no banco), usando a aula de demonstração.
- Teclado conferido por amostragem: revisão de perguntas, um passo de Tab no lobby e a barra de espaço na Arena.
- Branch `fix/respostas-da-sala-ao-vivo`.

## Desvios, por prioridade

| # | Desvio | Onde | WCAG | Impacto | Como foi visto |
|---|--------|------|------|---------|----------------|
| A01 | Com o foco no botão "Ajustes", a barra de espaço pausa o jogo em vez de acionar o botão (`handleArenaKeyPress` faz `preventDefault`) | Arena; `lib/arena-view-model.ts` | 2.1.1 (A) | Alto | Teclado |
| A02 | 20 campos de texto das alternativas sem rótulo (4 por pergunta, 5 perguntas) | Revisão de perguntas; `QuestionReviewDrawer.tsx` | 1.3.1, 4.1.2 (A) | Crítico (axe) | axe |
| A03 | Atalhos de uma só tecla (M, F, números) sem como desligar ou remapear | Arena | 2.1.4 (A) | Alto | Código (`mapArenaKeyToCommand`) e tela |
| A04 | Todas as rotas têm o mesmo título de página | Todas; `app/layout.tsx` | 2.4.2 (A) | Médio | Manual |
| A05 | Branco sobre `#059669`: contraste 3,76:1 | Selos da revisão de perguntas; Flash Cards | 1.4.3 (AA) | Sério | axe |
| A06 | Branco sobre `#6366f1` (`hover:bg-indigo-500` do botão primário): 4,46:1 | Botão "Ver Placar" da Arena com o ponteiro em cima | 1.4.3 (AA) | Sério | axe |
| A07 | Controle focável dentro de outro controle (`role="button"`) | Flash Cards; `FlashCardsStage.tsx` | 4.1.2 (A) | Sério | axe |
| A08 | Nome acessível não contém o texto visível (atrapalha comando de voz) | Seletor de idioma (login, concluir cadastro, menu da Arena); Cabo de Guerra; Memória; Abrir a Caixa; Flash Cards; um botão da revisão de perguntas | 2.5.3 (A) | Sério | axe |
| A09 | `aria-label` em elemento sem papel que o permita | Cabo de Guerra (violação); outras dinâmicas (a conferir) | 4.1.2 (A) | A conferir | axe |
| A10 | Não há região de anúncio durante a pergunta ativa; a do gabarito entra na página já preenchida e pode não ser lida (inferência) | Arena, dinâmicas percorridas | 4.1.3 (AA) | A confirmar com leitor de tela | DOM |
| A11 | Não há lista de atalhos por tela; o rodapé mostra só parte e aparece cortado sob o indicador de desenvolvimento | Arena | — | Baixo | Tela |

## O que passou

- `/j`, página 404, Dashboard e Histórico (vazios), Resultados e lobby: sem violações do axe.
- Login em claro e escuro: só A08.
- Revisão de perguntas: foco vai para "Fechar", Esc fecha e o foco volta ao botão que abriu.
- Foco visível no controle amostrado do lobby (contorno de 2px).
- Sem rolagem horizontal em 320px no lobby, na Arena (Batalha de Equipes), no Início, no Dashboard e no Histórico.
- Há `main` nas telas, então o link "pular para o conteúdo" é melhoria, não desvio obrigatório.

## Observado uma vez, não reproduzido

- Início no tema escuro: `label-title-only` em um elemento (provável campo de arquivo). Numa segunda execução não apareceu.

## Não auditado

- Leitor de tela (VoiceOver, TalkBack) e percurso completo só com teclado.
- Telas do aluno durante a partida e a sala por QR Code (exigem sala real no Firebase).
- Admin (acesso restrito) e telas com dados de professor autenticado.
- Modal de tradução (exige chave de IA) e modal de QR Code: só revisão de código, sem Esc nem gestão de foco.
- Crypto Hack (o botão de iniciar ficou indisponível).
- Nas dinâmicas, apenas o primeiro estado de cada uma; gabarito e placar só na Batalha de Equipes.
- Zoom de 200%, movimento reduzido na prática e alvos em aparelho real.
- Itens que o axe marcou como "incompletos" (contraste sobre gradiente ou imagem) não foram conferidos à mão.

## Reauditoria — 2026-12-25

Feita depois das correções da SDD, com axe-core 4.14 (mesmas regras), servidor local sem Firebase, navegador embutido em 1024×768 e a aula de demonstração.

### Situação dos achados

| # | Situação |
|---|----------|
| A01, A02 | Corrigidos antes, em `SDD/DONE/2026-12-24_fix-teclado-em-botao-focado-e-rotulos-das-alternativas.md`; Espaço no botão focado conferido de novo |
| A03 | Preferências ganhou "Atalhos de uma tecla: ligados/desligados" |
| A04 | Um título por rota, no idioma ativo |
| A05, A06 | Sem `color-contrast` nas telas e estados abaixo (o ponteiro sobre os botões não foi simulado) |
| A07 | Os cartões dos Flash Cards deixaram de ser controles; o teclado usa o botão "Virar" ou Espaço, e a face virada para trás sai da árvore de acessibilidade |
| A08 | Cabo de Guerra, Memória e Abrir a Caixa: o nome começa pelo texto visível |
| A09 | `aria-label` só em elementos com papel que o permite |
| A10 | Região de anúncio permanente na Arena e na tela do aluno (falta ouvir com leitor de tela) |
| A11 | Painel de atalhos (`?` e menu "Ajustes"), lido do mesmo mapeamento que trata as teclas |

### Sem violações do axe

- Início, login (claro e escuro), `/j`, página 404, Dashboard e Histórico (vazios).
- Lobby, revisão de perguntas, Resultados.
- Arena, nas 11 dinâmicas do lobby: pergunta ativa e, onde há, gabarito e placar; cartão virado na Memória; caixa aberta; ajuda de atalhos, menu "Ajustes" e tema escuro (Batalha de Equipes).

### Teclado conferido

- Primeiro Tab no lobby é "Pular para o conteúdo"; Enter leva ao título da aula.
- Tab percorre o lobby inteiro e volta ao começo; Enter em "Começar o jogo" abre a partida.
- `?` abre a ajuda e Esc fecha; Espaço no botão "+15s" focado soma o tempo sem pausar.
- Com os atalhos desligados, `?`, `M` e `1` não fazem nada.

### Continua sem auditar

- Leitor de tela (VoiceOver, TalkBack): anúncios, gráfico BNCC e cartas.
- Tela do aluno, sala ao vivo e QR Code (exigem sala real no Firebase).
- Admin e telas com professor autenticado, gráfico BNCC com dados, modal de tradução, Crypto Hack.
- Importar um arquivo só com o teclado.
- Zoom de 200%, alvos em aparelho real e itens que o axe marca como "incompletos".

### Limite conhecido

As imagens das perguntas têm apenas um nome genérico ("imagem da pergunta"): o baralho não guarda descrição da imagem, então não há texto equivalente ao conteúdo.
