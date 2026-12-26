"use strict";

const STORAGE_KEY = "svatba-organizer-v1";
const STATUSES = {
  k_reseni: "K řešení",
  domluveno: "Domluveno",
  zaplaceno: "Zaplaceno",
  hotovo: "Hotovo",
};
const SEED = [
  ["Místo", ["Vybrat místo obřadu", "Vybrat místo hostiny", "Rezervovat termín", "Domluvit čas příjezdu a odjezdu"]],
  ["Catering", ["Vybrat catering", "Ochutnávka menu", "Domluvit počet hostů", "Nápoje a bar"]],
  ["DJ / hudba", ["Vybrat DJ nebo kapelu", "Playlist na obřad", "Playlist na party", "Ozvučení a mikrofon"]],
  ["Fotograf", ["Vybrat fotografa", "Domluvit rozsah focení", "Předsvatební focení"]],
  ["Kameraman", ["Vybrat kameramana", "Domluvit délku videa"]],
  ["Květiny", ["Kytice pro nevěstu", "Květiny na stoly", "Korsáže a kytičky pro hosty"]],
  ["Šaty a oblek", ["Svatební šaty", "Oblek", "Boty a doplňky", "Zkoušky a úpravy"]],
  ["Prsteny", ["Vybrat prsteny", "Gravírování", "Vyzvednout prsteny"]],
  ["Dort", ["Vybrat cukrářku / cukrárnu", "Ochutnávka dortu", "Sladký bar"]],
  ["Výzdoba", ["Výzdoba obřadu", "Výzdoba stolů", "Jmenovky a zasedací pořádek", "Světla a svíčky"]],
  ["Doprava", ["Doprava pro novomanžele", "Doprava pro hosty", "Parkování"]],
  ["Ubytování", ["Ubytování pro novomanžele", "Ubytování pro hosty"]],
  ["Pozvánky", ["Seznam hostů", "Navrhnout pozvánky", "Rozeslat pozvánky", "Potvrzení účasti hostů"]],
  ["Obřad", ["Domluvit oddávajícího", "Doklady na matriku", "Svědci", "Sliby"]],
  ["Ostatní", ["Dárky pro rodiče a svědky", "Harmonogram svatebního dne", "Záložní plán při dešti"]],
];

const $ = (id) => document.getElementById(id);
const money = new Intl.NumberFormat("cs-CZ", { style: "currency", currency: "CZK", maximumFractionDigits: 0 });

function uid() {
  return (crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now() + "-" + Math.random().toString(16).slice(2));
}
function seedState() {
  const categories = [];
  const items = [];
  SEED.forEach(([name, titles], ci) => {
    const categoryId = "cat-" + (ci + 1);
    categories.push({ id: categoryId, name });
    titles.forEach((title, ii) => items.push(blankItem({ id: categoryId + "-item-" + (ii + 1), categoryId, title })));
  });
  return { version: 1, budget: null, weddingDate: "", categories, items };
}
function blankItem(partial) {
  return Object.assign({
    id: uid(), categoryId: "", title: "", estimate: 0, actual: 0, paid: 0,
    status: "k_reseni", due: "", note: "", contactName: "", contactPhone: "",
    contactEmail: "", contactWeb: "", done: false,
  }, partial || {});
}
function normalize(raw) {
  if (!raw || !Array.isArray(raw.categories) || !Array.isArray(raw.items)) return null;
  const categories = raw.categories
    .filter((c) => c && typeof c.name === "string" && c.name.trim())
    .map((c) => ({ id: String(c.id || uid()), name: c.name.trim() }));
  if (!categories.length) return null;
  const ids = new Set(categories.map((c) => c.id));
  const num = (v) => Math.max(0, Number(v) || 0);
  const items = raw.items
    .filter((i) => i && typeof i.title === "string" && i.title.trim())
    .map((i) => blankItem({
      id: String(i.id || uid()),
      categoryId: ids.has(i.categoryId) ? i.categoryId : categories[0].id,
      title: i.title.trim(),
      estimate: num(i.estimate), actual: num(i.actual), paid: num(i.paid),
      status: STATUSES[i.status] ? i.status : "k_reseni",
      due: typeof i.due === "string" ? i.due : "",
      note: String(i.note || ""), contactName: String(i.contactName || ""),
      contactPhone: String(i.contactPhone || ""), contactEmail: String(i.contactEmail || ""),
      contactWeb: String(i.contactWeb || ""), done: Boolean(i.done),
    }));
  return {
    version: 1,
    budget: raw.budget === null || raw.budget === "" || raw.budget === undefined ? null : Math.max(0, Number(raw.budget) || 0),
    weddingDate: typeof raw.weddingDate === "string" ? raw.weddingDate : "",
    categories, items,
  };
}
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = normalize(JSON.parse(raw));
      if (parsed) return parsed;
    }
  } catch (e) { /* poškozená data: začneme od výchozího stavu */ }
  return seedState();
}
let state = load();
let pendingImport = null;

/* --- Sdílená data přes JSONBin.io ---
   Klíč ani ID úložiště nejsou v kódu. Konfigurace se ukládá jen do
   localStorage tohoto zařízení, případně přijde ve sdíleném odkazu
   v URL hashi, který se po přečtení hned odstraní z adresního řádku. */
const SYNC_STORAGE_KEY = "svatba-organizer-sync-v1";
const JSONBIN_API = "https://api.jsonbin.io/v3/b";
let syncConfig = loadSyncConfig();
let syncTimer = null;
let syncBusy = false;
let applyingRemote = false;
let lastKnownStateJson = JSON.stringify(state);
let lastSyncAt = null;

function loadSyncConfig() {
  try {
    const raw = localStorage.getItem(SYNC_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.apiKey === "string" && parsed.apiKey
        && typeof parsed.binId === "string" && parsed.binId) {
        return { apiKey: parsed.apiKey, binId: parsed.binId };
      }
    }
  } catch (e) { /* poškozená konfigurace: jedeme lokálně */ }
  return null;
}
function storeSyncConfig() {
  if (syncConfig) localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(syncConfig));
  else localStorage.removeItem(SYNC_STORAGE_KEY);
}
function encodeSyncHash(config) {
  const bytes = new TextEncoder().encode(JSON.stringify(config));
  let binary = "";
  bytes.forEach((b) => { binary += String.fromCharCode(b); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decodeSyncHash(value) {
  try {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (parsed && typeof parsed.apiKey === "string" && parsed.apiKey
      && typeof parsed.binId === "string" && parsed.binId) {
      return { apiKey: parsed.apiKey, binId: parsed.binId };
    }
  } catch (e) { /* neplatný odkaz */ }
  return null;
}
function readSyncHash() {
  const match = location.hash.match(/[#&]sync=([A-Za-z0-9_-]+)/);
  if (!match) return null;
  const config = decodeSyncHash(match[1]);
  history.replaceState(null, "", location.pathname + location.search);
  return config;
}
function isDefaultState(value) {
  return JSON.stringify(value) === JSON.stringify(seedState());
}
function syncPayload() {
  return {
    app: "organizator-svatby",
    version: 1,
    updatedAt: new Date().toISOString(),
    data: state,
  };
}
function parseSyncPayload(payload) {
  if (!payload || typeof payload !== "object") return null;
  const record = payload.record && typeof payload.record === "object" ? payload.record : payload;
  const candidate = record.data && typeof record.data === "object" ? record.data : record;
  return normalize(candidate);
}
async function jsonbinRequest(config, path, options) {
  const response = await fetch(JSONBIN_API + path, Object.assign({}, options, {
    headers: Object.assign({
      "Content-Type": "application/json",
      "X-Master-Key": config.apiKey,
    }, (options && options.headers) || {}),
  }));
  let body = null;
  try { body = await response.json(); } catch (e) { /* prázdná odpověď */ }
  if (!response.ok) {
    const detail = body && (body.message || body.error);
    throw new Error("JSONBin odpověděl " + response.status + (detail ? ": " + detail : ""));
  }
  return body;
}
function setSyncStatus(kind, text) {
  const el = $("syncStatus");
  el.textContent = text;
  el.className = "sync-status" + (kind ? " " + kind : "");
}
function renderSync() {
  const connected = Boolean(syncConfig);
  $("syncCopyLinkBtn").hidden = !connected;
  $("syncRefreshBtn").hidden = !connected;
  $("syncDisconnectBtn").hidden = !connected;
  if (connected) {
    $("syncApiKey").value = syncConfig.apiKey;
    $("syncBinId").value = syncConfig.binId;
    const when = lastSyncAt
      ? " Naposledy synchronizováno " + lastSyncAt.toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit" }) + "."
      : "";
    $("syncInfo").textContent = "Připojeno ke sdílenému úložišti. Změny se ukládají automaticky, "
      + "druhé zařízení je uvidí po otevření aplikace nebo po kliknutí na Načíst čerstvá data." + when
      + " Když budete upravovat oba najednou, platí poslední uložená verze.";
  } else {
    $("syncInfo").textContent = "Zatím nejste připojeni, data jsou jen v tomto zařízení. "
      + "Když budete upravovat oba najednou, platí poslední uložená verze, proto si před větší úpravou načtěte čerstvá data.";
  }
}
function scheduleSync() {
  if (!syncConfig || applyingRemote) return;
  setSyncStatus("busy", "Ukládám…");
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { pushToBin(); }, 1200);
}
async function pushToBin() {
  if (!syncConfig || syncBusy) return;
  syncBusy = true;
  setSyncStatus("busy", "Ukládám…");
  try {
    await jsonbinRequest(syncConfig, "/" + encodeURIComponent(syncConfig.binId), {
      method: "PUT",
      body: JSON.stringify(syncPayload()),
    });
    lastKnownStateJson = JSON.stringify(state);
    lastSyncAt = new Date();
    setSyncStatus("ok", "Uloženo do sdíleného úložiště");
  } catch (e) {
    setSyncStatus("error", "Uložení se nepovedlo, data jsou zatím jen v zařízení");
  } finally {
    syncBusy = false;
    renderSync();
  }
}
async function pullFromBin(options) {
  const opts = options || {};
  if (!syncConfig) return false;
  setSyncStatus("busy", "Načítám čerstvá data…");
  let payload;
  try {
    payload = await jsonbinRequest(syncConfig, "/" + encodeURIComponent(syncConfig.binId) + "/latest", {
      method: "GET",
      headers: { "X-Bin-Meta": "false" },
    });
  } catch (e) {
    setSyncStatus("error", "Čerstvá data se nepodařilo načíst, jedete na datech v zařízení");
    renderSync();
    return false;
  }
  const remote = parseSyncPayload(payload);
  if (!remote) {
    if (opts.allowUploadLocal
      && confirm("Ve sdíleném úložišti nejsou čitelná data. Ponechat data z tohoto zařízení a nahrát je do úložiště?")) {
      await pushToBin();
      return true;
    }
    setSyncStatus("error", "Data v úložišti nejsou čitelná, ponechána data v zařízení");
    renderSync();
    return false;
  }
  const remoteJson = JSON.stringify(remote);
  if (remoteJson === JSON.stringify(state)) {
    lastKnownStateJson = remoteJson;
    lastSyncAt = new Date();
    setSyncStatus("ok", "Data jsou aktuální");
    renderSync();
    return true;
  }
  if (opts.confirmOverwrite && !isDefaultState(state)
    && !confirm("Ve sdíleném úložišti jsou jiná data než v tomto zařízení. Přepsat data v tomto zařízení těmi sdílenými?")) {
    if (opts.disconnectOnCancel) {
      syncConfig = null;
      storeSyncConfig();
      $("syncApiKey").value = "";
      $("syncBinId").value = "";
      setSyncStatus("", "Jen v tomto zařízení");
      renderSync();
    } else {
      setSyncStatus("ok", "Ponechána data v tomto zařízení");
      renderSync();
    }
    return false;
  }
  applyingRemote = true;
  state = remote;
  render();
  applyingRemote = false;
  lastKnownStateJson = remoteJson;
  lastSyncAt = new Date();
  setSyncStatus("ok", "Načtena čerstvá data");
  renderSync();
  return true;
}

function save() {
  const serialized = JSON.stringify(state);
  localStorage.setItem(STORAGE_KEY, serialized);
  if (syncConfig && !applyingRemote && serialized !== lastKnownStateJson) scheduleSync();
}
function plannedOf(item) { return item.actual > 0 ? item.actual : item.estimate; }
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}
function safeWeb(url) {
  const value = String(url || "").trim();
  if (!value) return "";
  return /^https?:\/\//i.test(value) ? value : "https://" + value;
}
function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 3200);
}

function render() {
  save();
  const planned = state.items.reduce((sum, i) => sum + plannedOf(i), 0);
  const paid = state.items.reduce((sum, i) => sum + i.paid, 0);
  const doneCount = state.items.filter((i) => i.done || i.status === "hotovo").length;

  $("sumBudget").textContent = state.budget === null ? "—" : money.format(state.budget);
  $("sumPlanned").textContent = money.format(planned);
  $("sumPaid").textContent = money.format(paid);
  $("sumToPay").textContent = money.format(Math.max(0, planned - paid));
  const remainingEl = $("sumRemaining");
  const fill = $("progressFill");
  if (state.budget === null) {
    remainingEl.textContent = "—";
    remainingEl.classList.remove("negative");
    fill.style.width = "0%";
    fill.classList.remove("over");
    $("progressBar").setAttribute("aria-valuenow", "0");
    $("progressText").textContent = "Rozpočet zatím není nastavený. Nastavte ho tlačítkem vpravo nahoře.";
  } else {
    const remaining = state.budget - planned;
    remainingEl.textContent = money.format(remaining);
    remainingEl.classList.toggle("negative", remaining < 0);
    const pct = state.budget > 0 ? Math.min(100, Math.round((planned / state.budget) * 100)) : 100;
    fill.style.width = pct + "%";
    fill.classList.toggle("over", remaining < 0);
    $("progressBar").setAttribute("aria-valuenow", String(pct));
    $("progressText").textContent = remaining < 0
      ? "Rozpočet je přečerpaný o " + money.format(-remaining) + "."
      : "Naplánováno je " + pct + " % rozpočtu.";
  }
  $("checklistText").textContent = "Checklist: " + doneCount + " z " + state.items.length + " hotovo";

  const countdown = $("countdown");
  if (state.weddingDate) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const day = new Date(state.weddingDate + "T00:00:00");
    const diff = Math.round((day - today) / 86400000);
    const dateText = day.toLocaleDateString("cs-CZ", { day: "numeric", month: "long", year: "numeric" });
    countdown.textContent = diff > 1 ? "Svatba " + dateText + " · zbývá " + diff + " dní"
      : diff === 1 ? "Svatba " + dateText + " · zbývá 1 den"
      : diff === 0 ? "Svatba je dnes · " + dateText
      : "Svatba byla " + dateText;
  } else {
    countdown.textContent = "";
  }

  const query = $("searchInput").value.trim().toLowerCase();
  const statusFilter = $("statusFilter").value;
  const doneFilter = $("doneFilter").value;
  const matches = (item, categoryName) => {
    const isDone = item.done || item.status === "hotovo";
    if (statusFilter && item.status !== statusFilter) return false;
    if (doneFilter === "done" && !isDone) return false;
    if (doneFilter === "open" && isDone) return false;
    if (!query) return true;
    const haystack = [item.title, item.note, item.contactName, item.contactPhone, item.contactEmail, categoryName]
      .join(" ").toLowerCase();
    return haystack.includes(query);
  };

  let visibleTotal = 0;
  const html = state.categories.map((category) => {
    const all = state.items.filter((i) => i.categoryId === category.id);
    const visible = all.filter((i) => matches(i, category.name));
    visibleTotal += visible.length;
    if ((query || statusFilter || doneFilter) && !visible.length) return "";
    const catPlanned = all.reduce((sum, i) => sum + plannedOf(i), 0);
    const catPaid = all.reduce((sum, i) => sum + i.paid, 0);
    const catDone = all.filter((i) => i.done || i.status === "hotovo").length;
    const itemsHtml = visible.map((item) => itemHtml(item)).join("");
    return `<section class="category" data-category="${esc(category.id)}">
      <div class="category-head">
        <div>
          <h3>${esc(category.name)}</h3>
          <div class="category-meta">${catDone} z ${all.length} hotovo · naplánováno ${money.format(catPlanned)} · zaplaceno ${money.format(catPaid)}</div>
        </div>
        <div class="category-actions">
          <button type="button" class="btn btn-small" data-action="add-item" data-id="${esc(category.id)}">+ Položka</button>
          <button type="button" class="btn btn-small" data-action="rename-category" data-id="${esc(category.id)}">Přejmenovat</button>
          <button type="button" class="btn btn-small btn-danger-ghost" data-action="delete-category" data-id="${esc(category.id)}">Smazat</button>
        </div>
      </div>
      ${visible.length ? `<ul class="items">${itemsHtml}</ul>` : `<p class="category-empty">Zatím tu nic není. Přidejte první položku tlačítkem + Položka.</p>`}
    </section>`;
  }).join("");
  $("categories").innerHTML = html;
  $("emptyState").hidden = visibleTotal > 0;
}

function itemHtml(item) {
  const isDone = item.done || item.status === "hotovo";
  const details = [];
  if (item.estimate > 0) details.push("odhad " + money.format(item.estimate));
  if (item.actual > 0) details.push("cena " + money.format(item.actual));
  if (item.paid > 0) details.push("zaplaceno " + money.format(item.paid));
  if (plannedOf(item) > item.paid && item.paid > 0) details.push("zbývá doplatit " + money.format(plannedOf(item) - item.paid));
  if (item.due) details.push("termín " + new Date(item.due + "T00:00:00").toLocaleDateString("cs-CZ"));
  const contact = [];
  if (item.contactName) contact.push(`<span>${esc(item.contactName)}</span>`);
  if (item.contactPhone) contact.push(`<a href="tel:${esc(item.contactPhone.replace(/\s+/g, ""))}">${esc(item.contactPhone)}</a>`);
  if (item.contactEmail) contact.push(`<a href="mailto:${esc(item.contactEmail)}">${esc(item.contactEmail)}</a>`);
  if (item.contactWeb) contact.push(`<a href="${esc(safeWeb(item.contactWeb))}" target="_blank" rel="noopener noreferrer">web</a>`);
  return `<li class="item${isDone ? " done" : ""}">
    <label class="item-check">
      <span class="sr-only">Označit „${esc(item.title)}“ jako hotovo</span>
      <input type="checkbox" data-action="toggle-done" data-id="${esc(item.id)}" ${isDone ? "checked" : ""}>
    </label>
    <div class="item-main">
      <div class="item-title"><span class="item-title-text">${esc(item.title)}</span><span class="pill pill-${esc(item.status)}">${esc(STATUSES[item.status])}</span></div>
      ${details.length ? `<div class="item-details">${details.map(esc).join('<span class="sep">·</span>')}</div>` : ""}
      ${contact.length ? `<div class="item-contact">${contact.join("")}</div>` : ""}
      ${item.note ? `<div class="item-note">${esc(item.note)}</div>` : ""}
    </div>
    <div class="item-actions">
      <button type="button" class="icon-btn" data-action="edit-item" data-id="${esc(item.id)}">Upravit</button>
      <button type="button" class="icon-btn danger" data-action="delete-item" data-id="${esc(item.id)}">Smazat</button>
    </div>
  </li>`;
}

function openDialog(id) {
  const dialog = $(id);
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}
function closeDialog(dialog) {
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
}
document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.addEventListener("click", () => closeDialog(btn.closest("dialog")));
});

function fillCategorySelect(selectedId) {
  $("itemCategory").innerHTML = state.categories
    .map((c) => `<option value="${esc(c.id)}" ${c.id === selectedId ? "selected" : ""}>${esc(c.name)}</option>`)
    .join("");
}
function openItem(item, categoryId) {
  const data = item || blankItem({ categoryId: categoryId || (state.categories[0] && state.categories[0].id) });
  $("itemDialogTitle").textContent = item ? "Upravit položku" : "Nová položka";
  $("itemId").value = item ? item.id : "";
  $("itemTitle").value = data.title;
  fillCategorySelect(data.categoryId);
  $("itemStatus").value = data.status;
  $("itemEstimate").value = data.estimate || "";
  $("itemActual").value = data.actual || "";
  $("itemPaid").value = data.paid || "";
  $("itemDue").value = data.due || "";
  $("contactName").value = data.contactName;
  $("contactPhone").value = data.contactPhone;
  $("contactEmail").value = data.contactEmail;
  $("contactWeb").value = data.contactWeb;
  $("itemNote").value = data.note;
  $("itemDone").checked = Boolean(data.done);
  openDialog("itemDialog");
  $("itemTitle").focus();
}
$("itemForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const id = $("itemId").value;
  const num = (field) => Math.max(0, Number($(field).value) || 0);
  const data = {
    title: $("itemTitle").value.trim(),
    categoryId: $("itemCategory").value,
    status: $("itemStatus").value,
    estimate: num("itemEstimate"), actual: num("itemActual"), paid: num("itemPaid"),
    due: $("itemDue").value, note: $("itemNote").value.trim(),
    contactName: $("contactName").value.trim(), contactPhone: $("contactPhone").value.trim(),
    contactEmail: $("contactEmail").value.trim(), contactWeb: $("contactWeb").value.trim(),
    done: $("itemDone").checked,
  };
  if (!data.title) return;
  if (data.done && data.status !== "hotovo") data.status = "hotovo";
  if (id) {
    const item = state.items.find((i) => i.id === id);
    if (item) Object.assign(item, data);
    toast("Položka uložena.");
  } else {
    state.items.push(blankItem(data));
    toast("Položka přidána.");
  }
  closeDialog($("itemDialog"));
  render();
});

function openCategory(category) {
  $("categoryDialogTitle").textContent = category ? "Přejmenovat kategorii" : "Nová kategorie";
  $("categoryId").value = category ? category.id : "";
  $("categoryName").value = category ? category.name : "";
  openDialog("categoryDialog");
  $("categoryName").focus();
}
$("categoryForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const id = $("categoryId").value;
  const name = $("categoryName").value.trim();
  if (!name) return;
  if (id) {
    const category = state.categories.find((c) => c.id === id);
    if (category) category.name = name;
    toast("Kategorie přejmenována.");
  } else {
    state.categories.push({ id: uid(), name });
    toast("Kategorie přidána.");
  }
  closeDialog($("categoryDialog"));
  render();
});

$("settingsBtn").addEventListener("click", () => {
  $("budgetInput").value = state.budget === null ? "" : state.budget;
  $("dateInput").value = state.weddingDate || "";
  openDialog("settingsDialog");
});
$("settingsForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const budgetValue = $("budgetInput").value.trim();
  state.budget = budgetValue === "" ? null : Math.max(0, Number(budgetValue) || 0);
  state.weddingDate = $("dateInput").value || "";
  closeDialog($("settingsDialog"));
  render();
  toast("Nastavení uloženo.");
});

$("addItemBtn").addEventListener("click", () => openItem(null));
$("addCategoryBtn").addEventListener("click", () => openCategory(null));
["searchInput", "statusFilter", "doneFilter"].forEach((id) => {
  $(id).addEventListener("input", render);
  $(id).addEventListener("change", render);
});

$("categories").addEventListener("click", (event) => {
  const btn = event.target.closest("[data-action]");
  if (!btn) return;
  const { action, id } = btn.dataset;
  if (action === "add-item") openItem(null, id);
  if (action === "rename-category") openCategory(state.categories.find((c) => c.id === id));
  if (action === "edit-item") openItem(state.items.find((i) => i.id === id));
  if (action === "delete-item") {
    const item = state.items.find((i) => i.id === id);
    if (item && confirm("Opravdu smazat položku „" + item.title + "“?")) {
      state.items = state.items.filter((i) => i.id !== id);
      render();
      toast("Položka smazána.");
    }
  }
  if (action === "delete-category") {
    const category = state.categories.find((c) => c.id === id);
    if (!category) return;
    if (state.categories.length <= 1) {
      alert("Poslední kategorii smazat nejde. Nejdřív přidejte jinou.");
      return;
    }
    const target = state.categories.find((c) => c.name === "Ostatní" && c.id !== id)
      || state.categories.find((c) => c.id !== id);
    const count = state.items.filter((i) => i.categoryId === id).length;
    const message = count
      ? "Smazat kategorii „" + category.name + "“? Jejích " + count + " položek se přesune do kategorie „" + target.name + "“, nic se neztratí."
      : "Smazat prázdnou kategorii „" + category.name + "“?";
    if (confirm(message)) {
      state.items.forEach((i) => { if (i.categoryId === id) i.categoryId = target.id; });
      state.categories = state.categories.filter((c) => c.id !== id);
      render();
      toast("Kategorie smazána, položky přesunuty.");
    }
  }
});
$("categories").addEventListener("change", (event) => {
  const box = event.target.closest('[data-action="toggle-done"]');
  if (!box) return;
  const item = state.items.find((i) => i.id === box.dataset.id);
  if (!item) return;
  item.done = box.checked;
  item.status = box.checked ? "hotovo" : (item.status === "hotovo" ? "k_reseni" : item.status);
  render();
});

$("exportBtn").addEventListener("click", () => {
  const payload = Object.assign({ exportedAt: new Date().toISOString(), app: "organizator-svatby" }, state);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "organizator-svatby-zaloha.json";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  toast("Data exportována. Soubor si uložte jako zálohu nebo ho pošlete Soně.");
});
$("importBtn").addEventListener("click", () => $("importFile").click());
$("importFile").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  try {
    const parsed = normalize(JSON.parse(await file.text()));
    if (!parsed) throw new Error("invalid");
    pendingImport = parsed;
    $("importSummary").textContent = "Soubor obsahuje " + parsed.categories.length + " kategorií a "
      + parsed.items.length + " položek"
      + (parsed.budget === null ? ", rozpočet není nastavený." : ", rozpočet " + money.format(parsed.budget) + ".");
    openDialog("importDialog");
  } catch (e) {
    alert("Ten soubor se nepodařilo načíst. Vyberte prosím JSON export z této aplikace.");
  }
});
$("importForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!pendingImport) return;
  const mode = document.querySelector('input[name="importMode"]:checked').value;
  if (mode === "overwrite") {
    state = pendingImport;
    toast("Data importována, současná byla přepsána.");
  } else {
    const categoryMap = new Map();
    pendingImport.categories.forEach((category) => {
      const existing = state.categories.find((c) => c.name.toLowerCase() === category.name.toLowerCase());
      if (existing) categoryMap.set(category.id, existing.id);
      else {
        const copy = { id: uid(), name: category.name };
        state.categories.push(copy);
        categoryMap.set(category.id, copy.id);
      }
    });
    const existingTitles = new Set(state.items.map((i) => i.categoryId + "|" + i.title.toLowerCase()));
    let added = 0;
    pendingImport.items.forEach((item) => {
      const categoryId = categoryMap.get(item.categoryId);
      const key = categoryId + "|" + item.title.toLowerCase();
      if (!existingTitles.has(key)) {
        state.items.push(blankItem(Object.assign({}, item, { id: uid(), categoryId })));
        existingTitles.add(key);
        added += 1;
      }
    });
    if (state.budget === null && pendingImport.budget !== null) state.budget = pendingImport.budget;
    if (!state.weddingDate && pendingImport.weddingDate) state.weddingDate = pendingImport.weddingDate;
    toast("Sloučeno, přidáno " + added + " nových položek.");
  }
  pendingImport = null;
  closeDialog($("importDialog"));
  render();
});

$("copyLinkBtn").addEventListener("click", async () => {
  const url = location.href.split("#")[0];
  try {
    await navigator.clipboard.writeText(url);
    toast("Odkaz na aplikaci zkopírován.");
  } catch (e) {
    prompt("Zkopírujte si odkaz na aplikaci:", url);
  }
});
$("resetBtn").addEventListener("click", () => {
  if (!confirm("Opravdu resetovat organizér do výchozího stavu? Všechna vaše data v tomto prohlížeči se smažou"
    + (syncConfig ? " a prázdný checklist se uloží i do sdíleného úložiště, takže zmizí i Soně" : "")
    + ". Nejdřív si je případně exportujte jako zálohu.")) return;
  if (!confirm("Ještě jednou pro jistotu: smazat všechna data a začít znovu s prázdným checklistem?")) return;
  state = seedState();
  render();
  toast("Organizér je resetovaný do výchozího stavu.");
});

/* --- Ovládání sdíleného úložiště --- */
$("syncCreateBtn").addEventListener("click", async () => {
  const apiKey = $("syncApiKey").value.trim();
  if (!apiKey) {
    alert("Nejdřív vložte Master Key z JSONBin (API Keys → Master Key).");
    $("syncApiKey").focus();
    return;
  }
  setSyncStatus("busy", "Vytvářím úložiště…");
  try {
    const created = await jsonbinRequest({ apiKey, binId: "" }, "", {
      method: "POST",
      headers: { "X-Bin-Name": "Organizer svatby", "X-Bin-Private": "true" },
      body: JSON.stringify(syncPayload()),
    });
    const binId = created && ((created.metadata && created.metadata.id) || created.id);
    if (!binId) throw new Error("JSONBin nevrátil ID úložiště.");
    syncConfig = { apiKey, binId: String(binId) };
    storeSyncConfig();
    lastKnownStateJson = JSON.stringify(state);
    lastSyncAt = new Date();
    setSyncStatus("ok", "Úložiště vytvořeno, data uložena");
    renderSync();
    toast("Sdílené úložiště je vytvořené. Teď zkopírujte sdílený odkaz a pošlete ho Soně.");
  } catch (e) {
    setSyncStatus("error", "Úložiště se nepodařilo vytvořit");
    alert("Úložiště se nepodařilo vytvořit. Zkontrolujte Master Key a připojení k internetu.\n\n" + e.message);
    renderSync();
  }
});
$("syncConnectBtn").addEventListener("click", async () => {
  const apiKey = $("syncApiKey").value.trim();
  const binId = $("syncBinId").value.trim();
  if (!apiKey || !binId) {
    alert("Pro připojení existujícího úložiště vyplňte Master Key i ID úložiště (bin ID).");
    return;
  }
  const previous = syncConfig;
  syncConfig = { apiKey, binId };
  const ok = await pullFromBin({ confirmOverwrite: true, allowUploadLocal: true, disconnectOnCancel: true });
  if (ok) {
    storeSyncConfig();
    renderSync();
    toast("Připojeno ke sdílenému úložišti.");
  } else if (!syncConfig) {
    /* uživatel přepsání odmítl, konfigurace už je odpojená */
    renderSync();
  } else {
    syncConfig = previous;
    storeSyncConfig();
    renderSync();
  }
});
$("syncCopyLinkBtn").addEventListener("click", async () => {
  if (!syncConfig) return;
  const url = location.origin + location.pathname + "#sync=" + encodeSyncHash(syncConfig);
  try {
    await navigator.clipboard.writeText(url);
    toast("Sdílený odkaz zkopírován. Pošlete ho jen Soně, je to jako klíč.");
  } catch (e) {
    prompt("Zkopírujte sdílený odkaz a pošlete ho jen Soně:", url);
  }
});
$("syncRefreshBtn").addEventListener("click", async () => {
  clearTimeout(syncTimer);
  const dirty = JSON.stringify(state) !== lastKnownStateJson;
  const ok = await pullFromBin({ confirmOverwrite: dirty, allowUploadLocal: false });
  if (ok) toast("Čerstvá data načtena.");
});
$("syncDisconnectBtn").addEventListener("click", () => {
  if (!confirm("Odpojit sdílené úložiště na tomto zařízení? Data v zařízení i v úložišti zůstanou, jen se přestanou synchronizovat.")) return;
  clearTimeout(syncTimer);
  syncConfig = null;
  storeSyncConfig();
  lastSyncAt = null;
  $("syncApiKey").value = "";
  $("syncBinId").value = "";
  setSyncStatus("", "Jen v tomto zařízení");
  renderSync();
  toast("Odpojeno. Data jsou teď jen v tomto zařízení.");
});
window.addEventListener("offline", () => {
  if (syncConfig) setSyncStatus("error", "Offline, změny se uloží po připojení");
});
window.addEventListener("online", () => {
  if (syncConfig && JSON.stringify(state) !== lastKnownStateJson) scheduleSync();
  else if (syncConfig) setSyncStatus("ok", "Připojeno ke sdílenému úložišti");
});

/* Start: sdílený odkaz má přednost, hash se hned odstraní z adresy. */
const hashConfig = readSyncHash();
let cameFromShareLink = false;
if (hashConfig) {
  syncConfig = hashConfig;
  storeSyncConfig();
  cameFromShareLink = true;
}
render();
renderSync();
if (syncConfig) {
  setSyncStatus("busy", "Načítám čerstvá data…");
  pullFromBin({
    confirmOverwrite: cameFromShareLink,
    allowUploadLocal: false,
    disconnectOnCancel: cameFromShareLink,
  }).then((ok) => {
    if (ok && cameFromShareLink) toast("Připojeno ke sdíleným datům. Vítejte v organizéru.");
  });
} else {
  setSyncStatus("", "Jen v tomto zařízení");
}
