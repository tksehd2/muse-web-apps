// 入力・編集保存時にピリオド(.)基準で改行を挿入する（末尾ピリオド・既存改行・小数点/日付・連続ピリオドの分断は避ける）
export function formatNoteText(raw: string): string {
  const normalized = raw.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return '';

  return normalized.replace(
    /(\.+)([ \t]*)/g,
    (match, dots: string, spaces: string, offset: number, str: string) => {
      const prevChar = offset > 0 ? str[offset - 1]! : '';
      const afterIndex = offset + match.length;
      const nextChar = afterIndex < str.length ? str[afterIndex]! : '';

      // 末尾のピリオドには改行を入れない
      if (!nextChar) return dots;

      // 既に改行が続く場合は二重改行にせず直後の余分な空白のみ整える
      if (nextChar === '\n') return dots;

      // 数字に挟まれた単一ピリオド（3.14 / 2026.12.24 / 1.0.0 等）は分割しない
      if (
        dots.length === 1 &&
        spaces.length === 0 &&
        prevChar >= '0' &&
        prevChar <= '9' &&
        nextChar >= '0' &&
        nextChar <= '9'
      ) {
        return match;
      }

      return `${dots}\n`;
    },
  );
}
