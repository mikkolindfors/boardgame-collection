const APP_EXPORT_VERSION = 1;

function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function exportAppJson(games) {
  const payload = {
    version: APP_EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    games,
  };
  downloadText(
    `lautapelikokoelma-${dateStamp()}.json`,
    JSON.stringify(payload, null, 2),
    "application/json"
  );
}

function exportBggCsv(games) {
  const header = "objectid,objectname,yearpublished,own";
  const lines = games.map((game) =>
    [
      csvField(game.id),
      csvField(game.name || ""),
      csvField(game.year == null ? "" : game.year),
      "1",
    ].join(",")
  );
  downloadText(
    `bgg-collection-${dateStamp()}.csv`,
    `${header}\n${lines.join("\n")}\n`,
    "text/csv;charset=utf-8"
  );
}

function csvField(value) {
  const text = String(value ?? "");
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function dateStamp() {
  return new Date().toISOString().slice(0, 10);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const input = String(text).replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    const next = input[i + 1];
    if (quoted) {
      if (char === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field.length || row.length) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows.filter((item) => item.some((cell) => String(cell).trim() !== ""));
}

function parseAppExport(text) {
  const data = JSON.parse(text);
  const list = Array.isArray(data) ? data : data.games;
  if (!Array.isArray(list)) throw new Error("importInvalid");
  return list
    .filter((game) => game && game.id && game.name)
    .map((game) => {
      const next = {
        ...game,
        id: String(game.id),
        forSale: Boolean(game.forSale),
        addedAt: game.addedAt || Date.now(),
      };
      if ("isExpansion" in game) {
        next.isExpansion =
          Boolean(game.isExpansion) ||
          String(game.url || "").includes("/boardgameexpansion/");
      } else if (String(game.url || "").includes("/boardgameexpansion/")) {
        next.isExpansion = true;
      }
      return next;
    });
}

function parseBggCsvIds(text) {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error("importInvalid");
  const header = rows[0].map((cell) => String(cell).trim().toLowerCase());
  const idIdx = header.indexOf("objectid");
  if (idIdx < 0) throw new Error("importMissingObjectId");
  const ownIdx = header.indexOf("own");
  const ids = [];
  const seen = new Set();
  for (const row of rows.slice(1)) {
    if (ownIdx >= 0 && String(row[ownIdx] ?? "").trim() !== "1") continue;
    const id = String(row[idIdx] ?? "").trim();
    if (!/^\d{1,10}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

async function mergeImportedGames(existing, incoming, { keepLocalSale = false } = {}) {
  const byId = new Map(existing.map((game) => [String(game.id), game]));
  let added = 0;
  let updated = 0;
  for (const game of incoming) {
    const id = String(game.id);
    if (byId.has(id)) {
      const prev = byId.get(id);
      const next = { ...prev, ...game, id };
      if (keepLocalSale) next.forSale = Boolean(prev.forSale);
      else next.forSale = Boolean(game.forSale);
      byId.set(id, next);
      updated += 1;
    } else {
      byId.set(id, { ...game, forSale: Boolean(game.forSale) });
      added += 1;
    }
  }
  return {
    games: [...byId.values()],
    added,
    updated,
  };
}

async function fetchGamesByIds(ids, onProgress) {
  const fetched = [];
  for (let i = 0; i < ids.length; i += 1) {
    const id = ids[i];
    onProgress?.(i + 1, ids.length, id);
    try {
      const game = await loadGame(id);
      fetched.push({ ...game, id: String(id), forSale: false, addedAt: Date.now() });
    } catch {
      /* skip failed ids */
    }
    if (i < ids.length - 1) await wait(350);
  }
  return fetched;
}

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("importInvalid"));
    reader.readAsText(file);
  });
}
