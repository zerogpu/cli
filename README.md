<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/readme-banner-night.png" />
    <img src="./assets/readme-banner-day.png" alt="herogpu CLI (formerly ZeroGPU)" width="100%" />
  </picture>
</p>

# zerogpu-cli

[![npm version](https://img.shields.io/npm/v/zerogpu-cli.svg)](https://www.npmjs.com/package/zerogpu-cli)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

The official command-line interface for [herogpu](https://herogpu.com/) (formerly ZeroGPU) — run fast, edge-optimized inference models (classification, extraction, redaction, chat, summarization) right from your terminal.

---

## Table of Contents

- [Installation](#installation)
- [Quick Start](#quick-start)
- [Authentication](#authentication)
- [Commands](#commands)
  - [Account](#account)
    - [`login`](#login)
    - [`status`](#status)
  - [Chat & Generation](#chat--generation)
    - [`chat`](#chat)
    - [`summarize`](#summarize)
    - [`summarize_20b`](#summarize_20b)
  - [Classification](#classification)
    - [`classify_iab`](#classify_iab)
    - [`classify_iab_enriched`](#classify_iab_enriched)
    - [`classify_domain`](#classify_domain)
    - [`classify_zero_shot`](#classify_zero_shot)
    - [`decide_d1`](#decide_d1)
  - [Documents & Speech](#documents--speech)
    - [`parse_document`](#parse_document)
    - [`synthesize_speech_chatterbox`](#synthesize_speech_chatterbox)
  - [Endpoints](#endpoints)
    - [`responses`](#responses)
    - [`chat_completions`](#chat_completions)
    - [`moderations`](#moderations)
    - [`embeddings`](#embeddings)
- [Environment Variables](#environment-variables)
- [Output](#output)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)

---

## Installation

```bash
npm install -g zerogpu-cli@latest
```

Requires **Node.js 20+**.

Verify the install:

```bash
zerogpu --version
zerogpu --help
```

---

## Quick Start

```bash
# 1. Sign in (you'll be prompted for your API key)
zerogpu login

# 2. Check your session
zerogpu status

# 3. Run your first command
zerogpu summarize "Herogpu runs small, fast models at the edge so you can ship AI features without managing GPUs."
```

---

## Authentication

Every inference command requires a valid API key. You can provide it in two ways:

1. **`zerogpu login`** — stores the credential in a local config file and exports `ZEROGPU_API_KEY` to your shell profile.
2. **Environment variable** — set `ZEROGPU_API_KEY` directly (useful for CI).

Get your API key (`zgpu-api-…`) from the [herogpu dashboard](https://herogpu.com/).

---

## Commands

All commands follow the pattern:

```bash
zerogpu <command> [arguments] [options]
```

Run `zerogpu <command> --help` for command-level help.

### Account

#### `login`

Sign in to herogpu. Prompts for your API key (masked input), validates it, and persists the credential.

```bash
zerogpu login
zerogpu login --api-key zgpu-api-xxxxxxxx
```

| Option | Description |
|---|---|
| `--api-key <key>` | Provide the API key directly (skips the prompt). |

#### `status`

Check whether you're signed in and where the API key was loaded from.

```bash
zerogpu status
```

---

### Chat & Generation

#### `chat`

Chat with a herogpu text-generation model. Defaults to **deepseek-v4.1-flash**; use `--model` to reach for a larger reasoning model.

```bash
zerogpu chat "Explain edge inference in one sentence."
zerogpu chat "Translate to French: Good morning." -i "You are a precise translator."

# Frontier-grade reasoning, with the trace printed alongside the answer
zerogpu chat "Why does my API keep getting rate-limited?" -m gpt-oss-120b -r

# Multilingual reasoning
zerogpu chat "Explique la mise en cache en une phrase." -m qwen3-30b-a3b-fp8
```

| Option | Description |
|---|---|
| `-i, --instructions <text>` | System instructions that steer the assistant's behavior. |
| `-m, --model <model>` | Model to use (default `deepseek-v4.1-flash`). |
| `-r, --reasoning` | Also print the reasoning trace, for models that return one. |

| Model | Notes |
|---|---|
| `deepseek-v4.1-flash` | Default. Sparse MoE (8B active on input, 16B on output), 1M context, long-context agentic work + function calling. |
| `gpt-oss-120b` | 120B MoE, 131K context, reasoning + function calling. |
| `llama-guard-4-12b` | 12B dense, 164K context, brand safety + text moderation. |
| `glm-5.3-flash` | 1M context, coding and long-horizon agent work + function calling. |
| `gpt-4.1-mini` | 1M context, coding + function calling, with structured outputs. |
| `gpt-6-luna` | 272K context, reasoning + function calling, text and image input. |
| `gpt-5.6-luna` | 272K context, cost-optimized reasoning + function calling. |
| `gpt-5.4-nano` | 400K context, classification, extraction, and routing + function calling. |
| `qwen3.6-35b-a3b` | 35B MoE, 16K context, multimodal chat — document, image, and video analysis + data extraction. |
| `zlm-v1-tool-decisions` | 0.6B, 24K context, MCP tool selection and argument generation for agents. |
| `deepseek-v4.1-flash-1017` | Pinned 1017 snapshot of `deepseek-v4.1-flash`, 1M context, chat. |
| `mimo-v2.6-flash` | 309B, 1M context, everyday chat and Q&A, long-document analysis, agentic tool use + fast high-volume inference. |
| `inkling-2-mini` | MoE (3.4B active of 26.4B), 1M context, agentic tool use, long-document analysis + image understanding. |
| `ternary-bonsai-2-27b` | 27B, 262K context, long-document reasoning, vision and document understanding + agentic tool use. |
| `gemma-4-31b-it` | 31B dense, 262K context, multimodal chat over text and images + long-document and video understanding. |
| `gemma-4-26b-a4b-it` | 25.2B MoE, 262K context, instruction-tuned chat. |
| `deepseek-v4.1-flash-1214` | Pinned 1214 snapshot of `deepseek-v4.1-flash`, 1M context, chat. |
| `qwen3-30b-a3b-fp8` | 30B MoE, 100+ languages, reasoning + function calling. |
| `ergo-1.0` | 1.1T MoE (55B active), 1M context, agentic and software work. |

`qwen3-30b-a3b-fp8` and `ergo-1.0` are served by the Chat Completions API rather than the Responses API; the CLI routes them automatically.

#### `summarize`

Summarize text with the **llama-3.1-8b-instruct-fast** model.

```bash
zerogpu summarize "Long article text goes here..."
```

#### `summarize_20b`

Summarize text with **gpt-oss-20b**, a 21B (3.6B active) mixture-of-experts reasoning model with a 131K context — for longer passages than `summarize` handles. Reads from stdin when no text is given.

```bash
zerogpu summarize_20b "Long article text goes here..."
cat report.txt | zerogpu summarize_20b --max-tokens 300
```

| Option | Description |
|---|---|
| `--max-tokens <n>` | Upper bound on the summary length, in tokens. |

---

### Classification

#### `classify_iab`

Classify text against the **IAB** audience and content taxonomy using the herogpu IAB edge model.

```bash
zerogpu classify_iab "Tips for first-time homebuyers in 2026."
```

#### `classify_iab_enriched`

Same as `classify_iab` but returns enriched output: audience, topics, keywords, and intent.

```bash
zerogpu classify_iab_enriched "Best running shoes for marathon training."
```

#### `classify_domain`

Classify a **domain name** against the IAB taxonomy using the herogpu domain edge model. Takes only the hostname — no page fetch or body text — so it suits bidstream enrichment and inventory-level targeting.

```bash
zerogpu classify_domain nytimes.com
```

Returns scored content categories plus topics, keywords, and inferred user intent for the domain. When you have the page text and need per-URL precision, use `classify_iab` instead.

#### `classify_zero_shot`

Zero-shot classification against arbitrary candidate labels using **DeBERTa v3**.

```bash
# Repeat --label for each candidate
zerogpu classify_zero_shot "The stock market dropped 3% today." \
  --label finance --label sports --label politics

# Or pass them as a comma-separated list
zerogpu classify_zero_shot "The stock market dropped 3% today." \
  --labels finance,sports,politics
```

| Option | Description |
|---|---|
| `-l, --label <label>` | Candidate label (repeatable). |
| `--labels <a,b,c>` | Comma-separated list of candidate labels. |

#### `decide_d1`

Ask **d1.2** up to 16 named questions about one piece of content in a single call, on `/v1/systemone` — the only endpoint d1.2 serves. Each question is a yes/no (`noul`), a pick-one (`choice`), or a rubric rating (`score`), and each answer comes back under its name with calibrated probabilities. Billed on input tokens only.

```bash
zerogpu decide_d1 "Can I get a refund for order 1234?" -q '{
  "is_complaint": {"type": "noul"},
  "route":   {"type": "choice", "criteria": {"billing": null, "shipping": null, "tech": null}},
  "urgency": {"type": "score",  "criteria": ["not urgent", "soon", "immediately"]}
}'
```

| Option | Description |
|---|---|
| `-q, --questions <json>` | **Required.** JSON object of 1–16 named questions, each `{type, instructions?, criteria?}` (up to 32 criteria). |
| `--json-state` | Parse the content as JSON and send it as an object or array. |

Prints the `answers` object: `noul` carries the probability of yes; `choice` carries `choice`, `confidence`, and `probabilities`; `score` carries the probability-weighted `score`, `confidence`, `legend`, and `probabilities`.

---

### Documents & Speech

#### `parse_document`

Parse a PDF, scan, or image into Markdown with **unlimited-ocr** — tables as HTML, formulas as LaTeX. Pass a local file (up to 24 MB) or an `https://` URL; PDF, PNG, JPEG, WebP, GIF, TIFF, and BMP are accepted, up to 100 pages per request.

```bash
zerogpu parse_document invoice.pdf > invoice.md
zerogpu parse_document https://example.com/report.pdf
```

Billed at $0.001 per page read; the page count and cost are printed to stderr. A long document can take up to about 90 seconds.

#### `synthesize_speech_chatterbox`

Speak text with **chatterbox** (0.5B) and write the audio to a file, optionally cloning a voice zero-shot from a short reference clip. Inline tags such as `[dramatic]` or `[happy]` steer delivery. English only, up to 2,000 characters.

```bash
zerogpu synthesize_speech_chatterbox "[happy] Hello from the edge." -o hello.mp3
zerogpu synthesize_speech_chatterbox "Testing a cloned voice." --voice-sample me.wav -o clone.wav -f wav
```

| Option | Description |
|---|---|
| `-o, --output <file>` | Where to write the audio (default `speech.mp3`). |
| `-f, --format <format>` | `mp3` (default), `wav`, `opus`, `aac`, `flac`, or `pcm`. |
| `--voice-sample <file>` | Reference clip to clone: 6–30 s, up to 10 MB, mp3, m4a, wav, flac, ogg, webm, or mp4. |

Billed per second of generated audio.

---

### Endpoints

Call a herogpu API endpoint directly, with any model. These commands keep no model list: the model you pass is sent as-is, so a model the platform adds or renames works without a CLI update. They are the stable surface the herogpu agent plugins build on.

Text comes from the positional argument, or from stdin when there isn't one, which keeps very large prompts off the command line.

| Option | Applies to | Description |
|---|---|---|
| `-m, --model <model>` | all | **Required.** Model id, sent exactly as given. |
| `-i, --instructions <text>` | `responses`, `chat_completions` | `responses`: the `instructions` field. `chat_completions`: a system message ahead of the text. |
| `--metadata <json>` | `responses`, `chat_completions` | JSON object sent as `metadata` — the per-model options such as `usecase`, `labels`, `schema`, `threshold`. |
| `--body <json>` | all | Extra top-level request fields, e.g. `'{"max_output_tokens":256}'`. Fields set by the other options take precedence. |
| `--raw` | `responses`, `chat_completions` | Print the full API response instead of only the model's text. |

`responses` and `chat_completions` print the model's text, pretty-printed when it is JSON. `moderations` and `embeddings` print the full response. Every call is recorded for `cost_savings`, like the task commands.

#### `responses`

POST to `/v1/responses`.

```bash
zerogpu responses "Email John Smith at john@acme.com." -m gliner2.5-multi-v1 \
  --metadata '{"usecase":"redact","mask":"label"}'

# Long input from a file, on stdin
zerogpu responses -m gpt-oss-120b -i "Summarize this report." < report.txt
```

#### `chat_completions`

POST to `/v1/chat/completions`. Also available as `chat-completions`.

```bash
zerogpu chat_completions "Explique la mise en cache en une phrase." -m qwen3-30b-a3b-fp8

zerogpu chat_completions "The app uses Python 3.11 and PostgreSQL 15." -m gliner2.5-base-v1 \
  --metadata '{"usecase":"ner","labels":["programming language","database"],"threshold":0.3}'
```

#### `moderations`

POST to `/v1/moderations`.

```bash
zerogpu moderations "Screen this comment before we publish it." -m zlm-v1-moderation-edge
```

#### `embeddings`

POST to `/v1/embeddings`.

```bash
zerogpu embeddings "Herogpu runs small models at the edge." -m all-minilm-l6-v2
```

---

## Environment Variables

| Variable | Purpose |
|---|---|
| `ZEROGPU_API_KEY` | Overrides the API key from the config file. Set automatically by `zerogpu login` for your default shell. |

---

## Output

- Inference commands print the model's response to **stdout**. When the response is valid JSON, it is pretty-printed.
- Errors and diagnostic messages are written to **stderr**.
- All commands exit with code **`0`** on success and **`1`** on failure — safe to use in pipelines and scripts.

Example:

```bash
zerogpu classify_iab "Tips for first-time homebuyers." > result.json
```

---

## Troubleshooting

- **`You're not fully signed in yet.`** Run `zerogpu login` again, or check `zerogpu status`.
- **`That doesn't look like a valid API key`** Keys must start with `zgpu-api-`.
- **`ZEROGPU_API_KEY` not picked up in a new shell:** open a new terminal, or `source` your shell config file (the `login` command prints the path).
- **HTTP errors** are surfaced with the response status and body — inspect them to debug request issues.

---

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md) and our [Code of Conduct](./CODE_OF_CONDUCT.md).

Security concerns? See [SECURITY.md](./SECURITY.md).

```bash
git clone https://github.com/zerogpu/cli.git
cd cli
npm install
npm run build
npm test
```

---

## License

Released under the [MIT License](./LICENSE).
