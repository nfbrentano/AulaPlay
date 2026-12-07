# [FEAT] Lobby Instantâneo e Arena 16:9 em Modo Equipes na Lousa (Zero-Celular)

> **Status:** Concluído
> **Autor:** Equipe Stacy Add-ons · **Revisor:** Equipe Stacy Add-ons · **Criada em:** 2026-11-25 · **Atualizada em:** 2026-11-25

## Detalhes da Atividade

- **O que precisa ser feito:** Desenvolver o Lobby de configuração instantânea (`/lobby/[sessionId]`) e a Arena de jogo em tela cheia 16:9 (`/play/[sessionId]`) operando no **Modo Equipes na Lousa (Zero-Celular)** — incluindo máquina de estados da partida, 3 dinâmicas de jogo (Clássico, Batalha de Equipes com curingas *50/50* e *2x*, e Desafio Coletivo), edição rápida pré-jogo, acessibilidade para projetores/daltonismo, atalhos de teclado, efeitos sonoros sintetizados e funcionamento 100% offline-first após o carregamento do `GameDeck`.
- **Problema e evidência:** Escolas públicas e privadas brasileiras enfrentam restrição legal/regimental ao uso de celulares em sala de aula e Wi-Fi instável. Se um jogo de sala exigir celulares ou conexão contínua a cada clique, o professor abandona a ferramenta durante a aula. Além disso, projetores em salas iluminadas exigem tipografia grande e alto contraste.
- **Impacto de não fazer:** O Lousa Viva perderia seu principal diferencial B2G/B2B (funcionar em qualquer sala de aula com projetor ou lousa digital sem depender de dispositivos dos alunos).
- **Para quem é destinado:** Professores conduzindo a revisão ao final da aula e turmas do Ensino Fundamental e Médio participando coletivamente na lousa.
- **História de usuário:** Como professor com uma aula pronta projetada na lousa, quero iniciar um jogo de equipes em 1 clique — sem precisar de celulares dos alunos e sem travar se a internet cair — para engajar toda a turma na revisão dos conteúdos.
- **Como saberemos que deu certo:** Tempo entre abertura do Lobby e início da Questão 1 `<= 10 segundos` (1 clique no fluxo padrão); `0` quebras de layout em resoluções `1280x720`, `1366x768` e `1920x1080` sem rolagem vertical; partida inteira completada com sucesso mesmo após desconectar a rede no navegador (`offline`).

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Renderizar tela de Lobby (`/lobby/[sessionId]`) carregando `gameDeck` e metadados seguros da sessão via `GET /api/sessions/[sessionId]` (título, disciplina, série, BNCC e botão opcional **"Voltar à Aula na E-Stacy"** no cabeçalho quando houver `returnUrl` validada), modo padrão **Equipes na Lousa (Zero-Celular)** pré-selecionado, 2 a 6 equipes pré-criadas (editáveis em nome/cor) e botão primário **"Iniciar Jogo"**. | P0 | CA01 |
| RF02 | Permitir selecionar entre 3 dinâmicas no Lobby reaproveitando o mesmo `GameDeck`: **Batalha de Equipes** (padrão, com curingas), **Clássico / Relâmpago** (velocidade + streak) e **Desafio Coletivo** (meta cooperativa de 80% de acertos da turma). | P0 | CA01, CA05 |
| RF03 | Oferecer drawer opcional **"Revisar Perguntas"** no Lobby permitindo ao professor em 1 clique: ativar/desativar questão, editar texto/alternativas/gabarito, ajustar tempo (`15|20|30|45|60s`), embaralhar ordem e visualizar selo discreto `IA` nas questões `needs_review`. | P1 | CA02 |
| RF04 | Implementar Máquina de Estados da Partida (`LOBBY` → `QUESTION_ACTIVE` → `REVEAL_ANSWER` → `SCOREBOARD` → `FINISHED`) rodando 100% client-side com persistência local (`sessionStorage`/`localStorage`) para suportar queda de rede e recarregamento acidental. | P0 | CA03, CA08 |
| RF05 | Na Arena (`/play/[sessionId]`), permitir ao professor registrar rapidamente a alternativa escolhida por cada equipe (simultâneo ou por turno), pausar/retomar cronômetro, revelar o gabarito + card pedagógico **"Por que esta é a resposta?"** (`explanation`) e atualizar o placar animado. | P0 | CA03, CA04 |
| RF06 | Implementar 2 curingas de uso único por equipe na dinâmica Batalha de Equipes: **50/50** (desabilita visualmente 2 alternativas incorretas) e **2x Pontos** (dobra a pontuação da equipe caso acerte a questão atual). | P1 | CA05 |
| RF07 | Exibir a imagem do slide associada à questão (via `/api/media-proxy`) ao lado do enunciado com fallback gracioso (oculta o container de imagem sem quebrar o grid caso a imagem falhe). | P1 | CA06 |
| RF08 | Implementar atalhos de teclado completos na Arena (`Espaço`: pausar/revelar, `1`–`4`: selecionar alternativa da equipe ativa, `→`: avançar etapa/questão, `M`: mutar áudio, `F`: alternar tela cheia) e efeitos sonoros leves via Web Audio API (sem dependência de arquivos MP3 externos) com botão de mudo persistido. | P1 | CA07 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Layout 16:9 sem scroll vertical em `1280x720`, `1366x768` e `1920x1080`, com fonte de enunciado >= `28px` em `1080p` e contraste mínimo `WCAG AA` (`>= 4.5:1`) tanto no tema Claro Alto Contraste (padrão para projetor) quanto no tema Escuro. | P0 | CA09 |
| RNF02 | Acessibilidade para daltonismo: cada alternativa (`A`, `B`, `C`, `D`) deve combinar cor distinta + letra + forma geométrica fixa (Triângulo, Losango, Círculo, Quadrado). | P0 | CA09 |
| RNF03 | Modo Equipes deve operar `100% offline` após o carregamento inicial da página do Lobby/Arena, sem falhas ou travamentos durante toda a partida até a tela de resultados. | P0 | CA08 |
| RNF04 | Transições de estado e animações de placar devem respeitar `prefers-reduced-motion` e manter fluidez (`>= 30fps` em hardware escolar de entrada). | P1 | CA09 |

### Dependências técnicas

- `SDD/2026-11-25_lousa-viva-setup-e-contratos.md` (`GameDeck`, `GameQuestion`, `/api/media-proxy`).
- `SDD/2026-11-25_lousa-viva-ingestao-hibrida-e-conector.md` (criação de sessão e redirecionamento para `/lobby/[sessionId]`).

### Recursos necessários

- Paleta de cores de alto contraste testada para daltonismo (Deuteranopia/Protanopia/Tritanopia) e ícones SVG das 4 formas geométricas.
- Biblioteca de animações (`framer-motion` ou CSS transitions leves).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o professor chega em `/lobby/{sessionId}` com um `GameDeck` válido, quando visualiza a tela, então o modo **Equipes na Lousa**, 4 equipes padrão e o botão **"Iniciar Jogo"** já estão prontos (além do botão **"Voltar à Aula na E-Stacy"** no cabeçalho quando `returnUrl` validada estiver presente na sessão), permitindo iniciar a Questão 1 com apenas 1 clique em `< 10s`.
- [x] **CA02:** Dado que o professor abre o drawer "Revisar Perguntas" no Lobby, quando desativa 1 questão, altera o tempo para `45s` e edita o enunciado de outra questão, então ao iniciar o jogo apenas as questões ativas aparecem, com o novo enunciado e cronômetro de `45s`.
- [x] **CA03:** Dado que a partida está em `QUESTION_ACTIVE`, quando o professor seleciona as respostas das equipes e clica em **"Revelar Gabarito"** (ou o tempo zera), então a alternativa correta é destacada, a justificativa (`explanation`) é exibida e apenas as equipes que acertaram recebem os pontos calculados corretamente.
- [x] **CA04:** Dado que todas as questões ativas do `GameDeck` foram respondidas e reveladas, quando o professor avança após a última questão, então o estado transita para `FINISHED` e redireciona automaticamente para `/results/{sessionId}` com o resumo consolidado salvo localmente.
- [x] **CA05:** Dado que a dinâmica **Batalha de Equipes** está ativa e a Equipe Azul aciona o curinga **50/50** (ou **2x Pontos**), quando a questão é respondida e revelada, então no **50/50** exatamente 2 alternativas incorretas são removidas (nunca a correta), no **2x** os pontos da Equipe Azul dobram em caso de acerto, e o curinga fica desabilitado para o restante da partida (uso único).
- [x] **CA06:** Dado uma questão com `imageUrl` quebrada ou indisponível (`404`/`500`), quando a questão renderiza na Arena, então o container da imagem é ocultado automaticamente e o enunciado ocupa o espaço de forma limpa sem ícone de imagem quebrada nem erro não tratado no console.
- [x] **CA07:** Dado que o professor está na Arena usando apenas o teclado, quando pressiona `Espaço`, `1`–`4`, `→`, `M` e `F`, então respectivamente pausa/revela, seleciona a alternativa correspondente, avança, silencia/ativa o áudio e alterna o modo tela cheia.
- [x] **CA08:** Dado que o `GameDeck` foi carregado no Lobby e o navegador entra em modo `offline` (sem internet), quando o professor inicia e conduz todas as rodadas até o final, então todas as transições, cronômetro, placar e resumo final funcionam normalmente sem erro de rede travando a tela; se a página for recarregada acidentalmente (`F5`), o estado da questão atual e placar são restaurados.
- [x] **CA09:** Dado a Arena aberta nas resoluções `1280x720`, `1366x768` e `1920x1080` nos temas Claro Alto Contraste e Escuro, quando inspeciono o layout e acessibilidade, então não há barra de rolagem vertical (`scrollHeight <= clientHeight`), cada alternativa exibe letra + cor + forma geométrica única, e o contraste atende `WCAG AA`.
- [x] **CA10:** Dado que o professor tenta desativar todas as questões no drawer "Revisar Perguntas", quando tenta desativar a última questão restante, então o sistema **não** permite deixar `0` questões ativas e exibe aviso claro mantendo ao menos `1` questão habilitada.

## O que a atividade não inclui

- Modo QR Code com celulares dos alunos e servidor WebSocket em tempo real: motivo: outra iniciativa (coberta na SDD de Modo QR Code Realtime).
- Tela completa de Pódio animado, Termômetro Pedagógico e exportação PDF/CSV: motivo: outra iniciativa (coberta na SDD de Pódio e Termômetro; esta atividade entrega os dados finais prontos na rota `/results/[sessionId]`).
- Criação de perguntas do zero fora de uma aula importada (editor completo estilo Kahoot): motivo: fora do escopo do produto (o foco é converter aulas existentes da E-Stacy).

### Considerado para o futuro (P2)

- Controle remoto pelo celular do professor (pareamento simples para o professor andar pela sala enquanto comanda a lousa).
- Temas visuais sazonais ou personalizados por rede de ensino/secretaria (white-label B2G).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | No Modo Batalha de Equipes, o padrão inicial deve ser resposta simultânea (todas as equipes escolhem na mesma questão) ou por turnos (uma equipe por questão)? | PO / design | Não (suportar simultâneo como padrão e toggle para turnos) | Simultâneo como padrão |
| D02 | Os sons na lousa devem começar ligados ou mutados por padrão? | design / PO | Não | Ligados com botão de mudo sempre visível no topo (e atalho `M`) |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Início do jogo em 1 clique a partir do Lobby | e2e | CA01 | Abrir `/lobby/{sessionId}` com deck demo e clicar em "Iniciar Jogo". | Entra em `/play/{sessionId}` na Questão 1 com 4 equipes e placar zerado em `< 2s`. |
| CT02 | Edição rápida de perguntas no drawer do Lobby | e2e | CA02, CA10 | Abrir "Revisar Perguntas", desativar 1 questão, editar texto/tempo de outra e tentar desativar todas. | Alterações refletidas na Arena; bloqueio impede desativar a última questão ativa. |
| CT03 | Fluxo completo da FSM, pontuação e avanço para resultados | unit / e2e | CA03, CA04 | Simular partida completa (todas as questões) com acertos e erros de equipes diferentes até o final. | Pontos somados apenas para acertos, `explanation` exibida no reveal e redirecionamento para `/results/{sessionId}`. |
| CT04 | Regras dos curingas 50/50 e 2x Pontos | unit | CA05 | Acionar `50/50` em questão com gabarito `"B"` e `2x` para Equipe Azul; tentar reutilizar ambos na questão seguinte. | `50/50` mantém `"B"` + 1 errada; `2x` dobra pontos no acerto; segunda tentativa de uso é bloqueada. |
| CT05 | Fallback gracioso de imagem quebrada na questão | e2e | CA06 | Carregar questão apontando para URL de imagem que retorna `404`. | Card de imagem desaparece suavemente, enunciado permanece legível e `0` erros não tratados no console. |
| CT06 | Navegação completa por atalhos de teclado | e2e | CA07 | Na Arena, disparar teclas `1`, `Espaço`, `→`, `M` e verificar estados da UI. | Alternativa A marcada, resposta revelada, avança para próxima questão e ícone de áudio alterna para mudo. |
| CT07 | Resiliência offline e recarregamento acidental (F5) | e2e | CA08 | Carregar Lobby, ativar `context.setOffline(true)` no Playwright, jogar 2 questões, recarregar página e terminar partida. | Partida continua offline sem travar; após reload mantém questão atual e pontuação das equipes. |
| CT08 | Verificação visual 16:9 e acessibilidade de projeção | e2e / manual | CA09 | Testar viewports `1280x720`, `1366x768` e `1920x1080` nos temas claro e escuro com auditoria axe/WCAG. | `scrollHeight <= clientHeight`, 4 formas geométricas distintas renderizadas e 0 violações críticas de contraste. |

## URL Complementar

- Documentação técnica: [02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md) (Seção 7 — Experiência do Usuário e Modos de Jogo)
- Protótipo / mockup: A ser anexado após validação do wireframe da Arena 16:9.
- Discussões relacionadas: [2026-11-25_lousa-viva-setup-e-contratos.md](./2026-11-25_lousa-viva-setup-e-contratos.md), [2026-11-25_lousa-viva-quiz-extractor.md](./2026-11-25_lousa-viva-quiz-extractor.md)
- Referências de design: Padrões de legibilidade em projetor (WCAG AA, formas geométricas + cor para daltonismo).
- Requisitos originais: [02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md)
- Issue / PR relacionado: A criar na sprint 1.
