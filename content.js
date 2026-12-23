(async function () {
  if (window.__htmlElementsBookmarkLoaded) return;
  window.__htmlElementsBookmarkLoaded = true;

  const DISABLED_HOSTS_KEY = "disabledHosts";
  const SETTINGS_KEY = "settings";
  const FAB_POS_KEY = "fabPosition";
  const STABLE_ATTRS = ["data-block-id", "data-testid", "data-id", "data-node-id", "name"];
  const FAB_SIZE = 34;
  const PANEL_WIDTH = 260;
  const PANEL_HEIGHT = 320;
  const PANEL_GAP = 8;
  const EDGE_MARGIN = 8;
  const CLOSE_DELAY_MS = 180;

  const hostKey = location.hostname || location.pathname;
  const panelURL = chrome.runtime.getURL("panel.html");

  let fabHost = null;
  let fabBtn = null;
  let iframe = null;
  let hoverBox = null;
  let styleInjected = false;
  let selecting = false;
  let currentEl = null;
  let panelOpen = false;
  let panelPinned = false;
  let closeTimer = null;
  let dragging = false;
  let fabX = 0;
  let fabY = 100;
  let lastPageKey = "";

  function getPageKey() {
    return location.origin + location.pathname + location.search;
  }

  function syncPageKey() {
    const nextKey = getPageKey();
    if (nextKey !== lastPageKey) {
      lastPageKey = nextKey;
      if (iframe) {
        iframe.contentWindow?.postMessage({ type: "updatePageKey", key: nextKey }, "*");
      }
    }
  }

  function clamp(val, min, max) {
    return Math.min(Math.max(val, min), Math.max(min, max));
  }

  function clampFabPos(x, y) {
    return {
      x: clamp(x, EDGE_MARGIN, window.innerWidth - FAB_SIZE - EDGE_MARGIN),
      y: clamp(y, EDGE_MARGIN, window.innerHeight - FAB_SIZE - EDGE_MARGIN),
    };
  }

  function applyFabPos(x, y) {
    const pos = clampFabPos(x, y);
    fabX = pos.x;
    fabY = pos.y;
    if (fabHost) {
      fabHost.style.transform = `translate3d(${fabX}px, ${fabY}px, 0)`;
    }
  }

  function computePanelPos() {
    const openLeft = fabX + FAB_SIZE / 2 > window.innerWidth / 2;
    const rawX = openLeft ? fabX - PANEL_WIDTH - PANEL_GAP : fabX + FAB_SIZE + PANEL_GAP;
    const x = clamp(rawX, EDGE_MARGIN, window.innerWidth - PANEL_WIDTH - EDGE_MARGIN);
    const y = clamp(fabY, EDGE_MARGIN, window.innerHeight - PANEL_HEIGHT - EDGE_MARGIN);
    return { x, y, openLeft };
  }

  function applyFabTheme(settings) {
    if (!fabBtn) return;
    fabBtn.style.setProperty("--primary-color", settings?.primaryColor || "#0078d7");
    fabBtn.style.setProperty("--icon-color", settings?.iconColor || "#ffffff");
  }

  function ensureStyle() {
    if (styleInjected) return;
    const style = document.createElement("style");
    style.textContent = `
      @keyframes flash {
        0% { background-color: rgba(255, 255, 0, 0); }
        50% { background-color: rgba(255, 255, 0, 0.7); }
        100% { background-color: rgba(255, 255, 0, 0); }
      }
      .flash-highlight {
        animation: flash 1s;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
    styleInjected = true;
  }

  function cancelClose() {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
  }

  function openPanel() {
    if (!iframe || dragging) return;
    cancelClose();
    syncPageKey();
    const { x, y, openLeft } = computePanelPos();
    iframe.style.transformOrigin = openLeft ? "top right" : "top left";
    iframe.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1)`;
    iframe.style.opacity = "1";
    iframe.style.pointerEvents = "auto";
    panelOpen = true;
  }

  function closePanel() {
    cancelClose();
    if (!iframe) return;
    const { x, y, openLeft } = computePanelPos();
    iframe.style.transformOrigin = openLeft ? "top right" : "top left";
    iframe.style.transform = `translate3d(${x}px, ${y}px, 0) scale(0.96)`;
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";
    panelOpen = false;
  }

  function scheduleClose() {
    if (panelPinned) return;
    cancelClose();
    closeTimer = setTimeout(() => {
      closeTimer = null;
      if (!panelPinned) closePanel();
    }, CLOSE_DELAY_MS);
  }

  function stopSelecting(notifyPanel) {
    selecting = false;
    currentEl = null;
    if (hoverBox) hoverBox.style.display = "none";
    if (notifyPanel && iframe) {
      iframe.contentWindow?.postMessage({ type: "exitSelectMode" }, "*");
    }
  }

  function setupFabDrag() {
    let pointerDown = false;
    let startX = 0;
    let startY = 0;
    let origX = 0;
    let origY = 0;

    fabHost.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      pointerDown = true;
      dragging = false;
      startX = e.clientX;
      startY = e.clientY;
      origX = fabX;
      origY = fabY;
      fabHost.setPointerCapture(e.pointerId);
    });

    fabHost.addEventListener("pointermove", (e) => {
      if (!pointerDown) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!dragging && Math.hypot(dx, dy) > 4) {
        dragging = true;
        fabBtn.classList.add("dragging");
        closePanel();
      }
      if (dragging) {
        applyFabPos(origX + dx, origY + dy);
      }
    });

    function finishDrag(e) {
      if (!pointerDown) return;
      pointerDown = false;
      if (fabHost.hasPointerCapture(e.pointerId)) {
        fabHost.releasePointerCapture(e.pointerId);
      }
      if (dragging) {
        dragging = false;
        fabBtn.classList.remove("dragging");
        chrome.storage.local.set({ [FAB_POS_KEY]: { x: fabX, y: fabY } });
      } else {
        openPanel();
      }
    }

    fabHost.addEventListener("pointerup", finishDrag);
    fabHost.addEventListener("pointercancel", finishDrag);
  }

  function mountPanel(savedPos, savedSettings) {
    if (!document.body) return;
    if (iframe && fabHost) {
      fabHost.style.display = "block";
      iframe.style.display = "block";
      return;
    }

    ensureStyle();

    fabHost = document.createElement("div");
    fabHost.id = "swaggerBookmarkFab";
    fabHost.style.cssText = `
      position: fixed;
      left: 0;
      top: 0;
      width: ${FAB_SIZE}px;
      height: ${FAB_SIZE}px;
      z-index: 999999;
      touch-action: none;
      user-select: none;
    `;
    const shadow = fabHost.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        button {
          all: unset;
          width: ${FAB_SIZE}px;
          height: ${FAB_SIZE}px;
          border-radius: 50%;
          background: var(--primary-color, #0078d7);
          color: var(--icon-color, #ffffff);
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: grab;
          transition: transform 0.12s ease, box-shadow 0.12s ease;
        }
        button:hover {
          transform: scale(1.06);
          box-shadow: 0 3px 10px rgba(0, 0, 0, 0.35);
        }
        button.dragging {
          cursor: grabbing;
          transform: scale(1.08);
        }
      </style>
      <button type="button" title="頁面書籤（可拖曳移動）">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
        </svg>
      </button>
    `;
    fabBtn = shadow.querySelector("button");
    applyFabTheme(savedSettings);

    const initX = savedPos && typeof savedPos.x === "number" ? savedPos.x : window.innerWidth - FAB_SIZE - 20;
    const initY = savedPos && typeof savedPos.y === "number" ? savedPos.y : 100;
    applyFabPos(initX, initY);
    document.body.appendChild(fabHost);

    lastPageKey = getPageKey();
    iframe = document.createElement("iframe");
    iframe.id = "swaggerBookmarkPanel";
    iframe.src = panelURL + "?key=" + encodeURIComponent(lastPageKey);
    const initPanelPos = computePanelPos();
    iframe.style.cssText = `
      position: fixed;
      left: 0;
      top: 0;
      width: ${PANEL_WIDTH}px;
      height: ${PANEL_HEIGHT}px;
      border: none;
      border-radius: 8px;
      z-index: 999999;
      background: transparent;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.22);
      overflow: hidden;
      opacity: 0;
      pointer-events: none;
      will-change: transform, opacity;
      transition: opacity 0.14s ease, transform 0.14s cubic-bezier(0.2, 0, 0, 1);
      transform: translate3d(${initPanelPos.x}px, ${initPanelPos.y}px, 0) scale(0.96);
    `;
    document.body.appendChild(iframe);

    fabHost.addEventListener("mouseenter", openPanel);
    fabHost.addEventListener("mouseleave", scheduleClose);
    iframe.addEventListener("mouseenter", cancelClose);
    iframe.addEventListener("mouseleave", scheduleClose);
    setupFabDrag();

    hoverBox = document.createElement("div");
    hoverBox.style.cssText = `
      position: absolute;
      border: 2px solid red;
      pointer-events: none;
      z-index: 999998;
      display: none;
    `;
    document.body.appendChild(hoverBox);
  }

  function unmountPanel() {
    stopSelecting(true);
    panelPinned = false;
    closePanel();
    if (fabHost) fabHost.style.display = "none";
    if (iframe) iframe.style.display = "none";
  }

  function applyEnabledState(disabledHosts, savedPos, savedSettings) {
    const isDisabled = Boolean(disabledHosts && disabledHosts[hostKey]);
    if (isDisabled) {
      unmountPanel();
    } else {
      mountPanel(savedPos, savedSettings);
    }
  }

  window.addEventListener("resize", () => {
    if (!fabHost) return;
    applyFabPos(fabX, fabY);
    if (panelOpen) openPanel();
  });

  window.addEventListener("message", (e) => {
    if (!iframe || e.source !== iframe.contentWindow || !e.data || typeof e.data !== "object") {
      return;
    }

    if (e.data.type === "scrollToElement") {
      scrollToBookmark(e.data);
    } else if (e.data.type === "enterSelectMode") {
      selecting = true;
      currentEl = null;
    } else if (e.data.type === "exitSelectMode") {
      stopSelecting(false);
    } else if (e.data.type === "pinPanel") {
      panelPinned = Boolean(e.data.pinned);
    }
  });

  window.addEventListener("popstate", syncPageKey);
  window.addEventListener("hashchange", syncPageKey);
  if (window.navigation && typeof window.navigation.addEventListener === "function") {
    window.navigation.addEventListener("currententrychange", syncPageKey);
  }

  document.addEventListener("keydown", (e) => {
    if (selecting && e.key === "Escape") {
      stopSelecting(true);
    }
  });

  document.addEventListener("mousemove", (e) => {
    if (!selecting || !hoverBox) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || (iframe && iframe.contains(el)) || (fabHost && fabHost.contains(el))) return;
    const rect = el.getBoundingClientRect();
    hoverBox.style.display = "block";
    hoverBox.style.top = rect.top + window.scrollY + "px";
    hoverBox.style.left = rect.left + window.scrollX + "px";
    hoverBox.style.width = rect.width + "px";
    hoverBox.style.height = rect.height + "px";
    currentEl = el;
  });

  document.addEventListener("click", (e) => {
    if (!selecting || !currentEl || !iframe) return;
    if (fabHost && fabHost.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();

    syncPageKey();
    const selector = getUniqueSelector(currentEl);
    const normalizedText = normalizeText(currentEl.textContent);
    const name = normalizedText.slice(0, 40) || selector;
    const text = normalizedText.slice(0, 80);
    const tag = currentEl.tagName.toLowerCase();
    const expanders = collectExpanders(currentEl);

    iframe.contentWindow?.postMessage({ type: "addBookmark", name, selector, text, tag, expanders }, "*");
    stopSelecting(true);
  }, true);

  function getExpanderSelector(toggle) {
    const direct = getUniqueAnchorSelector(toggle);
    if (direct) return direct;

    if (toggle.hasAttribute("aria-expanded")) {
      let cur = toggle.parentElement;
      while (cur && cur.nodeType === 1 && cur.tagName.toLowerCase() !== "body") {
        const anchor = getUniqueAnchorSelector(cur);
        if (anchor) {
          const candidate = `${anchor} [aria-expanded]`;
          try {
            if (document.querySelector(candidate) === toggle) {
              return candidate;
            }
          } catch {}
          break;
        }
        cur = cur.parentElement;
      }
    }

    return getUniqueSelector(toggle);
  }

  function collectExpanders(el) {
    const selectors = [];
    const seen = new Set();
    let cur = el.parentElement;
    while (cur && cur.nodeType === 1 && cur.tagName.toLowerCase() !== "body") {
      let toggle = null;
      if (cur.classList.contains("opblock-tag-section")) {
        toggle = cur.querySelector(".opblock-tag");
      } else {
        toggle = cur.querySelector(":scope > [aria-expanded='true'], :scope > * > [aria-expanded='true']");
      }
      if (toggle && toggle !== el && !toggle.contains(el)) {
        const sel = getExpanderSelector(toggle);
        if (sel && !seen.has(sel)) {
          seen.add(sel);
          selectors.unshift(sel);
        }
      }
      cur = cur.parentElement;
    }
    return selectors;
  }

  function isCollapsedToggle(toggle) {
    const expanded = toggle.getAttribute("aria-expanded");
    if (expanded === "false") return true;
    if (expanded === "true") return false;
    const tagSection = toggle.closest(".opblock-tag-section");
    if (tagSection) return !tagSection.classList.contains("is-open");
    return false;
  }

  function openAncestorDetails(el) {
    let cur = el.parentElement;
    while (cur) {
      if (cur.tagName === "DETAILS" && !cur.open) {
        cur.open = true;
      }
      cur = cur.parentElement;
    }
  }

  function isElementHidden(el) {
    if (!el || !el.isConnected) return true;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return true;
    return el.offsetParent === null && style.position !== "fixed";
  }

  function findExactElement(selector) {
    if (!selector) return null;
    try {
      return document.querySelector(selector);
    } catch {
      return null;
    }
  }

  async function scrollToBookmark(data) {
    let el = findExactElement(data.selector);
    if (el) openAncestorDetails(el);

    if ((!el || isElementHidden(el)) && Array.isArray(data.expanders) && data.expanders.length > 0) {
      for (const sel of data.expanders) {
        const toggle = findExactElement(sel);
        if (toggle && isCollapsedToggle(toggle)) {
          toggle.click();
          await new Promise((r) => setTimeout(r, 80));
        }
      }
      el = findBookmarkElement(data);
      if (el) openAncestorDetails(el);
    } else if (!el) {
      el = findBookmarkElement(data);
      if (el) openAncestorDetails(el);
    }

    if (!el) {
      if (typeof data.index === "number") {
        iframe?.contentWindow?.postMessage({ type: "bookmarkNotFound", index: data.index }, "*");
      }
      return;
    }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("flash-highlight");
    void el.offsetWidth;
    el.classList.add("flash-highlight");
    setTimeout(() => {
      el.classList.remove("flash-highlight");
    }, 1000);
  }

  function normalizeText(str) {
    return (str || "").replace(/\s+/g, " ").trim();
  }

  function escapeAttrValue(val) {
    return String(val)
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/\n/g, "\\a ");
  }

  function isUniqueSelector(sel) {
    try {
      return document.querySelectorAll(sel).length === 1;
    } catch {
      return false;
    }
  }

  function getUniqueAnchorSelector(node) {
    if (node.id) {
      const idSelector = "#" + CSS.escape(node.id);
      if (isUniqueSelector(idSelector)) return idSelector;
    }
    for (const attr of STABLE_ATTRS) {
      const val = node.getAttribute(attr);
      if (!val) continue;
      const attrSelector = `[${attr}="${escapeAttrValue(val)}"]`;
      if (isUniqueSelector(attrSelector)) return attrSelector;
    }
    return null;
  }

  function getUniqueSelector(el) {
    const direct = getUniqueAnchorSelector(el);
    if (direct) return direct;

    const path = [];
    let current = el;
    while (current && current.nodeType === 1 && current.tagName.toLowerCase() !== "html") {
      if (current !== el) {
        const anchor = getUniqueAnchorSelector(current);
        if (anchor) {
          path.unshift(anchor);
          break;
        }
      }
      let index = 1;
      let sibling = current;
      while ((sibling = sibling.previousElementSibling) != null) {
        if (sibling.tagName === current.tagName) index++;
      }
      path.unshift(current.tagName.toLowerCase() + `:nth-of-type(${index})`);
      current = current.parentElement;
    }
    return path.join(" > ") || el.tagName.toLowerCase();
  }

  function findByText(root, text, tag) {
    const needle = normalizeText(text);
    if (needle.length < 2) return null;

    const candidates = tag ? root.querySelectorAll(tag) : root.querySelectorAll("*");
    let best = null;
    let bestLen = Infinity;

    for (const el of candidates) {
      if (el === iframe || el === fabHost || (iframe && iframe.contains(el)) || (fabHost && fabHost.contains(el))) {
        continue;
      }
      const elText = normalizeText(el.textContent);
      if (!elText) continue;
      const matches = elText === needle || (needle.length >= 20 && elText.startsWith(needle));
      if (matches && elText.length < bestLen) {
        best = el;
        bestLen = elText.length;
      }
    }
    return best;
  }

  function findBookmarkElement({ selector, text, tag }) {
    if (selector) {
      try {
        const direct = document.querySelector(selector);
        if (direct) return direct;
      } catch {}

      if (selector.includes(" > ")) {
        const anchorSel = selector.split(" > ")[0];
        if (anchorSel.startsWith("#") || anchorSel.startsWith("[")) {
          try {
            const anchor = document.querySelector(anchorSel);
            if (anchor) {
              return (text && findByText(anchor, text, tag)) || anchor;
            }
          } catch {}
        }
      }
    }

    if (text) {
      return findByText(document.body || document, text, tag) || (tag ? findByText(document.body || document, text, "") : null);
    }
    return null;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || msg.type !== "toggleSelectMode") return;
    if (!iframe || iframe.style.display === "none") {
      sendResponse({ ok: false });
      return;
    }
    if (selecting) {
      stopSelecting(true);
    } else {
      selecting = true;
      currentEl = null;
      iframe.contentWindow?.postMessage({ type: "enterSelectMode" }, "*");
    }
    sendResponse({ ok: true, selecting });
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    if (changes[SETTINGS_KEY]) {
      applyFabTheme(changes[SETTINGS_KEY].newValue);
    }
    if (changes[FAB_POS_KEY] && !dragging) {
      const p = changes[FAB_POS_KEY].newValue;
      if (p && typeof p.x === "number" && typeof p.y === "number") {
        applyFabPos(p.x, p.y);
        if (panelOpen) openPanel();
      }
    }
    if (changes[DISABLED_HOSTS_KEY]) {
      chrome.storage.local.get([FAB_POS_KEY, SETTINGS_KEY]).then((d) => {
        applyEnabledState(changes[DISABLED_HOSTS_KEY].newValue, d[FAB_POS_KEY], d[SETTINGS_KEY]);
      });
    }
  });

  const data = await chrome.storage.local.get([DISABLED_HOSTS_KEY, FAB_POS_KEY, SETTINGS_KEY]);
  applyEnabledState(data[DISABLED_HOSTS_KEY], data[FAB_POS_KEY], data[SETTINGS_KEY]);
})();