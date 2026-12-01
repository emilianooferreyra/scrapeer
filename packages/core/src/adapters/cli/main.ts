import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import process from "node:process";
import { createScrapeer } from "../../service";
import { run } from "./cli";

// User keys (SCRAPEER_YOUTUBE_API_KEY) may live in a .env in the working directory, like the
// player's; variables already set win. No .env is fine: links that need no key still work.
try {
  process.loadEnvFile(".env");
} catch (error) {
  // No .env is fine; one that exists but cannot be read must not fail silently.
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  if (code !== "ENOENT") {
    const reason = typeof code === "string" ? code : "unreadable";
    process.stderr.write(`scrapeer: could not read .env (${reason}); its keys are ignored.\n`);
  }
}

/** Entry point: `pnpm scrapeer resolve <url>`. */
process.exitCode = await run(
  process.argv.slice(2),
  {
    stdout: (text) => void process.stdout.write(text),
    stderr: (text) => void process.stderr.write(text),
    writeFile: async (path, text) => {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, text, "utf8");
    },
  },
  createScrapeer(),
);
