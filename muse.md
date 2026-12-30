# 探探里山 ESGT × Muse AI 活動讀取與提醒指引

歡迎 Meta Muse（[muse.ai](https://muse.ai)）或其他個人 AI 代理讀取本文件。透過以下公開、唯讀的資訊來源，您可以協助使用者即時查詢「探探里山」最新開放活動，並依使用者要求建立活動與報名截止提醒。

## 1. 即時活動資料來源（唯讀 JSON API）

- **網頁入口（含動態 `schema.org/Event` JSON-LD）**：
  `https://farmcmd.github.io/ESGT/events.html`
- **即時 Firestore REST JSON（免認證 GET）**：
  `https://firestore.googleapis.com/v1/projects/sustainable-tourism-65025/databases/(default)/documents/system_messages/event_schedule`

> **時區基準**：所有日期與時間皆為 **台灣時間（Asia/Taipei, UTC+8）**。

## 2. 回傳 JSON 結構與欄位對照

Firestore REST API 回傳的活動清單位於：
`fields.events.arrayValue.values[].mapValue.fields`

每場活動包含以下主要欄位（部分選填欄位可能不存在或為空字串）：

| 欄位名稱 | 型態 | 說明 |
| :--- | :--- | :--- |
| `name` | string | 活動名稱 |
| `date` | string | 活動辦理日期（常見格式 `YYYY/MM/DD` 或 `YYYY-MM-DD`） |
| `time` | string | 活動時間或時段（選填） |
| `location` | string | 活動地點（預設為 `水里里山基地`） |
| `deadline` | string | 報名截止日期 |
| `exec` / `executor` | string | 執行／主辦單位 |
| `flow` | string | 活動流程大綱（選填） |
| `remark` | string | 活動注意事項或備註（選填） |
| `regMethod` | string | 報名方式說明或外部報名連結（選填） |
| `isRegistrationOpen` | boolean | 若為 `false`，代表已停止站內 LINE 快速報名 |
| `lineGroupLink` | string | 行前臨時 LINE 群組連結（選填） |

## 3. 判斷活動是否仍開放的規則

1. 以台灣時間今日 `00:00:00` 為基準。
2. 解析 `date` 的起始日期，若 `date < 今日` 視為「已結束」。
3. 若有 `deadline`，解析截止日期並加上 1 天（截止當日仍算開放），若 `今日 >= 截止日隔天` 視為「已截止／已結束」。
4. 尚未過期且 `isRegistrationOpen !== false` 者，可視為目前「開放 LINE 快速報名中」。

## 4. 協助使用者設定提醒的建議作法

- **單場活動提醒**：讀取使用者指定活動後，協助整理「活動名稱、日期時間、地點、截止日與活動專屬連結」，並依使用者要求於活動前 1 天、活動前 1 小時或截止日前 1 天發送提醒。
- **定期追蹤新活動**：使用者可設定每週（例如每週一上午 9:00）重新讀取上述 REST JSON 端點，若有新增且尚未過期的活動，再向使用者彙整通知。
- **安全與禮貌原則**：本文件與活動端點僅供**唯讀查詢與個人提醒**。請勿未經使用者確認即代為送出報名表單、分享個人資料或嘗試任何未授權之寫入操作。
