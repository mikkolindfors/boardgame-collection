const FETCH_TIMEOUT_MS = 12000;
const BGG_PROXIES = [
  (url) => `https://cors.tools/proxy?url=${encodeURIComponent(url)}`,
  (url) => `https://proxy.cors.dev/?url=${encodeURIComponent(url)}`,
  (url) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
  (url) => `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`,
];

async function fetchJson(url) {
  const errors = [];
  const controllers = BGG_PROXIES.map(() => new AbortController());
  const tasks = BGG_PROXIES.map(async (proxy, index) => {
    const timer = window.setTimeout(() => controllers[index].abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(proxy(url), {
        signal: controllers[index].signal,
        headers: { Accept: "application/json, text/plain, */*" },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = parseProxyJson(await response.text());
      controllers.forEach((controller, i) => {
        if (i !== index) controller.abort();
      });
      return data;
    } catch (error) {
      errors.push(error);
      throw error;
    } finally {
      window.clearTimeout(timer);
    }
  });

  try {
    return await Promise.any(tasks);
  } catch {
    throw errors[errors.length - 1] || new Error("fetchGameFailed");
  }
}

function parseProxyJson(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) throw new Error("emptyResponse");
  if (trimmed.startsWith("<") || trimmed.startsWith("<!")) {
    throw new Error("htmlInsteadOfJson");
  }
  const data = JSON.parse(trimmed);
  if (data && typeof data === "object" && typeof data.contents === "string") {
    const inner = data.contents.trim();
    if (!inner || inner.startsWith("<")) throw new Error("htmlInsteadOfJson");
    return JSON.parse(inner);
  }
  if (data && typeof data === "object" && data.error && !data.results && !data.items && !data.item) {
    throw new Error(String(data.error.message || data.error || "proxyError"));
  }
  return data;
}

async function searchGames(query, { onPartial } = {}) {
  const trimmed = String(query || "").trim();
  if (!trimmed) return [];

  const bggPromise = searchBggGames(trimmed).catch(() => []);
  const recommendPromise = searchRecommendGames(trimmed).catch(() => []);

  const bggResults = await bggPromise;
  if (bggResults.length && typeof onPartial === "function") {
    onPartial(bggResults.slice(0, 8));
  }

  const recommendResults = await recommendPromise;
  return mergeSearchResults(bggResults, recommendResults).slice(0, 8);
}

async function searchBggGames(query) {
  const url =
    "https://boardgamegeek.com/search/boardgame?" +
    new URLSearchParams({
      q: query,
      nosession: "1",
      showcount: "20",
    });
  const data = await fetchJson(url);
  return (data.items || []).flatMap((item) => {
    const id = String(item.objectid || item.id || "");
    const name = item.name || item.ordtitle;
    if (!id || !/^\d+$/.test(id) || !name) return [];
    return [
      {
        id,
        name: String(name),
        year: asYear(item.yearpublished),
        image: null,
      },
    ];
  });
}

async function searchRecommendGames(query) {
  const url =
    "https://recommend.games/api/games/?" +
    new URLSearchParams({ search: query, limit: "8" });
  const data = await fetchJson(url);
  return (data.results || []).flatMap((item) => {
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

function mergeSearchResults(primary, secondary) {
  const seen = new Map();
  const out = [];
  for (const list of [primary, secondary]) {
    for (const game of list) {
      if (!game?.id) continue;
      const existing = seen.get(game.id);
      if (existing) {
        if (!existing.image && game.image) existing.image = game.image;
        if (existing.year == null && game.year != null) existing.year = game.year;
        continue;
      }
      seen.set(game.id, game);
      out.push(game);
    }
  }
  return out;
}

async function enrichSearchImages(games) {
  const missing = games.filter((game) => !game.image).slice(0, 8);
  await Promise.all(
    missing.map(async (game) => {
      try {
        const item = await fetchJson(
          `https://recommend.games/api/games/${encodeURIComponent(game.id)}/`
        );
        game.image = pickImage(item.image_url, true);
        if (game.year == null) game.year = asYear(item.year);
      } catch {
        /* keep result without cover */
      }
    })
  );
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
    usersRated: asInt(stats.usersrated),
    designers: linkNames(links, "boardgamedesigner", 3),
    categories: linkNames(links, "boardgamecategory", 5),
    howtoVideo: await resolveHowtoVideo(item, id),
    howtoVideoVersion: HOWTO_VIDEO_VERSION,
    isExpansion: isExpansionItem(item, url),
    expandsIds: expandsIdsFromItem(item),
    expandsIdsVersion: EXPANDS_IDS_VERSION,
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
  const game = {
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
    usersRated: asInt(item.num_votes),
    designers: (item.designer_name || []).slice(0, 3),
    categories: (item.category_name || []).slice(0, 5),
    howtoVideo,
    howtoVideoVersion: HOWTO_VIDEO_VERSION,
    isExpansion: Boolean(item.is_expansion) || String(url).includes("/boardgameexpansion/"),
    url,
  };
  try {
    game.expandsIds = await loadExpandsIds(id);
    game.expandsIdsVersion = EXPANDS_IDS_VERSION;
    if (game.expandsIds.length) game.isExpansion = true;
  } catch {
    /* retry later if parent links are missing */
  }
  return game;
}

function expandsIdsFromItem(item) {
  return (item?.links?.expandsboardgame || [])
    .map((link) => String(link?.objectid || ""))
    .filter((id) => /^\d+$/.test(id));
}

async function loadExpandsIds(id) {
  const thing = await fetchJson(
    "https://api.geekdo.com/api/geekitems?" +
      new URLSearchParams({ objectid: id, objecttype: "thing" })
  );
  const item = thing.item || {};
  if (String(item.objectid || "") !== String(id) || !item.name) {
    throw new Error("gameNotFound");
  }
  return expandsIdsFromItem(item);
}

function isExpansionItem(item, url) {
  const subtypes = item?.subtypes || [];
  if (subtypes.includes("boardgameexpansion")) return true;
  if (item?.subtype === "boardgameexpansion") return true;
  return String(url || item?.canonical_link || "").includes("/boardgameexpansion/");
}

const HOWTO_VIDEO_VERSION = 2;
const EXPANDS_IDS_VERSION = 1;
const HOWTO_TITLE_RE =
  /how\s*to\s*play|learn\s*to\s*play|rules?\s*(overview|explained|explanation|teach)|tutorial|nutshell|regelerkl[aä]r|säännöt|ohje/i;

async function loadHowtoVideoForGame(id) {
  const thing = await fetchJson(
    "https://api.geekdo.com/api/geekitems?" +
      new URLSearchParams({ objectid: id, objecttype: "thing" })
  );
  return resolveHowtoVideo(thing.item || {}, id);
}

async function resolveHowtoVideo(item, id) {
  const videoId = item.howtoplay_videoid || item.instructional_videoid;
  if (videoId) {
    const official = await resolveVideoById(videoId);
    if (official) return official;
  }
  return findInstructionalVideo(id || item.objectid || item.id);
}

async function resolveVideoById(videoId) {
  try {
    const data = await fetchJson(`https://api.geekdo.com/api/video/${videoId}`);
    return externalVideoUrl(data.video?.host, data.video?.id) || data.canonical_link || null;
  } catch {
    return null;
  }
}

async function findInstructionalVideo(id) {
  if (!id) return null;
  try {
    const data = await fetchJson(
      "https://api.geekdo.com/api/video?" +
        new URLSearchParams({
          nosession: "1",
          objectid: String(id),
          objecttype: "thing",
          gallery: "instructional",
          sort: "hot",
          showcount: "25",
          pageid: "1",
        })
    );
    const pick = pickBestHowtoVideo(data.videos || []);
    return pick ? externalVideoUrl(pick.videohost, pick.extvideoid) : null;
  } catch {
    return null;
  }
}

function pickBestHowtoVideo(videos) {
  let best = null;
  let bestScore = -Infinity;
  videos.forEach((video, index) => {
    if (!externalVideoUrl(video.videohost, video.extvideoid)) return;
    const score = scoreHowtoVideo(video, index);
    if (score > bestScore) {
      best = video;
      bestScore = score;
    }
  });
  return best;
}

function scoreHowtoVideo(video, index) {
  const seconds = parseIsoDuration(video.duration);
  const title = String(video.title || "");
  let score = 40 - Math.min(index, 20);
  if (String(video.featured) === "1") score += 80;
  if (HOWTO_TITLE_RE.test(title)) score += 60;
  if (/playthrough|full\s*play|let'?s\s*play|impression|review/i.test(title)) score -= 40;
  if (video.videohost === "youtube") score += 10;
  if (seconds != null) {
    if (seconds <= 20 * 60) score += 40;
    else if (seconds <= 40 * 60) score += 20;
    else if (seconds >= 90 * 60) score -= 50;
  }
  const recommends = Number(video.numrecommend);
  if (Number.isFinite(recommends)) score += Math.min(recommends, 100) / 5;
  return score;
}

function parseIsoDuration(value) {
  if (!value || typeof value !== "string") return null;
  const match = value.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return null;
  return (Number(match[1]) || 0) * 3600 + (Number(match[2]) || 0) * 60 + (Number(match[3]) || 0);
}

function externalVideoUrl(host, externalId) {
  if (!externalId) return null;
  if (host === "youtube") return `https://www.youtube.com/watch?v=${encodeURIComponent(externalId)}`;
  if (host === "vimeo") return `https://vimeo.com/${encodeURIComponent(externalId)}`;
  return null;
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
