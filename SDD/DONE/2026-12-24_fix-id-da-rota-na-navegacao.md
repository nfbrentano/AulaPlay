# [FIX] Lobby e sala do aluno mostram erro ao navegar sem recarregar

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-24
> **Nota de conclusão:** Os dois caminhos foram validados no navegador, na versão de desenvolvimento e na versão gerada, com emuladores locais. O link com PIN malformado foi incluído depois, a pedido, e validado por teste de integração.

## Detalhes da Atividade

- **O que precisa ser feito:** Fazer o lobby, a lousa, os resultados e a sala do aluno abrirem a sessão certa quando se chega a eles por navegação interna, sem recarregar a página.
- **Problema e evidência:** (1) Na lousa, "Controles" > "Voltar ao lobby" > confirmar mostra "Sessão não encontrada"; ao recarregar, a sessão abre. (2) Em `/j`, digitar o PIN de uma sala válida mostra "código inválido", embora a sala carregue. Visto na versão de desenvolvimento e na versão final gerada. O id é lido de `window.location` no primeiro render, quando o endereço ainda é o da página anterior, e o erro mostrado não é limpo quando o id certo chega. A mesma leitura faz o HTML inicial de `/j/PIN` ser diferente do primeiro render no navegador (erro de hidratação).
- **Impacto de não fazer:** O professor acredita que perdeu a aula no meio da turma, e o aluno acredita que digitou o PIN errado.
- **Para quem é destinado:** Professor que conduz a aula na lousa e aluno que entra pelo celular.
- **História de usuário:** Como professor ou aluno, quero chegar à aula pelos botões do sistema, para não precisar recarregar a página.
- **Como saberemos que deu certo:** Os dois caminhos funcionam com 0 recarregamentos, 0 mensagens de erro falsas e 0 erros de hidratação em `/j/PIN`.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Ao navegar entre telas, o id usado é sempre o do endereço de destino | P0 | CA01, CA02, CA03 |
| RF02 | Enquanto o id não é conhecido, a tela mostra carregamento e não busca dados nem mostra erro | P0 | CA04 |
| RF03 | Ao trocar de id, o estado do id anterior (erro, dados, respostas) é descartado | P0 | CA05 |
| RF04 | Um id ou PIN sem aula ou sala continua mostrando a mensagem de erro | P0 | CA06 |
| RF05 | Um link com PIN malformado (ex.: `/j/12ab`) mostra "código inválido" em vez de ficar em "Conectando" | P1 | CA07 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | O primeiro render no navegador é igual ao HTML gerado nas rotas `/lobby`, `/play`, `/results` e `/j` | P0 | CA04 |
| RNF02 | Mudança pequena em `LobbyClient.tsx` e `StudentControllerClient.tsx`, que outra branch também altera | P1 | N/A: conferido na revisão do diff |

### Dependências técnicas

- `usePathname` do Next 15, que já devolve o endereço de destino no primeiro render da nova tela.
- `happy-dom` como dependência de desenvolvimento, para testar efeitos e hidratação (os testes atuais só geram HTML no servidor).

### Recursos necessários

- Emuladores locais do Firebase (Auth e Firestore). Nenhum acesso a dados reais.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que há um jogo iniciado na lousa, quando o professor confirma "Voltar ao lobby", então o lobby da mesma aula abre sem recarregar a página.
- [x] **CA02:** Dado que existe uma sala aberta, quando o aluno digita o PIN em `/j` e entra, então a tela da sala abre sem a mensagem de código inválido.
- [x] **CA03:** Dado que o endereço do navegador ainda é o da tela anterior, quando a nova tela faz o primeiro render, então ela usa o id do destino.
- [x] **CA04:** Dado que a página fixa foi gerada com `session` ou `000000`, quando ela abre em um endereço com id real, então não há erro de hidratação, mensagem de erro nem busca com id vazio, e a tela carrega o id real.
- [x] **CA05:** Dado que uma tela mostrou erro para um id, quando o id muda para um válido, então o erro some e o conteúdo aparece.
- [x] **CA06:** Dado que não existe sala para o PIN ou aula para o id do endereço, quando a tela abre, então a mensagem de não encontrada aparece.
- [x] **CA07:** Dado que o PIN do endereço não tem 6 dígitos, quando a tela da sala abre, então a mensagem de código inválido aparece e nenhuma sala é buscada.

## O que a atividade não inclui

- Troca das rotas dinâmicas por parâmetros de consulta: motivo: complexo demais agora e mudaria links já compartilhados.
- Mudança de textos ou aparência das telas de erro: motivo: outra iniciativa (SDDs de UI de 2026-12-24).

### Considerado para o futuro (P2)

- Testes de ponta a ponta automatizados sobre a versão gerada.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | N/A: sem dúvidas em aberto | | Não | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Voltar da lousa ao lobby | manual | CA01 | Iniciar o jogo, "Controles" > "Voltar ao lobby" > confirmar | Lobby da aula, sem recarregar |
| CT02 | Entrar pelo PIN | manual | CA02 | Abrir `/j`, digitar o PIN de uma sala aberta e entrar | Tela da sala, sem erro |
| CT03 | Endereço atrasado na navegação | integração | CA01, CA02, CA03 | Montar cada tela com `window.location` na página anterior | Id do destino usado; sem erro |
| CT04 | Hidratação da página fixa | integração | CA04 | Gerar o HTML com `session`/`000000` e hidratar no endereço real | 0 erros de hidratação; carregamento e depois conteúdo |
| CT05 | Troca de id após erro | integração | CA05 | Mostrar erro para um id e trocar para um válido | Erro some; conteúdo aparece |
| CT06 | PIN sem sala ou id sem aula | integração | CA06 | Abrir `/j/111111` e `/lobby/sess_inexistente` | Mensagem de não encontrada |
| CT07 | PIN malformado | integração | CA07 | Abrir `/j/12ab` | Mensagem de código inválido; nenhuma busca |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/lib/route-params.ts`, `firebase.json` (regras de endereço)
- Protótipo / mockup: N/A: sem mudança visual
- Discussões relacionadas: N/A
- Referências de design: N/A: sem mudança visual
- Requisitos originais: defeito visto na validação de `SDD/2026-12-24_ui-componentes-formulario-e-dialogo.md`
- Issue / PR relacionado:
