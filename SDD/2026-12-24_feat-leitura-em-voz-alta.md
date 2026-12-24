# [FEAT] Leitura em voz alta das perguntas

> **Status:** Em revisão
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-24

## Detalhes da Atividade

- **O que precisa ser feito:** Ler em voz alta a pergunta e as alternativas, na lousa e no celular do aluno, com a voz do próprio aparelho.
- **Problema e evidência:**
  - **Nenhuma leitura no app:** os sons de `lib/sound-effects.ts` são só efeitos. Não há uso da fala do navegador.
  - **O professor lê sozinho:** o guia `docs/skills/perguntas-por-ano-de-ensino.md` já conta com "o professor pode ler em voz alta" no 1º e no 2º ano. Na sala por QR Code no ritmo do aluno, cada um está em uma pergunta diferente, e ele não consegue ler para todos.
  - **O tempo corre durante a leitura:** a lousa só para o cronômetro se o professor pausar o jogo à mão.
  - **O idioma do conteúdo é desconhecido:** o baralho não guarda o próprio idioma, e o app traduz baralhos para inglês, espanhol e francês. Sem essa informação, um texto em espanhol seria lido com pronúncia de português.
- **Impacto de não fazer:** Alunos em alfabetização, com dislexia ou com baixa visão dependem de alguém para ler, e o resultado mede leitura em vez do conteúdo da aula.
- **Para quem é destinado:** Professor que conduz o jogo na lousa e aluno que joga pelo celular, em especial do 1º ao 3º ano e quem tem dificuldade de leitura.
- **História de usuário:** Como aluno que ainda lê devagar, quero ouvir a pergunta e as alternativas, para responder pelo que sei.
- **Como saberemos que deu certo:** Em uma turma de 1º ou 2º ano, os alunos respondem a um jogo de 5 perguntas sem que o professor precise ler nenhuma.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Botão "Ouvir" junto da pergunta, na lousa, na tela do professor da sala por QR Code e no celular do aluno. Durante a leitura, vira "Parar" | P0 | CA01, CA02 |
| RF02 | Lê o enunciado e depois cada alternativa, com a letra antes do texto. Alternativas eliminadas pela ajuda não são lidas | P0 | CA01, CA03 |
| RF03 | Leitura automática de cada pergunta nova, desligada por padrão. Cada aparelho tem a própria escolha, que fica guardada nele | P0 | CA04, CA05 |
| RF04 | Na lousa, o cronômetro espera a leitura terminar e continua de onde parou. Vale para o botão e para a automática | P0 | CA06, CA07 |
| RF05 | Na sala por QR Code, o tempo não muda por causa da leitura, em nenhum modo | P0 | CA08 |
| RF06 | A leitura para ao responder, revelar, avançar, pausar, sair da tela ou esconder a aba. Nunca há duas leituras ao mesmo tempo no aparelho | P0 | CA02, CA09 |
| RF07 | Só lê o que está visível para quem joga. Nunca antecipa a resposta, a explicação ou o lado escondido de uma carta | P0 | CA10, CA11 |
| RF08 | Depois de revelada a resposta, "Ouvir" lê a resposta certa e a explicação | P1 | CA10 |
| RF09 | O baralho guarda o idioma do conteúdo: português (padrão), inglês, espanhol ou francês. A tradução grava o idioma escolhido, e o professor pode corrigi-lo no lobby | P0 | CA12, CA13 |
| RF10 | A voz usada é a do idioma do conteúdo, não a do idioma do app. Em sala com baralhos de idiomas diferentes, cada pergunta usa o seu | P0 | CA12, CA13 |
| RF11 | Sem voz no idioma do conteúdo, o botão não aparece, e um aviso curto explica o motivo. O jogo segue normal | P0 | CA14 |
| RF12 | Velocidade "Normal" ou "Devagar", guardada no aparelho | P1 | CA05 |
| RF13 | O professor pode desligar a leitura no celular dos alunos ao abrir a sala, para atividades que avaliam leitura. Vem ligada | P1 | CA15 |
| RF14 | O texto é preparado para a fala: lacunas ("____") são lidas como "lacuna" no idioma do conteúdo, e símbolos decorativos são ignorados | P1 | CA16 |
| RF15 | Atalho "L" na lousa para ouvir e parar, exceto no Anagrama, que usa as letras | P2 | CA17 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Usa só a fala do navegador, sem chave, custo ou biblioteca nova. O AulaPlay não grava áudio nem usa o microfone | P0 | CA18 |
| RNF02 | Dá preferência a vozes instaladas no aparelho. Se só houver voz online, ela só é usada depois de um aviso de que o texto da pergunta passa pelo serviço do navegador. Nome e apelido nunca são lidos | P0 | CA18 |
| RNF03 | Se a voz travar ou não avisar que terminou, o cronômetro da lousa volta sozinho | P0 | CA07 |
| RNF04 | Botão utilizável por teclado, com alvo de 44 px e estado anunciado. A leitura automática não liga sozinha para quem usa leitor de tela | P0 | CA17 |
| RNF05 | Textos novos em pt-BR e en-US | P0 | CA17 |
| RNF06 | Baralhos antigos, salas abertas pela versão anterior e navegadores sem fala continuam funcionando | P0 | CA14, CA19 |

### Dependências técnicas

- Fala do navegador (`speechSynthesis`): as vozes variam por sistema, podem carregar com atraso e às vezes não avisam o fim da fala
- Alguns navegadores só permitem som depois de um toque na página. A leitura automática precisa tratar esse bloqueio
- `apps/lousa-viva/src/components/arena/ArenaStageContent.tsx` e `ArenaClient.tsx`: botão e cronômetro da lousa. A espera pela leitura não pode usar a pausa manual (`paused`), que é gravada e continuaria valendo depois de recarregar a página
- `apps/lousa-viva/src/components/`: `StudentControllerClient.tsx`, `QrLiveArenaClient.tsx`, `LobbyClient.tsx`, `LobbyShareDevicesPanel.tsx`, `FlashCardsStage.tsx`, `MemoryBoardClient.tsx`, `SpeakingCardsStage.tsx`, `TugOfWarStage.tsx`, `UnjumbleBoard.tsx` e `AnagramBoard.tsx`
- `packages/contracts/src/game.ts`: campo opcional de idioma em `GameDeckMetadataSchema`. Precisa ser mantido ao salvar, exportar, traduzir, reaplicar e gerar reforço (`lib/deck-portability.ts`, `lib/client-ingest.ts`, `lib/game-engine.ts`)
- `apps/lousa-viva/src/lib/live-room-firestore.ts`: o idioma pode ir dentro das perguntas da sala, sem mudar regras. O RF13 exige um campo novo na sala e mudança em `firestore.rules`, publicada antes do app
- `apps/lousa-viva/src/lib/match-storage.ts`: preferências do aparelho, como a do som
- **Relação com SDDs de interface pendentes:** `SDD/2026-12-24_ui-preferencias-tema-idioma-som-movimento.md` cria um painel que deve receber a leitura automática e a velocidade; `SDD/2026-12-24_ui-acessibilidade-e-atalhos-de-teclado.md` muda os atalhos. Se eles vierem antes, seguir o que definirem

### Recursos necessários

- Aparelhos reais para teste: Android com Chrome, iPhone com Safari, Windows com Chrome e Edge, Chromebook e, se houver, a lousa digital da escola
- Uma turma ou professor de 1º ou 2º ano para validar a clareza da voz

## Critérios de Aceitação / Entregas

- [ ] **CA01:** Dado uma pergunta na lousa, na tela do professor da sala ou no celular, quando toco em "Ouvir", então ouço o enunciado e cada alternativa com a sua letra, na ordem da tela.
- [ ] **CA02:** Dado uma leitura em andamento, quando toco em "Parar", então ela para na hora. Se toco em "Ouvir" de novo, recomeça do início, sem sobrepor vozes.
- [ ] **CA03:** Dado que a ajuda eliminou duas alternativas, quando toco em "Ouvir", então só as restantes são lidas.
- [ ] **CA04:** Dado a leitura automática ligada, quando surge uma pergunta nova, então ela é lida uma vez. Dado um aparelho que nunca mexeu na opção, então nada é lido sozinho.
- [ ] **CA05:** Dado que liguei a leitura automática e escolhi "Devagar", quando volto ao app no mesmo aparelho, então as escolhas continuam. Os outros aparelhos da sala não mudam.
- [ ] **CA06:** Dado 20 segundos restantes na lousa, quando a leitura leva 8 segundos, então o cronômetro fica em 20 até ela terminar e depois continua.
- [ ] **CA07:** Dado uma leitura na lousa, quando a voz falha, não avisa o fim ou a página é recarregada, então o cronômetro volta a correr sem ação do professor. Se o jogo já estava pausado à mão, continua pausado.
- [ ] **CA08:** Dado uma sala por QR Code, inclusive no Contrarrelógio e no Crypto Hack, quando um aluno ou o professor usa "Ouvir", então o tempo e a pontuação de todos seguem como sem leitura.
- [ ] **CA09:** Dado uma leitura em andamento, quando respondo, a resposta é revelada, a pergunta avança, o jogo é pausado, saio da tela ou escondo a aba, então a voz para.
- [ ] **CA10:** Dado uma pergunta ainda sem resposta, quando toco em "Ouvir", então nada indica qual é a certa. Depois de revelada, ouço a resposta certa e a explicação.
- [ ] **CA11:** Dado Memória, Flash Cards, Anagrama ou Desembaralhar Frases, quando uso a leitura, então só ouço o texto visível: carta aberta, lado virado, enunciado ou instrução.
- [ ] **CA12:** Dado um baralho traduzido para espanhol e o app em português, quando toco em "Ouvir", então a voz é em espanhol. Em um baralho antigo, sem idioma, a voz é em português, e posso corrigir no lobby.
- [ ] **CA13:** Dado uma sala com um baralho em português e outro em inglês, quando as perguntas passam, então cada uma é lida no próprio idioma. O idioma continua gravado depois de salvar, exportar e reabrir.
- [ ] **CA14:** Dado um aparelho sem voz no idioma do conteúdo, ou um navegador sem fala, quando abro a pergunta, então vejo o aviso no lugar do botão, e o jogo funciona por completo.
- [ ] **CA15:** Dado que desliguei a leitura dos alunos ao abrir a sala, quando eles jogam, então o botão não aparece no celular, e o da minha tela continua.
- [ ] **CA16:** Dado o enunciado "O céu é ____ ⭐", quando é lido, então ouço "O céu é lacuna", sem descrição do símbolo.
- [ ] **CA17:** Dado só o teclado ou um leitor de tela, em pt-BR e em en-US, quando uso a leitura, então consigo iniciar e parar, o estado é anunciado, e ela não começa sozinha sem eu ter ligado. O atalho "L" funciona na lousa e digita a letra no Anagrama.
- [ ] **CA18:** Dado um aparelho com voz instalada, quando uso a leitura, então o AulaPlay não faz nenhuma requisição de rede por causa dela. Se só houver voz online, vejo o aviso e escolho antes do primeiro uso.
- [ ] **CA19:** Dado um navegador que bloqueia som sem toque, quando a leitura automática está ligada e a primeira pergunta aparece, então vejo "Toque para ouvir" e, depois do toque, as próximas são lidas sozinhas. O cronômetro não fica parado nesse meio-tempo.

## O que a atividade não inclui

- Voz gerada por IA: motivo: decisão do PO. Tem custo, exige chave e guardar áudios
- Tempo extra para todos quando a leitura está ligada: motivo: decisão do PO. O professor já pode aumentar o tempo da pergunta
- Tempo extra individual no Contrarrelógio: motivo: a pontuação depende de um tempo igual para todos
- Responder por voz: motivo: exige microfone, que o app bloqueia hoje, e envolve dados de crianças
- Ler menus, placar e relatórios: motivo: é papel do leitor de tela
- Descrever as imagens das perguntas: motivo: não há descrição gravada; depende da iniciativa de imagens
- Detectar o idioma pelo texto: motivo: erra em frases curtas; o professor corrige no lobby
- Leitura em `apps/lousa-realtime`: motivo: a sala por QR Code atual usa o Firestore

### Considerado para o futuro (P2)

- Destacar na tela a alternativa que está sendo lida
- Ouvir uma alternativa isolada
- Escolher entre as vozes do aparelho

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Em quais telas existe a leitura? | PO | Sim | Lousa e celular do aluno | 2026-12-24 |
| D02 | Quando a pergunta é lida? | PO | Sim | Pelo botão, com opção automática desligada por padrão | 2026-12-24 |
| D03 | O que fazer com o cronômetro? | PO | Sim | Pausar só na lousa; na sala por QR Code o tempo segue normal | 2026-12-24 |
| D04 | De onde vem a voz? | PO | Sim | Voz do aparelho | 2026-12-24 |
| D05 | O professor pode desligar a leitura no celular dos alunos (RF13)? A proposta é sim, vindo ligada | PO | Não | | |
| D06 | O botão de som (M) também silencia a leitura? A proposta é: silencia a automática, mas "Ouvir" sempre funciona, porque foi um pedido direto | PO | Não | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Ouvir e parar | unit (fala simulada) + e2e | CA01, CA02, CA03 | Ouvir, parar, tocar várias vezes seguidas e ouvir após eliminar alternativas, nas três telas | Texto e ordem certos; uma voz por vez |
| CT02 | Leitura automática | unit + e2e | CA04, CA05 | Ligar, passar 3 perguntas, recarregar e abrir em outro aparelho; repetir sem mexer na opção | Uma leitura por pergunta; escolha só no aparelho |
| CT03 | Cronômetro da lousa | unit | CA06, CA07 | Simular fim normal, erro, fim que nunca chega, recarga no meio e jogo já pausado | O tempo espera e sempre volta; a pausa manual é respeitada |
| CT04 | Tempo na sala por QR Code | integração (emulador) | CA08 | Contrarrelógio e Crypto Hack, com e sem leitura | Prazos e pontos iguais |
| CT05 | Interromper | unit + manual | CA09 | Responder, revelar, avançar, pausar, sair e esconder a aba durante a fala | A voz para em todos os casos |
| CT06 | Não revelar a resposta | unit | CA10, CA11 | Conferir o texto falado em cada tipo de jogo, antes e depois de revelar | Só o texto visível |
| CT07 | Idioma | unit + integração | CA12, CA13 | Traduzir, salvar, exportar, reabrir, gerar reforço e abrir sala com dois idiomas; usar baralho antigo | Voz certa por pergunta; idioma mantido |
| CT08 | Sem voz ou sem fala | unit | CA14 | Simular navegador sem fala, lista vazia, lista que chega atrasada e só vozes de outro idioma | Aviso quando falta voz; botão aparece quando a lista chega |
| CT09 | Leitura desligada pelo professor | integração (emulador) | CA15 | Abrir sala com a leitura desligada, ligada e pela versão anterior do app | Botão conforme a escolha; sala antiga funciona |
| CT10 | Preparar o texto | unit | CA16 | Lacunas de vários tamanhos, emojis, números, frações e siglas | Texto falado compreensível e sem perda de conteúdo |
| CT11 | Teclado e leitor de tela | manual | CA17 | Usar TalkBack, VoiceOver e NVDA nos dois idiomas; testar "L" em cada jogo | Estado anunciado; sem início automático indevido |
| CT12 | Privacidade | manual | CA18 | Observar a rede durante a leitura com voz instalada e com voz online | Sem requisição do AulaPlay; aviso antes da voz online |
| CT13 | Bloqueio de som | manual | CA19 | Entrar direto no jogo, com a automática ligada, no iPhone e no Android | "Toque para ouvir", e o tempo não trava |
| CT14 | Aparelhos reais e turma | manual | CA01, CA06, CA14 | Jogar 5 perguntas em cada aparelho disponível e com uma turma de 1º ou 2º ano | Voz clara; anotar os aparelhos sem voz |

## URL Complementar

- Documentação técnica: [SpeechSynthesis no MDN](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis), `apps/lousa-viva/src/lib/sound-effects.ts`, `packages/contracts/src/game.ts`
- Protótipo / mockup: N/A: usa os botões que já existem na lousa e no celular
- Discussões relacionadas: `SDD/DONE/2026-12-22_traducao-automatica-baralho.md`, `SDD/DONE/2026-12-22_seletor-idioma-pt-br-en-us.md`, `docs/skills/perguntas-por-ano-de-ensino.md`
- Referências de design: N/A: segue os padrões atuais da lousa e do celular
- Requisitos originais: levantamento de features e respostas do PO em 2026-12-24
- Issue / PR relacionado: a preencher após abrir o PR
