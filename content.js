(async function () {
  if (window.__htmlElementsBookmarkLoaded) return;
  window.__htmlElementsBookmarkLoaded = true;

  const DISABLED_HOSTS_KEY = "disabledHosts";
  const SETTINGS_KEY = "settings";
  const FAB_POS_KEY = "fabPosition";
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

  function getPageKey() {
    return location.origin + location.pathname + location.search;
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

    iframe = document.createElement("iframe");
    iframe.id = "swaggerBookmarkPanel";
    iframe.src = panelURL + "?key=" + encodeURIComponent(getPageKey());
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
      let el = null;
      try {
        el = document.querySelector(e.data.selector);
      } catch {
        el = null;
      }
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.remove("flash-highlight");
        void el.offsetWidth;
        el.classList.add("flash-highlight");
        setTimeout(() => {
          el.classList.remove("flash-highlight");
        }, 1000);
      }
    } else if (e.data.type === "enterSelectMode") {
      selecting = true;
      currentEl = null;
    } else if (e.data.type === "exitSelectMode") {
      stopSelecting(false);
    } else if (e.data.type === "pinPanel") {
      panelPinned = Boolean(e.data.pinned);
    }
  });

  window.addEventListener("popstate", () => {
    if (iframe) {
      iframe.contentWindow?.postMessage({ type: "updatePageKey", key: getPageKey() }, "*");
    }
  });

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

    const selector = getUniqueSelector(currentEl);
    const name = currentEl.textContent.trim().slice(0, 40) || selector;

    iframe.contentWindow?.postMessage({ type: "addBookmark", name, selector }, "*");
    stopSelecting(true);
  }, true);

  function getUniqueSelector(el) {
    if (el.id) {
      const idSelector = "#" + CSS.escape(el.id);
      if (document.querySelectorAll(idSelector).length === 1) {
        return idSelector;
      }
    }

    const path = [];
    let current = el;
    while (current && current.nodeType === 1 && current.tagName.toLowerCase() !== "html") {
      if (current !== el && current.id) {
        const ancestorId = "#" + CSS.escape(current.id);
        if (document.querySelectorAll(ancestorId).length === 1) {
          path.unshift(ancestorId);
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