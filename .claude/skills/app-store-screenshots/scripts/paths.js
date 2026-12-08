const os = require("os");
const path = require("path");
const fs = require("fs");

const REPO = path.resolve(__dirname, "../../../..");
const CACHE = path.join(os.homedir(), "Library/Caches/lpm-app-store-shots");
const SRC = path.join(CACHE, "src");
const PRODUCTS = path.join(CACHE, "dd/Build/Products");
const PHONE_APP = { path: path.join(PRODUCTS, "Release-iphonesimulator/LpmMobile.app"), bundle: "cx.lpm.mobile" };
const WATCH_APP = { path: path.join(PRODUCTS, "Release-watchsimulator/LpmWatch.app"), bundle: "cx.lpm.mobile.watchkitapp" };
const CONFIG = path.resolve(__dirname, "../shots.json");

fs.mkdirSync(CACHE, { recursive: true });

function config() {
  const c = JSON.parse(fs.readFileSync(CONFIG, "utf8"));
  c.outDir = c.outDir.replace(/^~/, os.homedir());
  return c;
}

function appVersion() {
  const yml = fs.readFileSync(path.join(REPO, "mobile/ios/project.yml"), "utf8");
  const m = yml.match(/MARKETING_VERSION:\s*"([^"]+)"/);
  if (!m) throw new Error("MARKETING_VERSION not found in mobile/ios/project.yml");
  return m[1];
}

module.exports = { REPO, CACHE, SRC, PHONE_APP, WATCH_APP, CONFIG, config, appVersion };
