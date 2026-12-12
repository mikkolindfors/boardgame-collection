const searchInput = document.getElementById("searchInput");
const suggestions = document.getElementById("suggestions");
const collection = document.getElementById("collection");
const countEl = document.getElementById("count");
const statusEl = document.getElementById("status");
const sortKeyEl = document.getElementById("sortKey");
const sortDirBtn = document.getElementById("sortDir");

const STORAGE_KEY = "boardgames";
const FILTERS_KEY = "bg-filters";
const PLAYER_RANGES = {
  "1": [1, 1],
  "2": [2, 2],
  "2-4": [2, 4],
  "5-6": [5, 6],
  "7+": [7, 99],
};
const RANGE_FIELDS = [
  "playtimeMin",
  "playtimeMax",
  "weightMin",
  "weightMax",
  "yearMin",
  "yearMax",
  "ratingMin",
  "ratingMax",
  "rankMin",
  "rankMax",
];
const SORT_DEFAULTS = {
  added: "desc",
  name: "asc",
  year: "desc",
  rating: "desc",
  rank: "asc",
  weight: "asc",
  players: "desc",
  playtime: "asc",
};

let games = loadGames();
let filters = loadFilters();
let sortKey = validSortKey(localStorage.getItem("bg-sort-key"));
let sortDir = localStorage.getItem("bg-sort-dir") === "asc" ? "asc" : "desc";
let results = [];
let activeIndex = -1;
let searchTimer = 0;
let searchSerial = 0;

sortKeyEl.value = sortKey;
updateSortButton();
syncFilterControls();
renderCollection();
backfillHowtoVideos();

document.querySelector(".filters").addEventListener("input", (event) => {
  const bound = event.target.dataset.bound;
  if (!bound) return;
  filters[bound] = event.target.value;
  persistFilters();
  renderCollection();
});

document.querySelector(".filters").addEventListener("click", (event) => {
  const chip = event.target.closest(".chip");
  if (!chip) return;
  const selected = new Set(filters.players);
  if (selected.has(chip.dataset.id)) selected.delete(chip.dataset.id);
  else selected.add(chip.dataset.id);
  filters.players = [...selected];
  chip.setAttribute("aria-pressed", selected.has(chip.dataset.id) ? "true" : "false");
  persistFilters();
  renderCollection();
});

document.getElementById("clearFilters").addEventListener("click", () => {
  filters = defaultFilters();
  persistFilters();
  syncFilterControls();
  renderCollection();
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
  renderCollection();
});

sortDirBtn.addEventListener("click", () => {
  sortDir = sortDir === "asc" ? "desc" : "asc";
  persistSort();
  updateSortButton();
  renderCollection();
});

async function runSearch(query) {
  const serial = ++searchSerial;
  showSuggestionMessage("Haetaan…");
  try {
    const ownedIds = new Set(games.map((game) => String(game.id)));
    results = (await searchGames(query)).filter((game) => !ownedIds.has(String(game.id)));
    if (serial !== searchSerial || searchInput.value.trim() !== query) return;
    activeIndex = results.length ? 0 : -1;
    renderSuggestions();
  } catch {
    if (serial !== searchSerial) return;
    showSuggestionMessage("Haku epäonnistui. Yritä hetken päästä uudelleen.");
  }
}

function renderSuggestions() {
  suggestions.replaceChildren();
  searchInput.setAttribute("aria-expanded", "true");
  suggestions.hidden = false;
  if (!results.length) {
    showSuggestionMessage("Ei tuloksia");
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
  meta.textContent = [game.year, "lisää kokoelmaan"].filter(Boolean).join(" · ");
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
    setStatus(`${hit.name} on jo kokoelmassa.`);
    return;
  }
  setStatus(`Haetaan pelin ${hit.name} tiedot…`);
  try {
    const game = await loadGame(id);
    games.push({ ...game, id, addedAt: Date.now() });
    saveGames();
    renderCollection();
    setStatus(`${game.name} lisättiin kokoelmaan.`);
  } catch (error) {
    setStatus(error.message || "Pelin tietojen haku epäonnistui.", true);
  }
}

function renderCollection() {
  const visible = games.filter(matchesFilters).sort(compareGames);
  countEl.textContent = countText(visible.length, games.length);
  collection.replaceChildren();
  if (!games.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "Kokoelma on tyhjä. Hae omistamasi peli yläpuolelta ja lisää se.";
    collection.append(empty);
    return;
  }
  if (!visible.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "Yksikään peli ei sovi rajauksiin.";
    collection.append(empty);
    return;
  }
  visible.forEach((game) => collection.append(gameCard(game)));
}

function countText(shown, total) {
  const totalLabel = total === 1 ? "1 peli" : `${total} peliä`;
  if (shown === total) return totalLabel;
  return `Näytetään ${shown} / ${totalLabel}`;
}

function matchesFilters(game) {
  const query = filters.name.trim().toLocaleLowerCase("fi");
  if (query && !(game.name || "").toLocaleLowerCase("fi").includes(query)) return false;
  if (!matchesPlayerFilter(game)) return false;
  if (!overlapsBounds(game.minPlaytime, game.maxPlaytime, filters.playtimeMin, filters.playtimeMax)) {
    return false;
  }
  if (!inBounds(game.weight, filters.weightMin, filters.weightMax)) return false;
  if (!inBounds(game.year, filters.yearMin, filters.yearMax)) return false;
  if (!inBounds(game.rating, filters.ratingMin, filters.ratingMax)) return false;
  if (!inBounds(game.rank, filters.rankMin, filters.rankMax)) return false;
  return true;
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
  return {
    name: "",
    players: [],
    playtimeMin: "",
    playtimeMax: "",
    weightMin: "",
    weightMax: "",
    yearMin: "",
    yearMax: "",
    ratingMin: "",
    ratingMax: "",
    rankMin: "",
    rankMax: "",
  };
}

function loadFilters() {
  const filters = defaultFilters();
  try {
    const saved = JSON.parse(localStorage.getItem(FILTERS_KEY) || "{}");
    if (typeof saved.name === "string") filters.name = saved.name.slice(0, 80);
    if (Array.isArray(saved.players)) {
      filters.players = saved.players.filter((id) => PLAYER_RANGES[id]);
    }
    for (const key of RANGE_FIELDS) {
      if (typeof saved[key] === "string") filters[key] = saved[key].slice(0, 12);
    }
  } catch {
    return defaultFilters();
  }
  return filters;
}

function persistFilters() {
  localStorage.setItem(FILTERS_KEY, JSON.stringify(filters));
}

function syncFilterControls() {
  document.getElementById("filterName").value = filters.name;
  document.querySelectorAll(".chip").forEach((chip) => {
    chip.setAttribute("aria-pressed", filters.players.includes(chip.dataset.id) ? "true" : "false");
  });
  for (const key of RANGE_FIELDS) {
    document.getElementById(key).value = filters[key];
  }
}

function gameCard(game) {
  const card = document.createElement("article");
  card.className = "game-card";

  const coverLink = document.createElement("a");
  coverLink.className = "cover-link";
  coverLink.href = game.url;
  coverLink.target = "_blank";
  coverLink.rel = "noopener noreferrer";
  coverLink.append(coverImage(game));

  const content = document.createElement("div");
  content.className = "game-content";

  const titleRow = document.createElement("div");
  titleRow.className = "title-row";
  const title = document.createElement("h2");
  title.textContent = game.name;
  titleRow.append(title);
  if (game.year) {
    const year = document.createElement("span");
    year.className = "year";
    year.textContent = String(game.year);
    titleRow.append(year);
  }

  const rating = document.createElement("p");
  rating.className = "rating-line";
  rating.textContent = ratingText(game);
  if (game.usersRated) {
    rating.title = `${formatInteger(game.usersRated)} arviota`;
  }

  const facts = document.createElement("ul");
  facts.className = "facts";
  [
    playerText(game),
    playtimeText(game),
    game.minAge ? `Ikä ${game.minAge}+` : null,
    game.weight != null ? `Vaikeus ${formatDecimal(game.weight)}` : null,
  ]
    .filter(Boolean)
    .forEach((text) => {
      const item = document.createElement("li");
      item.textContent = text;
      facts.append(item);
    });

  content.append(titleRow, rating);
  if (facts.childElementCount) content.append(facts);
  if (game.designers?.length) {
    const designers = document.createElement("p");
    designers.className = "designers";
    designers.textContent = game.designers.join(", ");
    content.append(designers);
  }
  if (game.description) {
    const description = document.createElement("p");
    description.className = "description";
    description.textContent = game.description;
    content.append(description);
  }
  if (game.categories?.length) {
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

  const howto = howtoQr(game);
  if (howto) content.append(howto);

  const actions = document.createElement("div");
  actions.className = "card-actions";
  const link = document.createElement("a");
  link.className = "bgg-link";
  link.href = game.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "BoardGameGeek";
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "remove-btn";
  remove.textContent = "Poista";
  remove.addEventListener("click", () => {
    games = games.filter((item) => item.id !== game.id);
    saveGames();
    renderCollection();
    setStatus(`${game.name} poistettiin kokoelmasta.`);
  });
  actions.append(link, remove);
  content.append(actions);
  card.append(coverLink, content);
  return card;
}

function howtoQr(game) {
  if (!game.howtoVideo || typeof QRCode === "undefined") return null;
  const wrap = document.createElement("div");
  wrap.className = "howto";
  const label = document.createElement("span");
  label.className = "howto-label";
  label.textContent = "Näin pelataan";
  const link = document.createElement("a");
  link.className = "howto-qr";
  link.href = game.howtoVideo;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.title = `${game.name}: näin pelataan`;
  link.setAttribute("aria-label", `${game.name}, avaa how to play -video`);
  wrap.append(label, link);
  try {
    new QRCode(link, {
      text: game.howtoVideo,
      width: 104,
      height: 104,
      colorDark: "#14120f",
      colorLight: "#f6f0e6",
      correctLevel: QRCode.CorrectLevel.M,
    });
  } catch {
    return null;
  }
  return wrap;
}

async function backfillHowtoVideos() {
  const missing = games.filter((game) => !("howtoVideo" in game));
  if (!missing.length) return;
  let changed = false;
  for (const game of missing) {
    try {
      game.howtoVideo = await loadHowtoVideoForGame(game.id);
    } catch {
      game.howtoVideo = null;
    }
    changed = true;
    renderCollection();
  }
  if (changed) saveGames();
}

function coverImage(game) {
  const src = game.image || game.thumbnail;
  if (!src) return fallbackMark(game.name, "cover-fallback");
  const image = document.createElement("img");
  image.className = "cover";
  image.alt = `${game.name}, pelilaatikon kansi`;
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

function ratingText(game) {
  const parts = [];
  if (game.rating != null) parts.push(`Arvosana ${formatDecimal(game.rating)}`);
  if (game.rank != null) parts.push(`sija ${formatInteger(game.rank)}`);
  return parts.join(" · ") || "Ei sijoitusta tai arvosanaa";
}

function playerText(game) {
  return rangeText(game.minPlayers, game.maxPlayers, "pelaaja", "pelaajaa");
}

function playtimeText(game) {
  return rangeText(game.minPlaytime, game.maxPlaytime, "min", "min");
}

function rangeText(min, max, singular, plural) {
  if (min && max && min !== max) return `${min}–${max} ${plural}`;
  const value = min || max;
  if (!value) return null;
  return `${value} ${value === 1 ? singular : plural}`;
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
      ? String(left).localeCompare(String(right), "fi", { sensitivity: "base" })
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
    case "rank":
      return game.rank;
    case "weight":
      return game.weight;
    case "players":
      return game.maxPlayers;
    case "playtime":
      return game.maxPlaytime ?? game.minPlaytime;
    default:
      return game.addedAt ?? 0;
  }
}

function updateSortButton() {
  const nameSort = sortKey === "name";
  sortDirBtn.textContent = nameSort
    ? sortDir === "asc"
      ? "A–Ö"
      : "Ö–A"
    : sortDir === "asc"
      ? "Nouseva"
      : "Laskeva";
  sortDirBtn.setAttribute(
    "aria-label",
    sortDir === "asc" ? "Lajittelusuunta nouseva" : "Lajittelusuunta laskeva"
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
    return data.filter((game) => game && game.id && game.name);
  } catch {
    return [];
  }
}

function saveGames() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(games));
}

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
}

function formatDecimal(value) {
  return new Intl.NumberFormat("fi-FI", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

function formatInteger(value) {
  return new Intl.NumberFormat("fi-FI", { maximumFractionDigits: 0 }).format(value);
}
