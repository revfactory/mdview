// Public, synthetic rows. Exercise quoted commas and leading zeros without
// using or changing the visitor's input.
export const delimitedXlsxExample = {
  ko: '품목 코드,품목,비고\r\n00123,"용지, A4",\r\n00456,노트,"첫 줄\n둘째 줄"',
  en: 'Item code,Item,Note\r\n00123,"Paper, A4",\r\n00456,Notebook,"Line one\nLine two"',
} as const;
