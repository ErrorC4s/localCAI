<p align="center"><img src="assets/logo-wordmark.svg" alt="localCAI" width="360"></p>

<p align="center"><b>把你的角色帶回家。</b></p>

<p align="center"><a href="README.md">English</a> · <b>繁體中文</b></p>

**匯出並備份你在 Character.AI（c.ai）的聊天記錄，然後在本地 AI 模型上繼續和你的角色聊天。** 免費、開源，全程在你自己的電腦上執行：不上傳任何東西，不需要帳號，沒有追蹤。

localCAI 會把你的 Character.AI 聊天、釘選訊息、記憶、Persona、頭像、背景，以及你自己建立的角色，存成開放、可攜的檔案（相容 SillyTavern），並讓你在**自己選的本地模型**上接著聊。

- **今天就能備份，不用等好幾週。** Character.AI 官方的資料匯出是用電子郵件寄送，可能要等上數週。localCAI 大約一分鐘就能存下一段聊天的完整歷史，幾萬則訊息也可以。
- **只想備份？** 安裝瀏覽器擴充功能，按下 **Export** 就完成了。App 和本地模型都不是必要的。
- **想繼續聊？** 把檔案拖進 App。它內建模型引擎，不需要另外安裝其他東西。

<p align="center">
  <img src="store/screenshots/1-extract.png" alt="localCAI Extractor 瀏覽器擴充功能正在匯出一段 18,432 則訊息的 Character.AI 聊天" width="49%">
  <img src="store/screenshots/2-app.png" alt="localCAI App 在本地模型上接續匯入的 Character.AI 聊天" width="49%">
</p>

> ⚠️ localCAI 是獨立的社群專案，**與 Character Technologies, Inc.（「Character.AI」）沒有任何關聯，也未獲其背書或贊助。**

> 介面目前是英文。這份文件是英文版 [README](README.md) 的精簡翻譯，兩者有出入時以英文版為準。

## 運作方式

1. **擷取（Extract）**：localCAI Extractor 瀏覽器擴充功能把你在 character.ai 的聊天存成一個 `.lcai.json` 檔。
2. **匯入（Import）**：把這個檔案拖進 localCAI App。
3. **聊天（Chat）**：從下拉選單選一個本地模型，從上次停下的地方繼續。

## 安裝

**Windows，最簡單的方式：** 到[發布頁面](https://github.com/ErrorC4s/localCAI/releases)下載 **`localCAI.exe`**，點兩下執行。它會開在自己的視窗裡，不需要安裝 Python。

**任何作業系統，從原始碼執行：** 需要 **Python 3.10 以上**。下載這個 repo（Code → Download ZIP），解壓縮後點兩下 **`start-localcai.bat`**（Windows）或 **`start-localcai.sh`**（macOS／Linux）。

**用 pip：**

```bash
pip install git+https://github.com/ErrorC4s/localCAI
localcai                    # 在瀏覽器中開啟 App
```

### 第一次執行：設定內建引擎

1. 點模型清單旁邊的 **🧠**。
2. **Install engine**：下載適合你電腦的官方 llama.cpp（Windows／Linux 用 Vulkan 跑 GPU，Apple Silicon 用 Metal；設定裡有純 CPU 版）。
3. **Model slot**：點 **Download** 下載入門模型（Qwen3 4B Instruct，約 2.5 GB），或把任何 `.gguf` 檔放進模型資料夾（**📂 Open folder**）。
4. 在 **Model** 清單選擇模型，它會自動載入（狀態顯示 *● ready*）。

已經在用 Ollama、LM Studio、llama.cpp 或 KoboldCpp？在 **Backend** 直接選它就好。

### 瀏覽器擴充功能

**最簡單：** 開啟 localCAI App，在起始畫面點 **Set up the extension**。它會準備好擴充功能的資料夾、幫你打開並複製路徑，再顯示你的瀏覽器（Chrome、Edge、Brave、Opera 或 Firefox）需要按的四個步驟。

**不裝 App，只用擴充功能**（Chrome、Edge、Brave、Opera）：

1. 下載 [`localcai-extractor-0.5.12-chrome.zip`](downloads/localcai-extractor-0.5.12-chrome.zip) 並解壓縮。
2. 開新分頁，前往 `chrome://extensions`（Edge 是 `edge://extensions`）。
3. 打開**開發人員模式**。
4. 點**載入未封裝項目**，選擇解壓縮後的資料夾（裡面直接有 `manifest.json` 的那一層）。

**Firefox 140 以上：** 下載 [`localcai-extractor-0.5.12-firefox.zip`](downloads/localcai-extractor-0.5.12-firefox.zip) → 前往 `about:debugging#/runtime/this-firefox` → **載入暫時附加元件** → 選擇該 zip。關閉瀏覽器後需要重新載入。

**接著，對每一段聊天：** 在 character.ai 打開它，**重新整理頁面**，點 localCAI 圖示 → **Load full history**（幾萬則訊息大約一分鐘）→ **Export .lcai.json**，再把檔案拖進 App。

## 會帶走哪些東西

| Character.AI 上的 | 變成 |
|---|---|
| 角色名稱、標語、描述、開場白 | Character Card V2 欄位 |
| 角色定義（僅限**你自己建立的角色**，或創作者設為公開的） | 範例對話 |
| 完整聊天歷史，由舊到新 | SillyTavern `.jsonl` 聊天檔 |
| 重新生成的回覆 | Swipes |
| 📌 釘選訊息 | 永遠生效的記憶 |
| 聊天記憶 | 每段聊天的記憶條目（可編輯） |
| 你的 Persona | 可選的「You are」身分 |
| 角色與 Persona 的頭像、背景 | 實際的圖片檔與 App 內的聊天背景 |

## 原則

- **只處理你自己的資料。** 你的聊天、你的釘選、你建立的角色。其他創作者未公開的角色定義不會被匯出。
- **被動擷取。** 擴充功能只讀取 C.ai 網頁本來就會載入的內容。它唯一會發出的請求，是你按下 *Load full history* 時，網頁自己用來載入更早訊息的那種請求。擴充功能不會讀取或儲存登入資料。
- **最小收集。** 帳單、訂閱、生日與帳號細節一律不收集。
- **只在本機。** 沒有遙測，不上傳任何東西。App 只監聽 `127.0.0.1`。唯一的下載是你自己點的那些（llama.cpp 引擎與模型）。
- **聊天功能僅限成年人（18 歲以上）。**

## 其他取得資料的方式

- **官方匯出**（只用手機的人適用）：Profile → Settings → Account → *Manage Account & Data* → *Export Data*。會用電子郵件寄送，可能要等數週，連結幾天後失效。
- **其他擴充功能**：CAI Tools（SillyTavern 格式）和 Wilds AI Exporter（JSON）匯出的檔案也能匯入 localCAI。

## 更多資訊

App 的完整功能、命令列用法、已知限制、開發路線圖與開發說明，請見[英文版 README](README.md)。

## 隱私

請見 [PRIVACY.md](PRIVACY.md)。簡單說：沒有伺服器，沒有分析，沒有任何東西會離開你的電腦。

## 授權

MIT
