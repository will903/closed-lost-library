// Run the production build in a disposable directory, never against a running library.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { access, copyFile, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { checkLibrary } from "./check-library.mjs";

await access(".next/BUILD_ID");
const dir = await mkdtemp(join(tmpdir(), "closed-lost-check-"));
const captures = process.argv.includes("--capture")
  ? await mkdtemp(join(tmpdir(), "closed-lost-screens-"))
  : undefined;
let server, browser;
try {
  for (const name of ["node_modules", ".next"])
    await symlink(resolve(name), join(dir, name), "junction");
  await copyFile("package.json", join(dir, "package.json"));
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "0"],
    {
      cwd: dir,
      stdio: ["ignore", "pipe", "inherit"],
      env: {
        ...process.env,
        CODEX_API_KEY: "",
        NEXT_TELEMETRY_DISABLED: "1",
        NODE_ENV: "production",
        NO_COLOR: "1",
      },
    },
  );
  const origin = await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error("Local server startup timed out")),
      30000,
    );
    timer.unref();
    let output = "";
    server.on("error", reject);
    server.once("exit", () => reject(Error("Local server stopped")));
    server.stdout.on("data", (data) => {
      output += data;
      const url = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (url && output.includes("Ready in")) {
        clearTimeout(timer);
        resolve(url);
      }
    });
  });
  browser = await chromium.launch({
    channel: "chrome",
    args: ["--disable-background-networking"],
  });
  for (const width of [1360, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      serviceWorkers: "block",
      reducedMotion: "reduce",
    });
    try {
      await checkLibrary(
        context,
        origin,
        join(dir, ".local", "library.sqlite"),
        width,
        captures,
      );
      console.log(
        "PASS",
        width,
        "px — consent, sync, evidence, edits, uploads, reset",
      );
    } finally {
      await context.close();
    }
  }
  if (captures) console.log("Saved fictional screenshots in", captures);
} finally {
  await browser?.close();
  if (server?.pid && server.exitCode === null && !server.signalCode) {
    const stopped = once(server, "exit");
    server.kill();
    await stopped;
  }
  await rm(dir, { recursive: true, force: true });
}
