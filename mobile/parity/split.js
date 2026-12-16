// Runs the flows in parts, each on whichever computer lpm finds free first
// (`lpm exec --on any`) or on the ones asked for, and gathers what they wrote in
// one folder.
const fs = require("fs");
const path = require("path");
const readline = require("readline");
const { spawn } = require("child_process");

const ROOT = path.resolve(__dirname, "../..");
const OUT = path.join(__dirname, "out");

// Part "2/6" of `flows`. Neighbours, often alike in length, go to different parts.
function part(flows, spec) {
  const [, n, of] = (/^(\d+)\/(\d+)$/.exec(spec) || []).map(Number);
  if (!n || n > of) throw new Error(`--part takes a part such as 2/6, not ${spec}`);
  return flows.filter((_, i) => i % of === n - 1);
}

// The folders with results in `dir`: itself, or one for each part.
function runDirs(dir) {
  const ran = (d) => ["ios", "android"].some((p) => fs.existsSync(path.join(d, p)));
  if (ran(dir) || !fs.existsSync(dir)) return [dir];
  return fs.readdirSync(dir).map((e) => path.join(dir, e)).filter(ran);
}

function gaveResults(dir, only) {
  return (only ? [only] : ["ios", "android"]).every((p) => fs.existsSync(path.join(dir, p, "report.xml")));
}

// Runs `job` and notes in `job.ran` which computer took it.
function runPart(job, flows, { only, prefer }) {
  const { name } = job;
  const rel = path.relative(ROOT, job.dir);
  const args = ["exec", "--on", job.on, ...(prefer && job.on === "any" ? ["--prefer", prefer] : []), "--with-changes",
    "--bring", rel, "--", "node", "mobile/parity/parity.js", "all", "--headless", "--part", name, "--out", rel,
    ...(only ? ["--only", only] : []), ...flows];
  const child = spawn("lpm", args, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] });
  const pipes = [child.stdout, child.stderr];
  for (const pipe of pipes) {
    readline.createInterface({ input: pipe }).on("line", (line) => {
      console.log(`[${name}] ${line}`);
      const there = /^Sending this code to (.+)…$/.exec(line);
      if (there) job.ran = there[1];
      else if (line.startsWith("Running on this computer")) job.ran = "here";
    });
  }
  return new Promise((resolve) => {
    child.on("error", (e) => { console.error(`[${name}] ${e.message}`); resolve(1); });
    // Not "close": an emulator the part left running keeps the pipes open.
    child.on("exit", (code, signal) => setTimeout(() => {
      pipes.forEach((p) => p.destroy());
      resolve(signal ? 1 : code);
    }, 500));
  });
}

// `opts.on` names the computers to use in turn, such as "2021,2021,here" for two
// parts there to each one here.
async function split(count, flows, total, opts) {
  const parts = Math.min(Math.max(count, 1), total);
  const on = opts.on ? opts.on.split(",") : ["any"];
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const jobs = Array.from({ length: parts }, (_, i) => ({
    name: `${i + 1}/${parts}`, dir: path.join(OUT, `${i + 1}-of-${parts}`), on: on[i % on.length],
  }));
  const start = async (job) => { job.code = await runPart(job, flows, opts); };
  await Promise.all(jobs.map(start));
  // A Mac that can't build or boot fails at once, and so takes part after part:
  // those go to another one that ran any, unless the computers were asked for.
  const broken = jobs.filter((j) => !gaveResults(j.dir, opts.only));
  const working = new Set(jobs.filter((j) => !broken.includes(j)).map((j) => j.ran));
  await Promise.all(broken.map((job) => {
    console.log(`[${job.name}] no results, so it runs again`);
    if (!opts.on) job.on = [...working].find((c) => c !== job.ran) || "any";
    return start(job);
  }));
  return { dir: OUT, failed: jobs.some((j) => j.code) };
}

module.exports = { part, runDirs, split };
