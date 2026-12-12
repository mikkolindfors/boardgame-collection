const ICONS = {
  players: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm0 2c-2.67 0-8 1.34-8 4v2h10v-2c0-1.35.7-2.53 1.76-3.45C10.67 13.2 9.2 13 8 13Zm8 0c-.29 0-.62.02-.97.05A5.2 5.2 0 0 1 17 18v2h7v-2c0-2.66-5.33-4-8-4Z"/></svg>`,
  playtime: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8Zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67Z"/></svg>`,
  age: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm-7 9a7 7 0 0 1 14 0Z"/><path fill="currentColor" d="M18.5 8.5h-2v-2h-1.5v2h-2V10h2v2H16.5v-2h2Z"/></svg>`,
  weight: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3a2 2 0 0 0-2 2v1.05A6 6 0 0 0 6.1 11l-1.8 7.3A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.9-2.7L18 11a6 6 0 0 0-3.9-4.95V5a2 2 0 0 0-2-2Zm0 2a.5.5 0 0 1 .5.5v1.1a6.1 6.1 0 0 0-1 0V5.5A.5.5 0 0 1 12 5Zm0 4a4 4 0 0 1 3.74 2.6L17.4 19H6.6l1.66-7.4A4 4 0 0 1 12 9Z"/></svg>`,
  rating: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 3.2 2.47 5.01 5.53.8-4 3.9.94 5.49L12 15.9l-4.94 2.6.94-5.49-4-3.9 5.53-.8Z"/></svg>`,
  year: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 2h2v2h6V2h2v2h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h3Zm13 8H4v10h16Zm0-2V6H4v2Z"/></svg>`,
  rank: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 21H3v-8h4Zm7 0h-4V3h4Zm7 0h-4V10h4Z"/></svg>`,
  designer: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25Zm17.71-10.04a1 1 0 0 0 0-1.41l-2.51-2.51a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75Z"/></svg>`,
  category: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m21.41 11.58-9-9A2 2 0 0 0 11 2H4a2 2 0 0 0-2 2v7a2 2 0 0 0 .59 1.41l9 9a2 2 0 0 0 2.82 0l7-7a2 2 0 0 0 0-2.83ZM5.5 7A1.5 1.5 0 1 1 7 5.5 1.5 1.5 0 0 1 5.5 7Z"/></svg>`,
  thumb: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9 21h9a2 2 0 0 0 1.93-1.47l2.12-7.5A1.5 1.5 0 0 0 20.6 10H14V5a3 3 0 0 0-3-3l-4 9v10Zm-6 0h4V10H3Z"/></svg>`,
  visitors: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm0 2c-2.67 0-8 1.34-8 4v2h10v-2c0-1.35.7-2.53 1.76-3.45C10.67 13.2 9.2 13 8 13Zm8 0c-.29 0-.62.02-.97.05A5.2 5.2 0 0 1 17 18v2h7v-2c0-2.66-5.33-4-8-4Z"/></svg>`,
};

function iconEl(name, className = "icon") {
  const span = document.createElement("span");
  span.className = className;
  span.dataset.icon = name;
  span.innerHTML = ICONS[name] || "";
  return span;
}

function factItem(iconName, text, className = "fact") {
  if (!text) return null;
  const item = document.createElement("li");
  item.className = className;
  item.dataset.fact = iconName;
  item.append(iconEl(iconName), document.createTextNode(text));
  return item;
}

function metaChip(iconName, text, className = "meta-chip") {
  if (!text) return null;
  const chip = document.createElement("span");
  chip.className = className;
  chip.dataset.fact = iconName;
  chip.append(iconEl(iconName), document.createTextNode(text));
  return chip;
}

function formatRangeValue(min, max) {
  if (min && max && min !== max) return `${min}–${max}`;
  return String(min || max || "");
}
