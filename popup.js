'use strict';

const DISABLED_HOSTS_KEY = 'disabledHosts';
const SETTINGS_KEY = 'settings';
const PAGE_NAMES_KEY = 'pageNames';
const BOOKMARKS_PREFIX = 'bookmarks_';

const currentHostEl = document.getElementById('current-host');
const siteToggle = document.getElementById('site-toggle');
const pageCountEl = document.getElementById('page-count');
const pagesListEl = document.getElementById('pages-list');
const emptyStateEl = document.getElementById('empty-state');
const exportAllBtn = document.getElementById('export-all-btn');
const importAllBtn = document.getElementById('import-all-btn');
const importFileInput = document.getElementById('import-file-input');
const statusMsgEl = document.getElementById('status-msg');

let activeTabId = null;
let activeHostKey = null;
let statusTimer = null;

function showStatus(text) {
  statusMsgEl.textContent = text;
  statusMsgEl.classList.remove('hidden');
  if (statusTimer) clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    statusMsgEl.classList.add('hidden');
    statusTimer = null;
  }, 2500);
}

function applyTheme(settings) {
  const root = document.documentElement;
  if (settings?.primaryColor) root.style.setProperty('--primary-color', settings.primaryColor);
  if (settings?.iconColor) root.style.setProperty('--icon-color', settings.iconColor);
  if (settings?.panelBgColor) root.style.setProperty('--panel-bg-color', settings.panelBgColor);
}

function formatDisplayUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const path = u.pathname === '/' ? '' : u.pathname;
    return u.host + path + u.search;
  } catch {
    return rawUrl;
  }
}

async function initCurrentSite(disabledHosts) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) {
    currentHostEl.textContent = '此頁面不支援面板';
    siteToggle.disabled = true;
    return;
  }

  try {
    const url = new URL(tab.url);
    if (url.protocol !== 'http:' && url.protocol !== 'https:' && url.protocol !== 'file:') {
      currentHostEl.textContent = '此頁面不支援面板';
      siteToggle.disabled = true;
      return;
    }
    activeTabId = tab.id;
    activeHostKey = url.hostname || url.pathname;
    currentHostEl.textContent = activeHostKey;
    currentHostEl.title = tab.url;
    const isDisabled = Boolean(disabledHosts && disabledHosts[activeHostKey]);
    siteToggle.checked = !isDisabled;
    siteToggle.disabled = false;
  } catch {
    currentHostEl.textContent = '此頁面不支援面板';
    siteToggle.disabled = true;
  }
}

async function savePageName(pageKey, name) {
  const data = await chrome.storage.local.get(PAGE_NAMES_KEY);
  const pageNames = { ...(data[PAGE_NAMES_KEY] || {}) };
  const trimmed = name.trim();
  if (trimmed) {
    pageNames[pageKey] = trimmed;
  } else {
    delete pageNames[pageKey];
  }
  await chrome.storage.local.set({ [PAGE_NAMES_KEY]: pageNames });
}

function enterPageEditMode(li, item, currentName) {
  li.innerHTML = '';

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'page-edit-input';
  input.value = currentName || '';
  input.placeholder = formatDisplayUrl(item.pageKey);

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'page-save-btn';
  saveBtn.title = '儲存名稱（留空還原網址）';
  saveBtn.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  `;

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'page-cancel-btn';
  cancelBtn.title = '取消';
  cancelBtn.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  `;

  saveBtn.onclick = async () => {
    await savePageName(item.pageKey, input.value);
    await renderPagesList();
  };

  cancelBtn.onclick = async () => {
    await renderPagesList();
  };

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveBtn.click();
    else if (e.key === 'Escape') cancelBtn.click();
  });

  li.appendChild(input);
  li.appendChild(saveBtn);
  li.appendChild(cancelBtn);
  input.focus();
  input.select();
}

async function renderPagesList() {
  const all = await chrome.storage.local.get(null);
  const pageNames = all[PAGE_NAMES_KEY] && typeof all[PAGE_NAMES_KEY] === 'object' ? all[PAGE_NAMES_KEY] : {};
  const entries = Object.entries(all)
    .filter(([k, v]) => k.startsWith(BOOKMARKS_PREFIX) && Array.isArray(v) && v.length > 0)
    .map(([k, v]) => ({
      storageKey: k,
      pageKey: k.slice(BOOKMARKS_PREFIX.length),
      bookmarks: v,
    }))
    .sort((a, b) => a.pageKey.localeCompare(b.pageKey));

  pageCountEl.textContent = String(entries.length);
  pagesListEl.innerHTML = '';
  emptyStateEl.classList.toggle('hidden', entries.length > 0);

  for (const item of entries) {
    const li = document.createElement('li');
    const customName = typeof pageNames[item.pageKey] === 'string' ? pageNames[item.pageKey].trim() : '';
    const displayUrl = formatDisplayUrl(item.pageKey);

    const linkBtn = document.createElement('button');
    linkBtn.type = 'button';
    linkBtn.className = 'page-link';
    linkBtn.title = item.pageKey;

    const meta = document.createElement('div');
    meta.className = 'page-meta';

    const titleSpan = document.createElement('span');
    titleSpan.className = 'page-url';
    titleSpan.textContent = customName || displayUrl;
    meta.appendChild(titleSpan);

    if (customName) {
      const subSpan = document.createElement('span');
      subSpan.className = 'page-suburl';
      subSpan.textContent = displayUrl;
      meta.appendChild(subSpan);
    }

    const countSpan = document.createElement('span');
    countSpan.className = 'page-bookmarks-count';
    countSpan.textContent = String(item.bookmarks.length);

    linkBtn.appendChild(meta);
    linkBtn.appendChild(countSpan);
    linkBtn.onclick = () => {
      if (/^https?:\/\//i.test(item.pageKey)) {
        chrome.tabs.create({ url: item.pageKey });
      }
    };

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'edit-page-btn';
    editBtn.title = '自訂頁面名稱';
    editBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
      </svg>
    `;
    editBtn.onclick = (e) => {
      e.stopPropagation();
      enterPageEditMode(li, item, customName);
    };

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'delete-page-btn';
    deleteBtn.title = '刪除此頁所有書籤';
    deleteBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M18 6L6 18M6 6l12 12" />
      </svg>
    `;
    deleteBtn.onclick = async (e) => {
      e.stopPropagation();
      await chrome.storage.local.remove(item.storageKey);
      if (customName) {
        await savePageName(item.pageKey, '');
      }
      await renderPagesList();
    };

    li.appendChild(linkBtn);
    li.appendChild(editBtn);
    li.appendChild(deleteBtn);
    pagesListEl.appendChild(li);
  }
}

siteToggle.onchange = async () => {
  if (!activeHostKey) return;
  const data = await chrome.storage.local.get(DISABLED_HOSTS_KEY);
  const disabledHosts = { ...(data[DISABLED_HOSTS_KEY] || {}) };
  if (siteToggle.checked) {
    delete disabledHosts[activeHostKey];
  } else {
    disabledHosts[activeHostKey] = true;
  }
  await chrome.storage.local.set({ [DISABLED_HOSTS_KEY]: disabledHosts });
  if (activeTabId !== null) {
    await chrome.action.setBadgeText({
      tabId: activeTabId,
      text: siteToggle.checked ? '' : 'OFF',
    });
  }
};

exportAllBtn.onclick = async () => {
  const all = await chrome.storage.local.get(null);
  const pages = {};
  for (const [k, v] of Object.entries(all)) {
    if (k.startsWith(BOOKMARKS_PREFIX) && Array.isArray(v) && v.length > 0) {
      pages[k.slice(BOOKMARKS_PREFIX.length)] = v;
    }
  }
  const pageNames = all[PAGE_NAMES_KEY] && typeof all[PAGE_NAMES_KEY] === 'object' ? all[PAGE_NAMES_KEY] : {};
  const payload = {
    format: 'html-elements-bookmark',
    version: 1,
    exportedAt: new Date().toISOString(),
    pages,
    ...(Object.keys(pageNames).length > 0 ? { pageNames } : {}),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'html-elements-bookmark-backup.json';
  a.click();
  URL.revokeObjectURL(url);
  showStatus(`已匯出 ${Object.keys(pages).length} 個頁面`);
};

importAllBtn.onclick = () => {
  importFileInput.value = '';
  importFileInput.click();
};

importFileInput.onchange = async () => {
  const file = importFileInput.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const pages = parsed?.pages;
    if (!pages || typeof pages !== 'object' || Array.isArray(pages)) {
      showStatus('JSON 格式不正確');
      return;
    }
    const existing = await chrome.storage.local.get(null);
    const updates = {};
    let importedCount = 0;
    for (const [pageKey, list] of Object.entries(pages)) {
      if (!Array.isArray(list)) continue;
      const valid = list.filter((b) => b && typeof b.name === 'string' && typeof b.selector === 'string');
      if (valid.length === 0) continue;
      const storageKey = BOOKMARKS_PREFIX + pageKey;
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
    if (parsed.pageNames && typeof parsed.pageNames === 'object' && !Array.isArray(parsed.pageNames)) {
      const mergedNames = { ...(existing[PAGE_NAMES_KEY] || {}) };
      for (const [k, v] of Object.entries(parsed.pageNames)) {
        if (typeof v === 'string' && v.trim() && !mergedNames[k]) {
          mergedNames[k] = v.trim();
        }
      }
      updates[PAGE_NAMES_KEY] = mergedNames;
    }
    if (Object.keys(updates).length > 0) {
      await chrome.storage.local.set(updates);
      await renderPagesList();
    }
    showStatus(`已匯入 ${importedCount} 筆新書籤`);
  } catch {
    showStatus('讀取 JSON 失敗');
  }
};

(async () => {
  const data = await chrome.storage.local.get([SETTINGS_KEY, DISABLED_HOSTS_KEY]);
  applyTheme(data[SETTINGS_KEY]);
  await initCurrentSite(data[DISABLED_HOSTS_KEY]);
  await renderPagesList();
})();