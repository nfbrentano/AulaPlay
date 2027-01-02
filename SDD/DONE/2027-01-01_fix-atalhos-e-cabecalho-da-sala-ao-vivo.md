# [FIX] Atalhos e cabeçalho da sala ao vivo

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2027-01-01 · **Atualizada em:** 2027-01-01

## Detalhes da Atividade

- **O que precisa ser feito:** Fazer os atalhos da sala por QR Code respeitarem a preferência do professor e as janelas abertas, e evitar a sobreposição no cabeçalho.
- **Problema e evidência:** Conferido em 2027-01-01 no código local, ainda não publicado: (1) com "Atalhos de uma tecla" em "Desligados", a tecla `L` leu a pergunta em voz alta, e `F` segue o mesmo caminho; (2) com a imagem da pergunta ampliada, `→` revelou a resposta em todos os aparelhos; (3) em 1024px, o selo "Pergunta 1/4" fica sob o botão "Preferências". O tratamento de teclas em `QrLiveArenaClient.tsx` não consulta `areSingleKeyShortcutsEnabled` e só verifica quatro das janelas da tela. A Arena já faz isso em `arena-view-model.ts`.
- **Impacto de não fazer:** O professor revela a resposta sem querer durante a aula, e quem usa comando de voz ou tem tremor não consegue desligar os atalhos (WCAG 2.1.4).
- **Para quem é destinado:** Professores que conduzem salas por QR Code.
- **História de usuário:** Como professor, quero que os atalhos ajam só quando espero, para não revelar a resposta antes da hora.
- **Como saberemos que deu certo:** 0 ações na partida com uma janela aberta ou com os atalhos desligados.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Com atalhos de uma tecla desligados, `F` e `L` não agem; Espaço e `→` continuam, como na Arena | P0 | CA01, CA02 |
| RF02 | Com qualquer janela aberta, nenhum atalho age na partida | P0 | CA03 |
| RF03 | O cabeçalho não se sobrepõe a partir de 1024px | P1 | CA04 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Os alvos de toque do cabeçalho continuam com 44px ou mais | P1 | CA04 |

### Dependências técnicas

- `apps/lousa-viva/src/components/QrLiveArenaClient.tsx`, `apps/lousa-viva/src/lib/display-preferences.ts`

### Recursos necessários

- Uma sala ao vivo com um aluno e uma pergunta com imagem.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado os atalhos de uma tecla desligados, quando aperto `L` ou `F`, então nada acontece.
- [x] **CA02:** Dado os atalhos ligados e nenhuma janela aberta, quando aperto Espaço, `→`, `F` ou `L`, então cada um faz a sua ação uma vez.
- [x] **CA03:** Dado a imagem ampliada, Preferências, o QR Code ou uma confirmação aberta, quando aperto qualquer atalho, então a partida não muda.
- [x] **CA04:** Dado larguras de 1024px, 1366px e 1920px, quando a pergunta está ativa ou pausada, então nenhum item do cabeçalho encobre outro.

## O que a atividade não inclui

- Novos atalhos: motivo: outra iniciativa.

### Considerado para o futuro (P2)

- Usar o mesmo tratamento de teclas na Arena e na sala ao vivo.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | N/A: nenhuma dúvida aberta | dev | Não | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Preferência desligada | unit | CA01, CA02 | Simular as 4 teclas com a preferência ligada e desligada | Só Espaço e `→` agem quando desligada |
| CT02 | Janelas abertas | unit | CA03 | Abrir cada janela e enviar as 4 teclas | Fase e tempo inalterados |
| CT03 | Sala com aluno | manual | CA01 a CA04 | Repetir o CT54 do roteiro em 1024px, 1366px e 1920px | Sem revelação acidental nem sobreposição |

## URL Complementar

- Documentação técnica: N/A
- Protótipo / mockup: N/A, não há interface nova
- Discussões relacionadas: CT54 do roteiro de validação
- Referências de design: N/A
- Requisitos originais: [detalhes do baralho e melhorias da partida](2026-12-29_feat-edicao-metadados-baralho-e-quick-wins-partida-imagens.md), [validação manual](../2026-12-25_chore-validacao-manual-das-features.md)
- Issue / PR relacionado: a preencher
