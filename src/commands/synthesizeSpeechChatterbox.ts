import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { Command } from "commander";
import { fail, requireApiKey, resolveInput } from "../lib/request.js";

export const SPEECH_ENDPOINT = "https://api.zerogpu.ai/v1/audio/speech";

const MODEL = "chatterbox";

const MAX_INPUT_CHARS = 2000;

const FORMATS = ["mp3", "wav", "opus", "aac", "flac", "pcm"];

export function registerSynthesizeSpeechChatterboxCommand(program: Command): void {
  program
    .command("synthesize_speech_chatterbox [text]")
    .alias("synthesize-speech-chatterbox")
    .description(
      "Speak text with chatterbox (0.5B), optionally cloning a voice zero-shot from a 6–30 s reference clip, and write the audio to a file. Inline tags such as [dramatic] or [happy] steer delivery. Reads text from stdin when no argument is given. Billed per second of audio.",
    )
    .option("-o, --output <file>", "Where to write the audio.", "speech.mp3")
    .option("-f, --format <format>", `Audio format: ${FORMATS.join(", ")}.`, "mp3")
    .option(
      "--voice-sample <file>",
      "Reference clip to clone (mp3, m4a, wav, flac, ogg, webm, or mp4; up to 10 MB).",
    )
    .action(
      async (
        text: string | undefined,
        opts: { output: string; format: string; voiceSample?: string },
      ) => {
        const apiKey = requireApiKey();
        const input = await resolveInput(text);
        if (input.length > MAX_INPUT_CHARS) {
          fail(`Input is ${input.length} characters; chatterbox accepts up to ${MAX_INPUT_CHARS}.`);
        }
        if (!FORMATS.includes(opts.format)) {
          fail(`Unknown format '${opts.format}'. Use one of: ${FORMATS.join(", ")}.`);
        }

        let init: RequestInit;
        if (opts.voiceSample) {
          // Voice cloning takes multipart/form-data with the clip as a file.
          let sample: Buffer;
          try {
            sample = readFileSync(opts.voiceSample);
          } catch {
            fail(`Cannot read voice sample '${opts.voiceSample}'.`);
          }
          const form = new FormData();
          form.set("model", MODEL);
          form.set("input", input);
          form.set("response_format", opts.format);
          form.set("voice_sample", new Blob([sample]), basename(opts.voiceSample));
          init = { method: "POST", headers: { "x-api-key": apiKey }, body: form };
        } else {
          init = {
            method: "POST",
            headers: { "content-type": "application/json", "x-api-key": apiKey },
            body: JSON.stringify({ model: MODEL, input, response_format: opts.format }),
          };
        }

        let response: Response;
        try {
          response = await fetch(SPEECH_ENDPOINT, init);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          fail(`Request failed: ${message}`);
        }

        if (!response.ok) {
          const errBody = await response.text();
          fail(`Request failed with status ${response.status}.`, ...(errBody ? [errBody] : []));
        }

        writeFileSync(opts.output, Buffer.from(await response.arrayBuffer()));

        const seconds = response.headers.get("x-audio-duration-seconds");
        console.log(
          `Wrote ${opts.output}${seconds ? ` (${seconds} s of audio)` : ""}.`,
        );
      },
    );
}
