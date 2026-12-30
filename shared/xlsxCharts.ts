// Chèn biểu đồ Excel thật vào file do exceljs tạo (exceljs không có biểu đồ): thêm drawing + chart vào gói zip.
import type JSZip from 'jszip';

export interface XlsxSeries { name: string; ref: string; color: string; values: (number | null)[]; bold?: boolean }
export interface XlsxChart {
  /** Thứ tự sheet trong file, từ 1. */
  sheet: number;
  kind: 'line' | 'bar';
  title: string;
  /** Ô góc trên trái và góc dưới phải, đếm từ 0. */
  from: [col: number, row: number];
  to: [col: number, row: number];
  catRef: string;
  cats: string[];
  series: XlsxSeries[];
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const C = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';

const text = (size: number, bold = false) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${size}" b="${bold ? 1 : 0}"/></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`;

function chartXml(c: XlsxChart): string {
  const cat = `<c:cat><c:strRef><c:f>${esc(c.catRef)}</c:f><c:strCache><c:ptCount val="${c.cats.length}"/>${c.cats.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(v)}</c:v></c:pt>`).join('')}</c:strCache></c:strRef></c:cat>`;
  const ser = c.series.map((s, i) => {
    const line = `<a:ln w="${s.bold ? 34925 : 22225}"><a:solidFill><a:srgbClr val="${s.color}"/></a:solidFill></a:ln>`;
    const shape = c.kind === 'line'
      ? `<c:spPr>${line}</c:spPr><c:marker><c:symbol val="circle"/><c:size val="5"/><c:spPr><a:solidFill><a:srgbClr val="${s.color}"/></a:solidFill></c:spPr></c:marker>`
      : `<c:spPr><a:solidFill><a:srgbClr val="${s.color}"/></a:solidFill></c:spPr><c:invertIfNegative val="0"/>`;
    // Biểu đồ đường chỉ ghi số cho đường tổng, không thì chữ đè nhau.
    const show = c.kind === 'bar' || s.bold;
    const labels = `<c:dLbls>${show ? `<c:numFmt formatCode="0.0%" sourceLinked="0"/><c:spPr><a:noFill/></c:spPr>${text(800, s.bold)}<c:dLblPos val="${c.kind === 'line' ? 't' : 'outEnd'}"/>` : ''}<c:showLegendKey val="0"/><c:showVal val="${show ? 1 : 0}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>`;
    const val = `<c:val><c:numRef><c:f>${esc(s.ref)}</c:f><c:numCache><c:formatCode>0.0%</c:formatCode><c:ptCount val="${s.values.length}"/>${s.values.map((v, k) => (v === null ? '' : `<c:pt idx="${k}"><c:v>${v}</c:v></c:pt>`)).join('')}</c:numCache></c:numRef></c:val>`;
    return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${esc(s.name)}</c:v></c:tx>${shape}${labels}${cat}${val}${c.kind === 'line' ? '<c:smooth val="0"/>' : ''}</c:ser>`;
  }).join('');
  const plot = c.kind === 'line'
    ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}<c:marker val="1"/><c:axId val="111"/><c:axId val="222"/></c:lineChart>`
    : `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${ser}<c:gapWidth val="60"/><c:axId val="111"/><c:axId val="222"/></c:barChart>`;
  return `${HEAD}<c:chartSpace xmlns:c="${C}" xmlns:a="${A}" xmlns:r="${R}"><c:roundedCorners val="0"/><c:chart>`
    + `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="en-US" sz="1200" b="1"/><a:t>${esc(c.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`
    + `<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}`
    + `<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>${text(900)}<c:crossAx val="222"/><c:crosses val="autoZero"/></c:catAx>`
    + `<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="D9E2EC"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="0%" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>${text(900)}<c:crossAx val="111"/><c:crosses val="autoZero"/></c:valAx>`
    + `</c:plotArea><c:legend><c:legendPos val="b"/><c:overlay val="0"/>${text(900)}</c:legend><c:plotVisOnly val="0"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
}

/** Sheet nhận biểu đồ không được có sẵn hình, liên kết hay ghi chú (exceljs chưa tạo drawing cho sheet đó). */
export async function addXlsxCharts(zip: JSZip, charts: readonly XlsxChart[]): Promise<void> {
  const types: string[] = [];
  let n = 0;
  for (const sheet of [...new Set(charts.map((c) => c.sheet))]) {
    const path = `xl/worksheets/sheet${sheet}.xml`, rels = `xl/worksheets/_rels/sheet${sheet}.xml.rels`;
    const xml = await zip.file(path)?.async('string');
    if (!xml || zip.file(rels)) throw new Error(`Không chèn được biểu đồ vào sheet ${sheet}`);
    zip.file(path, xml.replace('</worksheet>', `<drawing xmlns:r="${R}" r:id="rId1"/></worksheet>`));
    zip.file(rels, `${HEAD}<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${R}/drawing" Target="../drawings/drawing${sheet}.xml"/></Relationships>`);
    const own = charts.filter((c) => c.sheet === sheet).map((c) => ({ c, id: ++n }));
    const point = (tag: string, [col, row]: [number, number]) => `<xdr:${tag}><xdr:col>${col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:${tag}>`;
    zip.file(`xl/drawings/drawing${sheet}.xml`, `${HEAD}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="${A}">${own.map(({ c, id }, i) =>
      `<xdr:twoCellAnchor>${point('from', c.from)}${point('to', c.to)}<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Chart ${id}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${C}"><c:chart xmlns:c="${C}" xmlns:r="${R}" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`).join('')}</xdr:wsDr>`);
    zip.file(`xl/drawings/_rels/drawing${sheet}.xml.rels`, `${HEAD}<Relationships xmlns="${PKG}">${own.map(({ id }, i) => `<Relationship Id="rId${i + 1}" Type="${R}/chart" Target="../charts/chart${id}.xml"/>`).join('')}</Relationships>`);
    types.push(`<Override PartName="/xl/drawings/drawing${sheet}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
    for (const { c, id } of own) {
      zip.file(`xl/charts/chart${id}.xml`, chartXml(c));
      types.push(`<Override PartName="/xl/charts/chart${id}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`);
    }
  }
  const ct = await zip.file('[Content_Types].xml')!.async('string');
  zip.file('[Content_Types].xml', ct.replace('</Types>', `${types.join('')}</Types>`));
}
