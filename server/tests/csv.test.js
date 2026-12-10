const { parseCsv } = require('../src/utils/csv');

describe('CSV reader', () => {
  test('commas, quotes, doubled quotes and line breaks inside quotes', () => {
    const { rows } = parseCsv('a,b\r\n"x,y","say ""hi"""\r\n"line1\nline2",z\r\n');
    expect(rows).toEqual([['a', 'b'], ['x,y', 'say "hi"'], ['line1\nline2', 'z']]);
  });
  test('detects semicolon and tab separators', () => {
    expect(parseCsv('a;b;c\n1;2;3').delimiter).toBe(';');
    expect(parseCsv('a\tb\tc\n1\t2\t3').delimiter).toBe('\t');
  });
  test('skips blank lines and a BOM', () => {
    expect(parseCsv('\uFEFFa,b\n\n1,2\n\n').rows).toEqual([['a', 'b'], ['1', '2']]);
  });
});
