// Harbour reference points © OpenStreetMap contributors, ODbL 1.0
// https://opendatacommons.org/licenses/odbl/1-0/
// OSM node 6784283572 and ways 1307431992, 232294174, 232294175.
// These mark the terminal area or harbour, not a vessel, berth or navigable track.
const donggang = { name: '東港碼頭', lat: 22.46855, lon: 120.44429 };
const yanpu = { name: '鹽埔碼頭', lat: 22.47102, lon: 120.43781 };
const baisha = { name: '白沙觀光港', lat: 22.35286, lon: 120.38378 };
const dafu = { name: '大福漁港', lat: 22.33429, lon: 120.37447 };

// Link to the township's public timetable so changes, extra services and
// cancellations stay with the publisher. Durations are approximate, one way.
const timetable = 'https://www.pthg.gov.tw/liuchiu/cp.aspx?n=8DE2BED8879F898F&s=627BF485C1E0AC19';
const bureau = 'https://www.motcmpb.gov.tw';
export const ferryFacts = {
  lines: [
    { id: 'donggang-baisha', name: '東琉線', from: donggang, to: baisha, minutes: 25, url: timetable },
    { id: 'yanpu-dafu', name: '大福鹽琉線', from: yanpu, to: dafu, minutes: 30, url: timetable },
    {
      id: 'yanpu-baisha',
      name: '東琉線聯營處・鹽埔班次',
      from: yanpu,
      to: baisha,
      minutes: 25,
      url: timetable,
    },
  ],
  notes: [
    '白沙觀光港又稱白沙尾港。從鹽埔出發有兩個抵達港，回程請確認船票上的港口。',
    '琉球鄉公所班表列東港往返大福的公船停航。替航班次可能改由鹽埔開船，出發前請查當日公告。',
    '圖上連線僅示意起訖港，航程為單程估計。開航時間及停復航以船公司公告為準。',
  ],
  sources: [
    { name: '琉球鄉公所・船班時刻', url: timetable },
    { name: '交通部航港局・購票與聯絡資訊', url: bureau + '/Article?NodeId=376&SiteId=1' },
    {
      name: '交通部航港局・屏東港群航程',
      url: bureau + '/ServerFile/Get/2a710e5b-861d-443c-8f62-039d06f836a9?DLCount=1&Odf=True#page=60',
    },
    {
      name: '交通部航港局・琉興替航公告',
      url: bureau + '/Information/Detail/5853bd86-de61-4f21-9ff9-7755a7dc12e2?NodeId=103&SiteId=1',
    },
    { name: '航港局・政府資料開放授權條款第 1 版', url: bureau + '/Article?nodeId=563&siteId=1' },
    { name: '港區座標 © OpenStreetMap contributors · ODbL', url: 'https://www.openstreetmap.org/copyright' },
  ],
};
