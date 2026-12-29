# 蒼海艦誌

[開啟母港](https://ship.sectools.tw/)　·　[自動艦砲對戰](https://ship.sectools.tw/?mode=battle&stage=1&ship=shimakaze&auto=1&play)　·　[赤城試飛](https://ship.sectools.tw/?mode=flight&ship=akagi&play)　·　[臺灣觀光](https://ship.sectools.tw/?mode=tour&route=1&ship=akagi&auto=1&play)　·　[金剛艦歷](https://ship.sectools.tw/?mode=story&ship=kongo&auto=1&play)

繁體中文的艦艇收藏與航海遊戲。選擇 24 艘日本艦艇之一，和電腦挑戰艦砲對戰、駕機穿環、環島看風景，或航行到群島間的四個浮標閱讀艦歷。瀏覽器支援 WebGL 2 時會使用 3D 場景，其他裝置會自動開啟可操作的 2D 海圖。

## 海港漫遊

[台灣看船地圖](https://ship.sectools.tw/coast/) 的三個海域為 [基隆港](https://ship.sectools.tw/coast/keelung/)、[高雄港](https://ship.sectools.tw/coast/kaohsiung/) 和 [小琉球](https://ship.sectools.tw/coast/liuqiu/)。獨立於遊戲，僅供旅遊觀賞。地圖使用 ES 模組與站內圖資，請透過下方的本機伺服器開啟 [海港漫遊](http://127.0.0.1:8086/coast/)。

- 客船船位取自交通部航港局、[TDX 船舶即時位置](https://tdx.transportdata.tw/api-service/swagger/basic/38e6a4c2-5111-4449-8f37-6347caf4a7fc)。[訪客](https://tdx.transportdata.tw/api-service/swagger/)以瀏覽器讀取，免 API 金鑰。三地共用快取，24 小時內自動查詢最多 14 次，含手動共 20 次。共用 IP、訊號覆蓋及服務狀態都會影響可見船隻。
- 只顯示最近 30 分鐘有回報的客船。地圖可依航速與航向推估最多 120 秒，超過 5 分鐘僅顯示回報位置。航線漫遊的九條路線為獨立示意，與船位資料分開。
- 港務紀錄來自臺灣港務股份有限公司 [基隆港](https://data.gov.tw/dataset/17017) 與 [高雄港](https://data.gov.tw/dataset/16826)，採 [政府資料開放授權條款第 1 版](https://data.gov.tw/license)。執行 `node scripts/ports-feed.mjs` 可更新隨站備份。公開原始儲存庫的 GitHub Actions 每小時第 17 與 47 分嘗試更新 `codex/coast-data` 分支的 `ports.json`，失敗時保留舊檔。網頁會標示收錄時間。小琉球船班提供公所與航港局連結。
- 圖資 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，經 [OpenFreeMap](https://openfreemap.org/) 和 [OpenMapTiles](https://openmaptiles.org/) 擷取。衍生圖資在 `coast/data/{keelung,kaohsiung,liuqiu}.json`，依 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。維護時可執行 `node scripts/coast-map.mjs` 重新擷取，之後跑 `npm test` 檢查航線。
- `npm run build` 會從 `scripts/build-coast.mjs` 及各區導覽產生可索引的 HTML 和 sitemap。建置與自動測試不會呼叫外部資料服務。

## 本機預覽

下載完整專案後可直接開啟 `index.html`。也能用以下指令啟動本機伺服器。

```sh
python3 -m http.server 8086 --bind 127.0.0.1
```

瀏覽 [本機母港](http://127.0.0.1:8086/) 或 [2D 海圖](http://127.0.0.1:8086/?chart&play)。兩種方式都使用打包好的 `game.js`。資源隨專案提供，只有史料、地圖和其他外部連結需要網路。不同網址與本機檔案的存檔各自獨立。

## 艦隊戰 · 雙艦護航

[編組雙艦](https://ship.sectools.tw/?mode=escort&ship=akagi&stage=1&ally=takao&brief)　·　[赤城與高雄自動出擊](https://ship.sectools.tw/?mode=escort&ship=akagi&stage=1&ally=takao&auto=1&play)

從已入列的水面艦中選一艘僚艦，與旗艦一起挑戰兩艘電腦敵艦。兩艦都要存活到第 75 秒，提前擊沉兩艘敵艦也能獲勝。落日航道、珊瑚水道、風雨海峽、月下歸航都是虛構演習，支援 3D 與 2D 海圖。

- 按 R 或點敵艦標記切換目標。已經發射的砲彈、魚雷與出擊中的機隊仍會攻擊原目標。
- 按 V 在集火與防守間切換。集火時僚艦全力攻擊指定目標，防守時僚艦的火力與受到的傷害都減半。每五輪，僚艦會依艦種發動魚雷、三連速射或重砲齊射。
- 按 G 切換自動戰鬥。自動航行中仍能指定目標、下令防守或按 E 使用戰技。
- 護航成功得一星與 260 研發點，失敗得 100 點。勝利時，擊沉兩艘敵艦、僚艦保有至少 50 點耐久各得一星，首次取得各加 50 點。星級可以分次累計，與單艦戰分開記錄。

## 艦砲對戰

每場 90 秒，雙方各有 100 點耐久。對手耐久歸零或時間到時耐久較高就獲勝，同時歸零或剩餘耐久相同則平手。按 G 切換自動戰鬥，也能隨時用方向鍵或手機船舵接手。戰鬥時的數值、艦艇配對和天氣皆為遊戲設計。

- 按住 F、空白鍵或畫面上的攻擊按鈕可以持續開砲或派機。島嶼會擋住砲彈和魚雷，發射時判定遮蔽。艦載機可以飛越島嶼。
- 航速達 8 公尺／秒（約 15.6 節）時，攻擊加 3 點。把敵艦帶入小地圖上兩側的扇形區域（左舷或右舷 60° 至 120°）可加 2 點，航母免看角度且無此加成。
- 按 E、Q 或點戰技按鈕，驅逐艦會扇射魚雷、巡洋艦三連速射、戰艦重砲齊射，航空母艦可派出精銳機隊，或強化進攻中的機隊。三連速射的首輪可得到攻擊加成。
- 在來襲倒數的最後 0.55 秒按 Shift 或點「閃避」。最後 0.2 秒內的完美閃避可回復 20% 加速能量，4 秒內下一次攻擊加 3 點。
- 各關分別記錄勝利、達成關卡目標並獲勝、完美閃避並獲勝三顆星。後兩顆星可分場取得，首次各獎勵 50 研發點。前一版的勝場會保留第一星。

| 關卡主題 | 電腦對手 | 難度 | 完賽後讀到的故事 |
| --- | --- | --- | --- |
| 中途島海戰 | 金剛 | 入門 | 深海調查與紀念儀式 |
| 珊瑚海海戰 | 赤城 | 普通 | 風浪中的歸途 |
| 雷伊泰灣海戰 | 高雄 | 進階 | 蘇里高海峽紀念館 |
| 對馬海戰 | 雪風 | 挑戰 | 島民的救助 |

四條競賽航道、出賽艦艇和天候是虛構的。史實另附來源，暫停時可先看簡介。勝、和、負各得 200、120、80 研發點。中途離開對戰不計分。

## 航母試飛

按母港的「航母試飛」，六艘航空母艦都可以免費試飛 3 分鐘。飛機會自動沿甲板滑跑起飛。接著自己控制高度與方向，跟隨 18 座光環飛越群島。按 G 切換自動飛行。重新起飛會回到甲板，保留剩餘時間及通過的環數。結束後可以重玩。已入列的航母可以自由飛行，未入列的航母另可借用一場艦砲對戰。試飛與借用都不會永久解鎖船艦。

## 玩一趟

- 進入「艦艇詳情」可看艦歷、史料出處、船舶裝備選讀、武備與裝甲的遊戲評級，點「3D 賞艦」可旋轉與縮放模型。圖鑑、歷史年表與賞艦對未研發的艦艇也開放。
- 在母港的模式選擇器下方點選關卡或航線名稱即可更換。每艘船各有四段不同的史事，在同一片虛構群島上逐段閱讀。臺灣觀光有五段短程和一趟完整環島，收錄 22 處景點。場景採縮小的風格化地形，完航後可開啟實際地圖。
- 自動航行負責規劃路徑、控速、轉彎及前往下一個浮標。按方向鍵或拖動搖桿隨時接手。近岸高速接手仍有觸礁的可能，可先倒車。切到背景會暫停，回來後繼續，沒有離線收益。
- 觀光與艦歷每通過一站都能獲得 40 研發點，完成航線再得 100 點。完成艦歷航程會在該艦卡片標記勳章。全程手動可以挑戰最佳時間。
- 遊戲會將已研發艦艇、研發點、航程紀錄與偏好設定留在此瀏覽器的 `sokai.v1`。不會改寫舊版的集章紀錄。回港會結束本趟，已通過的航點獎勵保留。

## 日本科技樹

| 分支 | I | II | III | IV | V | VI | 航行特色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 驅逐艦 | 睦月 | 吹雪 | 陽炎 | 雪風 | 秋月 | 島風 | 加速消耗減少 25% |
| 巡洋艦 | 球磨 | 川內 | 妙高 | 高雄 | 最上 | 利根 | 加速能量回復快 50% |
| 戰艦 | 金剛 | 榛名 | 扶桑 | 長門 | 武藏 | 大和 | 風浪橫搖減少 40% |
| 航空母艦 | 鳳翔 | 赤城 | 加賀 | 蒼龍 | 飛龍 | 翔鶴 | 小海圖範圍增加 50% |

初始可用四艘 I 階艦，以及贈艦島風、高雄、赤城。科技樹表示遊戲解鎖順序。武備與裝甲採 0–100 的虛構收藏評級，船模和插畫為風格化詮釋。

## 操作

| 控制 | 功能 |
| --- | --- |
| W / S、方向鍵上下 | 車鐘升降一檔，放開後保持檔位。飛行時控制升降 |
| X、點車令 | 停車，船會逐漸減速 |
| A / D、方向鍵左右 | 左右轉舵 |
| Shift | 按住加速 |
| F、空白鍵 | 對戰開砲，觀光與艦歷放煙火，飛行時重新從甲板起飛 |
| G | 切換自動戰鬥、自動航行或自動飛行 |
| C、拖曳 | 切換四種視角、環顧 |
| T / N | 切換天氣、快轉時間 |
| H / M | 汽笛、靜音 |
| P、Esc | 暫停、繼續 |

車鐘下達前進或後退的指令，實際速度以節顯示。1 節等於每小時 1 海里，即每小時 1.852 公里。可參考 [NOAA 對航速單位的說明](https://oceanservice.noaa.gov/facts/nautical-mile-knot.html) 及 [史密森尼學會的車鐘館藏](https://americanhistory.si.edu/collections/object/nmah_1102378)。

手機使用左下搖桿、右下加速或閃避按鈕與畫面上的工具列。在 2D 海圖中，C 切換縮放、N 切換日夜。3D 賞艦需要 WebGL，可拖曳或用方向鍵轉動模型，滾輪或雙指縮放，雙擊或按 0 復位。

## 維護與測試

修改 JavaScript 後請執行以下指令，並將產生的 `game.js`、`ships/*.html` 和 `sitemap.xml` 一起提交。這個傳統腳本包含 Three.js 及所有遊戲模組，可避開瀏覽器對本機模組的跨來源限制。GitHub Pages 直接發布 main 分支的根目錄。

```sh
npm ci
npm run build
npm test
```

- [改版分析與參考資料](DESIGN.md) 記錄舊版問題、玩家調查與取捨。
- `fleet.js` 定義分支、遊戲數值及航線，`history.js` 存放艦歷和來源網址，`chapters.js` 存放 96 段航程故事。`fleet-models.js` 是原創程式化船模。
- `main.js` 處理海面、鏡頭與駕駛。`archipelago.js` 和 `landscape.js` 分別產生群島與臺灣地景，`autopilot.js` 的 A* 路徑規劃與手動駕駛共用 `physics.js`。
- `duel.js` 負責對戰，`duel-fx.js` 處理特效。`festival.js` 繪製煙火。`stages.js` 包含關卡史料。`flight.js` 與 `plane-model.js` 負責試飛及飛機造型，`helm.js` 管理車令。備用的 `chart-game.js` 與 3D 場景共用對戰、操船、試飛和計分邏輯。
- `harbor-motion.js` 在母港原畫上方獨立繪製浪花與飄煙，配合系統減少動態效果設定。`equipment.js` 提供裝備文章，`build-ships.mjs` 產生[公開圖鑑](https://ship.sectools.tw/ships/)，`build-sitemap.mjs` 更新網站地圖。公開頁與遊戲結算頁都有前往 [SecTools.tw](https://sectools.tw/) 的連結。
- 執行 `node --test tests/*.test.mjs` 可驗證艦隊資料、航點、切換、自動航行及加速差異。使用 Node.js 22.7 以上。可另設 `AUTOPILOT_HZ=30`、`AUTOPILOT_HZ=60` 測試臺灣航線不同更新頻率。

本機依賴包括 [Three.js r160](vendor/three-LICENSE.txt) 與 [Ma Shan Zheng 標題字型子集](fonts/MaShanZheng-OFL.txt)。[插畫與產生提示](art/README.md) 收錄美術製作紀錄。
