# [CHORE] Validação manual das funcionalidades já entregues

> **Status:** Em andamento
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2026-12-25 · **Atualizada em:** 2026-12-28

## Detalhes da Atividade

- **O que precisa ser feito:** Executar em um só roteiro os testes manuais que ficaram pendentes nas especificações, registrar o resultado de cada um e concluir as especificações que passarem.
- **Problema e evidência:** Há funcionalidades publicadas em produção cujas especificações continuam abertas porque faltam conferências que o ambiente de desenvolvimento não cobre: aparelhos reais, leitor de tela, projetor, impressão, login, e-mail e IA reais. As pendências estão espalhadas entre especificações, descrições de PR e a auditoria de acessibilidade, e vários critérios de aceitação seguem desmarcados mesmo com o código entregue.
- **Impacto de não fazer:** Um defeito só aparece durante uma aula, e a pasta `SDD/` deixa de mostrar o que está realmente pendente.
- **Para quem é destinado:** PO e dev que executam os testes; professores e alunos se beneficiam.
- **História de usuário:** Como responsável pelo AulaPlay, quero um único roteiro de validação manual, para saber o que já pode ser usado em aula e o que ainda precisa de correção.
- **Como saberemos que deu certo:** 100% dos casos P0 executados e com resultado registrado; todo caso que falhar tem uma especificação `[FIX]`; toda especificação sem pendência está em `SDD/DONE/`.

### Situação das especificações em 2026-12-26

| Especificação | Situação do código | O que entra neste roteiro |
|---|---|---|
| Estrutura de página responsiva | Concluída (`DONE/`, PR 32) | CT01 a CT05 |
| Preferências de tema, idioma, som e movimento | Concluída (`DONE/`, PR 25) | CT06, CT07 |
| Acessibilidade e atalhos | Concluída (`DONE/`, PR 33) | CT08 a CT11 |
| Cadastro de escolas | Concluída (`DONE/`) | CT12, CT13 |
| Biblioteca da escola | Concluída (`DONE/`, PRs 29, 31, 35, 38, 41 e 43), ligada em produção | CT14 a CT17 |
| Leitura em voz alta | Concluída (`DONE/`, PR 34) | CT18 a CT21 |
| Equipes na sala por QR Code | Concluída (`DONE/`, PR 37) | CT22 a CT24 |
| Verdadeiro ou Falso e criar do zero | Concluída (`DONE/`, PR 36) | CT25 a CT27 |
| Jogo da memória (em `DONE/`, CA11 aberto) | Concluída (`DONE/`) | CT28 |
| Headers de segurança (`DONE/`, CA04/CA05 N/A) | Concluída (`DONE/`), headers validados via `curl -I` | CT29 (console após login/QR) |
| Histórico completo de partidas | Concluída (`DONE/`, PR 39) | CT30, CT31, CT34 a CT36 |
| Correções da biblioteca | Concluída (`DONE/`, PRs 35, 38, 41 e 43) | CT15, CT32 |
| Menu Opções nos resultados | Concluída (`DONE/`, PR #44, merge `641f35d`) | Validada em produção (desktop e janela estreita) |
| Revelar quando todos responderam | Concluída (`DONE/`, PR #47, `ec92533`) | Conferência em sala real com celulares |
| Quantidade personalizada de perguntas IA | Concluída (`DONE/`, PR #48, `2312e12`) | Conferência visual no navegador |
| Arrastar aula para dentro da pasta | Concluída (`DONE/`, PR #49, `3036941`) | Conferência de arraste no navegador |
| Upload único de imagens e arquivos | Concluída (`DONE/`, PR #50, `8e5479d`) | Conferência visual no navegador |
| Respostas curtas com IA para Anagrama | Concluída (`DONE/`, PR #51, `c1fa905`) | Teste real com IA no lobby |
| Chave de IA por escola | Concluída (`DONE/`) | CT37 a CT40 |
| Menu principal e navegabilidade | Concluída (`DONE/`, `5342930`) | Prints em desktop e mobile; falta conferir `768px`, `320px`, `/results` e zoom `200%` |
| Seletor de idioma exclusivo no login | Concluída (`DONE/`, `5342930`) | Validada por testes (`axe-core`) e prints desktop/mobile de `/login` |

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Validar o que afeta uma aula em andamento: sala com celulares, leitura em voz alta, telas em celular e projetor | P0 | CA01, CA02, CA03 |
| RF02 | Validar os fluxos que exigem login real: escolas, biblioteca, criação e salvamento de jogos | P0 | CA04, CA05 |
| RF03 | Validar teclado, leitor de tela e zoom | P1 | CA06, CA07 |
| RF04 | Validar o que depende de serviço externo ou de material: IA, e-mail, impressão, planilha e cabeçalhos HTTP | P1 | CA08 |
| RF05 | Validar o histórico completo em produção e as correções recém-integradas | P1 | CA09 |
| RF06 | Registrar cada resultado e atualizar as especificações de origem | P0 | CA10, CA11 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Testes em produção usam contas, escolas e jogos de teste, identificados por nome, e apagados ao final | P0 | CA12 |
| RNF02 | Nenhum registro do teste (texto, print ou vídeo) contém nome, imagem ou voz de aluno | P0 | CA12 |
| RNF03 | Cada resultado informa data, versão (commit), aparelho, sistema e navegador | P1 | CA10 |

### Dependências técnicas

- Ambiente: produção (`aulaplay-web`), com escolas e contas de teste apagadas ao final da rodada (D02).
- Deploy da `main` concluído no commit que for testado.
- `NEXT_PUBLIC_LIBRARY_ENABLED=true` (já definida no repositório).
- CT30, CT31 e CT34 a CT36 exigem o índice de `sessions` construído no Firebase (PR 39 já integrado; índice `sessions` confirmado `READY` em 2026-12-25).

### Recursos necessários

- Contas: 1 administrador, 2 professores de teste, 2 escolas de teste, 1 e-mail que receba convite.
- Aparelhos: iPhone com notch, Android, tablet (768x1024 ou próximo), notebook 1366x768, projetor ou TV 1920x1080, lousa de toque, impressora ou "Salvar como PDF".
- Leitores de tela: VoiceOver (iOS ou macOS), TalkBack e NVDA.
- Chave de IA do Google e 3 aulas de exemplo.
- Excel e Google Planilhas.
- Pessoas: 1 professor avaliador e uma turma de 1º ou 2º ano (CT21).

## Critérios de Aceitação / Entregas

- [ ] **CA01:** Dado uma sala real com celulares, quando a partida vai da entrada ao relatório, então aparelhos e lousa mostram os mesmos dados e ninguém fica sem conseguir responder.
- [ ] **CA02:** Dado um iPhone e um Android, quando uso a leitura em voz alta, então ouço a pergunta ou vejo o aviso de que não há voz, e o cronômetro nunca fica travado.
- [ ] **CA03:** Dado celular com notch, tablet, notebook e projetor, quando abro as telas principais, então nada fica cortado, encoberto ou com rolagem lateral.
- [ ] **CA04:** Dado um professor com login real, quando usa a biblioteca e as escolas, então publica, copia, curte, avisa e retira conforme a sua permissão.
- [ ] **CA05:** Dado um professor com login real, quando cria, salva e reabre um jogo (inclusive com Verdadeiro ou Falso), então nada se perde, e outra conta no mesmo aparelho não vê o rascunho.
- [ ] **CA06:** Dado só o teclado ou um leitor de tela, em pt-BR e em en-US, quando percorro os fluxos do CT08 ao CT11, então concluo todos e ouço os resultados.
- [ ] **CA07:** Dado zoom de 200% ou largura de 320px, quando uso o app, então nenhum conteúdo ou ação fica inacessível.
- [ ] **CA08:** Dado cada serviço externo (IA, e-mail, impressora, planilha, hospedagem), quando o fluxo é executado, então o resultado real confere com o esperado.
- [ ] **CA09:** Dado o merge de um PR aberto, quando o deploy termina, então os casos correspondentes são executados antes de a especificação ser concluída.
- [ ] **CA10:** Dado um caso executado, quando registro o resultado, então ele tem situação (passou, falhou ou bloqueado), data, versão e aparelho.
- [ ] **CA11:** Dado um caso que falhou, quando encerro a rodada, então existe uma especificação `[FIX]` para ele, e a especificação de origem permanece fora de `SDD/DONE/`.
- [ ] **CA12:** Dado o fim da rodada, quando reviso os dados e os registros, então não sobraram dados de teste visíveis para outras escolas nem dados de alunos.

## O que a atividade não inclui

- Corrigir os defeitos encontrados: motivo: cada um segue o fluxo SDD próprio.
- Testes automatizados e de emulador pendentes no momento da criação desta spec: **concluídos em 2026-12-26** na branch `chore/fechar-entrega-sdds-e-testes` (`test-firestore-rules.mjs`: 165 ok incluindo CT09 da leitura em voz alta; `live-room-teams-emulator.test.ts`: 3/3; `school-library.emulator.test.ts`: 11/11 incluindo 200 jogos; `match-history.emulator.test.ts`: 7/7 incluindo CT05/CA08, CT11/CA19 e CT18/CA26; suítes unitárias: 59 arquivos / 501 testes, incluindo CT04 da leitura em voz alta e CT04 de precedência de idioma do aluno). Não são manuais, portanto seguem fora dos CTs abaixo.
- Bateria interativa de navegador local em 2026-12-26: **bloqueada** por permissão do macOS (`EPERM` ao ler `DevToolsActivePort` do Google Chrome via Chrome DevTools MCP). Os itens visuais e interativos que dependem do navegador permanecem registrados nos CTs e nas notas de conclusão das especificações movidas para `SDD/DONE/`.
- Chave de IA por escola: **implementada em 2026-12-27** (`DONE/2026-12-24_feat-chave-de-ia-por-escola.md`); os itens manuais e de emulador seguem abaixo em CT37 a CT40.
- Vídeo do cabo de guerra (CA14): motivo: dispensado pelo usuário em 2026-12-23.
- Sala aberta antes da correção do limite de respostas (CA11 daquela especificação): motivo: exige a versão anterior, que não está mais publicada.
- `nonce` na CSP (CA05 dos headers): motivo: o site é estático, e `layout.tsx` não usa nonce nesse modo. O PO precisa registrar o CA como N/A.
- Divergência conhecida na tradução "substituir" com perguntas desativadas (sem a confirmação do RF16 de Verdadeiro ou Falso): motivo: é comportamento a decidir, não a testar.

### Considerado para o futuro (P2)

- Transformar os percursos repetíveis (CT14, CT22, CT26) em testes e2e.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | A Cloud Function de exclusão de conta está publicada? O deploy atual usa o plano gratuito. Sem ela, o CT17 fica bloqueado | dev | Não | Não. Cloud Functions API desabilitada em `aulaplay-web` (HTTP 403). CT17 permanece bloqueado. | 2026-12-25 |
| D02 | Os testes podem ser feitos em produção com escolas de teste, ou deve haver um projeto separado? | PO | Sim | Em produção, com escolas e contas de teste, apagadas ao final (RNF01, CA12, CT33) | 2026-12-25 |
| D03 | Há uma turma de 1º ou 2º ano e autorização da escola para o CT21? | PO | Não | Ainda não há turma confirmada; manter D03 em aberto / adiar CT21. | 2026-12-28 |

## Sugestões de casos de teste

Ordem sugerida: P0 primeiro (CT01, CT02, CT14, CT18, CT19, CT22, CT26), depois os demais, agrupados por aparelho. A origem de cada caso vem entre parênteses.

### Telas, aparelhos e preferências

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Celular com notch (Estrutura CT02) | manual | CA03 | Abrir Início, Lobby, `/j` e a tela do aluno em retrato e paisagem | Nada encoberto pelo recorte ou pela barra inferior |
| CT02 | Projetor e lousa (Estrutura CT05, CT08) | manual | CA03 | Em 1920x1080, abrir o lobby e jogar cada dinâmica; ler do fundo da sala; repetir em 1366x768 e tocar na lousa | Texto legível, controles alcançáveis, aprovação do PO |
| CT03 | Telas com login (Estrutura CT03, CT04, CT06) | manual | CA03 | Percorrer Início, Histórico, Dashboard, Biblioteca, Admin e concluir cadastro em 768x1024 e 360px | Cabeçalho na mesma posição, sem rolagem lateral, tabelas em cartões rotulados |
| CT04 | Zoom e reflow (Estrutura CT07) | manual | CA07 | Zoom de 200% e largura de 320px nas telas do CT03, lobby e Arena | Nada cortado nem sobreposto |
| CT05 | Impressão (Estrutura CT08) | manual | CA08 | Imprimir os resultados de uma partida individual e de uma em equipes | Páginas legíveis, sem controles e sem colunas cortadas |
| CT06 | Movimento reduzido (Preferências CA05) | manual | CA03 | Ligar "reduzir movimento" e jogar cada dinâmica, em especial roleta, memória e cabo de guerra; observar os carregamentos | Sem giro, pulso ou deslocamento amplo |
| CT07 | Tema no celular (Preferências CT01, CT06) | manual | CA03 | Trocar o tema do sistema com o app aberto, no navegador e instalado | Muda na hora; barra do navegador e controles seguem o tema |

### Teclado e leitor de tela

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT08 | Anúncios na partida (Acessibilidade CT04; Leitura CT11) | manual | CA06 | Com VoiceOver e TalkBack, jogar na lousa e como aluno; com NVDA, repetir na lousa; usar "Ouvir" e o atalho "L" | Cada mudança anunciada uma vez; a leitura não começa sozinha; "L" digita a letra no Anagrama |
| CT09 | Nomes e alternativas textuais (Acessibilidade CT07, CT13) | manual | CA06 | Percorrer revisão de perguntas, Flash Cards, Memória e gráfico BNCC com dados | Informação equivalente e nomes próprios; limite conhecido: imagens das perguntas têm nome genérico |
| CT10 | Fluxo só com teclado (Acessibilidade CT02, CT03, CA08, CA14) | manual | CA06 | Importar um arquivo, revisar, abrir o lobby, jogar e ver o resultado, nos temas claro e escuro; passar o ponteiro sobre os botões | Sem armadilha de foco, anel sempre visível, contraste mantido; rodar o axe na tela do aluno e na sala ao vivo |
| CT11 | Telas novas (Biblioteca CT13; Equipes CT13; Verdadeiro ou Falso CT15) | manual | CA06 | Publicar, copiar e curtir na biblioteca; formar equipes e acompanhar o placar, também com simulação de daltonismo; criar um jogo do zero | Ações concluídas e anunciadas; equipes reconhecidas sem depender da cor |

### Escolas e biblioteca

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT12 | Convite real (Cadastro CT05, CA08) | manual | CA04, CA08 | Reenviar o convite a um professor ligado a uma escola, receber o e-mail e concluir o cadastro | E-mail entregue no idioma certo; ligação com a escola mantida |
| CT13 | Administração de escolas (Cadastro CT07, CA10) | manual | CA04, CA06 | Criar, renomear, desativar e ligar professores com leitor de tela, em pt-BR e en-US | Faixas de sucesso e de erro anunciadas |
| CT14 | Biblioteca em produção (Biblioteca CT02 a CT05, CT08) | manual | CA04 | Professor A publica; B vê a prévia, copia, curte, avisa e joga sem copiar; A atualiza e retira; o administrador trata o aviso; um professor de outra escola tenta ver | Permissões e contadores corretos; outra escola não vê; o índice não causa erro |
| CT15 | Cópia da biblioteca (PR 29, não verificado) | manual | CA04 | Pedir reforço a partir de um jogo da biblioteca; exportar e importar a cópia; forçar falha ao salvar o resultado | Autor original mantido (correção do PR 35); aviso de resultado não salvo |
| CT16 | Sem escola e escola desativada (Biblioteca CA02, CA04) | manual | CA04 | Desativar e reativar uma escola; entrar com um professor sem escola | Orientação certa; jogos voltam como estavam |
| CT17 | Exclusão de conta (Biblioteca CA23) | manual | CA04 | Excluir pela tela um professor de teste com jogo publicado (ver D01) | Jogo continua, com "Autor removido" |

### Leitura em voz alta

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT18 | Som bloqueado (Leitura CT13) | manual | CA02 | Com a leitura automática ligada, entrar direto no jogo no iPhone e no Android | "Toque para ouvir" em até 3 s; o tempo não trava |
| CT19 | Interromper (Leitura CT05) | manual | CA02 | Durante a fala: responder, revelar, avançar, pausar, sair e trocar de aba | A voz para em todos os casos |
| CT20 | Privacidade (Leitura CT12) | manual | CA02, CA08 | Observar a rede com voz instalada e com voz online, na lousa e no celular | Nenhuma requisição do AulaPlay; aviso de voz online só para o professor |
| CT21 | Aparelhos e turma (Leitura CT14) | manual | CA02 | Jogar 5 perguntas em cada aparelho e com uma turma de 1º ou 2º ano; conferir pt-BR e um baralho em outro idioma | Voz clara no idioma do conteúdo; aparelhos sem voz anotados |

### Sala por QR Code e equipes

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT22 | Equipes com lousa e 3 celulares (Equipes CT07) | manual | CA01 | Jogar nos três modos permitidos, inclusive Contrarrelógio, até o relatório; mover e sortear alunos; repetir em en-US | Mesmas equipes, pontos e posições; nada individual sem o toque |
| CT23 | Continuidade (PR 37, não validado) | manual | CA01 | No meio do jogo, recarregar a lousa e um celular, trocar o aparelho do professor, remover um aluno e reabrir o histórico | Equipes e placar iguais; aluno removido é avisado; mesmo pódio |
| CT24 | Sala individual (PR 37) | manual | CA01 | Jogar Clássico individual e Crypto Hack com 3 celulares | Comportamento igual ao anterior |

### Criação de jogos

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT25 | V/F gerada por IA (Verdadeiro ou Falso CT09) | manual | CA08 | Com IA real, gerar 10 V/F de 3 aulas; importar também por arquivo e imagem | Professor confirma o gabarito; há verdadeiras e falsas em cada aula |
| CT26 | Criar, salvar e rascunho com login (PR 36) | manual | CA05 | Criar do zero, salvar na conta, reabrir, abrir sala por QR Code; deixar um rascunho na conta A e entrar na B; salvar com perguntas desativadas | Nada se perde; rascunho só para o dono; aviso das desativadas |
| CT27 | Primeiro uso (PR 36, teste de 3 minutos) | manual | CA05 | Um professor cria e inicia um jogo do zero, sem ajuda | Concluído em até 3 minutos; dificuldades anotadas |
| CT28 | Memória na lousa (Memória CA11) | manual | CA03 | Jogar com 8 pares de textos longos na lousa, pedindo cartas por número | Leitura a distância e identificação sem confusão |

### Publicação

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT29 | Cabeçalhos e CSP em produção (Headers CA01 a CA04) | manual | CA08 | `curl -I https://aulaplay-web.web.app`; login com Google, sala com QR Code e imagem de pergunta com o console aberto | HSTS e `X-Frame-Options: DENY` presentes; nenhum erro de CSP |

### Histórico completo de partidas e correções da biblioteca

Já conferido no emulador local em 2026-12-25, sem substituir a rodada em produção: carregar mais, busca, filtro de turma no painel, confirmação de exclusão e uma sala em equipes com Verdadeiro ou Falso (um aluno respondendo), cuja exclusão removeu a sala.

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT30 | Histórico em produção (PR 39; Histórico CT03, CT08, CT11) | manual | CA09 | Conferir o índice pronto; abrir histórico, painel e um registro antigo; cortar a rede em "Carregar mais" e no painel | Sem erro de índice; registros antigos iguais; aviso de dados incompletos |
| CT31 | CSV e acessibilidade do histórico (Histórico CT09, CT13) | manual | CA06, CA08, CA09 | Exportar 60 partidas com acentos, ponto e vírgula e texto iniciado por `=`; abrir no Excel e no Google Planilhas; percorrer com leitor de tela em en-US | 60 linhas, textos certos, sem fórmula nem apelido; ações anunciadas |
| CT32 | Correções da biblioteca (PR 38) | manual | CA09 | Copiar, publicar de novo com autor excluído e conferir o foco com leitor de tela | Autor original ou "Autor removido" correto; foco no lugar certo |
| CT34 | Uma partida, um registro (Histórico) | manual | CA09 | Informar a turma no lobby; jogar duas vezes do mesmo lobby; jogar um jogo criado do zero; recarregar o relatório | Dois registros, com turma, mais o do jogo criado; recarregar não cria outro; alunos não veem a turma |
| CT35 | Falha ao gravar (Histórico) | manual | CA09 | Cortar a rede antes do fim do jogo; no relatório, religar e usar "Tentar de novo" | Aviso de falha; depois de tentar, a partida aparece uma única vez no histórico |
| CT36 | Turma e exclusão (Histórico) | manual | CA09 | Editar a turma de uma partida; filtrar por ela no histórico e no painel; apagar uma partida de sala com celulares | Turma atualizada nos dois; partida some da lista e do painel; apelidos e respostas da sala são apagados |

### Chave de IA por escola e controle de consumo

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT37 | Regras no emulador e deploy de índices | integração / manual | CA13 | Rodar `RULES_EMULATOR_PORT=8089 pnpm --filter @lousa-viva/web vitest run school-ai-keys.emulator` e publicar `firestore.rules` e `firestore.indexes.json`. | 2/2 testes passam no emulador; índices ficam `READY` no Firebase. |
| CT38 | Chave por escola, troca e "Escola em uso" | manual | CA01–CA06 | No `/admin`, cadastrar chave por escola (confirmando projeto/limite), tentar duplicar, usar "Trocar chave" e alternar "Escola em uso" em Início, Lobby, Resultados e Biblioteca. | Troca sem queda; escola sem chave não cai na chave geral. |
| CT39 | Consumo real vs. Google AI Studio e limites | manual | CA08–CA12 | Usar 2 chaves de projetos diferentes por um dia; testar limite 80%/100% e corte de rede; exportar CSV com nome iniciado por `=`. | Diferença de tokens <= 10% sem vazamento entre projetos; alerta 80%/100% sem bloquear; CSV sem fórmulas nem chave. |
| CT40 | Acessibilidade da gestão de IA | manual | CA16 | Percorrer seletor de escola, cadastro/troca de chave e painel "Consumo de IA" só com teclado e leitor de tela em `pt-BR` e `en-US`. | Fluxo completo concluído e anunciado nos dois idiomas. |

### Encerramento da rodada

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT33 | Registro e limpeza | manual | CA10, CA11, CA12 | Preencher o registro abaixo; abrir os `[FIX]`; marcar os CAs de origem; mover as especificações concluídas; apagar os dados de teste | `SDD/` mostra só o que está pendente; sem dados de teste ou de alunos |

### Registro dos resultados

| CT | Situação (passou/falhou/bloqueado) | Data | Versão (commit) | Aparelho, sistema e navegador | Observação ou `[FIX]` |
|----|------------------------------------|------|-----------------|--------------------------------|----------------------|
| CT03 | parcial | 2026-12-25 / 2026-12-27 | `94676bd` e `5342930` | macOS, Chrome DevTools (`1052px`, `375×667`, desktop e mobile) | Incorporado de `docs/registro-validacao-manual` (`6687b33`). Em 2026-12-27, validados por prints: `/` (desktop e mobile aberto), `/history` (desktop e mobile), `/admin` (desktop claro/escuro), `/login` (desktop e mobile) e `/dashboard` (desktop e `375×667` após correção de `grid-cols-3` -> `375px` exatos sem rolagem lateral). Faltam `768×1024`, `360px`/`320px`, `/results`, `/library` e `/concluir-cadastro`. |
| CT07 | parcial | 2026-12-25 / 2026-12-27 | `94676bd` e `5342930` | macOS, Chrome DevTools (`/` e `/j/000000`, `/admin`) | Incorporado de `docs/registro-validacao-manual` (`6687b33`). Em 2026-12-27, validados prints em `/admin` nos temas claro e escuro (`UserMenu` + `Preferências`). Falta testar alternância de tema do sistema no celular instalado (PWA). |
| CT10 | parcial | 2026-12-25 | `94676bd` (deploy `12:09:08 GMT`) | macOS, Chrome DevTools (`/` e `/j/000000`) | Incorporado de `docs/registro-validacao-manual` (`6687b33`). Em `/`: `skipLink: true` e `unnamedInteractive: []`. Em `/j/000000`: `<html lang="pt-BR">`, skip link, `<main id="main">` e `<dialog aria-labelledby="...">`. Faltam fluxo completo por teclado, contraste/hover e axe nas telas logadas e sala ao vivo. |
| CT14 | parcial | 2026-12-25 / 2026-12-26 | `2f6868c` (PR #43) | macOS, Chrome desktop (`aulaplay-web.web.app`) | Confirmados em produção: escola vazia (`TESTE`), publicação na hora (`O Lugar do Agora`), visão do autor (`Jogar`, `Ver perguntas`, `Retirar`, sem `Curtir`), visão do colega (`Jogar`, `Copiar para mim`, `Ver perguntas`, `Curtido`, `Avisar um problema`, sem `Retirar`), `Usos: 1 · Curtidas: 1` após jogar e copiar, prévia de publicação da cópia e da tradução (`The Place of Now (EN)`) com `Autor original: nfgbrentano`, isolamento do histórico (`NF` não vê as partidas de `NB`), busca vazia com "Limpar filtros", aviso enviado (`Direito autoral`) e exibido no Admin → Biblioteca → Avisos, e selo `Na biblioteca` / `Ver na biblioteca` nos baralhos do autor. Falta conferir: retirada/atualização em produção e professor de outra escola isolado. Achado em outra tela durante a rodada: menu `Opções` deslocado nos resultados → corrigido em PR #44 (`2026-12-25_fix-menu-opcoes-resultados.md`). Detalhe visual menor fora do escopo: botão `Preferências` estreito/alinhado à esquerda no `UserMenu` (`flex-wrap items-center` vs `flex-col items-stretch` no lobby). |
| CT15 | passou | 2026-12-25 / 2026-12-26 | `2f6868c` (PR #43) | macOS, Chrome desktop e `iPhone SE 375×667` (`aulaplay-web.web.app`) | Confirmados em produção: reforço direto (`Reforço (Direto): O Lugar do Agora`) e tradução (`The Place of Now (EN)`) mantiveram `Autor original: nfgbrentano` na prévia de publicação; falha Offline ao finalizar partida exibiu aviso + `Tentar de novo` e salvou ao religar a rede. Exportações PPTX (4 slides) e PDF (4 páginas, resposta correta e explicação) conferidas visualmente; a exportação/importação JSON com `originalAuthor` segue coberta por testes unitários (sem botão JSON na UI desde `SDD/DONE/2026-12-15_remover-export-json-e-mencao-gemini-tela.md`). |
| CT16 | parcial | 2026-12-26 | `2f6868c` (PR #43) | macOS, Chrome desktop (`aulaplay-web.web.app`) | Confirmado em produção: desativar `São Miguel` manteve vínculos com aviso no Admin, removeu a escola de `NB` exibindo `"Você ainda não está em uma escola"`, e reativar `São Miguel` trouxe o jogo de volta com `Usos: 1 · Curtidas: 1` e `Curtido` preservados. Falta conferir regressão de importação, pastas e favoritos sem escola. |
| CT17 | bloqueado | 2026-12-25 | `2f6868c` | Firebase `aulaplay-web` | Cloud Functions API desabilitada (HTTP 403) — sem função publicada para exclusão de conta (ver D01). Lógica e rollback cobertos por testes unitários e emulador no PR #43 (11/11 em 2026-12-26). |
| CT29 | parcial | 2026-12-25 / 2026-12-28 | `94676bd`, `c1fa905`, `5342930` (deploy `2026-12-27 17:02:00 GMT`) | `curl -I` + macOS Chrome DevTools (`/` e `/j/000000`) | Incorporado de `docs/registro-validacao-manual` (`6687b33`) e reconfirmado em 2026-12-28 via `curl -sS -I https://aulaplay-web.web.app`: HTTP/2 200, `X-Frame-Options: DENY`, `Strict-Transport-Security: max-age=31556926; includeSubDomains; preload`, `x-content-type-options: nosniff`, `referrer-policy: no-referrer`, `permissions-policy: camera=(), microphone=(), geolocation=()`, `cross-origin-opener-policy: same-origin-allow-popups` e CSP com `connect-src` restrito (`wss://*.firebaseio.com wss://*.googleapis.com`) e `frame-ancestors 'none'`. Em 2026-12-25, `wss://evil.example.com/` foi bloqueado e não houve erros no console em `/` e `/j/000000`. `blob:` segue em `img-src` (`URL.createObjectURL` em `LauncherClient.tsx` — CA04 N/A) e nonce é incompatível com build estático (CA05 N/A). Faltam checar console com login Google, sala QR e imagem de pergunta. |
| CT30 | parcial | 2026-12-25 / 2026-12-26 | `94676bd` / `c1fa905` | Firebase `aulaplay-web` + emulador local `127.0.0.1:8189` | Incorporado de `docs/registro-validacao-manual` (`6687b33`). Todos os 4 índices compostos estão `READY`, incluindo `sessions` (`status` ASC, `createdAt` DESC). No emulador local em 2026-12-26, `match-history.emulator.test.ts` passou 7/7 (incluindo CA08, CA19 legado e CA26 período por término). Faltam testes logados em produção e corte de rede. |
| CT32 | parcial | 2026-12-26 | `2f6868c` (PR #43) | macOS, Chrome desktop (`aulaplay-web.web.app`) | Confirmado `Autor original: nfgbrentano` na cópia e no reforço direto. Falta conferir foco com leitor de tela real (VoiceOver/TalkBack/NVDA) e republicação após exclusão real de autor (bloqueada por D01). |
| CT35 | passou | 2026-12-26 | `641f35d` (PR #44) | macOS, Chrome `iPhone SE 375×667` (`aulaplay-web.web.app`) | Rede em Offline ao finalizar `The Place of Now (EN)` exibiu `"A partida não foi salva na sua conta por falha de conexão. O resultado continua neste aparelho."` + `Tentar de novo`; ao voltar online e clicar `Tentar de novo`, o aviso desapareceu. Detalhe visual menor em `375px`: `Equipe Azul` truncou para `Equipe A...` no pódio ao lado de `3.000 pts`. |
| CT37 | passou | 2026-12-28 | `5342930` (+ correção local em `school-library.ts` e `live-room-teams-emulator.test.ts`) | Firebase `aulaplay-web` + emulador local `127.0.0.1:8199` | Todos os 7 índices compostos no Firebase (`aulaplay-web`) estão `READY` (incluindo `aiKeys` e `aiUsage`). No emulador local: `test-firestore-rules.mjs` (165 cenários ok) e suíte completa `vitest` com emulador (**65/65 arquivos, 536/536 testes**, incluindo `school-ai-keys.emulator` 2/2, `school-library.emulator` 11/11, `match-history.emulator` 7/7 e `live-room-teams-emulator` 3/3). Durante a execução foi corrigido `loadTeacherSchoolsContext`/`loadLibraryContext` em `school-library.ts` para aceitar `db` explícito no emulador. |

## URL Complementar

- Documentação técnica: [auditoria de acessibilidade](../docs/auditoria-acessibilidade-2026-12-24.md), [design system](../docs/design-system.md)
- Protótipo / mockup: N/A, não há interface nova
- Discussões relacionadas: seções "não validado" dos PRs 29, 34, 36, 37 e 39
- Referências de design: N/A, não há interface nova
- Requisitos originais: [biblioteca](DONE/2026-12-24_feat-biblioteca-da-escola.md), [cadastro de escolas](DONE/2026-12-24_feat-cadastro-de-escolas.md), [chave de IA por escola](DONE/2026-12-24_feat-chave-de-ia-por-escola.md), [equipes](DONE/2026-12-24_feat-equipes-na-sala-por-qr-code.md), [histórico](DONE/2026-12-24_feat-historico-completo-de-partidas.md), [leitura em voz alta](DONE/2026-12-24_feat-leitura-em-voz-alta.md), [Verdadeiro ou Falso](DONE/2026-12-24_feat-verdadeiro-ou-falso-e-criar-do-zero.md), [acessibilidade](DONE/2026-12-24_ui-acessibilidade-e-atalhos-de-teclado.md), [estrutura de página](DONE/2026-12-24_ui-estrutura-de-pagina-responsiva.md), [preferências](DONE/2026-12-24_ui-preferencias-tema-idioma-som-movimento.md), [memória](DONE/2026-12-22_frontend-jogo-memoria-textos-longos-e-identificacao-de-cards.md), [headers](DONE/2026-12-22_hardening-seguranca-headers-csp.md), [arrastar para pasta](DONE/2026-12-26_feat-arrastar-aula-para-pasta.md), [quantidade IA](DONE/2026-12-26_feat-quantidade-personalizada-perguntas-ia.md), [revelar todos](DONE/2026-12-26_feat-revelar-quando-todos-responderam.md), [upload único](DONE/2026-12-26_ui-upload-unico-imagens-e-arquivos.md), [anagrama curto](DONE/2026-12-26_feat-anagrama-respostas-curtas.md)
- Issue / PR relacionado: a preencher
