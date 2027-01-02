# [CHORE] Publicar as melhorias mantendo a IA no navegador

> **Status:** Em andamento
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2027-01-01 · **Atualizada em:** 2027-01-01

## Detalhes da Atividade

- **O que precisa ser feito:** Publicar as melhorias prontas sem depender de Cloud Functions, com a IA funcionando como já funciona em produção.
- **Problema e evidência:** Em 2027-01-01 o projeto `aulaplay-web` está sem faturamento (`billingEnabled: false`), e Cloud Functions exigem o plano Blaze. A versão local pedia a IA sempre ao servidor, bloqueava a leitura das chaves pelo professor e incluía Functions no deploy.
- **Impacto de não fazer:** O deploy falha, ou todos os professores ficam sem IA.
- **Para quem é destinado:** Professores que usam o AulaPlay publicado.
- **História de usuário:** Como professor, quero receber as melhorias sem perder a geração com IA, para continuar preparando aulas.
- **Como saberemos que deu certo:** deploy concluído sem Functions e 0 chamadas a `aiGenerateProxy` no app publicado.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | A IA no servidor só é usada com `NEXT_PUBLIC_ENABLE_SERVER_AI_PROXY=true` ou `NEXT_PUBLIC_AI_PROXY_URL` definida | P0 | CA01, CA02 |
| RF02 | As regras de `/aiKeys` e `/aiUsage` continuam como em produção | P0 | CA03 |
| RF03 | O Admin não mostra "chave reserva" nem "bloqueio ao atingir o limite" enquanto a IA no servidor estiver desligada | P1 | CA04 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | O deploy não inclui Functions | P0 | CA05 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/admin-firestore.ts`, `apps/lousa-viva/src/lib/ai-proxy-client.ts`, `firestore.rules`, `.github/workflows/firebase-deploy.yml`

### Recursos necessários

- N/A: usa o deploy que já existe no GitHub Actions.

## Critérios de Aceitação / Entregas

- [ ] **CA01:** Dado que a IA no servidor está desligada, quando o app procura a chave do professor, então lê a chave permitida direto do banco e não chama o servidor.
- [ ] **CA02:** Dado que a IA no servidor está ligada, quando o app procura a chave, então consulta o servidor e nunca recebe a chave real.
- [ ] **CA03:** Dado um professor ativo, quando lê a chave da própria escola e registra o próprio uso, então as regras permitem; chave de outra escola continua negada.
- [ ] **CA04:** Dado que a IA no servidor está desligada, quando o administrador abre chaves e escolas, então não vê controles sem efeito.
- [ ] **CA05:** Dado o merge na `main`, quando o deploy roda, então publica regras, índices e site, sem Functions.

## O que a atividade não inclui

- Ativar o plano Blaze e publicar as Functions: motivo: envolve cobrança e é decisão do dono do projeto.

### Considerado para o futuro (P2)

- Com o Blaze ativo: publicar as Functions, conferir `aiGenerateProxy`, ligar a variável e, só depois, bloquear a leitura das chaves nas regras.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Publicar agora sem a IA no servidor? | PO | Sim | Sim | 2027-01-01 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Chave com o servidor desligado e ligado | unit | CA01, CA02, CA04 | Procurar a chave nas duas configurações | Desligado lê o banco; ligado consulta o servidor |
| CT02 | Regras de chaves e uso | integração | CA03 | Rodar os testes de regras no emulador | Própria escola permitida; outra escola negada |
| CT03 | Deploy | manual | CA05 | Acompanhar o deploy da `main` e abrir o site | Deploy concluído e site no ar |

## URL Complementar

- Documentação técnica: `docs/deploy-producao.md`
- Protótipo / mockup: N/A, não há interface nova
- Discussões relacionadas: N/A
- Referências de design: N/A
- Requisitos originais: [IA no servidor](DONE/2026-12-29_feat-proxy-ia-servidor-cotas-e-exclusao-conta.md)
- Issue / PR relacionado: a preencher
