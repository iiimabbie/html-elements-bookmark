'use strict';

const ul = document.getElementById("list");
const addBtn = document.getElementById("add");
const deleteModeBtn = document.getElementById("delete-mode-btn");
const deleteControls = document.getElementById("delete-controls");
const selectAllCheckbox = document.getElementById("select-all-checkbox");
const deleteSelectedBtn = document.getElementById("delete-selected-btn");
const searchBar = document.getElementById("search-bar");
const searchInput = document.getElementById("search-input");
const searchClearBtn = document.getElementById("search-clear-btn");
const settingsBtn = document.getElementById("settings-btn");
const settingsPanel = document.getElementById("settings-panel");
const closeSettingsBtn = document.getElementById("close-settings-btn");
const saveSettingsBtn = document.getElementById("save-settings-btn");
const primaryColorInput = document.getElementById("primary-color");
const iconColorInput = document.getElementById("icon-color");
const panelBgColorInput = document.getElementById("panel-bg-color");
const exportPageBtn = document.getElementById("export-page-btn");
const importJsonBtn = document.getElementById("import-json-btn");
const importFileInput = document.getElementById("import-file-input");
const settingsStatusEl = document.getElementById("settings-status");

const SETTINGS_KEY = "settings";
const BOOKMARKS_PREFIX = "bookmarks_";
const SEARCH_SHOW_THRESHOLD = 5;
const addBtnIconHTML = addBtn.innerHTML;

// --- State ---
const urlParams = new URLSearchParams(window.location.search);
let pageKey = urlParams.get("key") || "";
let bookmarks = [];
let selecting = false;
let deleteMode = false;
let draggedItem = null;
let searchQuery = "";
let rebindingIndex = null;
let notFoundIndex = null;
let statusTimer = null;

const defaultSettings = {
  primaryColor: "#0078d7",
  iconColor: "#ffffff",
  panelBgColor: "#fafafa",
};

function bookmarksStorageKey() {
  return BOOKMARKS_PREFIX + pageKey;
}

function showSettingsStatus(text) {
  settingsStatusEl.textContent = text;
  settingsStatusEl.classList.remove("hidden");
  if (statusTimer) clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    settingsStatusEl.classList.add("hidden");
    statusTimer = null;
  }, 2500);
}

// --- Storage ---
async function loadBookmarks() {
  const storageKey = bookmarksStorageKey();
  const data = await chrome.storage.local.get(storageKey);
  bookmarks = Array.isArray(data[storageKey]) ? data[storageKey] : [];
  notFoundIndex = null;
  render();
}

async function saveBookmarks() {
  await chrome.storage.local.set({ [bookmarksStorageKey()]: bookmarks });
}

function applySettings(settings) {
  const root = document.documentElement;
  root.style.setProperty("--primary-color", settings.primaryColor);
  root.style.setProperty("--icon-color", settings.iconColor);
  root.style.setProperty("--panel-bg-color", settings.panelBgColor);
}

async function loadSettings() {
  const data = await chrome.storage.local.get(SETTINGS_KEY);
  const settings = { ...defaultSettings, ...(data[SETTINGS_KEY] || {}) };
  applySettings(settings);
  return settings;
}

function populateSettingsForm(settings) {
  primaryColorInput.value = settings.primaryColor;
  iconColorInput.value = settings.iconColor;
  panelBgColorInput.value = settings.panelBgColor;
}

// --- Mode Helpers ---
function syncSelectAllCheckbox() {
  const checkboxes = ul.querySelectorAll(".delete-checkbox");
  if (checkboxes.length === 0) {
    selectAllCheckbox.checked = false;
    return;
  }
  selectAllCheckbox.checked = Array.from(checkboxes).every((cb) => cb.checked);
}

function enterDeleteMode() {
  if (selecting) exitSelectMode(true);
  deleteMode = true;
  notFoundIndex = null;
  addBtn.classList.add("hidden");
  settingsBtn.classList.add("hidden");
  deleteControls.classList.remove("hidden");
  document.body.classList.add("delete-mode");
  render();
}

function exitDeleteMode() {
  deleteMode = false;
  addBtn.classList.remove("hidden");
  settingsBtn.classList.remove("hidden");
  deleteControls.classList.add("hidden");
  selectAllCheckbox.checked = false;
  document.body.classList.remove("delete-mode");
  render();
}

function enterSelectMode(notifyParent = true) {
  if (deleteMode) exitDeleteMode();
  selecting = true;
  addBtn.textContent = rebindingIndex !== null ? "取消重選" : "取消";
  addBtn.classList.add("cancel-select-btn");
  if (notifyParent) {
    parent.postMessage({ type: "enterSelectMode" }, "*");
  }
}

function exitSelectMode(notifyParent = true) {
  selecting = false;
  rebindingIndex = null;
  addBtn.innerHTML = addBtnIconHTML;
  addBtn.classList.remove("cancel-select-btn");
  if (notifyParent) {
    parent.postMessage({ type: "exitSelectMode" }, "*");
  }
}

// --- Edit Mode ---
function exitEditMode(li, bookmark) {
  li.querySelector(".edit-input")?.remove();
  li.querySelector(".save-btn")?.remove();
  li.querySelector(".cancel-btn")?.remove();

  const nameSpan = li.querySelector("span");
  const editBtn = li.querySelector(".edit-btn");
  const deleteBtn = li.querySelector(".delete-btn");

  if (nameSpan) {
    if (bookmark) nameSpan.textContent = bookmark.name;
    nameSpan.classList.remove("hidden");
  }
  if (editBtn) editBtn.classList.remove("hidden");
  if (deleteBtn) deleteBtn.classList.remove("hidden");
  li.draggable = !deleteMode && !searchQuery.trim();
}

function enterEditMode(li, bookmark) {
  if (li.querySelector(".edit-input")) return;

  const nameSpan = li.querySelector("span");
  const editBtn = li.querySelector(".edit-btn");
  const deleteBtn = li.querySelector(".delete-btn");

  li.draggable = false;
  nameSpan.classList.add("hidden");
  editBtn.classList.add("hidden");
  if (deleteBtn) deleteBtn.classList.add("hidden");

  const input = document.createElement("input");
  input.type = "text";
  input.value = bookmark.name;
  input.className = "edit-input";
  li.insertBefore(input, nameSpan);
  input.focus();
  input.select();

  const saveBtn = document.createElement("button");
  saveBtn.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  `;
  saveBtn.title = "儲存";
  saveBtn.className = "save-btn";
  li.appendChild(saveBtn);

  const cancelBtn = document.createElement("button");
  cancelBtn.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  `;
  cancelBtn.title = "取消";
  cancelBtn.className = "cancel-btn";
  li.appendChild(cancelBtn);

  saveBtn.onclick = async (e) => {
    e.stopPropagation();
    const idx = parseInt(li.dataset.index, 10);
    const target = bookmarks[idx];
    const trimmed = input.value.trim();
    if (target && trimmed) {
      target.name = trimmed;
      exitEditMode(li, target);
      await saveBookmarks();
    } else {
      exitEditMode(li, target || bookmark);
    }
  };

  cancelBtn.onclick = (e) => {
    e.stopPropagation();
    const idx = parseInt(li.dataset.index, 10);
    exitEditMode(li, bookmarks[idx] || bookmark);
  };

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      saveBtn.click();
    } else if (e.key === "Escape") {
      cancelBtn.click();
    }
  });
}

// --- Render ---
function render() {
  const q = searchQuery.trim().toLowerCase();
  const showSearch = bookmarks.length >= SEARCH_SHOW_THRESHOLD || q.length > 0;
  searchBar.classList.toggle("hidden", !showSearch);
  searchClearBtn.classList.toggle("hidden", searchQuery.length === 0);

  ul.innerHTML = "";
  const canDrag = !deleteMode && !q;

  bookmarks.forEach((b, i) => {
    if (q && !b.name.toLowerCase().includes(q)) return;

    const li = document.createElement("li");
    li.dataset.index = i;
    li.draggable = canDrag;

    if (deleteMode) {
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "delete-checkbox";
      checkbox.dataset.index = i;
      checkbox.onchange = syncSelectAllCheckbox;
      li.appendChild(checkbox);
    } else if (canDrag) {
      const handle = document.createElement("div");
      handle.className = "drag-handle";
      handle.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
          <circle cx="9" cy="6" r="1.5" />
          <circle cx="15" cy="6" r="1.5" />
          <circle cx="9" cy="12" r="1.5" />
          <circle cx="15" cy="12" r="1.5" />
          <circle cx="9" cy="18" r="1.5" />
          <circle cx="15" cy="18" r="1.5" />
        </svg>
      `;
      li.appendChild(handle);
    }

    const nameSpan = document.createElement("span");
    nameSpan.textContent = b.name;
    nameSpan.style.flexGrow = "1";
    nameSpan.onclick = () => {
      if (deleteMode) {
        const checkbox = li.querySelector(".delete-checkbox");
        if (checkbox) {
          checkbox.checked = !checkbox.checked;
          syncSelectAllCheckbox();
        }
      } else {
        if (notFoundIndex !== null) {
          notFoundIndex = null;
          render();
        }
        parent.postMessage({
          type: "scrollToElement",
          index: i,
          selector: b.selector,
          text: b.text || b.name,
          tag: b.tag || "",
          expanders: Array.isArray(b.expanders) ? b.expanders : [],
        }, "*");
      }
    };
    li.appendChild(nameSpan);

    const editBtn = document.createElement("button");
    editBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
      </svg>
    `;
    editBtn.title = "重新命名";
    editBtn.className = "edit-btn";
    editBtn.style.display = deleteMode ? "none" : "inline-flex";
    editBtn.onclick = (e) => {
      e.stopPropagation();
      enterEditMode(li, b);
    };
    li.appendChild(editBtn);

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "delete-btn";
    deleteBtn.title = "刪除";
    deleteBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M18 6L6 18M6 6l12 12" />
      </svg>
    `;
    deleteBtn.style.display = deleteMode ? "none" : "inline-flex";
    deleteBtn.onclick = async (e) => {
      e.stopPropagation();
      bookmarks.splice(i, 1);
      if (notFoundIndex === i) notFoundIndex = null;
      await saveBookmarks();
      render();
    };
    li.appendChild(deleteBtn);

    if (!deleteMode && notFoundIndex === i) {
      const notice = document.createElement("div");
      notice.className = "not-found-bar";

      const msg = document.createElement("span");
      msg.textContent = "找不到元素";

      const rebindBtn = document.createElement("button");
      rebindBtn.type = "button";
      rebindBtn.className = "rebind-btn";
      rebindBtn.textContent = "重新定位";
      rebindBtn.onclick = (e) => {
        e.stopPropagation();
        notFoundIndex = null;
        rebindingIndex = i;
        render();
        enterSelectMode(true);
      };

      notice.appendChild(msg);
      notice.appendChild(rebindBtn);
      li.appendChild(notice);
    }

    ul.appendChild(li);
  });

  if (deleteMode) syncSelectAllCheckbox();
}

// --- Drag & Drop ---
ul.addEventListener("dragstart", (e) => {
  const item = e.target.closest("li");
  if (deleteMode || searchQuery.trim() || !item || !item.draggable) {
    e.preventDefault();
    return;
  }
  draggedItem = item;
  setTimeout(() => {
    if (draggedItem) {
      draggedItem.classList.add("dragging");
    }
  }, 0);
});

ul.addEventListener("dragover", (e) => {
  e.preventDefault();
  if (deleteMode || !draggedItem) return;

  const target = e.target.closest("li");
  if (target && target !== draggedItem) {
    ul.querySelectorAll("li").forEach((item) => {
      item.classList.remove("drag-over-top", "drag-over-bottom");
    });

    const rect = target.getBoundingClientRect();
    const offset = e.clientY - rect.top;
    if (offset < rect.height / 2) {
      target.classList.add("drag-over-top");
    } else {
      target.classList.add("drag-over-bottom");
    }
  }
});

ul.addEventListener("dragleave", (e) => {
  const target = e.target.closest("li");
  if (target) {
    target.classList.remove("drag-over-top", "drag-over-bottom");
  }
});

ul.addEventListener("drop", async (e) => {
  e.preventDefault();
  if (deleteMode || !draggedItem) return;

  const target = e.target.closest("li");
  if (!target || target === draggedItem) return;

  target.classList.remove("drag-over-top", "drag-over-bottom");

  const fromIndex = parseInt(draggedItem.dataset.index, 10);
  let toIndex = parseInt(target.dataset.index, 10);
  if (Number.isNaN(fromIndex) || Number.isNaN(toIndex)) return;

  const rect = target.getBoundingClientRect();
  const offset = e.clientY - rect.top;
  if (offset > rect.height / 2) {
    toIndex++;
  }
  if (fromIndex < toIndex) {
    toIndex--;
  }

  const [reorderedItem] = bookmarks.splice(fromIndex, 1);
  bookmarks.splice(toIndex, 0, reorderedItem);
  notFoundIndex = null;
  await saveBookmarks();
  render();
});

ul.addEventListener("dragend", () => {
  if (draggedItem) {
    draggedItem.classList.remove("dragging");
    draggedItem = null;
    ul.querySelectorAll("li").forEach((item) => {
      item.classList.remove("drag-over-top", "drag-over-bottom");
    });
  }
});

// --- Search ---
searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value;
  render();
});

searchClearBtn.onclick = () => {
  searchQuery = "";
  searchInput.value = "";
  render();
  searchInput.focus();
};

// --- UI Controls ---
addBtn.onclick = () => {
  if (!selecting) {
    rebindingIndex = null;
    enterSelectMode(true);
  } else {
    exitSelectMode(true);
  }
};

deleteModeBtn.onclick = () => {
  if (deleteMode) {
    exitDeleteMode();
  } else {
    enterDeleteMode();
  }
};

selectAllCheckbox.onchange = (e) => {
  const checkboxes = ul.querySelectorAll(".delete-checkbox");
  checkboxes.forEach((checkbox) => {
    checkbox.checked = e.target.checked;
  });
};

deleteSelectedBtn.onclick = async () => {
  const checkboxes = ul.querySelectorAll(".delete-checkbox:checked");
  const indicesToDelete = Array.from(checkboxes).map((cb) => parseInt(cb.dataset.index, 10));

  if (indicesToDelete.length === 0) {
    alert("請先選取要刪除的書籤。");
    return;
  }

  if (confirm(`確定要刪除 ${indicesToDelete.length} 個書籤嗎？`)) {
    indicesToDelete.sort((a, b) => b - a).forEach((index) => {
      bookmarks.splice(index, 1);
    });
    await saveBookmarks();
    exitDeleteMode();
  }
};

// --- Messages & Storage Sync ---
window.addEventListener("message", async (e) => {
  if (e.source !== parent || !e.data || typeof e.data !== "object") return;

  if (e.data.type === "addBookmark") {
    if (rebindingIndex !== null && bookmarks[rebindingIndex]) {
      const target = bookmarks[rebindingIndex];
      target.selector = e.data.selector;
      if (e.data.text) target.text = e.data.text;
      else delete target.text;
      if (e.data.tag) target.tag = e.data.tag;
      else delete target.tag;
      if (Array.isArray(e.data.expanders) && e.data.expanders.length > 0) {
        target.expanders = e.data.expanders;
      } else {
        delete target.expanders;
      }
      notFoundIndex = null;
    } else {
      const entry = { name: e.data.name, selector: e.data.selector };
      if (e.data.text) entry.text = e.data.text;
      if (e.data.tag) entry.tag = e.data.tag;
      if (Array.isArray(e.data.expanders) && e.data.expanders.length > 0) {
        entry.expanders = e.data.expanders;
      }
      bookmarks.push(entry);
    }
    await saveBookmarks();
    exitSelectMode(false);
    render();
  } else if (e.data.type === "enterSelectMode") {
    enterSelectMode(false);
  } else if (e.data.type === "exitSelectMode") {
    exitSelectMode(false);
  } else if (e.data.type === "bookmarkNotFound" && typeof e.data.index === "number") {
    notFoundIndex = e.data.index;
    render();
  } else if (e.data.type === "updatePageKey" && typeof e.data.key === "string") {
    if (e.data.key !== pageKey) {
      pageKey = e.data.key;
      searchQuery = "";
      searchInput.value = "";
      notFoundIndex = null;
      if (deleteMode) exitDeleteMode();
      await loadBookmarks();
    }
  }
});

window.addEventListener("keydown", (e) => {
  if (selecting && e.key === "Escape") {
    exitSelectMode(true);
  }
});

// --- Settings & Export/Import ---
settingsBtn.onclick = async () => {
  const currentSettings = await loadSettings();
  populateSettingsForm(currentSettings);
  settingsPanel.classList.remove("hidden");
  parent.postMessage({ type: "pinPanel", pinned: true }, "*");
};

closeSettingsBtn.onclick = () => {
  settingsPanel.classList.add("hidden");
  parent.postMessage({ type: "pinPanel", pinned: false }, "*");
};

saveSettingsBtn.onclick = async () => {
  const newSettings = {
    primaryColor: primaryColorInput.value,
    iconColor: iconColorInput.value,
    panelBgColor: panelBgColorInput.value,
  };
  await chrome.storage.local.set({ [SETTINGS_KEY]: newSettings });
  applySettings(newSettings);
  settingsPanel.classList.add("hidden");
  parent.postMessage({ type: "pinPanel", pinned: false }, "*");
};

exportPageBtn.onclick = () => {
  const payload = {
    format: "html-elements-bookmark",
    version: 1,
    exportedAt: new Date().toISOString(),
    pages: { [pageKey]: bookmarks },
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  let safeName = "page";
  try {
    safeName = new URL(pageKey).hostname || "page";
  } catch {}
  a.href = url;
  a.download = `bookmarks-${safeName}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showSettingsStatus(`已匯出本頁 ${bookmarks.length} 筆書籤`);
};

importJsonBtn.onclick = () => {
  importFileInput.value = "";
  importFileInput.click();
};

importFileInput.onchange = async () => {
  const file = importFileInput.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const pages = parsed?.pages;
    if (!pages || typeof pages !== "object" || Array.isArray(pages)) {
      showSettingsStatus("JSON 格式不正確");
      return;
    }

    const pageEntries = Object.entries(pages).filter(([, list]) => Array.isArray(list));
    if (pageEntries.length === 0) {
      showSettingsStatus("檔案裡沒有書籤資料");
      return;
    }

    // Single-page export imported from the in-page panel maps onto the current page,
    // allowing sharing Swagger/doc bookmarks across staging/prod URLs.
    const targetEntries =
      pageEntries.length === 1 && pageEntries[0][0] !== pageKey
        ? [[pageKey, pageEntries[0][1]]]
        : pageEntries;

    const existing = await chrome.storage.local.get(null);
    const updates = {};
    let importedCount = 0;

    for (const [targetKey, list] of targetEntries) {
      const valid = list.filter((b) => b && typeof b.name === "string" && typeof b.selector === "string");
      if (valid.length === 0) continue;
      const storageKey = BOOKMARKS_PREFIX + targetKey;
      const current = Array.isArray(existing[storageKey]) ? existing[storageKey] : [];
      const seen = new Set(current.map((b) => b.selector));
      const merged = [...current];
      for (const b of valid) {
        if (!seen.has(b.selector)) {
          seen.add(b.selector);
          merged.push(b);
          importedCount++;
        }
      }
      updates[storageKey] = merged;
    }

    if (Object.keys(updates).length > 0) {
      await chrome.storage.local.set(updates);
      await loadBookmarks();
    }
    showSettingsStatus(`已匯入 ${importedCount} 筆新書籤`);
  } catch {
    showSettingsStatus("讀取 JSON 失敗");
  }
};

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  if (changes[SETTINGS_KEY]) {
    applySettings({ ...defaultSettings, ...(changes[SETTINGS_KEY].newValue || {}) });
  }
  const storageKey = bookmarksStorageKey();
  if (changes[storageKey]) {
    bookmarks = Array.isArray(changes[storageKey].newValue) ? changes[storageKey].newValue : [];
    if (!ul.querySelector(".edit-input")) {
      render();
    }
  }
});

// --- Initial Run ---
loadSettings();
loadBookmarks();