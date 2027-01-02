# 旅遊韓語網站改版與朗讀音檔

Status: ready-for-agent

## Problem Statement

學習者在 iPhone 16 的 Chrome 上使用旅遊韓語網站，為 2027/4/2 的韓國旅行做準備。現在的首頁把每日練習、旅遊情境、複習、收藏句、備份和韓文課程全部堆在同一頁，學習者不容易看出接下來該上哪一堂課，也要先進入旅遊情境頁才能找到聽力練習和對話模擬。

網站的外觀偏樸素，學習者希望有更明亮、更有趣的介面。朗讀目前完全依賴 iPhone 內建語音，聽起來不夠接近韓國人說話，旅遊對話中的雙方也是同一個聲音。

## Solution

首頁改成課程路徑，把韓文拼讀和旅遊課程依建議順序排成一條往下延伸的路線。點下節點會出現小選單，可以直接選擇課程、聽力練習或對話模擬。其他功能分到底部的「學習」、「複習」、「韓文」、「我的」四個分頁。

外觀採用 Duolingo 風格的圓潤大字和有厚度的按鈕，搭配學習者提供的參考圖配色：淺藍、淡黃、粉紅、米白，以及深灰色粗外框。

韓語朗讀改用預先以 Google Cloud Chirp 3 HD 製作的朗讀音檔。學習者的示範句和韓文字母使用固定女聲，對方的句子使用另一個固定女聲，每一句都有正常和慢速版本。課程內容、計分、複習排程和既有學習進度維持不變。

## User Stories

### 外觀

1. As a 學習者, I want a bright interface with rounded, large type, so that studying feels inviting.
2. As a 學習者, I want the site to use the light blue, pale yellow, pink, off-white, and dark gray palette from my reference image, so that it matches my taste.
3. As a 學習者, I want thick dark gray outlines around buttons, cards, and nodes, so that pale shapes stand out against the background.
4. As a 學習者, I want chunky buttons that sink slightly when pressed, so that taps feel responsive.
5. As a 學習者, I want dark text on light blue buttons and a darker blue for links and small text, so that everything stays readable.
6. As a 學習者, I want the same light appearance even when my iPhone is in dark mode, so that the site always looks consistent.
7. As a 學習者, I want animation limited to button presses and feedback color changes, so that motion does not distract me.
8. As a 學習者, I want no sound effects for answers, so that they never overlap Korean speech.
9. As a 學習者, I want every screen, including existing ones, to share the new style, so that the site feels unified.
10. As a 手機使用者, I want large touch targets and no horizontal scrolling, so that I can use the site with one hand.

### 首頁與課程路徑

11. As a 學習者, I want to see the departure countdown and my study streak at the top of the home screen, so that I know how much time is left and how consistent I have been.
12. As a 學習者, I want a prominent 「開始今日練習」 button above the 課程路徑, so that I can start 每日練習 immediately.
13. As a 學習者, I want a compact summary of today's tasks with estimated time and progress, so that I know what today's session involves.
14. As a 學習者, I want to continue an unfinished 每日練習 from the same place, so that I can split practice into shorter sessions.
15. As a 學習者, I want today's summary link and extra practice options in that area after finishing 每日練習, so that I can review results or keep studying.
16. As a 學習者, I want the final-week review information to remain in that area, so that I understand why my daily plan changed.
17. As a 韓語初學者, I want the vowel test invitation near the top of the home screen until I finish or skip it, so that I notice it on first use.
18. As a 學習者, I want lessons laid out as a path in the recommended order, so that I know what to study next.
19. As a 韓語初學者, I want Hangul reading lessons interleaved with travel lessons, so that I learn reading and conversation together.
20. As a 學習者, I want each node to represent one lesson and show its name, so that I know what it contains.
21. As a 學習者, I want the path grouped into sections by 旅遊情境, so that related lessons stay together.
22. As a 學習者, I want each section header to show the 旅遊情境 name and how many sentences I have mastered, so that I can judge my readiness.
23. As a 學習者, I want completed nodes shown in pale yellow with a check mark, so that I can recognize them without relying only on color.
24. As a 學習者, I want the current node highlighted in light blue, so that I can find my place.
25. As a 學習者, I want to open any node, including later ones, so that I can study a topic such as ordering food first.
26. As a 學習者, I want lessons completed through 每日練習 to appear completed on the path, so that the path reflects all my learning.
27. As a 學習者, I want the welcome banner and the separate first-lesson shortcut removed, so that the home screen is less cluttered.

### 節點小選單

28. As a 學習者, I want tapping a node to open a small menu with the lesson title and description, so that I can check the lesson before starting and avoid accidental starts.
29. As a 學習者, I want to dismiss the menu easily, so that I can browse other nodes.
30. As a 學習者, I want a travel node's menu to offer 「課程」, 「聽力練習」, and 「對話模擬」, so that all practice for that lesson is in one place.
31. As a 學習者, I want a Hangul node's menu to offer only 「課程」, so that tapping any node behaves consistently.
32. As a 學習者, I want 聽力練習 available even before I finish the lesson, so that I can practice listening freely.
33. As a 學習者, I want 對話模擬 shown disabled with 「完成課程後解鎖」 until I finish the lesson, so that I know it exists and how to unlock it.
34. As a 學習者, I want an unfinished activity labeled 「繼續」, so that I know I will resume where I stopped.
35. As a 學習者, I want a completed activity labeled 「再練一次」, so that I know I can repeat it.
36. As a 學習者, I want a 「查看對話」 option after completing a travel lesson, so that I can reread the whole 旅遊對話, hear it, and save 收藏句.
37. As a 學習者, I want 「查看對話」 to work for lessons completed through 每日練習 and while a repeat session is in progress, so that the dialogue is always reachable once learned.

### 分頁與導覽

38. As a 學習者, I want bottom tabs for 「學習」, 「複習」, 「韓文」, and 「我的」, so that each area is one tap away.
39. As a 學習者, I want the active tab clearly marked, so that I know where I am.
40. As a 學習者, I want due reviews and sentence progress in the 「複習」 tab, so that I can start reviews and check 掌握.
41. As a 學習者, I want sentences needing work in the 「複習」 tab, so that I can see my weak points.
42. As a 學習者, I want my 收藏句 and the option to practice them in the 「複習」 tab, so that focused practice is easy to find.
43. As a 學習者, I want exercises deferred by 靜音模式 in the 「複習」 tab, so that I can make them up later.
44. As a 學習者, I want a helpful empty state in the 「複習」 tab before I have learned anything, so that the tab does not look broken.
45. As a 學習者, I want the 「韓文」 tab to keep the existing Hangul course list, recommendation, Hangul review, and vowel test result, so that I can still manage Hangul study separately.
46. As a 學習者, I want backup export and import in the 「我的」 tab, so that I can protect my progress.
47. As a 學習者, I want to set 靜音模式 and my default speech speed in the 「我的」 tab, so that settings live in one place.
48. As a 學習者, I want the 靜音模式 toggle available at the top of the home screen and practice screens, so that I can switch quickly.
49. As a 學習者, I want the bottom tabs hidden during practice, so that I can focus and have room for the main actions.
50. As a 學習者, I want leaving practice or returning from a completion screen to take me to the 課程路徑, so that navigation is predictable.
51. As a 學習者, I want refreshing the page or using the browser back button to keep working, so that I do not lose my place.
52. As a 學習者, I want old links to a 旅遊情境 page to lead to the 課程路徑, so that saved links still work.

### 練習畫面

53. As a 學習者, I want an exit button and progress bar at the top of practice screens, so that I can leave and see how far along I am.
54. As a 學習者, I want one question at a time with large Korean text, so that I can concentrate and read comfortably.
55. As a 學習者, I want a prominent play button, so that listening is effortless.
56. As a 學習者, I want the main actions fixed at the bottom, so that my thumb can reach them.
57. As a 學習者, I want multiple-choice answers submitted on tap, so that I do not need an extra confirmation step.
58. As a 學習者, I want feedback to keep its current content, buttons, and position in the middle of the screen, so that long explanations and recordings remain easy to use.
59. As a 學習者, I want correct feedback in pale yellow and feedback needing more practice in pink, with the existing wording, so that I understand the result at a glance.
60. As a 學習者, I want 「再練一次」 and 「下一題」 fixed at the bottom during feedback, so that I can move on quickly.
61. As a 學習者, I want the lesson completion screen to keep its links to 聽力練習 and 對話模擬, so that I can continue straight after a lesson.
62. As a 學習者, I want the new practice layout applied to 每日練習, review, Hangul lessons, the vowel test, and 對話模擬, so that practice feels consistent.

### 朗讀音檔

63. As a 學習者, I want to hear natural-sounding pre-generated 朗讀音檔, so that I get used to speech closer to how Koreans talk.
64. As a 學習者, I want my own lines and Hangul items read by one consistent female voice, so that I have a stable model to imitate.
65. As a 學習者, I want the other speakers to use a different female voice from mine, so that I can tell the two sides apart.
66. As a 學習者, I want each speaker to keep the same voice within a 旅遊對話, so that the conversation sounds coherent.
67. As a 學習者, I want a separately generated slow version of every line, so that I can hear each sound clearly.
68. As a 學習者, I want 聽力練習 and 對話模擬 to keep progressing from slow to normal speed automatically, so that difficulty still increases gradually.
69. As a 學習者, I want a full 旅遊對話 or a multi-sentence turn played in order with each speaker's voice, so that I hear a realistic exchange.
70. As a 學習者, I want alternative lines in 對話模擬 to have 朗讀音檔 too, so that later practice sounds just as good.
71. As a 學習者, I want Hangul letters and liaison examples pronounced correctly, so that I learn the right sounds.
72. As a 學習者, I want the built-in Korean voice used when a 朗讀音檔 is missing or fails to load, so that practice continues.
73. As a 學習者, I want 朗讀音檔 to play even if my device has no built-in Korean voice, so that I do not depend on device settings.
74. As a 學習者, I want the existing unavailable-speech message and non-audio fallback when neither source works, so that I can keep practicing.
75. As a 學習者, I want playback to stop when I start another clip, record myself, turn on 靜音模式, or leave the screen, so that audio never overlaps.
76. As a 學習者, I want the response timer and 對話模擬 turns to wait until playback finishes, so that listening time is not counted against me.
77. As a 學習者, I want audio loaded as needed, so that the site opens quickly on mobile data.

### 既有進度與維護

78. As a 學習者, I want my existing progress, unfinished sessions, and backups to keep working after the redesign, so that I lose nothing.
79. As a 網站擁有者, I want to audition several female voice samples using the same café dialogue at both speeds, so that I can choose voices before bulk generation.
80. As a 網站擁有者, I want to generate 朗讀音檔 only for new or changed content, so that later edits are quick and inexpensive.
81. As a 網站擁有者, I want the build to fail if any required 朗讀音檔 is missing or outdated, so that I notice gaps before release.
82. As a 網站擁有者, I want Google Cloud credentials kept out of the repository and the published site, so that they cannot leak.
83. As a 網站擁有者, I want 朗讀音檔 deployed with the site through the existing pipeline, so that releases stay automatic.

## Implementation Decisions

### General

- This spec extends the original travel Korean learning spec. Where they conflict, this spec wins. All learning rules, content, scoring, scheduling, and 掌握 criteria stay unchanged.
- The primary environment remains Chrome on iPhone 16. Interface text remains Traditional Chinese.

### Visual design

- Palette: primary light blue `#89B5D0`, correct and completed pale yellow `#F3EDB5`, needs-practice pink `#F0C4C8`, background off-white `#FAF8F0`, text and outlines dark gray `#333B3B`. Derive a darker blue for links and small text that meets WCAG AA contrast.
- Do not use green, red, or orange for success or needs-practice states. Always pair these colors with text or an icon.
- Apply thick dark gray outlines and a solid offset bottom edge to buttons, cards, and nodes. Pressed buttons shift down slightly.
- Remove the dark color scheme and declare the page as light only.
- Limit motion to button presses and feedback color transitions, and respect reduced-motion preferences.
- Keep touch targets at least 44 by 44 CSS pixels and respect iPhone safe areas.

### 課程路徑

- Add a module that derives the ordered path from existing course data and progress. It returns sections, nodes, node states, and the activities available for each node.
- Use the existing order of travel lessons, grouped by 旅遊情境. Place one Hangul lesson at the start of each of the seven sections, in the existing Hangul order. This is a default chosen to make interleaving concrete.
- Each section header shows the 旅遊情境 name and mastered sentence count, using the existing mastery calculation.
- A node is completed when its lesson is in the existing completed lessons. The current node is the first uncompleted node on the path. All nodes are selectable.
- Replace the separate 旅遊情境 page with the path. Old links to that page open the path.
- Remove the welcome banner, the standalone mastery list, and the first-lesson shortcut from the home screen.

### Node menu

- The menu is an accessible popover or dialog that closes with a close control, a tap outside, or Escape, and returns focus to the node.
- Each travel lesson maps to exactly one 旅遊對話 and one 聽力練習 set. Use that mapping.
- Reuse the existing start, resume, and unlock logic for lessons, 聽力練習, and 對話模擬.
- Activity labels show 「繼續」 when resumable and 「再練一次」 when completed. Resumable takes priority.
- 「查看對話」 appears whenever the travel lesson is completed. It shows the full 旅遊對話 with playback, romanization, and 收藏句 controls. It must not depend on a stored lesson session or disturb an unfinished one.

### Navigation and tabs

- Add hash routes for the 「複習」 and 「我的」 tabs. Keep existing lesson, Hangul, assessment, favorites, and backup routes working, mapping the last two to their new tabs.
- Move the existing review, weak-sentence, favorites, and deferred-practice sections into 「複習」. Move backup into 「我的」 alongside the two existing settings.
- Keep the 靜音模式 toggle in the top bar on all tabs and practice screens. All toggles share one setting.
- The exit button and the primary return button on completion screens go to the 課程路徑. Secondary links such as returning to 收藏句 may remain.
- Keep the storage warning and its export controls visible wherever it appears today.

### Practice screens

- Apply the shared layout to every practice flow: exit button, progress bar, and 靜音模式 toggle on top, one question in the middle, and fixed primary actions at the bottom.
- Keep the 每日練習 category label visible in a compact form.
- Make one playback control visually prominent while keeping slow, normal, and replay available.
- Feedback keeps its content, controls, and placement. Only styling changes.

### 朗讀音檔 generation

- Use Google Cloud Text-to-Speech with `ko-KR` Chirp 3 HD voices.
- Before bulk generation, produce candidate samples of several female voices reading the café ordering dialogue at normal and slow speeds. The owner selects the voices. Bulk generation waits for that choice.
- All voices are female. Learner lines and all Hangul items use Sulafat. All other speakers, including alternative 對話模擬 lines, use Aoede.
- Generate a separate slow file for each item at about 0.7 times normal speed.
- Cover every sentence in the course, including 對話模擬 variations, and the spoken form of every Hangul item. Allow a pronunciation override for items the synthesizer misreads.
- Add a locally run generation command that reads credentials from outside the repository, skips unchanged items, and writes compressed audio suitable for iOS, such as MP3, plus a manifest. Commit the generated files. CI never calls Google Cloud.
- The manifest records, for each item, the source text, voice, and files for both speeds.

### Playback

- Extend the existing speech module so callers identify the sentence or Hangul item, or an ordered list of them. Keep its current capabilities: speed selection, remembering speed, completion callback, stop, silence, playback state, and before-speak listeners.
- Play multi-sentence requests sequentially and fire the completion callback once, after the last item. Stopping cancels the rest of the sequence.
- Route all stopping through the speech module.
- Use a playback approach that works on iOS after the first user gesture, including for later items in a sequence.
- Fall back to the existing built-in Korean speech for an item whose file is missing or fails to load. Speech is available when either source can play the item.
- Serve audio under the site's base path and load it on demand.

### Persistence

- Keep the stored progress schema and backup format unchanged. The default speed setting reuses the existing speech speed setting.

## Testing Decisions

- Keep one testing seam, agreed with the user: the complete website UI, exercised with the existing Playwright setup on an iPhone 16 viewport in WebKit. Assert visible behavior and observable playback.
- Update existing tests that navigate through the old home screen or 旅遊情境 page. Keep their coverage of learning behavior.
- Add coverage for:
  - Path grouping, node states, and opening any node.
  - Menu contents for travel and Hangul nodes, locked 對話模擬, resume and repeat labels, and dismissal.
  - 「查看對話」 for lessons completed directly, through 每日練習, and during a repeat session.
  - Tab contents, direct routes, refresh, and returning to the path.
  - 靜音模式 and speed settings staying in sync across screens.
  - Existing progress and backups loading correctly.
  - The same light appearance under a dark color scheme preference.
- Mock audio playback and built-in speech to verify the chosen clip and speed, sequential playback, stopping, timer and 對話模擬 completion behavior, fallback on missing or failed audio, playback without a built-in voice, and the case where neither source works.
- Existing tests that rely on mocked built-in speech should use a shared helper so they observe playback consistently.
- Extend the existing build-time content validation to require current normal and slow files for every item. This is a data integrity check. If the redesign ships before bulk generation finishes, enable this check together with the generated audio.
- Prior art: the existing speech, layout, course, daily practice, dialogue, and backup end-to-end tests.
- Before release, the owner manually checks appearance, voice quality, Hangul pronunciation, and playback on iPhone 16 in Chrome.

## Out of Scope

- Mascots, characters, or artwork from the reference image.
- Hearts, gems, experience points, and other rewards.
- Answer sound effects and elaborate animation.
- A dark theme or theme switcher.
- A separate confirmation step for multiple-choice questions.
- Moving feedback into a bottom sheet.
- Changes to course content, scoring, scheduling, or unlock rules.
- Human-recorded audio, runtime speech synthesis through a cloud service, and user-selectable voices.
- Offline support, speech recognition, and accounts.

## Further Notes

- This spec supersedes the original spec's exclusion of pre-generated audio, its warm visual design, its system dark mode, and its home screen layout.
- The Google Cloud project and credential location are known to the owner and are intentionally omitted here because the repository is public. The credentials have not been verified yet.
- The course is small, so generation is expected to fit within Google Cloud's free tier. Confirm current pricing before bulk generation.
- On iPhone, media playback may behave differently from built-in speech with the ring/silent switch. Check this on the device.
- Domain terminology is defined in the project glossary.
