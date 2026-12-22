/* Builds an .xlsx copy of the workbook's "All Movies" sheet, with the same columns and formulas.
   No libraries: an .xlsx file is a zip of XML files, stored here without compression.
   Works in the browser (window.MovieXlsx) and in Node (module.exports) so it can be tested. */
(function (root) {
  'use strict';

  const HEADERS = ['Title', 'Rewatchability', 'Movie Quality', 'Average', 'Rounded New', 'Runtime (mins)', 'Year', 'Genres',
    'Release Date', 'Directors', 'IMDb Rating', 'Rank', 'Me vs IMDB', 'Your Rating'];
  const S = { plain: 0, head: 1, date: 2, whole: 3 };

  const xml = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colName = i => String.fromCharCode(65 + i);
  const serial = iso => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86400000);
  const same = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) < 0.001);

  // A cell is null, a value, or { v, f, s }: cached value, formula, style
  function cellXml(ref, cell) {
    if (cell == null || cell === '') return '';
    const c = typeof cell === 'object' ? cell : { v: cell };
    if (c.v == null && !c.f) return '';
    const s = c.s ? ` s="${c.s}"` : '';
    if (c.f) {
      const str = typeof c.v === 'string';
      return `<c r="${ref}"${s}${str ? ' t="str"' : ''}><f>${xml(c.f)}</f><v>${xml(c.v ?? '')}</v></c>`;
    }
    if (typeof c.v === 'number') return `<c r="${ref}"${s}><v>${c.v}</v></c>`;
    return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xml(c.v)}</t></is></c>`;
  }

  function sheetXml(rows, widths) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` +
      `<sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((c, j) => cellXml(colName(j) + (i + 1), c)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  }

  // Films that belong in the sheet: everything already there, plus anything rated on the site.
  // Highest average first, ties in the workbook's own order, unrated films at the bottom.
  function sheetFilms(movies) {
    const row = m => (m.wb ? m.wb.row : 1e9);
    return movies.filter(m => m.wb || m.avg != null)
      .sort((a, b) => ((b.avg ?? -1) - (a.avg ?? -1)) || (row(a) - row(b)) || a.title.localeCompare(b.title));
  }

  function allMoviesRows(films) {
    // The Top 100 tab looks films up by exact title, so two films may not share one
    const used = new Set(films.filter(m => m.wb).map(m => String(m.wb.title ?? m.title).toLowerCase()));
    const titleOf = m => {
      if (m.wb) return m.wb.title ?? m.title;
      const t = used.has(m.title.toLowerCase()) && m.year ? `${m.title} (${m.year})` : m.title;
      used.add(t.toLowerCase());
      return t;
    };
    const rows = [[...HEADERS.map(v => ({ v, s: S.head }))]];
    films.forEach((m, i) => {
      const n = i + 2;
      const rated = m.avg != null;
      const wrap = f => (rated ? f : `IFERROR(${f},"")`);
      const mine = m.wb ? m.wb.mine ?? null : null;
      const tier = rated ? m.tier : '';
      rows.push([
        titleOf(m),
        m.rewatch,
        m.quality,
        { f: wrap(`AVERAGE(B${n}:C${n})`), v: rated ? m.avg : '' },
        { f: wrap(`ROUND(D${n},0)`), v: tier },
        m.runtime,
        m.year,
        (m.genresText ?? (m.genres || []).join(', ')) || null,
        m.wb && m.wb.released ? { v: serial(m.wb.released), s: S.date } : null,
        (m.directors || []).join(', ') || null,
        m.imdb,
        { f: wrap(`_xlfn.RANK.EQ(D${n},D:D)`), v: rated ? m.rank : '', s: S.whole },
        m.imdb == null ? null : { f: wrap(`D${n}-K${n}`), v: rated ? Math.round((m.avg - m.imdb) * 100) / 100 : '' },
        mine,
        { f: wrap(`IF(E${n}=N${n},"","NO")`), v: rated && tier !== mine ? 'NO' : '' },
      ]);
    });
    return rows;
  }

  // What the site has that the workbook did not have at the last rebuild
  function changes(films) {
    return films.map(m => {
      const r = m.wb ? m.wb.r ?? null : null, q = m.wb ? m.wb.q ?? null : null;
      if (m.wb && same(m.rewatch, r) && same(m.quality, q)) return null;
      const kind = !m.wb ? 'New film' : m.avg == null ? 'Rating removed' : r == null ? 'New rating' : 'Changed rating';
      return { m, kind, r, q };
    }).filter(Boolean);
  }

  function changeRows(films) {
    const head = ['Change', 'Title', 'Year', 'Rewatchability', 'Movie Quality', 'Average', 'Workbook Rewatchability', 'Workbook Quality'];
    return [head.map(v => ({ v, s: S.head })),
      ...changes(films).map(({ m, kind, r, q }) => [kind, m.title, m.year, m.rewatch, m.quality, m.avg, r, q])];
  }

  const CRC = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  function crc32(b) {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function zip(files) {
    const enc = new TextEncoder();
    const parts = [], dir = [];
    let offset = 0;
    const header = (sig, len, fill) => {
      const b = new Uint8Array(len), v = new DataView(b.buffer);
      v.setUint32(0, sig, true); fill(v);
      return b;
    };
    for (const [name, text] of files) {
      const n = enc.encode(name), data = enc.encode(text), crc = crc32(data);
      const common = (v, o) => {
        v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 8, 0x21, true);
        v.setUint32(o + 10, crc, true); v.setUint32(o + 14, data.length, true); v.setUint32(o + 18, data.length, true);
        v.setUint16(o + 22, n.length, true);
      };
      parts.push(header(0x04034b50, 30, v => common(v, 4)), n, data);
      const at = offset;
      dir.push(header(0x02014b50, 46, v => { v.setUint16(4, 20, true); common(v, 6); v.setUint32(42, at, true); }), n);
      offset += 30 + n.length + data.length;
    }
    const size = dir.reduce((s, b) => s + b.length, 0);
    const end = header(0x06054b50, 22, v => {
      v.setUint16(8, files.length, true); v.setUint16(10, files.length, true);
      v.setUint32(12, size, true); v.setUint32(16, offset, true);
    });
    const out = new Uint8Array(offset + size + 22);
    let p = 0;
    for (const b of [...parts, ...dir, end]) { out.set(b, p); p += b.length; }
    return out;
  }

  function build(movies) {
    const films = sheetFilms(movies);
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
    return zip([
      ['[Content_Types].xml', `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${ct}.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${ct}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}.styles+xml"/></Types>`],
      ['_rels/.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${X}<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="All Movies" sheetId="1" r:id="rId1"/><sheet name="Changes" sheetId="2" r:id="rId2"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `${X}<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`],
      ['xl/worksheets/sheet1.xml', sheetXml(allMoviesRows(films), [44, 14, 13, 9, 13, 14, 7, 34, 13, 26, 11, 8, 11, 11, 6])],
      ['xl/worksheets/sheet2.xml', sheetXml(changeRows(films), [16, 44, 7, 14, 13, 9, 24, 17])],
    ]);
  }

  const api = { build, sheetFilms, changes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MovieXlsx = api;
})(typeof window !== 'undefined' ? window : globalThis);
