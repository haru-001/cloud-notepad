  // src/index.js
  init_modules_watch_stub();
  var import_dayjs2 = __toESM(require_dayjs_min());

  // node_modules/itty-router/dist/itty-router.min.mjs
  init_modules_watch_stub();
  function e({ base: t = "", routes: n = [] } = {}) {
    return { __proto__: new Proxy({}, { get: (e2, a, o) => (e3, ...r) => n.push([a.toUpperCase(), RegExp(`^${(t + e3).replace(/(\/?)\*/g, "($1.*)?").replace(/\/$/, "").replace(/:(\w+)(\?)?(\.)?/g, "$2(?<$1>[^/]+)$2$3").replace(/\.(?=[\w(])/, "\\.").replace(/\)\.\?\(([^\[]+)\[\^/g, "?)\\.?($1(?<=\\.)[^\\.")}/*$`), r]) && o }), routes: n, async handle(e2, ...r) {
      let a, o, t2 = new URL(e2.url);
      e2.query = Object.fromEntries(t2.searchParams);
      for (var [p, s, u] of n)
        if ((p === e2.method || "ALL" === p) && (o = t2.pathname.match(s))) {
          e2.params = o.groups;
          for (var c of u)
            if (void 0 !== (a = await c(e2.proxy || e2, ...r)))
              return a;
        }
    } };
  }

  // src/index.js
  var import_cookie = __toESM(require_cookie());
  var import_cloudflare_worker_jwt2 = __toESM(require_cloudflare_worker_jwt());

  // src/helper.js
  init_modules_watch_stub();
  var import_cloudflare_worker_jwt = __toESM(require_cloudflare_worker_jwt());

  // src/template.js
  var template_exports = {};
  __export(template_exports, {
    Edit: () => Edit,
    NeedPasswd: () => NeedPasswd,
    Page404: () => Page404,
    Share: () => Share
  });
  init_modules_watch_stub();
  var import_dayjs = __toESM(require_dayjs_min());
  var import_relativeTime = __toESM(require_relativeTime());

  // src/constant.js
  init_modules_watch_stub();
  var CDN_PREFIX = "//gcore.jsdelivr.net/gh/s0urcelab/serverless-cloud-notepad@master/static";
  var SALT = SCN_SALT;
  var SECRET = SCN_SECRET;
  var GUARD_PW = typeof SCN_GUARD_PW !== "undefined" ? String(SCN_GUARD_PW) : "";
  var SUPPORTED_LANG = {
    "en": {
      setPW: "Set Password",
      changePW: "Change Password",
      share: "Share",
      lastModified: "Last Modified",
      copy: "Copy",
      emptyPH: "There are many like it, but this one is mine...",
      tipEncrypt: "This Note has been encrypted, please enter password!",
      tip404: "404, Nothing here"
    },
    "zh": {
      setPW: "\u8BBE\u7F6E\u5BC6\u7801",
      changePW: "\u4FEE\u6539\u5BC6\u7801",
      share: "\u5206\u4EAB",
      lastModified: "\u4E0A\u6B21\u4FDD\u5B58",
      copy: "\u590D\u5236",
      emptyPH: "\u770B\u6765\u4F60\u662F\u7B2C\u4E00\u4E2A\u5230\u8FD9\u513F\u7684\u4EBA\uFF0C\u5199\u70B9\u4EC0\u4E48\u5427...",
      tipEncrypt: "\u8FD9\u662F\u4E00\u7BC7\u52A0\u5BC6\u7B14\u8BB0\uFF0C\u4F60\u5FC5\u987B\u5148\u8F93\u5165\u5BC6\u7801",
      tip404: "404\uFF0C\u4F60\u8981\u627E\u7684\u4E1C\u897F\u5E76\u4E0D\u5B58\u5728"
    }
  };

  // src/template.js
  import_dayjs.default.extend(import_relativeTime.default);
  var SWITCHER = (text, open, className = "") => `
<span class="opt-desc">${text}</span>
<label class="opt-switcher ${className}">
  <input type="checkbox" aria-label="${text}" ${open ? "checked" : ""}>
  <span class="slider round"></span>
</label>
`;
  var FOOTER = ({ lang, isEdit, updateAt, pw, mode, share }) => `
    <div class="footer">
        ${isEdit ? `
            <div class="opt">
                <button class="opt-button opt-pw">${pw ? SUPPORTED_LANG[lang].changePW : SUPPORTED_LANG[lang].setPW}</button>
                ${SWITCHER("Markdown", mode === "md", "opt-mode")}
            </div>
            ` : ""}
        ${updateAt ? `<span class="last-modified" data-ts="${updateAt}">${SUPPORTED_LANG[lang].lastModified} ${relTime(updateAt, lang)}</span>` : ""}
    </div>
`;
  var MODAL = (lang) => `
<div class="modal share-modal">
    <div class="modal-mask"></div>
    <div class="modal-content">
        <span class="close-btn" role="button" aria-label="Close">\u00D7</span>
        <div class="modal-body">
            <input type="text" readonly value="" onfocus="this.select()" aria-label="Share link" />
            <button class="opt-button">${SUPPORTED_LANG[lang].copy}</button>
        </div>
    </div>
</div>
`;
  var escapeHTML = (s = "") => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  var UI_CSS = __ASSET__("ui.css");
  var UI_JS = __ASSET__("ui.js");
  var UI_TEXT = __ASSET__("text.json");
  var UI_EXAMPLES = __ASSET__("examples.json");
  var UI_SYMBOLS = __ASSET__("symbols.json");
  var UI_TOOLBAR = __ASSET__("toolbar.json");
  var UI_STARTER = __ASSET__("starter.json");
  var UI_VER = (function (s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); })(UI_CSS + UI_JS);
  var UI_TOPBAR_ACTIONS = __ASSET__("topbar-actions.json");
  var uiLang = (lang) => UI_TEXT[lang] ? lang : "en";
  var TOPBAR = ({ lang, title, ext = {} }) => `
        <div class="topbar">
            <div class="topbar-title"><span class="note-name" title="${escapeHTML(title)}">${escapeHTML(title)}</span><span class="save-status" id="save-status"></span></div>
            ${UI_TOPBAR_ACTIONS[ext.mode === "md" ? "md" : "plain"][uiLang(lang)]}
        </div>
        ${ext.mode === "md" ? UI_TOOLBAR[uiLang(lang)] : ""}`;
  var HTML = ({ lang, title, content, ext = {}, tips, isEdit, showPwPrompt }) => `
<!DOCTYPE html>
<html lang="${lang === "zh" ? "zh-CN" : "en"}">
<head>
    <meta charset="utf-8" />
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#eef1f5" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#141518" media="(prefers-color-scheme: dark)" />
    <title>${escapeHTML(title)} \u2014 Cloud Notepad</title>
    <link href="${CDN_PREFIX}/favicon.ico" rel="shortcut icon" type="image/ico" />
    <link href="${CDN_PREFIX}/css/app.min.css" rel="stylesheet" media="screen" />
    <link rel="preconnect" href="https://gcore.jsdelivr.net" />
    ${ext.mode === "md" || ext.share ? `<link rel="preload" as="script" href="${CDN_PREFIX}/js/purify.min.js" />` : ""}
    ${ext.mode === "md" ? `<link rel="preload" as="script" href="${CDN_PREFIX}/js/marked.min.js" />` : ""}
    <link rel="preload" as="script" href="${CDN_PREFIX}/js/app.min.js" />
    <link rel="stylesheet" id="ui-enhance" href="/_ui/ui.${UI_VER}.css" />
</head>
<body class="${isEdit ? "is-edit" : "is-view"}${ext.mode === "md" ? " is-md" : ""}${isEdit && ext.mode === "md" ? " view-edit" : ""}">
    <script>try{var _g=function(k,v){try{var x=localStorage.getItem(k);return x==null?v:JSON.parse(x)}catch(e){return v}},_t=_g("ui-theme","auto"),_b=document.body;if(_t==="light"||_t==="dark")document.documentElement.setAttribute("data-theme",_t);_b.classList.add("fs-"+_g("ui-fs","m"));if(_g("ui-width","narrow")==="narrow")_b.classList.add("w-narrow");if(_g("ui-font","sans")==="mono")_b.classList.add("font-mono");_b.classList.add("lh-"+_g("ui-lh","normal"));if(_g("ui-typewriter",false))_b.classList.add("typewriter")}catch(e){}<\/script>
    <div class="note-container">
        ${isEdit ? TOPBAR({ lang, title, ext }) : ""}
        <div class="stack">
            <div class="layer_1">
                <div class="layer_2">
                    <div class="layer_3">
                        ${tips ? `<div class="tips">${tips}</div>` : ""}
                        <textarea id="contents" class="contents ${isEdit ? "" : "hide"}" spellcheck="true" autocomplete="off" placeholder="${SUPPORTED_LANG[lang].emptyPH}">${escapeHTML(content)}</textarea>
                        ${tips || isEdit ? "" : `<div id="preview-${ext.mode || "plain"}" class="contents"></div>`}
                        ${isEdit && ext.mode === "md" ? UI_STARTER[uiLang(lang)] : ""}
                    </div>
                </div>
            </div>
        </div>
    </div>
    <div id="loading"></div>
    ${MODAL(lang)}
    ${FOOTER({ ...ext, isEdit, lang })}
    ${isEdit ? `<script>window.__UI=${JSON.stringify({ isEdit: true, isMd: ext.mode === "md", hasUpdate: !!ext.updateAt, updateAt: ext.updateAt || 0, hasPw: !!ext.pw, guardPw: !!GUARD_PW, title, t: UI_TEXT[uiLang(lang)], examples: UI_EXAMPLES[uiLang(lang)], symbols: UI_SYMBOLS[uiLang(lang)] }).replace(/</g, "\\u003c")}<\/script><script src="/_ui/ui.${UI_VER}.js"><\/script>` : ""}
    ${ext.mode === "md" || ext.share ? `<script src="${CDN_PREFIX}/js/purify.min.js"><\/script>` : ""}
    ${ext.mode === "md" ? `<script src="${CDN_PREFIX}/js/marked.min.js"><\/script>` : ""}
    <script src="${CDN_PREFIX}/js/clip.min.js"><\/script>
    <script src="${CDN_PREFIX}/js/app.min.js"><\/script>
    ${showPwPrompt ? `<script>window.__UI=${JSON.stringify({ needPw: true, t: UI_TEXT[uiLang(lang)] }).replace(/</g, "\\u003c")}<\/script><script src="/_ui/ui.${UI_VER}.js"><\/script>` : ""}
</body>
</html>
`;
  var Edit = (data) => HTML({ isEdit: true, ...data });
  var Share = (data) => HTML(data);
  var NeedPasswd = (data) => HTML({ tips: SUPPORTED_LANG[data.lang].tipEncrypt, showPwPrompt: true, ...data });
  var Page404 = (data) => HTML({ tips: SUPPORTED_LANG[data.lang].tip404, ...data });

  // src/helper.js
  var genRandomStr = (n) => {
    const charset = "2345679abcdefghjkmnpqrstwxyz";
    return Array(n).join().split(",").map(() => charset.charAt(Math.floor(Math.random() * charset.length))).join("");
  };
  function returnPage(type, data) {
    return new Response(template_exports[type](data), {
      headers: {
        "content-type": "text/html;charset=UTF-8"
      }
    });
  }
  function returnJSON(code, data, headers = {}) {
    const successTempl = {
      err: 0,
      msg: "ok",
      ...data && { data }
    };
    const errTempl = {
      err: code,
      msg: JSON.stringify(data)
    };
    const ret = code ? errTempl : successTempl;
    return new Response(JSON.stringify(ret), {
      headers: {
        "content-type": "application/json;charset=UTF-8",
        ...headers
      }
    });
  }
  async function MD5(str) {
    const msgUint8 = new TextEncoder().encode(str);
    const hashBuffer = await crypto.subtle.digest("MD5", msgUint8);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  async function saltPw(password) {
    const hashPw = await MD5(password);
    return await MD5(`${hashPw}+${SALT}`);
  }
  var PBKDF2_ITER = 100000;
  var toHex = (b) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
  var fromHex = (h) => new Uint8Array((h.match(/../g) || []).map((x) => parseInt(x, 16)));
  async function pbkdf2(password, salt, iter) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(`${password}+${SALT}`), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256);
    return toHex(bits);
  }
  async function hashPw(password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    return `pbkdf2$${PBKDF2_ITER}$${toHex(salt)}$${await pbkdf2(password, salt, PBKDF2_ITER)}`;
  }
  function safeEq(a, b) {
    if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
    let r = 0;
    for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return r === 0;
  }
  async function verifyPw(password, stored) {
    if (!password || !stored) return { ok: false };
    if (stored.startsWith("pbkdf2$")) {
      const [, iter, salt, hash] = stored.split("$");
      return { ok: safeEq(await pbkdf2(password, fromHex(salt), Number(iter) || PBKDF2_ITER), hash) };
    }
    const ok = safeEq(await saltPw(password), stored);
    return { ok, legacy: ok };
  }
  // ===================== 存储层：D1（未绑定 D1 时退回原来的纯 KV 模式） =====================
  var HIST_MAX = 20;
  var HIST_GAP_KV = 1800, HIST_GAP_DB = 600; // 历史快照间隔（秒）：KV 额度紧张时 30 分钟一份，D1 时 10 分钟一份
  var D1_DAY_LIMIT = 100000; // D1 免费额度：每天写入 10 万行（UTC 0 点重置）
  var HAS_DB = () => typeof DB !== "undefined" && !!DB && typeof DB.prepare === "function";
  var histKey = (path) => `__hist__:${path}`;
  var safeJSON = (s) => { try { const o = JSON.parse(s || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } };
  var dayUTC = () => new Date().toISOString().slice(0, 10);
  var SCHEMA = [
    "CREATE TABLE IF NOT EXISTS notes (path TEXT PRIMARY KEY, content TEXT NOT NULL DEFAULT '', meta TEXT NOT NULL DEFAULT '{}', updated_at INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT NOT NULL, at INTEGER NOT NULL DEFAULT 0, saved INTEGER NOT NULL, tag TEXT, content TEXT NOT NULL)",
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_history_path_saved ON history (path, saved)",
    "CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, writes INTEGER NOT NULL DEFAULT 0)",
    // 后台列表按修改时间排序时走索引，只读需要的几十行，不再整表扫描
    "CREATE INDEX IF NOT EXISTS idx_notes_updated ON notes (updated_at)"
  ];
  // 只缓存「已建好」这个布尔值，不跨请求共享 Promise（Workers 不允许跨请求复用 I/O）
  var schemaReady = false;
  async function ensureSchema() {
    if (schemaReady) return;
    await DB.batch(SCHEMA.map((q) => DB.prepare(q)));
    schemaReady = true;
  }
  // 记录今天 D1 实际写了多少行（读 meta.rows_written），返回今日累计，用于页脚额度仪表
  async function track(results) {
    let n = 0;
    (Array.isArray(results) ? results : [results]).forEach((r) => { n += (r && r.meta && r.meta.rows_written) || 0; });
    if (!n) return null;
    try {
      const r = await DB.prepare("INSERT INTO usage (day, writes) VALUES (?1, ?2) ON CONFLICT(day) DO UPDATE SET writes = writes + ?2 RETURNING writes").bind(dayUTC(), n + 1).first();
      return r ? r.writes : null;
    } catch (e) { return null; }
  }
  async function usageToday() {
    if (!HAS_DB()) return null;
    await ensureSchema();
    const r = await DB.prepare("SELECT writes FROM usage WHERE day = ?1").bind(dayUTC()).first();
    return { used: r ? r.writes : 0, limit: D1_DAY_LIMIT, day: dayUTC() };
  }
  async function kvHist(path) {
    try { const v = await NOTES.get(histKey(path)); const a = v ? JSON.parse(v) : []; return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  async function queryNote(key) {
    if (!HAS_DB()) {
      const r = await NOTES.getWithMetadata(key);
      return { value: r.value || "", metadata: r.metadata || {} };
    }
    await ensureSchema();
    const row = await DB.prepare("SELECT content, meta FROM notes WHERE path = ?1").bind(key).first();
    return row ? { value: row.content || "", metadata: safeJSON(row.meta) } : { value: "", metadata: {} };
  }
  // 写入正文；D1 模式返回今日累计写入行数
  async function putNote(key, value, metadata) {
    if (!HAS_DB()) { await NOTES.put(key, value, { metadata }); return null; }
    await ensureSchema();
    const r = await DB.prepare("INSERT INTO notes (path, content, meta, updated_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(path) DO UPDATE SET content = excluded.content, meta = excluded.meta, updated_at = excluded.updated_at")
      .bind(key, value, JSON.stringify(metadata || {}), Number(metadata && metadata.updateAt) || 0).run();
    return await track(r);
  }
  async function getHist(path) {
    if (!HAS_DB()) return kvHist(path);
    await ensureSchema();
    const { results } = await DB.prepare("SELECT at, saved, tag, content AS t FROM history WHERE path = ?1 ORDER BY saved DESC LIMIT ?2").bind(path, HIST_MAX).all();
    return (results || []).map((h) => ({ at: h.at, saved: h.saved, t: h.t, ...h.tag && { tag: h.tag } }));
  }
  async function lastHistSaved(path) {
    if (!HAS_DB()) { const h = await kvHist(path); return h[0] && h[0].saved || 0; }
    const r = await DB.prepare("SELECT saved FROM history WHERE path = ?1 ORDER BY saved DESC LIMIT 1").bind(path).first();
    return r ? r.saved : 0;
  }
  async function addHist(path, entry) {
    if (!HAS_DB()) {
      const hist = await kvHist(path);
      hist.unshift(entry);
      if (hist.length > HIST_MAX) hist.length = HIST_MAX;
      await NOTES.put(histKey(path), JSON.stringify(hist));
      return;
    }
    await track(await DB.batch([
      DB.prepare("INSERT OR IGNORE INTO history (path, at, saved, tag, content) VALUES (?1, ?2, ?3, ?4, ?5)").bind(path, entry.at, entry.saved, entry.tag || null, entry.t),
      DB.prepare("DELETE FROM history WHERE path = ?1 AND id NOT IN (SELECT id FROM history WHERE path = ?1 ORDER BY saved DESC LIMIT ?2)").bind(path, HIST_MAX)
    ]));
  }
  var ADMIN_HTML = __ASSET__("admin.html");
  var isReserved = (p) => { try { p = decodeURIComponent(p || ""); } catch (e) {} return p.startsWith("__hist__") || p.startsWith("__trash__") || p === "_ui" || p === "haru" || p === "_usage" || p === "_title"; };
  var relTime = (ts, lang) => {
    try {
      const rtf = new Intl.RelativeTimeFormat(lang === "zh" ? "zh-CN" : "en", { numeric: "auto" });
      const d = Math.round(ts - Date.now() / 1e3), a = Math.abs(d);
      if (a < 45) return rtf.format(0, "second");
      if (a < 3600) return rtf.format(Math.round(d / 60), "minute");
      if (a < 86400) return rtf.format(Math.round(d / 3600), "hour");
      if (a < 2592e3) return rtf.format(Math.round(d / 86400), "day");
      if (a < 31536e3) return rtf.format(Math.round(d / 2592e3), "month");
      return rtf.format(Math.round(d / 31536e3), "year");
    } catch (e) { return import_dayjs2.default.unix(ts).fromNow(); }
  };
  async function checkAuth(cookie, path) {
    if (cookie.auth) {
      const valid = await import_cloudflare_worker_jwt.default.verify(cookie.auth, SECRET);
      if (valid) {
        const payload = import_cloudflare_worker_jwt.default.decode(cookie.auth);
        if (payload.path === path) {
          return true;
        }
      }
    }
    return false;
  }
  function getI18n(request) {
    const DEFAULT_LANG = "en";
    const al = request.headers.get("Accept-Language") || DEFAULT_LANG;
    const acceptList = al.split(",").map((lang) => lang.split(";")[0].trim());
    return acceptList.map((lang) => lang.toLowerCase().split("-")[0]).find((lang) => Object.keys(SUPPORTED_LANG).includes(lang)) || DEFAULT_LANG;
  }

  // src/index.js
  var router = e();
  router.get("/_ui/:file", ({ params }) => {
    const m = /^ui\.([a-z0-9]+)\.(css|js)$/.exec(params.file || "");
    if (!m) return new Response("Not found", { status: 404 });
    return new Response(m[2] === "css" ? UI_CSS : UI_JS, {
      headers: {
        "content-type": m[2] === "css" ? "text/css;charset=UTF-8" : "application/javascript;charset=UTF-8",
        "cache-control": m[1] === UI_VER ? "public, max-age=31536000, immutable" : "no-cache"
      }
    });
  });
  // ===================== 链接标题：由 Worker 在服务器端抓取（浏览器不跨域） =====================
  var TITLE_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
  var decodeEntities = (s) => s
    .replace(/&#x([0-9a-f]+);?/gi, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return ""; } })
    .replace(/&#(\d+);?/g, (_, d) => { try { return String.fromCodePoint(+d); } catch (e) { return ""; } })
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/gi, (_, n) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" })[n.toLowerCase()]);
  function sameOrigin(request) {
    const self = new URL(request.url).host;
    const sfs = request.headers.get("Sec-Fetch-Site");
    if (sfs) return sfs === "same-origin";
    for (const h of ["Origin", "Referer"]) {
      const v = request.headers.get(h);
      if (v) { try { return new URL(v).host === self; } catch (e) { return false; } }
    }
    return false;
  }
  async function readLimited(resp, max) {
    if (!resp.body) return new Uint8Array(0);
    const reader = resp.body.getReader(), parts = [];
    let n = 0;
    while (n < max) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); n += value.length;
    }
    try { reader.cancel(); } catch (e) {}
    const out = new Uint8Array(Math.min(n, max));
    let o = 0;
    for (const p of parts) { const take = Math.min(p.length, out.length - o); out.set(p.subarray(0, take), o); o += take; if (o >= out.length) break; }
    return out;
  }
  function pickCharset(ct, bytes) {
    let m = /charset=["']?([\w-]+)/i.exec(ct || "");
    if (m) return m[1];
    let head = "";
    const lim = Math.min(bytes.length, 4096);
    for (let i = 0; i < lim; i++) head += String.fromCharCode(bytes[i]);
    m = /<meta[^>]+charset=["']?\s*([\w-]+)/i.exec(head);
    return m ? m[1] : "utf-8";
  }
  function decodeHtml(bytes, cs) {
    cs = String(cs || "utf-8").toLowerCase();
    if (cs === "gb2312" || cs === "gbk") cs = "gb18030";
    try { return new TextDecoder(cs).decode(bytes); } catch (e) { return new TextDecoder("utf-8").decode(bytes); }
  }
  function extractTitle(html) {
    const metas = [/<meta[^>]+property=["']og:title["'][^>]*content=["']([^"']+)["']/i, /<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:title["']/i];
    const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    let s = t && t[1].trim() ? t[1] : "";
    if (!s) for (const re of metas) { const m = re.exec(html); if (m) { s = m[1]; break; } }
    return decodeEntities(s).replace(/\s+/g, " ").trim().slice(0, 120);
  }
  router.get("/_title", async (request) => {
    if (!sameOrigin(request)) return returnJSON(10020, "forbidden");
    let target;
    try { target = new URL(new URL(request.url).searchParams.get("url") || ""); } catch (e) { return returnJSON(10021, "网址不正确"); }
    if (!/^https?:$/.test(target.protocol)) return returnJSON(10021, "只支持 http / https 网址");
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetch(target.toString(), { redirect: "follow", signal: ctl.signal, headers: { "User-Agent": TITLE_UA, "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8" } });
      const ct = r.headers.get("content-type") || "";
      let title = "";
      if (!ct || /html|xml/i.test(ct)) {
        const bytes = await readLimited(r, 262144);
        title = extractTitle(decodeHtml(bytes, pickCharset(ct, bytes)));
      }
      return returnJSON(0, { title, url: r.url || target.toString(), status: r.status });
    } catch (e) {
      return returnJSON(0, { title: "", url: target.toString(), error: ctl.signal.aborted ? "timeout" : "fetch" });
    } finally { clearTimeout(timer); }
  });
  // ===================== 后台：/haru =====================
  var adminKey = () => (typeof ADMIN_KEY !== "undefined" && ADMIN_KEY ? String(ADMIN_KEY) : String(SECRET || ""));
  var TRASH = "__trash__";
  var NOT_TRASH = "substr(path, 1, 9) <> '__trash__'";
  var trashName = (p) => { const m = /^__trash__\d+_(.*)$/.exec(p); return m ? m[1] : p; };
  router.get("/_usage", async () => {
    try { return returnJSON(0, await usageToday()); } catch (e) { return returnJSON(0, null); }
  });
  router.get("/haru", () => new Response(ADMIN_HTML, { headers: { "content-type": "text/html;charset=UTF-8", "cache-control": "no-store", "x-robots-tag": "noindex" } }));
  router.post("/haru/api", async (request) => {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    if (!body.key || !safeEq(String(body.key), adminKey())) return returnJSON(10002, "管理密钥不对");
    if (!HAS_DB()) return returnJSON(10010, "还没有绑定 D1（变量名必须是 DB）");
    await ensureSchema();
    const act = body.action;
    const one = (q, ...a) => DB.prepare(q).bind(...a).first();
    // 把笔记（连同历史版本）挪到新路径；目标位置有内容时拒绝
    async function move(from, to) {
      const cur = await one("SELECT path FROM notes WHERE path = ?1", from);
      if (!cur) return "笔记不存在";
      const dst = await one("SELECT content FROM notes WHERE path = ?1", to);
      if (dst && dst.content) return "目标名字已被占用";
      await track(await DB.batch([
        DB.prepare("DELETE FROM notes WHERE path = ?1 AND content = ''").bind(to),
        DB.prepare("DELETE FROM history WHERE path = ?1").bind(to),
        DB.prepare("UPDATE notes SET path = ?2 WHERE path = ?1").bind(from, to),
        DB.prepare("UPDATE history SET path = ?2 WHERE path = ?1").bind(from, to)
      ]));
      return null;
    }
    if (act === "status") {
      // 省 rows_read：笔记表的几项统计合并成一次扫描（原来是 3 次）
      const r = await DB.batch([
        DB.prepare(`SELECT
          COALESCE(SUM(CASE WHEN content <> '' AND ${NOT_TRASH} THEN 1 ELSE 0 END),0) AS n,
          COALESCE(SUM(CASE WHEN content <> '' AND ${NOT_TRASH} THEN LENGTH(content) ELSE 0 END),0) AS chars,
          COALESCE(SUM(CASE WHEN substr(path, 1, 9) = '__trash__' THEN 1 ELSE 0 END),0) AS trash,
          COALESCE(SUM(CASE WHEN content <> '' AND meta LIKE '%"pw":%' THEN 1 ELSE 0 END),0) AS locked
          FROM notes`),
        DB.prepare(`SELECT COUNT(*) AS n FROM history WHERE ${NOT_TRASH}`),
        DB.prepare("SELECT day, writes FROM usage ORDER BY day DESC LIMIT 7")
      ]);
      const st = r[0].results[0] || {};
      return returnJSON(0, {
        notes: st.n || 0, chars: st.chars || 0, hist: r[1].results[0].n,
        trash: st.trash || 0, locked: st.locked || 0, days: r[2].results || [], usage: await usageToday()
      });
    }
    // 笔记列表：可搜索、排序；trash=true 时列出回收站
    if (act === "list") {
      const q = String(body.q || "").trim().slice(0, 100), off = Math.max(0, Number(body.offset) || 0), lim = 50;
      const order = { name: "n.path COLLATE NOCASE ASC", size: "LENGTH(n.content) DESC", old: "n.updated_at ASC" }[body.sort] || "n.updated_at DESC";
      const conds = [body.trash ? "substr(n.path, 1, 9) = '__trash__'" : "n.content <> '' AND substr(n.path, 1, 9) <> '__trash__'"];
      // 名字在库里是 URL 编码形式，所以同时按原文和编码后的形式匹配
      if (q) conds.push("(n.path LIKE ?1 ESCAPE '\\' OR n.path LIKE ?2 ESCAPE '\\' OR n.content LIKE ?1 ESCAPE '\\')");
      // 历史版本数不再用「每行一个子查询」（排序前会对所有笔记都算一遍），改为只给这一页的笔记单独统计
      const sql = `SELECT n.path, substr(n.content, 1, 160) AS head, LENGTH(n.content) AS len, n.updated_at, n.meta
        FROM notes n WHERE ${conds.join(" AND ")} ORDER BY ${order} LIMIT ${lim + 1} OFFSET ${off}`;
      const st = DB.prepare(sql);
      const like = (v) => "%" + v.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
      const { results } = await (q ? st.bind(like(q), like(encodeURIComponent(q))) : st).all();
      const page = (results || []).slice(0, lim);
      const histN = {};
      if (page.length) {
        const ph = page.map((_, i) => `?${i + 1}`).join(",");
        const hc = await DB.prepare(`SELECT path, COUNT(*) AS n FROM history WHERE path IN (${ph}) GROUP BY path`).bind(...page.map((r) => r.path)).all();
        (hc.results || []).forEach((h) => { histN[h.path] = h.n; });
      }
      const rows = page.map((r) => {
        const m = safeJSON(r.meta);
        return { path: r.path, name: trashName(r.path), head: m.pw ? "" : r.head, len: r.len, at: r.updated_at, hist: histN[r.path] || 0, locked: !!m.pw, md: m.mode === "md" };
      });
      return returnJSON(0, { rows, next: (results || []).length > lim ? off + lim : null });
    }
    const path = String(body.path || "");
    if (["rename", "delete", "restore", "purge", "unlock"].includes(act) && !path) return returnJSON(10013, "缺少笔记");
    if (act === "rename") {
      const to = String(body.to || "").trim();
      if (!to || to.length > 120 || /[\/\\?#]/.test(to)) return returnJSON(10014, "名字不能为空，也不能包含 / \\ ? #");
      const enc = encodeURIComponent(to);
      if (isReserved(enc) || to.startsWith(TRASH) || to === "share") return returnJSON(10014, "这个名字是系统保留的");
      if (enc === path) return returnJSON(0);
      const err = await move(path, enc);
      return err ? returnJSON(10015, err) : returnJSON(0, { path: enc });
    }
    if (act === "delete") {
      const err = await move(path, `${TRASH}${Date.now()}_${path}`);
      return err ? returnJSON(10015, err) : returnJSON(0);
    }
    if (act === "restore") {
      let to = trashName(path);
      const dst = await one("SELECT content FROM notes WHERE path = ?1", to);
      if (dst && dst.content) to = to + encodeURIComponent("-恢复" + new Date().toISOString().slice(5, 10).replace("-", ""));
      const err = await move(path, to);
      return err ? returnJSON(10015, err) : returnJSON(0, { path: to });
    }
    if (act === "purge") {
      if (!path.startsWith(TRASH)) return returnJSON(10016, "只能彻底删除回收站里的笔记");
      await track(await DB.batch([DB.prepare("DELETE FROM notes WHERE path = ?1").bind(path), DB.prepare("DELETE FROM history WHERE path = ?1").bind(path)]));
      return returnJSON(0);
    }
    if (act === "emptyTrash") {
      await track(await DB.batch([
        DB.prepare("DELETE FROM history WHERE substr(path, 1, 9) = '__trash__'"),
        DB.prepare("DELETE FROM notes WHERE substr(path, 1, 9) = '__trash__'")
      ]));
      return returnJSON(0);
    }
    // 忘记密码：清掉这条笔记的密码
    if (act === "unlock") {
      const row = await one("SELECT meta FROM notes WHERE path = ?1", path);
      if (!row) return returnJSON(10015, "笔记不存在");
      const m = safeJSON(row.meta); delete m.pw;
      await track(await DB.prepare("UPDATE notes SET meta = ?2 WHERE path = ?1").bind(path, JSON.stringify(m)).run());
      return returnJSON(0);
    }
    // 备份：分页导出全部笔记和历史，浏览器端拼成一个 JSON 下载
    if (act === "backup") {
      const off = Number(body.offset) || 0, tbl = body.table === "history" ? "history" : "notes";
      const q = tbl === "notes" ? "SELECT path, content, meta, updated_at FROM notes ORDER BY path LIMIT 100 OFFSET ?1" : "SELECT path, at, saved, tag, content FROM history ORDER BY id LIMIT 100 OFFSET ?1";
      const { results } = await DB.prepare(q).bind(off).all();
      return returnJSON(0, { table: tbl, rows: results || [], next: (results || []).length === 100 ? off + 100 : null });
    }
    return returnJSON(10011, "未知操作");
  });
  router.all("*", (request) => {
    const seg = new URL(request.url).pathname.split("/")[1];
    if (isReserved(seg)) return returnPage("Page404", { lang: getI18n(request), title: "404" });
  });
  router.get("/:path/history", async (request) => {
    const { path } = request.params;
    const cookie = import_cookie.default.parse(request.headers.get("Cookie") || "");
    const { metadata } = await queryNote(path);
    if (metadata.pw && !await checkAuth(cookie, path)) return returnJSON(10002, "Password auth failed!");
    const hist = await getHist(path);
    return returnJSON(0, hist.map((h, i) => ({ i, at: h.at, saved: h.saved, len: (h.t || "").length, head: (h.t || "").replace(/\s+/g, " ").trim().slice(0, 60), tag: h.tag })));
  });
  router.get("/:path/history/:i", async (request) => {
    const { path, i } = request.params;
    const cookie = import_cookie.default.parse(request.headers.get("Cookie") || "");
    const { metadata } = await queryNote(path);
    if (metadata.pw && !await checkAuth(cookie, path)) return returnJSON(10002, "Password auth failed!");
    const h = (await getHist(path))[Number(i)];
    if (!h) return returnJSON(10007, "Version not found");
    return returnJSON(0, { at: h.at, t: h.t });
  });
  router.get("/", ({ url }) => {
    const newHash = genRandomStr(3);
    return Response.redirect(`${url}${newHash}`, 302);
  });
  router.get("/:path", async (request) => {
    const lang = getI18n(request);
    const { path } = request.params;
    const title = decodeURIComponent(path);
    const cookie = import_cookie.default.parse(request.headers.get("Cookie") || "");
    const { value, metadata } = await queryNote(path);
    if (!metadata.pw) {
      return returnPage("Edit", {
        lang,
        title,
        content: value,
        ext: metadata
      });
    }
    const valid = await checkAuth(cookie, path);
    if (valid) {
      return returnPage("Edit", {
        lang,
        title,
        content: value,
        ext: metadata
      });
    }
    return returnPage("NeedPasswd", { lang, title });
  });
  router.post("/:path/auth", async (request) => {
    const { path } = request.params;
    if (request.headers.get("Content-Type") === "application/json") {
      const { passwd } = await request.json();
      const { metadata } = await queryNote(path);
      if (metadata.pw) {
        const vr = await verifyPw(passwd, metadata.pw);
        if (vr.ok) {
          if (vr.legacy) {
            try {
              const cur = await queryNote(path);
              await putNote(path, cur.value, { ...cur.metadata, pw: await hashPw(passwd) });
            } catch (e) { console.error(e); }
          }
          const token = await import_cloudflare_worker_jwt2.default.sign({ path }, SECRET);
          return returnJSON(0, {
            refresh: true
          }, {
            "Set-Cookie": import_cookie.default.serialize("auth", token, {
              path: `/${path}`,
              expires: (0, import_dayjs2.default)().add(7, "day").toDate(),
              httpOnly: true,
              secure: true,
              sameSite: "lax"
            })
          });
        }
      }
    }
    return returnJSON(10002, "Password auth failed!");
  });
  router.post("/:path/pw", async (request) => {
    const { path } = request.params;
    if (request.headers.get("Content-Type") === "application/json") {
      const cookie = import_cookie.default.parse(request.headers.get("Cookie") || "");
      const { passwd } = await request.json();
      const { value, metadata } = await queryNote(path);
      const valid = await checkAuth(cookie, path);
      if (!metadata.pw || valid) {
        const pw = passwd ? await hashPw(passwd) : void 0;
        try {
          await putNote(path, value, { ...metadata, pw });
          return returnJSON(0, null, {
            "Set-Cookie": import_cookie.default.serialize("auth", "", {
              path: `/${path}`,
              expires: (0, import_dayjs2.default)().subtract(100, "day").toDate(),
              httpOnly: true,
              secure: true,
              sameSite: "lax"
            })
          });
        } catch (error) {
          console.error(error);
        }
      }
      return returnJSON(10003, "Password setting failed!");
    }
  });
  router.post("/:path/setting", async (request) => {
    const { path } = request.params;
    if (request.headers.get("Content-Type") !== "application/json") return returnJSON(10004, "Update Setting failed!");
    const cookie = import_cookie.default.parse(request.headers.get("Cookie") || "");
    const { mode } = await request.json();
    const { value, metadata } = await queryNote(path);
    if (metadata.pw && !await checkAuth(cookie, path)) return returnJSON(10004, "Update Setting failed!");
    try {
      const { share, ...rest } = metadata;
      await putNote(path, value, { ...rest, ...mode !== void 0 && { mode } });
      return returnJSON(0);
    } catch (error) {
      console.error(error);
      return returnJSON(10004, "Update Setting failed!");
    }
  });
  router.post("/:path", async (request) => {
    const { path } = request.params;
    const { value, metadata } = await queryNote(path);
    const cookie = import_cookie.default.parse(request.headers.get("Cookie") || "");
    const valid = await checkAuth(cookie, path);
    if (!metadata.pw || valid) {
    } else {
      return returnJSON(10002, "Password auth failed! Try refreshing this page if you had just set a password.");
    }
    const formData = await request.formData();
    const content = String(formData.get("t") ?? "");
    const base = formData.get("base");
    const guardIn = formData.get("pw");
    const old = value || "";
    // 内容没变：直接返回，不写库
    if (content === old && metadata.updateAt) return returnJSON(0, { updateAt: Number(metadata.updateAt), unchanged: true });
    let reason = null;
    if (!content.trim() && old.trim()) reason = "empty";
    else if (old.length >= 200 && content.trim().length < old.trim().length * 0.3) reason = "cut";
    else if (base !== null && base !== "" && metadata.updateAt && Number(base) < Number(metadata.updateAt) && content !== old) reason = "stale";
    if (reason) {
      let ok = false;
      if (guardIn) {
        if (metadata.pw) ok = (await verifyPw(guardIn, metadata.pw)).ok;
        if (!ok && GUARD_PW) ok = safeEq(guardIn, GUARD_PW);
        if (!ok && !metadata.pw && !GUARD_PW) ok = guardIn === decodeURIComponent(path);
      }
      if (!ok) {
        return new Response(JSON.stringify({ err: guardIn ? 10006 : 10005, msg: guardIn ? "Verify failed" : "Need verify", reason }), {
          headers: { "content-type": "application/json;charset=UTF-8" }
        });
      }
    }
    const updateAt = (0, import_dayjs2.default)().unix();
    try {
      if (old.trim() && content !== old) {
        const last = await lastHistSaved(path);
        if (reason || updateAt - last >= (HAS_DB() ? HIST_GAP_DB : HIST_GAP_KV)) {
          await addHist(path, { at: Number(metadata.updateAt) || updateAt, saved: updateAt, t: old, ...reason && { tag: "guard" } });
        }
      }
    } catch (e) { console.error(e); }
    try {
      const { share, ...rest } = metadata;
      const used = await putNote(path, content, { ...rest, updateAt });
      return returnJSON(0, { updateAt, ...used != null && { used, limit: D1_DAY_LIMIT } });
    } catch (error) {
      console.error(error);
    }
    return returnJSON(10001, "Save failed!");
  });
  router.all("*", (request) => {
    const lang = getI18n(request);
    return returnPage("Page404", { lang, title: "404" });
  });
  globalThis.__scnHandle = (req) => router.handle(req);
})();
}
// ES Module 入口（D1 只支持这种格式）。绑定名：DB（D1）、NOTES / SHARE（KV，未绑 D1 时才用）
let __scnReady = false;
export default {
  async fetch(request, env, ctx) {
    const isApi = new URL(request.url).pathname.startsWith("/haru/api");
    try {
      if (!__scnReady) {
        for (const k of Object.keys(env || {})) globalThis[k] = env[k];
        __scnBoot();
        __scnReady = true;
      }
      const resp = await globalThis.__scnHandle(request);
      return resp || new Response("Not found", { status: 404 });
    } catch (e) {
      console.error(e);
      if (isApi) return new Response(JSON.stringify({ err: 10099, msg: "服务器出错：" + String(e && (e.message || e)).slice(0, 300) }), { headers: { "content-type": "application/json;charset=UTF-8" } });
      return new Response("服务器出错，请稍后再试", { status: 500, headers: { "content-type": "text/plain;charset=UTF-8" } });
    }
  }
};
/*! Bundled license information:

cookie/index.js:
  (*!
   * cookie
   * Copyright(c) 2012-2014 Roman Shtylman
   * Copyright(c) 2015 Douglas Christopher Wilson
   * MIT Licensed
   *)
*/
//# sourceMappingURL=index.js.map