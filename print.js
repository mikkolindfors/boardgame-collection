const PRINT_COLS = 4;
const PRINT_ROWS = 4;
const PRINT_PER_PAGE = PRINT_COLS * PRINT_ROWS;

async function printCollectionCards(gameList) {
  const root = document.getElementById("printRoot");
  if (!root) return;
  root.replaceChildren();
  document.body.classList.add("is-printing");

  const chunks = chunkList(gameList, PRINT_PER_PAGE);
  for (const chunk of chunks) {
    const fronts = padCards(chunk, PRINT_PER_PAGE);
    root.append(buildPrintPage(fronts, "front"));
    root.append(buildPrintPage(reverseRows(fronts, PRINT_COLS), "back"));
  }

  await waitForPrintAssets(root);
  window.print();
}

function cleanupPrintRoot() {
  const root = document.getElementById("printRoot");
  if (root) root.replaceChildren();
  document.body.classList.remove("is-printing");
}

window.addEventListener("afterprint", cleanupPrintRoot);

function chunkList(items, size) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function padCards(items, size) {
  const padded = items.slice();
  while (padded.length < size) padded.push(null);
  return padded;
}

function reverseRows(items, cols) {
  const out = [];
  for (let i = 0; i < items.length; i += cols) {
    out.push(...items.slice(i, i + cols).reverse());
  }
  return out;
}

function buildPrintPage(cards, side) {
  const page = document.createElement("section");
  page.className = `print-page print-page--${side}`;
  cards.forEach((game) => {
    page.append(side === "front" ? printFrontCard(game) : printBackCard(game));
  });
  return page;
}

function printFrontCard(game) {
  const card = document.createElement("article");
  card.className = "print-card print-card--front";
  if (!game) {
    card.classList.add("print-card--empty");
    return card;
  }

  const cover = document.createElement("div");
  cover.className = "print-cover";
  const src = game.image || game.thumbnail;
  if (src) {
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    cover.append(img);
  } else {
    const mark = document.createElement("span");
    mark.className = "print-cover-fallback";
    mark.textContent = (game.name || "?").slice(0, 1).toUpperCase();
    cover.append(mark);
  }

  const body = document.createElement("div");
  body.className = "print-body";

  const name = document.createElement("h3");
  name.className = "print-name";
  name.textContent = game.name;

  const facts = document.createElement("ul");
  facts.className = "print-facts facts";
  [
    factItem("players", formatRangeValue(game.minPlayers, game.maxPlayers), "fact"),
    factItem("playtime", formatRangeValue(game.minPlaytime, game.maxPlaytime), "fact"),
    factItem("age", game.minAge ? `${game.minAge}+` : null, "fact"),
    factItem(
      "weight",
      game.weight != null ? printDecimal(game.weight) : null,
      "fact"
    ),
    factItem(
      "rating",
      game.rating != null ? printDecimal(game.rating) : null,
      "fact"
    ),
  ]
    .filter(Boolean)
    .forEach((item) => facts.append(item));

  body.append(name, facts);
  card.append(cover, body);
  return card;
}

function printBackCard(game) {
  const card = document.createElement("article");
  card.className = "print-card print-card--back";
  if (!game) {
    card.classList.add("print-card--empty");
    return card;
  }

  const accent = document.createElement("div");
  accent.className = "print-accent";
  card.append(accent);

  if (game.howtoVideo && typeof QRCode !== "undefined") {
    const qrWrap = document.createElement("div");
    qrWrap.className = "print-qr print-qr-corner";
    const qrTarget = document.createElement("div");
    qrWrap.append(qrTarget);
    try {
      new QRCode(qrTarget, {
        text: game.howtoVideo,
        width: 52,
        height: 52,
        colorDark: "#000000",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.M,
      });
      card.append(qrWrap);
      card.classList.add("has-qr");
    } catch {
      /* skip broken QR */
    }
  }

  const meta = document.createElement("div");
  meta.className = "print-meta-row";
  const year = metaChip("year", game.year ? String(game.year) : null, "fact");
  if (year) meta.append(year);
  if (meta.childElementCount) card.append(meta);

  if (game.designers?.length) {
    const designers = document.createElement("p");
    designers.className = "print-designers";
    designers.append(
      iconEl("designer"),
      document.createTextNode(game.designers.join(", "))
    );
    card.append(designers);
  }

  if (game.categories?.length) {
    const tags = document.createElement("div");
    tags.className = "print-tags";
    game.categories.forEach((category) => {
      const tag = document.createElement("span");
      tag.className = "print-tag";
      tag.append(iconEl("category"), document.createTextNode(category));
      tags.append(tag);
    });
    card.append(tags);
  }

  if (game.description) {
    const description = document.createElement("p");
    description.className = "print-description";
    description.textContent = game.description;
    card.append(description);
  }

  return card;
}

function printDecimal(value) {
  return new Intl.NumberFormat(localeTag(), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

function waitForPrintAssets(root) {
  const images = [...root.querySelectorAll("img")];
  return Promise.all(
    images.map(
      (img) =>
        new Promise((resolve) => {
          if (img.complete) {
            resolve();
            return;
          }
          img.addEventListener("load", resolve, { once: true });
          img.addEventListener("error", resolve, { once: true });
        })
    )
  ).then(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      })
  );
}
