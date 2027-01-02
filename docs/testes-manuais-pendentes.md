# Checklist de Testes Manuais Pendentes — AulaPlay

> **Lista de 2026-12-27, desatualizada.** O roteiro completo (CT01 a CT76), os ambientes e os resultados estão em [`SDD/2026-12-25_chore-validacao-manual-das-features.md`](../SDD/2026-12-25_chore-validacao-manual-das-features.md).

Atualizado em: 2026-12-27  
Fontes: [`SDD/DONE/2026-12-24_feat-chave-de-ia-por-escola.md`](../SDD/DONE/2026-12-24_feat-chave-de-ia-por-escola.md) e [`SDD/2026-12-25_chore-validacao-manual-das-features.md`](../SDD/2026-12-25_chore-validacao-manual-das-features.md).

> **Antes de testar em produção:** use apenas contas, escolas e jogos identificados como teste e apague-os ao encerrar a rodada. Nunca registre nomes, fotos ou voz de alunos reais.

---

## 1. Novos testes — Chave de IA por escola e controle de consumo

**Pré-requisito:** publicar [`firestore.rules`](../firestore.rules) e [`firestore.indexes.json`](../firestore.indexes.json) no projeto Firebase (ou iniciar o emulador local para o teste de regras).

- [ ] **Emulador de regras (`CT08` / `CA13`):** rodar `RULES_EMULATOR_PORT=8089 pnpm --filter @lousa-viva/web vitest run school-ai-keys.emulator` e confirmar que os 2 testes passam (professor ativo só lê chave da própria escola e só soma ao próprio uso; professor desativado, aluno, visitante e outra escola são bloqueados).
- [ ] **Cadastro, bloqueio de duplicidade e troca de chave no `/admin` (`CA01`–`CA03`):**
  1. Na aba **Chaves de IA**, escolher `Quem pode usar: Escola`, conferir o aviso sobre projeto próprio/limite no Google AI Studio e validar que não salva sem marcar a confirmação.
  2. Tentar ativar uma segunda chave para a mesma escola ou reutilizar a mesma chave em outra escola e conferir a mensagem de bloqueio.
  3. Usar **Trocar chave** em uma escola ativa, gerar perguntas em seguida como professor dessa escola e confirmar na aba **Consumo de IA** que a troca não interrompeu o uso e o total mensal continuou somando.
- [ ] **Seletor "Escola em uso" e isolamento da chave geral (`CA04`–`CA06`):**
  1. Entrar como professor vinculado a duas escolas (Escola A com chave e Escola B sem chave, havendo uma chave geral `"Todos os professores"` ativa).
  2. Verificar que `"Escola em uso"` aparece em Início (`/`), Lobby (`/lobby/[sessionId]`), Resultados (`/results/[sessionId]`) e Biblioteca (`/library`), mantendo a escolha sincronizada entre as telas.
  3. Trocar para a Escola B (sem chave) e tentar gerar com IA (imagens, regenerar, traduzir ou reforço): confirmar que exibe o aviso de escola sem chave e **não** usa a chave geral.
- [ ] **Consumo real vs. painel do Google AI Studio (`CT10` / `CA08`, `CA10`):**
  1. Usar duas chaves de projetos diferentes no Google AI Studio durante um dia/bateria de testes (importação de texto/arquivo/imagem, regeneração, reforço, tradução, encurtar Anagrama e arquivo grande).
  2. Conferir na aba **Consumo de IA** o aviso de números estimados, os totais por escola, por professor, por tipo de uso e o bloco **Fora das escolas**.
  3. Comparar a soma de tokens do app com o painel de uso de cada projeto no Google (meta: diferença de até `10%`, sem chamadas cruzadas entre projetos).
- [ ] **Limites mensais (80% / 100%), falha de rede e CSV (`CA09`, `CA11`, `CA12`):**
  1. Definir um limite mensal baixo na aba **Escolas** (ex.: `5` usos). Ao atingir `4` (`80%`) e `5` (`100%`), recarregar `/admin` e confirmar o banner de alerta no topo **sem** bloquear gerações dos professores.
  2. Desligar a internet durante o registro de uso ou testar com erro real de cota/cobrança no Google: confirmar que o material importado não se perde e que o registro pendente sobe uma única vez ao reconectar.
  3. Exportar o CSV na aba **Consumo de IA** (incluindo professor com nome iniciado por `=`), abrir no Excel/Google Planilhas e conferir que os totais batem com o painel, nenhuma chave aparece e nenhuma célula vira fórmula.
- [ ] **Teclado e leitor de tela (`CT11` / `CA16`):** percorrer em `pt-BR` e `en-US` o seletor `"Escola em uso"`, cadastro/troca de chave e leitura do painel **Consumo de IA** usando apenas teclado e VoiceOver/NVDA.

---

## 2. Features recém-integradas (2026-12-26) ainda sem validação visual no navegador

- [ ] **Revelar quando todos responderam** ([SDD](../SDD/DONE/2026-12-26_feat-revelar-quando-todos-responderam.md)): abrir sala real por QR Code com celulares conectados e validar revelação automática ao último aluno responder.
- [ ] **Quantidade personalizada de perguntas IA** ([SDD](../SDD/DONE/2026-12-26_feat-quantidade-personalizada-perguntas-ia.md)): conferir visualmente a opção personalizada na Home e geração com quantidade customizada no navegador.
- [ ] **Arrastar aula para dentro da pasta** ([SDD](../SDD/DONE/2026-12-26_feat-arrastar-aula-para-pasta.md)): validar arraste (`drag and drop`) de baralhos salvos para pastas no navegador.
- [ ] **Upload único de imagens e arquivos** ([SDD](../SDD/DONE/2026-12-26_ui-upload-unico-imagens-e-arquivos.md)): conferir visualmente na Home a zona única aceitando imagens (`Ctrl+V`/arraste/seletor) e arquivos `.pptx`/`.pdf`/`.txt`/`.json`.
- [ ] **Respostas curtas com IA para Anagrama** ([SDD](../SDD/DONE/2026-12-26_feat-anagrama-respostas-curtas.md)): testar o botão no Lobby com IA real em perguntas com respostas longas.

---

## 3. Roteiro consolidado pendente (`SDD/2026-12-25_chore-validacao-manual-das-features.md`)

### Telas, aparelhos, tema e responsividade
- [ ] **CT01 — Celular com notch:** abrir Início, Lobby, `/j` e tela do aluno em retrato e paisagem em aparelho real (iPhone/Android com recorte) e confirmar que nada fica encoberto.
- [ ] **CT02 — Projetor e lousa (`1920×1080` e `1366×768`):** abrir Lobby e jogar todas as dinâmicas em sala; conferir leitura do fundo da sala e alcance dos controles na lousa de toque.
- [ ] **CT03 (complemento) — Telas logadas em tablet e mobile:** percorrer Início, Histórico, Dashboard, Biblioteca, Admin e concluir cadastro em `768×1024` e `360px` (já validados apenas `/` em `1052px` e `/j/000000` em `375×667`).
- [ ] **CT04 — Zoom 200% e largura 320px:** percorrer telas principais, Lobby e Arena sem corte nem rolagem horizontal.
- [ ] **CT05 — Impressão:** imprimir resultados de uma partida individual e de uma partida em equipes.
- [ ] **CT06 — Movimento reduzido:** ativar *"Reduzidas"* em Preferências e jogar roleta, memória e cabo de guerra observando carregamentos.
- [ ] **CT07 (complemento) — Tema no celular:** alternar tema do sistema com o app aberto no navegador e instalado (PWA).

### Acessibilidade (teclado, leitor de tela e contraste)
- [ ] **CT08 — Anúncios na partida:** jogar na lousa e no celular do aluno com VoiceOver, TalkBack e NVDA; testar *"Ouvir"* e atalho `L` no Anagrama.
- [ ] **CT09 — Nomes e alternativas textuais:** percorrer revisão de perguntas, Flash Cards, Memória e gráfico BNCC com dados reais via leitor de tela.
- [ ] **CT10 (complemento) — Fluxo completo só com teclado e axe:** importar arquivo, revisar, abrir Lobby, jogar e abrir Resultados nos temas claro e escuro, além de rodar `axe` na tela do aluno e sala ao vivo.
- [ ] **CT11 — Telas novas com leitor de tela e daltonismo:** publicar/copiar/curtir na Biblioteca, formar equipes (também com simulação de daltonismo) e criar um jogo do zero.

### Escolas, biblioteca, convite e histórico em produção
- [ ] **CT12 — Convite real:** reenviar convite a professor vinculado a escola, receber o e-mail no idioma certo e concluir cadastro.
- [ ] **CT13 — Administração de escolas (acessibilidade):** criar, renomear, desativar e ligar professores com leitor de tela em `pt-BR` e `en-US`.
- [ ] **CT14 (complemento) — Biblioteca em produção:** validar atualização/retirada de publicação pelo autor e isolamento entre escolas distintas (publicação, cópia, curtida, uso e aviso já conferidos).
- [ ] **CT16 (complemento) — Regressão sem escola:** testar importação, pastas e favoritos com professor sem escola vinculada.
- [ ] **CT17 — Exclusão definitiva de conta:** *atualmente bloqueado em produção enquanto Cloud Functions API estiver desabilitada no plano gratuito (HTTP 403)*.
- [ ] **CT29 (complemento) — Console/CSP em produção:** conferir ausência de erros de CSP no console após login com Google, sala com QR Code e pergunta com imagem.
- [ ] **CT30 (complemento) — Histórico e Dashboard em produção:** abrir registros antigos com login real e cortar a rede em *"Carregar mais"* e no Dashboard.
- [ ] **CT31 — CSV do histórico e leitor de tela (`en-US`):** exportar 60 partidas (acentos, `;`, `=`), abrir no Excel/Google Planilhas e percorrer com leitor de tela em inglês.
- [ ] **CT32 (complemento) — Foco com leitor de tela na Biblioteca:** conferir foco ao copiar/republicar com leitor de tela real.
- [ ] **CT34 — Uma partida, um registro:** informar turma no Lobby, jogar duas vezes do mesmo Lobby, jogar jogo criado do zero e recarregar o relatório.
- [ ] **CT36 — Turma e exclusão no histórico:** editar turma de partida, filtrar no Histórico e no Dashboard, e apagar partida de sala com celulares.

### Leitura em voz alta, sala por QR Code e criação de jogos
- [ ] **CT18 — Som bloqueado no iPhone/Android:** entrar no jogo com leitura automática ligada e validar *"Toque para ouvir"* em até 3s sem travar o cronômetro.
- [ ] **CT19 — Interrupção da leitura em voz alta:** durante a fala, responder, revelar, avançar, pausar, sair e trocar de aba.
- [ ] **CT20 — Privacidade de rede na voz:** observar aba Network com voz instalada e voz online na lousa e no celular.
- [ ] **CT21 — Aparelhos reais e turma de 1º/2º ano:** testar 5 perguntas em `pt-BR` e outro idioma em sala real.
- [ ] **CT22 — Equipes com lousa e 3 celulares:** jogar os 3 modos permitidos (incluindo Contrarrelógio) até o relatório, mover/sortear alunos e repetir em `en-US`.
- [ ] **CT23 — Continuidade da sala em equipes:** recarregar lousa e celular no meio da partida, trocar aparelho do professor, remover aluno e reabrir histórico.
- [ ] **CT24 — Sala individual (Clássico e Crypto Hack):** validar com 3 celulares conectados.
- [ ] **CT25 — Verdadeiro ou Falso gerado por IA real:** gerar 10 perguntas V/F de 3 aulas (texto, arquivo e imagem) conferindo afirmações verdadeiras e falsas.
- [ ] **CT26 — Criar do zero, salvar e rascunho com login:** criar do zero, salvar na conta, reabrir, abrir sala QR, verificar isolamento de rascunho entre contas A e B e salvamento com perguntas desativadas.
- [ ] **CT27 — Teste de primeiro uso (3 minutos):** professor cria e inicia um jogo do zero sem ajuda.
- [ ] **CT28 — Jogo da Memória na lousa:** jogar com 8 pares de textos longos pedindo cartas por número.

### Outros itens pontuais antigos em aberto
- [ ] **Jogo Abrir a Caixa (`CT06`):** validação manual na lousa ([SDD](../SDD/DONE/2026-12-22_jogo-abrir-a-caixa.md)).
- [ ] **Gameshow Quiz (`CT06`):** validação manual presencial em navegador/lousa ([SDD](../SDD/DONE/2026-12-22_jogo-gameshow-quiz.md)).
- [ ] **Exportar baralho PPTX/PDF (`CT04`):** conferência visual adicional caso deseje validar em PowerPoint desktop além da rodada já feita no `CT15` ([SDD](../SDD/DONE/2026-12-22_exportar-baralho-pptx-pdf.md)).
- [ ] **CT33 — Encerramento da rodada:** registrar resultados em [`SDD/2026-12-25_chore-validacao-manual-das-features.md`](../SDD/2026-12-25_chore-validacao-manual-das-features.md), abrir `[FIX]` para eventuais falhas e apagar contas/escolas/dados de teste.
