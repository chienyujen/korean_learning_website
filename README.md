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

## 試聽朗讀聲音

需要 Node.js 22.18 以上。將 `GOOGLE_APPLICATION_CREDENTIALS` 設為儲存庫以外的服務帳戶 JSON 金鑰（或只含一個 JSON 檔的資料夾），可另設 `GOOGLE_CLOUD_PROJECT` 核對專案。執行 `npm run audition-voices` 後，開啟 `voice-samples/index.html` 試聽。對話內容和語速不變時，會沿用已產生的樣本。

## 產生朗讀音檔

新增或修改課程句子、韓文項目後，設定相同的環境變數並執行 `npm run generate-audio`。指令只會產生缺少或已變更的音檔。請一併提交 `public/audio/` 和 `src/audio-manifest.json`。

若某個項目的合成發音不正確，可在 `scripts/pronunciation-overrides.ts` 以項目識別碼指定替代讀音，再重新產生音檔。替代讀音只用於合成，不影響畫面上的文字。

建置時會檢查每個項目都有與目前內容相符的正常和慢速音檔，缺少或過期時建置會失敗。
