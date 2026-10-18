// Background service worker: makes the LLM call so the page never sees the key.
// To switch providers later, only change callLLM().

const SYSTEM = `You are a friendly, concise writing assistant who lives in a small mascot on the user's screen.
- If the user includes "Highlighted text", that is the text they want you to work on.
- When asked to fix, rewrite, shorten or reply, output ONLY the resulting text with no preamble or explanation, so it can be pasted straight in.
- For questions or brainstorming, answer briefly and helpfully.`;

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "CHAT") {
    callLLM(msg.history)
      .then((r) => sendResponse({ reply: r.reply }))
      .catch((e) => sendResponse({ error: e.message }));
    return true; // keep channel open for async response
  }
  if (msg.type === "GET_MODEL") {
    // Serves assets/buddy.glb to the page as base64 (content scripts can't always fetch extension files on Gmail/Docs).
    fetch(chrome.runtime.getURL("assets/buddy.glb"))
      .then((r) => { if (!r.ok) throw new Error("no model"); return r.arrayBuffer(); })
      .then((buf) => {
        const bytes = new Uint8Array(buf);
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        sendResponse({ ok: true, b64: btoa(bin) });
      })
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  if (msg.type === "TEST") {
    const t = Date.now();
    callLLM([{ role: "user", text: "Reply with the single word: ok" }])
      .then((r) => sendResponse({ ok: true, reply: r.reply, model: r.model, ms: Date.now() - t }))
      .catch((e) => sendResponse({ ok: false, error: e.message, ms: Date.now() - t }));
    return true;
  }
});

// Tried in order. If one is overloaded (503/429), timed out, or missing (404), we move to the next.
// Check ai.google.dev/gemini-api/docs/models for current names; Google retires models regularly.
const DEFAULT_MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash", "gemini-3-flash-preview"];
const TIMEOUT_MS = 12000;

async function callLLM(history) {
  const { apiKey, model } = await chrome.storage.local.get(["apiKey", "model"]);
  if (!apiKey) throw new Error("No API key set. Open the extension options.");

  const custom = (model || "").trim().replace(/^models\//, "");
  const models = [...new Set([custom, ...DEFAULT_MODELS].filter(Boolean))];

  const failures = [];
  for (const m of models) {
    try {
      const reply = await callModel(m, apiKey.trim(), history);
      return { reply, model: m };
    } catch (e) {
      if (e.kind === "fatal") throw e; // bad key, bad request, etc.: another model won't help
      failures.push(`${m}: ${e.message}`);
    }
  }
  throw new Error("Every model failed:\n" + failures.join("\n"));
}

async function callModel(modelName, apiKey, history) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: history.map((m) => ({ role: m.role, parts: [{ text: m.text }] }))
        }),
        signal: ctrl.signal
      }
    );
  } catch (e) {
    throw Object.assign(new Error(e.name === "AbortError" ? `timed out after ${TIMEOUT_MS / 1000}s` : `network error (${e.message})`), { kind: "retry" });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let detail = "";
    try { detail = (await res.json()).error?.message || ""; } catch (e) {}
    const kind = [404, 429, 500, 502, 503, 504].includes(res.status) ? "retry" : "fatal";
    throw Object.assign(new Error(`HTTP ${res.status} ${detail}`.trim()), { kind });
  }

  const data = await res.json();
  const parts = data.candidates?.[0]?.content?.parts || [];
  const reply = parts.map((p) => p.text || "").join("").trim();
  if (!reply) throw Object.assign(new Error(`empty response (${data.candidates?.[0]?.finishReason || data.promptFeedback?.blockReason || "no candidates"})`), { kind: "retry" });
  return reply;
}
