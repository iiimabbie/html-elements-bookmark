'use strict';

const DISABLED_HOSTS_KEY = 'disabledHosts';

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id || !tab.url) return;

  let hostKey;
  try {
    const url = new URL(tab.url);
    if (url.protocol !== 'http:' && url.protocol !== 'https:' && url.protocol !== 'file:') return;
    hostKey = url.hostname || url.pathname;
  } catch {
    return;
  }

  const data = await chrome.storage.local.get(DISABLED_HOSTS_KEY);
  const disabledHosts = { ...(data[DISABLED_HOSTS_KEY] || {}) };

  if (disabledHosts[hostKey]) {
    delete disabledHosts[hostKey];
  } else {
    disabledHosts[hostKey] = true;
  }

  await chrome.storage.local.set({ [DISABLED_HOSTS_KEY]: disabledHosts });
  await chrome.action.setBadgeText({
    tabId: tab.id,
    text: disabledHosts[hostKey] ? 'OFF' : '',
  });
});