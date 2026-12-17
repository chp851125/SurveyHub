/**
 * 示範問卷與系統範本的定義。所有日期都相對「基準日」，
 * 內容為企業常見情境（員工滿意度、教育訓練、客服、活動報名、IT 需求…）。
 */
import type { Audience, SurveyStatus } from '../../domain/types';
import { AudienceType, ConditionOperator, SurveyStatus as S } from '../../domain/types';
import type { TimeHelpers } from './content';
import { esatPages, eventPages, itPages, trainingPages } from './content';
import type { PageDef, SurveyDef } from './dsl';
import {
  AGREE5, SAT5,
  date, dropdown, long, matrix, multi, nps, num, ranking, rating, short, single, statement,
} from './dsl';
import { ADMIN_IDS, DEPT, DESIGNER_IDS, respondentsOf } from './people';

const ALL: Audience = { type: AudienceType.All, departmentIds: [], userIds: [] };
const depts = (...ids: string[]): Audience => ({ type: AudienceType.Departments, departmentIds: ids, userIds: [] });
const usersOf = (ids: string[]): Audience => ({ type: AudienceType.Users, departmentIds: [], userIds: ids });

const [ADMIN1] = ADMIN_IDS;
const [DES_HR, DES_IT, DES_SALES] = DESIGNER_IDS;

export function buildSurveyDefs(t: TimeHelpers): SurveyDef[] {
  /** 已發佈問卷的建立/發佈時間：發佈日在開始日前一天，且不晚於昨天 */
  const published = (startOff: number) => {
    const pub = Math.min(startOff - 1, -1);
    const created = Math.min(pub - 4, -5);
    return { createdAt: t.at(created, 10, 15), updatedAt: t.at(pub, 15, 30), publishedAt: t.at(pub, 15, 30) };
  };
  const draftStamp = (createdOff: number, updatedOff: number) => ({
    createdAt: t.at(createdOff, 11, 0),
    updatedAt: t.at(updatedOff, 16, 20),
  });
  const window = (startOff: number, endOff?: number) => ({
    startAt: t.at(startOff, 9, 0, 0),
    ...(endOff !== undefined ? { endAt: t.at(endOff, 23, 59, 59) } : {}),
  });

  const defs: SurveyDef[] = [];

  // ───────────────────── 系統範本（唯讀） ─────────────────────
  const templateBase = {
    ownerId: ADMIN1,
    status: S.Draft as SurveyStatus,
    createdAt: t.at(-400, 10, 0),
    updatedAt: t.at(-400, 10, 0),
    anonymous: false,
    oneResponsePerUser: true,
    audience: ALL,
    isTemplate: true,
  };
  defs.push(
    {
      ...templateBase,
      key: 'tpl-esat',
      title: '【範本】員工滿意度調查',
      description: '涵蓋工作內容、環境、主管與公司整體的年度員工滿意度調查，含 eNPS 與福利重要性排序。',
      thankYouMessage: '感謝您的寶貴意見，我們會認真檢視並持續改善。',
      pages: esatPages(),
    },
    {
      ...templateBase,
      key: 'tpl-training',
      title: '【範本】教育訓練課後回饋',
      description: '課後評價、學習成效與後續進修需求，適用於各類內外部訓練。',
      thankYouMessage: '感謝您的回饋，將作為下次課程規劃的參考。',
      pages: trainingPages(t),
    },
    {
      ...templateBase,
      key: 'tpl-event',
      title: '【範本】活動報名表',
      description: '含場次、人數、餐點與交通需求的活動報名表，不參加者可直接結束。',
      thankYouMessage: '報名完成，活動前將另行寄送通知。',
      pages: eventPages({ name: '公司活動', sessions: ['第一場', '第二場'], withMeal: true, joinRate: 0.85 }),
    },
    {
      ...templateBase,
      key: 'tpl-it',
      title: '【範本】IT 需求調查',
      description: '盤點部門對資訊系統與設備的需求，並依優先級收斂。',
      thankYouMessage: '需求已送出，資訊部將於一週內與您聯絡。',
      pages: itPages(t),
    },
  );

  // ───────────────────── 進行中（Published，開放填答） ─────────────────────
  defs.push(
    {
      key: 'esat-2025',
      title: '2025 年度員工滿意度調查',
      description: '每年一次的員工滿意度調查，結果將用於調整福利、制度與工作環境。填答約需 5 分鐘。',
      ownerId: DES_HR,
      status: S.Published,
      ...published(-21),
      ...window(-21, 9),
      anonymous: false,
      oneResponsePerUser: true,
      audience: ALL,
      thankYouMessage: '感謝您完成本次調查！您的意見對我們非常重要。',
      pages: esatPages(),
      plan: { completed: 46, inProgress: 2, noOptional: 1, longText: 1 },
    },
    {
      key: 'enps-pulse',
      title: '員工 eNPS 脈動調查（匿名）',
      description: '每季一次的簡短脈動調查，全程匿名，只需 2 分鐘。',
      ownerId: DES_HR,
      status: S.Published,
      ...published(-14),
      ...window(-14, 16),
      anonymous: true,
      oneResponsePerUser: true,
      maxResponses: 300,
      audience: ALL,
      thankYouMessage: '謝謝您的回饋，我們會在下次全員會議公布整體結果。',
      pages: [
        {
          title: '您的工作感受',
          questions: [
            nps('enps', '您有多大可能向朋友推薦本公司作為工作場所？', { required: true, hint: { mean: 6.9 } }),
            rating('engage', '我對目前的工作充滿熱情', {
              required: true,
              scale: { min: 1, max: 5, minLabel: '非常不同意', maxLabel: '非常同意' },
              hint: { mean: 3.6 },
            }),
            single('workload', '近三個月的工作量', ['過少', '適中', '偏高', '過高'], {
              required: true,
              hint: { weights: [0.04, 0.5, 0.34, 0.12] },
            }),
            multi(
              'drivers',
              '是什麼讓您願意繼續留在公司？（最多 3 項）',
              ['同事與團隊氛圍', '薪酬福利', '學習成長', '工作彈性', '公司願景', '主管風格', { label: '其他', other: true }],
              {
                validation: { maxSelections: 3 },
                hint: { weights: [0.6, 0.45, 0.3, 0.4, 0.15, 0.25, 0.04], texts: ['通勤方便', '工作穩定'] },
              },
            ),
          ],
        },
        {
          title: '補充說明',
          questions: [
            long('why', '請問是什麼原因讓您給出這個分數？', {
              validation: { maxLength: 3000 },
              showIf: { when: [{ q: 'enps', op: ConditionOperator.LessThan, value: 7 }] },
            }),
            long('suggest', '您對公司最想提出的一項改善建議', { validation: { maxLength: 3000 } }),
          ],
        },
      ],
      plan: { completed: 42, fast: 1, noOptional: 1, longText: 1, moodOffset: -0.2 },
    },
    {
      key: 'cs-sat-2025',
      title: '客服部內部服務滿意度調查（匿名）',
      description: '了解各部門對客服部提供之內部支援（客訴轉介、客戶資料查詢、售後協調）的滿意程度。',
      ownerId: DES_SALES,
      status: S.Published,
      ...published(-10),
      ...window(-10, 20),
      anonymous: true,
      oneResponsePerUser: true,
      audience: ALL,
      thankYouMessage: '感謝您的回饋，客服部將據此檢討服務流程。',
      pages: [
        {
          title: '使用情形',
          questions: [
            dropdown('freq', '近三個月接觸客服部的頻率', ['每週數次', '每週一次', '每月數次', '偶爾'], {
              required: true,
              hint: { weights: [0.15, 0.25, 0.35, 0.25] },
            }),
            multi(
              'channel',
              '主要使用的聯繫管道',
              ['電話分機', 'Email', '即時通訊', '內部工單系統', '現場洽詢'],
              { required: true, validation: { minSelections: 1 }, hint: { weights: [0.2, 0.45, 0.5, 0.35, 0.1] } },
            ),
            rating('overall', '整體滿意度', { required: true, hint: { mean: 3.5 } }),
          ],
        },
        {
          title: '服務品質',
          questions: [
            matrix('quality', '請針對下列面向評價客服部', ['回應速度', '專業程度', '溝通態度', '問題解決率'], SAT5, {
              required: true,
              hint: { mean: 2.9, rowBias: [-0.4, 0.2, 0.5, -0.2] },
            }),
            nps('recommend', '您有多願意向其他部門推薦客服部的支援流程？', { hint: { mean: 6.5 } }),
            long('comment', '其他建議', { validation: { maxLength: 500 } }),
          ],
        },
      ],
      plan: { completed: 34, fast: 1, noOptional: 1, moodOffset: -0.3 },
    },
    {
      key: 'it-req-2025',
      title: '2025 下半年 IT 需求調查',
      description: '彙整各部門下半年的資訊系統與設備需求，作為預算編列與排程依據。',
      ownerId: DES_IT,
      status: S.Published,
      ...published(-12),
      ...window(-12, 8),
      anonymous: false,
      oneResponsePerUser: true,
      audience: ALL,
      thankYouMessage: '需求已送出，資訊部將於一週內與您聯絡。',
      pages: itPages(t),
      plan: { completed: 38, inProgress: 2, noOptional: 1 },
    },
  );

  // ───────────────────── 已額滿（Published，回收數 = 上限） ─────────────────────
  const eventDefs: { key: string; title: string; desc: string; name: string; sessions: string[]; meal: boolean; max: number; startOff: number; endOff: number; owner: string; join: number; thanks: string }[] = [
    {
      key: 'year-end-party',
      title: '2025 年尾牙活動報名',
      desc: '一年一度的尾牙聚餐，名額有限，額滿為止。請填寫出席意願與餐點需求。',
      name: '2025 年尾牙', sessions: ['第一場 11:30 午宴', '第二場 18:00 晚宴'], meal: true, max: 40,
      startOff: -18, endOff: 6, owner: ADMIN1, join: 0.9, thanks: '報名完成，活動前一週將寄送座位通知。',
    },
    {
      key: 'security-seminar',
      title: '資安實務講座報名',
      desc: '邀請外部講師分享社交工程與勒索軟體防範實務，現場座位 25 席。',
      name: '資安實務講座', sessions: ['上午場 10:00', '下午場 14:00'], meal: false, max: 25,
      startOff: -9, endOff: 14, owner: DES_IT, join: 0.95, thanks: '報名成功，請準時出席並攜帶識別證。',
    },
    {
      key: 'club-trial',
      title: '社團體驗課程報名',
      desc: '瑜珈與攝影兩門體驗課程，各場次名額有限，額滿即截止報名。',
      name: '社團體驗課程', sessions: ['瑜珈體驗 週三 18:30', '攝影體驗 週四 18:30'], meal: false, max: 30,
      startOff: -15, endOff: 12, owner: DES_HR, join: 0.92, thanks: '報名完成，開課前三天會再寄送提醒。',
    },
  ];
  for (const e of eventDefs) {
    defs.push({
      key: e.key,
      title: e.title,
      description: e.desc,
      ownerId: e.owner,
      status: S.Published,
      ...published(e.startOff),
      ...window(e.startOff, e.endOff),
      anonymous: false,
      oneResponsePerUser: true,
      maxResponses: e.max,
      audience: ALL,
      thankYouMessage: e.thanks,
      pages: eventPages({ name: e.name, sessions: e.sessions, withMeal: e.meal, joinRate: e.join }),
      plan: { completed: e.max },
    });
  }

  // ───────────────────── 已逾期（Published，endAt 已過） ─────────────────────
  const officePages: PageDef[] = [
    {
      title: '環境滿意度',
      questions: [
        matrix(
          'env',
          '請評價下列辦公環境項目',
          ['座位空間', '照明與溫度', '噪音控制', '會議室可用性', '茶水間與休憩區', '清潔維護'],
          SAT5,
          { required: true, hint: { mean: 2.9, rowBias: [-0.2, 0.2, -0.7, -0.6, 0.1, 0.5] } },
        ),
        rating('overall', '整體而言，您對辦公環境的滿意度', { required: true, hint: { mean: 3.3 } }),
      ],
    },
    {
      title: '改善建議',
      questions: [
        ranking(
          'improve',
          '請依優先順序排列最希望改善的項目（第 1 名最優先）',
          ['增設專注工作區', '更新辦公設備', '增加會議室', '改善空調與通風', '增設休憩空間'],
          { required: true, hint: { weights: [4, 2, 3.5, 2.5, 1.5] } },
        ),
        single('visit', '平均每週進辦公室的天數', ['0–1 天', '2–3 天', '4–5 天'], {
          required: true,
          hint: { weights: [0.15, 0.55, 0.3] },
        }),
        num('commute', '單程通勤時間（分鐘）', {
          validation: { min: 0, max: 180, integerOnly: true },
          hint: { mean: 38, sd: 20 },
        }),
        long('comment', '其他意見', { validation: { maxLength: 3000 } }),
      ],
    },
  ];
  defs.push(
    {
      key: 'office-env',
      title: '辦公室環境滿意度調查（匿名）',
      description: '為規劃明年度辦公空間改造，想了解大家對目前辦公環境的感受。',
      ownerId: DES_SALES,
      status: S.Published,
      ...published(-40),
      ...window(-40, -12),
      anonymous: true,
      oneResponsePerUser: false,
      audience: ALL,
      thankYouMessage: '謝謝您的意見，改造方案確定後會公告。',
      pages: officePages,
      plan: { completed: 44, fast: 1, longText: 1, moodOffset: -0.4 },
    },
    {
      key: 'health-check',
      title: '年度健康檢查意願調查',
      description: '調查同仁參加年度健康檢查的意願、偏好日期與套餐，以利與醫院預約。',
      ownerId: ADMIN1,
      status: S.Published,
      ...published(-30),
      ...window(-30, -10),
      anonymous: false,
      oneResponsePerUser: true,
      audience: depts(DEPT.it, DEPT.sales, DEPT.admin),
      thankYouMessage: '已收到您的意願，後續將由行政部統一預約並通知。',
      pages: [
        {
          title: '參加意願',
          questions: [
            single('want', '您是否有意願參加今年度的健康檢查？', ['有', { label: '無', jump: 'END' }], {
              required: true,
              hint: { weights: [0.82, 0.18] },
            }),
          ],
        },
        {
          title: '預約偏好',
          questions: [
            date('day', '偏好的檢查日期', {
              required: true,
              validation: { minDate: t.day(10), maxDate: t.day(120) },
              hint: { dateRange: [14, 90] },
            }),
            dropdown('plan', '檢查方案', ['基本方案（公司補助）', '進階方案（自付差額）', '高階方案（自付差額）'], {
              required: true,
              hint: { weights: [0.62, 0.3, 0.08] },
            }),
            multi('extra', '加選項目', ['心臟超音波', '腸胃鏡', '低劑量肺部電腦斷層', '骨質密度'], {
              hint: { weights: [0.2, 0.15, 0.08, 0.12] },
            }),
          ],
        },
      ],
      plan: { completed: 36 },
    },
    {
      key: 'club-interest',
      title: '員工社團參與意願調查',
      description: '福委會預計補助成立員工社團，請告訴我們您感興趣的類型與時段。',
      ownerId: DES_HR,
      status: S.Published,
      ...published(-35),
      ...window(-35, -8),
      anonymous: false,
      oneResponsePerUser: false,
      audience: ALL,
      thankYouMessage: '感謝填答，福委會將依結果規劃社團。',
      pages: [
        {
          title: '社團偏好',
          questions: [
            multi(
              'clubs',
              '您想參加哪些社團？（最多 3 項）',
              ['羽球', '籃球', '瑜珈', '攝影', '桌遊', '登山健行', '讀書會', { label: '其他', other: true }],
              {
                required: true,
                validation: { minSelections: 1, maxSelections: 3 },
                hint: { weights: [0.4, 0.2, 0.35, 0.2, 0.25, 0.3, 0.12, 0.05], texts: ['烘焙', '樂團', '路跑'] },
              },
            ),
            single('freq', '希望的活動頻率', ['每週一次', '每兩週一次', '每月一次'], { required: true, hint: { weights: [0.3, 0.4, 0.3] } }),
            single('time', '方便的時段', ['午休時間', '下班後', '假日'], { required: true, hint: { weights: [0.2, 0.55, 0.25] } }),
            num('fee', '可接受的每月自付費用（元）', {
              validation: { min: 0, max: 2000, integerOnly: true },
              hint: { mean: 300, sd: 200 },
            }),
            rating('interest', '您對參加社團的興趣程度', {
              scale: { min: 1, max: 5, minLabel: '沒興趣', maxLabel: '非常有興趣' },
              required: true,
              hint: { mean: 3.6 },
            }),
            short('idea', '其他想法', { validation: { maxLength: 100 }, hint: { texts: ['希望能有午休瑜珈', '想成立讀書會', '建議補助場地費', '可以考慮路跑社'] } }),
          ],
        },
      ],
      plan: { completed: 30 },
    },
  );

  // ───────────────────── 已關閉（Closed） ─────────────────────
  defs.push(
    {
      key: 'training-2025q3',
      title: '新進員工教育訓練回饋（2025 Q3）',
      description: '2025 年第三季新進員工入職培訓的課後回饋。',
      ownerId: DES_HR,
      status: S.Closed,
      createdAt: t.at(-66, 10, 0),
      updatedAt: t.at(-29, 9, 30),
      publishedAt: t.at(-61, 15, 0),
      closedAt: t.at(-29, 9, 30),
      ...window(-60, -30),
      anonymous: false,
      oneResponsePerUser: true,
      audience: depts(DEPT.hr, DEPT.it, DEPT.sales),
      thankYouMessage: '感謝您的回饋！',
      pages: trainingPages(t),
      plan: { completed: 30, moodOffset: 0.2 },
    },
    {
      key: 'leadership-360',
      title: '主管領導力回饋（匿名）',
      description: '針對直屬主管的領導行為進行匿名回饋，結果只提供給主管本人與其上級。',
      ownerId: DES_SALES,
      status: S.Closed,
      createdAt: t.at(-56, 10, 0),
      updatedAt: t.at(-20, 14, 0),
      publishedAt: t.at(-51, 15, 0),
      closedAt: t.at(-20, 14, 0),
      ...window(-50, -25),
      anonymous: true,
      oneResponsePerUser: true,
      audience: depts(DEPT.sales, DEPT.cs, DEPT.admin),
      thankYouMessage: '感謝您誠實的回饋。',
      pages: [
        {
          title: '領導行為',
          questions: [
            matrix(
              'lead',
              '請表達您對下列敘述的同意程度',
              ['清楚傳達目標與期望', '給予及時且具體的回饋', '尊重並重視團隊意見', '支持成員的成長發展', '公平地分配工作與資源'],
              AGREE5,
              { required: true, hint: { mean: 2.9, rowBias: [0.1, -0.4, 0.3, -0.2, -0.1] } },
            ),
            nps('stay', '您有多願意繼續在目前主管帶領下工作？', { required: true, hint: { mean: 6.6 } }),
          ],
        },
        {
          title: '整體評價',
          questions: [
            rating('overall', '整體而言，您對直屬主管的滿意度', { required: true, hint: { mean: 3.4 } }),
            long('strength', '主管最大的優點', { validation: { maxLength: 1000 } }),
            long('improve', '最需要改進之處', { validation: { maxLength: 1000 } }),
          ],
        },
      ],
      plan: { completed: 25, moodOffset: -0.1 },
    },
    {
      key: 'dx-retro',
      title: '數位轉型專案結案回顧',
      description: '專案已於上線後三個月結案，邀請相關同仁回顧過程中的得失。',
      ownerId: DES_IT,
      status: S.Closed,
      createdAt: t.at(-50, 10, 0),
      updatedAt: t.at(-14, 17, 0),
      publishedAt: t.at(-44, 15, 0),
      closedAt: t.at(-14, 17, 0),
      ...window(-43),
      anonymous: false,
      oneResponsePerUser: false,
      audience: ALL,
      thankYouMessage: '感謝參與，回顧結果將納入下次專案的作業規範。',
      pages: [
        {
          title: '專案評價',
          questions: [
            single('role', '您在專案中的角色', ['專案成員', '需求提出者', '使用者代表', '其他'], {
              required: true,
              hint: { weights: [0.3, 0.2, 0.4, 0.1] },
            }),
            rating('goal', '專案目標達成度', { required: true, scale: { min: 1, max: 5, minLabel: '遠低於預期', maxLabel: '超越預期' }, hint: { mean: 3.5 } }),
            matrix('process', '請評價下列專案管理面向', ['時程控管', '跨部門溝通', '需求變更管理', '風險管理', '團隊士氣'], SAT5, {
              required: true,
              hint: { mean: 2.8, rowBias: [-0.5, -0.3, -0.6, 0.1, 0.4] },
            }),
            long('member-note', '作為專案成員，您認為最耗費心力的部分是什麼？', {
              validation: { maxLength: 800 },
              showIf: { when: [{ q: 'role', op: ConditionOperator.Equals, opt: 0 }] },
            }),
          ],
        },
        {
          title: '經驗傳承',
          questions: [
            multi('well', '專案中做得好的地方', ['需求訪談完整', '里程碑管控', '測試涵蓋率', '上線支援', '文件完整'], {
              hint: { weights: [0.3, 0.4, 0.25, 0.5, 0.2] },
            }),
            ranking('lesson', '下次最需優先改善的項目（第 1 名最優先）', ['需求訪談', '時程估算', '測試驗收', '教育訓練', '上線支援'], {
              required: true,
              hint: { weights: [3, 4, 2.5, 3, 1.5] },
            }),
            long('comment', '其他回顧意見', { validation: { maxLength: 1000 } }),
          ],
        },
      ],
      plan: { completed: 28 },
    },
  );

  // ───────────────────── 已封存（Archived） ─────────────────────
  defs.push(
    {
      key: 'esat-2023',
      title: '2023 年度員工滿意度調查',
      description: '2023 年度員工滿意度調查（已封存）。',
      ownerId: DES_HR,
      status: S.Archived,
      createdAt: t.at(-760, 10, 0),
      updatedAt: t.at(-600, 10, 0),
      publishedAt: t.at(-731, 15, 0),
      closedAt: t.at(-690, 9, 0),
      archivedAt: t.at(-600, 10, 0),
      ...window(-730, -700),
      anonymous: false,
      oneResponsePerUser: true,
      audience: ALL,
      thankYouMessage: '感謝您完成本次調查！',
      pages: esatPages(),
      plan: { completed: 50, moodOffset: -0.2 },
    },
    {
      key: 'train-need-2024',
      title: '2024 年度教育訓練需求調查（匿名）',
      description: '蒐集 2024 年度各部門的教育訓練需求（已封存）。',
      ownerId: DES_HR,
      status: S.Archived,
      createdAt: t.at(-430, 10, 0),
      updatedAt: t.at(-300, 10, 0),
      publishedAt: t.at(-421, 15, 0),
      closedAt: t.at(-390, 9, 0),
      archivedAt: t.at(-300, 10, 0),
      ...window(-420, -395),
      anonymous: true,
      oneResponsePerUser: true,
      audience: ALL,
      thankYouMessage: '謝謝您的意見。',
      pages: [
        {
          title: '訓練需求',
          questions: [
            rating('last', '您對去年度教育訓練的整體滿意度', { required: true, hint: { mean: 3.5 } }),
            multi(
              'topics',
              '希望優先開辦的課程主題（最多 3 項）',
              ['簡報與溝通', '專案管理', '資料分析', '程式與自動化', '領導力', '財務與法規', '外語'],
              { required: true, validation: { minSelections: 1, maxSelections: 3 }, hint: { weights: [0.35, 0.4, 0.5, 0.3, 0.25, 0.15, 0.3] } },
            ),
            single('format', '偏好的上課形式', ['實體課程', '線上直播', '線上錄播', '實體與線上混合'], {
              required: true,
              hint: { weights: [0.3, 0.2, 0.2, 0.3] },
            }),
            num('hours', '期望的年度學習時數', {
              required: true,
              validation: { min: 0, max: 120, integerOnly: true },
              hint: { mean: 28, sd: 14 },
            }),
            date('month', '偏好的第一梯次開課日', {
              validation: { minDate: t.day(-419), maxDate: t.day(-300) },
              hint: { dateRange: [-410, -330] },
            }),
          ],
        },
      ],
      plan: { completed: 40 },
    },
    {
      key: 'trip-2022',
      title: '2022 年員工旅遊滿意度調查',
      description: '2022 年員工旅遊活動後的滿意度調查（已封存）。',
      ownerId: ADMIN1,
      status: S.Archived,
      createdAt: t.at(-910, 10, 0),
      updatedAt: t.at(-800, 10, 0),
      publishedAt: t.at(-901, 15, 0),
      closedAt: t.at(-870, 9, 0),
      archivedAt: t.at(-800, 10, 0),
      ...window(-900, -875),
      anonymous: false,
      oneResponsePerUser: true,
      audience: ALL,
      thankYouMessage: '感謝您的回饋，明年見！',
      pages: [
        {
          title: '旅遊體驗',
          questions: [
            rating('overall', '整體滿意度', { required: true, hint: { mean: 4.1 } }),
            matrix('items', '請評價下列項目', ['交通安排', '住宿品質', '餐飲', '行程內容'], SAT5, {
              required: true,
              hint: { mean: 3.4, rowBias: [0.1, 0.2, 0.4, -0.2] },
            }),
            nps('recommend', '您會推薦同事參加下次員工旅遊嗎？', { required: true, hint: { mean: 8 } }),
            single('again', '明年是否願意再參加？', ['非常願意', '願意', '看行程而定', '不太願意'], {
              required: true,
              hint: { ordinal: true, center: 0.6, spread: 0.7 },
            }),
            long('comment', '其他意見', { validation: { maxLength: 500 } }),
          ],
        },
      ],
      plan: { completed: 45, moodOffset: 0.3 },
    },
  );

  // ───────────────────── 尚未開始（Published，startAt 在未來） ─────────────────────
  defs.push(
    {
      key: 'trip-2026',
      title: '2026 年員工旅遊意願調查',
      description: '福委會預計舉辦明年度員工旅遊，先調查大家的目的地與時間偏好。',
      ownerId: ADMIN1,
      status: S.Published,
      ...published(3),
      ...window(3, 17),
      anonymous: false,
      oneResponsePerUser: true,
      audience: ALL,
      thankYouMessage: '感謝填答，福委會會彙整後公布結果。',
      pages: [
        {
          title: '旅遊偏好',
          questions: [
            ranking('dest', '請依偏好排序目的地（第 1 名最想去）', ['花蓮', '台東', '日月潭', '澎湖', '沖繩'], { required: true }),
            multi('month', '方便出遊的月份', ['3 月', '4 月', '5 月', '6 月', '9 月', '10 月'], { required: true, validation: { minSelections: 1 } }),
            num('days', '希望的旅遊天數', { required: true, validation: { min: 1, max: 5, integerOnly: true } }),
            single('family', '是否希望開放攜眷？', ['是', '否'], { required: true }),
            num('familyCount', '預計攜眷人數', {
              required: true,
              validation: { min: 1, max: 4, integerOnly: true },
              showIf: { when: [{ q: 'family', op: ConditionOperator.Equals, opt: 0 }] },
            }),
            long('comment', '其他想法', { validation: { maxLength: 500 } }),
          ],
        },
      ],
      plan: { completed: 0 },
    },
    {
      key: 'security-quiz',
      title: '資安意識測驗（資訊部）',
      description: '資訊部同仁的資安意識測驗，共 4 題，結果僅供教育訓練規劃使用。',
      ownerId: DES_IT,
      status: S.Published,
      ...published(7),
      ...window(7, 21),
      anonymous: false,
      oneResponsePerUser: true,
      audience: usersOf(respondentsOf([DEPT.it]).slice(0, 14).map((u) => u.id)),
      thankYouMessage: '測驗完成，感謝您的參與。',
      pages: [
        {
          title: '情境測驗',
          questions: [
            statement('intro', '請依您平時的處理方式作答，沒有標準答案。'),
            single('mail', '收到來源不明、要求立即點擊連結的郵件時，您會？', ['直接刪除並通報資安窗口', '先點擊確認內容', '轉寄給同事詢問'], { required: true }),
            single('usb', '在停車場撿到一支隨身碟，您會？', ['交給資安窗口處理', '插入電腦查看是否有失主資訊', '帶回家使用'], { required: true }),
            rating('confidence', '您對自己辨識釣魚郵件的信心', { required: true, scale: { min: 1, max: 5, minLabel: '沒信心', maxLabel: '很有信心' } }),
            short('note', '想補充的資安議題', { validation: { maxLength: 100 } }),
          ],
        },
      ],
      plan: { completed: 0 },
    },
    {
      key: 'lunch-pref',
      title: '年終聚餐餐點偏好調查（匿名）',
      description: '為年終聚餐訂餐，匿名調查餐點與忌口偏好。',
      ownerId: DES_HR,
      status: S.Published,
      ...published(2),
      ...window(2, 9),
      anonymous: true,
      oneResponsePerUser: true,
      audience: ALL,
      thankYouMessage: '收到！謝謝您。',
      pages: [
        {
          title: '餐點偏好',
          questions: [
            dropdown('type', '偏好的餐點形式', ['中式合菜', '日式套餐', '自助餐', '西式簡餐'], { required: true }),
            multi('avoid', '忌口', ['不吃牛', '不吃豬', '海鮮過敏', '不吃辣', { label: '其他', other: true }]),
            single('veg', '是否需要素食餐點？', ['是', '否'], { required: true }),
          ],
        },
      ],
      plan: { completed: 0 },
    },
  );

  // ───────────────────── 草稿（Draft） ─────────────────────
  defs.push(
    {
      key: 'remote-policy',
      title: '遠距工作政策意見調查',
      description: '蒐集同仁對遠距與混合辦公制度的看法，作為政策修訂參考。',
      ownerId: DES_SALES,
      status: S.Draft,
      ...draftStamp(-9, -3),
      anonymous: true,
      oneResponsePerUser: true,
      audience: ALL,
      thankYouMessage: '感謝您的意見。',
      pages: [
        {
          title: '現況與期待',
          questions: [
            single('days', '您目前每週遠距工作的天數', ['0 天', '1 天', '2 天', '3 天以上'], { required: true }),
            single('ideal', '您理想的每週遠距天數', ['0 天', '1 天', '2 天', '3 天以上'], { required: true }),
            matrix('effect', '遠距工作對下列面向的影響', ['工作效率', '團隊協作', '工作與生活平衡'], ['明顯變差', '略為變差', '無差別', '略為變好', '明顯變好'], { required: true }),
            long('comment', '其他意見', { validation: { maxLength: 1000 } }),
          ],
        },
      ],
      plan: { completed: 0 },
    },
    {
      key: 'attendance-trial',
      title: '新版差勤系統試用回饋',
      description: '新版差勤系統試用期間的使用回饋（題目尚在編輯中）。',
      ownerId: DES_IT,
      status: S.Draft,
      ...draftStamp(-6, -1),
      anonymous: false,
      oneResponsePerUser: true,
      audience: depts(DEPT.hr, DEPT.admin),
      thankYouMessage: '感謝您的試用與回饋。',
      pages: [
        {
          title: '試用體驗',
          questions: [
            rating('ease', '整體操作是否容易上手', { required: true, scale: { min: 1, max: 5, minLabel: '很困難', maxLabel: '很容易' } }),
            // 尚未編輯完成：只有一個選項，發佈前檢查會擋下
            single('device', '主要使用的裝置', ['桌機瀏覽器'], { required: true }),
            long('bug', '遇到的問題', { validation: { maxLength: 800 } }),
          ],
        },
      ],
      plan: { completed: 0 },
    },
    {
      key: 'meeting-room',
      title: '會議室預約系統需求調查',
      description: '評估導入會議室預約系統前，先了解目前的使用痛點與需求。',
      ownerId: DES_HR,
      status: S.Draft,
      ...draftStamp(-4, -2),
      anonymous: false,
      oneResponsePerUser: true,
      audience: ALL,
      thankYouMessage: '感謝您的回饋。',
      pages: [
        {
          title: '使用情形',
          questions: [
            single('trouble', '過去一個月是否曾遇到會議室撞期或找不到空間？', ['經常', '偶爾', '從未'], { required: true }),
            multi('need', '希望預約系統具備的功能', ['行事曆整合', '自動釋出未使用會議室', '視訊設備預約', '行動版介面', '訪客登記'], { validation: { minSelections: 1 } }),
            num('rooms', '您的部門平均每週需要預約的次數', { validation: { min: 0, max: 100, integerOnly: true } }),
            short('contact', '聯絡信箱（選填）', { validation: { format: 'email', maxLength: 100 } }),
          ],
        },
      ],
      plan: { completed: 0 },
    },
  );

  return defs;
}
