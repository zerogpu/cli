import { readFileSync, statSync } from "node:fs";
import { basename } from "node:path";
import { Command } from "commander";
import {
  CHAT_COMPLETIONS_ENDPOINT,
  type ChatCompletionsApiResponse,
} from "../lib/chatCompletions.js";
import { fail, postJson, requireApiKey } from "../lib/request.js";
import { ZGPU_PAGE_PRICING } from "../lib/savings.js";

const MODEL = "unlimited-ocr";

// A non-streamed document request may take up to about 90 seconds upstream.
const TIMEOUT_MS = 100_000;

// The request body is capped at 32 MB, about 24 MB of base64 file; larger
// documents must be sent by URL.
const MAX_INLINE_BYTES = 24 * 1024 * 1024;

type DocumentUsage = ChatCompletionsApiResponse["usage"] & { pages_processed?: number };

function documentPart(source: string): { filename?: string; file_data: string } {
  if (/^https:\/\//i.test(source)) return { file_data: source };
  if (/^http:\/\//i.test(source)) fail("Document URLs must use https.");

  let size: number;
  try {
    size = statSync(source).size;
  } catch {
    fail(`Cannot read '${source}'. Pass a local file path or an https:// URL.`);
  }
  if (size > MAX_INLINE_BYTES) {
    fail(
      `'${source}' is ${(size / 1024 / 1024).toFixed(1)} MB; files over 24 MB must be sent as an https:// URL.`,
    );
  }
  return { filename: basename(source), file_data: readFileSync(source).toString("base64") };
}

export function registerParseDocumentCommand(program: Command): void {
  program
    .command("parse_document <file>")
    .alias("parse-document")
    .description(
      "Parse a document with unlimited-ocr and print it as Markdown (tables as HTML, formulas as LaTeX). Accepts a local file or an https:// URL: PDF, PNG, JPEG, WebP, GIF, TIFF, or BMP, up to 100 pages. Billed per page.",
    )
    .action(async (file: string) => {
      const apiKey = requireApiKey();

      const data = (await postJson(
        CHAT_COMPLETIONS_ENDPOINT,
        apiKey,
        {
          model: MODEL,
          messages: [
            { role: "user", content: [{ type: "file", file: documentPart(file) }] },
          ],
        },
        TIMEOUT_MS,
      )) as ChatCompletionsApiResponse & { usage?: DocumentUsage };

      const content = data.choices?.[0]?.message?.content;
      if (!content) {
        fail("Response did not contain any document content.", JSON.stringify(data, null, 2));
      }

      console.log(content);

      // Billed per page, not per token, so the per-token savings note would
      // read as free; report the page cost on stderr instead.
      const pages = Number(data.usage?.pages_processed);
      if (Number.isFinite(pages)) {
        const cost = pages * (ZGPU_PAGE_PRICING[MODEL] ?? 0);
        console.error(`\n${pages} page${pages === 1 ? "" : "s"} parsed · $${cost.toFixed(3)}`);
      }
    });
}
