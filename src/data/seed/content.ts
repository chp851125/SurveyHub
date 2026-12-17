/** 共用的問卷內容區塊（範本與實際問卷共用）與文字素材。 */
import { ConditionOperator } from '../../domain/types';
import { addDays } from '../../utils/date';
import type { PageDef } from './dsl';
import {
  AGREE5, SAT5,
  date, dropdown, long, matrix, multi, nps, num, ranking, rating, short, single, statement,
} from './dsl';

// ───────────── 時間工具（相對基準日） ─────────────

export interface TimeHelpers {
  /** 基準日（yyyy-MM-ddT00:00:00） */
  base: string;
  /** 基準日 + 天數，指定時間 */
  at(dayOffset: number, hour?: number, minute?: number, second?: number): string;
  /** 基準日 + 天數的 yyyy-MM-dd */
  day(dayOffset: number): string;
}

const p2 = (n: number): string => String(n).padStart(2, '0');

export function makeTime(base: string): TimeHelpers {
  const day = (offset: number): string => addDays(base, offset).slice(0, 10);
  return {
    base,
    day,
    at: (offset, hour = 9, minute = 0, second = 0) =>
      `${day(offset)}T${p2(hour)}:${p2(minute)}:${p2(second)}`,
  };
}

// ───────────── 長文字素材 ─────────────

export const COMMENT_POOLS = {
  pos: [
    '公司整體氛圍很好，同事之間願意互相協助，讓我能安心專注在工作上。',
    '主管願意傾聽意見，也會主動給予回饋，對我的成長幫助很大。',
    '彈性工時與混合辦公的制度很棒，希望能持續維持。',
    '教育訓練的資源相當豐富，有機會學習新的技能。',
    '團隊合作很順暢，跨部門溝通也比以往更有效率。',
    '近期導入的新系統讓日常作業快了許多，非常感謝資訊部的協助。',
    '福利制度完整，尤其是健康檢查與團體保險讓人很安心。',
    '公司重視員工意見，上次提出的建議很快就有了回應。',
  ],
  neu: [
    '整體來說還算滿意，若能再加強跨部門溝通會更好。',
    '工作內容大致符合預期，但有時資源分配不太明確。',
    '制度本身沒有太大問題，只是執行上各部門標準不太一致。',
    '希望能多一些與其他部門交流的機會，了解彼此的工作內容。',
    '會議偏多，若能先提供會議資料並控制時間，效率會更高。',
    '教育訓練的主題可以更貼近實務需求，例如資料分析與專案管理。',
    '目前的做法可以接受，不過仍有一些流程可以簡化。',
    '建議定期公布各專案的進度，讓大家更清楚公司的方向。',
  ],
  neg: [
    '工作量偏高，加班情形頻繁，希望能適度調整人力配置。',
    '跨部門流程繁瑣，常常需要多次來回確認才能完成一件事。',
    '設備老舊影響效率，希望能儘快汰換筆電與周邊設備。',
    '升遷與調薪的標準不夠透明，容易讓人感到不公平。',
    '辦公室噪音很大，難以專心處理需要思考的工作。',
    '需求變更太頻繁，常常做到一半又要重來，士氣受到影響。',
    '會議室預約困難，臨時要討論事情時經常找不到空間。',
    '希望主管能更明確地說明目標與期望，避免各自解讀。',
  ],
};

export const SHORT_TEXTS = ['無', '目前沒有特別意見', '維持現狀即可', '希望能有更多說明', '待確認'];

// ───────────── 員工滿意度（範本 / 2025 / 2023 共用） ─────────────

export function esatPages(): PageDef[] {
  return [
    {
      title: '工作與環境',
      questions: [
        rating('overall', '整體而言，您對目前工作的滿意程度為何？', {
          required: true,
          hint: { mean: 3.7 },
        }),
        matrix(
          'agree',
          '請針對下列各項目，表達您的同意程度',
          ['工作內容符合我的專長', '我有足夠的資源完成工作', '辦公環境與設備良好', '工作與生活能取得平衡'],
          AGREE5,
          { required: true, hint: { mean: 3, rowBias: [0.2, -0.1, -0.2, -0.4] } },
        ),
        single(
          'tenure',
          '您在公司任職的年資',
          [
            { label: '未滿 1 年', jump: 3 },
            '1–3 年',
            '3–5 年',
            '5 年以上',
          ],
          { required: true, description: '年資未滿 1 年者將略過第 2 頁。', hint: { weights: [0.14, 0.3, 0.26, 0.3] } },
        ),
        long('why-low', '請說明讓您感到不滿意的主要原因', {
          required: true,
          validation: { minLength: 10, maxLength: 1000 },
          showIf: { when: [{ q: 'overall', op: ConditionOperator.LessThan, value: 3 }] },
        }),
      ],
    },
    {
      title: '主管與公司',
      questions: [
        statement('intro', '接下來的題目與直屬主管及公司整體有關，您的回答將被嚴格保密。'),
        nps('enps', '您有多大可能向親友推薦本公司作為工作場所？', { required: true, hint: { mean: 7.1 } }),
        ranking(
          'benefit',
          '請依重要性排序下列福利項目（第 1 名最重要）',
          ['彈性工時', '薪資與獎金', '教育訓練補助', '健康檢查與保險', '員工旅遊與活動'],
          { hint: { weights: [3, 5, 2.5, 2, 1] } },
        ),
        multi(
          'focus',
          '您希望公司優先加強哪些面向？（最多 3 項）',
          ['薪酬福利', '升遷發展', '教育訓練', '辦公設備', '跨部門溝通', { label: '其他', other: true }],
          {
            validation: { maxSelections: 3 },
            hint: { weights: [0.55, 0.4, 0.3, 0.25, 0.35, 0.05], texts: ['餐飲補助', '停車位', '托育支援', '健身房'] },
          },
        ),
      ],
    },
    {
      title: '意見回饋',
      questions: [
        dropdown(
          'retain',
          '未來一年的留任意願',
          ['非常確定會留任', '大致會留任', '尚未決定', '可能會離開'],
          { required: true, hint: { ordinal: true, center: 0.7, spread: 0.7 } },
        ),
        long('comment', '其他建議', {
          description: '歡迎提出任何想讓公司知道的想法。',
          validation: { maxLength: 3000 },
        }),
      ],
    },
  ];
}

// ───────────── 教育訓練回饋（範本 / 新進員工 Q3 共用） ─────────────

export function trainingPages(t: TimeHelpers): PageDef[] {
  return [
    {
      title: '課程評價',
      questions: [
        dropdown('course', '您參加的課程類型', ['新人入職培訓', '專業技能課程', '領導與管理', '資訊安全意識', '法規遵循'], {
          required: true,
          hint: { weights: [4, 3, 1.5, 2, 1.5] },
        }),
        single('attend', '您是否完整參加課程？', ['完整參加', { label: '部分參加', jump: 3 }], {
          required: true,
          description: '部分參加者將直接前往最後的意見頁。',
          hint: { weights: [0.86, 0.14] },
        }),
        matrix(
          'eval',
          '請評價下列項目',
          ['課程內容實用性', '講師表達與專業度', '教材品質', '時間與場地安排'],
          SAT5,
          { required: true, hint: { mean: 3.3, rowBias: [0, 0.3, -0.1, -0.3] } },
        ),
        nps('recommend', '您會推薦此課程給同事嗎？', { required: true, hint: { mean: 7.6 } }),
        single('diff', '課程難易度', ['太簡單', '適中', '太困難'], {
          required: true,
          hint: { weights: [0.12, 0.72, 0.16] },
        }),
      ],
    },
    {
      title: '學習成效',
      questions: [
        single('follow', '您是否有後續進修需求？', ['有', '無'], { required: true, hint: { weights: [0.6, 0.4] } }),
        multi(
          'topics',
          '希望進修的主題（最多 3 項）',
          ['簡報與溝通', '專案管理', '資料分析', '程式與自動化', '領導力', '其他'].map((label) =>
            label === '其他' ? { label, other: true } : label,
          ),
          {
            required: true,
            validation: { minSelections: 1, maxSelections: 3 },
            showIf: { when: [{ q: 'follow', op: ConditionOperator.Equals, opt: 0 }] },
            hint: { weights: [0.4, 0.35, 0.45, 0.3, 0.25, 0.05], texts: ['業務談判', '財務報表閱讀', '英文會話'] },
          },
        ),
        date('when', '期望的下一次上課日期', {
          validation: { minDate: t.day(7), maxDate: t.day(180) },
          showIf: { when: [{ q: 'follow', op: ConditionOperator.Equals, opt: 0 }] },
          hint: { dateRange: [14, 120] },
        }),
        num('hours', '每月可投入的學習時數', {
          required: true,
          validation: { min: 0, max: 40, integerOnly: true },
          hint: { mean: 6, sd: 3 },
        }),
      ],
    },
    {
      title: '開放意見',
      questions: [
        long('comment', '對課程的其他建議', { validation: { maxLength: 500 } }),
      ],
    },
  ];
}

// ───────────── 活動報名（範本 / 尾牙 / 講座 / 社團共用） ─────────────

export interface EventOptions {
  /** 活動名稱，用於題目文字 */
  name: string;
  sessions: string[];
  withMeal: boolean;
  /** 「參加」的權重 */
  joinRate: number;
}

export function eventPages(opts: EventOptions): PageDef[] {
  const detail: PageDef['questions'] = [
    dropdown('session', '請選擇場次', opts.sessions, { required: true }),
    num('people', '參加人數（含本人，最多 4 人）', {
      required: true,
      validation: { min: 1, max: 4, integerOnly: true },
      hint: { mean: 1.6, sd: 0.8 },
    }),
  ];
  if (opts.withMeal) {
    detail.push(
      single('meal', '餐點偏好', ['葷食', '素食', '蛋奶素'], { required: true, hint: { weights: [0.78, 0.17, 0.05] } }),
      multi(
        'allergy',
        '過敏或其他飲食需求',
        ['海鮮過敏', '堅果過敏', '乳製品不耐', '不吃牛肉', { label: '其他', other: true }],
        { hint: { weights: [0.12, 0.07, 0.09, 0.08, 0.04], texts: ['不吃辣', '麩質過敏', '芹菜過敏'] } },
      ),
    );
  }
  detail.push(
    single('transport', '交通方式', ['自行前往', '公司接駁車', '大眾運輸', '共乘'], {
      required: true,
      hint: { weights: [0.35, 0.3, 0.25, 0.1] },
    }),
    short('phone', '聯絡電話', { required: true, validation: { format: 'phone', maxLength: 20 } }),
    long('note', '備註', { validation: { maxLength: 500 }, hint: { skip: 0.7 } }),
  );
  return [
    {
      title: '報名意願',
      questions: [
        single('join', `您是否參加「${opts.name}」？`, ['參加', { label: '不參加', jump: 'END' }], {
          required: true,
          hint: { weights: [opts.joinRate, 1 - opts.joinRate] },
        }),
      ],
    },
    { title: '報名資料', questions: detail },
  ];
}

// ───────────── IT 需求調查（範本 / 2025 / Draft 共用） ─────────────

export function itPages(t: TimeHelpers): PageDef[] {
  return [
    {
      title: '現有系統使用狀況',
      questions: [
        matrix(
          'current',
          '請評價下列系統與設備的使用體驗',
          ['電子郵件與行事曆', '公司內部入口網站', 'VPN 與遠端連線', '簽核與差勤系統', '筆電與周邊設備'],
          SAT5,
          { required: true, hint: { mean: 2.8, rowBias: [0.5, -0.3, -0.2, 0, 0.1] } },
        ),
        single('ticket', '過去三個月是否曾向 IT 服務台提出問題？', ['是', '否'], { hint: { weights: [0.55, 0.45] } }),
        single('need', '您的部門是否有新的資訊系統或設備需求？', ['有', { label: '無', jump: 'END' }], {
          required: true,
          hint: { weights: [0.55, 0.45] },
        }),
      ],
    },
    {
      title: '需求內容',
      questions: [
        multi(
          'kind',
          '需求類型（最多 3 項）',
          ['新系統開發', '既有系統功能調整', '硬體設備採購', '軟體授權', '資安與權限', { label: '其他', other: true }],
          {
            required: true,
            validation: { minSelections: 1, maxSelections: 3 },
            hint: { weights: [0.25, 0.4, 0.35, 0.2, 0.15, 0.06], texts: ['會議室視訊設備', '行動裝置管理'] },
          },
        ),
        single('priority', '需求優先級', ['高：影響日常營運', '中：可提升效率', '低：有更好'], {
          required: true,
          hint: { weights: [0.22, 0.5, 0.28] },
        }),
        num('users', '預估使用人數', {
          required: true,
          validation: { min: 1, max: 500, integerOnly: true },
          hint: { mean: 25, sd: 22 },
        }),
        date('due', '期望完成日', {
          required: true,
          validation: { minDate: t.day(7), maxDate: t.day(365) },
          hint: { dateRange: [21, 240] },
        }),
        long('pain', '請說明目前的做法與痛點', {
          required: true,
          validation: { minLength: 10, maxLength: 1000 },
          showIf: { when: [{ q: 'priority', op: ConditionOperator.Equals, opt: 0 }] },
          hint: {
            pools: {
              pos: ['目前以人工整理 Excel 完成，每週約耗費半天，希望能自動化。'],
              neu: ['現有系統缺少報表匯出功能，需要手動複製資料到其他檔案。'],
              neg: ['系統經常在月底結算時當機，導致作業延誤，影響到客戶交期。', '權限申請流程需要跨三個部門簽核，平均要等一週才能開通。'],
            },
          },
        }),
      ],
    },
    {
      title: '聯絡資訊',
      questions: [
        short('email', '聯絡 Email', { required: true, validation: { format: 'email', maxLength: 100 } }),
        short('phone', '分機或手機', { validation: { format: 'phone', maxLength: 20 }, hint: { skip: 0.4 } }),
      ],
    },
  ];
}
