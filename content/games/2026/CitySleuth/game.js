(() => {
  "use strict";

  const COUNTRIES_META = window.COUNTRIES_META || {};
  const CAPITALS_DATA = window.CAPITALS_DATA || [];
  const URBAN_AREAS_DATA = window.URBAN_AREAS_DATA || [];
  const COUNTRY_BORDERS = window.COUNTRY_BORDERS || {};
  const RIVER_PATHS = window.RIVER_PATHS || {};
  const RIVER_PATHS_HR = window.RIVER_PATHS_HR || {};
  const WATER_POLYGONS = window.WATER_POLYGONS || {};
  const WATER_POLYGONS_HR = new Set(window.WATER_POLYGONS_HR || []);
  const PARK_POLYGONS = window.PARK_POLYGONS || {};
  const ALL_URBAN_AREAS = (window.ALL_URBAN_AREAS || []).map(([city, country, lat, lng, urbanPop]) => ({
    city,
    country,
    lat,
    lng,
    urbanPop,
  }));

  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // Global urban pool: strictly the 652 world urban agglomerations >= 1M (never pulls from CAPITALS_DATA)
  const GLOBAL_URBAN_POOL = ALL_URBAN_AREAS;

  // Lookup capital coordinate per country for adjacent/closest country markers
  const CAPITAL_BY_COUNTRY = {};
  for (const c of CAPITALS_DATA) {
    CAPITAL_BY_COUNTRY[c.country] = c;
  }
  const taipeiEntry = URBAN_AREAS_DATA.find((u) => u.country === "Taiwan");
  if (taipeiEntry) CAPITAL_BY_COUNTRY["Taiwan"] = taipeiEntry;

  const DIFF_LIMITS = {
    easiest: 10,
    easy: 25,
    medium: 50,
    hard: 100,
    extreme: 999,
  };

  const ZOOM_STEPS = [
    { z: 18, label: "Rooftop View" },
    { z: 16, label: "Block View" },
    { z: 14, label: "Neighborhood View" },
    { z: 12, label: "District View" },
    { z: 10, label: "City View" },
    { z: 8, label: "Metro View" },
    { z: 7, label: "Region View" },
    { z: 6, label: "Country View" },
    { z: 5, label: "Subcontinent View" },
    { z: 4, label: "Continent View" },
  ];

  // All 24 hints matching the game specification
  const HINTS = [
    // Map & Distance (7)
    { id: "zoom_out", cat: "map", icon: "🔍", title: "Increase Max Zoom Out", sub: "Unlock zooming further out on the satellite map", repeatable: true },
    { id: "largest_park", cat: "map", icon: "🌳", title: "Largest Unnamed Park (Sat + Photo)", sub: "Jump 3s sat → 5s photo → 3s sat & label next largest park on map", repeatable: true },
    { id: "monument", cat: "map", icon: "🏛️", title: "National Monument (Sat + Photo)", sub: "3s satellite → 5s photo → 3s satellite view of the national monument", repeatable: false },
    { id: "city_landmark", cat: "map", icon: "🗼", title: "City Landmark (Sat + Photo)", sub: "3s satellite → 5s photo → 3s satellite view of a city landmark", repeatable: true },
    { id: "water", cat: "map", icon: "🌊", title: "Nearest Major Body of Water", sub: "Next undisclosed water body & distance from city center", repeatable: true },
    { id: "adjacent_country", cat: "map", icon: "🧭", title: "Adjacent / Closest Country", sub: "Next bordering country (or closest if island/no borders)", repeatable: true },
    { id: "larger_urban", cat: "map", icon: "📍", title: "Closest Larger Urban Area", sub: "Next closest city with a larger urban area population", repeatable: true },

    // Culture & People (9)
    { id: "local_clock", cat: "people", icon: "🕒", title: "Enable Local Time Clock", sub: "Display a live ticking clock in the city's local time zone", repeatable: false },
    { id: "flag_flash", cat: "people", icon: "🚩", title: "National Flag Flash (5s)", sub: "Flash an image of the national flag for 5 seconds", repeatable: false },
    { id: "bill_flash", cat: "people", icon: "💵", title: "Currency Bill Photo (5s)", sub: "Flash a photo of the most common currency bill for 5 seconds", repeatable: false },
    { id: "anthem", cat: "people", icon: "🎵", title: "National Anthem Lyrics", sub: "Translated to English with [city name]/[country name] redacted", repeatable: false },
    { id: "animal_bird", cat: "people", icon: "🦁", title: "National Animal & Bird (5s)", sub: "Names & 5s side-by-side photos of the national animal and bird", repeatable: false },
    { id: "dish", cat: "people", icon: "🍜", title: "Local Dish, Meat & Veg (5s)", sub: "Signature local dish (5s photo) + most eaten meat & vegetable", repeatable: false },
    { id: "languages", cat: "people", icon: "🗣️", title: "Top Languages Spoken (5s Sign)", sub: "Primary languages spoken + 5s local 'Main Street' sign", repeatable: false },
    { id: "religions", cat: "people", icon: "🕊️", title: "Religion Demographics", sub: "Religious breakdown of the city", repeatable: false },
    { id: "sports", cat: "people", icon: "⚽", title: "Top 5 Spectator Sports", sub: "Top 5 sports and relative popularity", repeatable: false },

    // Stats & Economy (5)
    { id: "population", cat: "economy", icon: "🏙️", title: "Population (City & Country)", sub: "City proper, urban area, and total national population", repeatable: false },
    { id: "rent_2bed", cat: "economy", icon: "🏠", title: "Avg 2-Bed Apt Rent in City (USD)", sub: "Average monthly rent for a 2-bedroom apartment in this city (USD)", repeatable: false },
    { id: "gdp", cat: "economy", icon: "💰", title: "GDP / Capita (Country & City)", sub: "National and city GDP per capita in USD", repeatable: false },
    { id: "trade", cat: "economy", icon: "🚢", title: "Exports & Imports (Country & City)", sub: "Major national and city exports and imports", repeatable: false },
    { id: "leaders", cat: "economy", icon: "👑", title: "National & City Leaders (5s)", sub: "Names & 5s photos of the national leader and city mayor", repeatable: false },

    // Geography & History (3)
    { id: "climate", cat: "geo", icon: "☀️", title: "Climate of City", sub: "Climate zone, highs/lows & rainfall", repeatable: false },
    { id: "plug", cat: "geo", icon: "🔌", title: "Electrical Plug & Voltage", sub: "Plug socket types and voltage/frequency", repeatable: false },
    { id: "founded", cat: "geo", icon: "📜", title: "Dates Country & City Formed", sub: "Founding dates for both the country and the city", repeatable: false },
  ];

  const state = {
    mode: "capitals", // "capitals" | "urban"
    difficulty: "easiest", // "easiest" | "easy" | "medium" | "hard" | "extreme"
    guessOrder: "before", // "before" | "after"
    maxGuesses: 0, // 1 | 2 | 3 | 0 (unlimited) per player per round
    pool: [],
    target: null,
    targetMeta: null,
    currentPlayer: "A",
    phase: "SETUP", // "SETUP" | "ACTIVE" | "GAME_OVER"
    guessedThisTurn: false,
    hintPickedThisTurn: false,
    wrongGuessesByPlayer: { A: 0, B: 0 },
    playerNames: { A: "Player A", B: "Player B" },
    playerNamed: { A: false, B: false },
    turn: 1,
    scores: { A: 0, B: 0 },
    zoomIdx: 0,
    clockOn: false,
    usedHints: {},
    wrongIds: new Set(),
    clues: [],
    adjacentCountryOrder: [],
    largerUrbanOrder: [],
    compassBadges: [],
    activeCat: "all",
    search: "",
    lastTargetId: null,
    winner: null,
    jumpActive: false,
    jumpLabel: "",
  };

  const dom = {
    turnBanner: document.getElementById("turn-banner"),
    turnBadge: document.getElementById("turn-badge"),
    turnInstruction: document.getElementById("turn-instruction"),
    btnEndTurn: document.getElementById("btn-end-turn"),
    modeSelect: document.getElementById("mode-select"),
    diffSelect: document.getElementById("diff-select"),
    optExtreme: document.getElementById("opt-extreme"),
    guessOrderToggle: document.getElementById("guess-order-toggle"),
    maxGuessesSelect: document.getElementById("max-guesses-select"),
    pillScoreA: document.getElementById("pill-score-a"),
    pillScoreB: document.getElementById("pill-score-b"),
    nameA: document.getElementById("name-a"),
    nameB: document.getElementById("name-b"),
    scoreA: document.getElementById("score-a"),
    scoreB: document.getElementById("score-b"),
    guessesA: document.getElementById("guesses-a"),
    guessesB: document.getElementById("guesses-b"),
    btnFullscreen: document.getElementById("btn-fullscreen"),
    btnRules: document.getElementById("btn-rules"),
    btnNew: document.getElementById("btn-new"),
    panelAnswers: document.getElementById("panel-answers"),
    answersSubtitle: document.getElementById("answers-subtitle"),
    answersCount: document.getElementById("answers-count"),
    searchInput: document.getElementById("search-input"),
    searchClear: document.getElementById("search-clear"),
    answersList: document.getElementById("answers-list"),
    zoomPill: document.getElementById("zoom-pill"),
    clockPill: document.getElementById("clock-pill"),
    compassBadges: document.getElementById("map-compass-badges"),
    toast: document.getElementById("toast"),
    monumentBanner: document.getElementById("monument-banner"),
    monumentBannerText: document.getElementById("monument-banner-text"),
    monumentCountdown: document.getElementById("monument-countdown"),
    flashOverlay: document.getElementById("flash-overlay"),
    flashTitle: document.getElementById("flash-title"),
    flashCountdown: document.getElementById("flash-countdown"),
    flashStage: document.getElementById("flash-stage"),
    flashBar: document.getElementById("flash-bar"),
    startOverlay: document.getElementById("start-overlay"),
    startSettingsSummary: document.getElementById("start-settings-summary"),
    winOverlay: document.getElementById("win-overlay"),
    winTitle: document.getElementById("win-title"),
    winCity: document.getElementById("win-city"),
    winStats: document.getElementById("win-stats"),
    btnInspectMap: document.getElementById("btn-inspect-map"),
    btnPlayAgain: document.getElementById("btn-play-again"),
    cluesCount: document.getElementById("clues-count"),
    cluesFeed: document.getElementById("clues-feed"),
    panelHints: document.getElementById("panel-hints"),
    hintsSubtitle: document.getElementById("hints-subtitle"),
    roundChip: document.getElementById("round-chip"),
    hintsList: document.getElementById("hints-list"),
    hintTabs: Array.from(document.querySelectorAll(".hint-tab")),
    rulesModal: document.getElementById("rules-modal"),
    btnCloseRules: document.getElementById("btn-close-rules"),
    btnRulesOk: document.getElementById("btn-rules-ok"),
    popupHandoffOverlay: document.getElementById("popup-handoff-overlay"),
    btnResumeHere: document.getElementById("btn-resume-here"),
    nameModal: document.getElementById("name-modal"),
    nameModalForm: document.getElementById("name-modal-form"),
    nameModalBadge: document.getElementById("name-modal-badge"),
    nameModalTitle: document.getElementById("name-modal-title"),
    nameModalSub: document.getElementById("name-modal-sub"),
    nameModalInput: document.getElementById("name-modal-input"),
    btnNameSave: document.getElementById("btn-name-save"),
    confirmResetModal: document.getElementById("confirm-reset-modal"),
    confirmResetMsg: document.getElementById("confirm-reset-msg"),
    btnConfirmCancel: document.getElementById("btn-confirm-cancel"),
    btnConfirmOk: document.getElementById("btn-confirm-ok"),
  };

  let map = null;
  let imageryLayer = null;
  let winLabelsLayer = null;
  let overlayGroup = null;
  let jumpGroup = null;
  let waterLodLayers = [];

  let toastTimer = null;
  let jumpTimer = null;
  let jumpTick = null;
  let jumpReturnView = null;
  let flashTimer = null;
  let flashTick = null;
  let flashOnDone = null;
  let pendingClueFlush = null;
  let clockInterval = null;

  function flushPendingClue() {
    if (typeof pendingClueFlush === "function") {
      const fn = pendingClueFlush;
      pendingClueFlush = null;
      fn();
    }
  }

  function clearActiveTimers(dropPendingClue = true) {
    clearTimeout(jumpTimer);
    clearInterval(jumpTick);
    clearTimeout(flashTimer);
    clearInterval(flashTick);
    clearInterval(clockInterval);
    flashOnDone = null;
    if (dropPendingClue) {
      pendingClueFlush = null;
    } else {
      flushPendingClue();
    }
    state.jumpActive = false;
    state.jumpLabel = "";
    jumpReturnView = null;
    dom.monumentBanner.classList.add("hidden");
    dom.flashOverlay.classList.add("hidden");
    if (jumpGroup) jumpGroup.clearLayers();
  }

  function initMap() {
    map = L.map("map", {
      center: [20, 0],
      zoom: 18,
      minZoom: 18,
      maxZoom: 19,
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      boxZoom: false,
      touchZoom: true,
      keyboard: false,
      dragging: true,
      maxBoundsViscosity: 1.0,
    });

    L.control.zoom({ position: "topright" }).addTo(map);

    imageryLayer = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      {
        maxNativeZoom: 17,
        maxZoom: 19,
        attribution: "Imagery &copy; Esri",
      }
    ).addTo(map);

    winLabelsLayer = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
      {
        maxNativeZoom: 17,
        maxZoom: 19,
        opacity: 0.9,
      }
    );

    overlayGroup = L.layerGroup().addTo(map);
    jumpGroup = L.layerGroup().addTo(map);

    map.on("zoomend", () => {
      renderMapHud();
      applyWaterZoomLOD();
      scheduleMapSync();
    });
    map.on("moveend", () => {
      scheduleMapSync();
    });

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => {
        map.invalidateSize({ pan: false });
      });
      ro.observe(document.getElementById("map"));
    }
  }

  function updateMapBounds(lat, lng, z) {
    const delta =
      z >= 18 ? 0.0014 :
      z >= 16 ? 0.0045 :
      z >= 14 ? 0.016 :
      z >= 12 ? 0.06 :
      z >= 10 ? 0.25 :
      z >= 8 ? 1.1 :
      z >= 7 ? 2.2 :
      z >= 6 ? 4.5 :
      z >= 5 ? 9.0 : 18;
    const bounds = L.latLngBounds(
      [Math.max(-85, lat - delta), lng - delta * 1.4],
      [Math.min(85, lat + delta), lng + delta * 1.4]
    );
    map.setMaxBounds(bounds);
  }

  function compassBearing(lat1, lon1, lat2, lon2) {
    const toRad = (d) => (d * Math.PI) / 180;
    const p1 = toRad(lat1);
    const p2 = toRad(lat2);
    const dl = toRad(lon2 - lon1);
    const y = Math.sin(dl) * Math.cos(p2);
    const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.floor((deg + 22.5) / 45) % 8];
  }

  function isSameSpot(a, b) {
    if (!a || !b) return false;
    return haversineKm(a.lat, a.lng, b.lat, b.lng) < 0.5;
  }

  // City landmarks excluding any spot already shown (and prioritizing landmarks distinct from the national monument)
  function getAvailableCityLandmarks() {
    const t = state.target;
    const m = state.targetMeta;
    if (!t || !m) return [];
    const list = t.cityLandmarks || [];
    const distinct = list.filter((lm) => !isSameSpot(lm, m.monument));
    // If city has landmarks distinct from its national monument, use only those so Monument & City Landmark never duplicate!
    if (distinct.length > 0) return distinct;
    // Otherwise (small city whose only landmark IS the national monument), hide it once monument is shown
    return (state.usedHints.monument || 0) > 0 ? [] : list;
  }

  function isMonumentAlreadyShownAsLandmark() {
    const t = state.target;
    const m = state.targetMeta;
    if (!t || !m) return false;
    const shownCount = state.usedHints.city_landmark || 0;
    const shown = (t.cityLandmarks || []).slice(0, shownCount);
    return shown.some((lm) => isSameSpot(lm, m.monument));
  }

  function dirArrow(dir) {
    return { N: "↑", NE: "↗", E: "→", SE: "↘", S: "↓", SW: "↙", W: "←", NW: "↖" }[dir] || "•";
  }

  function dirToDeg(dir) {
    return { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 }[dir] ?? 0;
  }

  // Compute destination lat/lng from a start point, distance (km), and compass direction
  function destinationPoint(lat, lon, distKm, dir) {
    const R = 6371;
    const brng = (dirToDeg(dir) * Math.PI) / 180;
    const d = distKm / R;
    const p1 = (lat * Math.PI) / 180;
    const l1 = (lon * Math.PI) / 180;
    const p2 = Math.asin(
      Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(brng)
    );
    const l2 =
      l1 +
      Math.atan2(
        Math.sin(brng) * Math.sin(d) * Math.cos(p1),
        Math.cos(d) - Math.sin(p1) * Math.sin(p2)
      );
    return [(p2 * 180) / Math.PI, (((l2 * 180) / Math.PI) + 540) % 360 - 180];
  }

  function fmtNum(n) {
    return typeof n === "number" ? n.toLocaleString("en-US") : String(n);
  }

  function fmtCompactPop(n) {
    if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
    if (n >= 1e3) return `${Math.round(n / 1e3)}K`;
    return String(n);
  }

  function otherPlayer(p) {
    return p === "A" ? "B" : "A";
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function formatLocalTime(tz) {
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        weekday: "short",
      }).format(new Date());
    } catch (_) {
      return new Date().toUTCString().slice(0, 22);
    }
  }

  function startLocalClock(tz) {
    clearInterval(clockInterval);
    state.clockOn = true;
    const update = () => {
      dom.clockPill.textContent = `🕒 ${formatLocalTime(tz)}`;
    };
    update();
    dom.clockPill.classList.remove("hidden");
    clockInterval = setInterval(update, 1000);
  }

  // Translate common non-English street/park words into English and redact [city name] / [country name]
  function translateAndRedactPlace(rawName, target) {
    let text = String(rawName || "").trim();
    if (!text) return "";

    const prefixReplacements = [
      [/^Avenida\s+(de\s+la\s+|del\s+|de\s+)?/i, "Avenue "],
      [/^Calle\s+(de\s+la\s+|del\s+|de\s+)?/i, "Street "],
      [/^Paseo\s+(de\s+la\s+|del\s+|de\s+)?/i, "Promenade "],
      [/^Rue\s+(de\s+la\s+|du\s+|des\s+|de\s+|d')?/i, "Street "],
      [/^Boulevard\s+(de\s+la\s+|du\s+|des\s+|de\s+)?/i, "Boulevard "],
      [/^Parc\s+(de\s+la\s+|du\s+|des\s+|de\s+)?/i, "Park "],
      [/^Jardin\s+(de\s+la\s+|du\s+|des\s+|de\s+)?/i, "Garden "],
      [/^Parque\s+(de\s+la\s+|del\s+|de\s+)?/i, "Park "],
      [/^Via\s+(della\s+|del\s+|di\s+)?/i, "Road "],
      [/^Viale\s+/i, "Avenue "],
      [/^Piazza\s+/i, "Square "],
      [/^Parco\s+/i, "Park "],
      [/^Rua\s+(da\s+|do\s+|de\s+)?/i, "Street "],
      [/^Praça\s+/i, "Square "],
      [/^Ulitsa\s+/i, "Street "],
      [/^Prospekt\s+/i, "Avenue "],
      [/^Ulica\s+/i, "Street "],
      [/^Taman\s+/i, "Park "],
      [/^Jalan\s+/i, "Road "],
    ];
    for (const [rx, rep] of prefixReplacements) {
      if (rx.test(text)) {
        text = text.replace(rx, rep);
        break;
      }
    }
    text = text
      .replace(/straße$/i, " Street")
      .replace(/strasse$/i, " Street")
      .replace(/platz$/i, " Square")
      .replace(/gatan$/i, " Street")
      .replace(/vägen$/i, " Road")
      .replace(/straat$/i, " Street")
      .replace(/laan$/i, " Avenue")
      .replace(/parken$/i, " Park")
      .replace(/caddesi$/i, " Avenue")
      .replace(/sokağı$/i, " Street")
      .replace(/parkı$/i, " Park");

    const cityVariants = [target.city];
    if (target.city.includes(",")) cityVariants.push(target.city.split(",")[0].trim());
    if (target.city.endsWith(" City")) cityVariants.push(target.city.slice(0, -5).trim());
    if (target.city.startsWith("New ")) cityVariants.push(target.city.slice(4).trim());

    const countryVariants = [target.country];
    if (target.country.includes("(")) countryVariants.push(target.country.split("(")[0].trim());
    const demonyms = {
      "United States": ["America", "American"],
      "United Kingdom": ["Britain", "British", "English"],
      "India": ["Indian"],
      "Japan": ["Japanese"],
      "China": ["Chinese"],
      "Mexico": ["Mexican"],
      "Ireland": ["Irish"],
      "Australia": ["Australian"],
      "Canada": ["Canadian"],
      "Brazil": ["Brazilian"],
      "France": ["French"],
      "Italy": ["Italian"],
      "Germany": ["German"],
      "Russia": ["Russian"],
      "Turkey": ["Turkish"],
      "Egypt": ["Egyptian"],
      "Thailand": ["Thai", "Siamese"],
      "Philippines": ["Philippine"],
      "Indonesia": ["Indonesian"],
      "Vietnam": ["Vietnamese"],
      "South Korea": ["Korean"],
      "North Korea": ["Korean"],
      "Cuba": ["Cuban"],
      "Venezuela": ["Venezuelan"],
      "Armenia": ["Armenian"],
      "Spain": ["Spanish"],
      "Micronesia": ["Micronesian"],
      "Saint Vincent and the Grenadines": ["St. Vincent", "St Vincent"],
    };
    if (demonyms[target.country]) countryVariants.push(...demonyms[target.country]);

    const pairs = [];
    for (const cv of cityVariants) if (cv.length >= 4) pairs.push([cv, "[city name]"]);
    for (const nv of countryVariants) if (nv.length >= 4) pairs.push([nv, "[country name]"]);
    pairs.sort((a, b) => b[0].length - a[0].length);

    for (const [term, placeholder] of pairs) {
      text = text.replace(new RegExp(`\\b${escapeRegex(term)}\\b`, "gi"), placeholder);
    }
    return text.replace(/\s{2,}/g, " ").trim();
  }

  function showToast(msg, isInfo = false) {
    clearTimeout(toastTimer);
    dom.toast.textContent = msg;
    dom.toast.classList.toggle("toast-info", isInfo);
    dom.toast.classList.remove("hidden");
    toastTimer = setTimeout(() => {
      dom.toast.classList.add("hidden");
    }, 3400);
  }

  function getActivePool() {
    const source = state.mode === "capitals" ? CAPITALS_DATA : URBAN_AREAS_DATA;
    const limit = DIFF_LIMITS[state.difficulty] || 25;
    return source.slice(0, Math.min(limit, source.length));
  }

  function closestBorderPoint(lat, lng, geom, fallbackLat, fallbackLng) {
    if (!geom) {
      return {
        lat: fallbackLat,
        lng: fallbackLng,
        km: haversineKm(lat, lng, fallbackLat, fallbackLng),
      };
    }
    const rings =
      geom.type === "Polygon"
        ? geom.coordinates
        : geom.type === "MultiPolygon"
        ? geom.coordinates.flat()
        : [];
    if (rings.length === 0) {
      return {
        lat: fallbackLat,
        lng: fallbackLng,
        km: haversineKm(lat, lng, fallbackLat, fallbackLng),
      };
    }

    const cosLat = Math.max(0.1, Math.cos((lat * Math.PI) / 180));
    let bestKm = Infinity;
    let bestLat = fallbackLat;
    let bestLng = fallbackLng;

    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const [lo1, la1] = ring[i];
        const d1 = haversineKm(lat, lng, la1, lo1);
        if (d1 < bestKm) {
          bestKm = d1;
          bestLat = la1;
          bestLng = lo1;
        }
        // Check closest point along segment (i -> i+1) so long straight borders (e.g. 49th parallel) are exact
        if (i + 1 < ring.length) {
          const [lo2, la2] = ring[i + 1];
          if (Math.abs(lo2 - lo1) < 180) {
            const ax = (lo1 - lng) * cosLat;
            const ay = la1 - lat;
            const bx = (lo2 - lng) * cosLat;
            const by = la2 - lat;
            const dx = bx - ax;
            const dy = by - ay;
            const len2 = dx * dx + dy * dy;
            if (len2 > 1e-10) {
              const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
              if (t > 0 && t < 1) {
                const pLat = la1 + t * (la2 - la1);
                const pLng = lo1 + t * (lo2 - lo1);
                const dp = haversineKm(lat, lng, pLat, pLng);
                if (dp < bestKm) {
                  bestKm = dp;
                  bestLat = pLat;
                  bestLng = pLng;
                }
              }
            }
          }
        }
      }
    }

    return { lat: bestLat, lng: bestLng, km: bestKm };
  }

  function computeDerivedOrders(chosen) {
    // 1. Precompute Adjacent Countries first (land borders) sorted by TRUE closest border point to the city,
    //    then closest non-adjacent countries sorted by true closest border point.
    const targetMeta = COUNTRIES_META[chosen.country];
    const neighborSet = new Set(targetMeta.neighbors || []);
    const allOtherCountries = Object.keys(CAPITAL_BY_COUNTRY)
      .filter((cntry) => cntry !== chosen.country)
      .map((cntry) => {
        const ref = CAPITAL_BY_COUNTRY[cntry];
        const closest = closestBorderPoint(
          chosen.lat,
          chosen.lng,
          COUNTRY_BORDERS[cntry],
          ref.lat,
          ref.lng
        );
        return {
          country: cntry,
          lat: ref.lat,
          lng: ref.lng,
          borderLat: closest.lat,
          borderLng: closest.lng,
          km: Math.max(1, Math.round(closest.km)),
          dir: compassBearing(chosen.lat, chosen.lng, closest.lat, closest.lng),
          isAdjacent: neighborSet.has(cntry),
        };
      });
    state.adjacentCountryOrder = [
      ...allOtherCountries.filter((c) => c.isAdjacent).sort((a, b) => a.km - b.km),
      ...allOtherCountries.filter((c) => !c.isAdjacent).sort((a, b) => a.km - b.km),
    ];

    // 2. Precompute Closest Cities whose Urban Area Population > target's Urban Area Population
    const targetUrbanPop = chosen.urbanPop || chosen.cityPop;
    state.largerUrbanOrder = GLOBAL_URBAN_POOL.filter(
      (u) =>
        u.urbanPop > targetUrbanPop &&
        u.city.toLowerCase() !== chosen.city.toLowerCase() &&
        !(u.country === chosen.country && haversineKm(chosen.lat, chosen.lng, u.lat, u.lng) < 30)
    )
      .map((u) => ({
        ...u,
        km: Math.round(haversineKm(chosen.lat, chosen.lng, u.lat, u.lng)),
        dir: compassBearing(chosen.lat, chosen.lng, u.lat, u.lng),
      }))
      .sort((a, b) => a.km - b.km);
  }

  function canonRiverKey(name) {
    return String(name || "")
      .toLowerCase()
      .replace(/\([^)]*\)/g, "")
      .replace(/^(the|river)\s+/, "")
      .replace(/\s+river$/, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function canonWaterKey(name) {
    return String(name || "")
      .replace(/ß/g, "ss")
      .replace(/[İı]/g, "i")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\([^)]*\)/g, "")
      .replace(/^(the|river|lake)\s+/, "")
      .replace(/\s+(river|lake)$/, "")
      .replace(/^(north|south|east|west)\s+(atlantic|pacific)\s+ocean$/, "$2 ocean")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function registerWaterLodLayer(layer, kind, hasPair, baseOpacity, baseFillOpacity) {
    waterLodLayers.push({
      layer,
      kind, // "hr" (high-res OSM) | "coarse" (Natural Earth 10m)
      hasPair,
      baseOpacity,
      baseFillOpacity: baseFillOpacity || 0,
    });
  }

  function applyWaterZoomLOD() {
    if (!map || waterLodLayers.length === 0) return;
    const z = map.getZoom();
    for (const item of waterLodLayers) {
      let mult = 1;
      if (item.kind === "hr") {
        // High-res OSM trace: always sharp zoomed in; when paired with full-length NE 10m, hand off at zoom <= 10
        mult = item.hasPair && z <= 10 ? 0 : 1;
      } else {
        // Coarse Natural Earth 10m trace/polygon: crisp zoomed out, fade out at close zoom so chords never cut across city bends
        if (item.hasPair) {
          mult = z <= 10 ? 1 : 0;
        } else {
          mult = z <= 10 ? 1 : z === 11 ? 0.42 : 0;
        }
      }
      const style = { opacity: item.baseOpacity * mult };
      if (item.baseFillOpacity > 0) {
        style.fillOpacity = item.baseFillOpacity * mult;
      }
      item.layer.setStyle(style);
    }
  }

  function drawWaterOverlay(t, w) {
    const wName = translateAndRedactPlace(w.name, t);
    const distLabel = w.km < 1 ? "< 1 km" : `${fmtNum(w.km)} km`;
    let [wLat, wLng] =
      w.lat != null && w.lng != null
        ? [w.lat, w.lng]
        : destinationPoint(t.lat, t.lng, Math.max(0.25, w.km), w.dir);

    const rKey = canonRiverKey(w.name);
    const wKey = canonWaterKey(w.name);

    const rawCoarseSegs = RIVER_PATHS[rKey] || RIVER_PATHS[wKey];
    let matchedCoarseSegs = null;
    if (Array.isArray(rawCoarseSegs) && rawCoarseSegs.length > 0) {
      const nearby = rawCoarseSegs.filter((seg) =>
        seg.some((pt) => haversineKm(wLat, wLng, pt[0], pt[1]) <= 600)
      );
      if (nearby.length > 0) matchedCoarseSegs = nearby;
    }

    const rawHrSegs = RIVER_PATHS_HR[rKey] || RIVER_PATHS_HR[wKey];
    let matchedHrSegs = null;
    if (Array.isArray(rawHrSegs) && rawHrSegs.length > 0) {
      const nearby = rawHrSegs.filter((seg) =>
        seg.some((pt) => haversineKm(wLat, wLng, pt[0], pt[1]) <= 120)
      );
      if (nearby.length > 0) matchedHrSegs = nearby;
    }

    // Snap the river label pin directly onto the closest point of the high-res OSM centerline!
    if (matchedHrSegs) {
      let bestPt = null;
      let bestD = Infinity;
      for (const seg of matchedHrSegs) {
        for (const pt of seg) {
          const d = haversineKm(t.lat, t.lng, pt[0], pt[1]);
          if (d < bestD) {
            bestD = d;
            bestPt = pt;
          }
        }
      }
      if (bestPt && haversineKm(wLat, wLng, bestPt[0], bestPt[1]) <= 15) {
        wLat = bestPt[0];
        wLng = bestPt[1];
      }
    }

    const rawPolys = WATER_POLYGONS[wKey];
    let matchedPolys = null;
    if (!matchedCoarseSegs && !matchedHrSegs && Array.isArray(rawPolys) && rawPolys.length > 0) {
      const isMarine = /\b(ocean|sea|gulf|bay|strait|channel|sound|bight|fjord|estuary|inlet|seaway)\b/i.test(
        w.name || ""
      );
      if (isMarine) {
        matchedPolys = rawPolys;
      } else {
        const nearby = rawPolys.filter((poly) =>
          (poly[0] || []).some((pt) => haversineKm(wLat, wLng, pt[0], pt[1]) <= 800)
        );
        matchedPolys = nearby.length > 0 ? nearby : rawPolys;
      }
    }

    const hasAnyRiver = Boolean(matchedCoarseSegs || matchedHrSegs);
    if (hasAnyRiver) {
      const hasBoth = Boolean(matchedCoarseSegs && matchedHrSegs);
      if (matchedCoarseSegs) {
        const glowC = L.polyline(matchedCoarseSegs, {
          color: "#0284c7",
          weight: 8,
          opacity: 0.42,
          lineCap: "round",
          lineJoin: "round",
          interactive: false,
        }).addTo(overlayGroup);
        const lineC = L.polyline(matchedCoarseSegs, {
          color: "#38bdf8",
          weight: 3.5,
          opacity: 0.96,
          lineCap: "round",
          lineJoin: "round",
          interactive: false,
        }).addTo(overlayGroup);
        registerWaterLodLayer(glowC, "coarse", hasBoth, 0.42, 0);
        registerWaterLodLayer(lineC, "coarse", hasBoth, 0.96, 0);
      }
      if (matchedHrSegs) {
        const glowH = L.polyline(matchedHrSegs, {
          color: "#0284c7",
          weight: 8,
          opacity: 0.42,
          lineCap: "round",
          lineJoin: "round",
          interactive: false,
        }).addTo(overlayGroup);
        const lineH = L.polyline(matchedHrSegs, {
          color: "#38bdf8",
          weight: 3.5,
          opacity: 0.96,
          lineCap: "round",
          lineJoin: "round",
          interactive: false,
        }).addTo(overlayGroup);
        registerWaterLodLayer(glowH, "hr", hasBoth, 0.42, 0);
        registerWaterLodLayer(lineH, "hr", hasBoth, 0.96, 0);
      }
      if (w.km >= 25) {
        L.polyline(
          [
            [t.lat, t.lng],
            [wLat, wLng],
          ],
          { color: "#38bdf8", weight: 1.5, dashArray: "4,6", opacity: 0.55, interactive: false }
        ).addTo(overlayGroup);
      }
    } else if (matchedPolys) {
      const polyKind = WATER_POLYGONS_HR.has(wKey) ? "hr" : "coarse";
      const glowP = L.polygon(matchedPolys, {
        color: "#0284c7",
        weight: 5,
        opacity: 0.35,
        fill: false,
        lineJoin: "round",
        interactive: false,
      }).addTo(overlayGroup);
      const fillP = L.polygon(matchedPolys, {
        color: "#38bdf8",
        weight: 2.2,
        opacity: 0.92,
        fillColor: "#0ea5e9",
        fillOpacity: 0.24,
        lineJoin: "round",
        interactive: false,
      }).addTo(overlayGroup);
      registerWaterLodLayer(glowP, polyKind, false, 0.35, 0);
      registerWaterLodLayer(fillP, polyKind, false, 0.92, 0.24);
      if (w.km >= 25) {
        L.polyline(
          [
            [t.lat, t.lng],
            [wLat, wLng],
          ],
          { color: "#38bdf8", weight: 1.5, dashArray: "4,6", opacity: 0.55, interactive: false }
        ).addTo(overlayGroup);
      }
    } else {
      L.polyline(
        [
          [t.lat, t.lng],
          [wLat, wLng],
        ],
        { color: "#38bdf8", weight: 2.5, dashArray: "5,5", opacity: 0.9, interactive: false }
      ).addTo(overlayGroup);
    }

    L.marker([wLat, wLng], {
      interactive: false,
      icon: L.divIcon({
        className: "",
        html: `<div class="water-marker">🌊 ${escapeHtml(wName)} (${distLabel})</div>`,
        iconSize: [0, 0],
      }),
    }).addTo(overlayGroup);

    applyWaterZoomLOD();
  }

  function drawCountryOverlay(nb) {
    const geom = COUNTRY_BORDERS[nb.country];
    let labelLat = nb.lat;
    let labelLng = nb.lng;
    if (geom) {
      L.geoJSON(geom, {
        style: {
          color: "#c084fc",
          weight: 2.5,
          fillColor: "#a855f7",
          fillOpacity: 0.16,
          dashArray: "6,4",
        },
        interactive: false,
      }).addTo(overlayGroup);

      const rings =
        geom.type === "Polygon"
          ? [geom.coordinates[0]]
          : geom.type === "MultiPolygon"
          ? geom.coordinates.map((poly) => poly[0])
          : [];
      if (rings.length > 0) {
        let bestRing = rings[0];
        let bestSpan = -1;
        for (const ring of rings) {
          let minLa = 90, maxLa = -90, minLo = 180, maxLo = -180;
          for (const [lo, la] of ring) {
            if (la < minLa) minLa = la;
            if (la > maxLa) maxLa = la;
            if (lo < minLo) minLo = lo;
            if (lo > maxLo) maxLo = lo;
          }
          const span = (maxLa - minLa) * (maxLo - minLo);
          if (span > bestSpan) {
            bestSpan = span;
            bestRing = ring;
          }
        }
        let minLa = 90, maxLa = -90, minLo = 180, maxLo = -180;
        for (const [lo, la] of bestRing) {
          if (la < minLa) minLa = la;
          if (la > maxLa) maxLa = la;
          if (lo < minLo) minLo = lo;
          if (lo > maxLo) maxLo = lo;
        }
        if (maxLo - minLo < 180) {
          labelLat = (minLa + maxLa) / 2;
          labelLng = (minLo + maxLo) / 2;
        }
      }
    }
    L.marker([labelLat, labelLng], {
      interactive: false,
      icon: L.divIcon({
        className: "",
        html: `<div class="nearby-marker country-marker">${escapeHtml(nb.country)}</div>`,
        iconSize: [0, 0],
      }),
    }).addTo(overlayGroup);
  }

  function drawUrbanOverlay(t, nb) {
    L.polyline(
      [
        [t.lat, t.lng],
        [nb.lat, nb.lng],
      ],
      { color: "#fbbf24", weight: 2, dashArray: "6,6", opacity: 0.85, interactive: false }
    ).addTo(overlayGroup);
    L.marker([nb.lat, nb.lng], {
      interactive: false,
      icon: L.divIcon({
        className: "",
        html: `<div class="nearby-marker">📍 ${escapeHtml(nb.city)} (${fmtCompactPop(nb.urbanPop)})</div>`,
        iconSize: [0, 0],
      }),
    }).addTo(overlayGroup);
  }

  function parkKey(pk) {
    if (!pk || pk.lat == null || pk.lng == null) return "";
    return `${Number(pk.lat).toFixed(4)},${Number(pk.lng).toFixed(4)}`;
  }

  function drawParkOverlay(t, pk) {
    const pkName = translateAndRedactPlace(pk.name || "City Park", t);
    const polys = PARK_POLYGONS[parkKey(pk)];
    if (Array.isArray(polys) && polys.length > 0) {
      L.polygon(polys, {
        color: "#15803d",
        weight: 5,
        opacity: 0.38,
        fill: false,
        lineJoin: "round",
        interactive: false,
      }).addTo(overlayGroup);
      L.polygon(polys, {
        color: "#4ade80",
        weight: 2.4,
        opacity: 0.95,
        fillColor: "#22c55e",
        fillOpacity: 0.24,
        lineJoin: "round",
        interactive: false,
      }).addTo(overlayGroup);
    }
    L.marker([pk.lat, pk.lng], {
      interactive: false,
      icon: L.divIcon({
        className: "",
        html: `<div class="park-marker">🌳 ${escapeHtml(pkName)}</div>`,
        iconSize: [0, 0],
      }),
    }).addTo(overlayGroup);
  }

  function rebuildAllOverlays() {
    const t = state.target;
    if (!t) return;
    overlayGroup.clearLayers();
    waterLodLayers = [];
    jumpGroup.clearLayers();
    L.circleMarker([t.lat, t.lng], {
      radius: 5,
      color: "#ffffff",
      weight: 2,
      fillColor: "#ef4444",
      fillOpacity: 0.9,
      interactive: false,
    }).addTo(overlayGroup);

    const wCount = state.usedHints.water || 0;
    for (let i = 0; i < Math.min(wCount, (t.waters || []).length); i++) {
      drawWaterOverlay(t, t.waters[i]);
    }
    const cCount = state.usedHints.adjacent_country || 0;
    for (let i = 0; i < Math.min(cCount, state.adjacentCountryOrder.length); i++) {
      drawCountryOverlay(state.adjacentCountryOrder[i]);
    }
    const uCount = state.usedHints.larger_urban || 0;
    for (let i = 0; i < Math.min(uCount, state.largerUrbanOrder.length); i++) {
      drawUrbanOverlay(t, state.largerUrbanOrder[i]);
    }
    const pCount = state.usedHints.largest_park || 0;
    const pList = (t.parksList && t.parksList.length > 0) ? t.parksList : (t.largestPark ? [t.largestPark] : []);
    for (let i = 0; i < Math.min(pCount, pList.length); i++) {
      drawParkOverlay(t, pList[i]);
    }

    if (state.phase === "GAME_OVER") {
      if (!map.hasLayer(winLabelsLayer)) winLabelsLayer.addTo(map);
      L.marker([t.lat, t.lng], {
        icon: L.divIcon({
          className: "",
          html: `<div class="secret-pin">★ ${escapeHtml(t.city)}, ${escapeHtml(t.country)}</div>`,
          iconSize: [0, 0],
        }),
      }).addTo(overlayGroup);
    } else if (map.hasLayer(winLabelsLayer)) {
      map.removeLayer(winLabelsLayer);
    }
  }

  function updateStartSummary() {
    if (!dom.startSettingsSummary) return;
    const modeLabel = state.mode === "capitals" ? "Capitals" : "Urban Areas";
    const diffNames = {
      easiest: "Easiest (Top 10)",
      easy: "Easy (Top 25)",
      medium: "Medium (Top 50)",
      hard: "Hard (Top 100)",
      extreme: state.mode === "capitals" ? "Extreme (All 195)" : "Extreme (Top 200)",
    };
    const timingLabel = state.guessOrder === "after" ? "Guess After Hint" : "Guess Before Hint";
    const guessLabel = state.maxGuesses === 0 ? "Unlimited Guesses" : `Max ${state.maxGuesses} Guess${state.maxGuesses === 1 ? "" : "es"}`;
    dom.startSettingsSummary.textContent = `${modeLabel} · ${diffNames[state.difficulty] || state.difficulty} · ${timingLabel} · ${guessLabel}`;
  }

  function enterSetupScreen() {
    clearActiveTimers();
    state.phase = "SETUP";
    state.target = null;
    state.targetMeta = null;
    state.winner = null;
    state.pool = getActivePool();
    state.clues = [];
    state.compassBadges = [];
    state.usedHints = {};
    state.wrongIds = new Set();
    state.wrongGuessesByPlayer = { A: 0, B: 0 };
    state.guessedThisTurn = false;
    state.hintPickedThisTurn = false;
    state.turn = 1;
    state.zoomIdx = 0;
    state.clockOn = false;
    state.search = "";
    dom.searchInput.value = "";
    dom.optExtreme.textContent =
      state.mode === "capitals" ? "Extreme (All 195)" : "Extreme (Top 200)";
    syncCustomSelectLabel(dom.modeSelect, state.mode);
    syncCustomSelectLabel(dom.diffSelect, state.difficulty);
    syncCustomSelectLabel(dom.maxGuessesSelect, state.maxGuesses === 0 ? "unlimited" : String(state.maxGuesses));
    syncGuessOrderToggle();
    dom.clockPill.classList.add("hidden");
    dom.winOverlay.classList.add("hidden");
    dom.toast.classList.add("hidden");
    dom.startOverlay.classList.remove("hidden");
    overlayGroup.clearLayers();
    waterLodLayers = [];
    jumpGroup.clearLayers();
    if (map.hasLayer(winLabelsLayer)) map.removeLayer(winLabelsLayer);
    updateStartSummary();
    renderAll();
    publishState();
  }

  function startNewRound() {
    clearActiveTimers();
    dom.startOverlay.classList.add("hidden");
    state.pool = getActivePool();
    dom.optExtreme.textContent =
      state.mode === "capitals" ? "Extreme (All 195)" : "Extreme (Top 200)";
    syncCustomSelectLabel(dom.modeSelect, state.mode);
    syncCustomSelectLabel(dom.diffSelect, state.difficulty);
    syncCustomSelectLabel(dom.maxGuessesSelect, state.maxGuesses === 0 ? "unlimited" : String(state.maxGuesses));
    syncGuessOrderToggle();

    let chosen = state.pool[Math.floor(Math.random() * state.pool.length)];
    if (state.pool.length > 1 && chosen.id === state.lastTargetId) {
      chosen = state.pool[(state.pool.indexOf(chosen) + 1) % state.pool.length];
    }
    state.target = chosen;
    state.targetMeta = COUNTRIES_META[chosen.country];
    state.lastTargetId = chosen.id;

    state.currentPlayer = "A";
    state.phase = "ACTIVE";
    state.winner = null;
    state.guessedThisTurn = false;
    state.hintPickedThisTurn = false;
    state.wrongGuessesByPlayer = { A: 0, B: 0 };
    state.turn = 1;
    state.zoomIdx = 0;
    state.clockOn = false;
    state.usedHints = {};
    state.wrongIds = new Set();
    state.clues = [];
    state.compassBadges = [];
    state.search = "";
    dom.searchInput.value = "";
    dom.clockPill.classList.add("hidden");
    dom.winOverlay.classList.add("hidden");
    dom.toast.classList.add("hidden");

    computeDerivedOrders(chosen);

    // Reset Leaflet map
    map.dragging.enable();
    map.scrollWheelZoom.enable();
    map.doubleClickZoom.enable();

    const z0 = ZOOM_STEPS[0].z;
    map.setMaxBounds(null);
    map.setMinZoom(z0);
    map.setView([chosen.lat, chosen.lng], z0, { animate: false });
    updateMapBounds(chosen.lat, chosen.lng, z0);

    rebuildAllOverlays();
    renderAll();
    publishState();
    maybePromptCurrentPlayerName();
  }

  function addClue(hint, valueText, turnOverride = null, pickerOverride = null) {
    state.clues.unshift({
      turn: turnOverride !== null ? turnOverride : state.turn,
      picker: pickerOverride !== null ? pickerOverride : state.currentPlayer,
      icon: hint.icon,
      title: hint.title,
      value: valueText,
    });
  }

  function addCompassBadge(kind, text) {
    state.compassBadges.push({ kind, text });
    if (state.compassBadges.length > 8) state.compassBadges.shift();
  }

  // Satellite jump sequence: 3s satellite -> 5s photo flash -> 3s satellite -> jump back
  function triggerSatelliteJump(spot, bannerTitle, hudLabel, ringColor, pinLabel = null, pinIcon = "🗼") {
    clearTimeout(jumpTimer);
    clearInterval(jumpTick);
    clearTimeout(flashTimer);
    clearInterval(flashTick);
    dom.flashOverlay.classList.add("hidden");

    if (!state.jumpActive || !jumpReturnView) {
      jumpReturnView = {
        center: map.getCenter(),
        zoom: map.getZoom(),
      };
    }
    const savedMinZoom = ZOOM_STEPS[state.zoomIdx].z;

    state.jumpActive = true;
    state.jumpLabel = hudLabel;
    jumpGroup.clearLayers();
    map.dragging.disable();
    map.scrollWheelZoom.disable();
    map.doubleClickZoom.disable();
    map.setMaxBounds(null);
    map.setMinZoom(Math.min(savedMinZoom, spot.zoom));
    map.setView([spot.lat, spot.lng], spot.zoom, { animate: false });

    if (!spot.hideJumpRing) {
      L.circleMarker([spot.lat, spot.lng], {
        radius: 16,
        color: ringColor,
        weight: 3,
        fillColor: ringColor,
        fillOpacity: 0.14,
        interactive: false,
      }).addTo(jumpGroup);
    }

    if (pinLabel) {
      L.marker([spot.lat, spot.lng], {
        interactive: false,
        icon: L.divIcon({
          className: "",
          html: `<div class="monument-marker">${pinIcon} ${escapeHtml(pinLabel)}</div>`,
          iconSize: [0, 0],
        }),
      }).addTo(jumpGroup);
    }

    const finishJump = () => {
      clearInterval(jumpTick);
      jumpGroup.clearLayers();
      dom.monumentBanner.classList.add("hidden");
      state.jumpActive = false;
      state.jumpLabel = "";
      const ret = jumpReturnView;
      jumpReturnView = null;
      map.dragging.enable();
      map.scrollWheelZoom.enable();
      map.doubleClickZoom.enable();
      if (state.phase !== "GAME_OVER" && ret) {
        const curMinZ = ZOOM_STEPS[state.zoomIdx].z;
        map.setMinZoom(curMinZ);
        map.setView([ret.center.lat, ret.center.lng], Math.max(curMinZ, ret.zoom), { animate: false });
        updateMapBounds(state.target.lat, state.target.lng, curMinZ);
      }
      renderMapHud();
      if (pendingNamePrompt) maybePromptCurrentPlayerName();
    };

    const startCountdownBanner = (prefixText, seconds, onComplete) => {
      clearInterval(jumpTick);
      clearTimeout(jumpTimer);
      let secs = seconds;
      dom.monumentBannerText.textContent = prefixText;
      dom.monumentCountdown.textContent = `${secs}s`;
      dom.monumentBanner.classList.remove("hidden");
      jumpTick = setInterval(() => {
        secs -= 1;
        if (secs > 0) dom.monumentCountdown.textContent = `${secs}s`;
      }, 1000);
      jumpTimer = setTimeout(() => {
        clearInterval(jumpTick);
        onComplete();
      }, seconds * 1000);
    };

    renderMapHud();

    if (spot.img) {
      // Phase 1: 3s satellite view
      startCountdownBanner(`${bannerTitle} — photo in`, 3, () => {
        if (!state.jumpActive) return;
        // Phase 2: 5s photo flash
        const caption = pinLabel || bannerTitle;
        const html = `<div class="wildlife-flash"><img class="bill-photo wildlife-photo" src="${escapeHtml(spot.img)}" alt="${escapeHtml(caption)}"><div class="wildlife-caption">${escapeHtml(caption)}</div></div>`;
        triggerVisualFlash(`${bannerTitle} (5s Photo)`, html, () => {
          if (!state.jumpActive) return;
          // Phase 3: 3 more seconds of satellite view, then jump back
          startCountdownBanner(`${bannerTitle} — returning in`, 3, finishJump);
        });
      });
    } else {
      // Fallback when no photo is indexed
      startCountdownBanner(`${bannerTitle} — returning in`, 6, finishJump);
    }
  }

  function finishActiveFlash() {
    clearTimeout(flashTimer);
    clearInterval(flashTick);
    dom.flashOverlay.classList.add("hidden");
    const cb = flashOnDone;
    flashOnDone = null;
    if (typeof cb === "function") {
      cb();
    }
    if (pendingNamePrompt && !state.jumpActive && dom.flashOverlay.classList.contains("hidden")) {
      maybePromptCurrentPlayerName();
    }
  }

  function triggerVisualFlash(titleText, innerHtml, onDone = null) {
    clearTimeout(flashTimer);
    clearInterval(flashTick);
    // If a previous text-answer clue popup was waiting to move to the bottom feed, commit it now!
    flushPendingClue();

    flashOnDone = onDone;
    dom.flashTitle.textContent = titleText;
    dom.flashStage.innerHTML = innerHtml;
    let secs = 5;
    dom.flashCountdown.textContent = `${secs}s`;
    dom.flashBar.style.transition = "none";
    dom.flashBar.style.width = "100%";
    dom.flashOverlay.classList.remove("hidden");

    void dom.flashBar.offsetWidth;
    dom.flashBar.style.transition = "width 5s linear";
    dom.flashBar.style.width = "0%";

    flashTick = setInterval(() => {
      secs -= 1;
      if (secs > 0) dom.flashCountdown.textContent = `${secs}s`;
    }, 1000);

    flashTimer = setTimeout(() => {
      finishActiveFlash();
    }, 5000);
  }

  function buildTextClueFlashHtml(hint, valueText) {
    const parts = String(valueText || "").split(" · ").map((s) => s.trim()).filter(Boolean);
    let bodyHtml = "";
    if (parts.length > 1) {
      const rows = parts.map((part) => {
        const colonIdx = part.indexOf(":");
        if (colonIdx > 0 && colonIdx < 28) {
          const lbl = part.slice(0, colonIdx + 1);
          const val = part.slice(colonIdx + 1).trim();
          return `<div class="text-clue-row"><strong>${escapeHtml(lbl)}</strong> ${escapeHtml(val)}</div>`;
        }
        return `<div class="text-clue-row">${escapeHtml(part)}</div>`;
      }).join("");
      bodyHtml = `<div class="text-clue-list">${rows}</div>`;
    } else {
      const quoteCls = hint.id === "anthem" ? " is-quote" : "";
      bodyHtml = `<div class="text-clue-body${quoteCls}">${escapeHtml(valueText)}</div>`;
    }
    return `<div class="text-clue-flash" title="Click to dismiss and send to Disclosed Clues"><div class="text-clue-icon">${escapeHtml(hint.icon || "💡")}</div>${bodyHtml}<div class="text-clue-sub">Moves to Disclosed Clues below in 5s · click to close early</div></div>`;
  }

  function buildStreetSignHtml(target, meta) {
    const langStr = (target.languages || meta.languages || "English").trim();
    const primary = langStr.split(",")[0].split("(")[0].trim().toLowerCase();
    const country = (target.country || "").toLowerCase();
    const city = (target.city || "").toLowerCase();

    // [primaryLine, secondaryLine, themeClass, isRtl]
    const SIGN_MAP = [
      [/japanese/, ["中央通り", "Chūō-dōri", "sign-asia-blue", false]],
      [/korean/, ["중앙로", "Jungang-ro", "sign-asia-blue", false]],
      [/mandarin|cantonese|chinese/, country === "taiwan" || city.includes("hong kong") || city.includes("macau")
        ? ["中正路", "Main Road", "sign-us-green", false]
        : ["大街", "Dajie", "sign-asia-blue", false]],
      [/arabic/, ["الشارع الرئيسي", "Main Street", "sign-mena-green", true]],
      [/hebrew/, ["רחוב ראשי", "Main St · الشارع الرئيسي", "sign-eu-blue", true]],
      [/persian|farsi|dari/, ["خیابان اصلی", "Khiaban-e Asli", "sign-eu-blue", true]],
      [/urdu/, ["مرکزی سڑک", "Main Road", "sign-mena-green", true]],
      [/dhivehi/, ["މައި މަގު", "Mai Magu", "sign-mena-green", true]],
      [/hindi/, ["मुख्य मार्ग", "Main Road", "sign-asia-blue", false]],
      [/nepali/, ["मुख्य मार्ग", "Mukhya Marga", "sign-asia-blue", false]],
      [/bengali/, ["প্রধান সড়ক", "Pradhan Sarak", "sign-mena-green", false]],
      [/sinhala/, ["ප්‍රධාන වීදිය", "பிரதான வீதி · Main St", "sign-asia-blue", false]],
      [/tamil/, ["பிரதான வீதி", "Main Street", "sign-asia-blue", false]],
      [/thai/, ["ถนนสายหลัก", "Main Road", "sign-asia-blue", false]],
      [/khmer/, ["ផ្លូវធំ", "Main Street", "sign-asia-blue", false]],
      [/lao/, ["ຖະໜົນຫຼັກ", "Thanon Lak", "sign-asia-blue", false]],
      [/burmese/, ["ပင်မလမ်း", "Main Road", "sign-asia-blue", false]],
      [/dzongkha/, ["གཙོ་བོའི་ལམ།", "Main Road", "sign-asia-blue", false]],
      [/vietnamese/, ["Đường Chính", "", "sign-eu-blue", false]],
      [/indonesian|malay/, ["Jalan Utama", "", "sign-mena-green", false]],
      [/tagalog|filipino/, ["Pangunahing Kalye", "Main Street", "sign-us-green", false]],
      [/greek/, ["Κεντρική Οδός", "Kentriki Odos", "sign-eu-blue", false]],
      [/russian/, ["Главная улица", "", "sign-eu-blue", false]],
      [/ukrainian/, ["Головна вулиця", "", "sign-eu-blue", false]],
      [/belarusian/, ["Галоўная вуліца", "", "sign-eu-blue", false]],
      [/bulgarian|macedonian/, ["Главна улица", "", "sign-eu-blue", false]],
      [/serbian|montenegrin/, ["Главна улица", "Glavna ulica", "sign-eu-blue", false]],
      [/kazakh/, ["Басты көше", "Basty Koshe", "sign-eu-blue", false]],
      [/kyrgyz/, ["Башкы көчө", "", "sign-eu-blue", false]],
      [/mongolian/, ["Төв гудамж", "", "sign-eu-blue", false]],
      [/tajik/, ["Кӯчаи асосӣ", "", "sign-eu-blue", false]],
      [/georgian/, ["მთავარი ქუჩა", "Mtavari Kucha", "sign-eu-blue", false]],
      [/armenian/, ["Գլխավոր փողոց", "Glkhavor Poghots", "sign-eu-blue", false]],
      [/amharic/, ["ዋና ጎዳና", "Wana Godana", "sign-africa-green", false]],
      [/tigrinya/, ["ቀንዲ ጎደና", "Qendi Godena", "sign-africa-green", false]],
      [/french/, ["Rue Principale", "", "sign-eu-blue", false]],
      [/german|alemannic/, ["Hauptstraße", "", "sign-de-white", false]],
      [/spanish/, ["Calle Principal", "", country === "spain" ? "sign-eu-blue" : "sign-us-green", false]],
      [/catalan/, ["Carrer Principal", "", "sign-eu-blue", false]],
      [/portuguese|cabo verdean|guinea-bissau/, ["Rua Principal", "", country === "portugal" ? "sign-eu-blue" : "sign-us-green", false]],
      [/italian/, ["Via Principale", "", "sign-de-white", false]],
      [/dutch|afrikaans/, ["Hoofdstraat", "", "sign-eu-blue", false]],
      [/polish/, ["ul. Główna", "", "sign-eu-blue", false]],
      [/czech/, ["Hlavní ulice", "", "sign-eu-red", false]],
      [/slovak/, ["Hlavná ulica", "", "sign-eu-red", false]],
      [/hungarian/, ["Fő utca", "", "sign-de-white", false]],
      [/romanian|moldovan/, ["Strada Principală", "", "sign-eu-blue", false]],
      [/croatian|bosnian|slovenian/, ["Glavna ulica", "", "sign-eu-blue", false]],
      [/albanian/, ["Rruga Kryesore", "", "sign-eu-blue", false]],
      [/turkish/, ["Ana Cadde", "", "sign-eu-red", false]],
      [/azerbaijani/, ["Əsas küçə", "", "sign-eu-blue", false]],
      [/uzbek/, ["Asosiy koʻcha", "", "sign-eu-blue", false]],
      [/turkmen/, ["Esasy köçe", "", "sign-mena-green", false]],
      [/swedish/, ["Storgatan", "", "sign-de-white", false]],
      [/norwegian/, ["Storgata", "", "sign-de-white", false]],
      [/danish/, ["Hovedgade", "", "sign-de-white", false]],
      [/finnish/, ["Pääkatu", "Huvudgatan", "sign-de-white", false]],
      [/icelandic/, ["Aðalgata", "", "sign-de-white", false]],
      [/estonian/, ["Peatänav", "", "sign-eu-blue", false]],
      [/latvian/, ["Galvenā iela", "", "sign-eu-blue", false]],
      [/lithuanian/, ["Pagrindinė gatvė", "", "sign-eu-blue", false]],
      [/maltese/, ["Triq Prinċipali", "Main Street", "sign-uk-white", false]],
      [/swahili/, ["Barabara Kuu", "", "sign-africa-green", false]],
      [/somali/, ["Waddada Weyn", "", "sign-africa-green", false]],
      [/malagasy/, ["Arabe Lehibe", "Rue Principale", "sign-eu-blue", false]],
      [/kinyarwanda/, ["Umuhanda Mukuru", "", "sign-africa-green", false]],
      [/kirundi/, ["Ibarabara Rikuru", "", "sign-africa-green", false]],
      [/haitian creole/, ["Ri Prensipal", "Rue Principale", "sign-eu-blue", false]],
      [/mauritian creole|seychellois creole/, ["Sime Prensipal", "Main Street", "sign-uk-white", false]],
      [/tetum/, ["Dalan Boot", "Rua Principal", "sign-eu-blue", false]],
      [/samoan/, ["Auala Tele", "Main Street", "sign-us-green", false]],
      [/tongan/, ["Hala Lahi", "Main Street", "sign-us-green", false]],
      [/fijian/, ["Gaunisala Levu", "Main Street", "sign-uk-white", false]],
      [/bislama|tok pisin|pijin/, ["Men Rod", "Main Street", "sign-us-green", false]],
      [/english/, country === "united kingdom" || country === "ireland" || country === "australia" || country === "new zealand"
        ? [country === "ireland" ? "Príomhshráid" : "HIGH STREET", country === "ireland" ? "MAIN STREET" : "", "sign-uk-white", false]
        : ["MAIN ST", "", "sign-us-green", false]],
    ];

    let spec = null;
    for (const [rx, val] of SIGN_MAP) {
      if (rx.test(primary)) {
        spec = val;
        break;
      }
    }
    if (!spec) {
      // Fallback based on official script / colonial lingua franca in langStr
      if (/french/i.test(langStr)) spec = ["Rue Principale", "", "sign-eu-blue", false];
      else if (/portuguese/i.test(langStr)) spec = ["Rua Principal", "", "sign-eu-blue", false];
      else if (/spanish/i.test(langStr)) spec = ["Calle Principal", "", "sign-us-green", false];
      else if (/arabic/i.test(langStr)) spec = ["الشارع الرئيسي", "Main Street", "sign-mena-green", true];
      else spec = ["MAIN STREET", "", "sign-us-green", false];
    }

    const [line1, line2, theme, isRtl] = spec;
    const scriptHint = meta.script ? `Script: ${meta.script}` : "Local street sign";
    return `
      <div class="street-sign-wrap">
        <div class="street-sign-plate ${theme}">
          <span class="sign-bolt bolt-tl"></span>
          <span class="sign-bolt bolt-tr"></span>
          <span class="sign-bolt bolt-bl"></span>
          <span class="sign-bolt bolt-br"></span>
          <div class="street-sign-inner">
            <div class="street-sign-main" ${isRtl ? 'dir="rtl"' : ""}>${escapeHtml(line1)}</div>
            ${line2 ? `<div class="street-sign-sub">${escapeHtml(line2)}</div>` : ""}
          </div>
        </div>
        <div class="wildlife-caption">Local "Main Street" Sign · ${escapeHtml(scriptHint)}</div>
      </div>
    `;
  }

  function formatClimateWithF(text) {
    if (!text) return text;
    return String(text).replace(
      /([−-]?\d+(?:\.\d+)?)\s*(?:([–-])\s*([−-]?\d+(?:\.\d+)?))?\s*°C/g,
      (match, c1Str, dash, c2Str) => {
        const c1 = parseFloat(c1Str.replace("−", "-"));
        const f1 = Math.round((c1 * 9) / 5 + 32);
        if (c2Str !== undefined) {
          const c2 = parseFloat(c2Str.replace("−", "-"));
          const f2 = Math.round((c2 * 9) / 5 + 32);
          return `${c1Str}${dash}${c2Str}°C / ${f1}${dash}${f2}°F`;
        }
        return `${c1Str}°C / ${f1}°F`;
      }
    );
  }

  function hasRealData(val) {
    if (val === null || val === undefined) return false;
    const s = String(val).trim();
    if (!s) return false;
    return !/^(n\/a|none|unknown)$/i.test(s) && !/not separately (published|tracked)/i.test(s);
  }

  function isHintUnavailable(hintId) {
    const t = state.target;
    if (!t) return false;
    switch (hintId) {
      case "largest_park":
        return !(t.parksList && t.parksList.length > 0) && !t.largestPark;
      case "leaders":
        return !hasRealData(state.targetMeta && state.targetMeta.leader) && !hasRealData(t.mayor);
      default:
        return false;
    }
  }

  function guessesLeftFor(p) {
    if (state.maxGuesses === 0) return Infinity;
    return Math.max(0, state.maxGuesses - ((state.wrongGuessesByPlayer && state.wrongGuessesByPlayer[p]) || 0));
  }

  function isPlayerOutOfGuesses(p) {
    return state.maxGuesses > 0 && guessesLeftFor(p) <= 0;
  }

  function canGuessNow() {
    if (state.phase !== "ACTIVE") return false;
    if (state.guessedThisTurn) return false;
    if (isPlayerOutOfGuesses(state.currentPlayer)) return false;
    if (state.guessOrder === "after" && !state.hintPickedThisTurn) return false;
    return true;
  }

  function canPickHintNow() {
    if (state.phase !== "ACTIVE") return false;
    if (state.guessOrder === "after" && state.hintPickedThisTurn) return false;
    return true;
  }

  function playerName(p) {
    const raw = state.playerNames && state.playerNames[p];
    const clean = String(raw || "").trim();
    return clean || (p === "A" ? "Player A" : "Player B");
  }

  let namePromptPlayer = null;
  let pendingNamePrompt = false;

  function resolveUniquePlayerName(p, rawInput) {
    const defName = p === "A" ? "Player A" : "Player B";
    const other = otherPlayer(p);
    const otherLocked = !!(state.playerNamed && state.playerNamed[other]);
    const otherName = otherLocked ? String((state.playerNames && state.playerNames[other]) || "").trim() : "";
    const otherLow = otherName.toLowerCase();
    let candidate = String(rawInput || "").trim().slice(0, 18) || defName;
    if (otherLow && candidate.toLowerCase() === otherLow) {
      const base = candidate.replace(/\s*\(\d+\)\s*$/, "").slice(0, 14).trim() || defName;
      let n = 2;
      while (`${base} (${n})`.toLowerCase() === otherLow) n += 1;
      candidate = `${base} (${n})`;
    }
    return candidate;
  }

  function openNameModal(player, isRename = false) {
    if (IS_IFRAME && popupOwnedByOther) return;
    namePromptPlayer = player;
    pendingNamePrompt = false;
    const num = player === "A" ? 1 : 2;
    const defName = resolveUniquePlayerName(player, "");
    dom.nameModalForm.classList.remove("player-a", "player-b");
    dom.nameModalForm.classList.add(player === "A" ? "player-a" : "player-b");
    dom.nameModalBadge.textContent = `PLAYER ${num}`;
    dom.nameModalTitle.textContent = isRename ? `Rename Player ${num}` : `Player ${num} — Enter Your Name`;
    dom.nameModalSub.textContent = isRename
      ? "Update your display name for the scoreboard and clue log."
      : "It's your first turn! Enter your name for the scoreboard and clue log.";
    dom.btnNameSave.textContent = isRename ? "Save Name" : "Start My Turn";
    dom.nameModalInput.placeholder = defName;
    dom.nameModalInput.value = state.playerNamed[player] ? state.playerNames[player] : "";
    dom.nameModal.classList.remove("hidden");
    setTimeout(() => {
      dom.nameModalInput.focus();
      dom.nameModalInput.select();
    }, 30);
  }

  function closeNameModal(saveEntered) {
    const p = namePromptPlayer;
    namePromptPlayer = null;
    dom.nameModal.classList.add("hidden");
    if (!p) return;
    if (saveEntered) {
      state.playerNames[p] = resolveUniquePlayerName(p, dom.nameModalInput.value);
    }
    state.playerNamed[p] = true;
    // If the other player hasn't picked a name yet and their default now collides (e.g., Player 1 took "Player B"), bump their default right away
    const other = otherPlayer(p);
    if (!state.playerNamed[other] && state.playerNames[other].toLowerCase() === state.playerNames[p].toLowerCase()) {
      state.playerNames[other] = resolveUniquePlayerName(other, "");
    }
    renderAll();
    publishState();
  }

  function maybePromptCurrentPlayerName() {
    if (state.phase !== "ACTIVE") return;
    if (IS_IFRAME && popupOwnedByOther) return;
    const p = state.currentPlayer;
    if (state.playerNamed[p]) return;
    if (!dom.nameModal.classList.contains("hidden")) return;
    // Don't cover an active 5s flash or satellite jump; defer until it closes!
    if (state.jumpActive || !dom.flashOverlay.classList.contains("hidden")) {
      pendingNamePrompt = true;
      return;
    }
    openNameModal(p, false);
  }

  function advanceTurn() {
    state.currentPlayer = otherPlayer(state.currentPlayer);
    state.guessedThisTurn = false;
    state.hintPickedThisTurn = false;
    state.turn += 1;
  }

  function finishRoundAsDraw() {
    clearActiveTimers(false);
    state.phase = "GAME_OVER";
    state.winner = "DRAW";

    map.dragging.enable();
    map.scrollWheelZoom.enable();
    map.doubleClickZoom.enable();
    map.setMaxBounds(null);
    map.setMinZoom(2);
    map.setView([state.target.lat, state.target.lng], Math.min(13, map.getZoom()), { animate: false });
    rebuildAllOverlays();

    const modeLabel = state.mode === "capitals" ? "Capitals" : "Urban Areas";
    dom.winTitle.textContent = "Draw — Both Out of Guesses!";
    dom.winCity.textContent = `${state.target.city}, ${state.target.country}`;
    dom.winStats.textContent = `Neither player solved it after ${state.clues.length} hint${state.clues.length === 1 ? "" : "s"} (${modeLabel} · ${state.pool.length} cities).`;
    dom.winOverlay.classList.remove("hidden");
  }

  function unlockNextZoomOut() {
    if (state.zoomIdx >= ZOOM_STEPS.length - 1) return null;
    state.zoomIdx = Math.min(ZOOM_STEPS.length - 1, state.zoomIdx + 1);
    const step = ZOOM_STEPS[state.zoomIdx];
    const t = state.target;
    if (t && !state.jumpActive) {
      map.setMaxBounds(null);
      map.setMinZoom(step.z);
      map.setView([t.lat, t.lng], step.z, { animate: true });
      updateMapBounds(t.lat, t.lng, step.z);
    }
    return step;
  }

  async function handleHintPick(hintId) {
    if (!canPickHintNow()) return;
    const hint = HINTS.find((h) => h.id === hintId);
    if (!hint) return;
    if (isHintUnavailable(hintId)) return;

    const count = state.usedHints[hintId] || 0;
    if (!hint.repeatable && count > 0) return;
    if (hintId === "zoom_out" && state.zoomIdx >= ZOOM_STEPS.length - 1) return;
    if (hintId === "largest_park") {
      const pList = (state.target.parksList && state.target.parksList.length > 0)
        ? state.target.parksList
        : (state.target.largestPark ? [state.target.largestPark] : []);
      if (count >= pList.length) return;
    }
    if (hintId === "monument" && isMonumentAlreadyShownAsLandmark()) return;
    if (hintId === "city_landmark" && count >= getAvailableCityLandmarks().length) return;
    if (hintId === "water" && count >= state.target.waters.length) return;
    if (hintId === "adjacent_country" && count >= state.adjacentCountryOrder.length) return;
    if (hintId === "larger_urban" && count >= state.largerUrbanOrder.length) return;

    const t = state.target;
    const m = state.targetMeta;
    flushPendingClue();
    const clueTurn = state.turn;
    const cluePicker = state.currentPlayer;
    state.usedHints[hintId] = count + 1;
    let valueText = "";
    let showedFlash = false;

    switch (hintId) {
      case "zoom_out": {
        const step = unlockNextZoomOut() || ZOOM_STEPS[state.zoomIdx];
        valueText = `Max zoom-out unlocked to Level ${step.z} (${step.label}). Zoom freely between ${step.z} and 19.`;
        break;
      }
      case "largest_park": {
        const pList = (t.parksList && t.parksList.length > 0)
          ? t.parksList
          : (t.largestPark ? [t.largestPark] : []);
        const pk = pList[count];
        const pkName = translateAndRedactPlace(pk.name || "City Park", t);
        drawParkOverlay(t, pk);
        const hasParkPoly = Boolean(PARK_POLYGONS[parkKey(pk)]);
        triggerSatelliteJump(
          { ...pk, zoom: ZOOM_STEPS[0].z, hideJumpRing: hasParkPoly },
          `🌳 Park #${count + 1}: ${pkName}`,
          `Park: ${pkName}`,
          "#22c55e",
          null,
          "🌳"
        );
        valueText = `#${count + 1} Largest Park: ${pkName} (labeled on map · 3s sat → 5s photo → 3s sat).`;
        break;
      }
      case "monument": {
        const monName = translateAndRedactPlace(m.monument.name || "National Monument", t);
        triggerSatelliteJump(
          m.monument,
          `🏛️ National Monument: ${monName}`,
          `Monument: ${monName}`,
          "#fbbf24",
          monName,
          "🏛️"
        );
        valueText = `National Monument: ${monName} (3s sat → 5s photo → 3s sat).`;
        break;
      }
      case "city_landmark": {
        const list = getAvailableCityLandmarks();
        const lm = list[count];
        const lmName = translateAndRedactPlace(lm.name, t);
        triggerSatelliteJump(
          lm,
          `🗼 City Landmark #${count + 1}: ${lmName}`,
          `Landmark: ${lmName}`,
          "#38bdf8",
          lmName,
          "🗼"
        );
        valueText = `#${count + 1} City Landmark: ${lmName} (3s sat → 5s photo → 3s sat).`;
        break;
      }
      case "local_clock": {
        startLocalClock(t.tz);
        valueText = `Live local time clock enabled in the map bar (currently ${formatLocalTime(t.tz)}).`;
        break;
      }
      case "flag_flash": {
        showedFlash = true;
        triggerVisualFlash(
          "🚩 National Flag (5s Flash)",
          `<img class="flag-photo" src="${escapeHtml(m.flag)}" alt="National flag">`
        );
        valueText = "Flashed an image of the national flag for 5 seconds!";
        break;
      }
      case "bill_flash": {
        showedFlash = true;
        const bill = m.bill || { code: "USD", symbol: "$", img: null };
        const html = bill.img
          ? `<img class="bill-photo" src="${escapeHtml(bill.img)}" alt="Currency banknote">`
          : `<div class="bill-specimen"><div class="bill-specimen-sym">${escapeHtml(bill.symbol || bill.code)}</div><div class="bill-specimen-code">Common Banknote · ${escapeHtml(bill.code)}</div></div>`;
        triggerVisualFlash("💵 Most Common Currency Bill (5s Flash)", html);
        valueText = "Flashed a photo of this country's most common currency bill for 5 seconds!";
        break;
      }
      case "anthem":
        valueText = `"${m.anthem}"`;
        break;
      case "animal_bird": {
        showedFlash = true;
        const cleanAnimal = translateAndRedactPlace(m.animal, t);
        const cleanBird = translateAndRedactPlace(m.bird || "Golden Eagle", t);
        const sameSpecies =
          cleanAnimal.toLowerCase().trim() === cleanBird.toLowerCase().trim() ||
          (m.animalImg && m.birdImg && m.animalImg === m.birdImg);

        if (sameSpecies) {
          const img = m.animalImg || m.birdImg;
          const html = img
            ? `<div class="wildlife-flash"><img class="bill-photo wildlife-photo" src="${escapeHtml(img)}" alt="National animal and bird"><div class="wildlife-caption">${escapeHtml(cleanAnimal)}</div></div>`
            : `<div class="bill-specimen"><div class="bill-specimen-sym">🦁🦅</div><div class="bill-specimen-code">${escapeHtml(cleanAnimal)}</div></div>`;
          triggerVisualFlash("🦁 National Animal & Bird (5s Flash)", html);
          valueText = `National Animal & Bird: ${cleanAnimal} (flashed photo for 5s).`;
        } else {
          const cardA = m.animalImg
            ? `<div class="dual-flash-card"><div class="dual-flash-badge">🦁 National Animal</div><img class="dual-flash-photo" src="${escapeHtml(m.animalImg)}" alt="National animal"><div class="dual-flash-caption">${escapeHtml(cleanAnimal)}</div></div>`
            : `<div class="dual-flash-card"><div class="dual-flash-badge">🦁 National Animal</div><div class="dual-flash-fallback">🦁</div><div class="dual-flash-caption">${escapeHtml(cleanAnimal)}</div></div>`;
          const cardB = m.birdImg
            ? `<div class="dual-flash-card"><div class="dual-flash-badge">🦅 National Bird</div><img class="dual-flash-photo" src="${escapeHtml(m.birdImg)}" alt="National bird"><div class="dual-flash-caption">${escapeHtml(cleanBird)}</div></div>`
            : `<div class="dual-flash-card"><div class="dual-flash-badge">🦅 National Bird</div><div class="dual-flash-fallback">🦅</div><div class="dual-flash-caption">${escapeHtml(cleanBird)}</div></div>`;
          triggerVisualFlash("🦁 National Animal & Bird (5s Flash)", `<div class="dual-flash-grid">${cardA}${cardB}</div>`);
          valueText = `Animal: ${cleanAnimal} · Bird: ${cleanBird} (flashed photos for 5s).`;
        }
        break;
      }
      case "dish": {
        const rawDish = t.dish || m.dish;
        const cleanDish = translateAndRedactPlace(rawDish, t);
        const dishImg = t.dishImg || m.dishImg;
        const mvPart = m.meatVeg ? ` · ${m.meatVeg}` : "";
        if (dishImg) {
          showedFlash = true;
          const html = `<div class="wildlife-flash"><img class="bill-photo wildlife-photo" src="${escapeHtml(dishImg)}" alt="Signature local dish"><div class="wildlife-caption">${escapeHtml(cleanDish)}${m.meatVeg ? `<div style="font-size:13px;font-weight:600;color:#94a3b8;margin-top:4px;">${escapeHtml(m.meatVeg)}</div>` : ""}</div></div>`;
          triggerVisualFlash("🍜 Local Dish, Meat & Veg (5s Flash)", html);
          valueText = `Dish: ${cleanDish}${mvPart} (flashed photo for 5s).`;
        } else {
          valueText = `Dish: ${cleanDish}${mvPart}`;
        }
        break;
      }
      case "plug":
        valueText = m.plug;
        break;
      case "water": {
        const w = t.waters[count];
        const wName = translateAndRedactPlace(w.name, t);
        const distLabel = w.km < 1 ? "< 1 km" : `${fmtNum(w.km)} km`;
        valueText = `#${count + 1} Nearest Body of Water: ${wName} (${distLabel} ${w.dir} ${dirArrow(w.dir)}).`;
        addCompassBadge("water", `🌊 ${wName} · ${distLabel} ${w.dir} ${dirArrow(w.dir)}`);
        drawWaterOverlay(t, w);
        break;
      }
      case "adjacent_country": {
        const nb = state.adjacentCountryOrder[count];
        const hasAnyBorders = (m.neighbors || []).length > 0;
        if (nb.isAdjacent) {
          valueText = `Adjacent (bordering) Country #${count + 1}: ${nb.country} (~${fmtNum(nb.km)} km ${nb.dir} ${dirArrow(nb.dir)}).`;
          addCompassBadge("country", `🧭 Borders: ${nb.country} (${nb.dir} ${dirArrow(nb.dir)})`);
        } else if (!hasAnyBorders && count === 0) {
          valueText = `No land borders (island/maritime nation) — Closest Country #1: ${nb.country} (~${fmtNum(nb.km)} km ${nb.dir} ${dirArrow(nb.dir)}).`;
          addCompassBadge("country", `🧭 Closest: ${nb.country} · ${fmtNum(nb.km)} km ${nb.dir} ${dirArrow(nb.dir)}`);
        } else {
          valueText = `Next Closest Country: ${nb.country} (~${fmtNum(nb.km)} km ${nb.dir} ${dirArrow(nb.dir)}).`;
          addCompassBadge("country", `🧭 ${nb.country} · ${fmtNum(nb.km)} km ${nb.dir} ${dirArrow(nb.dir)}`);
        }
        drawCountryOverlay(nb);
        break;
      }
      case "larger_urban": {
        const nb = state.largerUrbanOrder[count];
        valueText = `#${count + 1} Closest Larger Urban Area: ${nb.city}, ${nb.country} (urban pop ~${fmtCompactPop(nb.urbanPop)}, ${fmtNum(nb.km)} km ${nb.dir} ${dirArrow(nb.dir)}).`;
        addCompassBadge("city", `📍 ${nb.city} (${fmtCompactPop(nb.urbanPop)}) · ${fmtNum(nb.km)} km ${nb.dir} ${dirArrow(nb.dir)}`);
        drawUrbanOverlay(t, nb);
        break;
      }
      case "languages": {
        showedFlash = true;
        const langText = t.languages || m.languages;
        const signHtml = buildStreetSignHtml(t, m);
        triggerVisualFlash(
          "🗣️ Top Languages & Street Sign (5s Flash)",
          `<div class="wildlife-flash">${signHtml}<div class="wildlife-caption">${escapeHtml(langText)}</div></div>`
        );
        valueText = `${langText} (flashed local street sign for 5s).`;
        break;
      }
      case "religions":
        valueText = t.religions || m.religions;
        break;
      case "sports":
        valueText = m.sports;
        break;
      case "leaders": {
        const hasNat = hasRealData(m.leader);
        const hasCity = hasRealData(t.mayor);
        const cleanLeader = hasNat ? translateAndRedactPlace(m.leader, t) : null;
        const cleanMayor = hasCity ? translateAndRedactPlace(t.mayor, t) : null;

        const parts = [];
        if (cleanLeader) parts.push(`National: ${cleanLeader}`);
        if (cleanMayor) parts.push(`City: ${cleanMayor}`);

        if (m.leaderImg && t.mayorImg) {
          showedFlash = true;
          const cardN = `<div class="dual-flash-card"><div class="dual-flash-badge">👑 National Leader</div><img class="dual-flash-photo" src="${escapeHtml(m.leaderImg)}" alt="National leader"><div class="dual-flash-caption">${escapeHtml(cleanLeader || "")}</div></div>`;
          const cardC = `<div class="dual-flash-card"><div class="dual-flash-badge">🎩 City Leader</div><img class="dual-flash-photo" src="${escapeHtml(t.mayorImg)}" alt="City leader"><div class="dual-flash-caption">${escapeHtml(cleanMayor || "")}</div></div>`;
          triggerVisualFlash("👑 National & City Leaders (5s Flash)", `<div class="dual-flash-grid">${cardN}${cardC}</div>`);
          valueText = `${parts.join(" · ")} (flashed photos for 5s).`;
        } else if (m.leaderImg || t.mayorImg) {
          showedFlash = true;
          const img = m.leaderImg || t.mayorImg;
          const cap = m.leaderImg ? cleanLeader : cleanMayor;
          const sub = m.leaderImg && cleanMayor ? ` · City: ${cleanMayor}` : "";
          const html = `<div class="wildlife-flash"><img class="bill-photo wildlife-photo" src="${escapeHtml(img)}" alt="Leader portrait"><div class="wildlife-caption">${escapeHtml((cap || "") + sub)}</div></div>`;
          triggerVisualFlash("👑 National & City Leaders (5s Flash)", html);
          valueText = `${parts.join(" · ")} (flashed photo for 5s).`;
        } else {
          valueText = parts.join(" · ") || "Leader data unavailable.";
        }
        break;
      }
      case "population":
        valueText = `City: ~${fmtNum(t.cityPop)} proper (~${fmtNum(t.urbanPop)} urban area) · Country: ~${fmtNum(m.countryPop)} inhabitants`;
        break;
      case "rent_2bed":
        valueText = `~$${fmtNum(t.rent2bed)} USD / month (avg 2-bedroom apartment in this city)`;
        break;
      case "gdp": {
        const parts = [`Country: ~$${fmtNum(m.gdpCapCountry)} USD/capita`];
        if (hasRealData(t.gdpCapCity)) {
          parts.push(`City: ~$${fmtNum(t.gdpCapCity)} USD/capita`);
        }
        valueText = parts.join(" · ");
        break;
      }
      case "trade": {
        const parts = [
          `Country Exports: ${m.exportsCountry}`,
          `Country Imports: ${m.importsCountry}`,
        ];
        if (hasRealData(t.exportsCity)) parts.push(`City Exports: ${t.exportsCity}`);
        if (hasRealData(t.importsCity)) parts.push(`City Imports: ${t.importsCity}`);
        valueText = parts.join(" · ");
        break;
      }
      case "climate":
        valueText = formatClimateWithF(t.climate || m.climate);
        break;
      case "founded": {
        const parts = [];
        if (hasRealData(m.countryFormed)) parts.push(`Country Formed: ${m.countryFormed}`);
        if (hasRealData(t.cityFounded)) parts.push(`City Founded: ${t.cityFounded}`);
        valueText = parts.join(" · ");
        break;
      }
    }

    // Hints with text answers pop up over the map for 5s before moving down into the Disclosed Clues box
    const immediateLogOnly =
      hintId === "zoom_out" ||
      hintId === "largest_park" ||
      hintId === "monument" ||
      hintId === "city_landmark" ||
      hintId === "flag_flash" ||
      hintId === "bill_flash";

    if (immediateLogOnly) {
      addClue(hint, valueText, clueTurn, cluePicker);
    } else {
      const commitClue = () => {
        addClue(hint, valueText, clueTurn, cluePicker);
        renderClues();
        publishState();
      };
      if (!showedFlash) {
        triggerVisualFlash(`${hint.icon} ${hint.title}`, buildTextClueFlashHtml(hint, valueText), flushPendingClue);
      } else {
        flashOnDone = flushPendingClue;
      }
      pendingClueFlush = commitClue;
    }

    if (state.guessOrder === "before") {
      advanceTurn();
    } else if (isPlayerOutOfGuesses(state.currentPlayer)) {
      // Player has no guesses left in the round, so pass immediately after picking a hint
      advanceTurn();
    } else {
      state.hintPickedThisTurn = true;
      state.guessedThisTurn = false;
    }
    renderAll();
    publishState();
    maybePromptCurrentPlayerName();
  }

  function handleGuess(cityObj) {
    if (!canGuessNow()) return;
    if (state.wrongIds.has(cityObj.id)) return;
    const player = state.currentPlayer;
    const pName = playerName(player);

    state.search = "";
    dom.searchInput.value = "";

    if (cityObj.id === state.target.id) {
      clearActiveTimers(false);
      state.phase = "GAME_OVER";
      state.winner = player;
      state.scores[player] += 1;

      map.dragging.enable();
      map.scrollWheelZoom.enable();
      map.doubleClickZoom.enable();
      map.setMaxBounds(null);
      map.setMinZoom(2);
      map.setView([state.target.lat, state.target.lng], Math.min(13, map.getZoom()), { animate: false });
      rebuildAllOverlays();

      const modeLabel = state.mode === "capitals" ? "Capitals" : "Urban Areas";
      dom.winTitle.textContent = `${pName} Wins!`;
      dom.winCity.textContent = `${state.target.city}, ${state.target.country}`;
      dom.winStats.textContent = `Solved on Turn ${state.turn} after ${state.clues.length} hint${state.clues.length === 1 ? "" : "s"} (${modeLabel} · ${state.pool.length} cities).`;
      dom.winOverlay.classList.remove("hidden");
      renderAll();
      publishState();
      return;
    }

    // Wrong guess IS noted & crossed off and counts toward this player's round guess limit
    state.wrongIds.add(cityObj.id);
    state.guessedThisTurn = true;
    state.wrongGuessesByPlayer[player] = (state.wrongGuessesByPlayer[player] || 0) + 1;

    // If BOTH players are now out of guesses for this round, end round in a Draw!
    if (isPlayerOutOfGuesses("A") && isPlayerOutOfGuesses("B")) {
      finishRoundAsDraw();
      renderAll();
      publishState();
      return;
    }

    // Every wrong guess grants a free Max Zoom-Out increase!
    const freeZoomStep = unlockNextZoomOut();
    if (freeZoomStep) {
      addClue(
        { id: "zoom_out", icon: "🔍", title: "Free Zoom-Out (Wrong Guess)" },
        `Wrong guess (${cityObj.city}, ${cityObj.country}) unlocked Max Zoom-Out to Level ${freeZoomStep.z} (${freeZoomStep.label}).`
      );
    }

    const outNow = isPlayerOutOfGuesses(player);
    const rem = guessesLeftFor(player);
    const baseRemMsg = outNow
      ? `${pName} is now out of guesses for this round`
      : state.maxGuesses === 0
      ? "Crossed off"
      : `${rem} guess${rem === 1 ? "" : "es"} left for ${pName}`;
    const remMsg = freeZoomStep
      ? `${baseRemMsg} · Free zoom-out unlocked to Level ${freeZoomStep.z} (${freeZoomStep.label})`
      : baseRemMsg;

    if (state.guessOrder === "after") {
      advanceTurn();
      showToast(`Not ${cityObj.city}, ${cityObj.country}! ${remMsg} — now ${playerName(state.currentPlayer)}'s turn.`);
      renderAll();
      publishState();
      maybePromptCurrentPlayerName();
      return;
    } else {
      showToast(`Not ${cityObj.city}, ${cityObj.country}! ${remMsg} — pick a hint on the right to end your turn.`);
    }
    renderAll();
    publishState();
  }

  function renderHeader() {
    dom.nameA.textContent = playerName("A");
    dom.nameB.textContent = playerName("B");
    dom.scoreA.textContent = state.scores.A;
    dom.scoreB.textContent = state.scores.B;
    dom.roundChip.textContent = `Turn ${state.turn}`;
    syncGuessOrderToggle();

    // Update per-player remaining guesses badge in scoreboard
    for (const [pl, el] of [
      ["A", dom.guessesA],
      ["B", dom.guessesB],
    ]) {
      if (!el) continue;
      const pn = playerName(pl);
      if (state.maxGuesses === 0) {
        el.textContent = "∞";
        el.classList.remove("guess-out");
        el.title = `${pn}: Unlimited guesses`;
      } else {
        const left = guessesLeftFor(pl);
        el.textContent = left > 0 ? `${left} left` : "0 left";
        el.classList.toggle("guess-out", left <= 0);
        el.title = `${pn}: ${left} of ${state.maxGuesses} guesses remaining this round`;
      }
    }

    dom.turnBanner.classList.remove("player-a", "player-b", "game-over");
    const p = state.currentPlayer;
    const pn = playerName(p);
    const showEndTurn =
      state.phase === "ACTIVE" &&
      state.guessOrder === "after" &&
      state.hintPickedThisTurn &&
      !isPlayerOutOfGuesses(p);
    dom.btnEndTurn.classList.toggle("hidden", !showEndTurn);

    if (state.phase === "SETUP") {
      dom.turnBanner.classList.add("player-a");
      dom.turnBadge.textContent = "SETUP";
      dom.turnInstruction.textContent = "Select settings below, then click the center panel to start";
    } else if (state.phase === "GAME_OVER") {
      dom.turnBanner.classList.add("game-over");
      dom.turnBadge.textContent = state.winner === "DRAW" ? "DRAW" : `${playerName(state.winner || p).toUpperCase()} WINS`;
      dom.turnInstruction.textContent = `${state.target.city}, ${state.target.country} — start a New Round!`;
    } else if (state.guessOrder === "after") {
      dom.turnBanner.classList.add(p === "A" ? "player-a" : "player-b");
      dom.turnBadge.textContent = pn.toUpperCase();
      if (isPlayerOutOfGuesses(p)) {
        dom.turnInstruction.textContent = "Out of guesses this round — pick a hint to pass turn";
      } else if (!state.hintPickedThisTurn) {
        dom.turnInstruction.textContent = "Pick a hint on the right first, then optionally guess";
      } else {
        const gTxt = state.maxGuesses === 0 ? "optional guess" : `${guessesLeftFor(p)} left in round`;
        dom.turnInstruction.textContent = `Guess on the left (${gTxt}), or End Turn`;
      }
    } else {
      dom.turnBanner.classList.add(p === "A" ? "player-a" : "player-b");
      dom.turnBadge.textContent = pn.toUpperCase();
      if (isPlayerOutOfGuesses(p)) {
        dom.turnInstruction.textContent = "Out of guesses this round — pick a hint to end turn";
      } else if (canGuessNow()) {
        const gTxt = state.maxGuesses === 0 ? "optional" : `${guessesLeftFor(p)}/${state.maxGuesses} left`;
        dom.turnInstruction.textContent = `Guess a city (${gTxt}), or pick a hint to end turn`;
      } else {
        dom.turnInstruction.textContent = "Pick a hint on the right to end your turn";
      }
    }
  }

  function renderMapHud() {
    const step = ZOOM_STEPS[state.zoomIdx];
    const curZ = map ? Math.round(map.getZoom()) : step.z;
    if (state.jumpActive) {
      dom.zoomPill.textContent = `${state.jumpLabel} · Zoom ${curZ}`;
    } else {
      dom.zoomPill.textContent =
        state.phase === "GAME_OVER"
          ? `Zoom ${curZ} · Unlocked`
          : `Zoom ${curZ} · Max Out: ${step.z} (${step.label})`;
    }
    dom.clockPill.classList.toggle("hidden", !state.clockOn);

    dom.compassBadges.innerHTML = state.compassBadges
      .map((b) => `<span class="compass-chip compass-${b.kind}">${escapeHtml(b.text)}</span>`)
      .join("");
  }

  function renderAnswers() {
    const canGuess = canGuessNow();
    const p = state.currentPlayer;
    const pn = playerName(p);

    dom.panelAnswers.classList.remove("active-a", "active-b", "inactive-panel");
    if (state.phase === "SETUP") {
      dom.panelAnswers.classList.add("inactive-panel");
      dom.answersSubtitle.textContent = "Preview — click center to start";
    } else if (canGuess) {
      dom.panelAnswers.classList.add(p === "A" ? "active-a" : "active-b");
      if (state.maxGuesses === 0) {
        dom.answersSubtitle.textContent = `${pn}: 1 optional guess this turn (∞ round)`;
      } else {
        const rem = guessesLeftFor(p);
        dom.answersSubtitle.textContent = `${pn}: optional guess (${rem}/${state.maxGuesses} left in game)`;
      }
    } else if (state.phase === "ACTIVE") {
      dom.panelAnswers.classList.add("inactive-panel");
      if (isPlayerOutOfGuesses(p)) {
        dom.answersSubtitle.textContent = `${pn} is out of guesses this round`;
      } else if (state.guessOrder === "after" && !state.hintPickedThisTurn) {
        dom.answersSubtitle.textContent = "Pick a hint on the right first";
      } else {
        dom.answersSubtitle.textContent = "Already guessed — pick a hint on right";
      }
    } else {
      dom.answersSubtitle.textContent = "Round complete";
    }

    const q = state.search.trim().toLowerCase();
    const filtered = state.pool
      .slice()
      .sort((a, b) => a.city.localeCompare(b.city) || a.country.localeCompare(b.country))
      .filter(
        (item) =>
          !q ||
          item.city.toLowerCase().includes(q) ||
          item.country.toLowerCase().includes(q)
      );

    const remaining = state.pool.length - state.wrongIds.size;
    dom.answersCount.textContent = q
      ? `${filtered.length}/${state.pool.length}`
      : `${remaining}/${state.pool.length}`;

    const frag = document.createDocumentFragment();
    for (const item of filtered) {
      const isWrong = state.wrongIds.has(item.id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "answer-btn" + (isWrong ? " wrong-guess" : "");
      btn.disabled = !canGuess || isWrong;
      btn.innerHTML = `
        <span class="answer-text">
          <span class="answer-city">${escapeHtml(item.city)}</span>
          <span class="answer-country">${escapeHtml(item.country)}</span>
        </span>
        ${isWrong ? '<span class="wrong-x" title="Already guessed">✕</span>' : ""}
      `;
      btn.addEventListener("click", () => handleGuess(item));
      frag.appendChild(btn);
    }
    dom.answersList.innerHTML = "";
    dom.answersList.appendChild(frag);
  }

  function renderHints() {
    const canPick = canPickHintNow();
    const p = state.currentPlayer;
    const pn = playerName(p);

    dom.panelHints.classList.remove("active-a", "active-b", "inactive-panel");
    if (state.phase === "SETUP") {
      dom.panelHints.classList.add("inactive-panel");
      dom.hintsSubtitle.textContent = "Select settings & click Start";
    } else if (canPick) {
      dom.panelHints.classList.add(p === "A" ? "active-a" : "active-b");
      dom.hintsSubtitle.textContent =
        state.guessOrder === "after"
          ? `${pn}: pick a hint, then guess`
          : `${pn}: pick a hint to end turn`;
    } else if (state.phase === "ACTIVE") {
      dom.panelHints.classList.add("inactive-panel");
      dom.hintsSubtitle.textContent = `Hint picked — guess on left or End Turn`;
    } else {
      dom.hintsSubtitle.textContent = "Round complete";
    }

    const visible =
      state.activeCat === "all"
        ? HINTS
        : HINTS.filter((h) => h.cat === state.activeCat);

    const frag = document.createDocumentFragment();
    for (const h of visible) {
      const count = state.usedHints[h.id] || 0;
      let exhausted = false;
      let tagText = "Pick";
      let tagClass = "tag-ready";

      if (!state.target) {
        tagText = h.repeatable ? "Repeat" : "Pick";
        tagClass = h.repeatable ? "tag-repeat" : "tag-ready";
      } else if (isHintUnavailable(h.id)) {
        exhausted = true;
        tagText = "N/A";
        tagClass = "tag-done";
      } else if (h.id === "zoom_out") {
        const maxZ = ZOOM_STEPS.length - 1;
        exhausted = state.zoomIdx >= maxZ;
        tagText = exhausted ? "Max" : `${state.zoomIdx}/${maxZ}`;
        tagClass = exhausted ? "tag-done" : "tag-repeat";
      } else if (h.id === "largest_park") {
        const pList = (state.target.parksList && state.target.parksList.length > 0)
          ? state.target.parksList
          : (state.target.largestPark ? [state.target.largestPark] : []);
        const maxP = pList.length;
        exhausted = count >= maxP;
        tagText = exhausted ? "Done" : count > 0 ? `${count}/${maxP}` : "Repeat";
        tagClass = exhausted ? "tag-done" : "tag-repeat";
      } else if (h.id === "monument") {
        if (count > 0 || isMonumentAlreadyShownAsLandmark()) {
          exhausted = true;
          tagText = count > 0 ? "Done ✓" : "Shown ✓";
          tagClass = "tag-done";
        }
      } else if (h.id === "city_landmark") {
        const avail = getAvailableCityLandmarks();
        const maxL = avail.length;
        exhausted = count >= maxL;
        tagText = exhausted ? (count > 0 ? "Done" : "Shown ✓") : count > 0 ? `${count}/${maxL}` : "Repeat";
        tagClass = exhausted ? "tag-done" : "tag-repeat";
      } else if (h.id === "water") {
        const maxW = state.target.waters.length;
        exhausted = count >= maxW;
        tagText = exhausted ? "Done" : count > 0 ? `${count}/${maxW}` : "Repeat";
        tagClass = exhausted ? "tag-done" : "tag-repeat";
      } else if (h.id === "larger_urban") {
        const maxU = state.largerUrbanOrder.length;
        exhausted = count >= maxU;
        tagText = exhausted ? "Done" : count > 0 ? `${count} shown` : "Repeat";
        tagClass = exhausted ? "tag-done" : "tag-repeat";
      } else if (h.repeatable) {
        tagText = count > 0 ? `${count} shown` : "Repeat";
        tagClass = "tag-repeat";
      } else if (count > 0) {
        exhausted = true;
        tagText = "Done ✓";
        tagClass = "tag-done";
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hint-btn" + (exhausted ? " used-once" : "");
      btn.disabled = !canPick || exhausted;
      btn.title = h.sub;
      btn.innerHTML = `
        <span class="hint-main">
          <span class="hint-ico">${h.icon}</span>
          <span>
            <div class="hint-title">${escapeHtml(h.title)}</div>
            <div class="hint-sub">${escapeHtml(h.sub)}</div>
          </span>
        </span>
        <span class="hint-tag ${tagClass}">${tagText}</span>
      `;
      btn.addEventListener("click", () => handleHintPick(h.id));
      frag.appendChild(btn);
    }

    dom.hintsList.innerHTML = "";
    dom.hintsList.appendChild(frag);
  }

  function renderClues() {
    dom.cluesCount.textContent = `${state.clues.length} revealed`;
    if (state.phase === "SETUP") {
      dom.cluesFeed.innerHTML =
        '<div class="clues-empty">Select your Mode, Difficulty, Guess Timing, and Max Guesses above, then click the center panel when ready to begin!</div>';
      return;
    }
    if (state.clues.length === 0) {
      const p1 = escapeHtml(playerName("A"));
      dom.cluesFeed.innerHTML =
        state.guessOrder === "after"
          ? `<div class="clues-empty">No clues disclosed yet. <strong>${p1}</strong> picks a hint on the right first, then may guess on the left!</div>`
          : `<div class="clues-empty">No clues disclosed yet. <strong>${p1}</strong> can optionally guess on the left, or pick a hint on the right to start!</div>`;
      return;
    }

    dom.cluesFeed.innerHTML = state.clues
      .map(
        (c, idx) => `
      <div class="clue-card ${c.picker === "B" ? "from-b" : ""} ${idx === 0 ? "newest" : ""}">
        <div class="clue-top">
          <span class="clue-label">${c.icon} ${escapeHtml(c.title)}</span>
          <span class="clue-meta">Turn ${c.turn} · ${escapeHtml(playerName(c.picker))}</span>
        </div>
        <div class="clue-value">${escapeHtml(c.value)}</div>
      </div>`
      )
      .join("");
  }

  function renderAll() {
    renderHeader();
    renderMapHud();
    renderAnswers();
    renderHints();
    renderClues();
  }

  // Custom DOM dropdowns (prevents Chrome native <select> misalignment inside CSS-scaled iframes)
  const customSelects = [dom.modeSelect, dom.diffSelect, dom.maxGuessesSelect];

  function syncGuessOrderToggle() {
    if (!dom.guessOrderToggle) return;
    dom.guessOrderToggle.querySelectorAll(".seg-btn").forEach((btn) => {
      const active = btn.dataset.order === state.guessOrder;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function closeAllSelects(except = null) {
    for (const sel of customSelects) {
      if (sel === except) continue;
      sel.classList.remove("open");
      sel.querySelector(".custom-select-menu").classList.add("hidden");
      sel.querySelector(".custom-select-trigger").setAttribute("aria-expanded", "false");
    }
  }

  function syncCustomSelectLabel(sel, value) {
    sel.dataset.value = value;
    const opts = sel.querySelectorAll(".custom-select-opt");
    opts.forEach((opt) => {
      const match = opt.dataset.value === value;
      opt.classList.toggle("selected", match);
      if (match) {
        sel.querySelector(".custom-select-label").textContent = opt.textContent;
      }
    });
  }

  function bindCustomSelect(sel, onChange) {
    const trigger = sel.querySelector(".custom-select-trigger");
    const menu = sel.querySelector(".custom-select-menu");
    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = menu.classList.contains("hidden");
      closeAllSelects(willOpen ? sel : null);
      if (willOpen) {
        sel.classList.add("open");
        menu.classList.remove("hidden");
        trigger.setAttribute("aria-expanded", "true");
      } else {
        closeAllSelects();
      }
    });
    sel.querySelectorAll(".custom-select-opt").forEach((opt) => {
      opt.addEventListener("click", (e) => {
        e.stopPropagation();
        const val = opt.dataset.value;
        closeAllSelects();
        if (sel.dataset.value !== val) {
          onChange(val, opt.textContent);
        }
      });
    });
  }

  let pendingSettingAction = null;

  function closeConfirmResetModal() {
    pendingSettingAction = null;
    dom.confirmResetModal.classList.add("hidden");
  }

  function requestSettingChange(settingName, newLabel, applyChange, resetAlways = false) {
    const gameInProgress = state.phase === "ACTIVE";
    if (gameInProgress) {
      pendingSettingAction = () => {
        applyChange();
        startNewRound();
      };
      dom.confirmResetMsg.textContent = `Changing ${settingName} to "${newLabel}" will reset the current game in progress. Are you sure you want to change this setting?`;
      dom.confirmResetModal.classList.remove("hidden");
      return;
    }
    applyChange();
    if (state.phase === "SETUP") {
      dom.optExtreme.textContent =
        state.mode === "capitals" ? "Extreme (All 195)" : "Extreme (Top 200)";
      syncCustomSelectLabel(dom.diffSelect, state.difficulty);
      state.pool = getActivePool();
      updateStartSummary();
      renderAll();
      publishState();
      return;
    }
    if (resetAlways) {
      startNewRound();
    } else {
      renderAll();
      publishState();
    }
  }

  dom.btnConfirmCancel.addEventListener("click", closeConfirmResetModal);
  dom.confirmResetModal.addEventListener("click", (e) => {
    if (e.target === dom.confirmResetModal) closeConfirmResetModal();
  });
  dom.btnConfirmOk.addEventListener("click", () => {
    const action = pendingSettingAction;
    closeConfirmResetModal();
    if (typeof action === "function") action();
  });

  bindCustomSelect(dom.modeSelect, (val, label) => {
    requestSettingChange("Game Mode", label, () => {
      state.mode = val;
      syncCustomSelectLabel(dom.modeSelect, val);
    }, true);
  });

  bindCustomSelect(dom.diffSelect, (val, label) => {
    requestSettingChange("Difficulty", label, () => {
      state.difficulty = val;
      syncCustomSelectLabel(dom.diffSelect, val);
    }, true);
  });

  bindCustomSelect(dom.maxGuessesSelect, (val, label) => {
    requestSettingChange("Max Guesses", label, () => {
      state.maxGuesses = val === "unlimited" ? 0 : Math.max(1, parseInt(val, 10) || 1);
      syncCustomSelectLabel(dom.maxGuessesSelect, val);
    }, false);
  });

  if (dom.guessOrderToggle) {
    dom.guessOrderToggle.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextOrder = btn.dataset.order;
        if (nextOrder === state.guessOrder) return;
        const label = nextOrder === "after" ? "After Hint" : "Before Hint";
        requestSettingChange("Guess Timing", label, () => {
          state.guessOrder = nextOrder;
          syncGuessOrderToggle();
        }, false);
      });
    });
  }

  dom.btnEndTurn.addEventListener("click", () => {
    if (state.phase !== "ACTIVE" || state.guessOrder !== "after" || !state.hintPickedThisTurn) return;
    advanceTurn();
    renderAll();
    publishState();
    maybePromptCurrentPlayerName();
  });

  dom.nameModalForm.addEventListener("submit", (e) => {
    e.preventDefault();
    closeNameModal(true);
  });

  dom.pillScoreA.addEventListener("click", () => openNameModal("A", true));
  dom.pillScoreB.addEventListener("click", () => openNameModal("B", true));

  document.addEventListener("click", () => closeAllSelects());
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAllSelects();
      if (!dom.confirmResetModal.classList.contains("hidden")) closeConfirmResetModal();
    }
  });

  dom.startOverlay.addEventListener("click", () => {
    if (state.phase === "SETUP") startNewRound();
  });
  dom.startOverlay.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && state.phase === "SETUP") {
      e.preventDefault();
      startNewRound();
    }
  });

  dom.btnNew.addEventListener("click", startNewRound);
  dom.btnPlayAgain.addEventListener("click", startNewRound);
  dom.btnInspectMap.addEventListener("click", () => {
    dom.winOverlay.classList.add("hidden");
  });

  // Allow clicking a 5-second text clue popup to dismiss it early and move it straight to Disclosed Clues
  dom.flashStage.addEventListener("click", () => {
    if (dom.flashStage.querySelector(".text-clue-flash")) {
      finishActiveFlash();
    }
  });

  dom.searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    renderAnswers();
  });

  dom.searchClear.addEventListener("click", () => {
    state.search = "";
    dom.searchInput.value = "";
    renderAnswers();
    dom.searchInput.focus();
  });

  dom.hintTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      state.activeCat = tab.dataset.cat;
      dom.hintTabs.forEach((t) => t.classList.toggle("active", t === tab));
      renderHints();
    });
  });

  const closeRules = () => dom.rulesModal.classList.add("hidden");
  dom.btnRules.addEventListener("click", () => dom.rulesModal.classList.remove("hidden"));
  dom.btnCloseRules.addEventListener("click", closeRules);
  dom.btnRulesOk.addEventListener("click", closeRules);
  dom.rulesModal.addEventListener("click", (e) => {
    if (e.target === dom.rulesModal) closeRules();
  });

  if (dom.btnFullscreen) {
    dom.btnFullscreen.addEventListener("click", () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });
  }

  // --- Live Popup Window Takeover & Seamless Handback Sync ---
  const STATE_KEY = "city_sleuth_live_state_v1";
  const POPUP_KEY = "city_sleuth_popup_lock_v1";
  const IS_IFRAME = window.self !== window.top;
  const INSTANCE_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const syncChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("city_sleuth_sync") : null;
  let applyingRemoteState = false;
  let mapSyncTimer = null;
  let popupOwnedByOther = false;
  let popupHeartbeatInterval = null;

  function serializeState() {
    if (state.phase !== "SETUP" && !state.target) return null;
    const view =
      map && !state.jumpActive && state.target
        ? { lat: map.getCenter().lat, lng: map.getCenter().lng, zoom: map.getZoom() }
        : null;
    return {
      sender: INSTANCE_ID,
      savedAt: Date.now(),
      mode: state.mode,
      difficulty: state.difficulty,
      guessOrder: state.guessOrder,
      maxGuesses: state.maxGuesses,
      targetId: state.target ? state.target.id : null,
      lastTargetId: state.lastTargetId,
      currentPlayer: state.currentPlayer,
      phase: state.phase,
      winner: state.winner,
      guessedThisTurn: state.guessedThisTurn,
      hintPickedThisTurn: state.hintPickedThisTurn,
      wrongGuessesByPlayer: { ...state.wrongGuessesByPlayer },
      playerNames: { ...state.playerNames },
      playerNamed: { ...state.playerNamed },
      turn: state.turn,
      scores: { ...state.scores },
      zoomIdx: state.zoomIdx,
      clockOn: state.clockOn,
      usedHints: { ...state.usedHints },
      wrongIds: Array.from(state.wrongIds),
      clues: state.clues.slice(),
      compassBadges: state.compassBadges.slice(),
      activeCat: state.activeCat,
      mapView: view,
    };
  }

  function restoreState(snap) {
    if (!snap) return false;
    if (snap.phase === "SETUP") {
      applyingRemoteState = true;
      try {
        state.mode = snap.mode || "capitals";
        state.difficulty = snap.difficulty || "easiest";
        state.guessOrder = snap.guessOrder === "after" ? "after" : "before";
        state.maxGuesses = typeof snap.maxGuesses === "number" ? snap.maxGuesses : 0;
        state.scores = snap.scores ? { A: snap.scores.A || 0, B: snap.scores.B || 0 } : { A: 0, B: 0 };
        state.playerNames = snap.playerNames
          ? { A: snap.playerNames.A || "Player A", B: snap.playerNames.B || "Player B" }
          : { A: "Player A", B: "Player B" };
        state.playerNamed = snap.playerNamed
          ? { A: !!snap.playerNamed.A, B: !!snap.playerNamed.B }
          : { A: false, B: false };
        enterSetupScreen();
        return true;
      } finally {
        applyingRemoteState = false;
      }
    }
    if (!snap.targetId) return false;
    const prevMode = state.mode;
    const prevDiff = state.difficulty;
    state.mode = snap.mode || "capitals";
    state.difficulty = snap.difficulty || "easiest";
    const pool = getActivePool();
    const chosen = pool.find((x) => x.id === snap.targetId);
    if (!chosen) {
      state.mode = prevMode;
      state.difficulty = prevDiff;
      return false;
    }

    applyingRemoteState = true;
    try {
      clearActiveTimers();
      dom.startOverlay.classList.add("hidden");
      state.pool = pool;
      dom.optExtreme.textContent =
        state.mode === "capitals" ? "Extreme (All 195)" : "Extreme (Top 200)";
      syncCustomSelectLabel(dom.modeSelect, state.mode);
      syncCustomSelectLabel(dom.diffSelect, state.difficulty);
      state.guessOrder = snap.guessOrder === "after" ? "after" : "before";
      state.maxGuesses = typeof snap.maxGuesses === "number" ? snap.maxGuesses : 0;
      syncCustomSelectLabel(dom.maxGuessesSelect, state.maxGuesses === 0 ? "unlimited" : String(state.maxGuesses));
      syncGuessOrderToggle();

      state.target = chosen;
      state.targetMeta = COUNTRIES_META[chosen.country];
      state.lastTargetId = snap.lastTargetId || chosen.id;
      state.currentPlayer = snap.currentPlayer || "A";
      state.phase = snap.phase || "ACTIVE";
      state.winner = snap.winner || null;
      state.guessedThisTurn = !!snap.guessedThisTurn;
      state.hintPickedThisTurn = !!snap.hintPickedThisTurn;
      state.wrongGuessesByPlayer = snap.wrongGuessesByPlayer
        ? { A: snap.wrongGuessesByPlayer.A || 0, B: snap.wrongGuessesByPlayer.B || 0 }
        : { A: 0, B: 0 };
      state.playerNames = snap.playerNames
        ? { A: snap.playerNames.A || "Player A", B: snap.playerNames.B || "Player B" }
        : { A: "Player A", B: "Player B" };
      state.playerNamed = snap.playerNamed
        ? { A: !!snap.playerNamed.A, B: !!snap.playerNamed.B }
        : { A: false, B: false };
      if (state.playerNamed[state.currentPlayer] && !dom.nameModal.classList.contains("hidden")) {
        dom.nameModal.classList.add("hidden");
        namePromptPlayer = null;
      }
      state.turn = snap.turn || 1;
      state.scores = snap.scores ? { A: snap.scores.A || 0, B: snap.scores.B || 0 } : { A: 0, B: 0 };
      state.zoomIdx = Math.min(ZOOM_STEPS.length - 1, Math.max(0, snap.zoomIdx || 0));
      state.clockOn = !!snap.clockOn;
      state.usedHints = snap.usedHints ? { ...snap.usedHints } : {};
      state.wrongIds = new Set(Array.isArray(snap.wrongIds) ? snap.wrongIds : []);
      state.clues = Array.isArray(snap.clues) ? snap.clues.slice() : [];
      state.compassBadges = Array.isArray(snap.compassBadges) ? snap.compassBadges.slice() : [];
      state.activeCat = snap.activeCat || "all";

      dom.hintTabs.forEach((t) => t.classList.toggle("active", t.dataset.cat === state.activeCat));
      computeDerivedOrders(chosen);

      map.dragging.enable();
      map.scrollWheelZoom.enable();
      map.doubleClickZoom.enable();
      map.setMaxBounds(null);

      if (state.phase === "GAME_OVER") {
        map.setMinZoom(2);
        const v = snap.mapView || { lat: chosen.lat, lng: chosen.lng, zoom: 12 };
        map.setView([v.lat, v.lng], v.zoom, { animate: false });
      } else {
        const minZ = ZOOM_STEPS[state.zoomIdx].z;
        map.setMinZoom(minZ);
        const v = snap.mapView || { lat: chosen.lat, lng: chosen.lng, zoom: minZ };
        map.setView([v.lat, v.lng], Math.max(minZ, v.zoom), { animate: false });
        updateMapBounds(chosen.lat, chosen.lng, minZ);
      }

      rebuildAllOverlays();

      if (state.clockOn) {
        startLocalClock(chosen.tz);
      } else {
        dom.clockPill.classList.add("hidden");
      }

      if (state.phase === "GAME_OVER" && state.winner) {
        const modeLabel = state.mode === "capitals" ? "Capitals" : "Urban Areas";
        dom.winTitle.textContent =
          state.winner === "DRAW" ? "Draw — Both Out of Guesses!" : `${playerName(state.winner)} Wins!`;
        dom.winCity.textContent = `${chosen.city}, ${chosen.country}`;
        dom.winStats.textContent =
          state.winner === "DRAW"
            ? `Neither player solved it after ${state.clues.length} hint${state.clues.length === 1 ? "" : "s"} (${modeLabel} · ${state.pool.length} cities).`
            : `Solved on Turn ${state.turn} after ${state.clues.length} hint${state.clues.length === 1 ? "" : "s"} (${modeLabel} · ${state.pool.length} cities).`;
        dom.winOverlay.classList.remove("hidden");
      } else {
        dom.winOverlay.classList.add("hidden");
      }

      renderAll();
      return true;
    } finally {
      applyingRemoteState = false;
    }
  }

  function readStoredState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return null;
      const snap = JSON.parse(raw);
      if (!snap || !snap.savedAt || Date.now() - snap.savedAt > 12 * 3600 * 1000) return null;
      return snap;
    } catch (_) {
      return null;
    }
  }

  function readPopupLock() {
    try {
      const raw = localStorage.getItem(POPUP_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function publishState() {
    if (applyingRemoteState) return;
    if (IS_IFRAME && popupOwnedByOther) return;
    const snap = serializeState();
    if (!snap) return;
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(snap));
    } catch (_) {}
    if (syncChannel) {
      try {
        syncChannel.postMessage({ type: "STATE_UPDATE", sender: INSTANCE_ID, state: snap });
      } catch (_) {}
    }
  }

  function scheduleMapSync() {
    if (applyingRemoteState || state.jumpActive) return;
    if (IS_IFRAME && popupOwnedByOther) return;
    clearTimeout(mapSyncTimer);
    mapSyncTimer = setTimeout(() => publishState(), 250);
  }

  function setIframeHandoffOverlay(active) {
    popupOwnedByOther = active;
    if (active && dom.nameModal) {
      dom.nameModal.classList.add("hidden");
      namePromptPlayer = null;
    }
    if (dom.popupHandoffOverlay) {
      dom.popupHandoffOverlay.classList.toggle("hidden", !active);
    }
  }

  function reclaimInIframe(latestSnap = null, silent = false) {
    const snap = latestSnap || readStoredState();
    if (snap) restoreState(snap);
    setIframeHandoffOverlay(false);
    if (map) setTimeout(() => map.invalidateSize({ pan: false }), 50);
    if (!silent) {
      showToast("Popup closed — live game seamlessly resumed here!", true);
    }
    maybePromptCurrentPlayerName();
  }

  function handleSyncMessage(msg) {
    if (!msg || msg.sender === INSTANCE_ID) return;
    if (IS_IFRAME) {
      if (msg.type === "POPUP_OPENED") {
        setIframeHandoffOverlay(true);
      } else if (msg.type === "STATE_UPDATE" && msg.state) {
        restoreState(msg.state);
      } else if (msg.type === "POPUP_CLOSED") {
        reclaimInIframe(msg.state || null, false);
      }
    } else {
      if (msg.type === "STATE_UPDATE" && msg.state) {
        restoreState(msg.state);
      }
    }
  }

  if (syncChannel) {
    syncChannel.onmessage = (e) => handleSyncMessage(e.data);
  }

  window.addEventListener("storage", (e) => {
    if (e.key === STATE_KEY && e.newValue) {
      try {
        const snap = JSON.parse(e.newValue);
        if (snap && snap.sender !== INSTANCE_ID) restoreState(snap);
      } catch (_) {}
    } else if (IS_IFRAME && e.key === POPUP_KEY) {
      if (!e.newValue && popupOwnedByOther) {
        reclaimInIframe(null, false);
      } else if (e.newValue) {
        try {
          const lock = JSON.parse(e.newValue);
          if (lock && lock.id !== INSTANCE_ID) setIframeHandoffOverlay(true);
        } catch (_) {}
      }
    }
  });

  if (dom.btnResumeHere) {
    dom.btnResumeHere.addEventListener("click", () => {
      try {
        localStorage.removeItem(POPUP_KEY);
      } catch (_) {}
      reclaimInIframe(null, false);
    });
  }

  initMap();

  if (!IS_IFRAME) {
    // Popup / standalone window: take over existing live game state if available!
    const existing = readStoredState();
    if (!existing || !restoreState(existing)) {
      enterSetupScreen();
    } else {
      // Immediately announce takeover & refresh lock
      publishState();
      maybePromptCurrentPlayerName();
    }

    const writePopupLock = () => {
      try {
        localStorage.setItem(POPUP_KEY, JSON.stringify({ id: INSTANCE_ID, ts: Date.now() }));
      } catch (_) {}
    };
    writePopupLock();
    if (syncChannel) {
      try {
        syncChannel.postMessage({ type: "POPUP_OPENED", sender: INSTANCE_ID });
      } catch (_) {}
    }
    popupHeartbeatInterval = setInterval(writePopupLock, 1500);

    const handBackToIframe = () => {
      flushPendingClue();
      clearInterval(popupHeartbeatInterval);
      const snap = serializeState();
      if (snap) {
        try {
          localStorage.setItem(STATE_KEY, JSON.stringify(snap));
        } catch (_) {}
      }
      try {
        const cur = readPopupLock();
        if (cur && cur.id === INSTANCE_ID) localStorage.removeItem(POPUP_KEY);
      } catch (_) {}
      if (syncChannel) {
        try {
          syncChannel.postMessage({ type: "POPUP_CLOSED", sender: INSTANCE_ID, state: snap });
        } catch (_) {}
      }
    };
    window.addEventListener("beforeunload", handBackToIframe);
    window.addEventListener("pagehide", handBackToIframe);
  } else {
    // Embedded iframe: check if a popup is already alive, otherwise show the pre-game Setup screen
    const lock = readPopupLock();
    const existing = readStoredState();
    if (lock && Date.now() - lock.ts < 4500 && existing && restoreState(existing)) {
      setIframeHandoffOverlay(true);
    } else {
      enterSetupScreen();
    }

    // Watchdog: if popup closes abruptly without firing beforeunload, auto-reclaim after stale heartbeat
    setInterval(() => {
      if (!popupOwnedByOther) return;
      const cur = readPopupLock();
      if (!cur || Date.now() - cur.ts > 4500) {
        reclaimInIframe(null, false);
      }
    }, 2000);
  }
})();
