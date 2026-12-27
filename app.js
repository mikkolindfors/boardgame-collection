const searchInput = document.getElementById("searchInput");
const suggestions = document.getElementById("suggestions");
const collection = document.getElementById("collection");
const countEl = document.getElementById("count");
const statusEl = document.getElementById("status");
const sortKeyEl = document.getElementById("sortKey");
const sortDirBtn = document.getElementById("sortDir");

const APP_VERSION = "0.80";
const STORAGE_KEY = "boardgames";
const FILTERS_KEY = "bg-filters-v3";
const SALE_FILTERS = ["hide", "all", "only"];
const PLAYER_RANGES = {
  "1": [1, 1],
  "2": [2, 2],
  "2-4": [2, 4],
  "5-6": [5, 6],
  "7+": [7, 99],
};
const SLIDERS = {
  playtime: { min: 0, max: 240, step: 5, decimals: 0 },
  weight: { min: 1, max: 5, step: 0.1, decimals: 1 },
  rating: { min: 1, max: 10, step: 0.1, decimals: 1 },
};
const SLIDER_FIELDS = Object.keys(SLIDERS).flatMap((key) => [`${key}Min`, `${key}Max`]);
const SORT_DEFAULTS = {
  added: "desc",
  name: "asc",
  year: "desc",
  rating: "desc",
  weight: "asc",
  players: "desc",
  playtime: "asc",
};

let games = loadGames();
let filters = loadFilters();
let sortKey = validSortKey(localStorage.getItem("bg-sort-key"));
let sortDir = localStorage.getItem("bg-sort-dir") === "asc" ? "asc" : "desc";
let collectionView = localStorage.getItem("bg-view") === "list" ? "list" : "cards";
let results = [];
let activeIndex = -1;
let searchTimer = 0;
let searchSerial = 0;
let renderToken = 0;
let filterRenderTimer = 0;
let renderFrame = 0;
let howtoBackfillBusy = false;
let expansionBackfillBusy = false;

const RENDER_BATCH = 36;
const FILTER_RENDER_MS = 120;
const BACKFILL_SAVE_EVERY = 12;
const qrObserver =
  typeof IntersectionObserver === "function"
    ? new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const link = entry.target;
            qrObserver.unobserve(link);
            fillHowtoQr(link);
          }
        },
        { rootMargin: "240px 0px" }
      )
    : null;

sortKeyEl.value = sortKey;
applyStaticTranslations();
syncAppVersion();
updateSortButton();
syncViewButtons();
syncFilterControls();
renderCollection();

document.querySelector(".lang-switch").addEventListener("click", (event) => {
  const button = event.target.closest(".lang-btn");
  if (!button || button.dataset.lang === getLang()) return;
  const previousStatus = statusEl.dataset.key;
  const previousStatusVars = statusEl.dataset.vars ? JSON.parse(statusEl.dataset.vars) : {};
  const previousError = statusEl.classList.contains("error");
  setLang(button.dataset.lang);
  updateSortButton();
  syncViewButtons();
  updateSliderLabels();
  if (previousStatus) setStatus(previousStatus, previousError, previousStatusVars);
  if (!suggestions.hidden) {
    if (results.length) renderSuggestions();
    else if (searchInput.value.trim().length >= 2) showSuggestionMessage(t("searching"));
  }
  scheduleRender(true);
});

document.querySelector(".filters").addEventListener("input", (event) => {
  const bound = event.target.dataset.bound;
  if (!bound) return;
  filters[bound] = event.target.value;
  if (bound.endsWith("Min") || bound.endsWith("Max")) {
    clampSliderPair(bound.replace(/(Min|Max)$/, ""));
  }
  updateSliderLabels();
  persistFilters();
  scheduleFilterRender();
});

document.querySelector(".filters").addEventListener("click", (event) => {
  const chip = event.target.closest(".chip");
  if (!chip) return;
  const group = chip.dataset.group;
  if (group === "players") {
    const selected = new Set(filters.players);
    if (selected.has(chip.dataset.id)) selected.delete(chip.dataset.id);
    else selected.add(chip.dataset.id);
    filters.players = [...selected];
  } else if (group === "hideExpansions") {
    filters.hideExpansions = !filters.hideExpansions;
  } else if (group === "sale" && SALE_FILTERS.includes(chip.dataset.id)) {
    filters.sale = chip.dataset.id;
  } else {
    return;
  }
  syncChipStates();
  persistFilters();
  scheduleRender(true);
});

document.getElementById("clearFilters").addEventListener("click", () => {
  filters = defaultFilters();
  persistFilters();
  syncFilterControls();
  scheduleRender(true);
});

document.getElementById("printPdf").addEventListener("click", async () => {
  const visible = games.filter(matchesFilters).sort(compareGames);
  if (!visible.length) {
    setStatus("printEmpty", true);
    return;
  }
  setStatus("printPreparing");
  try {
    await printCollectionCards(visible);
    setStatus("printHint");
  } catch {
    cleanupPrintRoot();
    setStatus("printEmpty", true);
  }
});

let importBusy = false;

document.getElementById("exportJson").addEventListener("click", () => {
  if (!games.length) {
    setStatus("exportEmpty", true);
    return;
  }
  exportAppJson(games);
  setStatus("exportDone");
});

document.getElementById("exportBggCsv").addEventListener("click", () => {
  if (!games.length) {
    setStatus("exportEmpty", true);
    return;
  }
  exportBggCsv(games);
  setStatus("exportBggDone");
});

document.getElementById("importJson").addEventListener("change", async (event) => {
  const input = event.target;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (importBusy) {
    setStatus("importBusy", true);
    return;
  }
  importBusy = true;
  try {
    const text = await readFileAsText(file);
    const incoming = parseAppExport(text);
    const merged = await mergeImportedGames(games, incoming);
    games = merged.games;
    saveGames();
    scheduleRender(true);
    if (!merged.added && !merged.updated) setStatus("importNothing");
    else setStatus("importJsonDone", false, { added: merged.added, updated: merged.updated });
    backfillHowtoVideos();
    backfillExpansionData();
  } catch {
    setStatus("importInvalid", true);
  } finally {
    importBusy = false;
  }
});

document.getElementById("importBggCsv").addEventListener("change", async (event) => {
  const input = event.target;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (importBusy) {
    setStatus("importBusy", true);
    return;
  }
  importBusy = true;
  try {
    const text = await readFileAsText(file);
    const ids = parseBggCsvIds(text);
    const existing = new Set(games.map((game) => String(game.id)));
    const missing = ids.filter((id) => !existing.has(id));
    if (!missing.length) {
      setStatus("importNothing");
      return;
    }
    setStatus("importBggStart", false, { count: missing.length });
    const fetched = await fetchGamesByIds(missing, (current, total) => {
      setStatus("importBggProgress", false, { current, total });
    });
    const merged = await mergeImportedGames(games, fetched, { keepLocalSale: true });
    games = merged.games;
    saveGames();
    scheduleRender(true);
    setStatus("importBggDone", false, { added: merged.added });
    backfillExpansionData();
  } catch (error) {
    const key =
      error?.message === "importMissingObjectId" ? "importMissingObjectId" : "importInvalid";
    setStatus(key, true);
  } finally {
    importBusy = false;
  }
});

searchInput.addEventListener("input", () => {
  window.clearTimeout(searchTimer);
  const query = searchInput.value.trim();
  if (query.length < 2) {
    hideSuggestions();
    return;
  }
  searchTimer = window.setTimeout(() => runSearch(query), 280);
});

searchInput.addEventListener("keydown", (event) => {
  if (suggestions.hidden) {
    return;
  }
  if (event.key === "ArrowDown") {
    event.preventDefault();
    setActive(activeIndex + 1);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    setActive(activeIndex - 1);
  } else if (event.key === "Enter") {
    event.preventDefault();
    const index = activeIndex >= 0 ? activeIndex : 0;
    if (results[index]) addGame(results[index]);
  } else if (event.key === "Escape") {
    hideSuggestions();
  }
});

suggestions.addEventListener("mousedown", (event) => {
  event.preventDefault();
});

sortKeyEl.addEventListener("change", () => {
  sortKey = validSortKey(sortKeyEl.value);
  sortDir = SORT_DEFAULTS[sortKey];
  persistSort();
  updateSortButton();
  scheduleRender(true);
});

sortDirBtn.addEventListener("click", () => {
  sortDir = sortDir === "asc" ? "desc" : "asc";
  persistSort();
  updateSortButton();
  scheduleRender(true);
});

document.querySelector(".view-switch").addEventListener("click", (event) => {
  const button = event.target.closest(".view-btn");
  if (!button || button.dataset.view === collectionView) return;
  collectionView = button.dataset.view === "list" ? "list" : "cards";
  localStorage.setItem("bg-view", collectionView);
  syncViewButtons();
  scheduleRender(true);
});

async function runSearch(query) {
  const serial = ++searchSerial;
  showSuggestionMessage(t("searching"));
  const ownedIds = new Set(games.map((game) => String(game.id)));
  const stillCurrent = () =>
    serial === searchSerial && searchInput.value.trim() === query;

  const showHits = (hits, { keepSearchingIfEmpty = false } = {}) => {
    if (!stillCurrent()) return false;
    results = hits.filter((game) => !ownedIds.has(String(game.id)));
    if (!results.length && keepSearchingIfEmpty) return false;
    activeIndex = results.length
      ? Math.min(Math.max(activeIndex, 0), results.length - 1)
      : -1;
    renderSuggestions();
    fillSuggestionImages(serial, query);
    return true;
  };

  try {
    const merged = await searchGames(query, {
      onPartial: (partial) => showHits(partial, { keepSearchingIfEmpty: true }),
    });
    if (!stillCurrent()) return;
    showHits(merged);
  } catch {
    if (serial !== searchSerial) return;
    showSuggestionMessage(t("searchFailed"));
  }
}

function fillSuggestionImages(serial, query) {
  const pending = results.filter((game) => !game.image);
  if (!pending.length) return;
  enrichSearchImages(pending).then(() => {
    if (serial !== searchSerial || searchInput.value.trim() !== query) return;
    if (suggestions.hidden || !results.length) return;
    renderSuggestions();
  });
}

function renderSuggestions() {
  suggestions.replaceChildren();
  searchInput.setAttribute("aria-expanded", "true");
  suggestions.hidden = false;
  if (!results.length) {
    showSuggestionMessage(t("noResults"));
    return;
  }
  results.forEach((game, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "suggestion";
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", index === activeIndex ? "true" : "false");
    if (index === activeIndex) button.classList.add("active");
    button.append(thumb(game), suggestionCopy(game));
    button.addEventListener("click", () => addGame(game));
    suggestions.append(button);
  });
}

function suggestionCopy(game) {
  const copy = document.createElement("span");
  copy.className = "suggestion-copy";
  const name = document.createElement("span");
  name.className = "suggestion-name";
  name.textContent = game.name;
  const meta = document.createElement("span");
  meta.className = "suggestion-year";
  meta.textContent = [game.year, t("addToCollection")].filter(Boolean).join(" · ");
  copy.append(name, meta);
  return copy;
}

function thumb(game) {
  if (!game.image) return fallbackMark(game.name, "thumb-fallback");
  const image = document.createElement("img");
  image.alt = "";
  image.src = game.image;
  image.referrerPolicy = "no-referrer";
  image.addEventListener("error", () => {
    image.replaceWith(fallbackMark(game.name, "thumb-fallback"));
  });
  return image;
}

function showSuggestionMessage(message) {
  suggestions.replaceChildren();
  const note = document.createElement("div");
  note.className = "suggestion-message";
  note.textContent = message;
  suggestions.append(note);
  suggestions.hidden = false;
  searchInput.setAttribute("aria-expanded", "true");
}

function hideSuggestions() {
  suggestions.hidden = true;
  suggestions.replaceChildren();
  searchInput.setAttribute("aria-expanded", "false");
  results = [];
  activeIndex = -1;
}

function setActive(index) {
  if (!results.length) return;
  activeIndex = (index + results.length) % results.length;
  renderSuggestions();
  suggestions.querySelector(".active")?.scrollIntoView({ block: "nearest" });
}

async function addGame(hit) {
  const id = String(hit.id);
  hideSuggestions();
  searchInput.value = "";
  if (games.some((game) => game.id === id)) {
    setStatus("alreadyInCollection", false, { name: hit.name });
    return;
  }
  setStatus("fetchingGame", false, { name: hit.name });
  try {
    const game = await loadGame(id);
    games.push({ ...game, id, forSale: false, addedAt: Date.now() });
    saveGames();
    scheduleRender(true);
    setStatus("addedToCollection", false, { name: game.name });
  } catch (error) {
    const key =
      error?.message && STRINGS.fi[error.message] ? error.message : "fetchGameFailed";
    setStatus(key, true);
  }
}

function scheduleFilterRender() {
  window.clearTimeout(filterRenderTimer);
  filterRenderTimer = window.setTimeout(() => {
    filterRenderTimer = 0;
    scheduleRender(true);
  }, FILTER_RENDER_MS);
}

function scheduleRender(immediate = false) {
  if (immediate) {
    window.clearTimeout(filterRenderTimer);
    filterRenderTimer = 0;
    if (renderFrame) {
      window.cancelAnimationFrame(renderFrame);
      renderFrame = 0;
    }
    renderCollection();
    return;
  }
  if (renderFrame) return;
  renderFrame = window.requestAnimationFrame(() => {
    renderFrame = 0;
    renderCollection();
  });
}

function renderCollection() {
  const token = ++renderToken;
  const visible = games.filter(matchesFilters).sort(compareGames);
  const listView = collectionView === "list";
  countEl.textContent = countText(visible.length, games.length);
  collection.classList.toggle("game-list", listView);
  collection.classList.toggle("game-grid", !listView);
  collection.replaceChildren();
  if (!games.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = t("emptyCollection");
    collection.append(empty);
    return;
  }
  if (!visible.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = t("noMatches");
    collection.append(empty);
    return;
  }

  let index = 0;
  const batchSize = listView ? 80 : RENDER_BATCH;
  const appendBatch = () => {
    if (token !== renderToken) return;
    const frag = document.createDocumentFragment();
    const end = Math.min(index + batchSize, visible.length);
    for (; index < end; index += 1) {
      frag.append(gameCard(visible[index]));
    }
    collection.append(frag);
    if (index < visible.length) {
      window.requestAnimationFrame(appendBatch);
    }
  };
  appendBatch();
}

function countText(shown, total) {
  const totalLabel =
    total === 1 ? t("gameCountOne") : t("gameCountMany", { count: total });
  if (shown === total) return totalLabel;
  return t("showingCount", { shown, total: totalLabel });
}

function matchesFilters(game) {
  const query = filters.name.trim().toLocaleLowerCase(localeTag());
  if (query && !(game.name || "").toLocaleLowerCase(localeTag()).includes(query)) return false;
  if (filters.hideExpansions && game.isExpansion) return false;
  if (filters.sale === "hide" && game.forSale) return false;
  if (filters.sale === "only" && !game.forSale) return false;
  const view = effectiveGameView(game);
  if (!matchesPlayerFilter(view)) return false;
  if (
    !isFullSlider("playtime") &&
    !overlapsBounds(view.minPlaytime, view.maxPlaytime, filters.playtimeMin, filters.playtimeMax)
  ) {
    return false;
  }
  if (!isFullSlider("weight") && !inBounds(view.weight, filters.weightMin, filters.weightMax)) {
    return false;
  }
  if (!isFullSlider("rating") && !inBounds(game.rating, filters.ratingMin, filters.ratingMax)) {
    return false;
  }
  return true;
}

function isFullSlider(key) {
  const spec = SLIDERS[key];
  if (!spec) return true;
  return Number(filters[`${key}Min`]) <= spec.min && Number(filters[`${key}Max`]) >= spec.max;
}

function matchesPlayerFilter(game) {
  if (!filters.players.length) return true;
  const min = game.minPlayers ?? game.maxPlayers;
  const max = game.maxPlayers ?? game.minPlayers;
  if (min == null || max == null) return false;
  return filters.players.some((id) => {
    const [low, high] = PLAYER_RANGES[id];
    return max >= low && min <= high;
  });
}

function overlapsBounds(gameMin, gameMax, rawLow, rawHigh) {
  const [low, high] = bounds(rawLow, rawHigh);
  if (low == null && high == null) return true;
  const min = gameMin ?? gameMax;
  const max = gameMax ?? gameMin;
  if (min == null || max == null) return false;
  return max >= (low ?? -Infinity) && min <= (high ?? Infinity);
}

function inBounds(value, rawLow, rawHigh) {
  const [low, high] = bounds(rawLow, rawHigh);
  if (low == null && high == null) return true;
  if (value == null) return false;
  if (low != null && value < low) return false;
  if (high != null && value > high) return false;
  return true;
}

function bounds(rawLow, rawHigh) {
  let low = parseBound(rawLow);
  let high = parseBound(rawHigh);
  if (low != null && high != null && low > high) [low, high] = [high, low];
  return [low, high];
}

function parseBound(value) {
  if (value == null || String(value).trim() === "") return null;
  const number = Number(String(value).trim().replace(",", "."));
  return Number.isFinite(number) ? number : null;
}

function defaultFilters() {
  const next = {
    name: "",
    players: [],
    hideExpansions: true,
    sale: "hide",
  };
  for (const [key, spec] of Object.entries(SLIDERS)) {
    next[`${key}Min`] = String(spec.min);
    next[`${key}Max`] = String(spec.max);
  }
  return next;
}

function loadFilters() {
  const next = defaultFilters();
  try {
    const saved = JSON.parse(localStorage.getItem(FILTERS_KEY) || "{}");
    if (typeof saved.name === "string") next.name = saved.name.slice(0, 80);
    if (Array.isArray(saved.players)) {
      next.players = saved.players.filter((id) => PLAYER_RANGES[id]);
    }
    if (typeof saved.hideExpansions === "boolean") next.hideExpansions = saved.hideExpansions;
    if (SALE_FILTERS.includes(saved.sale)) next.sale = saved.sale;
    for (const [key, spec] of Object.entries(SLIDERS)) {
      next[`${key}Min`] = clampSaved(saved[`${key}Min`], spec.min, spec);
      next[`${key}Max`] = clampSaved(saved[`${key}Max`], spec.max, spec);
      if (Number(next[`${key}Min`]) > Number(next[`${key}Max`])) {
        next[`${key}Min`] = String(spec.min);
        next[`${key}Max`] = String(spec.max);
      }
    }
  } catch {
    return defaultFilters();
  }
  return next;
}

function clampSaved(value, fallback, spec) {
  if (value == null || String(value).trim() === "") return String(fallback);
  const number = Number(String(value).trim().replace(",", "."));
  if (!Number.isFinite(number)) return String(fallback);
  return String(Math.min(spec.max, Math.max(spec.min, number)));
}

function persistFilters() {
  localStorage.setItem(FILTERS_KEY, JSON.stringify(filters));
}

function syncFilterControls() {
  document.getElementById("filterName").value = filters.name;
  syncChipStates();
  for (const key of SLIDER_FIELDS) {
    const input = document.getElementById(key);
    if (input) input.value = filters[key];
  }
  for (const key of Object.keys(SLIDERS)) clampSliderPair(key);
  updateSliderLabels();
}

function syncChipStates() {
  document.querySelectorAll(".chip").forEach((chip) => {
    const group = chip.dataset.group;
    let pressed = false;
    if (group === "players") pressed = filters.players.includes(chip.dataset.id);
    else if (group === "hideExpansions") pressed = Boolean(filters.hideExpansions);
    else if (group === "sale") pressed = filters.sale === chip.dataset.id;
    chip.setAttribute("aria-pressed", pressed ? "true" : "false");
  });
}

function clampSliderPair(key) {
  const spec = SLIDERS[key];
  if (!spec) return;
  let min = Number(filters[`${key}Min`]);
  let max = Number(filters[`${key}Max`]);
  if (!Number.isFinite(min)) min = spec.min;
  if (!Number.isFinite(max)) max = spec.max;
  min = Math.min(spec.max, Math.max(spec.min, min));
  max = Math.min(spec.max, Math.max(spec.min, max));
  if (min > max) [min, max] = [max, min];
  filters[`${key}Min`] = String(min);
  filters[`${key}Max`] = String(max);
  const minInput = document.getElementById(`${key}Min`);
  const maxInput = document.getElementById(`${key}Max`);
  if (minInput) {
    minInput.value = min;
    minInput.style.zIndex = min >= max - Number(spec.step) ? "5" : "3";
  }
  if (maxInput) {
    maxInput.value = max;
    maxInput.style.zIndex = "4";
  }
}

function updateSliderLabels() {
  for (const [key, spec] of Object.entries(SLIDERS)) {
    const min = Number(filters[`${key}Min`]);
    const max = Number(filters[`${key}Max`]);
    const label = document.getElementById(`${key}Value`);
    if (!label) continue;
    label.textContent = t(`${key}Range`, {
      min: formatSliderValue(min, spec.decimals),
      max: formatSliderValue(max, spec.decimals),
    });
  }
}

function formatSliderValue(value, decimals) {
  return new Intl.NumberFormat(localeTag(), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

function gameCard(game) {
  const listView = collectionView === "list";
  const card = document.createElement("article");
  card.className = listView ? "game-card game-card--list" : "game-card";
  if (game.forSale) card.classList.add("is-for-sale");
  if (game.isExpansion) card.classList.add("is-expansion");

  const content = document.createElement("div");
  content.className = "game-content";

  const titleRow = document.createElement("div");
  titleRow.className = "title-row";
  const title = document.createElement("h2");
  if (listView) {
    const titleLink = document.createElement("a");
    titleLink.className = "list-title-link";
    titleLink.href = game.url;
    titleLink.target = "_blank";
    titleLink.rel = "noopener noreferrer";
    titleLink.textContent = game.name;
    title.append(titleLink);
  } else {
    title.textContent = game.name;
  }
  titleRow.append(title);
  if (game.year) {
    const year = metaChip("year", String(game.year), "year");
    titleRow.append(year);
  }

  const rating = document.createElement("p");
  rating.className = "rating-line";
  const ratingBits = [];
  if (game.rating != null) {
    ratingBits.push(metaChip("rating", formatDecimal(game.rating), "rating-chip"));
  }
  if (game.weight != null) {
    ratingBits.push(metaChip("weight", formatDecimal(game.weight), "rating-chip"));
  }
  expansionChangedValues(game).weight.forEach((value) => {
    ratingBits.push(
      markExpansionMod(
        metaChip("weight", formatDecimal(value), "rating-chip"),
        true,
        "expansionModWeight"
      )
    );
  });
  if (game.isExpansion) {
    const expansion = document.createElement("span");
    expansion.className = "status-badge expansion-badge";
    expansion.textContent = t("expansionBadge");
    ratingBits.push(expansion);
  }
  if (ratingBits.length) {
    ratingBits.forEach((bit) => rating.append(bit));
  } else {
    rating.textContent = t("noRating");
  }
  if (game.usersRated) {
    rating.title = t("votesTitle", { count: formatInteger(game.usersRated) });
  }

  const facts = document.createElement("ul");
  facts.className = "facts";
  [
    factItem("players", formatRangeValue(game.minPlayers, game.maxPlayers)),
    ...expansionChangedValues(game).players.map((value) =>
      markExpansionMod(factItem("players", value), true, "expansionModPlayers")
    ),
    factItem("playtime", formatRangeValue(game.minPlaytime, game.maxPlaytime)),
    ...expansionChangedValues(game).playtime.map((value) =>
      markExpansionMod(factItem("playtime", value), true, "expansionModPlaytime")
    ),
    factItem("age", game.minAge ? `${game.minAge}+` : null),
  ]
    .filter(Boolean)
    .forEach((item) => facts.append(item));

  content.append(titleRow);
  content.append(rating);
  if (facts.childElementCount) content.append(facts);
  if (!listView && game.designers?.length) {
    const designers = document.createElement("p");
    designers.className = "designers";
    designers.append(
      iconEl("designer"),
      document.createTextNode(game.designers.join(", "))
    );
    content.append(designers);
  }
  if (!listView && game.description) content.append(descriptionBlock(game.description));
  if (!listView && game.categories?.length) {
    const tags = document.createElement("div");
    tags.className = "tags";
    game.categories.forEach((category) => {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = category;
      tags.append(tag);
    });
    content.append(tags);
  }

  if (!listView) {
    const howto = howtoQr(game);
    if (howto) content.append(howto);
  }

  const actions = document.createElement("div");
  actions.className = "card-actions";
  const link = document.createElement("a");
  link.className = "bgg-link";
  link.href = game.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "BoardGameGeek";
  const saleToggle = document.createElement("button");
  saleToggle.type = "button";
  saleToggle.className = "sale-btn";
  saleToggle.setAttribute("aria-pressed", game.forSale ? "true" : "false");
  saleToggle.textContent = game.forSale ? t("forSaleOn") : t("markForSale");
  saleToggle.addEventListener("click", () => {
    game.forSale = !game.forSale;
    saveGames();
    scheduleRender(true);
    setStatus(game.forSale ? "markedForSale" : "unmarkedForSale", false, { name: game.name });
  });
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "remove-btn";
  remove.textContent = t("remove");
  remove.addEventListener("click", () => {
    games = games.filter((item) => item.id !== game.id);
    saveGames();
    scheduleRender(true);
    setStatus("removedFromCollection", false, { name: game.name });
  });
  const actionButtons = document.createElement("div");
  actionButtons.className = "card-action-buttons";
  actionButtons.append(saleToggle, remove);
  actions.append(link, actionButtons);
  content.append(actions);
  if (!listView) {
    const coverLink = document.createElement("a");
    coverLink.className = "cover-link";
    coverLink.href = game.url;
    coverLink.target = "_blank";
    coverLink.rel = "noopener noreferrer";
    coverLink.append(coverImage(game));
    card.append(coverLink);
  }
  card.append(content);
  return card;
}

function descriptionBlock(text) {
  const wrap = document.createElement("div");
  wrap.className = "description-block";
  const description = document.createElement("p");
  description.className = "description";
  description.textContent = text;
  wrap.append(description);
  if (text.length > 180) {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "description-toggle";
    toggle.textContent = t("showMore");
    toggle.addEventListener("click", () => {
      const open = wrap.classList.toggle("is-open");
      toggle.textContent = open ? t("showLess") : t("showMore");
    });
    wrap.append(toggle);
  }
  return wrap;
}

function howtoQr(game) {
  if (!game.howtoVideo || typeof QRCode === "undefined") return null;
  const wrap = document.createElement("div");
  wrap.className = "howto";
  const label = document.createElement("span");
  label.className = "howto-label";
  label.textContent = t("howto");
  const link = document.createElement("a");
  link.className = "howto-qr";
  link.href = game.howtoVideo;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.title = t("howtoTitle", { name: game.name });
  link.setAttribute("aria-label", t("howtoAria", { name: game.name }));
  link.dataset.qrText = game.howtoVideo;
  wrap.append(label, link);
  if (qrObserver) qrObserver.observe(link);
  else fillHowtoQr(link);
  return wrap;
}

function fillHowtoQr(link) {
  if (!link || link.dataset.qrReady === "1" || typeof QRCode === "undefined") return;
  const text = link.dataset.qrText;
  if (!text) return;
  try {
    new QRCode(link, {
      text,
      width: 104,
      height: 104,
      colorDark: "#14120f",
      colorLight: "#f6f0e6",
      correctLevel: QRCode.CorrectLevel.M,
    });
    link.dataset.qrReady = "1";
  } catch {
    /* skip broken QR */
  }
}

async function backfillHowtoVideos() {
  if (howtoBackfillBusy) return;
  const missing = games.filter((game) => game.howtoVideoVersion !== HOWTO_VIDEO_VERSION);
  if (!missing.length) return;
  howtoBackfillBusy = true;
  let dirty = 0;
  try {
    for (let i = 0; i < missing.length; i += 1) {
      const game = missing[i];
      if (!games.includes(game)) continue;
      try {
        game.howtoVideo = await loadHowtoVideoForGame(game.id);
      } catch {
        game.howtoVideo = null;
      }
      game.howtoVideoVersion = HOWTO_VIDEO_VERSION;
      dirty += 1;
      if (dirty % BACKFILL_SAVE_EVERY === 0) {
        saveGames();
        scheduleRender();
      }
      if (i < missing.length - 1) await wait(180);
    }
    if (dirty) {
      saveGames();
      scheduleRender();
    }
  } finally {
    howtoBackfillBusy = false;
  }
}

function syncAppVersion() {
  const el = document.getElementById("appVersion");
  if (!el) return;
  el.textContent = `v. ${APP_VERSION}`;
  el.title = `v. ${APP_VERSION}`;
}

function needsExpansionData(game) {
  if (game.expandsIdsVersion === EXPANDS_IDS_VERSION && Array.isArray(game.expandsIds)) {
    return false;
  }
  return true;
}

async function backfillExpansionData() {
  if (expansionBackfillBusy) return;
  const missing = games.filter(needsExpansionData);
  if (!missing.length) return;
  expansionBackfillBusy = true;
  let dirty = 0;
  try {
    for (let i = 0; i < missing.length; i += 1) {
      const game = missing[i];
      if (!games.includes(game)) continue;
      try {
        if (
          isExpansionGame(game) &&
          Array.isArray(game.expandsIds) &&
          game.expandsIds.length &&
          game.expandsIdsVersion !== EXPANDS_IDS_VERSION
        ) {
          game.expandsIdsVersion = EXPANDS_IDS_VERSION;
        } else {
          const expandsIds = await loadExpandsIds(game.id);
          game.expandsIds = expandsIds;
          game.expandsIdsVersion = EXPANDS_IDS_VERSION;
          if (expandsIds.length) game.isExpansion = true;
          else if (!("isExpansion" in game)) {
            game.isExpansion = String(game.url || "").includes("/boardgameexpansion/");
          }
        }
        dirty += 1;
      } catch {
        /* keep previous data so the next reload can retry */
      }
      if (dirty && dirty % BACKFILL_SAVE_EVERY === 0) {
        saveGames();
        scheduleRender();
      }
      if (i < missing.length - 1) await wait(180);
    }
    if (dirty) {
      saveGames();
      scheduleRender();
    }
  } finally {
    expansionBackfillBusy = false;
  }
}

function isExpansionGame(game) {
  return (
    Boolean(game?.isExpansion) ||
    String(game?.url || "").includes("/boardgameexpansion/") ||
    (Array.isArray(game?.expandsIds) && game.expandsIds.length > 0)
  );
}

function ownedExpansionsFor(game) {
  if (!game || isExpansionGame(game)) return [];
  const id = String(game.id);
  return games.filter(
    (item) =>
      isExpansionGame(item) &&
      Array.isArray(item.expandsIds) &&
      item.expandsIds.map(String).includes(id)
  );
}

function rangeUnion(baseMin, baseMax, extras, minKey, maxKey) {
  let min = baseMin ?? baseMax ?? null;
  let max = baseMax ?? baseMin ?? null;
  for (const extra of extras) {
    const extraMin = extra[minKey] ?? extra[maxKey] ?? null;
    const extraMax = extra[maxKey] ?? extra[minKey] ?? null;
    if (extraMin != null) min = min == null ? extraMin : Math.min(min, extraMin);
    if (extraMax != null) max = max == null ? extraMax : Math.max(max, extraMax);
  }
  return { min, max };
}

function displayedRange(min, max) {
  return formatRangeValue(min, max) || "";
}

function displayedWeight(value) {
  return value == null ? "" : formatDecimal(value);
}

function effectiveGameView(game) {
  const expansions = ownedExpansionsFor(game);
  const view = {
    ...game,
    expansionChanged: { players: false, playtime: false, weight: false },
  };
  if (!expansions.length) return view;

  const players = rangeUnion(
    game.minPlayers,
    game.maxPlayers,
    expansions,
    "minPlayers",
    "maxPlayers"
  );
  const playtime = rangeUnion(
    game.minPlaytime,
    game.maxPlaytime,
    expansions,
    "minPlaytime",
    "maxPlaytime"
  );
  let weight = game.weight;
  for (const expansion of expansions) {
    if (expansion.weight == null) continue;
    if (weight == null || expansion.weight > weight) weight = expansion.weight;
  }

  view.minPlayers = players.min;
  view.maxPlayers = players.max;
  view.minPlaytime = playtime.min;
  view.maxPlaytime = playtime.max;
  view.weight = weight;
  view.expansionChanged.players =
    displayedRange(players.min, players.max) !==
    displayedRange(game.minPlayers, game.maxPlayers);
  view.expansionChanged.playtime =
    displayedRange(playtime.min, playtime.max) !==
    displayedRange(game.minPlaytime, game.maxPlaytime);
  view.expansionChanged.weight =
    displayedWeight(weight) !== displayedWeight(game.weight);
  return view;
}

function expansionChangedValues(game) {
  const expansions = ownedExpansionsFor(game);
  const values = { players: [], playtime: [], weight: [] };
  if (!expansions.length) return values;

  const seenPlayers = new Set();
  const seenPlaytime = new Set();
  const seenWeight = new Set();
  const basePlayers = displayedRange(game.minPlayers, game.maxPlayers);
  const basePlaytime = displayedRange(game.minPlaytime, game.maxPlaytime);
  const baseWeight = displayedWeight(game.weight);

  expansions.forEach((expansion) => {
    const players = displayedRange(expansion.minPlayers, expansion.maxPlayers);
    if (players && players !== basePlayers && !seenPlayers.has(players)) {
      seenPlayers.add(players);
      values.players.push(players);
    }
    const playtime = displayedRange(expansion.minPlaytime, expansion.maxPlaytime);
    if (playtime && playtime !== basePlaytime && !seenPlaytime.has(playtime)) {
      seenPlaytime.add(playtime);
      values.playtime.push(playtime);
    }
    if (expansion.weight == null) return;
    const weight = displayedWeight(expansion.weight);
    if (weight && weight !== baseWeight && !seenWeight.has(weight)) {
      seenWeight.add(weight);
      values.weight.push(expansion.weight);
    }
  });
  return values;
}

function markExpansionMod(element, changed, titleKey) {
  if (!element || !changed) return element;
  element.classList.add("is-expansion-mod");
  element.title = t(titleKey);
  return element;
}

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function coverImage(game) {
  const src = game.image || game.thumbnail;
  if (!src) return fallbackMark(game.name, "cover-fallback");
  const image = document.createElement("img");
  image.className = "cover";
  image.alt = t("coverAlt", { name: game.name });
  image.loading = "lazy";
  image.decoding = "async";
  image.src = src;
  image.referrerPolicy = "no-referrer";
  image.addEventListener("error", () => {
    image.replaceWith(fallbackMark(game.name, "cover-fallback"));
  });
  return image;
}

function fallbackMark(name, className) {
  const mark = document.createElement("div");
  mark.className = className;
  mark.textContent = (name || "?").slice(0, 1).toUpperCase();
  return mark;
}

function compareGames(a, b) {
  const left = sortValue(a);
  const right = sortValue(b);
  const leftMissing = left == null || left === "";
  const rightMissing = right == null || right === "";
  if (leftMissing && rightMissing) return 0;
  if (leftMissing) return 1;
  if (rightMissing) return -1;
  const result =
    sortKey === "name"
      ? String(left).localeCompare(String(right), localeTag(), { sensitivity: "base" })
      : left - right;
  return sortDir === "asc" ? result : -result;
}

function sortValue(game) {
  switch (sortKey) {
    case "name":
      return game.name || "";
    case "year":
      return game.year;
    case "rating":
      return game.rating;
    case "weight":
      return effectiveGameView(game).weight;
    case "players":
      return effectiveGameView(game).maxPlayers;
    case "playtime": {
      const view = effectiveGameView(game);
      return view.maxPlaytime ?? view.minPlaytime;
    }
    default:
      return game.addedAt ?? 0;
  }
}

function syncViewButtons() {
  document.querySelectorAll(".view-btn").forEach((button) => {
    const active = button.dataset.view === collectionView;
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function updateSortButton() {
  const nameSort = sortKey === "name";
  sortDirBtn.textContent = nameSort
    ? sortDir === "asc"
      ? getLang() === "fi"
        ? "A–Ö"
        : "A–Z"
      : getLang() === "fi"
        ? "Ö–A"
        : "Z–A"
    : sortDir === "asc"
      ? t("sortAsc")
      : t("sortDesc");
  sortDirBtn.setAttribute(
    "aria-label",
    sortDir === "asc" ? t("sortAscAria") : t("sortDescAria")
  );
}

function persistSort() {
  localStorage.setItem("bg-sort-key", sortKey);
  localStorage.setItem("bg-sort-dir", sortDir);
}

function validSortKey(key) {
  return Object.prototype.hasOwnProperty.call(SORT_DEFAULTS, key) ? key : "added";
}

function loadGames() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(data)) return [];
    return data
      .filter((game) => game && game.id && game.name)
      .map((game) => {
        const next = {
          ...game,
          id: String(game.id),
          forSale: Boolean(game.forSale),
        };
        if ("isExpansion" in game) {
          next.isExpansion =
            Boolean(game.isExpansion) ||
            String(game.url || "").includes("/boardgameexpansion/") ||
            (Array.isArray(game.expandsIds) && game.expandsIds.length > 0);
        } else if (
          String(game.url || "").includes("/boardgameexpansion/") ||
          (Array.isArray(game.expandsIds) && game.expandsIds.length > 0)
        ) {
          next.isExpansion = true;
        }
        return next;
      });
  } catch {
    return [];
  }
}

function saveGames() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(games));
}

function setStatus(key, isError = false, vars = {}) {
  statusEl.dataset.key = key || "";
  statusEl.dataset.vars = JSON.stringify(vars || {});
  statusEl.textContent = key ? t(key, vars) : "";
  statusEl.classList.toggle("error", isError);
}

function formatDecimal(value) {
  return new Intl.NumberFormat(localeTag(), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

function formatInteger(value) {
  return new Intl.NumberFormat(localeTag(), { maximumFractionDigits: 0 }).format(value);
}

backfillExpansionData().finally(() => {
  backfillHowtoVideos();
});
