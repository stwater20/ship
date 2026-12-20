import assert from 'node:assert/strict';
import test from 'node:test';
import { collectPorts, parsePortTime } from '../scripts/ports-feed.mjs';

const clock = () => Date.parse('2026-12-20T03:30:00Z');
const names = { KEL: '基隆港', KHH: '高雄港' };
const statuses = { 6: '進港', 7: '出港' };

function ship(port, feed, changes = {}) {
  const fields = {
    PORT: port,
    STATUS: statuses[feed],
    VISA_NO: 'private',
    VESSEL_CNAME: ' 海風 ',
    VESSEL_ENAME: 'STAR &amp; MOON',
    WHARF_NAME: 'private',
    PBG_NAME: 'private',
    SHIP_TYPE: 'B11',
    SHIP_TYPE_NAME: '全貨櫃船',
    ETA_DT: '2026/12/19 上午 07:00:00',
    ACT_PORT_DT: '2026/12/19 下午 06:40:00',
    LEAVE_DT: '2026/12/20 上午 10:10:00',
    BEFORE_PORT: 'TWKHH Kaohsiung Harbor‧高雄港',
    NEXT_PORT: 'VNTHO Thanh Hoa',
    IMO: '1234567',
    ...changes,
  };
  return (
    '<SHIP>' +
    Object.entries(fields)
      .map(([k, v]) => '<' + k + '>' + v + '</' + k + '>')
      .join('\r\n') +
    '</SHIP>'
  );
}
function envelope(port, feed, content) {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\r\n<OPEN_DATA>\r\n<DESCRIPTION>' +
    names[port] +
    '最近24小時船舶實際' +
    statuses[feed] +
    '時間</DESCRIPTION>\r\n<SHIPS>' +
    content +
    '</SHIPS>\r\n</OPEN_DATA>'
  );
}

// 不連網、不修改已發布的快照。測試只接受港務公司這四個公開 XML 網址。
const mock = (make) => async (url) => {
  const uri = new URL(url);
  assert.equal(uri.origin + uri.pathname, 'https://tpnet.twport.com.tw/IFAWeb/Reports/OpenData/GetOpenData');
  const port = uri.searchParams.get('port');
  const feed = uri.searchParams.get('type');
  assert.ok(names[port] && statuses[feed]);
  const response = make(port, feed);
  return response instanceof Response ? response : new Response(envelope(port, feed, response));
};

test('港口時間以臺灣本地時間解讀，區分正午、午夜與跨日', () => {
  assert.equal(parsePortTime('2026/12/20 上午 12:00:00'), Date.UTC(2026, 11, 19, 16));
  assert.equal(parsePortTime('2026/12/20 下午 12:03:04'), Date.UTC(2026, 11, 20, 4, 3, 4));
  assert.equal(parsePortTime('2024/2/29 23:59:59'), Date.UTC(2024, 1, 29, 15, 59, 59));
  for (const t of ['2026/02/29 09:00:00', '2026/10/20 下午 00:00:00', '2026/1/1 12:60:00', '']) {
    assert.throws(() => parsePortTime(t));
  }
});

test('依欄位選取實際靠妥與離泊時間，保留前後港、人類可讀船名與顯名授權', async () => {
  const snapshot = await collectPorts(
    mock((port, feed) => ship(port, feed)),
    clock,
  );
  assert.equal(snapshot.license, 'https://data.gov.tw/license');
  assert.match(
    snapshot.attribution,
    /臺灣港務股份有限公司.*2026.*基隆港.*高雄港.*政府資料開放授權條款第 1 版/,
  );
  assert.equal(snapshot.updatedAt, new Date(clock()).toISOString());
  assert.equal(JSON.stringify(snapshot).includes('private'), false);
  assert.deepEqual(
    snapshot.ports.map((p) => [p.code, p.source]),
    [
      ['KEL', 'https://data.gov.tw/dataset/17017'],
      ['KHH', 'https://data.gov.tw/dataset/16826'],
    ],
  );
  for (const p of snapshot.ports) {
    const common = { name: '海風', nameEn: 'STAR & MOON', type: '全貨櫃船', imo: '1234567' };
    assert.deepEqual(p.events, [
      { ...common, direction: 'departure', time: '2026-12-20T02:10:00.000Z', otherPort: 'Thanh Hoa' },
      { ...common, direction: 'arrival', time: '2026-12-19T10:40:00.000Z', otherPort: '高雄港' },
    ]);
  }
});

test('以 XML 宣告解碼 BIG5，不依賴 HTTP Content-Type', async () => {
  const read = mock((p, f) => {
    if (p !== 'KEL' || f !== '6') return '';
    const zh = (hex) => Buffer.from(hex, 'hex').toString('latin1');
    const xml =
      '<?xml version="1.0" encoding="BIG5"?><OPEN_DATA><DESCRIPTION>' +
      zh('b0f2b6a9b4e4b669b4e4') +
      '</DESCRIPTION><SHIPS><SHIP><PORT>KEL</PORT><STATUS>' +
      zh('b669b4e4') +
      '</STATUS><SHIP_TYPE>A11</SHIP_TYPE><SHIP_TYPE_NAME>' +
      zh('abc8b2ee') +
      '</SHIP_TYPE_NAME><VESSEL_CNAME>' +
      zh('a4a4b5d8') +
      '</VESSEL_CNAME><ACT_PORT_DT>2026/12/19 ' +
      zh('a455a4c8') +
      ' 06:00:00</ACT_PORT_DT></SHIP></SHIPS></OPEN_DATA>';
    return new Response(Buffer.from(xml, 'latin1'), { headers: { 'content-type': 'application/unkown' } });
  });
  const snapshot = await collectPorts(read, clock);
  assert.deepEqual(snapshot.ports[0].events, [
    {
      name: '中華',
      nameEn: '',
      type: '客船',
      imo: '',
      otherPort: '',
      time: '2026-12-19T10:00:00.000Z',
      direction: 'arrival',
    },
  ]);
  assert.deepEqual(snapshot.ports[1].events, []);
});

test('略過移泊、非客貨運、過期及未來事件，中文空缺時採英文名', async () => {
  const read = mock((p, f) =>
    f === '7'
      ? ''
      : [
          { STATUS: '移泊' },
          { SHIP_TYPE: 'X25', SHIP_TYPE_NAME: '公務船' },
          { SHIP_TYPE: 'E13', SHIP_TYPE_NAME: '巡邏船' },
          { SHIP_TYPE: 'B98', SHIP_TYPE_NAME: '運輸補給船' },
          { SHIP_TYPE: 'C41', SHIP_TYPE_NAME: '拖船' },
          { ACT_PORT_DT: '2026/12/19 上午 11:29:59' },
          { ACT_PORT_DT: '2026/12/20 上午 11:30:01' },
          {
            SHIP_TYPE: 'X21',
            SHIP_TYPE_NAME: '貨櫃輪(有導槽)',
            VESSEL_CNAME: ' ',
            VESSEL_ENAME: 'EAST&#32;BAY',
            IMO: ' - ',
          },
        ]
          .map((fields) => ship(p, f, fields))
          .join(''),
  );
  const snapshot = await collectPorts(read, clock);
  for (const p of snapshot.ports) {
    assert.equal(p.events.length, 1);
    assert.equal(p.events[0].name, 'EAST BAY');
    assert.equal(p.events[0].imo, '');
  }
});

test('單一來源連線或格式錯誤時不產生不完整的快照', async () => {
  for (const invalid of [
    new Response('maintenance', { status: 503 }),
    new Response('<html>暫停服務</html>'),
    new Response(envelope('KEL', '7', '')),
    new Response(envelope('KHH', '7', '').slice(0, -5)),
    ship('KHH', '7', { PORT: 'KEL' }),
    ship('KHH', '7', { LEAVE_DT: '' }),
    ship('KHH', '7', { LEAVE_DT: '2025/12/19 上午 11:30:00' }),
    ship('KHH', '7').replace('</SHIP>', ''),
  ]) {
    const read = mock((p, f) => (p === 'KHH' && f === '7' ? invalid : ship(p, f)));
    await assert.rejects(collectPorts(read, clock), /高雄港出港/);
  }
});
