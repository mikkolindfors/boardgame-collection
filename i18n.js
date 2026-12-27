const LANG_KEY = "bg-lang";

const STRINGS = {
  fi: {
    documentTitle: "Lautapelikokoelmani",
    brand: "Lautapelikokoelmani",
    subtitle:
      "Kun pelikokoelma on kohtalainen tai suuri ja pelit ovat kaapissa piilossa, on vaikea muistaa, mitä pelejä omistaa ja mitä voi pelata sen hetkisellä porukalla. Pelikortit auttavat etsimään ja muistamaan, mitä kokoelmasta löytyy. Valmista ratkaisua tähän ei löytynyt, joten tein sen itse.",
    pdfTip:
      "Etsi peliä ja lisää se kokoelmaan. Tiedot täydentyvät BoardGameGeekistä. Voit hakea pelejä sivulla tai tulostaa pelikortit PDF-napilla. Kortit sopivat 66 × 93 mm suojiin. Korteilla voi pelata myös Timeline-peliä.",
    language: "Kieli",
    searchLabel: "Hae lautapeliä",
    searchAddLabel: "Hae ja lisää",
    searchPlaceholder: "Hae lautapeliä, esimerkiksi Wingspan",
    sortLabel: "Järjestä",
    sortAdded: "Lisäysajankohta",
    sortName: "Nimi",
    sortYear: "Julkaisuvuosi",
    sortRating: "Arvosana",
    sortWeight: "Vaikeustaso",
    sortPlayers: "Pelaajamäärä",
    sortPlaytime: "Peliaika",
    sortAsc: "Nouseva",
    sortDesc: "Laskeva",
    sortAscAria: "Lajittelusuunta nouseva",
    sortDescAria: "Lajittelusuunta laskeva",
    viewLabel: "Näkymä",
    viewCards: "Kortit",
    viewList: "Lista",
    filtersTitle: "Rajaa kokoelmaa",
    clearFilters: "Tyhjennä rajaukset",
    printPdf: "Lataa PDF",
    printEmpty: "Ei pelejä PDF:ään. Lisää pelejä tai kevennä rajauksia.",
    printPreparing: "Valmistellaan PDF:ää…",
    printHint:
      "PDF ladattu. Kaksipuolisessa tulostuksessa käytä kääntöä pitkältä sivulta.",
    filterName: "Nimi",
    filterNamePlaceholder: "Rajaa nimellä",
    players: "Pelaajat",
    playersHint:
      "Peli näytetään, jos se sopii valittuun määrään. Useampi valinta näyttää pelit, jotka sopivat johonkin niistä.",
    visibilityLabel: "Näkyvyys",
    hideExpansions: "Piilota lisäosat",
    hideExpansionsHint: "Kun valittuna, BGG-lisäosat eivät näy listalla.",
    saleFilterLabel: "Myynti",
    saleHide: "Piilota myynnissä",
    saleAll: "Näytä kaikki",
    saleOnly: "Vain myynnissä",
    saleFilterHint:
      "Myynnissä-merkityt piilotetaan oletuksena. Voit myös listata vain myynnissä olevat.",
    markForSale: "Merkitse myyntiin",
    forSaleOn: "Myynnissä",
    markedForSale: "{name} merkitty myyntiin.",
    unmarkedForSale: "{name} ei enää myynnissä.",
    expansionBadge: "Lisäosa",
    expansionModPlayers: "Lisäosa muuttaa pelaajamäärää",
    expansionModPlaytime: "Lisäosa muuttaa peliaikaa",
    expansionModWeight: "Lisäosa muuttaa vaikeustasoa",
    playtimeLegend: "Peliaika",
    weightLegend: "Vaikeustaso",
    ratingLegend: "Arvosana",
    playtimeMinAria: "Peliaika vähintään",
    playtimeMaxAria: "Peliaika enintään",
    weightMinAria: "Vaikeustaso vähintään",
    weightMaxAria: "Vaikeustaso enintään",
    ratingMinAria: "Arvosana vähintään",
    ratingMaxAria: "Arvosana enintään",
    playtimeRange: "{min}–{max} min",
    weightRange: "{min}–{max}",
    ratingRange: "{min}–{max}",
    transferTitle: "Siirrä kokoelmaa",
    transferHint:
      "Vie tiedosto yhdellä laitteella ja tuo se toisella, niin sama kokoelma toimii tietokoneella ja puhelimella.",
    exportJson: "Vie varmuuskopio",
    importJson: "Tuo varmuuskopio",
    exportBggCsv: "Vie BGG-CSV",
    importBggCsv: "Tuo BGG-CSV",
    bggTransferHint:
      "BGG-tuonti: lataa kokoelma BGG:stä (Collection → Download board games: owned) ja tuo CSV tähän. BGG-vienti tuottaa CSV:n, jonka voit syöttää BGG:n kokoelmatyökaluihin.",
    exportEmpty: "Kokoelma on tyhjä — ei vietävää.",
    exportDone: "Varmuuskopio ladattu.",
    exportBggDone: "BGG-CSV ladattu.",
    importBusy: "Tuonti on jo käynnissä…",
    importJsonDone: "Tuotiin {added} uutta, päivitettiin {updated}.",
    importBggStart: "Tuodaan BGG-kokoelmaa ({count} peliä)…",
    importBggProgress: "Tuodaan {current}/{total}…",
    importBggDone: "BGG-tuonti valmis: {added} uutta.",
    importNothing: "Ei uusia pelejä tuotavaksi.",
    importInvalid: "Tiedostoa ei voitu lukea.",
    importMissingObjectId: "CSV:stä puuttuu objectid-sarake.",
    savedNoteBefore: "Kokoelma tallentuu tähän selaimeen. Siirrä se laitteiden välillä viennillä. Pelitiedot:",
    savedNoteAfter: ".",
    privacyTitle: "Tietosuojaseloste",
    privacyLocal:
      "Pelikokoelma, kieli, järjestys, näkymä ja rajaukset tallentuvat vain tähän selaimeen. Niitä ei lähetetä sivun ylläpitäjälle.",
    privacySearch:
      "Kun haet tai lisäät pelejä, selaimesi ottaa yhteyden BoardGameGeekiin, recommend.gamesiin ja julkisiin välityspalveluihin. Kansikuvat ja alatunnisteen Powered by BGG -logo ladataan BoardGameGeekin kuvapalvelusta. Näissä yhteyksissä palvelut näkevät IP-osoitteesi.",
    privacyHost:
      "Sivu julkaistaan GitHub Pagesissa. GitHub voi käsitellä palvelimen lokitietoja, kuten IP-osoitetta. Sivulla ei ole kävijäseurantaa eikä mainoksia.",
    privacyClear:
      "Voit poistaa selaimeen tallennetut tiedot tyhjentämällä tämän sivuston tiedot selaimen asetuksista.",
    searching: "Haetaan…",
    searchFailed: "Haku epäonnistui. Yritä hetken päästä uudelleen.",
    noResults: "Ei tuloksia",
    addToCollection: "lisää kokoelmaan",
    alreadyInCollection: "{name} on jo kokoelmassa.",
    fetchingGame: "Haetaan pelin {name} tiedot…",
    addedToCollection: "{name} lisättiin kokoelmaan.",
    removedFromCollection: "{name} poistettiin kokoelmasta.",
    fetchGameFailed: "Pelin tietojen haku epäonnistui.",
    gameNotFound: "Peliä ei löytynyt BoardGameGeekistä",
    emptyCollection: "Kokoelma on tyhjä. Hae omistamasi peli yläpuolelta ja lisää se.",
    noMatches: "Yksikään peli ei sovi rajauksiin.",
    gameCountOne: "1 peli",
    gameCountMany: "{count} peliä",
    showingCount: "Näytetään {shown} / {total}",
    ratingLabel: "Arvosana {rating}",
    noRating: "Ei arvosanaa",
    votesTitle: "{count} arviota",
    ageLabel: "Ikä {age}+",
    weightLabel: "Vaikeus {weight}",
    playerOne: "pelaaja",
    playerMany: "pelaajaa",
    minutes: "min",
    howto: "Näin pelataan",
    howtoTitle: "{name}: näin pelataan",
    howtoAria: "{name}, avaa how to play -video",
    remove: "Poista",
    coverAlt: "{name}, pelilaatikon kansi",
    showMore: "Näytä lisää",
    showLess: "Näytä vähemmän",
  },
  en: {
    documentTitle: "My boardgame collection",
    brand: "My boardgame collection",
    subtitle:
      "When a collection is medium or large and the games sit hidden in a cupboard, it is hard to remember what you own and what you can play with the current group. Collection cards make it easy to browse and recall what is on the shelf. Nothing like this was readily available, so I built it myself.",
    pdfTip:
      "Search for a game and add it to your collection. Details are filled in from BoardGameGeek. You can search on the page or print game cards with the PDF button. The cards fit 66 × 93 mm sleeves. You can also play a Timeline game with the cards.",
    language: "Language",
    searchLabel: "Search for a board game",
    searchAddLabel: "Search and add",
    searchPlaceholder: "Search for a board game, for example Wingspan",
    sortLabel: "Sort",
    sortAdded: "Date added",
    sortName: "Name",
    sortYear: "Year published",
    sortRating: "Rating",
    sortWeight: "Complexity",
    sortPlayers: "Player count",
    sortPlaytime: "Play time",
    sortAsc: "Ascending",
    sortDesc: "Descending",
    sortAscAria: "Sort direction ascending",
    sortDescAria: "Sort direction descending",
    viewLabel: "View",
    viewCards: "Cards",
    viewList: "List",
    filtersTitle: "Filter collection",
    clearFilters: "Clear filters",
    printPdf: "Download PDF",
    printEmpty: "No games for the PDF. Add games or loosen the filters.",
    printPreparing: "Preparing PDF…",
    printHint: "PDF downloaded. For duplex printing, flip on the long edge.",
    filterName: "Name",
    filterNamePlaceholder: "Filter by name",
    players: "Players",
    playersHint:
      "A game is shown if it fits the selected player count. Multiple selections show games that fit any of them.",
    visibilityLabel: "Visibility",
    hideExpansions: "Hide expansions",
    hideExpansionsHint: "When selected, BGG expansions are hidden from the list.",
    saleFilterLabel: "For sale",
    saleHide: "Hide for-sale",
    saleAll: "Show all",
    saleOnly: "Only for sale",
    saleFilterHint:
      "Games marked for sale are hidden by default. You can also list only games for sale.",
    markForSale: "Mark for sale",
    forSaleOn: "For sale",
    markedForSale: "{name} marked for sale.",
    unmarkedForSale: "{name} is no longer for sale.",
    expansionBadge: "Expansion",
    expansionModPlayers: "An expansion changes the player count",
    expansionModPlaytime: "An expansion changes the play time",
    expansionModWeight: "An expansion changes the complexity",
    playtimeLegend: "Play time",
    weightLegend: "Complexity",
    ratingLegend: "Rating",
    playtimeMinAria: "Minimum play time",
    playtimeMaxAria: "Maximum play time",
    weightMinAria: "Minimum complexity",
    weightMaxAria: "Maximum complexity",
    ratingMinAria: "Minimum rating",
    ratingMaxAria: "Maximum rating",
    playtimeRange: "{min}–{max} min",
    weightRange: "{min}–{max}",
    ratingRange: "{min}–{max}",
    transferTitle: "Transfer collection",
    transferHint:
      "Export a file on one device and import it on another so the same collection works on computer and phone.",
    exportJson: "Export backup",
    importJson: "Import backup",
    exportBggCsv: "Export BGG CSV",
    importBggCsv: "Import BGG CSV",
    bggTransferHint:
      "BGG import: download your collection from BGG (Collection → Download board games: owned) and upload the CSV here. BGG export creates a CSV you can feed into BGG collection tools.",
    exportEmpty: "Collection is empty — nothing to export.",
    exportDone: "Backup downloaded.",
    exportBggDone: "BGG CSV downloaded.",
    importBusy: "An import is already in progress…",
    importJsonDone: "Imported {added} new, updated {updated}.",
    importBggStart: "Importing BGG collection ({count} games)…",
    importBggProgress: "Importing {current}/{total}…",
    importBggDone: "BGG import done: {added} new.",
    importNothing: "No new games to import.",
    importInvalid: "Could not read that file.",
    importMissingObjectId: "CSV is missing the objectid column.",
    savedNoteBefore: "Your collection is saved in this browser. Transfer it between devices with export. Game data:",
    savedNoteAfter: ".",
    privacyTitle: "Privacy notice",
    privacyLocal:
      "Your collection, language, sort order, view, and filters are stored only in this browser. They are not sent to the site owner.",
    privacySearch:
      "When you search for or add games, your browser contacts BoardGameGeek, recommend.games, and public proxy services. Cover images and the Powered by BGG logo in the footer are loaded from BoardGameGeek’s image service. Those services can see your IP address.",
    privacyHost:
      "The site is published on GitHub Pages. GitHub may process server log data such as IP addresses. The site has no visitor tracking and no ads.",
    privacyClear:
      "You can delete the data stored in this browser by clearing this site’s data in your browser settings.",
    searching: "Searching…",
    searchFailed: "Search failed. Please try again in a moment.",
    noResults: "No results",
    addToCollection: "add to collection",
    alreadyInCollection: "{name} is already in your collection.",
    fetchingGame: "Fetching details for {name}…",
    addedToCollection: "{name} was added to your collection.",
    removedFromCollection: "{name} was removed from your collection.",
    fetchGameFailed: "Could not fetch game details.",
    gameNotFound: "Game not found on BoardGameGeek",
    emptyCollection: "Your collection is empty. Search for a game you own above and add it.",
    noMatches: "No games match the current filters.",
    gameCountOne: "1 game",
    gameCountMany: "{count} games",
    showingCount: "Showing {shown} / {total}",
    ratingLabel: "Rating {rating}",
    noRating: "No rating",
    votesTitle: "{count} ratings",
    ageLabel: "Age {age}+",
    weightLabel: "Weight {weight}",
    playerOne: "player",
    playerMany: "players",
    minutes: "min",
    howto: "How to play",
    howtoTitle: "{name}: how to play",
    howtoAria: "{name}, open how to play video",
    remove: "Remove",
    coverAlt: "{name}, box cover",
    showMore: "Show more",
    showLess: "Show less",
  },
};

let lang = loadLang();

function loadLang() {
  const saved = localStorage.getItem(LANG_KEY);
  if (saved === "fi" || saved === "en") return saved;
  return String(navigator.language || "").toLowerCase().startsWith("fi") ? "fi" : "en";
}

function getLang() {
  return lang;
}

function localeTag() {
  return lang === "fi" ? "fi-FI" : "en-US";
}

function t(key, vars = {}) {
  const dictionary = STRINGS[lang] || STRINGS.fi;
  const fallback = STRINGS.fi[key];
  let text = dictionary[key] ?? fallback ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) =>
    vars[name] == null ? "" : String(vars[name])
  );
}

function setLang(next) {
  if (next !== "fi" && next !== "en") return;
  lang = next;
  localStorage.setItem(LANG_KEY, lang);
  document.documentElement.lang = lang;
  applyStaticTranslations();
}

function applyStaticTranslations() {
  document.title = t("documentTitle");
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    el.setAttribute("aria-label", t(el.dataset.i18nAria));
  });
  document.querySelectorAll("[data-i18n-option]").forEach((el) => {
    el.textContent = t(el.dataset.i18nOption);
  });
  document.querySelectorAll(".lang-btn").forEach((btn) => {
    const active = btn.dataset.lang === lang;
    btn.setAttribute("aria-pressed", active ? "true" : "false");
    btn.classList.toggle("active", active);
  });
}
