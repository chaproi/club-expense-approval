import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer, type Server } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";

async function listen(server: Server) {
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return address.port;
}

async function fixture(mode: "maintenance" | "normal", databaseUrl = true) {
  let connectionAttempts = 0;
  // A local TCP peer rejects every connection: no PostgreSQL server or real DB.
  const unavailableDatabase = createServer(socket => {
    connectionAttempts++;
    socket.destroy();
  });
  const databasePort = await listen(unavailableDatabase);
  const reservation = createServer();
  const port = await listen(reservation);
  await new Promise<void>(resolve => reservation.close(() => resolve()));
  const env = { ...process.env };
  for (const name of ["DATABASE_URL", "TEST_DATABASE_URL", "NODE_OPTIONS", "MAINTENANCE_MODE"])
    delete env[name];
  Object.assign(env, {
    APP_ORIGIN: `http://127.0.0.1:${port}`,
    PORT: String(port),
    MAINTENANCE_MODE: String(mode === "maintenance"),
  });
  if (databaseUrl)
    env.DATABASE_URL = `postgresql://synthetic:synthetic@127.0.0.1:${databasePort}/unavailable?connect_timeout=1&pool_timeout=1`;
  const child = spawn(process.execPath, ["--import", "tsx", "server/src/index.ts"], {
    env, stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "", stderr = "";
  child.stdout.on("data", chunk => { stdout += String(chunk); });
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  const closed = once(child, "close").then(([code, signal]) => ({ code, signal }));
  const url = `http://127.0.0.1:${port}`;
  return {
    child, closed, url,
    attempts: () => connectionAttempts,
    output: () => ({ stdout, initializationError: /PrismaClientInitializationError/.test(stderr) }),
    async stop() {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
      await Promise.race([closed, delay(5000).then(() => {
        child.kill("SIGKILL");
        throw new Error("Startup child did not terminate");
      })]);
      await new Promise<void>(resolve => unavailableDatabase.close(() => resolve()));
    },
  };
}

async function waitForHttp(f: Awaited<ReturnType<typeof fixture>>) {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    assert.equal(f.child.exitCode, null, "Startup exited before HTTP was available (raw stderr omitted)");
    try { return await fetch(f.url + "/api/auth/me", { signal: AbortSignal.timeout(300) }); }
    catch { await delay(50); }
  }
  assert.fail("Maintenance startup never exposed HTTP");
}

for (const hasUrl of [true, false]) {
  test(`STARTUP-MAINT: real entrypoint serves maintenance without DB access (${hasUrl ? "unreachable URL" : "no URL"})`, { timeout: 15000 }, async () => {
    const f = await fixture("maintenance", hasUrl);
    try {
      const first = await waitForHttp(f);
      assert.equal(first.status, 503);
      await first.arrayBuffer();
      for (const [path, method] of [
        ["/", "GET"], ["/api/auth/me", "GET"], ["/api/auth/login", "POST"],
        ["/api/auth/logout", "POST"], ["/api/expense-requests", "GET"],
        ["/api/expense-requests", "POST"], ["/api/expense-requests/synthetic/decision", "POST"],
      ]) {
        const response = await fetch(f.url + path, { method });
        assert.equal(response.status, 503, `${method} ${path}`);
        assert.equal(response.headers.get("retry-after"), "60");
        assert.equal(response.headers.get("cache-control"), "no-store");
        assert.match(response.headers.get("content-type")!, /application\/json/);
        assert.equal(response.headers.get("set-cookie"), null);
        assert.equal((await response.json()).error.code, "MAINTENANCE");
      }
      assert.equal(f.attempts(), 0, "Maintenance must not even connect to the DB peer");
      f.child.kill("SIGTERM");
      const exit = await f.closed;
      // Windows TerminateProcess cannot deliver a catchable POSIX signal.
      // Hosted Linux CI additionally proves the actual graceful SIGTERM handler.
      if (process.platform !== "win32") assert.equal(exit.code, 0);
      assert.equal(f.attempts(), 0, "Maintenance shutdown must not access DB either");
    } finally { await f.stop(); }
  });
}

test("STARTUP-NORMAL: unreachable DB fails before real entrypoint exposes HTTP", { timeout: 15000 }, async () => {
  const f = await fixture("normal");
  try {
    let exposedHttp = false;
    const deadline = Date.now() + 8000;
    while (f.child.exitCode === null && Date.now() < deadline) {
      try {
        const response = await fetch(f.url, { signal: AbortSignal.timeout(200) });
        await response.arrayBuffer();
        exposedHttp = true;
      } catch { /* Connection refused is expected before startup completes. */ }
      await delay(40);
    }
    assert.notEqual(f.child.exitCode, null, "Normal startup must terminate on DB failure");
    const exit = await f.closed;
    assert.notEqual(exit.code, 0);
    assert.equal(exposedHttp, false, "Normal mode must never serve before its DB guards pass");
    assert.ok(f.attempts() > 0, "Normal mode must try the configured DB connection");
    assert.equal(f.output().initializationError, true);
    assert.doesNotMatch(f.output().stdout, /API listening/);
  } finally { await f.stop(); }
});
