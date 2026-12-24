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


// 核心名詞の強調: 助詞パターンで候補を拾い、繰り返し登場する名詞を優先して
// その出現位置を返す。候補がなければ null（呼び出し側で先頭文字強調にフォールバック）。
// レンダリング時に判定するが、正規表現で文字列を一度走査するだけなので負荷は無視できる。
// スクロール中の再判定は、行DOMが再利用されるため発生しない。

const JOSA = [
  '에서', '으로', '에게', '한테', '까지', '부터', '이랑', '랑',
  '은', '는', '이', '가', '을', '를', '에', '의', '도', '만', '와', '과', '로',
];

// 時間・指示など核心になりにくい語は除外する
const STOPWORDS = new Set([
  '오늘', '내일', '어제', '이제', '시간', '이번', '다음', '그냥', '정말',
  '이거', '그거', '저거', '이걸', '그걸', '거기', '때', '것', '거',
  '나', '너', '우리', '저', '나중', '제대', '두시간', '십분', '이틀', '여기', '무엇이든',
]);

// 動詞語幹が助詞と重なるパターンを除外する（만드는/지원하는/받은 等）
const VERB_STEM_END = /(하|되|받|만들|지원|생각|노력|시작|끝나|가|오|보|알|모르|있|없|같|싶|주|먹|자|일어나|들어가|나오|올렸는데|때문|뒤)$/;

export interface KeyNoun {
  word: string;
  index: number;
}

export function findKeyNoun(text: string): KeyNoun | null {
  const candidates: KeyNoun[] = [];
  const wordRe = /[가-힣a-zA-Z][가-힣a-zA-Z0-9]*/g;
  let m: RegExpExecArray | null;
  while ((m = wordRe.exec(text)) !== null) {
    const word = m[0];
    for (const josa of JOSA) {
      if (word.length > josa.length && word.endsWith(josa)) {
        const stem = word.slice(0, -josa.length);
        if (stem.length < 1) break;
        if (STOPWORDS.has(stem)) break;
        if (VERB_STEM_END.test(stem)) break;
        candidates.push({ word: stem, index: m.index });
        break;
      }
    }
  }
  if (candidates.length === 0) return null;

  // 繰り返し登場する候補を優先する（同数なら最初の出現）
  const counts = new Map<string, number>();
  for (const c of candidates) counts.set(c.word, (counts.get(c.word) ?? 0) + 1);
  let best = candidates[0]!;
  for (const c of candidates) {
    if ((counts.get(c.word) ?? 0) > (counts.get(best.word) ?? 0)) best = c;
  }
  return best;
}
