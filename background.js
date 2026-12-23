'use strict';

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'toggle-select-mode' || !tab?.id) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'toggleSelectMode' });
  } catch {
    // Pages like chrome:// do not host content scripts.
  }
});