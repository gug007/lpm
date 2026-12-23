#!/usr/bin/env node
// Stage Microsoft's console host for a Windows build: conpty.dll and
// OpenConsole.exe, from the NuGet package Microsoft publishes for apps to ship
// (MIT, built from github.com/microsoft/terminal), into
// src-tauri/binaries/conpty, where tauri.windows.conf.json picks them up as the
// `conpty` folder beside the app. Any other target stages nothing.
//
// Windows 10's own console host keeps a program's mouse requests to itself, so
// a full-screen agent in a terminal never gets a click, a wheel turn or a drag
// (src-tauri/src/conptyhost.rs).
//
// The package is pinned by version and SHA-256, and kept in target/sidecars so
// only the first build downloads it. To move to a newer one, change both.
//
// Target triple (first match wins): the first argument, $LPM_CLI_TARGET, the
// host triple.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { stageSidecar } from "./stage-sidecar.mjs";

const VERSION = "1.25.261218001";
const SHA256 = "86e2d70f26646b6d717471d31d3c66651de9c2d96fd3e893a798e1682c9054ed";
const PACKAGE = "microsoft.windows.console.conpty";
const URL = `https://api.nuget.org/v3-flatcontainer/${PACKAGE}/${VERSION}/${PACKAGE}.${VERSION}.nupkg`;
const LICENSE = `conpty.dll and OpenConsole.exe are Microsoft's, from the NuGet package
Microsoft.Windows.Console.ConPTY ${VERSION} (https://github.com/microsoft/terminal).

MIT License

Copyright (c) Microsoft Corporation. All rights reserved.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tauriDir = join(repoRoot, "desktop", "frontend", "src-tauri");
const destDir = join(tauriDir, "binaries", "conpty");
const cacheDir = join(tauriDir, "target", "sidecars", `conpty-${VERSION}`);

function fail(message) {
  console.error(`stage-conpty: ${message}`);
  process.exit(1);
}

function hostTriple() {
  const out = spawnSync("rustc", ["--print", "host-tuple"], { encoding: "utf8" });
  const triple = out.status === 0 ? out.stdout.trim() : "";
  if (!triple) fail("could not read the host triple from `rustc --print host-tuple`");
  return triple;
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function nupkg() {
  const cached = join(cacheDir, "package.nupkg");
  if (existsSync(cached)) {
    const bytes = readFileSync(cached);
    if (sha256(bytes) === SHA256) return bytes;
  }
  console.log(`stage-conpty: downloading ${URL}`);
  const response = await fetch(URL).catch((error) => fail(`could not download ${URL}: ${error.message}`));
  if (!response.ok) fail(`could not download ${URL}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const got = sha256(bytes);
  if (got !== SHA256) fail(`${URL} has SHA-256 ${got}, expected ${SHA256}`);
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(cached, bytes);
  return bytes;
}

// A .nupkg is a zip. Read the one entry asked for out of its central directory.
function unzip(zip, name) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) fail("the package is not a zip");
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(at) !== 0x02014b50) break;
    const method = zip.readUInt16LE(at + 10);
    const packed = zip.readUInt32LE(at + 20);
    const size = zip.readUInt32LE(at + 24);
    const nameLength = zip.readUInt16LE(at + 28);
    const skip = zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    const local = zip.readUInt32LE(at + 42);
    const entry = zip.toString("utf8", at + 46, at + 46 + nameLength);
    at += 46 + nameLength + skip;
    if (entry !== name) continue;
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = zip.subarray(start, start + packed);
    const bytes = method === 0 ? Buffer.from(data) : method === 8 ? inflateRawSync(data) : null;
    if (!bytes || bytes.length !== size) fail(`could not unpack ${name}`);
    return bytes;
  }
  fail(`the package has no ${name}`);
}

const target = process.argv[2] || process.env.LPM_CLI_TARGET || hostTriple();
if (!target.includes("windows")) process.exit(0);
const arch = target.startsWith("x86_64") ? "x64" : target.startsWith("aarch64") ? "arm64" : null;
if (!arch) fail(`no console host for ${target}`);

const files = {
  "conpty.dll": `runtimes/win-${arch}/native/conpty.dll`,
  "OpenConsole.exe": `build/native/runtimes/${arch}/OpenConsole.exe`,
};
const zip = await nupkg();
mkdirSync(join(cacheDir, arch), { recursive: true });
for (const [name, entry] of Object.entries(files)) {
  const unpacked = join(cacheDir, arch, name);
  if (!existsSync(unpacked)) writeFileSync(unpacked, unzip(zip, entry));
  const staged = stageSidecar(unpacked, join(destDir, name));
  console.log(`stage-conpty: ${staged ? "staged" : "unchanged"} ${join(destDir, name)}`);
}
const license = join(cacheDir, "LICENSE.txt");
writeFileSync(license, LICENSE);
stageSidecar(license, join(destDir, "LICENSE.txt"));
