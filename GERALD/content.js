// Writing Buddy
// - Highlight text -> action buttons -> result replaces your text automatically.
// - Gmail: "Draft reply" reads the open email thread and writes the reply into your compose box.
// - Auto-suggest: pause while typing and the buddy checks your current paragraph (Gmail / text boxes).
(() => {
  if (window.top !== window) return;
  const isDocs = location.hostname === "docs.google.com";
  const isGmail = location.hostname === "mail.google.com";

  // ---------- MASCOT (swap this section when you have real animation) ----------
  // Contract: mascot.setState("idle" | "listening" | "thinking" | "happy" | "sad" | "suggest")
  const FRAMES = { idle: "🙂", listening: "👀", thinking: "🤔", happy: "😄", sad: "😟", suggest: "💡" };
  // Shows the 3D buddy (mascot3d.js) when it loads, and falls back to emoji if WebGL isn't available.
  const mascot = {
    el: null, face: null, impl: null, state: "idle",
    setState(state) {
      const changed = state !== this.state;
      this.state = state;
      this.el.dataset.state = state;
      if (this.face) this.face.textContent = FRAMES[state] || FRAMES.idle;
      if (this.impl) this.impl.setState(state);
      if (changed) WritingBuddySound.playForState(state);
    }
  };
  // -----------------------------------------------------------------------------

  // ---------- Settings (set on the options page) ----------
  const settings = { autoReplace: true, autoSuggest: true, sounds: true, volume: 0.4, showGerald: true };
  const loadSettings = (v) => {
    if ("autoReplace" in v) settings.autoReplace = v.autoReplace !== false;
    if ("autoSuggest" in v) settings.autoSuggest = v.autoSuggest !== false;
    if ("sounds" in v) settings.sounds = v.sounds !== false;
    if ("volume" in v && typeof v.volume === "number") settings.volume = v.volume;
    if ("showGerald" in v) settings.showGerald = v.showGerald !== false;
    WritingBuddySound.configure({ enabled: settings.sounds, volume: settings.volume, gerald: settings.showGerald });
    updateMuteBtn();
    if (typeof applyGerald === "function") applyGerald();
  };
  chrome.storage.local.get(["autoReplace", "autoSuggest", "sounds", "volume", "showGerald"]).then(loadSettings);
  chrome.storage.onChanged.addListener((changes) => {
    const v = {};
    for (const k of Object.keys(changes)) v[k] = changes[k].newValue;
    loadSettings(v);
  });

  // ---------- UI ----------
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;bottom:24px;right:24px;z-index:2147483647;";
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>
      * { box-sizing: border-box; font-family: system-ui, sans-serif; }
      #wrap { position:relative; }
      #panel { position:absolute; right:0; bottom:calc(100% + 8px); width:max-content; max-width:340px;
               display:flex; flex-direction:column; align-items:flex-end; gap:8px; }
      #panel.below { bottom:auto; top:calc(100% + 8px); flex-direction:column-reverse; }
      #panel.left { right:auto; left:0; align-items:flex-start; }
      #panel.hidden-buddy { bottom:0; }
      #bubble { display:none; flex-direction:column; min-height:0; flex:0 1 auto; max-width:340px; background:#fff; color:#222; border-radius:12px; padding:12px;
                box-shadow:0 4px 16px rgba(0,0,0,.25); font-size:14px; line-height:1.4; }
      #bubble.err { background:#fde8e8; }
      #text { white-space:pre-wrap; max-height:240px; min-height:0; overflow:auto; flex:1 1 auto; }
      .row { display:flex; gap:6px; flex-wrap:wrap; margin-top:8px; flex:0 0 auto; }
      #bar { display:none; justify-content:flex-end; gap:6px; flex-wrap:wrap; max-width:340px; flex:0 0 auto; }
      #panel.left #bar { justify-content:flex-start; }
      button { border:0; border-radius:8px; padding:6px 10px; cursor:pointer; background:#eef; font-size:13px;
               box-shadow:0 1px 4px rgba(0,0,0,.2); }
      button.primary { background:#5b6cff; color:#fff; }
      #buddy { width:88px; height:88px; font-size:56px; display:flex; align-items:center; justify-content:center;
               background:#fff; border-radius:50%; box-shadow:0 4px 16px rgba(0,0,0,.25); cursor:grab; user-select:none; }
      #buddy[data-state="idle"] { animation: bob 3s ease-in-out infinite; }
      #buddy[data-state="thinking"] { animation: wobble .8s ease-in-out infinite; }
      #buddy[data-state="suggest"] { animation: hop .6s ease-in-out 3; }
      #buddyWrap { position:relative; }
      #buddy.has3d { width:140px; height:140px; background:none; box-shadow:none; border-radius:0; font-size:0; animation:none !important; }
      #stage { display:none; width:140px; height:140px; filter:drop-shadow(0 4px 6px rgba(0,0,0,.3)); }
      #buddy.has3d #stage { display:block; }
      #buddy.has3d #face { display:none; }
      #mute { position:absolute; top:-4px; left:-4px; width:26px; height:26px; padding:0; border-radius:50%;
              font-size:13px; opacity:0; transition:opacity .15s; }
      #buddyWrap:hover #mute { opacity:1; }
      @keyframes bob { 50% { transform: translateY(-4px); } }
      @keyframes wobble { 50% { transform: rotate(8deg); } }
      @keyframes hop { 50% { transform: translateY(-12px); } }
    </style>
    <div id="wrap">
      <div id="panel">
        <div id="bubble"><div id="text"></div><div class="row" id="actions"></div></div>
        <div id="bar"></div>
      </div>
      <div id="buddyWrap">
        <div id="buddy" data-state="idle"><span id="face"></span><div id="stage"></div></div>
        <button id="mute" title="Sounds on/off">🔊</button>
      </div>
    </div>`;
  document.documentElement.appendChild(host);

  const $ = (id) => root.getElementById(id);
  mascot.el = $("buddy");
  mascot.face = $("face");
  mascot.setState("idle");

  // ---------- Layout: Gerald never moves when the box opens or grows ----------
  // The box floats above him (or below, if he's near the top of the screen) and shrinks/scrolls
  // to fit the space available, so he always stays fully in view.
  const MARGIN = 12;
  function layout() {
    const panel = $("panel");
    const wrapEl = $("buddyWrap");
    const hidden = !settings.showGerald;
    wrapEl.style.display = hidden ? "none" : "";
    panel.classList.toggle("hidden-buddy", hidden);
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const hr = host.getBoundingClientRect();
    const anchor = hidden ? hr : wrapEl.getBoundingClientRect();
    const spaceAbove = Math.max(120, (hidden ? hr.bottom : anchor.top) - 8 - MARGIN);
    const spaceBelow = Math.max(120, vh - anchor.bottom - 8 - MARGIN);
    const below = !hidden && spaceAbove < 160 && spaceBelow > spaceAbove;
    panel.classList.toggle("below", below);
    panel.classList.toggle("left", (anchor.left + anchor.width / 2) < vw / 2 && anchor.left < 340);
    const avail = below ? spaceBelow : spaceAbove;
    panel.style.maxHeight = avail + "px";
    // leave room for the buttons inside the bubble; the text scrolls if it's long
    const barH = $("bar").style.display === "none" ? 0 : $("bar").offsetHeight + 8;
    $("bubble").style.maxHeight = Math.max(80, avail - barH) + "px";
    $("text").style.maxHeight = Math.max(40, Math.min(240, avail - barH - 80)) + "px";
  }
  window.addEventListener("resize", () => { clampHost(); layout(); });

  // keep the Gerald anchor fully on screen (e.g. after resizing the window)
  function clampHost() {
    if (host.style.right === "") return; // still in default corner
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const r = host.getBoundingClientRect();
    let right = parseFloat(host.style.right), bottom = parseFloat(host.style.bottom);
    right = Math.max(0, Math.min(right, vw - r.width));
    bottom = Math.max(0, Math.min(bottom, vh - r.height));
    host.style.right = right + "px"; host.style.bottom = bottom + "px";
  }

  // Show/hide the 3D Gerald. When he's off you still get the box, buttons and the "done" ding.
  let geraldLoading = false;
  async function applyGerald() {
    if (!root) return;
    if (!settings.showGerald) {
      if (mascot.impl) { try { mascot.impl.destroy(); } catch (e) {} mascot.impl = null; }
      $("buddy").classList.remove("has3d");
      layout();
      return;
    }
    layout();
    if (mascot.impl || geraldLoading || typeof WritingBuddy3D === "undefined") return;
    geraldLoading = true;
    try {
      let glb = null;
      try {
        const r = await chrome.runtime.sendMessage({ type: "GET_MODEL" });
        if (r && r.ok) glb = b64ToBuffer(r.b64);
      } catch (e) {}
      if (!settings.showGerald) return; // turned off while loading
      const impl = await WritingBuddy3D.create({ container: $("stage"), glb });
      if (!settings.showGerald) { impl.destroy(); return; }
      mascot.impl = impl;
      $("buddy").classList.add("has3d");
      impl.setState(mascot.state);
      layout();
    } catch (e) {
      console.warn("Writing Buddy: 3D unavailable, using emoji.", e);
    } finally {
      geraldLoading = false;
    }
  }

  function updateMuteBtn() { $("mute").textContent = settings.sounds ? "🔊" : "🔇"; }
  $("mute").addEventListener("mousedown", (e) => e.preventDefault());
  $("mute").addEventListener("click", () => chrome.storage.local.set({ sounds: !settings.sounds }));

  // Load the 3D buddy: assets/buddy.glb if it exists, otherwise the built-in placeholder.
  const b64ToBuffer = (b64) => {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  };
  applyGerald();

  function showBubble(text, actions = [], isErr = false) {
    $("text").textContent = text;
    $("bubble").className = isErr ? "err" : "";
    const row = $("actions");
    row.innerHTML = "";
    for (const [label, fn, primary] of actions) {
      const b = document.createElement("button");
      b.textContent = label;
      if (primary) b.className = "primary";
      b.addEventListener("mousedown", (e) => e.preventDefault()); // keep page focus/selection
      b.addEventListener("click", () => fn(b));
      row.appendChild(b);
    }
    $("bubble").style.display = "flex";
    layout();
  }
  const hideBubble = () => { $("bubble").style.display = "none"; layout(); };
  const bubbleOpen = () => $("bubble").style.display !== "none";
  const dismiss = () => { hideBubble(); suggestionActive = false; mascot.setState("idle"); };

  // ---------- Talking to the LLM ----------
  async function ask(text) {
    try {
      return await chrome.runtime.sendMessage({ type: "CHAT", history: [{ role: "user", text }] });
    } catch (e) {
      return { error: "Lost connection to the extension. Refresh this tab and try again." };
    }
  }

  // ---------- Editing helpers ----------
  const emptySel = () => ({ text: "", el: null, start: 0, end: 0, range: null, editable: false, editHost: null });
  let last = emptySel();
  let busy = false;

  // Types text into the focused contenteditable (keeps Ctrl+Z working).
  function insertLines(text) {
    text.split("\n").forEach((line, i) => {
      if (i) document.execCommand("insertParagraph");
      if (line) document.execCommand("insertText", false, line);
    });
  }

  function applyText(s, newText) {
    if (s.el) {
      s.el.focus();
      s.el.setRangeText(newText, s.start, s.end, "end");
      s.el.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
    if (s.range && s.editable) {
      s.editHost?.focus();
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(s.range);
      insertLines(newText);
      return true;
    }
    return false;
  }

  function readSelection() {
    const a = document.activeElement;
    if (a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && a.type === "text"))) {
      const { selectionStart: start, selectionEnd: end } = a;
      if (start !== end) return { ...emptySel(), text: a.value.slice(start, end), el: a, start, end, editable: true };
    }
    const sel = window.getSelection();
    if (sel && sel.rangeCount && sel.toString().trim()) {
      const range = sel.getRangeAt(0).cloneRange();
      const node = range.commonAncestorContainer;
      const elem = node.nodeType === 1 ? node : node.parentElement;
      const editable = !!elem?.isContentEditable;
      let editHost = null;
      if (editable) {
        editHost = elem;
        while (editHost.parentElement && editHost.parentElement.isContentEditable) editHost = editHost.parentElement;
      }
      return { ...emptySel(), text: sel.toString(), range, editable, editHost };
    }
    return null;
  }

  // ---------- Button bar ----------
  const ACTIONS = [
    ["Fix grammar", "Fix the grammar, spelling and punctuation of the highlighted text. Keep my voice and meaning."],
    ["Formal", "Rewrite the highlighted text in a polished, professional tone."],
    ["Shorten", "Make the highlighted text shorter and clearer without losing key points."]
  ];
  const actionBtns = [];
  for (const [label, instruction] of ACTIONS) {
    const b = document.createElement("button");
    b.textContent = label;
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", () => run(instruction));
    $("bar").appendChild(b);
    actionBtns.push(b);
  }
  const draftBtn = document.createElement("button");
  draftBtn.textContent = "✉️ Draft reply";
  draftBtn.className = "primary";
  draftBtn.addEventListener("mousedown", (e) => e.preventDefault());
  draftBtn.addEventListener("click", () => draftReply());
  $("bar").appendChild(draftBtn);

  function refreshBar() {
    const showActions = !!last.text || isDocs;
    actionBtns.forEach((b) => (b.style.display = showActions ? "" : "none"));
    draftBtn.style.display = isGmail ? "" : "none";
    $("bar").style.display = showActions || isGmail ? "flex" : "none";
    layout();
  }
  refreshBar();

  function onSel(e) {
    if (e && e.composedPath && e.composedPath().includes(host)) return; // ignore our own UI
    last = readSelection() || emptySel();
    refreshBar();
    if (!busy && !suggestionActive) mascot.setState(last.text ? "listening" : "idle");
  }
  document.addEventListener("mouseup", (e) => setTimeout(() => onSel(e), 0));
  document.addEventListener("keyup", onSel);

  // ---------- Google Docs helpers (relies on Docs internals; may break) ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const SENTINEL = "\u200b__writing_buddy_probe__";
  const docsDoc = () => document.querySelector("iframe.docs-texteventtarget-iframe")?.contentDocument || null;

  async function docsReadSelection() {
    const d = docsDoc();
    if (!d) return null;
    try {
      await navigator.clipboard.writeText(SENTINEL);
      d.execCommand("copy");
      await sleep(200);
      const t = await navigator.clipboard.readText();
      return t && t !== SENTINEL && t.trim() ? t : null;
    } catch (e) {
      return null;
    }
  }

  async function docsReplace(newText) {
    const d = docsDoc();
    if (!d) return false;
    try {
      await navigator.clipboard.writeText(newText);
      d.defaultView.focus();
      if (d.execCommand("paste")) return true;
    } catch (e) {}
    try { return d.execCommand("insertText", false, newText); } catch (e) { return false; }
  }

  // ---------- Highlight -> action ----------
  async function run(instruction) {
    if (busy) return;
    let snap = last.text ? { ...last } : null;
    let fromDocs = false;
    if (!snap && isDocs) {
      busy = true;
      mascot.setState("listening");
      const t = await docsReadSelection();
      busy = false;
      if (t) { snap = { ...emptySel(), text: t }; fromDocs = true; }
    }
    if (!snap) {
      mascot.setState("sad");
      showBubble(
        isDocs
          ? "I couldn't read a selection. Highlight some text in your doc first. If you did, click the lock icon in the address bar and allow Clipboard for this site."
          : "Highlight some text first and I'll help!",
        [["OK", dismiss]]
      );
      return;
    }

    busy = true;
    mascot.setState("thinking");
    showBubble("Working on it…");
    const res = await ask(`${instruction}\n\nHighlighted text:\n"""\n${snap.text}\n"""`);
    busy = false;

    if (!res || res.error) {
      mascot.setState("sad");
      showBubble(res?.error || "Something went wrong.", [["Dismiss", dismiss]], true);
      return;
    }

    const canReplace = !!(snap.el || snap.editable || fromDocs);
    const doReplace = async () => (fromDocs ? docsReplace(res.reply) : applyText(snap, res.reply));

    if (canReplace && settings.autoReplace) {
      if (await doReplace()) {
        mascot.setState("happy");
        showBubble(
          "Done! Ctrl/Cmd+Z undoes it." +
            (fromDocs ? " If nothing changed, the new text is on your clipboard: press Ctrl/Cmd+V." : ""),
          [["Dismiss", dismiss]]
        );
        setTimeout(() => { if (!busy) dismiss(); }, 8000);
        return;
      }
    }

    const actions = [];
    if (canReplace) {
      actions.push(["Replace", async (btn) => {
        if (await doReplace()) dismiss();
        else { await navigator.clipboard.writeText(res.reply); btn.textContent = "Couldn't insert, copied"; }
      }, true]);
    }
    actions.push([canReplace ? "Copy" : "Copy (then paste)", async (btn) => {
      await navigator.clipboard.writeText(res.reply);
      btn.textContent = "Copied ✓";
    }, !canReplace]);
    actions.push(["Dismiss", dismiss]);
    showBubble(res.reply, actions);
    mascot.setState("happy");
  }

  // ---------- Gmail: draft a reply by reading the open email ----------
  // These selectors are Gmail's internal class names. They've been stable for years but can change.
  const QUOTE_SEL = ".gmail_quote, .gmail_extra, blockquote, .adL, .gmail_signature";

  function textNoQuotes(n) {
    if (n.nodeType === 3) return n.textContent;
    if (n.nodeType !== 1 || n.matches(QUOTE_SEL)) return "";
    if (!n.querySelector(QUOTE_SEL)) return (n.innerText ?? n.textContent) || "";
    return [...n.childNodes].map(textNoQuotes).join("\n");
  }

  function gmailThread() {
    const subject = document.querySelector("h2.hP")?.innerText?.trim() || "";
    const bodies = [...document.querySelectorAll("div.a3s")].filter((b) => b.offsetParent !== null);
    if (!bodies.length) return null;
    const msgs = bodies.slice(-3).map((b) => {
      const g = b.closest("div.adn")?.querySelector("span.gD");
      const who = g ? `${g.getAttribute("name") || g.innerText} <${g.getAttribute("email") || ""}>` : "Unknown sender";
      return `From: ${who}\n${textNoQuotes(b).replace(/\n{3,}/g, "\n\n").trim().slice(0, 2500)}`;
    });
    return { subject, text: msgs.join("\n\n---\n\n") };
  }

  const COMPOSE_SEL = 'div[aria-label="Message Body"][contenteditable="true"], div[g_editable="true"][role="textbox"]';
  function gmailComposeBox() {
    const a = document.activeElement;
    const focused = a && a.closest ? a.closest(COMPOSE_SEL) : null;
    if (focused) return focused;
    const all = [...document.querySelectorAll(COMPOSE_SEL)].filter((e) => e.offsetParent !== null);
    return all[all.length - 1] || null;
  }

  // The part of the compose box the user typed (before the quoted thread / signature).
  function typedRange(box) {
    const r = document.createRange();
    r.setStart(box, 0);
    const stop = box.querySelector(".gmail_quote, .gmail_signature, [data-smartmail='gmail_signature']");
    if (stop) {
      let top = stop;
      while (top.parentNode && top.parentNode !== box) top = top.parentNode;
      r.setEndBefore(top);
    } else {
      r.setEnd(box, box.childNodes.length);
    }
    return r;
  }

  async function draftReply() {
    if (busy) return;
    const thread = gmailThread();
    if (!thread) {
      mascot.setState("sad");
      showBubble("Open the email you want to reply to first, then click Draft reply.", [["OK", dismiss]]);
      return;
    }
    const box = gmailComposeBox();
    const range = box ? typedRange(box) : null;
    const notes = range ? range.toString().trim() : "";

    busy = true;
    mascot.setState("thinking");
    showBubble("Reading the email and drafting a reply…");
    const res = await ask(
      `Draft a reply to the most recent email in the thread below, written as me.\n` +
        (notes
          ? `Here are my notes on what to say (turn them into a proper reply):\n"""\n${notes}\n"""\n`
          : `Keep it brief, friendly and professional.\n`) +
        `Output ONLY the email body, starting with the greeting. No subject line. ` +
        `End with a short sign-off like "Best," but do NOT write my name; my signature is added separately.\n\n` +
        `Subject: ${thread.subject}\n\nEmail thread (oldest to newest):\n${thread.text}`
    );
    busy = false;

    if (!res || res.error) {
      mascot.setState("sad");
      showBubble(res?.error || "Something went wrong.", [["Dismiss", dismiss]], true);
      return;
    }

    if (box && range) {
      box.focus();
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      insertLines(res.reply);
      mascot.setState("happy");
      showBubble("Draft added to your reply! Ctrl/Cmd+Z undoes it.", [["Dismiss", dismiss]]);
      setTimeout(() => { if (!busy) dismiss(); }, 8000);
    } else {
      mascot.setState("happy");
      showBubble(res.reply + "\n\n(Click Reply first and I'll type it in for you next time.)", [
        ["Copy", async (b) => { await navigator.clipboard.writeText(res.reply); b.textContent = "Copied ✓"; }, true],
        ["Dismiss", dismiss]
      ]);
    }
  }

  // ---------- Auto-suggest: check the current paragraph when you pause typing ----------
  let suggestTimer = null;
  let suggestToken = 0;
  let lastChecked = "";
  let suggestionActive = false;
  const PAUSE_MS = 1500;

  // The paragraph the caret is in, plus a function that replaces it.
  function currentBlock() {
    const a = document.activeElement;
    if (a && a.tagName === "TEXTAREA") {
      const caret = a.selectionStart;
      const s = a.value.lastIndexOf("\n", caret - 1) + 1;
      let e = a.value.indexOf("\n", caret);
      if (e === -1) e = a.value.length;
      return {
        text: a.value.slice(s, e),
        apply: (t) => { a.focus(); a.setRangeText(t, s, e, "end"); a.dispatchEvent(new Event("input", { bubbles: true })); }
      };
    }
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !sel.isCollapsed) return null;
    const node = sel.anchorNode;
    const elem = node && (node.nodeType === 1 ? node : node.parentElement);
    if (!elem || !elem.isContentEditable || elem.closest(QUOTE_SEL)) return null;
    let editHost = elem;
    while (editHost.parentElement && editHost.parentElement.isContentEditable) editHost = editHost.parentElement;
    let block = elem;
    while (block !== editHost && !/^(DIV|P|LI)$/.test(block.tagName)) block = block.parentElement;
    const range = document.createRange();
    if (block === editHost && node.nodeType === 3) range.selectNodeContents(node);
    else range.selectNodeContents(block);
    return {
      text: range.toString(),
      apply: (t) => {
        editHost.focus();
        const s = window.getSelection();
        s.removeAllRanges();
        s.addRange(range);
        insertLines(t);
      }
    };
  }

  async function checkBlock() {
    if (busy || document.hidden || bubbleOpen()) return;
    const b = currentBlock();
    if (!b) return;
    const text = b.text.trim();
    if (text.length < 20 || text === lastChecked) return;
    lastChecked = text;
    const token = suggestToken;

    const res = await ask(
      `Check the text below for spelling, grammar and punctuation mistakes. ` +
        `If there are none, reply with exactly: OK\n` +
        `Otherwise reply with ONLY the corrected text, changing as little as possible.\n\n"""\n${text}\n"""`
    );
    if (token !== suggestToken || busy || bubbleOpen()) return; // user kept typing, or something else is showing
    if (!res || res.error) return; // stay quiet on errors for background checks
    const fixed = res.reply.trim();
    if (/^ok[.!]?$/i.test(fixed) || fixed === text) return;

    suggestionActive = true;
    mascot.setState("suggest");
    showBubble(`Spotted a fix:\n${fixed}`, [
      ["Apply", () => {
        b.apply(fixed);
        lastChecked = fixed;
        dismiss();
        mascot.setState("happy");
        setTimeout(() => { if (!busy) mascot.setState("idle"); }, 1500);
      }, true],
      ["Dismiss", dismiss]
    ]);
  }

  document.addEventListener("input", (e) => {
    if (e.composedPath && e.composedPath().includes(host)) return;
    suggestToken++; // invalidates any check still in flight
    if (suggestionActive) dismiss(); // typing again retires the old suggestion
    clearTimeout(suggestTimer);
    if (!settings.autoSuggest || isDocs) return; // Docs doesn't expose typing to extensions
    suggestTimer = setTimeout(checkBlock, PAUSE_MS);
  }, true);

  // ---------- Click the buddy = instant "Fix grammar"; drag to move ----------
  let drag = null;
  mascot.el.addEventListener("mousedown", (e) => {
    e.preventDefault();
    const r = $("buddyWrap").getBoundingClientRect();
    drag = { offR: r.right - e.clientX, offB: r.bottom - e.clientY, x0: e.clientX, y0: e.clientY, moved: false };
  });
  document.addEventListener("mousemove", (e) => {
    if (mascot.impl) mascot.impl.lookAt(e.clientX, e.clientY); // he watches your mouse
    if (!drag) return;
    if (Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 4) drag.moved = true;
    if (!drag.moved) return;
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const bw = $("buddyWrap").offsetWidth, bh = $("buddyWrap").offsetHeight;
    const right = Math.max(0, Math.min(vw - (e.clientX + drag.offR), vw - bw));
    const bottom = Math.max(0, Math.min(vh - (e.clientY + drag.offB), vh - bh));
    host.style.left = "auto"; host.style.top = "auto";
    host.style.right = right + "px"; host.style.bottom = bottom + "px";
    layout();
  });
  document.documentElement.addEventListener("mouseleave", () => mascot.impl && mascot.impl.lookAt(null));
  document.addEventListener("mouseup", () => {
    if (drag && !drag.moved) { WritingBuddySound.play("chirp"); run(ACTIONS[0][1]); }
    drag = null;
  });
})();
