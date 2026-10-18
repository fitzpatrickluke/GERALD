const key = document.getElementById("key");
const model = document.getElementById("model");
const status = document.getElementById("status");
const auto = document.getElementById("auto");
const suggest = document.getElementById("suggest");
const sounds = document.getElementById("sounds");
const volume = document.getElementById("volume");

chrome.storage.local.get(["apiKey", "model", "autoReplace", "autoSuggest", "sounds", "volume"]).then((v) => {
  auto.checked = v.autoReplace !== false;
  suggest.checked = v.autoSuggest !== false;
  sounds.checked = v.sounds !== false;
  volume.value = Math.round((v.volume ?? 0.4) * 100);
  key.value = v.apiKey || "";
  model.value = v.model || "";
});

async function save() {
  await chrome.storage.local.set({ apiKey: key.value.trim(), model: model.value.trim(), autoReplace: auto.checked, autoSuggest: suggest.checked, sounds: sounds.checked, volume: Number(volume.value) / 100 });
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
