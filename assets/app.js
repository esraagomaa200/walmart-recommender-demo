/* Walmart Recommendation System — static demo client
 * ---------------------------------------------------------------------------
 * Mirrors the original Flask app (app.py):
 *   - search  : first product whose name contains the query (case-insensitive)
 *   - results : the 12 most cosine-similar products by TF-IDF over "Product Tags"
 * The TF-IDF + cosine similarity output is precomputed in data/recs.json.
 */
(function () {
  "use strict";

  var THEME_KEY = "walmart_demo_theme";
  var FAV_KEY = "walmart_demo_favs";
  var MAX_RESULTS = 12;
  var MAX_SUGGESTIONS = 8;

  // Sample search chips (only the ones that actually match products are shown).
  var SEED_TERMS = [
    "Nail Polish",
    "Shampoo",
    "Lipstick",
    "Hair Color",
    "Toothpaste",
    "Coffee",
    "Body Wash",
    "Lotion",
    "Sunscreen",
    "Razor",
    "Makeup",
    "Conditioner",
  ];

  var PLACEHOLDER =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">' +
        '<rect width="240" height="240" rx="24" fill="#e2e8f0"/>' +
        '<g fill="none" stroke="#94a3b8" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="96" cy="168" r="12"/><circle cx="160" cy="168" r="12"/>' +
        '<path d="M56 68h22l20 88h84l16-62H88"/></g>' +
        '<text x="120" y="218" text-anchor="middle" font-family="Arial, sans-serif" font-size="15" fill="#64748b">No image</text>' +
        "</svg>"
    );

  var state = {
    catalog: null,
    recs: null,
    stats: null,
    favorites: loadFavorites(),
    activeIdx: -1, // highlighted suggestion
    suggestions: [],
    currentQuery: "",
    currentSeed: -1,
    loaded: false,
  };

  var els = {
    form: document.getElementById("searchForm"),
    input: document.getElementById("searchInput"),
    suggestions: document.getElementById("suggestions"),
    chips: document.getElementById("chips"),
    dataStatus: document.getElementById("dataStatus"),
    errorBox: document.getElementById("errorBox"),
    errorTitle: document.getElementById("errorTitle"),
    errorHint: document.getElementById("errorHint"),
    resultsSection: document.getElementById("resultsSection"),
    resultsQuery: document.getElementById("resultsQuery"),
    resultsMeta: document.getElementById("resultsMeta"),
    resultsGrid: document.getElementById("resultsGrid"),
    popularSection: document.getElementById("popularSection"),
    popularGrid: document.getElementById("popularGrid"),
    themeToggle: document.getElementById("themeToggle"),
    brandLink: document.getElementById("brandLink"),
    statVocab: document.getElementById("statVocab"),
    statProducts: document.getElementById("statProducts"),
  };

  var reduceMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- helpers ----------

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function loadFavorites() {
    try {
      var raw = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
      return new Set(Array.isArray(raw) ? raw.filter(Number.isInteger) : []);
    } catch (err) {
      return new Set();
    }
  }

  function saveFavorites() {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(state.favorites)));
    } catch (err) {
      /* storage unavailable — favourites stay in memory only */
    }
  }

  function formatPrice(price) {
    if (price == null || Number.isNaN(price)) return "";
    return "$" + Number(price).toFixed(2);
  }

  function formatCount(n) {
    if (!n) return "";
    try {
      return n.toLocaleString("en-US");
    } catch (err) {
      return String(n);
    }
  }

  function heartSvg() {
    return (
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"></path></svg>'
    );
  }

  // ---------- card rendering ----------

  function cardHtml(product, index, opts) {
    opts = opts || {};
    var hasScore = typeof opts.score === "number";
    var isFav = state.favorites.has(index);
    var ratingHtml =
      product.r > 0
        ? '<span class="rating" title="Average customer rating">&#9733; ' +
          esc(product.r.toFixed(1)) +
          (product.v > 0 ? " <small>(" + esc(formatCount(product.v)) + ")</small>" : "") +
          "</span>"
        : '<span class="rating is-empty">No rating yet</span>';
    var price = formatPrice(product.p);
    var searchable = opts.searchable ? " data-search=\"" + esc(product.n) + "\"" : "";

    return (
      '<article class="card"' + searchable + ' aria-label="' + esc(product.n) + '">' +
      '<div class="card-media">' +
      '<img src="' + esc(product.i || PLACEHOLDER) + '" alt="' + esc(product.n) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer"' +
      (product.i ? "" : ' class="is-placeholder"') + ">" +
      (hasScore ? '<span class="match-badge" title="Cosine similarity with the searched product">' + Math.round(opts.score * 100) + "% match</span>" : "") +
      '<button type="button" class="fav-btn' + (isFav ? " is-fav" : "") + '" data-fav="' + index + '" aria-pressed="' + (isFav ? "true" : "false") + '" aria-label="' + (isFav ? "Remove from favourites" : "Save to favourites") + '" title="Save to favourites">' +
      heartSvg() +
      "</button>" +
      "</div>" +
      '<div class="card-body">' +
      '<p class="card-brand">' + esc(product.b || "Unbranded") + "</p>" +
      '<h3 class="card-title" title="' + esc(product.n) + '">' + esc(product.n) + "</h3>" +
      (product.c ? '<p class="card-cat">' + esc(product.c) + "</p>" : "") +
      '<div class="card-foot">' + ratingHtml +
      (price ? '<span class="price">' + esc(price) + "</span>" : "") +
      "</div>" +
      "</div>" +
      "</article>"
    );
  }

  function attachImageFallbacks(container) {
    var imgs = container.querySelectorAll("img");
    for (var i = 0; i < imgs.length; i++) {
      (function (img) {
        if (img.getAttribute("src") === PLACEHOLDER) return;
        img.addEventListener(
          "error",
          function () {
            img.src = PLACEHOLDER;
            img.classList.add("is-placeholder");
          },
          { once: true }
        );
      })(imgs[i]);
    }
  }

  function renderSkeletons(container, count) {
    var html = "";
    for (var i = 0; i < count; i++) {
      html +=
        '<div class="card skeleton-card" aria-hidden="true">' +
        '<div class="sk sk-media"></div>' +
        '<div class="card-body">' +
        '<div class="sk sk-line w-40"></div>' +
        '<div class="sk sk-line w-80"></div>' +
        '<div class="sk sk-line w-60"></div>' +
        "</div></div>";
    }
    container.innerHTML = html;
  }

  // ---------- popular picks ----------

  function renderPopular() {
    var catalog = state.catalog;
    var picks = [];
    for (var i = 0; i < catalog.length; i++) {
      if (catalog[i].r >= 4.2 && catalog[i].i) picks.push(i);
    }
    picks.sort(function (a, b) {
      return (catalog[b].v || 0) - (catalog[a].v || 0) || a - b;
    });
    var chosen = picks.slice(0, 8);
    els.popularGrid.innerHTML = chosen
      .map(function (idx) {
        return cardHtml(catalog[idx], idx, { searchable: true });
      })
      .join("");
    attachImageFallbacks(els.popularGrid);
  }

  // ---------- chips ----------

  function renderChips() {
    var catalog = state.catalog;
    var html = "";
    for (var t = 0; t < SEED_TERMS.length; t++) {
      var term = SEED_TERMS[t];
      var needle = term.toLowerCase();
      var hasMatch = catalog.some(function (p) {
        return p.n.toLowerCase().indexOf(needle) !== -1;
      });
      if (hasMatch) {
        html +=
          '<button type="button" class="chip" data-term="' + esc(term) + '">' + esc(term) + "</button>";
      }
    }
    els.chips.innerHTML = html;
  }

  // ---------- suggestions ----------

  function closeSuggestions() {
    els.suggestions.hidden = true;
    els.suggestions.innerHTML = "";
    els.input.setAttribute("aria-expanded", "false");
    state.suggestions = [];
    state.activeIdx = -1;
  }

  function highlightSuggestion() {
    var buttons = els.suggestions.querySelectorAll(".suggestion-btn");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle("active", i === state.activeIdx);
      if (i === state.activeIdx) buttons[i].scrollIntoView({ block: "nearest" });
    }
  }

  function openSuggestions(query) {
    var q = query.trim().toLowerCase();
    if (!q || !state.catalog) {
      closeSuggestions();
      return;
    }
    var catalog = state.catalog;
    var matches = [];
    for (var i = 0; i < catalog.length && matches.length < MAX_SUGGESTIONS; i++) {
      if (catalog[i].n.toLowerCase().indexOf(q) !== -1) matches.push(i);
    }
    if (!matches.length) {
      closeSuggestions();
      return;
    }
    state.suggestions = matches;
    state.activeIdx = -1;
    els.suggestions.innerHTML = matches
      .map(function (idx, pos) {
        var p = catalog[idx];
        var meta = [];
        if (p.b) meta.push(p.b);
        if (p.p != null) meta.push(formatPrice(p.p));
        return (
          '<li role="option" aria-selected="false">' +
          '<button type="button" class="suggestion-btn" data-pos="' + pos + '" role="option">' +
          '<span class="suggestion-name">' + esc(p.n) + "</span>" +
          (meta.length ? '<span class="suggestion-meta">' + esc(meta.join(" · ")) + "</span>" : "") +
          "</button></li>"
        );
      })
      .join("");
    els.suggestions.hidden = false;
    els.input.setAttribute("aria-expanded", "true");
  }

  function chooseSuggestion(pos) {
    var idx = state.suggestions[pos];
    if (idx == null || !state.catalog) return;
    var name = state.catalog[idx].n;
    els.input.value = name;
    closeSuggestions();
    submitSearch(name);
  }

  // ---------- core recommendation flow ----------

  function firstMatch(query) {
    var q = query.toLowerCase();
    var catalog = state.catalog;
    for (var i = 0; i < catalog.length; i++) {
      if (catalog[i].n.toLowerCase().indexOf(q) !== -1) return i;
    }
    return -1;
  }

  function recommendationsFor(index) {
    var neighbors = state.recs.neighbors[index];
    var scores = state.recs.scores[index];
    var out = [];
    for (var k = 0; k < neighbors.length && out.length < MAX_RESULTS; k++) {
      var j = neighbors[k];
      if (j === index) continue; // never recommend the seed product itself
      out.push({ index: j, score: scores[k] });
    }
    return out;
  }

  var DEFAULT_STATUS = "";

  function showError(title, hint) {
    els.errorTitle.textContent = title;
    els.errorHint.textContent = hint;
    els.errorBox.hidden = false;
    els.resultsSection.hidden = true;
    els.popularSection.hidden = false;
    els.dataStatus.textContent = DEFAULT_STATUS;
  }

  function resetToDefault() {
    closeSuggestions();
    els.errorBox.hidden = true;
    els.resultsSection.hidden = true;
    els.popularSection.hidden = false;
    els.resultsGrid.innerHTML = "";
    state.currentQuery = "";
    state.currentSeed = -1;
    els.dataStatus.textContent = DEFAULT_STATUS;
  }

  function renderSearch(query, scrollToResults) {
    if (!state.loaded) return;
    var q = String(query || "").trim();
    state.currentQuery = q;

    if (!q) {
      showError("Type a product name first", "Try \u201Cshampoo\u201D, \u201Clipstick\u201D or pick one of the suggestions below.");
      return;
    }

    var seed = firstMatch(q);
    state.currentSeed = seed;

    if (seed === -1) {
      showError(
        "Product not found :(",
        "No product name contains \u201C" + q + "\u201D. Try a more general keyword like \u201Cshampoo\u201D or \u201Cnail polish\u201D."
      );
      return;
    }

    var recs = recommendationsFor(seed);
    var seedProduct = state.catalog[seed];

    els.resultsQuery.textContent = "\u201C" + q + "\u201D";
    els.resultsMeta.innerHTML =
      "Closest match: <strong>" + esc(seedProduct.n) + "</strong> &middot; " +
      recs.length + " most similar products of " + esc(formatCount(state.catalog.length)) +
      ", ranked by cosine similarity.";

    els.resultsGrid.innerHTML = recs
      .map(function (rec) {
        return cardHtml(state.catalog[rec.index], rec.index, { score: rec.score });
      })
      .join("");
    attachImageFallbacks(els.resultsGrid);

    els.errorBox.hidden = true;
    els.popularSection.hidden = true;
    els.resultsSection.hidden = false;
    els.dataStatus.textContent =
      "Showing " + recs.length + " recommendations similar to \u201C" + seedProduct.n + "\u201D.";

    if (scrollToResults) {
      els.resultsSection.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "start",
      });
    }
  }

  function parseHash() {
    var hash = window.location.hash || "";
    if (hash.indexOf("#q=") !== 0) return "";
    try {
      return decodeURIComponent(hash.slice(3).replace(/\+/g, " "));
    } catch (err) {
      return "";
    }
  }

  function submitSearch(query, opts) {
    opts = opts || {};
    var q = String(query || "").trim();
    if (!state.loaded) return;
    closeSuggestions();

    if (!q) {
      renderSearch("", false);
      return;
    }

    var nextHash = "#q=" + encodeURIComponent(q);
    if (window.location.hash !== nextHash && opts.updateHash !== false) {
      // hashchange handler renders the result
      window.location.hash = nextHash;
    } else {
      renderSearch(q, opts.scroll !== false);
    }
  }

  function handleHashChange() {
    var q = parseHash();
    if (q) {
      els.input.value = q;
      renderSearch(q, true);
    } else {
      resetToDefault();
    }
  }

  // ---------- favourites ----------

  function toggleFavorite(index) {
    if (state.favorites.has(index)) state.favorites.delete(index);
    else state.favorites.add(index);
    saveFavorites();

    var buttons = document.querySelectorAll('[data-fav="' + index + '"]');
    for (var i = 0; i < buttons.length; i++) {
      var isFav = state.favorites.has(index);
      buttons[i].classList.toggle("is-fav", isFav);
      buttons[i].setAttribute("aria-pressed", isFav ? "true" : "false");
      buttons[i].setAttribute("aria-label", isFav ? "Remove from favourites" : "Save to favourites");
    }
  }

  // ---------- theme ----------

  function syncThemeButton() {
    var dark = document.documentElement.classList.contains("dark");
    els.themeToggle.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    els.themeToggle.title = dark ? "Switch to light mode" : "Switch to dark mode";
  }

  function toggleTheme() {
    document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem(
        THEME_KEY,
        document.documentElement.classList.contains("dark") ? "dark" : "light"
      );
    } catch (err) {
      /* ignore */
    }
    syncThemeButton();
  }

  // ---------- events ----------

  function bindEvents() {
    els.form.addEventListener("submit", function (e) {
      e.preventDefault();
      submitSearch(els.input.value);
    });

    els.input.addEventListener("input", function () {
      openSuggestions(els.input.value);
    });

    els.input.addEventListener("keydown", function (e) {
      if (els.suggestions.hidden) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        state.activeIdx = (state.activeIdx + 1) % state.suggestions.length;
        highlightSuggestion();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        state.activeIdx =
          (state.activeIdx - 1 + state.suggestions.length) % state.suggestions.length;
        highlightSuggestion();
      } else if (e.key === "Enter" && state.activeIdx >= 0) {
        e.preventDefault();
        chooseSuggestion(state.activeIdx);
      } else if (e.key === "Escape") {
        closeSuggestions();
      }
    });

    els.suggestions.addEventListener("mousedown", function (e) {
      var btn = e.target.closest(".suggestion-btn");
      if (!btn) return;
      e.preventDefault();
      chooseSuggestion(Number(btn.getAttribute("data-pos")));
    });

    document.addEventListener("mousedown", function (e) {
      if (!e.target.closest(".search-field")) closeSuggestions();
    });

    els.chips.addEventListener("click", function (e) {
      var chip = e.target.closest(".chip");
      if (!chip) return;
      var term = chip.getAttribute("data-term");
      els.input.value = term;
      submitSearch(term);
    });

    els.resultsGrid.addEventListener("click", function (e) {
      var fav = e.target.closest(".fav-btn");
      if (fav) toggleFavorite(Number(fav.getAttribute("data-fav")));
    });

    els.popularGrid.addEventListener("click", function (e) {
      var fav = e.target.closest(".fav-btn");
      if (fav) {
        e.stopPropagation();
        toggleFavorite(Number(fav.getAttribute("data-fav")));
        return;
      }
      var card = e.target.closest(".card[data-search]");
      if (!card) return;
      var name = card.getAttribute("data-search");
      els.input.value = name;
      submitSearch(name);
    });

    els.themeToggle.addEventListener("click", toggleTheme);

    els.brandLink.addEventListener("click", function (e) {
      e.preventDefault();
      els.input.value = "";
      if (window.location.hash) {
        window.location.hash = "";
      } else {
        resetToDefault();
      }
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    });

    window.addEventListener("hashchange", handleHashChange);
  }

  // ---------- boot ----------

  function loadJson(url) {
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error(url + " -> HTTP " + res.status);
      return res.json();
    });
  }

  function init() {
    syncThemeButton();
    bindEvents();
    els.errorBox.hidden = true;
    els.resultsSection.hidden = true;
    renderSkeletons(els.popularGrid, 8);

    Promise.all([
      loadJson("data/catalog.json"),
      loadJson("data/recs.json"),
      loadJson("data/stats.json"),
    ])
      .then(function (results) {
        state.catalog = results[0];
        state.recs = results[1];
        state.stats = results[2];
        state.loaded = true;

        var count = formatCount(state.catalog.length);
        DEFAULT_STATUS =
          count + " products loaded \u00B7 " + state.recs.topN + " recommendations per search \u00B7 runs entirely in your browser";
        els.dataStatus.textContent = DEFAULT_STATUS;

        if (els.statVocab) els.statVocab.textContent = formatCount(state.stats.vocabulary);
        if (els.statProducts) els.statProducts.textContent = count;

        renderChips();
        renderPopular();

        var initial = parseHash();
        if (initial) {
          els.input.value = initial;
          renderSearch(initial, false);
        }
      })
      .catch(function (err) {
        els.dataStatus.textContent =
          "Could not load the product data. Please refresh the page (" + err.message + ").";
        els.dataStatus.style.color = "var(--red)";
        els.popularGrid.innerHTML = "";
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
