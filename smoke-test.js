const http = require("http");
const { spawn } = require("child_process");

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;
const CHECKS = [
  { path: "/api/health", type: "json" },
  { path: "/in.html", type: "html" },
  { path: "/purchase.html", type: "html" },
  { path: "/google-pay.html", type: "html" },
  { path: "/phonepe.html", type: "html" },
  { path: "/order-accepted.html", type: "html" }
];

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function request(pathname) {
  return new Promise((resolve, reject) => {
    const req = http.get(BASE_URL + pathname, res => {
      let body = "";

      res.setEncoding("utf8");
      res.on("data", chunk => {
        body += chunk;
      });
      res.on("end", () => {
        resolve({ statusCode: res.statusCode, body });
      });
    });

    req.setTimeout(3000, () => {
      req.destroy(new Error(`Timed out requesting ${pathname}`));
    });
    req.on("error", reject);
  });
}

async function waitForServer() {
  const deadline = Date.now() + 10000;

  while (Date.now() < deadline) {
    try {
      const response = await request("/api/health");
      if (response.statusCode === 200) {
        return;
      }
    } catch (error) {
      await wait(250);
    }
  }

  throw new Error("Server did not become ready on the smoke-test port.");
}

async function runChecks() {
  for (const check of CHECKS) {
    const response = await request(check.path);

    if (response.statusCode !== 200) {
      throw new Error(`${check.path} returned HTTP ${response.statusCode}`);
    }

    if (check.type === "json") {
      const data = JSON.parse(response.body);
      if (!data.ok) {
        throw new Error(`${check.path} returned ok=false`);
      }
    }

    if (check.type === "html" && !response.body.includes("<!DOCTYPE html>")) {
      throw new Error(`${check.path} did not return an HTML page`);
    }

    console.log(`OK ${check.path}`);
  }
}

async function main() {
  const server = spawn(process.execPath, ["server.js"], {
    cwd: __dirname,
    env: { ...process.env, PORT: String(PORT) },
    stdio: ["ignore", "pipe", "pipe"]
  });

  let output = "";
  server.stdout.on("data", chunk => {
    output += chunk.toString();
  });
  server.stderr.on("data", chunk => {
    output += chunk.toString();
  });

  try {
    await waitForServer();
    await runChecks();
    console.log(`Smoke test passed at ${BASE_URL}`);
  } catch (error) {
    if (output.trim()) {
      console.error(output.trim());
    }

    throw error;
  } finally {
    server.kill();
  }
}

main().catch(error => {
  console.error(`Smoke test failed: ${error.message}`);
  process.exit(1);
});
