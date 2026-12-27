# 旅遊韓語練習

使用 Vite、React 與 TypeScript 建立的繁體中文旅遊韓語學習網站。

```sh
npm ci
npm run dev
npm run typecheck
npm run build
npx playwright install webkit
npm test
```

網站開發與預覽路徑為 `/korean_learning_website/`。若無法使用 WebKit，可安裝 Chromium 後設定環境變數 `E2E_BROWSER=chromium` 執行測試。

合併到 `main` 後，GitHub Actions 會執行測試、建置並發布到 GitHub Pages。請在儲存庫的 Pages 設定中，將來源設為 GitHub Actions。學習進度保存在學習者的瀏覽器中。
