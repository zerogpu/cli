import { Command } from "commander";
import { fail, postJson, printJson, requireApiKey, resolveInput } from "../lib/request.js";
import { recordAndMaybeNotify } from "../lib/savings.js";

export const SYSTEMONE_ENDPOINT = "https://api.zerogpu.ai/v1/systemone";

const MODEL = "d1.2";

const MAX_QUESTIONS = 16;

interface SystemOneResponse {
  model?: string;
  answers?: Record<string, unknown>;
  usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number };
}

function parseQuestions(value: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    fail(`Invalid --questions JSON: ${message}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    fail("--questions must be a JSON object mapping each question name to its question.");
  }
  const count = Object.keys(parsed).length;
  if (count < 1 || count > MAX_QUESTIONS) {
    fail(`--questions must hold between 1 and ${MAX_QUESTIONS} questions (got ${count}).`);
  }
  return parsed as Record<string, unknown>;
}

// `state` is a string, or — with --json-state — an object or array the
// backend reads as its JSON.
function parseState(input: string, asJson: boolean | undefined): unknown {
  if (!asJson) return input;
  try {
    return JSON.parse(input);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    fail(`Invalid state JSON: ${message}`);
  }
}

export function registerDecideD1Command(program: Command): void {
  program
    .command("decide_d1 [state]")
    .alias("decide-d1")
    .description(
      "Ask d1.2 up to 16 named yes/no (noul), choice, or score questions about one piece of content, on /v1/systemone — the only endpoint d1.2 serves. Reads the content from stdin when no argument is given.",
    )
    .requiredOption(
      "-q, --questions <json>",
      'JSON object of named questions, e.g. \'{"is_spam":{"type":"noul"}}\'. Types: noul, choice (criteria: {option: description}), score (criteria: [level 0, level 1, ...]).',
    )
    .option("--json-state", "Parse the content as JSON and send it as an object or array.")
    .action(
      async (
        state: string | undefined,
        opts: { questions: string; jsonState?: boolean },
      ) => {
        const apiKey = requireApiKey();
        const questions = parseQuestions(opts.questions);
        const input = await resolveInput(state);

        const data = (await postJson(SYSTEMONE_ENDPOINT, apiKey, {
          model: MODEL,
          state: parseState(input, opts.jsonState),
          questions,
        })) as SystemOneResponse;

        if (!data.answers) {
          fail("Response did not contain any answers.", JSON.stringify(data, null, 2));
        }

        printJson(data.answers);

        // System One bills input only and already uses Responses token names.
        recordAndMaybeNotify({ model: MODEL, usage: data.usage });
      },
    );
}
