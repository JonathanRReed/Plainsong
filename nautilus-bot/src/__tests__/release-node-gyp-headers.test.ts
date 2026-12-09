import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const run = promisify(execFile);

describe("node-gyp with the tar 8 override", () => {
  it("downloads and unpacks Node headers", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "plainsong-gyp-"));
    const name = "node-v99.0.0";
    fs.mkdirSync(path.join(root, name, "include", "node"), { recursive: true });
    fs.writeFileSync(path.join(root, name, "include", "node", "node.h"), "#define PROBE 1\n");
    const archive = path.join(root, "headers.tar.gz");
    await run("tar", ["-czf", archive, "-C", root, name]);
    const body = fs.readFileSync(archive);
    const sum = createHash("sha256").update(body).digest("hex");
    const server = createServer((request, response) => {
      response.end(request.url?.endsWith("SHASUMS256.txt") ? `${sum}  ${name}-headers.tar.gz\n` : body);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as { port: number };
    const devdir = path.join(root, "devdir");
    try {
      await run("node", [
        "node_modules/node-gyp/bin/node-gyp.js",
        "install",
        "--target=99.0.0",
        `--dist-url=http://127.0.0.1:${port}`,
        `--devdir=${devdir}`,
      ], { env: { ...process.env, npm_config_proxy: "", npm_config_https_proxy: "", http_proxy: "", HTTP_PROXY: "" } });
      expect(fs.readFileSync(path.join(devdir, "99.0.0", "include", "node", "node.h"), "utf8")).toContain("PROBE");
      expect(fs.readdirSync(path.join(devdir, "99.0.0")).filter((file) => file.endsWith(".tgz"))).toEqual([]);
    } finally {
      server.close();
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});
