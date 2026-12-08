import { spawn } from "node:child_process";
import http from "node:http";
import path from "node:path";

const nextBin = path.resolve(process.cwd(), "node_modules/next/dist/bin/next");
const extraArgs = process.argv.slice(2);

const env = {
  ...process.env,
  ...(process.stdout.isTTY && !process.env.FORCE_COLOR ? { FORCE_COLOR: "1" } : {}),
};

const child = spawn(process.execPath, [nextBin, "dev", ...extraArgs], {
  stdio: ["inherit", "pipe", "pipe"],
  env,
});

let detectedUrl = null;
let serverReady = false;
let browserOpened = false;
let childExited = false;
let probeTimer = null;

function stripAnsi(text) {
  return text.replace(/\x1B\[[0-9;]*m/g, "");
}

function openInChrome(url) {
  if (browserOpened || process.env.BROWSER === "none") return;
  browserOpened = true;

  if (process.platform === "win32") {
    const chrome = spawn("cmd", ["/c", "start", "", "chrome", url], {
      stdio: "ignore",
      windowsHide: true,
    });
    chrome.on("exit", (code) => {
      if (code !== 0) {
        spawn("cmd", ["/c", "start", "", url], {
          stdio: "ignore",
          windowsHide: true,
        });
      }
    });
    return;
  }

  if (process.platform === "darwin") {
    const chrome = spawn("open", ["-a", "Google Chrome", url], { stdio: "ignore" });
    chrome.on("exit", (code) => {
      if (code !== 0) {
        spawn("open", [url], { stdio: "ignore" });
      }
    });
    return;
  }

  const chrome = spawn("google-chrome", [url], { stdio: "ignore" });
  chrome.on("error", () => {
    spawn("xdg-open", [url], { stdio: "ignore" });
  });
}

function waitAndOpen(url) {
  let attempts = 0;
  const maxAttempts = 40;

  const probe = () => {
    if (browserOpened || childExited) return;
    attempts += 1;
    const req = http.get(url, (res) => {
      res.resume();
      openInChrome(url);
    });
    req.on("error", () => {
      if (attempts < maxAttempts && !childExited) {
        probeTimer = setTimeout(probe, 250);
      }
    });
    req.setTimeout(1000, () => {
      req.destroy();
    });
  };

  probe();
}

child.stdout.on("data", (chunk) => {
  process.stdout.write(chunk);
  if (browserOpened) return;

  const clean = stripAnsi(chunk.toString("utf8"));
  const urlMatch = clean.match(/https?:\/\/(?:localhost|127\.0\.0\.1):\d+/);
  if (urlMatch && !detectedUrl) {
    detectedUrl = urlMatch[0];
  }
  if (clean.includes("Ready in")) {
    serverReady = true;
  }
  if (detectedUrl && serverReady) {
    waitAndOpen(detectedUrl);
  }
});

child.stderr.on("data", (chunk) => {
  process.stderr.write(chunk);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (!child.killed) {
      child.kill(signal);
    }
  });
}

child.on("exit", (code, signal) => {
  childExited = true;
  if (probeTimer) {
    clearTimeout(probeTimer);
  }
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
