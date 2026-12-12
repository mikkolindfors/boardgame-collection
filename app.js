const searchInput = document.getElementById("searchInput");
const suggestions = document.getElementById("suggestions");
const collection = document.getElementById("collection");
const countEl = document.getElementById("count");
const statusEl = document.getElementById("status");
const sortKeyEl = document.getElementById("sortKey");
const sortDirBtn = document.getElementById("sortDir");

const STORAGE_KEY = "boardgames";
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
let sortKey = validSortKey(localStorage.getItem("bg-sort-key"));
let sortDir = localStorage.getItem("bg-sort-dir") === "asc" ? "asc" : "desc";
let results = [];
let activeIndex = -1;
let searchTimer = 0;
let searchSerial = 0;

sortKeyEl.value = sortKey;
updateSortButton();
renderCollection();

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
    const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    const payload = await response.json().catch(() => ({}));
    if (serial !== searchSerial || searchInput.value.trim() !== query) return;
    if (!response.ok) throw new Error(payload.error || "Haku epäonnistui");
    results = Array.isArray(payload) ? payload : [];
    activeIndex = results.length ? 0 : -1;
    renderSuggestions();
  } catch (error) {
    if (serial !== searchSerial) return;
    const offline = error instanceof TypeError;
    showSuggestionMessage(
      offline
        ? "Haku ei onnistu. Käynnistä sivu komennolla python3 server.py"
        : "Haku epäonnistui. Yritä uudelleen."
    );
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
    const owned = games.some((item) => item.id === String(game.id));
    const button = document.createElement("button");
    button.type = "button";
    button.className = "suggestion";
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", index === activeIndex ? "true" : "false");
    if (index === activeIndex) button.classList.add("active");
    button.append(thumb(game), suggestionCopy(game, owned));
    button.addEventListener("click", () => addGame(game));
    suggestions.append(button);
  });
}

function suggestionCopy(game, owned) {
  const copy = document.createElement("span");
  copy.className = "suggestion-copy";
  const name = document.createElement("span");
  name.className = "suggestion-name";
  name.textContent = game.name;
  const meta = document.createElement("span");
  meta.className = "suggestion-year";
  meta.textContent = [game.year, owned ? "jo kokoelmassa" : "lisää kokoelmaan"]
    .filter(Boolean)
    .join(" · ");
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
    const response = await fetch(`/api/game/${encodeURIComponent(id)}`);
    const game = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(game.error || "Pelin tietojen haku epäonnistui");
    games.push({ ...game, id, addedAt: Date.now() });
    saveGames();
    renderCollection();
    setStatus(`${game.name} lisättiin kokoelmaan.`);
  } catch (error) {
    setStatus(error.message || "Pelin tietojen haku epäonnistui.", true);
  }
}

function renderCollection() {
  const sorted = games.slice().sort(compareGames);
  countEl.textContent = games.length === 1 ? "1 peli" : `${games.length} peliä`;
  collection.replaceChildren();
  if (!sorted.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "Kokoelma on tyhjä. Hae omistamasi peli yläpuolelta ja lisää se.";
    collection.append(empty);
    return;
  }
  sorted.forEach((game) => collection.append(gameCard(game)));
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
