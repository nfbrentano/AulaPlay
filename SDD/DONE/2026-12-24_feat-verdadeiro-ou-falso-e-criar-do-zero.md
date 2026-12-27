# [FEAT] Criar jogo do zero e perguntas de Verdadeiro ou Falso

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-26
> **Nota de conclusão:** Revalidada em 2026-12-26: `true-false-and-scratch.test.ts` (17/17), `typecheck`, `lint`, 501 testes unitários e `build:static` passaram com 0 erros. Itens diferidos para `SDD/2026-12-25_chore-validacao-manual-das-features.md`: qualidade de V/F gerada por IA real (`CA14` / `CT25`), criar/salvar/rascunho com login real (`CA01`, `CA18`–`CA20` / `CT26`), teste de 3 minutos com professor (`CT27`) e leitor de tela (`CA23` / `CT11`). A checagem de navegador local ficou bloqueada por permissão do macOS no Chrome DevTools (`EPERM`).

## Detalhes da Atividade

- **O que precisa ser feito:** Permitir que o professor crie um jogo sem importar uma aula e monte perguntas de Verdadeiro ou Falso (V/F) ou de múltipla escolha com 2 a 4 alternativas, à mão ou com IA.
- **Problema e evidência:**
  - **Sem caminho para começar do zero:** a tela inicial (`LauncherClient.tsx`) só cria um jogo a partir de imagem, arquivo ou texto. Quem já tem as perguntas prontas precisa importar algo e depois apagar o que veio.
  - **V/F existe, mas o professor não consegue criar:** o contrato (`packages/contracts/src/game.ts`) aceita `true_false`, e a importação reconhece V/F no material. No editor (`QuestionReviewDrawer.tsx`), "+ Nova Questão" cria sempre múltipla escolha com 4 alternativas, e não há como trocar o tipo nem adicionar ou remover alternativas.
  - **A IA só gera múltipla escolha:** os pedidos em `lib/client-ingest.ts` pedem múltipla escolha, e `mapAiRawToGameQuestion` grava sempre esse tipo.
  - **Textos de exemplo vão para o jogo:** a pergunta nova nasce como "Nova pergunta da aula" e "Alternativa A". Um campo apagado vira "Pergunta sem título" ou "Opção A" ao salvar (`lib/deck-portability.ts`). Nada impede levar isso para a turma.
  - **V/F não serve para três jogos:** Memória, Anagrama e Desembaralhar Frases usam o texto da resposta certa. Com V/F, a Memória teria várias cartas iguais, e o par certo dependeria de sorte.
  - **Edição difícil de recuperar:** o lobby grava cada alteração no aparelho, mas só quem ainda tem o endereço da sessão consegue voltar a ela.
  - **Falha silenciosa ao salvar:** acima de 145.000 caracteres, `saveTeacherDeck` não grava nada, e o editor mostra "Alterações salvas". Acima de 50 perguntas, a quantidade gravada fica errada.
- **Impacto de não fazer:** O professor que já tem suas perguntas leva mais tempo no AulaPlay do que em outra ferramenta, e o tipo de pergunta mais rápido de escrever fica de fora.
- **Para quem é destinado:** Professor que prepara o jogo com as próprias perguntas, com ou sem login.
- **História de usuário:** Como professor, quero criar um jogo escrevendo minhas perguntas, inclusive de Verdadeiro ou Falso, para usar o AulaPlay sem depender de slides.
- **Como saberemos que deu certo:** Um professor que nunca usou a função cria e inicia um jogo com 5 perguntas V/F em até 3 minutos, sem ajuda.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Botão "Criar do zero" na tela inicial, com ou sem login. Pede título (obrigatório) e ano de ensino (opcional), cria o jogo e abre o lobby com o editor de perguntas já aberto | P0 | CA01, CA02 |
| RF02 | O jogo criado do zero começa com uma pergunta vazia. Os campos mostram exemplos só como dica, nunca como conteúdo | P0 | CA01, CA03 |
| RF03 | No editor, o professor escolhe entre adicionar múltipla escolha e adicionar V/F | P0 | CA04 |
| RF04 | V/F tem sempre as opções "Verdadeiro" e "Falso", nessa ordem e sem edição, no idioma em que a pergunta foi criada. O professor escreve a afirmação e marca a certa. Na tradução, as opções recebem o par fixo do idioma de destino (Verdadeiro/Falso, True/False, Verdadero/Falso ou Vrai/Faux), sem passar pela IA, e a pergunta continua V/F | P0 | CA04, CA05, CA25 |
| RF05 | Converter múltipla escolha em V/F e o contrário, mantendo enunciado, explicação, BNCC e tempo. Se alternativas escritas forem perdidas, pede confirmação antes | P0 | CA06, CA07 |
| RF06 | Na múltipla escolha, adicionar e remover alternativas, de 2 a 4. As letras são refeitas em sequência. Ao remover a certa, o professor precisa marcar outra | P0 | CA08, CA09 |
| RF07 | Múltipla escolha com 2 alternativas continua múltipla escolha ao salvar, exportar e reabrir | P0 | CA10 |
| RF08 | Pergunta ativa incompleta (sem enunciado, com alternativa vazia ou sem resposta certa) impede iniciar o jogo, abrir sala por QR Code, exportar, traduzir e salvar o baralho. O editor mostra quais são e o que falta. A pergunta pode ficar sem resposta certa enquanto é editada, e o app nunca escolhe uma no lugar do professor | P0 | CA03, CA06, CA09, CA11 |
| RF09 | Memória, Anagrama e Desembaralhar Frases usam só as perguntas que não são V/F. O lobby informa quantas ficaram de fora. Se não sobrar nenhuma, o jogo não pode ser escolhido, e o motivo aparece | P0 | CA12, CA13 |
| RF10 | Na importação com IA, o professor escolhe "Múltipla escolha" (padrão), "Verdadeiro ou Falso" ou "Misturado". Vale para texto, arquivo e imagens. Nas V/F, o ano de ensino continua valendo para linguagem, tamanho do enunciado e tempo, mas não para a quantidade e o tamanho das alternativas | P1 | CA14, CA15, CA26 |
| RF11 | A escolha do RF10 vale só para perguntas geradas. As que já vêm prontas no material mantêm o tipo. Sem IA disponível, a tela avisa que a escolha não foi aplicada | P1 | CA16 |
| RF12 | "Regenerar com IA" mantém o tipo da pergunta | P1 | CA17 |
| RF13 | A tela inicial mostra os jogos com edições ainda não salvas na conta, com "Continuar" e "Descartar". Para isso, a sessão guardada registra o dono e se foi editada. Sessões anteriores a esta atividade não entram na lista | P1 | CA18, CA19, CA27 |
| RF14 | O rascunho de uma conta não aparece para outra conta no mesmo aparelho. O criado sem login aparece só sem login | P0 | CA20 |
| RF15 | Limite de 50 perguntas por jogo. Se o baralho não puder ser salvo, por tamanho ou falha, o editor avisa e nunca mostra "salvo" | P0 | CA21, CA22 |
| RF16 | Antes de salvar na conta, ou como cópia, um jogo com perguntas desativadas, o app informa quantas não serão salvas e pede confirmação. Se o professor cancela, nada é salvo e o rascunho continua | P0 | CA28 |
| RF17 | Rascunhos têm limite próprio de 15 e não são apagados por partidas jogadas nem por resultados guardados | P1 | CA29 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Tudo utilizável por teclado, com alvos de toque de 44 px. Botões, erros e avisos anunciados por leitor de tela | P0 | CA23 |
| RNF02 | Textos novos em pt-BR e en-US | P0 | CA05, CA23 |
| RNF03 | Baralhos salvos antes continuam abrindo, com os mesmos textos, sem migração | P0 | CA24 |
| RNF04 | Funciona na versão estática (Firebase Hosting) e sem Firebase configurado, exceto salvar na conta | P0 | CA01 |
| RNF05 | O pedido à IA leva só o conteúdo da aula, o ano e o tipo de pergunta, sem dados de alunos | P0 | CA14 |

### Dependências técnicas

- `packages/contracts/src/game.ts`: o contrato já aceita V/F e múltipla escolha com 2 a 4 alternativas. Não deve mudar
- `apps/lousa-viva/src/components/LauncherClient.tsx`: criar do zero, tipo de pergunta na importação e rascunhos
- `apps/lousa-viva/src/components/QuestionReviewDrawer.tsx` e `LobbyClient.tsx`: editor, avisos e escolha do jogo
- `apps/lousa-viva/src/lib/game-engine.ts`: pergunta nova, resposta certa ainda não marcada no estado do editor, conversão e seleção de perguntas de Memória, Anagrama e Desembaralhar Frases
- `apps/lousa-viva/src/lib/deck-portability.ts`: hoje define o tipo pela quantidade de alternativas (2 vira V/F), troca texto vazio por exemplo, marca a primeira alternativa quando falta a certa e salva só as perguntas ativas
- `apps/lousa-viva/src/lib/teacher-firestore.ts`: falha silenciosa por tamanho e limite de 50
- `apps/lousa-viva/src/lib/match-storage.ts`: guarda até 15 entradas por 7 dias neste aparelho, somando sessões e resultados, e não registra dono nem edição. O rascunho deve usar esse armazenamento, sem criar outro, com os dois registros e limite próprio
- `apps/lousa-viva/src/lib/client-ingest.ts`, `lib/grade-levels.ts`, `lib/ingest-service.ts` e `packages/quiz-extractor/src`: pedidos à IA, no navegador e no servidor. O validador de respostas da IA hoje descarta perguntas com 2 alternativas, e as instruções do ano pedem 3 ou 4 alternativas. A tradução fica em `client-ingest.ts`
- **Baralhos antigos:** uma pergunta gravada como V/F cujas opções não sejam um dos pares fixos do RF04, como "Sim/Não", deve ser tratada como múltipla escolha de 2 alternativas, sem alterar os textos
- **Conflito possível:** SDDs de interface pendentes (`ui-componentes-formulario-e-dialogo`, `ui-estados-de-tela-e-voz-e-tom`) citam as mesmas telas

### Recursos necessários

- Chave de IA válida, para conferir a qualidade das V/F geradas
- Um professor, para o teste de 3 minutos

## Critérios de Aceitação / Entregas

- [ ] **CA01:** Dado a tela inicial, sem login e sem Firebase, quando informo o título e confirmo "Criar do zero", então o lobby abre com o editor aberto e uma pergunta vazia. *(Helper validado em `true-false-and-scratch.test.ts`; fluxo no navegador diferido — `CT26`.)*
- [ ] **CA02:** Dado o formulário de "Criar do zero", quando confirmo sem título, então vejo o erro no campo e nenhum jogo é criado. *(Diferido para `CT26`.)*
- [x] **CA03:** Dado um jogo recém-criado, quando tento iniciar sem preencher a pergunta, então o jogo não começa, e o editor aponta o que falta. Nenhum texto de exemplo aparece para a turma. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA04:** Dado o editor, quando adiciono uma V/F, escrevo a afirmação e marco "Falso", então a pergunta fica completa, com as duas opções fixas e "Falso" como certa. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA05:** Dado o app em inglês, quando adiciono uma V/F, então as opções são "True" e "False". *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA06:** Dado uma múltipla escolha com alternativas escritas, quando a converto em V/F, então sou avisado de que elas serão apagadas. Se cancelo, nada muda; se confirmo, enunciado, explicação, BNCC e tempo são mantidos, e preciso marcar a certa. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA07:** Dado uma V/F, quando a converto em múltipla escolha, então ela passa a ter 4 alternativas vazias e fica incompleta até eu preencher. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA08:** Dado uma múltipla escolha com 4 alternativas, quando removo a B, então restam A, B e C em sequência, e a resposta certa continua sendo o mesmo texto. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA09:** Dado uma múltipla escolha, quando ela tem 2 alternativas, então não consigo remover outra; quando tem 4, não consigo adicionar. Se removo a certa, a pergunta fica incompleta até eu marcar outra. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA10:** Dado uma múltipla escolha com "Sim" e "Não", quando salvo, exporto em arquivo e reabro, então ela continua múltipla escolha, com os mesmos textos. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA11:** Dado um jogo com uma pergunta incompleta ativa, quando tento abrir sala, exportar, traduzir ou salvar na conta, então a ação é impedida com o motivo. Se desativo a pergunta e resta outra ativa e completa, a ação é liberada. *(Validado em `true-false-and-scratch.test.ts`.)*
- [ ] **CA12:** Dado um jogo com 5 perguntas de múltipla escolha e 3 V/F, quando escolho Memória, Anagrama ou Desembaralhar Frases, então vejo "3 perguntas de V/F ficam de fora", e só as 5 são usadas. *(Filtro lógico validado em `true-false-and-scratch.test.ts`; aviso visual diferido para `CT26`.)*
- [x] **CA13:** Dado um jogo só com V/F, quando abro a lista de jogos, então esses três aparecem indisponíveis, com o motivo, e os demais funcionam. Se um deles já estava escolhido, o jogo não inicia até eu trocar. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA14:** Dado que escolhi "Verdadeiro ou Falso" e há chave de IA, quando importo um texto, um arquivo ou imagens, então todas as perguntas geradas são V/F válidas, na quantidade pedida. *(IA simulada validada em `true-false-and-scratch.test.ts`; qualidade com IA real no `CT25`.)*
- [x] **CA15:** Dado que escolhi "Misturado" com 6 perguntas, quando importo, então recebo os dois tipos. Sem mexer na escolha, o resultado é só múltipla escolha, como hoje. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA16:** Dado que não há IA disponível, quando importo com "Verdadeiro ou Falso", então vejo o aviso de que a escolha não foi aplicada. Dado um material com perguntas prontas, então elas mantêm o tipo. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA17:** Dado uma V/F, quando uso "Regenerar com IA", então a nova pergunta também é V/F. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA18:** Dado que editei um jogo e fechei a página sem salvar na conta, quando volto à tela inicial no mesmo aparelho, então vejo o jogo e consigo continuar com tudo o que digitei. *(Persistência local validada em `true-false-and-scratch.test.ts`; fluxo com login no `CT26`.)*
- [ ] **CA19:** Dado um rascunho, quando salvo na conta ou confirmo "Descartar", então ele sai da lista. Um jogo aberto e não editado nunca entra nela. *(Filtro de editados validado; fluxo completo com login diferido para `CT26`.)*
- [x] **CA20:** Dado um rascunho da conta A, quando a conta B entra no mesmo aparelho, então ela não o vê. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA21:** Dado um jogo com 50 perguntas, quando tento adicionar ou duplicar outra, então a ação é impedida com o motivo. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA22:** Dado um baralho acima do tamanho permitido, ou uma falha de rede, quando salvo, então vejo o erro, a mensagem de "salvo" não aparece, e o rascunho continua no aparelho. *(Validado em `deck-save-errors.test.ts` e `true-false-and-scratch.test.ts`.)*
- [ ] **CA23:** Dado só o teclado ou um leitor de tela, em pt-BR e em en-US, quando crio um jogo com uma V/F e uma múltipla escolha, então concluo todas as etapas e ouço os erros. *(Diferido para `CT11`.)*
- [x] **CA24:** Dado um baralho salvo antes desta atividade, inclusive com V/F importada ou "Sim/Não", quando o reabro, então os textos e as respostas certas são os mesmos. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA25:** Dado uma V/F, quando traduzo o jogo para inglês, espanhol ou francês, salvo e reabro, então ela continua V/F, com o par fixo do idioma e a mesma resposta certa. *(Validado em `deck-translation.test.ts` / `true-false-and-scratch.test.ts`.)*
- [x] **CA26:** Dado um ano de ensino escolhido e o tipo "Verdadeiro ou Falso", quando importo, então recebo V/F com duas opções e o enunciado no limite do ano. *(Validado em `true-false-and-scratch.test.ts`.)*
- [x] **CA27:** Dado uma sessão guardada antes desta atividade, quando abro a tela inicial, então ela não aparece nos rascunhos e continua abrindo pelo endereço. *(Validado em `true-false-and-scratch.test.ts`.)*
- [ ] **CA28:** Dado um jogo com 2 perguntas desativadas, quando salvo na conta ou como cópia, então sou avisado de que as 2 não serão salvas. Se cancelo, nada é salvo, e as perguntas continuam no rascunho. *(Diferido para `CT26` com login real.)*
- [x] **CA29:** Dado um rascunho, quando jogo 15 partidas no mesmo aparelho dentro do prazo, então ele continua na lista. *(Validado em `true-false-and-scratch.test.ts`.)*

## O que a atividade não inclui

- Texto livre nas opções de V/F, como "Certo/Errado": motivo: decisão do PO. A múltipla escolha com 2 alternativas atende esse caso
- V/F em Memória, Anagrama e Desembaralhar Frases por meio de palavra-chave: motivo: decisão do PO. Pular é mais simples
- Tela própria de criação: motivo: decisão do PO. Seriam dois editores para manter
- Quiz de reforço com IA em V/F: motivo: o reforço tem fluxo próprio e continua com múltipla escolha
- Outros tipos de pergunta (várias certas, resposta escrita, ordenar): motivo: exigem mudar contrato, pontuação e celular do aluno
- Imagem nas perguntas: motivo: iniciativa separada, retirada pelo PO por enquanto
- Rascunho sincronizado entre aparelhos: motivo: salvar na conta já resolve

### Considerado para o futuro (P2)

- Colar uma lista de perguntas de uma vez
- Publicar o jogo criado na Biblioteca da escola

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Onde o professor começa um jogo do zero? | PO | Sim | Botão na tela inicial, que abre direto o editor do lobby | 2026-12-24 |
| D02 | O que fazer com V/F em Memória, Anagrama e Desembaralhar Frases? | PO | Sim | Pular as V/F e avisar | 2026-12-24 |
| D03 | O texto das opções de V/F é editável? | PO | Sim | Não, texto fixo | 2026-12-24 |
| D04 | O que mais entra além do essencial? | PO | Sim | Converter tipo, 2 a 4 alternativas, V/F com IA e rascunho automático | 2026-12-24 |
| D05 | No "Misturado", qual a proporção? A proposta é metade de cada, com a pergunta ímpar em múltipla escolha | PO | Não | | |
| D06 | Por quanto tempo o rascunho fica no aparelho? A proposta é manter 7 dias e até 15 rascunhos, contados à parte das partidas (RF17), com o prazo visível na lista | PO | Não | | |
| D07 | Basta avisar que as perguntas desativadas não são salvas na conta, como no RF16? Salvá-las exigiria mudar o contrato. A proposta é avisar | PO | Não | | |
| D08 | Flash Cards e Speaking Cards mostram o texto da resposta certa. Com V/F, a proposta é mantê-los assim, mostrando "Verdadeiro" ou "Falso" | PO | Não | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Criar do zero sem login | e2e | CA01, CA02 | Na versão estática e sem Firebase, confirmar sem título e depois com título | Erro no campo; depois, lobby com editor aberto e pergunta vazia |
| CT02 | Pergunta incompleta | unit + e2e | CA03, CA11 | Tentar iniciar, abrir sala, exportar, traduzir e salvar com enunciado vazio, alternativa vazia e sem resposta certa; repetir com a pergunta desativada | Tudo impedido com o motivo; liberado quando a incompleta está desativada |
| CT03 | Adicionar V/F | unit + e2e | CA04, CA05 | Criar em pt-BR e em en-US e jogar na lousa e na sala por QR Code | Opções fixas no idioma certo e pontuação correta |
| CT04 | Converter o tipo | unit | CA06, CA07 | Converter nos dois sentidos, cancelando e confirmando | Só as alternativas mudam, e só depois da confirmação |
| CT05 | Adicionar e remover alternativas | unit | CA08, CA09 | Remover a primeira, a do meio, a última e a certa; tentar passar de 2 e de 4 | Letras em sequência, resposta certa preservada e limites respeitados |
| CT06 | Múltipla escolha com 2 alternativas | unit | CA10 | Salvar, exportar, importar e reabrir "Sim/Não" | Tipo e textos preservados |
| CT07 | Jogos que pulam V/F | unit + e2e | CA12, CA13 | Iniciar os três jogos com 5 + 3 perguntas e só com V/F; escolher Memória e depois converter tudo para V/F | Só as 5 usadas; indisponível com motivo quando não sobra nenhuma |
| CT08 | IA por tipo | integração | CA14, CA15 | Com IA simulada, importar texto, arquivo e imagens nas três escolhas, no navegador e nas rotas de servidor | Tipos e quantidades corretos; padrão igual ao de hoje |
| CT09 | Qualidade da V/F gerada | manual | CA14 | Com IA real, gerar 10 V/F de 3 aulas | Um professor confirma o gabarito, e há verdadeiras e falsas em cada aula |
| CT10 | Sem IA e material com perguntas prontas | integração | CA16 | Importar sem chave de IA e importar um arquivo com V/F e múltipla escolha | Aviso exibido; tipos do material mantidos |
| CT11 | Regenerar uma V/F | integração | CA17 | Regenerar com IA simulada, inclusive com resposta de 4 alternativas | A pergunta continua V/F; resposta inválida é recusada sem perder a original |
| CT12 | Rascunho | e2e | CA18, CA19 | Editar, fechar a aba e voltar; continuar, salvar e descartar; abrir outro jogo sem editar | Lista mostra só jogos com edição pendente |
| CT13 | Aparelho compartilhado | integração | CA20 | Criar rascunho na conta A, sair e entrar na B; repetir sem login | Cada um vê só os próprios |
| CT14 | Limites ao salvar | unit + integração | CA21, CA22 | Tentar a 51ª pergunta; salvar acima de 145.000 caracteres e com a rede desligada | Aviso claro, sem "salvo", e rascunho mantido |
| CT15 | Acessibilidade | manual | CA23 | Percorrer a criação só com teclado e com leitor de tela, nos dois idiomas | Todas as etapas concluídas |
| CT16 | Baralhos antigos | unit | CA24 | Abrir baralhos com múltipla escolha, V/F importada e "Sim/Não" marcada como V/F | Textos e respostas iguais |
| CT17 | Traduzir V/F | unit + integração | CA25 | Com IA simulada, traduzir para inglês, espanhol e francês, salvar e reabrir | Continua V/F, com o par fixo e a mesma resposta certa |
| CT18 | V/F com ano de ensino | integração | CA26 | Importar V/F com o 1º ano e com a 3ª série, com IA simulada | Pedido sem regra de 3 ou 4 alternativas; duas opções em todas |
| CT19 | Salvar com desativadas | unit + e2e | CA28 | Desativar 2 perguntas e salvar, cancelando e confirmando; repetir em "Salvar cópia" | Aviso com a quantidade; nada salvo ao cancelar |
| CT20 | Sessões e limite de rascunhos | unit | CA27, CA29 | Carregar uma sessão no formato antigo; criar um rascunho e registrar 15 partidas | Sessão antiga fora da lista; rascunho mantido |

## URL Complementar

- Documentação técnica: `packages/contracts/src/game.ts`, `apps/lousa-viva/src/components/QuestionReviewDrawer.tsx`, `apps/lousa-viva/src/lib/game-engine.ts`, `apps/lousa-viva/src/lib/deck-portability.ts`
- Protótipo / mockup: N/A: usa o editor e os componentes que já existem
- Discussões relacionadas: `SDD/2026-12-23_feat-seletor-de-ano-e-nivel-das-perguntas.md`, `SDD/DONE/2026-12-22_jogo-da-memoria.md`, `SDD/DONE/2026-12-22_jogo-anagrama.md`
- Referências de design: N/A: segue os padrões atuais do lobby e da tela inicial
- Requisitos originais: levantamento de features e respostas do PO em 2026-12-24
- Issue / PR relacionado: a preencher após abrir o PR
