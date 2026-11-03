const key = document.getElementById("key");
const model = document.getElementById("model");
const status = document.getElementById("status");
const auto = document.getElementById("auto");
const suggest = document.getElementById("suggest");
const sounds = document.getElementById("sounds");
const volume = document.getElementById("volume");
const gerald = document.getElementById("gerald");

chrome.storage.local.get(["apiKey", "model", "autoReplace", "autoSuggest", "sounds", "volume", "showGerald"]).then((v) => {
  gerald.checked = v.showGerald !== false;
  auto.checked = v.autoReplace !== false;
  suggest.checked = v.autoSuggest !== false;
  sounds.checked = v.sounds !== false;
  volume.value = Math.round((v.volume ?? 0.4) * 100);
  key.value = v.apiKey || "";
  model.value = v.model || "";
});

async function save() {
  await chrome.storage.local.set({ apiKey: key.value.trim(), model: model.value.trim(), autoReplace: auto.checked, autoSuggest: suggest.checked, sounds: sounds.checked, showGerald: gerald.checked, volume: Number(volume.value) / 100 });
}

document.getElementById("save").onclick = async () => {
  await save();
  status.textContent = "Saved!";
};

document.getElementById("test").onclick = async () => {
  await save();
  status.textContent = "Testing… (up to 30s)";
  const r = await chrome.runtime.sendMessage({ type: "TEST" });
  status.textContent = r.ok
    ? `✅ Works! Model ${r.model} replied "${r.reply}" in ${r.ms} ms.`
    : `❌ Failed after ${r.ms} ms:\n${r.error}`;
};

// Gerald and sound toggles apply instantly (no need to press Save).
for (const [el, key, get] of [[gerald, "showGerald", () => gerald.checked], [sounds, "sounds", () => sounds.checked], [volume, "volume", () => Number(volume.value) / 100]]) {
  el.addEventListener("change", () => chrome.storage.local.set({ [key]: get() }));
}
