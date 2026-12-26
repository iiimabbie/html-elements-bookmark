[English](./README.md) | [Traditional Chinese (正體中文)](./README_zh-TW.md)

![GitHub license](https://img.shields.io/badge/license-MITNC--1.0-pink.svg)
![Version](https://img.shields.io/badge/version-2.3-ff69b4)

# HTML Element Bookmarker

A lightweight Chrome Extension that adds a draggable floating bookmark panel to any webpage, letting you bookmark specific DOM elements for fast in-page navigation. Built for long, dynamic pages like Swagger UI, API docs, Notion, or technical documentation.

---

### Features

* **Bookmark Any Element**: Click `+` (or press `Alt+B`) to enter selection mode, then click any element on the page to save it.
* **Auto-Expand Collapsed Sections**: Jumping to a bookmark inside a collapsed Swagger tag, API operation, Schema model, ARIA accordion, or `<details>` automatically expands the parent sections first.
* **Resilient Locators & SPA Support**: Anchors selectors to stable attributes (`id`, `data-block-id`, `data-testid`, `data-id`, `data-node-id`, `name`) with text-based fallback, and tracks SPA navigation automatically.
* **Missing Element Notice & Rebind**: If a page changes and an element can no longer be found, the bookmark row alerts you and offers a one-click rebind without losing your custom title.
* **Draggable Floating Button**: Drag the floating button anywhere on screen (saved across tabs); the panel smoothly expands toward the open side using GPU-only transforms.
* **Live Search, Rename, Drag-to-Reorder & Batch Delete**: Filter bookmarks in real time (auto-shown at 5+ items), edit names inline, reorder by dragging, or batch-delete selected entries.
* **Toolbar Popup & Per-Site Toggle**: Click the extension icon to toggle the panel on/off for the current site, view all bookmarked pages at a glance, jump to them, or clear old pages.
* **JSON Export / Import & Custom Theme**: Export/import bookmarks per page or across all pages as JSON, and customize primary, icon, and panel background colors.

### How to Use

1. **Add a Bookmark**: Hover the floating button and click `+`, or press `Alt+B` directly, then click any highlighted element on the page. Press `Esc` to cancel.
2. **Jump & Highlight**: Click a bookmark in the panel to smoothly scroll to the element (expanding collapsed sections if needed) and flash-highlight it.
3. **Rename / Reorder / Delete**: Click the pencil icon to rename inline, drag the `::` handle to reorder, or click the trash icon in the header for batch delete.
4. **Rebind Missing Elements**: If a bookmark shows "找不到元素", click **重新定位** and pick the new element on the page.
5. **Manage Sites & Backups**: Click the Chrome toolbar icon to enable/disable the current site, browse all saved pages, or export/import JSON backups. Click the gear icon inside the panel for theme colors and per-page export/import.

### Installation

#### Chrome Web Store (Recommended)

1. Visit the [HTML Element Bookmarker](https://chromewebstore.google.com/detail/hejmooolbjajpldmbfklabmelehbnnna) page on the Chrome Web Store.
2. Click **Add to Chrome** to install the extension.
3. Customize the shortcut anytime at `chrome://extensions/shortcuts`.

#### Manual Installation (Load Unpacked)

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the repository folder.
5. Customize the shortcut anytime at `chrome://extensions/shortcuts`.

### License

This project is licensed under the MIT + NO CLAUDE License (MITNC-1.0). See the [LICENSE](LICENSE) file for details.