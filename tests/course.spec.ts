import { expect, test, type Page } from '@playwright/test';

const scenarios = [
  '基本問候與求助',
  '餐廳與咖啡店',
  '交通與問路',
  '購物與付款',
  '飯店入住',
  '機場與入境',
  '緊急情況',
];

test('新學習者可以自由選擇七種旅遊情境，情境依常用程度排列', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./');
  const list = page.getByRole('region', { name: '旅遊情境', exact: true });
  await expect(list.getByRole('link')).toHaveCount(7);
  for (let index = 0; index < scenarios.length; index++) {
    await expect(list.getByRole('link').nth(index)).toContainText(scenarios[index]);
  }
  for (const scenario of [...scenarios].reverse()) {
    await list.getByRole('link', { name: new RegExp(scenario) }).click();
    await expect(page.getByRole('heading', { level: 1, name: scenario })).toBeVisible();
    const lessons = page.getByRole('region', { name: '情境課程' }).getByRole('article');
    expect(await lessons.count()).toBeGreaterThanOrEqual(3);
    expect(await lessons.count()).toBeLessThanOrEqual(4);
    for (const lesson of await lessons.all()) {
      await expect(lesson.getByRole('button', { name: /^開始課程/ })).toBeEnabled();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: scenario })).toBeVisible();
    await page.getByRole('link', { name: '返回所有旅遊情境' }).click();
  }
});

type Line = { learner: boolean; ko: string; zh: string };
type Fixture = { scenario: string; title: string; role: string; original: Line[]; variation: Line[] };
const L = (ko: string, zh: string): Line => ({ learner: true, ko, zh });
const P = (ko: string, zh: string): Line => ({ learner: false, ko, zh });

const representative: Fixture[] = [
  {
    scenario: "基本問候與求助",
    title: "道謝與自我介紹",
    role: "當地人",
    original: [
      L("도와주셔서 감사합니다.", "謝謝您的幫助。"),
      P("아니에요. 별말씀을요.", "不會，別這麼客氣。"),
      L("저는 대만에서 왔어요.", "我來自台灣。"),
      P("한국은 처음이세요?", "您是第一次來韓國嗎？"),
      L("네, 처음이에요.", "是的，這是第一次。"),
      P("즐거운 여행 되세요.", "祝您旅途愉快。"),
    ],
    variation: [
      L("도와주셔서 감사합니다.", "謝謝您的幫助。"),
      P("천만에요. 도움이 되어서 다행이에요.", "不客氣，很高興能幫上忙。"),
      L("저는 대만에서 왔어요.", "我來自台灣。"),
      P("한국에는 처음 와 보셨어요?", "您是第一次來韓國嗎？"),
      L("네, 처음이에요.", "是的，這是第一次。"),
      P("즐거운 여행 되세요.", "祝您旅途愉快。"),
    ],
  },
  {
    scenario: "餐廳與咖啡店",
    title: "咖啡店內用或外帶",
    role: "咖啡店店員",
    original: [
      L("아메리카노 한 잔 주세요.", "請給我一杯美式咖啡。"),
      P("따뜻한 걸로 드릴까요?", "要給您熱的嗎？"),
      L("아니요, 아이스로 주세요.", "不用，請給我冰的。"),
      P("여기서 드시겠어요?", "您要在這裡喝嗎？"),
      L("아니요, 포장해 주세요.", "不用，請幫我外帶。"),
      P("사천오백 원입니다.", "四千五百韓元。"),
    ],
    variation: [
      L("아메리카노 한 잔 주세요.", "請給我一杯美式咖啡。"),
      P("따뜻한 커피로 하시겠어요?", "您要熱咖啡嗎？"),
      L("아니요, 아이스로 주세요.", "不用，請給我冰的。"),
      P("드시고 가시겠어요, 가져가시겠어요?", "您要內用還是外帶？"),
      L("여기서 마실게요.", "我要在這裡喝。"),
      P("오천 원이에요.", "五千韓元。"),
    ],
  },
  {
    scenario: "交通與問路",
    title: "購買與加值交通卡",
    role: "站務人員",
    original: [
      L("교통카드 하나 주세요.", "請給我一張交通卡。"),
      P("충전도 하시겠어요?", "您也要加值嗎？"),
      L("네, 만 원 충전해 주세요.", "是的，請幫我加值一萬韓元。"),
      P("모두 만 삼천 원이에요.", "總共一萬三千韓元。"),
      L("현금으로 할게요.", "我要用現金付款。"),
      P("네, 카드 여기 있습니다.", "好的，這是您的卡片。"),
    ],
    variation: [
      L("교통카드 하나 주세요.", "請給我一張交通卡。"),
      P("얼마를 충전해 드릴까요?", "要為您加值多少錢？"),
      L("네, 만 원 충전해 주세요.", "是的，請幫我加值一萬韓元。"),
      P("합쳐서 만 이천오백 원입니다.", "合計一萬兩千五百韓元。"),
      L("현금으로 할게요.", "我要用現金付款。"),
      P("네, 카드 여기 있습니다.", "好的，這是您的卡片。"),
    ],
  },
  {
    scenario: "購物與付款",
    title: "結帳與付款方式",
    role: "商店店員",
    original: [
      P("총 삼만 원입니다.", "總共三萬韓元。"),
      L("카드로 결제할게요.", "我要用卡片付款。"),
      P("여기에 카드를 넣어 주세요.", "請把卡片插入這裡。"),
      L("영수증 주세요.", "請給我收據。"),
      P("여기 있습니다. 감사합니다.", "這是您的收據，謝謝您。"),
    ],
    variation: [
      P("어떻게 결제하시겠어요?", "請問您要如何付款？"),
      L("현금으로 할게요.", "我要用現金付款。"),
      P("네, 현금은 여기에 놓아 주세요.", "好的，請把現金放在這裡。"),
      L("영수증 주세요.", "請給我收據。"),
      P("여기 있습니다. 감사합니다.", "這是您的收據，謝謝您。"),
    ],
  },
  {
    scenario: "飯店入住",
    title: "辦理飯店入住",
    role: "飯店人員",
    original: [
      L("방을 예약했어요.", "我有預訂房間。"),
      P("여권 좀 보여 주시겠어요?", "可以請您出示護照嗎？"),
      L("여기 있어요.", "在這裡，請拿去。"),
      P("감사합니다. 방은 오 층에 있습니다.", "謝謝您，房間在五樓。"),
      L("조식은 몇 시예요?", "早餐是幾點？"),
      P("아침 일곱 시부터 열 시까지예요.", "從早上七點到十點。"),
    ],
    variation: [
      L("방을 예약했어요.", "我有預訂房間。"),
      P("예약자 성함을 알려 주시겠어요?", "可以告訴我訂房人的姓名嗎？"),
      L("제 이름은 여기에 있어요.", "我的名字在這裡。"),
      P("확인했습니다. 방은 삼 층입니다.", "確認好了，房間在三樓。"),
      L("조식은 몇 시예요?", "早餐是幾點？"),
      P("조식은 일 층에서 일곱 시에 시작합니다.", "早餐七點在一樓開始。"),
    ],
  },
  {
    scenario: "機場與入境",
    title: "入境審查",
    role: "入境審查員",
    original: [
      P("여권을 보여 주세요.", "請出示護照。"),
      L("네, 여기 있습니다.", "好的，這是我的護照。"),
      P("방문 목적이 뭐예요?", "您來訪的目的是什麼？"),
      L("여행하러 왔어요.", "我是來旅行的。"),
      P("며칠 동안 머무르세요?", "您會停留幾天？"),
      L("사 일 동안 머물러요.", "我會停留四天。"),
    ],
    variation: [
      P("여권과 입국 신고서를 주세요.", "請給我護照和入境申報表。"),
      L("네, 여기 있습니다.", "好的，這是我的護照。"),
      P("한국에 왜 오셨어요?", "您為什麼來韓國呢？"),
      L("여행하러 왔어요.", "我是來旅行的。"),
      P("얼마나 한국에 계실 예정인가요?", "您預計在韓國停留多久？"),
      L("사 일 동안 머물러요.", "我會停留四天。"),
    ],
  },
  {
    scenario: "緊急情況",
    title: "身體不適",
    role: "路人",
    original: [
      L("저기요, 도와주세요!", "不好意思，請幫幫我！"),
      P("무슨 일이에요?", "發生什麼事了？"),
      L("몸이 안 좋아요.", "我身體不舒服。"),
      P("여기 앉으세요. 병원에 가야 할까요?", "請坐這裡，需要去醫院嗎？"),
      L("네, 병원에 가고 싶어요.", "是的，我想去醫院。"),
      P("지금 구급차를 부를게요.", "我現在叫救護車。"),
    ],
    variation: [
      L("저기요, 도와주세요!", "不好意思，請幫幫我！"),
      P("괜찮으세요? 어디 아프세요?", "您還好嗎？哪裡不舒服？"),
      L("몸이 안 좋아요.", "我身體不舒服。"),
      P("병원에 모셔다 드릴까요?", "需要我帶您去醫院嗎？"),
      L("네, 병원에 가고 싶어요.", "是的，我想去醫院。"),
      P("제가 일일구에 전화할게요.", "我會打電話給一一九。"),
    ],
  },
];

const remaining: Fixture[] = [
  {
    scenario: "基本問候與求助",
    title: "語言不通時尋求協助",
    role: "當地人",
    original: [
      L("실례합니다. 영어를 할 수 있으세요?", "不好意思，您會說英語嗎？"),
      P("죄송해요. 영어는 잘 못해요.", "抱歉，我不太會說英語。"),
      L("저는 한국어를 조금 알아요.", "我懂一點韓語。"),
      P("괜찮아요. 무엇을 도와드릴까요?", "沒關係，有什麼可以幫您的嗎？"),
      L("여기에 써 주시겠어요?", "可以請您寫在這裡嗎？"),
      P("네, 여기에 쓸게요.", "好的，我寫在這裡。"),
    ],
    variation: [
      L("실례합니다. 영어를 할 수 있으세요?", "不好意思，您會說英語嗎？"),
      P("영어는 조금 어려워요.", "說英語對我來說有點困難。"),
      L("저는 한국어를 조금 알아요.", "我懂一點韓語。"),
      P("제가 어떻게 도와드릴까요?", "我可以怎麼幫您呢？"),
      L("여기에 써 주시겠어요?", "可以請您寫在這裡嗎？"),
      P("네, 여기에 쓸게요.", "好的，我寫在這裡。"),
    ],
  },
  {
    scenario: "餐廳與咖啡店",
    title: "餐廳入座與點餐",
    role: "餐廳店員",
    original: [
      P("어서 오세요. 몇 분이세요?", "歡迎光臨，請問幾位？"),
      L("두 명이에요.", "我們有兩個人。"),
      P("여기 앉으세요. 주문하시겠어요?", "請坐這裡，要點餐嗎？"),
      L("비빔밥 두 개 주세요.", "請給我兩份拌飯。"),
      L("물도 주세요.", "也請給我水。"),
      P("네, 곧 가져다드릴게요.", "好的，馬上為您送上。"),
    ],
    variation: [
      P("안녕하세요. 일행이 몇 분이세요?", "您好，請問同行的有幾位？"),
      L("두 명이에요.", "我們有兩個人。"),
      P("메뉴 여기 있습니다. 주문하시겠습니까?", "這是菜單，請問要點餐嗎？"),
      L("비빔밥 두 개 주세요.", "請給我兩份拌飯。"),
      L("물도 주세요.", "也請給我水。"),
      P("네, 곧 가져다드릴게요.", "好的，馬上為您送上。"),
    ],
  },
  {
    scenario: "餐廳與咖啡店",
    title: "推薦餐點與飲食需求",
    role: "餐廳店員",
    original: [
      L("추천 메뉴가 뭐예요?", "推薦的餐點是什麼？"),
      P("김치찌개를 추천해요.", "我推薦韓式泡菜鍋。"),
      L("덜 맵게 해 주세요.", "請做得不要太辣。"),
      P("알레르기가 있으세요?", "您有食物過敏嗎？"),
      L("땅콩 알레르기가 있어요.", "我對花生過敏。"),
      P("알겠습니다. 주방에 확인해 볼게요.", "知道了，我會向廚房確認。"),
    ],
    variation: [
      L("추천 메뉴가 뭐예요?", "推薦的餐點是什麼？"),
      P("떡볶이가 인기가 많아요.", "辣炒年糕很受歡迎。"),
      L("덜 맵게 해 주세요.", "請做得不要太辣。"),
      P("못 드시는 음식이 있으세요?", "您有不能吃的食物嗎？"),
      L("땅콩 알레르기가 있어요.", "我對花生過敏。"),
      P("알겠습니다. 주방에 확인해 볼게요.", "知道了，我會向廚房確認。"),
    ],
  },
  {
    scenario: "餐廳與咖啡店",
    title: "用餐結束與打包",
    role: "餐廳店員",
    original: [
      L("잘 먹었습니다.", "我吃飽了，謝謝招待。"),
      P("남은 음식을 포장해 드릴까요?", "需要幫您打包剩下的食物嗎？"),
      L("네, 남은 것도 포장해 주세요.", "好的，剩下的也請幫我打包。"),
      P("계산은 앞에서 해 주세요.", "請到前面結帳。"),
    ],
    variation: [
      L("잘 먹었습니다.", "我吃飽了，謝謝招待。"),
      P("남은 음식을 가져가시겠어요?", "您要把剩下的食物帶走嗎？"),
      L("네, 남은 것도 포장해 주세요.", "好的，剩下的也請幫我打包。"),
      P("저쪽 계산대에서 계산해 주세요.", "請到那邊的收銀台結帳。"),
    ],
  },
  {
    scenario: "交通與問路",
    title: "詢問地鐵站位置",
    role: "路人",
    original: [
      L("실례합니다. 지하철역이 어디예요?", "不好意思，地鐵站在哪裡？"),
      P("앞으로 쭉 가다가 오른쪽으로 도세요.", "直走之後請右轉。"),
      L("걸어서 갈 수 있어요?", "可以走路過去嗎？"),
      P("네, 걸어서 오 분 걸려요.", "可以，走路要五分鐘。"),
      L("알려 주셔서 감사합니다.", "謝謝您告訴我。"),
      P("아니에요. 조심히 가세요.", "不客氣，請小心慢走。"),
    ],
    variation: [
      L("실례합니다. 지하철역이 어디예요?", "不好意思，地鐵站在哪裡？"),
      P("저 사거리에서 왼쪽으로 도세요.", "請在那個十字路口左轉。"),
      L("걸어서 갈 수 있어요?", "可以走路過去嗎？"),
      P("네, 십 분 정도 걸려요.", "可以，大約要十分鐘。"),
      L("알려 주셔서 감사합니다.", "謝謝您告訴我。"),
      P("아니에요. 조심히 가세요.", "不客氣，請小心慢走。"),
    ],
  },
  {
    scenario: "交通與問路",
    title: "搭乘計程車",
    role: "計程車司機",
    original: [
      L("명동으로 가 주세요.", "請載我到明洞。"),
      P("네, 타세요.", "好的，請上車。"),
      L("얼마나 걸려요?", "需要多久時間？"),
      P("이십 분 정도 걸립니다.", "大約需要二十分鐘。"),
      L("여기서 세워 주세요.", "請在這裡停車。"),
      P("네. 구천 원입니다.", "好的，九千韓元。"),
    ],
    variation: [
      L("명동으로 가 주세요.", "請載我到明洞。"),
      P("명동까지 모셔다 드리겠습니다.", "我會載您到明洞。"),
      L("얼마나 걸려요?", "需要多久時間？"),
      P("길이 막혀서 삼십 분 걸려요.", "因為塞車，需要三十分鐘。"),
      L("여기서 세워 주세요.", "請在這裡停車。"),
      P("만 이천 원이에요.", "一萬兩千韓元。"),
    ],
  },
  {
    scenario: "交通與問路",
    title: "搭乘地鐵",
    role: "路人",
    original: [
      L("이 지하철은 홍대에 가요?", "這班地鐵會到弘大嗎？"),
      P("아니요, 중간에 갈아타야 해요.", "不會，中途要轉乘。"),
      L("어디서 갈아타요?", "要在哪裡轉乘？"),
      P("시청역에서 이호선으로 갈아타세요.", "請在市廳站轉乘二號線。"),
      L("몇 번 출구로 나가야 해요?", "要從幾號出口出去？"),
      P("삼 번 출구가 가까워요.", "三號出口比較近。"),
    ],
    variation: [
      L("이 지하철은 홍대에 가요?", "這班地鐵會到弘大嗎？"),
      P("이 열차는 홍대에 안 가요.", "這班列車不到弘大。"),
      L("어디서 갈아타요?", "要在哪裡轉乘？"),
      P("시청역에서 이호선으로 갈아타세요.", "請在市廳站轉乘二號線。"),
      L("몇 번 출구로 나가야 해요?", "要從幾號出口出去？"),
      P("오 번 출구로 나가세요.", "請從五號出口出去。"),
    ],
  },
  {
    scenario: "購物與付款",
    title: "詢問商品價格",
    role: "商店店員",
    original: [
      L("이거 얼마예요?", "這個多少錢？"),
      P("만 오천 원이에요.", "一萬五千韓元。"),
      L("다른 색도 있어요?", "也有其他顏色嗎？"),
      P("네, 검은색도 있어요.", "有的，也有黑色。"),
      L("이걸로 주세요.", "請給我這個。"),
      P("네, 계산대로 오세요.", "好的，請到收銀台。"),
    ],
    variation: [
      L("이거 얼마예요?", "這個多少錢？"),
      P("이만 원입니다.", "兩萬韓元。"),
      L("다른 색도 있어요?", "也有其他顏色嗎？"),
      P("죄송해요. 이 색만 있어요.", "抱歉，只有這個顏色。"),
      L("이걸로 주세요.", "請給我這個。"),
      P("네, 계산대로 오세요.", "好的，請到收銀台。"),
    ],
  },
  {
    scenario: "購物與付款",
    title: "試穿與更換尺寸",
    role: "商店店員",
    original: [
      L("이거 입어 봐도 돼요?", "我可以試穿這件嗎？"),
      P("네, 탈의실은 저쪽에 있어요.", "可以，試衣間在那邊。"),
      L("더 큰 사이즈 있어요?", "有更大的尺寸嗎？"),
      P("네, 잠시만 기다려 주세요.", "好的，請稍等一下。"),
    ],
    variation: [
      L("이거 입어 봐도 돼요?", "我可以試穿這件嗎？"),
      P("물론이죠. 여기 탈의실을 이용하세요.", "當然可以，請使用這裡的試衣間。"),
      L("더 큰 사이즈 있어요?", "有更大的尺寸嗎？"),
      P("확인해 드릴 테니 잠시 기다려 주세요.", "我幫您確認，請稍等。"),
    ],
  },
  {
    scenario: "飯店入住",
    title: "詢問網路與索取毛巾",
    role: "飯店人員",
    original: [
      L("와이파이 비밀번호가 뭐예요?", "無線網路的密碼是什麼？"),
      P("카드 봉투에 적혀 있어요.", "寫在房卡套上。"),
      L("수건을 하나 더 주세요.", "請再給我一條毛巾。"),
      P("네, 방으로 보내 드릴게요.", "好的，我會送到房間。"),
    ],
    variation: [
      L("와이파이 비밀번호가 뭐예요?", "無線網路的密碼是什麼？"),
      P("안내문에 비밀번호가 있습니다.", "說明資料上有密碼。"),
      L("수건을 하나 더 주세요.", "請再給我一條毛巾。"),
      P("지금 바로 가져다드리겠습니다.", "我現在馬上拿給您。"),
    ],
  },
  {
    scenario: "飯店入住",
    title: "退房與寄放行李",
    role: "飯店人員",
    original: [
      L("체크아웃은 몇 시까지예요?", "最晚幾點要退房？"),
      P("열한 시까지입니다.", "最晚到十一點。"),
      L("지금 체크아웃할게요.", "我現在要退房。"),
      P("네, 키를 주시겠어요?", "好的，可以請您交回鑰匙嗎？"),
      L("짐을 맡겨도 돼요?", "可以寄放行李嗎？"),
      P("네, 저녁 여섯 시까지 가능합니다.", "可以，能寄放到晚上六點。"),
    ],
    variation: [
      L("체크아웃은 몇 시까지예요?", "最晚幾點要退房？"),
      P("정오 전에 체크아웃해 주세요.", "請在中午十二點前退房。"),
      L("지금 체크아웃할게요.", "我現在要退房。"),
      P("카드키를 여기에 놓아 주세요.", "請把房卡放在這裡。"),
      L("짐을 맡겨도 돼요?", "可以寄放行李嗎？"),
      P("네, 이 번호표를 가지고 오세요.", "可以，請帶著這張號碼牌回來領取。"),
    ],
  },
  {
    scenario: "機場與入境",
    title: "尋找與領取行李",
    role: "機場人員",
    original: [
      L("수하물 찾는 곳이 어디예요?", "行李提領處在哪裡？"),
      P("저쪽 에스컬레이터를 타고 내려가세요.", "請搭那邊的手扶梯下去。"),
      P("신고할 물건이 있으세요?", "您有需要申報的物品嗎？"),
      L("모두 제 개인 물품이에요.", "這些都是我的個人物品。"),
      P("네, 이쪽으로 지나가세요.", "好的，請往這邊通過。"),
    ],
    variation: [
      L("수하물 찾는 곳이 어디예요?", "行李提領處在哪裡？"),
      P("이 길을 따라 직진하세요.", "請沿著這條路直走。"),
      P("신고할 물건이 있으세요?", "您有需要申報的物品嗎？"),
      L("모두 제 개인 물품이에요.", "這些都是我的個人物品。"),
      P("알겠습니다. 통과하셔도 됩니다.", "知道了，您可以通過。"),
    ],
  },
  {
    scenario: "機場與入境",
    title: "從機場前往市區",
    role: "機場人員",
    original: [
      L("서울역에 가려면 어떻게 해야 해요?", "要去首爾車站該怎麼走？"),
      P("공항철도를 타세요.", "請搭乘機場鐵路。"),
      L("표는 어디서 사요?", "要在哪裡買票？"),
      P("저기 있는 발매기에서 사세요.", "請在那裡的售票機購買。"),
      L("네, 감사합니다.", "好的，謝謝您。"),
      P("네, 좋은 하루 보내세요.", "好的，祝您有美好的一天。"),
    ],
    variation: [
      L("서울역에 가려면 어떻게 해야 해요?", "要去首爾車站該怎麼走？"),
      P("공항 리무진 버스를 타셔도 돼요.", "您可以搭乘機場巴士。"),
      L("표는 어디서 사요?", "要在哪裡買票？"),
      P("매표소에서 구매하실 수 있습니다.", "可以在售票處購買。"),
      L("네, 감사합니다.", "好的，謝謝您。"),
      P("네, 좋은 하루 보내세요.", "好的，祝您有美好的一天。"),
    ],
  },
  {
    scenario: "緊急情況",
    title: "遺失護照",
    role: "警察",
    original: [
      L("여권을 잃어버렸어요.", "我把護照弄丟了。"),
      P("어디에서 잃어버리셨어요?", "您在哪裡遺失的？"),
      L("잘 모르겠어요.", "我不太清楚。"),
      P("마지막으로 어디에 가셨어요?", "您最後去了哪裡？"),
      L("지하철에 있었어요.", "我剛才在地鐵上。"),
      P("여기 경찰서에서 신고하시겠어요?", "您要在這間警察局報案嗎？"),
    ],
    variation: [
      L("여권을 잃어버렸어요.", "我把護照弄丟了。"),
      P("언제 없어진 걸 아셨어요?", "您什麼時候發現不見的？"),
      L("잘 모르겠어요.", "我不太清楚。"),
      P("마지막으로 어디에 가셨어요?", "您最後去了哪裡？"),
      L("지하철에 있었어요.", "我剛才在地鐵上。"),
      P("분실 신고를 도와드릴게요.", "我會協助您申報遺失。"),
    ],
  },
  {
    scenario: "緊急情況",
    title: "迷路時尋求協助",
    role: "路人",
    original: [
      L("길을 잃었어요.", "我迷路了。"),
      P("어디에 가려고 하셨어요?", "您原本要去哪裡？"),
      L("호텔로 돌아가고 싶어요.", "我想回飯店。"),
      P("호텔 주소가 있으세요?", "您有飯店地址嗎？"),
      L("이 지도를 봐 주세요.", "請幫我看這張地圖。"),
      P("네, 이 방향으로 가시면 돼요.", "好的，往這個方向走就可以了。"),
    ],
    variation: [
      L("길을 잃었어요.", "我迷路了。"),
      P("제가 도와드릴까요?", "需要我幫忙嗎？"),
      L("호텔로 돌아가고 싶어요.", "我想回飯店。"),
      P("호텔 이름을 아세요?", "您知道飯店的名字嗎？"),
      L("이 지도를 봐 주세요.", "請幫我看這張地圖。"),
      P("여기서 가까워요. 같이 가요.", "離這裡很近，一起走吧。"),
    ],
  },
  {
    scenario: "緊急情況",
    title: "遇到危險時聯絡警察",
    role: "路人",
    original: [
      L("경찰을 불러 주세요.", "請幫我叫警察。"),
      P("알겠어요. 여기서 기다리세요.", "知道了，請在這裡等待。"),
      L("위험해요. 전화해 주세요.", "很危險，請幫我打電話。"),
      P("지금 경찰에게 전화하고 있어요.", "我正在打電話給警察。"),
    ],
    variation: [
      L("경찰을 불러 주세요.", "請幫我叫警察。"),
      P("무슨 일이 있었어요?", "發生了什麼事嗎？"),
      L("위험해요. 전화해 주세요.", "很危險，請幫我打電話。"),
      P("경찰이 곧 올 거예요.", "警察馬上就會來。"),
    ],
  },
];

async function mockAudio(page: Page) {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.defineProperty(window, '__courseAudio', { value: spoken });
    const synth = Object.assign(new EventTarget(), {
      speaking: false,
      pending: false,
      getVoices: () => [{ name: 'Yuna', lang: 'ko-KR' }],
      cancel: () => {},
      speak: (utterance: SpeechSynthesisUtterance) => {
        spoken.push(utterance.text);
        setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 0);
      },
    });
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        text: string;
        rate = 1;
        constructor(text: string) { this.text = text; }
      },
      configurable: true,
    });
  });
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

const meaning = (line: Line) => line.zh.replace(/[。！]$/, '');
const lastAudio = (page: Page) => page.evaluate(() =>
  (window as unknown as { __courseAudio: string[] }).__courseAudio.at(-1));

async function openScenario(page: Page, scenario: string) {
  await page.goto('./#/');
  await page.getByRole('region', { name: '旅遊情境', exact: true })
    .getByRole('link', { name: new RegExp(scenario) }).click();
  await expect(page.getByRole('heading', { level: 1, name: scenario })).toBeVisible();
}

async function completeLesson(page: Page, fixture: Fixture) {
  const lesson = page.getByRole('article', { name: fixture.title, exact: true });
  await lesson.getByRole('button', { name: `開始課程：${fixture.title}`, exact: true }).click();
  const learners = [...fixture.original, ...fixture.variation].filter((line, index, all) =>
    line.learner && all.findIndex((other) => other.learner && other.ko === line.ko) === index);

  for (let step = 0; step < 40; step++) {
    if (await page.getByRole('heading', { name: '課程完成', exact: true }).isVisible()) break;
    const start = page.getByRole('button', { name: '開始作答', exact: true });
    if (await start.isVisible()) {
      const demo = page.locator('.demonstration');
      const ko = await demo.locator('.korean').innerText();
      const line = learners.find((item) => item.ko === ko);
      expect(line, `示範句子：${ko}`).toBeDefined();
      await expect(demo.locator('.romanization')).toHaveText(/[a-z]/);
      await expect(demo.locator('.translation')).toHaveText(line!.zh);
      await start.click();
    }
    const heading = await page.getByRole('heading', { level: 1 }).innerText();
    const line = learners.find((item) =>
      heading === `選出「${meaning(item)}」` ||
      heading === `排列「${meaning(item)}」` ||
      heading === `說出「${meaning(item)}」`);
    expect(line, `練習題目：${heading}`).toBeDefined();
    const feedback = page.getByRole('region', { name: '作答回饋' });
    if (heading.startsWith('選出')) {
      await page.getByRole('button', { name: line!.ko, exact: true }).click();
      await expect(feedback).toContainText('答對了');
    } else if (heading.startsWith('排列')) {
      const bank = page.getByRole('group', { name: '可選詞語' });
      for (const word of line!.ko.split(' ')) {
        await bank.getByRole('button', { name: word, exact: true }).first().click();
      }
      await page.getByRole('button', { name: '確認答案', exact: true }).click();
      await expect(feedback).toContainText('答對了');
    } else {
      await expect(page.getByRole('main').getByText(line!.ko, { exact: true })).toHaveCount(0);
      await page.getByRole('button', { name: '顯示答案', exact: true }).click();
      await expect(page.getByRole('main')).toContainText(line!.ko);
      await page.getByRole('button', { name: '順利說出', exact: true }).click();
    }
    await noOverflow(page);
    await page.getByRole('button', { name: /^(下一題|完成課程)$/ }).click();
  }

  await expect(page.getByRole('heading', { name: '課程完成', exact: true })).toBeVisible();
  const dialogue = page.getByRole('region', { name: fixture.title, exact: true });
  await expect(dialogue.locator('article')).toHaveCount(fixture.original.length);
  for (let index = 0; index < fixture.original.length; index++) {
    const line = fixture.original[index];
    const article = dialogue.locator('article').nth(index);
    await expect(article.locator('.korean')).toHaveText(line.ko);
    await expect(article).toContainText(line.zh);
    const customs = ['您有需要申報的物品嗎？', '好的，請往這邊通過。'].includes(line.zh);
    await expect(article.locator('.speaker')).toHaveText(line.learner ? '您' : customs ? '海關人員' : fixture.role);
  }
  await noOverflow(page);
}

async function completeSimulation(page: Page, lines: Line[]) {
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (!line.learner) {
      await expect.poll(() => lastAudio(page)).toBe(line.ko);
      if (index === lines.length - 1) {
        await page.getByRole('button', { name: '完成對話模擬', exact: true }).click();
      }
      continue;
    }
    await page.getByRole('button', { name: '顯示答案', exact: true }).click();
    await expect(page.locator('.demonstration .korean')).toHaveText(line.ko);
    await page.getByRole('button', { name: '順利說出', exact: true }).click();
    await noOverflow(page);
    await page.getByRole('button', { name: /^(下一回合|完成對話模擬)$/ }).click();
  }
  await expect(page.getByRole('heading', { name: '對話模擬完成', exact: true })).toBeVisible();
}

for (const fixture of representative) {
  test(`學習者完成「${fixture.scenario}」的課程、聽力與對話模擬`, async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 320, height: 568 });
    await mockAudio(page);
    await openScenario(page, fixture.scenario);
    const simulation = page.getByRole('region', { name: '對話模擬', exact: true })
      .locator('.simulation-entry').filter({ has: page.getByRole('heading', { name: fixture.title, exact: true }) });
    await expect(simulation.getByRole('button', { name: '開始對話模擬' })).toBeDisabled();

    await completeLesson(page, fixture);
    await page.getByRole('button', { name: '前往聽力練習', exact: true }).click();
    const partners = [...fixture.original, ...fixture.variation].filter((line) => !line.learner);
    for (let step = 0; step < 30; step++) {
      if (await page.getByRole('heading', { name: '課程完成', exact: true }).isVisible()) break;
      await page.getByRole('button', { name: '播放聽力', exact: true }).click();
      const heard = await lastAudio(page);
      const line = partners.find((item) => item.ko === heard);
      expect(line, `聽力句子：${heard}`).toBeDefined();
      await page.getByRole('button', { name: line!.zh, exact: true }).click();
      await expect(page.getByRole('region', { name: '作答回饋' })).toContainText('答對了');
      await noOverflow(page);
      await page.getByRole('button', { name: /^(下一題|完成課程)$/ }).click();
    }
    await expect(page.getByRole('heading', { name: '課程完成', exact: true })).toBeVisible();

    await page.getByRole('button', { name: '回到首頁', exact: true }).click();
    await openScenario(page, fixture.scenario);
    await expect(page.getByRole('article', { name: fixture.title, exact: true })).toContainText('已完成這堂課');
    await simulation.getByRole('button', { name: '開始對話模擬' }).click();
    await completeSimulation(page, fixture.original);
    await page.getByRole('button', { name: '再做一次對話模擬', exact: true }).click();
    await expect(page.getByRole('main')).toContainText('變化對話');
    await completeSimulation(page, fixture.variation);
  });
}

for (const scenario of scenarios) {
  test(`學習者可以完成「${scenario}」的其他對話課程`, async ({ page }) => {
    test.setTimeout(120000);
    await mockAudio(page);
    for (const fixture of remaining.filter((item) => item.scenario === scenario)) {
      await openScenario(page, scenario);
      await completeLesson(page, fixture);
      await page.getByRole('link', { name: '返回這個旅遊情境' }).click();
      await expect(page.getByRole('article', { name: fixture.title, exact: true })).toContainText('已完成這堂課');
    }
  });
}

test('新增課程後保留先前的學習進度、收藏句與未完成課程', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-27T10:00:00+08:00') });
  await mockAudio(page);
  await page.goto('./');
  await page.evaluate(() => {
    localStorage.setItem('korean-learning-progress', JSON.stringify({
      version: 1,
      assessment: { status: 'skipped', completedAt: '2026-12-27T01:00:00.000Z' },
      itemProgress: {
        hello: { attempts: 1, needsPractice: false, lastPracticedAt: '2026-12-27T01:30:00.000Z' },
      },
      attempts: [{
        id: 'old-attempt',
        sessionId: 'old-session',
        lessonId: 'first-greetings',
        exerciseId: 'first-greetings-hello-speaking',
        itemId: 'hello',
        type: 'speaking',
        answer: '順利說出',
        correct: true,
        usedHint: false,
        retry: false,
        needsPractice: false,
        answeredAt: '2026-12-27T01:30:00.000Z',
        date: '2026-12-27',
        speakingRating: 'fluent',
        independentSuccess: true,
      }],
      favorites: ['hello'],
      settings: { speechSpeed: 'normal' },
      studyDates: ['2026-12-27'],
      introducedSentenceIds: ['hello', 'say-again', 'say-slowly'],
      completedLessonIds: [],
      activeSessions: {
        'first-greetings': {
          id: 'old-session',
          lessonId: 'first-greetings',
          date: '2026-12-27',
          queue: ['first-greetings-hello-speaking', 'first-greetings-say-slowly-speaking'],
          position: 1,
          stage: 'question',
          usedHint: false,
          retry: false,
          lastAttemptId: null,
          carriedOver: false,
          includesSpeaking: true,
        },
      },
    }));
  });
  await page.reload();

  await openScenario(page, '購物與付款');
  await completeLesson(page, representative.find((item) => item.scenario === '購物與付款')!);
  await page.getByRole('button', { name: '回到首頁', exact: true }).click();
  await page.reload();

  const reviews = page.getByRole('region', { name: '間隔複習', exact: true });
  await expect(reviews.getByRole('listitem').filter({ has: page.getByText('您好', { exact: true }) }))
    .toContainText('成功口說 1 天');
  await expect(reviews.getByRole('listitem').filter({ has: page.getByText('請給我收據', { exact: true }) }))
    .toContainText('成功口說 1 天');

  await page.getByRole('link', { name: '查看收藏句' }).click();
  await expect(page.getByRole('list', { name: '收藏句列表' })).toContainText('안녕하세요.');
  await page.goto('./#/');
  await page.getByRole('button', { name: '繼續練習', exact: true }).click();
  await expect(page.getByRole('heading', { name: '說出「請說慢一點」' })).toBeVisible();
  await page.getByRole('button', { name: '顯示答案' }).click();
  await page.getByRole('button', { name: '順利說出', exact: true }).click();
  await page.getByRole('button', { name: '完成課程' }).click();
  await expect(page.getByRole('heading', { name: '課程完成' })).toBeVisible();
  await expect(page.getByRole('button', { name: '開始對話模擬' })).toBeEnabled();
});
