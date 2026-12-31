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

const CATEGORY_COLORS = [
  "#7d8c6f", "#b08d57", "#a26769", "#5f7a8a", "#8a7ca8",
  "#c08552", "#6a9a8b", "#b56576", "#7f8c5c", "#96705a",
  "#5e8c7b", "#a8875a", "#7a6a9a", "#9a6a7a", "#6a7a9a",
];
function categoryColor(categoryId) {
  const index = state.categories.findIndex((c) => c.id === categoryId);
  return CATEGORY_COLORS[Math.abs(index) % CATEGORY_COLORS.length];
}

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
  return { version: 1, budget: null, weddingDate: "", categories, items, guests: [], settings: { accommodationCapacity: null } };
}
function blankItem(partial) {
  return Object.assign({
    id: uid(), categoryId: "", title: "", estimate: 0, actual: 0, paid: 0,
    status: "k_reseni", due: "", note: "", contactName: "", contactPhone: "",
    contactEmail: "", contactWeb: "", done: false,
    perPerson: false, pricePerPerson: 0,
    /* Varianty/tipy k položce a ručně zadaná cena, když ještě není vybráno. */
    options: [], chosenOptionId: null, manualPrice: 0,
  }, partial || {});
}
function normalize(raw) {
  if (!raw || !Array.isArray(raw.categories) || !Array.isArray(raw.items)) return null;
  const categories = raw.categories
    .filter((c) => c && typeof c.name === "string" && c.name.trim())
    .map((c) => Object.assign({}, c, { id: String(c.id || uid()), name: c.name.trim() }));
  if (!categories.length) return null;
  const ids = new Set(categories.map((c) => c.id));
  const num = (v) => Math.max(0, Number(v) || 0);
  /* Hosté jsou nové pole. Starší data bez něj dostanou prázdný seznam. */
  const guests = (Array.isArray(raw.guests) ? raw.guests : [])
    .filter((g) => g && typeof g.name === "string" && g.name.trim())
    .map((g) => Object.assign({}, g, {
      id: String(g.id || uid()),
      name: g.name.trim(),
      confirmed: Boolean(g.confirmed),
      accommodation: Boolean(g.accommodation),
      note: String(g.note || ""),
    }));
  const confirmedGuests = guests.filter((g) => g.confirmed).length;
  const pricingGuestCount = confirmedGuests > 0 ? confirmedGuests : guests.length;
  const items = raw.items
    .filter((i) => i && typeof i.title === "string" && i.title.trim())
    .map((i) => {
      /* Starší verze měla kontakt v samostatných polích. Teď je jen jedna
         poznámka, takže kontakt do ní přesuneme a nic neztratíme.
         Původní pole v datech necháváme, aby starší verze data nerozbila. */
      let note = String(i.note || "").trim();
      const contactParts = [i.contactName, i.contactPhone, i.contactEmail, i.contactWeb]
        .map((v) => String(v || "").trim()).filter(Boolean)
        .filter((v) => !note.toLowerCase().includes(v.toLowerCase()));
      if (contactParts.length) {
        note = (note ? note + "\n" : "") + contactParts.join(" · ");
      }
      const perPerson = Boolean(i.perPerson);
      /* Varianty jsou nové pole. Starší data bez něj dostanou prázdný seznam.
         Cena varianty je celková, u položky „cena za osobu“ je za osobu. */
      const options = (Array.isArray(i.options) ? i.options : [])
        .filter((o) => o && typeof o.name === "string" && o.name.trim())
        .map((o) => Object.assign({}, o, {
          id: String(o.id || uid()),
          name: o.name.trim(),
          price: num(o.price),
          note: String(o.note || "").trim(),
        }));
      const chosen = options.find((o) => o.id === i.chosenOptionId) || null;
      /* Ruční cena platí, dokud není vybraná žádná varianta.
         U starších dat ji vezmeme z dosavadních cenových polí. */
      const manualPrice = i.manualPrice === undefined || i.manualPrice === null
        ? (perPerson ? num(i.pricePerPerson) : (num(i.actual) || num(i.estimate)))
        : num(i.manualPrice);
      const unitPrice = chosen ? chosen.price : manualPrice;
      const pricePerPerson = perPerson ? unitPrice : 0;
      /* Celkovou cenu držíme i v původních polích estimate/actual,
         aby ji starší verze aplikace viděla stejně. Nevybrané varianty
         se do rozpočtu nepočítají, počítá se vybraná, jinak ruční cena. */
      const totalPrice = perPerson ? unitPrice * pricingGuestCount : unitPrice;
      return Object.assign({}, i, blankItem({
        id: String(i.id || uid()),
        categoryId: ids.has(i.categoryId) ? i.categoryId : categories[0].id,
        title: i.title.trim(),
        estimate: totalPrice,
        actual: totalPrice,
        paid: num(i.paid),
        perPerson, pricePerPerson,
        options, chosenOptionId: chosen ? chosen.id : null, manualPrice,
        status: STATUSES[i.status] ? i.status : "k_reseni",
        due: typeof i.due === "string" ? i.due : "",
        note, contactName: String(i.contactName || ""),
        contactPhone: String(i.contactPhone || ""), contactEmail: String(i.contactEmail || ""),
        contactWeb: String(i.contactWeb || ""), done: Boolean(i.done),
      }));
    });
  const rawSettings = raw.settings && typeof raw.settings === "object" ? raw.settings : {};
  const capacity = rawSettings.accommodationCapacity;
  return Object.assign({}, raw, {
    version: 1,
    budget: raw.budget === null || raw.budget === "" || raw.budget === undefined ? null : Math.max(0, Number(raw.budget) || 0),
    weddingDate: typeof raw.weddingDate === "string" ? raw.weddingDate : "",
    categories, items, guests,
    settings: Object.assign({}, rawSettings, {
      accommodationCapacity: capacity === null || capacity === "" || capacity === undefined
        ? null : Math.max(0, Math.floor(Number(capacity) || 0)),
    }),
  });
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
   Stejně jako u projektu pivo-dluh: konfigurace je natvrdo v kódu,
   takže každý, kdo otevře odkaz, je automaticky ve stejných datech
   a nemusí nic zadávat. Pevná konfigurace má přednost před čímkoliv
   uloženým v zařízení, aby se nikdo omylem nepřipojil k jinému úložišti. */
const SYNC_STORAGE_KEY = "svatba-organizer-sync-v1";
const JSONBIN_API = "https://api.jsonbin.io/v3/b";
const FIXED_SYNC_CONFIG = {
  apiKey: "$2a$10$XY4yIk0q5CokbrKCEAVnrucirwa8Kp87eaa/DI.1uh4fgGiO2iQEu",
  binId: "6b2feff920bef432c7469bd3",
};
let syncConfig = { ...FIXED_SYNC_CONFIG };
let syncTimer = null;
let syncBusy = false;
let applyingRemote = false;
let lastKnownStateJson = JSON.stringify(state);
let lastSyncAt = null;

function storeSyncConfig() {
  if (syncConfig) localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(syncConfig));
  else localStorage.removeItem(SYNC_STORAGE_KEY);
}
function readSyncHash() {
  /* Starý sdílený odkaz mohl nést konfiguraci v hashi. Pevná konfigurace
     má přednost, hash jen uklidíme z adresního řádku. */
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  return null;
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
  const when = lastSyncAt
    ? " Naposledy uloženo v " + lastSyncAt.toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit" }) + "."
    : "";
  $("syncInfo").textContent = "Data se ukládají automaticky a Matěj i Soňa vidí totéž. "
    + "Nic se nikam nezadává, stačí otevřít odkaz. Když budete upravovat oba najednou, platí poslední uložená verze, "
    + "proto si před větší úpravou klikněte nahoře na Načíst čerstvá data." + when;
}
function scheduleSync() {
  if (!syncConfig || applyingRemote) return;
  setSyncStatus("busy", "Ukládám…");
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { pushToBin(); }, 1200);
}
function mergeForSave(base, local, remote) {
  /* Ukládáme do čerstvě načtených dat: co mezitím změnil druhý
     (třeba Soňa v Muse prostoru), zůstane; naše změny se na to
     navrství a neznámá pole se nikdy nezahodí. */
  if (!remote) return local;
  const result = JSON.parse(JSON.stringify(remote));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ["budget", "weddingDate"].forEach((key) => {
    if (!same(local[key], base ? base[key] : undefined)) result[key] = local[key];
  });
  const baseSettings = (base && base.settings) || {};
  const localSettings = local.settings || {};
  result.settings = Object.assign({}, result.settings || {});
  Object.keys(localSettings).forEach((key) => {
    if (!same(localSettings[key], baseSettings[key])) result.settings[key] = localSettings[key];
  });
  ["categories", "guests", "items"].forEach((key) => {
    const baseById = new Map(((base && base[key]) || []).map((e) => [e.id, e]));
    const localById = new Map((local[key] || []).map((e) => [e.id, e]));
    const merged = [];
    (result[key] || []).forEach((remoteEntity) => {
      const localEntity = localById.get(remoteEntity.id);
      if (!localEntity) {
        if (!baseById.has(remoteEntity.id)) merged.push(remoteEntity);
        return;
      }
      if (same(localEntity, baseById.get(remoteEntity.id))) merged.push(remoteEntity);
      else merged.push(Object.assign({}, remoteEntity, localEntity));
    });
    (local[key] || []).forEach((localEntity) => {
      if (!merged.some((e) => e.id === localEntity.id)
        && !(result[key] || []).some((e) => e.id === localEntity.id)) {
        merged.push(localEntity);
      }
    });
    result[key] = merged;
  });
  Object.keys(local).forEach((key) => {
    if (!(key in result)) result[key] = local[key];
  });
  return result;
}
async function pushToBin() {
  if (!syncConfig || syncBusy) return;
  syncBusy = true;
  setSyncStatus("busy", "Ukládám…");
  try {
    let base = null;
    try { base = JSON.parse(lastKnownStateJson); } catch (e) { /* bez základu */ }
    const payload = await jsonbinRequest(syncConfig, "/" + encodeURIComponent(syncConfig.binId) + "/latest", {
      method: "GET",
      headers: { "X-Bin-Meta": "false" },
    });
    const remote = parseSyncPayload(payload);
    state = normalize(mergeForSave(base, state, remote)) || state;
    await jsonbinRequest(syncConfig, "/" + encodeURIComponent(syncConfig.binId), {
      method: "PUT",
      body: JSON.stringify(syncPayload()),
    });
    applyingRemote = true;
    render();
    applyingRemote = false;
    lastKnownStateJson = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, lastKnownStateJson);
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
    lastKnownStateJson = JSON.stringify(state);
    lastSyncAt = new Date();
    setSyncStatus("ok", "Data jsou aktuální");
    renderSync();
    return true;
  }
  if (opts.confirmOverwrite && !isDefaultState(state)
    && !confirm("Ve sdíleném úložišti jsou jiná data než v tomto zařízení. Přepsat data v tomto zařízení těmi sdílenými?")) {
    if (opts.disconnectOnCancel) {
      setSyncStatus("ok", "Ponechána data v tomto zařízení");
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
  lastKnownStateJson = JSON.stringify(state);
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
function guestCounts() {
  const guests = Array.isArray(state.guests) ? state.guests : [];
  const confirmed = guests.filter((g) => g.confirmed).length;
  const accommodation = guests.filter((g) => g.accommodation).length;
  return { total: guests.length, confirmed, accommodation, pricing: confirmed > 0 ? confirmed : guests.length };
}
function guestWord(count) {
  if (count === 1) return "host";
  if (count >= 2 && count <= 4) return "hosté";
  return "hostů";
}
function pricingBasisText() {
  const counts = guestCounts();
  if (!counts.total) return "Ceny za osobu se zatím počítají z 0 hostů. Přidejte hosty do seznamu a ceny se samy přepočítají.";
  if (counts.confirmed === 1) {
    return "Ceny za osobu se počítají z 1 hosta, který potvrdil účast (ze " + counts.total + " pozvaných).";
  }
  if (counts.confirmed > 1) {
    return "Ceny za osobu se počítají ze " + counts.confirmed + " hostů, kteří potvrdili účast (ze " + counts.total + " pozvaných).";
  }
  if (counts.total === 1) {
    return "Ceny za osobu se zatím počítají z 1 hosta, protože zatím nepotvrdil účast. Až potvrdí, bude se počítat z potvrzených.";
  }
  return "Ceny za osobu se zatím počítají ze všech " + counts.total + " hostů"
    + ", protože zatím nikdo nepotvrdil účast. Až někdo potvrdí, bude se počítat jen z potvrzených.";
}
function chosenOption(item) {
  return (item.options || []).find((o) => o.id === item.chosenOptionId) || null;
}
function optionTotal(item, option) {
  const price = Math.max(0, Number(option.price) || 0);
  return item.perPerson ? price * guestCounts().pricing : price;
}
function plannedOf(item) {
  /* Do rozpočtu se počítá jen vybraná varianta. Dokud žádná vybraná
     není, počítá se ručně zadaná cena (klidně i nula). */
  const chosen = chosenOption(item);
  if (chosen) return optionTotal(item, chosen);
  const manual = Math.max(0, Number(item.manualPrice) || 0);
  if (item.perPerson) return manual * guestCounts().pricing;
  return manual || (item.actual > 0 ? item.actual : item.estimate) || 0;
}
function recalcPerPersonTotals() {
  /* Celková cena musí být i v původních polích estimate/actual
     (a u ceny za osobu i v pricePerPerson), aby sdílená data
     správně četla i starší verze aplikace. */
  state.items.forEach((item) => {
    const total = plannedOf(item);
    item.estimate = total;
    item.actual = total;
    if (item.perPerson) {
      const chosen = chosenOption(item);
      item.pricePerPerson = chosen ? Math.max(0, Number(chosen.price) || 0)
        : Math.max(0, Number(item.manualPrice) || 0);
    }
  });
}
function optionWord(count) {
  if (count === 1) return "varianta";
  if (count >= 2 && count <= 4) return "varianty";
  return "variant";
}
function optionsRangeText(item) {
  const prices = (item.options || []).map((o) => Math.max(0, Number(o.price) || 0)).filter((p) => p > 0);
  if (!prices.length) return "";
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (item.perPerson) {
    const counts = guestCounts();
    const unit = min === max ? money.format(min) : money.format(min) + "–" + money.format(max);
    const totals = min === max
      ? money.format(min * counts.pricing)
      : money.format(min * counts.pricing) + "–" + money.format(max * counts.pricing);
    return unit + " za osobu (celkem " + totals + ")";
  }
  return min === max ? money.format(min) : money.format(min) + "–" + money.format(max);
}
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}
function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 3200);
}

let activeCategoryId = null;

function categoryTotals() {
  return state.categories.map((category) => {
    const items = state.items.filter((i) => i.categoryId === category.id);
    return {
      category,
      planned: items.reduce((sum, i) => sum + plannedOf(i), 0),
      paid: items.reduce((sum, i) => sum + i.paid, 0),
      done: items.filter((i) => i.done || i.status === "hotovo").length,
      total: items.length,
    };
  });
}

function renderChart(totals, planned) {
  const withMoney = totals.filter((t) => t.planned > 0)
    .sort((a, b) => b.planned - a.planned);
  const donut = $("donut");
  const legend = $("legend");
  $("chartEmpty").hidden = withMoney.length > 0;
  $("donutCenterValue").textContent = money.format(planned);
  $("donutCenterLabel").textContent = "Rozděleno";
  $("donutCenterSub").textContent = state.budget
    ? "z rozpočtu " + money.format(state.budget)
    : "rozpočet zatím není nastavený";

  const radius = 78;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const segments = withMoney.map((t) => {
    const share = planned > 0 ? t.planned / planned : 0;
    const length = Math.max(0, share * circumference - (withMoney.length > 1 ? 3 : 0));
    const seg = `<circle class="donut-seg${activeCategoryId && activeCategoryId !== t.category.id ? " dim" : ""}${activeCategoryId === t.category.id ? " active" : ""}" data-chart-category="${esc(t.category.id)}" cx="100" cy="100" r="${radius}" stroke="${categoryColor(t.category.id)}" stroke-dasharray="${length.toFixed(2)} ${(circumference - length).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"><title>${esc(t.category.name)}: ${esc(money.format(t.planned))}</title></circle>`;
    offset += share * circumference;
    return seg;
  }).join("");
  donut.innerHTML = `<circle class="donut-track" cx="100" cy="100" r="${radius}"></circle>` + segments;
  $("donutWrap").setAttribute("aria-label", withMoney.length
    ? "Graf výdajů: " + withMoney.map((t) => t.category.name + " " + money.format(t.planned)).join(", ")
    : "Graf výdajů je zatím prázdný, u položek nejsou vyplněné ceny.");

  const maxPlanned = withMoney.length ? withMoney[0].planned : 0;
  legend.innerHTML = withMoney.map((t) => {
    const pct = planned > 0 ? Math.round((t.planned / planned) * 100) : 0;
    const barPct = maxPlanned > 0 ? Math.max(3, Math.round((t.planned / maxPlanned) * 100)) : 0;
    const paidPct = t.planned > 0 ? Math.min(100, Math.round((t.paid / t.planned) * 100)) : 0;
    const sub = t.paid > 0
      ? "zaplaceno " + money.format(t.paid) + " · zbývá doplatit " + money.format(Math.max(0, t.planned - t.paid))
      : "zatím nic zaplaceno";
    return `<button type="button" class="legend-item${activeCategoryId && activeCategoryId !== t.category.id ? " dim" : ""}${activeCategoryId === t.category.id ? " active" : ""}" data-chart-category="${esc(t.category.id)}" aria-pressed="${activeCategoryId === t.category.id ? "true" : "false"}" aria-label="Ukázat kategorii ${esc(t.category.name)} v checklistu: ${esc(money.format(t.planned))}, ${pct} %, hotovo ${t.done} z ${t.total}">
      <span class="legend-top">
        <span class="legend-dot" style="background:${categoryColor(t.category.id)}"></span>
        <span class="legend-name">${esc(t.category.name)}</span>
        <span class="legend-amount">${money.format(t.planned)}</span>
        <span class="legend-pct">${pct} %</span>
      </span>
      <span class="legend-bar"><span class="legend-bar-fill" style="display:block;width:${barPct}%;background:${categoryColor(t.category.id)}"><span class="legend-bar-paid" style="width:${paidPct}%"></span></span></span>
      <span class="legend-sub">${sub} · hotovo ${t.done} z ${t.total}</span>
    </button>`;
  }).join("");

  const active = withMoney.find((t) => t.category.id === activeCategoryId);
  $("chartDetail").innerHTML = active
    ? `<strong>${esc(active.category.name)}:</strong> ${money.format(active.planned)}`
      + (planned > 0 ? " (" + Math.round((active.planned / planned) * 100) + " % rozdělených peněz)" : "")
      + ". Klepnutím se přesunete do checklistu."
    : (withMoney.length
      ? "Klepněte na kategorii v grafu a ukáže se v checklistu. Tmavší část sloupce je už zaplacená."
      : "Až vyplníte první ceny, graf ukáže, kam peníze jdou.");
}

function setActiveCategory(categoryId, scroll) {
  activeCategoryId = categoryId;
  render();
  if (scroll && categoryId) {
    const el = document.querySelector(`[data-category="${CSS.escape(categoryId)}"]`);
    if (el) {
      el.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      el.classList.remove("flash");
      void el.offsetWidth;
      el.classList.add("flash");
      el.focus({ preventScroll: true });
    }
  }
}

let guestAccommodationOnly = false;
function renderGuests() {
  const counts = guestCounts();
  $("guestTotal").textContent = String(counts.total);
  $("guestTotalLabel").textContent = counts.total === 1 ? "host celkem" : "hostů celkem";
  $("guestConfirmed").textContent = String(counts.confirmed);
  $("guestAccommodation").textContent = String(counts.accommodation);
  $("guestPricingNote").textContent = pricingBasisText();
  const capacity = state.settings ? state.settings.accommodationCapacity : null;
  const capacityInput = $("accommodationCapacity");
  if (document.activeElement !== capacityInput) {
    capacityInput.value = capacity === null || capacity === undefined ? "" : capacity;
  }
  const capacityNote = $("accommodationCapacityNote");
  if (capacity === null || capacity === undefined) {
    capacityNote.textContent = "Kapacitu zatím nemáte vyplněnou. Až ji budete znát, napište ji sem a uvidíte, kolik míst ještě zbývá.";
    capacityNote.className = "capacity-note";
  } else {
    const remaining = capacity - counts.accommodation;
    capacityNote.textContent = remaining >= 0
      ? "Z kapacity " + capacity + " lůžek máte obsazeno " + counts.accommodation
        + ", zbývá nabídnout ještě " + remaining + "."
      : "Pozor: ubytování má zaškrtnuto " + counts.accommodation + " hostů, ale kapacita je jen "
        + capacity + " lůžek. Přečerpáno o " + (-remaining) + ".";
    capacityNote.className = "capacity-note" + (remaining < 0 ? " over" : " ok");
  }

  let guests = [...(state.guests || [])].sort((a, b) =>
    Number(b.confirmed) - Number(a.confirmed) || a.name.localeCompare(b.name, "cs"));
  if (guestAccommodationOnly) guests = guests.filter((g) => g.accommodation);
  if (!guests.length) {
    $("guestList").innerHTML = guestAccommodationOnly
      ? `<p class="guest-empty"><strong>Zatím nikdo nemá zaškrtnuté ubytování.</strong>
        <span>Odškrtněte filtr, nebo u hosta zaškrtněte „Ubytování na místě“.</span></p>`
      : `<p class="guest-empty"><strong>Zatím tu nikdo není.</strong>
        <span>Napište první jméno nahoře a přidejte ho tlačítkem. Seznam se uloží automaticky a Soňa ho uvidí taky.</span></p>`;
    return;
  }
  $("guestList").innerHTML = guests.map((guest) => `
    <div class="guest-row${guest.confirmed ? " confirmed" : ""}">
      <div class="guest-main">
        <span class="guest-name">${esc(guest.name)}</span>
        ${guest.note ? `<span class="guest-note">${esc(guest.note)}</span>` : ""}
      </div>
      <label class="guest-accommodation">
        <input type="checkbox" data-guest-accommodation="${esc(guest.id)}" ${guest.accommodation ? "checked" : ""}
          aria-label="Ubytování na místě pro hosta ${esc(guest.name)}">
        <span>Ubytování na místě</span>
      </label>
      <button type="button" class="guest-status${guest.confirmed ? " is-confirmed" : ""}"
        data-guest-action="toggle" data-id="${esc(guest.id)}"
        aria-pressed="${guest.confirmed ? "true" : "false"}"
        aria-label="${guest.confirmed ? "Zrušit potvrzení účasti hosta" : "Označit, že host potvrdil účast"}: ${esc(guest.name)}">
        ${guest.confirmed ? "✓ Potvrdil účast" : "Pozvaný"}
      </button>
      <button type="button" class="icon-btn danger guest-delete" data-guest-action="delete" data-id="${esc(guest.id)}"
        aria-label="Smazat hosta ${esc(guest.name)}">Smazat</button>
    </div>`).join("");
}

function focusDescriptor(el) {
  if (!el || el === document.body) return null;
  const parts = [];
  if (el.id) parts.push("#" + CSS.escape(el.id));
  else {
    if (el.dataset && el.dataset.action) parts.push('[data-action="' + CSS.escape(el.dataset.action) + '"]');
    if (el.dataset && el.dataset.guestAction) parts.push('[data-guest-action="' + CSS.escape(el.dataset.guestAction) + '"]');
    if (el.dataset && el.dataset.guestAccommodation) parts.push('[data-guest-accommodation="' + CSS.escape(el.dataset.guestAccommodation) + '"]');
    if (el.name) {
      const quick = el.closest("form[data-quick-add]");
      if (quick) parts.push('form[data-quick-add="' + CSS.escape(quick.dataset.quickAdd) + '"] [name="' + CSS.escape(el.name) + '"]');
    }
    if (el.dataset && el.dataset.chartCategory && el.tagName === "BUTTON") parts.push('button[data-chart-category="' + CSS.escape(el.dataset.chartCategory) + '"]');
    if (el.dataset && el.dataset.id) parts.push('[data-id="' + CSS.escape(el.dataset.id) + '"]');
    if (el.dataset && el.dataset.option) parts.push('[data-option="' + CSS.escape(el.dataset.option) + '"]');
    if (el.name) {
      const form = el.closest("form[data-option-form]");
      if (form) parts.push('form[data-option-form="' + CSS.escape(form.dataset.optionForm) + '"] [name="' + CSS.escape(el.name) + '"]');
    }
  }
  return parts.length ? parts.join("") : null;
}
function renderHome(planned, doneCount) {
  const total = state.items.length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;
  $("homePct").textContent = pct + " %";
  $("homeRing").style.setProperty("--pct", pct);
  $("homeRing").setAttribute("aria-label", "Hotovo " + doneCount + " z " + total + " položek, " + pct + " procent");
  $("homeChecklist").textContent = doneCount + " z " + total;
  $("homeRemaining").textContent = state.budget === null ? "—" : money.format(state.budget - planned);
  $("homeBudgetSub").textContent = state.budget === null ? "rozpočet zatím není nastavený" : "z rozpočtu " + money.format(state.budget);
  const counts = guestCounts();
  $("homeGuests").textContent = String(counts.confirmed);
  $("homeGuestsSub").textContent = "z " + counts.total + " pozvaných · ubytování " + counts.accommodation;
  const today = new Date(); today.setHours(0,0,0,0);
  const week = new Date(today); week.setDate(week.getDate() + 7);
  const due = state.items.filter((i) => !(i.done || i.status === "hotovo") && i.due)
    .map((i) => ({ i, d: new Date(i.due + "T00:00:00") }))
    .filter((x) => x.d <= week).sort((x,y) => x.d - y.d).slice(0,5);
  $("weekList").innerHTML = due.map((x) => {
    const cat = state.categories.find((c) => c.id === x.i.categoryId);
    const when = x.d < today ? "po termínu" : x.d.getTime() === today.getTime() ? "dnes" :
      x.d.toLocaleDateString("cs-CZ", { weekday: "short", day: "numeric", month: "numeric" });
    return `<li><a href="#checklist"><span>${esc(x.i.title)}</span><small>${esc(cat ? cat.name : "")} · ${when}</small></a></li>`;
  }).join("");
  $("weekEmpty").hidden = due.length > 0;
}

function render() {
  const focusSel = focusDescriptor(document.activeElement);
  recalcPerPersonTotals();
  save();
  renderGuests();
  const totals = categoryTotals();
  const planned = state.items.reduce((sum, i) => sum + plannedOf(i), 0);
  const paid = state.items.reduce((sum, i) => sum + i.paid, 0);
  const doneCount = state.items.filter((i) => i.done || i.status === "hotovo").length;

  $("sumBudget").textContent = state.budget === null ? "—" : money.format(state.budget);
  $("sumPlanned").textContent = money.format(planned);
  $("sumPaid").textContent = money.format(paid);
  $("sumToPay").textContent = money.format(Math.max(0, planned - paid));
  $("sumChecklist").textContent = doneCount + " z " + state.items.length;
  const remainingEl = $("sumRemaining");
  const fill = $("progressFill");
  if (state.budget === null) {
    remainingEl.textContent = "—";
    remainingEl.classList.remove("negative");
    fill.style.width = "0%";
    fill.classList.remove("over");
    $("progressBar").setAttribute("aria-valuenow", "0");
    $("progressBar").setAttribute("aria-valuetext", "Rozpočet zatím není nastavený");
    $("progressText").textContent = "Rozpočet zatím není nastavený. Nastavte ho tlačítkem vpravo nahoře a hned uvidíte, kolik zbývá.";
    $("summarySentence").textContent = planned > 0
      ? "Zatím máte rozděleno " + money.format(planned) + ". Nastavte celkový rozpočet a uvidíte, kolik ještě zbývá."
      : "Zatím nejsou vyplněné žádné ceny. Nastavte rozpočet a u položek doplňte, kolik budou stát.";
  } else {
    const remaining = state.budget - planned;
    remainingEl.textContent = money.format(remaining);
    remainingEl.classList.toggle("negative", remaining < 0);
    const pct = state.budget > 0 ? Math.min(100, Math.round((planned / state.budget) * 100)) : 100;
    fill.style.width = pct + "%";
    fill.classList.toggle("over", remaining < 0);
    $("progressBar").setAttribute("aria-valuenow", String(pct));
    $("progressBar").setAttribute("aria-valuetext", pct + " % rozpočtu je rozděleno");
    $("progressText").textContent = remaining < 0
      ? "Pozor, rozpočet je přečerpaný o " + money.format(-remaining) + ". Někde bude potřeba ubrat."
      : "Rozděleno je " + pct + " % rozpočtu, volných zbývá " + money.format(remaining) + ".";
    $("summarySentence").textContent = remaining < 0
      ? "Rozpočet " + money.format(state.budget) + " je přečerpaný o " + money.format(-remaining) + "."
      : "Z rozpočtu " + money.format(state.budget) + " je rozděleno " + money.format(planned)
        + " a volných zbývá " + money.format(remaining) + ". Zaplaceno už máte " + money.format(paid) + ".";
  }
  renderChart(totals, planned);
  renderHome(planned, doneCount);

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
    const haystack = [item.title, item.note, item.contactName, item.contactPhone, item.contactEmail, categoryName,
      ...(item.options || []).flatMap((o) => [o.name, o.note])]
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
    return `<section class="category" data-category="${esc(category.id)}" tabindex="-1">
      <div class="category-head">
        <div class="category-title">
          <span class="category-dot" style="background:${categoryColor(category.id)}"></span>
          <div>
            <h3>${esc(category.name)}</h3>
            <div class="category-meta">hotovo ${catDone} z ${all.length}${catPlanned > 0 ? ` · celkem <strong>${money.format(catPlanned)}</strong>` : " · zatím bez cen"}${catPaid > 0 ? ` · zaplaceno ${money.format(catPaid)}` : ""}</div>
          </div>
        </div>
        <div class="category-actions">
          <button type="button" class="btn btn-small" data-action="add-item" data-id="${esc(category.id)}" aria-label="Přidat položku do kategorie ${esc(category.name)} s dalšími možnostmi">+ Položka…</button>
          <details class="cat-more">
            <summary aria-label="Další možnosti kategorie ${esc(category.name)}">⋯</summary>
            <div class="cat-more-menu">
              <button type="button" class="btn btn-small" data-action="rename-category" data-id="${esc(category.id)}">Přejmenovat</button>
              <button type="button" class="btn btn-small btn-danger-ghost" data-action="delete-category" data-id="${esc(category.id)}">Smazat kategorii</button>
            </div>
          </details>
        </div>
      </div>
      ${visible.length ? `<ul class="items">${itemsHtml}</ul>` : `<p class="category-empty">Zatím tu nic není. První položku napište rovnou sem dolů.</p>`}
      <form class="quick-add" data-quick-add="${esc(category.id)}">
        <label class="quick-add-name"><span class="sr-only">Nová položka v kategorii ${esc(category.name)}</span>
          <input name="quickTitle" required placeholder="Nová položka, např. Domluvit ochutnávku" autocomplete="off">
        </label>
        <label class="quick-add-price"><span class="sr-only">Cena v Kč (nepovinné)</span>
          <input name="quickPrice" type="number" min="0" step="1" inputmode="numeric" placeholder="Cena Kč">
        </label>
        <button type="submit" class="btn btn-small btn-primary">+ Přidat</button>
      </form>
    </section>`;
  }).join("");
  $("categories").innerHTML = html;
  $("emptyState").hidden = visibleTotal > 0;
  if (focusSel && (!document.activeElement || document.activeElement === document.body
      || !document.contains(document.activeElement))) {
    const again = document.querySelector(focusSel)
      || document.querySelector(focusSel.replace(/\[data-id="[^"]*"\]/, "").replace(/\[data-option="[^"]*"\]/, ""));
    if (again) again.focus({ preventScroll: true });
  }
}

const expandedItems = new Set();
let editingOption = null; /* { itemId, optionId } */

function noteHtml(note) {
  /* Odkaz v poznámce varianty uděláme klikací, zbytek je prostý text. */
  return esc(note).replace(/(https?:\/\/[^\s<]+)/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
}

function optionsPanelHtml(item) {
  const options = item.options || [];
  const chosen = chosenOption(item);
  const editing = editingOption && editingOption.itemId === item.id
    ? options.find((o) => o.id === editingOption.optionId) : null;
  const priceLabel = item.perPerson ? "Cena za osobu (Kč)" : "Cena celkem (Kč)";
  const rows = options.map((option) => {
    const isChosen = chosen && chosen.id === option.id;
    const total = optionTotal(item, option);
    const priceText = option.price > 0
      ? (item.perPerson
        ? money.format(option.price) + " za osobu · celkem " + money.format(total)
        : money.format(option.price))
      : "cena zatím neuvedena";
    return `<li class="option-row${isChosen ? " chosen" : ""}">
      <div class="option-main">
        <span class="option-name">${isChosen ? "✓ " : ""}${esc(option.name)}</span>
        <span class="option-price">${esc(priceText)}</span>
        ${option.note ? `<span class="option-note">${noteHtml(option.note)}</span>` : ""}
      </div>
      <div class="option-actions">
        ${isChosen
          ? `<span class="chosen-badge">Tuhle bereme</span>
             <button type="button" class="icon-btn" data-action="unchoose-option" data-id="${esc(item.id)}" aria-label="Zrušit výběr varianty ${esc(option.name)}">Zrušit výběr</button>`
          : `<button type="button" class="btn btn-small btn-primary" data-action="choose-option" data-id="${esc(item.id)}" data-option="${esc(option.id)}" aria-label="Vybrat variantu ${esc(option.name)}">Tuhle bereme</button>`}
        <button type="button" class="icon-btn" data-action="edit-option" data-id="${esc(item.id)}" data-option="${esc(option.id)}" aria-label="Upravit variantu ${esc(option.name)}">Upravit</button>
        <button type="button" class="icon-btn danger" data-action="delete-option" data-id="${esc(item.id)}" data-option="${esc(option.id)}" aria-label="Smazat variantu ${esc(option.name)}">Smazat</button>
      </div>
    </li>`;
  }).join("");
  const facts = [];
  if (item.due) facts.push("Termín: " + new Date(item.due + "T00:00:00").toLocaleDateString("cs-CZ"));
  if (item.paid > 0) facts.push("Zaplaceno: " + money.format(item.paid));
  return `<div class="options-panel" id="options-${esc(item.id)}">
    ${facts.length ? `<p class="item-facts">${facts.map(esc).join('<span class="sep">·</span>')}</p>` : ""}
    ${item.note ? `<div class="item-note">${esc(item.note)}</div>` : ""}
    <p class="options-intro">${options.length
      ? (chosen
        ? "Vybraná varianta se počítá do rozpočtu. Ostatní tu zůstávají pro srovnání."
        : "Zatím není vybráno, takže se varianty do rozpočtu nepočítají. Až se rozhodnete, označte jednu „Tuhle bereme“.")
      : "Sem si napište tipy, které se vám líbí, třeba 2–5 míst nebo cateringů s cenami. Až se rozhodnete, jednu označíte „Tuhle bereme“ a její cena se započítá do rozpočtu."}</p>
    ${options.length ? `<ul class="options-list">${rows}</ul>` : ""}
    <form class="option-form" data-option-form="${esc(item.id)}">
      <label class="option-field-name"><span class="sr-only">Název varianty</span>
        <input name="optionName" required placeholder="Název, např. Zámek Lnáře" value="${editing ? esc(editing.name) : ""}" autocomplete="off">
      </label>
      <label class="option-field-price"><span class="sr-only">${priceLabel}</span>
        <input name="optionPrice" type="number" min="0" step="1" inputmode="numeric" placeholder="${item.perPerson ? "Cena za osobu" : "Cena celkem"}" value="${editing && editing.price ? editing.price : ""}">
      </label>
      <label class="option-field-note"><span class="sr-only">Poznámka nebo odkaz</span>
        <input name="optionNote" placeholder="Poznámka nebo odkaz (nepovinné)" value="${editing ? esc(editing.note) : ""}" autocomplete="off">
      </label>
      <button type="submit" class="btn btn-small btn-primary">${editing ? "Uložit variantu" : "+ Přidat variantu"}</button>
      ${editing ? `<button type="button" class="btn btn-small" data-action="cancel-edit-option" data-id="${esc(item.id)}">Zrušit úpravu</button>` : ""}
    </form>
  </div>`;
}

function itemHtml(item) {
  const isDone = item.done || item.status === "hotovo";
  const price = plannedOf(item);
  const options = item.options || [];
  const chosen = chosenOption(item);
  const expanded = expandedItems.has(item.id);
  const details = [];
  if (chosen) {
    details.push("✓ Bereme: " + chosen.name);
    if (item.perPerson) {
      const counts = guestCounts();
      details.push(money.format(chosen.price) + " × " + counts.pricing + " " + guestWord(counts.pricing)
        + (counts.confirmed > 0 ? " (potvrzených)" : ""));
    }
  } else if (options.length) {
    const range = optionsRangeText(item);
    details.push(options.length + " " + optionWord(options.length)
      + (range ? " · " + range : "") + " · zatím nevybráno");
    if (price > 0) details.push("do rozpočtu zatím počítáme " + money.format(price));
  } else if (item.perPerson && price > 0) {
    const counts = guestCounts();
    details.push(money.format(item.manualPrice) + " × " + counts.pricing + " " + guestWord(counts.pricing)
      + (counts.confirmed > 0 ? " (potvrzených)" : ""));
  }
  return `<li class="item${isDone ? " done" : ""}">
    <div class="item-row">
      <label class="item-check">
        <span class="sr-only">Označit „${esc(item.title)}“ jako hotovo</span>
        <input type="checkbox" data-action="toggle-done" data-id="${esc(item.id)}" ${isDone ? "checked" : ""}>
      </label>
      <div class="item-main">
        <div class="item-title"><span class="item-title-text">${esc(item.title)}</span><span class="pill pill-${esc(item.status)}">${esc(STATUSES[item.status])}</span></div>
        ${details.length ? `<div class="item-details">${details.map(esc).join('<span class="sep">·</span>')}</div>` : ""}
      </div>
      ${price > 0 ? `<div class="item-price">${money.format(price)}${item.paid > 0 && price > item.paid ? `<small>zbývá ${money.format(price - item.paid)}</small>` : ""}</div>` : ""}
      <div class="item-actions">
        <button type="button" class="icon-btn options-toggle" data-action="toggle-options" data-id="${esc(item.id)}" aria-expanded="${expanded ? "true" : "false"}" aria-controls="options-${esc(item.id)}" aria-label="${expanded ? "Skrýt" : "Zobrazit"} detail a varianty položky ${esc(item.title)}">${options.length ? "Detail a varianty (" + options.length + ")" : "Detail a varianty"} ${expanded ? "▴" : "▾"}</button>
        <button type="button" class="icon-btn" data-action="edit-item" data-id="${esc(item.id)}" aria-label="Upravit položku ${esc(item.title)}">Upravit</button>
      </div>
    </div>
    ${expanded ? optionsPanelHtml(item) : ""}
  </li>`;
}

function openDialog(id) {
  const dialog = $(id);
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  const first = dialog.querySelector("input:not([type=hidden]):not([disabled]),select,textarea");
  if (first) first.focus();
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
let dialogItem = null;
function updateItemPriceHint() {
  const perPerson = $("itemPerPerson").checked;
  const price = Math.max(0, Number($("itemPrice").value) || 0);
  const chosen = dialogItem ? chosenOption(dialogItem) : null;
  const hasOptions = dialogItem && (dialogItem.options || []).length > 0;
  $("itemPrice").disabled = Boolean(chosen);
  $("itemPriceLabel").textContent = chosen
    ? "Cena z vybrané varianty"
    : hasOptions
      ? (perPerson ? "Orientační cena za osobu do rozpočtu (Kč)" : "Orientační cena do rozpočtu (Kč)")
      : (perPerson ? "Cena za osobu (Kč)" : "Cena celkem (Kč)");
  $("itemPrice").placeholder = perPerson ? "Např. 1200 za hosta" : "Kolik to bude stát";
  if (chosen) {
    $("itemPriceHint").textContent = "Počítá se vybraná varianta „" + chosen.name + "“. "
      + "Cenu změníte úpravou varianty v checklistu, nebo zrušením výběru.";
    return;
  }
  if (hasOptions && !perPerson) {
    $("itemPriceHint").textContent = "Varianty se do rozpočtu nepočítají, dokud jednu nevyberete. "
      + "Sem můžete napsat orientační částku, se kterou má rozpočet zatím počítat.";
    return;
  }
  if (!perPerson) {
    $("itemPriceHint").textContent = "";
    return;
  }
  const counts = guestCounts();
  $("itemPriceHint").textContent = price > 0
    ? money.format(price) + " × " + counts.pricing + " " + guestWord(counts.pricing)
      + " = " + money.format(price * counts.pricing) + " celkem. " + pricingBasisText()
      + (hasOptions ? " Ceny variant jsou taky za osobu." : "")
    : pricingBasisText();
}
function openItem(item, categoryId) {
  const data = item || blankItem({ categoryId: categoryId || (state.categories[0] && state.categories[0].id) });
  dialogItem = item || null;
  $("itemDialogTitle").textContent = item ? "Upravit položku" : "Nová položka";
  $("itemId").value = item ? item.id : "";
  $("itemDeleteBtn").hidden = !item;
  $("itemTitle").value = data.title;
  fillCategorySelect(data.categoryId);
  $("itemStatus").value = data.status;
  $("itemPerPerson").checked = Boolean(data.perPerson);
  const chosen = chosenOption(data);
  $("itemPrice").value = chosen ? (chosen.price || "") : (data.manualPrice || "");
  updateItemPriceHint();
  $("itemPaid").value = data.paid || "";
  $("itemDue").value = data.due || "";
  $("itemNote").value = data.note;
  $("itemDone").checked = Boolean(data.done);
  $("itemAdvanced").open = Boolean(item && (data.paid > 0 || data.due || data.note
    || data.perPerson || data.done || data.status !== "k_reseni"));
  openDialog("itemDialog");
  $("itemTitle").focus();
}
$("itemForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const id = $("itemId").value;
  const num = (field) => Math.max(0, Number($(field).value) || 0);
  const existing = id ? state.items.find((i) => i.id === id) : null;
  const chosen = existing ? chosenOption(existing) : null;
  const enteredPrice = chosen ? Math.max(0, Number(existing.manualPrice) || 0) : num("itemPrice");
  const perPerson = $("itemPerPerson").checked;
  const unitPrice = chosen ? Math.max(0, Number(chosen.price) || 0) : enteredPrice;
  const price = perPerson ? unitPrice * guestCounts().pricing : unitPrice;
  const data = {
    title: $("itemTitle").value.trim(),
    categoryId: $("itemCategory").value,
    status: $("itemStatus").value,
    /* Jedna cena v UI, v datech ji držíme v obou starých polích,
       aby starší verze aplikace počítala stejně. Varianty a výběr
       zůstávají na položce beze změny. */
    estimate: price, actual: price, paid: num("itemPaid"),
    perPerson, pricePerPerson: perPerson ? unitPrice : 0,
    manualPrice: enteredPrice,
    due: $("itemDue").value, note: $("itemNote").value.trim(),
    /* Kontakt je teď součástí poznámky, stará pole vyčistíme,
       aby se při dalším načtení do poznámky nevracel. */
    contactName: "", contactPhone: "", contactEmail: "", contactWeb: "",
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

$("itemPerPerson").addEventListener("change", updateItemPriceHint);
$("itemPrice").addEventListener("input", updateItemPriceHint);

$("guestForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const names = $("guestName").value.split(/[,;\n]/).map((name) => name.trim()).filter(Boolean);
  if (!names.length) {
    $("guestName").focus();
    return;
  }
  const existing = new Set((state.guests || []).map((g) => g.name.toLowerCase()));
  let added = 0;
  names.forEach((name) => {
    if (existing.has(name.toLowerCase())) return;
    state.guests.push({ id: uid(), name, confirmed: false, accommodation: false, note: "" });
    existing.add(name.toLowerCase());
    added += 1;
  });
  $("guestName").value = "";
  render();
  toast(added === 1 ? "Host přidán." : added > 1 ? "Přidáno hostů: " + added + "." : "Tenhle host už v seznamu je.");
  $("guestName").focus();
});
$("guestList").addEventListener("click", (event) => {
  const btn = event.target.closest("[data-guest-action]");
  if (!btn) return;
  const guest = (state.guests || []).find((g) => g.id === btn.dataset.id);
  if (!guest) return;
  if (btn.dataset.guestAction === "toggle") {
    guest.confirmed = !guest.confirmed;
    render();
    toast(guest.confirmed
      ? guest.name + " má potvrzenou účast. Ceny za osobu jsou přepočítané."
      : guest.name + " je zase jen pozvaný. Ceny za osobu jsou přepočítané.");
  }
  if (btn.dataset.guestAction === "delete") {
    state.guests = state.guests.filter((g) => g.id !== guest.id);
    render();
    toast("Host " + guest.name + " smazán. Ceny za osobu jsou přepočítané.");
  }
});

$("guestList").addEventListener("change", (event) => {
  const box = event.target.closest("[data-guest-accommodation]");
  if (!box) return;
  const guest = (state.guests || []).find((g) => g.id === box.dataset.guestAccommodation);
  if (!guest) return;
  guest.accommodation = box.checked;
  render();
  const counts = guestCounts();
  const capacity = state.settings ? state.settings.accommodationCapacity : null;
  toast(box.checked
    ? guest.name + " má ubytování na místě. Celkem " + counts.accommodation
      + (capacity === null || capacity === undefined ? "." : " z kapacity " + capacity + ".")
    : guest.name + " ubytování na místě nemá. Celkem " + counts.accommodation + ".");
});
$("guestAccommodationOnly").addEventListener("change", (event) => {
  guestAccommodationOnly = event.target.checked;
  renderGuests();
});
$("accommodationCapacityForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const value = $("accommodationCapacity").value.trim();
  if (!state.settings) state.settings = {};
  state.settings.accommodationCapacity = value === "" ? null
    : Math.max(0, Math.floor(Number(value) || 0));
  render();
  toast(state.settings.accommodationCapacity === null
    ? "Kapacita ubytování smazána."
    : "Kapacita ubytování uložena: " + state.settings.accommodationCapacity + " lůžek.");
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

$("itemDeleteBtn").addEventListener("click", () => {
  const id = $("itemId").value;
  const item = state.items.find((i) => i.id === id);
  if (item && confirm("Opravdu smazat položku „" + item.title + "“ i s jejími variantami?")) {
    state.items = state.items.filter((i) => i.id !== id);
    expandedItems.delete(id);
    closeDialog($("itemDialog"));
    render();
    toast("Položka smazána.");
  }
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
  const item = state.items.find((i) => i.id === id);
  if (action === "toggle-options" && item) {
    if (expandedItems.has(id)) expandedItems.delete(id);
    else expandedItems.add(id);
    editingOption = null;
    render();
  }
  if (action === "choose-option" && item) {
    item.chosenOptionId = btn.dataset.option;
    const chosen = chosenOption(item);
    render();
    toast(chosen ? "Vybráno: " + chosen.name + ". Cena je započítaná do rozpočtu." : "Varianta vybrána.");
  }
  if (action === "unchoose-option" && item) {
    item.chosenOptionId = null;
    render();
    toast("Výběr zrušen. Varianty se zase nepočítají do rozpočtu.");
  }
  if (action === "edit-option" && item) {
    editingOption = { itemId: id, optionId: btn.dataset.option };
    expandedItems.add(id);
    render();
    const input = document.querySelector(`[data-option-form="${CSS.escape(id)}"] input[name="optionName"]`);
    if (input) { input.focus(); input.select(); }
  }
  if (action === "cancel-edit-option") {
    editingOption = null;
    render();
  }
  if (action === "delete-option" && item) {
    const option = (item.options || []).find((o) => o.id === btn.dataset.option);
    if (option && confirm("Smazat variantu „" + option.name + "“?")) {
      item.options = item.options.filter((o) => o.id !== option.id);
      if (item.chosenOptionId === option.id) item.chosenOptionId = null;
      if (editingOption && editingOption.optionId === option.id) editingOption = null;
      render();
      toast("Varianta smazána.");
    }
  }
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
$("categories").addEventListener("submit", (event) => {
  const quick = event.target.closest("[data-quick-add]");
  if (quick) {
    event.preventDefault();
    const title = quick.elements.quickTitle.value.trim();
    if (!title) return;
    const price = Math.max(0, Number(quick.elements.quickPrice.value) || 0);
    state.items.push(blankItem({
      categoryId: quick.dataset.quickAdd, title,
      estimate: price, actual: price, manualPrice: price,
    }));
    render();
    toast("Položka „" + title + "“ přidána.");
    const input = document.querySelector(`form[data-quick-add="${CSS.escape(quick.dataset.quickAdd)}"] input[name="quickTitle"]`);
    if (input) input.focus();
    return;
  }
  const form = event.target.closest("[data-option-form]");
  if (!form) return;
  event.preventDefault();
  const item = state.items.find((i) => i.id === form.dataset.optionForm);
  if (!item) return;
  const name = form.elements.optionName.value.trim();
  if (!name) return;
  const price = Math.max(0, Number(form.elements.optionPrice.value) || 0);
  const note = form.elements.optionNote.value.trim();
  if (!Array.isArray(item.options)) item.options = [];
  if (editingOption && editingOption.itemId === item.id) {
    const option = item.options.find((o) => o.id === editingOption.optionId);
    if (option) Object.assign(option, { name, price, note });
    editingOption = null;
    render();
    toast("Varianta uložena.");
  } else {
    item.options.push({ id: uid(), name, price, note });
    render();
    toast("Varianta „" + name + "“ přidána. Do rozpočtu se započítá, až ji označíte „Tuhle bereme“.");
    const input = document.querySelector(`[data-option-form="${CSS.escape(item.id)}"] input[name="optionName"]`);
    if (input) input.focus();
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
    $("importSummary").textContent = "Soubor obsahuje " + parsed.categories.length + " kategorií, "
      + parsed.items.length + " položek a " + (parsed.guests || []).length + " hostů"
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
        const optionIdMap = new Map();
        const options = (item.options || []).map((o) => {
          const copy = { id: uid(), name: o.name, price: o.price, note: o.note };
          optionIdMap.set(o.id, copy.id);
          return copy;
        });
        state.items.push(blankItem(Object.assign({}, item, {
          id: uid(), categoryId, options,
          chosenOptionId: optionIdMap.get(item.chosenOptionId) || null,
        })));
        existingTitles.add(key);
        added += 1;
      }
    });
    const existingGuests = new Set((state.guests || []).map((g) => g.name.toLowerCase()));
    (pendingImport.guests || []).forEach((guest) => {
      if (!existingGuests.has(guest.name.toLowerCase())) {
        state.guests.push(Object.assign({}, guest, { id: uid(), accommodation: Boolean(guest.accommodation) }));
        existingGuests.add(guest.name.toLowerCase());
      }
    });
    if (state.budget === null && pendingImport.budget !== null) state.budget = pendingImport.budget;
    if ((!state.settings || state.settings.accommodationCapacity === null)
      && pendingImport.settings && pendingImport.settings.accommodationCapacity !== null) {
      state.settings = Object.assign({}, state.settings, { accommodationCapacity: pendingImport.settings.accommodationCapacity });
    }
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

/* --- Sdílená data: kopírování odkazu a ruční obnova --- */
$("syncCopyLinkBtn").addEventListener("click", async () => {
  const url = location.origin + location.pathname;
  try {
    await navigator.clipboard.writeText(url);
    toast("Odkaz zkopírován. Pošlete ho jen Soně, je to jako klíč.");
  } catch (e) {
    prompt("Zkopírujte odkaz a pošlete ho jen Soně:", url);
  }
});
$("syncRefreshBtn").addEventListener("click", async () => {
  clearTimeout(syncTimer);
  const dirty = JSON.stringify(state) !== lastKnownStateJson;
  const ok = await pullFromBin({ confirmOverwrite: dirty, allowUploadLocal: false });
  if (ok) toast("Čerstvá data načtena.");
});

/* Menu kategorie (⋯): zavřít kliknutím mimo nebo klávesou Escape. */
document.addEventListener("click", (event) => {
  document.querySelectorAll("details.cat-more[open]").forEach((menu) => {
    if (!menu.contains(event.target)) menu.removeAttribute("open");
  });
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  document.querySelectorAll("details.cat-more[open]").forEach((menu) => {
    menu.removeAttribute("open");
    const summary = menu.querySelector("summary");
    if (summary) summary.focus();
  });
});

/* --- Interaktivní graf: zvýraznění a skok do checklistu --- */
document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-chart-category]");
  if (!target) return;
  const categoryId = target.dataset.chartCategory;
  $("searchInput").value = "";
  $("statusFilter").value = "";
  $("doneFilter").value = "";
  setActiveCategory(categoryId, true);
});
document.addEventListener("mouseover", (event) => {
  const target = event.target.closest("[data-chart-category]");
  if (target && target.dataset.chartCategory !== activeCategoryId) {
    setActiveCategory(target.dataset.chartCategory, false);
  }
});
document.addEventListener("focusin", (event) => {
  const target = event.target.closest && event.target.closest("[data-chart-category]");
  if (target && target.dataset.chartCategory !== activeCategoryId) {
    setActiveCategory(target.dataset.chartCategory, false);
  }
});

window.addEventListener("offline", () => {
  if (syncConfig) setSyncStatus("error", "Offline, změny se uloží po připojení");
});
window.addEventListener("online", () => {
  if (syncConfig && JSON.stringify(state) !== lastKnownStateJson) scheduleSync();
  else if (syncConfig) setSyncStatus("ok", "Připojeno ke sdílenému úložišti");
});

/* Start: pevná konfigurace jako u piva. Každý, kdo otevře odkaz,
   je automaticky ve stejných sdílených datech, nic se nezadává.
   Starší konfigurace uložená v zařízení se přepíše pevnou. */
readSyncHash();
syncConfig = { ...FIXED_SYNC_CONFIG };
storeSyncConfig();
render();
renderSync();
setSyncStatus("busy", "Načítám čerstvá data…");
pullFromBin({
  confirmOverwrite: false,
  allowUploadLocal: false,
  disconnectOnCancel: false,
});
