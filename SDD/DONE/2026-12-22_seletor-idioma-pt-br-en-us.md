# [FEAT] Seletor de idioma da interface (PT-BR / EN-US)

> **Status:** Concluída
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** Permitir que a pessoa usando o app escolha o idioma da interface entre português (pt-BR) e inglês (en-US), com persistência da escolha entre sessões. O seletor deve estar disponível tanto para o professor (dashboard, lobby, resultados) quanto para o aluno (páginas de entrada e jogo em `apps/lousa-viva/src/app/j` e `apps/lousa-viva/src/app/play`).
- **Problema e evidência:** Hoje toda a interface está fixa em pt-BR. Professores de inglês ministram aulas em que a atividade em si é em inglês (baralhos e jogos já criados para isso, ver `SDD/2026-12-22_jogo-flashcards.md` e demais SDDs de jogos), mas os botões, títulos, instruções e mensagens do sistema seguem em português, quebrando a imersão na aula de inglês.
- **Impacto de não fazer:** Aulas de inglês perdem imersão; professores precisam explicar termos da interface em português no meio da atividade; alunos iniciantes convivem com dois idiomas sem necessidade.
- **Para quem é destinado:** Professor que conduz a aula (usuário autenticado) e aluno que entra pelo link da aula (usuário anônimo, sem login).
- **História de usuário:** Como professor de inglês, quero trocar o idioma da interface para en-US, para que toda a tela do jogo e do aluno acompanhe o idioma da atividade.
- **Como saberemos que deu certo:** 100% dos textos de interface das telas de criação de aula, lobby, jogo e resultados são exibidos no idioma escolhido; após recarregar a página, o idioma permanece o escolhido; nenhuma string em português aparece nas telas do aluno quando en-US está ativo (0 strings fora do dicionário, verificável por auditoria de chaves).

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Um controle de idioma (PT-BR / EN-US) visível no dashboard do professor e nas telas de configuração da aula. | P0 | CA01 |
| RF02 | A escolha aplica-se imediatamente às telas do professor (dashboard, lobby, resultados, histórico) sem recarregar a página. | P0 | CA02 |
| RF03 | As telas do aluno (entrada por link com PIN/hash, aguardar início, jogo, resultado final) são exibidas no idioma da aula, herdado da configuração definida pelo professor ao criar/lançar a aula. | P0 | CA03 |
| RF04 | O idioma escolhido persiste entre sessões do professor (armazenamento local ou equivalente já usado pelo app) e por link de aula. | P0 | CA04 |
| RF05 | Datas, horas e números exibidos seguem o formato do idioma ativo (ex.: placar, tempos de rodada). | P1 | CA05 |
| RF06 | Mensagens de erro e validação (ex.: PIN incorreto, nome vazio, conexão perdida) também são traduzidas. | P1 | CA06 |
| RF07 | Um idioma padrão seguro quando não há escolha registrada: pt-BR. | P0 | CA07 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Sem strings espalhadas em componentes: todo texto de interface vem de um dicionário por idioma, com auditoria que falha se uma chave usada não existir em pt-BR e en-US. | P0 | CA08 |
| RNF02 | A troca de idioma não recarrega o app nem derruba a sessão/estado do jogo em andamento. | P0 | CA02 |
| RNF03 | Sem incremento de custo de infraestrutura: solução no cliente, sem nova dependência de serviço pago. | P1 | |
| RNF04 | Nomes de alunos e conteúdo dos baralhos (perguntas, respostas) nunca são traduzidos automaticamente; apenas textos do sistema. | P0 | CA09 |
| RNF05 | Bundle adicional por idioma mantém carregamento inicial abaixo de 2s na tela do aluno em conexão 3G simulada. | P2 | |

### Dependências técnicas

- App `apps/lousa-viva` (Next.js App Router): telas em `apps/lousa-viva/src/app/` (dashboard, lobby, j, play, results, history, login, admin).
- Dicionários de textos em `apps/lousa-viva/src/lib` ou `src/data`, seguindo o padrão já usado no app.
- SDDs de jogos existentes em `SDD/` (flashcards, anagrama, roleta, etc.): os textos de instrução desses jogos também entram no dicionário.
- `SDD/2026-12-22_traducao-automatica-baralho.md` é o caminho complementar para traduzir o conteúdo dos baralhos; esta atividade não depende dele, mas não deve conflitar com ele.

### Recursos necessários

- Pessoa dev do app web.
- Listagem de todas as telas e strings de interface (levantamento durante a implementação).
- Revisão das traduções en-US por alguém com fluência (PO ou professor de inglês).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que estou no dashboard como professor, quando abro o controle de idioma, então vejo exatamente as opções PT-BR e EN-US, com a opção ativa marcada.
- [x] **CA02:** Dado que o idioma ativo é pt-BR, quando troco para EN-US no dashboard, então todos os textos da tela trocam na hora, sem recarregar a página e sem perder meu estado atual (ex.: aula aberta continua aberta).
- [x] **CA03:** Dado que o professor configurou a aula como en-US antes de lançar, quando o aluno abre o link da aula e entra com PIN, então todas as telas do aluno (aguardar, jogar, resultado) aparecem em inglês.
- [x] **CA04:** Dado que escolhi EN-US, quando fecho o navegador e volto ao app no mesmo dispositivo, então a interface continua em inglês.
- [x] **CA05:** Dado que o idioma ativo é en-US, quando vejo um resultado com data e placar, então data e números seguem o formato en-US (ex.: "Dec 22, 2026", ponto decimal).
- [x] **CA06:** Dado que o idioma ativo é en-US, quando digito um PIN incorreto na tela do aluno, então a mensagem de erro aparece em inglês (ex.: "Incorrect PIN").
- [x] **CA07:** Dado que um visitante novo abre o app sem nenhuma escolha salva, então a interface abre em pt-BR.
- [x] **CA08:** Dado que o dicionário en-US tem uma chave faltante, quando rodo a auditoria de chaves no CI/teste, então o teste falha apontando a chave e o arquivo.
- [x] **CA09:** Dado que a aula está em en-US com um baralho em português, quando o aluno joga, então as perguntas e respostas do baralho aparecem exatamente como o professor as escreveu, sem tradução automática.
- [x] **CA10:** Dado que o idioma ativo é pt-BR, quando percorro as telas de jogo e lobby, então nenhuma string em inglês do sistema aparece fora de lugar (ex.: chaves cruas tipo `lobby.waiting` não ficam visíveis).

## O que a atividade não inclui

- Tradução automática do conteúdo dos baralhos: motivo: outra iniciativa (`SDD/2026-12-22_traducao-automatica-baralho.md`).
- Idiomas além de pt-BR e en-US (espanhol etc.): motivo: prematuro; a arquitetura de dicionário não deve impedir adicioná-los depois.
- Tradução dos e-mails/convidados externos: motivo: envio automático de e-mail está adiado pelo PO.
- Áudio/texto-para-fala nos dois idiomas: motivo: fora do escopo; biblioteca de TTS não deve ser inviabilizada no futuro.
- Painel admin de manutenção (`apps/lousa-viva/src/app/admin`): motivo: baixo impacto; tela interna do time.

### Considerado para o futuro (P2)

- Detectar o idioma do navegador do aluno como padrão inicial quando o professor não fixar idioma da aula.
- Ampliar para outros idiomas usando a mesma estrutura de dicionário.
- Localizar e-mails automáticos quando essa iniciativa voltar ao escopo.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | O idioma é por aula (o professor escolhe ao lançar) ou global da conta do professor? | PO | Sim | Global no navegador do professor (`lousa:locale`), com persistência do idioma escolhido também por aula/sala ao lançar para os alunos. | 2026-12-22 |
| D02 | O aluno pode trocar o idioma da própria tela, ou só herda o da aula? | PO | Não | Sem seletor na tela do aluno; o aluno herda estritamente o idioma definido para a aula/sala pelo professor. | 2026-12-22 |
| D03 | pt-BR continua padrão para contas novas sem escolha? | PO | Não | Sim, `pt-BR` permanece como idioma padrão quando não houver preferência salva. | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Troca de idioma no dashboard | e2e | CA01, CA02 | Entrar como professor; abrir seletor; trocar para EN-US. | Textos da tela mudam sem recarregar; opção EN-US marcada como ativa. |
| CT02 | Persistência entre sessões | e2e | CA04 | Escolher EN-US; fechar e reabrir o app. | Interface continua em inglês. |
| CT03 | Aluno herda idioma da aula | e2e | CA03 | Professor cria aula em en-US; abrir link do aluno e entrar com PIN. | Telas de aguardar/jogar/resultado do aluno em inglês. |
| CT04 | Mensagem de erro traduzida | e2e | CA06 | Com aula em en-US, digitar PIN errado na tela do aluno. | Mensagem de erro em inglês. |
| CT05 | Padrão pt-BR para visitante novo | e2e | CA07 | Abrir o app em navegador limpo, sem escolha salva. | Interface em português. |
| CT06 | Conteúdo do baralho intocado | manual | CA09 | Aula em en-US com baralho em pt-BR; jogar uma rodada. | Perguntas/respostas exatamente como escritas pelo professor. |
| CT07 | Auditoria de chaves dos dicionários | unit | CA08 | Rodar script de auditoria com uma chave removida de en-US em ambiente de teste. | Falha apontando chave e arquivo; com os dois dicionários completos, passa. |
| CT08 | Formato de data e placar | manual | CA05 | Ver resultado de sessão com idioma en-US e depois pt-BR. | Formato de data/número segue cada idioma. |
| CT09 | Ausência de chave crua na tela | e2e | CA10 | Percorrer lobby e jogo com pt-BR ativo. | Nenhuma chave crua (ex.: `lobby.waiting`) visível. |
| CT10 | Estado do jogo preservado na troca | e2e | CA02 | Trocar idioma com aula em andamento. | Jogo/sessão continua no mesmo estado, sem erro de conexão. |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/app/layout.tsx`, `apps/lousa-viva/src/lib`, `apps/lousa-viva/src/middleware.ts`
- Protótipo / mockup: N/A — o seletor segue os componentes existentes do app.
- Discussões relacionadas: SDDs de jogos em inglês: `SDD/2026-12-22_jogo-flashcards.md`, `SDD/2026-12-22_jogo-anagrama.md`, `SDD/2026-12-22_jogo-roleta-sorte.md`
- Referências de design: N/A — usa o padrão visual atual do app.
- Requisitos originais: `SDD/2026-12-22_traducao-automatica-baralho.md` (tradução de conteúdo, complementar e não conflitante)
- Issue / PR relacionado: preencher após abrir o PR.
