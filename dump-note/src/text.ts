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


// 核心名詞の強調: 助詞・パッチム呼応・用言除外・連体修飾ハブ重み付けで
// 文の視線アンカーとなる名詞の位置を返す。候補がなければ null（先頭文字強調へフォールバック）。
// レンダリング時に同期実行されるが、軽量な文字列走査のみなので描画負荷は無視できる。

type BatchimKind = 'none' | 'rieul' | 'other' | 'non-hangul';
type BatchimReq = 'any' | 'yes' | 'no' | 'no-or-rieul' | 'yes-not-rieul';

interface JosaRule {
  readonly suffix: string;
  readonly batchim: BatchimReq;
  readonly weight: number;
  readonly minLen: number;
  readonly blockStem?: RegExp;
}

function getBatchim(ch: string): BatchimKind {
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const jong = (code - 0xac00) % 28;
    if (jong === 0) return 'none';
    if (jong === 8) return 'rieul';
    return 'other';
  }
  return 'non-hangul';
}

function batchimMatches(req: BatchimReq, kind: BatchimKind): boolean {
  if (req === 'any' || kind === 'non-hangul') return true;
  if (req === 'yes') return kind === 'other' || kind === 'rieul';
  if (req === 'no') return kind === 'none';
  if (req === 'no-or-rieul') return kind === 'none' || kind === 'rieul';
  return kind === 'other';
}

// 最長一致で複合・口語縮約助詞から先に判定する
const JOSA_RULES: readonly JosaRule[] = [
  { suffix: '에서는', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '에서도', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '에서만', batchim: 'any', weight: 2.6, minLen: 1 },
  { suffix: '에서의', batchim: 'any', weight: 1.8, minLen: 1 },
  { suffix: '으로는', batchim: 'yes-not-rieul', weight: 2.4, minLen: 1 },
  { suffix: '으로도', batchim: 'yes-not-rieul', weight: 2.4, minLen: 1 },
  { suffix: '으로만', batchim: 'yes-not-rieul', weight: 2.6, minLen: 1 },
  { suffix: '에게는', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '에게도', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '한테는', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '한테도', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '까지는', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '까지도', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '부터는', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '부터도', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '만으로', batchim: 'any', weight: 2.6, minLen: 1 },
  { suffix: '이라도', batchim: 'yes', weight: 2.6, minLen: 2 },
  { suffix: '이라고', batchim: 'yes', weight: 3.2, minLen: 2 },
  { suffix: '이라면', batchim: 'yes', weight: 2.0, minLen: 2 },
  { suffix: '이라서', batchim: 'yes', weight: 2.0, minLen: 2 },
  { suffix: '이니까', batchim: 'yes', weight: 2.0, minLen: 2 },
  { suffix: '이에요', batchim: 'yes', weight: 3.4, minLen: 2 },
  { suffix: '이었다', batchim: 'yes', weight: 3.4, minLen: 2 },
  { suffix: '에서', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '에선', batchim: 'any', weight: 2.5, minLen: 1 },
  { suffix: '으로', batchim: 'yes-not-rieul', weight: 2.4, minLen: 1 },
  { suffix: '에게', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '한테', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '한텐', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '까지', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '까진', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '부터', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '부턴', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '이랑', batchim: 'yes', weight: 2.8, minLen: 1 },
  { suffix: '에는', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '에도', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '에만', batchim: 'any', weight: 2.7, minLen: 1 },
  { suffix: '로는', batchim: 'no-or-rieul', weight: 2.4, minLen: 1 },
  { suffix: '로도', batchim: 'no-or-rieul', weight: 2.4, minLen: 1 },
  { suffix: '로만', batchim: 'no-or-rieul', weight: 2.6, minLen: 1 },
  { suffix: '와는', batchim: 'no', weight: 2.6, minLen: 1 },
  { suffix: '과는', batchim: 'yes', weight: 2.6, minLen: 1 },
  { suffix: '만을', batchim: 'any', weight: 3.8, minLen: 1 },
  { suffix: '만이', batchim: 'any', weight: 3.5, minLen: 1 },
  { suffix: '만은', batchim: 'any', weight: 3.5, minLen: 1 },
  { suffix: '처럼', batchim: 'any', weight: 2.8, minLen: 1 },
  {
    suffix: '보다',
    batchim: 'any',
    weight: 2.6,
    minLen: 2,
    blockStem: /(해|봐|가|와|서|어|아|여|줘|돼|나|내|들|보|먹|알|물어|들어|찾아|물)$/,
  },
  { suffix: '만큼', batchim: 'any', weight: 2.4, minLen: 2 },
  { suffix: '밖에', batchim: 'any', weight: 2.4, minLen: 2 },
  { suffix: '조차', batchim: 'any', weight: 2.8, minLen: 2 },
  { suffix: '마저', batchim: 'any', weight: 2.8, minLen: 2 },
  { suffix: '마다', batchim: 'any', weight: 2.2, minLen: 2 },
  { suffix: '끼리', batchim: 'any', weight: 2.4, minLen: 2 },
  { suffix: '께서', batchim: 'any', weight: 3.2, minLen: 1 },
  { suffix: '이나', batchim: 'yes', weight: 2.9, minLen: 2 },
  {
    suffix: '라도',
    batchim: 'no',
    weight: 2.5,
    minLen: 2,
    blockStem: /(더라|으라|하|가|오|보|주|되|해|봐|줘|돼|아|어|여)$/,
  },
  {
    suffix: '라고',
    batchim: 'no',
    weight: 3.2,
    minLen: 2,
    blockStem: /(하|해|보|봐|주|줘|되|돼|으|가|오|나|내|지|시|말|먹|읽|쓰|받)$/,
  },
  {
    suffix: '이다',
    batchim: 'yes',
    weight: 3.4,
    minLen: 2,
    blockStem: /(움직|반짝|망설|속삭|끄덕|들썩|꿈틀|흔들|깜빡|번쩍|출렁)$/,
  },
  {
    suffix: '였다',
    batchim: 'no',
    weight: 3.4,
    minLen: 2,
    blockStem: /(하|되|보|오|가|주|지|시|기|리|니|히|치|피|키|티|미|비|위|이)$/,
  },
  { suffix: '예요', batchim: 'no', weight: 3.4, minLen: 2 },
  { suffix: '을', batchim: 'yes', weight: 4.2, minLen: 1 },
  { suffix: '를', batchim: 'no', weight: 4.2, minLen: 1 },
  { suffix: '은', batchim: 'yes', weight: 3.8, minLen: 1 },
  { suffix: '는', batchim: 'no', weight: 3.8, minLen: 1 },
  { suffix: '이', batchim: 'yes', weight: 3.5, minLen: 1 },
  { suffix: '가', batchim: 'no', weight: 3.5, minLen: 1 },
  { suffix: '랑', batchim: 'no', weight: 2.8, minLen: 1 },
  { suffix: '와', batchim: 'no', weight: 2.8, minLen: 1 },
  { suffix: '과', batchim: 'yes', weight: 2.8, minLen: 1 },
  { suffix: '도', batchim: 'any', weight: 2.7, minLen: 1 },
  { suffix: '만', batchim: 'any', weight: 2.8, minLen: 1 },
  { suffix: '로', batchim: 'no-or-rieul', weight: 2.4, minLen: 1 },
  { suffix: '에', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '엔', batchim: 'any', weight: 2.4, minLen: 1 },
  { suffix: '의', batchim: 'any', weight: 1.4, minLen: 1 },
];

const JOSA_BY_SUFFIX = new Map<string, JosaRule>(JOSA_RULES.map((r) => [r.suffix, r]));

// 末尾音節が1文字助詞と重なる自立名詞は分割しない
const INTACT_NOUNS = new Set([
  '결과', '성과', '통과', '전과', '분과', '학과', '문과', '이과', '내과', '외과', '치과', '안과', '약과', '교과', '백과', '일과', '경과', '인과',
  '고양이', '종이', '어린이', '오이', '놀이', '먹이', '깊이', '높이', '길이',
  '온도', '속도', '정도', '태도', '지도', '기도', '시도', '제도', '각도', '강도', '밀도', '복도', '포도', '파도',
  '회의', '주의', '정의', '동의', '합의', '강의', '문의', '논의', '편의', '선의', '악의', '호의',
  '불만', '교만', '오만', '자만', '비만', '미만',
  '도로', '회로', '피로', '위로', '휴가', '추가', '참가', '물가', '단가', '작가', '국가', '평가', '증가', '불가', '인가',
  '사이다', '라이다',
]);

// 指示詞・副詞・依存名詞など強調対象にしない機能語
const HARD_STOPWORDS = new Set([
  '오늘', '내일', '어제', '모레', '이제', '이젠', '지금', '방금', '아까', '나중', '이전', '이후', '예전', '옛날',
  '이번', '다음', '저번', '요번', '매번', '항상', '자주', '가끔', '잠깐', '잠시', '동안', '한동안', '오랫동안', '그동안',
  '언젠가', '언제', '언제든지', '시간', '순간', '그때', '이때', '저때', '때', '때문', '덕분', '대신', '탓',
  '이거', '그거', '저거', '이것', '그것', '저것', '이걸', '그걸', '저걸', '이게', '그게', '저게', '이건', '그건', '저건',
  '여기', '거기', '저기', '어디', '어디든', '무엇', '무엇이든', '뭐', '뭔가', '아무', '아무것', '아무도', '누구', '누군가',
  '나', '너', '우리', '저', '자기', '자신', '본인', '그녀', '그분', '이쪽', '그쪽', '저쪽', '모두', '다들', '서로',
  '것', '거', '건', '게', '걸', '수', '줄', '뿐', '채', '터', '듯', '법', '셈', '바', '리', '척', '지', '데', '곳',
  '그냥', '정말', '진짜', '완전', '너무', '아주', '매우', '엄청', '되게', '제법', '살짝', '조금', '많이', '훨씬', '더욱',
  '역시', '물론', '아마', '혹시', '일단', '우선', '결국', '원래', '갑자기', '드디어', '맨날', '사실', '다시', '계속', '자꾸',
  '점점', '슬슬', '대충', '얼른', '빨리', '천천히', '따로', '바로', '스스로', '제대로', '제대', '별로', '주로', '홀로', '함부로',
  '그대로', '이대로', '절대로', '실제로', '정말로', '진짜로', '아직', '이미', '벌써', '아직도', '적어도', '그래도', '그런데도',
  '하지만', '그렇지만', '그치만', '다만', '오랜만', '얼마만', '간만', '어떻게', '어떻게든', '이렇게', '그렇게', '저렇게',
  '이런', '그런', '저런', '어떤', '무슨', '어느', '모든', '다른', '같은', '새로운', '많은', '좋은', '작은', '큰', '높은',
  '이딴걸', '이딴', '그딴', '한번', '두번', '세번', '하나', '둘', '셋',
  '이틀', '사흘', '나흘', '며칠', '하루', '두시간', '세시간', '십분', '오분', '일분', '몇분', '몇시간',
  '이유', '가지', '만큼', '대로', '위해', '통해', '대해', '관해', '따라', '야호', '아이구', '에휴',
]);

// 時間・場所などの背景語や汎用動作語は除外せず優先度だけ下げる
const LOW_PRIORITY_NOUNS = new Set([
  '아침', '점심', '저녁', '밤', '새벽', '낮', '오전', '오후', '주말', '평일',
  '올해', '작년', '내년', '일년', '이번주', '다음주', '지난주', '마지막날', '첫날', '다음날', '전날', '그날',
  '회사', '집', '학교', '사무실', '근처', '출근', '퇴근', '퇴근길', '출근길',
  '이름', '내용', '부분', '기능', '느낌', '기분', '상황', '상태',
  '경우', '정도', '수준', '기준', '마음', '사람', '친구', '앱', '일', '말', '날', '쪽', '편',
  '중', '간', '번', '개', '명', '분', '차', '회', '전', '후', '뒤', '앞', '위', '아래', '옆', '안', '밖', '속',
  '끝', '시작', '처음', '마지막', '절반', '추가', '나머지', '전체', '대부분', '일부', '혼자',
  '제한', '제약', '표시', '동작', '사용', '확인', '정리', '해결', '진행', '완료', '준비', '파악',
  '결정', '선택', '판단', '고민', '유지', '반복', '발견', '포함', '제외', '반영', '대응',
  '도전', '변경', '수정', '개선', '적용', '복원', '판정', '처리', '요약', '저장', '지원', '이해', '노력', '고생', '성공', '실패',
  '문장', '기록', '모습',
]);

const VAGUE_PREFIX_RE = /^(이런저런|이러저러|그저그런|아무런|어떠한|별다른|별별)/;
const TIME_EXPR_RE = /^((\d+|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|십|이십|삼십|일|이|삼|사|오|몇)(초|분|시간|일|주|달|개월|년|번|회|개|명|차|살)(뒤|후|전|동안|만|째)?|.+동안|.+때문|.+일때)$/;

// 助詞別の用言活用・副詞語幹フィルタ（ㄹ脱落の 만드는→만드 等も含む）
const ADNOMINAL_EUN_STEMS = /^(좋|많|작|크|높|깊|넓|짧|같|낮|밝|맑|젊|검|붉|낡|굵|얇|좁|굳|젖|늦|맞|잦|먹|받|읽|찾|잡|남|얻|앉|입|신|씻|닫|웃|넣|붙|찍|듣|걷|믿|묻|엮|접|꺾|묶|막|겪|죽|썩|깎|볶|섞|닦|찢|뺏|잊|있|없|않|싶|싫|괜찮|귀찮|반갑|고맙|어렵|쉽|무겁|가볍|뜨겁|차갑|즐겁|무섭|부드럽|더럽|아름답|새롭|외롭|괴롭|어린|적|멀|길|덜|살|알|팔|갈|열|불|물|풀|놀|울|돌|밀|들|끌|쓸|걸|털|떨|벌|얼|절|줄|굴|뚫|흐르|다르|빠르|느리|고르|모르|오르|바르|마르|자르|누르|부르|지르)$/;
const ADNOMINAL_NEUN_END = /(하|되|시키|받|있|없|않|같|싶|모르|만드|흔드|떠드|힘드|머무|베푸|지나|사라지|바뀌|떨어지|커지|작아지|좋아지|나빠지|어려워지|쉬워지|생기|느끼|지키|바꾸|보내|올리|내리|남기|챙기|배우|키우|채우|지우|비우|기다리|달리|다루|이루|바라|따라|들어가|나오|일어나|끝나|지나가|돌아가|돌아오|넘어가|올라가|내려가|나가|오|가|보|주|쓰|사|타|파|자|서|내|대|깨|빼|끄|뜨|우|노|아|여|부|두|쉬|뛰|치|끼|찌|드|푸|미|도|거|터|버)$/;
const NOUN_HAE_2CHAR = new Set(['올해', '새해', '오해', '이해', '피해', '동해', '서해', '남해', '북해', '항해', '방해', '재해', '손해', '침해', '분해', '독해', '화해']);
const DO_VERB_END = /(아|어|여|와|워|봐|줘|돼|라|데|서|파|빠|나|가|커|꺼|써|쪄|껴|져|쳐|텨|펴|혀|래|그래|그런데|아직|적어|너무|혼자|아무|는데|은데|인데|면서|더라)$/;
const MAN_VERB_END = /(지|다|건|하|되|그치|그렇지|하지|오랜|얼마|적|않|었|았|했|됐|였|있|없)$/;
const RO_ADVERB_STEMS = /^(바|서|따|스스|제대|별|주|홀|함부|실제|정말|진짜|그러므|그대|이대|절대|억지|거꾸|가|세|새|외|앞|뒤|위|아래|옆|안|밖|이걸|그걸|저걸|이쪽|그쪽|저쪽|어디|추가|별도)$/;
const I_ADVERB_END = /(많|같|없|굳|깊|높|길|깨끗|가까|똑같|일일|어린)$/;

const VERBAL_NOUN_RE = /^([가-힣a-zA-Z0-9]{2,8})(했[다어고니으]?|해야[지]?|하고|해서|하면|하려[고]?|할[것듯]?|하는|하자|하네|하니까|해봤[다어는데]*|해보[자라]?|됐다|됐고|됐어|되는|되네|된다|될[까것듯]?|됨)$/;
const BAD_VERBAL_STEM_END = /(고|서|면|니|며|지|다|어|아|여|해|돼|봐|줘|라|까|네|데|요|도|은|는|을|를|이|가|에|로|만|와|과|의|었|았|했|됐|였|겠)$/;
const ADJ_HADA_STEMS = new Set([
  '피곤', '완벽', '중요', '똑똑', '멍청', '무식', '간단', '불편', '복잡', '편안', '행복', '심심', '궁금', '신기',
  '가능', '불가능', '필요', '비슷', '적당', '확실', '정확', '충분', '당연', '솔직', '진지', '조용', '깨끗', '따뜻',
  '시원', '귀찮', '고생', '미안', '감사', '다행', '불안', '걱정', '기대', '만족', '실망', '억울', '분명', '특별',
  '유명', '친절', '안전', '위험', '강력', '이상', '정상', '유사', '동일', '다양', '유용', '편리', '어색', '익숙',
  '부족', '풍부', '가득', '꼼꼼', '대단', '엄청', '굉장', '순수', '단순', '신속', '신중', '담백', '깔끔',
  '어떻게', '이렇게', '그렇게', '저렇게', '너무', '정말', '진짜', '완전', '아주', '계속', '자꾸', '다시', '빨리',
]);

// 分かち書きが省略された長語節（例: 완성판정을내려도될까 / 하이라이팅하는기능）から名詞を拾う
const GLUED_JOSA_RE = /^([가-힣a-zA-Z0-9]{2,8}?)(에서|으로|한테|에게|까지|부터|이랑|처럼|보다|조차|을|를|은|는|이|가|로)([가-힣]{2,}(?:다|까|지|고|서|면|네|데|요|듯|야|만|자|나|니|어|아|해|돼|겠|었|았|했|됐|였|는|은|을|할|될|볼|줄|갈|올|음))$/;
const GLUED_VERBAL_HEAD_RE = /^([가-힣a-zA-Z0-9]{3,8})(하는|되는)([가-힣]{2,4})$/;

function isDoVerbStem(stem: string): boolean {
  if (stem.endsWith('해')) return !NOUN_HAE_2CHAR.has(stem);
  return DO_VERB_END.test(stem);
}

// 直前の語が連体修飾語（〜하는 / 〜만드는 / 〜은 / 〜의）かを判定する
function isAdnominalModifier(tok: string): boolean {
  if (tok.length < 2) return false;
  if (tok.endsWith('의') && !INTACT_NOUNS.has(tok)) return true;
  if (tok.endsWith('는')) {
    const stem = tok.slice(0, -1);
    const lastChar = stem[stem.length - 1];
    if (!lastChar) return false;
    const b = getBatchim(lastChar);
    return b === 'other' || b === 'rieul' || ADNOMINAL_NEUN_END.test(stem);
  }
  if (tok.endsWith('은')) {
    return ADNOMINAL_EUN_STEMS.test(tok.slice(0, -1));
  }
  return false;
}

function looksLikePredicate(w: string): boolean {
  if (/[ㅋㅎㅠㅜ]/.test(w)) return true;
  if (/(이다|였다|이었다|이에요|예요)$/.test(w)) return true;
  if (/(한|는|은|을|할|될|인|된|좋은|많은|작은|큰)(걸|건|게|거|것)$/.test(w)) return true;
  if (
    /(었|았|했|됐|였|겠|렸|녔|겼|쳤|셨|꼈|졌|췄|웠|팠|탔|봤|왔|갔|났|잤|섰|줬|뒀|놨|뺐|깼|썼|꼈|떴|껐|폈|혔)(다|어|아|고|지|네|는데|으나|으니|으면|을|을까|을까요|지만|거든|잖아|더라|더니|냐|니)$/.test(
      w,
    )
  ) {
    return true;
  }
  if (
    /(는다|ㄴ다|된다|한다|간다|온다|본다|준다|쓴다|산다|탄다|잔다|난다|든다|않는다|보인다|싶다|있다|없다|않다|많다|좋다|작다|크다|같다|다르다|춥다|덥다|쉽다|어렵다|괜찮다|귀찮다|힘들다|바쁘다|예쁘다|나쁘다|비싸다|느리다|빠르다|부드럽다|가볍다|무겁다|재밌다|더럽다|배부르다|별로다|멍청하다|피곤하다|완벽하다|중요하다|필요하다|가능하다|확실하다|정확하다|간단하다|복잡하다|불편하다|편하다|행복하다|어쩔수없다)$/.test(
      w,
    )
  ) {
    return true;
  }
  if (
    /(으면|는데|은데|ㄴ데|니까|지만|잖아|면서|다가|더니|더라|도록|려고|으려|거든|건데|네요|세요|어요|아요|해요|돼요|할까|될까|을까|줄까|갈까|올까|볼까|해야|해야지|가야지|봐야지|먹어야|하고|해서|하면|하는|되는|있는|없는|않는|않은|싶은|많은|좋은|작은|높은|낮은|깊은|짧은|새로운|어려운|쉬운|재밌는|맛있는|쓸데없는|같은|다른|할것|될것|인것|거다|걸까|할듯|될듯|갈듯|나을듯|인듯|하네|되네|드네|보네|주네|가네|오네|나네|겠지|었지|았지|했지|으며|하며|되며|하게|되게|않게|고서|어서|아서|여서|해서|줘서|봐서|가서|와서|나서|치고|추고|내고|두고|놓고|보고|먹고|가고|오고|쓰고|사고|타고|자고|자며|하며|보자|하자|가자|먹자|오자|주자|쓰자|나옴|안뜨고|기뻐|미친|무식한|똑똑한|중요한|완벽한|부드럽고|가볍게|크게|작게|좋게|빠르게|느리게|쉽게|어렵게|때려치고|파악해서|좋아해|주었다|길러보자|확인해보자|먹으러갈까)$/.test(
      w,
    )
  ) {
    return true;
  }
  if (w.length >= 3 && w.endsWith('면')) return true;
  if (w.length >= 2 && w.endsWith('는')) {
    const stem = w.slice(0, -1);
    const lastChar = stem[stem.length - 1];
    if (lastChar) {
      const b = getBatchim(lastChar);
      if (b === 'other' || b === 'rieul' || ADNOMINAL_NEUN_END.test(stem)) return true;
    }
  }
  return false;
}

function isValidStem(stem: string): boolean {
  if (stem.length < 1) return false;
  if (/^\d+(?:\.\d+)*$/.test(stem)) return false;
  if (HARD_STOPWORDS.has(stem)) return false;
  if (VAGUE_PREFIX_RE.test(stem)) return false;
  if (TIME_EXPR_RE.test(stem)) return false;
  if (/[ㅋㅎㅠㅜ]/.test(stem)) return false;
  return true;
}

export interface KeyNoun {
  word: string;
  index: number;
}

interface Candidate {
  word: string;
  index: number;
  baseScore: number;
  isQuoted: boolean;
  inFirstSentence: boolean;
  isModifiedHead: boolean;
}

export function findKeyNoun(text: string): KeyNoun | null {
  const candidates: Candidate[] = [];
  // 数字接頭語やバージョン表記（例: 60프레임제한 / 100만원 / ios27.3.1）を分断せずにトークン化する
  const tokenRe =
    /[0-9]+[가-힣a-zA-Z][가-힣a-zA-Z0-9]*(?:\.[0-9]+[가-힣a-zA-Z0-9]*)*|[가-힣a-zA-Z][가-힣a-zA-Z0-9]*(?:\.[0-9]+[가-힣a-zA-Z0-9]*)*/g;
  const tokens: Array<{ raw: string; index: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(text)) !== null) {
    tokens.push({ raw: m[0], index: m.index });
  }

  const firstBreak = /[\n.!?](?:\s|$)/.exec(text);
  const firstSentEnd = firstBreak ? firstBreak.index : text.length;

  for (let ti = 0; ti < tokens.length; ti++) {
    const tok = tokens[ti]!;
    const { raw: word, index } = tok;
    const inFirstSentence = index < firstSentEnd;

    let isModifiedHead = false;
    if (ti > 0) {
      const prevTok = tokens[ti - 1]!;
      const gap = text.slice(prevTok.index + prevTok.raw.length, index);
      if (/^[ \t]+$/.test(gap) && isAdnominalModifier(prevTok.raw)) {
        isModifiedHead = true;
      }
    }

    const prevCh = index > 0 ? text[index - 1] : '';
    const nextCh = index + word.length < text.length ? text[index + word.length] : '';
    const isQuoted =
      (prevCh === '"' && nextCh === '"') ||
      (prevCh === "'" && nextCh === "'") ||
      (prevCh === '‘' && nextCh === '’') ||
      (prevCh === '“' && nextCh === '”') ||
      (prevCh === '[' && nextCh === ']');

    const pushCandidate = (candWord: string, candIndex: number, baseScore: number): void => {
      candidates.push({
        word: candWord,
        index: candIndex,
        baseScore,
        isQuoted,
        inFirstSentence,
        isModifiedHead,
      });
    };

    if (INTACT_NOUNS.has(word)) {
      if (isValidStem(word)) pushCandidate(word, index, 1.4);
      continue;
    }

    let matchedJosa = false;

    for (const rule of JOSA_RULES) {
      if (word.length <= rule.suffix.length || !word.endsWith(rule.suffix)) continue;
      const stem = word.slice(0, -rule.suffix.length);
      if (stem.length < rule.minLen) continue;
      const lastChar = stem[stem.length - 1];
      if (!lastChar || !batchimMatches(rule.batchim, getBatchim(lastChar))) continue;

      if (rule.blockStem?.test(stem)) {
        matchedJosa = true;
        break;
      }
      if ((rule.suffix === '은' || rule.suffix === '을') && ADNOMINAL_EUN_STEMS.test(stem)) {
        matchedJosa = true;
        break;
      }
      if (rule.suffix === '는' && ADNOMINAL_NEUN_END.test(stem)) {
        // 〜하는 / 〜되는 の前段にある動作名詞（例: 메모하는 → 메모）は候補として残す
        const vStem = stem.replace(/(하|되|시키)$/, '');
        if (
          vStem.length >= 2 &&
          isValidStem(vStem) &&
          !ADJ_HADA_STEMS.has(vStem) &&
          !BAD_VERBAL_STEM_END.test(vStem)
        ) {
          pushCandidate(vStem, index, 2.3);
        }
        matchedJosa = true;
        break;
      }
      if (rule.suffix === '가' && stem.endsWith('다')) {
        matchedJosa = true;
        break;
      }
      if (rule.suffix === '도' && isDoVerbStem(stem)) {
        matchedJosa = true;
        break;
      }
      if (rule.suffix === '만' && MAN_VERB_END.test(stem)) {
        matchedJosa = true;
        break;
      }
      if (
        rule.suffix === '로' &&
        (RO_ADVERB_STEMS.test(stem) || (stem.length >= 3 && stem.endsWith('기')))
      ) {
        matchedJosa = true;
        break;
      }
      if (rule.suffix === '이' && I_ADVERB_END.test(stem)) {
        matchedJosa = true;
        break;
      }

      if (isValidStem(stem)) pushCandidate(stem, index, rule.weight);
      matchedJosa = true;
      break;
    }

    if (matchedJosa) continue;

    const gluedVerbal = GLUED_VERBAL_HEAD_RE.exec(word);
    if (gluedVerbal) {
      const vStem = gluedVerbal[1]!;
      if (isValidStem(vStem) && !ADJ_HADA_STEMS.has(vStem) && !BAD_VERBAL_STEM_END.test(vStem)) {
        pushCandidate(vStem, index, 2.5);
        continue;
      }
    }

    const verbalMatch = VERBAL_NOUN_RE.exec(word);
    if (verbalMatch) {
      const vStem = verbalMatch[1]!;
      if (
        isValidStem(vStem) &&
        !ADJ_HADA_STEMS.has(vStem) &&
        !BAD_VERBAL_STEM_END.test(vStem) &&
        !looksLikePredicate(vStem)
      ) {
        pushCandidate(vStem, index, 2.5);
        continue;
      }
    }

    if (word.length >= 5) {
      const gluedMatch = GLUED_JOSA_RE.exec(word);
      if (gluedMatch) {
        const gStem = gluedMatch[1]!;
        const gJosa = gluedMatch[2]!;
        const gTail = gluedMatch[3]!;
        const gRule = JOSA_BY_SUFFIX.get(gJosa);
        const gLast = gStem[gStem.length - 1];
        if (
          gRule &&
          gLast &&
          batchimMatches(gRule.batchim, getBatchim(gLast)) &&
          isValidStem(gStem) &&
          !BAD_VERBAL_STEM_END.test(gStem) &&
          !looksLikePredicate(gStem) &&
          looksLikePredicate(gTail) &&
          !((gJosa === '은' || gJosa === '을') && ADNOMINAL_EUN_STEMS.test(gStem)) &&
          !(gJosa === '는' && ADNOMINAL_NEUN_END.test(gStem)) &&
          !(gJosa === '가' && gStem.endsWith('다')) &&
          !(gJosa === '이' && I_ADVERB_END.test(gStem)) &&
          !(gJosa === '로' && RO_ADVERB_STEMS.test(gStem))
        ) {
          pushCandidate(gStem, index, Math.min(gRule.weight, 2.8));
          continue;
        }
      }
    }

    if (
      word.length >= 2 &&
      isValidStem(word) &&
      !looksLikePredicate(word) &&
      !ADJ_HADA_STEMS.has(word)
    ) {
      pushCandidate(word, index, 1.1);
    }
  }

  if (candidates.length === 0) return null;

  interface AggregatedCandidate {
    word: string;
    index: number;
    maxBase: number;
    hasQuoted: boolean;
    inFirstSentence: boolean;
    isModifiedHead: boolean;
  }

  const byWord = new Map<string, AggregatedCandidate>();
  for (const c of candidates) {
    const existing = byWord.get(c.word);
    if (!existing) {
      byWord.set(c.word, {
        word: c.word,
        index: c.index,
        maxBase: c.baseScore,
        hasQuoted: c.isQuoted,
        inFirstSentence: c.inFirstSentence,
        isModifiedHead: c.isModifiedHead,
      });
    } else {
      if (c.baseScore > existing.maxBase) existing.maxBase = c.baseScore;
      if (c.isQuoted) existing.hasQuoted = true;
      if (c.inFirstSentence) existing.inFirstSentence = true;
      if (c.isModifiedHead) existing.isModifiedHead = true;
    }
  }

  let best: KeyNoun | null = null;
  let bestScore = -Infinity;

  for (const entry of byWord.values()) {
    const w = entry.word;
    const isLowPri = LOW_PRIORITY_NOUNS.has(w);
    let score = entry.maxBase;

    if (w.length === 1) score -= 1.5;
    else if (w.length === 2) score += 0.5;
    else if (w.length === 3) score += 1.2;
    else score += 1.8;

    if (/[a-zA-Z]/.test(w) || /^\d/.test(w)) score += 1.0;
    if (entry.hasQuoted) score += 1.5;
    if (entry.isModifiedHead && !isLowPri) score += 1.2;
    if (entry.inFirstSentence && !isLowPri) score += 0.6;

    // 助詞なしでの再登場も含めて本文全体の出現回数を集計する
    let occurrences = 0;
    if (w.length >= 2) {
      let pos = 0;
      while ((pos = text.indexOf(w, pos)) !== -1) {
        occurrences++;
        pos += w.length;
      }
    } else {
      for (const c of candidates) {
        if (c.word === w) occurrences++;
      }
    }
    if (occurrences > 1) score += (occurrences - 1) * (isLowPri ? 0.8 : 2.2);

    if (isLowPri) score -= 2.3;
    if (w.length >= 3 && w.endsWith('쪽')) score -= 1.0;

    if (score > bestScore) {
      bestScore = score;
      best = { word: entry.word, index: entry.index };
    }
  }

  if (!best || bestScore < 0.8) return null;
  return best;
}
