# [FEAT] Pódio Animado, Termômetro Pedagógico da Turma e Retorno Opcional para E-Stacy

> **Status:** Concluído
> **Autor:** Equipe Stacy Add-ons · **Revisor:** Equipe Stacy Add-ons · **Criada em:** 2026-11-25 · **Atualizada em:** 2026-11-26

## Detalhes da Atividade

- **O que precisa ser feito:** Construir a tela de encerramento `/results/[sessionId]` com **Pódio Animado** das equipes/participantes, **Termômetro Pedagógico da Turma** (taxa média de acerto, destaque automático das 2 questões com maior índice de erro e código BNCC associado para revisão imediata), modo **"Revisar só as questões erradas"**, exportação do resumo da partida em **PDF e CSV**, e disparo opcional assíncrono de resumo agregado (sem PII) via webhook/callback de volta para a E-Stacy.
- **Problema e evidência:** Um jogo de sala que termina apenas com confete e um ranking gera diversão, mas pouco valor pedagógico para o professor e para gestores escolares B2B/B2G. O professor precisa saber nos últimos 2 minutos da aula **o que a turma não entendeu** para reforçar antes do sinal tocar — e ter registro rápido da atividade realizada.
- **Impacto de não fazer:** O Lousa Viva ficaria percebido apenas como "mais um quiz genérico", perdendo a ponte pedagógica com a BNCC e o fechamento do ciclo da aula dentro da proposta de valor da E-Stacy.
- **Para quem é destinado:** Professores conduzindo o fechamento da aula, alunos celebrando o resultado na lousa e (na Fase 2) a plataforma E-Stacy recebendo telemetria pedagógica agregada.
- **História de usuário:** Como professor, quero ver ao final do jogo um pódio celebrando a turma junto com um termômetro indicando quais questões e habilidades BNCC tiveram mais erros, para fazer uma revisão rápida na hora e guardar o resumo da atividade.
- **Como saberemos que deu certo:** `>= 80%` das partidas encerradas visualizam o Termômetro Pedagógico; exportação PDF/CSV concluída em `1 clique` e `< 2s` no cliente; payload do webhook de retorno validado com `0` campos de PII de alunos.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Renderizar tela `/results/[sessionId]` com **Pódio Animado** (1º, 2º e 3º lugar para Equipes ou Top 3 no Modo QR Code), conquistas positivas (ex.: *"Maior Sequência"*, *"Meta da Turma Batida"* no modo Cooperativo) e celebração inclusiva para todos os participantes. | P0 | CA01 |
| RF02 | Calcular e exibir o **Termômetro Pedagógico da Turma**: taxa geral de acerto (`%`), tabela/barras de acerto por questão e card destacado **"Pontos de Atenção"** listando automaticamente as até `2` questões com menor taxa de acerto (abaixo de `70%`) acompanhadas do gabarito, explicação e código BNCC associado. | P0 | CA02, CA03 |
| RF03 | Oferecer botão **"Revisar Questões com Mais Erro"** que abre uma mini-rodada rápida (ou visualizador de revisão em tela cheia) apenas com as questões abaixo de `70%` de acerto, além do botão **"Jogar Novamente"** reutilizando o `GameDeck`. | P1 | CA04 |
| RF04 | Implementar exportação em 1 clique do resumo pedagógico em **CSV** (UTF-8 com BOM para abrir corretamente no Excel em português) e **PDF** (layout limpo de 1 página via `@media print` / gerador client-side) contendo título da aula, data, modo, taxa geral e desempenho por questão/BNCC (**sem nomes de alunos**). | P1 | CA05 |
| RF05 | Implementar envio do resumo agregado via `POST /api/sessions/:sessionId/finish` (autenticado pelo cookie `hostSecret`) que salva o relatório efêmero (TTL 24h) e, quando houver `callbackWebhook` autorizado na sessão, dispara o resumo sem PII para a E-Stacy de forma assíncrona (timeout `4s`, sem travar a UI). | P1 | CA06, CA07 |
| RF06 | Exibir botão **"Voltar para a Aula na E-Stacy"** quando `returnUrl` estiver presente (validando protocolo `https:` e origem permitida) e botão **"Abrir Nova Aula"** apontando para `/`. | P0 | CA08 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | A tela `/results/[sessionId]` deve funcionar integralmente em modo offline para o Modo Equipes (lendo o resumo salvo em `sessionStorage`), enfileirando ou ignorando silenciosamente o envio ao BFF se não houver internet. | P0 | CA01, CA02 |
| RNF02 | Exportação CSV e PDF deve executar em `< 2s` no navegador sem depender de serviço externo pago de renderização de PDF. | P1 | CA05 |
| RNF03 | Conformidade LGPD estrita: o relatório exportado e o payload enviado no `callbackWebhook` **nunca** podem conter apelidos, IPs ou identificadores individuais de alunos — somente estatísticas agregadas por questão/equipe/BNCC. | P0 | CA05, CA06 |
| RNF04 | O disparo de `callbackWebhook` deve validar que o host destino pertence à allowlist `ALLOWED_WEBHOOK_HOSTS` (prevenção contra SSRF) e nunca falhar a tela do professor se o destino estiver fora do ar. | P0 | CA07 |

### Dependências técnicas

- `SDD/2026-11-25_lousa-viva-setup-e-contratos.md` (`GameSessionSummary`, `SessionStore`).
- `SDD/2026-11-25_lousa-viva-lobby-e-arena-equipes.md` (transição `FINISHED` → `/results/[sessionId]` com resumo salvo).
- `SDD/2026-11-25_lousa-viva-modo-qrcode-realtime.md` (consolidação de respostas do Modo QR Code no encerramento).

### Recursos necessários

- Especificação do formato de resumo agregado (`GameSessionSummarySchema`) já definido em `packages/contracts`.
- Configuração da variável `ALLOWED_WEBHOOK_HOSTS` (ex.: `api.e-stacy.com.br`, `beta.e-stacy.com.br`).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado uma partida finalizada no Modo Equipes ou Modo QR Code, quando `/results/{sessionId}` carrega (online ou offline no Modo Equipes), então exibe o Pódio Animado com as posições ordenadas corretamente (incluindo tratamento de empate) e selo de conquista positiva.
- [x] **CA02:** Dado uma partida de 5 questões onde a Q2 teve `30%` de acerto, a Q4 teve `55%` e as demais `>= 80%`, quando o Termômetro Pedagógico renderiza, então a taxa geral é calculada corretamente e o bloco **"Pontos de Atenção"** destaca exatamente Q2 e Q4 em ordem crescente de acerto exibindo seus códigos BNCC e explicações.
- [x] **CA03:** Dado uma partida excepcional em que todas as questões tiveram `>= 70%` de acerto (caso-limite positivo), quando o Termômetro renderiza, então o bloco "Pontos de Atenção" exibe mensagem celebratória (*"Excelente domínio da turma em todas as questões!"*) em vez de listar falsos problemas.
- [x] **CA04:** Dado que existem questões abaixo de `70%` de acerto, quando o professor clica em **"Revisar Questões com Mais Erro"**, então abre uma revisão focada contendo somente essas questões (enunciado, gabarito e explicação), sem alterar o placar original já finalizado.
- [x] **CA05:** Dado que o professor clica em **"Baixar CSV"** ou **"Imprimir / Salvar PDF"**, quando a exportação executa, então o arquivo CSV é baixado com codificação UTF-8 BOM exibindo acentos corretamente e colunas por questão/BNCC/acerto (sem nomes individuais de alunos), e a versão PDF abre formatada em página única limpa sem botões de navegação.
- [x] **CA06:** Dado uma sessão criada com `callbackWebhook` apontando para host presente em `ALLOWED_WEBHOOK_HOSTS`, quando `POST /api/sessions/{sessionId}/finish` é chamado com cookie `hostSecret` válido, então o BFF envia `POST` assíncrono contendo apenas métricas agregadas (sem apelidos/PII) e header `Authorization: Bearer {webhook.token}`.
- [x] **CA07:** Dado que o `callbackWebhook` aponta para um host fora de `ALLOWED_WEBHOOK_HOSTS` ou retorna erro `500`/timeout (`> 4s`), quando `POST /api/sessions/{sessionId}/finish` é processado, então o host não autorizado é bloqueado (nenhuma chamada externa feita), falhas de rede no webhook são apenas logadas de forma estruturada e a resposta ao professor continua sendo HTTP `200` sem quebrar a tela de resultados.
- [x] **CA08:** Dado que a sessão possui `returnUrl` válida (ex.: `https://beta.e-stacy.com.br/aula/8742`), quando o professor visualiza a barra de ações finais, então aparece o botão **"Voltar para a Aula na E-Stacy"**; se `returnUrl` usar protocolo inválido (ex.: `javascript:alert(1)`), o link **não** é renderizado.

## O que a atividade não inclui

- Dashboard histórico multi-turmas ou BI de Secretaria de Educação: motivo: outra iniciativa (conecta-se futuramente ao Add-on 3 — Stacy Scan / Radar SAEB/BNCC).
- Envio automático do relatório por WhatsApp ou e-mail para pais/gestores: motivo: outra iniciativa (coberta pelo Add-on 4 — FamíliaZap).
- Edição posterior dos resultados ou pontuação manual pós-encerramento: motivo: baixo impacto para o MVP.

### Considerado para o futuro (P2)

- Integração direta dos dados do Termômetro Pedagógico com o Radar BNCC da gestão escolar (Add-on 3).
- Geração de sugestão automática de plano de reforço (3 slides extras) para as habilidades BNCC com menor acerto na partida.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | A E-Stacy deseja receber o webhook de conclusão já na Fase 2 ou apenas como contrato pronto opcional? | PO / dev (E-Stacy) | Não (contrato opcional: só dispara se `callbackWebhook` vier preenchido na ingestão) | Opcional por sessão |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Renderização do Pódio com empate e modo offline | e2e | CA01 | Finalizar partida com duas equipes empatadas em 1º lugar (com navegador offline no Modo Equipes). | Pódio renderiza corretamente exibindo empate em 1º lugar sem erros de rede. |
| CT02 | Cálculo do Termômetro Pedagógico e Pontos de Atenção | unit / e2e | CA02 | Passar resumo com acertos `[100%, 30%, 85%, 55%, 90%]` e códigos BNCC para o seletor de análise e tela `/results`. | Taxa geral `72%`; "Pontos de Atenção" ordena Q2 (`30%`) e Q4 (`55%`) com BNCC e explicação. |
| CT03 | Caso-limite: turma com 100% / >= 70% de acerto | unit / e2e | CA03 | Passar resumo onde todas as questões tiveram `>= 75%` de acerto. | Exibe estado positivo celebratório sem marcar questões como erro crítico. |
| CT04 | Revisão focada das questões com menor acerto | e2e | CA04 | Na tela de resultados do CT02, clicar em "Revisar Questões com Mais Erro". | Abre fluxo contendo exatamente Q2 e Q4; voltar à tela mantém placar inalterado. |
| CT05 | Exportação CSV (UTF-8 BOM) e visualização PDF sem PII | unit / e2e | CA05 | Clicar em "Baixar CSV" e inspecionar bytes iniciais (`\uFEFF`) e conteúdo; validar CSS `@media print`. | CSV contém BOM, acentos preservados, métricas agregadas e 0 apelidos de alunos; print view oculta botões. |
| CT06 | Disparo de `callbackWebhook` autorizado sem PII | integração | CA06 | Chamar `POST /api/sessions/{id}/finish` com mock webhook na allowlist e inspecionar request recebido pelo mock. | Mock recebe POST com `Bearer token` e JSON estritamente agregado (zero PII). |
| CT07 | Bloqueio anti-SSRF e resiliência a falha no webhook | integração | CA07 | Testar `finish` com (a) webhook fora da allowlist e (b) webhook autorizado retornando `500` após `5s`. | Em (a) 0 chamadas de saída; em (b) timeout em `4s`; em ambos o endpoint responde HTTP `200` ao professor. |
| CT08 | Validação segura de `returnUrl` | unit / e2e | CA08 | Renderizar resultados com `returnUrl` válida (`https://beta.e-stacy.com.br/...`) e inválida (`javascript:alert(1)`). | Botão "Voltar para a Aula" aparece somente para URL segura; URL `javascript:` é descartada. |

## URL Complementar

- Documentação técnica: [02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md) (Seção 7.2 — Tela 5 Pódio & Termômetro Pedagógico e Seção 8)
- Protótipo / mockup: N/A (a anexar na etapa de design visual).
- Discussões relacionadas: [2026-11-25_lousa-viva-lobby-e-arena-equipes.md](./2026-11-25_lousa-viva-lobby-e-arena-equipes.md), [2026-11-25_lousa-viva-modo-qrcode-realtime.md](./2026-11-25_lousa-viva-modo-qrcode-realtime.md)
- Referências de design: Layout de relatório imprimível em 1 página A4 (`@media print`).
- Requisitos originais: [02-lousa-viva-spec.md](../docs/specs/02-lousa-viva-spec.md)
- Issue / PR relacionado: A criar na sprint 3.
