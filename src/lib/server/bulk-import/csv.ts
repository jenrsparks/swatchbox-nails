export type CsvRow = Record<string, string>;

export const CSV_HEADERS = [
  'name',
  'brand',
  'type',
  'nail_care_type',
  'inventory_id',
  'product_url',
  'collection',
  'product_line',
  'color',
  'magnetic',
  'inclusion_types',
  'opacity',
  'effects',
  'notes'
] as const;

export interface ParsedCsv {
  headers: string[];
  rows: CsvRow[];
}

export function parseCsv(text: string): ParsedCsv {
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      if (field.length === 0) quoted = true;
      else field += char;
    } else if (char === ',') {
      record.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      record.push(field);
      field = '';
      if (record.some((value) => value.trim() !== '') || record.length > 1) records.push(record);
      record = [];
      if (char === '\r' && text[i + 1] === '\n') i++;
    } else {
      field += char;
    }
  }

  if (quoted) throw new Error('The CSV contains an unterminated quoted field.');
  if (field.length || record.length) {
    record.push(field);
    if (record.some((value) => value.trim() !== '')) records.push(record);
  }
  if (!records.length) throw new Error('The CSV is empty.');

  const headers = records[0].map((header, index) =>
    index === 0 ? header.replace(/^\uFEFF/, '').trim() : header.trim()
  );
  if (headers.some((header) => !header)) throw new Error('Every CSV header must have a name.');

  const duplicateHeaders = headers.filter((header, index) => headers.indexOf(header) !== index);
  if (duplicateHeaders.length) throw new Error(`Duplicate CSV header: ${duplicateHeaders[0]}.`);

  const unknownHeaders = headers.filter((header) => !(CSV_HEADERS as readonly string[]).includes(header));
  if (unknownHeaders.length) throw new Error(`Unknown CSV header: ${unknownHeaders[0]}.`);

  for (const required of ['name', 'brand', 'type']) {
    if (!headers.includes(required)) throw new Error(`Missing required CSV header: ${required}.`);
  }

  const rows = records.slice(1).map((recordValues) => {
    const row: CsvRow = {};
    for (let i = 0; i < headers.length; i++) row[headers[i]] = (recordValues[i] ?? '').trim();
    return row;
  });
  if (!rows.length) throw new Error('The CSV has headers but no inventory records.');
  return { headers, rows };
}
