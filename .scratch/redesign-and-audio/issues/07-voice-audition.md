# 07: 試聽並選定聲音

**What to build:** 網站擁有者試聽同一段咖啡店對話的多個女聲樣本，選定之後製作朗讀音檔要用的聲音。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 向擁有者取得 Google Cloud 專案與憑證位置，並確認可呼叫 Text-to-Speech。
- [x] 大量產生前確認目前的計費方式與免費額度。
- [x] 建立在本機執行的產生指令，從 repo 以外讀取憑證。
- [x] 以 Chirp 3 HD 的 `ko-KR` 語音，為數個女聲各產生咖啡店點餐對話的正常與約 0.7 倍速樣本。
- [x] 擁有者選定學習者示範用的女聲，以及對方使用的女聲，並把選擇記錄在本工作單。
- [x] 憑證、專案 ID 和憑證路徑不進入 repo 或網站。

## Comments

- 擁有者決定全部使用女聲，因此只試聽 Aoede、Kore、Leda、Sulafat 四個聲音。
- 選定結果：學習者的句子和韓文項目使用 `ko-KR-Chirp3-HD-Sulafat`，對方的句子使用 `ko-KR-Chirp3-HD-Aoede`。
- 2027/1/2 查詢的價格：Chirp 3 HD 每月前 100 萬字元免費，之後每 100 萬字元 30 美元。全課程正常加慢速約 5,300 字元。
