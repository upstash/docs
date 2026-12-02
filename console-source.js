/**
 * Sign-ups happen on console.upstash.com, but Google Analytics treats these
 * docs and console.upstash.com as the same site: a visitor who arrives from
 * Google or a blogger's UTM link, reads a few pages here and then opens the
 * console is recorded as direct there. So the visit's own source is remembered
 * and added to console links: its utm_source/medium/campaign/id tags, and its
 * external referrer as `ga_ref`, which the console reports as the page
 * referrer. It is kept in localStorage, so docs pages opened in new tabs share
 * it, as they share the Google Analytics session.
 *
 * upstash.com does the same with the same storage key, so a visit that moves
 * between upstash.com and these docs keeps one source.
 */
(function () {
  var ENTRY_KEY = "upstash_entry_source";
  /** Read by the console, which sends it to Google Analytics as the page referrer. */
  var REFERRER_PARAM = "ga_ref";
  // Only the tags attribution needs: utm_term and utm_content can carry an email address.
  var UTM_PARAMETER = /^utm_(?:source|medium|campaign|id)$/;
  /** Google Analytics' page referrer limit. */
  var MAX_REFERRER_LENGTH = 420;
  /** Google Analytics' session timeout: a visit idle longer than this is a new, direct one. */
  var ENTRY_TTL_MS = 30 * 60 * 1000;
  var CONSOLE_HOST = "console.upstash.com";
  /** How often activity may refresh the entry: a session only needs minutes. */
  var TOUCH_INTERVAL_MS = 60 * 1000;
  var lastTouch = 0;

  function isUpstashHost(host) {
    return host === "upstash.com" || host.endsWith(".upstash.com");
  }

  function readEntry() {
    var entry = JSON.parse(localStorage.getItem(ENTRY_KEY) || "null");
    if (!entry || typeof entry.at !== "number") return undefined;
    return Date.now() - entry.at < ENTRY_TTL_MS ? entry : undefined;
  }

  /** Marks the visit as still active. */
  function touchEntrySource() {
    var now = Date.now();
    if (now - lastTouch < TOUCH_INTERVAL_MS) return;
    lastTouch = now;
    try {
      var entry = readEntry();
      if (entry) {
        entry.at = now;
        localStorage.setItem(ENTRY_KEY, JSON.stringify(entry));
      }
    } catch (error) {
      // Storage blocked: nothing to keep fresh.
    }
  }

  /**
   * Remembers this page load's source: an external referrer, or utm tags. As
   * in Google Analytics, utm tags on a link from an Upstash page do not replace
   * a live source. Any other page load, and activity on the page, keeps a live
   * entry fresh, as they keep a session going.
   */
  function recordEntrySource() {
    try {
      var utm = Array.from(new URLSearchParams(window.location.search).entries()).filter(
        function (pair) {
          return UTM_PARAMETER.test(pair[0]) && pair[1];
        },
      );
      var referrer;
      var internal = false;
      if (document.referrer) {
        var url = new URL(document.referrer);
        // The page's own host too, for previews and localhost.
        internal = isUpstashHost(url.hostname) || url.hostname === window.location.hostname;
        if (url.protocol.startsWith("http") && !internal) {
          // Origin and path only: a referrer's query can hold search terms.
          referrer = (url.origin + url.pathname).slice(0, MAX_REFERRER_LENGTH);
        }
      }
      if (!referrer && (utm.length === 0 || (internal && readEntry()))) {
        touchEntrySource();
        return;
      }
      localStorage.setItem(
        ENTRY_KEY,
        JSON.stringify({ referrer: referrer, utm: utm, at: Date.now() }),
      );
    } catch (error) {
      // Storage blocked or a malformed referrer: console links go out as they are.
    }
  }

  /**
   * Adds the remembered source to a console link: its utm tags unless the link
   * has utm tags of its own, and `ga_ref` unless the link already has one.
   */
  function addEntrySource(url) {
    try {
      var entry = readEntry();
      if (!entry) return;
      var hasUtm = Array.from(url.searchParams.keys()).some(function (key) {
        return key.startsWith("utm_");
      });
      if (!hasUtm && Array.isArray(entry.utm)) {
        entry.utm.forEach(function (pair) {
          url.searchParams.set(pair[0], pair[1]);
        });
      }
      if (entry.referrer && !url.searchParams.has(REFERRER_PARAM)) {
        url.searchParams.set(REFERRER_PARAM, entry.referrer);
      }
    } catch (error) {
      // Storage blocked or a malformed entry: the link keeps its own params.
    }
  }

  function findAnchor(event) {
    var target = event.target;
    return target instanceof Element ? target.closest("a[href]") : null;
  }

  /**
   * The link as the page wrote it. decorateConsoleLink keeps that in
   * `data-original-href`, but only while the href is still the one it set: the
   * page may since have given the link a new href, and that one is the link as
   * written.
   */
  function writtenHref(anchor) {
    var href = anchor.getAttribute("href") || "";
    var data = anchor.dataset;
    return data.originalHref !== undefined && href === data.decoratedHref
      ? data.originalHref
      : href;
  }

  /**
   * Rebuilt from the link as written each time, so a source that has since
   * expired is not left on a link decorated earlier.
   */
  function decorateConsoleLink(anchor) {
    var written = writtenHref(anchor);
    var url;
    try {
      url = new URL(written, window.location.href);
    } catch (error) {
      return;
    }
    if (url.hostname !== CONSOLE_HOST) return;
    var plain = url.href;
    addEntrySource(url);
    if (url.href === plain) {
      // Nothing to add (any more): put the link back as written.
      if (anchor.getAttribute("href") !== written) anchor.setAttribute("href", written);
      delete anchor.dataset.originalHref;
      delete anchor.dataset.decoratedHref;
      return;
    }
    anchor.dataset.originalHref = written;
    anchor.dataset.decoratedHref = url.href;
    anchor.setAttribute("href", url.href);
  }

  recordEntrySource();

  // On pointerdown, before any navigation starts, so middle clicks and "Open in
  // new tab" from the context menu (also opened from the keyboard) carry the
  // source too. Keyboard activation fires only click, so click decorates as well.
  ["pointerdown", "contextmenu", "click"].forEach(function (type) {
    document.addEventListener(
      type,
      function (event) {
        var anchor = findAnchor(event);
        if (anchor) decorateConsoleLink(anchor);
      },
      true,
    );
  });
  // Reading, scrolling and keyboard navigation keep the visit active too.
  ["pointerdown", "keydown", "scroll"].forEach(function (type) {
    document.addEventListener(type, touchEntrySource, { capture: true, passive: true });
  });
})();
