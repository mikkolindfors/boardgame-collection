const STATS_NAMESPACE = "mikkolindfors-boardgame-collection";
const STATS_API = "https://abacus.jasoncameron.dev";
const VISITOR_KEY = "bg-stats-visited";
const THUMB_KEY = "bg-stats-thumbed";

let thumbUps = null;
let thumbRemoves = null;
let visitorCount = null;
let statsBusy = false;

async function initSiteStats() {
  const thumbBtn = document.getElementById("thumbBtn");
  const thumbValue = document.getElementById("thumbCount");
  const visitorValue = document.getElementById("visitorCount");
  if (!thumbBtn || !thumbValue || !visitorValue) return;

  const alreadyThumbed = localStorage.getItem(THUMB_KEY) === "1";
  thumbBtn.dataset.thumbed = alreadyThumbed ? "1" : "0";
  thumbBtn.setAttribute("aria-pressed", alreadyThumbed ? "true" : "false");

  try {
    const [ups, removes, visitors] = await Promise.all([
      getCounter("thumbs"),
      getCounter("thumb-removes"),
      getCounter("visitors"),
    ]);
    thumbUps = ups;
    thumbRemoves = removes;
    visitorCount = visitors;
    renderStatCounts();

    if (localStorage.getItem(VISITOR_KEY) !== "1") {
      visitorCount = await hitCounter("visitors");
      localStorage.setItem(VISITOR_KEY, "1");
      renderStatCounts();
    }
  } catch {
    thumbValue.textContent = "–";
    visitorValue.textContent = "–";
  }

  refreshStatsLabels();
  thumbBtn.addEventListener("click", onThumbClick);
}

async function onThumbClick() {
  const thumbBtn = document.getElementById("thumbBtn");
  if (!thumbBtn || statsBusy) return;
  statsBusy = true;
  thumbBtn.disabled = true;
  const thumbed = localStorage.getItem(THUMB_KEY) === "1";
  try {
    if (thumbed) {
      thumbRemoves = await hitCounter("thumb-removes");
      localStorage.removeItem(THUMB_KEY);
      thumbBtn.dataset.thumbed = "0";
      thumbBtn.setAttribute("aria-pressed", "false");
    } else {
      thumbUps = await hitCounter("thumbs");
      localStorage.setItem(THUMB_KEY, "1");
      thumbBtn.dataset.thumbed = "1";
      thumbBtn.setAttribute("aria-pressed", "true");
    }
    renderStatCounts();
    refreshStatsLabels();
  } catch {
    /* keep previous state */
  } finally {
    thumbBtn.disabled = false;
    statsBusy = false;
  }
}

function visibleThumbCount() {
  const ups = Number(thumbUps) || 0;
  const removes = Number(thumbRemoves) || 0;
  return Math.max(0, ups - removes);
}

function renderStatCounts() {
  const thumbValue = document.getElementById("thumbCount");
  const visitorValue = document.getElementById("visitorCount");
  if (thumbValue) thumbValue.textContent = formatStatCount(visibleThumbCount());
  if (visitorValue) visitorValue.textContent = formatStatCount(visitorCount);
}

function refreshStatsLabels() {
  const thumbBtn = document.getElementById("thumbBtn");
  const visitorStat = document.getElementById("visitorStat");
  const thumbed = thumbBtn?.dataset.thumbed === "1";
  if (thumbBtn) {
    thumbBtn.title = t(thumbed ? "thumbGivenTitle" : "thumbTitle");
    thumbBtn.setAttribute(
      "aria-label",
      t(thumbed ? "thumbGivenAria" : "thumbAria", {
        count: formatStatCount(visibleThumbCount()),
      })
    );
  }
  if (visitorStat) {
    visitorStat.title = t("visitorsTitle");
    visitorStat.setAttribute(
      "aria-label",
      t("visitorsAria", { count: formatStatCount(visitorCount) })
    );
  }
}

function formatStatCount(value) {
  if (value == null || !Number.isFinite(Number(value))) return "–";
  return new Intl.NumberFormat(localeTag(), { maximumFractionDigits: 0 }).format(
    Number(value)
  );
}

async function getCounter(name) {
  const response = await fetch(`${STATS_API}/get/${STATS_NAMESPACE}/${name}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) return 0;
  if (!response.ok) throw new Error("statsFailed");
  const data = await response.json();
  return Number(data.value) || 0;
}

async function hitCounter(name) {
  const response = await fetch(`${STATS_API}/hit/${STATS_NAMESPACE}/${name}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("statsFailed");
  const data = await response.json();
  return Number(data.value) || 0;
}
