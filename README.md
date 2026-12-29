# aMUSE Den

狐狸 Muse 的等角視角房間：<https://muse-home.netlify.app/>

## 資料夾

| 位置 | 內容 |
|---|---|
| `public/` | Netlify 發布的網站，雙擊 `public/index.html` 就能在本機預覽 |
| `netlify/functions/` | 後端：`status.mjs`（Muse 狀態）、`gifts.mjs`（禮物架） |
| `src/` | 原始碼：`app.js`、`index.html` |
| `tools/` | 把 `src/` 組成 `public/index.html` 的程式 |
| `docs/muse-setup.txt` | 給 Muse 的連接器設定 |

## 更新流程

1. 從 `main` 開新分支，修改後推上 GitHub。
2. 開 Pull Request，Netlify 會產生預覽網址，這一步不扣部署點數。
3. 預覽沒問題再合併到 `main`，這時才會正式部署，每次扣 15 點。

預覽版的禮物架和正式版分開。Muse 的狀態是共用的，預覽版也會看到他目前在做什麼。

## 修改原始碼後重新組合

需要 Node.js 與 Python 3。

```bash
cd tools
npm install
python3 -m pip install fonttools brotli
python3 build.py
```

不要直接改 `public/index.html`，下次組合時會被蓋掉。

## 密鑰

`MUSE_TOKEN` 只放在 Netlify 的環境變數，不要寫進這個 repo。

## 素材

專輯封面與歌曲試聽片段的版權屬於原權利人。天氣資料來自 [Open-Meteo](https://open-meteo.com/)（CC BY 4.0）。字型為 Huninn 粉圓（SIL OFL）。
