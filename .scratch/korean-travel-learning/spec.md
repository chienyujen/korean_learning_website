# 旅遊韓語刻意練習網站

Status: ready-for-agent

## Problem Statement

學習者將於 2027/4/2 至 2027/4/5 前往韓國，希望在出發前學會基礎旅遊韓語。目前只透過 YouTube 影片學過 21 個母音，還不會讀完整的韓文，也無法進行基本對話。

學習者每天約有 15 到 30 分鐘，主要使用 iPhone 16 上的 Chrome。他需要知道每天該練什麼，並透過主動回想、即時回饋和針對弱點的重複練習，在旅行時自己說出常用短句、聽懂對方常見的回應。遇到聽不懂的情況，也要能請對方再說一次或說慢一點。

## Solution

建立一個繁體中文介面、以手機操作為主的個人學習網站，發布到 GitHub Pages。網站從第一天起同步教授韓文拼讀和旅遊對話，並依出發日期安排每日練習。

每次刻意練習只針對一個小目標：先看簡短示範，再隱藏答案進行回想，回答後得到具體回饋並重練。隨著熟練度提高，逐步減少提示、加快對方語速，最後進行完整的對話模擬。學習進度保存在學習者的瀏覽器中，免登入，可匯出及匯入備份。

## User Stories

1. As a 韓語初學者, I want to use the entire website on my iPhone 16 in Chrome, so that I can study whenever I have a few minutes.
2. As a 繁體中文使用者, I want all interface text and explanations in Traditional Chinese, so that I can understand the lessons easily.
3. As a 韓語初學者, I want an optional short test of the 21 vowels on first use, so that the course reflects what I already remember.
4. As a 韓語初學者, I want to skip the initial vowel test, so that I can start learning immediately.
5. As a 韓語初學者, I want correctly answered vowels to return later as review, so that I retain them.
6. As a 韓語初學者, I want incorrect or uncertain vowels to be taught first, so that I fill gaps in my reading.
7. As a 旅行者, I want to learn useful travel sentences from the first day, so that I can communicate even before I can read all Hangul.
8. As a 韓語初學者, I want to learn consonants, syllable combinations, and final consonants alongside travel conversations, so that I gradually read Korean directly.
9. As a 韓語初學者, I want to learn common liaison changes in travel sentences, so that spoken Korean is easier to recognize.
10. As a 韓語初學者, I want to practice recognizing letters and reading syllables by tapping, so that I can practice without handwriting.
11. As a 旅行者, I want lessons for basic greetings and asking for help, so that I can start and maintain simple interactions.
12. As a 旅行者, I want to practice airport and immigration conversations, so that I can handle arrival.
13. As a 旅行者, I want to practice transportation and asking for directions, so that I can get around.
14. As a 旅行者, I want to practice hotel check-in conversations, so that I can settle into my accommodation.
15. As a 旅行者, I want to practice restaurant and café conversations, so that I can order food and answer whether I am dining in or taking out.
16. As a 旅行者, I want to practice shopping and payment conversations, so that I can understand prices and payment questions.
17. As a 旅行者, I want to learn emergency expressions, so that I can ask for help when something goes wrong.
18. As a 旅行者, I want to learn 「請再說一次」 and 「請說慢一點」 early, so that I can recover when I don't understand someone.
19. As a 旅行者, I want conversations to use polite basic Korean, so that I speak appropriately to strangers and staff.
20. As a 韓語初學者, I want each new sentence to show Korean, romanization, and a Traditional Chinese translation, so that I understand how to say it and what it means.
21. As a 學習者, I want romanization hidden by default in later practice, so that I become accustomed to reading Korean.
22. As a 學習者, I want to reveal romanization with one tap, so that I can get help when I am stuck.
23. As a 學習者, I want each practice item to focus on one small goal, so that I know exactly what I am improving.
24. As a 學習者, I want a short demonstration before practicing, so that I know what a correct response looks and sounds like.
25. As a 學習者, I want the answer hidden while I recall a sentence, so that I practice retrieving it from memory.
26. As a 學習者, I want immediate, specific feedback after answering, so that I understand my mistakes.
27. As a 學習者, I want to retry after receiving feedback, so that I reinforce the correct response.
28. As a 學習者, I want practice difficulty to increase as I improve, so that I move from guided recognition to independent conversation.
29. As a 學習者, I want to hear Korean through my iPhone's built-in speech, so that I can listen without additional audio setup.
30. As a 學習者, I want to replay speech at slow and normal speeds, so that I can first distinguish sounds and then adapt to natural conversation.
31. As a 學習者, I want a clear message if Korean speech is unavailable, so that I know how to enable a Korean voice or continue practicing.
32. As a 學習者, I want to speak a Korean sentence from a situational prompt, then reveal the answer and hear it, so that I practice producing sentences myself.
33. As a 學習者, I want to rate my spoken answer as fluent, hesitant, or unable to say it, so that future practice reflects my performance.
34. As a 學習者, I want to record myself and play the recording back, so that I can compare my pronunciation with the standard pronunciation.
35. As a 學習者, I want to complete speaking practice even if microphone access is denied, so that permissions never block my learning.
36. As a 學習者, I want listening questions about the other person's responses, so that I can understand common replies during travel.
37. As a 學習者, I want a silent mode with multiple-choice and word-ordering questions, so that I can study on public transport.
38. As a 學習者, I want deferred listening practice to return when I turn sound back on, so that I still develop listening skills.
39. As a 學習者, I want answers given with hints to be marked for further practice, so that my progress reflects independent recall.
40. As a 初學者, I want untimed practice when learning new material, so that I can focus on accuracy.
41. As a 學習者, I want a 15-second response target after practicing a sentence several times, so that I prepare for real conversations.
42. As a 學習者, I want to finish answering after the 15-second target passes, so that the timer does not interrupt my attempt.
43. As a 學習者, I want slower responses to be practiced sooner, so that I improve my reaction time.
44. As a 學習者, I want a sentence I could not say to reappear later in the same session, so that I can try again while the feedback is fresh.
45. As a 學習者, I want to simulate a complete dialogue after learning it, so that I can connect individual sentences into a conversation.
46. As a 學習者, I want later dialogue simulations to include alternative responses, so that I can handle variations in the same situation.
47. As a 學習者, I want a home-screen button to start today's practice, so that I don't have to plan each session.
48. As a 學習者, I want a daily 15-minute session with about 5 minutes of review and 10 minutes of new content, so that learning fits my schedule.
49. As a 學習者, I want up to 15 additional minutes of practice after the daily session, so that I can study more when I have time.
50. As a 學習者, I want to open any travel scenario directly, so that I can learn a topic such as ordering food first.
51. As a 學習者, I want sentences learned anywhere to appear in daily review, so that all my learning is reinforced.
52. As a 學習者, I want daily practice to skip new-content lessons I already learned, so that I don't repeat introductory lessons unnecessarily.
53. As a 學習者, I want reviews spaced further apart as I succeed, so that I spend time efficiently.
54. As a 學習者, I want incorrect answers to bring a review forward, so that I correct weaknesses quickly.
55. As a 學習者, I want a sentence marked as mastered only after successful independent speaking on at least three different days and successful listening, so that mastery reflects durable ability.
56. As a 學習者, I want the final week before departure devoted to review and complete dialogue simulations, so that I am ready for the trip.
57. As a 學習者, I want every answer saved immediately, so that closing the page does not lose completed work.
58. As a 學習者, I want to resume an interrupted session, so that I can split practice into shorter periods.
59. As a 學習者, I want to return after several missed days without accumulating all missed lessons, so that catching up remains manageable.
60. As a 學習者, I want to see the departure countdown, today's tasks, mastery by scenario, and sentences needing work, so that I understand my readiness.
61. As a 學習者, I want a short summary after daily practice and a record of consecutive study days, so that I can see my consistency.
62. As a 學習者, I want to favorite difficult or important sentences and remove favorites, so that I can focus on them.
63. As a 學習者, I want to practice only my favorite sentences, so that I can review them together.
64. As a 個人使用者, I want to use the website without an account, so that I can start immediately.
65. As a 個人使用者, I want to export and import a backup of my progress, so that I can recover it after clearing browser data or changing phones.
66. As a 個人使用者, I want invalid backups to be rejected without changing existing progress, so that a failed import does not erase my learning history.
67. As a 手機使用者, I want large Korean text and main buttons near the bottom of the screen, so that I can read and operate the site with one hand.
68. As a 手機使用者, I want one question at a time during practice, so that I can concentrate.
69. As a 手機使用者, I want the site to follow my iPhone's light or dark appearance, so that it is comfortable to read.
70. As a 網站擁有者, I want the site published at the GitHub Pages project URL, so that I can open it from my phone.
71. As a 網站擁有者, I want updates merged into the main branch to deploy automatically, so that my phone receives the latest lessons.

## Implementation Decisions

### Scope and content

- The website is for preparation before departure. The learner will not use it during the trip in Korea.
- Primary environment: iPhone 16, Chrome on iOS. Interface language: Traditional Chinese.
- Build a static site with Vite, React, and TypeScript. Keep course content as structured, bundled data with stable identifiers for lessons, dialogues, sentences, and Hangul items.
- Seven **旅遊情境**: basic greetings and help, airport and immigration, transportation and directions, hotel, restaurant and café, shopping and payment, and emergencies. Use situations common to Korean cities and polite basic speech.
- Each scenario contains 3–4 short **旅遊對話**, each with 4–6 lines. Select 60–80 core sentences across the course as the learner's active speaking targets. Other dialogue lines provide listening material and context. Reuse core sentences across dialogues where natural.
- Each sentence stores Korean text, Revised Romanization, Traditional Chinese meaning, speaker role, and feedback notes for likely mistakes. Include word segments for ordering exercises.
- Prioritize the most useful content. The first day includes a vowel review, initial travel sentences, and **溝通求助句**, including 「다시 한번 말해 주세요」 (請再說一次) and 「천천히 말해 주세요」 (請說慢一點).
- Hangul lessons cover 21 vowels, basic, aspirated, and tense consonants, syllable composition, final consonants, and common liaison in course sentences. Exercises test recognition and reading.
- All scenarios are available from the start. A separate Hangul course area lets the learner open reading lessons.

### Initial assessment

- On first visit, offer a short, skippable vowel test covering the 21 vowels, with an option to indicate uncertainty.
- Correct vowels are scheduled for later review. Incorrect or uncertain vowels receive priority in Hangul lessons.
- If skipped, start the Hangul course with a brief review of the vowels.
- After the test or skipping it, the learner can immediately begin the first travel sentences.

### 刻意練習 flow

- Each exercise states one small learning goal.
- First encounter: show a short demonstration with Korean, romanization, translation, and audio. Then ask a guided question.
- Progression: guided recognition → word ordering → **口說回想** with fewer hints → listening at normal speed → **對話模擬**.
- Hide the answer during recall. After the learner responds, reveal the correct answer, play audio, and explain the specific difference or error. Offer a retry before moving on.
- Romanization is visible on first introduction and hidden by default afterward. A tap reveals it. Revealing romanization or any other hint during a recall question marks that attempt as assisted.
- An assisted answer, or a correct answer given after seeing the solution, is recorded as needing further practice and does not count toward **掌握**.
- Retries within the same session reinforce learning but do not create an additional successful day.

### Speaking, listening, and silent mode

- **口說回想**: present a Traditional Chinese situation, let the learner speak without seeing the Korean answer, then reveal the answer and play it. The learner self-rates as 「順利說出」, 「猶豫後說出」, or 「說不出來」.
- Offer optional recording and playback for comparison. Keep recordings only in memory for the current exercise and release microphone resources afterward. If permission is denied or recording is unsupported, continue with self-assessment.
- Use the browser's Web Speech API with a Korean (`ko-KR`) voice. Start speech only after a user interaction. Provide slow and normal playback and allow replay. Stop any current utterance before starting another or recording.
- If no Korean voice is available, show instructions for checking the iPhone's Korean voice settings and allow the learner to continue with non-audio exercises. Do not read Korean using a voice for another language.
- **聽力練習**: play the other person's line without displaying its text, and ask the learner to choose its meaning or an appropriate response. Start with slow speech and progress to normal speed.
- **靜音模式**: can be toggled at any time. It suppresses audio and replaces speaking and listening exercises with reading, multiple-choice, and word-ordering exercises. Defer the corresponding speaking and listening exercises until sound is restored. Silent-mode answers do not count as speaking or listening successes for mastery.
- Word-ordering exercises use taps to add and remove words, avoiding mandatory drag gestures and Korean keyboard input.

### Timing and scoring

- Initial practice is untimed. Default implementation rule: enable the timer for a sentence after two completed recall attempts.
- Timed questions have a 15-second response target. For speaking, start when the prompt is ready; if the prompt includes audio, start after that audio finishes. Stop when the learner reveals the answer or submits it.
- Reaching 15 seconds gives feedback and allows the learner to finish. Pause timing when the page is hidden, and resume when the learner returns.
- Only a fluent, unassisted spoken answer within the time limit counts as a successful speaking day. Before timing is enabled, a fluent, unassisted answer is sufficient.
- A hesitant answer or an answer over 15 seconds preserves existing progress and schedules an earlier review.
- If the learner cannot say the sentence, insert it again later in the same session after a few other items, or at the end if few items remain.
- **掌握** requires successful speaking on at least three distinct local calendar days, plus a correct, unassisted listening answer for the corresponding common response. Multiple successes on one day count as one day.
- Mastered sentences continue to appear at longer intervals. A failed review removes the current mastered status and schedules an earlier review; retain the historical attempts.

### Scheduling and sessions

- **每日練習** targets 15 minutes: approximately 5 minutes of review and 10 minutes of new content. Include Hangul lessons within the new-content portion.
- Build a queue using estimated durations per exercise. On the first day, or whenever there are too few reviews, use the remaining time for new content.
- Review priority: deferred listening and speaking, failed or slow items, then other due reviews. Limit the basic session so a backlog does not overwhelm the learner.
- Default spaced-repetition intervals after successive successful reviews: 1, 3, 7, and 14 days. Hesitation, assisted answers, and timeouts schedule review for the next day. Failures schedule an in-session retry and a next-day review.
- After completing the basic session, offer additional practice of up to 15 minutes, consisting of further review or new content.
- New content in daily practice follows the default course order and skips content already learned through freely selected scenarios.
- Every learned sentence, regardless of where it was learned, enters the shared review schedule.
- From 2027/3/26 through 2027/4/1, daily practice contains only review and complete dialogue simulations. Prioritize core sentences and weaker items.
- After several missed days, generate a normal 15-minute session for the current day. Do not accumulate missed sessions.
- Use the device's local calendar date for daily tasks, review dates, and streaks.

### 對話模擬

- Unlock a dialogue simulation once the learner has completed the introductory learning for that dialogue.
- Play the other person's Korean line, then prompt the learner to respond in sequence. Hide the learner's lines and the other person's text by default; allow optional hints under the same hint rules.
- In later simulations, vary the other person's response, such as asking about dining in or takeout, or asking about payment methods, and adjust the expected reply.
- At the end, show which turns were fluent and which need more practice. Record turn results in the same progress data.

### Home, favorites, and persistence

- Home displays the countdown to 2027/4/2, today's tasks, 「開始今日練習」, mastery for each scenario, sentences needing improvement, and consecutive study days.
- Show a short completion summary: items practiced, new sentences learned, items needing further practice, and time spent.
- Allow adding and removing **收藏句**, and starting a practice session limited to favorites. Show an empty state when there are no favorites.
- Persist progress in the browser without accounts. Save after every answer, including the current session queue and position.
- Store a versioned state containing assessment results, item progress, attempt summaries, review dates, favorites, settings, study dates, and active sessions.
- Resume an unfinished session from the same day at the next unanswered item. If an unfinished session belongs to an earlier day, preserve its completed answers and generate the current day's session.
- Export progress as a downloadable JSON file. On iPhone, support sharing or saving the file where available. Import validates the file format and version, asks for confirmation before replacing existing progress, and leaves current data unchanged if validation fails.
- If browser storage is unavailable or full, notify the learner and offer export where possible.

### Interface

- Simple, warm visual design with large Korean typography. Follow the system light or dark mode.
- Place primary actions in the lower part of the screen, respect iPhone safe areas, and use touch targets of at least 44 by 44 CSS pixels.
- Show one practice question per screen. Avoid horizontal scrolling at iPhone widths.
- Use hash-based navigation or another routing approach compatible with refreshing pages on a GitHub Pages project site.

### Deployment

- Publish to `https://chienyujen.github.io/korean_learning_website/` from the GitHub repository `chienyujen/korean_learning_website`.
- Configure asset paths for the `/korean_learning_website/` base path.
- Use GitHub Actions to run tests, build, and deploy when changes are merged into `main`.
- Learning progress remains on the learner's device.

## Testing Decisions

- Use one primary testing seam: the complete website UI, as agreed with the user. Tests interact with the site as a learner would and assert visible behavior.
- Use browser-based end-to-end tests with a mobile viewport matching iPhone dimensions, preferably WebKit for closer behavior to iOS Chrome.
- Control time to verify the 15-second target, daily scheduling, missed days, streaks, and the final week before departure.
- Mock speech synthesis and microphone recording to verify playback controls, unavailable voices, denied permissions, and recording playback.
- Cover these end-to-end flows:
  - First visit, completing and skipping the vowel test, and starting the first lesson.
  - Hangul recognition and reading exercises.
  - Learning a new sentence, romanization visibility, hints, feedback, and retries.
  - Speaking self-assessment, listening, silent mode, and deferred exercises.
  - Daily practice, additional practice, free scenario selection, and shared reviews.
  - Mastery across three different days and subsequent review.
  - Dialogue simulations and alternative responses.
  - Reloading mid-session and resuming progress.
  - Favorites, backup export and import, and invalid backup files.
  - Final-week review behavior.
- Add content validation to the build checks to ensure required translations, romanization, unique identifiers, valid references, and the specified content ranges. This is a data integrity check rather than a separate behavioral seam.
- There are no existing tests in this repository.
- Before release, manually check speech, recording, layout, and backup export/import on the learner's iPhone 16 in Chrome, because automated browsers cannot fully reproduce the device's voices and permissions.

## Out of Scope

- A quick-reference phrasebook or other features specifically for use during the trip in Korea.
- Offline use as a required feature.
- User accounts, cloud synchronization, and multi-user features.
- Automatic speech recognition and automated pronunciation scoring.
- Pre-generated or recorded course audio.
- Hangul handwriting and stroke-order lessons.
- Creating custom sentences.
- Advanced grammar and free-form AI conversation.

## Further Notes

- The learner's starting point is familiarity only with the 21 vowels.
- Detailed scheduling intervals and the threshold for enabling the timer are default implementation rules chosen to make the agreed learning behavior concrete.
- iPhone speech depends on the Korean voices installed on the device. Chrome on iOS and Safari may keep separate browser storage, so progress should be backed up before switching browsers.
- Domain terminology is defined in the project glossary.
