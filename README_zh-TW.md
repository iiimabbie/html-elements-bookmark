[English](./README.md) | [Traditional Chinese (正體中文)](./README_zh-TW.md)

![GitHub license](https://img.shields.io/badge/license-MITNC--1.0-pink.svg)
![Version](https://img.shields.io/badge/version-2.3-ff69b4)

# HTML 元素書籤 (HTML Element Bookmarker)

輕量實用的 Chrome 擴充功能，在網頁加上可自由拖曳的懸浮書籤面板，讓你可以直接對頁面上的**任意 HTML 元素**加書籤並快速跳轉。特別適合 Swagger UI、API 文件、Notion 或長篇技術文章。

---

### 功能亮點

* **任意元素加書籤**：點面板 `+` 或直接按快捷鍵 `Alt+B` 進入選取模式，點擊頁面上任何區塊即可加入書籤，按 `Esc` 隨時取消。
* **摺疊區塊自動展開**：書籤目標若位在已收合的 Swagger 群組、單一 API、Schemas 模型、一般 `aria-expanded` 摺疊區或 `<details>` 內，點擊書籤會自動依序展開再跳轉並黃色高亮。
* **抗改版定位與 SPA 換頁同步**：優先以穩定屬性（`id`、`data-block-id`、`data-testid`、`data-id`、`data-node-id`、`name`）建立選擇器並搭配文字備援，且會自動偵測 SPA 換頁切換清單。
* **失效提示與一鍵重新定位**：網頁結構變動導致找不到元素時，該列會提示「找不到元素」，可直接點「重新定位」改綁新元素並保留原本書籤名稱。
* **可自由拖曳懸浮球**：按住懸浮球即可拖到視窗任意位置並跨分頁記憶，展開時依所在側別以 GPU 動畫順暢滑出。
* **即時搜尋、編輯、拖曳排序與批次刪除**：達 5 筆以上自動顯示搜尋列即時過濾，支援多列獨立重新命名、拖曳排序與勾選批次刪除。
* **工具列小選單**：點擊瀏覽器工具列圖示，可開關目前網站的面板、總覽所有已存書籤的頁面並一鍵開啟或清除。
* **JSON 匯出／匯入與外觀自訂**：支援單頁與全站 JSON 匯出／匯入（方便換機或與同事分享 Swagger 清單），並可自訂主色、圖示與面板背景色。

### 如何使用

1. **新增書籤**：滑鼠移至懸浮球展開面板後點 `+`，或直接按 `Alt+B`，再點擊紅框標示的網頁元素。
2. **跳轉書籤**：直接點擊清單項目，頁面會自動展開外層摺疊區（如有）並平滑捲動與閃爍提示。
3. **搜尋／改名／排序／刪除**：書籤達 5 筆會出現搜尋框；點鉛筆改名、拖曳 `::` 排序、點標題列垃圾桶批次刪除。
4. **重新定位**：若項目顯示「找不到元素」，點「重新定位」後重新選取頁面上的目標元素即可。
5. **網站管理與備份**：點 Chrome 工具列圖示可切換目前網站開關、管理所有已存頁面或全站匯出／匯入；面板右下角齒輪可改配色與匯出／匯入本頁。

### 安裝方式

#### Chrome 線上應用程式商店（推薦）

1. 前往 Chrome 線上應用程式商店的 [HTML Element Bookmarker](https://chromewebstore.google.com/detail/hejmooolbjajpldmbfklabmelehbnnna) 頁面。
2. 點擊「加到 Chrome」即可完成安裝。
3. 如需自訂快捷鍵，可至 `chrome://extensions/shortcuts` 調整。

#### 手動安裝（載入未封裝項目）

1. Clone 或下載本專案程式碼。
2. 在 Chrome 網址列開啟 `chrome://extensions`。
3. 打開右上角「開發人員模式」。
4. 點左上角「載入未封裝項目」，選擇專案資料夾。
5. 如需自訂快捷鍵，可至 `chrome://extensions/shortcuts` 調整。

### 授權條款

本專案採用 MIT + NO CLAUDE (MITNC-1.0) 授權條款。詳情請見 [LICENSE](LICENSE) 檔案。