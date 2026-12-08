// 「漢字(よみ)」と「数字＋漢字(よみ)」に対応。普通の補足には全角の括弧を使える。
const YOMIGANA = /([0-9]*\p{Script=Han}+)\(([\p{Script=Hiragana}ー]+)\)/gu;
const MINUTE_READINGS = [
  'れいふん', 'いっぷん', 'にふん', 'さんぷん', 'よんぷん', 'ごふん', 'ろっぷん', 'ななふん',
  'はっぷん', 'きゅうふん', 'じゅっぷん', 'じゅういっぷん', 'じゅうにふん', 'じゅうさんぷん', 'じゅうよんぷん', 'じゅうごふん',
];

export function parseDialogue(source) {
  const parts = [];
  let end = 0;
  for (const match of source.matchAll(YOMIGANA)) {
    if (match.index > end) parts.push(source.slice(end, match.index));
    parts.push({ base: match[1], reading: match[2] });
    end = match.index + match[0].length;
  }
  if (end < source.length) parts.push(source.slice(end));
  return parts;
}

export function dialogueLabel(parts, useReading = false) {
  return parts.map(part => typeof part === 'string' ? part : useReading ? part.reading : part.base).join('');
}

export function closedChestDialogue(remainingMs) {
  const minutes = Math.ceil(remainingMs / 60_000);
  // 通常は一～十五分。時計のずれなどで範囲を超える場合も「分」に読みを付ける。
  const reading = MINUTE_READINGS[minutes];
  const suffix = [0, 1, 3, 4, 6, 8].includes(minutes % 10) ? 'ぷん' : 'ふん';
  const time = reading ? `${minutes}分(${reading})` : `${minutes} 分(${suffix})`;
  return {
    name: '宝箱(たからばこ)',
    lines: [`からっぽ。あと ${time}ほどでもう一度(いちど)開(あ)けられるよ。`],
    cursor: 0,
  };
}
