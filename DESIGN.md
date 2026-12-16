# 蒼海艦誌改版紀錄

## 原版實測

從基隆出發時，船隻距離野柳浮標約 7 個遊戲單位，距離和平島約 39 個單位，兩者都小於到站判定的 75。測試時，還沒轉舵就彈出野柳明信片，左上角同時指向和平島。外澳與龜山島原本的浮標也只相距約 2 個單位。這些問題讓玩家難以理解到站判定。

遊輪與大和共用加速和轉向參數，換船主要改變外觀。長途航程只有下一站與集章數，想一路看海也得持續操舵。出航後沒有真正返回選船頁的途徑。這次保留海浪、日夜與臺灣海岸的基礎，重做出航流程、船模、地形、介面和航程結算。

## 玩家偏好如何影響設計

[ESA 在 2025 年發布的跨國調查](https://www.theesa.com/global-report-video-games-transcend-entertainment-affect-positive-change-in-players-lives/) 訪問 21 國、24,216 位每週玩遊戲的玩家。66% 提到娛樂，58% 提到紓壓。這份調查沒有單獨測量臺灣航海遊戲玩家，也沒有問受訪者是否想要自動駕駛。

| 觀察 | 落實方式 |
| --- | --- |
| [航海玩家討論 Sailwind](https://www.reddit.com/r/Sailwind/comments/1mcbzmf/why_you_love_the_game/) 提到放鬆看海、導航、船隻手感與抵達的成就感。 | 提供約一分半鐘的艦歷短程與六條觀光航線。自動模式負責連續過站，手動模式另有最佳時間。 |
| [WoWs 玩家討論收藏動機](https://www.reddit.com/r/WorldOfWarships/comments/1s65es7/new_player_question/) 提到對特定歷史船隻有感情，也看重不同船隻的玩法。 | 三艘指定艦艇初始可用。不同船有航速、轉向與艦種加成。從科技樹或年表都能進圖鑑，未解鎖也能賞艦。 |
| [Idle Waters 玩家評價](https://steamcommunity.com/app/2963540/reviews/?browsefilter=toprated) 有人喜歡放置時仍能選擇參與任務、收集與升級。 | 自動與手動使用同一套獎勵，按方向鍵直接接手。研發點到站即保存，回港可自主選擇下一條分支。 |

討論區和商店評論是自願發表的個人意見，用來找出值得實作的設計方向。沒有足夠的代表性樣本能推算喜歡自動模式的航海玩家比例。預設開啟自動航行是為了降低首航門檻，選擇會在本機記住。

## 史料與遊戲的分界

24 艘艦艇各有一段附出處的史事。舉例來說，[島風的航程紀錄](https://www.combinedfleet.com/shimak_t.htm) 對應兩次前往基斯卡島，[國家檔案中的丹陽艦](https://www.archives.gov.tw/wSite/public/Attachment/0/f1717659402799.pdf#page=11) 把雪風的經歷接到臺灣，[Nautilus Live 的赤城調查](https://nautiluslive.org/video/2023/09/17/first-visual-survey-ijn-akagi-chicheng-historic-battle-midway-shipwreck) 則延伸到 2023 年。其餘來源逐艘列在圖鑑。

每艘艦艇的四段故事共用一條虛構群島航道。艦艇階級、研究次序與武備及裝甲評分均為遊戲設計。插畫和 3D 模型只表現外型特徵，不對應特定年份的實艦配置。

## 煙火對戰與觀光

第一次進入母港預選島風和中途島，開啟自動戰鬥。第一盞燈直線就能到達，後面要沿島嶼轉彎。操船、選擇加速的時機、在光圈內搶先點燈都能影響結果。畫面以青色和粉紅色區分得分方。比賽與觀光分成獨立選項，想安靜看海的人可以直接選臺灣航線，不會遇到電腦對手。四場海戰借用的是海上記憶，遊戲規則與賽道為原創。

選關和暫停時提供歷史簡介，完賽後附完整故事與原始資料。四個關卡分別延伸到[中途島的水下調查](https://nautiluslive.org/video/2023/09/19/deep-sea-dive-battle-midway-wreck-ijn-kaga-jiahe)、[珊瑚海的歸航紀錄](https://www.awm.gov.au/articles/encyclopedia/coral_sea/doc)、[蘇里高海峽紀念館](https://uswarmemorials.org/html/monument_details.php?MemID=3022&SiteID=2302)及[對馬島民的救助故事](https://www.nagasaki-tabinet.com/guide/888)。

母港採浮動的半透明導覽列與艦隊列，保留船舶插畫與書法艦名。遊戲內把比數、時間和下一個目標固定在左上，右上保留海圖。觸控版將煙火鍵放在船舵和加速鍵之間。裝置無法開啟 WebGL 2 時改用 2D 海圖，兩種畫面共用航線與得分規則。
