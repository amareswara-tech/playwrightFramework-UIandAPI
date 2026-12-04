import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import * as fs from 'fs';

/**
 * Load an .xlsx workbook while accommodating XML namespace prefixes emitted by
 * some spreadsheet editors. ExcelJS expects unprefixed OOXML element names.
 * The workbook is normalized in memory; the source file is not changed here.
 */
export async function readWorkbook(workbook: ExcelJS.Workbook, filePath: string): Promise<void> {
  const source = fs.readFileSync(filePath);
  const archive = await JSZip.loadAsync(source);

  for (const fileName of Object.keys(archive.files)) {
    if (!fileName.endsWith('.xml') && !fileName.endsWith('.rels')) continue;

    const file = archive.file(fileName);
    if (!file) continue;

    let xml = await file.async('string');
    xml = xml.replace(/^\uFEFF/, '').replace(/<(\/?)x:/g, '<$1');
    archive.file(fileName, xml);
  }

  const normalized = await archive.generateAsync({ type: 'nodebuffer' });
  type ExcelJsBuffer = Parameters<typeof workbook.xlsx.load>[0];
  await workbook.xlsx.load(normalized as unknown as ExcelJsBuffer);
}
