# [CHORE] Validação manual das funcionalidades já entregues

> **Status:** Em andamento
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2026-12-25 · **Atualizada em:** 2027-01-01

## Detalhes da Atividade

- **O que precisa ser feito:** Executar em um só roteiro os testes manuais que ficaram pendentes nas especificações, registrar o resultado de cada um e concluir as especificações que passarem.
- **Problema e evidência:** Há funcionalidades publicadas em produção cujas especificações continuam abertas porque faltam conferências que o ambiente de desenvolvimento não cobre: aparelhos reais, leitor de tela, projetor, impressão, login, e-mail e IA reais. As pendências estão espalhadas entre especificações, descrições de PR e a auditoria de acessibilidade, e vários critérios de aceitação seguem desmarcados mesmo com o código entregue.
- **Impacto de não fazer:** Um defeito só aparece durante uma aula, e a pasta `SDD/` deixa de mostrar o que está realmente pendente.
- **Para quem é destinado:** PO e dev que executam os testes; professores e alunos se beneficiam.
- **História de usuário:** Como responsável pelo AulaPlay, quero um único roteiro de validação manual, para saber o que já pode ser usado em aula e o que ainda precisa de correção.
- **Como saberemos que deu certo:** 100% dos casos P0 executados e com resultado registrado; todo caso que falhar tem uma especificação `[FIX]`; toda especificação sem pendência está em `SDD/DONE/`.

### Situação das especificações em 2027-01-01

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
| Revelar quando todos responderam | Concluída (`DONE/`, PR #47, `ec92533`) | CT55 |
| Quantidade personalizada de perguntas IA | Concluída (`DONE/`, PR #48, `2312e12`) | CT66 |
| Arrastar aula para dentro da pasta | Concluída (`DONE/`, PR #49, `3036941`) | CT61 |
| Upload único de imagens e arquivos | Concluída (`DONE/`, PR #50, `8e5479d`) | CT65 |
| Respostas curtas com IA para Anagrama | Concluída (`DONE/`, PR #51, `c1fa905`) | CT47 |
| Chave de IA por escola | Concluída (`DONE/`) | CT37 a CT40 |
| Menu principal e navegabilidade | Concluída (`DONE/`, `5342930`) | CT03, CT04, CT75 |
| Seletor de idioma exclusivo no login | Concluída (`DONE/`, `5342930`) | Validada por testes (`axe-core`) e prints desktop/mobile de `/login` |
| Imagens com IA nas perguntas | Concluída (`DONE/`, PR 53) | CT63 |
| Blindagem e cota das salas por QR Code | Concluída (`DONE/`, PR 53) | CT52, CT53 |
| Detalhes do baralho, imagens e melhorias da partida | Código só na árvore local, sem commit | CT54, CT58 a CT60, CT62, CT64, CT69 |
| IA pelo servidor, cotas e exclusão de conta | Código só na árvore local, sem commit; exige plano Blaze | CT17, CT72 a CT74 |
| Anúncio da posição em equipes | Código só na árvore local, sem commit | CT08 |
| Controles na impressão | Concluída (`DONE/`, PR 54) | CT05 |
| Dinâmicas da lousa (especificações de 2026-11-25 a 2026-12-22) | Concluídas (`DONE/`) | CT28, CT41 a CT51 |
| Importação, extensão do Chrome e arquivos grandes | Concluídas (`DONE/`) | CT65 a CT68 |
| Progresso BNCC, convite e acesso | Concluídas (`DONE/`) | CT12, CT70, CT71 |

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
| RF07 | Validar uma partida completa em cada dinâmica da lousa e dos aparelhos | P0 | CA13 |
| RF08 | Validar baralhos salvos, imagens e importação | P0 | CA14 |
| RF09 | Validar acesso, convite, limites de IA e proteção das chaves | P1 | CA15 |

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
- CT72 a CT74 em produção exigem o plano Blaze e o deploy das funções (D01). Antes disso, só no ambiente E3.

### Ambientes de teste

| Ambiente | Endereço | Dados | Quando usar |
|---|---|---|---|
| E1 · Produção | `https://aulaplay-web.web.app` | Reais (RNF01) | Casos que pedem aparelho, login, e-mail ou IA reais |
| E2 · Desenvolvimento | `http://localhost:3000` | **Reais: grava no Firebase de produção.** A biblioteca fica desligada sem `NEXT_PUBLIC_LIBRARY_ENABLED=true` | Conferência visual rápida do código atual |
| E3 · Emulador | `http://localhost:3200` | Contas `[TESTE]` locais | Código, regras e funções ainda não publicados |

Para subir o E3, na raiz do repositório:

1. Banco: `java -jar ~/.cache/firebase/emulators/cloud-firestore-emulator-v1.22.0.jar --host 127.0.0.1 --port 8080 --rules firestore.rules --project_id aulaplay-web`
2. Login e funções (após `pnpm --filter @lousa-viva/functions build`): `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npx firebase-tools@16.0.1 emulators:start --only auth,functions --project aulaplay-web`
3. Build: `NEXT_PUBLIC_FIREBASE_USE_EMULATOR=true NEXT_PUBLIC_LIBRARY_ENABLED=true pnpm --filter @lousa-viva/web build:static`, e mover o conteúdo de `apps/lousa-viva/out` para `apps/lousa-viva/node_modules/.cache/aulaplay-emulador`. Esse build não pode ser publicado.
4. Contas, escolas e baralhos: `node apps/lousa-viva/scripts/seed-emulator.mjs` (e-mails e senha de teste estão no próprio script).
5. Site: `node apps/lousa-viva/scripts/serve-static-local.mjs`. Para simular o aluno no mesmo computador, abra `http://127.0.0.1:3200/j`, que não divide a sessão com `localhost`.

O login do E2 não aceita contas do emulador, porque o servidor de desenvolvimento confere o token com o Google. O E3 não testa cabeçalhos HTTP nem CSP (use o CT29).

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
- [ ] **CA13:** Dado cada uma das 12 dinâmicas da lousa e das 3 dos aparelhos, quando jogo do lobby ao relatório, então a regra própria da dinâmica funciona e o resultado é gravado uma vez.
- [ ] **CA14:** Dado um professor com baralhos salvos, quando lista, busca, edita, ilustra, importa ou exporta, então encontra todos os baralhos e nenhuma alteração se perde.
- [ ] **CA15:** Dado um convite vencido, uma conta desativada, um limite atingido ou alguém sem permissão, quando a ação é tentada, então ela é recusada com mensagem clara e nenhuma chave de IA aparece no navegador.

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
| D01 | A Cloud Function de exclusão de conta está publicada? O deploy atual usa o plano gratuito. Sem ela, o CT17 fica bloqueado | dev | Não | Ainda não publicada em produção (plano gratuito). Código completo e recursivo da Fase 2 já implementado em `DONE/2026-12-29_feat-proxy-ia-servidor-cotas-e-exclusao-conta.md`, aguardando upgrade para Blaze e deploy. | 2027-01-01 |
| D02 | Os testes podem ser feitos em produção com escolas de teste, ou deve haver um projeto separado? | PO | Sim | Em produção, com escolas e contas de teste, apagadas ao final (RNF01, CA12, CT33) | 2026-12-25 |
| D03 | Há uma turma de 1º ou 2º ano e autorização da escola para o CT21? | PO | Não | Ainda não há turma confirmada; manter D03 em aberto / adiar CT21. | 2026-12-28 |

## Sugestões de casos de teste

Ordem sugerida: P0 primeiro (CT01, CT02, CT14, CT18, CT19, CT22, CT26, CT41 a CT55, CT58 a CT60, CT62, CT65), depois os demais, agrupados por aparelho. A origem de cada caso vem entre parênteses.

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
| CT37 | Regras no emulador e deploy de índices (Chave de IA CA13) | integração / manual | CA15 | Rodar `RULES_EMULATOR_PORT=8089 pnpm --filter @lousa-viva/web vitest run school-ai-keys.emulator` e publicar `firestore.rules` e `firestore.indexes.json`. | 2/2 testes passam no emulador; índices ficam `READY` no Firebase. |
| CT38 | Chave por escola, troca e "Escola em uso" (Chave de IA CA01 a CA06) | manual | CA08, CA15 | No `/admin`, cadastrar chave por escola (confirmando projeto/limite), tentar duplicar, usar "Trocar chave" e alternar "Escola em uso" em Início, Lobby, Resultados e Biblioteca. | Troca sem queda; escola sem chave não cai na chave geral. |
| CT39 | Consumo real vs. Google AI Studio e limites (Chave de IA CA08 a CA12) | manual | CA08 | Usar 2 chaves de projetos diferentes por um dia; testar limite 80%/100% e corte de rede; exportar CSV com nome iniciado por `=`. | Diferença de tokens <= 10% sem vazamento entre projetos; alerta 80%/100% sem bloquear (bloqueio rígido desligado; ligado, ver CT73); CSV sem fórmulas nem chave. |
| CT40 | Acessibilidade da gestão de IA (Chave de IA CA16) | manual | CA06 | Percorrer seletor de escola, cadastro/troca de chave e painel "Consumo de IA" só com teclado e leitor de tela em `pt-BR` e `en-US`. | Fluxo completo concluído e anunciado nos dois idiomas. |

### Dinâmicas na lousa

Em cada caso, jogar do lobby ao relatório, uma vez com toque ou mouse e outra com os atalhos mostrados na tela. O Jogo da Memória está no CT28.

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT41 | Batalha de Equipes | manual | CA13 | Jogar com 4 equipes em "Simultâneo" e depois em "Por turnos"; usar 50/50 e 2x; deixar uma pergunta sem resposta até o tempo acabar | Cada curinga vale uma vez por equipe; o tempo esgotado revela a resposta; placar igual no pódio e no relatório |
| CT42 | Clássico e Desafio Coletivo | manual | CA13 | No Clássico, acertar 3 seguidas e errar 1; no Coletivo, terminar uma partida acima e outra abaixo de 80% | Bônus de sequência some após o erro; a meta coletiva é mostrada como atingida ou não, sem equipes |
| CT43 | Cabo de Guerra | manual | CA13 | Duas pessoas respondem ao mesmo tempo na lousa de toque; depois repetir no teclado; levar uma partida até o nocaute | Os dois toques são registrados; a corda vai para quem acertou; o nocaute encerra a partida |
| CT44 | Gameshow Quiz (CT06 de origem) | manual | CA13 | Com 6 perguntas e bônus a cada 3, usar +15s, 50/50 e 2x e escolher uma carta; repetir com 2 perguntas | Bônus só após a 3ª; o efeito vai para a equipe certa; com 2 perguntas termina sem bônus |
| CT45 | Abrir a Caixa (CT06 de origem) | manual | CA13 | Com 6 perguntas, abrir caixas fora de ordem, tocar numa já aberta e deixar um tempo acabar | 6 caixas; a caixa aberta não reabre; a vez passa; termina na última |
| CT46 | Roleta da Sorte | manual | CA13 | Girar com "Eliminar pergunta" ligado e desligado; tocar duas vezes no botão; repetir com movimento reduzido | O ponteiro para na pergunta que abre; um giro por vez; a fatia some só quando a opção está ligada |
| CT47 | Anagrama e "Encurtar com IA" | manual | CA08, CA13 | Usar uma resposta com letras repetidas, a Dica e uma ordem errada; com resposta acima de 28 letras, usar "Encurtar com IA" e depois jogar o Clássico | Devolver uma letra não afeta a outra igual; o aviso some após encurtar; no Clássico a resposta segue completa |
| CT48 | Desembaralhar Frases | manual | CA13 | Montar frase com palavra repetida, errar a ordem, corrigir e deixar o tempo acabar em outra | O erro permite corrigir; qualquer das palavras iguais serve; o tempo esgotado mostra a frase |
| CT49 | Flash Cards | manual | CA13 | Com 5 cartões, marcar o 1º para revisar e dominar os demais; repetir com frente e verso invertidos | O 1º volta ao fim da fila; o progresso bate; o relatório mostra o 1º com menor acerto |
| CT50 | Cartas de Fala | manual | CA13 | Jogar com e sem tempo de fala; mostrar o exemplo; devolver uma carta ao monte; encerrar antes do fim | Nenhuma alternativa aparece; a carta devolvida volta; o relatório abre sem taxa de acerto inventada |
| CT51 | Voltar, retomar e trocar de aula | manual | CA13 | No meio da partida, voltar ao lobby, retomar, recarregar a página, voltar de novo e iniciar outra; usar "Trocar aula" | Há confirmação antes de sair; retomar mantém placar e pergunta; nada reinicia sozinho |

### Sala por QR Code: dinâmicas e condução

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT52 | Crypto Hack completo (Blindagem CA02 a CA06) | manual | CA01, CA13 | Com 3 celulares e 5 minutos: escolher senha, acertar e errar, abrir os 3 tipos de terminal, invadir colega com e sem escudo, com senha certa e errada; encerrar pelo tempo | Errar não abre terminal; só senha certa sem escudo transfere 25%; saldo igual na lousa, no celular e no relatório |
| CT53 | Saída, queda e tela acesa do aluno | manual | CA01 | Um aluno sai e outro é removido; um terceiro perde a internet por 30 s e volta; deixar o celular 2 min sem toque; trocar de app e voltar | Quem saiu ou foi removido não responde mais; quem caiu volta com o placar; aviso em até 14 s; a tela não apaga |
| CT54 | Pausa, +15s e atalhos do professor | manual | CA01, CA06 | Com a pergunta aberta, pausar, somar 15 s e retomar; usar Espaço, →, F e L, e um controle de apresentação; repetir com a imagem ampliada, com Preferências aberta e com "Atalhos de uma tecla" desligados; conferir o cabeçalho em 1024px | Lousa e celular mostram o mesmo tempo; com janela aberta nenhum atalho age na partida; desligados, F e L não fazem nada; nada se sobrepõe no cabeçalho |
| CT55 | Revelar quando todos responderam | manual | CA01 | Com 3 celulares, responder nos três; na seguinte, responder em 2 e o 3º sair; repetir em ritmo próprio | Revela uma única vez, na hora; a saída também conta; em ritmo próprio nada é revelado para os outros |
| CT56 | Ritmo próprio, vários jogos e nomes | manual | CA01, CA13 | Criar sala em ritmo próprio com 2 jogos extras, um deles com imagens; permitir nome curto; desligar "Alunos podem ouvir"; usar "Manter sala aberta" | Cada aluno avança sozinho; ranking único somando os jogos; nomes conforme a opção; sem botão Ouvir no celular |
| CT57 | Entrada na sala | manual | CA01 | Entrar por QR Code, por PIN em `/j` e pelo link copiado; digitar letras e PIN inexistente; tentar entrar em sala encerrada; abrir o link com `lang=en-US` | As 3 entradas funcionam; letras são ignoradas; mensagem clara no erro; o celular abre no idioma do link |

### Baralhos salvos, edição e imagens

Usar a conta Professor A do E3, que tem 55 baralhos.

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT58 | Listar, buscar e carregar mais | manual | CA14 | Abrir o Início com 3 e com 55 baralhos; buscar por título sem acento, disciplina e ano; buscar um baralho antigo antes de "Carregar mais"; cortar a rede e carregar | A lista abre nas duas contas; a busca acha ou oferece carregar o restante; o erro de rede mantém o que já estava na tela |
| CT59 | Detalhes, duplicar e exportar pelo menu | manual | CA14 | No menu do baralho: editar título, disciplina e ano, salvar e reabrir; duplicar; exportar PPTX e PDF de um baralho com imagem; abrir no PowerPoint e no Google Slides | Detalhes persistem e aparecem nos filtros da biblioteca e do histórico; a cópia é independente; imagens e gabarito nos arquivos |
| CT60 | Ordem e tempo das perguntas | manual | CA14 | Mover a 3ª pergunta para cima, embaralhar, aplicar 45s a todas, salvar, reabrir e jogar; tentar mover a 1ª para cima | Ordem e tempo iguais no lobby, na partida e após reabrir; o botão fica inativo nas pontas |
| CT61 | Pastas, favoritos e arraste | manual | CA14 | Criar, renomear e excluir pasta; arrastar um baralho para pasta aberta, para pasta recolhida e de volta; fazer o mesmo pelo menu no celular; favoritar; soltar um arquivo do computador sobre a pasta | Destaque contínuo; a pasta recolhida abre; excluir a pasta não exclui baralhos; o arquivo solto é ignorado |
| CT62 | Imagem anexada à pergunta | manual | CA03, CA14 | Anexar PNG, JPEG e WebP grandes e colar um print; escrever a descrição; encher o baralho até o limite; jogar na lousa e no celular; ampliar; informar endereço que não carrega e endereço não permitido | Compacta e mostra o tamanho; avisa antes do limite e bloqueia acima dele; a descrição é lida; imagem quebrada some sem espaço vazio |
| CT63 | Ilustrar com IA | manual | CA08 | Gerar diagrama em 3 perguntas; com a escola sem e com imagens liberadas, tentar "Ilustração gerada"; tentar a 7ª imagem; importar uma aula e conferir o consumo | Imagem coerente e sem a resposta escrita; opção bloqueada com alternativa; a 7ª é recusada; importar não gasta imagem |
| CT64 | Traduzir o baralho | manual | CA08, CA14 | Traduzir de português para inglês, e um baralho em inglês para português; conferir V/F, imagem e código BNCC; ouvir uma pergunta | O idioma atual fica indisponível; gabarito e BNCC mantidos; a voz segue o novo idioma |

### Importação e integração

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT65 | Upload único | manual | CA14 | Selecionar, arrastar e colar imagens; enviar PDF, PPTX, TXT e JSON; misturar imagem com documento; enviar 16 imagens, arquivo acima de 15 MB e tipo não aceito | Um tipo substitui o outro; cada recusa explica o motivo; nada é enviado quando há erro |
| CT66 | Ano, tipo e quantidade | manual | CA08 | Gerar 15 perguntas em "Outra"; tentar vazio, 0 e 51; gerar para o 1º ano e para a 3ª série; gerar sem chave de IA | Quantidade próxima da pedida; erro entre 1 e 50; linguagem e tempo mudam com o ano; sem IA aparece o aviso |
| CT67 | Arquivo grande | manual | CA08 | Importar material com mais de 100 páginas; refazer uma pergunta com IA; pedir reforço nos resultados | Perguntas do início, do meio e do fim; a tela não trava; o reforço usa o mesmo material |
| CT68 | Extensão do Chrome | manual | CA08 | Instalar o pacote baixado do Início e criar jogo a partir do Google Slides, Canva, PowerPoint Online, PDF e E-Stacy; repetir sem estar logado | O jogo abre com o conteúdo da aula; sem login, pede para entrar e não perde a aula |

### Relatórios, acesso e proteção da IA

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT69 | Escolhas por alternativa | manual | CA09, CA13 | Jogar na lousa e em sala com respostas diferentes; conferir a coluna "Escolhas (A/B/C/D)"; abrir uma partida antiga; conferir em 375px e no PDF | Contagem confere, com correta e erro mais escolhido indicados; partida antiga mostra traço, sem erro; tabela rola sem cortar |
| CT70 | Progresso BNCC | manual | CA09 | Com 2 partidas da mesma habilidade em dias diferentes, filtrar período, turma e código; abrir com conta sem partidas | O gráfico confere com os relatórios; os filtros combinam; a conta vazia recebe orientação |
| CT71 | Acesso e convite | manual | CA15 | Usar convite vencido (24 h) e já usado; redefinir a senha; entrar com conta sem convite; desativar um professor com a sessão aberta; professor comum abrir `/admin` | Mensagem própria em cada caso; o desativado perde o acesso; `/admin` não mostra dados |
| CT72 | Chave de IA fora do navegador (Proxy CA01 a CA03, CA08) | manual | CA15 | Como professor, usar cada recurso de IA com a aba Rede aberta; procurar a chave nas respostas; chamar o proxy sem login e com professor desativado | Nenhuma chave aparece; 1 registro de uso por chamada; resposta 401 sem login e 403 desativado |
| CT73 | Limite com bloqueio e chave reserva (Proxy CA04, CA05) | manual | CA15 | Definir limite de 5 com "Bloquear novas gerações" e fazer a 6ª; importar sem IA; com chave principal sem cota, gerar com a reserva | A 6ª é recusada com explicação; sem IA continua funcionando; o consumo registra o modelo da reserva |
| CT74 | Limpeza e exclusão no servidor (Proxy CA06, CA07) | manual | CA12, CA15 | Excluir professor de teste com jogos, partidas e publicação; deixar uma sala vencida e outra ativa até a rotina diária | Nada da conta resta; a publicação mostra "Autor removido"; só a sala vencida some |
| CT75 | Menu principal e idioma no login | manual | CA03, CA06 | Percorrer as 5 áreas como professor e como administrador, em 1024px, 768px e 375px, só com o teclado; trocar o idioma em `/login` e entrar | Área atual destacada; Esc fecha o menu e devolve o foco; aluno, lobby e partida sem menu; idioma mantido após entrar |
| CT76 | Verificação após cada deploy | manual | CA09 | Em 10 minutos, em E1: entrar, ver baralhos, criar do zero, salvar, abrir sala, responder em 1 celular, ver relatório, histórico e biblioteca | Tudo abre sem erro no console; a versão testada é anotada no registro |

### Encerramento da rodada

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT33 | Registro e limpeza | manual | CA10, CA11, CA12 | Preencher o registro abaixo; abrir os `[FIX]`; marcar os CAs de origem; mover as especificações concluídas; apagar os dados de teste | `SDD/` mostra só o que está pendente; sem dados de teste ou de alunos |

### Registro dos resultados

| CT | Situação (passou/falhou/bloqueado) | Data | Versão (commit) | Aparelho, sistema e navegador | Observação ou `[FIX]` |
|----|------------------------------------|------|-----------------|--------------------------------|----------------------|
| CT02 | parcial | 2027-01-01 | `ced87db` | macOS, Claude in Chrome, 1920px | Lobby, sala com QR Code e Arena (Batalha de Equipes) legíveis em 1920px. Faltam as demais dinâmicas, 1366×768, lousa de toque, leitura do fundo da sala e aprovação do PO. |
| CT03 | parcial | 2026-12-25 / 2026-12-27 | `94676bd` e `5342930` | macOS, Chrome DevTools (`1052px`, `375×667`, desktop e mobile) | Incorporado de `docs/registro-validacao-manual` (`6687b33`). Em 2026-12-27, validados por prints: `/` (desktop e mobile aberto), `/history` (desktop e mobile), `/admin` (desktop claro/escuro), `/login` (desktop e mobile) e `/dashboard` (desktop e `375×667` após correção de `grid-cols-3` -> `375px` exatos sem rolagem lateral). Em 2027-01-01, tentativa de checar `768×1024`, `360×800`, `320×640` e `1366×768` via `chrome_devtools` MCP bloqueada por `EPERM` do macOS ao ler `DevToolsActivePort`. Faltam `768×1024`, `360px`/`320px`, `/results`, `/library` e `/concluir-cadastro`. **2027-01-01 (`ced87db`):** sem rolagem lateral em `/`, `/history`, `/dashboard` e `/library` logados em 1920px; `/login` em 768 e 320px; `/concluir-cadastro` e `/j` em 320px. Em `/login` a 320px o seletor quebra `PT-BR` em duas linhas. Faltam telas logadas estreitas (o Chrome não desce de 500px e o navegador interno não tem a sessão). |
| CT04 | parcial | 2027-01-01 | `f6d5b5a` | macOS, Chrome DevTools MCP | Tentativa automatizada de zoom `200%` e largura `320px` bloqueada por `EPERM` do macOS ao ler `DevToolsActivePort` do Google Chrome. **2027-01-01 (`ced87db`):** 320px sem rolagem lateral em `/login`, `/concluir-cadastro` e `/j` (navegador interno). Faltam telas logadas, lobby, Arena e zoom de 200%. |
| CT05 | falhou | 2027-01-01 | `ced87db` | macOS, Claude in Chrome, 1920px | Impressão simulada aplicando as regras `@media print` num relatório em equipes: navegação e ações somem, mas saem o seletor de escola e os dois botões de reforço. `[FIX]`: [controles na impressão](DONE/2027-01-01_fix-controles-na-impressao-do-relatorio.md). Faltam relatório individual e impressão/PDF real. Correção integrada no PR 54; **falta repetir o caso em produção**. |
| CT07 | parcial | 2026-12-25 / 2026-12-27 | `94676bd` e `5342930` | macOS, Chrome DevTools (`/` e `/j/000000`, `/admin`) | Incorporado de `docs/registro-validacao-manual` (`6687b33`). Em 2026-12-27, validados prints em `/admin` nos temas claro e escuro (`UserMenu` + `Preferências`). Falta testar alternância de tema do sistema no celular instalado (PWA). **2027-01-01 (`ced87db`):** esquema de cores emulado em `/j` mudou de escuro para claro sem recarregar; `theme-color` fica fixo em `#4F46E5` nos dois temas. |
| CT08 | falhou | 2027-01-01 | `ced87db` | macOS, Claude in Chrome (lousa) + navegador interno emulando celular 375×812 | Em equipes, a tela do aluno mostra `#1` e o texto anunciado é `Placar: posição -.`. `[FIX]`: [anúncio da posição](DONE/2027-01-01_fix-anuncio-de-posicao-no-modo-equipes.md). Conferido pelo texto da página; faltam VoiceOver, TalkBack e NVDA. A correção está só na árvore local; **repetir o caso após o deploy**. |
| CT10 | parcial | 2026-12-25 | `94676bd` (deploy `12:09:08 GMT`) | macOS, Chrome DevTools (`/` e `/j/000000`) | Incorporado de `docs/registro-validacao-manual` (`6687b33`). Em `/`: `skipLink: true` e `unnamedInteractive: []`. Em `/j/000000`: `<html lang="pt-BR">`, skip link, `<main id="main">` e `<dialog aria-labelledby="...">`. Faltam fluxo completo por teclado, contraste/hover e axe nas telas logadas e sala ao vivo. **2027-01-01 (`ced87db`):** lobby com 46 paradas de Tab, todas com foco visível; partida na lousa concluída por teclado (Enter, 1, Espaço, →, L). Nomes e contraste sem falhas em `/`, `/history`, `/dashboard` e `/library`, temas claro e escuro (script próprio, não é o axe). Faltam importar arquivo só por teclado e o axe. |
| CT11 | parcial | 2027-01-01 | `ced87db` | macOS, Claude in Chrome (lousa) + navegador interno emulando celular 375×812 | Jogo criado do zero; publicação, atualização e retirada na biblioteca concluídas; equipes identificadas por símbolo, nome e cor. Faltam leitor de tela e simulação de daltonismo; anúncio do placar falha (ver CT08). |
| CT14 | parcial | 2026-12-25 / 2026-12-26 | `2f6868c` (PR #43) | macOS, Chrome desktop (`aulaplay-web.web.app`) | Confirmados em produção: escola vazia (`TESTE`), publicação na hora (`O Lugar do Agora`), visão do autor (`Jogar`, `Ver perguntas`, `Retirar`, sem `Curtir`), visão do colega (`Jogar`, `Copiar para mim`, `Ver perguntas`, `Curtido`, `Avisar um problema`, sem `Retirar`), `Usos: 1 · Curtidas: 1` após jogar e copiar, prévia de publicação da cópia e da tradução (`The Place of Now (EN)`) com `Autor original: nfgbrentano`, isolamento do histórico (`NF` não vê as partidas de `NB`), busca vazia com "Limpar filtros", aviso enviado (`Direito autoral`) e exibido no Admin → Biblioteca → Avisos, e selo `Na biblioteca` / `Ver na biblioteca` nos baralhos do autor. Falta conferir: retirada/atualização em produção e professor de outra escola isolado. Achado em outra tela durante a rodada: menu `Opções` deslocado nos resultados → corrigido em PR #44 (`2026-12-25_fix-menu-opcoes-resultados.md`). Detalhe visual menor fora do escopo: botão `Preferências` estreito/alinhado à esquerda no `UserMenu` (`flex-wrap items-center` vs `flex-col items-stretch` no lobby). **2027-01-01 (`ced87db`):** publicar, atualizar (selo "Há alterações não publicadas") e retirar conferidos na escola `TESTE` com jogo de teste. Falta o professor de outra escola. |
| CT15 | passou | 2026-12-25 / 2026-12-26 | `2f6868c` (PR #43) | macOS, Chrome desktop e `iPhone SE 375×667` (`aulaplay-web.web.app`) | Confirmados em produção: reforço direto (`Reforço (Direto): O Lugar do Agora`) e tradução (`The Place of Now (EN)`) mantiveram `Autor original: nfgbrentano` na prévia de publicação; falha Offline ao finalizar partida exibiu aviso + `Tentar de novo` e salvou ao religar a rede. Exportações PPTX (4 slides) e PDF (4 páginas, resposta correta e explicação) conferidas visualmente; a exportação/importação JSON com `originalAuthor` segue coberta por testes unitários (sem botão JSON na UI desde `SDD/DONE/2026-12-15_remover-export-json-e-mencao-gemini-tela.md`). |
| CT16 | parcial | 2026-12-26 | `2f6868c` (PR #43) | macOS, Chrome desktop (`aulaplay-web.web.app`) | Confirmado em produção: desativar `São Miguel` manteve vínculos com aviso no Admin, removeu a escola de `NB` exibindo `"Você ainda não está em uma escola"`, e reativar `São Miguel` trouxe o jogo de volta com `Usos: 1 · Curtidas: 1` e `Curtido` preservados. Falta conferir regressão de importação, pastas e favoritos sem escola. |
| CT17 | bloqueado | 2026-12-25 / 2027-01-01 | `2f6868c` / `f6d5b5a` (local) | Firebase `aulaplay-web` | Cloud Functions API ainda desabilitada em produção (plano gratuito). Exclusão recursiva + anonimização (`deleteTeacherAccountCore`) já implementada e testada localmente em `DONE/2026-12-29_feat-proxy-ia-servidor-cotas-e-exclusao-conta.md` (14/14 testes unitários de `functions` ok); aguarda upgrade Blaze e deploy para validação em produção (ver D01). |
| CT19 | parcial | 2027-01-01 | `ced87db` | macOS, Claude in Chrome, 1920px, voz local pt-BR | A voz parou ao revelar e ao pausar. Não conferidos: responder no celular (o painel não reproduziu áudio), avançar e sair com fala ativa, troca de aba. |
| CT22 | parcial | 2027-01-01 | `ced87db` | macOS, Claude in Chrome (lousa) + navegador interno emulando celular 375×812 | Sala Clássico em 4 equipes com 2 alunos emulados: mover aluno atualizou o celular; pódio igual na lousa, celulares e relatório; revelou sozinho quando os dois responderam. Faltam 3 celulares reais, Contrarrelógio, sortear e en-US. Observação: o cartão "Sala criada" aparece muito abaixo de "Liberar para alunos", sem aviso perto do botão; 3 cliques criaram 3 salas. |
| CT23 | parcial | 2027-01-01 | `ced87db` | macOS, Claude in Chrome (lousa) + navegador interno emulando celular 375×812 | Recarregar a lousa e um celular no meio da pergunta manteve pergunta, tempo, equipes e apelido. Faltam trocar o aparelho do professor, remover aluno e reabrir pelo histórico. |
| CT25 | bloqueado | 2027-01-01 | `ced87db` | macOS, Claude in Chrome, 1920px | A escola `TESTE` não tem chave de IA ativa. O app avisou, gerou 3 perguntas sem IA e não usou outra chave. |
| CT26 | parcial | 2027-01-01 | `ced87db` | macOS, Claude in Chrome, 1920px | Criado do zero com múltipla escolha e Verdadeiro ou Falso; aviso de pergunta desativada ao salvar; reaberto com as 2 perguntas ativas; sala por QR Code aberta. Falta o rascunho entre duas contas. |
| CT29 | parcial | 2026-12-25 / 2027-01-01 | `94676bd`, `c1fa905`, `5342930`, deploy `2026-12-30` | `curl -sS -I` + macOS Chrome DevTools (`/` e `/j/000000`) | Reconfirmado em 2027-01-01 (`20:10:41 GMT`, `last-modified: 2026-12-30 19:20:52 GMT`) via `curl -sS -I https://aulaplay-web.web.app`: HTTP/2 200, `X-Frame-Options: DENY`, `Strict-Transport-Security: max-age=31556926; includeSubDomains; preload`, `x-content-type-options: nosniff`, `referrer-policy: no-referrer`, `permissions-policy: camera=(), microphone=(), geolocation=()`, `cross-origin-opener-policy: same-origin-allow-popups` e CSP com `connect-src` restrito (`https://*.googleapis.com`, `https://*.cloudfunctions.net`, `https://*.a.run.app`, `wss://*.firebaseio.com`, `wss://*.googleapis.com`) e `frame-ancestors 'none'`. `blob:` segue em `img-src` (CA04 N/A) e nonce é incompatível com build estático (CA05 N/A). Faltam checar console no navegador com login Google, sala QR e imagem de pergunta (bloqueado neste ambiente por `EPERM` no `DevToolsActivePort`). **2027-01-01 (`ced87db`), logado, com sala QR e 2 alunos:** única violação observada é `script-src eval`, da sondagem `Function("")` do Zod dentro de `try`, sem efeito na tela; o PO decide se conta como erro de CSP. Faltam login com Google e imagem de pergunta. |
| CT30 | parcial | 2026-12-25 / 2026-12-26 | `94676bd` / `c1fa905` | Firebase `aulaplay-web` + emulador local `127.0.0.1:8189` | Incorporado de `docs/registro-validacao-manual` (`6687b33`). Todos os 4 índices compostos estão `READY`, incluindo `sessions` (`status` ASC, `createdAt` DESC). No emulador local em 2026-12-26, `match-history.emulator.test.ts` passou 7/7 (incluindo CA08, CA19 legado e CA26 período por término). Faltam testes logados em produção e corte de rede. **2027-01-01 (`ced87db`), logado:** histórico (17 partidas) e painel abriram sem erro de índice. "Carregar mais" não aparece com esse volume; corte de rede não testado. |
| CT31 | parcial | 2027-01-01 | `ced87db` | macOS, Claude in Chrome, 1920px | CSV lido sem baixar: BOM, 15 linhas, turma `=1+1; Turma ção` neutralizada com apóstrofo e entre aspas, nenhum apelido. Faltam 60 partidas, abrir no Excel e no Google Planilhas e leitor de tela em en-US. |
| CT32 | parcial | 2026-12-26 | `2f6868c` (PR #43) | macOS, Chrome desktop (`aulaplay-web.web.app`) | Confirmado `Autor original: nfgbrentano` na cópia e no reforço direto. Falta conferir foco com leitor de tela real (VoiceOver/TalkBack/NVDA) e republicação após exclusão real de autor (bloqueada por D01). |
| CT33 | parcial | 2027-01-01 | `ced87db` | macOS, Claude in Chrome | Resultados registrados e `[FIX]` abertos para CT05 e CT08. Apagados os dados de teste desta rodada: 2 baralhos `[TESTE CT]`, 3 partidas e a sala (a publicação na biblioteca já tinha sido retirada). Faltam os casos ainda não executados, marcar os CAs de origem e mover as especificações. |
| CT34 | parcial | 2027-01-01 | `ced87db` | macOS, Claude in Chrome (lousa) + navegador interno emulando celular 375×812 | Sala com turma + duas partidas do mesmo lobby num jogo criado do zero geraram 3 registros; recarregar o relatório não duplicou; aluno não vê a turma. As duas partidas do mesmo lobby foram jogadas sem turma. |
| CT35 | passou | 2026-12-26 | `641f35d` (PR #44) | macOS, Chrome `iPhone SE 375×667` (`aulaplay-web.web.app`) | Rede em Offline ao finalizar `The Place of Now (EN)` exibiu `"A partida não foi salva na sua conta por falha de conexão. O resultado continua neste aparelho."` + `Tentar de novo`; ao voltar online e clicar `Tentar de novo`, o aviso desapareceu. Detalhe visual menor em `375px`: `Equipe Azul` truncou para `Equipe A...` no pódio ao lado de `3.000 pts`. |
| CT36 | passou | 2027-01-01 | `ced87db` | macOS, Claude in Chrome (lousa) + navegador interno emulando celular 375×812 | Turma editada apareceu no filtro do histórico (nome completo) e do painel (1 partida). Apagada a partida da sala: o aviso citou apelidos e respostas, ela saiu do histórico e do painel, e a sala deixou de existir (o PIN responde "Não achamos essa sala"). Celulares emulados; apelidos e respostas não foram inspecionados direto no banco. |
| CT37 | passou | 2026-12-28 / 2027-01-01 | `f6d5b5a` + regras Fase 2 locais | Firebase `aulaplay-web` + emulador local `127.0.0.1:8089` (`cloud-firestore-emulator-v1.22.0.jar`) | Revalidado em 2027-01-01 contra as novas regras da Fase 2 (`firestore.rules`): `test-firestore-rules.mjs` atualizado e aprovado (**180/180 cenários ok**, incluindo bloqueio de leitura em `/aiKeys` e criação em `/aiUsage` por professor, validação booleana de `enforceMonthlyAiHardLimit` e `isFallback`); suítes Vitest no emulador (**4/4 arquivos, 23/23 testes**): `school-ai-keys.emulator` 2/2, `school-library.emulator` 11/11, `live-room-teams-emulator` 3/3 e `match-history.emulator` 7/7. Índices compostos novos em `firestore.indexes.json` aguardam deploy junto da Fase 2. |
| CT38 | parcial | 2027-01-01 | `ced87db` | macOS, Claude in Chrome, 1920px | Só conferido que escola sem chave não usa outra chave. O restante exige a conta de administrador. |
| CT54 | parcial | 2027-01-01 | árvore local sobre `f6d5b5a`, sem commit | macOS, navegador interno, E3 | Pausa e +15s chegaram ao aluno e foram anunciados. As três falhas achadas foram corrigidas e reconferidas ([atalhos da sala](DONE/2027-01-01_fix-atalhos-e-cabecalho-da-sala-ao-vivo.md)): com imagem ampliada, Preferências, QR Code ou confirmação aberta, `→` não age; com atalhos desligados, `L` e `F` não agem e Espaço continua; cabeçalho sem sobreposição em 1024, 1366 e 1920px. Falta um controle de apresentação de verdade. Ainda não está em produção. |
| CT55 | parcial | 2027-01-01 | árvore local sobre `f6d5b5a`, sem commit | macOS, navegador interno 1024×768, E3 | Com 1 aluno emulado, revelou sozinho após a resposta. Faltam 3 celulares, saída de aluno e ritmo próprio. |
| CT58 | parcial | 2027-01-01 | árvore local sobre `f6d5b5a`, sem commit | macOS, navegador interno 1024×768, E3 | A lista não abria (consulta de 51 documentos, regra de 50); corrigido e reconferido ([lista de baralhos](DONE/2027-01-01_fix-lista-de-baralhos-salvos.md)): abre com 3 e com 55 baralhos, "Carregar mais" traz todos e a busca por um baralho não carregado oferece carregar o restante. Faltam busca sem acento, por disciplina e ano, e corte de rede. Ainda não está em produção. |
| CT59 | parcial | 2027-01-01 | árvore local sobre `f6d5b5a`, sem commit | macOS, navegador interno 1024×768, E3 | Na cópia com a lista corrigida: menu com as 5 ações, duplicar e abrir o editor funcionaram. Faltam alterar os detalhes, exportar e os filtros. |
| CT60 | parcial | 2027-01-01 | árvore local sobre `f6d5b5a`, sem commit | macOS, navegador interno 1024×768, E3 | Mover a 3ª para cima e aplicar 45s a todas refletiram no lobby e na partida. Faltam embaralhar e reabrir. |
| CT62 | parcial | 2027-01-01 | árvore local sobre `f6d5b5a`, sem commit | macOS, navegador interno 1024×768, E3 | PNG de 1600×1000 virou ~7,4 KB, foi salvo e apareceu na lousa e no aluno, com descrição e ampliação. Faltam os outros formatos, colar, limite e endereços inválidos. |
| CT69 | parcial | 2027-01-01 | árvore local sobre `f6d5b5a`, sem commit | macOS, navegador interno 1024×768, E3 | Coluna correta em sala com 1 resposta errada. Faltam partida na lousa, partida antiga, 375px e PDF. |
| CT72 | parcial | 2027-01-01 | árvore local sobre `f6d5b5a`, sem commit | macOS, navegador interno 1024×768, E3 | Proxy sem login respondeu 401. Faltam professor desativado e uso com chave real. |

## URL Complementar

- Documentação técnica: [auditoria de acessibilidade](../docs/auditoria-acessibilidade-2026-12-24.md), [design system](../docs/design-system.md)
- Protótipo / mockup: N/A, não há interface nova
- Discussões relacionadas: seções "não validado" dos PRs 29, 34, 36, 37 e 39
- Referências de design: N/A, não há interface nova
- Requisitos originais: [biblioteca](DONE/2026-12-24_feat-biblioteca-da-escola.md), [cadastro de escolas](DONE/2026-12-24_feat-cadastro-de-escolas.md), [chave de IA por escola](DONE/2026-12-24_feat-chave-de-ia-por-escola.md), [equipes](DONE/2026-12-24_feat-equipes-na-sala-por-qr-code.md), [histórico](DONE/2026-12-24_feat-historico-completo-de-partidas.md), [leitura em voz alta](DONE/2026-12-24_feat-leitura-em-voz-alta.md), [Verdadeiro ou Falso](DONE/2026-12-24_feat-verdadeiro-ou-falso-e-criar-do-zero.md), [acessibilidade](DONE/2026-12-24_ui-acessibilidade-e-atalhos-de-teclado.md), [estrutura de página](DONE/2026-12-24_ui-estrutura-de-pagina-responsiva.md), [preferências](DONE/2026-12-24_ui-preferencias-tema-idioma-som-movimento.md), [memória](DONE/2026-12-22_frontend-jogo-memoria-textos-longos-e-identificacao-de-cards.md), [headers](DONE/2026-12-22_hardening-seguranca-headers-csp.md), [arrastar para pasta](DONE/2026-12-26_feat-arrastar-aula-para-pasta.md), [quantidade IA](DONE/2026-12-26_feat-quantidade-personalizada-perguntas-ia.md), [revelar todos](DONE/2026-12-26_feat-revelar-quando-todos-responderam.md), [upload único](DONE/2026-12-26_ui-upload-unico-imagens-e-arquivos.md), [anagrama curto](DONE/2026-12-26_feat-anagrama-respostas-curtas.md)
- Issue / PR relacionado: a preencher
