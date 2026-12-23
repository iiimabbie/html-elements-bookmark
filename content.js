(async function () {
  if (window.__htmlElementsBookmarkLoaded) return;
  window.__htmlElementsBookmarkLoaded = true;

  const DISABLED_HOSTS_KEY = "disabledHosts";
  const hostKey = location.hostname || location.pathname;
  const panelURL = chrome.runtime.getURL("panel.html");
  const collapsedSize = 30;
  const animationDuration = 200;

  let iframe = null;
  let hoverBox = null;
  let styleInjected = false;
  let selecting = false;
  let currentEl = null;

  function getPageKey() {
    return location.origin + location.pathname + location.search;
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

  function expandPanel() {
    if (!iframe) return;
    iframe.style.width = "260px";
    iframe.style.height = "320px";
    iframe.style.borderRadius = "8px";
    iframe.style.boxShadow = "-2px 0 8px rgba(0,0,0,0.2)";
    iframe.style.right = "0";
    iframe.contentWindow?.postMessage({ type: "expand" }, "*");
  }

  function collapsePanel() {
    if (!iframe) return;
    iframe.style.width = collapsedSize + "px";
    iframe.style.height = collapsedSize + "px";
    iframe.style.borderRadius = "50%";
    iframe.style.boxShadow = "0 2px 8px rgba(0,0,0,0.3)";
    iframe.style.right = "20px";
    iframe.contentWindow?.postMessage({ type: "collapse" }, "*");
  }

  function stopSelecting(notifyPanel) {
    selecting = false;
    currentEl = null;
    if (hoverBox) hoverBox.style.display = "none";
    if (notifyPanel && iframe) {
      iframe.contentWindow?.postMessage({ type: "exitSelectMode" }, "*");
    }
  }

  function mountPanel() {
    if (!document.body) return;
    if (iframe) {
      iframe.style.display = "block";
      return;
    }

    ensureStyle();

    iframe = document.createElement("iframe");
    iframe.id = "swaggerBookmarkPanel";
    iframe.src = panelURL + "?key=" + encodeURIComponent(getPageKey());
    iframe.style.cssText = `
      position: fixed;
      top: 100px;
      right: 20px;
      width: ${collapsedSize}px;
      height: ${collapsedSize}px;
      border: none;
      z-index: 999999;
      background: transparent;
      box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      border-radius: 50%;
      transition: all ${animationDuration / 1000}s ease-in-out;
      overflow: hidden;
    `;
    document.body.appendChild(iframe);

    iframe.addEventListener("mouseenter", expandPanel);
    iframe.addEventListener("mouseleave", collapsePanel);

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
    if (iframe) {
      collapsePanel();
      iframe.style.display = "none";
    }
  }

  function applyEnabledState(disabledHosts) {
    const isDisabled = Boolean(disabledHosts && disabledHosts[hostKey]);
    if (isDisabled) {
      unmountPanel();
    } else {
      mountPanel();
    }
  }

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
    if (!el || (iframe && iframe.contains(el))) return;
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
    if (areaName === "local" && changes[DISABLED_HOSTS_KEY]) {
      applyEnabledState(changes[DISABLED_HOSTS_KEY].newValue);
    }
  });

  const data = await chrome.storage.local.get(DISABLED_HOSTS_KEY);
  applyEnabledState(data[DISABLED_HOSTS_KEY]);
})();