(function () {
  var C = window.__UI || {};
  var T = C.t || {};
  var ta = document.getElementById("contents");
  if (!ta || !C.isEdit) return;
  var statusEl = document.getElementById("save-status");
  var saveBtn = document.getElementById("save-btn");
  var kbd = document.querySelector(".save-btn .kbd");
  if (kbd && !/Mac|iPhone|iPad/.test(navigator.platform || "")) kbd.textContent = "Ctrl+S";
  var LS = window.localStorage;
  /* 省 KV 写入次数：停手一段时间才自动保存，且两次自动保存至少间隔 MIN_GAP；
     本地草稿每次输入都会存，切走标签页 / 关闭页面时再补存一次，内容不会丢 */
  var AUTO = (function () { try { var v = JSON.parse(LS.getItem("ui-autosave") || '"30"'); return v === "off" ? 0 : (+v || 30); } catch (e) { return 30; } })();
  var DELAY = AUTO * 1000, MIN_GAP = 60000, lastPut = 0, inflight = null;
  var DKEY = "ui-draft:" + location.pathname;

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function now() { var d = new Date(); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function fmt(s, a) { return String(s).replace(/\{(\d)\}/g, function (_, i) { return a[+i]; }); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function toast(msg, kind) { if (window.__UIToast) window.__UIToast(msg, kind); }
  function setStatus(state, text) {
    if (!statusEl) return;
    statusEl.className = "save-status is-" + state;
    statusEl.textContent = text;
    statusEl.title = state === "block" ? T.guardClick : "";
  }

  /* ---------- 接管自动保存：屏蔽 app.min.js 自带的 1 秒自动保存（其它功能照常） ---------- */
  try {
    Object.defineProperty(ta, "oninput", { configurable: true, get: function () { return null; }, set: function () {} });
  } catch (e) {}

  /* 浏览器刷新时可能“恢复”旧的输入框内容，这里一律以服务器内容为准，旧内容当作草稿处理 */
  ta.setAttribute("autocomplete", "off");
  var restored = ta.value !== ta.defaultValue ? ta.value : null;
  if (restored != null) ta.value = ta.defaultValue;

  var lastSaved = ta.value;   // 服务器上的内容
  var base = +C.updateAt || 0; // 页面基于的服务器版本
  var timer = 0, draftTimer = 0, saving = false, queued = false, blocked = null;
  var retryN = 0, retryTimer = 0, RETRY = [3, 6, 12, 24, 30];
  function retryLater(msg) {
    clearTimeout(retryTimer);
    lsDraft({ t: ta.value, base: base, at: Date.now() });
    var sec = RETRY[Math.min(retryN, RETRY.length - 1)];
    retryN++;
    setStatus("err", fmt(navigator.onLine === false ? T.offlineRetry : T.failRetry, [sec]) + (msg ? " (" + msg + ")" : ""));
    retryTimer = setTimeout(function () { retryTimer = 0; if (isDirty() && !blocked) save(false); }, sec * 1000);
  }
  window.addEventListener("online", function () { if (retryTimer && isDirty() && !blocked) { clearTimeout(retryTimer); retryTimer = 0; save(false); } });

  function isDirty() { return ta.value !== lastSaved; }
  function risk(text) {
    if (!text.trim() && lastSaved.trim()) return "empty";
    if (lastSaved.length >= 200 && text.trim().length < lastSaved.trim().length * 0.3) return "cut";
    return null;
  }
  function lsDraft(v) {
    try { if (v === undefined) return JSON.parse(LS.getItem(DKEY) || "null"); if (v === null) LS.removeItem(DKEY); else LS.setItem(DKEY, JSON.stringify(v)); } catch (e) { return null; }
  }
  function writeDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(function () { if (isDirty()) lsDraft({ t: ta.value, base: base, at: Date.now() }); }, 600);
  }
  function showBlocked() { setStatus("block", T.blocked); }
  function schedule() {
    clearTimeout(timer); timer = 0;
    if (!isDirty()) { lsDraft(null); if (!saving) setStatus("ok", T.saved); return; }
    writeDraft();
    if (blocked) { showBlocked(); return; }
    if (!AUTO) { setStatus("dirty", T.autoOff); return; }
    setStatus("dirty", fmt(T.autoIn, [AUTO >= 60 ? (AUTO / 60) + T.unitMin : AUTO + T.unitSec]));
    var wait = Math.max(DELAY, lastPut + MIN_GAP - Date.now());
    timer = setTimeout(function () { timer = 0; save(false); }, wait);
  }
  ta.addEventListener("input", schedule);
  setStatus("idle", C.hasUpdate ? T.saved : "");

  function save(manual, cred, leaving) {
    clearTimeout(timer); timer = 0;
    clearTimeout(retryTimer); retryTimer = 0;
    if (saving) { queued = true; return; }
    var text = ta.value;
    if (text === lastSaved && !cred) { if (manual) setStatus("ok", T.savedAt + " " + now()); return; }
    if (!cred) {
      var r = blocked || risk(text);
      if (r) { var first = !blocked; blocked = r; showBlocked(); if (manual) askGuard(); else if (first) toast(T.blockedToast, "err"); return; }
    }
    saving = true;
    setStatus("saving", T.saving);
    if (saveBtn) saveBtn.classList.add("is-busy");
    var body = new URLSearchParams({ t: text, base: String(base) });
    if (cred) body.set("pw", cred);
    inflight = text;
    lastPut = Date.now();
    return fetch("", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body,
      keepalive: !!leaving && text.length < 60000
    }).then(function (r) {
      if (r.status >= 500) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (res) {
      if (res.err === 10005 || res.err === 10006) {
        blocked = res.reason || blocked || "stale";
        showBlocked();
        if (res.err === 10006) guardError(T.guardWrong); else if (manual) askGuard(); else toast(T.blockedToast, "err");
        return;
      }
      if (res.err !== 0) throw new Error(res.msg);
      lastSaved = text;
      retryN = 0;
      if (res.data && res.data.updateAt) base = res.data.updateAt;
      if (res.data && res.data.used != null) { try { window.dispatchEvent(new CustomEvent("ui:quota", { detail: res.data })); } catch (e) {} }
      try { window.dispatchEvent(new CustomEvent("ui:saved", { detail: { updateAt: base } })); } catch (e) {}
      blocked = null;
      closeGuard();
      if (ta.value === text) lsDraft(null);
      setStatus("ok", T.savedAt + " " + now());
      if (saveBtn) {
        saveBtn.classList.add("is-done");
        setTimeout(function () { saveBtn.classList.remove("is-done"); }, 1200);
      }
    }).catch(function (e) {
      guardError(T.saveFail);
      retryLater(e && e.message && !/fetch|network/i.test(e.message) ? e.message : "");
    }).then(function () {
      saving = false;
      inflight = null;
      if (saveBtn) saveBtn.classList.remove("is-busy");
      if (queued || (isDirty() && !blocked && !timer && !retryTimer)) { queued = false; schedule(); }
    });
  }
  if (saveBtn) saveBtn.addEventListener("click", function () { save(true); });
  window.__UISave = function () { return save(true); };
  window.__UISetAuto = function (v) { AUTO = v === "off" ? 0 : (+v || 30); DELAY = AUTO * 1000; if (isDirty()) schedule(); };
  window.__UIState = function () { return { lastSaved: lastSaved, base: base, dirty: isDirty() }; };
  if (statusEl) statusEl.addEventListener("click", function () { if (blocked) askGuard(); });

  /* ---------- 验证弹窗：清空 / 大段删除 / 页面内容过期（刷新后旧版本）时，验证后才保存 ---------- */
  var usePw = !!(C.hasPw || C.guardPw);
  var gm = document.createElement("div");
  gm.className = "guard-modal";
  gm.hidden = true;
  gm.innerHTML =
    '<div class="guard-mask"></div><div class="guard-box" role="dialog" aria-modal="true">' +
    '<div class="guard-title"><span class="guard-ico">🔒</span>' + esc(T.guardTitle) + "</div>" +
    '<div class="guard-msg"></div>' +
    '<input class="guard-input" type="' + (usePw ? "password" : "text") + '" autocomplete="off" placeholder="' + esc(usePw ? T.guardPwPH : fmt(T.guardNamePH, [C.title || ""])) + '">' +
    '<div class="guard-err" hidden></div>' +
    '<div class="guard-btns"><button type="button" class="ghost-btn guard-revert">' + esc(T.guardRevert) + '</button><span class="guard-sp"></span>' +
    '<button type="button" class="ghost-btn guard-cancel">' + esc(T.guardCancel) + '</button>' +
    '<button type="button" class="opt-button guard-ok">' + esc(T.guardOk) + "</button></div></div>";
  document.body.appendChild(gm);
  var gMsg = gm.querySelector(".guard-msg"), gIn = gm.querySelector(".guard-input"), gErr = gm.querySelector(".guard-err");
  function askGuard() {
    gMsg.textContent = T["guard_" + (blocked || "stale")] || T.guard_stale;
    gErr.hidden = true; gIn.value = "";
    gm.hidden = false;
    setTimeout(function () { gIn.focus(); }, 30);
  }
  function closeGuard() { gm.hidden = true; }
  function guardError(msg) { if (gm.hidden) return; gErr.textContent = msg; gErr.hidden = false; gIn.select(); }
  function guardSubmit() {
    var v = gIn.value;
    if (!v) { guardError(usePw ? T.guardPwPH : fmt(T.guardNamePH, [C.title || ""])); return; }
    save(true, v);
  }
  gm.querySelector(".guard-ok").addEventListener("click", guardSubmit);
  gm.querySelector(".guard-cancel").addEventListener("click", function () { closeGuard(); showBlocked(); ta.focus(); });
  gm.querySelector(".guard-mask").addEventListener("click", function () { closeGuard(); showBlocked(); });
  gm.querySelector(".guard-revert").addEventListener("click", function () {
    closeGuard();
    if (window.__UISetAll) window.__UISetAll(lastSaved); else { ta.value = lastSaved; }
    blocked = null; lsDraft(null); schedule();
    toast(T.reverted, "ok");
  });
  gIn.addEventListener("keydown", function (e) {
    if (e.key === "Enter") { e.preventDefault(); guardSubmit(); }
    else if (e.key === "Escape") { e.preventDefault(); closeGuard(); showBlocked(); }
  });

  /* ---------- 未保存就关闭 / 刷新：提示；离开时尽量把安全的内容发出去 ---------- */
  window.addEventListener("beforeunload", function (e) {
    if (isDirty() || saving) { lsDraft({ t: ta.value, base: base, at: Date.now() }); e.preventDefault(); e.returnValue = T.leaveWarn; return T.leaveWarn; }
  });
  // 切到别的标签页 / 最小化：有改动就立刻存一次（只发一次，不会重复）
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "hidden" || !isDirty() || blocked || risk(ta.value) || saving) return;
    save(false, null, true);
  });
  window.addEventListener("pagehide", function () {
    if (!isDirty() || blocked || risk(ta.value) || !navigator.sendBeacon || inflight === ta.value) return;
    try { navigator.sendBeacon(location.href, new URLSearchParams({ t: ta.value, base: String(base) })); } catch (e) {}
  });

  /* ---------- 上次没保存的草稿：询问是否恢复 ---------- */
  (function () {
    var d = lsDraft();
    if (restored != null && restored !== lastSaved && (!d || d.t !== restored)) d = { t: restored, base: base, at: Date.now() };
    if (!d || typeof d.t !== "string") return;
    if (d.t === lastSaved) { lsDraft(null); return; }
    var bar = document.createElement("div");
    bar.className = "draft-bar";
    var dt = new Date(d.at || Date.now());
    bar.innerHTML = '<span class="draft-dot"></span><span class="draft-txt">' + esc(fmt(T.draftFound, [pad(dt.getMonth() + 1) + "-" + pad(dt.getDate()) + " " + pad(dt.getHours()) + ":" + pad(dt.getMinutes()), d.t.length])) + "</span>" +
      '<button type="button" class="opt-button draft-yes">' + esc(T.draftRestore) + '</button><button type="button" class="ghost-btn draft-no">' + esc(T.draftDiscard) + "</button>";
    document.body.appendChild(bar);
    bar.querySelector(".draft-yes").addEventListener("click", function () {
      bar.remove();
      if (d.base) base = Math.min(base || d.base, d.base);
      if (window.__UISetAll) window.__UISetAll(d.t); else { ta.value = d.t; ta.dispatchEvent(new Event("input", { bubbles: true })); }
      toast(T.draftDone, "ok");
    });
    bar.querySelector(".draft-no").addEventListener("click", function () { bar.remove(); lsDraft(null); });
  })();

  /* turn on markdown from the top bar: reuse the existing footer switch */
  var enableMd = document.getElementById("enable-md");
  if (enableMd) enableMd.addEventListener("click", function () {
    var sw = document.querySelector(".opt-mode > input");
    if (sw) sw.click();
  });

  /* ---------- editing helpers ---------- */
  var touched = false;
  ta.addEventListener("focus", function () { touched = true; });
  function ensureCursor() {
    if (!touched) { touched = true; ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
  }
  function insert(text, selStart, selEnd) {
    ensureCursor();
    ta.focus();
    var start = ta.selectionStart;
    var ok = false;
    try { ok = document.execCommand("insertText", false, text); } catch (e) {}
    if (!ok) {
      ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, "end");
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (selStart != null) ta.setSelectionRange(start + selStart, start + (selEnd != null ? selEnd : selStart));
  }
  function selected() { ensureCursor(); return ta.value.slice(ta.selectionStart, ta.selectionEnd); }
  function wrap(before, after, ph) {
    var s = selected() || ph;
    insert(before + s + after, before.length, before.length + s.length);
  }
  function selectLines() {
    ensureCursor();
    var v = ta.value, a = ta.selectionStart, b = ta.selectionEnd;
    a = v.lastIndexOf("\n", a - 1) + 1;
    var e = v.indexOf("\n", b);
    if (e === -1 || (b > a && v[b - 1] === "\n")) e = e === -1 ? v.length : b - 1;
    ta.setSelectionRange(a, e);
  }
  function prefix(fn) {
    selectLines();
    var lines = selected().split("\n");
    var out = lines.map(function (l, i) { return fn(i) + l.replace(/^(#{1,6} |> |- \[ \] |- |\d+\. )/, ""); }).join("\n");
    insert(out, 0, out.length);
  }
  function block(text, selFrom, selTo) {
    ensureCursor();
    var v = ta.value, a = ta.selectionStart;
    var lead = "";
    if (a > 0 && v[a - 1] !== "\n") lead = "\n\n";
    else if (a > 1 && v[a - 2] !== "\n") lead = "\n";
    var t = lead + text + "\n";
    insert(t, selFrom != null ? lead.length + selFrom : t.length, selTo != null ? lead.length + selTo : null);
  }

  var ACTIONS = {
    h1: function () { prefix(function () { return "# "; }); },
    h2: function () { prefix(function () { return "## "; }); },
    h3: function () { prefix(function () { return "### "; }); },
    bold: function () { wrap("**", "**", T.phBold); },
    italic: function () { wrap("*", "*", T.phItalic); },
    strike: function () { wrap("~~", "~~", T.phText); },
    quote: function () { prefix(function () { return "> "; }); },
    ul: function () { prefix(function () { return "- "; }); },
    ol: function () {
      // 序号：选中的行已经全是序号 → 去掉；否则统一重新编号（接着上一段的序号往下编）
      selectLines();
      var src = selected(), lines = src.split("\n");
      var filled = lines.filter(function (l) { return l.trim(); });
      var allNum = filled.length && filled.every(function (l) { return /^\s*\d+[.)、]\s*/.test(l); });
      var start = 1;
      if (!allNum) {
        var v = ta.value, a = ta.selectionStart, p = v.lastIndexOf("\n", a - 2) + 1;
        var prev = a > 0 ? v.slice(p, a - 1) : "";
        var pm = prev.match(/^\s*(\d+)[.)]\s/);
        if (pm) start = +pm[1] + 1;
      }
      var n = 0;
      var out = lines.map(function (l) {
        if (!l.trim()) return l;
        var ind = l.match(/^\s*/)[0], body = l.slice(ind.length).replace(/^(?:#{1,6} |> |[-*+] \[[ xX]\] |[-*+] |\d+[.)、]\s*)/, "");
        return allNum ? ind + body : ind + (start + n++) + ". " + body;
      }).join("\n");
      insert(out, 0, out.length);
    },
    task: function () { prefix(function () { return "- [ ] "; }); },
    code: function () { wrap("`", "`", "code"); },
    codeblock: function () {
      var s = selected() || "console.log('hello');";
      block("```js\n" + s + "\n```", 6, 6 + s.length);
    },
    link: function () {
      var s = selected() || T.phLink;
      insert("[" + s + "](https://)", s.length + 3, s.length + 11);
    },
    image: function () { insert("![" + T.phImage + "](https://)", T.phImage.length + 4, T.phImage.length + 12); },
    table: function () { block(T.tableTpl); },
    hr: function () { block("---"); }
  };

  var bar = document.querySelector(".md-toolbar");
  if (bar) bar.addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]");
    if (!b) return;
    e.preventDefault();
    var act = b.getAttribute("data-act");
    if (ACTIONS[act]) ACTIONS[act]();
    if (b.classList.contains("tbm-btn") && tbm) { tbm.hidden = true; if (tbMore) tbMore.setAttribute("aria-expanded", "false"); }
  });

  /* ---------- 「更多」：不常用的格式收进这里，工具栏只留 序号 / 格式刷 / 彩色符号 ---------- */
  var tbMore = document.getElementById("tb-more"), tbm = document.getElementById("tbm-menu");
  if (tbMore && tbm) {
    document.body.appendChild(tbm);
    var em0 = document.getElementById("ex-menu");
    if (em0) document.body.appendChild(em0);
    tbm.addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]");
      if (b) { e.stopPropagation(); tbm.hidden = true; tbMore.setAttribute("aria-expanded", "false"); if (ACTIONS[b.getAttribute("data-act")]) ACTIONS[b.getAttribute("data-act")](); return; }
      if (e.target.closest("#tbm-tpl")) {
        e.stopPropagation();
        tbm.hidden = true;
        var eb = document.getElementById("ex-btn"), em = document.getElementById("ex-menu");
        if (eb && em) {
          eb.click();
          var r = tbMore.getBoundingClientRect();
          em.style.top = (r.bottom + 6) + "px";
          em.style.left = Math.max(8, Math.min(r.right - em.offsetWidth, window.innerWidth - em.offsetWidth - 8)) + "px";
        }
      }
    });
    tbm.addEventListener("mousedown", function (e) { e.preventDefault(); });
    tbMore.addEventListener("mousedown", function (e) { e.preventDefault(); });
    tbMore.addEventListener("click", function (e) {
      e.stopPropagation();
      tbm.hidden = !tbm.hidden;
      tbMore.setAttribute("aria-expanded", String(!tbm.hidden));
      if (!tbm.hidden) {
        var r = tbMore.getBoundingClientRect();
        tbm.style.top = (r.bottom + 6) + "px";
        tbm.style.left = Math.max(8, Math.min(r.right - tbm.offsetWidth, window.innerWidth - tbm.offsetWidth - 8)) + "px";
      }
    });
    document.addEventListener("click", function () { tbm.hidden = true; tbMore.setAttribute("aria-expanded", "false"); });
    window.addEventListener("resize", function () { tbm.hidden = true; });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") tbm.hidden = true; });
  }

  /* ---------- 彩色小符号：常用的 5 个放工具栏（按使用次数排序），其余在「▾」里 ---------- */
  var SYMS = C.symbols || [];
  function insertSym(ch) {
    var s = selected();
    if (s && s.indexOf("\n") >= 0) {
      selectLines();
      var out = selected().split("\n").map(function (l) {
        if (!l.trim()) return l;
        var m = l.match(/^(\s*(?:#{1,6}\s+|>\s?|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+)?)/);
        return m[1] + ch + " " + l.slice(m[1].length);
      }).join("\n");
      insert(out, 0, out.length);
    } else insert(ch + " " + s);
    var use = {};
    try { use = JSON.parse(LS.getItem("ui-sym-use") || "{}") || {}; } catch (e) {}
    use[ch] = (use[ch] || 0) + 1;
    try { LS.setItem("ui-sym-use", JSON.stringify(use)); } catch (e) {}
  }
  if (SYMS.length) {
    var use0 = {};
    try { use0 = JSON.parse(LS.getItem("ui-sym-use") || "{}") || {}; } catch (e) {}
    var order = SYMS.map(function (s, i) { return { s: s, i: i, n: use0[s.ch] || 0 }; })
      .sort(function (a, b) { return b.n - a.n || a.i - b.i; }).map(function (x) { return x.s; });
    var main = order.slice(0, 6), rest = order.slice(6);
    var btn = function (s) { return '<button type="button" class="sym-btn" data-ch="' + esc(s.ch) + '" title="' + esc(s.name) + '" aria-label="' + esc(s.name) + '">' + s.ch + "</button>"; };
    var sg = document.createElement("div");
    sg.className = "sym-group";
    sg.setAttribute("role", "group");
    sg.innerHTML = main.map(btn).join("") + (rest.length ? '<button type="button" class="sym-more" title="' + esc(T.symMore) + '" aria-haspopup="true">▾</button>' : "");
    var spacer = bar && bar.querySelector(".tb-spacer");
    var tops = document.querySelector(".topbar-actions");
    if (bar) { var sep = document.createElement("span"); sep.className = "tb-sep"; bar.insertBefore(sep, spacer); bar.insertBefore(sg, spacer); }
    else if (tops) tops.insertBefore(sg, tops.firstChild);
    var sm = document.createElement("div");
    sm.className = "ex-menu sym-menu";
    sm.hidden = true;
    sm.innerHTML = '<div class="ex-tip">' + esc(T.symMoreTip) + '</div><div class="sym-grid">' + rest.map(btn).join("") + "</div>";
    document.body.appendChild(sm);
    var onSym = function (e) {
      var b = e.target.closest("[data-ch]");
      if (b) { e.stopPropagation(); sm.hidden = true; insertSym(b.getAttribute("data-ch")); return; }
      var m = e.target.closest(".sym-more");
      if (m) {
        e.stopPropagation();
        sm.hidden = !sm.hidden;
        if (!sm.hidden) {
          var r = m.getBoundingClientRect();
          sm.style.top = (r.bottom + 6) + "px";
          sm.style.left = Math.max(8, Math.min(r.left, window.innerWidth - sm.offsetWidth - 8)) + "px";
        }
      }
    };
    sg.addEventListener("mousedown", function (e) { e.preventDefault(); });
    sm.addEventListener("mousedown", function (e) { e.preventDefault(); });
    sg.addEventListener("click", onSym);
    sm.addEventListener("click", onSym);
    document.addEventListener("click", function () { sm.hidden = true; });
    window.addEventListener("resize", function () { sm.hidden = true; });
  }

  /* ---------- 示例：一键插入；先选中文字再点，直接把选中内容改写成该格式 ---------- */
  function clean(l) { return l.replace(/^\s*(?:#{1,6}\s+|>\s?|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)、]\s*)/, "").trim(); }
  function nonEmpty(t) { return t.split("\n").map(clean).filter(function (l) { return l; }); }
  function splitCells(l) {
    if (/\t/.test(l)) return l.split(/\t/);
    if (/\|/.test(l)) return l.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|");
    if (/[,，]/.test(l)) return l.split(/[,，]/);
    if (/\s{2,}/.test(l.trim())) return l.trim().split(/\s{2,}/);
    return l.trim().split(/\s+/);
  }
  function today() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  var REWRITE = {
    todo: function (t) { return t.split("\n").map(function (l) { return l.trim() ? "- [ ] " + clean(l) : l; }).join("\n"); },
    list: function (t) { var ls = nonEmpty(t); return "## " + ls[0] + (ls.length > 1 ? "\n\n" + ls.slice(1).map(function (l) { return "- " + l; }).join("\n") : ""); },
    table: function (t) {
      var rows = t.split("\n").filter(function (l) { return l.trim() && !/^\s*\|?\s*:?-{2,}/.test(l); }).map(function (l) { return splitCells(l).map(function (c) { return c.trim().replace(/\|/g, "\\|"); }); });
      var n = Math.max.apply(null, rows.map(function (r) { return r.length; }));
      var line = function (r) { var o = []; for (var i = 0; i < n; i++) o.push(r[i] || " "); return "| " + o.join(" | ") + " |"; };
      var sep = []; for (var i = 0; i < n; i++) sep.push("---");
      return [line(rows[0]), "| " + sep.join(" | ") + " |"].concat(rows.slice(1).map(line)).join("\n");
    },
    tip: function (t) { var ls = t.replace(/^\s*>\s?/gm, "").split("\n"); return ls.map(function (l, i) { return i === 0 ? "> 💡 " + l.trim() : "> " + l; }).join("\n"); },
    code: function (t) { return "```\n" + t.replace(/^\n+|\n+$/g, "") + "\n```"; },
    meeting: function (t) {
      return "# " + T.exMeetingTitle + "\n\n**" + T.exMeetingTime + "** " + today() + "\n**" + T.exMeetingWho + "** \n\n## " + T.exMeetingPoints + "\n\n" +
        nonEmpty(t).map(function (l, i) { return (i + 1) + ". " + l; }).join("\n") + "\n\n## " + T.exMeetingTodo + "\n\n- [ ] ";
    }
  };
  function hasSel() { return ta.selectionStart !== ta.selectionEnd && /\S/.test(ta.value.slice(ta.selectionStart, ta.selectionEnd)); }
  function useExample(i) {
    var tpl = (C.examples || [])[i];
    if (!tpl) return;
    var fn = REWRITE[tpl.id];
    if (fn && touched && hasSel()) {
      selectLines();
      var src = selected();
      var out = fn(src);
      insert(out, 0, out.length);
      toast(fmt(T.exDone, [tpl.name]), "ok");
      return;
    }
    if (!ta.value.trim()) { ta.focus(); ta.select(); insert(tpl.body); return; }
    if (touched) ta.setSelectionRange(ta.selectionEnd, ta.selectionEnd);
    block(tpl.body);
  }
  var exBtn = document.getElementById("ex-btn");
  var exMenu = document.getElementById("ex-menu");
  function syncExBtn() {
    if (!exBtn) return;
    var on = touched && hasSel();
    if (exBtn.classList.contains("is-rewrite") === on) return;
    exBtn.classList.toggle("is-rewrite", on);
    exBtn.textContent = "✦ " + (on ? T.exRewrite : T.examples) + " ▾";
  }
  ["select", "keyup", "mouseup", "input", "blur"].forEach(function (ev) { ta.addEventListener(ev, function () { setTimeout(syncExBtn, 0); }); });
  function closeMenu() { if (exMenu) { exMenu.hidden = true; exBtn.setAttribute("aria-expanded", "false"); } }
  if (exBtn && exMenu) {
    exBtn.addEventListener("mousedown", function (e) { e.preventDefault(); });
    exMenu.addEventListener("mousedown", function (e) { e.preventDefault(); });
    exBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      exMenu.hidden = !exMenu.hidden;
      exBtn.setAttribute("aria-expanded", String(!exMenu.hidden));
      if (!exMenu.hidden) {
        var tip = exMenu.querySelector(".ex-tip");
        if (tip) tip.textContent = touched && hasSel() ? T.exTipSel : T.exTip;
        exMenu.classList.toggle("is-rewrite", touched && hasSel());
        var r = exBtn.getBoundingClientRect();
        exMenu.style.top = (r.bottom + 6) + "px";
        exMenu.style.left = Math.max(8, Math.min(r.right - exMenu.offsetWidth, window.innerWidth - exMenu.offsetWidth - 8)) + "px";
      }
    });
    exMenu.addEventListener("click", function (e) {
      var it = e.target.closest("[data-ex]");
      if (!it) return;
      closeMenu();
      useExample(+it.getAttribute("data-ex"));
      syncExBtn();
    });
    document.addEventListener("click", closeMenu);
    window.addEventListener("resize", closeMenu);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMenu(); });
  }

  /* keyboard shortcuts */
  document.addEventListener("keydown", function (e) {
    var mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); save(true); return; }
    if (e.target !== ta) return;
    if (C.isMd && mod && !e.shiftKey && !e.altKey) {
      var k = e.key.toLowerCase();
      if (k === "b") { e.preventDefault(); ACTIONS.bold(); }
      else if (k === "i") { e.preventDefault(); ACTIONS.italic(); }
      else if (k === "k") { e.preventDefault(); ACTIONS.link(); }
    }
    if (e.key === "Tab" && !mod && !e.altKey && !e.shiftKey && ta.selectionStart === ta.selectionEnd) {
      e.preventDefault(); insert("  ");
    }
  });

  /* empty markdown note: one-click starter */
  var starter = document.getElementById("md-starter");
  function syncStarter() { if (!starter) return; var h = /\S/.test(ta.value); if (starter.hidden !== h) starter.hidden = h; }
  if (starter) {
    syncStarter();
    ta.addEventListener("input", syncStarter);
    starter.addEventListener("click", function (e) {
      var it = e.target.closest("[data-ex]");
      if (!it) return;
      var tpl = (C.examples || [])[+it.getAttribute("data-ex")];
      if (tpl) { ta.focus(); insert(tpl.body); syncStarter(); }
    });
  }
})();


(function () {
  var C = window.__UI || {};
  var T = C.t || {};
  var ta = document.getElementById("contents");
  if (!ta || !C.isEdit) return;
  var layer3 = ta.parentNode;
  var container = document.querySelector(".note-container");
  var stack = document.querySelector(".stack");
  var actions = document.querySelector(".topbar-actions");
  var saveBtn = document.getElementById("save-btn");
  var LS = window.localStorage;
  function lsGet(k, d) { try { var v = LS.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function fmt(s, a) { return String(s).replace(/\{(\d)\}/g, function (_, i) { return a[+i]; }); }

  /* ---------- toast ---------- */
  var toastEl = el("div", "ui-toast");
  toastEl.setAttribute("role", "status");
  document.body.appendChild(toastEl);
  var toastTimer;
  function toast(msg, kind) {
    toastEl.textContent = msg;
    toastEl.className = "ui-toast show" + (kind ? " is-" + kind : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.className = "ui-toast"; }, 2600);
  }

  /* replace the whole text but keep Ctrl+Z working */
  function setAll(text) {
    if (text === ta.value) return false;
    var st = ta.scrollTop, pos = ta.selectionStart;
    ta.focus();
    ta.setSelectionRange(0, ta.value.length);
    var ok = false;
    try { ok = document.execCommand("insertText", false, text); } catch (e) {}
    if (!ok || ta.value !== text) {
      ta.value = text;
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    pos = Math.min(pos, text.length);
    ta.setSelectionRange(pos, pos);
    ta.scrollTop = st;
    return true;
  }

  /* ---------- top bar: word count ---------- */
  var titleBox = document.querySelector(".topbar-title");
  var wc = el("span", "word-count");
  if (titleBox) titleBox.appendChild(wc);
  var CJK_G = /[\u2e80-\u2fdf\u3040-\u30ff\u3100-\u312f\u3200-\u32ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
  var wcRaf;
  var wcTimer;
  function updateWC() {
    clearTimeout(wcTimer);
    wcTimer = setTimeout(function () {
      var v = ta.value;
      var n = (v.match(CJK_G) || []).length + (v.replace(CJK_G, " ").match(/[A-Za-z0-9_\u00c0-\u024f'’-]+/g) || []).length;
      wc.textContent = n ? fmt(T.words, [n.toLocaleString()]) : "";
      wc.title = fmt(T.chars, [v.length.toLocaleString(), v ? v.split("\n").length : 0]);
      if (v.length > 20000 && ta.spellcheck) ta.spellcheck = false;
    }, ta.value.length > 20000 ? 400 : 60);
  }
  ta.addEventListener("input", updateWC);
  updateWC();

  /* ---------- top bar buttons ---------- */
  var ICON_FIND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8"/></svg>';
  var ICON_FMT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h10M4 18h16"/><path d="M18 9.5l1 2 2 1-2 1-1 2-1-2-2-1 2-1z" fill="currentColor" stroke-width="1"/></svg>';
  var findBtn = el("button", "ghost-btn icon-btn", ICON_FIND + "<span>" + T.findReplace + "</span>");
  findBtn.type = "button"; findBtn.title = T.findReplace + " (Ctrl+F / Ctrl+H)";
  var fmtGroup = el("div", "btn-group");
  var fmtBtn = el("button", "ghost-btn icon-btn", ICON_FMT + "<span>" + T.format + "</span>");
  fmtBtn.type = "button"; fmtBtn.title = T.format + " (Alt+Shift+F)";
  var fmtMore = el("button", "ghost-btn caret-btn", "▾");
  fmtMore.type = "button"; fmtMore.title = T.formatOptions; fmtMore.setAttribute("aria-haspopup", "true");
  fmtGroup.appendChild(fmtBtn); fmtGroup.appendChild(fmtMore);
  if (actions) {
    actions.insertBefore(findBtn, actions.firstChild);
    actions.insertBefore(fmtGroup, findBtn.nextSibling);
  }

  /* ================= 查找 / 替换 ================= */
  var panel = el("div", "find-panel");
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", T.findReplace);
  panel.innerHTML =
    '<div class="fp-row">' +
      '<div class="fp-field"><input class="fp-find" type="text" spellcheck="false" placeholder="' + T.findLabel + '" aria-label="' + T.findLabel + '"><span class="fp-count"></span></div>' +
      '<button type="button" class="fp-icon fp-prev" title="' + T.prev + ' (Shift+Enter)" aria-label="' + T.prev + '">' + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>' + '</button>' +
      '<button type="button" class="fp-icon fp-next" title="' + T.next + ' (Enter)" aria-label="' + T.next + '">' + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>' + '</button>' +
      '<button type="button" class="fp-icon fp-close" title="' + T.close + ' (Esc)" aria-label="' + T.close + '">' + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' + '</button>' +
    '</div>' +
    '<div class="fp-row">' +
      '<div class="fp-field"><input class="fp-rep" type="text" spellcheck="false" placeholder="' + T.replaceLabel + '" aria-label="' + T.replaceLabel + '"></div>' +
      '<button type="button" class="fp-btn fp-one">' + T.replaceOne + '</button>' +
      '<button type="button" class="fp-btn fp-all is-primary">' + T.replaceAll + '</button>' +
    '</div>' +
    '<div class="fp-opts">' +
      '<label class="fp-check"><input type="checkbox" data-opt="case">' + T.optCase + '</label>' +
      '<label class="fp-check"><input type="checkbox" data-opt="word">' + T.optWord + '</label>' +
    '</div>';
  if (stack) stack.appendChild(panel); else if (container) container.appendChild(panel);
  var $ = function (s) { return panel.querySelector(s); };
  var fFind = $(".fp-find"), fRep = $(".fp-rep"), fCount = $(".fp-count");
  var opts = lsGet("ui-find-opts", { "case": false, word: false }); opts.regex = false;
  Array.prototype.forEach.call(panel.querySelectorAll(".fp-check input"), function (b) {
    var k = b.getAttribute("data-opt");
    b.checked = !!opts[k];
    b.addEventListener("change", function () { opts[k] = b.checked; lsSet("ui-find-opts", { "case": opts["case"], word: opts.word }); refresh(true); });
  });

  /* highlight layer behind the textarea */
  var hl = el("div", "hl-backdrop");
  hl.setAttribute("aria-hidden", "true");
  var hlInner = el("div", "hl-inner");
  hl.appendChild(hlInner);
  layer3.insertBefore(hl, ta);

  var matches = [], cur = -1, reErr = "";
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function buildRe(q, o) {
    var src = o.regex ? q : escRe(q);
    if (o.word) src = "(?<![\\w])(?:" + src + ")(?![\\w])";
    return new RegExp(src, "gm" + (o["case"] ? "" : "i") + "u");
  }
  function unescapeRep(s) {
    return s.replace(/\\(n|t|\\)/g, function (_, c) { return c === "n" ? "\n" : c === "t" ? "\t" : "\\"; });
  }
  function compute() {
    matches = []; reErr = "";
    var q = fFind.value;
    if (!q) return;
    var re;
    try { re = buildRe(q, opts); } catch (e) { reErr = T.badRegex; return; }
    var v = ta.value, m, guard = 0;
    while ((m = re.exec(v)) && guard++ < 20000) {
      if (m[0] === "") { re.lastIndex++; continue; }
      matches.push([m.index, m.index + m[0].length]);
    }
  }
  function syncBox() {
    var cs = getComputedStyle(ta);
    ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "tabSize", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "wordSpacing"].forEach(function (p) { hl.style[p] = cs[p]; });
    hl.style.left = ta.offsetLeft + "px";
    hl.style.top = ta.offsetTop + "px";
    hl.style.width = ta.clientWidth + "px";
    hl.style.height = ta.clientHeight + "px";
    hlInner.style.transform = "translateY(" + (-ta.scrollTop) + "px)";
  }
  function paint() {
    if (panel.hidden || !matches.length) { hlInner.innerHTML = ""; hl.classList.remove("on"); return; }
    var v = ta.value, out = "", last = 0;
    for (var i = 0; i < matches.length; i++) {
      var a = matches[i][0], b = matches[i][1];
      out += esc(v.slice(last, a)) + '<mark' + (i === cur ? ' class="cur"' : "") + ">" + esc(v.slice(a, b)) + "</mark>";
      last = b;
    }
    hlInner.innerHTML = out + esc(v.slice(last)) + "\n ";
    hl.classList.add("on");
    syncBox();
  }
  function showCount() {
    fCount.classList.toggle("is-err", !!reErr || (!!fFind.value && !matches.length));
    fCount.textContent = reErr || (fFind.value ? (matches.length ? (cur + 1) + "/" + matches.length : T.noMatch) : "");
  }
  function pickNear() {
    var p = ta.selectionStart;
    cur = -1;
    for (var i = 0; i < matches.length; i++) if (matches[i][0] >= p) { cur = i; break; }
    if (cur < 0 && matches.length) cur = 0;
  }
  function refresh(keep) {
    compute();
    if (!keep || cur >= matches.length) pickNear(); else if (cur < 0 && matches.length) cur = 0;
    paint(); showCount();
  }
  function reveal() {
    if (cur < 0) return;
    var mk = hlInner.querySelector("mark.cur");
    if (mk) {
      var top = mk.offsetTop, h = ta.clientHeight;
      if (top < ta.scrollTop + 20 || top > ta.scrollTop + h - 40) ta.scrollTop = Math.max(0, top - h / 3);
      syncBox();
    }
    ta.setSelectionRange(matches[cur][0], matches[cur][1]);
  }
  function go(d) {
    if (!matches.length) return;
    cur = (cur + d + matches.length) % matches.length;
    paint(); showCount(); reveal();
  }
  function replaceText(src, q, rep, o) {
    var re = buildRe(q, o), n = 0;
    var out = src.replace(re, function () {
      n++;
      var args = arguments, groups = typeof args[args.length - 1] === "object" ? args[args.length - 1] : null;
      if (!o.regex) return rep;
      return rep.replace(/\$(\d{1,2}|&|<([^>]+)>)/g, function (all, k, name) {
        if (k === "&") return args[0];
        if (name) return groups && groups[name] != null ? groups[name] : "";
        var gi = +k; return gi > 0 && gi < args.length - 2 && typeof args[gi] === "string" ? args[gi] : (gi === 0 ? all : "");
      });
    });
    return { text: out, n: n };
  }
  function replaceOne() {
    if (cur < 0 || !matches.length) return;
    var m = matches[cur], seg = ta.value.slice(m[0], m[1]);
    var r = replaceText(seg, fFind.value, fRep.value, opts);
    ta.focus(); ta.setSelectionRange(m[0], m[1]);
    var ok = false;
    try { ok = document.execCommand("insertText", false, r.text); } catch (e) {}
    if (!ok) { ta.setRangeText(r.text, m[0], m[1], "end"); ta.dispatchEvent(new Event("input", { bubbles: true })); }
    ta.setSelectionRange(m[0] + r.text.length, m[0] + r.text.length);
    refresh(false); reveal(); fFind.focus();
  }
  function replaceAll() {
    if (!fFind.value) return;
    var r;
    try { r = replaceText(ta.value, fFind.value, fRep.value, opts); } catch (e) { toast(T.badRegex, "err"); return; }
    if (!r.n) { toast(T.noMatch); return; }
    setAll(r.text); refresh(false); fFind.focus();
    toast(fmt(T.replacedN, [r.n]), "ok");
  }
  function openFind(focusRep) {
    panel.hidden = false;
    var s = ta.value.slice(ta.selectionStart, ta.selectionEnd);
    if (s && s.indexOf("\n") < 0 && s.length < 200) fFind.value = s;
    refresh(false);
    (focusRep && fFind.value ? fRep : fFind).focus();
    (focusRep && fFind.value ? fRep : fFind).select();
  }
  function closeFind() { panel.hidden = true; paint(); ta.focus(); }
  findBtn.addEventListener("click", function () { panel.hidden ? openFind(false) : closeFind(); });
  fFind.addEventListener("input", function () { refresh(false); if (matches.length) reveal(), fFind.focus(); });
  panel.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { e.preventDefault(); closeFind(); }
    else if (e.key === "Enter" && e.target === fFind) { e.preventDefault(); go(e.shiftKey ? -1 : 1); }
    else if (e.key === "Enter" && e.target === fRep) { e.preventDefault(); (e.ctrlKey || e.metaKey) ? replaceAll() : replaceOne(); }
    });
  $(".fp-prev").addEventListener("click", function () { go(-1); });
  $(".fp-next").addEventListener("click", function () { go(1); });
  $(".fp-one").addEventListener("click", replaceOne);
  $(".fp-all").addEventListener("click", replaceAll);
  $(".fp-close").addEventListener("click", closeFind);
  var inRaf;
  ta.addEventListener("input", function () { if (!panel.hidden) { cancelAnimationFrame(inRaf); inRaf = requestAnimationFrame(function () { refresh(true); }); } });
  ta.addEventListener("scroll", function () { if (!panel.hidden) syncBox(); });
  window.addEventListener("resize", function () { if (!panel.hidden) paint(); });

  /* ================= 一键排版 ================= */
  var CJK = "\u2e80-\u2fdf\u3040-\u30ff\u3100-\u312f\u3200-\u32ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff";
  var FMT_RULES = [
    { k: "space", md: false }, { k: "punct", md: false }, { k: "fullAlnum", md: false }, { k: "cjkGap", md: false },
    { k: "join", md: false }, { k: "clean", md: false }, { k: "trim", md: false }, { k: "blank", md: false }, { k: "heading", md: true }, { k: "list", md: true }, { k: "block", md: true }, { k: "table", md: true }
  ];
  var fmtOpts = lsGet("ui-fmt-opts", {});
  FMT_RULES.forEach(function (r) { if (fmtOpts[r.k] == null) fmtOpts[r.k] = true; });
  if (fmtOpts.pasteTidy == null) fmtOpts.pasteTidy = true;

  function dispW(s) {
    var w = 0;
    for (var ch of s) w += /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}]/u.test(ch) ? 2 : 1;
    return w;
  }
  function splitRow(line) {
    var s = line.trim().replace(/^\|/, "").replace(/\|$/, "");
    var cells = [], buf = "", inCode = false;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (c === "\\" && s[i + 1] === "|") { buf += "\\|"; i++; continue; }
      if (c === "`") inCode = !inCode;
      if (c === "|" && !inCode) { cells.push(buf.trim()); buf = ""; continue; }
      buf += c;
    }
    cells.push(buf.trim());
    return cells;
  }
  function alignTable(rows) {
    var cells = rows.map(splitRow), n = Math.max.apply(null, cells.map(function (r) { return r.length; }));
    var align = cells[1].map(function (c) { var l = /^:/.test(c), r = /:$/.test(c); return l && r ? "c" : r ? "r" : l ? "l" : ""; });
    var w = [];
    for (var j = 0; j < n; j++) {
      w[j] = 3;
      cells.forEach(function (r, i) { if (i !== 1) w[j] = Math.max(w[j], dispW(r[j] || "")); });
    }
    return cells.map(function (r, i) {
      var out = [];
      for (var j = 0; j < n; j++) {
        if (i === 1) {
          var a = align[j] || "", d = "-".repeat(w[j] - (a === "c" ? 2 : a ? 1 : 0));
          out.push(a === "c" ? ":" + d + ":" : a === "r" ? d + ":" : a === "l" ? ":" + d : d);
        } else {
          var c = r[j] || "", pad = w[j] - dispW(c), a2 = align[j];
          if (a2 === "r") out.push(" ".repeat(pad) + c);
          else if (a2 === "c") out.push(" ".repeat(Math.floor(pad / 2)) + c + " ".repeat(pad - Math.floor(pad / 2)));
          else out.push(c + " ".repeat(pad));
        }
      }
      return "| " + out.join(" | ") + " |";
    });
  }
  var PUNCT = { ",": "，", "!": "！", "?": "？", ":": "：", ";": "；" };
  function fmtLine(line, o, md) {
    var keep = [];
    var hold = function (m) { keep.push(m); return "\uE000" + (keep.length - 1) + "\uE001"; };
    var s = line;
    if (md) s = s.replace(/`+[^`]*`+/g, hold).replace(/\]\([^)]*\)/g, hold).replace(/<[^>\n]+>/g, hold);
    s = s.replace(/(?:https?|ftp):\/\/[^\s\uE000\uE001<>"'\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]+/g, hold).replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, hold);
    if (o.clean) {
      s = s.replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, "").replace(/\u00a0/g, " ");
      s = s.replace(/([！？!?，、；：,;~～])\1+/g, "$1").replace(/。{3,}/g, "……").replace(/…{3,}/g, "……");
      s = s.replace(/（\s*）|【\s*】|「\s*」|《\s*》|〔\s*〕/g, "");
      s = s.replace(/^(\s*)(.*)$/, function (_, ind, rest) { return ind + rest.replace(/[ \t]{2,}(?=\S)/g, " "); });
    }
    if (o.fullAlnum) s = s.replace(/[\uff10-\uff19\uff21-\uff3a\uff41-\uff5a]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); }).replace(/\u3000/g, " ");
    if (o.punct) {
      s = s.replace(new RegExp("([" + CJK + "])\\s*([,!?:;])(?=\\s|$|[" + CJK + "\\uE000])", "g"), function (_, a, p) { return a + PUNCT[p]; });
      s = s.replace(new RegExp("([" + CJK + "])\\.(?=\\s*$|\\s*[" + CJK + "])", "g"), "$1。");
      s = s.replace(new RegExp("\\(([^()]*[" + CJK + "][^()]*)\\)", "g"), "（$1）");
      s = s.replace(/([，。！？：；、])\s+/g, "$1").replace(/\s+([，。！？：；、）」』》】])/g, "$1").replace(/([（「『《【])\s+/g, "$1");
      s = s.replace(/。{2,}/g, "。").replace(/，{2,}/g, "，");
    }
    if (o.cjkGap) s = s.replace(new RegExp("([" + CJK + "])[ \\t]+(?=[" + CJK + "])", "g"), "$1");
    if (o.space) {
      s = s.replace(new RegExp("([" + CJK + "])([A-Za-z0-9\\uE000])", "g"), "$1 $2");
      s = s.replace(new RegExp("([A-Za-z0-9%\\uE001])([" + CJK + "])", "g"), "$1 $2");
    }
    s = s.replace(/\uE000(\d+)\uE001/g, function (_, i) { return keep[+i]; });
    if (md && o.heading) s = s.replace(/^(\s{0,3}#{1,6})(?=[^#\s])/, "$1 ").replace(/^(\s{0,3}#{1,6})\s{2,}/, "$1 ");
    if (md && o.list) s = s.replace(/^(\s*)[*+](\s+)(?!\S*\*\s*$)/, "$1-$2").replace(/^(\s*)-\s{2,}(?=\S)/, "$1- ");
    if (o.trim) s = md && / {2}$/.test(s) && s.trim() ? s.replace(/\s+$/, "  ") : s.replace(/\s+$/, "");
    return s;
  }
  var DECO = /^\s*[=＝\-—–─━═~～*＊#＃·•_＿+＋<>《》☆★◆◇■□●○※.。]{3,}\s*$/;
  var HR = /^ {0,3}([-*_])( *\1){2,} *$/;
  var BULLET = /^(\s*)[●•○◦▪▫■□◆◇★☆►▶▸➤➢❖◎※√✓✔·][ \t\u3000]*(?=\S)/;
  var TERM = new RegExp("[。！？；…：.!?;:」』”\"’）)\\]]$|\\s{2}$");
  var LABEL = /^\s*(?:\*\*)?[^\s，。,.:：]{1,12}(?:\*\*)?\s*[：:]/;
  function isBlock(x, md) {
    if (!x.trim()) return true;
    if (/^\s*(?:[-*+]|\d+[.)、]|[（(]?\d+[)）]|[一二三四五六七八九十]+[、.．])\s/.test(x) || /^\s*[一二三四五六七八九十]+、/.test(x)) return true;
    if (md && (/^\s{0,3}(?:#{1,6}\s|>|\||`{3,}|~{3,}|<)/.test(x) || /^ {4,}|^\t/.test(x) || HR.test(x) || /^\s*=+\s*$/.test(x))) return true;
    return false;
  }
  function joinLines(lines, md) {
    var res = [], fence = null;
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i], f = L.match(/^\s*(`{3,}|~{3,})/);
      if (fence) { res.push(L); if (f && f[1][0] === fence[0]) fence = null; continue; }
      if (f) { fence = f[1]; res.push(L); continue; }
      var P = res.length ? res[res.length - 1] : null;
      var nb = P != null && !isBlock(L, md) && /^\S/.test(L) && P.trim() && !(md && /^\s{0,3}(?:#{1,6}\s|\||`{3,}|~{3,}|<)/.test(P)) && !(md && HR.test(P)) && !TERM.test(P) && !LABEL.test(L) && !LABEL.test(P) && !/^\s*(`{3,}|~{3,})/.test(P);
      if (nb) {
        var soft = /[，、,（(“‘《【\-—]$/.test(P.trim());
        if (soft || dispW(P.trim()) >= 24) {
          var a = P.replace(/\s+$/, ""), b = L.replace(/^\s+/, "");
          var cjkEdge = new RegExp("[" + CJK + "\uff00-\uffef\u3000-\u303f]$").test(a) || new RegExp("^[" + CJK + "\uff00-\uffef\u3000-\u303f]").test(b);
          if (/[A-Za-z]-$/.test(a) && /^[a-z]/.test(b)) res[res.length - 1] = a.slice(0, -1) + b;
          else res[res.length - 1] = a + (cjkEdge ? "" : " ") + b;
          continue;
        }
      }
      res.push(L);
    }
    return res;
  }
  function formatText(text, o, md) {
    var lines = text.replace(/\r\n?/g, "\n").split("\n"), out = [], fence = null, changed = 0;
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i], f = L.match(/^\s*(`{3,}|~{3,})/);
      if (fence) { out.push(L); if (f && f[1][0] === fence[0] && f[1].length >= fence.length) fence = null; continue; }
      if (f) { fence = f[1]; out.push(o.trim ? L.replace(/\s+$/, "") : L); continue; }
      if (md && o.table && /^\s*\|/.test(L) && i + 1 < lines.length && /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/.test(lines[i + 1]) && lines[i + 1].indexOf("-") >= 0) {
        var rows = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(rows.length === 1 ? lines[i] : fmtLine(lines[i], o, md)); i++; }
        i--;
        try { out = out.concat(alignTable(rows)); } catch (e) { out = out.concat(rows); }
        continue;
      }
      if (o.clean) {
        if (DECO.test(L) && !(md && (HR.test(L) || (/^\s*=+\s*$/.test(L) && out.length && out[out.length - 1].trim())))) { out.push(md ? "---" : ""); continue; }
        L = L.replace(BULLET, function (_, ind) { return ind + "- "; });
      }
      out.push(fmtLine(L, o, md));
    }
    if (o.join) out = joinLines(out, md);
    if (md && (o.heading || o.block)) {
      var o2 = [], inF = null;
      var isTbl = function (x) { return /^\s*\|/.test(x || ""); };
      for (var j = 0; j < out.length; j++) {
        var l = out[j], ff = l.match(/^\s*(`{3,}|~{3,})/), opening = false, closing = false;
        if (ff) { if (inF) { closing = true; inF = null; } else { opening = true; inF = ff[1]; } }
        var prev = o2.length ? o2[o2.length - 1] : "", next = j + 1 < out.length ? out[j + 1] : "";
        var isH = o.heading && !inF && !closing && /^\s{0,3}#{1,6}\s/.test(l);
        var tStart = o.block && !inF && !closing && isTbl(l) && !isTbl(prev);
        var tEnd = o.block && !inF && !closing && isTbl(l) && !isTbl(next);
        var before = isH || tStart || (o.block && opening && /^\S/.test(l));
        var after = isH || tEnd || (o.block && closing && /^\S/.test(l));
        if (before && o2.length && prev.trim() !== "") o2.push("");
        o2.push(l);
        if (after && next.trim() !== "") o2.push("");
      }
      out = o2;
    }
    if (o.blank) {
      var o3 = [], blanks = 0, inF2 = null;
      for (var k = 0; k < out.length; k++) {
        var x = out[k], f3 = x.match(/^\s*(`{3,}|~{3,})/);
        if (f3) inF2 = inF2 ? null : f3[1];
        if (!inF2 && !f3 && x.trim() === "") { if (++blanks > 1 || !o3.length) continue; } else blanks = 0;
        o3.push(x);
      }
      while (o3.length && o3[o3.length - 1].trim() === "") o3.pop();
      out = o3;
    }
    var res = out.join("\n") + (out.length ? "\n" : "");
    var a = text.split("\n"), b = res.split("\n");
    for (var z = 0; z < Math.max(a.length, b.length); z++) if (a[z] !== b[z]) changed++;
    return { text: res, changed: changed };
  }
  function runFormat() {
    if (!ta.value.trim()) { toast(T.fmtEmpty); return; }
    var r = formatText(ta.value, fmtOpts, !!C.isMd);
    if (!setAll(r.text)) { toast(T.fmtClean, "ok"); return; }
    toast(fmt(T.fmtDone, [r.changed]), "ok");
  }
  fmtBtn.addEventListener("click", runFormat);

  var fmtMenu = el("div", "ex-menu fmt-menu");
  fmtMenu.hidden = true;
  fmtMenu.setAttribute("role", "menu");
  /* 排版规则：分组 + 小开关，说明放到悬停提示里，菜单更短更清爽 */
  var FMT_GROUPS = [
    { t: T.fmtG_text, ks: ["space", "punct", "fullAlnum", "cjkGap"] },
    { t: T.fmtG_para, ks: ["join", "clean", "trim", "blank"] },
    { t: "Markdown", ks: ["heading", "list", "block", "table"], md: true }
  ];
  var mh = '<div class="fmt-head"><span class="fmt-title">' + T.formatOptions + '</span><button type="button" class="opt-button fmt-run">' + T.fmtRun + "</button></div>";
  mh += '<label class="fmt-paste"><span><b>' + T.fmt_pasteTidy + "</b><small>" + T.fmtd_pasteTidy + '</small></span><input type="checkbox" class="fmt-sw" data-k="pasteTidy"' + (fmtOpts.pasteTidy ? " checked" : "") + "></label>";
  FMT_GROUPS.forEach(function (g) {
    if (g.md && !C.isMd) return;
    mh += '<div class="fmt-group"><div class="fmt-gt">' + g.t + '</div><div class="fmt-chips">';
    g.ks.forEach(function (k) {
      mh += '<label class="fmt-chip" title="' + String(T["fmtd_" + k]).replace(/"/g, "&quot;") + '"><input type="checkbox" data-k="' + k + '"' + (fmtOpts[k] ? " checked" : "") + "><span>" + T["fmt_" + k] + "</span></label>";
    });
    mh += "</div></div>";
  });
  mh += '<div class="fmt-foot">' + T.fmtFoot + "</div>";
  fmtMenu.innerHTML = mh;
  document.body.appendChild(fmtMenu);
  fmtMenu.addEventListener("click", function (e) { e.stopPropagation(); if (e.target.closest(".fmt-run")) { fmtMenu.hidden = true; runFormat(); } });
  fmtMenu.addEventListener("change", function (e) {
    var k = e.target.getAttribute("data-k");
    if (k) { fmtOpts[k] = e.target.checked; lsSet("ui-fmt-opts", fmtOpts); }
  });
  fmtMore.addEventListener("click", function (e) {
    e.stopPropagation();
    fmtMenu.hidden = !fmtMenu.hidden;
    if (!fmtMenu.hidden) {
      var r = fmtGroup.getBoundingClientRect();
      fmtMenu.style.top = (r.bottom + 6) + "px";
      fmtMenu.style.left = Math.max(8, Math.min(r.right - fmtMenu.offsetWidth, window.innerWidth - fmtMenu.offsetWidth - 8)) + "px";
    }
  });
  document.addEventListener("click", function () { fmtMenu.hidden = true; });
  window.addEventListener("resize", function () { fmtMenu.hidden = true; });

  /* ================= 快捷键 ================= */
  document.addEventListener("keydown", function (e) {
    var mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && !e.shiftKey && k === "f") { e.preventDefault(); openFind(false); }
    else if (mod && !e.shiftKey && k === "h") { e.preventDefault(); openFind(true); }
    else if (e.altKey && e.shiftKey && (k === "f" || e.code === "KeyF")) { e.preventDefault(); runFormat(); }
    else if (e.key === "Escape" && !panel.hidden && e.target === ta) { closeFind(); }
  });

  window.__UIX = { formatText: formatText, replaceText: replaceText, fmtOpts: fmtOpts };
  window.__UIToast = toast;
  window.__UISetView = function () {};
  window.__UISetAll = setAll;
})();

(function () {
  var C = window.__UI || {};
  var T = C.t || {};
  var ta = document.getElementById("contents");
  if (!ta || !C.isEdit) return;
  var container = document.querySelector(".note-container");
  var actions = document.querySelector(".topbar-actions");
  var pv = document.getElementById("preview-md");
  var body = document.body;
  var LS = window.localStorage;
  function lsGet(k, d) { try { var v = LS.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function toast(msg) { if (window.__UIToast) window.__UIToast(msg); }
  function insertAt(start, end, text, selS, selE) {
    ta.focus();
    ta.setSelectionRange(start, end);
    var ok = false;
    try { ok = document.execCommand("insertText", false, text); } catch (e) {}
    if (!ok) { ta.setRangeText(text, start, end, "end"); ta.dispatchEvent(new Event("input", { bubbles: true })); }
    if (selS != null) ta.setSelectionRange(start + selS, start + (selE != null ? selE : selS));
  }
  function viewIs(v) { return body.classList.contains("view-" + v); }

  /* ======================= 分类目录（按标题） ======================= */
  var ICON_OL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor" stroke="none"/></svg>';
  var ICON_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
  var ICON_FOLD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 15l5-5 5 5"/></svg>';
  var ICON_UNFOLD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10l5 5 5-5"/></svg>';
  var ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var CARET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';

  var olBtn = el("button", "ghost-btn icon-btn ol-toggle", ICON_OL + "<span>" + T.outline + "</span>");
  olBtn.type = "button"; olBtn.title = T.outline + " (Ctrl+Shift+O)";
  if (actions) actions.insertBefore(olBtn, actions.firstChild);

  var side = el("aside", "outline");
  side.setAttribute("aria-label", T.outline);
  side.innerHTML =
    '<div class="ol-head"><span class="ol-title">' + T.outline + '</span>' +
    '<button type="button" class="ol-ic" data-ol="add" title="' + esc(T.olAdd) + '">' + ICON_PLUS + '</button>' +
    '<button type="button" class="ol-ic" data-ol="foldall" title="' + esc(T.olFoldAll) + '">' + ICON_FOLD + '</button>' +
    '<button type="button" class="ol-ic ol-close" data-ol="close" title="' + esc(T.close) + '">' + ICON_X + '</button></div>' +
    '<div class="ol-body"></div>';
  var olBody = side.querySelector(".ol-body");
  var foldAllBtn = side.querySelector('[data-ol="foldall"]');
  var scrim = el("div", "ol-scrim");
  container.appendChild(side);
  body.appendChild(scrim);

  var FOLD_KEY = "ui-ol-fold:" + location.pathname;
  var folded = lsGet(FOLD_KEY, {});
  var heads = [], tree = [], activeIdx = -1;

  function parseHeads(text) {
    var res = [], re = /^(.*)$/gm, m, fence = null, off = 0, lines = text.split("\n");
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i], f = L.match(/^\s*(`{3,}|~{3,})/);
      if (fence) { if (f && f[1][0] === fence[0] && f[1].length >= fence.length) fence = null; }
      else if (f) fence = f[1];
      else {
        var h = L.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
        if (h) res.push({ lvl: h[1].length, text: h[2].replace(/[*_`~]/g, "").trim() || "…", off: off, end: off + L.length, line: i, all: res.length });
      }
      off += L.length + 1;
    }
    return res;
  }
  function buildTree(hs) {
    var root = { lvl: 0, kids: [] }, stack = [root];
    hs.forEach(function (h) {
      h.kids = [];
      while (stack.length > 1 && stack[stack.length - 1].lvl >= h.lvl) stack.pop();
      h.parent = stack[stack.length - 1];
      h.depth = stack.length - 1;
      h.parent.kids.push(h);
      stack.push(h);
    });
    return root.kids;
  }
  function keyOf(h) { var k = h.text, p = h.parent; while (p && p.text) { k = p.text + "/" + k; p = p.parent; } return h.lvl + ":" + k; }
  function countBody(h, next) { return 0; }
  function renderTree() {
    if (!heads.length) {
      olBody.innerHTML = '<div class="ol-empty">' + T.olEmpty + '<button type="button" class="ol-empty-btn" data-ol="add">' + ICON_PLUS + T.olAdd + '</button></div>';
      foldAllBtn.hidden = true;
      return;
    }
    foldAllBtn.hidden = !heads.some(function (h) { return h.kids.length; });
    var html = "";
    (function walk(list) {
      list.forEach(function (h) {
        var hasKids = h.kids.length > 0, isF = hasKids && folded[keyOf(h)];
        html += '<div class="ol-item lv' + Math.min(h.depth, 3) + (isF ? " folded" : "") + '" data-i="' + h.all + '" style="--d:' + h.depth + '">' +
          (hasKids ? '<button type="button" class="ol-caret" data-fold="' + h.all + '" aria-label="' + esc(T.olFold) + '">' + CARET + "</button>" : '<span class="ol-dot"></span>') +
          '<span class="ol-text" title="' + esc(h.text) + '">' + esc(h.text) + "</span>" +
          (hasKids ? '<span class="ol-n">' + h.kids.length + "</span>" : "") + "</div>";
        if (hasKids) { html += '<div class="ol-kids"' + (isF ? " hidden" : "") + ">"; walk(h.kids); html += "</div>"; }
      });
    })(tree);
    olBody.innerHTML = html;
    updateFoldAllIcon();
    markActive(true);
  }
  function updateFoldAllIcon() {
    var any = heads.some(function (h) { return h.kids.length && !folded[keyOf(h)]; });
    foldAllBtn.innerHTML = any ? ICON_FOLD : ICON_UNFOLD;
    foldAllBtn.title = any ? T.olFoldAll : T.olUnfoldAll;
  }
  var lastSrc = null;
  function rebuild() {
    if (ta.value === lastSrc) return;
    lastSrc = ta.value;
    heads = parseHeads(ta.value);
    tree = buildTree(heads);
    tops = null;
    if (isOpen()) renderTree();
  }
  var rbTimer;
  ta.addEventListener("input", function () { clearTimeout(rbTimer); rbTimer = setTimeout(rebuild, ta.value.length > 30000 ? 500 : 200); });

  /* 计算每个标题在 textarea 里的纵向位置（一次镜像排版） */
  var mirror = null, tops = null;
  function measure() {
    if (!mirror) { mirror = el("div", "ta-mirror"); mirror.setAttribute("aria-hidden", "true"); body.appendChild(mirror); }
    var cs = getComputedStyle(ta);
    ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "wordSpacing", "tabSize", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderLeftWidth", "borderRightWidth", "boxSizing", "textIndent", "wordBreak", "overflowWrap"].forEach(function (p) { mirror.style[p] = cs[p]; });
    mirror.style.width = ta.clientWidth + "px";
    var v = ta.value, pos = 0, frag = "";
    heads.forEach(function (h, i) { frag += esc(v.slice(pos, h.off)) + '<span data-m="' + i + '"></span>'; pos = h.off; });
    mirror.innerHTML = frag;
    var spans = mirror.querySelectorAll("span[data-m]");
    tops = Array.prototype.map.call(spans, function (s) { return s.offsetTop; });
  }
  function pvHeads() { return pv ? pv.querySelectorAll("h1,h2,h3,h4,h5,h6") : []; }

  function jump(i) {
    var h = heads[i];
    if (!h) return;
    if (!viewIs("preview")) {
      if (!tops) measure();
      var top = tops[i] || 0;
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(h.off, h.end);
      ta.scrollTop = Math.max(0, top - 12);
    }
    if (pv && !viewIs("edit") && pv.offsetParent) {
      var ph = pvHeads()[i];
      if (ph) requestAnimationFrame(function () {
        pv.scrollTop = ph.getBoundingClientRect().top - pv.getBoundingClientRect().top + pv.scrollTop - 10;
      });
    }
    setActive(i);
    if (isDrawer()) setOpen(false);
  }
  function setActive(i) {
    if (i === activeIdx) return;
    activeIdx = i;
    markActive();
  }
  function markActive(noScroll) {
    var old = olBody.querySelector(".ol-item.on");
    if (old) old.classList.remove("on");
    var it = olBody.querySelector('.ol-item[data-i="' + activeIdx + '"]');
    if (!it) return;
    // 当前位置在折叠的分类里：高亮可见的父级
    while (it && it.offsetParent === null) {
      var h = heads[+it.getAttribute("data-i")];
      if (!h || !h.parent || h.parent.all == null) break;
      it = olBody.querySelector('.ol-item[data-i="' + h.parent.all + '"]');
    }
    if (!it) return;
    it.classList.add("on");
    if (!noScroll) {
      var r = it.getBoundingClientRect(), b = olBody.getBoundingClientRect();
      if (r.top < b.top || r.bottom > b.bottom) olBody.scrollTop += r.top - b.top - b.height / 3;
    }
  }
  var spyRaf = 0;
  function spy() {
    if (!isOpen() || !heads.length) return;
    cancelAnimationFrame(spyRaf);
    spyRaf = requestAnimationFrame(function () {
      var idx = -1;
      if (viewIs("preview") && pv) {
        var hs = pvHeads(), base = pv.getBoundingClientRect().top + 40;
        for (var i = 0; i < hs.length; i++) { if (hs[i].getBoundingClientRect().top <= base) idx = i; else break; }
      } else {
        if (!tops) measure();
        var y = ta.scrollTop + 40;
        for (var j = 0; j < tops.length; j++) { if (tops[j] <= y) idx = j; else break; }
      }
      setActive(idx < 0 ? 0 : idx);
    });
  }
  ta.addEventListener("scroll", spy, { passive: true });
  if (pv) pv.addEventListener("scroll", spy, { passive: true });
  window.addEventListener("resize", function () { tops = null; spy(); });

  function toggleFold(i, force) {
    var h = heads[i];
    if (!h || !h.kids.length) return;
    var k = keyOf(h), v = force != null ? force : !folded[k];
    if (v) folded[k] = 1; else delete folded[k];
    lsSet(FOLD_KEY, folded);
    var it = olBody.querySelector('.ol-item[data-i="' + i + '"]');
    if (it) { it.classList.toggle("folded", v); var kids = it.nextElementSibling; if (kids && kids.classList.contains("ol-kids")) kids.hidden = v; }
    updateFoldAllIcon();
    markActive(true);
  }
  function foldAll() {
    var any = heads.some(function (h) { return h.kids.length && !folded[keyOf(h)]; });
    heads.forEach(function (h) { if (h.kids.length) { if (any) folded[keyOf(h)] = 1; else delete folded[keyOf(h)]; } });
    lsSet(FOLD_KEY, folded);
    renderTree();
  }
  function addCategory() {
    var v = ta.value, p = ta.selectionEnd;
    // 当前分类的级别：光标前最近的标题
    var lvl = 2;
    for (var i = heads.length - 1; i >= 0; i--) if (heads[i].off <= p) { lvl = heads[i].lvl; break; }
    if (!heads.length) lvl = 2;
    var lineEnd = v.indexOf("\n", p); if (lineEnd < 0) lineEnd = v.length;
    var before = v.slice(0, lineEnd), pre = !before.trim() ? "" : /\n\s*$/.test(before) ? "\n" : "\n\n";
    var name = T.olNew, mark = "#".repeat(lvl) + " ";
    var text = pre + mark + name + "\n\n";
    insertAt(lineEnd, lineEnd, text, pre.length + mark.length, pre.length + mark.length + name.length);
    if (isDrawer()) setOpen(false);
    rebuild();
  }

  side.addEventListener("click", function (e) {
    var b = e.target.closest("[data-ol]");
    if (b) { var a = b.getAttribute("data-ol"); if (a === "add") addCategory(); else if (a === "foldall") foldAll(); else if (a === "close") setOpen(false); return; }
    var c = e.target.closest("[data-fold]");
    if (c) { e.stopPropagation(); toggleFold(+c.getAttribute("data-fold")); return; }
    var it = e.target.closest(".ol-item");
    if (it) jump(+it.getAttribute("data-i"));
  });
  side.addEventListener("dblclick", function (e) {
    var it = e.target.closest(".ol-item");
    if (it && !e.target.closest("[data-fold]")) toggleFold(+it.getAttribute("data-i"));
  });
  scrim.addEventListener("click", function () { setOpen(false); });

  var mq = window.matchMedia("(max-width: 900px)");
  function isDrawer() { return mq.matches; }
  function isOpen() { return body.classList.contains("ol-open"); }
  function setOpen(v, silent) {
    body.classList.toggle("ol-open", v);
    olBtn.classList.toggle("on", v);
    olBtn.setAttribute("aria-pressed", String(v));
    if (!isDrawer() && !silent) lsSet("ui-outline", v);
    if (v) { lastSrc = null; rebuild(); renderTree(); spy(); }
    tops = null;
    placeSide();
    window.dispatchEvent(new Event("resize"));
  }
  function placeSide() {
    var tb = document.querySelector(".topbar");
    if (tb) container.style.setProperty("--ol-top", (tb.offsetTop + tb.offsetHeight + 12) + "px");
  }
  window.addEventListener("resize", placeSide);
  olBtn.addEventListener("click", function () { setOpen(!isOpen()); });
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "O" || e.key === "o")) { e.preventDefault(); setOpen(!isOpen()); }
    if (e.key === "Escape" && isDrawer() && isOpen()) setOpen(false);
  });
  rebuild();
  var pref = lsGet("ui-outline", null);
  setOpen(!isDrawer() && (pref === true || (pref == null && heads.length >= 2)), true);
  if (mq.addEventListener) mq.addEventListener("change", function () { setOpen(!isDrawer() && lsGet("ui-outline", false), true); });

  /* ======================= 格式刷（仅 Markdown） ======================= */
  if (!C.isMd) return;
  var tb = document.querySelector(".md-toolbar");
  var strikeBtn = tb && tb.querySelector('[data-act="ol"]');
  if (!tb) return;
  var ICON_BRUSH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h12v5H4z"/><path d="M16 6.5h3.5V12H11v3"/><path d="M9.5 15h3v5.5h-3z"/></svg>';
  var brush = el("button", "tb-btn brush-btn", ICON_BRUSH + "<span>" + esc(T.brush) + "</span>");
  brush.type = "button";
  brush.title = T.brush + " — " + T.brushTip;
  brush.setAttribute("aria-label", T.brush);
  brush.setAttribute("aria-pressed", "false");
  if (strikeBtn) strikeBtn.parentNode.insertBefore(brush, strikeBtn.nextSibling); else tb.insertBefore(brush, tb.firstChild);

  var LINE_RE = /^(\s*)(#{1,6}\s+|>\s?|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+)?/;
  var MARKS = [["**", "bold"], ["~~", "strike"], ["`", "code"], ["*", "italic"], ["_", "italic"], ["==", "mark"]];
  var picked = null, sticky = false;

  function lineAt(v, p) { var s = v.lastIndexOf("\n", p - 1) + 1, e = v.indexOf("\n", p); if (e < 0) e = v.length; return [s, e]; }
  // 找出光标/选区所在位置被哪些行内标记包住
  function inlineAt(line, a, b) {
    var res = {}, spans = [], re = /(\*\*|~~|==|`|\*|_)(?=\S)([\s\S]*?\S)\1/g, m;
    // 先剥掉代码，避免把代码里的 * 当格式
    while ((m = re.exec(line))) {
      var mk = m[1];
      if (mk === "_" && (/\w/.test(line[m.index - 1] || "") || /\w/.test(line[re.lastIndex] || ""))) continue;
      spans.push({ s: m.index, e: re.lastIndex, mk: mk, inner: [m.index + mk.length, re.lastIndex - mk.length] });
      // 允许嵌套：在内部继续找
      re.lastIndex = m.index + mk.length;
    }
    spans.forEach(function (sp) {
      if (a >= sp.s && b <= sp.e && !(a === b && (a === sp.s || a === sp.e) && false)) {
        var kind = MARKS.filter(function (x) { return x[0] === sp.mk; })[0][1];
        if (!(kind === "italic" && sp.mk === "*" && spans.some(function (o) { return o.mk === "**" && o.s === sp.s; }))) res[kind] = sp.mk;
      }
    });
    // ***粗斜体*** 情况
    if (res.bold && /\*\*\*/.test(line)) {
      var t = line.match(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/);
      if (t && a >= t.index && b <= t.index + t[0].length) res.italic = "*";
    }
    return res;
  }
  function pick() {
    var v = ta.value, a = ta.selectionStart, b = ta.selectionEnd, le = lineAt(v, a), line = v.slice(le[0], le[1]);
    var lm = line.match(LINE_RE), prefix = lm[2] ? lm[2].replace(/\d+/, "1") : "";
    var inl = inlineAt(line, a - le[0], Math.min(b, le[1]) - le[0]);
    // 选区本身就带着标记（如选中了 **粗体**）
    var sel = v.slice(a, b);
    MARKS.forEach(function (x) { var k = x[0]; if (sel.length > 2 * k.length && sel.indexOf(k) === 0 && sel.lastIndexOf(k) === sel.length - k.length) inl[x[1]] = inl[x[1]] || k; });
    return { prefix: prefix, inl: inl };
  }
  function describe(f) {
    var n = [];
    if (/^#/.test(f.prefix)) n.push(T.fh.replace("{0}", f.prefix.trim().length));
    else if (/^>/.test(f.prefix)) n.push(T.fq);
    else if (/\[/.test(f.prefix)) n.push(T.ft);
    else if (/^\d/.test(f.prefix)) n.push(T.fo);
    else if (f.prefix) n.push(T.fu);
    if (f.inl.bold) n.push(T.fb);
    if (f.inl.italic) n.push(T.fi);
    if (f.inl.strike) n.push(T.fs);
    if (f.inl.code) n.push(T.fc);
    if (f.inl.mark) n.push(T.fm);
    return n.length ? n.join(" + ") : T.fplain;
  }
  function stripInline(s) {
    var prev;
    do {
      prev = s;
      s = s.replace(/^\*\*\*([\s\S]+)\*\*\*$/, "$1").replace(/^\*\*([\s\S]+)\*\*$/, "$1").replace(/^~~([\s\S]+)~~$/, "$1").replace(/^==([\s\S]+)==$/, "$1")
        .replace(/^`([^`]+)`$/, "$1").replace(/^\*([^*][\s\S]*)\*$/, "$1").replace(/^_([^_][\s\S]*)_$/, "$1");
    } while (s !== prev);
    return s;
  }
  function wrapInline(s, inl) {
    var lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0], core = s.trim();
    if (!core) return s;
    core = stripInline(core);
    if (inl.code) core = "`" + core + "`";
    if (inl.mark) core = "==" + core + "==";
    if (inl.italic) core = "*" + core + "*";
    if (inl.bold) core = "**" + core + "**";
    if (inl.strike) core = "~~" + core + "~~";
    return lead + core + tail;
  }
  function apply(f) {
    var v = ta.value, a = ta.selectionStart, b = ta.selectionEnd;
    if (a === b) return false;
    if (v[b - 1] === "\n" && b - 1 > a) b--;
    var hasInl = Object.keys(f.inl).length > 0, plain = !hasInl && !f.prefix;
    var ls = lineAt(v, a)[0], le = lineAt(v, b)[1], block = v.slice(ls, le);
    var rA = a - ls, rB = b - ls;
    // 选区紧挨着的旧标记一起换掉（如只选中了 **文字** 里的“文字”）
    var grew = true;
    while (grew) {
      grew = false;
      ["**", "~~", "==", "`", "*", "_"].forEach(function (k) {
        if (rA >= k.length && block.slice(rA - k.length, rA) === k && block.slice(rB, rB + k.length) === k) { rA -= k.length; rB += k.length; grew = true; }
      });
    }
    // 选区从行首开始时，不把行首的 # / - / > 当成正文
    var mid = block.slice(rA, rB).split("\n").map(function (L, idx) {
      var head = "", body = L;
      if (idx > 0 || rA === 0) { var m = L.match(LINE_RE); head = m[0]; body = L.slice(head.length); }
      if (!body.trim()) return L;
      return head + (hasInl ? wrapInline(body, f.inl) : body.replace(body.trim(), stripInline(body.trim())));
    }).join("\n");
    var block2 = block.slice(0, rA) + mid + block.slice(rB);
    if (f.prefix || plain) {
      var n = 0;
      block2 = block2.split("\n").map(function (L) {
        if (!L.trim()) return L;
        var m = L.match(LINE_RE), px = f.prefix;
        n++;
        if (/^\d/.test(px)) px = n + px.replace(/^\d+/, "");
        return m[1] + px + L.slice(m[0].length);
      }).join("\n");
    }
    if (block2 === block) return true;
    insertAt(ls, le, block2, 0, block2.length);
    return true;
  }
  function setBrush(f, keep) {
    picked = f; sticky = !!keep;
    brush.classList.toggle("on", !!f);
    brush.classList.toggle("sticky", !!keep);
    brush.setAttribute("aria-pressed", String(!!f));
    body.classList.toggle("brushing", !!f);
    if (f) toast(T.brushOn.replace("{0}", describe(f)) + (keep ? T.brushSticky : ""));
  }
  var clickTimer = 0;
  brush.addEventListener("mousedown", function (e) { e.preventDefault(); });
  brush.addEventListener("click", function () {
    if (picked && !clickTimer) { if (sticky) { setBrush(null); return; } }
    clearTimeout(clickTimer);
    var f = picked || pick();
    clickTimer = setTimeout(function () { clickTimer = 0; }, 300);
    setBrush(f, false);
  });
  brush.addEventListener("dblclick", function () { clearTimeout(clickTimer); clickTimer = 0; setBrush(picked || pick(), true); });

  function tryPaint() {
    if (!picked || ta.selectionStart === ta.selectionEnd) return;
    if (apply(picked)) { if (!sticky) setBrush(null); }
  }
  ta.addEventListener("mouseup", function () { setTimeout(tryPaint, 0); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && picked) { setBrush(null); }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "C" || e.key === "c") && e.target === ta && e.altKey) { e.preventDefault(); setBrush(pick(), false); }
  });
  window.__UIX = window.__UIX || {};
  window.__UIX.pickFmt = pick; window.__UIX.applyFmt = apply; window.__UIX.outline = function () { return heads; };
})();


(function () {
  var C = window.__UI || {};
  var T = C.t || {};
  var ta = document.getElementById("contents");
  if (!ta || !C.isEdit) return;
  var body = document.body, root = document.documentElement;
  var actions = document.querySelector(".topbar-actions");
  var LS = window.localStorage;
  function lsGet(k, d) { try { var v = LS.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function fmt(s, a) { return String(s).replace(/\{(\d)\}/g, function (_, i) { return a[+i]; }); }
  function toast(m, k) { if (window.__UIToast) window.__UIToast(m, k); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  var LANG = (document.documentElement.lang || "en").slice(0, 2);
  function place(menu, anchor) {
    var r = anchor.getBoundingClientRect();
    menu.style.top = (r.bottom + 6) + "px";
    menu.style.left = Math.max(8, Math.min(r.right - menu.offsetWidth, window.innerWidth - menu.offsetWidth - 8)) + "px";
  }

  /* ======================= 显示设置：主题 / 字号 / 宽度 / 高亮 / 专注 ======================= */
  var ICON_AA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 19l5-14 5 14M4.8 14h6.4"/><path d="M15 19l3.5-9 3.5 9M16 16.5h5" stroke-width="1.7"/></svg>';
  var ICON_HIST = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3 4v4.5h4.5"/><path d="M12 7.5V12l3 2"/></svg>';
  var ICON_FOCUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/></svg>';

  var prefs = {
    theme: lsGet("ui-theme", "auto"),
    fs: lsGet("ui-fs", "m"),
    width: lsGet("ui-width", "narrow"),
    mdhl: lsGet("ui-mdhl", true),
    font: lsGet("ui-font", "sans"),
    lh: lsGet("ui-lh", "normal"),
    curline: lsGet("ui-curline", true),
    typewriter: lsGet("ui-typewriter", false),
    autosave: String(lsGet("ui-autosave", "30"))
  };
  function applyPrefs() {
    if (prefs.theme === "auto") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", prefs.theme);
    ["s", "m", "l"].forEach(function (x) { body.classList.toggle("fs-" + x, prefs.fs === x); });
    body.classList.toggle("w-narrow", prefs.width === "narrow");
    body.classList.toggle("font-mono", prefs.font === "mono");
    ["tight", "normal", "loose"].forEach(function (x) { body.classList.toggle("lh-" + x, prefs.lh === x); });
    body.classList.toggle("typewriter", !!prefs.typewriter);
    var dark = prefs.theme === "dark" || (prefs.theme === "auto" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
    var meta = document.querySelectorAll('meta[name="theme-color"]');
    Array.prototype.forEach.call(meta, function (m) { if (prefs.theme !== "auto") { m.setAttribute("content", dark ? "#141518" : "#eef1f5"); m.removeAttribute("media"); } });
    window.dispatchEvent(new Event("resize"));
    try { window.dispatchEvent(new Event("ui:prefs")); } catch (e) {}
  }
  applyPrefs();

  var histBtn = el("button", "ghost-btn icon-btn hist-btn", ICON_HIST + "<span>" + esc(T.history) + "</span>");
  histBtn.type = "button"; histBtn.title = T.history + " (Ctrl+Shift+H)";
  var dispBtn = el("button", "ghost-btn icon-btn disp-btn", ICON_AA);
  dispBtn.type = "button"; dispBtn.title = T.display; dispBtn.setAttribute("aria-label", T.display); dispBtn.setAttribute("aria-haspopup", "true");
  if (actions) {
    var save = document.getElementById("save-btn");
    actions.insertBefore(histBtn, save || null);
    actions.insertBefore(dispBtn, save || null);
  }

  var dm = el("div", "ex-menu disp-menu");
  dm.hidden = true;
  dm.setAttribute("role", "menu");
  function chk(k) { return '<label class="fmt-opt"><input type="checkbox" data-k="' + k + '"><span>' + esc(T["disp_" + k]) + "<small>" + esc(T["disp_" + k + "_d"]) + "</small></span></label>"; }
  function seg(key, opts) {
    return '<div class="dm-row"><span class="dm-label">' + esc(T["disp_" + key]) + '</span><div class="dm-seg" data-k="' + key + '">' +
      opts.map(function (o) { return '<button type="button" data-v="' + o + '">' + esc(T["disp_" + key + "_" + o]) + "</button>"; }).join("") + "</div></div>";
  }
  dm.innerHTML = '<div class="fmt-title">' + esc(T.display) + "</div>" +
    seg("theme", ["auto", "light", "dark"]) + seg("font", ["sans", "mono"]) + seg("fs", ["s", "m", "l"]) + seg("lh", ["tight", "normal", "loose"]) + seg("width", ["narrow", "full"]) + seg("autosave", ["10", "30", "120", "off"]) +
    chk("curline") + chk("typewriter") + (C.isMd ? chk("mdhl") : "") +
    '<button type="button" class="dm-focus">' + ICON_FOCUS + "<span>" + esc(T.focus) + "</span><kbd>Ctrl+Shift+F</kbd></button>";
  body.appendChild(dm);
  function syncMenu() {
    Array.prototype.forEach.call(dm.querySelectorAll(".dm-seg"), function (g) {
      var k = g.getAttribute("data-k");
      Array.prototype.forEach.call(g.children, function (b) { b.classList.toggle("on", b.getAttribute("data-v") === prefs[k]); });
    });
    Array.prototype.forEach.call(dm.querySelectorAll("input[data-k]"), function (cb) { cb.checked = !!prefs[cb.getAttribute("data-k")]; });
  }
  dm.addEventListener("click", function (e) {
    e.stopPropagation();
    var b = e.target.closest(".dm-seg button");
    if (b) {
      var k = b.parentNode.getAttribute("data-k");
      prefs[k] = b.getAttribute("data-v");
      lsSet("ui-" + k, prefs[k]);
      if (k === "autosave" && window.__UISetAuto) window.__UISetAuto(prefs[k]);
      applyPrefs(); syncMenu();
      return;
    }
    if (e.target.closest(".dm-focus")) { dm.hidden = true; setFocus(true); }
  });
  dm.addEventListener("change", function (e) {
    var k = e.target.getAttribute("data-k");
    if (!k) return;
    prefs[k] = e.target.checked; lsSet("ui-" + k, prefs[k]);
    if (k === "mdhl") paintMd(true); else applyPrefs();
  });
  dispBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    dm.hidden = !dm.hidden;
    if (!dm.hidden) { syncMenu(); place(dm, dispBtn); }
  });
  document.addEventListener("click", function () { dm.hidden = true; });
  window.addEventListener("resize", function () { dm.hidden = true; });
  if (window.matchMedia) {
    var mqd = matchMedia("(prefers-color-scheme: dark)");
    if (mqd.addEventListener) mqd.addEventListener("change", function () { if (prefs.theme === "auto") applyPrefs(); });
  }

  /* ---------- 专注模式 ---------- */
  var exitFocus = el("button", "focus-exit", esc(T.focusExit) + " <kbd>Esc</kbd>");
  exitFocus.type = "button";
  body.appendChild(exitFocus);
  function setFocus(v) {
    body.classList.toggle("focus-mode", v);
    window.dispatchEvent(new Event("resize"));
    ta.focus();
    if (v) toast(T.focusOn);
  }
  exitFocus.addEventListener("click", function () { setFocus(false); });

  /* ======================= 编辑区 Markdown 轻高亮 ======================= */
  var layer3 = ta.parentNode;
  var mh = el("div", "md-hl"), mhIn = el("div", "md-hl-inner");
  mh.setAttribute("aria-hidden", "true");
  mh.appendChild(mhIn);
  layer3.insertBefore(mh, ta);
  var MAXHL = 40000, mhTimer = 0, mhLast = null;
  function mhOn() { return C.isMd && prefs.mdhl && ta.value.length <= MAXHL && !document.querySelector(".hl-backdrop.on"); }
  function mhSync() {
    var cs = getComputedStyle(ta);
    ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "tabSize", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "wordSpacing", "wordBreak", "overflowWrap"].forEach(function (p) { mh.style[p] = cs[p]; });
    mh.style.left = ta.offsetLeft + "px";
    mh.style.top = ta.offsetTop + "px";
    mh.style.width = ta.clientWidth + "px";
    mh.style.height = ta.clientHeight + "px";
    mhIn.style.transform = "translateY(" + (-ta.scrollTop) + "px)";
  }
  /* 「墨水」高亮：叠在输入框背后用彩色文字显示，输入框本身文字透明，光标照常。
     只改颜色和描边（不改字号/字宽），保证与输入框逐字对齐。 */
  var MK = function (m) { return '<span class="mh-mk">' + m + "</span>"; };
  function inl(s) {
    // s 已转义；先把行内代码挖出来，避免里面的 * 被当格式
    var keep = [];
    s = s.replace(/(`+)([^`]+?)\1/g, function (m, t, c) { keep.push(MK(t) + '<span class="mh-c">' + c + "</span>" + MK(t)); return "\uE000" + (keep.length - 1) + "\uE001"; });
    s = s
      .replace(/(\*\*|__)(?=\S)([^*_\n]*?\S)\1/g, function (m, k, c) { return MK(k) + '<span class="mh-b">' + c + "</span>" + MK(k); })
      .replace(/(^|[^*\w])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)/g, function (m, p, c) { return p + MK("*") + '<span class="mh-i">' + c + "</span>" + MK("*"); })
      .replace(/~~(?=\S)([^~\n]*?\S)~~/g, function (m, c) { return MK("~~") + '<span class="mh-s">' + c + "</span>" + MK("~~"); })
      .replace(/==(?=\S)([^=\n]*?\S)==/g, function (m, c) { return MK("==") + '<span class="mh-m">' + c + "</span>" + MK("=="); })
      .replace(/(!?\[)([^\]\n]*)(\]\()([^)\s]*)(\))/g, function (m, a, t, b, u, c) { return MK(a) + '<span class="mh-a">' + t + "</span>" + MK(b + u + c); });
    return s.replace(/\uE000(\d+)\uE001/g, function (_, i) { return keep[+i]; });
  }
  function renderMd(v) {
    var lines = v.split("\n"), out = [], fence = null;
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i], e = esc(L), f = L.match(/^\s*(`{3,}|~{3,})/);
      if (fence) { out.push(f && f[1][0] === fence[0] ? MK(e) : '<span class="mh-cb">' + e + "</span>"); if (f && f[1][0] === fence[0]) fence = null; continue; }
      if (f) { fence = f[1]; out.push(MK(e)); continue; }
      var h = e.match(/^( {0,3})(#{1,6})(\s.*)?$/);
      if (h && (h[3] || /^ {0,3}#{1,6}$/.test(L))) { out.push(h[1] + '<span class="mh-h mh-h' + h[2].length + '">' + MK(h[2]) + inl(h[3] || "") + "</span>"); continue; }
      var q = e.match(/^(\s*(?:&gt;\s?)+)(.*)$/);
      if (q) { out.push(MK(q[1]) + '<span class="mh-q">' + inl(q[2]) + "</span>"); continue; }
      if (/^\s*\|/.test(L)) {
        if (/^\s*\|?[\s:|-]+\|?\s*$/.test(L) && L.indexOf("-") >= 0) { out.push(MK(e)); continue; }
        var isHead = i + 1 < lines.length && /^\s*\|?\s*:?-{1,}/.test(lines[i + 1]) && !/^\s*\|/.test(lines[i - 1] || "");
        out.push('<span class="mh-tr' + (isHead ? " mh-th" : "") + '">' + inl(e).replace(/\|/g, MK("|")) + "</span>");
        continue;
      }
      var t = e.match(/^(\s*)([-*+])(\s+)(\[[ xX]\])(.*)$/);
      if (t) { var done = /x/i.test(t[4]); out.push(t[1] + '<span class="mh-li">' + t[2] + "</span>" + t[3] + '<span class="mh-t' + (done ? " done" : "") + '">' + t[4] + "</span>" + (done ? '<span class="mh-done">' + inl(t[5]) + "</span>" : inl(t[5]))); continue; }
      var li = e.match(/^(\s*)([-*+]|\d+[.)])(\s.*)$/);
      if (li) { out.push(li[1] + '<span class="mh-li' + (/\d/.test(li[2]) ? " mh-ol" : "") + '">' + li[2] + "</span>" + inl(li[3])); continue; }
      if (/^ {0,3}([-*_])( *\1){2,} *$/.test(L)) { out.push(MK(e)); continue; }
      out.push(inl(e));
    }
    return out.join("\n") + "\n ";
  }
  function paintMd(force) {
    if (!mhOn()) { mh.classList.remove("on"); body.classList.remove("mh-ink"); mhIn.innerHTML = ""; mhLast = null; return; }
    if (force || ta.value !== mhLast) { mhLast = ta.value; mhIn.innerHTML = renderMd(mhLast); }
    mh.classList.add("on");
    body.classList.add("mh-ink");
    mhSync();
  }
  // 文字透明后必须同步重绘，否则刚打的字会“闪一下”；超长文档自动退回普通显示
  function schedMd() { clearTimeout(mhTimer); paintMd(); }
  if (C.isMd) {
    ta.addEventListener("input", schedMd);
    ta.addEventListener("compositionupdate", function () { setTimeout(schedMd, 0); });
    ta.addEventListener("scroll", function () { if (mh.classList.contains("on")) mhIn.style.transform = "translateY(" + (-ta.scrollTop) + "px)"; }, { passive: true });
    window.addEventListener("resize", function () { clearTimeout(mhTimer); mhTimer = setTimeout(function () { paintMd(true); }, 80); });
    // 查找面板开关时让位
    var fp = document.querySelector(".hl-backdrop");
    if (fp && window.MutationObserver) new MutationObserver(function () { paintMd(true); }).observe(fp, { attributes: true, attributeFilter: ["class"] });
    setTimeout(function () { paintMd(true); }, 0);
  }

  /* ======================= 页脚「上次保存」：按语言显示相对时间 ======================= */
  var rtf = window.Intl && Intl.RelativeTimeFormat ? new Intl.RelativeTimeFormat(LANG === "zh" ? "zh-CN" : "en", { numeric: "auto" }) : null;
  function rel(ts) {
    var d = Math.round(ts - Date.now() / 1000), a = Math.abs(d);
    if (!rtf) return new Date(ts * 1000).toLocaleString();
    if (a < 45) return rtf.format(0, "second");
    if (a < 3600) return rtf.format(Math.round(d / 60), "minute");
    if (a < 86400) return rtf.format(Math.round(d / 3600), "hour");
    if (a < 2592000) return rtf.format(Math.round(d / 86400), "day");
    if (a < 31536000) return rtf.format(Math.round(d / 2592000), "month");
    return rtf.format(Math.round(d / 31536000), "year");
  }
  function lm() {
    var s = document.querySelector(".last-modified");
    if (!s) {
      var ft = document.querySelector(".footer");
      if (!ft) return null;
      s = el("span", "last-modified"); ft.appendChild(s);
    }
    return s;
  }
  function paintLm() {
    var s = document.querySelector(".last-modified");
    if (!s || !s.getAttribute("data-ts")) return;
    var ts = +s.getAttribute("data-ts");
    s.textContent = T.lastModified + " " + rel(ts);
    var d = new Date(ts * 1000);
    s.title = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }
  window.addEventListener("ui:saved", function (e) {
    var s = lm();
    if (s && e.detail && e.detail.updateAt) { s.setAttribute("data-ts", e.detail.updateAt); paintLm(); }
  });
  paintLm();
  setInterval(paintLm, 30000);

  /* ======================= 历史版本 ======================= */
  var hm = el("div", "guard-modal hist-modal");
  hm.hidden = true;
  hm.innerHTML =
    '<div class="guard-mask"></div><div class="hist-box" role="dialog" aria-modal="true" aria-label="' + esc(T.history) + '">' +
    '<div class="hist-head"><span class="hist-title">' + ICON_HIST + esc(T.history) + '</span><span class="hist-sub"></span>' +
    '<button type="button" class="fp-icon hist-close" aria-label="' + esc(T.close) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
    '<div class="hist-main"><div class="hist-list"></div><div class="hist-view">' +
    '<div class="hist-bar"><div class="dm-seg hist-mode"><button type="button" data-m="diff" class="on">' + esc(T.histDiff) + '</button><button type="button" data-m="full">' + esc(T.histFull) + '</button></div>' +
    '<span class="hist-stat"></span><span class="guard-sp"></span>' +
    '<button type="button" class="ghost-btn hist-copy">' + esc(T.histCopy) + '</button><button type="button" class="opt-button hist-restore">' + esc(T.histRestore) + "</button></div>" +
    '<pre class="hist-pre"></pre></div></div></div>';
  body.appendChild(hm);
  var hList = hm.querySelector(".hist-list"), hPre = hm.querySelector(".hist-pre"), hStat = hm.querySelector(".hist-stat"), hSub = hm.querySelector(".hist-sub");
  var items = [], cache = {}, sel = -1, mode = "diff";
  function api(p) {
    return fetch(location.pathname.replace(/\/+$/, "") + "/history" + p, { headers: { Accept: "application/json" }, credentials: "same-origin" })
      .then(function (r) { return r.json(); }).then(function (r) { if (r.err !== 0) throw new Error(r.msg); return r.data; });
  }
  function when(at) {
    var d = new Date(at * 1000);
    return pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  function diffLines(a, b) {
    var A = a.split("\n"), B = b.split("\n");
    // 去掉相同的头尾，只对中间做 LCS
    var s = 0; while (s < A.length && s < B.length && A[s] === B[s]) s++;
    var ea = A.length, eb = B.length; while (ea > s && eb > s && A[ea - 1] === B[eb - 1]) { ea--; eb--; }
    var a2 = A.slice(s, ea), b2 = B.slice(s, eb), n = a2.length, m = b2.length, mid = [];
    if (n * m > 4e6) {
      a2.forEach(function (l) { mid.push(["-", l]); }); b2.forEach(function (l) { mid.push(["+", l]); });
    } else {
      var dp = []; for (var i = 0; i <= n; i++) { dp.push(new Uint32Array(m + 1)); }
      for (i = n - 1; i >= 0; i--) for (var j = m - 1; j >= 0; j--) dp[i][j] = a2[i] === b2[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      i = 0; j = 0;
      while (i < n && j < m) { if (a2[i] === b2[j]) { mid.push([" ", a2[i]]); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) mid.push(["-", a2[i++]]); else mid.push(["+", b2[j++]]); }
      while (i < n) mid.push(["-", a2[i++]]); while (j < m) mid.push(["+", b2[j++]]);
    }
    return A.slice(0, s).map(function (l) { return [" ", l]; }).concat(mid, A.slice(ea).map(function (l) { return [" ", l]; }));
  }
  function show() {
    var it = items[sel];
    if (!it) { hPre.textContent = ""; hStat.textContent = ""; return; }
    var txt = cache[it.i];
    if (txt == null) { hPre.innerHTML = '<span class="hist-loading">' + esc(T.histLoading) + "</span>"; return; }
    if (mode === "full") { hPre.textContent = txt; hStat.textContent = fmt(T.histChars, [txt.length]); return; }
    // 对比：这一版 → 当前编辑区
    var d = diffLines(txt, ta.value), add = 0, del = 0, html = [], ctx = 3, keep = [];
    d.forEach(function (x, k) { if (x[0] !== " ") { if (x[0] === "+") add++; else del++; for (var q = Math.max(0, k - ctx); q <= Math.min(d.length - 1, k + ctx); q++) keep[q] = 1; } });
    var gap = false;
    d.forEach(function (x, k) {
      if (!keep[k]) { if (!gap) { html.push('<span class="df-gap">⋯</span>'); gap = true; } return; }
      gap = false;
      html.push('<span class="df' + (x[0] === "+" ? " df-add" : x[0] === "-" ? " df-del" : "") + '">' + (x[0] === " " ? "  " : x[0] + " ") + esc(x[1]) + "</span>");
    });
    hPre.innerHTML = add || del ? html.join("") : '<span class="hist-loading">' + esc(T.histSame) + "</span>";
    hStat.innerHTML = add || del ? '<b class="df-n-add">+' + add + '</b> <b class="df-n-del">−' + del + "</b> " + esc(T.histVsNow) : "";
  }
  function pick(k) {
    sel = k;
    Array.prototype.forEach.call(hList.children, function (n, j) { n.classList.toggle("on", j === k); });
    var it = items[k];
    if (!it) return show();
    if (cache[it.i] == null) api("/" + it.i).then(function (d) { cache[it.i] = d.t; if (sel === k) show(); }).catch(function (e) { hPre.textContent = T.histFail + ": " + e.message; });
    show();
  }
  function openHist() {
    hm.hidden = false;
    hList.innerHTML = '<div class="hist-empty">' + esc(T.histLoading) + "</div>";
    hPre.textContent = ""; hStat.textContent = ""; hSub.textContent = "";
    cache = {};
    api("").then(function (list) {
      items = list || [];
      hSub.textContent = items.length ? fmt(T.histCount, [items.length]) : "";
      if (!items.length) { hList.innerHTML = '<div class="hist-empty">' + esc(T.histEmpty) + "</div>"; return; }
      hList.innerHTML = items.map(function (it, k) {
        return '<button type="button" class="hist-item" data-k="' + k + '"><span class="hi-time">' + esc(when(it.at)) + '</span><span class="hi-rel">' + esc(rel(it.at)) + "</span>" +
          '<span class="hi-meta">' + esc(fmt(T.histChars, [it.len])) + (it.tag ? ' · <em>' + esc(T["histTag_" + it.tag] || it.tag) + "</em>" : "") + '</span><span class="hi-head">' + esc(it.head || "") + "</span></button>";
      }).join("");
      pick(0);
    }).catch(function (e) { hList.innerHTML = '<div class="hist-empty">' + esc(T.histFail + ": " + e.message) + "</div>"; });
  }
  function closeHist() { hm.hidden = true; ta.focus(); }
  hList.addEventListener("click", function (e) { var b = e.target.closest("[data-k]"); if (b) pick(+b.getAttribute("data-k")); });
  hm.querySelector(".hist-mode").addEventListener("click", function (e) {
    var b = e.target.closest("[data-m]"); if (!b) return;
    mode = b.getAttribute("data-m");
    Array.prototype.forEach.call(b.parentNode.children, function (x) { x.classList.toggle("on", x === b); });
    show();
  });
  hm.querySelector(".hist-close").addEventListener("click", closeHist);
  hm.querySelector(".guard-mask").addEventListener("click", closeHist);
  hm.querySelector(".hist-copy").addEventListener("click", function () {
    var it = items[sel]; if (!it || cache[it.i] == null) return;
    var t = cache[it.i];
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast(T.histCopied, "ok"); }, function () {
      if (window.clipboardCopy) { window.clipboardCopy(t); toast(T.histCopied, "ok"); }
    });
  });
  hm.querySelector(".hist-restore").addEventListener("click", function () {
    var it = items[sel]; if (!it || cache[it.i] == null) return;
    if (!window.confirm(fmt(T.histConfirm, [when(it.at)]))) return;
    closeHist();
    if (window.__UISetAll) window.__UISetAll(cache[it.i]);
    toast(fmt(T.histRestored, [when(it.at)]), "ok");
    if (window.__UISave) window.__UISave();
  });
  hm.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { e.preventDefault(); closeHist(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); var k = Math.max(0, Math.min(items.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1))); pick(k); var n = hList.children[k]; if (n && n.focus) n.focus(); }
  });
  histBtn.addEventListener("click", openHist);

  /* ---------- 快捷键 ---------- */
  document.addEventListener("keydown", function (e) {
    var mod = e.ctrlKey || e.metaKey, k = (e.key || "").toLowerCase();
    if (mod && e.shiftKey && !e.altKey && (k === "f" || e.code === "KeyF")) { e.preventDefault(); setFocus(!body.classList.contains("focus-mode")); }
    else if (mod && e.shiftKey && !e.altKey && (k === "h" || e.code === "KeyH")) { e.preventDefault(); hm.hidden ? openHist() : closeHist(); }
    else if (e.key === "Escape" && body.classList.contains("focus-mode") && hm.hidden && !document.querySelector(".guard-modal:not([hidden])") && !document.querySelector(".find-panel:not([hidden])")) setFocus(false);
  });
})();


(function () {
  var C = window.__UI || {};
  var T = C.t || {};
  var ta = document.getElementById("contents");
  if (!ta || !C.isEdit) return;
  var body = document.body;
  var LS = window.localStorage;
  function lsGet(k, d) { try { var v = LS.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function fmt(s, a) { return String(s).replace(/\{(\d)\}/g, function (_, i) { return a[+i]; }); }
  function toast(m, k) { if (window.__UIToast) window.__UIToast(m, k); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function opt(k, d) { return lsGet("ui-" + k, d); }

  /* ---------- 文本替换（保留撤销栈） ---------- */
  function replaceRange(a, b, text, selA, selB) {
    ta.focus();
    ta.setSelectionRange(a, b);
    var ok = false;
    try { ok = text ? document.execCommand("insertText", false, text) : (a === b || document.execCommand("delete", false)); } catch (e) {}
    if (!ok || ta.value.slice(a, a + text.length) !== text) {
      ta.setRangeText(text, a, b, "end");
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (selA != null) ta.setSelectionRange(selA, selB != null ? selB : selA);
  }
  function lineStart(v, p) { return v.lastIndexOf("\n", p - 1) + 1; }
  function lineEnd(v, p) { var i = v.indexOf("\n", p); return i < 0 ? v.length : i; }
  function selLines() {
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    if (e > s && v[e - 1] === "\n") e--;
    return { a: lineStart(v, s), b: lineEnd(v, e) };
  }
  function inFence(v, p) { return ((v.slice(0, lineStart(v, p)).match(/^\s{0,3}(```|~~~)/gm) || []).length) % 2 === 1; }

  /* ---------- 光标坐标（镜像层） ---------- */
  var mir = el("div", "caret-mirror");
  mir.setAttribute("aria-hidden", "true");
  body.appendChild(mir);
  var PROPS = ["fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "tabSize", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "wordSpacing", "wordBreak", "overflowWrap", "textIndent", "borderLeftWidth", "borderRightWidth", "borderTopWidth", "borderStyle"];
  function mirPrep() {
    var cs = getComputedStyle(ta);
    PROPS.forEach(function (p) { mir.style[p] = cs[p]; });
    mir.style.width = ta.clientWidth + "px";
    return parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.6 || 22;
  }
  // 返回 [a] 与 [b] 两处的 top（相对内容顶部，未减 scrollTop）以及 a 处 left
  function measure(a, b) {
    var v = ta.value, lh = mirPrep();
    if (b == null) b = a;
    mir.innerHTML = esc(v.slice(0, a)) + '<span class="cm-a">\u200b</span>' + esc(v.slice(a, b)) + '<span class="cm-b">\u200b</span>';
    var sa = mir.querySelector(".cm-a"), sb = mir.querySelector(".cm-b");
    var r = { top: sa.offsetTop, left: sa.offsetLeft, bottom: sb.offsetTop + lh, lh: lh };
    mir.innerHTML = "";
    return r;
  }
  var BIG = 150000;

  /* ======================= 回车续写 / Tab 缩进 / 快捷键 ======================= */
  var LIST = /^(\s*)((?:>\s?)*)(\s*)([-*+•]\s+|\d+[.)]\s+|\d+、\s*)(\[[ xX]\]\s+)?/;
  function onEnter(e) {
    var s = ta.selectionStart;
    if (s !== ta.selectionEnd) return false;
    var v = ta.value, ls = lineStart(v, s), le = lineEnd(v, s), line = v.slice(ls, s), after = v.slice(s, le);
    var indent = (line.match(/^[ \t]*/) || [""])[0];
    if (inFence(v, s)) { if (!indent) return false; replaceRange(s, s, "\n" + indent); return true; }
    var m = line.match(LIST), q = line.match(/^(\s*(?:>\s?)+)/);
    if (!m && !q) { if (!indent || !line.trim()) return false; replaceRange(s, s, "\n" + indent); return true; }
    var prefix = m ? m[0] : q[1];
    var bodyTxt = line.slice(prefix.length) + after;
    if (!bodyTxt.trim()) {
      // 空项：有缩进先减缩进，否则退出列表
      if (m && m[1].length >= 2 && !m[2]) { replaceRange(ls, ls + 2, "", s - 2); return true; }
      var keep = m ? m[1] + m[2] : q[1].replace(/>\s?$/, ""); // 引用里的列表：保留引用
      replaceRange(ls, le, keep, ls + keep.length);
      return true;
    }
    var next;
    if (m) {
      var mk = m[4], num = /^\d/.test(mk) ? (parseInt(mk, 10) + 1) + mk.replace(/^\d+/, "") : mk;
      next = m[1] + m[2] + m[3] + num + (m[5] ? "[ ] " : "");
    } else next = q[1];
    replaceRange(s, s, "\n" + next);
    return true;
  }
  function shiftLines(dir) {
    var r = selLines(), v = ta.value, s0 = ta.selectionStart, e0 = ta.selectionEnd;
    var lines = v.slice(r.a, r.b).split("\n"), first = 0, total = 0;
    var out = lines.map(function (l, i) {
      if (dir > 0) { if (!l && lines.length > 1) return l; if (i === 0) first = 2; total += 2; return "  " + l; }
      var n = l.startsWith("\t") ? 1 : Math.min(2, (l.match(/^ */) || [""])[0].length);
      if (i === 0) first = -n; total -= n; return l.slice(n);
    }).join("\n");
    replaceRange(r.a, r.b, out);
    if (s0 === e0) { var p = Math.max(r.a, s0 + first); ta.setSelectionRange(p, p); }
    else ta.setSelectionRange(Math.max(r.a, s0 + first), Math.max(r.a, e0 + total));
  }
  function toggleTask() {
    var r = selLines(), lines = ta.value.slice(r.a, r.b).split("\n");
    var firstTask = null;
    lines.forEach(function (l) { var m = l.match(/^\s*(?:>\s?)*\s*[-*+]\s+\[([ xX])\]/); if (m && firstTask == null) firstTask = m[1] !== " "; });
    var out = lines.map(function (l) {
      if (!l.trim()) return l;
      var m = l.match(/^(\s*(?:>\s?)*\s*[-*+]\s+)\[([ xX])\](\s*)/);
      if (m) return m[1] + (firstTask ? "[ ]" : "[x]") + m[3] + l.slice(m[0].length);
      var li = l.match(/^(\s*(?:>\s?)*\s*)([-*+•]|\d+[.)、])\s+/);
      if (li) return li[1] + "- [ ] " + l.slice(li[0].length);
      var ind = (l.match(/^\s*/) || [""])[0];
      return ind + "- [ ] " + l.slice(ind.length);
    }).join("\n");
    var s0 = ta.selectionStart, diff = out.length - (r.b - r.a);
    replaceRange(r.a, r.b, out);
    if (lines.length === 1) { var p = Math.min(r.a + out.length, Math.max(r.a, s0 + diff)); ta.setSelectionRange(p, p); }
    else ta.setSelectionRange(r.a, r.a + out.length);
  }
  function moveLines(dir) {
    var r = selLines(), v = ta.value, s0 = ta.selectionStart, e0 = ta.selectionEnd, block = v.slice(r.a, r.b);
    if (dir < 0) {
      if (r.a === 0) return;
      var pa = lineStart(v, r.a - 1), prev = v.slice(pa, r.a - 1);
      replaceRange(pa, r.b, block + "\n" + prev);
      var d = -(prev.length + 1);
      ta.setSelectionRange(s0 + d, e0 + d);
    } else {
      if (r.b >= v.length) return;
      var ne = lineEnd(v, r.b + 1), nxt = v.slice(r.b + 1, ne);
      replaceRange(r.a, ne, nxt + "\n" + block);
      var d2 = nxt.length + 1;
      ta.setSelectionRange(s0 + d2, e0 + d2);
    }
  }
  function dupLines() {
    var r = selLines(), block = ta.value.slice(r.a, r.b), s0 = ta.selectionStart, e0 = ta.selectionEnd, d = block.length + 1;
    replaceRange(r.b, r.b, "\n" + block);
    ta.setSelectionRange(s0 + d, e0 + d);
  }

  var plainNext = false;
  ta.addEventListener("keydown", function (e) {
    if (e.isComposing || e.keyCode === 229) return;
    if (slash.open && slashKey(e)) return;
    var mod = e.ctrlKey || e.metaKey, k = e.key;
    if (k === "Enter" && !mod && !e.altKey && !e.shiftKey) { if (onEnter(e)) { e.preventDefault(); e.stopPropagation(); } return; }
    if (k === "Enter" && mod && !e.altKey && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); toggleTask(); return; }
    if (k === "Tab" && !mod && !e.altKey) {
      var v = ta.value, multi = ta.value.slice(ta.selectionStart, ta.selectionEnd).indexOf("\n") >= 0;
      var onList = LIST.test(v.slice(lineStart(v, ta.selectionStart), ta.selectionStart + 1)) || LIST.test(v.slice(lineStart(v, ta.selectionStart), lineEnd(v, ta.selectionStart)));
      if (e.shiftKey || multi || onList) { e.preventDefault(); e.stopPropagation(); shiftLines(e.shiftKey ? -1 : 1); }
      return;
    }
    if (e.altKey && !mod && (k === "ArrowUp" || k === "ArrowDown")) {
      e.preventDefault(); e.stopPropagation();
      if (e.shiftKey) dupLines(); else moveLines(k === "ArrowUp" ? -1 : 1);
      return;
    }
    if (mod && e.shiftKey && !e.altKey && (e.code === "KeyD" || k.toLowerCase() === "d")) { e.preventDefault(); e.stopPropagation(); dupLines(); return; }
    if (mod && e.shiftKey && (e.code === "KeyV" || k.toLowerCase() === "v")) { plainNext = true; setTimeout(function () { plainNext = false; }, 600); }
  });

  /* ======================= 选中即包裹 ======================= */
  var PAIRS = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'", "“": "”", "‘": "’", "「": "」", "『": "』", "《": "》", "【": "】", "（": "）", "<": ">" };
  var MD_PAIRS = { "*": "*", "_": "_", "`": "`", "~": "~", "=": "=" };
  function pairOf(ch) { return PAIRS[ch] || (C.isMd && MD_PAIRS[ch]) || null; }
  function wrapSel(ch, s, e, txt) {
    var close = pairOf(ch);
    if (ch === "`" && txt.indexOf("\n") >= 0) { replaceRange(s, e, "```\n" + txt.replace(/\n$/, "") + "\n```", s + 4, s + 4 + txt.replace(/\n$/, "").length); return; }
    replaceRange(s, e, ch + txt + close, s + 1, s + 1 + txt.length);
  }
  ta.addEventListener("beforeinput", function (e) {
    if (e.inputType !== "insertText" || !e.data || e.data.length !== 1) return;
    var s = ta.selectionStart, en = ta.selectionEnd;
    if (s === en || !pairOf(e.data)) return;
    var txt = ta.value.slice(s, en);
    if (txt.length > 5000) return;
    e.preventDefault();
    wrapSel(e.data, s, en, txt);
  });
  // 输入法直接上屏的中文标点（「《【“ 等）：组合开始时记住选区，结束后补成成对包裹
  var comp = null;
  ta.addEventListener("compositionstart", function () {
    var s = ta.selectionStart, e = ta.selectionEnd;
    comp = s !== e ? { s: s, txt: ta.value.slice(s, e), len: ta.value.length } : null;
  });
  ta.addEventListener("compositionend", function (e) {
    var c = comp; comp = null;
    if (!c || !e.data || e.data.length !== 1 || !PAIRS[e.data]) return;
    var v = ta.value;
    if (v.slice(c.s, c.s + 1) !== e.data || v.length !== c.len - c.txt.length + 1) return;
    setTimeout(function () { replaceRange(c.s, c.s + 1, e.data + c.txt + PAIRS[e.data], c.s + 1, c.s + 1 + c.txt.length); }, 0);
  });

  /* ======================= 智能粘贴 ======================= */
  function cellTxt(n) { return inline(n).replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|").trim(); }
  function inline(n) {
    var out = "";
    Array.prototype.forEach.call(n.childNodes, function (c) { out += node(c, 0, true); });
    return out;
  }
  function wrapMk(mk, s) { var m = s.match(/^(\s*)([\s\S]*?)(\s*)$/); return m[2] ? m[1] + mk + m[2] + mk + m[3] : s; }
  function node(n, depth, inl) {
    if (n.nodeType === 3) return n.nodeValue.replace(/[\s\u00a0]+/g, " ");
    if (n.nodeType !== 1) return "";
    var tag = n.tagName.toLowerCase(), st = (n.getAttribute("style") || "").toLowerCase();
    if (/^(script|style|meta|link|title|head|noscript|template|svg|button)$/.test(tag)) return "";
    if (/display:\s*none/.test(st)) return "";
    var kids = function (d) { var o = ""; Array.prototype.forEach.call(n.childNodes, function (c) { o += node(c, d == null ? depth : d, inl); }); return o; };
    switch (tag) {
      case "br": return "\n";
      case "hr": return "\n\n---\n\n";
      case "h1": case "h2": case "h3": case "h4": case "h5": case "h6":
        return "\n\n" + "######".slice(0, +tag[1]) + " " + inline(n).replace(/\s+/g, " ").trim() + "\n\n";
      case "p": case "section": case "article": case "header": case "footer": case "figure": return "\n\n" + trimB(kids()) + "\n\n";
      case "div": case "li": case "dt": case "dd": return "\n" + trimB(kids()) + "\n";
      case "b": case "strong":
        if (/font-weight:\s*(normal|[1-4]00)/.test(st)) return kids();
        return wrapMk("**", kids());
      case "i": case "em": return wrapMk("*", kids());
      case "s": case "del": case "strike": return wrapMk("~~", kids());
      case "mark": return wrapMk("==", kids());
      case "span":
        var o = kids();
        if (/font-weight:\s*(bold|[6-9]00)/.test(st)) o = wrapMk("**", o);
        if (/font-style:\s*italic/.test(st)) o = wrapMk("*", o);
        if (/line-through/.test(st)) o = wrapMk("~~", o);
        return o;
      case "code": return n.closest("pre") ? n.textContent : "`" + n.textContent.replace(/`/g, "\\`") + "`";
      case "pre":
        var lang = ((n.querySelector("code") || n).className.match(/language-([\w+-]+)/) || [])[1] || "";
        return "\n\n```" + lang + "\n" + n.textContent.replace(/\n+$/, "") + "\n```\n\n";
      case "a":
        var href = n.getAttribute("href") || "", t = inline(n).replace(/\s+/g, " ").trim();
        if (!/^(https?:|mailto:|\/|#)/i.test(href) || !t) return t;
        if (/^[\/#]/.test(href)) { try { href = new URL(href, srcBase || location.href).href; } catch (e) {} }
        return t === href ? "<" + href + ">" : "[" + t + "](" + href + ")";
      case "img":
        var src = n.getAttribute("src") || "";
        return /^https?:/i.test(src) ? "![" + (n.getAttribute("alt") || "").replace(/[\[\]]/g, "") + "](" + src + ")" : "";
      case "blockquote":
        return "\n\n" + clean(kids()).split("\n").map(function (l) { return "> " + l; }).join("\n") + "\n\n";
      case "ul": case "ol":
        var i = parseInt(n.getAttribute("start") || "1", 10) || 1, items = [];
        Array.prototype.forEach.call(n.children, function (li) {
          if (li.tagName.toLowerCase() !== "li") return;
          var cb = li.querySelector('input[type="checkbox"]');
          var mk = tag === "ol" ? (i++) + ". " : "- ";
          if (cb) mk += cb.checked ? "[x] " : "[ ] ";
          var inner = "", sub = "";
          Array.prototype.forEach.call(li.childNodes, function (c) {
            if (c.nodeType === 1 && /^(ul|ol)$/i.test(c.tagName)) sub += node(c, depth + 1, inl);
            else if (!(c.nodeType === 1 && c === cb)) inner += node(c, depth + 1, true);
          });
          items.push("  ".repeat(depth) + mk + inner.replace(/\s*\n+\s*/g, " ").trim() + (sub ? "\n" + sub.replace(/^\n+|\n+$/g, "") : ""));
        });
        return (depth ? "\n" : "\n\n") + items.join("\n") + (depth ? "\n" : "\n\n");
      case "table":
        var rows = Array.prototype.filter.call(n.querySelectorAll("tr"), function (tr) { return tr.closest("table") === n; });
        if (!rows.length) return "";
        var grid = rows.map(function (tr) {
          var r = [];
          Array.prototype.forEach.call(tr.children, function (td) {
            if (!/^t[dh]$/i.test(td.tagName)) return;
            r.push(cellTxt(td));
            for (var k = 1; k < (parseInt(td.getAttribute("colspan"), 10) || 1); k++) r.push("");
          });
          return r;
        }).filter(function (r) { return r.some(function (c) { return c; }); });
        if (!grid.length) return "";
        var w = Math.max.apply(null, grid.map(function (r) { return r.length; }));
        grid.forEach(function (r) { while (r.length < w) r.push(""); });
        var line = function (r) { return "| " + r.join(" | ") + " |"; };
        return "\n\n" + [line(grid[0]), line(grid[0].map(function () { return "---"; }))].concat(grid.slice(1).map(line)).join("\n") + "\n\n";
      default: return kids();
    }
  }
  function clean(s) {
    return s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\s+$/g, "");
  }
  function trimB(s) { return s.replace(/^[ \t]*\n+/, "").replace(/^ (?=\S)/, "").replace(/\s+$/, ""); }
  var srcBase = "";
  function htmlToMd(html) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var base = (html.match(/SourceURL:(\S+)/) || [])[1];
    srcBase = base || "";
    return clean(node(doc.body, 0, false).replace(/\u200b/g, ""));
  }
  function tsvToMd(txt) {
    var rows = txt.replace(/\r/g, "").replace(/\n+$/, "").split("\n");
    if (rows.length < 2) return null;
    var cols = rows[0].split("\t").length;
    if (cols < 2 || !rows.every(function (r) { return r.split("\t").length === cols; })) return null;
    var g = rows.map(function (r) { return r.split("\t").map(function (c) { return c.trim().replace(/\|/g, "\\|"); }); });
    var line = function (r) { return "| " + r.join(" | ") + " |"; };
    return [line(g[0]), line(g[0].map(function () { return "---"; }))].concat(g.slice(1).map(line)).join("\n");
  }
  function pasteBlock(md) {
    var s = ta.selectionStart, e = ta.selectionEnd, v = ta.value;
    var pre = s > 0 && v[s - 1] !== "\n" && /\n/.test(md) ? "\n" : "";
    replaceRange(s, e, pre + md);
  }
  ta.addEventListener("paste", function (e) {
    var cd = e.clipboardData;
    if (!cd || plainNext) { plainNext = false; return; }
    var txt = cd.getData("text/plain") || "", html = cd.getData("text/html") || "";
    var s = ta.selectionStart, en = ta.selectionEnd, sel = ta.value.slice(s, en);
    if (C.isMd && sel && sel.indexOf("\n") < 0 && /^\s*https?:\/\/\S+\s*$/.test(txt)) {
      e.preventDefault();
      var link = "[" + sel + "](" + txt.trim() + ")";
      replaceRange(s, en, link, s + link.length);
      toast(T.pasteLink, "ok");
      return;
    }
    if (!C.isMd) return;
    if (html && /<(h[1-6]|li|table|a\s|strong|b[\s>]|em[\s>]|i[\s>]|pre|blockquote|img|hr)/i.test(html) && html.length < 2e6) {
      var md;
      try { md = htmlToMd(html); } catch (err) { md = ""; }
      if (md && md.replace(/\s+/g, "") !== txt.replace(/\s+/g, "")) {
        e.preventDefault();
        var X2 = window.__UIX || {};
        if (X2.formatText && X2.fmtOpts && X2.fmtOpts.pasteTidy) { try { md = X2.formatText(md, X2.fmtOpts, true).text.replace(/\n$/, ""); } catch (er) {} }
        pasteBlock(md);
        toast(T.pasteMd, "ok");
      }
      return;
    }
    var tb = !html && tsvToMd(txt);
    if (tb) { e.preventDefault(); pasteBlock(tb + "\n"); toast(T.pasteTable, "ok"); return; }
    if (tidyPaste(e, txt)) return;
  });
  /* 粘贴时自动整理：按「一键排版」里勾选的规则只整理粘进来的这一段（Ctrl+Shift+V 原样粘贴） */
  function tidyPaste(e, txt) {
    var X = window.__UIX || {};
    if (!txt || !X.formatText || !X.fmtOpts || !X.fmtOpts.pasteTidy) return false;
    if (/^\s*https?:\/\/\S+\s*$/.test(txt) || txt.length > 2e5) return false;
    var r = X.formatText(txt, X.fmtOpts, !!C.isMd).text;
    if (!/\n$/.test(txt.replace(/\r/g, ""))) r = r.replace(/\n$/, "");
    if (r === txt.replace(/\r\n?/g, "\n") || !r.trim()) return false;
    e.preventDefault();
    if (/\n/.test(r)) pasteBlock(r); else replaceRange(ta.selectionStart, ta.selectionEnd, r);
    toast(T.pasteTidied, "ok");
    return true;
  }

  /* ======================= 斜杠菜单 ======================= */
  function today() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function now() { var d = new Date(); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  var CMDS = [
    { k: "todo db daiban 待办 rw renwu", i: "☐", t: "- [ ] " },
    { k: "list lb liebiao 列表 ul wx wuxu", i: "•", t: "- " },
    { k: "ol yx youxu 有序 bh bianhao 编号", i: "1.", t: "1. " },
    { k: "h1 bt biaoti 标题 yjbt", i: "H1", t: "# " },
    { k: "h2 bt biaoti 标题 ejbt", i: "H2", t: "## " },
    { k: "h3 bt biaoti 标题 sjbt", i: "H3", t: "### " },
    { k: "quote yy yinyong 引用", i: "❝", t: "> " },
    { k: "tip ts tishi 提示 callout", i: "💡", t: "> 💡 " },
    { k: "warn zy zhuyi 注意 jg jinggao 警告", i: "⚠️", t: "> ⚠️ " },
    { k: "code dm daima 代码", i: "</>", t: "```\n\n```", c: 4 },
    { k: "table bg biaoge 表格", i: "▦", t: "| 列1 | 列2 | 列3 |\n| --- | --- | --- |\n|  |  |  |", c: 2, en: "| Col 1 | Col 2 | Col 3 |\n| --- | --- | --- |\n|  |  |  |" },
    { k: "hr fgx fengexian 分割线 fg", i: "—", t: "---\n" },
    { k: "link lj lianjie 链接", i: "🔗", t: "[](https://)", c: 1 },
    { k: "date rq riqi 日期 jt jintian 今天", i: "📅", f: today },
    { k: "time sj shijian 时间 xz xianzai 现在", i: "⏰", f: function () { return today() + " " + now(); } },
    { k: "done wc wancheng 完成", i: "✅", t: "✅ " },
    { k: "no cw cuowu 错误 qx quxiao 取消", i: "❌", t: "❌ " },
    { k: "star xx xingxing 星 sc shoucang", i: "⭐", t: "⭐ " },
    { k: "pin zd zhiding 置顶", i: "📌", t: "📌 " },
    { k: "fire jj jinji 紧急", i: "🔥", t: "🔥 " },
    { k: "red zd zhongdian 重点", i: "🔴", t: "🔴 " }
  ];
  CMDS.forEach(function (c, i) { c.label = (T.slash && T.slash[i]) || c.k.split(" ")[0]; });
  var slash = { open: false, at: -1, sel: 0, list: [] };
  var sm = el("div", "ex-menu slash-menu");
  sm.hidden = true;
  sm.setAttribute("role", "listbox");
  body.appendChild(sm);
  function slashClose() { slash.open = false; sm.hidden = true; }
  function slashRender() {
    if (!slash.list.length) { slashClose(); return; }
    sm.innerHTML = '<div class="ex-tip">' + esc(T.slashTip) + "</div>" + slash.list.map(function (c, i) {
      return '<button type="button" class="slash-item' + (i === slash.sel ? " on" : "") + '" data-i="' + i + '"><span class="si-ic">' + esc(c.i) + '</span><span class="si-l">' + esc(c.label) + "</span></button>";
    }).join("");
    var cur = sm.querySelector(".on");
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" });
  }
  function slashPlace() {
    if (ta.value.length > BIG) return;
    var m = measure(slash.at), r = ta.getBoundingClientRect();
    var x = r.left + m.left, y = r.top + m.top - ta.scrollTop + m.lh + 4;
    sm.style.left = Math.max(8, Math.min(x, window.innerWidth - 240)) + "px";
    if (y + 280 > window.innerHeight) { sm.style.top = ""; sm.style.bottom = (window.innerHeight - (y - m.lh - 8)) + "px"; }
    else { sm.style.bottom = ""; sm.style.top = y + "px"; }
  }
  function slashUpdate() {
    var p = ta.selectionStart, q = ta.value.slice(slash.at + 1, p);
    if (p <= slash.at || ta.selectionEnd !== p || /\s/.test(q) || q.length > 12 || !/^[\/、]$/.test(ta.value[slash.at] || "")) { slashClose(); return; }
    var ql = q.toLowerCase();
    slash.list = CMDS.filter(function (c) {
      return !ql || c.k.split(" ").some(function (w) { return w.indexOf(ql) === 0; }) || c.label.toLowerCase().indexOf(ql) >= 0;
    }).slice(0, 9);
    slash.sel = Math.min(slash.sel, Math.max(0, slash.list.length - 1));
    slashRender();
  }
  function slashRun(c) {
    var p = ta.selectionStart, a = slash.at;
    slashClose();
    var txt = c.f ? c.f() : (document.documentElement.lang || "").slice(0, 2) !== "zh" && c.en ? c.en : c.t;
    replaceRange(a, p, txt, a + (c.c != null ? c.c : txt.length));
  }
  function slashKey(e) {
    var k = e.key;
    if (k === "ArrowDown" || k === "ArrowUp") { e.preventDefault(); e.stopPropagation(); slash.sel = (slash.sel + (k === "ArrowDown" ? 1 : -1) + slash.list.length) % slash.list.length; slashRender(); return true; }
    if (k === "Enter" || k === "Tab") { e.preventDefault(); e.stopPropagation(); slashRun(slash.list[slash.sel]); return true; }
    if (k === "Escape") { e.preventDefault(); e.stopPropagation(); slashClose(); return true; }
    return false;
  }
  if (C.isMd) {
    ta.addEventListener("input", function (e) {
      if (slash.open) { slashUpdate(); return; }
      var p = ta.selectionStart, v = ta.value, ch = v[p - 1];
      if (ta.selectionEnd !== p || (ch !== "/" && ch !== "、") || inFence(v, p)) return;
      var before = v.slice(lineStart(v, p), p - 1);
      if (before.trim() && !(ch === "/" && /\s$/.test(before))) return;
      slash.open = true; slash.at = p - 1; slash.sel = 0; sm.hidden = false;
      slashUpdate();
      if (slash.open) slashPlace();
    });
    sm.addEventListener("mousedown", function (e) { e.preventDefault(); });
    sm.addEventListener("click", function (e) { var b = e.target.closest("[data-i]"); if (b) slashRun(slash.list[+b.getAttribute("data-i")]); });
    ta.addEventListener("blur", function () { setTimeout(slashClose, 120); });
    ta.addEventListener("scroll", function () { if (slash.open) slashClose(); }, { passive: true });
    ta.addEventListener("click", function () { if (slash.open) slashUpdate(); });
  }

  /* ======================= 当前行底色 / 打字机滚动 ======================= */
  var cl = el("div", "cur-line-layer"), bar = el("div", "cur-line");
  cl.setAttribute("aria-hidden", "true");
  cl.appendChild(bar);
  ta.parentNode.insertBefore(cl, ta);
  var raf = 0, lastKey = "";
  function curOn() { return opt("curline", true) && ta.value.length <= BIG && document.activeElement === ta && ta.selectionStart === ta.selectionEnd; }
  function paintCur() {
    raf = 0;
    var on = curOn();
    cl.classList.toggle("on", on);
    if (!on && !body.classList.contains("typewriter")) return;
    var v = ta.value, p = ta.selectionStart;
    if (v.length > BIG) return;
    var a = lineStart(v, p), b = lineEnd(v, p);
    var key = a + ":" + b + ":" + v.length + ":" + ta.clientWidth;
    var m = key === lastKey && paintCur.m ? paintCur.m : (paintCur.m = measure(a, b));
    lastKey = key;
    if (on) {
      cl.style.left = ta.offsetLeft + "px"; cl.style.top = ta.offsetTop + "px";
      cl.style.width = ta.clientWidth + "px"; cl.style.height = ta.clientHeight + "px";
      bar.style.transform = "translateY(" + (m.top - ta.scrollTop) + "px)";
      bar.style.height = (m.bottom - m.top) + "px";
    }
  }
  function schedCur() { if (!raf) raf = requestAnimationFrame(paintCur); }
  function typewriter(force) {
    if (!body.classList.contains("typewriter") || ta.value.length > BIG || ta.selectionStart !== ta.selectionEnd) return;
    var m = measure(ta.selectionStart), y = m.top - ta.scrollTop, target = ta.clientHeight * 0.42;
    if (force || Math.abs(y - target) > m.lh * 1.5) ta.scrollTop = Math.max(0, m.top - target);
  }
  ["input", "click", "focus", "blur", "keyup"].forEach(function (ev) { ta.addEventListener(ev, schedCur); });
  ta.addEventListener("scroll", function () { if (cl.classList.contains("on") && paintCur.m) bar.style.transform = "translateY(" + (paintCur.m.top - ta.scrollTop) + "px)"; }, { passive: true });
  document.addEventListener("selectionchange", function () { if (document.activeElement === ta) schedCur(); });
  window.addEventListener("resize", function () { lastKey = ""; schedCur(); });
  ta.addEventListener("input", function () { typewriter(false); });
  ta.addEventListener("keyup", function (e) { if (/^(Arrow|Page|Home|End|Enter)/.test(e.key)) typewriter(false); });
  window.addEventListener("ui:prefs", function () { lastKey = ""; schedCur(); typewriter(true); });

  /* ======================= 页脚：行列 / 字数 / 阅读时间 / 选中 ======================= */
  var CJK_G = /[\u2e80-\u2fdf\u3040-\u30ff\u3100-\u312f\u3200-\u32ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
  function words(v) { return (v.match(CJK_G) || []).length + (v.replace(CJK_G, " ").match(/[A-Za-z0-9_\u00c0-\u024f'’-]+/g) || []).length; }
  var stat = el("span", "ed-stat");
  var foot = document.querySelector(".footer");
  if (foot) foot.insertBefore(stat, foot.firstChild);
  var stT = 0, totalW = 0, totalDirty = true;
  ta.addEventListener("input", function () { totalDirty = true; });
  function paintStat() {
    stT = 0;
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    if (totalDirty) { totalW = words(v); totalDirty = false; }
    var ln = v.slice(0, s).split("\n").length, lines = v ? v.split("\n").length : 1;
    var min = Math.ceil(totalW / ((document.documentElement.lang || "").slice(0, 2) === "zh" ? 400 : 230));
    var parts = [fmt(T.stLine, [ln, lines]), fmt(T.stWords, [totalW.toLocaleString()]), totalW ? (min <= 1 ? T.stRead1 : fmt(T.stRead, [min])) : ""];
    if (e > s) parts.unshift('<b>' + esc(fmt(T.stSel, [words(v.slice(s, e)).toLocaleString(), (e - s).toLocaleString()])) + "</b>");
    stat.innerHTML = parts.filter(Boolean).map(function (x) { return "<span>" + (x.charAt(0) === "<" ? x : esc(x)) + "</span>"; }).join("");
  }
  function schedStat() { if (!stT) stT = setTimeout(paintStat, ta.value.length > 50000 ? 300 : 80); }
  ["input", "click", "keyup", "select"].forEach(function (ev) { ta.addEventListener(ev, schedStat); });
  document.addEventListener("selectionchange", function () { if (document.activeElement === ta) schedStat(); });
  paintStat();

  /* ======================= 手机：键盘上方的快捷条 ======================= */
  var kb = el("div", "kb-bar");
  kb.hidden = true;
  var KB = [
    { a: "out", h: "⇤", t: T.kbOut }, { a: "in", h: "⇥", t: T.kbIn }, { a: "todo", h: "☐", t: T.kbTodo }, { a: "tick", h: "☑", t: T.kbTick },
    { a: "sym", h: "✅" }, { a: "sym", h: "⚠️" }, { a: "sym", h: "💡" }, { a: "sym", h: "🔴" },
    { a: "slash", h: "/", t: T.kbSlash, md: true }, { a: "up", h: "↑", t: T.kbUp }, { a: "down", h: "↓", t: T.kbDown }
  ];
  kb.innerHTML = KB.filter(function (b) { return !b.md || C.isMd; }).map(function (b) {
    return '<button type="button" data-a="' + b.a + '" data-h="' + esc(b.h) + '"' + (b.t ? ' aria-label="' + esc(b.t) + '" title="' + esc(b.t) + '"' : "") + ">" + esc(b.h) + "</button>";
  }).join("");
  body.appendChild(kb);
  kb.addEventListener("mousedown", function (e) { e.preventDefault(); });
  kb.addEventListener("touchstart", function (e) { if (e.target.closest("button")) e.preventDefault(); }, { passive: false });
  function kbAct(b) {
    var a = b.getAttribute("data-a"), s = ta.selectionStart;
    if (a === "in" || a === "out") shiftLines(a === "in" ? 1 : -1);
    else if (a === "todo") { var v = ta.value, ls = lineStart(v, s); if (/^\s*[-*+]\s+\[[ xX]\]/.test(v.slice(ls, lineEnd(v, s)))) toggleTask(); else replaceRange(ls, ls, "- [ ] ", s + 6); }
    else if (a === "tick") toggleTask();
    else if (a === "sym") replaceRange(s, ta.selectionEnd, b.getAttribute("data-h") + " ");
    else if (a === "slash") { var v2 = ta.value, ls2 = lineStart(v2, s); replaceRange(s, s, (v2.slice(ls2, s).trim() ? " " : "") + "/"); }
    else if (a === "up" || a === "down") moveLines(a === "up" ? -1 : 1);
  }
  kb.addEventListener("click", function (e) { var b = e.target.closest("[data-a]"); if (b) { ta.focus(); kbAct(b); } });
  var touch = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  var vv = window.visualViewport;
  function kbPlace() {
    if (!touch || !vv) { kb.hidden = true; return; }
    var gap = window.innerHeight - (vv.height + vv.offsetTop);
    var show = document.activeElement === ta && gap > 120 && !body.classList.contains("focus-mode-off");
    kb.hidden = !show;
    if (show) kb.style.bottom = gap + "px";
  }
  if (touch && vv) {
    vv.addEventListener("resize", kbPlace);
    vv.addEventListener("scroll", kbPlace);
    ta.addEventListener("focus", function () { setTimeout(kbPlace, 300); });
    ta.addEventListener("blur", function () { setTimeout(kbPlace, 100); });
  }

  window.__UIX = window.__UIX || {};
  window.__UIX.htmlToMd = htmlToMd; window.__UIX.tsvToMd = tsvToMd;
})();


/* ======================= 页脚额度仪表（D1 今日写入） ======================= */
(function () {
  var C = window.__UI || {};
  var T = C.t || {};
  if (!C.isEdit) return;
  var foot = document.querySelector(".footer");
  if (!foot) return;
  var meter = document.createElement("span");
  meter.className = "quota-meter";
  meter.hidden = true;
  foot.appendChild(meter);
  var warned = false;
  function fmtN(n) { var w = T.wan || "k", u = /\u4e07/.test(w) ? 10000 : 1000; return n >= u ? (Math.round(n / u * 10) / 10) + w : String(n); }
  function paint(d) {
    if (!d || d.used == null || !d.limit) return;
    var r = d.used / d.limit;
    meter.hidden = false;
    meter.textContent = (T.quota || "Writes today") + " " + d.used.toLocaleString() + " / " + fmtN(d.limit);
    meter.title = T.quotaTip || "";
    meter.classList.toggle("warn", r >= 0.8);
    meter.classList.toggle("danger", r >= 0.95);
    if (r >= 0.9 && !warned) {
      warned = true;
      if (window.__UISetAuto) window.__UISetAuto("off");
      if (window.__UIToast) window.__UIToast(T.quotaWarn || "Quota nearly used up, autosave paused", "err");
    }
  }
  window.addEventListener("ui:quota", function (e) { paint(e.detail); });
  fetch("/_usage", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (r) { if (r && r.err === 0) paint(r.data); }).catch(function () {});
})();

/* ======================= 插入链接：自动获取网页名称，留出账号 / 密码 / 项目地址 ======================= */
(function () {
  var C = window.__UI || {};
  var T = C.t || {};
  if (!C.isEdit) return;
  var ta = document.getElementById("contents");
  if (!ta) return;
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
  function L(k, d) { return T[k] || d; }
  var btn = document.createElement("button");
  btn.type = "button";
  btn.title = L("linkTip", "插入链接：自动获取网页名称");
  btn.setAttribute("aria-label", L("link", "链接"));
  btn.setAttribute("aria-haspopup", "dialog");
  var tb = document.querySelector(".md-toolbar");
  if (tb) {
    btn.className = "tb-btn link-btn";
    btn.innerHTML = ICON + "<span>" + L("link", "链接") + "</span>";
    var after = tb.querySelector(".brush-btn") || tb.querySelector('[data-act="ol"]');
    if (after) after.parentNode.insertBefore(btn, after.nextSibling); else tb.insertBefore(btn, tb.firstChild);
  } else {
    var bar = document.querySelector(".topbar-actions");
    if (!bar) return;
    btn.className = "ghost-btn icon-btn link-btn";
    btn.innerHTML = ICON + "<span>" + L("link", "链接") + "</span>";
    bar.insertBefore(btn, bar.firstChild);
  }
  var pop = document.createElement("div");
  pop.className = "ex-menu link-pop";
  pop.setAttribute("role", "dialog");
  pop.hidden = true;
  pop.innerHTML = '<div class="lp-title">' + L("linkTitle", "插入链接") + '</div>' +
    '<div class="lp-row"><input class="lp-input" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="' + L("linkPh", "粘贴网址，例如 https://example.com") + '">' +
    '<button type="button" class="lp-go">' + L("linkGo", "插入") + '</button></div>' +
    '<div class="lp-hint">' + L("linkHint", "会自动获取网页名称，并留出账号、密码、项目地址") + '</div>';
  document.body.appendChild(pop);
  var input = pop.querySelector(".lp-input"), go = pop.querySelector(".lp-go"), hint = pop.querySelector(".lp-hint");
  var saved = null, busy = false;

  function place() {
    var r = btn.getBoundingClientRect(), w = Math.min(360, window.innerWidth - 16);
    pop.style.width = w + "px";
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + "px";
    pop.style.top = (r.bottom + 6) + "px";
  }
  function open() {
    saved = { a: ta.selectionStart, b: ta.selectionEnd };
    hint.textContent = L("linkHint", "会自动获取网页名称，并留出账号、密码、项目地址");
    hint.classList.remove("is-err");
    pop.hidden = false; place();
    btn.classList.add("on");
    input.value = "";
    setTimeout(function () { input.focus(); }, 0);
  }
  function close(refocus) {
    if (pop.hidden) return;
    pop.hidden = true; btn.classList.remove("on");
    if (refocus) { ta.focus(); if (saved) ta.setSelectionRange(saved.a, saved.b); }
  }
  function normalize(v) {
    v = (v || "").trim();
    if (!v) return null;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) v = "https://" + v.replace(/^\/+/, "");
    try { var u = new URL(v); if (!/^https?:$/.test(u.protocol) || !u.hostname || u.hostname.indexOf(".") < 0 && u.hostname !== "localhost") return null; return u.href; } catch (e) { return null; }
  }
  function insertBlock(title, url) {
    var v = ta.value, a = saved ? saved.a : ta.selectionStart, b = saved ? saved.b : ta.selectionEnd;
    a = Math.max(0, Math.min(a, v.length)); b = Math.max(a, Math.min(b, v.length));
    var before = v.slice(0, a), afterTxt = v.slice(b);
    var pre = !before ? "" : /\n\n$/.test(before) || before === "\n" ? "" : /\n$/.test(before) ? "\n" : "\n\n";
    var acct = L("linkAcct", "账号："), pw = L("linkPw", "密码："), proj = L("linkProj", "项目地址：");
    var body = title + "\n" + url + "\n" + acct + "\n" + pw + "\n" + proj + "\n----------------\n";
    var post = afterTxt && afterTxt.charAt(0) !== "\n" ? "\n" : "";
    var text = pre + body + post;
    ta.focus();
    ta.setSelectionRange(a, b);
    var ok = false;
    try { ok = document.execCommand("insertText", false, text); } catch (e) {}
    if (!ok || ta.value.slice(a, a + text.length) !== text) {
      ta.setRangeText(text, a, b, "end");
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    var caret = a + pre.length + title.length + 1 + url.length + 1 + acct.length;
    ta.setSelectionRange(caret, caret);
    // 让光标所在行滚进视野
    var lh = parseFloat(getComputedStyle(ta).lineHeight) || 24, line = ta.value.slice(0, caret).split("\n").length;
    var y = (line - 1) * lh;
    if (y < ta.scrollTop || y > ta.scrollTop + ta.clientHeight - lh * 2) ta.scrollTop = Math.max(0, y - ta.clientHeight / 3);
  }
  function submit() {
    if (busy) return;
    var url = normalize(input.value);
    if (!url) { hint.textContent = L("linkBad", "网址看起来不对，请检查一下"); hint.classList.add("is-err"); input.focus(); return; }
    busy = true; go.disabled = true; go.textContent = L("linkBusy", "获取中…");
    var host = ""; try { host = new URL(url).hostname.replace(/^www\./, ""); } catch (e) {}
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 9000);
    fetch("/_title?url=" + encodeURIComponent(url), { credentials: "same-origin", signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.json(); })
      .then(function (r) { return r && r.err === 0 && r.data ? r.data : {}; })
      .catch(function () { return {}; })
      .then(function (d) {
        clearTimeout(timer);
        busy = false; go.disabled = false; go.textContent = L("linkGo", "插入");
        var title = (d.title || "").replace(/[\r\n]+/g, " ").trim() || host;
        close(false);
        insertBlock(title, url);
        if (!d.title && window.__UIToast) window.__UIToast(L("linkNoTitle", "没取到网页名称，先用域名代替"), "");
      });
  }
  btn.addEventListener("mousedown", function (e) { e.preventDefault(); });
  btn.addEventListener("click", function () { if (pop.hidden) open(); else close(true); });
  go.addEventListener("click", submit);
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); submit(); }
  });
  document.addEventListener("mousedown", function (e) { if (!pop.hidden && !pop.contains(e.target) && !btn.contains(e.target)) close(false); }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !pop.hidden) { e.preventDefault(); e.stopPropagation(); close(true); } }, true);
  window.addEventListener("resize", function () { if (!pop.hidden) place(); });
  window.addEventListener("scroll", function () { if (!pop.hidden) place(); }, true);
})();


/* ======================= Alt+1~6 标题 / 导出 / 密码弹窗（合并自 v2） ======================= */
(function () {
  var C = window.__UI || {};
  var T = C.t || {};
  var ta = document.getElementById("contents");
  function L(k, d) { return T[k] || d; }
  function toast(m, k) { if (window.__UIToast) window.__UIToast(m, k); else if (k === "err") alert(m); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function postJSON(url, body) {
    return fetch(url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }
  var base = location.pathname.replace(/\/+$/, "");

  /* ---------- 通用密码弹窗（沿用「验证弹窗」的样式），代替浏览器自带的 prompt ---------- */
  function pwDialog(o) {
    return new Promise(function (resolve) {
      var m = document.createElement("div");
      m.className = "guard-modal";
      m.innerHTML =
        '<div class="guard-mask"></div><div class="guard-box" role="dialog" aria-modal="true">' +
        '<div class="guard-title"><span class="guard-ico">🔒</span>' + esc(o.title) + "</div>" +
        (o.msg ? '<div class="guard-msg">' + esc(o.msg) + "</div>" : "") +
        '<input class="guard-input" type="password" autocomplete="' + (o.isNew ? "new-password" : "current-password") + '" placeholder="' + esc(o.ph || "") + '">' +
        '<div class="guard-err" hidden></div>' +
        '<div class="guard-btns"><span class="guard-sp"></span>' +
        (o.noCancel ? "" : '<button type="button" class="ghost-btn guard-cancel">' + esc(L("pwCancel", "Cancel")) + "</button>") +
        '<button type="button" class="opt-button guard-ok">' + esc(o.ok || L("pwOk", "OK")) + "</button></div></div>";
      document.body.appendChild(m);
      var inp = m.querySelector(".guard-input"), err = m.querySelector(".guard-err"), okB = m.querySelector(".guard-ok");
      function close(v) { m.remove(); document.removeEventListener("keydown", onKey, true); resolve(v); }
      function showErr(t) { err.textContent = t; err.hidden = false; inp.select(); }
      function submit() {
        var v = inp.value;
        if (!o.allowEmpty && !v.trim()) { showErr(L("pwEmpty", "Password is empty")); return; }
        if (!o.check) return close(v);
        okB.disabled = true;
        Promise.resolve(o.check(v)).then(function (e) { okB.disabled = false; if (e) showErr(e); else close(v); })
          .catch(function (e) { okB.disabled = false; showErr(String(e && e.message || e)); });
      }
      function onKey(e) {
        if (e.key === "Escape" && !o.noCancel) { e.preventDefault(); e.stopPropagation(); close(null); }
      }
      document.addEventListener("keydown", onKey, true);
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); submit(); } });
      okB.addEventListener("click", submit);
      var c = m.querySelector(".guard-cancel");
      if (c) c.addEventListener("click", function () { close(null); });
      if (!o.noCancel) m.querySelector(".guard-mask").addEventListener("click", function () { close(null); });
      setTimeout(function () { inp.focus(); }, 30);
    });
  }
  function auth(pw) {
    return postJSON(base + "/auth", { passwd: pw }).then(function (r) { return r.err === 0 ? "" : L("pwWrong", "Wrong password"); });
  }

  /* 加密笔记的打开页：输入密码 */
  if (C.needPw) {
    pwDialog({ title: L("pwEnterTitle", "Password required"), ph: L("pwEnterPH", "Enter password"), ok: L("pwUnlock", "Unlock"), noCancel: true, check: auth })
      .then(function () { location.reload(); });
    return;
  }
  if (!ta || !C.isEdit) return;

  /* 设置 / 修改密码：在捕获阶段拦下 app.min.js 里的 prompt */
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".opt-pw");
    if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var newPw = "";
    pwDialog({
      title: L(C.hasPw ? "pwChangeTitle" : "pwSetTitle", C.hasPw ? "Change password" : "Set password"),
      msg: C.hasPw ? L("pwClearTip", "Leave empty to remove the password.") : "",
      ph: L("pwNewPH", "New password"), isNew: true, allowEmpty: !!C.hasPw,
      check: function (v) {
        newPw = v.trim();
        return postJSON(base + "/pw", { passwd: newPw }).then(function (r) { return r.err === 0 ? "" : L("pwSetFail", "Failed to set password"); });
      }
    }).then(function (v) {
      if (v == null) return;
      if (!newPw) {
        C.hasPw = false; b.textContent = L("pwSetBtn", "Set Password");
        toast(L("pwRemoved", "Password removed"), "ok");
        return;
      }
      // 服务器设密码时会清掉登录状态：用新密码自动登录一次，免得后面保存失败
      auth(newPw).then(function (e) {
        C.hasPw = true; b.textContent = L("pwChangeBtn", "Change Password");
        if (e) { toast(L("pwSetReload", "Password set, please reload the page"), "err"); return; }
        toast(L("pwSetOk", "Password set"), "ok");
      });
    });
  }, true);

  /* ---------- Alt+1~6：把当前行（或选中的几行）设为 1~6 级标题，同级再按一次取消 ---------- */
  function replaceRange(a, b, text, selA, selB) {
    ta.focus();
    ta.setSelectionRange(a, b);
    var ok = false;
    try { ok = document.execCommand("insertText", false, text); } catch (e) {}
    if (!ok || ta.value.slice(a, a + text.length) !== text) {
      ta.setRangeText(text, a, b, "end");
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (selA != null) ta.setSelectionRange(selA, selB == null ? selA : selB);
  }
  function setHeading(lvl) {
    var v = ta.value, s0 = ta.selectionStart, e0 = ta.selectionEnd;
    var a = v.lastIndexOf("\n", s0 - 1) + 1;
    var endPos = e0 > s0 && v[e0 - 1] === "\n" ? e0 - 1 : e0;
    var b = v.indexOf("\n", endPos); if (b < 0) b = v.length;
    var lines = v.slice(a, b).split("\n");
    var mk = new Array(lvl + 1).join("#") + " ";
    var filled = lines.filter(function (l) { return l.trim(); });
    var allSame = filled.length && filled.every(function (l) { return l.indexOf(mk) === 0 && l.charAt(lvl) === " "; });
    var delta0 = 0;
    var out = lines.map(function (l, i) {
      if (!l.trim() && lines.length > 1) return l;
      var cur = (l.match(/^#{1,6}\s+/) || [""])[0];
      var nl = allSame ? l.slice(cur.length) : mk + l.slice(cur.length);
      if (i === 0) delta0 = nl.length - l.length;
      return nl;
    }).join("\n");
    if (lines.length === 1) {
      var p = Math.max(a, s0 + delta0), q = Math.max(a, e0 + delta0);
      replaceRange(a, b, out, p, q);
    } else replaceRange(a, b, out, a, a + out.length);
  }
  ta.addEventListener("keydown", function (e) {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return;
    var m = /^Digit([1-6])$/.exec(e.code || "") || /^([1-6])$/.exec(e.key || "");
    if (!m) return;
    e.preventDefault(); e.stopPropagation();
    setHeading(+m[1]);
  });

  /* ---------- 导出：Markdown 笔记存 .md，普通笔记存 .txt ---------- */
  var actions = document.querySelector(".topbar-actions");
  if (actions) {
    var ICON_DL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>';
    var dl = document.createElement("button");
    dl.type = "button";
    dl.className = "ghost-btn icon-btn export-btn";
    dl.innerHTML = ICON_DL + "<span>" + esc(L("export", "Export")) + "</span>";
    dl.title = L("exportTip", "Download this note") + (C.isMd ? " (.md)" : " (.txt)");
    dl.addEventListener("click", function () {
      var name = String(C.title || "note").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80) || "note";
      var blob = new Blob([ta.value], { type: (C.isMd ? "text/markdown" : "text/plain") + ";charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name + (C.isMd ? ".md" : ".txt");
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    });
    var saveBtn = document.getElementById("save-btn");
    actions.insertBefore(dl, saveBtn || null);
  }
})();
