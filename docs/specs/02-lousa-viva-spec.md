# Spec 02 — Lousa Viva (Quiz-to-Game Independente)

- **Status:** Draft v1.0
- **Módulo:** Add-on 2 — Lousa Viva (Quiz-to-Game nos Slides)
- **Modelo de Implantação:** Aplicação Web Independente (página/domínio apartado) com integração plug-and-play para a plataforma E-Stacy (`beta.e-stacy.com.br`)
- **Estratégia de Integração:** Híbrida (funciona 100% independente no MVP + conector leve para o botão **"Apps"** do player de slides)
- **Prazo Alvo (MVP):** 2 a 3 semanas

---

## 1. Visão Geral e Problema

A E-Stacy já resolve muito bem a criação de aulas com IA e oferece um acervo de **+8.700 aulas prontas** e **+59 mil imagens**, incluindo perguntas de revisão/fixação geradas automaticamente ao final das apresentações (tipicamente entre os **slides 17 e 22**).

Hoje, porém, esses slides de perguntas são exibidos de forma estática. Ao mesmo tempo, acoplar novos módulos diretamente no código principal da E-Stacy aumenta o risco de regressão, trava o ciclo de deploy e cria dependência entre times.

### Objetivo do Lousa Viva
Construir uma **página web totalmente apartada** (ex.: `https://lousa.stacy-addons.app`) que:
1. **Ingere os dados de qualquer aula da E-Stacy** por meio de adaptadores desacoplados (sem exigir acesso ao banco de dados ou deploy conjunto com a E-Stacy).
2. **Converte automaticamente os slides de perguntas** em um jogo interativo pronto para rodar em **menos de 15 segundos**, sem configuração manual pelo professor.
3. **Opera em dois modos complementares** pensados para a realidade das escolas brasileiras:
   - **Modo Lousa / Equipes (Zero-Celular — Padrão):** ideal para redes públicas e escolas com restrição de celulares em sala; tudo acontece na lousa digital/projetor.
   - **Modo QR Code Ao Vivo (BYOD):** alunos entram pelo celular/tablet escaneando um QR Code, sem login e sem instalar app.
4. **Permite integração futura em minutos** quando a E-Stacy plugar o botão **"Apps"** no player de slides (via `postMessage` sem backend ou via Deep Link + API REST read-only).

---

## 2. Princípios Arquiteturais

1. **Zero Acoplamento de Código e Banco:** repositório, build, domínio e infraestrutura 100% separados da E-Stacy.
2. **Contrato Canônico Único (`LessonSourceAdapter`):** a engine do jogo não sabe (nem se importa) se a aula veio da API da E-Stacy, de um `postMessage`, de um bookmarklet, de um arquivo importado ou do catálogo de demonstração.
3. **Zero-Config por Padrão (1 Clique para Jogar):** toda aula carregada já abre com perguntas extraídas, tempo padrão, equipes criadas e botão **"Iniciar Jogo"** pronto.
4. **Offline-First na Arena (Modo Equipes):** uma vez carregado o baralho de perguntas (`GameDeck`), toda a execução na lousa roda 100% no navegador — resistente a quedas de Wi-Fi escolar.
5. **Privacidade by Design (LGPD Escolar):** zero cadastro de alunos, zero coleta de PII (e-mail/CPF/nome completo) e sessões efêmeras com expiração automática.

---

## 3. Arquitetura Desacoplada e Estratégia Híbrida de Integração

```mermaid
flowchart LR
    subgraph Sources["Fontes de Dados da Aula (Estratégia Híbrida)"]
        S1["Fase 1: Demo / Catálogo Mock"]
        S2["Fase 1: Import Manual (JSON / Texto / PDF / PPTX)"]
        S3["Fase 1: Bookmarklet ou Extensão Chrome"]
        S4["Fase 2: Player E-Stacy via postMessage (0 backend)"]
        S5["Fase 2: Deep Link + API Read-Only E-Stacy"]
    end

    subgraph LousaApp["Lousa Viva (Aplicação Web Independente)"]
        AD["Camada de Adaptadores (LessonSourceAdapter)"]
        NORM["Normalizador + QuizExtractor (Determinístico + Fallback IA)"]
        CACHE["Cache de GameDeck (TTL / Hash)"]
        RT["Motor Realtime de Salas (WebSocket efêmero)"]
        UI_HOST["Arena / Lobby do Professor (Lousa 16:9)"]
        UI_STUDENT["Controlador do Aluno (Mobile QR Code)"]
    end

    S1 --> AD
    S2 --> AD
    S3 --> AD
    S4 --> AD
    S5 --> AD

    AD --> NORM
    NORM --> CACHE
    CACHE --> UI_HOST
    UI_HOST <--> RT
    UI_STUDENT <--> RT
```

### Matriz de Evolução da Integração (Progressiva)

| Nível | Modo de Integração | Alteração na E-Stacy | Como os dados chegam ao Lousa Viva | Uso Ideal |
| :--- | :--- | :--- | :--- | :--- |
| **Nível 0A** | **Catálogo Demo / Importação** | **Nenhuma (0 linhas)** | Usuário escolhe uma aula demo, cola conteúdo/JSON ou sobe PDF/PPTX da aula na página apartada. | Desenvolvimento imediato, vendas/pitch B2B e B2G. |
| **Nível 0B** | **Extensão Chrome MV3 / Bookmarklet de Piloto** | **Nenhuma (0 linhas)** | A **Extensão MV3 (`packages/stacy-extension`)** roda em *Isolated World* (imune à `Content-Security-Policy` de `beta.e-stacy.com.br`), injeta o botão **"Criar Jogo na Lousa Viva"** direto na aula e abre `/launch?mode=fragment#payload=<base64url>` (imune a `COOP` / `window.opener === null`); o Bookmarklet usa o mesmo transporte `#payload=` como alternativa leve. | Pilotos reais com professores antes de qualquer sprint do time da E-Stacy. |
| **Nível 1** | **Botão "Apps" via Fragmento ou `postMessage` (Push)** | **~15 linhas no Frontend (0 no Backend)** | O player da E-Stacy abre nova aba (`window.open`) enviando os slides via fragmento `#payload=` (até 256 KB, imune a `COOP`) ou handshake `postMessage`; o BFF aceita tanto `CanonicalLessonPayload` quanto o formato nativo da E-Stacy (`id` numérico, `index` 0-based e HTML Froala). | Integração oficial mais rápida possível (menos de 2 horas de dev). |
| **Nível 2** | **Botão "Apps" via Deep Link + API (Pull)** | **1 botão + 1 endpoint REST read-only** | Botão abre `https://lousa.stacy-addons.app/launch?lessonId=X&token=JWT`. O BFF do Lousa Viva busca a aula em `GET /api/v1/external/lessons/{lessonId}` usando o JWT efêmero. | Integração definitiva em produção, compartilhável, com suporte a retorno de métricas via webhook. |

---

## 4. Fluxos de Integração (Sequência Técnica)

### 4.1. Fluxo Nível 1 — Push via `postMessage` (Sem alterar Backend da E-Stacy)

```mermaid
sequenceDiagram
    participant Player as "Player E-Stacy (beta.e-stacy.com.br)"
    participant Lousa as "Lousa Viva (Página Apartada)"
    participant Ext as "QuizExtractor"

    Player->>Lousa: window.open("https://lousa.stacy-addons.app/launch?mode=postmessage&nonce=abc123")
    Lousa->>Player: postMessage({ type: "LOUSA_READY", nonce: "abc123" }, "https://beta.e-stacy.com.br")
    Player->>Player: Valida origin e nonce
    Player->>Lousa: postMessage({ type: "STACY_LESSON_PAYLOAD", nonce: "abc123", payload: CanonicalLessonPayload }, "https://lousa.stacy-addons.app")
    Lousa->>Player: postMessage({ type: "LOUSA_ACK", nonce: "abc123" })
    Lousa->>Ext: Extrai perguntas (slides 17-22) e monta GameDeck
    Ext-->>Lousa: GameDeck pronto (< 1s)
    Note over Lousa: Abre direto no Lobby do Professor (1 clique para iniciar)
```

### 4.2. Fluxo Nível 2 — Pull via Deep Link + API REST Read-Only

```mermaid
sequenceDiagram
    participant Player as "Player E-Stacy"
    participant LousaUI as "Lousa Viva (Frontend)"
    participant LousaBFF as "Lousa Viva (BFF)"
    participant StacyAPI as "API E-Stacy (Read-Only)"

    Player->>LousaUI: Abre nova aba /launch?lessonId=lsn_8742&token=eyJ...
    LousaUI->>LousaBFF: POST /api/ingest/stacy { lessonId, token }
    LousaBFF->>StacyAPI: GET /api/v1/external/lessons/lsn_8742 (Authorization: Bearer token)
    StacyAPI-->>LousaBFF: 200 OK (CanonicalLessonPayload)
    LousaBFF->>LousaBFF: QuizExtractor (Determinístico + Fallback IA + Cache)
    LousaBFF-->>LousaUI: { sessionId, gameDeck }
    Note over LousaUI: Renderiza Lobby pronto para iniciar o jogo
```

---

## 5. Contratos de Dados (API & Schemas)

### 5.1. Payload de Entrada Canônico (`CanonicalLessonPayload`)

Todos os adaptadores (API E-Stacy, `postMessage`, Bookmarklet, Importador e Mock) convertem seus dados para este contrato mínimo:

```typescript
export interface CanonicalLessonPayload {
  schemaVersion: "1.0";
  source: "stacy_api" | "stacy_postmessage" | "bookmarklet" | "manual_import" | "demo";
  lesson: {
    id: string;
    title: string;
    subject?: string;         // Ex: "Ciências", "História", "Matemática"
    grade?: string;           // Ex: "6º Ano EF", "1ª Série EM"
    bnccCodes?: string[];     // Ex: ["EF06CI05"]
    language?: "pt-BR";
    authorName?: string;      // Opcional, apenas exibição local
  };
  slides: Array<{
    index: number;            // 1-based (ex: 1..22)
    id?: string;
    kind?: "cover" | "content" | "quiz" | "answer_key" | "activity" | "unknown";
    title?: string;
    bodyText?: string;        // Texto plano ou markdown extraído do slide
    bulletPoints?: string[];
    imageUrl?: string;        // Imagem do acervo E-Stacy associada ao slide
    imageAlt?: string;
    structuredQuiz?: {        // Opcional: preenchido se a E-Stacy já tiver JSON estruturado
      question: string;
      options: string[];
      correctIndex?: number;
      explanation?: string;
    };
  }>;
  returnUrl?: string;         // URL opcional para botão "Voltar à Aula"
  callbackWebhook?: {         // Opcional (Fase 2): envio de resumo agregado sem PII
    url: string;
    token: string;
  };
}
```

### 5.2. Contrato Interno do Jogo (`GameDeck`)

Resultado produzido pelo `QuizExtractor` e consumido pela Arena e pelo Controlador do Aluno:

```typescript
export interface GameDeck {
  deckId: string;
  lessonId: string;
  contentHash: string;        // SHA-256 dos slides para cache determinístico
  title: string;
  metadata: {
    subject?: string;
    grade?: string;
    bnccCodes: string[];
    extractionMode: "deterministic" | "ai_assisted" | "ai_generated";
  };
  questions: GameQuestion[];
  createdAt: string;
}

export interface GameQuestion {
  id: string;
  sourceSlideIndex?: number;  // Referência ao slide original (ex: Slide 18)
  type: "multiple_choice" | "true_false";
  prompt: string;             // Enunciado curto otimizado para projeção em lousa
  imageUrl?: string;          // Proxy seguro da imagem da aula, se relevante
  options: Array<{
    id: "A" | "B" | "C" | "D";
    text: string;
  }>;
  correctOptionId: "A" | "B" | "C" | "D";
  explanation?: string;       // Explicação curta exibida após revelar o gabarito
  bnccCode?: string;
  timeLimitSeconds: number;   // Default: 30s (ajustável: 15 | 20 | 30 | 45 | 60)
  points: number;             // Default: 1000
  confidence: "high" | "needs_review"; // Sinaliza ao professor se precisa conferência rápida
}
```

### 5.3. Snippet Plug-and-Play para a E-Stacy (`stacy-lousa-connector.ts`)

Para demonstrar a simplicidade de integração no futuro botão **"Apps"** do player da E-Stacy, o conector oficial no frontend ocupa menos de 35 linhas e não tem dependências externas:

```typescript
export function launchLousaViva(lessonPayload: unknown, lousaOrigin = "https://lousa.stacy-addons.app") {
  const nonce = crypto.randomUUID();
  const openerOrigin = encodeURIComponent(window.location.origin);
  const popup = window.open(
    `${lousaOrigin}/launch?mode=postmessage&nonce=${encodeURIComponent(nonce)}&openerOrigin=${openerOrigin}`,
    "_blank"
  );

  if (!popup) throw new Error("Pop-up bloqueado pelo navegador.");

  const onMessage = (event: MessageEvent) => {
    if (event.origin !== lousaOrigin) return;
    if (event.data?.nonce !== nonce) return;

    if (event.data.type === "LOUSA_READY") {
      popup.postMessage(
        { type: "STACY_LESSON_PAYLOAD", nonce, payload: lessonPayload },
        lousaOrigin
      );
    }

    if (event.data.type === "LOUSA_ACK") {
      window.removeEventListener("message", onMessage);
    }
  };

  window.addEventListener("message", onMessage);
  setTimeout(() => window.removeEventListener("message", onMessage), 15_000);
}
```

---

## 6. Motor de Extração Inteligente (`QuizExtractor`)

Como as +8.700 aulas existentes na E-Stacy podem variar em estrutura (perguntas nos slides 17–22, gabarito no slide seguinte, questões abertas ou aulas sem bloco de quiz), o extrator opera em **3 camadas em cascata**:

1. **Camada 1 — Estruturado Direto (0ms, custo \$0):**
   - Se `slide.structuredQuiz` existir, mapeia diretamente para `GameQuestion` com `confidence: "high"`.
2. **Camada 2 — Parser Heurístico Determinístico (< 50ms, custo \$0):**
   - Prioriza slides marcados como `kind: "quiz"` ou situados no terço final da aula (ex.: slides 17–22).
   - Reconhece padrões em português: `Questão 1`, `Pergunta`, alternativas `A)`, `B)`, `C)`, `D)` ou `a.`, `b.`, `c.`, `d.`, blocos `Verdadeiro / Falso`, e pareia slides de **Gabarito / Resposta** subsequentes.
   - Associa automaticamente a `imageUrl` do slide à questão quando relevante.
3. **Camada 3 — Enriquecimento / Fallback via LLM (Assíncrono + Cache por `contentHash`) e Fallback Local de Piloto:**
   - Acionada somente quando:
     - O parser encontra perguntas sem gabarito explícito ou em formato discursivo aberto (converte para 4 alternativas mantendo 100% de fidelidade ao conteúdo da aula); ou
     - A aula não possui slides de quiz (gera 6 perguntas balanceadas a partir dos slides expositivos).
   - Utiliza modelo rápido com **Structured Output (JSON Schema)** (ex.: Gemini Flash), garantindo resposta tipada em 2–4 segundos, com truncamento seguro de enunciados (`<= 180` chars) e alternativas (`<= 90` chars) caso o modelo exceda o limite visual.
   - Em ambientes locais/piloto sem `GEMINI_API_KEY` configurada, degrada para um **gerador heurístico local determinístico** baseado nos títulos e tópicos dos slides (`confidence: "needs_review"`), evitando bloqueio `503` ao abrir aulas expositivas reais.
   - Questões geradas ou inferidas pela IA/fallback recebem selo discreto `IA` (`confidence: "needs_review"`) no Lobby para que o professor possa validar/editar em 1 clique se desejar.
   - O `GameDeck` resultante é cacheado pelo hash do conteúdo (`contentHash`), evitando reprocessamento caso a mesma aula do acervo (+8.700 aulas) seja jogada por outros professores.

---

## 7. Experiência do Usuário (UX) e Modos de Jogo

### 7.1. Jornada Completa

```mermaid
flowchart TD
    A["Entrada: Link E-Stacy OU Acesso Direto Apartado"] --> B{"Payload já recebido?"}
    B -- "Sim (Integrado / Bookmarklet)" --> D["Lobby do Professor (Deck Pronto)"]
    B -- "Não (Acesso Direto)" --> C["Tela Launcher: Demo / Importar Aula / Bookmarklet"]
    C --> D
    D --> E{"Modo de Jogo"}
    E -- "Padrão (Zero-Celular)" --> F["Arena na Lousa — Batalha de Equipes"]
    E -- "BYOD (Celular/Tablet)" --> G["Arena na Lousa + Sala QR Code / PIN"]
    F --> H["Pódio + Termômetro Pedagógico da Turma"]
    G --> H
    H --> I["Jogar Novamente / Exportar Resumo / Voltar à E-Stacy"]
```

### 7.2. Telas Principais

#### Tela 1 — Launcher Independente (`/`)
Exibida apenas quando o professor acessa a página apartada diretamente (sem vir de uma aula da E-Stacy):
- **Testar com Aulas Prontas (Demo):** 4 aulas exemplo (Fundamental I, Fundamental II, Ensino Médio) para experimentar em 1 clique.
- **Importar Aula:** colar texto dos slides, subir JSON canônico ou arquivo PDF/PPTX exportado da aula.
- **Conectar com E-Stacy (Piloto):** botão arrastável de Bookmarklet ("Abrir na Lousa Viva") + instruções em 2 passos.
- **Entrar como Aluno:** campo para digitar o PIN de 6 dígitos (`/j`).

#### Tela 2 — Lobby do Professor (`/lobby/:sessionId`)
Objetivo: ir do carregamento ao início do jogo em **< 10 segundos**.
- **Cabeçalho da Aula:** título, disciplina, série e badge BNCC (se disponível).
- **Seletor de Modo:**
  - **Equipes na Lousa (Sem Celular)** *(selecionado por padrão)*: define de 2 a 6 equipes (nomes/cores prontos e editáveis: Azul, Verde, Amarela, Vermelha).
  - **QR Code Ao Vivo (Alunos no Celular):** gera PIN de 6 dígitos + QR Code gigante na tela e contador de alunos entrando em tempo real, com toggle **"Apelidos Seguros Automáticos"** ligado por padrão.
- **Dinâmicas de Jogo (mesmo deck, sabores diferentes):**
  - **Clássico / Relâmpago:** pontos por acerto + bônus de velocidade e sequência (*streak*).
  - **Batalha de Equipes (Turnos ou Disputa):** cada equipe escolhe sua alternativa na lousa; inclui 1 curinga por equipe (*50/50* remove 2 alternativas erradas, ou *2x Pontos*).
  - **Desafio Coletivo (Cooperativo):** toda a turma joga junta para bater a meta de 80% de acertos (excelente para turmas inclusivas e Fundamental I).
- **Drawer "Revisar Perguntas" (Opcional):** lista compacta das perguntas extraídas permitindo desativar, ajustar tempo, editar texto/gabarito ou embaralhar sem sair do Lobby.

#### Tela 3 — Arena / Palco na Lousa (`/play/:sessionId`)
Projetada especificamente para **projetores e lousas interativas em salas iluminadas**:
- **Legibilidade Extrema:** layout 16:9 responsivo, fonte grande (mínimo equivalente a 28–36px em 1080p), alto contraste (tema claro de alto contraste por padrão para projetores, com toggle para tema escuro), formas geométricas distintas por alternativa (Triângulo, Losango, Círculo, Quadrado) garantindo acessibilidade para daltonismo.
- **Imagem do Slide Integrada:** exibe a imagem original da aula ao lado do enunciado quando disponível (com fallback limpo se a imagem falhar).
- **Controles Rápidos na Lousa (Modo Equipes):**
  - O professor pode operar por **toque na lousa**, **mouse** ou **atalhos de teclado** (`Espaço` pausa/revela, `1-4` seleciona alternativa, `→` próxima questão, `M` mudo, `F` tela cheia).
  - No modo Equipes simultâneas, o professor marca rapidamente a escolha de cada equipe (ex.: Azul=B, Verde=B, Amarela=C) e revela o gabarito de uma só vez com animação de pontos.
- **Momento Pedagógico (Pós-Questão):** ao revelar a resposta correta, mostra um card breve com **"Por que esta é a resposta?"** (`explanation`) e a distribuição de acertos da turma antes de avançar.

#### Tela 4 — Controlador do Aluno (`/j/:pin`)
Projetado para **smartphones simples e redes 3G/Wi-Fi escolares**:
- Bundle ultraleve (< 100KB), carregamento instantâneo, sem login.
- Tela 1: seleção de equipe (se modo Equipes via QR) ou escolha de apelido seguro gerado (ex.: *"Coruja Criativa"*, *"Lobo Curioso"*).
- Tela 2: 4 botões grandes com cor + letra + forma geométrica (opcionalmente espelhando o texto das alternativas na tela do aluno).
- Feedback imediato (acerto/erro, pontos ganhos, posição ou contribuição para a equipe) + reconexão automática transparente caso o sinal oscile.

#### Tela 5 — Pódio & Termômetro Pedagógico (`/results/:sessionId`)
- **Pódio Animado:** celebração das equipes/participantes com placar final e conquistas positivas (ex.: *"Maior Sequência"*, *"Melhor Virada"*).
- **Termômetro da Aula (Valor Pedagógico Real):**
  - Taxa média de acerto da turma.
  - Ranking de **"Pontos de Atenção"**: destaca automaticamente as 2 questões com maior índice de erro + a habilidade BNCC correspondente, permitindo ao professor fazer uma revisão relâmpago de 2 minutos antes de encerrar a aula.
- **Ações Finais:**
  - `Jogar Novamente` (ou `Revisar só as questões erradas`).
  - `Baixar Resumo (PDF/CSV)` para registro do professor.
  - `Voltar para a E-Stacy` (se aberto via integração).

---

## 8. Arquitetura Técnica e Stack Recomendada

| Camada | Tecnologia Recomendada | Justificativa |
| :--- | :--- | :--- |
| **Frontend + BFF** | **Next.js (App Router) + React + TypeScript** | Permite servir a página apartada, rotas de API (BFF/proxy seguro de imagens e API E-Stacy) e páginas leves dos alunos em um único deploy. |
| **Estilização & Animações** | **Tailwind CSS + Framer Motion** | Prototipagem rápida, alto contraste configurável e animações fluidas de placar/pódio na lousa. |
| **Realtime (Modo QR Code)** | **PartyKit (Cloudflare Durable Objects)** *ou* **Supabase Realtime** | Salas efêmeras com isolamento natural por `sessionId/PIN`, baixíssima latência, escala para milhares de salas simultâneas sem gerenciar servidores WebSocket manuais. |
| **Cache & Persistência Leve** | **Upstash Redis** (sessões/decks cacheados com TTL) + **Postgres/Supabase** (apenas telemetria agregada e demos) | Custo praticamente zero no MVP, expiração automática de sessões garantindo LGPD. |
| **IA (Fallback de Extração)** | **Gemini Flash (Structured Output JSON)** | Acionado apenas quando o parser determinístico não resolve sozinho; latência baixa e custo ínfimo com cache por `contentHash`. |
| **Hospedagem** | **Vercel / Cloudflare Pages** | Deploy contínuo independente da infra da E-Stacy, HTTPS automático e fácil mapeamento futuro para subdomínio (`lousa.e-stacy.com.br` via CNAME). |

### Endpoints Internos do BFF (Lousa Viva)

| Método & Rota | Descrição |
| :--- | :--- |
| `POST /api/ingest/stacy` | Recebe `lessonId` + `token` (Nível 2), consulta a API read-only da E-Stacy, executa `QuizExtractor` e retorna `{ sessionId, gameDeck }`. |
| `POST /api/ingest/payload` | Recebe `CanonicalLessonPayload` (via `postMessage`, Bookmarklet ou Import JSON), executa `QuizExtractor` e retorna `{ sessionId, gameDeck }`. |
| `POST /api/ingest/document` | Recebe upload de PDF/PPTX ou texto colado (Nível 0A), extrai texto dos slides e gera `GameDeck`. |
| `GET /api/sessions/:sessionId` | Recupera `gameDeck` e metadados seguros da sessão para Lobby/Resultados, sem expor segredos. |
| `GET /api/decks/:deckId` | Recupera `GameDeck` cacheado para iniciar/reiniciar partida. |
| `GET /api/media-proxy?url=...` | Proxy seguro com allowlist de domínios (ex.: CDN da E-Stacy) para evitar quebras de CORS/hotlink nas imagens dos slides projetados. |
| `POST /api/sessions/:id/finish` | Consolida o Termômetro Pedagógico e, se houver `callbackWebhook` autorizado, dispara resumo agregado (sem PII) de volta para a E-Stacy. |

---

## 9. Segurança, Isolamento e LGPD Escolar

1. **Segurança no `postMessage` (Nível 1):**
   - Verificação estrita de `event.origin` contra allowlist configurável (`https://beta.e-stacy.com.br`, `https://app.e-stacy.com.br`).
   - Uso obrigatório de `nonce` descartável gerado por abertura de janela.
2. **Tokens Efêmeros e Escopo Mínimo (Nível 2):**
   - O JWT passado na URL pela E-Stacy deve ter expiração curta (5–10 minutos) e escopo restrito somente a leitura daquela aula (`lesson:read:{lessonId}`).
   - O Lousa Viva **nunca** armazena o token da E-Stacy em banco de dados e **nunca** usa o `token` diretamente em chamadas client-side quando houver proxy BFF.
3. **Sanitização de Conteúdo:**
   - Todo texto/HTML oriundo de slides ou importação manual é sanitizado antes de renderizar (prevenção total contra XSS).
   - O proxy de imagens (`/api/media-proxy`) valida host em allowlist e bloqueia IPs privados (prevenção contra SSRF).
4. **Conformidade LGPD (Menores de Idade):**
   - Nenhum dado pessoal identificável de alunos é solicitado ou persistido.
   - Modo **"Apelidos Seguros"** habilitado por padrão + filtro de palavras impróprias caso o professor permita apelidos livres.
   - Dados de partidas e respostas em sala expiram automaticamente em até **24 horas** (TTL no Redis/Durable Object).

---

## 10. Requisitos Não-Funcionais e Metas de Performance

- **Time-to-Game (carregamento -> Lobby pronto):**
  - `< 1,5s` quando extração é determinística ou em cache.
  - `< 5,0s` quando exige fallback de geração por IA (com skeleton animado e feedback de progresso).
- **Capacidade por Sala (Modo QR Code):** suportar confortavelmente até **50 dispositivos simultâneos** por sala com latência de resposta `< 300ms`.
- **Resiliência de Rede:**
  - Modo Equipes funciona 100% offline após o carregamento inicial do `GameDeck`.
  - Modo QR Code sincroniza o estado da questão atual imediatamente em qualquer reconexão do aluno.
- **Compatibilidade:** Chrome, Edge, Safari (iOS/iPadOS) e Android WebView; telas de projeção `1280x720`, `1366x768` e `1920x1080` sem rolagem vertical na Arena.

---

## 11. Escopo do MVP vs. Pós-MVP (V2)

### Dentro do MVP (Semanas 1 a 3)
- Página apartada completa (`Launcher`, `Lobby`, `Arena 16:9`, `Controlador Mobile`, `Pódio + Termômetro`).
- Adaptadores Nível 0 (Catálogo Demo, Import JSON/Texto/PDF, Bookmarklet de piloto) + Contrato pronto para Nível 1 (`postMessage`) e Nível 2 (`Deep Link + API`).
- `QuizExtractor` completo (estruturado + parser heurístico slides 17–22 + fallback IA com cache).
- **Modo Equipes na Lousa (Zero-Celular)** completo com curingas (*50/50* e *2x*), cronômetro, som e atalhos de teclado.
- **Modo QR Code Ao Vivo** com PIN de 6 dígitos, apelidos seguros e placar em tempo real.
- Edição rápida pré-jogo no Lobby e Termômetro Pedagógico no encerramento.

### Fora do MVP (V2 — Futuro)
- Modos extras de tabuleiro/mapa gamificado e avatares colecionáveis.
- Modo "Dever de Casa Assíncrono" (link que o aluno joga em casa dentro de um prazo).
- Ranking histórico por turma / escola integrado ao BI pedagógico (conecta futuramente com o *Add-on 3: Stacy Scan / Radar BNCC*).
- Suporte a questões de ordenação, associação de colunas e resposta aberta com nuvem de palavras.

---

## 12. Plano de Entrega (Roadmap de 3 Semanas)

| Semana | Entregas Principais | Critério de Pronto (Demo) |
| :--- | :--- | :--- |
| **Semana 1** | Setup da aplicação apartada, contrato `CanonicalLessonPayload` / `GameDeck`, `QuizExtractor` (Camadas 1 e 2), Launcher (Demos + Import JSON/Texto), Lobby e **Arena Completa (Modo Equipes Zero-Celular)** + Pódio. | Professor abre a página apartada, seleciona uma aula demo ou cola um JSON de slides e joga uma partida completa na lousa em < 15s, inclusive desconectando o Wi-Fi no meio do jogo. |
| **Semana 2** | **Modo QR Code Ao Vivo** (WebSocket/salas efêmeras, controlador mobile, apelidos seguros, reconexão), Camada 3 do `QuizExtractor` (Fallback IA + cache), importação de PDF/PPTX, proxy seguro de imagens e **Bookmarklet de Piloto**. | 15 celulares conectados simultaneamente via QR Code respondendo sem travamentos; aula real da `beta.e-stacy.com.br` aberta via Bookmarklet vira jogo em 1 clique. |
| **Semana 3** | **Conector Oficial Plug-and-Play** (`postMessage` Nível 1 + endpoint `/api/ingest/stacy` Nível 2 + documentação de 1 página para o time da E-Stacy), **Termômetro Pedagógico** com exportação PDF/CSV, polimento visual para projetor, acessibilidade e piloto com 3–5 professores. | Integração testada em ambiente staging/simulador do player de slides (botão "Apps → Lousa Viva") funcionando de ponta a ponta e pronto para apresentação B2B/B2G. |

---

## 13. Riscos e Mitigações

| Risco | Impacto | Mitigação |
| :--- | :--- | :--- |
| **Variação de formato nos slides 17–22** das +8.700 aulas existentes | Perguntas mal parseadas ou sem gabarito | Estratégia em cascata (Determinístico → Fallback IA com Structured Output) + selo `Revisar` no Lobby com edição em 1 clique. |
| **Proibição de celulares em sala de aula** (Lei Federal / redes municipais) | Baixa adesão se o jogo depender de QR Code | **Modo Equipes na Lousa (Zero-Celular)** é o modo padrão de primeira classe; QR Code é opcional. |
| **Bloqueio de imagens (CORS/hotlink)** vindas da CDN da E-Stacy | Questões com imagem quebrada na lousa | Proxy de mídia dedicado (`/api/media-proxy`) com cache e fallback limpo (oculta o frame da imagem sem quebrar o layout). |
| **Instabilidade de Wi-Fi em escolas públicas** | Queda no meio da aula frustra o professor | Arena Equipes roda 100% client-side após carga inicial; Modo QR Code reconecta automaticamente sem perder o placar. |
| **Nomes impróprios inseridos por alunos no QR Code** | Constrangimento na projeção em sala | Toggle **"Apelidos Seguros Automáticos"** ativado por padrão + botão de 1 clique para remover participante no Lobby. |
| **Atraso do time da E-Stacy para liberar API oficial** | Bloqueio do lançamento ou de testes comerciais | Estratégia híbrida garante funcionamento imediato via Demo, Import e Bookmarklet, além da opção Nível 1 (`postMessage`) que exige apenas ~15 linhas no front e 0 linhas no backend. |

---

## 14. Métricas de Sucesso (KPIs)

- **Time-to-Game:** mediana `< 15 segundos` entre abrir o Lousa Viva a partir de uma aula e iniciar a Questão 1.
- **Taxa de Conversão Automática:** `>= 90%` das aulas testadas convertidas em `GameDeck` jogável sem edição manual obrigatória.
- **Taxa de Conclusão de Partida:** `>= 80%` dos jogos iniciados chegam até a tela de Pódio & Termômetro.
- **Mix de Uso (Validação Escolar):** acompanhar proporção **Modo Equipes (Lousa)** vs. **Modo QR Code** para priorizar evoluções da V2.
- **Esforço de Integração na E-Stacy:** `< 1 dia` de engenharia do time da E-Stacy para plugar o botão **"Apps"** em produção (Nível 1 ou Nível 2).
