import { describe, it, expect, beforeEach, afterEach, vi, type MockInstance } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildProgram } from "../src/cli.js";
import { CHAT_COMPLETIONS_ENDPOINT } from "../src/lib/chatCompletions.js";
import { SYSTEMONE_ENDPOINT } from "../src/commands/decideD1.js";
import { SPEECH_ENDPOINT } from "../src/commands/synthesizeSpeechChatterbox.js";
import { readSavings } from "../src/lib/savings.js";

let tmpHome: string;
let originalHome: string | undefined;
let originalApiKey: string | undefined;
let fetchMock: ReturnType<typeof vi.fn>;
let logSpy: MockInstance;
let errorSpy: MockInstance;

function respondWith(payload: unknown, init: ResponseInit = { status: 200 }): void {
  fetchMock.mockResolvedValue(
    new Response(
      typeof payload === "string" || payload instanceof Uint8Array
        ? (payload as BodyInit)
        : JSON.stringify(payload),
      init,
    ),
  );
}

function sent(): { url: string; init: RequestInit; body: Record<string, unknown> } {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  const body =
    typeof init.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : {};
  return { url, init, body };
}

const printed = (): string => logSpy.mock.calls.map((a) => a.join(" ")).join("\n");
const errored = (): string => errorSpy.mock.calls.map((a) => a.join(" ")).join("\n");

async function zerogpu(...args: string[]): Promise<void> {
  await buildProgram().parseAsync(["node", "zerogpu", ...args]);
}

beforeEach(() => {
  tmpHome = mkdtempSync(join(tmpdir(), "zerogpu-model-cmd-test-"));
  originalHome = process.env["HOME"];
  originalApiKey = process.env["ZEROGPU_API_KEY"];
  process.env["HOME"] = tmpHome;
  process.env["ZEROGPU_API_KEY"] = "zgpu-api-test";
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  vi.spyOn(process, "exit").mockImplementation((code) => {
    throw new Error(`exit ${code}`);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (originalHome === undefined) delete process.env["HOME"];
  else process.env["HOME"] = originalHome;
  if (originalApiKey === undefined) delete process.env["ZEROGPU_API_KEY"];
  else process.env["ZEROGPU_API_KEY"] = originalApiKey;
  rmSync(tmpHome, { recursive: true, force: true });
});

describe("chat default", () => {
  it("routes to deepseek-v4.1-flash when no --model is given", async () => {
    respondWith({
      output: [{ type: "message", content: [{ type: "output_text", text: "hi" }] }],
    });
    await zerogpu("chat", "hello");
    expect(sent().body["model"]).toBe("deepseek-v4.1-flash");
  });

  it("does not accept unlimited-ocr, which is a document parser", async () => {
    await expect(zerogpu("chat", "hello", "-m", "unlimited-ocr")).rejects.toThrow("exit 1");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("summarize_20b", () => {
  it("posts gpt-oss-20b to Chat Completions with a system prompt and max_tokens", async () => {
    respondWith({
      choices: [{ message: { content: "Short." } }],
      usage: { prompt_tokens: 50, completion_tokens: 5 },
    });
    await zerogpu("summarize_20b", "A long passage.", "--max-tokens", "64");
    const { url, body } = sent();
    expect(url).toBe(CHAT_COMPLETIONS_ENDPOINT);
    expect(body["model"]).toBe("gpt-oss-20b");
    expect(body["max_tokens"]).toBe(64);
    const messages = body["messages"] as Array<{ role: string; content: string }>;
    expect(messages[0]?.role).toBe("system");
    expect(messages[1]).toEqual({ role: "user", content: "A long passage." });
    expect(printed()).toBe("Short.");
    expect(readSavings().byModel["gpt-oss-20b"]?.requests).toBe(1);
  });
});

describe("decide_d1", () => {
  it("posts d1.2 to /v1/systemone and prints the answers", async () => {
    const answers = { is_spam: { type: "noul", noul: 0.91 } };
    respondWith({
      model: "d1.2",
      answers,
      usage: { input_tokens: 30, output_tokens: 0, total_tokens: 30 },
    });
    await zerogpu("decide_d1", "WIN A FREE CRUISE", "-q", '{"is_spam":{"type":"noul"}}');
    const { url, body } = sent();
    expect(url).toBe(SYSTEMONE_ENDPOINT);
    expect(body).toEqual({
      model: "d1.2",
      state: "WIN A FREE CRUISE",
      questions: { is_spam: { type: "noul" } },
    });
    expect(JSON.parse(printed())).toEqual(answers);
    expect(readSavings().byModel["d1.2"]?.tokens).toBe(30);
  });

  it("sends a JSON state as an object with --json-state", async () => {
    respondWith({ answers: {} });
    await zerogpu("decide_d1", '{"ticket":"refund"}', "--json-state", "-q", '{"a":{"type":"noul"}}');
    expect(sent().body["state"]).toEqual({ ticket: "refund" });
  });

  it("rejects more than 16 questions before calling the API", async () => {
    const questions = Object.fromEntries(
      Array.from({ length: 17 }, (_, i) => [`q${i}`, { type: "noul" }]),
    );
    await expect(
      zerogpu("decide_d1", "text", "-q", JSON.stringify(questions)),
    ).rejects.toThrow("exit 1");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("parse_document", () => {
  it("sends an https URL as a file part and reports the per-page cost", async () => {
    respondWith({
      choices: [{ message: { content: "# Invoice" } }],
      usage: { prompt_tokens: 0, completion_tokens: 0, pages_processed: 3 },
    });
    await zerogpu("parse_document", "https://example.com/invoice.pdf");
    const { url, init, body } = sent();
    expect(url).toBe(CHAT_COMPLETIONS_ENDPOINT);
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(body).toEqual({
      model: "unlimited-ocr",
      messages: [
        {
          role: "user",
          content: [{ type: "file", file: { file_data: "https://example.com/invoice.pdf" } }],
        },
      ],
    });
    expect(printed()).toBe("# Invoice");
    expect(errored()).toContain("3 pages parsed · $0.003");
    // Per-page billing: no per-token savings are recorded.
    expect(readSavings().totalRequests).toBe(0);
  });

  it("inlines a local file as base64 with its filename", async () => {
    const path = join(tmpHome, "scan.png");
    writeFileSync(path, Buffer.from("fake-png"));
    respondWith({ choices: [{ message: { content: "text" } }] });
    await zerogpu("parse_document", path);
    const messages = sent().body["messages"] as Array<{
      content: Array<{ file: { filename?: string; file_data: string } }>;
    }>;
    expect(messages[0]?.content[0]?.file).toEqual({
      filename: "scan.png",
      file_data: Buffer.from("fake-png").toString("base64"),
    });
  });

  it("refuses a plain http URL", async () => {
    await expect(zerogpu("parse_document", "http://example.com/a.pdf")).rejects.toThrow("exit 1");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("synthesize_speech_chatterbox", () => {
  it("posts chatterbox to /v1/audio/speech and writes the audio", async () => {
    const out = join(tmpHome, "out.wav");
    respondWith(new Uint8Array([1, 2, 3]), {
      status: 200,
      headers: { "x-audio-duration-seconds": "2" },
    });
    await zerogpu("synthesize_speech_chatterbox", "[happy] Hello.", "-o", out, "-f", "wav");
    const { url, body } = sent();
    expect(url).toBe(SPEECH_ENDPOINT);
    expect(body).toEqual({ model: "chatterbox", input: "[happy] Hello.", response_format: "wav" });
    expect([...readFileSync(out)]).toEqual([1, 2, 3]);
    expect(printed()).toContain("2 s of audio");
  });

  it("sends multipart form data when cloning a voice", async () => {
    const sample = join(tmpHome, "voice.wav");
    writeFileSync(sample, Buffer.from("riff"));
    respondWith(new Uint8Array([9]));
    await zerogpu(
      "synthesize_speech_chatterbox", "Hi", "-o", join(tmpHome, "s.mp3"), "--voice-sample", sample,
    );
    const form = sent().init.body as FormData;
    expect(form).toBeInstanceOf(FormData);
    expect(form.get("model")).toBe("chatterbox");
    expect(form.get("voice_sample")).toBeInstanceOf(Blob);
  });
});
