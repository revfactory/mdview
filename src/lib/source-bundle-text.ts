export function safeLabel(name: string) {
  return Array.from(name.slice(0, 512).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ')).slice(0, 120)
    .join('').trim() || '이름 없는 파일';
}

export function fenceFor(text: string) {
  let ticks = 0, tildes = 0;
  for (const match of text.matchAll(/`+|~+/g)) {
    if (match[0][0] === '`') ticks = Math.max(ticks, match[0].length);
    else tildes = Math.max(tildes, match[0].length);
  }
  return (ticks <= tildes ? '`' : '~').repeat(Math.max(3, Math.min(ticks, tildes) + 1));
}
