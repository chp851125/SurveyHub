# CLAUDE.md — SurveyHub（企業問卷系統，純前端）

本檔是唯一的規則文件：不要建立 `docs/`，不要另建 REQUIREMENTS 或 CONVENTIONS。
有新增命名、結構、共用元件時，更新本檔「結構與命名」段落。每個階段只做該階段 prompt 指定的範圍。

## 工作方式
- 小修改用局部編輯，不整檔重寫。對話只回報摘要（做了什麼、改了哪些檔、有何疑問），不貼完整程式碼。
- 不確定時停下來問，不要自行假設。套件版本與 React 版本不相容時，停下來回報並提出替代方案，不要硬裝或降版。
- 需要啟動開發伺服器驗證時，驗證完要關閉。
- 臨時驗證腳本（如 `npx tsx`）不得加入專案相依套件，驗證後刪除。
- 不建測試專案（不裝 Vitest、Jest、Cypress、Playwright）。

## Git 規則
- 每個階段開一個分支，名稱依 prompt 指定。commit 訊息簡短明確，一個 commit 做一件事。
- 階段完成後由你自己 push、開 PR、merge，merge 後切回 main 並 pull，刪除該功能分支（本地與遠端）。
- 若環境沒有 `gh` CLI：停下來問我，並附上「PR 標題」與「PR 內文」，讓我在網頁操作；我回報完成後，你再切回 main、pull、刪除分支。
- 專案最後只保留 main。README.md 由 GitHub 建立，階段 19 前不要覆蓋。

## 專案概述
- SurveyHub：企業問卷系統（製作、發放、填答、統計）。純前端，無後端、無真實登入，部署到 GitHub Pages（repo 名稱 `SurveyHub`，Vite `base` 固定為 `/SurveyHub/`）。
- 以「選擇身分」模擬多人：從登入頁選一個示範身分進入；管理者建立並發佈，切換為填答者填答，再切回看統計。只有使用者自己產生的資料才存在瀏覽器 localStorage，不跨瀏覽器；README 必須老實寫明。
- 不做：後端、Excel 匯出、真實登入、多人協作、檔案上傳題。
- 手機：填答頁、問卷列表、我的填答要 RWD；編輯器與統計頁以桌機寬度為主（可橫向捲動，不求完美）。
- 免費原則：只用免費開源套件，不接外部服務。

## 技術與套件（需先確認與目前 React 版本相容）
React + TypeScript + Vite（react-ts 範本）、Ant Design（繁中 zh_TW、dayjs）、@dnd-kit（core、sortable、utilities）、
react-hook-form + zod（+ @hookform/resolvers）、Zustand、react-router-dom（HashRouter，因 GitHub Pages 無伺服器轉址）、ECharts（按需註冊，集中於 `src/charts/echarts-setup.ts`）。
- 只用函式元件 + hooks；TypeScript 不使用 `any`。
- CI yml 唯一例外：階段 19 的 GitHub Pages 部署 workflow，只含 install、build、deploy。

## 結構與命名（src/）
- `domain/`：純函式與型別（types、logic、validation、lifecycle、stats、csv、importExport）。不依賴 React、不用 `import.meta.env`、只用相對路徑匯入，以便 `npx tsx` 臨時驗證。
- `data/`：`StorageAdapter`（全專案唯一碰 localStorage 的地方）、`Repository<T>` 介面、`OverlayRepository<T>`（示範資料＋使用者疊加層）、seed 產生器與驗證。localStorage key 前綴 `surveyhub:`；寫入失敗（QuotaExceeded）要處理並提示。
- `services/`：業務服務（SurveyService、ResponseService、AuditService、UserService），負責套用規則與權限、寫稽核；失敗丟 `BusinessRuleError`（繁體中文訊息）。元件不得直接碰 repository。
- `stores/`：Zustand（編輯器 builderStore 含復原重做、目前使用者 sessionStore）。
- `components/`、`pages/`、`hooks/`、`utils/`、`router/`、`charts/`（`buildXxxOption` 純函式）。
- 已建立：`router/index.tsx`（HashRouter 路由表）、`components/AppLayout.tsx`（頁首＋Outlet）、`components/PlaceholderPage.tsx`（階段 0 佔位頁用）、`pages/XxxPage.tsx`（每個路由一頁）、`charts/echarts-setup.ts`（ECharts 按需註冊，匯出 `echarts`）。空資料夾以 `.gitkeep` 保留，有實際檔案後可刪除。
- 階段 1 已建立：`domain/types.ts`（所有型別；無 enum，用 const 物件 + 聯集，因 erasableSyntaxOnly；答案為 `AnswerValue` 以 `type` 判別、值放 `value`，「其他」說明放 `otherText`）、`domain/errors.ts`（BusinessRuleError〔含 `details`〕、ForbiddenError、NotFoundError）、`utils/date.ts`（本地時間字串工具）、`utils/id.ts`（`generateId`）。
- `data/` 檔案：`StorageAdapter.ts`（介面、`LocalStorageAdapter`、`SessionStorageAdapter`、測試用 `MemoryStorageAdapter`、`StorageQuotaError`）、`storageKeys.ts`、`Repository.ts`、`OverlayRepository.ts`（`{upserts, deleted}` 存於 `surveyhub:{name}`）、`MetaStore.ts`（第一次寫入才寫 meta）、`userData.ts`（`countUserData`、`clearAllUserData`，皆回傳 key 數量）。
- 階段 2 已建立（`domain/`，純函式）：`lifecycle.ts`（`canTransition`、`canReopen`、`canDelete`、`getEffectiveStatus(survey, now, completedCount)`、`validateForPublish` 回傳 `PublishIssue[]`、`findLockViolations(舊, 新, 是否有回覆或已完成數)`、`isInAudience`、`checkCanRespond(survey, ctx)` 回傳 `{ok}` 或 `{ok:false, code, message}`）、`logic.ts`（`isAnswered`、`isQuestionVisible`、`getNextPageId(pages, pageId, answers)`、`getVisiblePath`、`resolveVisibility`〔路徑＋可見題＋清理後答案〕、`validateLogicReferences` 回傳 `LogicIssue[]`）、`validation.ts`（`validateAnswer` 回傳 `AnswerError|null`、`validatePage`、`validateAllVisible`〔提交前重驗〕、`cleanHiddenAnswers`）。錯誤皆有 `code` 常數（const 物件）與繁中 `message`。
- 階段 3 已建立（示範資料，皆不寫入儲存）：`data/seed/`〔`prng.ts` 可播種 `createRng(seed)`＋`derive` 子序列、`people.ts` 固定的部門與使用者（客服部 2 人）、`dsl.ts` 問卷定義 DSL（`single/multi/rating…` 以題目 key 撰寫，`buildSurvey` 轉成確定性 Id 並解析 `showIf`/跳題頁碼）、`content.ts` 共用內容區塊與文字素材、`surveyDefs.ts` 22 份問卷＋4 份系統範本、`answers.ts` 依題型產生答案、`responses.ts` 回覆產生器〔沿路徑用 logic 判斷可見與跳題，產生後以 `validateAllVisible` 重驗〕、`audit.ts`、`generate.ts`（`generateSeedData(seed, baseDate)`、`DEFAULT_SEED`）、`validate.ts`（`validateSeedData` 回傳 `{name,passed,detail}[]`）〕。`data/demoData.ts`（`resolveDemoMeta`/`loadDemoData`：有 `surveyhub:meta` 沿用其種子與基準日，否則預設種子＋今天 00:00）、`data/repositories.ts`（`createRepositories(adapter, demo)` 建立各集合的 `OverlayRepository`；集合名 surveys、responses、participations〔id=`surveyId:userId`〕、users、departments、auditLogs）、`data/runtime.ts`（`getRuntime()` 全專案共用一份、經 `CountingStorageAdapter` 計算寫入次數）。`pages/DevCheckPage.tsx` 只在 `import.meta.env.DEV` 掛到 `/dev/check`。填答者只有 Respondent；每人每份問卷最多一筆 Completed（Participation 與 Completed 一對一）。
- 命名：元件與頁面 PascalCase；hook 為 `useXxx`；服務為 `XxxService`。
- 日期：一律「本地時間字串」`yyyy-MM-ddTHH:mm:ss`（無時區），計算用 `utils/date.ts` 或 dayjs，不要用 `new Date("yyyy-MM-dd")` 直接解析。顯示 `yyyy-MM-dd HH:mm`。
- 路由：`/login` 登入頁、`/` 首頁（依角色）、`/templates`、`/surveys/:id/edit`、`/surveys/:id/preview`、`/s/:id` 填答、`/surveys/:id/results`、`/surveys/:id/report`、`/my`、`/admin/users`、`/admin/audit`、`/403`、`*` 為 404。

## 資料模型（細節型別在 domain/types.ts）
- User{id,name,email,role:Admin|Designer|Respondent,departmentId}、Department{id,name}。
- Survey{id,title,description,status:Draft|Published|Closed|Archived,ownerId,createdAt,updatedAt,startAt?,endAt?,anonymous,oneResponsePerUser,maxResponses?,audience:{type:All|Departments|Users,departmentIds,userIds},thankYouMessage,isTemplate,pages}。
- Page{id,title,questions}。Question{id,type,title,description?,required,options?[{id,label,isOther?,jumpTo?}],rows?,columns?,scale?,validation?,randomizeOptions?,visibleWhen?}。
- 題型：SingleChoice、MultipleChoice、Dropdown、ShortText、LongText、Number、Date、Rating、NPS、Matrix、Ranking、Statement（說明文字，不計入題數與統計）。
- Response{id,surveyId,respondentId|null,departmentId,status:InProgress|Completed,startedAt,submittedAt?,durationSeconds?,answers,currentPageId?}。
- Participation{surveyId,userId,completedAt}：只記「誰填過」，無法連回答案（保護匿名）。AuditLog{id,actorId,action,targetType,targetId,description,createdAt}。
- 條件 visibleWhen：{match:all|any, conditions[≤5]{questionId,operator:equals|notEquals|contains|greaterThan|lessThan|answered|notAnswered,value}}，只能引用「前面頁或同頁較上方」的題目。跳題：選項的 jumpTo = pageId 或 END，只能往後跳。

## 儲存原則（最高優先，違反即為缺陷）
P1 示範資料（Mock）只存在記憶體，每次載入由固定種子產生，不寫入 localStorage。
P2 只有使用者「真的做了動作」才寫入：新增、修改、刪除問卷；發佈、關閉等狀態操作；暫存或提交回覆；管理端變更使用者或部門；以及隨之產生的稽核紀錄與 Participation。
   瀏覽、預覽、看統計、篩選、匯出、切換身分、開關頁面，一律不得寫入。編輯器自動儲存只在內容被修改後才觸發，載入編輯器不得觸發寫入。
P3 讀取 = 示範資料 + localStorage 疊加層（同 id 以疊加層為準；刪除示範資料以「刪除標記」記錄）。第一次寫入時才一併寫入 `surveyhub:meta`（種子與基準日），之後載入沿用，確保示範資料不變。
P4 「清空紀錄」：刪除所有 `surveyhub:` key，示範資料回到原始狀態；清空後 localStorage 內不得殘留任何 `surveyhub:` key。
P5 目前身分只存在 sessionStorage（分頁關閉即消失），不使用 localStorage；沒有身分時一律導向 `/login`，保留原目標網址，選擇身分後導回。
P6 所有 localStorage 與 sessionStorage 存取只能經過 `data/` 的 `StorageAdapter`，其他地方不得直接呼叫。

## 核心規則（明確條件）
S1 狀態：Draft→Published；Published→Closed；Closed→Published（重新開放，需 endAt 為空或晚於現在）；Published/Closed→Archived；Archived 唯讀且預設不顯示於列表，可還原為 Closed；只有 Draft 可刪除。其餘轉換一律拒絕。
S2 發佈前檢查（全部列出，不是遇錯即停）：標題非空；至少 1 個非說明題；選擇類題目至少 2 個選項且選項文字不重複；條件與跳題引用有效且只往前/往後；endAt 晚於 startAt；maxResponses 為正整數。
S3 有「已完成回覆」後鎖定：不可刪題目或選項、不可改題型、不可調整頁面順序與題目順序；允許改文字（標題、說明、選項標籤）、必填改選填、延長 endAt、調整 maxResponses 不低於已回收數。其他結構修改需「複製為新問卷」。
S4 可填答檢查（依序，各有不同提示）：狀態為 Published；現在 ≥ startAt（否則「尚未開始」）；現在 ≤ endAt（否則「已結束」）；已完成回覆數 < maxResponses（否則「已額滿」）；使用者在對象內（否則「無權限」）；oneResponsePerUser 且 Participation 已有紀錄（否則「已填過」）。
S5 有效狀態為計算值 getEffectiveStatus（Draft/NotStarted/Open/Ended/Full/Closed/Archived），不改寫儲存的 status。
S6 對象：All 全員；Departments 依部門；Users 依名單。Respondent 只看得到「對象含我、且 Published」的問卷與自己的填答紀錄。
S7 填答流程：分頁填答，進度 = 目前頁序 ÷ 總頁數（被跳過的頁視為已完成）；選項隨機只影響顯示順序，不影響儲存。
S8 暫存續填：按「下一頁」自動暫存為 InProgress；再次進入提示「繼續/重新開始」，重新開始會覆蓋暫存；暫存不計入回收數。
S9 驗證：必填、文字長度、格式（email/phone/url）、數字範圍與整數、日期範圍、複選數量上下限、「其他」選項需填說明。條件顯示未滿足的題目不檢查必填且清除其答案；被跳過頁的答案同樣清除。
S10 提交：重驗所有可見題目；成功後 Completed、寫 Participation（記名與匿名皆寫，且與答案無關）、durationSeconds = submittedAt − startedAt。匿名問卷 respondentId 存 null，但保留 departmentId。
S11 預覽：設計者可預覽，預覽答案不儲存、不計入統計，不受狀態、時間、對象限制。
S12 統計只計 Completed。S13 每題統計：選擇題為各選項次數與百分比（分母 = 該題作答人數，未作答另列，複選合計可超過 100%）；Rating 平均、中位數、分布；NPS 推薦者 9–10、中立 7–8、批評者 0–6，NPS = %推薦者 − %批評者（四捨五入整數）；Number 最小、最大、平均、中位數；Matrix 每列×每欄次數（熱力圖）；Ranking 各選項平均名次（越小越前）；Date 依月份分布；文字題為回答清單（分頁、關鍵字搜尋）。
S14 完成率 = Completed ÷（Completed + InProgress），分母為 0 顯示「-」；平均填答時間 = Completed 的 durationSeconds 平均；每日趨勢 = 依 submittedAt 日期的完成數。
S15 交叉分析：列題 = 單選或下拉；欄題 = 單選、下拉或 Rating；顯示次數與列百分比；只計兩題都作答者。
S16 統計篩選：日期區間（submittedAt）、部門（多選）；匿名問卷在任何篩選後回覆數 < 3，隱藏所有統計與個別回覆並顯示「回覆數不足，為保護匿名性不顯示」，記名問卷不受限。
S17 個別回覆：記名顯示姓名與部門；匿名隱藏姓名（只顯示部門與時間）；Admin 與擁有者可刪除回覆（寫稽核，並同步修正統計與 Participation 不變）。
S18 CSV：匯出「篩選後的全部完成回覆」；每題一欄（複選以「;」連接、矩陣每列一欄）；UTF-8 含 BOM；中文標頭；匿名問卷不含姓名欄；檔名 `surveyhub-{標題}-YYYYMMDD.csv`（移除不合法字元）；欄位內逗號、引號、換行要正確跳脫。
S19 列印報告：`/surveys/:id/report` 為列印友善頁（摘要＋各題圖表），用 print CSS，不依賴 `window.print()` 以外的功能。
S20 權限：Admin 可管理全部問卷、使用者與部門、稽核；任何人都可在登入頁使用「清空紀錄」；Designer 只能建立與管理自己的問卷（含統計）；Respondent 不可進入編輯、統計、管理頁（回 `/403`）。統計與報告僅 Admin 與擁有者可看。
S21 範本：系統範本唯讀；可「從範本建立」（複製）與把自己的問卷「另存為範本」。
S22 複製：複製後為 Draft、標題加「（副本）」、不複製回覆、所有 Id 重新產生且條件與跳題引用同步更新。
S23 JSON 匯入匯出：匯出含結構不含回覆，附 schemaVersion；匯入需驗證版本與引用，不合法時逐項列出錯誤；匯入後為 Draft。
S24 稽核：建立、發佈、關閉、重新開放、封存、還原、刪除問卷、刪除回覆、使用者角色或部門變更，都要寫 AuditLog（清空紀錄會連同稽核一併刪除，不寫稽核）。

## Mock 資料與重置
- 示範資料只存在記憶體（見「儲存原則」）：固定亂數種子（可播種 PRNG）產生；日期相對「基準日」（尚未寫入任何資料時為執行當天，寫入後固定為 meta 記錄的基準日）；Mock 回覆總數 ≤ 1,200 筆。
- 使用者：Admin 3、Designer 3、Respondent 約 60（5 個部門，客服部僅 2 人，用來觸發匿名保護）。
- 「每種情況至少 3 筆」（可重疊）：問卷狀態 Draft/Published/未開始/已逾期/Closed/Archived/已額滿、匿名、記名、限填一次、多頁、條件顯示、跳題、系統範本；每種題型出現在至少 3 份問卷；InProgress 暫存回覆 3；填答時間 < 30 秒 3；全部非必填題都未答 3；超長文字回覆 3；匿名保護被觸發的「問卷×部門」組合 3；稽核紀錄 3。
- 產生答案必須使用 domain 內的顯示與跳題函式，確保符合 S9。產生後立刻自我驗證：外鍵、狀態與日期一致、額滿筆數恰等於上限、限填一次無重複、匿名問卷 respondentId 皆為 null、Participation 與 Completed 數一致、答案符合題型與驗證、隱藏題無答案、必填已答、各情況筆數、同種子與基準日兩次產生結果完全相同、整個產生與驗證過程零次寫入 localStorage。失敗就修正再驗證。
- 登入頁 `/login`：選擇示範身分進入（依角色分組、可搜尋），並有「清空紀錄」按鈕（P4）：顯示目前已儲存幾筆自己的資料，沒有任何資料時停用並顯示「目前沒有儲存任何資料」，有資料時按下需確認。頁首保留「身分切換」下拉與「登出」，並標示「展示模式」。正式部署也保留。
- 提供 Development 限定的 `/dev/check` 頁面，列出 seed 驗證結果與目前 `surveyhub:` key 的數量。

## 階段結尾固定動作
1. `npm run lint` 與 `npm run build` 皆通過。
2. 依該階段 prompt 的檢查項目實際驗證並回報通過/未通過；domain 純函式用臨時 `npx tsx` 腳本驗證。
3. 涉及寫入的階段，另外驗證 P2：只瀏覽不得寫入（用假的 StorageAdapter 計算 setItem 次數）。
4. 若新增了命名、結構、共用元件，更新本檔「結構與命名」。
5. commit → push → PR → merge → 清理分支（見 Git 規則）。
