const BGG_PROXIES = [
  (url) => `https://cors.tools/${url}`,
  (url) => `https://proxy.cors.dev/${url}`,
];

async function fetchJson(url) {
  let lastError = null;
  for (const proxy of BGG_PROXIES) {
    try {
      const response = await fetch(proxy(url), { signal: AbortSignal.timeout(20000) });
      const contentType = response.headers.get("content-type") || "";
      if (!response.ok || !contentType.includes("json")) {
        lastError = new Error(`HTTP ${response.status}`);
        continue;
      }
      return await response.json();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("fetchGameFailed");
}

async function searchGames(query) {
  const url = `https://recommend.games/api/games/?search=${encodeURIComponent(query)}&limit=8`;
  const data = await fetchJson(url);
  return (data.results || []).slice(0, 8).flatMap((item) => {
    if (!item.bgg_id || !item.name) return [];
    return [
      {
        id: String(item.bgg_id),
        name: item.name,
        year: asYear(item.year),
        image: pickImage(item.image_url, true),
      },
    ];
  });
}

async function loadGame(id) {
  try {
    return await loadGeekdoGame(id);
  } catch (error) {
    try {
      return await loadRecommendGame(id);
    } catch {
      throw error;
    }
  }
}

async function loadGeekdoGame(id) {
  const thingUrl =
    "https://api.geekdo.com/api/geekitems?" +
    new URLSearchParams({ objectid: id, objecttype: "thing" });
  const statsUrl =
    "https://api.geekdo.com/api/dynamicinfo?" +
    new URLSearchParams({ objectid: id, objecttype: "thing" });
  const [thing, statsPayload] = await Promise.all([
    fetchJson(thingUrl),
    fetchJson(statsUrl).catch(() => ({})),
  ]);
  const item = thing.item || {};
  if (String(item.objectid || "") !== String(id) || !item.name) {
    throw new Error("gameNotFound");
  }
  const statsItem = statsPayload.item || {};
  const stats = statsItem.stats || {};
  const images = item.images || {};
  const links = item.links || {};
  const url = item.canonical_link || `https://boardgamegeek.com/boardgame/${id}`;
  return {
    id: String(id),
    name: item.name,
    year: asYear(item.yearpublished),
    image: item["imageurl@2x"] || item.imageurl || images.original || null,
    thumbnail: images.thumb || images.square || null,
    description: plainText(item.description || item.short_description),
    minPlayers: asInt(item.minplayers),
    maxPlayers: asInt(item.maxplayers),
    minPlaytime: asInt(item.minplaytime),
    maxPlaytime: asInt(item.maxplaytime),
    minAge: asInt(item.minage),
    rating: asFloat(stats.average),
    weight: asFloat(stats.avgweight),
    rank: boardgameRank(statsItem.rankinfo),
    usersRated: asInt(stats.usersrated),
    designers: linkNames(links, "boardgamedesigner", 3),
    categories: linkNames(links, "boardgamecategory", 5),
    howtoVideo: await resolveHowtoVideo(item),
    isExpansion: isExpansionItem(item, url),
    url,
  };
}

async function loadRecommendGame(id) {
  const [item, howtoVideo] = await Promise.all([
    fetchJson(`https://recommend.games/api/games/${encodeURIComponent(id)}/`),
    loadHowtoVideoForGame(id).catch(() => null),
  ]);
  if (!item || !item.name) throw new Error("gameNotFound");
  const url = item.url || `https://boardgamegeek.com/boardgame/${id}`;
  return {
    id: String(item.bgg_id || id),
    name: item.name,
    year: asYear(item.year),
    image: pickImage(item.image_url, false),
    thumbnail: pickImage(item.image_url, true),
    description: plainText(item.description),
    minPlayers: asInt(item.min_players),
    maxPlayers: asInt(item.max_players),
    minPlaytime: asInt(item.min_time),
    maxPlaytime: asInt(item.max_time),
    minAge: asInt(item.min_age),
    rating: asFloat(item.avg_rating),
    weight: asFloat(item.complexity),
    rank: asInt(item.bgg_rank),
    usersRated: asInt(item.num_votes),
    designers: (item.designer_name || []).slice(0, 3),
    categories: (item.category_name || []).slice(0, 5),
    howtoVideo,
    isExpansion: Boolean(item.is_expansion) || String(url).includes("/boardgameexpansion/"),
    url,
  };
}

function isExpansionItem(item, url) {
  const subtypes = item?.subtypes || [];
  if (subtypes.includes("boardgameexpansion")) return true;
  if (item?.subtype === "boardgameexpansion") return true;
  return String(url || item?.canonical_link || "").includes("/boardgameexpansion/");
}

async function loadHowtoVideoForGame(id) {
  const thing = await fetchJson(
    "https://api.geekdo.com/api/geekitems?" +
      new URLSearchParams({ objectid: id, objecttype: "thing" })
  );
  return resolveHowtoVideo(thing.item || {});
}

async function resolveHowtoVideo(item) {
  const videoId = item.howtoplay_videoid || item.instructional_videoid;
  if (!videoId) return null;
  try {
    const data = await fetchJson(`https://api.geekdo.com/api/video/${videoId}`);
    const host = data.video?.host;
    const externalId = data.video?.id;
    if (host === "youtube" && externalId) {
      return `https://www.youtube.com/watch?v=${encodeURIComponent(externalId)}`;
    }
    if (host === "vimeo" && externalId) {
      return `https://vimeo.com/${encodeURIComponent(externalId)}`;
    }
    return data.canonical_link || null;
  } catch {
    return null;
  }
}

function pickImage(urls, thumb) {
  if (typeof urls === "string") urls = [urls];
  urls = (urls || []).filter((url) => typeof url === "string" && url.startsWith("http"));
  if (!urls.length) return null;
  const markers = thumb
    ? ["__micro", "__small", "fit-in/200", "fit-in/246"]
    : ["__itemrep", "fit-in/246", "fit-in/300", "__original"];
  for (const marker of markers) {
    const match = urls.find((url) => url.includes(marker));
    if (match) return match;
  }
  return urls[0];
}

function linkNames(links, key, limit) {
  const names = [];
  for (const row of links[key] || []) {
    if (!row?.name) continue;
    names.push(row.name);
    if (names.length >= limit) break;
  }
  return names;
}

function boardgameRank(rankinfo) {
  const row = (rankinfo || []).find(
    (item) => item.rankobjecttype === "subtype" && item.browsesubtype === "boardgame"
  );
  return asInt(row?.rank);
}

function plainText(value) {
  if (!value) return "";
  return new DOMParser()
    .parseFromString(String(value), "text/html")
    .body.textContent.replace(/\s+/g, " ")
    .trim();
}

function asInt(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  return Math.trunc(number);
}

function asYear(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) return null;
  return Math.trunc(number);
}

function asFloat(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  return Math.round(number * 100) / 100;
}
