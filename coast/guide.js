// WGS84 visitor landmarks © OpenStreetMap contributors, ODbL 1.0
// https://opendatacommons.org/licenses/odbl/1-0/
// In stop order, N denotes a node and W a way. Heping Island's marker
// identifies the car park by the entrance to the walking route.
// Keelung N8432430881, W367909684, W223361421
// Kaohsiung W145773967, W1056803929, W913343429
// Liuqiu / Donggang N2973001540, W497889374, W1093501726
export const guides = {
  keelung: {
    about: '從正濱漁港看彩色倒影，過橋到和平島看海蝕岩，傍晚再搭車回市區等港邊亮燈。',
    stops: [
      {
        name: '正濱漁港色彩屋',
        lon: 121.76899,
        lat: 25.1525,
        text: '到色彩屋對岸的正濱路觀景平台，等一艘漁船駛過。水波會把整排彩色屋的倒影拉成長條。',
        url: 'https://travel.klcg.gov.tw/TourContent.aspx?n=7835&s=52',
      },
      {
        name: '和平島地質公園',
        lon: 121.76313,
        lat: 25.16044,
        text: '從入口往遊客中心走，留半小時慢慢繞環山步道。沿途看岩石上的方格紋，找找哪一塊最像豆腐。',
        url: 'https://www.hpigeopark.org/faq',
      },
      {
        name: '海洋廣場',
        lon: 121.74107,
        lat: 25.13107,
        text: '坐在港邊看船進出，天色漸暗時再看兩岸燈影。逛完廣場，還能步行到廟口夜市吃晚餐。',
        url: 'https://travel.klcg.gov.tw/TourContent.aspx?n=7835&s=435&sms=12546',
      },
    ],
    official: { name: '基隆旅遊網', url: 'https://travel.klcg.gov.tw/cp.aspx?n=8842' },
  },
  kaohsiung: {
    about: '搭渡輪看旗津的海岸，回到鼓山後沿港走訪駁二倉庫群，最後在愛河入海口看夜景。',
    stops: [
      {
        name: '旗津海水浴場',
        lon: 120.2687,
        lat: 22.60706,
        text: '從旗津渡輪站沿廟前路走到海邊。沿觀海步道散步，望向弧形沙灘的遠端，看浪花一段段推上岸。',
        url: 'https://khh.travel/zh-tw/attractions/detail/7/',
      },
      {
        name: '駁二藝術特區',
        lon: 120.28411,
        lat: 22.61853,
        text: '從大義倉庫群穿過小巷找公共藝術，再往大港橋走。回頭看，輕軌正好從倉庫和港灣之間穿過。',
        url: 'https://khh.travel/zh-tw/attractions/detail/6/',
      },
      {
        name: '高雄流行音樂中心',
        lon: 120.28887,
        lat: 22.61802,
        text: '走到鯨魚堤岸，沿水邊欣賞愛河灣的建築。入夜後換到對岸，看看高低塔的燈光怎麼映在河面上。',
        url: 'https://khh.travel/zh-tw/attractions/detail/1175/',
      },
    ],
    official: { name: '高雄旅遊網', url: 'https://khh.travel/zh-tw/' },
  },
  liuqiu: {
    about: '小琉球的白沙港離花瓶岩很近。回程若搭船到東港，可以逛魚市，再搭車到大鵬灣看夕陽。',
    stops: [
      {
        name: '花瓶岩',
        lon: 120.38074,
        lat: 22.35566,
        text: '從白沙觀光港往靈山寺方向走，在岸上就能看見岩頂的綠意。隔一段距離欣賞，讓脆弱的岩頸免受踩踏。',
        url: 'https://www.dbnsa.gov.tw/attraction/AttractionPage?a=222',
      },
      {
        name: '東港華僑市場',
        lon: 120.44361,
        lat: 22.46823,
        text: '東港碼頭旁的漁產品直銷中心，大家仍習慣叫它華僑市場。先逛一圈看當季漁獲，再挑海鮮請攤家代客料理。',
        url: 'https://www.dbnsa.gov.tw/zh-tw/attraction/AttractionPage?a=256',
      },
      {
        name: '鵬灣跨海大橋',
        lon: 120.4546,
        lat: 22.45015,
        text: '從潟湖岸邊看過去，橋塔和纜索像一面船帆。想看橋面升起讓船通過，行前先查開橋公告。',
        url: 'https://www.dbnsa.gov.tw/zh-tw/attraction/AttractionPage?a=198',
      },
    ],
    official: { name: '大鵬灣國家風景區', url: 'https://www.dbnsa.gov.tw/zh-TW/' },
  },
};
