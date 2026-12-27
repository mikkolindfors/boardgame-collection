const PRINT_COLS = 3;
const PRINT_ROWS = 3;
const PRINT_PER_PAGE = PRINT_COLS * PRINT_ROWS;
const A4_PX_W = 794;
const A4_PX_H = 1123;
const A4_MM_W = 210;
const A4_MM_H = 297;
const CARD_MM_W = 63.5;
const CARD_MM_H = 88.9;
const CARD_GAP_MM = 3;
const PX_PER_MM_X = A4_PX_W / A4_MM_W;
const PX_PER_MM_Y = A4_PX_H / A4_MM_H;

async function printCollectionCards(gameList) {
  const root = document.getElementById("printRoot");
  if (!root) return;
  cleanupPrintRoot();
  root.classList.add("print-layout");
  document.body.classList.add("is-printing");

  const chunks = chunkList(gameList, PRINT_PER_PAGE);
  const JsPDF = window.jspdf?.jsPDF;
  const canPdf = typeof html2canvas === "function" && typeof JsPDF === "function";

  if (!canPdf) {
    for (const chunk of chunks) {
      const fronts = padCards(chunk, PRINT_PER_PAGE);
      root.append(buildPrintPage(fronts, "front"));
      root.append(buildPrintPage(reverseRows(fronts, PRINT_COLS), "back"));
    }
    await waitForPrintAssets(root);
    window.print();
    return;
  }

  try {
    await downloadPrintPdfChunked(root, chunks, JsPDF);
    cleanupPrintRoot();
  } catch {
    root.replaceChildren();
    for (const chunk of chunks) {
      const fronts = padCards(chunk, PRINT_PER_PAGE);
      root.append(buildPrintPage(fronts, "front"));
      root.append(buildPrintPage(reverseRows(fronts, PRINT_COLS), "back"));
    }
    await waitForPrintAssets(root);
    window.print();
  }
}

async function downloadPrintPdfChunked(root, chunks, JsPDF) {
  document.body.classList.add("is-pdf-exporting");
  root.style.width = `${A4_PX_W}px`;

  const filename = `lautapelikokoelma-${new Date().toISOString().slice(0, 10)}.pdf`;
  const pdf = new JsPDF({
    unit: "mm",
    format: "a4",
    orientation: "portrait",
    compress: true,
  });
  let pdfPage = 0;

  for (const chunk of chunks) {
    root.replaceChildren();
    const fronts = padCards(chunk, PRINT_PER_PAGE);
    const frontPage = buildPrintPage(fronts, "front");
    const backPage = buildPrintPage(reverseRows(fronts, PRINT_COLS), "back");
    root.append(frontPage, backPage);
    proxyPrintImages(root);
    await waitForPrintAssets(root);
    sizePrintPages([frontPage, backPage]);
    await waitFrames(2);

    for (const page of [frontPage, backPage]) {
      const canvas = await html2canvas(page, {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: "#f3ebe0",
        logging: false,
        width: A4_PX_W,
        height: A4_PX_H,
        windowWidth: A4_PX_W,
        windowHeight: A4_PX_H,
        x: 0,
        y: 0,
        scrollX: 0,
        scrollY: 0,
      });
      if (pdfPage > 0) pdf.addPage("a4", "portrait");
      const img = canvas.toDataURL("image/jpeg", 0.92);
      pdf.addImage(img, "JPEG", 0, 0, A4_MM_W, A4_MM_H, undefined, "FAST");
      pdfPage += 1;
      page.remove();
    }
  }

  pdf.save(filename);
}

function sizePrintPages(pages) {
  const cardW = CARD_MM_W * PX_PER_MM_X;
  const cardH = CARD_MM_H * PX_PER_MM_Y;
  const gapX = CARD_GAP_MM * PX_PER_MM_X;
  const gapY = CARD_GAP_MM * PX_PER_MM_Y;
  for (const page of pages) {
    page.style.width = `${A4_PX_W}px`;
    page.style.height = `${A4_PX_H}px`;
    page.style.minHeight = `${A4_PX_H}px`;
    page.style.maxHeight = `${A4_PX_H}px`;
    page.style.padding = "0";
    page.style.gap = `${gapY}px ${gapX}px`;
    page.style.gridTemplateColumns = `repeat(${PRINT_COLS}, ${cardW}px)`;
    page.style.gridTemplateRows = `repeat(${PRINT_ROWS}, ${cardH}px)`;
    page.querySelectorAll(".print-card").forEach((card) => {
      card.style.width = `${cardW}px`;
      card.style.height = `${cardH}px`;
    });
  }
}

function proxyPrintImages(root) {
  root.querySelectorAll(".print-cover[data-cover-src]").forEach((cover) => {
    let src = cover.dataset.coverSrc;
    if (!src) return;
    if (!src.includes("wsrv.nl") && !src.includes("images.weserv.nl")) {
      src = `https://wsrv.nl/?url=${encodeURIComponent(src)}&n=-1`;
    }
    cover.dataset.coverSrc = src;
    cover.style.backgroundImage = `url("${cssUrl(src)}")`;
  });
}

function cssUrl(src) {
  return String(src).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function preloadImage(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve();
      return;
    }
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve();
    image.onerror = () => resolve();
    image.src = src;
  });
}

function cleanupPrintRoot() {
  const root = document.getElementById("printRoot");
  if (root) {
    root.replaceChildren();
    root.classList.remove("print-layout");
    root.style.width = "";
  }
  document.body.classList.remove("is-printing", "is-pdf-exporting");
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
    // background-size:contain — html2canvas ignores object-fit on <img>
    cover.dataset.coverSrc = src;
    cover.style.backgroundImage = `url("${cssUrl(src)}")`;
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

  const expansionValues =
    typeof expansionChangedValues === "function"
      ? expansionChangedValues(game)
      : { players: [], playtime: [], weight: [] };
  const facts = document.createElement("ul");
  facts.className = "print-facts facts";
  [
    factItem("players", formatRangeValue(game.minPlayers, game.maxPlayers), "fact"),
    ...expansionValues.players.map((value) =>
      markPrintExpansionMod(factItem("players", value, "fact"), true)
    ),
    factItem("playtime", formatRangeValue(game.minPlaytime, game.maxPlaytime), "fact"),
    ...expansionValues.playtime.map((value) =>
      markPrintExpansionMod(factItem("playtime", value, "fact"), true)
    ),
    factItem("age", game.minAge ? `${game.minAge}+` : null, "fact"),
    factItem(
      "weight",
      game.weight != null ? printDecimal(game.weight) : null,
      "fact"
    ),
    ...expansionValues.weight.map((value) =>
      markPrintExpansionMod(factItem("weight", printDecimal(value), "fact"), true)
    ),
    factItem(
      "rating",
      game.rating != null ? printDecimal(game.rating) : null,
      "fact"
    ),
    expansionFact(game),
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

  const header = document.createElement("div");
  header.className = "print-back-header";

  if (game.howtoVideo && typeof QRCode !== "undefined") {
    const qrWrap = document.createElement("div");
    qrWrap.className = "print-qr";
    const qrTarget = document.createElement("div");
    qrWrap.append(qrTarget);
    try {
      new QRCode(qrTarget, {
        text: game.howtoVideo,
        width: 180,
        height: 180,
        colorDark: "#000000",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.M,
      });
      header.append(qrWrap);
      card.classList.add("has-qr");
    } catch {
      /* skip broken QR */
    }
  }

  const side = document.createElement("div");
  side.className = "print-back-side";

  const year = factItem("year", game.year ? String(game.year) : null, "fact");
  if (year) {
    const yearFacts = document.createElement("ul");
    yearFacts.className = "print-facts facts";
    yearFacts.append(year);
    side.append(yearFacts);
  }

  if (game.designers?.length) {
    const designers = document.createElement("p");
    designers.className = "print-designers";
    designers.append(
      iconEl("designer"),
      document.createTextNode(game.designers.join(", "))
    );
    side.append(designers);
  }

  if (game.categories?.length) {
    const tags = document.createElement("div");
    tags.className = "print-tags";
    game.categories.slice(0, 4).forEach((category) => {
      const tag = document.createElement("span");
      tag.className = "print-tag";
      tag.title = category;
      tag.textContent = category;
      tags.append(tag);
    });
    side.append(tags);
  }

  if (side.childElementCount) header.append(side);
  if (header.childElementCount) card.append(header);

  if (game.description) {
    const description = document.createElement("p");
    description.className = "print-description";
    description.textContent = game.description;
    card.append(description);
  }

  return card;
}

function markPrintExpansionMod(element, changed) {
  if (!element || !changed) return element;
  element.classList.add("is-expansion-mod");
  return element;
}

function expansionFact(game) {
  const isExpansion =
    Boolean(game?.isExpansion) ||
    String(game?.url || "").includes("/boardgameexpansion/");
  if (!isExpansion) return null;
  const item = document.createElement("li");
  item.className = "fact";
  item.dataset.fact = "expansion";
  item.textContent = t("expansionBadge");
  return item;
}

function printDecimal(value) {
  return new Intl.NumberFormat(localeTag(), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

function waitForPrintAssets(root) {
  const images = [...root.querySelectorAll("img")];
  const covers = [...root.querySelectorAll(".print-cover[data-cover-src]")].map(
    (cover) => cover.dataset.coverSrc
  );
  return Promise.all([
    ...images.map(
      (img) =>
        new Promise((resolve) => {
          if (img.complete && img.naturalWidth) {
            resolve();
            return;
          }
          img.addEventListener("load", resolve, { once: true });
          img.addEventListener("error", resolve, { once: true });
        })
    ),
    ...covers.map((src) => preloadImage(src)),
  ]).then(() => waitFrames(2));
}

function waitFrames(count = 1) {
  return new Promise((resolve) => {
    const step = () => {
      if (count <= 1) {
        requestAnimationFrame(() => resolve());
        return;
      }
      count -= 1;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
