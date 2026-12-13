// 把 src/ 拼成一个可直接粘贴到 Cloudflare 的单文件：dist/worker.js
// 用法：node build.mjs
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const dir = path.dirname(fileURLToPath(import.meta.url));
const rd = (p) => fs.readFileSync(path.join(dir, p), "utf8");
const asset = (f) => {
  const s = rd(`src/ui/${f}`);
  return JSON.stringify(f.endsWith(".json") ? JSON.parse(s) : s);
};
const app = rd("src/app.js").replace(/__ASSET__\("([\w.-]+)"\)/g, (_, f) => asset(f));
if (/__ASSET__/.test(app)) throw new Error("未替换的资源占位符");
fs.mkdirSync(path.join(dir, "dist"), { recursive: true });
fs.writeFileSync(path.join(dir, "dist/worker.js"), rd("src/_vendor.js") + app);
console.log("dist/worker.js", fs.statSync(path.join(dir, "dist/worker.js")).size, "bytes");
