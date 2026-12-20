// node scripts/ports-feed.mjs — 下載港務公司公開的近 24 小時紀錄。
// 每次只寫入客貨船的實際靠妥及離泊事件，不推算船位。
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const ports = [
  { code: 'KEL', name: '基隆港', source: 'https://data.gov.tw/dataset/17017' },
  { code: 'KHH', name: '高雄港', source: 'https://data.gov.tw/dataset/16826' },
];
const feeds = [
  { id: 6, status: '進港', direction: 'arrival', dateField: 'ACT_PORT_DT', otherField: 'BEFORE_PORT' },
  { id: 7, status: '出港', direction: 'departure', dateField: 'LEAVE_DT', otherField: 'NEXT_PORT' },
];

const day = 86_400_000;
const taipeiOffset = 8 * 3_600_000;
const sourceURL = 'https://tpnet.twport.com.tw/IFAWeb/Reports/OpenData/GetOpenData';
const licence = 'https://data.gov.tw/license';

// XML 的時間使用臺灣當地時間，無時區註記。不可用執行主機的 locale 猜測。
export function parsePortTime(value) {
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})\s+(?:(上午|下午|AM|PM)\s*)?(\d{1,2}):(\d{2}):(\d{2})$/i.exec(
    value,
  );
  if (!match) throw new Error('無法辨識港口時間');
  const [, year, month, date, period, hour, minute, second] = match;
  let h = Number(hour);
  if (period) {
    if (h < 1 || h > 12) throw new Error('港口時間的時數有誤');
    h = (h % 12) + (/下午|pm/i.test(period) ? 12 : 0);
  }
  const local = new Date(Date.UTC(+year, +month - 1, +date, h, +minute, +second));
  if (
    local.getUTCFullYear() !== +year ||
    local.getUTCMonth() + 1 !== +month ||
    local.getUTCDate() !== +date ||
    h > 23 ||
    +minute > 59 ||
    +second > 59
  )
    throw new Error('無效的港口日期或時間');
  return local.getTime() - taipeiOffset;
}

function decodeXml(value) {
  const entities = { amp: '&', apos: "'", quot: '"', lt: '<', gt: '>' };
  return value
    .replace(/&(amp|apos|quot|lt|gt|#\d+|#x[0-9a-fA-F]+);/g, (_, key) =>
      key[0] === '#' ? String.fromCodePoint(Number(key.slice(1).replace(/^x/, '0x'))) : entities[key],
    )
    .trim();
}

// TPNet 的固定格式只有一層 SHIP 子欄位，禁止外部實體與巢狀標記。
function parseRow(body) {
  const row = Object.create(null);
  const tail = body.replace(/<([A-Z0-9_]+)(?:\s*\/>|>([^<]*)<\/\1>)/g, (_, key, value = '') => {
    if (key in row) throw new Error('重複的船舶欄位');
    row[key] = decodeXml(value);
    return '';
  });
  if (tail.trim() || !row.PORT || !row.STATUS) throw new Error('船舶欄位不完整');
  return row;
}

function passengerOrCargo(row) {
  // A、B 類及另列的有導槽貨櫃輪。略過工作船、移防補給等非客貨運紀錄。
  return (
    /^(?:[AB][0-9A-Z]{2}|X21)$/.test(row.SHIP_TYPE) &&
    row.SHIP_TYPE_NAME &&
    !/軍|公務|巡|警|補給|執法|救難|作業|調查|研究|訓練/.test(row.SHIP_TYPE_NAME)
  );
}

function parseXml(xml, port, feed, now) {
  const body = xml
    .trim()
    .match(
      /^(?:<\?xml[^>]*>\s*)?<OPEN_DATA>\s*<DESCRIPTION>([^<]+)<\/DESCRIPTION>\s*(?:<SHIPS\s*\/>|<SHIPS>([\s\S]*?)<\/SHIPS>)\s*<\/OPEN_DATA>$/,
    );
  if (!body || !body[1].includes(port.name) || !body[1].includes(feed.status)) {
    throw new Error('來源非預期的港口 XML');
  }
  const events = [];
  let eligible = 0;
  const remaining = (body[2] ?? '').replace(/<SHIP>([\s\S]*?)<\/SHIP>/g, (_, fields) => {
    const row = parseRow(fields);
    if (row.PORT !== port.code) throw new Error('港口代碼不符');
    if (row.STATUS === '移泊') return '';
    if (row.STATUS !== feed.status || !row.SHIP_TYPE || !row.SHIP_TYPE_NAME) {
      throw new Error('缺少船種或進出港狀態不符');
    }
    if (!passengerOrCargo(row)) return '';
    const nameEn = row.VESSEL_ENAME || '';
    const name = row.VESSEL_CNAME || nameEn;
    if (!name || !row[feed.dateField]) throw new Error('缺少船名或實際靠離泊時間');
    const time = parsePortTime(row[feed.dateField]);
    eligible++;
    if (time > now || time < now - day) return '';
    const other = row[feed.otherField] || '';
    events.push({
      direction: feed.direction,
      time: new Date(time).toISOString(),
      name,
      nameEn,
      type: row.SHIP_TYPE_NAME,
      imo: /^\d{7}$/.test(row.IMO) ? row.IMO : '',
      otherPort: other
        .split('‧')
        .at(-1)
        .trim()
        .replace(/^[A-Z0-9]{5,7}\s+/, ''),
    });
    return '';
  });
  if (remaining.trim()) throw new Error('船舶清單格式不完整');
  if (eligible && !events.length) throw new Error('客貨船時間均超出最近 24 小時');
  return events;
}

async function download(port, feed, request) {
  const url = sourceURL + '?port=' + port.code + '&type=' + feed.id;
  try {
    const response = await request(url, { signal: AbortSignal.timeout(15_000), redirect: 'error' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const maxBytes = 5_000_000;
    if (Number(response.headers.get('content-length')) > maxBytes) throw new Error('來源檔案過大');
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength > maxBytes) throw new Error('來源檔案過大');
    // 伺服器標為 application/unkown，應採 XML 的編碼宣告。
    const header = new TextDecoder().decode(bytes.slice(0, 100));
    const encoding = /encoding=["']big5["']/i.test(header) ? 'big5' : 'utf-8';
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch (error) {
    throw new Error(port.name + feed.status + '下載失敗，' + error.message, { cause: error });
  }
}

export async function collectPorts(request = fetch, clock = Date.now) {
  const records = [];
  for (const port of ports) {
    const xml = await Promise.all(feeds.map((f) => download(port, f, request)));
    const now = clock();
    const events = feeds.flatMap((feed, i) => {
      try {
        return parseXml(xml[i], port, feed, now);
      } catch (error) {
        throw new Error(port.name + feed.status + '資料異常，' + error.message, { cause: error });
      }
    });
    events.sort((a, b) => b.time.localeCompare(a.time));
    records.push({ ...port, updatedAt: new Date(now).toISOString(), events });
  }
  const year = new Date(clock() + taipeiOffset).getUTCFullYear();
  const sources = ports.map((p) => '《' + p.name + '最近24小時船舶實際進/出港時間》').join('、');
  return {
    updatedAt: new Date(clock()).toISOString(),
    ports: records,
    attribution:
      '臺灣港務股份有限公司（' +
      year +
      ' 年）' +
      sources +
      '。本資料依政府資料開放授權條款第 1 版釋出，遵守條款者可利用。本頁僅整理客貨船靠離泊紀錄。',
    license: licence,
  };
}

async function refresh() {
  // 四份資料均成功後才換檔，避免網站讀到半份資料或各港的不同批次。
  const snapshot = await collectPorts();
  const directory = new URL('../coast/data/', import.meta.url);
  await mkdir(directory, { recursive: true });
  const draft = new URL('ports.' + process.pid + '.tmp', directory);
  await writeFile(draft, JSON.stringify(snapshot, null, 2) + '\n');
  await rename(draft, new URL('ports.json', directory));
  for (const p of snapshot.ports) console.log(p.name, p.updatedAt, p.events.length + ' 筆客貨船靠離泊紀錄');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  refresh().catch((error) => {
    console.error('港口資料尚未更新。' + error.message);
    process.exitCode = 1;
  });
}
