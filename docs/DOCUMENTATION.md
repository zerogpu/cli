# ZeroGPU CLI — Reference Documentation

## 1. Project Description

`zerogpu-cli` is the official command-line interface for [ZeroGPU](https://zerogpu.ai), a distributed / edge inference platform for small language models (SLMs) and nano language models. The CLI is a thin, OpenAI-compatible client around the ZeroGPU **Responses API** (`https://api.zerogpu.ai/v1/responses`) — and, for models served only there, the **Chat Completions API** (`https://api.zerogpu.ai/v1/chat/completions`) — that lets you call a curated set of edge-optimized models directly from your terminal for common NLP workloads:

- Reasoning and tool-use chat (`gpt-oss-120b`, `llama-guard-4-12b`, `deepseek-v4.1-flash`, `glm-5.3-flash`, `gpt-4.1-mini`, `gpt-6-luna`, `gpt-5.6-luna`, `gpt-5.4-nano`, `qwen3.6-35b-a3b`, `zlm-v1-tool-decisions`, `deepseek-v4.1-flash-1017`, `mimo-v2.6-flash`, `inkling-2-mini`, `ternary-bonsai-2-27b`, `gemma-4-31b-it`, `gemma-4-26b-a4b-it`, `deepseek-v4.1-flash-1214`, `qwen3-30b-a3b-fp8`, `ergo-1.0`)
- IAB content/audience classification (`zlm-v1-iab-classify-edge`, `zlm-v2-iab-classify-edge-enriched`)
- Domain-level IAB classification (`zlm-v1-iab-domain-classifier`)
- Yes/no, choice, and score decisions on System One (`d1.2`)
- Document parsing and OCR (`unlimited-ocr`)
- Text to speech (`chatterbox`)
- Zero-shot classification (`deberta-v3-small`)
- Text summarization (`llama-3.1-8b-instruct-fast`)

It is written in TypeScript (ESM, Node ≥ 20), built on [`commander`](https://github.com/tj/commander.js), and ships a single executable: `zerogpu`.

---

## 2. Installation

### Prerequisites
- **Node.js ≥ 20**
- An NPM-compatible package manager (`npm`, `pnpm`, or `yarn`)
- A ZeroGPU **API key** (format: `zgpu-api-…`)

### Install globally (recommended)
```bash
npm install -g zerogpu-cli
```

### Verify
```bash
zerogpu --version       # prints the installed version
zerogpu --help          # lists all commands
```

### Upgrade
```bash
npm install -g zerogpu-cli@latest
```
The CLI checks for updates daily and prints a notice for minor/major releases.

### Uninstall
```bash
npm uninstall -g zerogpu-cli
```

### Local / from source
```bash
git clone https://github.com/zerogpu/cli.git zerogpu-cli
cd zerogpu-cli
npm install
npm run build
node dist/index.js --help
```

### First-time authentication
```bash
zerogpu login
```
Credentials are persisted to a local config file and `ZEROGPU_API_KEY` is added to your shell config (`~/.zshrc`, `~/.bashrc`, etc.) so other tools can pick it up.

---

## 3. Global Options

| Flag | Description |
|---|---|
| `-v`, `--version` | Print the installed CLI version and exit. |
| `-h`, `--help` | Show top-level help, or per-command help when used after a subcommand. |

### Environment variables

| Variable | Purpose |
|---|---|
| `ZEROGPU_API_KEY` | API key. Used as fallback if no config file is present. Written by `zerogpu login`. |

### Resolution order
For every request the CLI resolves the API key by checking the **config file first**, then the `ZEROGPU_API_KEY` **environment variable**. If the API key is missing, the command exits with code `1` and prompts you to run `zerogpu login`.

---

## 4. Commands

The CLI exposes the following commands:

| Command | Purpose |
|---|---|
| [`login`](#41-login) | Sign in and persist API key |
| [`status`](#42-status) | Show current sign-in status |
| [`chat`](#43-chat) | Chat with a text-generation model (default `deepseek-v4.1-flash`) |
| [`classify_iab`](#44-classify_iab) | IAB taxonomy classification |
| [`classify_iab_enriched`](#45-classify_iab_enriched) | IAB enriched (topics / keywords / intent) |
| [`classify_zero_shot`](#46-classify_zero_shot) | Zero-shot classification against candidate labels |
| [`summarize`](#47-summarize) | Summarize text with `llama-3.1-8b-instruct-fast` |
| [`classify_domain`](#48-classify_domain) | Domain-level IAB classification |
| [`summarize_20b`](#49-summarize_20b) | Summarize text with `gpt-oss-20b` |
| [`decide_d1`](#410-decide_d1) | Named yes/no, choice, and score questions with `d1.2` on `/v1/systemone` |
| [`parse_document`](#411-parse_document) | Parse a document to Markdown with `unlimited-ocr` |
| [`synthesize_speech_chatterbox`](#412-synthesize_speech_chatterbox) | Text to speech with `chatterbox` |
| [`responses`](#413-responses) | Call `/v1/responses` with any model |
| [`chat_completions`](#414-chat_completions) | Call `/v1/chat/completions` with any model |
| [`moderations`](#415-moderations) | Call `/v1/moderations` with any model |
| [`embeddings`](#416-embeddings) | Call `/v1/embeddings` with any model |

Commands 4.1–4.12 each wrap one task and pin its model. The endpoint commands, 4.13–4.16, take the model from `--model` and keep no model list, so a model the platform adds or renames works with them without a CLI release.

### Common exit codes
| Code | Meaning |
|---|---|
| `0` | Success — result printed to **stdout**. |
| `1` | Failure — error printed to **stderr** (validation, network, HTTP non-2xx, empty model output, or not signed in). |

### Common output behavior
For every inference command, the CLI extracts `output[0].content[…].text` from the Responses API payload. If that string parses as JSON it is pretty-printed (`JSON.stringify(parsed, null, 2)`); otherwise it is printed verbatim. All errors are written to `stderr` and the process exits with code `1`.

---

### 4.1 `login`

Sign in to ZeroGPU and persist your credentials.

**Synopsis**
```
zerogpu login [--api-key <key>]
```

**Parameters**

| Flag | Type | Required | Description |
|---|---|---|---|
| `--api-key <key>` | string | optional | Provide the API key non-interactively. Must start with `zgpu-api-`. If omitted, the CLI shows a masked prompt. |

**Examples**
```bash
# Interactive
zerogpu login

# Non-interactive (e.g., CI)
zerogpu login --api-key zgpu-api-XXXXXXXXXXXXXXXXXX
```

**Outcomes**

| Outcome | Exit | Side effects |
|---|---|---|
| Success | `0` | API key written to config file; `ZEROGPU_API_KEY` upserted into shell profile or Windows env; success message printed. |
| Invalid / empty API key | `1` | Nothing written. stderr explains the `zgpu-api-` prefix requirement. |
| User cancels prompt (Ctrl-C / EOF) | `1` | "Login cancelled. No changes were made." |

**Expected stdout (success)**
```
You're logged in. Your API key has been saved.
We also added ZEROGPU_API_KEY to your shell config (/Users/you/.zshrc) so other tools can use it.
To use it right away in this terminal, run:  source /Users/you/.zshrc
Or just open a new terminal window — it'll be there automatically.
```

---

### 4.2 `status`

Show current sign-in status and the masked API key.

**Synopsis**
```
zerogpu status
```

**Parameters** — none.

**Example**
```bash
zerogpu status
```

**Outcomes**

| Outcome | Exit | stdout / stderr |
|---|---|---|
| Signed in | `0` | `You're signed in to ZeroGPU.` + `  API key: zgpu-api-****abcd  (saved on this computer | from your ZEROGPU_API_KEY environment variable)` |
| Not signed in | `1` | `You're not signed in yet.` + `Run 'zerogpu login' to get started.` |

---

### 4.3 `chat`

Chat with a ZeroGPU text-generation model. Defaults to `deepseek-v4.1-flash`.

**Synopsis**
```
zerogpu chat <text> [-i <instructions>] [-m <model>] [-r]
```

**Parameters**

| Name | Type | Required | Description |
|---|---|---|---|
| `text` (positional) | string | yes | The user message / prompt to send. |
| `-i`, `--instructions <instructions>` | string | optional | System instructions that steer the assistant's behavior. |
| `-m`, `--model <model>` | string | optional | Model to use. Default `deepseek-v4.1-flash`. Matched case-insensitively; an unknown id exits `1` and lists the valid ones. |
| `-r`, `--reasoning` | boolean | optional | Also print the reasoning trace, for models that return one. Ignored when the model returns none. |

**Models**

| Model | API | Notes |
|---|---|---|
| `deepseek-v4.1-flash` | Responses | Default. Sparse MoE (8B active on input, 16B on output), 1,048,576-token context, long-context agentic work + function calling. |
| `gpt-oss-120b` | Responses | 120B MoE, 131K context, reasoning + function calling. |
| `llama-guard-4-12b` | Responses | 12B dense, 163,840-token context, brand safety + text moderation. |
| `glm-5.3-flash` | Responses | 1,048,576-token context, coding and long-horizon agent work + function calling. |
| `gpt-4.1-mini` | Responses | 1,047,576-token context, coding + function calling, with structured outputs. |
| `gpt-6-luna` | Responses | 272,000-token context, reasoning + function calling, text and image input. |
| `gpt-5.6-luna` | Responses | 272,000-token context, cost-optimized reasoning + function calling. |
| `gpt-5.4-nano` | Responses | 400,000-token context, classification, extraction, and routing + function calling. |
| `qwen3.6-35b-a3b` | Responses | 35B MoE, 16,384-token context, multimodal chat — document, image, and video analysis + data extraction. |
| `zlm-v1-tool-decisions` | Responses | 0.6B, 24,576-token context, MCP tool selection and argument generation for agents. |
| `deepseek-v4.1-flash-1017` | Responses | Pinned 1017 snapshot of `deepseek-v4.1-flash`, 1,048,576-token context, chat. |
| `mimo-v2.6-flash` | Responses | 309B, 1,048,576-token context, everyday chat and Q&A, long-document analysis, agentic tool use + fast high-volume inference. |
| `inkling-2-mini` | Responses | MoE (3.4B active of 26.4B), 1,048,576-token context, agentic tool use, long-document analysis + image understanding. |
| `ternary-bonsai-2-27b` | Responses | 27B, 262,144-token context, long-document reasoning, vision and document understanding + agentic tool use. |
| `gemma-4-31b-it` | Responses | 31B dense, 262,144-token context, multimodal chat over text and images + long-document and video understanding. |
| `gemma-4-26b-a4b-it` | Responses | 25.2B MoE, 262,144-token context, instruction-tuned chat. |
| `deepseek-v4.1-flash-1214` | Responses | Pinned 1214 snapshot of `deepseek-v4.1-flash`, 1,048,576-token context, chat. |
| `qwen3-30b-a3b-fp8` | Chat Completions | 30B MoE, 100+ languages, reasoning + function calling. |
| `ergo-1.0` | Chat Completions | 1.1T MoE (55B active), 1,048,576-token context, agentic and software work. |

`qwen3-30b-a3b-fp8` and `ergo-1.0` have no Responses endpoint, so the CLI posts them to `/v1/chat/completions` instead, mapping `--instructions` to a `system` message and normalizing `prompt_tokens` / `completion_tokens` back to Responses token names for savings tracking. This routing is transparent — the command and its output are identical either way.

**Example**
```bash
zerogpu chat "Explain WebSockets in two sentences." \
  -i "You are a concise technical writer."

zerogpu chat "Why is my p99 latency spiking?" -m gpt-oss-120b -r
```

**Expected output**
Either the raw assistant text, or — if the assistant returned a JSON string — a pretty-printed JSON object.
```
WebSockets are a protocol that enables full-duplex, persistent communication between a client
and a server over a single TCP connection. Unlike HTTP, either side can push messages at any
time without polling.
```

**Outcomes**

| Outcome | Exit |
|---|---|
| Success — text printed | `0` |
| Not signed in | `1` |
| Network error (fetch threw) | `1` — `Request failed: <message>` |
| HTTP non-2xx | `1` — `Request failed with status <code>.` + body |
| Response missing content | `1` — `Response did not contain any chat content.` + raw JSON dump |

---

### 4.4 `classify_iab`

Classify text against the IAB content/audience taxonomy using `zlm-v1-iab-classify-edge`.

**Synopsis**
```
zerogpu classify_iab <text>
```

**Parameters**

| Name | Type | Required | Description |
|---|---|---|---|
| `text` (positional) | string | yes | Text to classify. |

**Example**
```bash
zerogpu classify_iab "The Lakers signed a new point guard ahead of the playoffs."
```

**Expected output (illustrative)**
```json
{
  "categories": [
    { "id": "IAB17-44", "name": "Basketball", "confidence": 0.97 }
  ]
}
```

**Outcomes** — same as the [common outcomes table](#4-commands).

---

### 4.5 `classify_iab_enriched`

Classify text with the **enriched** IAB edge model (`zlm-v2-iab-classify-edge-enriched`) — returns audience categories plus topics, keywords, and inferred intent.

**Synopsis**
```
zerogpu classify_iab_enriched <text>
```

**Parameters**

| Name | Type | Required | Description |
|---|---|---|---|
| `text` (positional) | string | yes | Text to classify. |

**Example**
```bash
zerogpu classify_iab_enriched "Compare the Tesla Model Y and the Hyundai Ioniq 5 for a family of four."
```

**Expected output (illustrative)**
```json
{
  "categories": [{ "id": "IAB2-1", "name": "Auto Buyers", "confidence": 0.92 }],
  "topics": ["electric vehicles", "family cars"],
  "keywords": ["Tesla Model Y", "Hyundai Ioniq 5"],
  "intent": "comparison-shopping"
}
```

**Outcomes** — same as the common table.

---

### 4.6 `classify_zero_shot`

Zero-shot text classification with `deberta-v3-small` against an arbitrary set of candidate labels.

**Synopsis**
```
zerogpu classify_zero_shot <text> (-l <label>...)|(--labels a,b,c)
```

**Parameters**

| Name | Type | Required | Description |
|---|---|---|---|
| `text` (positional) | string | yes | Text to classify. |
| `-l`, `--label <label>` | string | one of `-l`/`--labels` is required | Single label. Repeatable. |
| `--labels <labels>` | string | one of `-l`/`--labels` is required | Comma-separated list of labels. Can be combined with `-l`. |

**Example**
```bash
zerogpu classify_zero_shot "I love how fast this laptop boots up." \
  -l positive -l negative -l neutral
```

**Expected output (illustrative)**
```json
{ "label": "positive", "scores": { "positive": 0.94, "neutral": 0.04, "negative": 0.02 } }
```

**Outcomes**

| Outcome | Exit |
|---|---|
| Success | `0` |
| No labels supplied | `1` — `At least one label is required.` |
| Not signed in / network / HTTP / empty content | `1` (see common table) |

---

### 4.7 `summarize`

Summarize text with `llama-3.1-8b-instruct-fast`.

**Synopsis**
```
zerogpu summarize <text>
```

**Parameters**

| Name | Type | Required | Description |
|---|---|---|---|
| `text` (positional) | string | yes | The text to summarize. |

**Example**
```bash
zerogpu summarize "$(cat article.txt)"
```

**Expected output**
A single condensed summary string.

`llama-3.1-8b-instruct-fast` has no Responses endpoint, so this command posts to `/v1/chat/completions` with a fixed system message instructing the model to summarize; the passage is sent as the user message. Being a general instruct model, it can be steered by instructions embedded in the passage — don't feed it untrusted text where that matters.

**Outcomes** — same as the common table.

---

### 4.8 `classify_domain`

Classify a domain name against the IAB taxonomy using `zlm-v1-iab-domain-classifier`. It infers the categories that characterize a site as a whole from the hostname alone — no crawl, no page text — which keeps payloads roughly 10x smaller than page-level classification. Use it for bidstream enrichment, allow/deny-list scoring, and inventory-level targeting; when you have the page text and need per-URL precision, use [`classify_iab`](#44-classify_iab) instead.

**Synopsis**
```
zerogpu classify_domain <domain>
```

**Parameters**

| Name | Type | Required | Description |
|---|---|---|---|
| `domain` (positional) | string | yes | Bare domain name to classify, e.g. `nytimes.com`. |

**Example**
```bash
zerogpu classify_domain nytimes.com
```

**Expected output (illustrative)**
```json
{
  "content": {
    "iab_1_0": [{ "code": "IAB12", "name": "News", "score": 0.8124 }],
    "iab_2_2": [{ "name": "News and Politics", "score": 0.8124 }]
  },
  "topics": [{ "name": "news", "score": 0.8124 }],
  "keywords": ["news", "politics", "world", "business"],
  "user_intent": {
    "name": "reading news and current events",
    "category": "informational",
    "score": 0.5
  }
}
```

**Outcomes** — same as the common table.

---

### 4.9 `summarize_20b`

Summarize text with `gpt-oss-20b`, a 21B (3.6B active) mixture-of-experts model with a 131,072-token context. Alias: `summarize-20b`.

**Synopsis**
```
zerogpu summarize_20b [text] [--max-tokens <n>]
```

**Parameters**

| Name | Type | Required | Description |
|---|---|---|---|
| `text` (positional) | string | optional | The text to summarize. Read from stdin when omitted. |
| `--max-tokens <n>` | integer | optional | Upper bound on the summary length, sent as `max_tokens`. |

**Example**
```bash
cat article.txt | zerogpu summarize_20b --max-tokens 300
```

Posts to `/v1/chat/completions` with a fixed system message that asks for the summary alone — no preamble, headings, or follow-up questions — and the passage as the user message.

**Outcomes** — same as the common table.

---

### 4.10 `decide_d1`

Ask `d1.2` up to 16 named questions about one piece of content, on `POST /v1/systemone` — the only endpoint `d1.2` serves; a Chat Completions call to it fails. Alias: `decide-d1`.

**Synopsis**
```
zerogpu decide_d1 [state] -q <questions-json> [--json-state]
```

**Parameters**

| Name | Type | Required | Description |
|---|---|---|---|
| `state` (positional) | string | optional | The content every question refers to. Read from stdin when omitted. |
| `-q`, `--questions <json>` | JSON object | yes | 1–16 named questions, each with up to 32 criteria (see below). |
| `--json-state` | boolean | optional | Parse `state` as JSON and send it as an object or array. |

Question types:

- `noul` — `{ "type": "noul", "instructions"?, "criteria"?: { "true"?, "false"? } }`. The answer's `noul` is the probability of yes.
- `choice` — `{ "type": "choice", "instructions"?, "criteria": { "<option>": "<description>" | null } }`. The answer carries `choice`, `confidence`, and `probabilities`.
- `score` — `{ "type": "score", "instructions"?, "criteria": ["<level 0>", "<level 1>", ...] }`. The answer carries the probability-weighted `score`, `confidence`, `legend`, and `probabilities`.

**Example**
```bash
zerogpu decide_d1 "Can I get a refund for order 1234?" \
  -q '{"route":{"type":"choice","criteria":{"billing":null,"shipping":null}}}'
```

**Expected output** — the response's `answers` object, pretty-printed:
```json
{
  "route": { "type": "choice", "choice": "billing", "confidence": 0.93, "probabilities": { "billing": 0.93, "shipping": 0.07 } }
}
```

Billed on input tokens only (`output_tokens` is always 0). The usage is recorded for `cost_savings` like any other command.

**Outcomes** — same as the common table. A malformed request returns `422` with `{ "detail": [{ "loc", "msg", "type" }] }`, printed with the status. More than 16 questions or invalid `--questions` JSON exits `1` before any request is sent.

---

### 4.11 `parse_document`

Parse a document with `unlimited-ocr` and print it as Markdown — tables as HTML, formulas as LaTeX. Alias: `parse-document`.

**Synopsis**
```
zerogpu parse_document <file>
```

**Parameters**

| Name | Type | Required | Description |
|---|---|---|---|
| `file` (positional) | path or URL | yes | A local file (sent inline as base64, up to 24 MB) or an `https://` URL. PDF, PNG, JPEG, WebP, GIF, TIFF, or BMP; up to 100 pages. |

**Example**
```bash
zerogpu parse_document invoice.pdf > invoice.md
```

The document is sent as a `file` content part on `/v1/chat/completions`:
```jsonc
{ "model": "unlimited-ocr", "messages": [{ "role": "user", "content": [
  { "type": "file", "file": { "filename": "invoice.pdf", "file_data": "<base64 or https URL>" } }
] }] }
```

A non-streamed request can take about 90 seconds, so this command alone waits up to 100 seconds. Billing is $0.001 per page read, from `usage.pages_processed`; the page count and cost are printed to stderr. The per-token rates are 0, so no per-token savings are recorded.

**Outcomes** — same as the common table, plus exit `1` for a plain `http://` URL, an unreadable path, or a local file over 24 MB. Unreadable documents return `400` (`pdf_password_protected`, `unsupported_file_type`, …) and oversized ones `413`.

---

### 4.12 `synthesize_speech_chatterbox`

Speak text with `chatterbox` (0.5B) on `POST /v1/audio/speech` — the only endpoint it serves — and write the audio to a file. Alias: `synthesize-speech-chatterbox`.

**Synopsis**
```
zerogpu synthesize_speech_chatterbox [text] [-o <file>] [-f <format>] [--voice-sample <file>]
```

**Parameters**

| Name | Type | Required | Description |
|---|---|---|---|
| `text` (positional) | string | optional | Up to 2,000 characters, English. Inline tags such as `[dramatic]` steer delivery. Read from stdin when omitted. |
| `-o`, `--output <file>` | path | optional | Where to write the audio. Default `speech.mp3`. |
| `-f`, `--format <format>` | string | optional | `mp3` (default), `wav`, `opus`, `aac`, `flac`, or `pcm` (raw 16-bit mono, 24 kHz). |
| `--voice-sample <file>` | path | optional | A 6–30 s clip (up to 10 MB; mp3, m4a, wav, flac, ogg, webm, mp4) to clone zero-shot. Switches the request to `multipart/form-data`. |

**Example**
```bash
zerogpu synthesize_speech_chatterbox "[happy] Hello from the edge." -o hello.mp3
```

**Expected output** — `Wrote hello.mp3 (2 s of audio).`, with the duration taken from the `x-audio-duration-seconds` header.

Billed per second of generated audio, rounded up per request; no per-token savings are recorded.

**Outcomes** — same as the common table, plus exit `1` for input over 2,000 characters, an unknown format, or an unreadable voice sample.

---

### 4.13 `responses`

Call the Responses API with any model. The model id is sent exactly as given — the CLI does not check it against a list, so the API decides whether it exists.

**Synopsis**
```
zerogpu responses [text] -m <model> [-i <instructions>] [--metadata <json>] [--body <json>] [--raw]
```

**Parameters**

| Name | Type | Required | Description |
|---|---|---|---|
| `text` (positional) | string | optional | Input text. When omitted, read from stdin, with trailing newlines dropped. |
| `-m`, `--model <model>` | string | **yes** | Model id. |
| `-i`, `--instructions <instructions>` | string | optional | Sent as `instructions`. |
| `--metadata <json>` | JSON object | optional | Sent as `metadata` — the model's options, e.g. `{"usecase":"redact","mask":"label"}`. |
| `--body <json>` | JSON object | optional | Extra top-level request fields. `model`, `input`, `instructions`, and `metadata` from the other options take precedence. |
| `--raw` | boolean | optional | Print the full response instead of the output text. |

**Request body**
```jsonc
{ /* ...--body */ "model": "<--model>", "input": "<text>", "instructions": "<-i>", "metadata": { /* --metadata */ } }
```

**Example**
```bash
zerogpu responses "Email John Smith at john@acme.com about invoice 12345." \
  -m gliner2.5-multi-v1 --metadata '{"usecase":"redact","mask":"label"}'

zerogpu responses -m zlm-v1-iab-classify-edge < article.txt
```

**Expected output**
The output text (the `output_text` part of the `message` item, which skips any reasoning item), pretty-printed when it parses as JSON. With `--raw`, the whole response as JSON.
```
Email [PERSON] at [EMAIL] about invoice 12345.
```

**Outcomes**

| Outcome | Exit |
|---|---|
| Success — output printed | `0` |
| Not signed in | `1` |
| `--model` missing | `1` — `error: required option '-m, --model <model>' not specified` |
| `--metadata` or `--body` is not a JSON object | `1` — `Invalid --metadata JSON: <message>` or `--metadata must be a JSON object.` |
| No text in the argument or on stdin | `1` — `No input text. Pass it as an argument or pipe it on stdin.` |
| Network error (fetch threw) | `1` — `Request failed: <message>` |
| HTTP non-2xx, including an unknown model | `1` — `Request failed with status <code>.` + body |
| Response missing output text (without `--raw`) | `1` — `Response did not contain any output text.` + raw JSON dump |

---

### 4.14 `chat_completions`

Call the Chat Completions API with any model. Alias: `chat-completions`.

**Synopsis**
```
zerogpu chat_completions [text] -m <model> [-i <instructions>] [--metadata <json>] [--body <json>] [--raw]
```

**Parameters**

| Name | Type | Required | Description |
|---|---|---|---|
| `text` (positional) | string | optional | Sent as the `user` message. When omitted, read from stdin, with trailing newlines dropped. |
| `-m`, `--model <model>` | string | **yes** | Model id. |
| `-i`, `--instructions <instructions>` | string | optional | Sent as a `system` message ahead of the user message. |
| `--metadata <json>` | JSON object | optional | Sent as `metadata`, e.g. `{"usecase":"ner","labels":["database"],"threshold":0.3}`. |
| `--body <json>` | JSON object | optional | Extra top-level request fields. `model`, `messages`, and `metadata` from the other options take precedence. |
| `--raw` | boolean | optional | Print the full response instead of the message content. |

**Request body**
```jsonc
{ /* ...--body */ "model": "<--model>", "messages": [{ "role": "system", "content": "<-i>" }, { "role": "user", "content": "<text>" }], "metadata": { /* --metadata */ } }
```

**Example**
```bash
zerogpu chat_completions "The application is built with Python 3.11 and uses PostgreSQL 15." \
  -m gliner2.5-base-v1 \
  --metadata '{"usecase":"ner","labels":["programming language","database"],"threshold":0.3}'
```

**Expected output**
`choices[0].message.content`, pretty-printed when it parses as JSON. The reasoning trace is not printed; use `--raw` to see it.
```json
{
  "entities": {
    "programming language": ["Python 3.11"],
    "database": ["PostgreSQL 15"]
  }
}
```

**Outcomes** — as for [`responses`](#413-responses), except a response with no message content exits `1` with `Response did not contain any message content.` + raw JSON dump.

---

### 4.15 `moderations`

Call the Moderations API with any model and print the response.

**Synopsis**
```
zerogpu moderations [text] -m <model> [--body <json>]
```

**Parameters**

| Name | Type | Required | Description |
|---|---|---|---|
| `text` (positional) | string | optional | Text to screen. When omitted, read from stdin. |
| `-m`, `--model <model>` | string | **yes** | Model id, e.g. `zlm-v1-moderation-edge`. |
| `--body <json>` | JSON object | optional | Extra top-level request fields. `model` and `input` take precedence. |

**Example**
```bash
zerogpu moderations "Screen this comment before we publish it." -m zlm-v1-moderation-edge
```

**Expected output** — the moderations response as JSON: `results[].flagged`, `results[].categories`, and `results[].category_scores`.

**Outcomes** — as for [`responses`](#413-responses); there is no content to extract, so a successful response is always printed.

---

### 4.16 `embeddings`

Call the Embeddings API with any model and print the response.

**Synopsis**
```
zerogpu embeddings [text] -m <model> [--body <json>]
```

**Parameters**

| Name | Type | Required | Description |
|---|---|---|---|
| `text` (positional) | string | optional | Text to embed. When omitted, read from stdin. |
| `-m`, `--model <model>` | string | **yes** | Model id, e.g. `all-minilm-l6-v2` or `bge-small-en-v1.5`. |
| `--body <json>` | JSON object | optional | Extra top-level request fields. `model` and `input` take precedence. |

**Example**
```bash
zerogpu embeddings "ZeroGPU runs small models at the edge." -m all-minilm-l6-v2
```

**Expected output** — the embeddings response as JSON: `data[].embedding` holds the vector and `usage` the input tokens.

**Outcomes** — as for [`moderations`](#415-moderations).

---

## 5. Network & API Contract

The endpoint commands (4.13–4.16) POST to the endpoint they are named for — `/v1/responses`, `/v1/chat/completions`, `/v1/moderations`, `/v1/embeddings` — with the headers below. The rest of this section describes the task commands.

All inference commands POST to:

```
POST https://api.zerogpu.ai/v1/responses
Content-Type: application/json
x-api-key:    <ZEROGPU_API_KEY>
```

The exceptions are `decide_d1`, which posts to `/v1/systemone` (§4.10); `synthesize_speech_chatterbox`, which posts to `/v1/audio/speech` (§4.12); and `summarize`, `summarize_20b`, `parse_document`, `chat --model qwen3-30b-a3b-fp8`, and `chat --model ergo-1.0`, whose models the ZeroGPU platform serves through the OpenAI-compatible Chat Completions endpoint:

```
POST https://api.zerogpu.ai/v1/chat/completions
Content-Type: application/json
x-api-key:    <ZEROGPU_API_KEY>
```

The request body is:
```jsonc
{
  "model":        "<model id, set per command>",
  "input":        "<text>",
  "instructions": "<optional, chat / zero_shot only>",
  "metadata":     { /* per-command extras: schema, labels, threshold, categories, mask, usecase */ }
}
```

The CLI parses the response as:
```ts
interface ResponsesApiResponse {
  output?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
}
```
It picks the first `content` entry whose `type === "output_text"` (falling back to `content[0]`), then prints `text` — pretty-printed if it parses as JSON, otherwise as a raw string.

Reasoning models emit a `reasoning` output item **ahead of** the assistant message, so `chat` selects the item whose `type === "message"` rather than assuming `output[0]`, and reads the trace from the `reasoning` item when `--reasoning` is passed. On the Chat Completions path the answer is `choices[0].message.content` and the trace is `choices[0].message.reasoning`.

---

## 6. Version Compatibility & Update Behavior

- Minimum supported runtime version is enforced at startup. If the installed CLI is below `2.0.0`, a yellow warning is written to stderr and the command continues.
- `update-notifier` checks the npm registry every 24 hours:
  - **Patch update** → dim hint on stderr.
  - **Minor update** → standard "new features" box.
  - **Major update** → bold "BREAKING update" box.

---

## 7. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `You're not fully signed in yet.` | Missing config + missing env var | Run `zerogpu login`, or export `ZEROGPU_API_KEY`. |
| `That doesn't look like a valid API key` | Key doesn't start with `zgpu-api-` | Copy the full key from the ZeroGPU console. |
| `Request failed with status 401` | Bad/revoked key | Re-run `zerogpu login`. |
| `Request failed with status 429` | Rate limited | Back off and retry. |
| `Response did not contain any …` | Upstream returned unexpected shape | Re-run; if persistent, file an issue with the dumped JSON. |
