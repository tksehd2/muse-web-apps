// study-rpg — full faithful re-port of the old game (old-source/) into the
// planet-view build. KEEP from the v25 build: planet view mechanics, tape
// travel, DOM shell + ratios, doodle skin, save key 'toyosu-quiz-rpg-v1'.
// Everything else is ported from old-source/src/*. See PORT_REPORT.md.
// =====================================================================
// rules.js — 出題・成長・保存ルール (ported verbatim; APPEARANCES replaced
// by the two protagonists per the user's design — see hero-identity below)
// =====================================================================
const STORAGE_KEY = 'toyosu-quiz-rpg-v1';
const TUNING = Object.freeze({
  chestCooldownMs: 15 * 60_000,
  // §109 piggy banks: same 15-minute refill cadence as chests.
  piggyCooldownMs: 15 * 60_000,
  piggyGoldMin: 5,
  piggyGoldMax: 30,
  defenseMax: 100,
  defenseMinGain: 28,
  defenseMaxGain: 52,
  defenseIntroMs: 320,
  defenseTimeMs: 11_000,
  defenseResultMs: 720,
  respawnAfterSteps: 16,
  criticalChance: .15,
});

const ELEMENTS = Object.freeze({
  fire: { label: 'ひ', accent: '#ff9267', beats: 'grass' },
  water: { label: 'みず', accent: '#70c8fc', beats: 'fire' },
  grass: { label: 'くさ', accent: '#a5e487', beats: 'water' },
});

const SUBJECTS = Object.freeze({
  math: { label: '算数', reading: 'さんすう', element: 'fire', starter: 'spark' },
  english: { label: '英語', reading: 'えいご', element: 'water', starter: 'wave' },
  japanese: { label: '国語', reading: 'こくご', element: 'grass', starter: 'petal' },
});

// §138 (user spec, replaces §137): skills per element = attack 4 +
// heal 1. Existing two attacks per element kept (ids spark/sun,
// wave/tide, petal/bloom, heal), two attacks + one heal added per
// element. §137 tier-2/heal-line ids (inferno/whirl/forest/heal2/
// heal3) are migrated in readSave (LEGACY_SKILL_IDS).
const SKILLS = Object.freeze([
  { id: 'spark', subject: 'math', name: 'ひのたま', tier: 0, value: 10, price: 40, kind: 'attack', desc: 'ちいさな ひのたまを とばす。' },
  { id: 'sun', subject: 'math', name: 'たいようのひかり', tier: 1, value: 16, price: 100, kind: 'attack', desc: 'にこにこ たいようの ひざしで やっつける。' },
  { id: 'fire-tornado', subject: 'math', name: 'ほのおのたつまき', tier: 2, value: 20, price: 175, kind: 'attack', desc: 'ぐるぐる まわる ほのおの たつまき。' },
  { id: 'dragon-breath', subject: 'math', name: 'りゅうのいき', tier: 3, value: 26, price: 275, kind: 'attack', desc: 'りゅうが ほのおを ふきだす！' },
  { id: 'campfire', subject: 'math', name: 'たきび', tier: 1, value: 14, price: 75, kind: 'heal', desc: 'あたたかい たきびで ひとやすみ。HPが かいふくする。' },
  { id: 'wave', subject: 'english', name: 'みずのたま', tier: 0, value: 10, price: 40, kind: 'attack', desc: 'ちいさな みずのたまを とばす。' },
  { id: 'tide', subject: 'english', name: 'おおきななみ', tier: 1, value: 16, price: 100, kind: 'attack', desc: 'ざっぱーん！ おおきな なみが くだける。' },
  { id: 'water-cannon', subject: 'english', name: 'みずでっぽう', tier: 2, value: 20, price: 175, kind: 'attack', desc: 'いきおいよく みずを ふきだす。' },
  { id: 'tsunami', subject: 'english', name: 'つなみ', tier: 3, value: 26, price: 275, kind: 'attack', desc: 'でっかい つなみが おしよせる！' },
  { id: 'spring', subject: 'english', name: 'わきみず', tier: 1, value: 14, price: 75, kind: 'heal', desc: 'きれいな わきみずで ひとやすみ。HPが かいふくする。' },
  { id: 'petal', subject: 'japanese', name: 'はなびら', tier: 0, value: 10, price: 40, kind: 'attack', desc: 'はなびらが かぜに のって とんでいく。' },
  { id: 'bloom', subject: 'japanese', name: 'はなふぶき', tier: 1, value: 16, price: 100, kind: 'attack', desc: 'さくらのはなが ふぶきみたいに まう。' },
  { id: 'vine-whip', subject: 'japanese', name: 'つるのムチ', tier: 2, value: 20, price: 175, kind: 'attack', desc: 'びしっと つるの ムチで たたく。' },
  { id: 'petal-storm', subject: 'japanese', name: 'はなのあらし', tier: 3, value: 26, price: 275, kind: 'attack', desc: 'はなびらが あらしみたいに うずまく！' },
  { id: 'dew', subject: 'japanese', name: 'もりのしずく', tier: 1, value: 14, price: 75, kind: 'heal', desc: 'もりの しずくで ひとやすみ。HPが かいふくする。' },
  { id: 'heal', subject: 'math', name: 'ひとやすみ', tier: 0, value: 12, price: 50, kind: 'heal', desc: 'ちょっと すわって ひとやすみ。HPが かいふくする。' },
]);
const LEGACY_SKILL_IDS = Object.freeze({
  inferno: 'fire-tornado', whirl: 'tsunami', forest: 'petal-storm',
  heal2: 'campfire', heal3: 'spring',
});
const SKILL_BY_ID = Object.fromEntries(SKILLS.map(skill => [skill.id, skill]));

// §154 (user level design): skill grade = tier+1 (G1..G4, expandable —
// add a bank row + a math branch to grow). G1 early-1st-grade,
// G2 late-1st, G3 2nd, G4 late-2nd. Planet1 is beatable with G1.
// §166 (user): English/Japanese banks 100 entries per grade.
const ENGLISH = [
  // G1: animals / colors / numbers / nature (100)
  [["cat","ねこ"],["dog","いぬ"],["bird","とり"],["fish","さかな"],["red","あか"],
   ["blue","あお"],["yellow","きいろ"],["green","みどり"],["one","いち"],["two","に"],
   ["three","さん"],["four","よん"],["five","ご"],["rabbit","うさぎ"],["bear","くま"],
   ["pig","ぶた"],["white","しろ"],["black","くろ"],["six","ろく"],["ten","じゅう"],
   ["lion","らいおん"],["tiger","とら"],["elephant","ぞう"],["monkey","さる"],["horse","うま"],
   ["cow","うし"],["sheep","ひつじ"],["goat","やぎ"],["chicken","にわとり"],["duck","あひる"],
   ["frog","かえる"],["snake","へび"],["turtle","かめ"],["mouse","ねずみ"],["fox","きつね"],
   ["wolf","おおかみ"],["deer","しか"],["panda","ぱんだ"],["koala","こあら"],["kangaroo","かんがるー"],
   ["penguin","ぺんぎん"],["owl","ふくろう"],["bee","みつばち"],["ant","あり"],["butterfly","ちょう"],
   ["pink","ぴんく"],["purple","むらさき"],["orange","だいだいいろ"],["brown","ちゃいろ"],["gray","はいいろ"],
   ["gold","きんいろ"],["silver","ぎんいろ"],["sky blue","みずいろ"],["light green","きみどり"],["dark blue","こんいろ"],
   ["zero","れい"],["seven","しち"],["eight","はち"],["nine","きゅう"],["eleven","じゅういち"],
   ["twelve","じゅうに"],["thirteen","じゅうさん"],["fourteen","じゅうよん"],["fifteen","じゅうご"],["sixteen","じゅうろく"],
   ["seventeen","じゅうなな"],["eighteen","じゅうはち"],["nineteen","じゅうきゅう"],["twenty","にじゅう"],["sun","たいよう"],
   ["moon","つき"],["star","ほし"],["sky","そら"],["cloud","くも"],["rain","あめ"],
   ["snow","ゆき"],["wind","かぜ"],["sea","うみ"],["river","かわ"],["mountain","やま"],
   ["tree","き"],["flower","はな"],["grass","くさ"],["leaf","はっぱ"],["stone","いし"],
   ["fire","ひ"],["water","みず"],["ice","こおり"],["sand","すな"],["island","しま"],
   ["forest","もり"],["lake","みずうみ"],["rainbow","にじ"],["thunder","かみなり"],["lightning","いなずま"],
   ["earth","ちきゅう"],["ball","ぼーる"],["book","ほん"],["pen","ぺん"],["bag","かばん"]],
  // G2: food / body / family / home / school + short sentences (100)
  [["apple","りんご"],["bread","パン"],["milk","ぎゅうにゅう"],["egg","たまご"],["rice","ごはん"],
   ["hand","て"],["eye","め"],["ear","みみ"],["nose","はな"],["mouth","くち"],
   ["mother","おかあさん"],["father","おとうさん"],["sister","いもうと"],["brother","おとうと"],["baby","あかちゃん"],
   ["I like apples.","わたしは りんごが すきです"],["This is a pen.","これは ペンです"],["I am happy.","わたしは うれしいです"],["Good morning.","おはようございます"],["Thank you.","ありがとう"],
   ["banana","ばなな"],["orange","みかん"],["strawberry","いちご"],["grape","ぶどう"],["peach","もも"],
   ["melon","めろん"],["lemon","れもん"],["tomato","とまと"],["potato","じゃがいも"],["carrot","にんじん"],
   ["onion","たまねぎ"],["cucumber","きゅうり"],["corn","とうもろこし"],["cheese","ちーず"],["butter","ばたー"],
   ["jam","じゃむ"],["cake","けーき"],["candy","あめ"],["chocolate","ちょこれーと"],["cookie","くっきー"],
   ["juice","じゅーす"],["tea","おちゃ"],["coffee","こーひー"],["soup","すーぷ"],["salad","さらだ"],
   ["head","あたま"],["hair","かみ"],["face","かお"],["neck","くび"],["shoulder","かた"],
   ["arm","うで"],["finger","ゆび"],["leg","あし"],["knee","ひざ"],["back","せなか"],
   ["stomach","おなか"],["tooth","は"],["tongue","した"],["cheek","ほっぺ"],["chin","あご"],
   ["grandfather","おじいさん"],["grandmother","おばあさん"],["uncle","おじさん"],["aunt","おばさん"],["cousin","いとこ"],
   ["house","いえ"],["room","へや"],["door","どあ"],["window","まど"],["chair","いす"],
   ["table","てーぶる"],["bed","べっど"],["kitchen","だいどころ"],["bath","おふろ"],["garden","にわ"],
   ["school","がっこう"],["classroom","きょうしつ"],["teacher","せんせい"],["student","せいと"],["pencil","えんぴつ"],
   ["eraser","けしごむ"],["ruler","じょうぎ"],["notebook","のーと"],["scissors","はさみ"],["glue","のり"],
   ["shirt","しゃつ"],["pants","ずぼん"],["skirt","すかーと"],["shoes","くつ"],["hat","ぼうし"],
   ["I am a student.","わたしは せいとです"],["This is my bag.","これは わたしの かばんです"],["I like dogs.","わたしは いぬが すきです"],["I have a pen.","わたしは ぺんを もっています"],["Open the door.","どあを あけてください"],
   ["Close the window.","まどを しめてください"],["Let's play.","あそびましょう"],["I am hungry.","おなかが すきました"],["I am thirsty.","のどが かわきました"],["See you tomorrow.","また あした"]],
  // G3: days / months / weather / verbs / adjectives / places (100)
  [["Monday","げつようび"],["Tuesday","かようび"],["Friday","きんようび"],["Sunday","にちようび"],["sunny","はれ"],
   ["rainy","あめ"],["cloudy","くもり"],["snowy","ゆき"],["windy","かぜが つよい"],["run","はしる"],
   ["jump","とぶ"],["swim","およぐ"],["sing","うたう"],["read","よむ"],["write","かく"],
   ["eat","たべる"],["drink","のむ"],["sleep","ねる"],["play","あそぶ"],["walk","あるく"],
   ["Wednesday","すいようび"],["Thursday","もくようび"],["Saturday","どようび"],["January","いちがつ"],["February","にがつ"],
   ["March","さんがつ"],["April","しがつ"],["May","ごがつ"],["June","ろくがつ"],["July","しちがつ"],
   ["August","はちがつ"],["September","くがつ"],["October","じゅうがつ"],["November","じゅういちがつ"],["December","じゅうにがつ"],
   ["spring","はる"],["summer","なつ"],["autumn","あき"],["winter","ふゆ"],["hot","あつい"],
   ["cold","さむい"],["warm","あたたかい"],["cool","すずしい"],["storm","あらし"],["fog","きり"],
   ["dance","おどる"],["draw","えを かく"],["cook","りょうりする"],["wash","あらう"],["clean","そうじする"],
   ["study","べんきょうする"],["teach","おしえる"],["learn","まなぶ"],["listen","きく"],["speak","はなす"],
   ["ask","たずねる"],["answer","こたえる"],["help","たすける"],["open","あける"],["close","しめる"],
   ["start","はじめる"],["finish","おわる"],["wait","まつ"],["meet","あう"],["travel","りょこうする"],
   ["buy","かう"],["sell","うる"],["make","つくる"],["use","つかう"],["find","みつける"],
   ["lose","なくす"],["win","かつ"],["laugh","わらう"],["cry","なく"],["smile","ほほえむ"],
   ["wake","おきる"],["big","おおきい"],["small","ちいさい"],["long","ながい"],["short","みじかい"],
   ["tall","たかい"],["young","わかい"],["old","ふるい"],["new","あたらしい"],["fast","はやい"],
   ["slow","おそい"],["strong","つよい"],["weak","よわい"],["happy","うれしい"],["sad","かなしい"],
   ["busy","いそがしい"],["park","こうえん"],["station","えき"],["hospital","びょういん"],["library","としょかん"],
   ["zoo","どうぶつえん"],["beach","すなはま"],["town","まち"],["village","むら"],["bridge","はし"]],
  // G4: past tense / questions / time (100)
  [["went","いった"],["saw","みた"],["ate","たべた"],["played","あそんだ"],["ran","はしった"],
   ["What is this?","これは なんですか"],["Where are you?","どこに いますか"],["How are you?","げんきですか"],["Can you swim?","およげますか"],["Do you like cats?","ねこは すきですか"],
   ["yesterday","きのう"],["tomorrow","あした"],["morning","あさ"],["night","よる"],["school","がっこう"],
   ["friend","ともだち"],["teacher","せんせい"],["book","ほん"],["water","みず"],["flower","はな"],
   ["came","きた"],["did","した"],["got","もらった"],["gave","あげた"],["took","とった"],
   ["wrote","かいた"],["read","よんだ"],["spoke","はなした"],["listened","きいた"],["bought","かった"],
   ["made","つくった"],["found","みつけた"],["lost","なくした"],["won","しょうりした"],["slept","ねた"],
   ["woke","おきた"],["swam","およいだ"],["sang","うたった"],["danced","おどった"],["cooked","りょうりした"],
   ["washed","あらった"],["studied","べんきょうした"],["helped","たすけた"],["opened","あけた"],["closed","しめた"],
   ["What time is it?","いま なんじですか"],["Where is the station?","えきは どこですか"],["Who is that?","あれは だれですか"],["When is your birthday?","たんじょうびは いつですか"],["Why are you sad?","なぜ かなしいのですか"],
   ["How many apples?","りんごは いくつですか"],["How old are you?","なんさいですか"],["Can you read this?","これを よめますか"],["Do you like music?","おんがくは すきですか"],["Is this your book?","これは あなたの ほんですか"],
   ["Are you ready?","じゅんびは できましたか"],["May I come in?","はいっても いいですか"],["What do you want?","なにが ほしいですか"],["Where do you live?","どこに すんでいますか"],["What are you doing?","なにを していますか"],
   ["How was school?","がっこうは どうでしたか"],["Did you eat lunch?","ひるごはんを たべましたか"],["Will you come tomorrow?","あした きますか"],["Which is bigger?","どちらが おおきいですか"],["Whose bag is this?","これは だれの かばんですか"],
   ["today","きょう"],["tonight","こんや"],["last night","ゆうべ"],["this morning","けさ"],["afternoon","ごご"],
   ["evening","ゆうがた"],["noon","ひる"],["midnight","まよなか"],["this week","こんしゅう"],["next week","らいしゅう"],
   ["last week","せんしゅう"],["this month","こんげつ"],["next month","らいげつ"],["last month","せんげつ"],["this year","ことし"],
   ["next year","らいねん"],["last year","きょねん"],["birthday","たんじょうび"],["holiday","やすみのひ"],["clock","とけい"],
   ["music","おんがく"],["movie","えいが"],["story","ものがたり"],["picture","え"],["letter","てがみ"],
   ["money","おかね"],["key","かぎ"],["map","ちず"],["train","でんしゃ"],["bus","ばす"],
   ["bicycle","じてんしゃ"],["airplane","ひこうき"],["boat","ふね"],["road","みち"],["shop","みせ"]],
];

const JAPANESE = [
  // G1: hiragana words -> kanji (100)
  [["ねこ","猫"],["いぬ","犬"],["とり","鳥"],["さかな","魚"],["はな","花"],
   ["やま","山"],["かわ","川"],["うみ","海"],["そら","空"],["あめ","雨"],
   ["ゆき","雪"],["つき","月"],["ほし","星"],["き","木"],["て","手"],
   ["め","目"],["みみ","耳"],["くち","口"],["あし","足"],["むし","虫"],
   ["たいよう","太陽"],["ひ","火"],["みず","水"],["つち","土"],["かね","金"],
   ["ひと","人"],["おとこ","男"],["おんな","女"],["こ","子"],["ちから","力"],
   ["くに","国"],["まち","町"],["むら","村"],["いえ","家"],["へや","部屋"],
   ["もん","門"],["みち","道"],["はし","橋"],["くるま","車"],["でんしゃ","電車"],
   ["ふね","船"],["ひこうき","飛行機"],["じてんしゃ","自転車"],["えき","駅"],["みせ","店"],
   ["てんき","天気"],["あき","秋"],["はる","春"],["なつ","夏"],["ふゆ","冬"],
   ["あさ","朝"],["ひる","昼"],["よる","夜"],["ゆうがた","夕方"],["きょう","今日"],
   ["あした","明日"],["きのう","昨日"],["いま","今"],["とき","時"],["ねん","年"],
   ["てん","天"],["くも","雲"],["かぜ","風"],["いし","石"],["すな","砂"],
   ["しま","島"],["もり","森"],["はやし","林"],["たけ","竹"],["くさ","草"],
   ["はっぱ","葉"],["み","実"],["たね","種"],["ね","根"],["えだ","枝"],
   ["さる","猿"],["うま","馬"],["うし","牛"],["ひつじ","羊"],["ぶた","豚"],
   ["ねずみ","鼠"],["うさぎ","兎"],["くま","熊"],["しか","鹿"],["ぞう","象"],
   ["とら","虎"],["へび","蛇"],["かえる","蛙"],["かめ","亀"],["ちょう","蝶"],
   ["はち","蜂"],["あり","蟻"],["かに","蟹"],["えび","海老"],["たこ","蛸"],
   ["いか","烏賊"],["かい","貝"],["ほん","本"],["てがみ","手紙"],["かみ","紙"]],
  // G2: food / body / family / school kanji + short sentences (100)
  [["牛乳","ぎゅうにゅう"],["卵","たまご"],["米","こめ"],["肉","にく"],["茶","ちゃ"],
   ["顔","かお"],["頭","あたま"],["首","くび"],["指","ゆび"],["母","はは"],
   ["父","ちち"],["姉","あね"],["兄","あに"],["弟","おとうと"],["妹","いもうと"],
   ["学校へ行く","がっこうへ いく"],["本を読む","ほんを よむ"],["水を飲む","みずを のむ"],["朝ごはん","あさごはん"],["友だち","ともだち"],
   ["牛肉","ぎゅうにく"],["豚肉","ぶたにく"],["鶏肉","とりにく"],["魚屋","さかなや"],["野菜","やさい"],
   ["果物","くだもの"],["林檎","りんご"],["蜜柑","みかん"],["苺","いちご"],["葡萄","ぶどう"],
   ["桃","もも"],["西瓜","すいか"],["人参","にんじん"],["玉葱","たまねぎ"],["胡瓜","きゅうり"],
   ["南瓜","かぼちゃ"],["茄子","なす"],["大根","だいこん"],["味噌汁","みそしる"],["寿司","すし"],
   ["目玉","めだま"],["鼻水","はなみず"],["耳元","みみもと"],["口元","くちもと"],["手足","てあし"],
   ["足音","あしおと"],["髪の毛","かみのけ"],["頬","ほほ"],["顎","あご"],["肩","かた"],
   ["腕","うで"],["膝","ひざ"],["背中","せなか"],["お腹","おなか"],["歯","は"],
   ["舌","した"],["家族","かぞく"],["両親","りょうしん"],["祖父","そふ"],["祖母","そぼ"],
   ["教室","きょうしつ"],["先生","せんせい"],["生徒","せいと"],["宿題","しゅくだい"],["鉛筆","えんぴつ"],
   ["消しゴム","けしごむ"],["定規","じょうぎ"],["鞄","かばん"],["靴","くつ"],["帽子","ぼうし"],
   ["洋服","ようふく"],["部屋","へや"],["窓","まど"],["椅子","いす"],["机","つくえ"],
   ["寝床","ねどこ"],["台所","だいどころ"],["風呂","ふろ"],["庭","にわ"],["玄関","げんかん"],
   ["猫が好き","ねこが すき"],["犬と遊ぶ","いぬと あそぶ"],["魚を食べる","さかなを たべる"],["牛乳を飲む","ぎゅうにゅうを のむ"],["学校へ歩く","がっこうへ あるく"],
   ["本を買う","ほんを かう"],["手紙を書く","てがみを かく"],["歌を歌う","うたを うたう"],["山に登る","やまに のぼる"],["海で泳ぐ","うみで およぐ"],
   ["雨が降る","あめが ふる"],["雪が積もる","ゆきが つもる"],["花が咲く","はなが さく"],["鳥が飛ぶ","とりが とぶ"],["友達と話す","ともだちと はなす"],
   ["母を手伝う","ははを てつだう"],["父と帰る","ちちと かえる"],["弟と走る","おとうとと はしる"],["妹と笑う","いもうとと わらう"],["朝早く起きる","あさ はやく おきる"]],
  // G3: days / months / weather / verbs / adjectives (100)
  [["月曜日","げつようび"],["火曜日","かようび"],["金曜日","きんようび"],["日曜日","にちようび"],["天気","てんき"],
   ["晴れ","はれ"],["曇り","くもり"],["風","かぜ"],["雲","くも"],["走る","はしる"],
   ["泳ぐ","およぐ"],["歌う","うたう"],["読む","よむ"],["書く","かく"],["食べる","たべる"],
   ["飲む","のむ"],["寝る","ねる"],["遊ぶ","あそぶ"],["歩く","あるく"],["笑う","わらう"],
   ["水曜日","すいようび"],["木曜日","もくようび"],["土曜日","どようび"],["一月","いちがつ"],["二月","にがつ"],
   ["三月","さんがつ"],["四月","しがつ"],["五月","ごがつ"],["六月","ろくがつ"],["七月","しちがつ"],
   ["八月","はちがつ"],["九月","くがつ"],["十月","じゅうがつ"],["十一月","じゅういちがつ"],["十二月","じゅうにがつ"],
   ["春休み","はるやすみ"],["夏休み","なつやすみ"],["秋の空","あきの そら"],["冬の朝","ふゆの あさ"],["梅雨","つゆ"],
   ["青空","あおぞら"],["夕焼け","ゆうやけ"],["朝日","あさひ"],["夕日","ゆうひ"],["星空","ほしぞら"],
   ["月明かり","つきあかり"],["雷","かみなり"],["稲妻","いなずま"],["虹","にじ"],["霧","きり"],
   ["嵐","あらし"],["波","なみ"],["潮","しお"],["湖","みずうみ"],["池","いけ"],
   ["滝","たき"],["岩","いわ"],["洞窟","どうくつ"],["砂浜","すなはま"],["草原","そうげん"],
   ["踊る","おどる"],["描く","えがく"],["作る","つくる"],["洗う","あらう"],["教える","おしえる"],
   ["習う","ならう"],["聞く","きく"],["話す","はなす"],["答える","こたえる"],["助ける","たすける"],
   ["開ける","あける"],["閉める","しめる"],["始める","はじめる"],["終わる","おわる"],["待つ","まつ"],
   ["会う","あう"],["買う","かう"],["売る","うる"],["使う","つかう"],["見つける","みつける"],
   ["無くす","なくす"],["勝つ","かつ"],["負ける","まける"],["泣く","なく"],["起きる","おきる"],
   ["大きい","おおきい"],["小さい","ちいさい"],["長い","ながい"],["短い","みじかい"],["高い","たかい"],
   ["低い","ひくい"],["新しい","あたらしい"],["古い","ふるい"],["速い","はやい"],["遅い","おそい"],
   ["強い","つよい"],["弱い","よわい"],["暑い","あつい"],["寒い","さむい"],["忙しい","いそがしい"]],
  // G4: past / questions / time (100)
  [["行った","いった"],["見た","みた"],["食べた","たべた"],["遊んだ","あそんだ"],["走った","はしった"],
   ["何ですか","なんですか"],["どこですか","どこですか"],["元気ですか","げんきですか"],["昨日","きのう"],["明日","あした"],
   ["今日","きょう"],["先生","せんせい"],["教室","きょうしつ"],["図書館","としょかん"],["電車","でんしゃ"],
   ["公園","こうえん"],["天気予報","てんきよほう"],["質問","しつもん"],["答え","こたえ"],["言葉","ことば"],
   ["来た","きた"],["勉強した","べんきょうした"],["貰った","もらった"],["渡した","わたした"],["書いた","かいた"],
   ["読んだ","よんだ"],["話した","はなした"],["聞いた","きいた"],["買った","かった"],["作った","つくった"],
   ["見つけた","みつけた"],["無くした","なくした"],["勝利した","しょうりした"],["寝た","ねた"],["起きた","おきた"],
   ["泳いだ","およいだ"],["歌った","うたった"],["踊った","おどった"],["洗った","あらった"],["助けた","たすけた"],
   ["開けた","あけた"],["閉めた","しめた"],["帰った","かえった"],["笑った","わらった"],["食べ終わった","たべおわった"],
   ["今何時ですか","いま なんじですか"],["駅はどこですか","えきは どこですか"],["あれは誰ですか","あれは だれですか"],["誕生日はいつですか","たんじょうびは いつですか"],["なぜ悲しいのですか","なぜ かなしいのですか"],
   ["林檎はいくつですか","りんごは いくつですか"],["何歳ですか","なんさいですか"],["これを読めますか","これを よめますか"],["音楽は好きですか","おんがくは すきですか"],["これはあなたの本ですか","これは あなたの ほんですか"],
   ["準備はできましたか","じゅんびは できましたか"],["入ってもいいですか","はいっても いいですか"],["何がほしいですか","なにが ほしいですか"],["どこに住んでいますか","どこに すんでいますか"],["何をしていますか","なにを していますか"],
   ["学校はどうでしたか","がっこうは どうでしたか"],["昼ごはんを食べましたか","ひるごはんを たべましたか"],["明日来ますか","あした きますか"],["どちらが大きいですか","どちらが おおきいですか"],["これは誰の鞄ですか","これは だれの かばんですか"],
   ["今夜","こんや"],["昨夜","ゆうべ"],["今朝","けさ"],["午後","ごご"],["夕方","ゆうがた"],
   ["昼休み","ひるやすみ"],["真夜中","まよなか"],["今週","こんしゅう"],["来週","らいしゅう"],["先週","せんしゅう"],
   ["今月","こんげつ"],["来月","らいげつ"],["先月","せんげつ"],["今年","ことし"],["来年","らいねん"],
   ["去年","きょねん"],["誕生日","たんじょうび"],["休みの日","やすみのひ"],["時計","とけい"],["時間","じかん"],
   ["音楽","おんがく"],["映画","えいが"],["物語","ものがたり"],["絵","え"],["手紙","てがみ"],
   ["お金","おかね"],["鍵","かぎ"],["地図","ちず"],["自転車","じてんしゃ"],["飛行機","ひこうき"],
   ["船","ふね"],["道","みち"],["店","みせ"],["病院","びょういん"],["動物園","どうぶつえん"]],
];

const pickInt = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
const maxHp = level => 20 + (level - 1) * 8; // §161 (user): Lv1 HP 20, +8/level
const playerMaxHp = player => equipmentValue(maxHp(player.level), gearEffects(player, 'hp'));

function shuffle(items, rng) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = pickInt(rng, 0, i);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function makeQuiz(subject, tier = 0, rng = Math.random) {
  const grade = Math.min(4, Math.max(1, tier + 1)); // §154 G1..G4
  if (subject !== 'math') {
    const rows = (subject === 'english' ? ENGLISH : JAPANESE)[grade - 1];
    const row = rows[pickInt(rng, 0, rows.length - 1)];
    const column = pickInt(rng, 0, 1);
    const answer = row[1 - column];
    const options = shuffle(rows.filter(item => item[1 - column] !== answer), rng)
      .slice(0, 3).map(item => item[1 - column]);
    const prompt = subject === 'english'
      ? (column === 0 ? '日本語では？' : '英語では？')
      : grade === 1
        ? (column === 0 ? '漢字では？' : 'ひらがなでは？')
        : (column === 0 ? '読み方は？' : '漢字で書くと？');
    const question = row[column];
    const headline = subject === 'english'
      ? `「${question}」を ${column === 0 ? '日本語' : '英語'}で？`
      : grade === 1
        ? `「${question}」を ${column === 0 ? '漢字' : 'ひらがな'}で？`
        : column === 0 ? `「${question}」の 読み方は？` : `「${question}」を 漢字で書くと？`;
    return { subject, grade, prompt, question, headline, answer, options: shuffle([answer, ...options], rng), explanation: `「${row[0]}」 ⇔ 「${row[1]}」` };
  }
  // Math per grade (§154): G1 1-2 digit add/sub (carry/borrow OK);
  // G2 times table + division (no remainder) + 2-digit x/div 1-digit;
  // G3 3-digit add/sub, 2x2 mul, division with remainder;
  // G4 fraction/decimal basics + big mul. Ranges capped for
  // cross-subject balance: math effort ~= word recall per grade.
  let question, answer, distractors, explanation;
  const num = (q, v, ex) => { question = q; answer = String(v); explanation = ex;
    distractors = [1,-1,2,-2,5,-5,10,-10].map(n => String(v + n)).filter(x => Number(x) > 0 && x !== answer); };
  const kind = pickInt(rng, 0, 3);
  if (grade === 1) {
    if (kind % 2 === 0) { const a = pickInt(rng, 3, 59), b = pickInt(rng, 3, 39);
      num(`${a} ＋ ${b}`, a + b, `${a} ＋ ${b} ＝ ${a + b}`); }
    else { const a = pickInt(rng, 11, 79), b = pickInt(rng, 3, a - 1);
      num(`${a} − ${b}`, a - b, `${a} − ${b} ＝ ${a - b}`); }
  } else if (grade === 2) {
    if (kind === 0) { const a = pickInt(rng, 2, 9), b = pickInt(rng, 2, 9);
      num(`${a} × ${b}`, a * b, `${a} × ${b} ＝ ${a * b}`); }
    else if (kind === 1) { const b = pickInt(rng, 2, 9), q = pickInt(rng, 2, 9);
      num(`${b * q} ÷ ${b}`, q, `${b * q} ÷ ${b} ＝ ${q}`); }
    else if (kind === 2) { const a = pickInt(rng, 12, 29), b = pickInt(rng, 2, 9);
      num(`${a} × ${b}`, a * b, `${a} × ${b} ＝ ${a * b}`); }
    else { const b = pickInt(rng, 2, 9), q = pickInt(rng, 11, 19);
      num(`${b * q} ÷ ${b}`, q, `${b * q} ÷ ${b} ＝ ${q}`); }
  } else if (grade === 3) {
    if (kind === 0) { const a = pickInt(rng, 120, 599), b = pickInt(rng, 110, 399);
      num(`${a} ＋ ${b}`, a + b, `${a} ＋ ${b} ＝ ${a + b}`); }
    else if (kind === 1) { const a = pickInt(rng, 300, 899), b = pickInt(rng, 110, a - 100);
      num(`${a} − ${b}`, a - b, `${a} − ${b} ＝ ${a - b}`); }
    else if (kind === 2) { const a = pickInt(rng, 12, 29), b = pickInt(rng, 12, 19);
      num(`${a} × ${b}`, a * b, `${a} × ${b} ＝ ${a * b}`); }
    else { const b = pickInt(rng, 3, 9), q = pickInt(rng, 6, 29), r = pickInt(rng, 1, b - 1);
      const askRemainder = rng() < 0.5;
      question = askRemainder ? `${b * q + r} ÷ ${b} の あまり` : `${b * q + r} ÷ ${b} の こたえ`;
      answer = String(askRemainder ? r : q);
      explanation = `${b * q + r} ÷ ${b} ＝ ${q} あまり ${r}`;
      distractors = askRemainder
        ? [...Array(b).keys(), b, b + 1].map(String).filter(x => x !== answer)
        : [q + 1, q - 1, q + 2, q + 10].map(String); }
  } else {
    if (kind === 0) { const d = pickInt(rng, 3, 9), a = pickInt(rng, 1, d - 1), b = pickInt(rng, 1, d - a);
      question = `${a}/${d} ＋ ${b}/${d}`; answer = `${a + b}/${d}`;
      explanation = `${a}/${d} ＋ ${b}/${d} ＝ ${a + b}/${d}`;
      distractors = [`${a + b}/${d + 1}`, `${a + b + 1}/${d}`, `${Math.abs(a - b) || 1}/${d}`, `${a + b}/${d * 2}`]; }
    else if (kind === 1) { const a = pickInt(rng, 11, 89) / 10, b = pickInt(rng, 11, 89) / 10;
      const v = Math.round((a + b) * 10) / 10;
      question = `${a.toFixed(1)} ＋ ${b.toFixed(1)}`; answer = v.toFixed(1);
      explanation = `${a.toFixed(1)} ＋ ${b.toFixed(1)} ＝ ${v.toFixed(1)}`;
      distractors = [v + 0.1, v - 0.1, v + 1, v - 1].filter(x => x > 0).map(x => x.toFixed(1)); }
    else if (kind === 2) { const a = pickInt(rng, 120, 399), b = pickInt(rng, 3, 9);
      num(`${a} × ${b}`, a * b, `${a} × ${b} ＝ ${a * b}`); }
    else { const d = pickInt(rng, 3, 9), a = pickInt(rng, 2, d - 1), b = pickInt(rng, 1, a - 1);
      question = `${a}/${d} − ${b}/${d}`; answer = `${a - b}/${d}`;
      explanation = `${a}/${d} − ${b}/${d} ＝ ${a - b}/${d}`;
      distractors = [`${a - b}/${d + 1}`, `${a - b + 1}/${d}`, `${a + b}/${d}`, `${a - b}/${d * 2}`]; }
  }
  const options = shuffle([answer, ...shuffle([...new Set(distractors)].filter(x => x !== answer), rng).slice(0, 3)], rng);
  return { subject, grade, prompt: '計算しよう', question, headline: question, answer, options, explanation };
}

// §147 (user): new character spawns opposite the boss — boss/tape at
// 78.8°, antipode 258.8° (x=51 -> s=(51+6.5)*96=5520 on ichichome).
const spawn = Object.freeze({ map: 'street', x: 34, y: 8, facing: 'up' }); // §159 s=3888 (273.2°), antipode of boss 95°

function freshSave(subject = null, identity = {}) {
  const starterSubject = Object.hasOwn(SUBJECTS, subject) ? subject : null;
  const starter = starterSubject ? SUBJECTS[starterSubject].starter : null;
  // NO NAME INPUT (§75, user order): the heroes have fixed names —
  // the save's name is DERIVED from the appearance (APPEARANCE_LABELS),
  // never entered by the player.
  const appearance = APPEARANCES.includes(identity.appearance) ? identity.appearance : 'pencil';
  return {
    version: 3, ...spawn, hp: maxHp(1), level: 1, exp: 0, gold: 0, steps: 0,
    name: APPEARANCE_LABELS[appearance],
    appearance,
    starterSubject, ownedSkills: starter ? [starter] : [], loadout: [starter, null, null, null],
    ownedGear: [], equipped: emptyGear(),
    housing: newHousing(),
    notes: [], chests: {}, piggyBanks: {}, field: {}, defeated: {}, defense: 0,
  };
}

function readSave(storage) {
  const initial = freshSave();
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    // §138: migrate §137 skill ids onto the new per-element set.
    if (saved && Array.isArray(saved.ownedSkills))
      saved.ownedSkills = [...new Set(saved.ownedSkills.map(id => LEGACY_SKILL_IDS[id] ?? id))];
    if (saved && Array.isArray(saved.loadout))
      saved.loadout = saved.loadout.map(id => id === null ? null : (LEGACY_SKILL_IDS[id] ?? id));
    if (saved?.version !== initial.version || !Object.hasOwn(SUBJECTS, saved.starterSubject) ||
        !Array.isArray(saved.notes) || !Array.isArray(saved.ownedSkills) ||
        !saved.ownedSkills.every(id => Object.hasOwn(SKILL_BY_ID, id)) ||
        !saved.ownedSkills.includes(SUBJECTS[saved.starterSubject].starter) ||
        !Array.isArray(saved.loadout) || saved.loadout.length !== 4 ||
        !saved.loadout.some(id => SKILL_BY_ID[id]?.kind === 'attack') ||
        !saved.loadout.every(id => id === null || saved.ownedSkills.includes(id)) ||
        !Number.isInteger(saved.x) || !Number.isInteger(saved.y) ||
        !Number.isFinite(saved.hp) || !Number.isInteger(saved.level) || saved.level < 1 ||
        !Number.isSafeInteger(saved.gold) || saved.gold < 0) return initial;
    const ownedGear = Array.isArray(saved.ownedGear) ? [...new Set(saved.ownedGear.map(id => LEGACY_GEAR_IDS[id] ?? id).filter(id => Object.hasOwn(GEAR_BY_ID, id)))] : [];
    const equipped = emptyGear();
    for (const slot of Object.keys(GEAR_SLOTS)) {
      const id = LEGACY_GEAR_IDS[saved.equipped?.[slot]] ?? saved.equipped?.[slot];
      if (ownedGear.includes(id) && GEAR_BY_ID[id].slot === slot) equipped[slot] = id;
    }
    // §54 (user order): the body slot is abolished — equipment is weapon
    // + hat only, NO clothes. A legacy save's body gear is silently
    // unequipped on load (the owned entry stays in the data, inert).
    equipped.body = null;
    // Legacy saves stored the hero as 'male'/'female'; map them onto the two
    // protagonists so an old save never silently drops the player to pencil.
    const legacyAppearance = { male: 'pencil', female: 'eraser' }[saved.appearance];
    const appearance = APPEARANCES.includes(saved.appearance) ? saved.appearance
      : legacyAppearance ?? initial.appearance;
    // §75: existing saves too — the displayed name derives from the
    // appearance; the stored player-entered name is ignored.
    const piggyBanks = saved.piggyBanks && typeof saved.piggyBanks === 'object' && !Array.isArray(saved.piggyBanks)
      ? Object.fromEntries(Object.entries(saved.piggyBanks).filter(([, at]) => Number.isFinite(at)))
      : {};
    const state = { ...initial, ...saved, ownedGear, equipped, piggyBanks, housing: housingFrom(saved.housing),
      name: APPEARANCE_LABELS[appearance],
      appearance };
    state.hp = Math.min(state.hp, playerMaxHp(state));
    return state;
  } catch {
    return initial;
  }
}

function writeSave(storage, save) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

function openChest(save, chest, now = Date.now()) {
  const readyAt = save.chests[chest.id] ?? 0;
  if (now < readyAt) return { gold: 0, remaining: readyAt - now };
  save.chests[chest.id] = now + (chest.cooldownMs ?? TUNING.chestCooldownMs);
  save.gold += chest.gold;
  return { gold: chest.gold, remaining: 0 };
}

// §109 piggy banks: shake one for a random 5-30G; that individual bank
// then stays empty for the chest-style 15-minute cooldown. Ready-at
// timestamps live in save.piggyBanks keyed by the placement-derived id.
function shakePiggyBank(save, target, now = Date.now(), rng = Math.random) {
  save.piggyBanks ??= {};
  const readyAt = save.piggyBanks[target.id] ?? 0;
  if (now < readyAt) return { gold: 0, remaining: readyAt - now };
  const gold = pickInt(rng, TUNING.piggyGoldMin, TUNING.piggyGoldMax);
  save.piggyBanks[target.id] = now + TUNING.piggyCooldownMs;
  save.gold += gold;
  return { gold, remaining: 0 };
}

const hasSkill = (save, id) => save.ownedSkills.includes(id);

function purchaseSkill(save, id) {
  if (!save.starterSubject || !Object.hasOwn(SKILL_BY_ID, id)) return false;
  const { price } = SKILL_BY_ID[id];
  if (hasSkill(save, id) || save.gold < price) return false;
  save.gold -= price;
  save.ownedSkills.push(id);
  return true;
}

function nextLoadout(save, slot, id) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= save.loadout.length || !hasSkill(save, id)) return null;
  const next = save.loadout.slice();
  const previous = next.indexOf(id);
  if (previous !== -1) next[previous] = next[slot];
  next[slot] = id;
  return next.some(skill => SKILL_BY_ID[skill]?.kind === 'attack') ? next : null;
}

const canEquipSkill = (save, slot, id) => nextLoadout(save, slot, id) !== null;

function equipSkill(save, slot, id) {
  const next = nextLoadout(save, slot, id);
  if (!next) return false;
  save.loadout = next;
  return true;
}

function rollDefense(save, rng = Math.random, foe) {
  // §134: boss guard-chance offset — defense chance comes readily.
  save.defense += pickInt(rng, TUNING.defenseMinGain, TUNING.defenseMaxGain) + (foe?.guardOffset ?? 0);
  if (save.defense < TUNING.defenseMax) return false;
  save.defense = 0;
  return true;
}

function isWeakHit(skill, foe) {
  return skill.kind === 'attack' && ELEMENTS[SUBJECTS[skill.subject].element].beats === foe.element;
}

function rolledCritical(player, rng) {
  const extra = gearEffects(player, 'critical')[0]?.grade ?? 0;
  return rng() < (Math.round(TUNING.criticalChance * 100) + extra) / 100;
}

function damageFor(skill, foe, rng = Math.random, player) {
  const weak = isWeakHit(skill, foe);
  const critical = rolledCritical(player, rng);
  const multiplier = (weak ? 2 : 1) * (critical ? 2 : 1); // §170 (user): weak x2, crit x2, both x4
  const base = skill.value * multiplier;
  const element = SUBJECTS[skill.subject].element;
  const damage = equipmentValue(base, gearEffects(player, 'attack', element));
  const instantGrade = gearEffects(player, 'instant')[0]?.grade ?? 0;
  const instant = instantGrade > 0 && !foe.boss && !foe.instantDefeatImmune && rng() < instantGrade / 100;
  return { weak, critical, multiplier, damage, instant, gearBonus: damage - Math.round(base) };
}

function healingFor(skill, player, rng = Math.random) {
  const critical = rolledCritical(player, rng);
  const base = skill.value * (critical ? 2 : 1); // §170 (user): crit x2
  const missing = Math.max(0, playerMaxHp(player) - player.hp);
  const amount = Math.min(equipmentValue(base, gearEffects(player, 'heal')), missing);
  return { critical, amount, gearBonus: amount - Math.min(Math.round(base), missing) };
}

function incomingDamageFor(player, value, element) {
  return equipmentValue(value, gearEffects(player, 'guard', element), true);
}

function recordMiss(save, quiz, selected) {
  const note = { ...quiz, selected, at: Date.now() };
  delete note.options;
  save.notes.unshift(note);
  return note;
}

const expForNext = level => (12 + (level - 1) * 8) * 5; // §168 (user): required EXP x5 (was x10 §167), Lv1->2 = 60

function rewardFor(save, foe) {
  const gap = Math.max(0, save.level - foe.level);
  const gold = Math.max(1, Math.floor(foe.gold / (1 + gap)));
  const exp = Math.max(0, Math.floor(foe.exp / (1 + gap * 2)) - gap);
  save.gold += gold;
  save.exp += exp;
  const oldLevel = save.level;
  while (save.exp >= expForNext(save.level)) {
    save.exp -= expForNext(save.level);
    save.level++;
  }
  // §169 (user): level-up bonus +50G per level gained.
  const levelBonus = (save.level - oldLevel) * 50;
  save.gold += levelBonus;
  if (oldLevel !== save.level) save.hp = playerMaxHp(save);
  return { gold, exp, levelUp: oldLevel !== save.level, levelBonus };
}

// =====================================================================
// equipment.js (ported verbatim)
// =====================================================================
const GEAR_SLOTS = Object.freeze({ weapon: 'ぶき', head: 'あたま', body: 'ふく' });
const GRADES = ['ほんのすこし', 'すこし', '', 'おおきく', 'とてもおおきく'];
// §138 (user spec, replaces §137): every image is its OWN unique
// equipment — no grade variations of one drawing. Grade (G1-G3 for
// now, no ultimate yet; more will be added later) is the option
// tier. Weapons are cool magic weapons kids want, NOT stationery.
// 목검/철검/럭키검/지팡이 and the yellow cap keep their old art.
// 하치마끼 (band) is deleted. Legacy owned ids migrate in readSave
// (LEGACY_GEAR_IDS). vest/raincoat stay inert legacy body data.
// §140: dragon-sword art made opaque; -4/-2 filenames bust cache.
const HAT_IDS = new Set(['yellow-cap','snapback','baseball-cap','army-cap','fedora','beanie','straw-hat','wizard-hat','afro-wig','crown-hat','helmet']); // §143 head slot need not be only hats (wig etc. fine); §145 hood dropped
const gearArtVer = id => ['straw-hat','wizard-hat'].includes(id) ? '-13' : HAT_IDS.has(id) ? '-12' : id === 'dragon-sword' ? '-4' : '-3'; // §141 uniform spec; §145 hats lowered in-image, -12; §146 straw/wizard redrawn, -13
const wiconGearVer = id => ['army-cap','wizard-hat'].includes(id) ? '-4' : ['afro-wig','helmet'].includes(id) ? '-3' : ['dragon-sword','beanie','straw-hat'].includes(id) ? '-2' : '';
const FAMILIES = [
  { id: 'wood-sword', slot: 'weapon', effect: 'attack', grade: 1, name: 'きのつるぎ', price: 50, color: 0xc9a06a, desc: 'きで できた つるぎ。れんしゅうに ぴったり。' },
  { id: 'magic-rod', slot: 'weapon', effect: 'attack', grade: 1, name: 'まほうのつえ', price: 75, color: 0xff8358, desc: 'さきっぽに ひが ともる まほうの つえ。' },
  { id: 'iron-sword', slot: 'weapon', effect: 'attack', grade: 2, name: 'てつのつるぎ', price: 175, color: 0xb8c4cc, desc: 'てつで できた しっかりした つるぎ。' },
  { id: 'flame-sword', slot: 'weapon', effect: 'elementAttack', element: 'fire', grade: 2, name: 'ほのおのつるぎ', price: 300, color: 0xff6a3d, desc: 'もえあがる ほのおの つるぎ。' },
  { id: 'ice-sword', slot: 'weapon', effect: 'elementAttack', element: 'water', grade: 2, name: 'こおりのつるぎ', price: 300, color: 0x7fd4ff, desc: 'きらきら ひかる こおりの つるぎ。' },
  { id: 'wind-sword', slot: 'weapon', effect: 'elementAttack', element: 'grass', grade: 2, name: 'かぜのつるぎ', price: 300, color: 0x8fd45e, desc: 'かぜと はっぱが うずまく つるぎ。' },
  { id: 'lucky-sword', slot: 'weapon', effect: 'instant', grade: 3, name: 'ラッキーソード', price: 400, color: 0xffdb82, desc: 'よつばの クローバーが ついた きんの つるぎ。' },
  { id: 'thunder-spear', slot: 'weapon', effect: 'critical', grade: 3, name: 'いかずちのやり', price: 450, color: 0xffd34d, desc: 'かみなりの ちからが やどる やり。' },
  { id: 'star-wand', slot: 'weapon', effect: 'heal', grade: 3, name: 'ほしのつえ', price: 550, color: 0xffe066, desc: 'ほしの ひかりが きらめく つえ。' },
  { id: 'dragon-sword', slot: 'weapon', effect: 'attack', grade: 3, name: 'りゅうの大剣', price: 600, color: 0x9a7fd4, desc: 'りゅうの つばさが ついた 大きな つるぎ。' },
  { id: 'yellow-cap', slot: 'head', effect: 'hp', grade: 1, name: 'きいろいぼうし', price: 50, color: 0xefbb68, desc: 'にこにこ きいろい ぼうし。' },
  { id: 'snapback', slot: 'head', effect: 'critical', grade: 1, name: 'スナップバック', price: 100, color: 0x4a7fd4, desc: 'かっこいい あおい キャップ。' },
  { id: 'army-cap', slot: 'head', effect: 'guard', grade: 1, name: 'ぐんたいぼう', price: 100, color: 0x6b7a3a, desc: 'ほしの マークの ぐんたいぼう。' },
  { id: 'baseball-cap', slot: 'head', effect: 'hp', grade: 1, name: 'やきゅうぼう', price: 100, color: 0x4caf50, desc: 'みどりの やきゅうぼう。' },
  { id: 'fedora', slot: 'head', effect: 'guard', grade: 2, name: 'ちゅうぜつぼう', price: 225, color: 0x4a4a4a, desc: 'おとなっぽい くろい ぼうし。' },
  { id: 'beanie', slot: 'head', effect: 'hp', grade: 2, name: 'ニットぼう', price: 225, color: 0x8a5fd4, desc: 'ぽんぽんが ついた あたたかい ぼうし。' },
  { id: 'straw-hat', slot: 'head', effect: 'heal', grade: 2, name: 'むぎわらぼうし', price: 225, color: 0xe8c86a, desc: 'なつに ぴったり むぎわらぼうし。' },
  { id: 'wizard-hat', slot: 'head', effect: 'heal', grade: 2, name: 'まほうつかいのぼうし', price: 225, color: 0x2a4a9a, desc: 'ほしが きらめく まほうつかいの ぼうし。' },
  { id: 'afro-wig', slot: 'head', effect: 'critical', grade: 2, name: 'アフロかつら', price: 225, color: 0x2a2a2a, desc: 'もこもこ 大きな アフロかつら。' },
  { id: 'crown-hat', slot: 'head', effect: 'critical', grade: 3, name: 'おうかん', price: 500, color: 0xffd34d, desc: 'ほうせきが ひかる きんの おうかん。' },
  { id: 'helmet', slot: 'head', effect: 'guard', grade: 3, name: 'てつのかぶと', price: 500, color: 0xb8c4cc, desc: 'きしの てつのかぶと。まもりは ばっちり。' },
  { id: 'vest', slot: 'body', effect: 'guard', grade: 1, name: 'ベスト', price: 80, color: 0x8dc483, desc: '' },
  { id: 'raincoat', slot: 'body', effect: 'elementGuard', element: 'water', grade: 1, name: 'レインコート', price: 80, color: 0x75baee, desc: '' },
];
const LEGACY_GEAR_IDS = Object.freeze({
  'sword-1': 'wood-sword', 'sword-2': 'wood-sword', 'sword-3': 'iron-sword', 'sword-4': 'iron-sword', 'sword-5': 'dragon-sword',
  'keen-sword-1': 'iron-sword', 'keen-sword-2': 'iron-sword', 'keen-sword-3': 'iron-sword', 'keen-sword-4': 'dragon-sword', 'keen-sword-5': 'dragon-sword',
  'lucky-sword-1': 'lucky-sword', 'lucky-sword-2': 'lucky-sword', 'lucky-sword-3': 'lucky-sword', 'lucky-sword-4': 'lucky-sword', 'lucky-sword-5': 'lucky-sword',
  'fire-rod-1': 'magic-rod', 'fire-rod-2': 'flame-sword', 'fire-rod-3': 'flame-sword', 'fire-rod-4': 'flame-sword', 'fire-rod-5': 'flame-sword',
  'water-rod-1': 'magic-rod', 'water-rod-2': 'ice-sword', 'water-rod-3': 'ice-sword', 'water-rod-4': 'ice-sword', 'water-rod-5': 'ice-sword',
  'grass-rod-1': 'magic-rod', 'grass-rod-2': 'wind-sword', 'grass-rod-3': 'wind-sword', 'grass-rod-4': 'wind-sword', 'grass-rod-5': 'wind-sword',
  'cap-1': 'yellow-cap', 'cap-2': 'yellow-cap', 'cap-3': 'baseball-cap', 'cap-4': 'beanie', 'cap-5': 'crown-hat',
  'hood': 'fedora', // §145 hood dropped (user); guard G2/45G -> fedora, same effect/grade/price
  'beret': 'wizard-hat', 'band-1': 'wizard-hat', 'band-2': 'wizard-hat', 'band-3': 'straw-hat', 'band-4': 'fedora', 'band-5': 'crown-hat',
  'ruler-band-1': 'fedora', 'ruler-band-2': 'fedora', 'ruler-band-3': 'fedora', 'ruler-band-4': 'helmet', 'ruler-band-5': 'helmet',
  'star-clip-1': 'snapback', 'star-clip-2': 'snapback', 'star-clip-3': 'crown-hat', 'star-clip-4': 'crown-hat', 'star-clip-5': 'crown-hat',
});
const GEAR = Object.freeze(FAMILIES.map(f => Object.freeze({ ...f, family: f.id })));
const GEAR_BY_ID = Object.freeze(Object.fromEntries(GEAR.map(item => [item.id, item])));
const emptyGear = () => ({ weapon: null, head: null, body: null });
const hasGear = (save, id) => save.ownedGear.includes(id);

function purchaseGear(save, id) {
  if (!save.starterSubject || !Object.hasOwn(GEAR_BY_ID, id)) return false;
  const { price } = GEAR_BY_ID[id];
  if (hasGear(save, id) || save.gold < price) return false;
  save.gold -= price;
  save.ownedGear.push(id);
  return true;
}

function setGear(save, slot, id) {
  if (!Object.hasOwn(GEAR_SLOTS, slot) || (id !== null && (!hasGear(save, id) || GEAR_BY_ID[id]?.slot !== slot))) return false;
  save.equipped[slot] = id;
  return true;
}

function gearEffects(save, effect, element) {
  // §54: body-slot items (vest/raincoat) never apply effects any more —
  // the slot is abolished even if a legacy save still lists one.
  return Object.values(save?.equipped ?? {}).map(id => GEAR_BY_ID[id]).filter(item => item && item.slot !== 'body' &&
    (item.effect === effect || (item.effect === `element${effect[0].toUpperCase()}${effect.slice(1)}` && item.element === element)));
}

function equipmentValue(value, effects, decrease = false) {
  const base = Math.round(value);
  if (!effects.length || value <= 0) return base;
  const rate = effects.reduce((total, item) => total + item.grade, 0) / 100;
  const minimum = Math.max(...effects.map(item => item.grade));
  const adjusted = Math.round(value * (decrease ? 1 - rate : 1 + rate));
  return decrease ? Math.max(1, Math.min(adjusted, base - minimum)) : Math.max(adjusted, base + minimum);
}

const GEAR_ELEMENT_NAMES = { fire: 'ひ', water: 'みず', grass: 'くさ' };
function gearDescription(item) {
  const how = GRADES[item.grade - 1];
  const element = GEAR_ELEMENT_NAMES[item.element];
  const phrases = {
    attack: ['こうげきダメージが', 'ふえる'],
    elementAttack: [`${element}の こうげきダメージが`, 'ふえる'],
    critical: ['クリティカルが', 'でやすくなる'],
    instant: ['いちげきで かつ ことが', 'ふえる'],
    hp: ['さいだいHPが', 'ふえる'],
    heal: ['かいふくりょうが', 'ふえる'],
    guard: ['うける ダメージが', 'へる'],
    elementGuard: [`${element}の ダメージが`, 'へる'],
  };
  return [phrases[item.effect][0], how, phrases[item.effect][1]].filter(Boolean).join(' ');
}

// =====================================================================
// housing.js (ported verbatim)
// =====================================================================
const STARTER_HOME = 'home-start';
const RARITIES = ['N', 'R', 'SR', 'SSR', 'SSSR'];
const HIGH_FIRST = [...RARITIES].reverse();
const LOOT = Object.freeze({ N: [.15, 12], R: [.03, 24], SR: [.01, 40], SSR: [.003, 75], SSSR: [.001, 120] }); // §179 (user): N drop 8%→15%
// §101 (user order): sticker-shop prices by rarity — decor had no
// price data; N 30 / R 80 / SR 200 / SSR 400 / SSSR 800.
// §120 (user order): character cosmetic items deleted entirely
// (magic-circle etc.) — DECOR is sky stickers only; old saves'
// cosmetic entries are silently dropped in housingFrom.
// §139 (user): inner outline darker/bolder inside the white border
// (decor-*-2 / icon-decor-*-2 art, cache-busted names).
// §138 (user spec): 30 common stickers, real die-cut sticker feel
// (white border, doodle crayon), sizes S/M/L mixed. Prices keep the
// §101 rarity ladder. §137 ids star/heart/rainbow/fish/rocket/
// pencil-pal/eraser-pal/crown carry over; sun-face/galaxy migrate.
const DECOR = Object.freeze([
  { id: 'star', name: 'ほしシール', rarity: 'N', size: 'M', width: 1, height: 1, blocks: false, price: 150, desc: '' },
  { id: 'moon', name: 'つきシール', rarity: 'R', size: 'M', width: 1, height: 1, blocks: false, price: 400, desc: '' },
  { id: 'sun', name: 'たいようシール', rarity: 'N', size: 'M', width: 1, height: 1, blocks: false, price: 150, desc: '' },
  { id: 'rainbow', name: 'にじシール', rarity: 'R', size: 'L', width: 2, height: 2, blocks: false, price: 400, desc: '' },
  { id: 'cloud', name: 'くもシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, price: 150, desc: '' },
  { id: 'rocket', name: 'ロケットシール', rarity: 'R', size: 'M', width: 1, height: 1, blocks: false, price: 400, desc: '' },
  { id: 'cat', name: 'ねこシール', rarity: 'N', size: 'M', width: 1, height: 1, blocks: false, price: 150, desc: '' },
  { id: 'dog', name: 'いぬシール', rarity: 'N', size: 'M', width: 1, height: 1, blocks: false, price: 150, desc: '' },
  { id: 'rabbit', name: 'うさぎシール', rarity: 'R', size: 'S', width: 1, height: 1, blocks: false, price: 400, desc: '' },
  { id: 'bear', name: 'くまシール', rarity: 'R', size: 'M', width: 1, height: 1, blocks: false, price: 400, desc: '' },
  { id: 'penguin', name: 'ペンギンシール', rarity: 'SR', size: 'M', width: 1, height: 1, blocks: false, price: 1000, desc: '' },
  { id: 'fish', name: 'さかなシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, price: 150, desc: '' },
  { id: 'cake', name: 'ケーキシール', rarity: 'R', size: 'M', width: 1, height: 1, blocks: false, price: 400, desc: '' },
  { id: 'icecream', name: 'アイスシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, price: 150, desc: '' },
  { id: 'strawberry', name: 'いちごシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, price: 150, desc: '' },
  { id: 'donut', name: 'ドーナツシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, price: 150, desc: '' },
  { id: 'candy', name: 'キャンディシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, price: 150, desc: '' },
  { id: 'pencil-pal', name: 'えんぴつくんシール', rarity: 'SR', size: 'L', width: 2, height: 2, blocks: false, price: 1000, desc: '' },
  { id: 'eraser-pal', name: 'けしごむちゃんシール', rarity: 'SR', size: 'L', width: 2, height: 2, blocks: false, price: 1000, desc: '' },
  { id: 'crayon', name: 'クレヨンシール', rarity: 'R', size: 'S', width: 1, height: 1, blocks: false, price: 400, desc: '' },
  { id: 'eraser', name: 'けしごむシール', rarity: 'R', size: 'S', width: 1, height: 1, blocks: false, price: 400, desc: '' },
  { id: 'scissors', name: 'はさみシール', rarity: 'R', size: 'M', width: 1, height: 1, blocks: false, price: 400, desc: '' },
  { id: 'car', name: 'くるまシール', rarity: 'SR', size: 'L', width: 2, height: 2, blocks: false, price: 1000, desc: '' },
  { id: 'airplane', name: 'ひこうきシール', rarity: 'SR', size: 'L', width: 2, height: 2, blocks: false, price: 1000, desc: '' },
  { id: 'boat', name: 'ふねシール', rarity: 'SSR', size: 'L', width: 2, height: 2, blocks: false, price: 2000, desc: '' },
  { id: 'crown', name: 'おうかんシール', rarity: 'SSSR', size: 'M', width: 1, height: 1, blocks: false, price: 4000, desc: '' },
  { id: 'heart', name: 'ハートシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, price: 150, desc: '' },
  { id: 'lightning', name: 'かみなりシール', rarity: 'SR', size: 'S', width: 1, height: 1, blocks: false, price: 1000, desc: '' },
  { id: 'flower', name: 'はなシール', rarity: 'N', size: 'S', width: 1, height: 1, blocks: false, price: 150, desc: '' },
  { id: 'butterfly', name: 'ちょうちょシール', rarity: 'R', size: 'S', width: 1, height: 1, blocks: false, price: 400, desc: '' },
]);
const LEGACY_DECOR_IDS = Object.freeze({
  'flower-pot': 'star', 'patch-rug': 'rainbow', 'map-desk': 'pencil-pal',
  'glass-shelf': 'crown', 'star-fountain': 'crown',
  'sun-face': 'sun', 'galaxy': 'crown',
});
const DECOR_BY_ID = Object.freeze(Object.fromEntries(DECOR.map(item => [item.id, item])));
// §119 (user order): PLANET decor — the twisted drawer objects are
// gacha-only now (no pre-placed copies on earth) and decorate the
// PLANET itself (ground, front/back layer), while DECOR above stays
// the common SKY stickers (shop §101 + battle drops). id = texture
// key; img = DOM picture for inventory/gacha panels; sink = base
// burial when placed on the ground (same values as §112–§114
// placements). Rarities Muse-set per brief: mushroom N, pot N,
// rock R, tree SR, lamp SSR.
const PLANET_DECOR = Object.freeze([
  { id: 'pin-mushroom', name: 'がびょうキノコ', rarity: 'N', img: 'assets/pin-mushroom2.png', sink: 3 },
  { id: 'pencil-pot', name: 'えんぴつばち', rarity: 'N', img: 'assets/pencil-pot3.png', sink: 4 },
  { id: 'button-rock', name: 'ボタンいわ', rarity: 'R', img: 'assets/button-rock3.png', sink: 5 },
  { id: 'memo-tree', name: 'メモのき', rarity: 'SR', img: 'assets/memo-tree.png', sink: 8 },
  { id: 'pencil-lamp', name: 'えんぴつとう', rarity: 'SSR', img: 'assets/pencil-lamp3.png', sink: 6 },
]);
const PLANET_DECOR_BY_ID = Object.freeze(Object.fromEntries(PLANET_DECOR.map(item => [item.id, item])));
const knownPlanetDecor = id => typeof id === 'string' && Object.hasOwn(PLANET_DECOR_BY_ID, id);
// §108 (user order): vending-machine gacha — 50G a pull into the
// housing owned counts (duplicates fine). §119: the pool is the
// earth PLANET decor above, NOT the sky stickers. Rarity odds
// N 60 / R 25 / SR 10 / SSR 4 / SSSR 1 (%), then uniform within
// the rarity; no SSSR planet item exists yet, so an SSSR roll
// falls to the SSR pool (effective SSR 5%). Price/odds Muse-set,
// user-adjustable.
const GACHA_PRICE = 50;
// §124 (user order): capsule ball fancier by rolled rarity — the
// plain red/blue ball is N; R/SR/SSR/SSSR progressively gain band,
// gem, crown, wings. Shown only in the pull beat (§125: user
// asked why the result screen showed the ball — removed there).
const GACHA_CAPSULE = Object.freeze({
  N: 'assets/icon-vending.png', R: 'assets/capsule-r.png',
  SR: 'assets/capsule-sr.png', SSR: 'assets/capsule-ssr.png',
  SSSR: 'assets/capsule-sssr.png',
});
const GACHA_ODDS = Object.freeze([['N', .60], ['R', .25], ['SR', .10], ['SSR', .04], ['SSSR', .01]]);
function rollGacha(rng = Math.random) {
  const roll = rng();
  let rarity = 'SSSR', cumulative = 0;
  for (const [rank, odds] of GACHA_ODDS) {
    cumulative += odds;
    if (roll < cumulative) { rarity = rank; break; }
  }
  let pool = PLANET_DECOR.filter(item => item.rarity === rarity);
  if (!pool.length) pool = PLANET_DECOR.filter(item => item.rarity === 'SSR');
  const item = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  // §124: rolledRarity drives the capsule ball (SSSR roll shows the
  // SSSR ball even though the item falls back to the SSR pool).
  return { ...item, rolledRarity: rarity };
}
const GIFT = ['N', 'SR', 'SSSR'];
const zeros = () => Object.fromEntries(RARITIES.map(rank => [rank, 0]));

function newHousing() {
  // §102 (user order): housing = stickers stuck on the planet itself.
  // stickers: [{ itemId, planet, angleDeg, heightAboveSurface }] in
  // PLANET-RELATIVE world coordinates (angle convention = placements.js:
  // 0° top, clockwise; height = world units above the surface line).
  // items[] stays the OWNED count (shop §101 + battle drops share it);
  // placing a sticker does NOT decrement it — available = owned - placed.
  return { homes: [STARTER_HOME], items: {}, placed: {}, stickers: [], wins: 0, tutorial: 0, due: 5, pity: zeros(), found: [] };
}
const stickerPlacedCount = (housing, id) =>
  (housing.stickers ?? []).filter(p => p.itemId === id).length;
const stickerAvailable = (housing, id) =>
  Math.max(0, (housing.items[id] ?? 0) - stickerPlacedCount(housing, id));

const _count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
const homeKey = key => typeof key === 'string' && /^[a-z][a-z0-9-]*$/.test(key) && !Object.hasOwn(Object.prototype, key);
const knownDecor = id => typeof id === 'string' && Object.hasOwn(DECOR_BY_ID, id);
const coordinate = value => Number.isSafeInteger(value);

function housingFrom(value) {
  const state = newHousing();
  state.homes = [...new Set([STARTER_HOME, ...(Array.isArray(value?.homes) ? value.homes.filter(homeKey) : [])])];
  for (const item of [...DECOR, ...PLANET_DECOR]) {
    const amount = _count(value?.items?.[item.id]);
    if (amount) state.items[item.id] = amount; // §101: duplicates allowed
  }
  // §137: legacy furniture-sticker ids migrate onto the new sticker
  // set (same rarity) so owned counts survive.
  for (const [legacy, id] of Object.entries(LEGACY_DECOR_IDS)) {
    const amount = _count(value?.items?.[legacy]);
    if (amount) state.items[id] = (state.items[id] ?? 0) + amount;
  }
  const migrateId = id => LEGACY_DECOR_IDS[id] ?? id;
  for (const home of state.homes) if (Array.isArray(value?.placed?.[home])) {
    state.placed[home] = value.placed[home].filter(item => knownDecor(migrateId(item?.id)) &&
      coordinate(item.x) && coordinate(item.y)).map(({ id, x, y }) => ({ id: migrateId(id), x, y }));
  }
  // §102: sticker placements round-trip EXACTLY (floats preserved by
  // JSON); only shape-valid entries survive, angle normalised to
  // [0,360). No viewport clamping ever (user order: a sticker placed
  // at a tablet's sky edge may be off-screen on a phone — fine).
  // §119: entries carry kind ('sky' sticker / 'planet' decor) and,
  // for planet decor, layer ('back' behind hero / 'front' occluding).
  // Old saves have neither — kind derives from the item catalog and
  // layer defaults to 'back', so they load unchanged.
  if (Array.isArray(value?.stickers)) {
    state.stickers = value.stickers
      .filter(p => (knownDecor(migrateId(p?.itemId)) || knownPlanetDecor(p?.itemId)) && typeof p.planet === 'string' &&
        Number.isFinite(p.angleDeg) && Number.isFinite(p.heightAboveSurface))
      .map(p => ({ itemId: migrateId(p.itemId), planet: p.planet,
        kind: knownPlanetDecor(p.itemId) ? 'planet' : 'sky',
        layer: p.layer === 'front' ? 'front' : 'back',
        angleDeg: ((p.angleDeg % 360) + 360) % 360,
        heightAboveSurface: p.heightAboveSurface }));
  }
  state.wins = _count(value?.wins);
  state.tutorial = Math.min(GIFT.length, _count(value?.tutorial));
  state.due = _count(value?.due) || 5;
  state.found = Array.isArray(value?.found) ? RARITIES.filter(rank => value.found.includes(rank)) : [];
  for (const rank of RARITIES) state.pity[rank] = Math.min(LOOT[rank][1], _count(value?.pity?.[rank]));
  return state;
}

function randomRank(rng) {
  let roll = rng();
  for (const rank of HIGH_FIRST) {
    if (roll < LOOT[rank][0]) return rank;
    roll -= LOOT[rank][0];
  }
}

function giveDecor(housing, item, houseLoot) {
  // §101 (user order): duplicate acquisition allowed for every item.
  housing.items[item.id] = (housing.items[item.id] ?? 0) + 1;
  if (!housing.found.includes(item.rarity)) housing.found.push(item.rarity);
  houseLoot.push(item.id);
  return true;
}

function awardDecor(housing, rng = Math.random) {
  housing.wins++;
  const houseLoot = [];
  const natural = randomRank(rng);
  const teaching = housing.tutorial < GIFT.length;
  if (!teaching) for (const rank of RARITIES) housing.pity[rank] = Math.min(LOOT[rank][1], housing.pity[rank] + 1);
  const highest = HIGH_FIRST.find(rank => rank === natural || housing.pity[rank] >= LOOT[rank][1]);
  if (highest) {
    const options = DECOR.filter(item => item.rarity === highest);
    const picked = options[Math.min(options.length - 1, Math.floor(rng() * options.length))];
    if (giveDecor(housing, picked, houseLoot) && !teaching) housing.pity[highest] = 0;
  }
  if (teaching) {
    const rank = GIFT[housing.tutorial];
    const appeared = houseLoot.some(id => DECOR_BY_ID[id].rarity === rank);
    if (housing.wins >= housing.due || (appeared && (housing.tutorial > 0 || housing.wins >= 3))) {
      if (!housing.found.includes(rank)) giveDecor(housing, DECOR.find(item => item.rarity === rank), houseLoot);
      housing.tutorial++;
      housing.due = housing.wins + 10;
    }
  }
  return houseLoot;
}

const placementsFor = (housing, home) => housing?.placed?.[home] ?? [];
const inPlacement = (area, x, y) => !!area && coordinate(x) && coordinate(y) &&
  x >= area.x && y >= area.y && x < area.x + area.width && y < area.y + area.height;

function furnitureAt(housing, home, x, y) {
  return placementsFor(housing, home).find(item => inPlacement({ ...DECOR_BY_ID[item.id], x: item.x, y: item.y }, x, y));
}

function placeFurniture(housing, home, area, id, x, y) {
  if (!housing.homes.includes(home) || !knownDecor(id) || !housing.items[id]) return false;
  const { width, height } = DECOR_BY_ID[id];
  if (!inPlacement(area, x, y) || !inPlacement(area, x + width - 1, y + height - 1)) return false;
  for (let dy = 0; dy < height; dy++) for (let dx = 0; dx < width; dx++) {
    if (furnitureAt(housing, home, x + dx, y + dy)) return false;
  }
  (housing.placed[home] ??= []).push({ id, x, y });
  if (--housing.items[id] === 0) delete housing.items[id];
  return true;
}

function storeFurniture(housing, home, x, y) {
  if (!housing.homes.includes(home)) return false;
  const item = furnitureAt(housing, home, x, y);
  if (!item) return false;
  housing.placed[home].splice(housing.placed[home].indexOf(item), 1);
  housing.items[item.id] = (housing.items[item.id] ?? 0) + 1;
  return true;
}

function nearestHome(homes, owned, point) {
  let nearest, distance = Infinity;
  for (const home of homes) {
    if (!owned.includes(home.id)) continue;
    const gap = Math.abs(home.x + 2 - point.x) + Math.abs(home.y + 4 - point.y);
    if (gap < distance) { nearest = home; distance = gap; }
  }
  return nearest;
}

// =====================================================================
// hero-identity.js — appearance choices replaced by the two protagonists
// (user design: 연필군/지우개짱 replace the old male/female characters)
// =====================================================================
const APPEARANCES = ['pencil', 'eraser'];
const APPEARANCE_LABELS = Object.freeze({ pencil: 'えんぴつくん', eraser: 'けしごむちゃん' });
// (DEFAULT_NAME / cleanHeroName removed in §75 — names are fixed.)


// =====================================================================
// dialogue.js (ported verbatim)
// =====================================================================
const YOMIGANA = /([0-9]*\p{Script=Han}+)\(([\p{Script=Hiragana}ー]+)\)/gu;
const MINUTE_READINGS = [
  'れいふん', 'いっぷん', 'にふん', 'さんぷん', 'よんぷん', 'ごふん', 'ろっぷん', 'ななふん',
  'はっぷん', 'きゅうふん', 'じゅっぷん', 'じゅういっぷん', 'じゅうにふん', 'じゅうさんぷん', 'じゅうよんぷん', 'じゅうごふん',
];

function parseDialogue(source) {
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

function dialogueLabel(parts, useReading = false) {
  return parts.map(part => typeof part === 'string' ? part : useReading ? part.reading : part.base).join('');
}

function closedChestDialogue(remainingMs) {
  const minutes = Math.ceil(remainingMs / 60_000);
  const reading = MINUTE_READINGS[minutes];
  const suffix = [0, 1, 3, 4, 6, 8].includes(minutes % 10) ? 'ぷん' : 'ふん';
  const time = reading ? `${minutes}分(${reading})` : `${minutes} 分(${suffix})`;
  return {
    name: '宝箱(たからばこ)',
    lines: [`からっぽ。あと ${time}ほどでもう一度(いちど)開(あ)けられるよ。`],
    cursor: 0,
  };
}

// =====================================================================
// content/residents.js (ported verbatim)
// =====================================================================
const RESIDENT_TEMPLATES = Object.freeze({
  // ALL old-game resident templates REMOVED by user order — the monsters
  // (リク / しずくん / はっぱまる, §15) and the guide/sign NPCs (§26 content
  // sweep): old content does not fit the 文具世界 stationery concept. The
  // battle system stays and will serve future stationery-world monsters;
  // future stationery NPCs will get new templates here.
});

function placeResident(template, placement) {
  if (!Object.hasOwn(RESIDENT_TEMPLATES, template)) throw new Error(`住人の種類が見つかりません: ${template}`);
  return { ...RESIDENT_TEMPLATES[template], ...placement };
}

// =====================================================================
// content/shops.js (ported verbatim)
// =====================================================================
const SHOP_ROLES = Object.freeze({
  head: { label: 'ぼうし', type: 'gear', x: 4, y: 7, ink: 0x9a7956, light: 0xe5bf8a,
    wares: ['gear-yellow-cap', 'gear-snapback', 'gear-baseball-cap', 'gear-army-cap', 'gear-fedora', 'gear-beanie', 'gear-straw-hat', 'gear-wizard-hat', 'gear-afro-wig', 'gear-crown-hat', 'gear-helmet'] },
  body: { label: 'ふく', type: 'gear', x: 8, y: 7, ink: 0xaf725b, light: 0xffc596,
    wares: ['gear-vest', 'gear-raincoat'] },
  weapon: { label: 'ぶき', type: 'gear', x: 6, y: 11, ink: 0x9a5d51, light: 0xe5b495,
    wares: ['gear-wood-sword', 'gear-magic-rod', 'gear-iron-sword', 'gear-flame-sword', 'gear-ice-sword', 'gear-wind-sword', 'gear-lucky-sword', 'gear-thunder-spear', 'gear-star-wand', 'gear-dragon-sword'] },
  english: { label: 'えいごの わざ', type: 'skill', x: 14, y: 7, ink: 0x577d9a, light: 0xa8d4f2,
    wares: ['skill-wave', 'skill-tide', 'skill-water-cannon', 'skill-tsunami', 'skill-spring'] },
  math: { label: 'さんすうの わざ', type: 'skill', x: 18, y: 7, ink: 0x696b9d, light: 0xc5c0ec,
    wares: ['skill-spark', 'skill-sun', 'skill-fire-tornado', 'skill-dragon-breath', 'skill-campfire', 'skill-heal'] },
  japanese: { label: 'こくごの わざ', type: 'skill', x: 16, y: 11, ink: 0x946884, light: 0xe9b2c7,
    wares: ['skill-petal', 'skill-bloom', 'skill-vine-whip', 'skill-petal-storm', 'skill-dew'] },
});

// Extra shop labels for roles that are not interior merchants.
// 'armor' (§47) is the field weapon-b shop: originally the ぼうし (head)
// + ふく (body) merchants combined; since §54 abolished the body slot
// it stocks head gear only — see FIELD_SHOP_ROLES below.
const SHOP_LABELS = Object.freeze({ armor: 'ぼうぐ', sticker: 'シールショップ' });

function makeShop(id, staff) {
  const furniture = [], targets = [];
  for (const [role, { x, y }] of Object.entries(SHOP_ROLES)) {
    const appearance = staff[role] === 'female' ? 'female' : 'male';
    furniture.push({ type: 'shop-merchant', x, y: y - 1, frame: `${role}-${appearance}` });
    furniture.push({ type: 'shop-stand', x, y, width: 3, role });
    targets.push({ id: `${id}-merchant-${role}`, kind: 'merchant', role, x, y,
      trigger: 'front', frontWidth: 3, markerHeight: 14 });
  }
  return { furniture, targets };
}

// =====================================================================
// content/room-layouts.js (ported verbatim)
// =====================================================================
const ROOM_LAYOUTS = [
  {
    furniture: [{ type: 'bed', x: 6, y: 6 }, { type: 'shelf', x: 10, y: 5 }, { type: 'table', x: 10, y: 8 }, { type: 'plant', x: 16, y: 10 }],
    walls: [],
  },
  {
    furniture: [{ type: 'bed', x: 15, y: 6 }, { type: 'shelf', x: 8, y: 5 }, { type: 'table', x: 14, y: 8 }, { type: 'plant', x: 6, y: 11 }, { type: 'bench', x: 8, y: 9 }],
    walls: [{ x: 11, y: 5 }, { x: 11, y: 6 }, { x: 11, y: 7 }],
  },
  {
    furniture: [{ type: 'bed', x: 14, y: 6 }, { type: 'shelf', x: 14, y: 5 }, { type: 'table', x: 8, y: 8 }, { type: 'plant', x: 15, y: 10 }, { type: 'shelf', x: 11, y: 5 }],
    walls: [{ x: 5, y: 7 }, { x: 6, y: 7 }, { x: 7, y: 7 }, { x: 12, y: 8 }, { x: 13, y: 8 }],
  },
  {
    theme: 'shop', bounds: { left: 2, right: 21, top: 5, bottom: 13 },
    furniture: [{ type: 'plant', x: 2, y: 11 }, { type: 'plant', x: 20, y: 11 }],
    walls: [],
  },
  {
    theme: 'home', bounds: { left: 8, top: 5, right: 15, bottom: 13 },
    furniture: [{ type: 'bed', x: 13, y: 7 }, { type: 'plant', x: 14, y: 11 }],
    walls: [],
  },
];

// =====================================================================
// WORLD MODEL — planet/arc based (the top-view tile engine is DELETED:
// no tile coordinates, no grid BFS, no tile-map regions anywhere).
// Every world position is a continuous arc position `s`: arc px along
// the planet surface from the planet's west edge (native 1280x720-space
// px; TILEPX = the arc length of one original content unit).
// =====================================================================
const TILEPX = 96;
const arcX = (left, x) => (x - left + 0.5) * TILEPX;

// Planet geometry: every planet is a FULL CIRCLE (user design: walking
// far enough in one direction returns you to the start). The disc radius
// is BASE_R world units, so the walkable arc is the whole circumference
// CIRC and every arc position wraps modulo CIRC — the street has no
// planet "ends". (BASE_R is defined here, with the world model, because
// bootResidents() runs during initial script evaluation, long before
// the scene section; it used to sit there and would TDZ-throw here.)
const BASE_R = 1024;                   // legacy fallback radius only
// (FRONT_DY deleted in §25: this is an orthographic SIDE view, not
// perspective — the front layer shares the EXACT centre/radius of the
// back layer; front/back depth comes only from render order and the
// front copy's random phase offset.)
// §34 (user-designed terrain): planet radius is a per-planet PARAMETER
// (planet.R). The terrain is a UV-mapped ring MESH built from one
// hand-drawn band texture — not a fixed-size disc image — so any radius
// renders the same art at ~1:1 texel density. ACTIVE_R / CIRC track the
// ACTIVE planet; every arc→angle conversion and wrap reads them, so
// grounding, rotation rate (speed / R), tape placement and lap length
// all follow from R automatically.
let ACTIVE_R = 815; // §159 4-tile minimum
let CIRC = 2 * Math.PI * ACTIVE_R;     // active planet's circumference — one full lap
function setActivePlanet(planet) {
  if (!planet) return;
  ACTIVE_R = planet.R ?? BASE_R;
  CIRC = 2 * Math.PI * ACTIVE_R;
}
const BUFFER_PX = 165;                 // camera deadzone half-width (arc px around the anchor): inside it only the hero moves, the world is still; past it the world rotates 1:1 with the player (§24)
const wrapS = s => ((s % CIRC) + CIRC) % CIRC;
// Shortest signed delta from b to a on the circle, in (-CIRC/2, CIRC/2].
const wrapDelta = (a, b) => { const d = wrapS(a - b); return d > CIRC / 2 ? d - CIRC : d; };
const wrapDist = (a, b) => Math.abs(wrapDelta(a, b));

const _shopAoi = makeShop('aoi', { head: 'female', body: 'male', weapon: 'female',
  english: 'male', math: 'female', japanese: 'male' });

// Tape strips: the walkable washi-tape roads between planets (kept
// mechanic). Standing at a tape and interacting travels to the other end.
const TAPES = Object.freeze([
  { id: 'tape-north', kind: 'tape', planet: 'ichichome', s: 1351, // §159 4-tile earth, boss/tape 95°
    toPlanet: 'north-bank', toS: 2026 }, // §190 school tape 95° on R=1222
  { id: 'tape-south', kind: 'tape', planet: 'north-bank', s: 2026, // §190
    toPlanet: 'ichichome', toS: 1351 }, // §159
  // §191 (user): sky-blue tape school -> village (planet 3), guarded
  // by the teacher boss; return tape on village is unguarded.
  { id: 'tape-village', kind: 'tape', planet: 'north-bank', s: 5865, // 275° on R=1222
    toPlanet: 'village', toS: 2026, tex: 'tape-sky2', guard: true },
  { id: 'tape-school', kind: 'tape', planet: 'village', s: 2026, // 95°
    toPlanet: 'north-bank', toS: 5865, tex: 'tape-sky2' },
]);

const PLANET_ICHICHOME = {
  id: 'ichichome', name: 'つくえのなかのせかい', disc: 'disc-earth', nextDisc: 'next-mint', R: 815, // §159: 4 band tiles (circ≈5121), minimum world size
  left: -6, tiles: 32, saveY: 8, minS: 24, maxS: 5056,
  houses: [
    { id: STARTER_HOME, title: 'わたしの いえ', planet: 'ichichome', s: arcX(-6, 6), doorS: arcX(-6, 6),
      layout: 4, signpost: true,
      placement: { x: 9, y: 6, width: 3, height: 3 },
      interactables: [{ id: 'home-furniture-sign', kind: 'decorate', x: 12, y: 10, asset: 'signpost' }] },
    { id: 'asa', title: '朝日の家', planet: 'ichichome', s: arcX(-6, 4), doorS: arcX(-6, 4), layout: 0,
      interactables: [{ kind: 'chest', id: 'asa', x: 15, y: 6, gold: 5 }] },
    { id: 'aoi', title: 'ぶきや', planet: 'ichichome', s: arcX(-6, 15), doorS: arcX(-6, 15), layout: 3,
      signpost: true,
      furniture: _shopAoi.furniture, interactables: _shopAoi.targets },
    { id: 'hanami', title: '花だなの家', planet: 'ichichome', s: arcX(-6, 4) + 260, doorS: arcX(-6, 4) + 260, layout: 2,
      interactables: [{ kind: 'chest', id: 'hanami', x: 7, y: 6, gold: 7 }] },
    { id: 'minato', title: '運河のそばの家', planet: 'ichichome', s: arcX(-6, 15) + 260, doorS: arcX(-6, 15) + 260, layout: 0, mirror: true,
      interactables: [{ kind: 'chest', id: 'minato', x: 7, y: 6, gold: 6 }] },
  ],
  // Planet-native placement (§23, user top priority #2): designed in arc
  // coordinates over the FULL circumference — the old layout squeezed the
  // top-view street map's coordinates into s∈[24,2496] (38% of the circle),
  // crowded and overlapping, with the back side empty. Fixed points the
  // design respects: spawn s=5520 (§147 antipode of boss), tape s=1680 (zone kept clear of
  // props), dressing signposts s=1704/336, lot signposts at s=1435/2299.
  // Rhythm: plaza cluster near spawn, then alternating
  // trees (variants alternate), lamps at long intervals, and quiet
  // negative-space stretches on the back side with only low accents.
  // Every centre gap ≥ the two sprites' half-width sum (no overlaps).
  props: [ // §159 scaled to 4-tile circumference
    { type: 'shrub-bed', s: 166 },
    { type: 'tree', s: 466 }, { type: 'tree-gold', s: 700 },
    { type: 'bench', s: 840 },
    { type: 'flowers', s: 1254 },
    { type: 'lamp', s: 1654 },
    { type: 'tree', s: 1800 }, { type: 'flowers', s: 2034 },
    { type: 'tree-gold', s: 2300 }, { type: 'shrub-bed', s: 2566 },
    { type: 'lamp', s: 2900 },
    { type: 'tree', s: 3200 }, { type: 'flowers', s: 3500 },
    { type: 'tree-gold', s: 3766 }, { type: 'planter-pink', s: 3966 },
    { type: 'bench', s: 4134 },
  ],
  // Content sweep (§26, user blanket order): ALL old-game field content
  // is deleted — the fish-feed spot and the ported guide/sign NPCs with
  // their old dialogue are gone. The two signposts remain as pure
  // set-dressing (no text, no talk target) at their §23 fixed points.
  spots: [],
  signs: [1568, 576], // §159 scaled
  residents: [],
};

// §190 (user, 2026-12-14): WORLD 2 = school, 6 band tiles
// (R=1222, circ≈7679). Replaces the north-bank placeholder; the id
// stays 'north-bank' so existing saves/housing keep working.
// Floor band = user-approved school corridor cross-section
// (bright wood floor / concrete slab+pipes / earth). Content
// (shops common, clinic, vending, piggy, foes, teacher boss
// guarding the tape) lives in placements.js like world 1.
const PLANET_NORTH_BANK = {
  id: 'north-bank', name: 'がっこう', disc: 'disc-mint', nextDisc: 'next-earth', R: 1222,
  band: { tex: 'band-school', fill: 0x4a3423 },
  left: 9, tiles: 17, saveY: -9, minS: 24, maxS: 1056,
  houses: [],
  props: [],
  spots: [],
  signs: [],
  residents: [],
};

// §191 planet 3 stub: village, 6 tiles (R=1222), reachable via the
// sky-blue tape; content = common shops/clinic/vending/piggy +
// school foes for now (village art/enemies not yet designed).
const PLANET_VILLAGE = {
  id: 'village', name: 'まち', disc: 'disc-mint', nextDisc: 'next-earth', R: 1222,
  band: { tex: 'band-variant1-drawer', fill: 0x6e5036 },
  left: 9, tiles: 17, saveY: -20, minS: 24, maxS: 1056,
  houses: [], props: [], spots: [], signs: [], residents: [],
};
const PLANETS = Object.freeze([PLANET_ICHICHOME, PLANET_NORTH_BANK, PLANET_VILLAGE]);


// =====================================================================
// World model runtime: derived indexes, rooms (continuous px), resident
// boot + continuous arc behaviour, field-target picking, save bridging.
// =====================================================================
const HOUSES = PLANETS.flatMap(planet => planet.houses);
const RESIDENTS = PLANETS.flatMap(planet => planet.residents);
const HOUSE_BY_ID = new Map(HOUSES.map(house => [house.id, house]));
const PLANET_BY_ID = Object.fromEntries(PLANETS.map(planet => [planet.id, planet]));
const EMPTY = Object.freeze([]);
const DOOR_TARGETS = HOUSES.map(h => ({ id: h.id, kind: 'door', house: h, planet: h.planet, s: h.doorS }));
// Pace (user tuning 2026-12-09/10): the original pacing (one content
// unit per 138 ms = 695.7 world units/s) was too fast to control. The
// §14 cut to ≈450 (SPEED_SCALE 0.647) was still too fast, so ALL
// movement — player and residents — is scaled by SPEED_SCALE ≈ 0.4313:
// player top speed is now ≈ 300 world units/s (≈43% of the original).
// Motion is a pure step function (§24): full speed instantly on press,
// instant stop on release — no acceleration or deceleration anywhere.
const SPEED_SCALE = 0.4313;
const WORLD_SPEED = TILEPX / 0.138 * SPEED_SCALE;
const chasesIntoBattle = npc => npc.kind === 'foe' && npc.movement === 'chase';

const roomCellX = x => (x - 11 + 0.5) * TILEPX;
const roomEntryS = () => roomCellX(11);

function roomFor(id) {
  const house = HOUSE_BY_ID.get(id);
  if (!house) return null;
  const layout = ROOM_LAYOUTS[house.layout];
  const bounds = layout.bounds ?? { left: 5, top: 5, right: 18, bottom: 13 };
  const conv = item => {
    const x = house.mirror ? 22 - item.x : item.x;
    return { ...item, x, sx: roomCellX(x), widthPx: (item.width ?? 1) * TILEPX };
  };
  return {
    house, theme: layout.theme, bounds,
    boundsPx: { min: (bounds.left - 11) * TILEPX, max: (bounds.right - 11) * TILEPX },
    furniture: [...layout.furniture, ...(house.furniture ?? [])].map(conv),
    interactables: (house.interactables ?? []).map(conv),
    entryS: roomEntryS(),
    exit: { id, kind: 'exit', house, sx: roomCellX(11) },
  };
}

// 1D movement clamp: with all collision removed (user order), this is
// just the room-end clamp now. Street movement does NOT use it: the
// planet is a full circle and wraps via wrapS (see the world model).
function clampMove(from, to, intervals, min, max) {
  return Math.min(max, Math.max(min, to));
}

// ---------------------------------------------------------------------
// Residents: boot + continuous behaviour along the arc.
// Speeds derive from the original per-tile intervals (TILEPX per
// interval), so pacing matches the original game.
// ---------------------------------------------------------------------
function bootResidents(save) {
  const list = RESIDENTS.map(item => ({
    ...item, homeS: item.s, patrolDir: 1, moving: false, alerted: false,
    hidden: item.kind === 'foe' && (save.defeated[item.id] ?? 0) > save.steps,
  }));
  if (save.map === 'street') {
    const pp = save.y <= -15 ? 'village' : save.y < -5 ? 'north-bank' : 'ichichome';
    const ps = arcFromTiles(PLANET_BY_ID[pp], save.x);
    for (const npc of list) {
      if (!npc.patrolS && npc.planet === pp && wrapDist(npc.s, ps) < TILEPX * 0.6) {
        npc.s = ps + (npc.s >= ps ? TILEPX : -TILEPX);
      }
    }
  }
  return list;
}

// ---------------------------------------------------------------------
// Field foes (§48): stationery-world monsters placed by placements.js
// 'foe' entries — sprite AND trigger derive from the same entry (the
// clinicTargets / shopTargets pattern). ENEMY SIZE CLASSES (user):
// 소 = 80% of the player (~150 units) ≈ 120 tall, 중 = 100% ≈ 150,
// 대 = 150% ≈ 225. The stapler is 소가. Stats are TEST values
// (modelled on the original Lv1 leaf foe: hp36 / power5 / gold7 /
// exp6) — flagged as such in PORT_REPORT §48.
// Rig: 2 parts cut from ONE generated original (work/cut_stapler.py,
// reassembly 0 missing px). The arm pivots on the rear hinge
// (canvas px, final 180×87 canvas — §49: scaled to 75% of the §48
// 240×116 after the user played it and said "너무 커") for the
// 딸깍 click/slam.
// ---------------------------------------------------------------------
// §165 (user): enemy gold reverted to pre-×10 (7/9/12/40); shop prices stay ×10 (§155).
const FOE_TYPES = Object.freeze({
  stapler: {
    kind: 'foe', name: 'ホチくん', element: 'grass', subject: 'japanese',
    battlePlan: { cycle: ['leaf-strike', 'charge', 'guard', 'leaf-renew'] }, skillGrade: 1,
    level: 1, hp: 30, power: 4, gold: 7, exp: 6, interval: 1100,
    sizeClass: '소', texBase: 'foe-stapler-base', texArm: 'foe-stapler-arm',
    rig: Object.freeze({ canvas: [180, 87], hinge: [9.8, 68.0], clickRad: 0.09 }),
  },
  // §134 (user approved art): triangle ruler 중/water, scotch-tape
  // dispenser 소/fire, horseshoe-magnet boss 대 guarding the tape.
  // Rig: top part cut from the same original sways on a mid hinge
  // (overlap hides the seam); no limbs.
  triangle: {
    kind: 'foe', name: 'さんかくじくん', element: 'water', subject: 'english',
    battlePlan: { cycle: ['water-shot', 'charge', 'guard', 'water-renew'] }, skillGrade: 1,
    level: 2, hp: 40, power: 5, gold: 12, exp: 11, interval: 1300,
    sizeClass: '중', texBase: 'foe-triangle-base', texArm: 'foe-triangle-arm',
    rig: Object.freeze({ canvas: [158, 150], hinge: [79, 82.5], clickRad: 0.07 }),
  },
  scotch: {
    kind: 'foe', name: 'テープくん', element: 'fire', subject: 'math',
    battlePlan: { cycle: ['ember-strike', 'charge', 'guard', 'ember-renew'] }, skillGrade: 1,
    level: 1, hp: 30, power: 4, gold: 9, exp: 8, interval: 1000,
    sizeClass: '소', texBase: 'foe-scotch-base', texArm: 'foe-scotch-arm',
    rig: Object.freeze({ canvas: [224, 120], hinge: [112, 66], clickRad: 0.06 }),
  },
  magnet: {
    kind: 'foe', name: 'じしゃくおう', element: 'fire', subject: 'math',
    battlePlan: { cycle: ['magnet-fire', 'magnet-water', 'magnet-grass', 'magnet-renew'] }, skillGrade: 1,
    level: 3, hp: 100, power: 7, gold: 40, exp: 30, interval: 1600,
    sizeClass: '대', boss: true, guardOffset: 45,
    texBase: 'foe-magnet-base', texArm: 'foe-magnet-arm',
    rig: Object.freeze({ canvas: [211, 225], hinge: [105.5, 123.8], clickRad: 0.05 }),
  },
  // §190 WORLD 2 (user-approved art, sizes user-set: drawing 소,
  // textbook/eraser 중, teacher boss 대). Parts cut from ONE
  // original each (work/cut_world2.py): limbs/ears/feet/strap
  // rotate on their hinges — no squash, ever.
  drawing: {
    kind: 'foe', name: 'えのこ', element: 'grass', subject: 'japanese',
    battlePlan: { cycle: ['leaf-strike', 'charge', 'guard', 'leaf-renew'] }, skillGrade: 2,
    level: 3, hp: 45, power: 6, gold: 14, exp: 14, interval: 1100,
    sizeClass: '소', texBase: 'foe-drawing-base',
    rig: Object.freeze({ canvas: [119, 120], clickRad: 0.35, parts: Object.freeze([
      { role: 'armL', tex: 'foe-drawing-armL', hinge: [11.3, 62.4] },
      { role: 'armR', tex: 'foe-drawing-armR', hinge: [105.3, 57.6] },
      { role: 'legL', tex: 'foe-drawing-legL', hinge: [53.6, 100.8] },
      { role: 'legR', tex: 'foe-drawing-legR', hinge: [66, 100.8] },
    ]) }),
  },
  textbook: {
    kind: 'foe', name: 'きょうかしょくん', element: 'water', subject: 'english',
    battlePlan: { cycle: ['water-shot', 'charge', 'guard', 'water-renew'] }, skillGrade: 2,
    level: 4, hp: 60, power: 7, gold: 18, exp: 18, interval: 1200,
    sizeClass: '중', texBase: 'foe-textbook-base',
    rig: Object.freeze({ canvas: [233, 150], clickRad: 0.35, parts: Object.freeze([
      { role: 'armL', tex: 'foe-textbook-armL', hinge: [29.1, 75] },
      { role: 'armR', tex: 'foe-textbook-armR', hinge: [215.5, 79.5] },
      { role: 'legL', tex: 'foe-textbook-legL', hinge: [110.7, 122.2] },
      { role: 'legR', tex: 'foe-textbook-legR', hinge: [131.6, 122.2] },
    ]) }),
  },
  eraser: {
    kind: 'foe', name: 'こくばんけしくん', element: 'fire', subject: 'math',
    battlePlan: { cycle: ['ember-strike', 'charge', 'guard', 'ember-renew'] }, skillGrade: 2,
    level: 4, hp: 60, power: 7, gold: 18, exp: 18, interval: 1200,
    sizeClass: '중', texBase: 'foe-eraser-base',
    rig: Object.freeze({ canvas: [91, 150], clickRad: 0.18, parts: Object.freeze([
      { role: 'earL', tex: 'foe-eraser-earL', hinge: [19.1, 14.2] },
      { role: 'earR', tex: 'foe-eraser-earR', hinge: [58.2, 14.2] },
      { role: 'strap', tex: 'foe-eraser-strap', hinge: [79.6, 71.2] },
      { role: 'footL', tex: 'foe-eraser-footL', hinge: [18.2, 132.8] },
      { role: 'footR', tex: 'foe-eraser-footR', hinge: [64.6, 132.8] },
    ]) }),
  },
  teacher: {
    kind: 'foe', name: 'せんせい', element: 'fire', subject: 'math',
    battlePlan: { cycle: ['teacher-fire', 'teacher-water', 'teacher-grass', 'teacher-renew'] }, skillGrade: 2,
    level: 6, hp: 140, power: 9, gold: 80, exp: 60, interval: 1500,
    sizeClass: '대', boss: true, guardOffset: 45,
    texBase: 'foe-teacher-base',
    rig: Object.freeze({ canvas: [180, 225], clickRad: 0.4, parts: Object.freeze([
      { role: 'armL', tex: 'foe-teacher-armL', hinge: [45, 94.5] },
      { role: 'armR', tex: 'foe-teacher-armR', hinge: [151.2, 90] },
      { role: 'legL', tex: 'foe-teacher-legL', hinge: [72, 172.1] },
      { role: 'legR', tex: 'foe-teacher-legR', hinge: [115.2, 172.1] },
    ]) }),
  },
});
const FOE_SINK = 4;   // §48 addendum: foe base bottom aligns with the hero's foot line — measured in the rendered frame (analyze48fix.py): sink 5 put the 240-wide plate's drawn bottom within ~2px of the feet's depth at the §48 size; §49 scales it with the sprite (5 × 0.75 ≈ 4) and re-measures. The battle foe uses this same sink + tangent rotation (see foe update)
// 딸깍 click-spark anchor (§49 ADD, user): the sparks burst from the
// stapler's MOUTH (front jaw / staple exit), NOT the rear hinge.
// Canvas px (180×87): the arm's flat front underside spans x≈153–167
// with its bottom at y≈56; at full slam (arm rotated clickRad about
// the hinge) the jaw lands on the base top (y≈69) at x≈160. Anchor =
// canvas (160, 70) → dx = 160 − 180/2 = +70 arc units from the foe's
// ground centre (sign flips with facing), dy = 87 − 70 = 17 units
// above the sprite's bottom edge.
const FOE_MOUTH_DX = 70, FOE_MOUTH_DY = 17;

function bootFoes(save) {
  const list = [];
  if (typeof PLACEMENTS === 'undefined' || !PLACEMENTS) return list;
  for (const [planetId, cfg] of Object.entries(PLACEMENTS)) {
    const R = PLANET_BY_ID[planetId]?.R ?? BASE_R;
    (cfg?.back ?? []).filter(e => e.type === 'foe').forEach((e, i) => {
      const type = FOE_TYPES[e.foe];
      if (!type) return;
      const id = `foe-${e.foe}-${planetId}-${i}`;
      const circP = 2 * Math.PI * R; // §190 wrap on THIS planet (school R≠world1)
      const homeS = ((e.deg ?? 0) * Math.PI / 180 * R % circP + circP) % circP;
      const half = (e.range ?? 6) * Math.PI / 180 * R;
      list.push({ ...type, id, planet: planetId, foeType: e.foe,
        s: homeS, homeS, patrolS: [homeS - half, homeS + half],
        patrolDir: 1, moving: false, alerted: false,
        hidden: (save.defeated[id] ?? 0) > save.steps });
    });
  }
  return list;
}

const arcFromTiles = (planet, x) => (x - planet.left + 0.5) * TILEPX;

function patrolStep(npc, speed, dt) {
  const [a, b] = npc.patrolS;
  if (npc.patrolDir > 0 && npc.s >= b) npc.patrolDir = -1;
  if (npc.patrolDir < 0 && npc.s <= a) npc.patrolDir = 1;
  npc.s += npc.patrolDir * speed * dt;
  npc.s = Math.min(b, Math.max(a, npc.s));
  npc.facing = npc.patrolDir < 0 ? 'left' : 'right';
  npc.moving = true;
}

// Returns 'contact' when a chasing foe reaches the player.
function stepResident(npc, player, dt) {
  npc.moving = false;
  if (npc.hidden || !npc.movement) return null;
  const speed = TILEPX / (npc.interval / 1000) * SPEED_SCALE;
  const same = player && player.planet === npc.planet;
  // All arc distances/directions are wrap-aware: the planet is a circle.
  const gap = same ? wrapDist(player.s, npc.s) : Infinity;
  if (npc.movement === 'patrol') {
    patrolStep(npc, speed, dt);
  } else if (npc.movement === 'chase') {
    if (!same || gap > npc.notice * TILEPX) { npc.alerted = false; return null; }
    npc.alerted = true;
    if (gap <= TILEPX * 0.55) return 'contact';
    const dir = Math.sign(wrapDelta(player.s, npc.s)); // shortest way around
    npc.s = wrapS(npc.s + dir * speed * dt);
    npc.facing = dir < 0 ? 'left' : 'right';
    npc.moving = true;
  } else if (npc.movement === 'flee') {
    if (same && gap <= npc.notice * TILEPX) {
      const dir = Math.sign(wrapDelta(npc.s, player.s)) || 1; // directly away
      npc.s = wrapS(npc.s + dir * speed * dt); // no planet ends: fleeing wraps too
      npc.facing = dir < 0 ? 'left' : 'right';
      npc.moving = true;
    } else {
      patrolStep(npc, speed, dt);
    }
  }
  return null;
}

// ---------------------------------------------------------------------
// Field targets: nearest reachable trigger wins. Every zone below was
// chosen so it is reachable on the arc / in the room (doors included).
// ---------------------------------------------------------------------
const TARGET_RANGE = { door: 1.7, talk: 1.7, foe: 1.7, chest: 1.6, merchant: 1.8,
  decorate: 1.6, exit: 1.7, tape: 1.7, clinic: 1.7, signpost: 1.7, vending: 1.7, piggy: 1.1 };

// Type priority when several targets are in range (user order): foes first,
// signs last — nearest wins only within the same priority class. Interactions
// are proximity-only: no facing gates (there is no up/down input any more).
const TARGET_PRIORITY = { foe: 0, talk: 1, door: 2, tape: 2, exit: 2, clinic: 2,
  merchant: 3, vending: 3, chest: 4, decorate: 4, piggy: 4, signpost: 5 };
function targetPriority(t) {
  return TARGET_PRIORITY[t.kind] ?? 6;
}

function pickFieldTarget(cands, pos, facing) {
  // Two tiers: a target you are standing on (<= 0.35 tile) always wins —
  // every trigger stays reachable at its own spot — otherwise type
  // priority decides, nearest first within the same class.
  const CLOSE_PX = 0.35 * TILEPX;
  let best, bestD = Infinity, bestP = Infinity;
  let close, closeD = Infinity;
  for (const t of cands) {
    if (!t || !typeOf(t, FIELD_TYPES)) continue;
    const tp = t.s ?? t.sx;
    if (tp === undefined) continue;
    const d = wrapDist(tp, pos); // wrap-aware (room coords << CIRC/2, identical there)
    let range = (TARGET_RANGE[t.kind] ?? 1.2) * TILEPX;
    if (t.kind === 'merchant') range = (((t.frontWidth ?? 3) / 2) + 0.3) * TILEPX;
    if (d > range) continue;
    if (d <= CLOSE_PX && d < closeD) { close = t; closeD = d; }
    const p = targetPriority(t);
    if (p < bestP || (p === bestP && d < bestD)) { best = t; bestD = d; bestP = p; }
  }
  return close ?? best;
}

// ---------------------------------------------------------------------
// Save bridging: the save FORMAT is unchanged (same key/version/fields,
// x/y included). Runtime positions live in planet/arc space; x/y are
// derived at the save boundary (and converted back on load).
// ---------------------------------------------------------------------
function initRuntimePosition() {
  if (state.map === 'street') {
    state.planet = state.y <= -15 ? 'village' : state.y < -5 ? 'north-bank' : 'ichichome';
    state.s = wrapS(arcFromTiles(PLANET_BY_ID[state.planet], state.x));
    state.roomS = 0;
  } else {
    const room = roomFor(state.map);
    state.planet = room ? room.house.planet : 'ichichome';
    state.roomS = roomCellX(state.x);
    state.s = room ? room.house.doorS : arcFromTiles(PLANET_BY_ID.ichichome, 10);
  }
  setActivePlanet(PLANET_BY_ID[state.planet]);
}

function syncSaveCoords() {
  if (state.map === 'street') {
    const P = PLANET_BY_ID[state.planet] ?? PLANET_BY_ID.ichichome;
    // x stays an unbounded tile index (the format only requires an
    // integer): with wrap-around the arc spans ~67 tiles — more than the
    // old map's `tiles` count — and clamping here would teleport
    // positions on the planet's back side back into the segment.
    state.x = P.left + Math.floor(state.s / TILEPX);
    state.y = P.saveY;
  } else {
    state.x = 11 + Math.round(state.roomS / TILEPX - 0.5);
    state.y = 12;
  }
}

function applyHomeRespawn(save) {
  const room = save.map !== 'street' ? roomFor(save.map) : null;
  const here = save.map === 'street'
    ? { planet: save.planet, s: save.s ?? 0 }
    : { planet: room?.house.planet, s: room?.house.doorS ?? 0 };
  let best = null, bestD = Infinity;
  for (const h of HOUSES) {
    if (!h.placement || !save.housing.homes.includes(h.id)) continue;
    const d = h.planet === here.planet ? wrapDist(h.s, here.s) : 1e9 + Math.abs(h.s);
    if (d < bestD) { bestD = d; best = h; }
  }
  if (!best) return false;
  save.map = best.id;
  save.planet = best.planet;
  save.roomS = roomEntryS();
  save.facing = 'up';
  return true;
}


// =====================================================================
// field/interactions.js (ported verbatim; 'tape' is the kept planet-view
// travel mechanic from the current build, added as a field type)
// =====================================================================
const FIELD_TYPES = Object.freeze({
  door: {
    label: target => `${target.house?.title ?? '家'}に入る`, icon: 'door', markerHeight: 27,
    run: (target, context) => { bridge.sound('panel-open'); context.enterHouse(target.house); }, // §186
  },
  exit: {
    label: '外に出る', icon: 'door',
    run: (target, context) => { bridge.sound('panel-close'); context.exitHouse(target.house); }, // §186
  },
  talk: {
    label: '話す・読む', icon: 'talk',
    run: (target, context) => { bridge.sound('bubble'); context.showDialogue({ name: target.name, lines: target.lines, cursor: 0 }); }, // §186
  },
  foe: {
    label: target => target.duel ? '対戦する' : '戦う', icon: 'battle',
    run: (target, context) => context.startBattle(target),
  },
  merchant: {
    label: target => `${SHOP_ROLES[target.role]?.label ?? SHOP_LABELS[target.role] ?? target.role}を みる`,
    // Field shops (§47) carry their own per-shop icon; interior
    // merchants fall back to the generic merchant glyph.
    icon: target => target.shopIcon ?? 'merchant', markerHeight: 27,
    run: (target, context) => context.openShop(target.role),
  },
  decorate: {
    label: 'かぐを かざる', icon: 'decorate',
    run: (target, context) => { bridge.sound('panel-open'); context.openDecoration(); }, // §186
  },
  chest: {
    label: '宝箱を調べる', icon: 'chest', originY: .86,
    texture: (target, state, now) => (state.chests[target.id] ?? 0) > now
      ? target.openAsset ?? 'chest-open' : target.asset ?? 'chest',
    refreshAt: (target, state) => state.chests[target.id],
    run(target, context) {
      const reward = openChest(context.state, target, context.now());
      bridge.sound(reward.gold ? 'coin' : 'click'); // §186
      if (!reward.gold) return context.showDialogue(closedChestDialogue(reward.remaining));
      context.floatAt(target, `+${reward.gold}G`);
      return context.fieldChanged();
    },
  },
  tape: {
    label: 'テープで 移動する', icon: 'travel', markerHeight: 27,
    run: (target, context) => context.travelTape(target),
  },
  // Recovery point (§46): one common clinic design on every planet
  // (sprite + trigger both come from the 'clinic' entry in
  // placements.js). Interacting fully restores HP.
  clinic: {
    label: 'HPを かいふくする', icon: 'heal', markerHeight: 27,
    run: (target, context) => context.healAtClinic(),
  },
  // Direction signpost (§107, user order): reading it shows the
  // nearest notable place and its arc distance in each direction.
  signpost: {
    label: 'よむ', icon: 'talk',
    run: (target, context) => context.readSignpost(target),
  },
  // Vending-machine gacha (§108, user order): 50G pulls a random
  // sticker into the housing owned counts.
  vending: {
    label: 'ガチャを まわす', icon: 'vending', markerHeight: 27,
    run: (target, context) => context.openVending(),
  },
  // Piggy bank (§109, user order): shake it and coins fall out
  // (5-30G), then that bank is empty for 15 minutes.
  piggy: {
    label: 'ちょきんばこを ふる', icon: 'piggy', markerHeight: 27,
    run: (target, context) => context.shakePiggy(target),
  },
});

const typeOf = (target, types) => target && Object.hasOwn(types, target.kind) ? types[target.kind] : undefined;

function fieldPresentation(target, types = FIELD_TYPES) {
  const type = typeOf(target, types);
  if (!type) return { label: 'アクション', icon: 'idle', markerHeight: 26 };
  const label = typeof type.label === 'function' ? type.label(target) : type.label;
  const icon = typeof type.icon === 'function' ? type.icon(target) : (type.icon ?? target.kind);
  return { label, icon, markerHeight: target.markerHeight ?? type.markerHeight ?? 26 };
}

function fieldVisual(target, state, now, types = FIELD_TYPES) {
  const type = typeOf(target, types);
  const texture = type?.texture?.(target, state, now) ?? target.asset;
  return texture ? { texture, ...(target.frame === undefined ? {} : { frame: target.frame }),
    originY: target.originY ?? type?.originY ?? .88 } : null;
}

function nextFieldRefresh(targets, state, now, types = FIELD_TYPES) {
  let soonest = Infinity;
  for (const target of targets) {
    const at = typeOf(target, types)?.refreshAt?.(target, state);
    if (at > now && at < soonest) soonest = at;
  }
  return soonest;
}

function makeFieldRunner(types = FIELD_TYPES) {
  const active = new Set();
  return (target, context) => {
    const run = typeOf(target, types)?.run;
    if (!run) return false;
    const key = JSON.stringify([context.state.map, target.kind, target.id ?? target.s ?? target.sx]);
    if (active.has(key)) return false;
    active.add(key);
    try {
      const result = run(target, context);
      if (result && typeof result.then === 'function') {
        return Promise.resolve(result).finally(() => active.delete(key));
      }
      active.delete(key);
      return true;
    } catch (error) {
      active.delete(key);
      throw error;
    }
  };
}


// =====================================================================
// battle/enemy-patterns.js (ported verbatim)
// =====================================================================
const ENEMY_SKILLS = Object.freeze({
  // §154: normal mob = own-element skill + charge + guard + heal.
  // Charge boosts its next strike; guard nullifies the player's next hit (§173).
  'water-shot': { name: 'みずでっぽう', style: 'english', element: 'water', subject: 'english' },
  'water-renew': { name: 'わきみず', heal: 6 },
  'ember-strike': { name: 'ひのたま', style: 'math', element: 'fire', subject: 'math' },
  'ember-renew': { name: 'たきび', heal: 6 },
  'leaf-strike': { name: 'はなびら', style: 'japanese', element: 'grass', subject: 'japanese' },
  'leaf-renew': { name: 'もりのしずく', heal: 6 },
  'charge': { name: 'ちからを ためる', chargeAction: true },
  'guard': { name: 'まもる', guardAction: true },
  // §134/§154 boss: 3 element skills + heal, all G1 on planet1.
  'magnet-fire': { name: 'かえん', style: 'math', element: 'fire', subject: 'math', extra: 1 },
  'magnet-water': { name: 'みずでっぽう', style: 'english', element: 'water', subject: 'english', extra: 1 },
  'magnet-grass': { name: 'はっぱカッター', style: 'japanese', element: 'grass', subject: 'japanese', extra: 1 },
  'magnet-renew': { name: 'じりょくかいふく', heal: 20 },
  // §190 teacher boss: 3 element skills + heal, G2.
  'teacher-fire': { name: 'かえん', style: 'math', element: 'fire', subject: 'math', extra: 2 },
  'teacher-water': { name: 'みずでっぽう', style: 'english', element: 'water', subject: 'english', extra: 2 },
  'teacher-grass': { name: 'はっぱカッター', style: 'japanese', element: 'grass', subject: 'japanese', extra: 2 },
  'teacher-renew': { name: 'きゅうけい', heal: 24 },
});

// §171 (user order): the boss's element rotates each turn, synced
// with its attack cycle (fire->water->grass->heal): on a turn where
// it will use a fire skill it IS fire (weak to water), etc. The
// heal turn keeps the previous element (grass). Weakness badge,
// effective power and damage all read this; the HUD element icon
// over the boss shows it.
function currentFoeElement(battle) {
  const foe = battle.foe;
  if (!foe.boss || !foe.battlePlan) return foe.element;
  const cycle = foe.battlePlan.cycle;
  for (let back = 0; back < cycle.length; back++) {
    const id = cycle[(((battle.memory.cursor ?? 0) - back) % cycle.length + cycle.length) % cycle.length];
    if (ENEMY_SKILLS[id]?.element) return ENEMY_SKILLS[id].element;
  }
  return foe.element;
}
const rollPlayerHit = (skill, battle, player, rng) =>
  damageFor(skill, { ...battle.foe, element: currentFoeElement(battle) }, rng, player);
const chargedSkill = battle => ENEMY_SKILLS[battle.memory?.charged];

function enemyStrike(battle, skill = {}) {
  return {
    kind: 'strike', name: skill.name, damage: battle.foe.power + (skill.extra ?? 0),
    element: skill.element ?? battle.foe.element, defenseSubject: skill.subject ?? battle.foe.subject, style: skill.style ?? 'hit',
    projectile: skill.projectile, charged: !!skill.charge, shake: skill.shake ?? 0,
  };
}

function executeSkill(battle, id) {
  if (!Object.hasOwn(ENEMY_SKILLS, id)) throw new Error(`敵のわざがありません: ${id}`);
  const skill = ENEMY_SKILLS[id];
  if (skill.heal) return { kind: 'recover', name: skill.name, amount: skill.heal };
  if (skill.chargeAction) return { kind: 'charge', name: skill.name };
  if (skill.guardAction) return { kind: 'guard', name: skill.name };
  const move = enemyStrike(battle, skill);
  if (battle.memory.chargeBoost) { move.damage += battle.memory.chargeBoost; move.charged = true; delete battle.memory.chargeBoost; }
  return move;
}

const ENEMY_PATTERNS = Object.freeze({
  standard: { playerHit: rollPlayerHit, choose: enemyStrike },
  rotation: {
    hint: battle => chargedSkill(battle) ? `つぎは ${chargedSkill(battle).name}` : '',
    playerHit(skill, battle, player, rng) {
      const hit = rollPlayerHit(skill, battle, player, rng);
      if (!battle.memory.braced || hit.instant) return hit;
      delete battle.memory.braced;
      return { ...hit, damage: 0, braced: true }; // §173 (user): まもる nullifies the next hit
    },
    choose(battle) {
      const plan = battle.foe.battlePlan;
      const memory = battle.memory;
      if (memory.charged) {
        const id = memory.charged;
        delete memory.charged;
        return executeSkill(battle, id);
      }
      if (plan.onceBelow && !memory.usedBelow && battle.hp <= battle.foe.hp * plan.onceBelow.fraction) {
        memory.usedBelow = true;
        return executeSkill(battle, plan.onceBelow.skill);
      }
      const index = (memory.cursor ?? 0) % plan.cycle.length;
      const id = plan.cycle[index];
      memory.cursor = index + 1;
      return executeSkill(battle, id);
    },
  },
});

const ENEMY_ACTIONS = Object.freeze({
  strike: {
    defensible: true,
    message: (move, battle) => `${battle.foe.name}の${move.name ?? 'こうげき'}！`,
    run: (move, context) => context.hitPlayer(move.damage, move.element, move),
  },
  charge: {
    message: (move, battle) => `${battle.foe.name}が ちからを ためている！`,
    run: (move, context) => { context.battle.memory.chargeBoost = 3; return context.arena.prepareFoe(0xffc986); },
  },
  guard: {
    message: (move, battle) => `${battle.foe.name}は まもっている！`,
    run: (move, context) => { context.battle.memory.braced = true; return context.arena.guardFoe(); }, // §174
  },
  recover: {
    message: (move, battle) => `${battle.foe.name}の ${move.name}！`,
    async run(move, context) {
      await context.arena.recoverFoe(move.amount);
      context.restoreEnemy(move.amount);
    },
  },
});

function patternFor(battle, patterns) {
  const key = battle.foe.battlePattern ?? (battle.foe.battlePlan ? 'rotation' : 'standard');
  if (!Object.hasOwn(patterns, key)) throw new Error(`敵の戦闘パターンがありません: ${key}`);
  return patterns[key];
}

function playerHitFor(skill, battle, player, patterns = ENEMY_PATTERNS, rng = Math.random) {
  return (patternFor(battle, patterns).playerHit ?? ENEMY_PATTERNS.standard.playerHit)(skill, battle, player, rng);
}

function prepareEnemyTurn(battle, patterns = ENEMY_PATTERNS, actions = ENEMY_ACTIONS) {
  battle.enemyTurns++;
  const move = patternFor(battle, patterns).choose(battle);
  if (!Object.hasOwn(actions, move.kind)) throw new Error(`敵の行動がありません: ${move.kind}`);
  const action = actions[move.kind];
  return {
    message: action.message(move, battle),
    defenseSubject: action.defensible ? move.defenseSubject : undefined,
    defenseTier: (battle.foe.skillGrade ?? 1) - 1,
    kind: move.kind, // §175 sfx routing
    style: move.style, projectile: move.projectile, charged: move.charged,
    run: context => action.run(move, context),
  };
}

// =====================================================================
// §150 (user order): the title preview uses the CURRENT in-game rig —
// same part assets (part-*.png), same PARTS/EPARTS geometry, same
// rigUpdate pose formulas. The old title-only copies (title-part-*.png,
// deleted) and RIG_GEOMETRY are gone. Audit finding: the title copies
// were the same artwork at ~4.8x resolution, but the title had its own
// geometry/pose math and Math.round() position quantization in the
// 144px logical space (1 logical px \u2248 3 CSS px), which made the
// animation step/chop. Positions are now float, exactly like Phaser.
// =====================================================================
function titleRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
}

function animateTitleHero(canvas, state) {
  // §148 (user order): BOTH protagonists on the title — the selected
  // one (with equipped weapon/hat) and the other beside it. No shadow.
  const appearance = APPEARANCES.includes(state.appearance) ? state.appearance : 'pencil';
  const companion = appearance === 'pencil' ? 'eraser' : 'pencil';
  const loadParts = who => {
    const imgs = {};
    for (const name of ['body', 'handL', 'handR', 'footL', 'footR']) {
      const img = new Image();
      img.src = `assets/part-${who}-${name}.png`;
      imgs[name] = img;
    }
    if (who === 'eraser') { // §24: left-facing body, MONO print intact
      const l = new Image();
      l.src = 'assets/part-eraser-bodyL.png';
      imgs.bodyL = l;
    }
    return imgs;
  };
  const heroes = {
    [appearance]: loadParts(appearance),
    [companion]: loadParts(companion),
  };
  const g = canvas.getContext('2d');
  // §147 quality fix: logical space 144x96, backing store 8x.
  const SS = 8, logicalWidth = 144, logicalHeight = 96;
  canvas.width = logicalWidth * SS; canvas.height = logicalHeight * SS;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const foot = 84;              // foot line (char origin) in logical px
  const S = 0.29;               // game units -> logical px (pencil ~49px)
  // §147: equipped weapon/hat from the save ride the selected hero,
  // placed by the in-game rules (HAT_ANCHOR/HAT_ORIGIN/EQUIP_ORIGIN).
  const equipImgs = {};
  for (const slot of ['weapon', 'head']) {
    const id = state.equipped?.[slot];
    if (id && GEAR_BY_ID[id]) {
      const img = new Image();
      img.src = `assets/equip-${id}${gearArtVer(id)}.png`;
      equipImgs[slot] = img;
    }
  }
  let handle, last, target = 50, x = 50, direction = 1, idleUntil = 0, walkDist = 0;
  const companionX = 100;

  // Pose offsets in game units — Game.rigUpdate's formulas verbatim
  // (walkPhase = distance/34, idle phase = t/380).
  function rigPose(t, moving, ph) {
    if (moving) return {
      footL: [3.2 * Math.sin(ph), -2.1 * Math.max(0, Math.sin(ph)), 0],
      footR: [3.2 * Math.sin(ph + Math.PI), -2.1 * Math.max(0, Math.sin(ph + Math.PI)), 0],
      body: [0, -0.8 * Math.abs(Math.sin(ph)), 0.038 * Math.sin(ph)],
      handL: [-2.3 * Math.sin(ph), 0.5 * Math.sin(2 * ph), 0.12 * Math.sin(ph)],
      handR: [2.3 * Math.sin(ph), 0.5 * Math.sin(2 * ph + Math.PI), -0.12 * Math.sin(ph)],
    };
    const p = t / 380;
    return {
      footL: [0, 0, 0], footR: [0, 0, 0],
      body: [0, 0.7 * Math.sin(p), 0.01 * Math.sin(p)],
      handL: [0, 0.6 * Math.sin(p + 0.8), 0.09 * Math.sin(p + 0.8)],
      handR: [0, 0.6 * Math.sin(p + 0.8 + Math.PI), -0.09 * Math.sin(p + 0.8)],
    };
  }

  function drawHero(who, hx, dir, pose, equipped) {
    const geo = who === 'pencil' ? PARTS : EPARTS;
    const imgs = heroes[who];
    // Part centre in logical px; positions mirror with facing exactly
    // like applyFacing/rigUpdate (bx * F). No rounding (§150).
    const partPos = name => {
      const p = geo[name], q = pose[name];
      return [hx + (p.x + q[0]) * dir * S, foot + (p.y + q[1]) * S, q[2] * dir];
    };
    const drawPart = name => {
      const useL = name === 'body' && who === 'eraser' && dir < 0;
      const img = useL ? imgs.bodyL : imgs[name];
      if (!img || !img.complete || !img.naturalWidth) return;
      const p = geo[name];
      const [cx, cy, rot] = partPos(name);
      // Flip rules (§68/§72): footL flips opposite; eraser body never
      // flips (bodyL texture swap); everything else flips with facing.
      const flip = name === 'body' && who === 'eraser' ? 1
        : name === 'footL' ? -dir : dir;
      const w = img.naturalWidth * S, h = img.naturalHeight * S;
      g.save();
      g.translate(cx, cy);
      g.scale(flip, 1);
      g.rotate(rot * flip);
      g.drawImage(img, -w * p.ox, -h * p.oy, w, h);
      g.restore();
    };
    // In-game layer order: feet/body < hat < weapon < hands (§83).
    drawPart('footL');
    drawPart('footR');
    drawPart('body');
    if (equipped) {
      const hat = equipImgs.head;
      if (hat?.complete && hat.naturalWidth) {
        const [bx, by, brot] = partPos('body');
        const d = HAT_ANCHOR[who] * S;
        const w = hat.naturalWidth * S, h = hat.naturalHeight * S;
        g.save();
        g.translate(bx + d * Math.sin(brot), by - d * Math.cos(brot));
        g.scale(dir, 1); g.rotate(brot * dir);
        g.drawImage(hat, -w * HAT_ORIGIN[0], -h * HAT_ORIGIN[1], w, h);
        g.restore();
      }
      const weapon = equipImgs.weapon;
      if (weapon?.complete && weapon.naturalWidth) {
        const [cx, cy, rot] = partPos('handR'); // front hand (§127)
        const o = EQUIP_ORIGIN[state.equipped.weapon] ?? [0.5, 0.88];
        const w = weapon.naturalWidth * S, h = weapon.naturalHeight * S;
        g.save();
        g.translate(cx, cy);
        g.scale(dir, 1); g.rotate(rot * dir);
        g.drawImage(weapon, -w * o[0], -h * o[1], w, h);
        g.restore();
      }
    }
    drawPart('handL');
    drawPart('handR');
  }

  function tick(now) {
    if (!last) { last = now; idleUntil = now + 1100 + titleRandom() * 1700; }
    const dt = Math.min(40, now - last);
    last = now;
    if (!reduced && x === target && now >= idleUntil) {
      direction = titleRandom() < .5 ? -1 : 1;
      if (x < 42) direction = 1;
      if (x > 58) direction = -1;
      target = Math.max(34, Math.min(66, x + direction * (10 + titleRandom() * 10)));
      idleUntil = now + 1900 + titleRandom() * 2100;
    }
    const moving = x !== target;
    if (moving) {
      const stepPx = Math.min(dt * .043, Math.abs(target - x));
      x += Math.sign(target - x) * stepPx;
      walkDist += stepPx / S; // game units, for walkPhase = rs/34
    }
    g.setTransform(SS, 0, 0, SS, 0, 0);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.clearRect(0, 0, logicalWidth, logicalHeight);
    const pose = rigPose(now, moving && !reduced, walkDist / 34);
    drawHero(appearance, x, direction, pose, true);
    // companion beside, facing the selected hero, idle breathing
    // (phase offset so the two don't breathe in sync)
    drawHero(companion, companionX, -1, rigPose(now + 646, false, 0), false);
    handle = requestAnimationFrame(tick);
  }
  handle = requestAnimationFrame(tick);
  return {
    point() {
      const { left, top, width, height } = canvas.getBoundingClientRect();
      return { x: left + x * width / logicalWidth, y: top + (foot - 30) * height / logicalHeight };
    },
    stop: () => cancelAnimationFrame(handle),
  };
}

// =====================================================================
// panels.js (ported; all imagery is the doodle asset set in assets/,
// appearance choices are the two protagonists)
// =====================================================================
const html = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uiPicture = (id, className = 'ui-icon') =>
  `<img class="${className}" src="assets/icon-${id}.png" alt="" draggable="false">`;
const icon = (kind, id, label = '') =>
  `<img class="${kind}-icon" src="assets/icon-${kind}-${html(id)}.png" alt="${html(label)}">`;
// §104 (user order): shop item art is margin-trimmed AT RUNTIME —
// equip sprites are padded canvases (cap seat-centred for flipX),
// so in shop lists/details the item sat small inside big empty
// margins. Scan each image's alpha bbox on an offscreen canvas,
// cache the cropped copy per src, and swap it in for display only;
// the in-game equip sprites/anchors are untouched. No pre-generated
// trimmed asset files.
const trimmedArtCache = new Map(); // src -> Promise<dataURL|null>
const trimmedArtReady = new Map(); // src -> dataURL (resolved)
function trimmedArt(src) {
  if (!trimmedArtCache.has(src)) {
    trimmedArtCache.set(src, new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth, h = img.naturalHeight;
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0);
          const data = ctx.getImageData(0, 0, w, h).data;
          let minX = w, minY = h, maxX = -1, maxY = -1;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              if (data[(y * w + x) * 4 + 3] > 10) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          if (maxX < 0 || (minX === 0 && minY === 0 && maxX === w - 1 && maxY === h - 1)) {
            resolve(null); // empty or already tight — keep original
            return;
          }
          const crop = document.createElement('canvas');
          crop.width = maxX - minX + 1;
          crop.height = maxY - minY + 1;
          crop.getContext('2d').drawImage(canvas, minX, minY, crop.width, crop.height, 0, 0, crop.width, crop.height);
          const url = crop.toDataURL();
          trimmedArtReady.set(src, url);
          resolve(url);
        } catch { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    }));
  }
  return trimmedArtCache.get(src);
}
const TRIM_SELECTOR = '.merchant-list .icon img, .detail-art img';
function trimShopArt(root) {
  root.querySelectorAll(TRIM_SELECTOR).forEach(img => {
    if (img.dataset.trimmed) return;
    img.dataset.trimmed = '1';
    const src = img.getAttribute('src');
    if (!src || src.startsWith('data:')) return;
    const ready = trimmedArtReady.get(src);
    if (ready) { img.src = ready; return; }
    trimmedArt(src).then(url => { if (url && img.isConnected) img.src = url; });
  });
}
// Panels re-render via innerHTML; watch for new shop art and trim it.
function watchShopArt(content) {
  trimShopArt(content);
  new MutationObserver(() => trimShopArt(content))
    .observe(content, { childList: true, subtree: true });
}
const button = (label, cmd, { arg = '', primary = false, disabled = false } = {}) =>
  `<button type="button" class="action${primary ? ' primary' : ''}" data-cmd="${cmd}" data-arg="${html(arg)}"${disabled ? ' disabled' : ''}>${html(label)}</button>`;
// §83 (user order): confirm/cancel choices are a VERTICAL list —
// confirm-type on top, cancel-type below (never a left/right pair).
const confirmActions = (confirm, cancel) =>
  `<div class="confirm-actions">${confirm}${cancel}</div>`;
const heading = (title, meta = '', level = 'h2') =>
  `<div class="panel-head"><${level} class="section-name">${html(title)}</${level}><span class="head-info">${typeof meta === 'string'
    ? html(meta) : icon('element', meta.element) + html(meta.text)}</span></div>`;
const panel = (title, body, footer = '', meta = '', level = 'h2') =>
  title === null
    ? `<div class="ui no-head${footer ? ' has-footer' : ''}">${body}${footer ? `<div class="footer">${footer}</div>` : ''}</div>`
    : `<div class="ui ${footer ? 'has-footer' : ''}">${heading(title, meta, level)}${body}${footer ? `<div class="footer">${footer}</div>` : ''}</div>`;
const advanceControls = (cmd, label, { pending = false, description } = {}) =>
  `<img class="advance-cue" src="assets/icon-advance.png" alt=""${pending ? ' hidden' : ''}>
   <button type="button" class="advance-hit" data-cmd="${cmd}" aria-label="${html(label)}"${description ? ' aria-description="' + html(description) + '"' : ''}></button>`;

const FIELD_UI_ART = Object.freeze(['idle', 'talk', 'battle', 'door', 'travel', 'chest', 'merchant', 'decorate', 'heal',
  'weapon-a', 'weapon-b', 'skill-fire', 'skill-water', 'skill-grass', 'sticker-shop', 'vending', 'piggy']);
const actionPicture = id => `assets/icon-${FIELD_UI_ART.includes(id) ? id : 'idle'}.png`;
const dialogueSegmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ja', { granularity: 'grapheme' }) : null;
const DIALOGUE_STEP_MS = 32;
const dialogueUnits = text => dialogueSegmenter
  ? Array.from(dialogueSegmenter.segment(text), ({ segment }) => segment)
  : Array.from(text);

function appendDialoguePart(container, part) {
  if (typeof part === 'string') {
    const tail = container.lastChild;
    if (tail?.nodeType === Node.TEXT_NODE) tail.appendData(part);
    else container.append(part);
    return;
  }
  const ruby = document.createElement('ruby');
  const reading = document.createElement('rt');
  reading.textContent = part.reading;
  ruby.append(part.base, reading);
  container.append(ruby);
}

function choices(quiz, command) {
  return `<div class="choices">${quiz.options.map((answer, i) =>
    `<button type="button" class="choice" data-cmd="${command}" data-arg="${i}">${html(answer)}</button>`).join('')}</div>`;
}

// §52 (user order): the guard-chance title is a composition — BIG
// shield backdrop (assets/guard-shield-big.png, model-drawn at 2x of
// its ~280px display size) with the text centred OVER it, larger.
// The old 46px icon-shield was far too small to read as a backdrop.
// §54 fix (user phone report on v54): the shield renders at 70% size
// (see style.css), and the quiz view's subtitle rides INSIDE the
// composition — a .guard-text column stacks it immediately below the
// title line, ON the shield, instead of a separate row that landed
// under the shield's bottom edge.
const guardTitle = (id = '', sub = '') => `<h2 class="guard-emblem"${id ? ` id="${id}"` : ''}>
  <img class="guard-shield-big" src="assets/guard-shield-big.png" alt="" aria-hidden="true"><span class="guard-text"><span class="guard-main">ガードチャンス！</span>${sub ? `<span class="guard-sub">${sub}</span>` : ''}</span></h2>`;

function skillButton(skill, command, arg, detail, weak = false, disabled = false, price = null) {
  if (!skill) return command === 'slot' || command === 'shop-slot'
    ? `<button type="button" class="skill empty-skill" data-cmd="${command}" data-arg="${arg}"><span class="icon" aria-hidden="true">${uiPicture('add')}</span><span class="label">あきわく</span><small>${html(detail)}</small></button>`
    : `<div class="skill empty-skill" aria-hidden="true"><span class="icon">${uiPicture('empty')}</span><span class="label">あきわく</span></div>`;
  const elementId = SUBJECTS[skill.subject].element;
  const element = ELEMENTS[elementId];
  // §53 (user order): weakness is communicated by ICON + GLOW, never
  // text — a weak-effective skill in the battle select gets a
  // sparkling star badge (assets/icon-weak.png, model-drawn) and an
  // element-coloured glowing border (CSS .weak-skill, --accent is
  // already the element colour). The ×2 text hint stays removed.
  return `<button type="button" class="skill${weak ? ' weak-skill' : ''}" style="--accent:${element.accent}" data-cmd="${command}" data-arg="${html(arg)}"${disabled ? ' disabled' : ''}>
    <span class="icon" aria-hidden="true">${icon('skill', skill.id)}</span><span class="label">${html(skill.name)}</span>
    <small>${icon('element', elementId, element.label)}${html(detail)}</small>${price !== null ? `<span class="row-price">${price}G</span>` : ''}${weak ? '<span class="weak-badge" aria-hidden="true"><img src="assets/icon-weak.png" alt="" draggable="false"></span>' : ''}
  </button>`;
}

const skillValue = skill => `${skill.kind === 'heal' ? 'かいふく' : 'いりょく'} ${skill.value}`;

// §56 (user order): in the BATTLE select the power number is the
// REAL effective power against the current foe — computed through
// the existing damage/heal path with the crit roll EXCLUDED (an rng
// that never procs: the crit and instant-defeat rolls both come out
// false), so weakness x2, gear bonuses and the foe's braced
// charge are already inside the number and it equals the actual
// non-crit hit. (Heal goes through healingFor likewise, so its
// number is the amount that would really be healed, missing-HP cap
// included.) Menu / shop lists keep the base skillValue above.
const NO_PROC_RNG = () => 1;
const battleSkillValue = (skill, battle, player) => {
  const value = skill.kind === 'heal'
    ? healingFor(skill, player, NO_PROC_RNG).amount
    // §173: preview on a cloned memory — reading the effective power
    // must not consume the foe's braced (まもる) state.
    : playerHitFor(skill, { ...battle, memory: { ...battle.memory } }, player, ENEMY_PATTERNS, NO_PROC_RNG).damage;
  return `${skill.kind === 'heal' ? 'かいふく' : 'いりょく'} ${value}`;
};

function gearButton(item, command, arg, title, detail, disabled = false, price = null) {
  const color = item?.color.toString(16).padStart(6, '0') ?? '76978e';
  // §57 (user order): in the SHOP purchase list the WEAPON art leans
  // diagonally (CSS rotates .buy-gear .gear-icon by -30deg); hats in
  // the shop and every instance in the equipment menu stay upright.
  // (§59 renamed the list command to 'view-gear'; same shop instance.)
  // §83 ADD (user order): the unequip row (equip-gear with no item)
  // carries a minus-in-circle; an empty slot row keeps the plus.
  // §87 (user order): the SHOP list shows the item's ACTUAL image —
  // the worn equip sprite (assets/equip-{family}.png), not the
  // separate icon-gear-* drawing (different art: blue cap vs the
  // mustard cap actually worn). Skill rows already show the actual
  // art (icon-skill-* is the same drawing as the in-battle
  // wicon-skill-*, at full resolution).
  const art = item && command === 'view-gear'
    ? `<img class="gear-icon actual-art" src="assets/equip-${html(item.family)}${gearArtVer(item.family)}.png" alt="">`
    : item ? icon('gear', item.family + gearArtVer(item.family)) : uiPicture(command === 'equip-gear' ? 'minus' : 'add');
  return `<button type="button" class="skill gear-card${(command === 'buy-gear' || command === 'view-gear') && item?.slot === 'weapon' ? ' buy-gear' : ''}" style="--accent:#${color}" data-cmd="${command}" data-arg="${html(arg)}"${disabled ? ' disabled' : ''}>
    <span class="icon" aria-hidden="true">${art}</span><span class="label">${html(title)}</span>
    <small>${html(detail)}</small>${price !== null ? `<span class="row-price">${price}G</span>` : ''}
  </button>`;
}

// §119: planet decor pictures are the field sprites themselves
// (item.img); sky stickers keep their icon-decor-* art.
const DECOR_ART_VER = { candy: '-3', icecream: '-3', 'pencil-pal': '-3' }; // §178 redrawn uncropped
const decorPicture = item => `<img class="decor-icon" src="${item.img ?? `assets/icon-decor-${item.id}${DECOR_ART_VER[item.id] ?? '-2'}.png`}" alt="">`;
const decorLabel = item => `<span class="decor-rank" data-rarity="${item.rarity}">${item.rarity}</span> ${html(item.name)}`;
function noteBox(note) {
  if (!note) return '<div class="panel-body textbox">まだまちがいノートは空だよ。</div>';
  return `<div class="panel-body note-box">
    <p class="prompt">${html(note.question)}</p>
    <div class="answer-line"><span class="incorrect">自分の答え：${html(note.selected ?? '未回答')}</span><span class="correct">正解：${html(note.answer)}</span></div>
    <p class="explain">${html(note.explanation)}</p>
  </div>`;
}

function makePanels() {
  const game = document.querySelector('#game');
  const content = document.querySelector('#panel-content');
  watchShopArt(content); // §104: runtime margin trim for shop art
  const titleLayer = document.querySelector('#title-layer');
  const titleContent = document.querySelector('#title-content');
  let preview;
  const titleArt = appearance => `<img class="creation-portrait" src="assets/part-${appearance}-body.png" alt="">`;
  const shopScroll = {}; // §141: list position survives detail/purchase/equip returns
  function purchaseList(role, items, gold, note) {
    // §54 (user order): NO bottom row in shops — the gold text and the
    // もどる (quit) button row is deleted; gold already shows in the
    // toolbar, and the toolbar menu button morphs into the drawn ✕
    // that closes the shop (see syncMenuButton). The bought-note rode
    // on that row and goes with it; a purchase still shows on the item
    // itself (もっている) with the coin sound.
    const previous = content.querySelector('.merchant-list');
    if (previous?.dataset.merchant) shopScroll[previous.dataset.merchant] = previous.scrollTop;
    const y = shopScroll[role] ?? 0;
    content.innerHTML = `<section class="merchant-panel" aria-label="${html(SHOP_ROLES[role]?.label ?? SHOP_LABELS[role] ?? role)}">
      <div class="skills shop-list merchant-list" data-merchant="${role}">${items}</div>
    </section>`;
    const list = content.querySelector('.merchant-list');
    list.scrollTop = y;
    list.addEventListener('scroll', () => { shopScroll[role] = list.scrollTop; }, { passive: true });
  }
  const defense = document.querySelector('#defense-layer');
  const area = document.querySelector('.area-tag');
  const areaName = document.querySelector('#area-name');
  const hpValue = document.querySelector('#hp-now');
  const hpTag = document.querySelector('.hp-tag');
  const toolbarEl = document.querySelector('#panel-toolbar');
  const levelValue = document.querySelector('#level-now');
  const expMeter = document.querySelector('#exp-meter');
  const expFill = document.querySelector('#exp-fill');
  const expValue = document.querySelector('#exp-now');
  const goldValue = document.querySelector('#gold-now');
  const curtain = document.querySelector('#curtain');
  let areaTimer, revealTimer, revealAll;
  const cancelTalkReveal = () => {
    clearTimeout(revealTimer);
    revealAll = null;
  };
  function showAdvancePane(title, body, command, label) {
    content.innerHTML = `<div class="ui advance-pane">${heading(title)}${body}${advanceControls(command, label)}</div>`;
    content.querySelector('.advance-hit').focus({ preventScroll: true });
  }

  return {
    game, defense, curtain,
    title(state) {
      preview?.stop();
      titleLayer.hidden = false;
      titleLayer.classList.remove('title-opening');
      const started = !!state.starterSubject;
      titleContent.innerHTML = `<div class="title-screen">
        <div class="title-heading"><h1 class="game-title"><img class="title-logo" src="assets/title-logo.png" alt="えんぴつくんと けしごむちゃんの 大冒険"></h1></div>
        <canvas class="title-avatar" aria-label="キャラクター" width="1152" height="768"></canvas>
        <div class="title-actions">
          ${button(started ? `${state.name}の ぼうけんを はじめる` : 'キャラクターを つくる',
            started ? 'start-adventure' : 'new-character', { primary: true })}
          <p class="title-status" role="status"></p>
        </div></div>`;
      preview = animateTitleHero(titleContent.querySelector('canvas'), state);
    },
    characterCreate(appearance) {
      preview?.stop();
      preview = null;
      const starters = Object.entries(SUBJECTS).map(([id, subject]) => {
        const skill = SKILL_BY_ID[subject.starter];
        return `<label class="creation-option">
          <input type="radio" name="subject" value="${id}" required>
          <span>${icon('skill', skill.id)}<ruby>${subject.label}<rt>${subject.reading}</rt></ruby></span>
        </label>`;
      }).join('');
      titleContent.innerHTML = `<form class="creation-form" id="character-form">
        <h1>キャラクターを つくる</h1>
        <fieldset><legend>みため</legend><div class="creation-options">
          ${APPEARANCES.map(id => `<label class="creation-option">
            <input type="radio" name="appearance" value="${id}"${appearance === id ? ' checked' : ''}>
            <span>${titleArt(id)}${APPEARANCE_LABELS[id]}</span></label>`).join('')}
        </div></fieldset>
        <fieldset><legend>すきな かもく</legend><div class="creation-options subjects">${starters}</div></fieldset>
        <p class="title-status" role="status"></p>
        <div class="footer">${confirmActions('<button type="submit" class="action primary">ぼうけんを はじめる</button>', button('もどる', 'title-back'))}</div>
      </form>`;
    },
    titleStatus(text) {
      const status = titleContent.querySelector('.title-status');
      if (status) status.textContent = text;
    },
    async revealAdventure(load) {
      // §147 (user): entering the game is an iris OUT then iris IN,
      // focused on the character — the visible circle shrinks onto
      // the title hero, then expands from the in-game hero. Same for
      // continue and right after character creation (both funnel here).
      // §151 (user): loading runs only AFTER the iris out has fully
      // closed — the closed iris is the loading screen. The 1.0s
      // wait and the load start together (parallel); iris IN begins
      // only after BOTH are done. load() returns the in-game hero
      // client point to focus the iris IN on.
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduced) {
        let iris = game.querySelector('#entry-iris');
        if (!iris) {
          iris = document.createElement('div');
          iris.id = 'entry-iris'; iris.setAttribute('aria-hidden', 'true');
          game.appendChild(iris);
        }
        const box = game.getBoundingClientRect();
        const animateHole = (cx, cy, from, to, ms, phaseName) => new Promise(resolve => {
          iris.dataset.phase = phaseName;
          iris.dataset.cx = Math.round(cx); iris.dataset.cy = Math.round(cy); iris.dataset.r = Math.round(from);
          let start;
          const step = now => {
            start ??= now;
            const t = Math.min(1, (now - start) / ms);
            const e = phaseName === 'out' ? t * t : 1 - (1 - t) ** 2;
            const r = from + (to - from) * e;
            iris.dataset.r = Math.round(r);
            iris.style.background =
              `radial-gradient(circle ${Math.max(0, r)}px at ${cx}px ${cy}px, transparent ${Math.max(0, r)}px, #000 ${Math.max(0, r) + 1}px)`;
            if (t < 1) requestAnimationFrame(step); else resolve();
          };
          requestAnimationFrame(step);
        });
        const from = preview ? preview.point()
          : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        const fx = from.x - box.left, fy = from.y - box.top;
        const maxR = Math.hypot(Math.max(fx, box.width - fx), Math.max(fy, box.height - fy)) + 12;
        iris.hidden = false;
        await animateHole(fx, fy, maxR, 0, 550, 'out');
        // Iris fully closed. Let the black frame actually paint
        // before any loading work starts (§151).
        iris.dataset.phase = 'loading';
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        preview?.stop(); preview = null;
        titleLayer.hidden = true;
        titleLayer.classList.remove('title-opening');
        titleContent.replaceChildren();
        // §151: 1.0s wait and loading start together; iris IN only
        // after both finish (long loads stay behind the closed iris).
        const [point] = await Promise.all([
          load(),
          new Promise(resolve => setTimeout(resolve, 1000)),
        ]);
        const px = point.x - box.left, py = point.y - box.top;
        const maxR2 = Math.hypot(Math.max(px, box.width - px), Math.max(py, box.height - py)) + 12;
        await animateHole(px, py, 0, maxR2, 650, 'in');
        iris.hidden = true;
        iris.dataset.phase = 'done';
        return;
      }
      preview?.stop();
      preview = null;
      titleLayer.hidden = true;
      titleLayer.classList.remove('title-opening');
      titleContent.replaceChildren();
      await load();
    },
    enterArea(name) {
      areaName.textContent = name;
      area.classList.remove('quiet');
      clearTimeout(areaTimer);
      areaTimer = setTimeout(() => area.classList.add('quiet'), 3200);
    },
    status(state) {
      const hp = `${state.hp}/${playerMaxHp(state)}`;
      const target = expForNext(state.level);
      // EXP label (§50 addendum, user): the level is its OWN element
      // (#level-now) immediately LEFT of the bar — inside the bar,
      // "Lv. 2 5%" read as "level 25". The bar's inner label is the
      // progress percent ONLY. Percent = floor(exp / expForNext * 100).
      const lv = `Lv. ${state.level}`;
      const exp = `${Math.floor(state.exp / target * 100)}%`;
      const gold = `${state.gold}G`;
      if (hpValue.textContent !== hp) hpValue.textContent = hp;
      // LOW-HP DANGER SIGNAL (§66, user order): during BATTLE only,
      // at hp ≤ 20% of max the HP number turns red and the heart
      // beats (CSS). The phase is read live, and setPhase re-runs
      // status, so entering/leaving battle toggles it even when hp
      // itself doesn't change; healing above 20% reverts instantly
      // via the same path. Field toolbar is never affected.
      const danger = BATTLE_PHASES.has(phase) && state.hp * 5 <= playerMaxHp(state);
      hpTag?.classList.toggle('hp-danger', danger);
      // ADAPTIVE TOOLBAR (§67, user spec): shop phases = GOLD only
      // (button stays as the drawn ✕, close-shop); battle phases =
      // HP only and NO button — EXCEPT during the attack/defense
      // QUIZZES, where the drawn ✕ (quiz-quit) appears and hides
      // again when the quiz closes; field/normal = everything +
      // menu button. Driven by data-mode / data-quiz on the toolbar
      // element; status() runs on every setPhase and persist, so
      // field→battle→field and field→shop→field restore correctly.
      const tbMode = SHOP_PHASES.has(phase) ? 'shop' : BATTLE_PHASES.has(phase) ? 'battle' : 'field';
      if (toolbarEl) {
        if (toolbarEl.dataset.mode !== tbMode) toolbarEl.dataset.mode = tbMode;
        const qs = (phase === 'attack-quiz' || phase === 'defense') ? 'true' : 'false';
        if (toolbarEl.dataset.quiz !== qs) toolbarEl.dataset.quiz = qs;
      }
      if (levelValue.textContent !== lv) levelValue.textContent = lv;
      if (expValue.textContent !== exp) {
        expValue.textContent = exp;
        expMeter.setAttribute('aria-valuemax', target);
        expMeter.setAttribute('aria-valuenow', state.exp);
        expFill.style.width = `${Math.max(0, Math.min(100, 100 * state.exp / target))}%`;
      }
      if (goldValue.textContent !== gold) goldValue.textContent = gold;
    },
    updateWorld(target) {
      const center = content.querySelector('.interact');
      if (!center) return;
      center.classList.toggle('ready', !!target);
      // §83 ADD: A is always active — with no target it plays the
      // field swing — so it is never aria-disabled; 'ready' alone
      // signals that an interaction target is present.
      center.setAttribute('aria-disabled', 'false');
      const { label, icon } = fieldPresentation(target);
      center.setAttribute('aria-label', label);
      if (center.dataset.icon !== icon) {
        center.dataset.icon = icon;
        center.querySelector('.interact-icon').src = actionPicture(icon);
      }
    },
    world(mapName, target) {
      // Single-row pad (user order): LEFT, ACTION, RIGHT — no up/down keys
      // in a side-view game.
      const arrow = ([dir, label]) =>
        `<button type="button" class="direction" data-dir="${dir}" data-cmd="move" data-arg="${dir}" aria-label="${label}">${uiPicture('advance', 'direction-icon')}</button>`;
      // No panel-head row (user order 2026-12-10): the えんぴつくんと けしごむちゃんの 大冒険
      // title + area-name row is deleted outright — the pad zone takes
      // the full panel-content height (mapName stays a parameter for
      // callers; it is no longer rendered here).
      // §177 (user order): the 꾸미기 (かざる) button sits just ABOVE
      // the direction controller ◀ A ▶ (bottom-anchored, was panel
      // top); it opens the housing sticker inventory.
      content.innerHTML = `<div class="ui no-head"><div class="panel-body walk-ui">
        <button type="button" class="decorate-open" data-cmd="open-decorate" aria-label="かざる">
          <img src="assets/icon-decorate.png" alt=""><span>かざる</span>
        </button>
        <div class="dpad" aria-label="移動キー">${arrow(['left', '左'])}
          <button type="button" class="direction interact" data-cmd="interact" data-icon="idle" aria-label="アクション">${uiPicture('idle', 'interact-icon')}</button>
          ${arrow(['right', '右'])}
        </div>
      </div></div>`;
      this.updateWorld(target);
    },
    talk(name, text, more) {
      cancelTalkReveal();
      const titleParts = parseDialogue(name), parts = parseDialogue(text);
      const label = more ? 'つぎへ' : 'とじる';
      content.innerHTML = `<div class="ui dialogue advance-pane">
        <div class="panel-head"><h2 class="section-name" aria-label="${html(dialogueLabel(titleParts))}"><span></span></h2></div>
        <p class="panel-body textbox dialogue-text"></p>
        ${advanceControls('talk-next', 'すべて表示', { pending: true, description: dialogueLabel(parts, true) })}
      </div>`;
      const title = content.querySelector('.dialogue h2 span');
      titleParts.forEach(part => appendDialoguePart(title, part));
      const advance = content.querySelector('.advance-hit');
      const cue = content.querySelector('.advance-cue');
      const visible = content.querySelector('.dialogue-text');
      revealAll = () => {
        cancelTalkReveal();
        visible.replaceChildren();
        parts.forEach(part => appendDialoguePart(visible, part));
        cue.hidden = false;
        advance.setAttribute('aria-label', label);
      };
      const units = parts.flatMap(part => typeof part === 'string' ? dialogueUnits(part) : [part]);
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || units.length < 2) {
        revealAll();
      } else {
        let cursor = 0;
        const tick = () => {
          appendDialoguePart(visible, units[cursor++]);
          if (cursor === units.length) revealAll();
          else revealTimer = setTimeout(tick, DIALOGUE_STEP_MS);
        };
        tick();
      }
      advance.focus({ preventScroll: true });
    },
    finishTalkReveal() {
      if (!revealAll) return false;
      revealAll();
      return true;
    },
    cancelTalkReveal,
    menu(state) {
      // §58 (user order): NO status chips row (レベル / 経験値 /
      // ゴールド — the toolbar already shows all three), NO save
      // notice line, and NO もどる button — the toolbar menu button
      // morphs into the drawn ✕ (syncMenuButton): ✕ here closes the
      // menu; inside a submenu it steps back one level (menuBack).
      // §60 (user order): the actions are a vertical LIST (no grid),
      // and the sound toggle is an ICON button at the far right of
      // the title row (drawn speaker pair, icon-sound-on/off).
      content.innerHTML = `<div class="ui town-menu">
        <div class="panel-head"><h2 class="section-name">探検メニュー</h2><div class="menu-top-actions">
          <button type="button" class="action sound-menu" data-cmd="sound" aria-label="${state.muted ? '音：切' : '音：入'}">${uiPicture(state.muted ? 'sound-off' : 'sound-on', 'sound-icon')}</button>
          </div></div>
        <div class="menu-actions">
          ${button('わざの入れかえ', 'loadout')}${button('そうび', 'equipment')}${button('まちがいノート', 'review')}${button('デバッグメニューへ', 'debug')}
        </div>
      </div>`;
    },
    // §79 (user order): debug submenu — same list look as the menu
    // top; the toolbar ✕ steps back one level (menuBack).
    debugMenu() {
      content.innerHTML = `<div class="ui town-menu">
        <div class="panel-head"><h2 class="section-name">デバッグメニュー</h2></div>
        <div class="menu-actions">
          ${button('おかね +1000', 'debug-gold')}${button('ボス撃破記録リセット', 'debug-boss-reset')}${button('キャラクター初期化', 'debug-reset')}
        </div>
      </div>`;
    },
    // §81 (user order): character reset is two-step — this confirm
    // swaps in inside the panel (no modal/popup, same composition
    // as the §59 shop confirm); はい resets, いいえ returns.
    debugResetConfirm() {
      content.innerHTML = panel(null, `<div class="panel-body shop-confirm">
        <p class="confirm-text">ほんとうに 初期化する？</p>
        <p class="caption">おかねは そのまま、ほかは ぜんぶ 最初にもどるよ</p>
      </div>`, confirmActions(button('はい', 'debug-reset-yes', { primary: true }), button('いいえ', 'debug-reset-no')));
    },
    loadout(state) {
      // §58: no panel title, no もどる row — the toolbar ✕ steps
      // back one menu level (menuBack).
      content.innerHTML = panel(null, `<div class="panel-body skills">${state.loadout.map((id, i) =>
        skillButton(SKILL_BY_ID[id], 'slot', i, `${i + 1}番　${SUBJECTS[SKILL_BY_ID[id]?.subject]?.label ?? ''}`)).join('')}</div>`,
      `<span class="caption">入れかえる場所をえらぼう</span>`);
    },
    // §76 (user order): post-purchase skill equip goes DIRECTLY to
    // this slot-select screen — the just-bought skill is pre-selected
    // (named in the footer); tapping a slot equips it there at once.
    // Slots where the swap would leave no attack skill are disabled
    // (canEquipSkill / nextLoadout semantics, same as the menu flow).
    shopSlotSelect(state, id) {
      const skill = SKILL_BY_ID[id];
      content.innerHTML = panel(null, `<div class="panel-body skills">${state.loadout.map((cur, i) =>
        skillButton(SKILL_BY_ID[cur], 'shop-slot', i, `${i + 1}番　${SUBJECTS[SKILL_BY_ID[cur]?.subject]?.label ?? ''}`, false, !canEquipSkill(state, i, id))).join('')}</div>`,
      `<span class="caption">${html(skill?.name ?? '')}を セットする場所をえらぼう</span>`);
    },
    pickSkill(state, slot) {
      const owned = SKILLS.filter(skill => hasSkill(state, skill.id));
      // §79 (user order): ONE scrolling list of every owned skill —
      // pagination (前/次 + page indicator) is deleted. The list
      // scrolls inside the panel zone (.panel-body.skills is
      // overflow-y:auto, align-content:start — rows keep their size).
      // §58 stands: no title, no もどる (toolbar ✕ steps back).
      content.innerHTML = panel(null, `<div class="panel-body skills skill-library">${owned.map(skill => {
        const canEquip = canEquipSkill(state, slot, skill.id);
        const detail = !canEquip ? 'こうげきわざを のこそう' : state.loadout.includes(skill.id) ? 'セットずみ' : skillValue(skill);
        return skillButton(skill, 'equip', skill.id, detail, false, !canEquip);
      }).join('')}</div>`);
    },
    skillShop(state, subject) {
      // §59 (user order): tapping an item opens its DETAIL view —
      // nothing in the list buys (or is disabled) any more; owned
      // and unaffordable items stay tappable so their detail can be
      // read (the かう choice inside is what gets disabled).
      // §86 ADD (user order): no もっている label on owned rows;
      // the price sits at the row's right end (unowned only).
      const items = SKILLS.filter(skill => skill.subject === subject).map(skill =>
        skillButton(skill, 'view-skill', skill.id, skillValue(skill), false, false,
          hasSkill(state, skill.id) ? null : skill.price)).join('');
      purchaseList(subject, items, state.gold, '');
    },
    gearShop(state, slot) {
      // §54: 'armor' sells HEAD families only — the body families
      // (vest/raincoat) left the stock when the body slot was abolished.
      // §59: rows open the DETAIL view ('view-gear'), never buy.
      // §86 ADD (user order): same as the skill list — owned rows
      // carry no label, price right-aligned on unowned rows.
      const items = GEAR.filter(item => slot === 'armor'
        ? item.slot === 'head'
        : item.slot === slot).map(item =>
        gearButton(item, 'view-gear', item.id, item.name, gearDescription(item), false,
          hasGear(state, item.id) ? null : item.price)).join('');
      purchaseList(slot, items, state.gold, '');
    },
    // §101 (user order): sticker shop — sells the housing/decor
    // items, duplicates allowed, so the price always shows (right
    // end, §86) and the owned count rides in the small line.
    decorShop(state) {
      const items = DECOR.map(item => {
        const owned = state.housing.items[item.id] ?? 0;
        return `<button type="button" class="skill decor-entry" data-cmd="view-decor" data-arg="${item.id}">
          <span class="icon" aria-hidden="true">${decorPicture(item)}</span><span class="label">${html(item.name)}</span>
          <small><span class="decor-rank" data-rarity="${item.rarity}">${item.rarity}</span>${owned ? ` ・ もっている ${owned}こ` : ''}</small><span class="row-price">${item.price}G</span>
        </button>`;
      }).join('');
      purchaseList('sticker', items, state.gold, '');
    },
    // §102 (user order): housing sticker inventory — owned items with
    // counts, real images, 66px rows like the shops (merchant-list).
    // Available = owned - placed (duplicates place freely); tapping a
    // row sticks one onto the sky at the current position. Rows with
    // nothing available stay visible but disabled.
    stickerInventory(state) {
      // §119: two kinds, two sections — planet decor (gacha, ground,
      // tap toggles front/back layer) above sky stickers (shop /
      // battle drops). Same row composition for both.
      const rows = catalog => catalog.filter(item =>
        (state.housing.items[item.id] ?? 0) > 0 || stickerPlacedCount(state.housing, item.id) > 0)
        .map(item => {
          const placed = stickerPlacedCount(state.housing, item.id);
          const available = stickerAvailable(state.housing, item.id);
          return `<button type="button" class="skill decor-entry" data-cmd="place-sticker" data-arg="${item.id}"${available ? '' : ' disabled'}>
            <span class="icon" aria-hidden="true">${decorPicture(item)}</span><span class="label">${html(item.name)}</span>
            <small><span class="decor-rank" data-rarity="${item.rarity}">${item.rarity}</span>${placed ? ` ・ かざり ${placed}こ` : ''}</small><span class="row-price">かざれる ${available}こ</span>
          </button>`;
        }).join('');
      const planetRows = rows(PLANET_DECOR);
      const skyRows = rows(DECOR);
      const sections = [
        planetRows && `<p class="sticker-section">ほしの かざり</p>${planetRows}`,
        skyRows && `<p class="sticker-section">そらの シール</p>${skyRows}`,
      ].filter(Boolean).join('');
      content.innerHTML = `<section class="merchant-panel" aria-label="かざる">
        <div class="skills shop-list merchant-list sticker-list${sections ? '' : ' sticker-empty-list'}">${sections ||
          '<p class="caption sticker-empty">かざりを もっていないよ。シールショップや ガチャで てにいれよう！</p>'}</div>
      </section>`;
    },
    // §59 (user order): the item DETAIL view — name, price, grade
    // (gear) and the existing description strings (gearDescription
    // for gear; skillValue + subject/element labels for skills).
    // かう confirms the purchase, やめる returns to the list.
    // §84 (user order): an OWNED item gets the same vertical
    // layout as purchase — そうびする on top, やめる below.
    // §85 (user order): no status captions in the detail view —
    // neither もっている/つけている nor おかねが たりないよ;
    // the UI already shows the state without words (owned →
    // equip pair instead of buy; poor → disabled buy button).
    // §87 (user order): the detail view is NOT a repeat of the list
    // row — large ACTUAL item image on the LEFT, item name
    // immediately right of the image with the grade at the end of
    // that same row, description on the next row. Gear shows the
    // worn equip sprite; skills show their icon art (the actual
    // in-battle drawing). Skill tier rides in the grade position
    // as グレード{tier+1}. Buttons keep the §84 bottom-anchored Y.
    shopDetail(state, kind, id) {
      if (kind === 'skill') {
        const skill = SKILL_BY_ID[id];
        const owned = hasSkill(state, skill.id);
        const elementId = SUBJECTS[skill.subject].element;
        const element = ELEMENTS[elementId];
        const poor = !owned && state.gold < skill.price;
        content.innerHTML = panel(null, `<div class="panel-body shop-detail shop-flow">
          <div class="item-detail" style="--accent:${element.accent}">
            <span class="detail-art" aria-hidden="true">${icon('skill', skill.id)}</span>
            <div class="detail-head"><span class="detail-name">${html(skill.name)}</span><span class="detail-grade">グレード${skill.tier + 1}</span></div>
            <p class="detail-desc">${icon('element', elementId, element.label)}${html(skillValue(skill))}</p>
            <p class="detail-desc">${html(skill.desc ?? '')}</p>
          </div>
        </div>`, owned
          ? confirmActions(button('そうびする', 'detail-equip', { primary: true }), button('やめる', 'detail-back'))
          : confirmActions(button(`${skill.price}Gで かう`, 'detail-buy', { primary: true, disabled: poor }), button('やめる', 'detail-back')));
        return;
      }
      if (kind === 'decor') {
        // §101: duplicates allowed — always the buy pair, never an
        // equip pair; rarity rides in the grade position (§87).
        const item = DECOR_BY_ID[id];
        const owned = state.housing.items[item.id] ?? 0;
        const poor = state.gold < item.price;
        content.innerHTML = panel(null, `<div class="panel-body shop-detail shop-flow">
          <div class="item-detail" style="--accent:#e58bb1">
            <span class="detail-art" aria-hidden="true">${decorPicture(item)}</span>
            <div class="detail-head"><span class="detail-name">${html(item.name)}</span><span class="detail-grade decor-rank" data-rarity="${item.rarity}">${item.rarity}</span></div>
            <p class="detail-desc">${html(item.desc ?? '')}</p>
            <p class="detail-desc">${owned ? `もっている ${owned}こ` : ''}</p>
          </div>
        </div>`, confirmActions(button(`${item.price}Gで かう`, 'detail-buy', { primary: true, disabled: poor }), button('やめる', 'detail-back')));
        return;
      }
      const item = GEAR_BY_ID[id];
      const owned = hasGear(state, item.id);
      const poor = !owned && state.gold < item.price;
      const color = item.color.toString(16).padStart(6, '0');
      content.innerHTML = panel(null, `<div class="panel-body shop-detail shop-flow">
        <div class="item-detail" style="--accent:#${color}">
          <span class="detail-art" aria-hidden="true"><img class="actual-art" src="assets/equip-${html(item.family)}${gearArtVer(item.family)}.png" alt=""></span>
          <div class="detail-head"><span class="detail-name">${html(item.name)}</span><span class="detail-grade">グレード${item.grade}</span></div>
          <p class="detail-desc">${html(item.desc ?? '')}</p>
          <p class="detail-desc">${html(gearDescription(item))}</p>
        </div>
      </div>`, owned
        ? confirmActions(button('そうびする', 'detail-equip', { primary: true }), button('やめる', 'detail-back'))
        : confirmActions(button(`${item.price}Gで かう`, 'detail-buy', { primary: true, disabled: poor }), button('やめる', 'detail-back')));
    },
    // §59: after a purchase the shop asks whether to equip right
    // away — そうびする equips gear on the spot, or opens the
    // loadout for a skill; あとで returns to the shop list.
    shopConfirm(state, kind, id) {
      const name = kind === 'skill' ? SKILL_BY_ID[id]?.name : GEAR_BY_ID[id]?.name;
      content.innerHTML = panel(null, `<div class="panel-body shop-confirm shop-flow">
        <p class="confirm-text">${html(name)}を かったよ！</p>
        <p class="caption">いますぐ そうびする？</p>
      </div>`, confirmActions(button('そうびする', 'confirm-equip', { primary: true }), button('あとで', 'confirm-later')));
    },
    // §82 (user decision): after equipping from the shop, a brief
    // equip-result message holds in the panel (~900ms beat, tap to
    // skip) before returning to the shop list — so the player can
    // tell the equip landed and where. In-panel phase swap, NOT a
    // toast/popup/modal (same composition as the §59 confirm).
    // §86 (user order): the same beat for equipping via the MENU
    // （そうび / わざの入れかえ), returning to the menu screen.
    equipResult(message) {
      content.innerHTML = panel(null, `<div class="panel-body shop-confirm equip-result">
        <p class="confirm-text" role="status">${html(message)}</p>
      </div>`);
    },
    // §108 (user order): vending gacha panel. Idle/result share the
    // shop composition (art + vertical confirm pair, price in the
    // button, poor -> disabled, no status text §85); the pull beat
    // shakes the machine while a capsule drops and pops open.
    vending(state, view = 'idle', item = null) {
      const poor = state.gold < GACHA_PRICE;
      if (view === 'pull') {
        const capsule = GACHA_CAPSULE[item?.rolledRarity ?? item?.rarity ?? 'N'];
        content.innerHTML = panel(null, `<div class="panel-body gacha-body">
          <div class="gacha-stage" aria-hidden="true">
            <img class="gacha-machine shaking" src="assets/vending-machine2.png" alt="">
            <img class="gacha-capsule dropping" src="${capsule}" alt="">
          </div>
        </div>`);
        return;
      }
      if (view === 'result' && item) {
        // §125 (user order): no capsule ball on the result screen —
        // it only rolls out during the pull beat.
        content.innerHTML = panel(null, `<div class="panel-body gacha-body">
          <div class="gacha-stage" aria-hidden="true">
            <img class="gacha-result-art" src="${item.img}" alt="">
          </div>
          <p class="confirm-text gacha-result-text" role="status"><span class="decor-rank" data-rarity="${item.rarity}">${item.rarity}</span> ${html(item.name)}を てにいれた！</p>
        </div>`, confirmActions(
          button(`${GACHA_PRICE}Gで もういちど`, 'gacha-pull', { primary: true, disabled: poor }),
          button('やめる', 'close-shop')));
        return;
      }
      content.innerHTML = panel(null, `<div class="panel-body gacha-body">
        <div class="gacha-stage" aria-hidden="true">
          <img class="gacha-machine" src="assets/vending-machine2.png" alt="">
        </div>
        <p class="confirm-text gacha-result-text">ほしの かざりガチャ</p>
      </div>`, confirmActions(
        button(`${GACHA_PRICE}Gで まわす`, 'gacha-pull', { primary: true, disabled: poor }),
        button('やめる', 'close-shop')));
    },
    equipment(state) {
      // §54: the menu shows weapon + head only — no body (clothes) slot.
      const slots = Object.entries(GEAR_SLOTS).filter(([slot]) => slot !== 'body').map(([slot, label]) => {
        const item = GEAR_BY_ID[state.equipped[slot]];
        return gearButton(item, 'pick-equipment', slot, `${label} ・ ${item?.name ?? 'なし'}`,
          item ? gearDescription(item) : 'えらんで そうびする');
      }).join('');
      // §58: no panel title, no もどる row (toolbar ✕ steps back).
      content.innerHTML = panel(null, `<div class="panel-body skills skill-library">${slots}</div>`);
    },
    pickEquipment(state, slot) {
      const items = GEAR.filter(item => item.slot === slot && hasGear(state, item.id)).map(item =>
        gearButton(item, 'equip-gear', item.id, item.name, gearDescription(item), state.equipped[slot] === item.id)).join('');
      const remove = gearButton(null, 'equip-gear', '', 'はずす', 'なにも つけない', !state.equipped[slot]);
      // §58: no panel title, no もどる row (toolbar ✕ steps back).
      content.innerHTML = panel(null,
        `<div class="panel-body skills shop-list">${remove}${items || '<p class="caption">つけられる そうびを もっていないよ。</p>'}</div>`);
    },
    decoration(housing, selected, message = '') {
      const items = DECOR.filter(item => housing.items[item.id]).map(item =>
        `<button type="button" class="skill decor-entry" data-cmd="select-decor" data-arg="${item.id}" aria-pressed="${selected === item.id}">
          ${decorPicture(item)}<span class="label">${decorLabel(item)}</span><small>${item.width}×${item.height} ・ ${housing.items[item.id]}こ</small></button>`).join('');
      content.innerHTML = panel('かぐを かざる',
        `<div class="panel-body skills shop-list decor-list">${items || '<p class="caption">しまってある かぐは ないよ。</p>'}</div>`,
        `<span class="caption" role="status">${html(message || (selected === 'store' ? 'しまう かぐを タッチ' : 'かぐを えらんで、マスを タッチ'))}</span>
          ${confirmActions(button('おわる', 'close-decoration', { primary: true }),
            `<button type="button" class="action" data-cmd="select-decor" data-arg="store" aria-pressed="${selected === 'store'}">しまう</button>`)}`);
    },
    review(notes, page) {
      // §58: no もどる in the footer — pagination stays, ✕ steps back.
      content.innerHTML = panel('まちがいノート', noteBox(notes[page]), `${button('前', 'note-page', { arg: page - 1, disabled: page === 0 })}
        <span class="caption">${notes.length ? page + 1 : 0}/${notes.length}</span>
        ${button('次', 'note-page', { arg: page + 1, disabled: page + 1 >= notes.length })}`);
    },
    battle(state, battle) {
      // §50 (user order): NO header row in battle — the 「○○との
      // バトル」 title and the 「つぎは つよい こうげき」 hint are
      // deleted; the row collapses (panel(null) → .no-head). What the
      // player needs lives on the stage: the foe name/HP HUD floats
      // over the foe, and the charged-attack telegraph is the
      // converging particle cue (a_prepareFoe).
      content.innerHTML = panel(null, `<div class="panel-body skills battle-skills">${state.loadout.map(id => {
        const skill = SKILL_BY_ID[id];
        // §56: the battle select shows the REAL effective power
        // (battleSkillValue), not the base value.
        return skillButton(skill, 'skill', id, skill && battleSkillValue(skill, battle, state), skill && isWeakHit(skill, { ...battle.foe, element: currentFoeElement(battle) }));
      }).join('')}</div>`);
    },
    attackQuiz(skill, quiz) {
      // §51 (user order): the panel keeps ONLY the one-line question
      // and the choices — the skill-name/subject row and the footer
      // (prompt + やめる) are deleted, space collapses (panel(null)).
      // The skill name floats over the hero on stage (a_beginCast)
      // and quitting is the morphed toolbar menu button.
      content.innerHTML = panel(null, `<div class="panel-body quiz-body"><p class="question one-line">${html(quiz.headline)}</p>${choices(quiz, 'answer')}</div>`);
    },
    defenseIntro() {
      defense.dataset.view = 'intro';
      defense.innerHTML = `<div role="status">${guardTitle()}</div>`;
      defense.hidden = false;
    },
    showDefense(quiz) {
      defense.dataset.view = 'quiz';
      const question = quiz.subject === 'math' ? `${quiz.question} = ?` : quiz.headline;
      const answers = quiz.options.map((value, index) => `<button type="button" class="choice guard-choice"
        data-cmd="guard-answer" data-arg="${index}" aria-keyshortcuts="${index + 1}">
        <span class="guard-number" aria-hidden="true">${index + 1}.</span><span class="guard-option">${html(value)}</span>
      </button>`).join('');
      defense.innerHTML = `<section class="defense-quiz" aria-labelledby="defense-title">
        ${guardTitle('defense-title', 'こたえて ふせごう！')}
        <div class="guard-time">
          <div class="timer" role="progressbar" aria-label="残り時間" aria-valuemin="0" aria-valuemax="100"><i></i></div>
          <span id="defense-seconds"></span>
        </div>
        <p class="question${quiz.subject === 'math' ? '' : ' one-line'}">${html(question)}</p>
        <div class="guard-answers">${answers}</div>
      </section>`;
      defense.hidden = false;
      return { bar: defense.querySelector('i'), clock: defense.querySelector('#defense-seconds'), quizView: defense.firstElementChild };
    },
    hideDefense() {
      defense.hidden = true;
      delete defense.dataset.view;
      defense.replaceChildren();
    },
    battleNote(note) {
      showAdvancePane('まちがいノート', noteBox(note), 'after-note', 'つぎへ');
    },
    message(title, text) {
      content.innerHTML = panel(title, `<p class="panel-body plain-message" role="status">${html(text)}</p>`);
    },
    // §93 (user order): quiz CORRECT feedback is ONLY a big
    // 「せいかい！」 — no verbose explanation text (attack and
    // defense quizzes alike). Wrong-answer feedback is unchanged.
    correctFeedback() {
      content.innerHTML = panel(null, '<div class="panel-body correct-feedback" role="status">せいかい！</div>');
    },
    // §99 (user order): wrong-answer feedback mirrors せいかい！ —
    // only 「まちがった！」, centred at the same size.
    wrongFeedback() {
      content.innerHTML = panel(null, '<div class="panel-body correct-feedback wrong-feedback" role="status">まちがった！</div>');
    },
    // §94 (user spec): the game view carries ONLY the result title
    // (drawn WIN! / LOSE... lettering, §96) with looping effects;
    // the panel shows the
    // detail lines ONE BY ONE, then a next arrow (▼) — tapping
    // after the arrow ends the presentation.
    resultLines(lines) {
      content.innerHTML = panel(null, `<div class="panel-body result-lines" role="status">${
        lines.map(l => `<div class="result-line ${l.cls}" hidden>${l.html}</div>`).join('')
      }<img class="result-next" src="assets/icon-advance.png" alt="" hidden></div>`);
    },
    resultReveal(count) {
      content.querySelectorAll('.result-line').forEach((el, i) => { el.hidden = i >= count; });
    },
    resultShowNext() {
      const el = content.querySelector('.result-next');
      if (el) el.hidden = false;
    },
  };
}



// =====================================================================
// §181 (user order): BGM + SFX are audio FILES, never code-synthesized
// sound (same rule as code-drawn art). Files in assets/audio/ were
// generated with the video model and its audio track extracted.
// §183 (user: loop cut was unbearable, battle BGM redone): BGM loops
// are pre-roll-crossfaded .ogg files (boundary sample-continuous,
// verified numerically) played as WebAudio buffer loops — sample-
// accurate looping with no MP3 padding gap. Code here only plays
// files. Existing sound toggle mutes everything; playback starts on
// first user gesture.
// =====================================================================
const Audio175 = (() => {
  const BGM_FILES = { title: 'bgm-title', ichichome: 'bgm-world1',
    'north-bank': 'bgm-north', village: 'bgm-north', battle: 'bgm-battle', boss: 'bgm-boss' };
  const SFX_NAMES = ['coin','correct','wrong','hit','hit-big','hurt','heal',
    'guard','guard-tick','charge','battle-start','win','levelup','lose',
    'travel','gacha','page','start','click','panel-open','panel-close',
    'equip','gacha-N','gacha-R','gacha-SR','gacha-SSR','gacha-SSSR','walk',
    'bubble','piggy','sticker','skill-select','enemy-attack','defeat','orb-launch'];
  let muted = false, unlocked = false, desiredTheme = 'title', theme = null;
  const lastSfx = {}, played = [];
  let ctx = null, bgmGain = null, sfxGain = null, bgmSrc = null;
  const buffers = {};
  // §187 (user: walking stutters heavily since audio): SFX used to
  // cloneNode() a fresh HTMLAudio element on EVERY play — footsteps
  // fire ~2.7x/sec while walking, and creating/seeking/decoding a
  // media element per step hitches the main thread on iOS Safari.
  // Now every SFX file is decoded ONCE into an AudioBuffer at unlock
  // and played as a BufferSource (same file playback as BGM, no
  // synthesis). The element path remains only as a fallback for the
  // first moments before a buffer finishes decoding, and elements no
  // longer preload='auto' (35 media downloads competing at boot).
  const sfxBuffers = {};
  const sfxEls = {};
  for (const n of SFX_NAMES) { const a = new Audio(`assets/audio/sfx-${n}.mp3`); a.preload = 'none'; sfxEls[n] = a; }
  function loadSfxBuffers() {
    for (const n of SFX_NAMES) {
      if (sfxBuffers[n]) continue;
      sfxBuffers[n] = fetch(`assets/audio/sfx-${n}.mp3`)
        .then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b))
        .then(buf => { sfxBuffers[n] = buf; return buf; })
        .catch(() => { delete sfxBuffers[n]; return null; });
    }
  }
  async function loadBuffer(name) {
    if (!buffers[name]) buffers[name] = fetch(`assets/audio/${BGM_FILES[name]}.ogg`)
      .then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b));
    return buffers[name];
  }
  async function playBgm() {
    if (!unlocked || muted || theme === desiredTheme) return;
    const want = desiredTheme;
    theme = want;
    try {
      const buf = await loadBuffer(want);
      if (theme !== want || muted) return; // superseded while loading
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true; // sample-accurate seamless loop
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(g); g.connect(bgmGain); src.start();
      const now = ctx.currentTime;
      g.gain.linearRampToValueAtTime(1, now + 0.4);
      if (bgmSrc) { const old = bgmSrc;
        old.gain.gain.cancelScheduledValues(now);
        old.gain.gain.setValueAtTime(old.gain.gain.value, now);
        old.gain.gain.linearRampToValueAtTime(0, now + 0.4);
        try { old.src.stop(now + 0.45); } catch {}
      }
      bgmSrc = { src, gain: g };
    } catch { if (theme === want) theme = null; }
  }
  function stopBgm() {
    if (bgmSrc) { try { bgmSrc.src.stop(); } catch {} bgmSrc = null; }
    theme = null;
  }
  return {
    unlock() {
      if (!unlocked) {
        unlocked = true;
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        bgmGain = ctx.createGain(); bgmGain.gain.value = 0.55;
        bgmGain.connect(ctx.destination);
        sfxGain = ctx.createGain(); sfxGain.gain.value = 0.9;
        sfxGain.connect(ctx.destination);
        loadSfxBuffers(); // §187 decode once, off the walk path
        playBgm();
      } else if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {});
    },
    setMuted(v) { muted = !!v;
      if (muted) stopBgm(); else if (unlocked) playBgm(); },
    bgm(name) { if (!BGM_FILES[name]) return; desiredTheme = name; playBgm(); },
    sfx(name) {
      if (!unlocked || muted || !sfxEls[name]) return;
      const now = performance.now();
      if (now - (lastSfx[name] ?? 0) < 70) return;
      lastSfx[name] = now; played.push(name);
      const buf = sfxBuffers[name];
      if (buf instanceof AudioBuffer) {
        const src = ctx.createBufferSource(); src.buffer = buf;
        src.connect(sfxGain); src.start();
      } else { // buffer still decoding — one-off element fallback
        const a = sfxEls[name].cloneNode(); a.volume = 0.9;
        a.play().catch(() => {});
      }
    },
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
    resume() { if (ctx && !muted && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    debug() { return { ctxState: ctx ? ctx.state : 'none', theme,
      desiredTheme, muted, timer: !!bgmSrc && !!ctx && ctx.state === 'running',
      loop: bgmSrc ? bgmSrc.src.loop : false,
      loopDur: bgmSrc ? bgmSrc.src.buffer.duration : 0,
      sfxReady: Object.values(sfxBuffers).filter(b => b instanceof AudioBuffer).length,
      played: [...played] }; },
  };
})();
window.__audio175 = Audio175; // verification hook
for (const type of ['pointerdown', 'keydown'])
  window.addEventListener(type, () => Audio175.unlock(), { capture: true, passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) Audio175.suspend(); else Audio175.resume();
});


// main.js — game flow controller (ported; bridge.world/arena/sound are
// implemented by the single Phaser scene below)
// =====================================================================
const ui = makePanels();
const state = readSave(window.localStorage);
const residents = bootResidents(state);
const foes = bootFoes(state);
initRuntimePosition();
if (state.hp <= 0) {
  applyHomeRespawn(state);
  state.hp = playerMaxHp(state);
} else if (state.map !== 'street' && !roomFor(state.map)) {
  state.map = 'street';
  state.planet = 'ichichome';
  setActivePlanet(PLANET_ICHICHOME);
  state.s = arcFromTiles(PLANET_BY_ID.ichichome, 10);
  state.hp = playerMaxHp(state);
}
// §187: currentTarget() rebuilds the whole candidate list (fresh
// shop/signpost/clinic/vending/piggy objects via filter+map over
// placements) and was called TWICE per frame while walking — once in
// the world loop, once in scene updateMarker. Cache for 20ms so both
// share one computation per frame; callers outside the frame still
// get a fresh value.
let targetCache = { t: -1e9, v: undefined };
function cachedTarget() {
  const now = performance.now();
  if (now - targetCache.t < 20) return targetCache.v;
  const v = currentTarget();
  targetCache = { t: now, v };
  return v;
}
const bridge = { state, residents, target: cachedTarget, muted: !!state.muted, onReady };
let SCENE = null; // set by the Phaser scene on create
const scenes = {
  open: foe => SCENE ? SCENE.enterBattle(foe) : Promise.resolve(),
  close: () => { if (SCENE) SCENE.exitBattle(); },
};
bridge.sound = name => Audio175.sfx(name); // §175
bridge.bgm = name => Audio175.bgm(name); // §175
Audio175.setMuted(bridge.muted); // §175
bridge.arena = new Proxy({}, { get: (_, prop) => (...args) => SCENE ? SCENE.arenaCall(prop, ...args) : Promise.resolve() });
bridge.world = new Proxy({}, { get: (_, prop) => (...args) => SCENE ? SCENE.worldCall(prop, ...args) : undefined });

let phase = 'loading', battle, quiz, chosenSkill, guardDeadline = 0, guardFrame = 0;
// Phases that count as "during battle" for battle-scoped UI (§66).
const BATTLE_PHASES = new Set(['battle', 'attack-quiz', 'resolving', 'defense-intro', 'defense', 'battle-note', 'result']);
// Shop phases for the adaptive toolbar (§67).
const SHOP_PHASES = new Set(['gear-shop', 'skill-shop', 'decor-shop', 'shop-detail', 'shop-confirm', 'shop-slot', 'shop-equipped', 'vending']);
let page = 0, slot = 0, dialogue, saved = true;
let gearSlot = 'weapon';
let shopRole;
// §59: the item shown in the shop detail / post-purchase confirm
// views, and the post-purchase skill detour flag — while set,
// slotting a skill in the loadout returns to the shop list instead
// of staying in the menu loadout.
let shopItem = null;
let shopDetour = false;
// §82/§86: the equip-result beat's auto-return timer (900ms) and
// where it returns to (shop list / menu screen); cleared on
// skip-tap, ✕, or any return to the list / world.
let equipBeatTimer = null;
let equipBeatReturn = null;
const cancelEquipBeat = () => {
  if (equipBeatTimer !== null) { clearTimeout(equipBeatTimer); equipBeatTimer = null; }
  equipBeatReturn = null;
};
// §108: vending gacha capsule-beat timer, cancelled on world return.
let gachaTimer = null;
const cancelGachaBeat = () => {
  if (gachaTimer !== null) { clearTimeout(gachaTimer); gachaTimer = null; }
};
let selectedDecor = null;
let worldReady = false;
// §151: Phaser boot/asset loading is deferred until the entry iris
// has fully closed (the closed iris IS the loading screen), so the
// load is awaited through this promise inside the iris, never on
// the title screen.
let resolveWorldReady;
const worldReadyPromise = new Promise(resolve => { resolveWorldReady = resolve; });
const randomTitleSkin = titleRandom() < .5 ? 'pencil' : 'eraser';
let fieldTimer, heldMove;

const wait = delay => new Promise(resolve => setTimeout(resolve, delay));
const menuButton = document.querySelector('#open-menu');
// Quiz quit morph (§51, user order): DURING a quiz — attack or
// defense — the toolbar menu button BECOMES the quit button (glyph
// swaps to ✕, data-cmd to 'quiz-quit'); back at skill select (or
// anywhere else) it is the plain menu button again.
// Shop close morph (§54, user order): the same morph while a shop is
// open — the button shows the drawn ✕ with data-cmd 'close-shop'
// (all shop phases dispatch it to enterWorld); reverts on close.
// §59: the detail and post-purchase confirm phases are shop phases
// too, so the ✕ closes the shop cleanly from mid-flow.
// Menu close morph (§58, user order; AMENDED 2026-12-10): the same
// morph while the MENU or any of its submenus is open — the button
// shows the drawn ✕ with data-cmd 'close-menu'. AMEND (user
// correction): ✕ is BACK ONE LEVEL — inside a submenu it pops to
// the previous menu screen; only at the menu top does it close the
// menu entirely (menuBack, defined by the show* helpers below).
// Every submenu's もどる row stays deleted.
const MENU_STACK = ['menu', 'loadout', 'choose-skill', 'equipment', 'pick-equipment', 'review', 'debug', 'debug-reset', 'menu-equipped'];
// Stack-pop history of MENU_STACK phases: entering a submenu
// pushes, revisiting an ancestor truncates (the programmatic
// returns in equipGear/setSkill ride this), leaving the menu
// phases clears. The §59 shop skill detour enters 'loadout' from
// a shop phase, so its stack starts fresh at ['loadout'] and its
// root ✕ still exits to the world — shop behaviour unchanged.
let menuStack = [];
const trackMenuStack = next => {
  if (!MENU_STACK.includes(next)) { menuStack = []; return; }
  const at = menuStack.indexOf(next);
  if (at >= 0) menuStack.length = at + 1;
  else menuStack.push(next);
};
const syncMenuButton = () => {
  const quiz = phase === 'attack-quiz' || phase === 'defense';
  const shop = SHOP_PHASES.has(phase);
  const menuOpen = MENU_STACK.includes(phase);
  // §102: sticker inventory open — the button morphs to the drawn ✕
  // that closes decorate mode (drag ends, stickers stay).
  const decorating = phase === 'decorate';
  const quit = quiz || shop || menuOpen || decorating;
  menuButton.classList.toggle('quiz-quit', quit);
  menuButton.dataset.cmd = quiz ? 'quiz-quit' : shop ? 'close-shop' : menuOpen ? 'close-menu'
    : decorating ? 'close-decorate' : 'open-menu';
  menuButton.setAttribute('aria-label', quiz ? 'やめる' : (shop || menuOpen || decorating) ? 'とじる' : 'メニュー');
};
const setPhase = next => {
  if (phase === 'talk' && next !== 'talk') {
    ui.cancelTalkReveal();
    dialogue = null;
  }
  if (phase === 'world' && next !== 'world') stopHold();
  phase = next;
  trackMenuStack(next);
  ui.game.dataset.phase = next;
  syncMenuButton();
  ui.status(state);   // §66: phase-scoped toolbar state (low-HP signal) follows transitions
};
const persist = () => {
  syncSaveCoords();
  saved = writeSave(window.localStorage, state);
  ui.status(state);
};
const mapName = () => roomFor(state.map)?.house.title ?? PLANET_BY_ID[state.planet]?.name ?? 'つくえのなかのせかい';
const runFieldAction = makeFieldRunner();
// Clinic interaction targets (§46): derived from the SAME placements.js
// entries that place the sprites, so the trigger can never drift from
// the building. One target per 'clinic' entry on the given planet.
function clinicTargets(planetId) {
  const cfg = (typeof PLACEMENTS !== 'undefined' && PLACEMENTS) ? PLACEMENTS[planetId] : null;
  const R = PLANET_BY_ID[planetId]?.R ?? BASE_R;
  return (cfg?.back ?? []).filter(e => e.type === 'clinic')
    .map(e => ({ id: `clinic-${planetId}`, kind: 'clinic', planet: planetId,
      s: (e.deg ?? 0) * Math.PI / 180 * R }));
}
// Field shop mapping (§47, user order: shops live in the world — no
// interiors — and open on proximity + A exactly like the old interior
// merchants). The original game splits its merchants by slot/subject:
// gear — weapon （ぶき） / head （ぼうし） / body （ふく）; skills — math /
// english / japanese. The field has TWO weapon-shop buildings, so:
//   weapon-a -> 'weapon' (the ぶき merchant: swords & rods)
//   weapon-b -> 'armor'  (ぼうぐ: the ぼうし merchant — head gear only
//                         since §54 abolished the body slot; its
//                         building carries a shield emblem)
// and the three skill shops map one-to-one onto their subjects.
const FIELD_SHOP_ROLES = Object.freeze({
  'weapon-a': 'weapon',
  'weapon-b': 'armor',
  'skill-fire': 'math',
  'skill-water': 'english',
  'skill-grass': 'japanese',
  // §101 (user order): the sticker shop sells housing/decor items.
  'sticker-shop': 'sticker',
});
// Shop interaction targets (§47): derived from the SAME placements.js
// entries that place the sprites (the clinicTargets pattern), so a
// trigger can never drift from its building.
function shopTargets(planetId) {
  const cfg = (typeof PLACEMENTS !== 'undefined' && PLACEMENTS) ? PLACEMENTS[planetId] : null;
  const R = PLANET_BY_ID[planetId]?.R ?? BASE_R;
  return (cfg?.back ?? []).filter(e => Object.hasOwn(FIELD_SHOP_ROLES, e.type))
    .map(e => ({ id: `shop-${e.type}-${planetId}`, kind: 'merchant',
      role: FIELD_SHOP_ROLES[e.type], shopIcon: e.type, planet: planetId,
      s: (e.deg ?? 0) * Math.PI / 180 * R }));
}
// Signpost targets (§107): derived from placements.js 'signpost'
// entries (the clinicTargets pattern).
function signpostTargets(planetId) {
  const cfg = (typeof PLACEMENTS !== 'undefined' && PLACEMENTS) ? PLACEMENTS[planetId] : null;
  const R = PLANET_BY_ID[planetId]?.R ?? BASE_R;
  return (cfg?.back ?? []).filter(e => e.type === 'signpost')
    .map(e => ({ id: `signpost-${planetId}-${e.deg}`, kind: 'signpost', planet: planetId,
      s: (e.deg ?? 0) * Math.PI / 180 * R }));
}
// Vending targets (§108): derived from placements.js
// 'vending-machine' entries (the clinicTargets pattern).
function vendingTargets(planetId) {
  const cfg = (typeof PLACEMENTS !== 'undefined' && PLACEMENTS) ? PLACEMENTS[planetId] : null;
  const R = PLANET_BY_ID[planetId]?.R ?? BASE_R;
  return (cfg?.back ?? []).filter(e => e.type === 'vending-machine')
    .map(e => ({ id: `vending-${planetId}`, kind: 'vending', planet: planetId,
      s: (e.deg ?? 0) * Math.PI / 180 * R }));
}
// Piggy-bank targets (§109): derived from placements.js 'piggy-bank'
// entries (the clinicTargets pattern). The id carries planet+deg so
// each bank's cooldown in save.piggyBanks is stable across sessions.
function piggyTargets(planetId) {
  const cfg = (typeof PLACEMENTS !== 'undefined' && PLACEMENTS) ? PLACEMENTS[planetId] : null;
  const R = PLANET_BY_ID[planetId]?.R ?? BASE_R;
  return (cfg?.back ?? []).filter(e => e.type === 'piggy-bank')
    .map(e => ({ id: `piggy-${planetId}-${e.deg}`, kind: 'piggy', planet: planetId, deg: e.deg,
      s: (e.deg ?? 0) * Math.PI / 180 * R }));
}
// Notable places a signpost can point at (§107): the clinic, the tape
// to the other world, the shop cluster (each cluster building is a
// point named しょうてんがい, so the nearest in a direction is the
// cluster edge you reach first), and the sticker shop.
function signpostDestinations(planetId) {
  const cfg = (typeof PLACEMENTS !== 'undefined' && PLACEMENTS) ? PLACEMENTS[planetId] : null;
  const R = PLANET_BY_ID[planetId]?.R ?? BASE_R;
  const at = deg => (deg ?? 0) * Math.PI / 180 * R;
  const dests = [];
  for (const e of cfg?.back ?? []) {
    if (e.type === 'clinic') dests.push({ name: 'びょういん', s: at(e.deg) });
    else if (e.type === 'sticker-shop') dests.push({ name: 'シールショップ', s: at(e.deg) });
    else if (e.type === 'vending-machine') dests.push({ name: 'ガチャ', s: at(e.deg) });
    else if (Object.hasOwn(FIELD_SHOP_ROLES, e.type)) dests.push({ name: 'しょうてんがい', s: at(e.deg) });
  }
  for (const t of TAPES.filter(t => t.planet === planetId))
    dests.push({ name: 'べつの せかいへ つながる テープ', s: t.s });
  return dests;
}
// §107 distance scale: 10 world units (arc px) = 1 metre.
const SIGNPOST_UNITS_PER_METRE = 10;
function signpostLines(target) {
  const R = PLANET_BY_ID[target.planet]?.R ?? BASE_R;
  const circ = 2 * Math.PI * R;
  const dests = signpostDestinations(target.planet);
  // dir +1 = walking right (increasing s), -1 = walking left.
  const nearest = dir => {
    let best = null, bestArc = Infinity;
    for (const d of dests) {
      const arc = ((dir > 0 ? d.s - target.s : target.s - d.s) % circ + circ) % circ;
      if (arc < bestArc) { bestArc = arc; best = d; }
    }
    return { name: best.name, metres: Math.round(bestArc / SIGNPOST_UNITS_PER_METRE) };
  };
  const left = nearest(-1), right = nearest(1);
  return [
    `ひだり： ${left.name}まで ${left.metres}メートル`,
    `みぎ： ${right.name}まで ${right.metres}メートル`,
  ];
}
function currentTarget() {
  if (state.map === 'street') {
    // §135 (user): while the magnet boss is undefeated the earth tape
    // is not an interaction target at all — near the boss/tape area
    // the interaction is always the boss battle. After defeat the
    // tape is a normal target again.
    // §190: same guard on every planet (teacher guards school tape).
    const boss = foes.find(f => f.boss && f.planet === state.planet && !f.hidden) ?? null;
    if (boss) {
      const tape = TAPES.find(t => t.planet === state.planet && t.guard);
      const range = TARGET_RANGE.tape * TILEPX;
      if (wrapDist(state.s, boss.s) <= range ||
          (tape && wrapDist(state.s, tape.s) <= range)) return boss;
    }
    const cands = [
      // No door targets outdoors: interiors are frozen (see buildStreet).
      ...residents.filter(npc => npc.planet === state.planet && !npc.hidden && !chasesIntoBattle(npc)),
      ...foes.filter(f => f.planet === state.planet && !f.hidden),
      ...(PLANET_BY_ID[state.planet]?.spots ?? []),
      ...TAPES.filter(t => t.planet === state.planet && !(boss && t.guard)),
      ...clinicTargets(state.planet),
      ...shopTargets(state.planet),
      ...signpostTargets(state.planet),
      ...vendingTargets(state.planet),
      ...piggyTargets(state.planet),
    ];
    return pickFieldTarget(cands, state.s, state.facing);
  }
  const room = roomFor(state.map);
  if (!room) return undefined;
  return pickFieldTarget([room.exit, ...room.interactables], state.roomS, state.facing);
}
const fieldContext = {
  state, now: Date.now,
  enterHouse, exitHouse, startBattle, openShop, openDecoration,
  travelTape(target) {
    // §134/§190: planet boss guards its tape — no travel until beaten.
    {
      const boss = target.guard && foes.find(f => f.boss && f.planet === target.planet && !f.hidden);
      if (boss) { startBattle(boss); return; }
    }
    // §133 sequence (user): hero climbs the tape fully up/off,
    // THEN iris out (screen-centre circle shrinks), planet loads,
    // iris in (circle expands), THEN hero descends the tape.
    // §151 (user): the planet load runs only AFTER the iris out has
    // fully closed (closed iris = loading screen); the 1.0s wait
    // and the load start together, iris in after both are done.
    if (traveling) return;
    traveling = true;
    bridge.sound('travel'); // §175
    const arrive = () => {
      // Loading step + 1.0s wait start together here.
      const loadStart = performance.now();
      state.planet = target.toPlanet;
      setActivePlanet(PLANET_BY_ID[target.toPlanet]);
      state.s = target.toS;
      state.map = 'street';
      state.facing = 'up';
      lastTargetShown = undefined;
      refreshWorld();
      persist();
      enterWorld(true);
      const holdLeft = Math.max(0, 1.0 - (performance.now() - loadStart) / 1000);
      if (SCENE) SCENE.playTravelIn(() => { traveling = false; }, target.toS, holdLeft);
      else traveling = false;
    };
    if (SCENE) {
      // Let the fully-closed iris frame paint before loading work.
      SCENE.playTravelOut(
        () => requestAnimationFrame(() => requestAnimationFrame(arrive)),
        target.s);
    } else arrive();
  },
  showDialogue(value) { dialogue = value; showTalk(); },
  readSignpost(target) {
    bridge.sound('page'); // §186
    dialogue = { name: 'みちしるべ', cursor: 0, lines: signpostLines(target) };
    showTalk();
  },
  openVending() { bridge.sound('panel-open'); openVending(); }, // §186
  shakePiggy(target) {
    const reward = shakePiggyBank(state, target);
    bridge.world.shakePiggy(target, reward.gold > 0);
    bridge.sound(reward.gold ? 'piggy' : 'click'); // §176 piggy coin rattle
    persist();
    dialogue = { name: 'ちょきんばこ', cursor: 0, lines: [reward.gold
      ? `${reward.gold}G てにいれた！`
      : 'からっぽだ…'] };
    showTalk();
  },
  healAtClinic() {
    bridge.sound(state.hp >= playerMaxHp(state) ? 'click' : 'heal'); // §186
    const wasFull = state.hp >= playerMaxHp(state);
    state.hp = playerMaxHp(state);
    persist();
    dialogue = { name: 'クリニック', cursor: 0, lines: [wasFull
      ? 'HPは まんたんだよ。 げんきに ぼうけん しよう！'
      : 'おつかれさま！ HPが すっかり かいふくしたよ！'] };
    showTalk();
  },
  floatAt: (target, text) => bridge.world.float(target, text),
  worldEffect: (effect, target) => effect(SCENE, target),
  fieldChanged() {
    refreshWorld();
    persist();
    scheduleFieldRefresh();
  },
};

function onReady() {
  worldReady = true;
  const label = document.getElementById('loading-label');
  if (label) label.remove();
  resolveWorldReady();
}

function showTitle() {
  bridge.bgm('title'); // §175
  setPhase('title');
  ui.title(state.starterSubject ? state : { appearance: randomTitleSkin });
}

function openCharacterCreator() {
  setPhase('character-create');
  ui.characterCreate(randomTitleSkin);
}

function createCharacter(form) {
  const data = new FormData(form);
  const appearance = data.get('appearance');
  if (!APPEARANCES.includes(appearance)) {
    ui.titleStatus('みためを えらんでね。');
    return;
  }
  const initial = freshSave(data.get('subject'), { appearance });
  if (!initial.starterSubject) return;
  Object.assign(state, initial);
  initRuntimePosition();
  if (SCENE) SCENE.rebuildChar();
  ui.title(state);
  startAdventure();
}

function startAdventure() {
  if (!state.starterSubject || phase === 'adventure-opening') return;
  bridge.sound('start'); // §176 title game-start button SFX
  setPhase('adventure-opening');
  ui.game.querySelector('[data-cmd="start-adventure"]')?.setAttribute('disabled', '');
  // §151: iris OUT starts immediately — loading no longer waits on
  // the title screen; it runs behind the closed iris.
  void revealAdventure();
}

async function revealAdventure() {
  ui.titleStatus('');
  await ui.revealAdventure(async () => {
    // §151 loading step: runs only after the iris out has closed,
    // in parallel with the 1.0s wait. First entry boots Phaser and
    // loads every asset here; later entries resolve instantly.
    bootWorld();
    await worldReadyPromise;
    refreshWorld();
    persist();
    ui.world(mapName(), bridge.target());
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return bridge.world.heroClientPoint();
  });
  enterWorld(true);
}

function enterWorld(area = false) {
  stopHold();
  // §59: leaving for the field abandons any shop flow state.
  // §82: and cancels a pending equip-result beat.
  cancelEquipBeat();
  cancelGachaBeat(); // §108: same for the gacha capsule beat
  shopItem = null;
  shopDetour = false;
  setPhase('world');
  bridge.bgm(state.planet); // §175 per-planet theme
  ensureWorldLoop();
  ui.world(mapName(), bridge.target());
  if (area) ui.enterArea(mapName());
  scheduleFieldRefresh();
}

function refreshWorld(animate = false) {
  bridge.world.refresh(animate);
  if (phase === 'world') ui.updateWorld(bridge.target());
}

const isOutside = () => phase === 'world' && state.map === 'street' && !document.hidden;

let worldLoopId = null, worldLoopLast = 0, moveVel = 0, stepTravel = 0, lastTargetShown;
let walkTravel = 0, lastBubbleTarget = null; // §176 walk/bubble SFX
let traveling = false; // §123 tape climb/descend in progress — input locked

function ensureWorldLoop() {
  if (worldLoopId !== null) return;
  worldLoopLast = performance.now();
  const loop = now => {
    worldLoopId = null;
    if (phase !== 'world') return;
    const dt = Math.min(50, Math.max(0, now - worldLoopLast)) / 1000;
    worldLoopLast = now;
    updatePlayerMotion(dt);
    if (state.map === 'street') { updateResidents(dt); updateFoes(dt); }
    syncSaveCoords();
    const t = cachedTarget();
    // §182/§187: key by target id — signpost/shop/clinic targets are
    // fresh objects every frame, so identity comparison replayed the
    // bubble pop AND re-ran ui.updateWorld (DOM query + attribute
    // writes) every frame while walking past a building.
    const bubbleKey = t ? (t.id ?? `${t.kind}-${t.planet}-${Math.round(t.s ?? 0)}`) : null;
    if (bubbleKey !== lastTargetShown) { lastTargetShown = bubbleKey; ui.updateWorld(t); }
    if (bubbleKey && bubbleKey !== lastBubbleTarget) { lastBubbleTarget = bubbleKey; bridge.sound('bubble'); }
    if (!bubbleKey) lastBubbleTarget = null;
    worldLoopId = requestAnimationFrame(loop);
  };
  worldLoopId = requestAnimationFrame(loop);
}

function updatePlayerMotion(dt) {
  if (traveling) { moveVel = 0; return; }
  const dir = heldMove?.dir;
  const sign = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
  // PURE STEP FUNCTION (§24, user order, amended): velocity is assigned,
  // never integrated — press -> instant top speed, release -> instant
  // stop. No ease-in, no ease-out, no decay anywhere in player motion.
  moveVel = sign * WORLD_SPEED;
  if (!moveVel) return;
  const delta = moveVel * dt;
  let travelled = 0;
  if (state.map === 'street') {
    // NO body blocking and NO planet ends (user orders): the planet is
    // a full circle, so movement wraps around the whole circumference —
    // walking far enough in one direction returns you to the start.
    state.s = wrapS(state.s + delta);
    travelled = Math.abs(delta);
    const foe = residents.find(npc => npc.planet === state.planet && !npc.hidden &&
      chasesIntoBattle(npc) && wrapDist(npc.s, state.s) < TILEPX * 0.55);
    if (foe) { foe.alerted = true; startBattle(foe); }
  } else {
    const room = roomFor(state.map);
    if (!room) return;
    // NO furniture collision (user order): free passage across the room;
    // only the room ends constrain movement.
    const before = state.roomS;
    state.roomS = clampMove(state.roomS, state.roomS + delta,
      EMPTY, room.boundsPx.min + 20, room.boundsPx.max - 20);
    travelled = Math.abs(state.roomS - before);
  }
  // Step accounting + save persistence are SHARED by street and rooms
  // (§21): a room save must record where the player actually stands,
  // exactly like a street save — previously room movement never
  // persisted, so an indoor save silently kept the position of the
  // last action (entry/purchase) and a reload teleported the player
  // back to it, desyncing the saved position from the room layout.
  if (travelled) {
    walkTravel += travelled; // §176 soft paper footsteps
    if (walkTravel >= 110) { walkTravel = 0; bridge.sound('walk'); }
    stepTravel += travelled;
    while (stepTravel >= TILEPX) { stepTravel -= TILEPX; state.steps++; persist(); }
  }
}

function updateResidents(dt) {
  const player = { planet: state.planet, s: state.s };
  for (const npc of residents) {
    if (npc.hidden) {
      if (npc.kind === 'foe' && (state.defeated[npc.id] ?? 0) <= state.steps &&
          (state.planet !== npc.planet || wrapDist(state.s, npc.homeS) > TILEPX * 0.6)) {
        npc.hidden = false; npc.s = npc.homeS; npc.alerted = false;
      }
      continue;
    }
    if (stepResident(npc, player, dt) === 'contact') { startBattle(npc); return; }
  }
}

// Field foes (§48): patrol a small arc around their placement point
// (the stapler ambles 딸깍 — the rig animation itself is scene-side).
// Defeated foes respawn under the original rule (steps-based), same
// as resident foes.
function updateFoes(dt) {
  for (const foe of foes) {
    if (foe.hidden) {
      if ((state.defeated[foe.id] ?? 0) <= state.steps &&
          (state.planet !== foe.planet || wrapDist(state.s, foe.homeS) > TILEPX * 0.6)) {
        foe.hidden = false; foe.s = foe.homeS; foe.alerted = false;
      }
      continue;
    }
    foe.moving = false;
    if (foe.planet !== state.planet || state.map !== 'street') continue;
    patrolStep(foe, TILEPX / (foe.interval / 1000) * SPEED_SCALE, dt);
  }
}

function stopHold(source) {
  if (!heldMove || (source !== undefined && source !== heldMove.source)) return;
  heldMove = null;
}

function startHold(dir, source) {
  if (phase !== 'world' || heldMove?.source === source) return;
  stopHold();
  heldMove = { dir, source };
  walkTravel = 110; // §186 first step sounds immediately (even a tap)
  state.facing = dir;
  lastTargetShown = undefined;
  ui.updateWorld(bridge.target());
}

function tapMove(dir) {
  startHold(dir, 'tap');
  setTimeout(() => stopHold('tap'), 170);
}

function scheduleFieldRefresh() {
  clearTimeout(fieldTimer);
  const now = Date.now();
  const next = nextFieldRefresh(state.map === 'street' ? EMPTY : roomFor(state.map)?.interactables ?? EMPTY, state, now);
  if (!Number.isFinite(next)) return;
  fieldTimer = setTimeout(() => {
    if (phase !== 'world') return;
    refreshWorld();
    scheduleFieldRefresh();
  }, next - now + 40);
}

function useAction() {
  if (phase !== 'world') return;
  const target = bridge.target();
  // §83 ADD (user order): A with no action target plays the hero's
  // §65 attack swing in the field — motion only, no orb, no foe.
  // With a target present, A is exactly the field interaction.
  if (!target) { if (bridge.world.fieldSwing()) bridge.sound('orb-launch'); return; } // §186 swing whoosh
  runFieldAction(target, fieldContext);
}

function enterHouse(house) {
  state.map = house.id;
  state.planet = house.planet;
  state.roomS = roomEntryS();
  state.facing = 'up';
  lastTargetShown = undefined;
  refreshWorld();
  persist();
  enterWorld(true);
}

function exitHouse(house) {
  state.map = 'street';
  state.planet = house.planet;
  state.s = house.doorS;
  state.facing = 'down';
  lastTargetShown = undefined;
  refreshWorld();
  persist();
  enterWorld(true);
}

function showTalk() {
  setPhase('talk');
  ui.talk(dialogue.name, dialogue.lines[dialogue.cursor], dialogue.cursor + 1 < dialogue.lines.length);
}

function nextTalk() {
  if (ui.finishTalkReveal()) return;
  if (++dialogue.cursor < dialogue.lines.length) showTalk();
  else enterWorld();
}

function transition() {
  ui.curtain.classList.remove('transition');
  void ui.curtain.offsetWidth;
  ui.curtain.classList.add('transition');
  return wait(285);
}

async function startBattle(foe) {
  if (phase !== 'world' || foe.hidden) return;
  battle = { foe, hp: foe.hp, won: false, enemyTurns: 0, memory: {}, pendingEnemyTurn: null };
  bridge.bgm(foe.boss ? 'boss' : 'battle'); bridge.sound('battle-start'); // §175/§176 boss BGM
  setPhase('transition');
  ui.message(foe.name, foe.duel ? '対戦スタート！' : 'バトルスタート！');
  await transition();
  await scenes.open(foe);
  ui.enterArea(foe.duel ? '対戦' : 'バトル');
  showBattle();
}

function showBattle() {
  setPhase('battle');
  ui.battle(state, battle);
}

function cancelAttackQuiz() {
  // The old やめる semantics (now the morphed menu button / Escape):
  // back to skill select — no turn consumed, no foe free hit. The
  // casting effect on the hero stops with the quiz.
  quiz = chosenSkill = null;
  bridge.arena.endCast();
  showBattle();
}

function cancelDefenseQuiz() {
  if (phase !== 'defense') return;
  // Same quit semantics for the guard quiz: the pending enemy turn
  // is discarded outright (no free hit) and control returns to
  // skill select.
  battle.pendingEnemyTurn = null;
  quiz = null;
  cancelAnimationFrame(guardFrame);
  ui.hideDefense();
  showBattle();
}

function chooseSkill(id) {
  if (!state.loadout.includes(id) || !SKILL_BY_ID[id]) return;
  bridge.sound('skill-select'); // §176
  chosenSkill = SKILL_BY_ID[id];
  quiz = makeQuiz(chosenSkill.subject, chosenSkill.tier);
  setPhase('attack-quiz');
  ui.attackQuiz(chosenSkill, quiz);
  bridge.arena.beginCast({ name: chosenSkill.name,
    tint: Number.parseInt(ELEMENTS[SUBJECTS[chosenSkill.subject].element].accent.slice(1), 16) });
}

// §98 (user feedback): battle panel messages hold long enough to
// read — the enemy-turn message 1.5s (user-specified; it flashed
// by in 215ms), the others ~900ms. §100 (user order): the enemy
// message and the enemy's movement START TOGETHER — the 1.5s is
// the beat, and progression (defense quiz / player turn) waits
// for the message to finish AND the action to complete, whichever
// runs longer. Animations themselves are not slowed.
const BATTLE_MSG_MS = 900;
const ENEMY_MSG_MS = 1500;
// §163 (user order): turns are STRICTLY sequential — the player's
// action fully resolves (motion + damage/heal number + HP bar)
// and a beat passes BEFORE the enemy message/action starts, and
// vice versa. Before this, the enemy heal fired the instant the
// player's damage floater spawned, so the +20 covered the damage
// number and the hit looked like it did nothing. The arena holds
// each floater readable (a_strike/a_recoverFoe) and this beat
// separates the two turns.
const TURN_BEAT_MS = 350;
function lockedBattle(label, message) {
  setPhase('resolving');
  ui.message(label, message);
}

// §93 (user order): correct-answer feedback — big 「せいかい！」
// only, no explanation sentence.
function lockedCorrect() {
  bridge.sound('correct'); // §175
  setPhase('resolving');
  ui.correctFeedback();
}

// §99 (user order): wrong answer — only 「まちがった！」.
function lockedWrong() {
  bridge.sound('wrong'); // §175
  setPhase('resolving');
  ui.wrongFeedback();
}

async function submitAttack(index) {
  const selected = quiz.options[index];
  if (selected === undefined) return;
  const activeQuiz = quiz, skill = chosenSkill;
  quiz = chosenSkill = null;
  // The quiz is resolved: the casting effect ends here — a correct
  // answer flows into the strike (orb) as before, a wrong one
  // fizzles out.
  bridge.arena.endCast(selected !== activeQuiz.answer);
  if (selected !== activeQuiz.answer) {
    lockedWrong();
    await wait(BATTLE_MSG_MS);
    bridge.sound('enemy-attack'); // §176 free hit is an enemy attack too
    await takeHit(battle.foe.power, battle.foe.element);
    showBattleNote(activeQuiz, selected);
    return;
  }

  bridge.arena.showSkillIcon(skill.id);
  if (skill.kind === 'heal') {
    const { amount, critical, gearBonus } = healingFor(skill, state);
    // §52: no word callout for the crit — the arena shows it (burst).
    // §93: correct feedback is only the big 「せいかい！」.
    lockedCorrect();
    bridge.sound('heal'); // §175
    await bridge.arena.heal(amount, critical, gearBonus);
    state.hp += amount;
  } else {
    const { weak, critical, damage, instant, gearBonus, braced } = playerHitFor(skill, battle, state);
    // §52: the よわて/クリティカル word annotation is REMOVED — shake,
    // glam particles and the floater's colour carry the crit/weak now.
    // §93: correct feedback is only the big 「せいかい！」.
    lockedCorrect();
    // §185: attack SFX sequence lives in a_strike — 슝 orb-launch at
    // launch, 팡 hit/hit-big (guard when braced) at impact.
    await bridge.arena.strike({ subject: skill.subject, amount: instant ? battle.hp : damage, weak, critical, gearBonus, instant, braced });
    battle.hp = instant ? 0 : Math.max(0, battle.hp - damage);
    bridge.arena.showEnemyHp(battle.hp);
    if (battle.hp === 0) {
      await winBattle();
      return;
    }
  }
  persist();
  // §163: player turn fully resolved above (number + HP bar) —
  // beat, THEN the enemy turn starts. Never simultaneous.
  await wait(TURN_BEAT_MS);

  const incoming = prepareEnemyTurn(battle);
  lockedBattle('相手のターン', incoming.message);
  if (incoming.defenseSubject && rollDefense(state, Math.random, battle.foe)) {
    persist();
    // §100: guard chance — the foe winds up WITH the message; the
    // defense quiz follows only after the 1.5s beat so the quiz
    // panel never instantly overwrites the message. The strike
    // itself stays pending until the quiz resolves.
    bridge.arena.windupFoe();
    await wait(ENEMY_MSG_MS);
    await showDefense(incoming);
  } else {
    persist();
    // §100: message + action start together (charge telegraph /
    // strike / recover all play under the message); progression
    // waits for the 1.5s beat and the action, whichever is longer.
    await Promise.all([runEnemyTurn(incoming), wait(ENEMY_MSG_MS)]);
    continueBattle();
  }
}

async function takeHit(amount, element, move) {
  const damage = incomingDamageFor(state, amount, element);
  const gearMsg = damage < amount;
  if (gearMsg) lockedBattle('相手のターン', 'そうびで ダメージを へらした！');
  bridge.sound('hurt'); // §175
  const strikeDone = bridge.arena.strike({ fromEnemy: true, amount: damage, gearBonus: amount - damage,
    enemyStyle: move?.style, projectile: move?.projectile, charged: move?.charged, quake: move?.shake });
  // §98: the gear-reduction message stays readable for BATTLE_MSG_MS
  // (concurrent with the strike — the animation is not slowed).
  await (gearMsg ? Promise.all([strikeDone, wait(BATTLE_MSG_MS)]) : strikeDone);
  state.hp = Math.max(0, state.hp - damage);
  persist();
}

function runEnemyTurn(turn) {
  if (turn.kind === 'charge') bridge.sound('charge'); // §175
  else if (turn.kind === 'guard') bridge.sound('guard'); // §175
  else if (turn.kind === 'recover') bridge.sound('heal'); // §175
  else if (turn.kind === 'strike') bridge.sound('enemy-attack'); // §176
  return turn.run({
    battle, state, hitPlayer: takeHit, arena: bridge.arena,
    restoreEnemy(amount) {
      battle.hp = Math.min(battle.foe.hp, battle.hp + amount);
      bridge.arena.showEnemyHp(battle.hp);
    },
  });
}

async function showDefense(turn) {
  battle.pendingEnemyTurn = turn;
  setPhase('defense-intro');
  ui.message('あいての ターン', 'ゲーム画面で ガード！');
  ui.defenseIntro();
  bridge.sound('guard-tick'); // §186 guard-chance cue
  bridge.arena.cueGuard();
  await wait(TUNING.defenseIntroMs);

  quiz = makeQuiz(turn.defenseSubject, turn.defenseTier ?? 0);
  setPhase('defense');
  const { bar, clock, quizView } = ui.showDefense(quiz);
  guardDeadline = performance.now() + TUNING.defenseTimeMs;
  let lastSeconds;
  const tick = now => {
    if (phase !== 'defense') return;
    const remaining = Math.max(0, guardDeadline - now);
    const fraction = remaining / TUNING.defenseTimeMs;
    bar.style.transform = `scaleX(${fraction})`; // §189 rollback: guard timer scaleX fill
    const seconds = Math.ceil(remaining / 1000);
    if (seconds !== lastSeconds) {
      clock.textContent = `あと ${seconds} 秒`;
      bar.parentElement.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
      const urgent = seconds > 0 && seconds <= 3;
      quizView.classList.toggle('guard-urgent', urgent);
      if (urgent) bridge.sound('guard-tick');
      lastSeconds = seconds;
    }
    if (remaining === 0) submitGuard(null);
    else guardFrame = requestAnimationFrame(tick);
  };
  tick(performance.now());
}

async function submitGuard(index) {
  if (phase !== 'defense') return;
  const activeQuiz = quiz;
  const expired = index === null || performance.now() >= guardDeadline;
  const selected = expired ? null : activeQuiz.options[index];
  if (selected === undefined) return;
  const incoming = battle.pendingEnemyTurn;
  battle.pendingEnemyTurn = null;
  quiz = null;
  cancelAnimationFrame(guardFrame);
  ui.hideDefense();
  if (selected === activeQuiz.answer) {
    // §93: defense correct feedback is only the big 「せいかい！」
    // (held through the guard animation; no explanation text).
    lockedCorrect();
    bridge.sound('guard'); // §175
    await bridge.arena.guard(() => lockedCorrect(), incoming);
    showBattle();
    return;
  }
  bridge.sound('wrong'); // §186 guard miss/expire
  lockedBattle('あいての ターン', expired ? 'じかんぎれ！' : 'こたえが ちがう！');
  // §98: hold the message readable (guard-label animation runs
  // alongside) before the enemy attack replaces it.
  await Promise.all([bridge.arena.guardLabel(false), wait(BATTLE_MSG_MS)]);
  await runEnemyTurn(incoming);
  showBattleNote(activeQuiz, selected);
}

function showBattleNote(activeQuiz, selected) {
  const note = recordMiss(state, activeQuiz, selected);
  persist();
  setPhase('battle-note');
  ui.battleNote(note);
}

function continueBattle() {
  if (state.hp > 0) showBattle();
  else {
    // §94: LOSE... title in the game view; panel lines one by one
    // (EXP 0 / gold 0 / hospital), next arrow, tap → respawn.
    (async () => {
      bridge.sound('defeat'); // §175/§176
      await runBattleResult([
        { cls: 'exp', html: '+0 EXP' },
        { cls: 'gold', html: '+0G' },
        { cls: 'lose', html: 'びょういんに もどります' },
      ], () => bridge.arena.resultLose());
      await returnToTown();
    })();
  }
}

// §94 result flow: arena plays the title (+ looping effects) while
// the panel reveals detail lines one by one; when all lines are
// shown the next arrow appears and one tap ends the presentation.
// A tap during the reveal fast-forwards to all lines + arrow.
let resultFlow = null;
function finishResultReveal() {
  const flow = resultFlow;
  if (!flow || flow.ready) return;
  flow.timers.forEach(clearTimeout);
  flow.timers = [];
  flow.shown = flow.total;
  ui.resultReveal(flow.total);
  ui.resultShowNext();
  flow.ready = true;
  bridge.arena.snapResult();
}
async function runBattleResult(lines, startArena) {
  setPhase('result');
  ui.resultLines(lines);
  const flow = resultFlow = { shown: 0, total: lines.length, ready: false, timers: [], exitResolve: null };
  const exitP = new Promise(resolve => { flow.exitResolve = resolve; });
  const startP = startArena();
  lines.forEach((_, i) => {
    flow.timers.push(setTimeout(() => {
      flow.shown = i + 1;
      ui.resultReveal(flow.shown);
    }, 650 + i * 480));
  });
  flow.timers.push(setTimeout(finishResultReveal, 650 + lines.length * 480));
  await exitP;
  await startP;
  await bridge.arena.endResult();
  resultFlow = null;
}

async function winBattle() {
  const { foe } = battle;
  battle.won = true;
  foe.hidden = true;
  foe.alerted = false;
  state.defeated[foe.id] = foe.boss ? 1000000000 : state.steps + TUNING.respawnAfterSteps; // §134 boss stays defeated (tape opens)
  const reward = rewardFor(state, foe);
  reward.decor = awardDecor(state.housing);
  persist();
  // §94: WIN! title only in the game view (fluttering confetti /
  // hero banzai); panel detail lines appear one by one, then the
  // next arrow — tapping after the arrow returns to the field.
  const lines = [{ cls: 'exp', html: `+${reward.exp} EXP` }];
  if (reward.levelUp) lines.push({ cls: 'level', html: `レベルアップ！ ボーナス${reward.levelBonus}ゴールド` });
  lines.push({ cls: 'gold', html: `+${reward.gold}G` });
  for (const id of reward.decor ?? []) {
    const item = DECOR_BY_ID[id];
    if (item) lines.push({ cls: 'item', html: `${decorPicture(item)} ${html(item.rarity)} ${html(item.name)}` });
  }
  bridge.sound('win'); if (reward.levelUp) setTimeout(() => bridge.sound('levelup'), 700); // §175
  await runBattleResult(lines, () => bridge.arena.resultWin());
  await returnToTown();
}

async function returnToTown() {
  setPhase('transition');
  ui.message('つくえのなかのせかい', '探検にもどるよ。');
  await transition();
  if (!battle.won) {
    // Lose (§48, user order): respawn at the CURRENT planet's clinic
    // at full HP (the housing home-respawn is superseded outdoors).
    const clinic = clinicTargets(state.planet)[0];
    if (clinic) {
      state.map = 'street';
      state.s = wrapS(clinic.s + 48);
      state.hp = playerMaxHp(state);
      persist();
    } else if (applyHomeRespawn(state)) {
      state.hp = playerMaxHp(state);
      persist();
    }
  }
  scenes.close();
  battle = null;
  refreshWorld();
  enterWorld(true);
}

const showMenu = () => {
  setPhase('menu');
  ui.menu(state);
};
const showLoadout = () => {
  setPhase('loadout');
  ui.loadout(state);
};
const showSkillPicker = () => {
  setPhase('choose-skill');
  ui.pickSkill(state, slot);
};
const showDebug = () => {
  setPhase('debug');
  ui.debugMenu();
};
// §136 amend (user order): debug — clear the boss-defeated record
// so the magnet boss respawns at the tape and travel locks again.
const resetBossRecord = () => {
  for (const foe of foes) {
    if (!foe.boss) continue;
    delete state.defeated[foe.id];
    foe.hidden = false;
    foe.s = foe.homeS;
  }
  persist();
};
const showDebugResetConfirm = () => {
  setPhase('debug-reset');
  ui.debugResetConfirm();
};
// §81 (user order): キャラクター初期化 — everything goes back to a
// fresh save (level/EXP/HP, skills+loadout, owned+equipped gear,
// notes/chests/defeated/housing/defense, steps). §156 (user order,
// supersedes §81's gold-KEPT): gold also resets to the starting
// amount (freshSave gold = 0). Appearance, starter subject, name
// and the current position/planet stay, so the hero resets in place.
function resetCharacter() {
  const keep = {
    appearance: state.appearance, name: state.name,
    starterSubject: state.starterSubject, map: state.map, x: state.x, y: state.y,
    facing: state.facing, planet: state.planet, s: state.s, roomS: state.roomS,
    muted: state.muted,
  };
  Object.assign(state, freshSave(state.starterSubject, { appearance: state.appearance }), keep);
  state.hp = playerMaxHp(state);
  page = 0; slot = 0; selectedDecor = null;
  bridge.world.updateEquipment();
  bridge.world.refreshHousing();
  bridge.world.refreshStickers();
  persist();
  showDebug();
}
const showReview = () => {
  setPhase('review');
  ui.review(state.notes, page);
};
// AMEND (2026-12-10, user correction): the toolbar ✕ in the menu
// stack is BACK ONE LEVEL — pop the navigation stack and render
// the new top screen; at the root (menu top, or a parentless
// detour entry) it closes out to the world.
const menuBack = () => {
  if (menuStack.length <= 1) { enterWorld(); return; }
  menuStack.pop();
  const top = menuStack[menuStack.length - 1];
  if (top === 'menu') showMenu();
  else if (top === 'loadout') showLoadout();
  else if (top === 'equipment') showEquipment();
  else if (top === 'review') showReview();
  else if (top === 'debug') showDebug();
};

function setSkill(id) {
  if (!equipSkill(state, slot, id)) return;
  persist();
  // §59: slotting from the post-purchase detour returns to the
  // shop list. §86: the menu flow shows the equip-result beat,
  // then returns to the loadout.
  if (shopDetour) {
    bridge.sound('equip'); // §186 detour path has no equip beat
    shopDetour = false;
    backToShopList();
    return;
  }
  showMenuEquipResult(`${SKILL_BY_ID[id].name}を わざ${slot + 1}に そうびしたよ！`, showLoadout);
}

// §108 (user order): vending gacha. Pull deducts + awards at pull
// start (closing mid-beat via ✕/Escape still keeps the sticker),
// then the capsule beat plays before the result view.
function openVending() {
  cancelGachaBeat();
  setPhase('vending');
  ui.vending(state);
}
function pullGacha() {
  if (phase !== 'vending' || gachaTimer !== null || state.gold < GACHA_PRICE) return;
  state.gold -= GACHA_PRICE;
  const item = rollGacha();
  state.housing.items[item.id] = (state.housing.items[item.id] ?? 0) + 1;
  if (!state.housing.found.includes(item.rarity)) state.housing.found.push(item.rarity);
  bridge.sound('gacha'); // §175 capsule rattle (coin replaced)
  persist();
  ui.vending(state, 'pull', item);
  gachaTimer = setTimeout(() => {
    gachaTimer = null;
    if (phase === 'vending') { bridge.sound('gacha-' + (item.rolledRarity ?? item.rarity)); ui.vending(state, 'result', item); } // §176 rarity result
  }, 1100);
}

function openShop(role) {
  bridge.sound('page'); // §175
  // 'sticker' (§101): housing/decor shop, duplicates allowed.
  if (role === 'sticker') {
    shopRole = role;
    setPhase('decor-shop');
    ui.decorShop(state);
    return;
  }
  // 'armor' (§47): the field armour shop — not an interior SHOP_ROLES
  // merchant, it reuses the gear-shop panel over the head slot (§54).
  if (role === 'armor') {
    shopRole = role;
    setPhase('gear-shop');
    ui.gearShop(state, role);
    return;
  }
  if (!Object.hasOwn(SHOP_ROLES, role)) return;
  shopRole = role;
  if (SHOP_ROLES[role].type === 'skill') {
    setPhase('skill-shop');
    ui.skillShop(state, role);
  } else {
    setPhase('gear-shop');
    ui.gearShop(state, role);
  }
}

// §59 (user order): the shop purchase flow — list rows open the
// DETAIL view first (viewShopItem); かう there performs the actual
// purchase (detailBuy, the old instant-buy guards unchanged) and
// lands on the equip prompt; そうびする equips gear immediately
// (confirmEquip) or, for a skill, opens the loadout detour.
const shopKind = () => shopRole === 'sticker' ? 'decor' : shopRole === 'armor' ? 'gear' : SHOP_ROLES[shopRole]?.type;

function viewShopItem(id) {
  if (shopKind() === 'decor') {
    if (!knownDecor(id)) return;
  } else if (shopKind() === 'skill') {
    if (SKILL_BY_ID[id]?.subject !== shopRole) return;
  } else {
    const itemSlot = GEAR_BY_ID[id]?.slot;
    const inShop = shopRole === 'armor' ? itemSlot === 'head' : itemSlot === shopRole;
    if (!inShop) return;
  }
  shopItem = id;
  setPhase('shop-detail');
  ui.shopDetail(state, shopKind(), id);
}

function backToShopList() {
  cancelEquipBeat();
  shopItem = null;
  if (shopKind() === 'decor') {
    setPhase('decor-shop');
    ui.decorShop(state);
  } else if (shopKind() === 'skill') {
    setPhase('skill-shop');
    ui.skillShop(state, shopRole);
  } else {
    setPhase('gear-shop');
    ui.gearShop(state, shopRole);
  }
}

function detailBuy() {
  const id = shopItem;
  if (!id) return;
  if (shopKind() === 'decor') {
    // §101: duplicates allowed; no equip prompt — straight back to
    // the list. Owned count lives in housing.items (same pool the
    // battle awardDecor drops feed).
    const item = DECOR_BY_ID[id];
    if (!item || state.gold < item.price) return;
    state.gold -= item.price;
    state.housing.items[id] = (state.housing.items[id] ?? 0) + 1;
    if (!state.housing.found.includes(item.rarity)) state.housing.found.push(item.rarity);
    bridge.sound('coin');
    persist();
    backToShopList();
    return;
  }
  if (shopKind() === 'skill') {
    if (SKILL_BY_ID[id]?.subject !== shopRole || !purchaseSkill(state, id)) return;
  } else {
    const itemSlot = GEAR_BY_ID[id]?.slot;
    const inShop = shopRole === 'armor' ? itemSlot === 'head' : itemSlot === shopRole;
    if (!inShop || !purchaseGear(state, id)) return;
  }
  bridge.sound('coin');
  persist();
  setPhase('shop-confirm');
  ui.shopConfirm(state, shopKind(), id);
}

// §76 (user order): a bought skill's そうびする opens the SLOT
// SELECT directly (skill pre-selected) — not the general loadout /
// skill-change flow. Tapping a slot equips immediately (equipSkill
// = nextLoadout swap semantics) and returns to the shop list; the
// ✕ (close-shop) also returns to the shop list. The menu's normal
// わざの入れかえ flow (loadout -> choose-skill -> setSkill) is
// unchanged, and its shopDetour return path stays as it was.
const showShopSlotSelect = () => {
  bridge.sound('panel-open'); // §186 equip-skill opens slot select
  setPhase('shop-slot');
  ui.shopSlotSelect(state, shopItem);
};
// §82 (user decision): equipping from the shop shows a brief
// result message in the panel, then auto-returns to the shop list
// after ~900ms. A tap during the beat skips straight to the list
// (click handler); the toolbar ✕ closes the shop as usual. The
// あとで path never comes here (straight back to the list).
// §86 (user order): equipping via the MENU （そうび equipment menu,
// わざの入れかえ loadout) shows the same beat, then returns to the
// menu screen it came from (equipment / loadout). A tap (or ✕ /
// Escape) during the menu beat skips straight back there.
// §88 (user order): gear unequip （はずす) shows the same beat with
// 「○○を はずしたよ！」. The skill loadout has no slot-clear
// action (pickSkill only swaps owned skills), so skills are equip-only.
function showEquipBeat(beatPhase, message, returnTo) {
  bridge.sound('equip'); // §176 every equip/unequip path lands here
  cancelEquipBeat();
  equipBeatReturn = returnTo;
  setPhase(beatPhase);
  ui.equipResult(message);
  equipBeatTimer = setTimeout(() => {
    equipBeatTimer = null;
    if (phase === beatPhase) finishEquipBeat();
  }, 900);
}
function finishEquipBeat() {
  const returnTo = equipBeatReturn;
  cancelEquipBeat();
  returnTo?.();
}
function showShopEquipped(message) {
  showEquipBeat('shop-equipped', message, backToShopList);
}
function showMenuEquipResult(message, returnTo) {
  showEquipBeat('menu-equipped', message, returnTo);
}

function shopSlotPick(arg) {
  const idx = Number(arg);
  const name = SKILL_BY_ID[shopItem]?.name;
  if (!equipSkill(state, idx, shopItem)) return;
  persist();
  showShopEquipped(`${name}を わざ${idx + 1}に そうびしたよ！`);
}

// §84 (user order): そうびする on an already-owned item's detail
// view takes the exact post-purchase equip path (confirmEquip) —
// skill → §76 slot-select → §82 result beat → shop list; gear →
// equip immediately → §82 beat → shop list. Ownership is checked
// here since this entry point is not preceded by a purchase.
function detailEquip() {
  const id = shopItem;
  if (!id) return;
  const owned = shopKind() === 'skill' ? hasSkill(state, id) : hasGear(state, id);
  if (!owned) return;
  confirmEquip();
}

function confirmEquip() {
  const id = shopItem;
  if (!id) return;
  if (shopKind() === 'skill') {
    showShopSlotSelect();
    return;
  }
  if (!setGear(state, GEAR_BY_ID[id]?.slot, id)) return;
  state.hp = Math.min(state.hp, playerMaxHp(state));
  bridge.world.updateEquipment();
  persist();
  showShopEquipped(`${GEAR_BY_ID[id].name}を そうびしたよ！`);
}

function showEquipment() {
  setPhase('equipment');
  ui.equipment(state);
}

function pickEquipment(nextSlot) {
  if (!Object.hasOwn(GEAR_SLOTS, nextSlot) || nextSlot === 'body') return;
  setPhase('pick-equipment');
  gearSlot = nextSlot;
  ui.pickEquipment(state, gearSlot);
}

function equipGear(id) {
  const previousId = state.equipped[gearSlot];
  if (!setGear(state, gearSlot, id || null)) return;
  state.hp = Math.min(state.hp, playerMaxHp(state));
  bridge.world.updateEquipment();
  persist();
  // §86/§88: equipping or unequipping via the menu shows the
  // result beat, then returns to the equipment menu. Tapping
  // はずす while the slot is already empty removes nothing, so
  // it returns directly without a false result message.
  if (!id) {
    if (!previousId) { bridge.sound('click'); showEquipment(); return; } // §186
    showMenuEquipResult(`${GEAR_BY_ID[previousId].name}を はずしたよ！`, showEquipment);
    return;
  }
  showMenuEquipResult(`${GEAR_BY_ID[id].name}を そうびしたよ！`, showEquipment);
}

function openDecoration() {
  const { house } = roomFor(state.map) ?? {};
  if (!house?.placement || !state.housing.homes.includes(house.id)) return;
  selectedDecor = null;
  setPhase('decorate-home');
  bridge.world.showDecoration(house.placement);
  ui.decoration(state.housing, selectedDecor);
}

function selectDecoration(id) {
  if (id !== 'store' && (!Object.hasOwn(DECOR_BY_ID, id) || !state.housing.items[id])) return;
  selectedDecor = id;
  ui.decoration(state.housing, selectedDecor);
}

function editDecoration(point) {
  const { house } = roomFor(state.map);
  if (!selectedDecor || !point) return;
  const { x, y } = point;
  const item = DECOR_BY_ID[selectedDecor];
  const onPlayer = item && inPlacement({ x, y, width: item.width, height: item.height }, state.x, state.y);
  const stored = selectedDecor === 'store';
  const changed = stored
    ? storeFurniture(state.housing, house.id, x, y)
    : !onPlayer && placeFurniture(state.housing, house.id, house.placement, selectedDecor, x, y);
  bridge.sound(changed ? 'sticker' : 'click'); // §186
  if (changed) {
    bridge.world.refreshHousing();
    bridge.world.showDecoration(house.placement);
    persist();
  }
  if (!stored && !state.housing.items[selectedDecor]) selectedDecor = null;
  ui.decoration(state.housing, selectedDecor, changed ? (stored ? 'しまったよ！' : 'かざったよ！') :
    (stored ? 'そこに かぐは ないよ。' : 'そこには おけないよ。'));
}

function closeDecoration() {
  bridge.world.showDecoration(null);
  enterWorld();
}

// §102 (user order): decorate mode — the housing sticker inventory.
// Movement is LOCKED while it is open (the phase leaves 'world', so
// the world loop halts and the pad is replaced by the inventory);
// that also keeps the planet still while dragging. Closing ends
// drag mode; placed stickers stay.
function openDecorate() {
  if (state.map !== 'street') return;
  setPhase('decorate');
  bridge.world.setDecorateMode(true);
  ui.stickerInventory(state);
}
function closeDecorate() {
  bridge.world.setDecorateMode(false);
  enterWorld();
}
function placeSticker(id) {
  if ((!knownDecor(id) && !knownPlanetDecor(id)) || !stickerAvailable(state.housing, id)) return;
  const angleDeg = (((state.s / ACTIVE_R) * 180 / Math.PI) % 360 + 360) % 360;
  if (knownPlanetDecor(id)) {
    // §119: planet decor attaches on the GROUND at the player's
    // angle, base buried by its sink, back layer (tap toggles).
    state.housing.stickers.push({
      itemId: id, planet: state.planet, kind: 'planet', layer: 'back',
      angleDeg, heightAboveSurface: -PLANET_DECOR_BY_ID[id].sink,
    });
  } else {
    // Attaches immediately to the sky at the CURRENT position: the
    // player's own angle, centre 340 world units above the surface
    // (clear above the hero's head, inside the portrait sky).
    state.housing.stickers.push({
      itemId: id, planet: state.planet, kind: 'sky', layer: 'back',
      angleDeg, heightAboveSurface: 340,
    });
  }
  persist();
  bridge.sound('sticker'); // §176
  bridge.world.refreshStickers();
  ui.stickerInventory(state);
}
// §118 (user order): unplace — circle-X at the sticker's top-right
// in edit mode. Placement removed; available count returns +1
// (owned pool untouched, available = owned - placed).
function unplaceSticker(index) {
  if (!state.housing.stickers[index]) return;
  bridge.sound('sticker'); // §186 remove
  state.housing.stickers.splice(index, 1);
  persist();
  bridge.world.refreshStickers();
  ui.stickerInventory(state);
}
// §119 (user order): tap (not drag) on placed planet decor toggles
// front/back layer; saved per item, brief flash/pop feedback.
function toggleStickerLayer(index) {
  const p = state.housing.stickers[index];
  if (!p || p.kind !== 'planet') return;
  bridge.sound('click'); // §186 layer toggle
  p.layer = p.layer === 'front' ? 'back' : 'front';
  persist();
  bridge.world.refreshStickers();
  bridge.world.stickerLayerFeedback(index);
}

const commands = {
  title: { 'new-character': openCharacterCreator, 'start-adventure': startAdventure },
  'character-create': { 'title-back': showTitle },
  world: { move: tapMove, interact: useAction, 'open-menu': showMenu, 'open-decorate': openDecorate },
  decorate: { 'place-sticker': placeSticker, 'close-decorate': closeDecorate },
  talk: { 'talk-next': nextTalk },
  'skill-shop': { 'view-skill': viewShopItem, 'close-shop': () => enterWorld() },
  'gear-shop': { 'view-gear': viewShopItem, 'close-shop': () => enterWorld() },
  'decor-shop': { 'view-decor': viewShopItem, 'close-shop': () => enterWorld() },
  // §108: vending gacha — pull (idle + result-again), ✕/やめる exits.
  vending: { 'gacha-pull': pullGacha, 'close-shop': () => enterWorld() },
  // §59: mid-flow phases — ✕ (close-shop) exits the shop cleanly
  // from every step; the loadout detour keeps its menu ✕ (below).
  'shop-detail': { 'detail-buy': detailBuy, 'detail-equip': detailEquip, 'detail-back': backToShopList, 'close-shop': () => enterWorld() },
  'shop-confirm': { 'confirm-equip': confirmEquip, 'confirm-later': backToShopList, 'close-shop': () => enterWorld() },
  // §76: slot-select — a slot tap equips + returns to the shop list;
  // ✕ (close-shop) returns to the shop list too (detour semantics).
  'shop-slot': { 'shop-slot': shopSlotPick, 'close-shop': backToShopList },
  // §82: equip-result beat — ✕ closes the shop as usual; any other
  // tap skips to the list (handled in the click listener below).
  'shop-equipped': { 'close-shop': () => enterWorld() },
  // AMEND (2026-12-10): 'close-menu' (the morphed toolbar ✕) is
  // menuBack in every menu-stack phase — one step back inside the
  // stack; only the menu top (stack root) closes to the world.
  // (The もどる buttons stay deleted.)
  menu: {
    'close-menu': menuBack,
    sound: () => { const turningOff = !state.muted; if (turningOff) bridge.sound('click'); bridge.muted = state.muted = !state.muted; Audio175.setMuted(bridge.muted); if (!turningOff) bridge.sound('click'); persist(); showMenu(); }, // §175/§186 toggle feedback
    loadout: showLoadout,
    equipment: showEquipment,
    review: () => { page = 0; showReview(); },
    debug: showDebug,
  },
  // §79 (user order): debug submenu — おかね +1000 adds the gold,
  // persists (persist() re-runs ui.status, so the toolbar gold
  // updates immediately), and stays in the submenu for repeats.
  // §81: キャラクター初期化 opens its in-panel confirm phase.
  debug: {
    'debug-gold': () => { state.gold += 1000; persist(); },
    'debug-boss-reset': resetBossRecord,
    'debug-reset': showDebugResetConfirm,
    'close-menu': menuBack,
  },
  'debug-reset': {
    'debug-reset-yes': resetCharacter,
    'debug-reset-no': showDebug,
    'close-menu': menuBack,
  },
  loadout: { slot: arg => { slot = Number(arg); showSkillPicker(); }, 'close-menu': menuBack },
  equipment: { 'pick-equipment': pickEquipment, 'close-menu': menuBack },
  'pick-equipment': { 'equip-gear': equipGear, 'close-menu': menuBack },
  'decorate-home': { 'select-decor': selectDecoration, 'close-decoration': closeDecoration },
  'choose-skill': { equip: setSkill, 'close-menu': menuBack },
  // §86: menu equip-result beat — ✕ skips back to the menu screen
  // it came from (any other tap likewise, click listener below).
  'menu-equipped': { 'close-menu': finishEquipBeat },
  review: { 'note-page': arg => { page = Number(arg); showReview(); }, 'close-menu': menuBack },
  battle: { skill: chooseSkill },
  'attack-quiz': { answer: arg => submitAttack(Number(arg)), 'cancel-quiz': cancelAttackQuiz, 'quiz-quit': cancelAttackQuiz },
  defense: { 'guard-answer': arg => submitGuard(Number(arg)), 'quiz-quit': cancelDefenseQuiz },
  'battle-note': { 'after-note': continueBattle },
  // §91/§92: no result command — the game-view beats play, then
  // the final state holds until one tap (click listener below).
};

ui.game.addEventListener('change', event => { // §186 creation option select
  if (event.target.matches?.('#character-form input[type="radio"]')) bridge.sound('click');
});
ui.game.addEventListener('submit', event => {
  if (event.target.id !== 'character-form') return;
  event.preventDefault();
  if (phase === 'character-create') createCharacter(event.target);
});

ui.game.addEventListener('click', event => {
  // §82: tapping during the equip-result beat skips straight to
  // the shop list — except the toolbar ✕, which closes the shop.
  // §86: the menu beat likewise skips back to its menu screen.
  if (phase === 'shop-equipped') {
    bridge.sound(event.target.closest('button[data-cmd="close-shop"]') ? 'panel-close' : 'click'); // §186
    if (event.target.closest('button[data-cmd="close-shop"]')) enterWorld();
    else backToShopList();
    return;
  }
  if (phase === 'menu-equipped') {
    bridge.sound('click'); // §186
    finishEquipBeat();
    return;
  }
  // §94: tap during the panel line reveal fast-forwards to all
  // lines + next arrow; tap after the arrow ends the result.
  if (phase === 'result') {
    bridge.sound('click'); // §186 result tap
    if (resultFlow && !resultFlow.ready) finishResultReveal();
    else resultFlow?.exitResolve();
    return;
  }
  if (phase === 'decorate-home' && event.target.closest('#canvas-frame')) {
    editDecoration(bridge.world.tileAtClient(event.clientX, event.clientY));
    return;
  }
  const button = event.target.closest('button[data-cmd]');
  if (button?.disabled || !button) return;
  if (button.dataset.cmd === 'move' && event.detail > 0) return;
  // §176 button click / panel open-close SFX. Commands with their
  // own dedicated sound (start/skill/equip/gacha/sticker/answers/
  // purchase/move/interact/sound-toggle) are excluded to avoid
  // doubling.
  const cmd = button.dataset.cmd;
  if (cmd === 'open-menu' || cmd === 'open-decorate') bridge.sound('panel-open');
  else if (cmd.startsWith('close-')) bridge.sound('panel-close');
  else if (!['move', 'interact', 'start-adventure', 'skill', 'place-sticker',
    'equip', 'detail-equip', 'confirm-equip', 'equip-gear', 'shop-slot',
    'gacha-pull', 'answer', 'guard-answer', 'detail-buy', 'sound'].includes(cmd))
    bridge.sound('click');
  commands[phase]?.[button.dataset.cmd]?.(button.dataset.arg);
});

const pointerSource = id => 'pointer:' + id;
ui.game.addEventListener('pointerdown', event => {
  // §102: sticker drag — ONLY while the housing inventory is open
  // (phase 'decorate'); pointer capture on the canvas frame keeps
  // the drag alive outside the sticker. Position persists on drop.
  if (phase === 'decorate' && event.button === 0 && event.isPrimary &&
      event.target.closest('#canvas-frame')) {
    // §118: circle-X unplace wins over drag — tapping it removes
    // the sticker and never starts a drag.
    const removeIndex = bridge.world.stickerRemoveAt(event.clientX, event.clientY);
    if (removeIndex >= 0) {
      unplaceSticker(removeIndex);
      event.preventDefault();
      return;
    }
    if (bridge.world.stickerDragStart(event.clientX, event.clientY)) {
      event.target.closest('#canvas-frame').setPointerCapture?.(event.pointerId);
      event.preventDefault();
    }
    return;
  }
  if (phase !== 'world' || event.button !== 0 || !event.isPrimary) return;
  const button = event.target.closest('button[data-cmd="move"]');
  if (!button) return;
  button.setPointerCapture(event.pointerId);
  startHold(button.dataset.arg, pointerSource(event.pointerId));
});
window.addEventListener('pointermove', event => {
  if (phase === 'decorate' && event.isPrimary) {
    bridge.world.stickerDragMove(event.clientX, event.clientY);
  }
});
for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, event => {
    if (phase === 'decorate' && event.isPrimary) {
      const ended = bridge.world.stickerDragEnd();
      if (ended?.tapped != null) toggleStickerLayer(ended.tapped);
      else if (ended) { bridge.sound('sticker'); persist(); } // §186 drag drop
    }
  });
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  window.addEventListener(type, event => stopHold(pointerSource(event.pointerId)));
}
ui.game.addEventListener('contextmenu', event => {
  if (event.target.closest('button[data-cmd="move"]')) event.preventDefault();
});
window.addEventListener('blur', () => stopHold());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopHold();
  if (phase === 'world') ensureWorldLoop();
});

const keys = {
  ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right',
};
const keyName = key => key.length === 1 ? key.toLowerCase() : key;
window.addEventListener('keydown', event => {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  const key = keyName(event.key);
  if (event.target.closest?.('.advance-hit') && event.repeat && (key === 'Enter' || key === ' ')) {
    event.preventDefault();
    return;
  }
  if (phase === 'world' && keys[key]) {
    event.preventDefault();
    if (!event.repeat) startHold(keys[key], 'key:' + key);
  } else if (phase === 'world' && (key === 'Enter' || key === ' ') && !event.target.closest?.('button')) {
    event.preventDefault();
    if (!event.repeat) useAction();
  } else if (/^[1-4]$/.test(key) && !event.repeat) {
    const index = Number(key) - 1;
    if (phase === 'battle' && state.loadout[index]) chooseSkill(state.loadout[index]);
    else if (phase === 'attack-quiz') submitAttack(index);
    else if (phase === 'defense') submitGuard(index);
  } else if (key === 'Escape' && !event.repeat) {
    bridge.sound(phase === 'world' ? 'panel-open' : phase === 'attack-quiz' || phase === 'defense' || phase === 'shop-slot' || phase === 'menu-equipped' ? 'click' : 'panel-close'); // §186
    if (phase === 'character-create') showTitle();
    else if (phase === 'attack-quiz') commands[phase]['cancel-quiz']();
    else if (phase === 'defense') cancelDefenseQuiz();
    // Escape mirrors the toolbar ✕: talk/shop phases exit to the
    // world; the menu stack pops one level (root closes).
    else if (phase === 'talk' || phase === 'skill-shop' || phase === 'gear-shop' || phase === 'decor-shop' || phase === 'vending' || phase === 'shop-detail' || phase === 'shop-confirm' || phase === 'shop-equipped') enterWorld();
    else if (phase === 'shop-slot') backToShopList();
    // §86: Escape during the menu equip beat skips back to its
    // menu screen (not a menuBack pop — the beat is transient).
    else if (phase === 'menu-equipped') finishEquipBeat();
    else if (MENU_STACK.includes(phase)) menuBack();
    else if (phase === 'decorate-home') closeDecoration();
    else if (phase === 'decorate') closeDecorate();
    else if (phase === 'world') showMenu();
  }
});
window.addEventListener('keyup', event => {
  const key = keyName(event.key);
  if (keys[key]) stopHold('key:' + key);
});

// =====================================================================
// Phaser scene — planet view + room view + battle mode.
// REFERENCE RESOLUTION (binding): the game view is authored in a fixed
// 1280x720 space. Manual COVER (fitCamera/scale.resize) is the ONLY
// output transform (user order: the view fills its area — zero letterbox,
// zero distortion); the camera never zooms, and fitCamera() recenters
// the world when the visible area grows past 1280x720. Every image is authored at its
// intended display size in this space and rendered at scale 1 (no
// setDisplaySize, no non-uniform scaling anywhere). Movement feel: NO
// acceleration ramp — velocity is a pure step function (§24): instant
// top speed on press, instant stop on release. The camera has NO ease
// either: hard deadzone buffer, then exact 1:1 rotation.
// =====================================================================
const VIEW_W = 1280, VIEW_H = 720;
const AX = VIEW_W / 2;                 // hero anchor x
const AY = VIEW_H - 64;                // hero anchor y (feet line)
// Grounding (§34): the visible ground line is the ring mesh's OUTER
// edge — radius ACTIVE_R exactly, a geometric edge rather than a
// texture calibration (the §25 pixel calibration belonged to the old
// disc image). Bases plant 2 units inside it (the "planted" overlap).
const surfR = () => ACTIVE_R - 2;
// World centre (§25, user order): raised 72 world units (10% of 720)
// so the rim/feet line sits ~586 in reference space and the visible
// land band roughly doubles. Derived from ACTIVE_R so the rim lands on
// the same screen line at any planet radius. For a given planet the
// centre is a CONSTANT — the planet still only rotates in place
// (§23 law holds at any radius).
const worldCY = () => AY + 2 + ACTIVE_R - 72;
// Band texture (§39, user decision 2026-12-10): the §36 spiral is
// replaced by a SINGLE ring whose texture IS the full visible
// cross-section — surface line at the picture's top edge, strata
// running to its bottom edge. §117 (user choice 2026-12-11): the
// drawer cross-section tile (§116 variant 1) replaces the §40 tile —
// drawer-bottom board top, buried stationery middle, dark under-
// drawer shadow bottom; BAND.fill is sampled from the bottom tone.
// The method
// is settled: the 1280x128
// spec texture displayed at depth 132 (vertical stretch +3.125%,
// measured in §38 at ≈1.07 sy/sx). At exactly depth 128 a ~6-unit
// sliver of background could show under the land; depth 132 closes
// it, and the fill circle (the texture's own bottom tone) covers any
// remainder so the land reads continuous to the stage bottom.
// The texture is a spec-drawn original (image model, installed
// byte-for-byte; the generator emits its 10:1 output at 4960x496, so
// it is sampled WHOLE per segment and the engine works in the spec's
// logical units). segPx = logical texture width = world length of
// one repeat segment.
const BAND = { tex: 'band-variant1-drawer', segPx: 1280, depth: 132, fill: 0x6e5036 };
// BASE_R / CIRC / wrap helpers are defined with the world model above
// (they must exist before bootResidents() runs during script evaluation).
const SKY_PA = 2.2;                    // cloud angular period (rad) between replica sets
const SKY_FAR_F = 0.2;                 // far-cloud angular speed: fraction of world rotation
const SKY_NEAR_F = 0.5;                // near-cloud angular speed: fraction of world rotation
const PARTS = {
  body:  { key: 'pbody',  x: 0.0, y: -16.6,  ox: 0.5, oy: 1.0 },
  handL: { key: 'phandL', x: -50.8, y: -84.2, ox: 0.5, oy: 0.5 },
  handR: { key: 'phandR', x: 50.2, y: -84.2, ox: 0.5, oy: 0.5 },
  // Feet re-anchored (§25): bottom edge of the foot sprite (measured
  // opaque bounds) sits at +2 relative to the char origin = planted.
  // §75B ㄴ feet ROLLED BACK (§77, user 2026-12-10): the pencil's
  // pointed tip means ㄴ legs can't attach — original plain oval
  // feet restored (27x23 / 28x22 from work/feet-backup/*-pre75,
  // §75A white fill included) with their original anchors.
  footL: { key: 'pfootL', x: -20.2, y: -8.5, ox: 0.5, oy: 0.5 },
  footR: { key: 'pfootR', x: 27.5, y: -9.0, ox: 0.5, oy: 0.5 },
};
const EPARTS = {
  // Body lowered (§74, user ruling): the drawn foot stems stopped
  // ~9 units short of the body, so the legs read as detached. The
  // FEET stay exactly grounded (§25 anchors untouched); the body
  // drops 11 units (-28.8 -> -17.8) so both stem tops tuck 2-3
  // units BEHIND the body's bottom edge (body renders on top) —
  // placement only: no drawn lines, no sprite redraws.
  body:  { key: 'ebody',  x: 0.0, y: -17.8, ox: 0.5, oy: 1.0 },
  handL: { key: 'ehandL', x: -56.5, y: -70.1, ox: 0.5, oy: 0.5 },
  handR: { key: 'ehandR', x: 55.6, y: -70.1, ox: 0.5, oy: 0.5 },
  // Feet re-anchored (§25): the eraser feet floated 4-5px above the
  // char origin (sprite bottoms at -4.0/-4.8); now at +2 = planted.
  footL: { key: 'efootL', x: -18.3, y: -9.5,  ox: 0.5, oy: 0.5 },
  footR: { key: 'efootR', x: 18.9, y: -10.8,  ox: 0.5, oy: 0.5 },
};
// §71 arm lines REMOVED (§73, user ruling 2026-12-10): code-drawn
// lines are NOT allowed, full stop. The rig is back to detached
// hands exactly as pre-§71 — no Graphics line pass, no ARM_LINE,
// no SHOULDER. (§72 feet-direction stays: it only flips sprites.)
const CK = 0.21; // character scale at Z = 1 (crop units -> screen px)
// Equip visuals (§54, user order): family-level art (grades share the
// family look), generated via the icon pipeline and normalized to
// native display size (work/normalize_equip.py). §57 (user order):
// the weapons are redrawn UPRIGHT — tip up, grip at the bottom end
// (work/normalize_equip2.py) — and EQUIP_ORIGIN is re-measured
// bottom-centre: the grip band's centre, x taken from the bottom-most
// rows so side ornaments (the lucky charm) can't pull it off-axis.
// The sprite's origin sits in the front hand and the hand draws OVER
// it at the grip (settled rule). HAT_ORIGIN is each hat's seat point; HAT_ANCHOR is
// the distance from the body origin to that seat point along the body
// axis, per hero (head top: pencil 151 / eraser 124 above the origin).
// §137: stationery weapon art (work/normalize_itemdata137.py) — grip
// centre re-measured from the bottom rows of the new sprites.
const EQUIP_ORIGIN = {
  'wood-sword': [0.469, 0.88], 'magic-rod': [0.475, 0.88], 'iron-sword': [0.488, 0.88],
  'flame-sword': [0.550, 0.88], 'ice-sword': [0.499, 0.88], 'wind-sword': [0.636, 0.88],
  'lucky-sword': [0.486, 0.88], 'thunder-spear': [0.537, 0.88], 'star-wand': [0.476, 0.88],
  'dragon-sword': [0.531, 0.88],
};
// CAP ROUND 2 (parent verdict): the cap art is redrawn with a tall
// PLUMP dome and its canvas is padded so the dome's seat point sits at
// the frame's horizontal centre (work/normalize_hat_cap_round2.py) —
// origin x = 0.500 by construction, so flipX mirrors exactly and the
// seat can never shift toward the back of the head.
// §137: paper hat seat = base line; band/ruler arcs seat inside the
// arc (origin y 0.60-0.62) so the ends drop over the head sides;
// star clip seats near its teeth. All canvases are seat-centred
// (x=0.5 by construction) so flipX mirrors exactly.
// §141 UNIFORM HAT SPEC: every hat image is 128x110 with the seat
// point at (64,96) (work/normalize_hats141.py; §145 art shifted down
// 6px in-image so hats sit lower — 눌러쓰기, user 2026-12-11); seat
// depth is encoded in the image, so ONE origin + ONE anchor per hero
// fits all hats. Future hats conform to the image spec — no per-hat
// code tuning.
const HAT_ORIGIN = [0.5, 96 / 110];
const HAT_ANCHOR = { pencil: 124, eraser: 108 };

// TERRAIN BOB REMOVED (§23, user law 2026-12-09 23:07): "The planet, in
// every situation, only rotates in place — the Earth doesn't wobble
// because I walk on it." The world transform is PURE ROTATION about a
// FIXED centre: no bob, no vertical shift, no sinking, no slope lift,
// ever. (terrainH/terrainSlope used to bob the whole world by the
// terrain height at the player — while walking, the planet visibly sank
// into the floor. Both functions are deleted; nothing may reintroduce
// a position term into the world transform.)
// No field residents remain (§26 content sweep): the guide/sign actors
// were old-game content. Future stationery NPCs register textures here.
const ACTOR_TEX = Object.freeze({});
const ACTOR_TINT = Object.freeze({});

class Game extends Phaser.Scene {
  constructor() { super('game'); }

  preload() {
    // Surface asset failures in the loading label instead of spinning forever.
    this.load.on('loaderror', file => {
      const label = document.getElementById('loading-label');
      if (label) label.textContent = `よみこみ しっぱい: ${file.src || file.key || 'unknown'}`;
    });
    const A = 'assets/';
    ['disc-drawer', 'disc-mint', 'disc-earth', 'cloud', 'cloud-far',
     'weapon-a', 'weapon-b', 'skill-fire', 'skill-water', 'skill-grass', 'sticker-shop', 'clinic', 'signpost', 'piggy-bank', 'npc-eraser', 'npc-eraserL', 'chest', 'chest-open',
     // §112: twisted drawer decor (memo tree) — replaces §110
     // plain decor. §113 small decor loads explicitly below.
     'memo-tree',
     'foe-stapler-base', 'foe-stapler-arm',
     'foe-magnet-base', 'foe-magnet-arm',
     'door'].forEach(k => this.load.image(k, A + k + '.png'));
    // §136 amend: triangle/scotch re-keyed (enclosed magenta holes);
    // renamed files for cache busting, texture keys unchanged.
    ['foe-triangle-base', 'foe-triangle-arm', 'foe-scotch-base', 'foe-scotch-arm']
      .forEach(k => this.load.image(k, A + k + '-2.png'));
    // §112: pencil streetlamp, tip buried/not drawn, body cut at
    // ground line, glowing eraser top; renamed for cache busting.
    this.load.image('pencil-lamp', A + 'pencil-lamp3.png');
    // §113: small decor (<=70 tall, below hero lower body) +
    // barnacle button-rock side view; renamed for cache busting.
    // §114: pot redrawn as sprouting pencils, rock buttons enlarged.
    this.load.image('pencil-pot', A + 'pencil-pot3.png');
    this.load.image('pin-mushroom', A + 'pin-mushroom2.png');
    this.load.image('button-rock', A + 'button-rock3.png');
    // §114: flat-base vending redraw (old capsule protruded below base).
    this.load.image('vending-machine', A + 'vending-machine2.png');
    // §115: piggy-bank colour variants (pink is 'piggy-bank' above).
    ['blue', 'yellow', 'ribbon'].forEach(v =>
      this.load.image('piggy-bank-' + v, A + 'piggy-bank-' + v + '.png'));
    // §117: drawer cross-section band (user chose §116 variant 1).
    this.load.image('band-variant1-drawer', A + 'band-variant1-drawer.webp');
    // §190 world2 school band + enemy parts (cut from approved art).
    this.load.image('band-school', A + 'band-school.webp');
    ['drawing-base','drawing-armL','drawing-armR','drawing-legL','drawing-legR',
     'textbook-base','textbook-armL','textbook-armR','textbook-legL','textbook-legR',
     'eraser-base','eraser-earL','eraser-earR','eraser-strap','eraser-footL','eraser-footR',
     'teacher-base','teacher-armL','teacher-armR','teacher-legL','teacher-legR']
      .forEach(k => this.load.image('foe-' + k, A + 'foe-' + k + '.png'));
    // §80: backdrop is the user's own supplied photo of slightly crumpled
    // white graph paper (faint pale-blue grid), toned down 18% toward white
    // so it sits behind the foreground — the §78 drawn grid read too sharp.
    // Cropped to 66x51 whole cells, edges on cell boundaries; displayed at
    // uniform scale so cells are ~32 world px.
    this.load.image('paper-bg', A + 'paper-bg-crumpled.webp');
    Object.values(PARTS).forEach(p => this.load.image(p.key, A + 'part-pencil-' + p.key.slice(1) + '.png'));
    Object.values(EPARTS).forEach(p => this.load.image(p.key, A + 'part-eraser-' + p.key.slice(1) + '.png'));
    // Left-facing eraser body (§24): pre-rendered variant whose MONO
    // sleeve print reads correctly — the body is texture-swapped, never
    // flipX'd (flipX mirrors the lettering).
    this.load.image('ebodyL', A + 'part-eraser-bodyL.png');
    // §110: prop-tree/prop-tree-gold/prop-flowers removed with the
    // drawer-world decor swap; the rest serve frozen interiors.
    ['bench', 'lamp', 'planter-pink', 'shrub-bed', 'plant',
     'bed', 'shelf', 'table'].forEach(k => this.load.image('prop-' + k, A + 'prop-' + k + '.png'));
    ['idle', 'door', 'travel', 'talk', 'battle', 'merchant', 'decorate', 'chest', 'heal',
     'weapon-a', 'weapon-b', 'skill-fire', 'skill-water', 'skill-grass', 'sticker-shop', 'vending', 'piggy']
      .forEach(k => this.load.image('mk-' + k, A + 'mk-' + k + '.png'));
    // §180 (user): low-HP hospital thought bubble (cloud + trailing
    // circles, model-drawn doodle, 132x113) — distinct from the
    // speech-bubble interaction markers above.
    this.load.image('mk-heal-thought', A + 'mk-heal-thought.png');
    ['p-star', 'p-spark', 'p-dot', 'p-confetti'].forEach(k => this.load.image(k, A + k + '.png'));
    // §86 ADD: guard-success barrier — model-drawn doodle ring
    // (assets/fx-barrier.png, 216x216 authored display size).
    this.load.image('fx-barrier', A + 'fx-barrier.png');
    // §95/§96: result lettering — model-drawn doodle WIN! / LOSE...
    // (assets/fx-win.png 920x397, assets/fx-lose.png 920x412).
    this.load.image('fx-win', A + 'fx-win.png');
    this.load.image('fx-lose', A + 'fx-lose.png');
    for (const { id } of SKILLS) this.load.image(`wicon-skill-${id}`, A + `wicon-skill-${id}.png`);
    // §138: unique gear art per item; -3 filenames bust cache.
    FAMILIES.forEach(f => this.load.image('wicon-gear-' + f.id, A + 'wicon-gear-' + f.id + wiconGearVer(f.id) + '.png'));
    // Worn-item sprites (§54): one per weapon/head family.
    FAMILIES.filter(f => f.slot !== 'body')
      .forEach(f => this.load.image('equip-' + f.id, A + 'equip-' + f.id + gearArtVer(f.id) + '.png'));
    for (const id of ['fire', 'water', 'grass']) this.load.image(`el-${id}`, A + `el-${id}.png`);
    for (const item of DECOR) this.load.image('decor-' + item.id, A + 'decor-' + item.id + (DECOR_ART_VER[item.id] ?? '-2') + '.png');
    // §129: decorate-mode corner brackets 「」 (model-drawn doodle,
    // assets/icon-corner-bracket.png 96x96, one L per object corner,
    // sized to the object so small items stay visible — replaces
    // the §102 cross-arrows overlay).
    this.load.image('icon-corner-bracket', A + 'icon-corner-bracket.png');
    // §118: sticker unplace button — model-drawn doodle circle-X
    // (assets/icon-sticker-remove.png 96x96, displayed 48 world units).
    this.load.image('icon-sticker-remove', A + 'icon-sticker-remove.png');
    // §123: washi tape redesign (mint star/dot doodle, 1280x112).
    // Main strip on BACK layer rising off-screen; torn tail (꼬다리)
    // on FRONT layer at the hero's feet.
    // §126: ONE tape connects both planets — same pink at both
    // ends; color never changes on arrival.
    this.load.image('tape-pink2', A + 'tape-pink2.png');
    this.load.image('tape-sky2', A + 'tape-sky2.png'); // §191 sky-blue tape to planet 3
  }

  create() {
    this.W = VIEW_W; this.H = VIEW_H;
    this.AX = AX; this.AY = AY;
    // Fixed paper backdrop: crumpled graph-paper tiles (§80), scrollFactor 0,
    // laid out by fitCamera()/layoutPaper() to cover the view at any
    // aspect — no void ever shows.
    this.paperTiles = [this.add.image(0, 0, 'paper-bg').setOrigin(0.5, 0.5).setScrollFactor(0).setDepth(-10)];
    this.makeFxTextures();
    // Trilinear filtering + mipmaps on every texture (anti-shimmer).
    // Phaser 3.60 API is Texture.setFilter (setFilterMode does not exist in 3.60).
    Object.values(this.textures.list).forEach(tx => tx.setFilter(Phaser.Textures.FilterMode.LINEAR));
    this.makeSky();
    // World container: the disc AND every field entity live in ONE
    // container that carries the single world transform (position =
    // the FIXED disc centre, rotation = -phiD — pure rotation only,
    // §23 user law).
    // Entities are placed once in container space by arc/radius, so
    // they are glued to the rim under the IDENTICAL transform as the
    // disc — rotation can never desync them. (The old code recomputed
    // every entity's screen position per frame via polar() with a
    // per-entity terrainH radius, while the disc is a rigid circle:
    // measured base-to-rim divergence up to ~±60px while moving.)
    this.worldC = this.add.container(AX, worldCY()).setDepth(1);
    // Terrain (§36): spiral-wound MESHES built per planet in
    // buildStreet / buildTerrain — the back roll (with its fill
    // circle) lives in worldC, the front roll in frontC.
    // Front layer (§25, user order): frontC carries the IDENTICAL
    // transform as worldC (same centre, same rotation — orthographic
    // side view, no offset). The front ring differs ONLY by (a) render
    // order (in front of the hero) and (b) a random rotation PHASE
    // offset (this.phaseF, set in buildStreet), so its surface pattern
    // passes in front of the hero's feet while the back ring's passes
    // behind. Both rings rotate at exactly the world rate.
    this.phaseF = 0;
    this.frontC = this.add.container(AX, worldCY()).setDepth(15);
    // §102 housing stickers: sky layer — above the clouds (-5/-6) and
    // paper (-10), BEHIND the terrain/buildings (worldC depth 1) and
    // the hero (10). Same rigid transform as worldC (fixed centre,
    // pure rotation), so stickers are glued to the planet, tangent-
    // oriented, vanish around the lap and come back. The drag
    // corner brackets live in their own container ABOVE the hero (20,
    // below the interaction marker 30) so the indicator always reads
    // clearly over any sticker; visible only in decorate mode.
    this.stickerC = this.add.container(AX, worldCY()).setDepth(0);
    this.stickerDragC = this.add.container(AX, worldCY()).setDepth(20);
    this.stickerObjs = [];
    this.decorateMode = false;
    this.stickerDrag = null;
    this.roomC = this.add.container(0, 0).setDepth(1).setVisible(false);
    this.fxC = this.add.container(0, 0).setDepth(40);
    this.makeParticles();
    this.makeFxEmitters();
    // §77 (user screenshot 2026-12-10): faceSign MUST exist before
    // makeChar — it ran first, so initial part flips/positions were
    // computed from undefined (both feet unflipped = pigeon-toed at
    // game start; idle never re-applies flips, only movement does).
    this.faceSign = state.facing === 'left' ? -1 : 1;
    this.makeChar();
    this.applyFacing(); // belt-and-braces: stance correct frame one
    this.marker = this.add.image(0, 0, 'mk-idle').setOrigin(0.5, 1).setDepth(30).setVisible(false);
    this.thoughtMarker = this.add.image(0, 0, 'mk-heal-thought').setOrigin(0.5, 1).setDepth(30).setVisible(false); // §180
    // §132 (user): tape travel is a manga-style IRIS WIPE — the
    // visible circle shrinks to a point centred on the hero as he
    // climbs the tape, the planet swaps, then the circle expands
    // revealing the destination as he descends. Drawn as a black
    // annulus (triangle strip from the circle out to a huge radius)
    // at the top depth; radius driven by update() (drawIris).
    this.travelIris = this.add.graphics().setDepth(100);
    this.irisR = null; this.irisCX = VIEW_W / 2; this.irisCY = VIEW_H / 2;
    this.makeBattleHud();
    this.phi = 0; this.phiD = 0; this.camLift = 0; this.camX = null;
    this.rs = null; this.prevRs = 0; this.velRender = 0; this.phiPx = null;
    this.walkPhase = 0; this.armAngle = 0; this.atkStart = null; this.banzaiStart = null; this.sulkStart = null; this.charFx = { dx: 0, dy: 0 };
    this.regionId = null; this.roomId = null; this.decorationArea = null;
    this.battleMode = null; this.fxCharge = null; this.fxCast = null; this.castLabel = null; this.effectEpoch = 0;
    this.renderCurrent(true);
    this.rs = state.s; this.prevRs = this.rs;
    this.phiPx = this.rs;
    this.phi = this.phiD = this.rs / ACTIVE_R;
    this.fitCamera();
    this.scale.on('resize', () => this.fitCamera());
    window.addEventListener('resize', () => this.fitCamera());
    window.addEventListener('orientationchange', () => this.fitCamera());
    if (window.ResizeObserver) {
      const stageEl = document.getElementById('stage');
      if (stageEl) new ResizeObserver(() => this.fitCamera()).observe(stageEl);
      if (this.game.canvas.parentElement) {
        new ResizeObserver(() => this.fitCamera()).observe(this.game.canvas.parentElement);
      }
    }
    SCENE = this;
    bridge.onReady();
    window.__game = {
      get map() { return state.map; },
      get planet() { return state.planet; },
      get s() { return Math.round(state.s); },
      get x() { return state.x; }, get y() { return state.y; },
      get steps() { return state.steps; },
      get phase() { return phase; },
      get Z() { return 1; }, get zoom() { return 1; },
      get save() { return state; },
      target: () => bridge.target(),
      targetsHere: () => {
        // debug/test helper: every field target of the current location with its zone
        if (state.map === 'street') {
          const P = PLANET_BY_ID[state.planet];
          return [...residents.filter(n => n.planet === state.planet),
            ...foes.filter(f => f.planet === state.planet),
            ...(P?.spots ?? []), ...TAPES.filter(t => t.planet === state.planet),
            ...clinicTargets(state.planet), ...shopTargets(state.planet),
            ...signpostTargets(state.planet), ...vendingTargets(state.planet),
            ...piggyTargets(state.planet)]
            .map(t => ({ id: t.id, kind: t.kind, s: Math.round(t.s) }));
        }
        const room = roomFor(state.map);
        return room ? [room.exit, ...room.interactables].map(t => ({ id: t.id, kind: t.kind, sx: Math.round(t.sx) })) : [];
      },
      interact: () => useAction(),
      move: dir => { startHold(dir, 'debug'); setTimeout(() => stopHold('debug'), 170); },
    };
  }

  // Procedural UI-effect textures, each authored at its exact display size.
  makeFxTextures() {
    const g = this.add.graphics();
    const tex = (key, w, h, draw) => {
      g.clear(); draw(g, w, h);
      g.generateTexture(key, w, h);
      const t = this.textures.get(key);
      if (t) t.setFilter(Phaser.Textures.FilterMode.LINEAR);
    };
    const ring = (col, lw) => (gg, w, h) => { gg.lineStyle(lw, col, 0.9); gg.strokeEllipse(w / 2, h / 2, w - lw * 2, h - lw * 2); };
    tex('fx-ring', 76, 56, ring(0xffffff, 5));
    tex('fx-ripple', 84, 40, ring(0xbfe3ff, 4));
    tex('fx-spark', 14, 14, (gg, w, h) => {
      gg.fillStyle(0xffe066, 1); gg.fillTriangle(7, 0, 9, 5, 14, 7); gg.fillTriangle(14, 7, 9, 9, 7, 14);
      gg.fillTriangle(7, 14, 5, 9, 0, 7); gg.fillTriangle(0, 7, 5, 5, 7, 0);
    });
    tex('fx-droplet', 10, 14, (gg) => {
      gg.fillStyle(0x7ec3ff, 1); gg.fillTriangle(5, 0, 9, 8, 1, 8); gg.fillCircle(5, 9, 4.4);
    });
    tex('fx-leaf', 16, 12, (gg) => { gg.fillStyle(0x86d95e, 1); gg.fillEllipse(8, 6, 15, 9); });
    // Magic orb (§48): a soft white glow ball, tinted per element at
    // runtime (FX texture — the doodle ART particles are p-* below).
    // §49: radius ×1.5 (user: "구슬은 1.5배 정도") — canvas 40→60,
    // radii 19/12/5 → 28.5/18/7.5, so sprite AND glow grow together
    // at full texel density (no runtime rescale). One texture serves
    // the flight orb (both directions) and the heal orbit.
    tex('fx-orb', 60, 60, (gg) => {
      gg.fillStyle(0xffffff, 0.30); gg.fillCircle(30, 30, 28.5);
      gg.fillStyle(0xffffff, 0.85); gg.fillCircle(30, 30, 18);
      gg.fillStyle(0xffffff, 1); gg.fillCircle(25.5, 25.5, 7.5);
    });
    tex('fx-fire', 30, 38, (gg) => {
      gg.fillStyle(0xff8b3d, 1); gg.fillTriangle(15, 0, 27, 24, 3, 24); gg.fillCircle(15, 25, 11);
      gg.fillStyle(0xffd23d, 1); gg.fillTriangle(15, 12, 22, 26, 8, 26); gg.fillCircle(15, 27, 6);
    });
    tex('fx-water', 34, 26, (gg) => { gg.fillStyle(0x6fc3ff, 1); gg.fillEllipse(17, 13, 32, 20); });
    tex('fx-wave', 52, 34, (gg) => {
      gg.fillStyle(0x6fc3ff, 1); gg.fillEllipse(26, 20, 50, 26);
      gg.fillStyle(0xbfe6ff, 1); gg.fillCircle(38, 10, 8);
    });
    tex('fx-hit', 44, 44, (gg, w, h) => {
      gg.fillStyle(0xfff3b0, 1);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        gg.fillTriangle(22 + Math.cos(a) * 20, 22 + Math.sin(a) * 20,
          22 + Math.cos(a + 0.32) * 8, 22 + Math.sin(a + 0.32) * 8,
          22 + Math.cos(a - 0.32) * 8, 22 + Math.sin(a - 0.32) * 8);
      }
      gg.fillCircle(22, 22, 7);
    });
    const burst = col => (gg, w, h) => {
      gg.fillStyle(col, 0.9);
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        gg.fillTriangle(46 + Math.cos(a) * 42, 46 + Math.sin(a) * 42,
          46 + Math.cos(a + 0.2) * 14, 46 + Math.sin(a + 0.2) * 14,
          46 + Math.cos(a - 0.2) * 14, 46 + Math.sin(a - 0.2) * 14);
      }
      gg.fillCircle(46, 46, 15);
    };
    tex('fx-burst-fire', 92, 92, burst(0xff9a3d));
    tex('fx-burst-water', 92, 92, burst(0x6fc3ff));
    tex('fx-burst-leaf', 92, 92, burst(0x86d95e));
    tex('fx-burst-guard', 92, 92, burst(0xa8fff4));
    tex('fx-health-track', 52, 18, (gg, w, h) => { gg.fillStyle(0x243640, 1); gg.fillRoundedRect(0, 0, w, h, 5); });
    tex('fx-health-fill', 46, 8, (gg, w, h) => { gg.fillStyle(0x7ee787, 1); gg.fillRect(0, 0, w, h); });
    tex('fx-health-lag', 46, 8, (gg, w, h) => { gg.fillStyle(0xfff3b0, 1); gg.fillRect(0, 0, w, h); });
    tex('fx-health-danger', 46, 8, (gg, w, h) => { gg.fillStyle(0xff7b72, 1); gg.fillRect(0, 0, w, h); });
    tex('fx-grid-free', 96, 30, (gg, w, h) => { gg.lineStyle(2, 0x5b8c5a, 0.8); gg.strokeRect(1, 1, w - 2, h - 2); });
    tex('fx-grid-taken', 96, 30, (gg, w, h) => { gg.lineStyle(2, 0xb0563f, 0.8); gg.strokeRect(1, 1, w - 2, h - 2); });
    tex('scrap', 7, 4, (gg, w, h) => { gg.fillStyle(0xfff6da, 1); gg.fillRect(0, 0, w, h); });
    tex('dust', 8, 8, (gg) => { gg.fillStyle(0xe9ddc2, 1); gg.fillCircle(4, 4, 4); });
    g.destroy();
  }

  // Tidy doodle sky: clouds only (user rule — no stars/moon/planet/plane),
  // in two parallax layers that travel along ARCS in polar space around
  // the planet centre — the same space the rim/disc live in, never linear
  // screen-space drift. Each cloud has a fixed radius (far layer larger =
  // higher & smaller sprite, authored 'cloud-far'; near layer smaller =
  // lower & full-size 'cloud', clear of the play area) and an angle that
  // rotates at the layer's fraction of the world rotation phiD. Replica
  // sets every SKY_PA radians recycle clouds as they leave the view.
  makeSky() {
    const build = (tex, bases, depth) => {
      const out = [];
      for (const off of [-SKY_PA, 0, SKY_PA, 2 * SKY_PA]) {
        bases.forEach(([a0, r], i) => {
          const spr = this.add.image(AX, 0, tex).setOrigin(0.5, 0.5).setDepth(depth);
          if (i % 2) spr.setFlipX(true);
          out.push({ spr, a0: a0 + off, r });
        });
      }
      return out;
    };
    this.cloudsFar = build('cloud-far', [[0.15, 1640], [0.7, 1675], [1.25, 1610], [1.8, 1655]], -6);
    this.clouds = build('cloud', [[0.3, 1520], [1.05, 1555], [1.85, 1495]], -5);
  }
  updateSky(t) {
    // Polar parallax: cloud angle = a0 - f * phiD (same form as a rim
    // object's s/ACTIVE_R - phiD, at the layer's rate f); radius constant.
    // Positioned around the planet centre exactly like polar(), and the
    // sprite turns with its angle just as surface objects do.
    const cy = worldCY() - 2 + this.camLift;
    const place = (list, f) => {
      if (!list) return;
      for (const c of list) {
        const dx = c.a0 - f * this.phiD;
        // Cloud radii were authored against the old 1024 planet; keep
        // the same clearance ABOVE THE SURFACE at any radius (§34).
        const rr = c.r + ACTIVE_R - 1024;
        c.spr.setPosition(AX + rr * Math.sin(dx), cy - rr * Math.cos(dx));
        c.spr.setRotation(dx);
      }
    };
    place(this.cloudsFar, SKY_FAR_F);
    place(this.clouds, SKY_NEAR_F);
  }

  makeParticles() {
    this.scrap = this.add.particles(0, 0, 'scrap', { speed: { min: 14, max: 58 }, angle: { min: 195, max: 345 }, alpha: { start: 0.95, end: 0 }, lifespan: { min: 280, max: 640 }, gravityY: 70, emitting: false }).setDepth(3);
    this.dust = this.add.particles(0, 0, 'dust', { speed: { min: 8, max: 32 }, angle: { min: 170, max: 370 }, alpha: { start: 0.5, end: 0 }, lifespan: { min: 300, max: 620 }, gravityY: -12, emitting: false }).setDepth(3);
  }

  // Doodle-particle emitters (§48 ADD): textures are tiny MODEL-DRAWN
  // doodle sprites cut from one sheet (work/cut_particles.py) — star /
  // sparkle / dot / paper-confetti. §49 (user: "파티클은 좀 더
  // 화려하게"): glamour via variety/density, with a sane mobile cap —
  // no single emitter burst exceeds ~48 live particles.
  makeFxEmitters() {
    this.fxStar = this.add.particles(0, 0, 'p-star', { speed: { min: 40, max: 170 }, lifespan: { min: 300, max: 650 }, alpha: { start: 1, end: 0 }, scale: { start: 0.8, end: 0 }, emitting: false }).setDepth(44);
    this.fxSpark = this.add.particles(0, 0, 'p-spark', { speed: { min: 12, max: 70 }, lifespan: { min: 260, max: 560 }, alpha: { start: 1, end: 0 }, scale: { start: 0.7, end: 0 }, emitting: false }).setDepth(44);
    this.fxConfetti = this.add.particles(0, 0, 'p-confetti', { speed: { min: 90, max: 300 }, angle: { min: 200, max: 340 }, gravityY: 340, lifespan: { min: 700, max: 1200 }, rotate: { min: 0, max: 360 }, emitting: false }).setDepth(44);
    // Orb trail: §49 — frequency 34→17 ms (2× denser dots)…
    this.fxTrail = this.add.particles(0, 0, 'p-dot', { speed: 6, lifespan: { min: 220, max: 380 }, alpha: { start: 0.85, end: 0 }, scale: { start: 0.65, end: 0 }, frequency: 17, emitting: false }).setDepth(42);
    // …plus a sparse sparkle mixed into the same trail.
    this.fxTrailSpark = this.add.particles(0, 0, 'p-spark', { speed: 4, lifespan: { min: 260, max: 460 }, alpha: { start: 0.9, end: 0 }, scale: { start: 0.6, end: 0 }, frequency: 110, emitting: false }).setDepth(42);
    // Hit-burst dot ring (§49): narrow speed band so the dots leave
    // the impact point as an expanding ring around the star burst.
    this.fxRing = this.add.particles(0, 0, 'p-dot', { speed: { min: 100, max: 130 }, lifespan: { min: 300, max: 420 }, alpha: { start: 1, end: 0 }, scale: { start: 0.8, end: 0 }, emitting: false }).setDepth(44);
  }

  // ---------- character rig (parts at authored size, scale 1) ----------
  makeChar() {
    if (this.char) this.char.destroy();
    const defs = state.appearance === 'eraser' ? EPARTS : PARTS;
    this.char = this.add.container(AX, worldCY() - surfR()).setDepth(10);
    // Worn weapon (§54): created before the parts, then re-layered
    // below (§83 ADD) above the hat with the hands above it.
    this.equipWeaponSpr = this.add.image(0, 0, 'equip-wood-sword').setVisible(false);
    this.char.add(this.equipWeaponSpr);
    this.parts = {};
    for (const [name, p] of Object.entries(defs)) {
      const spr = this.add.image(p.x * this.faceSign, p.y, p.key).setOrigin(p.ox, p.oy);
      spr.setFlipX(name === 'footL' ? this.faceSign > 0 : this.faceSign < 0);   // §68: footL flips opposite (see applyFacing)
      this.parts[name] = { spr, bx: p.x, by: p.y };
      this.char.add(spr);
    }
    this.char.bringToTop(this.parts.body.spr);
    // Worn hat (§54): on TOP of the body, glued to the head.
    this.equipHatSpr = this.add.image(0, 0, 'equip-yellow-cap').setVisible(false);
    this.char.add(this.equipHatSpr);
    // §83 ADD (user order): layering — where hat and weapon overlap
    // the WEAPON renders above the hat; the HANDS stay above the
    // weapon at the grip (established rule). Final order:
    // feet/body < hat < weapon < hands.
    this.char.bringToTop(this.equipWeaponSpr);
    this.char.bringToTop(this.parts.handL.spr);
    this.char.bringToTop(this.parts.handR.spr);
    this.applyBodyFacing();
    this.refreshEquipSprites();
  }
  // §54: swap the worn-item sprites to the current equipment (called
  // from makeChar — so reload/respawn/rebuild restore them — and from
  // w_updateEquipment when the player equips/unequips).
  refreshEquipSprites() {
    if (!this.equipWeaponSpr) return;
    const w = GEAR_BY_ID[state.equipped.weapon];
    if (w && EQUIP_ORIGIN[w.family]) {
      const o = EQUIP_ORIGIN[w.family];
      this.equipWeaponSpr.setTexture('equip-' + w.family).setOrigin(o[0], o[1]).setVisible(true);
    } else this.equipWeaponSpr.setVisible(false);
    const h = GEAR_BY_ID[state.equipped.head];
    if (h) {
      const o = HAT_ORIGIN;
      this.equipHatSpr.setTexture('equip-' + h.family).setOrigin(o[0], o[1]).setVisible(true);
      this.equipHatFam = h.family;
    } else { this.equipHatSpr.setVisible(false); this.equipHatFam = null; }
  }
  rebuildChar() { this.makeChar(); }
  applyFacing() {
    if (!this.parts) return;
    for (const [name, p] of Object.entries(this.parts)) {
      p.spr.setX(p.bx * this.faceSign);
      // FOOT FLIP (§68, user report): the eraser's feet are a
      // FRONT-VIEW pair — each foot's oval points OUTWARD from its
      // stalk (footL native: toe left, footR native: toe right). In
      // side view BOTH toes must follow facing, so footL flips
      // OPPOSITE to every other part: facing right it is flipped
      // (toe right, like footR unflipped); facing left it is native
      // (toe left, like footR flipped). The old uniform flip left
      // the back foot pointing backwards in both directions.
      p.spr.setFlipX(name === 'footL' ? this.faceSign > 0 : this.faceSign < 0);
    }
    this.applyBodyFacing();
  }
  // Eraser body (§24): NEVER flipX — it mirrors the MONO print on the
  // sleeve (reads ОНОМ). Facing is expressed by swapping to the
  // pre-rendered left-facing variant 'ebodyL', whose print reads
  // correctly. The other eraser parts (round hands, flat feet) carry no
  // print and flip normally; the pencil has no print at all (lengthwise
  // stripes, cap up, lead down — mirror-safe) and keeps flipX.
  applyBodyFacing() {
    if (!this.parts || state.appearance !== 'eraser') return;
    const b = this.parts.body.spr;
    b.setFlipX(false);
    const want = this.faceSign < 0 ? 'ebodyL' : 'ebody';
    if (b.texture.key !== want) b.setTexture(want);
  }
  rigUpdate(t, moving) {
    const P = this.parts;
    if (!P) return;
    const F = this.faceSign;
    if (moving) {
      const ph = this.walkPhase;
      P.footL.spr.setPosition((P.footL.bx + 3.2 * Math.sin(ph)) * F, P.footL.by - 2.1 * Math.max(0, Math.sin(ph)));
      P.footR.spr.setPosition((P.footR.bx + 3.2 * Math.sin(ph + Math.PI)) * F, P.footR.by - 2.1 * Math.max(0, Math.sin(ph + Math.PI)));
      P.body.spr.setPosition(P.body.bx * F, P.body.by - 0.8 * Math.abs(Math.sin(ph)));
      P.body.spr.setRotation(0.038 * Math.sin(ph) * F);
      P.handL.spr.setPosition((P.handL.bx - 2.3 * Math.sin(ph)) * F, P.handL.by + 0.5 * Math.sin(2 * ph));
      P.handL.spr.setRotation(0.12 * Math.sin(ph) * F);
      P.handR.spr.setPosition((P.handR.bx + 2.3 * Math.sin(ph)) * F, P.handR.by + 0.5 * Math.sin(2 * ph + Math.PI));
      P.handR.spr.setRotation(-0.12 * Math.sin(ph) * F);
    } else {
      const ph = t / 380;
      P.footL.spr.setPosition(P.footL.bx * F, P.footL.by);
      P.footR.spr.setPosition(P.footR.bx * F, P.footR.by);
      P.body.spr.setPosition(P.body.bx * F, P.body.by + 0.7 * Math.sin(ph));
      P.body.spr.setRotation(0.01 * Math.sin(ph) * F);
      P.handL.spr.setPosition(P.handL.bx * F, P.handL.by + 0.6 * Math.sin(ph + 0.8));
      P.handL.spr.setRotation(0.09 * Math.sin(ph + 0.8) * F);
      P.handR.spr.setPosition(P.handR.bx * F, P.handR.by + 0.6 * Math.sin(ph + 0.8 + Math.PI));
      P.handR.spr.setRotation(-0.09 * Math.sin(ph + 0.8) * F);
    }
    // FEET DIRECTION (§72, user order): while MOVING, BOTH feet
    // point in the travel direction — moving right reads "ㄴㄴ"
    // (stalk at the back, toe forward), moving left mirrored.
    // Enforced here, per frame, so it holds in every context
    // (street / room / battle approach) and not only on facing
    // changes. footL's toe is native-LEFT and footR's native-RIGHT
    // (front-view pair, §68), so footL flips opposite to footR.
    // Idle keeps the §68 applyFacing stance (this block is
    // moving-only).
    if (moving && state.appearance === 'eraser') {
      P.footL.spr.setFlipX(F > 0);
      P.footR.spr.setFlipX(F < 0);
    }
    // §75B pencil ㄴ-foot flip branch REMOVED (§77 rollback): the
    // pencil is back on its original symmetric oval feet — no toe
    // direction, no flip control needed.
    // §65 ATTACK SWING (user: the old motion was "somehow weird"):
    // the old swing only SPUN the hand sprite around its own centre
    // (a boost that started at max and decayed — a windshield
    // wiper). A real sword swing moves the hand along an ARC around
    // a shoulder anchor on the body, with phased timing. This block
    // drives this.armAngle (facing space: 0 = rest, negative =
    // pulled back, positive = swept forward-down); the front hand's
    // POSITION orbits the anchor and its rotation follows the orbit
    // angle — and the worn weapon (§54) copies the hand, so the
    // blade traces the same arc. Timeline (started by a_strike):
    //   0–120 ms   ANTICIPATION: ease-out to −0.5, body leans back
    //   120–280 ms SWING: accelerating ease-in, −0.5 → +1.6, body
    //              leans in to +0.08 at the end — the orb launches
    //              as the sweep completes (impact, see a_strike)
    //   280–580 ms RECOVERY: ease-out back to the rest pose
    if (this.atkStart != null) {
      const e = t - this.atkStart;
      let A = 0, lean = 0;
      if (e < 120) {
        const k = Math.max(0, e) / 120, q = 1 - (1 - k) * (1 - k);
        A = -0.5 * q; lean = -0.06 * q;
      } else if (e < 280) {
        const k = (e - 120) / 160, q = k * k;
        A = -0.5 + 2.1 * q; lean = -0.06 + 0.14 * q;
      } else if (e < 580) {
        const k = (e - 280) / 300, q = 1 - Math.pow(1 - k, 3);
        A = 1.6 * (1 - q); lean = 0.08 * (1 - q);
      } else this.atkStart = null;
      this.armAngle = A;
      if (this.atkStart != null) {
        // §127: the FRONT hand is handR in BOTH facings — part
        // positions mirror with F, so handR sits on the facing side
        // (right when F>0, left when F<0). Picking handL when F<0
        // swung the BACK hand (and the weapon stayed on the right).
        const hand = P.handR;
        // Shoulder anchor: inside the body's front half at hand
        // height. The hand's rest offset from the anchor is purely
        // horizontal, so rotating that offset by A traces the arc.
        const ax = Math.abs(hand.bx) * 0.45, ay = hand.by;
        const r = Math.abs(hand.bx) - ax;
        hand.spr.setPosition((ax + r * Math.cos(A)) * F, ay + r * Math.sin(A));
        hand.spr.setRotation(A * F);
        P.body.spr.setRotation(P.body.spr.rotation + lean * F);
      }
    } else this.armAngle = 0;
    // §95 BANZAI (user order): victory motion = jumping with BOTH
    // hands raised. Synced to the result jump tween (260ms up /
    // 260ms down = 520ms period): hands rise from rest to above
    // the head at the apex and come back down on landing; feet
    // tuck slightly mid-air. The weapon copies the front hand
    // below, so it stays gripped and tilts outward with the raise.
    if (this.banzaiStart != null) {
      const ph = ((t - this.banzaiStart) % 520) / 520;
      const lift = Math.sin(Math.PI * ph);
      const k = Math.pow(lift, 0.75);
      const topY = state.appearance === 'eraser' ? -142 : -168;
      for (const [hand, side] of [[P.handL, -1], [P.handR, 1]]) {
        // Narrow V beside the head: wider puts the back hand off
        // the left screen edge in portrait battle staging.
        const rx = Math.max(44, Math.abs(hand.bx) - 10) * side;
        const ry = topY + 4;
        hand.spr.setPosition(
          (hand.bx + (rx - hand.bx) * k) * F,
          hand.by + (ry - hand.by) * k);
        hand.spr.setRotation(0.45 * k * side * F);
      }
      P.footL.spr.y -= 7 * lift;
      P.footR.spr.y -= 7 * lift;
    }
    // §97 SULK (user order): lose-result dejected loop — body
    // slumped forward with a slow sad sway/bob, both hands
    // drooping low and inward, feet planted still. The weapon
    // copies the front hand below, so it droops with it.
    if (this.sulkStart != null) {
      const ph = (t - this.sulkStart) / 620;
      const sway = Math.sin(ph);
      P.body.spr.y += 4 + 2.2 * sway;
      P.body.spr.setRotation(P.body.spr.rotation + (0.055 + 0.02 * sway) * F);
      for (const [hand, side] of [[P.handL, -1], [P.handR, 1]]) {
        hand.spr.setPosition(
          (hand.bx * 0.7 + 2.5 * sway * side) * F,
          hand.by + 27 + 3 * Math.sin(ph + side * 0.7));
        hand.spr.setRotation(0.35 * side * F);
      }
      P.footL.spr.setPosition(P.footL.bx * F, P.footL.by);
      P.footR.spr.setPosition(P.footR.bx * F, P.footR.by);
    }
    // Worn items (§54) ride the rig every frame: the weapon copies the
    // FRONT hand — handR in both facings (§127: part positions mirror
    // with F, so handR is on the facing side; copying handL when
    // facing left left the weapon on the right, behind the hero) —
    // position, sway and
    // the §65 swing arc. §57 (user order): the upright art stands
    // vertically from the hand — the rig follows the hand ONLY, the
    // old +0.12 forward tilt is removed. The hat is glued
    // to the head by rotating its anchor offset with the body.
    const W = this.equipWeaponSpr;
    if (W && W.visible) {
      const hand = P.handR.spr;
      W.setPosition(hand.x, hand.y);
      W.setRotation(hand.rotation);
      W.setFlipX(F < 0);
    }
    const H = this.equipHatSpr;
    if (H && H.visible && this.equipHatFam) {
      const b = P.body.spr;
      const d = HAT_ANCHOR[state.appearance];
      H.setPosition(b.x + d * Math.sin(b.rotation), b.y - d * Math.cos(b.rotation));
      H.setRotation(b.rotation);
      // TRUE SIDE PROFILES (§68): both hats are now drawn facing
      // RIGHT — cap brim to the right; band knot/tails at the left,
      // which is the back of a right-facing head. They carry no text
      // or asymmetric markings, so they flip with facing like the
      // weapon. The §63 origin-mirror is reverted: origins are plain
      // seat points again (cap: centre of the dome's base line; band:
      // centre of the strip's lower edge).
      H.setFlipX(F < 0);
      const o = HAT_ORIGIN;
      H.setOrigin(o[0], o[1]);
    }
  }

  // ---------- world building ----------
  renderCurrent(force = false) {
    this.effectEpoch++;
    // Hero invariant: the in-scene rig always matches the chosen character
    // (field, rooms, shop, after reload/respawn — everywhere).
    if (this.parts && typeof this.faceSign === 'number') {
      const wantEraser = state.appearance === 'eraser';
      if (wantEraser !== this.parts.body.spr.texture.key.startsWith('e')) this.makeChar();
    }
    // Street residents are scene-level sprites: keep them out of rooms.
    if (this.residentObjs) this.residentObjs.forEach(o =>
      o.spr.setVisible(state.map === 'street' && !o.npc.hidden));
    if (state.map === 'street') {
      this.roomC.setVisible(false);
      if (this.worldC) this.worldC.setVisible(true);
      if (this.frontC) this.frontC.setVisible(true);
      if (this.stickerC) this.stickerC.setVisible(true);
      if (this.stickerDragC) this.stickerDragC.setVisible(true);
      const planet = PLANET_BY_ID[state.planet] ?? PLANET_ICHICHOME;
      if (force || planet.id !== this.regionId) this.buildStreet(planet);
      this.roomId = null;
    } else {
      if (this.worldC) this.worldC.setVisible(false);
      if (this.frontC) this.frontC.setVisible(false);
      if (this.stickerC) this.stickerC.setVisible(false);
      if (this.stickerDragC) this.stickerDragC.setVisible(false);
      this.roomC.setVisible(true);
      if (force || state.map !== this.roomId) this.buildRoom();
      this.regionId = null;
    }
  }

  // Surface radius at an arc position: the planet is a rigid circle.
  // Footing is surfR() everywhere — the ring mesh's outer edge (§34).
  // Terrain undulation can no longer be applied per entity (that is
  // what made them float — see the world-container note in create());
  // and the shared bob it later became was REMOVED in §23 (user law:
  // the planet only rotates in place — the centre is fixed, no bob).
  rAt(sPx) { return surfR(); }
  // Game-space point on the surface at arc position sPx. This is THE
  // world transform — mathematically identical to the world
  // container's (same FIXED centre, same rotation -phiD) —
  // kept for screen-space consumers: battle foe, anchors, fish splash.
  polar(sPx, rPx) {
    const dx = sPx / ACTIVE_R - this.phiD;
    const cy = worldCY();   // FIXED centre (§23/§25): rotation only
    return { x: AX + rPx * Math.sin(dx), y: cy - rPx * Math.cos(dx) };
  }
  pointAtS(sWorldPx) { return this.polar(sWorldPx, this.rAt(sWorldPx)); }

  // §39 terrain builder: ONE ring (annulus) per planet — outer radius
  // R, inner radius R − BAND.depth. The band texture is sampled WHOLE:
  // V spans the full picture (v=0 outer = surface line at the top edge,
  // v=1 inner = darkest bottom edge), and U repeats via geometry
  // segments — round(circumference / segPx) segments, each mapping the
  // texture's full width once, so no GPU wrap mode is needed. Columns
  // per segment are equal (120), so no quad ever spans a segment
  // boundary.
  // §42 MIRROR TILING (user-approved after v41 showed cut patterns at
  // every join): odd segments run U BACKWARDS (1→0), so at every
  // segment join the texture meets its own mirror image and the drawn
  // pattern (wood grain, doodles, stone blocks) is continuous by
  // construction instead of being cut. §43 (user decision): planet
  // radii are now CHOSEN so the segment count is EVEN — earth R=1222
  // (CIRC 7678 ≈ 6 × 1280), north R=815 (CIRC 5121 ≈ 4 × 1280) — so
  // the mirror alternation closes on itself and the closing (wrap)
  // join at local angle 0 is mirrored too: ZERO non-mirrored joins,
  // with no horizontal rescale of the texture (the §34 lesson is
  // honoured because the radius, not the art, absorbed the fit).
  // See PORT_REPORT §42/§43.
  // Returns { mesh, inner, segs } — inner = ring's inner radius (fill
  // size), segs = segment count (front-ring phase quantum, §42).
  makeRing(R, band = BAND) {
    const TAU = Math.PI * 2;
    const segs = Math.max(1, Math.round((TAU * R) / BAND.segPx));
    const CPS = 120;                       // angle columns per segment
    const NC = segs * CPS;
    const rOut = R, rIn = R - BAND.depth;
    const verts = [], uvs = [], idx = [];
    let vi = 0;
    for (let i = 0; i < NC; i++) {
      const a0 = (i / NC) * TAU, a1 = ((i + 1) / NC) * TAU;
      const frac = (i % CPS) / CPS;
      const flip = Math.floor(i / CPS) % 2 === 1;
      const u0 = flip ? 1 - frac : frac;
      const u1 = flip ? u0 - 1 / CPS : u0 + 1 / CPS;
      const s0 = Math.sin(a0), c0 = Math.cos(a0);
      const s1 = Math.sin(a1), c1 = Math.cos(a1);
      verts.push(
        rOut * s0, -rOut * c0, rIn * s0, -rIn * c0,
        rOut * s1, -rOut * c1, rIn * s1, -rIn * c1);
      uvs.push(u0, 0, u0, 1, u1, 0, u1, 1);
      idx.push(vi, vi + 2, vi + 1, vi + 1, vi + 2, vi + 3);
      vi += 4;
    }
    const mesh = this.add.mesh(0, 0, band.tex, null, verts, uvs, idx); // §190 per-planet band
    // Phaser 3.60 Mesh defaults hideCCW=true and its renderer skips
    // CCW faces; in y-down space the whole ring is CCW, so without
    // this the terrain is culled entirely (probes 3–5: structurally
    // perfect mesh, zero pixels). Render both windings.
    mesh.hideCCW = false;
    this.setMeshCam(mesh);
    return { mesh, inner: rIn, segs };
  }

  // Mesh camera calibration (§34, measured in probes 10–13 — do not
  // "simplify" without re-measuring): Mesh is a 3D object. Its local
  // projection maps (x, y) -> (x, -y) * s (GL y-flip), then the normal
  // 2D world transform (containers, camera scroll) applies on top.
  // The y-flip mirrors the annulus onto itself — the ring still rotates
  // rigidly with the world container; only the drawn pattern's angular
  // direction is mirrored, which dirt/strata/fossils do not care about.
  // Scale s = z1 / viewPosition.z with z1 = gameHeight / tan(fov/2):
  // at viewPosition.z = z1 the local units are exactly game px (at
  // z1/2 they are 2px — the default z=0 explodes them to nothing).
  // fitCamera() re-applies this whenever the game size changes.
  setMeshCam(mesh) {
    mesh.viewPosition.z = this.scale.height / Math.tan(Phaser.Math.DegToRad((mesh.fov || 45) / 2));
    mesh.dirtyCache[10] = 1;             // projection matrix recompute (panZ/setOrtho set the same flag)
  }

  buildTerrain(planet) {
    if (this.ringMesh) { this.ringMesh.destroy(); this.ringMesh = null; }
    if (this.ringFill) { this.ringFill.destroy(); this.ringFill = null; }
    if (this.frontRing) { this.frontRing.destroy(); this.frontRing = null; }
    const R = planet.R ?? BASE_R;
    // Flat deep fill behind the ring: the planet core is NEVER visible
    // (planets are larger than the screen) — this only guarantees no
    // hole can ever show below/behind the ring.
    const band = planet.band ?? BAND; // §190
    const back = this.makeRing(R, band);
    const g = this.add.graphics();
    g.fillStyle(band.fill, 1);
    g.fillCircle(0, 0, back.inner + 24);
    this.worldC.add(g);
    this.ringFill = g;
    this.ringMesh = back.mesh;
    this.worldC.add(this.ringMesh);
    const front = this.makeRing(R, band);
    this.frontRing = front.mesh;
    // Fresh random rotation PHASE offset for the FRONT ring on every
    // planet build (§25): the front pattern never aligns with the back
    // ring's. A constant child rotation — the ring still rotates at
    // exactly the world rate. §42: the offset is quantized to a whole
    // number of segments with ODD parity — the front ring's joins stay
    // internally mirrored (the mirroring lives in its own UVs), and an
    // odd shift makes the front pattern the back pattern's mirror at
    // every angle (u_front = 1 − u_back), so the two never coincide.
    const segA = (Math.PI * 2) / front.segs;
    const kOdd = 2 * Math.floor(Math.random() * front.segs) + 1;
    this.phaseF = kOdd * segA;
    this.frontRing.setRotation(this.phaseF);
    this.frontC.add(this.frontRing);
  }

  buildStreet(planet) {
    this.regionId = planet.id;
    setActivePlanet(planet);
    // Destroy the previous planet's entity sprites (terrain rebuilt).
    if (this.streetObjs) this.streetObjs.forEach(o => o.spr.destroy());
    this.buildTerrain(planet);
    this.streetObjs = [];
    const addObj = (spr, s, kind, extra = {}) => {
      // Placed ONCE in world-container space: radius surfR() (the
      // ring's outer edge, §34) on the rim (tape sits 4px in, as
      // before), angle s/ACTIVE_R, upright against the surface. The
      // container's rotation does the rest per frame.
      const th = s / ACTIVE_R, r = surfR() + (kind === 'tape' ? -4 : 0);
      spr.setPosition(r * Math.sin(th), -r * Math.cos(th));
      spr.setRotation(th);
      this.worldC.add(spr);
      const o = { spr, s, kind, ...extra };
      this.streetObjs.push(o);
      return o;
    };
    // Terrain architecture (§34, user-designed): decorations can no
    // longer be baked into a disc image — the terrain is a repeating
    // band texture, so anything drawn into it would repeat around the
    // planet. Every field object is a placed sprite instead.
    // (Interiors stay frozen: buildings cannot be ENTERED — the
    // room/housing code stays intact but unreachable, and street door
    // targets stay out of the candidate set, §22. Buildings instead
    // carry their actions on the FIELD: the clinic's heal (§46) and
    // the shops' merchant panels (§47) — both targets are derived
    // from placements.js, see clinicTargets / shopTargets.)
    // §126 (user literal spec): tape is a straight VERTICAL strip
    // stuck on the planet, rising straight up off-screen — NOT
    // diagonal, NOT a runway/ramp, no curve. Main strip on BACK
    // layer (worldC, behind hero); tape tail (꼬다리) on FRONT/UPPER
    // layer (frontC depth 15 > hero 10), stuck on the ground in
    // front of the hero's feet — hero reads as standing ON the tape.
    // ONE tape connects both planets: same pink at both ends, color
    // never changes on arrival. Opaque washi, torn edge on tail.
    // Both parts are strip meshes over the drawn tape texture (code
    // only cuts/assembles to spec). Mesh verts are supplied as
    // (x, -y): the Mesh projection flips y (§34 calibration note).
    this.tapeMeshes = [];
    const stripMesh = (tex, stations) => {
      const verts = [], uvs = [], idx = [];
      stations.forEach((st, i) => {
        verts.push(st.ax, -st.ay, st.bx, -st.by);
        uvs.push(st.u, 0, st.u, 1);
        if (i > 0) { const v = i * 2; idx.push(v - 2, v, v - 1, v - 1, v, v + 1); }
      });
      const mesh = this.add.mesh(0, 0, tex, null, verts, uvs, idx);
      mesh.hideCCW = false;
      this.setMeshCam(mesh);
      this.tapeMeshes.push(mesh);
      return mesh;
    };
    TAPES.filter(t => t.planet === planet.id).forEach(t => {
      const th = t.s / ACTIVE_R;
      const N = { x: Math.sin(th), y: -Math.cos(th) };   // outward normal (straight up at anchor)
      const T = { x: Math.cos(th), y: Math.sin(th) };    // +s tangent
      // Tail (꼬다리) §127/§128 (user): the SAME tape continuing
      // DOWNWARD over the front disc face — same width (96) as the
      // vertical strip, same texture with u continuous with the
      // strip at the base, physically connected, stuck flat on the
      // FRONT/UPPER layer, jagged torn (삐죽삐죽) bottom edge
      // reaching 90–122 units below the surface — most of the
      // 132-deep front-disc band (≥30% required). §128: the tail
      // must NOT hide the hero — its top edge starts at d=-6,
      // BELOW the hero's foot line (feet bottoms sit at d=-2), so
      // it covers only the front disc below the feet and the hero
      // stands fully visible on the tape (the back-layer strip
      // behind the hero carries the tape up to the ground line).
      // Grid mesh: rows along the radial direction, columns across
      // the width; only the bottom row's depth varies (torn teeth).
      const HALF_T = 48;
      const teeth = [26, 6, 34, 10, 30, 4, 36, 12, 24];
      const cols = teeth.map((_, i) => -HALF_T + i * (2 * HALF_T / (teeth.length - 1)));
      const rows = [-6, -26, -46, -66, -84]; // radial offset from surfR(), top below feet
      const tVerts = [], tUvs = [], tIdx = [];
      const pushVert = (w, d) => {
        const cx = (surfR() + d) * N.x, cy = (surfR() + d) * N.y;
        tVerts.push(cx + T.x * w, -(cy + T.y * w));
        const tri = (((d + 20) / 640) % 2 + 2) % 2, u = tri <= 1 ? tri : 2 - tri; // §127 proper modulo (tail d<0)
        tUvs.push(u, (HALF_T - w) / (2 * HALF_T));
      };
      rows.forEach(d => cols.forEach(w => pushVert(w, d)));
      cols.forEach((w, i) => pushVert(w, -(86 + teeth[i]))); // torn bottom
      const nRows = rows.length + 1, nCols = cols.length;
      for (let r = 0; r < nRows - 1; r++) for (let c = 0; c < nCols - 1; c++) {
        const a = r * nCols + c, b = a + 1, d2 = a + nCols, e = d2 + 1;
        tIdx.push(a, d2, b, b, d2, e);
      }
      const tail = this.add.mesh(0, 0, t.tex ?? 'tape-pink2', null, tVerts, tUvs, tIdx);
      tail.hideCCW = false;
      this.setMeshCam(tail);
      this.tapeMeshes.push(tail);
      this.frontC.add(tail);
      this.streetObjs.push({ spr: tail, s: t.s, kind: 'tape-tail', target: t });
      // Main strip: straight VERTICAL (radial) from the ground
      // anchor straight up off-screen, constant width 96, back
      // layer behind the hero. No diagonal, no curve, no peel.
      const riseSt = [];
      const HALF = 48, TOTAL = 1700;
      for (let d = -20; d <= TOTAL; d += 60) {
        const cx = (surfR() + d) * N.x, cy = (surfR() + d) * N.y;
        const tri = (((d + 20) / 640) % 2 + 2) % 2, u = tri <= 1 ? tri : 2 - tri; // §127 proper modulo (tail d<0) // mirror tile
        riseSt.push({
          ax: cx + T.x * HALF, ay: cy + T.y * HALF,
          bx: cx - T.x * HALF, by: cy - T.y * HALF, u,
        });
      }
      const rise = stripMesh(t.tex ?? 'tape-pink2', riseSt);
      this.worldC.add(rise);
      this.streetObjs.push({ spr: rise, s: t.s, kind: 'tape', target: t });
    });
    // Object placement (§41, user order): ALL placement is read from
    // the data file placements.js (the PLACEMENTS global, loaded
    // before this script) — per planet, split into back/front lists.
    // Back-layer objects go into worldC (behind the hero — the layer
    // action objects live on); front-layer objects go into frontC
    // (they pass in front of the hero — decoration only). Positions
    // are DEGREES around the planet (convention documented in
    // placements.js): th = deg in radians, base on the rim at
    // surfR(), upright against the surface — the same rigid
    // container transform as everything else.
    const placeCfg = (typeof PLACEMENTS !== 'undefined' && PLACEMENTS && PLACEMENTS[planet.id])
      || { back: [], front: [] };
    // texture key == type name (buildings, clinic, §110 drawer
    // decor); §115 piggy variants append the variant (pink = base).
    const texFor = e => e.type === 'piggy-bank' && e.variant && e.variant !== 'pink'
      ? 'piggy-bank-' + e.variant : e.type;
    // Object sink (§43, user order after v42: objects still read as
    // FLOATING — bases must be unmistakably BURIED). Every placed
    // object is sunk so its base sits SINK world units BELOW the
    // surface line, on top of the standard surfR() anchoring.
    // §44 re-derivation for the 256-box building set (bottom profiles
    // measured on the final sprites):
    //   tree: 10 — trunk flare (§43, unchanged).
    //   weapon-a / weapon-b / skill-*: 10 — flat bases (opaque width
    //     reaches ~250/234/245 of 256 within 2 units of the bottom;
    //     §45 skill shops ~190+ of their 212–230 content width);
    //     at 10 the walls visibly enter the ground.
    //   clinic: 10 (§46) — flat base like the shops (opaque width
    //     196 at 2 units up, 224 at 5 up, of the 245-wide content);
    //     the A-sign's leg tip is the only thing below the base line
    //     and buries with the rest.
    // §114 vending-machine: 10, same as the shops — the art was
    // redrawn with a flat base at the canvas bottom (the old sprite
    // had a capsule protruding 17px below the body base, so the
    // body floated; fixed in the drawing, not with sink offsets).
    // §109 piggy-bank: 6 — tiny feet stay readable, base still buried.
    // §112 twisted decor sinks: trunk flat base 8.
    // §113 small decor sinks scaled down: pot 4, mushroom
    // grass 3, barnacle rock flat base 5.
    const SINK = { 'pencil-lamp': 6, 'pencil-pot': 4, 'pin-mushroom': 3, 'button-rock': 5, 'memo-tree': 8, 'weapon-a': 10, 'weapon-b': 10, 'skill-fire': 10, 'skill-water': 10, 'skill-grass': 10, 'sticker-shop': 10, 'vending-machine': 10, clinic: 10, signpost: 8, 'piggy-bank': 6 };
    const placeOne = (e, layer) => {
      const spr = this.add.image(0, 0, texFor(e)).setOrigin(0.5, 1);
      if (e.flip) spr.setFlipX(true);
      const th = (e.deg ?? 0) * Math.PI / 180, r = surfR() - (SINK[e.type] ?? 10);
      spr.setPosition(r * Math.sin(th), -r * Math.cos(th));
      spr.setRotation(th);
      (layer === 'front' ? this.frontC : this.worldC).add(spr);
      this.streetObjs.push({ spr, s: th * ACTIVE_R, kind: 'decor', layer, type: e.type,
        id: e.type === 'piggy-bank' ? `piggy-${planet.id}-${e.deg}` : undefined,
        // §115 spin fix: store rotation WRAPPED to [-π, π]. Phaser's
        // rotation setter normalizes, so an unwrapped base (deg>180)
        // made the shake tween interpolate ~2π — the pig spun wildly.
        baseX: spr.x, baseY: spr.y, baseRotation: Phaser.Math.Angle.Wrap(th) });
    };
    (placeCfg.back ?? []).filter(e => e.type !== 'foe').forEach(e => placeOne(e, 'back'));
    (placeCfg.front ?? []).filter(e => e.type !== 'foe').forEach(e => placeOne(e, 'front'));
    // Resident sprites live in the world container too (same rigid
    // transform as the disc): destroy the previous planet's set or
    // they leak as frozen floaters.
    if (this.residentObjs) this.residentObjs.forEach(o => o.spr.destroy());
    this.residentObjs = new Map();
    residents.filter(npc => npc.planet === planet.id).forEach(npc => {
      const spr = this.add.image(0, 0, ACTOR_TEX[npc.actor]).setOrigin(0.5, 1).setDepth(2);
      const tint = ACTOR_TINT[npc.actor];
      if (tint) spr.setTint(tint);
      this.worldC.add(spr);
      this.residentObjs.set(npc.id, { npc, spr });
    });
    // Field foe rigs (§48): a container per foe — base part at the
    // ground point + arm part whose ORIGIN is the rear hinge pixel,
    // so rotating the arm pivots it exactly like the real hinge.
    if (this.foeObjs) this.foeObjs.forEach(o => o.spr.destroy());
    this.foeObjs = new Map();
    foes.filter(f => f.planet === planet.id).forEach(foe => {
      const [cw, chh] = foe.rig.canvas;
      const spr = this.add.container(0, 0).setDepth(2);
      const base = this.add.image(0, 0, foe.texBase).setOrigin(0.5, 1);
      // §190 multi-part rigs (world2 limbs/ears/feet/strap); world1
      // foes keep the single texArm part. Every part pivots on its
      // hinge; obj.arm = primary part for battle slam/windup tweens.
      const partDefs = foe.rig.parts ?? [{ role: 'arm', tex: foe.texArm, hinge: foe.rig.hinge }];
      const parts = partDefs.map(pd => {
        const [hx, hy] = pd.hinge;
        const img = this.add.image(hx - cw / 2, hy - chh, pd.tex).setOrigin(hx / cw, hy / chh);
        return { role: pd.role, img };
      });
      // §193 world2 multi-part limbs render BEHIND base: root
      // extensions run 18px into the body (hidden), so a rotating
      // limb emerges from behind the outline and can never detach.
      // World1 single arm stays in front (stapler jaw over base).
      spr.add(foe.rig.parts ? [...parts.map(p => p.img), base]
                            : [base, ...parts.map(p => p.img)]);
      this.worldC.add(spr);
      const arm = (parts.find(p => p.role === 'armR') ?? parts.find(p => p.role === 'strap') ?? parts[0]).img;
      this.foeObjs.set(foe.id, { npc: foe, foe, spr, arm, parts, h: chh, clickRad: foe.rig.clickRad, click: Math.random(), prevPh: 0 });
    });
    this.buildStickers();
  }

  // §102 housing stickers on the CURRENT planet. Each placement is
  // planet-relative {itemId, planet, angleDeg, heightAboveSurface};
  // the sprite sits at radius surfR()+height, angle angleDeg, rotated
  // tangent like every placed object — the container rotation does
  // the rest. Native authored size (scale 1). No viewport clamping:
  // a sticker at a tablet's sky edge is simply off-screen on a phone.
  buildStickers() {
    if (!this.stickerC) return;
    this.stickerObjs.forEach(o => { o.spr.destroy(); o.brackets.forEach(b => b.destroy()); o.remove.destroy(); });
    this.stickerObjs = [];
    (state.housing.stickers ?? []).forEach((p, index) => {
      if (p.planet !== state.planet) return;
      // §119: planet decor lives in the field layers (back = worldC
      // depth 1 behind hero 10, front = frontC depth 15 occluding),
      // ground-anchored origin (0.5,1) like placed objects; sky
      // stickers stay centre-anchored in stickerC (depth 0).
      const planetKind = p.kind === 'planet';
      const spr = planetKind
        ? this.add.image(0, 0, p.itemId).setOrigin(0.5, 1)
        : this.add.image(0, 0, 'decor-' + p.itemId).setOrigin(0.5, 0.5);
      (planetKind ? (p.layer === 'front' ? this.frontC : this.worldC) : this.stickerC).add(spr);
      // §129: four corner brackets framing the object.
      const brackets = [[0, 0, false, false], [1, 0, true, false],
        [0, 1, false, true], [1, 1, true, true]].map(([ox, oy, fx, fy]) => {
        const b = this.add.image(0, 0, 'icon-corner-bracket')
          .setOrigin(ox, oy).setFlipX(fx).setFlipY(fy)
          .setVisible(!!this.decorateMode);
        this.stickerDragC.add(b);
        return b;
      });
      // §118: unplace circle-X at the sticker's top-right corner,
      // edit mode only (same overlay layer as the brackets).
      const remove = this.add.image(0, 0, 'icon-sticker-remove').setOrigin(0.5, 0.5)
        .setScale(0.5).setVisible(!!this.decorateMode);
      this.stickerDragC.add(remove);
      const o = { spr, brackets, remove, index };
      this.placeStickerObj(o);
      this.stickerObjs.push(o);
    });
  }
  placeStickerObj(o) {
    const p = state.housing.stickers[o.index];
    const th = p.angleDeg * Math.PI / 180, r = surfR() + p.heightAboveSurface;
    const x = r * Math.sin(th), y = -r * Math.cos(th);
    o.spr.setPosition(x, y).setRotation(th);
    // §119: centre in container space (planet decor origin is the
    // base, so its centre sits h/2 radially out from the anchor).
    const centreLift = p.kind === 'planet' ? o.spr.height / 2 : 0;
    const cr = r + centreLift;
    o.cx = cr * Math.sin(th); o.cy = -cr * Math.cos(th);
    // §129: brackets at the object's four corners, padded outward,
    // arm length scaled to the object (small items stay uncovered).
    const arm = Math.max(22, Math.min(44, Math.min(o.spr.width, o.spr.height) * 0.35));
    const pad = 6, hw = o.spr.width / 2 + pad;
    const top = (p.kind === 'planet' ? -o.spr.height : -o.spr.height / 2) - pad;
    const bot = (p.kind === 'planet' ? 0 : o.spr.height / 2) + pad;
    const cc = Math.cos(th), ss = Math.sin(th);
    [[-hw, top], [hw, top], [-hw, bot], [hw, bot]].forEach(([lx2, ly2], i) => {
      o.brackets[i].setPosition(x + lx2 * cc - ly2 * ss, y + lx2 * ss + ly2 * cc)
        .setRotation(th).setScale(arm / 96);
    });
    // §118: remove button rides the sticker's top-right corner
    // (local +w/2, top edge, rotated into container space).
    const lx = o.spr.width / 2, ly = p.kind === 'planet' ? -o.spr.height : -o.spr.height / 2;
    const c = Math.cos(th), s = Math.sin(th);
    o.remove.setPosition(x + lx * c - ly * s, y + lx * s + ly * c).setRotation(th);
  }
  // Client point -> sticker-container local coords (inverse of the
  // rigid planet transform: translate by the fixed centre, rotate
  // back by +phiD). Exact inverse, so drags never drift.
  stickerLocal(clientX, clientY) {
    const g = this.clientToGame(clientX, clientY);
    const dx = g.x - AX, dy = g.y - worldCY();
    const c = Math.cos(this.phiD), s = Math.sin(this.phiD);
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  }

  floorBaseY() { return AY + 34; }
  roomTileY(y) { return this.floorBaseY() - (12 - y) * 30; }
  roomScreenPoint(x, y) { return { x: this.roomC.x + roomCellX(x), y: this.roomTileY(y) }; }

  buildRoom() {
    const room = roomFor(state.map);
    if (!room) return;
    this.roomId = state.map;
    this.roomC.removeAll(true);
    this.roomObjs = { chests: new Map(), decorLayer: null, gridLayer: null, targets: new Map() };
    const fb = this.floorBaseY();
    const g = this.add.graphics();
    const left = roomCellX(room.bounds.left - 2), right = roomCellX(room.bounds.right + 1);
    g.fillStyle(0xf3ead2, 1); g.fillRect(left, fb - 258, right - left, 258 + 4);
    // Floor extends far past the reference bottom (+2400) so a tall
    // EXPANDed view (game height up to ~3300) never outgrows it.
    g.fillStyle(0xd9c69c, 1); g.fillRect(left, fb, right - left, VIEW_H - fb + 2400);
    g.lineStyle(2, 0x5b4632, 0.55); g.strokeRect(left, fb - 258, right - left, 258);
    g.lineBetween(left, fb, right, fb);
    this.roomC.add(g);
    const put = (spr, x, y) => {
      spr.setOrigin(0.5, 1);
      spr.setPosition(roomCellX(x), this.roomTileY(y));
      this.roomC.add(spr);
      return spr;
    };
    room.furniture.forEach(f => {
      if (f.type === 'shop-merchant') {
        put(this.add.image(0, 0, 'npc-eraser'), f.x, f.y);
      } else if (f.type === 'shop-stand') {
        put(this.add.image(0, 0, 'prop-table'), f.x, f.y);
        put(this.add.image(0, 0, 'prop-shelf'), f.x, f.y - 2);
        SHOP_ROLES[f.role].wares.forEach((ware, i) => {
          const wicon = this.add.image(0, 0, 'wicon-' + ware).setOrigin(0.5, 0.5);
          wicon.setPosition(roomCellX(f.x - 1 + i), this.roomTileY(f.y - 2) - 10);
          this.roomC.add(wicon);
        });
        const mat = this.add.graphics();
        mat.fillStyle(SHOP_ROLES[f.role].light, 0.55);
        mat.fillRoundedRect(roomCellX(f.x) - 130, this.roomTileY(f.y + 1) - 12, 260, 14, 6);
        this.roomC.add(mat);
      } else {
        put(this.add.image(0, 0, 'prop-' + f.type), f.x, f.y);
      }
    });
    room.interactables.forEach(t => {
      const key = t.id ?? `${t.x},${t.y}`;
      if (t.kind === 'chest') {
        const vis = fieldVisual(t, state, Date.now());
        const spr = this.add.image(0, 0, vis.texture).setOrigin(0.5, vis.originY);
        spr.setPosition(roomCellX(t.x), this.roomTileY(t.y));
        this.roomC.add(spr);
        this.roomObjs.chests.set(t.id, spr);
        this.roomObjs.targets.set(key, { target: t, spr });
      } else if (t.asset) {
        const spr = put(this.add.image(0, 0, 'signpost'), t.x, t.y);
        this.roomObjs.targets.set(key, { target: t, spr });
      } else if (t.kind === 'merchant') {
        const stand = room.furniture.find(f => f.type === 'shop-stand' && f.role === t.role);
        if (stand) this.roomObjs.targets.set(t.id, { target: t, x: stand.x, y: stand.y });
      }
    });
    const exitSpr = put(this.add.image(0, 0, 'door'), room.exit.x ?? 11, 13);
    this.roomObjs.targets.set('exit', { target: room.exit, spr: exitSpr });
    this.buildDecorLayer(room);
    this.buildGridLayer(room);
  }

  buildDecorLayer(room) {
    if (this.roomObjs.decorLayer) this.roomObjs.decorLayer.destroy();
    const layer = this.add.container(0, 0);
    placementsFor(state.housing, room.house.id).forEach(p => {
      const item = DECOR_BY_ID[p.id];
      const spr = this.add.image(0, 0, 'decor-' + p.id).setOrigin(0, 1);
      const spanCenter = roomCellX(p.x) + (item.width - 1) * TILEPX / 2;
      spr.setPosition(spanCenter - spr.width / 2, this.roomTileY(p.y + item.height - 1));
      layer.add(spr);
    });
    this.roomC.add(layer);
    this.roomObjs.decorLayer = layer;
  }

  buildGridLayer(room) {
    if (this.roomObjs.gridLayer) this.roomObjs.gridLayer.destroy();
    const layer = this.add.container(0, 0).setVisible(false);
    if (room.house.placement) {
      const area = room.house.placement;
      for (let y = area.y; y < area.y + area.height; y++) {
        for (let x = area.x; x < area.x + area.width; x++) {
          const taken = !!furnitureAt(state.housing, room.house.id, x, y);
          const cell = this.add.image(0, 0, taken ? 'fx-grid-taken' : 'fx-grid-free').setOrigin(0.5, 1);
          cell.setPosition(roomCellX(x), this.roomTileY(y));
          layer.add(cell);
        }
      }
    }
    this.roomC.add(layer);
    this.roomObjs.gridLayer = layer;
    if (this.decorationArea) layer.setVisible(true);
  }

  // ---------- per-frame ----------
  update(t, dtms) {
    // Self-heal: if the camera size ever desyncs from the game size (see
    // fitCamera for why Phaser 3.60 can leave it behind), one frame
    // restores the full-area render.
    if (this.cameras.main.width !== this.scale.width || this.cameras.main.height !== this.scale.height) this.fitCamera();
    const dt = Math.min(dtms, 50) / 1000;
    const want = this.battleMode ? 1 : state.facing === 'left' ? -1 : state.facing === 'right' ? 1 : this.faceSign;
    if (want !== this.faceSign) { this.faceSign = want; this.applyFacing(); }
    if (state.map === 'street') this.updateStreet(t, dt);
    else this.updateRoom(t, dt);
    this.rigUpdate(t, this.movingNow);
    this.updateSky(t);
    this.updateMarker(t);
    if (this.battleMode) this.updateBattleHud();
  }

  updateStreet(t, dt) {
    if (this.rs === null) { this.rs = state.s; this.prevRs = this.rs; }
    // Follow state.s by the SHORTEST delta: state.s lives in
    // [0, CIRC) while rs stays continuous across the wrap seam (it may
    // drift past CIRC lap by lap), so the camera never spins at the seam.
    this.rs += wrapDelta(state.s, this.rs);
    this.velRender = dt > 0 ? (this.rs - this.prevRs) / dt : 0;
    this.prevRs = this.rs;
    this.movingNow = Math.abs(this.velRender) > 24;
    if (this.movingNow) {
      this.walkPhase = this.rs / 34;
      this.stepAcc = (this.stepAcc || 0) + Math.abs(this.velRender) * dt;
      while (this.stepAcc > 30) {
        this.stepAcc -= 30;
        this.scrap.emitParticle(1, this.char.x + Phaser.Math.Between(-7, 7), this.char.y - 1);
        if (Math.random() < 0.55) this.dust.emitParticle(1, this.char.x + Phaser.Math.Between(-6, 6), this.char.y - 1);
      }
    }
    // Camera (§24, user order: "remove the acceleration"): a HARD
    // deadzone buffer + EXACT 1:1 tracking — no easing curve, no
    // look-ahead, no rate cap. phiPx is the world rotation in arc px.
    // While the hero's offset from the anchor stays within ±BUFFER_PX,
    // phiPx does not change at all (the world is still; only the hero
    // moves inside the buffer — the user's design). Past the buffer
    // edge, phiPx = rs ∓ BUFFER_PX in the SAME frame, so the world
    // angular rate equals the player's arc rate exactly, from the
    // first frame the buffer is exited. (The previous eased chase with
    // look-ahead made the rotation rate ramp up and settle — perceived
    // as acceleration at every movement start. It is deleted.)
    if (this.phiPx === null || this.phiPx === undefined) this.phiPx = this.rs;
    const bufOff = this.rs - this.phiPx;
    if (bufOff > BUFFER_PX) this.phiPx = this.rs - BUFFER_PX;
    else if (bufOff < -BUFFER_PX) this.phiPx = this.rs + BUFFER_PX;
    // Texel snap: quantize the world rotation to whole game px of arc.
    this.phiPxQ = Math.round(this.phiPx);
    this.phiD = this.phiPxQ / ACTIVE_R;
    this.phi = this.phiD;
    // THE PLANET ONLY ROTATES IN PLACE (§23, user law): the world
    // transform is pure rotation about the FIXED centre
    // (AX, WORLD_CY). The position is a constant — no bob, no
    // lift, no sinking, for any reason. Only the angle (-phiD) changes.
    this.worldC.setPosition(AX, worldCY());
    this.worldC.setRotation(-this.phiD);
    // Front layer (§25): frontC carries the IDENTICAL transform as
    // worldC — same centre, same rotation. No offset (orthographic
    // side view). The front copy's phase lives on the frontDisc child
    // (set in buildStreet), so nothing per-frame is needed here.
    this.frontC.setPosition(AX, worldCY());
    this.frontC.setRotation(-this.phiD);
    // §102: sticker layers ride the identical rigid transform.
    if (this.stickerC) {
      this.stickerC.setPosition(AX, worldCY());
      this.stickerC.setRotation(-this.phiD);
      this.stickerDragC.setPosition(AX, worldCY());
      this.stickerDragC.setRotation(-this.phiD);
    }
    // Hero: the ground point follows the surface circle at surfR()
    // (via polar, the same transform as everything else) — inside the
    // camera buffer the hero walks along the curve, feet planted on
    // the visible line at every offset.
    const hp = this.polar(this.battleMode ? this.battleMode.heroS : this.rs, surfR());
    let hx = hp.x;
    let hy = hp.y;
    if (this.travelAnim) {
      // §130 (user): follow the TAPE, not screen-up. The tape is a
      // radial strip, so on screen it leans whenever the hero stands
      // off the camera anchor (inside the buffer) — the climb path
      // is the tape's own centreline: from the hero's ground point
      // to polar(tapeS, surfR()+CLIMB), i.e. along the tape's
      // screen direction (sin(dx), -cos(dx)), dx = tapeS/R - phiD.
      // Descend runs the destination tape's centreline in reverse.
      // §133 sequence (user): the phases are SEPARATE, not blended —
      // (1) hero climbs the tape fully up/off, (2) iris OUT (circle
      // shrinks), planet swaps, (3) iris IN (circle expands on the
      // destination), (4) hero descends the tape. Iris centre is
      // the SCREEN CENTRE, fixed — it does not follow the hero.
      const a = this.travelAnim;
      const MOVE_T = 0.9, IRIS_T = 0.55;
      a.t += dt;
      const CLIMB = 640;
      const top = this.polar(a.tapeS ?? this.rs, surfR() + CLIMB);
      const cam = this.cameras.main;
      const icx = cam.scrollX + cam.width / 2;
      const icy = cam.scrollY + cam.height / 2;
      let done = false;
      if (a.mode === 'out') {
        if (a.t < MOVE_T) {
          a.phase = 'climb';
          const p = a.t / MOVE_T, e = p * p;
          hx += (top.x - hx) * e; hy += (top.y - hy) * e;
          this.drawIris(icx, icy, 1); // fully open while climbing
        } else {
          a.phase = 'iris-out';
          hx = top.x; hy = top.y; // hero fully up/off, stays there
          const p = Math.min(1, (a.t - MOVE_T) / IRIS_T);
          this.drawIris(icx, icy, 1 - p);
          done = p >= 1;
        }
      } else {
        // §151: hold the iris fully closed for the remainder of the
        // 1.0s wait (loading already ran in parallel with it).
        const HOLD_T = a.hold ?? 1.0;
        if (a.t < HOLD_T) {
          a.phase = 'hold';
          hx = top.x; hy = top.y; // hero still off-screen above
          this.drawIris(icx, icy, 0);
        } else if (a.t < HOLD_T + IRIS_T) {
          a.phase = 'iris-in';
          hx = top.x; hy = top.y; // hero still off-screen above
          this.drawIris(icx, icy, (a.t - HOLD_T) / IRIS_T);
        } else {
          a.phase = 'descend';
          const p = Math.min(1, (a.t - HOLD_T - IRIS_T) / MOVE_T);
          const e = 1 - Math.pow(1 - p, 2);
          hx = top.x + (hx - top.x) * e; hy = top.y + (hy - top.y) * e;
          this.drawIris(icx, icy, 1); // fully open while descending
          done = p >= 1;
        }
      }
      if (done) {
        const cb = a.onDone;
        this.travelAnim = null;
        if (cb) cb();
      }
    }
    this.char.setPosition(hx + this.charFx.dx, hy + this.charFx.dy);
    // Residents.
    if (this.residentObjs) {
      this.residentObjs.forEach(o => {
        const npc = o.npc;
        const inBattle = this.battleMode && this.battleMode.obj === o;
        o.spr.setVisible(!npc.hidden || inBattle);
        if (npc.hidden && !inBattle) return;
        if (inBattle) {
          const bm = this.battleMode;
          const p = this.polar(bm.sPx, this.rAt(bm.sPx));
          o.spr.setPosition(p.x + bm.fx.dx, p.y + bm.fx.dy).setRotation(0);
          o.spr.setAlpha(bm.fx.alpha);
          o.spr.setFlipX(this.faceSign > 0);
          return;
        }
        const bob = npc.moving ? Math.abs(Math.sin(t / 130)) * 2.5 : 0;
        // Container-space placement (same rigid transform as the
        // ring): radius surfR() + bob along the surface normal at npc.s.
        const th = npc.s / ACTIVE_R, rr = surfR() + bob;
        o.spr.setPosition(rr * Math.sin(th), -rr * Math.cos(th));
        o.spr.setRotation(th);
        // Eraser actor (§24): never flipX (mirrors the MONO print) —
        // swap to the pre-rendered left-facing texture instead.
        if (npc.actor === 'guide') {
          o.spr.setFlipX(false);
          const wantTex = npc.facing === 'left' ? 'npc-eraserL' : 'npc-eraser';
          if (o.spr.texture.key !== wantTex) o.spr.setTexture(wantTex);
        } else {
          o.spr.setFlipX(npc.facing === 'left');
        }
        // No alert bubble above foe heads (user order): the interaction
        // icon lives above the PLAYER's head only (see updateMarker).
      });
    }
    // Field foes (§48): same rigid container transform as every other
    // object; the 딸깍 cycle creeps the arm down, SLAMS it shut
    // (with a tiny spark burst at the MOUTH — §49), then releases.
    if (this.foeObjs) {
      this.foeObjs.forEach(o => {
        const foe = o.foe;
        const inBattle = this.battleMode && this.battleMode.obj === o;
        // §162 (user): during battle only the battle foe is visible —
        // all other enemies hidden, restored when battleMode clears.
        o.spr.setVisible((!foe.hidden || inBattle) && (!this.battleMode || inBattle));
        if ((foe.hidden || this.battleMode) && !inBattle) return;
        if (inBattle) {
          const bm = this.battleMode;
          // §48 addendum: SAME placement path as the field — tangent
          // rotation (net screen angle = polar angle − phiD, exactly
          // what worldC gives field objects) + FOE_SINK, so the base
          // bottom follows the rim and rests on the hero's foot line.
          // (Was: rotation 0 at surfR() — the level 240-wide plate
          // crossed the curved rim, burying its left half ~9px.)
          const p = this.polar(bm.sPx, surfR() - FOE_SINK);
          o.spr.setPosition(p.x + bm.fx.dx, p.y + bm.fx.dy)
            .setRotation(bm.sPx / ACTIVE_R - this.phiD);
          o.spr.setAlpha(bm.fx.alpha);
          o.spr.setScale(this.faceSign > 0 ? -1 : 1, 1);
          // §190 battle idle: parts sway (rotation only); primary arm
          // is left to the strike/windup tweens.
          if (o.parts && o.parts.length > 1) {
            o.click += dt * 0.9;
            const t2 = o.click * Math.PI * 2;
            for (const p of o.parts) {
              if (p.img === o.arm) continue;
              const r = p.role;
              p.img.setRotation(
                r.startsWith('leg') || r.startsWith('foot') ? Math.sin(t2 + (r.endsWith('R') ? Math.PI : 0)) * 0.10 :
                r.startsWith('ear') ? Math.sin(t2 * 0.5 + (r.endsWith('R') ? 1.2 : 0)) * 0.07 :
                Math.sin(t2 + (r.endsWith('L') ? Math.PI : 0)) * 0.10);
            }
          }
          return;
        }
        const th = foe.s / ACTIVE_R, rr = surfR() - FOE_SINK;
        o.spr.setPosition(rr * Math.sin(th), -rr * Math.cos(th));
        o.spr.setRotation(th);
        o.spr.setScale(foe.facing === 'left' ? -1 : 1, 1);
        o.click += dt * (foe.moving ? 1.5 : 0.7);
        const ph = o.click % 1, CR = o.clickRad;
        const ang = ph < 0.72 ? (ph / 0.72) * CR * 0.4
          : ph < 0.8 ? CR * 0.4 + ((ph - 0.72) / 0.08) * CR * 0.6
          : (1 - (ph - 0.8) / 0.2) * CR;
        if (o.parts && o.parts.length > 1) {
          // §190 parts animation: rotation only, NO squash. Legs/feet
          // swing opposite while moving; arms sway; ears/strap wiggle.
          const t2 = o.click * Math.PI * 2, mv = foe.moving ? 1 : 0.35;
          for (const p of o.parts) {
            const r = p.role;
            p.img.setRotation(
              r === 'legL' || r === 'footL' ? Math.sin(t2) * 0.28 * mv :
              r === 'legR' || r === 'footR' ? Math.sin(t2 + Math.PI) * 0.28 * mv :
              r === 'armL' ? Math.sin(t2 + Math.PI) * 0.16 * mv - 0.04 :
              r === 'armR' ? Math.sin(t2) * 0.16 * mv + ang * 0.5 :
              r === 'earL' ? Math.sin(t2 * 0.5) * 0.07 :
              r === 'earR' ? Math.sin(t2 * 0.5 + 1.2) * 0.07 :
              r === 'strap' ? Math.sin(t2) * 0.10 * mv + ang * 0.4 : 0);
          }
        } else o.arm.setRotation(ang);
        if (foe.foeType === 'stapler' && o.prevPh < 0.8 && ph >= 0.8 && this.fxSpark) {
          // §49 ADD: click sparks burst from the MOUTH (front jaw),
          // not the rear hinge — anchor at the slam-closed jaw point.
          const jp = this.polar(foe.s + (foe.facing === 'left' ? -FOE_MOUTH_DX : FOE_MOUTH_DX), surfR() - FOE_SINK + FOE_MOUTH_DY);
          this.fxSpark.setParticleTint(0xffe9a3);
          this.fxSpark.explode(3, jp.x, jp.y);
        }
        o.prevPh = ph;
      });
    }
  }

  updateRoom(t, dt) {
    const targetX = state.roomS;
    if (this.roomRs === undefined || this.roomRs === null) { this.roomRs = targetX; this.prevRoomRs = targetX; this.camX = targetX; }
    this.roomRs = targetX;
    const vel = dt > 0 ? (this.roomRs - this.prevRoomRs) / dt : 0;
    this.prevRoomRs = this.roomRs;
    this.movingNow = Math.abs(vel) > 24;
    if (this.movingNow) this.walkPhase = this.roomRs / 34;
    const camTarget = this.roomRs - Phaser.Math.Clamp(vel * 0.42, -165, 165);
    let cd = camTarget - this.camX;
    let cstep = cd * (1 - Math.exp(-7 * dt));
    const maxC = 700 * dt;
    if (Math.abs(cstep) > maxC) cstep = Math.sign(cstep) * maxC;
    this.camX += cstep;
    const camXQ = Math.round(this.camX);
    this.roomC.setPosition(AX - camXQ, 0);
    this.char.setPosition(AX + Math.round(this.roomRs - camXQ) + this.charFx.dx,
      this.floorBaseY() + 2 + this.charFx.dy);
  }

  targetScreenAnchor(target) {
    if (!target) return null;
    if (state.map === 'street') {
      const ts = target.s;
      if (ts === undefined) return null;
      const p = this.polar(ts, this.rAt(ts));
      let h = 150;
      if (target.kind === 'tape') h = 170; // §121: bubble above hero head, clear of tape
      else {
        const ro = this.residentObjs?.get(target.id);
        if (ro) h = ro.spr.height;
      }
      return { x: p.x, y: p.y - h };
    }
    if (!this.roomObjs) return null;
    const key = target.kind === 'exit' ? 'exit' : (target.id ?? `${target.x},${target.y}`);
    const rec = this.roomObjs.targets.get(key);
    if (rec) {
      if (rec.spr) return { x: this.roomC.x + rec.spr.x, y: rec.spr.y - rec.spr.height };
      return { x: this.roomC.x + roomCellX(rec.x), y: this.roomTileY(rec.y) - 160 };
    }
    return null;
  }

  // Interaction icon (user order): the bubble floats above the PLAYER's
  // head and shows the nearest target's action — never above NPC/foe/object
  // heads. No target in range -> no bubble. (§47: the marker art itself
  // is a speech-bubble frame holding the target's glyph — "…" for
  // talk-class targets, whose own glyph is already a bubble.)
  updateMarker(t) {
    if (phase !== 'world' || !this.parts || traveling) {
      this.marker.setVisible(false); this.thoughtMarker?.setVisible(false); return;
    }
    const b = this.parts.body.spr;
    const headY = this.char.y + b.y - b.height;
    const bob = 3.5 * Math.sin(t / 320);
    const target = bridge.target();
    if (!target) {
      this.marker.setVisible(false);
      // §180 (user): back on the field with low HP (same ≤20% line as
      // the §66 battle danger signal), the hero THINKS of the hospital
      // — thought bubble, not a speech bubble. Interaction markers
      // take priority when a target is in range.
      const lowHp = state.hp * 5 <= playerMaxHp(state);
      this.thoughtMarker.setVisible(lowHp);
      if (lowHp) this.thoughtMarker.setPosition(this.char.x, headY - 2 + bob);
      return;
    }
    this.thoughtMarker.setVisible(false);
    const { icon } = fieldPresentation(target);
    const key = 'mk-' + icon;
    if (this.textures.exists(key) && this.marker.texture.key !== key) this.marker.setTexture(key);
    this.marker.setVisible(true);
    this.marker.setPosition(this.char.x, headY - 6 + bob);
  }

  // ---------- bridge.world ----------
  worldCall(name, ...args) { const m = this['w_' + name]; return m ? m.apply(this, args) : undefined; }
  w_refresh(animate = false) {
    this.renderCurrent(false);
    if (!animate) {
      this.rs = state.s; this.prevRs = this.rs;
      this.phiPx = this.rs;
      this.roomRs = null;
      if (this.roomObjs) {
        const room = roomFor(state.map);
        room?.interactables.forEach(tt => {
          if (tt.kind === 'chest') {
            const spr = this.roomObjs.chests.get(tt.id);
            if (spr) spr.setTexture(fieldVisual(tt, state, Date.now()).texture);
          }
        });
      }
    }
  }
  w_refreshResidents() { /* resident sprites read live npc state every frame */ }
  w_stopResidentWalks() { /* resident motion is continuous; nothing to stop */ }
  w_float(target, text, color = '#fff0a0') {
    const anchor = this.targetScreenAnchor(target);
    if (!anchor) return;
    const label = this.add.text(anchor.x, anchor.y - 12, text, {
      fontFamily: 'sans-serif', color, fontSize: '19px', fontStyle: 'bold', stroke: '#25333c', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(55);
    this.tweens.add({ targets: label, y: label.y - 34, alpha: 0, delay: 300, duration: 650, onComplete: () => label.destroy() });
  }
  // §109 piggy shake: wiggle around the planted base (origin is
  // bottom-centre) with a squash (§189 rollback);
  // gold coin sparkles burst
  // from the slot only when coins actually fell out. The sprite is
  // restored to its exact placed transform afterwards.
  w_shakePiggy(target, hasGold) {
    const obj = this.streetObjs?.find(o => o.id === target.id);
    if (!obj) return false;
    const spr = obj.spr;
    this.tweens.killTweensOf(spr);
    spr.setPosition(obj.baseX, obj.baseY).setRotation(obj.baseRotation).setScale(1);
    const restore = () => spr.setPosition(obj.baseX, obj.baseY)
      .setRotation(obj.baseRotation).setScale(1);
    this.tweens.add({ targets: spr, rotation: obj.baseRotation - 0.09,
      duration: 70, yoyo: true, repeat: 5, ease: 'Sine.easeInOut', onComplete: restore });
    this.tweens.add({ targets: spr, scaleX: 1.12, scaleY: 0.88,
      duration: 105, yoyo: true, repeat: 3, ease: 'Sine.easeInOut', onComplete: restore });
    if (hasGold) {
      const p = this.polar(target.s, surfR() + 84);
      if (this.fxSpark) { this.fxSpark.setParticleTint(0xffd34d); this.fxSpark.explode(14, p.x, p.y); }
      if (this.fxRing) { this.fxRing.setParticleTint(0xffe066); this.fxRing.explode(10, p.x, p.y); }
    }
    return true;
  }
  w_updateEquipment() { this.refreshEquipSprites(); }
  // §83 ADD: field A with no target — start the §65 swing timeline
  // (rigUpdate drives armAngle/hand orbit/weapon). Hero only: no
  // ring cue, orb, burst, or foe. A press mid-swing is ignored so
  // the phased motion always completes.
  w_fieldSwing() {
    if (this.battleMode || this.atkStart != null) return false;
    this.atkStart = this.time.now;
    return true;
  }
  w_refreshHousing() {
    if (state.map !== 'street') {
      const room = roomFor(state.map);
      if (room) { this.buildDecorLayer(room); this.buildGridLayer(room); }
    }
  }
  // §102/§129 decorate mode: bracket overlays show only while the housing
  // inventory is open; closing cancels any drag in flight.
  w_setDecorateMode(on) {
    this.decorateMode = !!on;
    if (!on) this.stickerDrag = null;
    this.stickerObjs.forEach(o => { o.brackets.forEach(b => b.setVisible(!!on)); o.remove.setVisible(!!on); });
  }
  // §118: hit-test the unplace circle-X buttons (topmost first).
  // Returns the placement index in state.housing.stickers, or -1.
  // Radius padded past the 48-unit badge so it stays tappable.
  w_stickerRemoveAt(clientX, clientY) {
    if (!this.decorateMode) return -1;
    const local = this.stickerLocal(clientX, clientY);
    for (let i = this.stickerObjs.length - 1; i >= 0; i--) {
      const o = this.stickerObjs[i];
      if (Math.hypot(local.x - o.remove.x, local.y - o.remove.y) <= 34) return o.index;
    }
    return -1;
  }
  w_refreshStickers() { this.buildStickers(); }
  w_stickerDragStart(clientX, clientY) {
    if (!this.decorateMode) return false;
    const local = this.stickerLocal(clientX, clientY);
    // Topmost first (last placed on top). Hit box = sprite bounds,
    // padded to at least 76 world units so small stickers stay
    // grabbable on a phone.
    for (let i = this.stickerObjs.length - 1; i >= 0; i--) {
      const o = this.stickerObjs[i];
      const dx = local.x - o.cx, dy = local.y - o.cy;
      const th = o.spr.rotation, c = Math.cos(-th), s = Math.sin(-th);
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (Math.abs(lx) <= Math.max(o.spr.width, 76) / 2 &&
          Math.abs(ly) <= Math.max(o.spr.height, 76) / 2) {
        // §119: remember the press point — a release within a few
        // client px is a TAP (planet decor: layer toggle), anything
        // further is a drag.
        this.stickerDrag = { obj: o, offX: local.x - o.cx, offY: local.y - o.cy,
          startClientX: clientX, startClientY: clientY, movedClient: 0 };
        return true;
      }
    }
    return false;
  }
  w_stickerDragMove(clientX, clientY) {
    if (!this.stickerDrag) return false;
    this.stickerDrag.movedClient = Math.max(this.stickerDrag.movedClient,
      Math.hypot(clientX - this.stickerDrag.startClientX, clientY - this.stickerDrag.startClientY));
    // §129: while dragging, hide brackets + X for ALL objects so
    // placement is judged on the objects alone; restored on release.
    if (this.stickerDrag.movedClient > 8 && !this.stickerDrag.hidOverlay) {
      this.stickerDrag.hidOverlay = true;
      this.stickerObjs.forEach(o => {
        o.brackets.forEach(b => b.setVisible(false));
        o.remove.setVisible(false);
      });
    }
    const local = this.stickerLocal(clientX, clientY);
    const x = local.x - this.stickerDrag.offX, y = local.y - this.stickerDrag.offY;
    const p = state.housing.stickers[this.stickerDrag.obj.index];
    // World-space, UNCLAMPED (user order): any angle, any height.
    // Dragging tracks the CENTRE; planet decor height is its base.
    p.angleDeg = ((Math.atan2(x, -y) * 180 / Math.PI) % 360 + 360) % 360;
    p.heightAboveSurface = Math.hypot(x, y) - surfR() -
      (p.kind === 'planet' ? this.stickerDrag.obj.spr.height / 2 : 0);
    this.placeStickerObj(this.stickerDrag.obj);
    return true;
  }
  // Returns false (no drag), true (drag ended), or { tapped: index }
  // for a tap on planet decor — caller toggles its layer.
  w_stickerDragEnd() {
    if (!this.stickerDrag) return false;
    const { obj, movedClient } = this.stickerDrag;
    this.stickerDrag = null;
    // §129: release restores brackets + X (edit mode still open).
    if (this.decorateMode) this.stickerObjs.forEach(o => {
      o.brackets.forEach(b => b.setVisible(true));
      o.remove.setVisible(true);
    });
    const p = state.housing.stickers[obj.index];
    if (movedClient <= 8 && p?.kind === 'planet') return { tapped: obj.index };
    return true;
  }
  // §119: brief visual feedback for the layer toggle — the decor
  // flashes and scale-pops once (§189 rollback).
  w_stickerLayerFeedback(index) {
    const o = this.stickerObjs.find(ob => ob.index === index);
    if (!o) return;
    const front = state.housing.stickers[index]?.layer === 'front';
    const baseRot = o.spr.rotation;
    o.spr.setAlpha(0.35);
    this.tweens.add({ targets: o.spr, alpha: 1, duration: 260, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: o.spr, rotation: baseRot + (front ? 0.07 : -0.07),
      duration: 130, yoyo: true, ease: 'Quad.easeOut',
      onComplete: () => o.spr.setRotation(baseRot) });
    this.tweens.add({ targets: o.spr, scaleX: 1.18, scaleY: 1.18,
      duration: 130, yoyo: true, ease: 'Quad.easeOut',
      onComplete: () => o.spr.setScale(1) });
  }
  w_showDecoration(area) {
    this.decorationArea = area;
    if (this.roomObjs?.gridLayer) this.roomObjs.gridLayer.setVisible(!!area);
  }
  // COVER, implemented manually (Phaser 3.60 has no built-in COVER
  // resize): with s = max(stageW/1280, stageH/720) — the LARGER ratio —
  // the game size becomes exactly (stageW/s, stageH/s): one dimension
  // stays at the 1280x720 reference and the other shows LESS than the
  // reference (cropped, never padded), so the canvas fills the stage
  // rect at ANY aspect and orientation with zero letterbox and zero
  // distortion; the camera never zooms and authored sizes stay true.
  // (Supersedes the earlier EXPAND policy: under EXPAND a 390px-wide
  // portrait stage showed all 1280 reference units across and the hero
  // shrank to ~58 CSS px; under COVER the portrait visible width is
  // ~555 units and the hero reads ~133 CSS px.) The stage element is
  // measured directly (it is the rect the canvas must fill).
  //
  // The camera size is forced explicitly below. Phaser 3.60's
  // CameraManager.onResize only auto-resizes a camera whose size still
  // EXACTLY equals the previous game size; once that equality breaks
  // (event interleaving, a resize emitted while listeners were not yet
  // attached, a same-size resize that emits nothing) the camera stays
  // at 1280x720 forever and the world renders into just the top
  // 720/gameHeight of the canvas, leaving an empty band below. Forcing
  // setViewport here — plus the per-frame check in update() — makes
  // that state impossible to persist. Scroll is rounded to whole world
  // px (texel snap); the world recenters on the larger view (hero
  // anchor stays screen-centered).
  fitCamera() {
    const stageEl = document.getElementById('stage');
    const parent = this.game.canvas.parentElement;
    const sw = stageEl ? stageEl.clientWidth : (parent ? parent.clientWidth : window.innerWidth);
    const sh = stageEl ? stageEl.clientHeight : (parent ? parent.clientHeight : window.innerHeight);
    if (sw > 0 && sh > 0) {
      const s = Math.max(sw / VIEW_W, sh / VIEW_H);
      const gw = Math.round(sw / s);
      const gh = Math.round(sh / s);
      if (gw !== this.scale.width || gh !== this.scale.height) this.scale.resize(gw, gh);
      // The canvas element itself always fills its area via CSS.
      this.game.canvas.style.width = '100%';
      this.game.canvas.style.height = '100%';
    }
    const cam = this.cameras.main;
    const gw = this.scale.width, gh = this.scale.height;
    // Terrain meshes project 1 unit = 1 game px via the calibrated
    // view distance (§34): keep it matched to the game size on resize.
    if (this.ringMesh) this.setMeshCam(this.ringMesh);
    if (this.frontRing) this.setMeshCam(this.frontRing);
    if (this.tapeMeshes) this.tapeMeshes.forEach(m => this.setMeshCam(m));
    if (cam.x !== 0 || cam.y !== 0 || cam.width !== gw || cam.height !== gh) cam.setViewport(0, 0, gw, gh);
    cam.setScroll(Math.round((VIEW_W - cam.width) / 2), Math.round((VIEW_H - cam.height) / 2));
    if (this.paperTiles) this.layoutPaper();
  }

  // Cover the visible area with crumpled graph-paper tiles (scrollFactor 0,
  // centered on the view). The tile is a 66x51-cell crop of the user's
  // photo (1173x924 source px, measured pitch 17.77x18.12) displayed at
  // uniform scale 1.783 = 2091.5x1647.5 world px so cells are ~32 world px
  // (31.7x32.3; the photo's own ~2% pitch anisotropy, never stretched).
  // Alternate tiles are mirrored (flipX/flipY) so grid lines and creases
  // close at every seam.
  layoutPaper() {
    const cam = this.cameras.main;
    const TW = 2091.5, TH = 1647.5;
    const nx = Math.max(1, Math.ceil(cam.width / TW));
    const ny = Math.max(1, Math.ceil(cam.height / TH));
    const need = nx * ny;
    while (this.paperTiles.length < need) {
      this.paperTiles.push(this.add.image(0, 0, 'paper-bg').setOrigin(0.5, 0.5).setScrollFactor(0).setDepth(-10));
    }
    const x0 = cam.width / 2 - (nx - 1) * TW / 2;
    const y0 = cam.height / 2 - (ny - 1) * TH / 2;
    this.paperTiles.forEach((img, i) => {
      if (i >= need) { img.setVisible(false); return; }
      const col = i % nx, row = Math.floor(i / nx);
      img.setVisible(true)
        .setDisplaySize(TW, TH)
        .setFlip(col % 2 === 1, row % 2 === 1)
        .setPosition(x0 + col * TW, y0 + row * TH);
    });
  }

  clientToGame(clientX, clientY) {
    const rect = this.game.canvas.getBoundingClientRect();
    const cam = this.cameras.main;
    return {
      x: cam.scrollX + (clientX - rect.left) / rect.width * cam.width,
      y: cam.scrollY + (clientY - rect.top) / rect.height * cam.height,
      rect,
    };
  }
  w_tileAtClient(clientX, clientY) {
    if (state.map === 'street') return null;
    const p = this.clientToGame(clientX, clientY);
    const wx = p.x - this.roomC.x;
    const x = Math.floor(wx / TILEPX) + 11;
    const y = 12 - Math.round((this.floorBaseY() - p.y) / 30);
    return { x, y };
  }
  w_heroClientPoint() {
    // Camera transform (the inverse of clientToGame), so the point is
    // correct at any EXPANDed size — the old VIEW_W/VIEW_H fraction
    // assumed the visible area was exactly 1280x720.
    const rect = this.game.canvas.getBoundingClientRect();
    const cam = this.cameras.main;
    return {
      x: rect.left + (this.char.x - cam.scrollX) / cam.width * rect.width,
      y: rect.top + (this.char.y - 170 - cam.scrollY) / cam.height * rect.height,
    };
  }
  // §132 iris wipe: black annulus from circle radius r (fraction
  // of the radius that covers the whole view from the centre) out
  // to a huge radius. frac >= 1 clears (fully open); frac 0 is a
  // fully black screen (circle closed to a point).
  drawIris(cx, cy, frac) {
    this.irisCX = cx; this.irisCY = cy;
    const cam = this.cameras.main;
    const x0 = cam.scrollX, y0 = cam.scrollY;
    const x1 = x0 + cam.width, y1 = y0 + cam.height;
    const maxR = Math.max(
      Math.hypot(cx - x0, cy - y0), Math.hypot(cx - x1, cy - y0),
      Math.hypot(cx - x0, cy - y1), Math.hypot(cx - x1, cy - y1)) + 8;
    const r = Math.max(0, frac) * maxR;
    this.irisR = r; this.irisMaxR = maxR;
    const g = this.travelIris;
    g.clear();
    if (frac >= 1) return;
    const OUTER = maxR + 3000;
    const SEG = 72;
    g.fillStyle(0x000000, 1);
    for (let i = 0; i < SEG; i++) {
      const a0 = (i / SEG) * Math.PI * 2, a1 = ((i + 1) / SEG) * Math.PI * 2;
      const ix0 = cx + Math.cos(a0) * r, iy0 = cy + Math.sin(a0) * r;
      const ix1 = cx + Math.cos(a1) * r, iy1 = cy + Math.sin(a1) * r;
      const ox0 = cx + Math.cos(a0) * OUTER, oy0 = cy + Math.sin(a0) * OUTER;
      const ox1 = cx + Math.cos(a1) * OUTER, oy1 = cy + Math.sin(a1) * OUTER;
      g.fillTriangle(ix0, iy0, ox0, oy0, ox1, oy1);
      g.fillTriangle(ix0, iy0, ox1, oy1, ix1, iy1);
    }
  }
  playTravelOut(onDone, tapeS) {
    // Remember the camera-buffer offset so arrival keeps the same
    // lean: the destination tape then leans the same way and the
    // descend visibly follows it instead of snapping vertical.
    this.travelBufOff = (this.rs ?? 0) - (this.phiPx ?? this.rs ?? 0);
    this.char.setAlpha(1);
    this.char.list.forEach(c => { if (c.setAlpha) c.setAlpha(1); });
    this.travelIris.clear(); this.irisR = null;
    this.travelAnim = { mode: 'out', phase: 'climb', t: 0, onDone, tapeS };
  }
  playTravelIn(onDone, tapeS, hold = 1.0) {
    if (this.travelBufOff) this.phiPx = this.rs - this.travelBufOff;
    // Start fully closed (screen-centre iris) so the destination
    // never flashes before the iris-in phase opens it (§133).
    // §151: stay closed for `hold` seconds (the remainder of the
    // 1.0s wait that started together with the planet load).
    const cam = this.cameras.main;
    this.drawIris(cam.scrollX + cam.width / 2, cam.scrollY + cam.height / 2, 0);
    this.travelAnim = { mode: 'in', phase: 'hold', t: 0, onDone, tapeS, hold };
  }
  playSound() { /* audio removed with the painted resource purge; toggle state kept harmless */ }

  // ---------- battle mode + bridge.arena ----------
  makeBattleHud() {
    this.hud = this.add.container(0, 0).setDepth(25).setVisible(false);
    this.hudTrack = this.add.image(0, 0, 'fx-health-track').setOrigin(0);
    this.hudLag = this.add.image(0, 0, 'fx-health-lag').setOrigin(0);
    this.hudFill = this.add.image(0, 0, 'fx-health-fill').setOrigin(0);
    this.hudElement = this.add.image(0, 0, 'el-water');
    this.hudName = this.add.text(0, 0, '', {
      fontFamily: 'sans-serif', fontSize: '15px', fontStyle: 'bold', color: '#fff1c9', stroke: '#243640', strokeThickness: 2,
    }).setOrigin(0.5, 1);
    this.hud.add([this.hudTrack, this.hudLag, this.hudFill, this.hudElement, this.hudName]);
    this.meter = { fill: 1, lag: 1 };
  }
  enterBattle(foe) {
    const obj = (this.foeObjs && this.foeObjs.get(foe.id)) ||
      (this.residentObjs ? this.residentObjs.get(foe.id) : null);
    // The foe sprite normally lives in the rotating world container;
    // battle positions it in screen space, so lift it to the scene
    // root for the duration (exitBattle puts it back).
    if (obj) {
      this.worldC.remove(obj.spr);
      this.add.existing(obj.spr);
      obj.spr.setDepth(2);
    }
    // Battle staging (§48, user order): the background stays the
    // CURRENT field frame; the PLAYER is repositioned LEFT on the rim
    // and the FOE RIGHT, both grounded, ±GAP around the battle point.
    // The camera rotation snaps to centre the battle point — the swap
    // happens under the transition curtain.
    const GAP = 150; // §134: keep big foes (대 211 wide) on-screen in portrait
    this.phiPx = (this.rs === null || this.rs === undefined) ? state.s : this.rs;
    this.battleMode = {
      foe, obj, centerS: state.s, heroS: state.s - GAP, sPx: state.s + GAP,
      fx: { dx: 0, dy: 0, alpha: 1 }, acting: false,
    };
    this.meter = { fill: foe.hp, lag: foe.hp };
    this.hud.setVisible(true);
    this.hudName.setText(`Lv.${foe.level}  ${foe.name}`);
    this.hudElement.setTexture('el-' + foe.element);
    this.drawMeter();
    return Promise.resolve();
  }
  exitBattle() {
    this.clearFoeCue();
    this.clearFoeGuard();
    this.clearCast();
    this.cleanupResultFx();   // §91 safety: no result object outlives battle
    if (this.battleMode?.obj) {
      const spr = this.battleMode.obj.spr;
      spr.setAlpha(1);
      this.worldC.add(spr); // back into the rotating world (see enterBattle)
    }
    this.battleMode = null;
    this.hud.setVisible(false);
  }
  foeScreen() {
    const bm = this.battleMode;
    const p = this.polar(bm.sPx, this.rAt(bm.sPx));
    const foeH = bm.obj ? (bm.obj.h ?? bm.obj.spr.height) : 145;
    return { x: p.x + bm.fx.dx, y: p.y + bm.fx.dy, top: p.y - foeH };
  }
  heroScreen() {
    const top = this.char.y - (state.appearance === 'eraser' ? 155 : 170);
    return { x: this.char.x, y: this.char.y, top };
  }
  // §83 ADD (user order): floating skill name/icon anchors to the
  // FINAL equipped top — a worn hat's actual top when it rises above
  // the bare-head anchor, otherwise the bare-head top exactly as now.
  heroEquippedTop() {
    const { top } = this.heroScreen();
    if (!this.equipHatSpr?.visible || !this.equipHatFam) return top;
    return Math.min(top, this.equipHatSpr.getBounds().top);
  }
  drawMeter() {
    if (!this.battleMode) return;
    const foe = this.battleMode.foe;
    const fp = this.foeScreen();
    const x = fp.x - 26, y = fp.top - 34;
    this.hudName.setPosition(fp.x, y - 2);
    const part = (img, value) => {
      img.setPosition(x + 3, y + 5);
      img.setVisible(value > 0);
      img.setCrop(0, 0, img.width * Phaser.Math.Clamp(value / foe.hp, 0, 1), img.height);
    };
    this.hudTrack.setPosition(x, y);
    this.hudFill.setTexture(this.meter.fill > foe.hp * .3 ? 'fx-health-fill' : 'fx-health-danger');
    part(this.hudLag, this.meter.lag > this.meter.fill ? this.meter.lag : 0);
    part(this.hudFill, this.meter.fill);
    this.hudElement.setPosition(x + 62, y + 9);
    // §171: boss element icon follows the rotating element.
    if (typeof battle !== 'undefined' && battle?.foe === foe)
      this.hudElement.setTexture('el-' + currentFoeElement(battle));
  }
  updateBattleHud() { this.drawMeter(); }
  arenaCall(name, ...args) { const m = this['a_' + name]; return m ? m.apply(this, args) : Promise.resolve(); }
  tw(config) { return new Promise(resolve => this.tweens.add({ ...config, onComplete: resolve })); }
  bFloat(x, y, value, color = '#fff0ac', scale = 1) {
    const label = this.add.text(x, y, value, {
      fontFamily: 'sans-serif', color, fontSize: `${Math.round(19 * scale)}px`, fontStyle: 'bold', stroke: '#27313e', strokeThickness: Math.round(4 * scale),
    }).setOrigin(0.5).setDepth(45);
    this.tw({ targets: label, y: y - 26, alpha: 0, delay: 340, duration: 490 }).then(() => label.destroy());
  }
  burstAt(x, y, style, amount) {
    const art = { math: 'fx-burst-fire', english: 'fx-burst-water', japanese: 'fx-burst-leaf', guard: 'fx-burst-guard' }[style] || 'fx-hit';
    const impact = this.add.image(x, y, art).setDepth(42);
    this.tw({ targets: impact, alpha: 0, duration: 330, ease: 'Quad.easeOut' }).then(() => impact.destroy());
    if (this.fxStar) {
      const tint = { math: 0xff9267, english: 0x70c8fc, japanese: 0xa5e487, guard: 0xa8fff4 }[style] ?? 0xffe066;
      this.fxStar.setParticleTint(tint);
      // §49: star count ~2× the §48 rate (cap 20).
      this.fxStar.explode(Math.min(20, 8 + Math.round(amount * 2 / 3)), x, y);
      // §49: + a 12-dot ring around the burst (20 + 12 = 32 ≤ cap).
      if (this.fxRing) { this.fxRing.setParticleTint(tint); this.fxRing.explode(12, x, y); }
    }
    const pic = style === 'english' ? 'fx-droplet' : style === 'japanese' ? 'fx-leaf' : 'fx-spark';
    for (let i = 0; i < amount; i++) {
      const angle = i * Math.PI * 2 / amount + Math.random() * .25;
      const distance = 13 + Math.random() * 39;
      const particle = this.add.image(x, y, pic).setDepth(42).setRotation(angle);
      this.tw({ targets: particle, x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance,
        angle: particle.angle + 60, alpha: 0, duration: 250 + (i % 5) * 48, ease: 'Cubic.easeOut' }).then(() => particle.destroy());
    }
  }
  // Magic orb (§48, user order): an element-coloured orb flies ALONG
  // THE PLANET'S SURFACE ARC from attacker to defender — its path is
  // polar(s, surfR + hover), so it hugs the ground curve (bulging a
  // little mid-flight), trailing element-coloured doodle dots.
  async projectileFx(fromPt, toPt, style, fromEnemy, variant, arcS) {
    const bm = this.battleMode;
    const el = fromEnemy ? bm?.foe.element : SUBJECTS[style]?.element;
    const tint = { fire: 0xff9267, water: 0x70c8fc, grass: 0xa5e487 }[el] ?? 0xffe066;
    const orb = this.add.image(fromPt.x, fromPt.y, 'fx-orb').setDepth(43).setTint(tint);
    if (this.fxTrail) {
      this.fxTrail.setParticleTint(tint);
      this.fxTrail.startFollow(orb);
      this.fxTrail.start();
    }
    if (this.fxTrailSpark) {
      this.fxTrailSpark.setParticleTint(tint);
      this.fxTrailSpark.startFollow(orb);
      this.fxTrailSpark.start();
    }
    if (arcS) {
      const st = { k: 0 };
      await this.tw({ targets: st, k: 1, duration: 470, ease: 'Sine.easeInOut', onUpdate: () => {
        const s = arcS.s0 + (arcS.s1 - arcS.s0) * st.k;
        const p = this.polar(s, surfR() + 56 + Math.sin(st.k * Math.PI) * 30);
        orb.setPosition(p.x, p.y);
      } });
    } else {
      await this.tw({ targets: orb, x: toPt.x, y: toPt.y, duration: 250, ease: 'Cubic.easeIn' });
    }
    if (this.fxTrail) { this.fxTrail.stop(); this.fxTrail.stopFollow(); }
    if (this.fxTrailSpark) { this.fxTrailSpark.stop(); this.fxTrailSpark.stopFollow(); }
    orb.destroy();
  }
  // §52: the glam layer over a crit/weak impact — deliberately bigger
  // than burstAt's capped star count. Crit = gold; weakness = the
  // striking subject's element colour, as an explosion (stars + ring).
  glamBurstAt(x, y, style, critical) {
    if (critical) {
      if (this.fxStar) { this.fxStar.setParticleTint(0xffd34d); this.fxStar.explode(24, x, y); }
      if (this.fxRing) { this.fxRing.setParticleTint(0xffd34d); this.fxRing.explode(12, x, y); }
      if (this.fxSpark) { this.fxSpark.setParticleTint(0xffe066); this.fxSpark.explode(16, x, y); }
    } else {
      const tint = { math: 0xff9267, english: 0x70c8fc, japanese: 0xa5e487 }[style] ?? 0xa8fff4;
      if (this.fxStar) { this.fxStar.setParticleTint(tint); this.fxStar.explode(20, x, y); }
      if (this.fxRing) { this.fxRing.setParticleTint(tint); this.fxRing.explode(16, x, y); }
      if (this.fxSpark) { this.fxSpark.setParticleTint(0xffffff); this.fxSpark.explode(10, x, y); }
    }
  }
  foePoint() { const f = this.foeScreen(); return { x: f.x, y: f.y - 60 }; }   // §49: aim height scales with the foe (80 × 0.75 at the 180×87 size)
  heroPoint() { const h = this.heroScreen(); return { x: h.x, y: h.y - 95 }; }

  async a_strike({ fromEnemy = false, subject = 'math', amount, weak = false, critical = false, gearBonus = 0, instant = false,
    enemyStyle = 'hit', projectile, charged = false, quake = 0, braced = false }) {
    if (!this.battleMode) return;
    const bm = this.battleMode;
    const style = fromEnemy ? enemyStyle : subject;
    const fromPt = fromEnemy ? this.foePoint() : this.heroPoint();
    const toPt = fromEnemy ? this.heroPoint() : this.foePoint();
    if (fromEnemy && charged) this.clearFoeCue();
    bm.acting = fromEnemy;
    if (!fromEnemy) {
      // §65: start the phased sword-swing timeline in rigUpdate
      // (anticipation 120 ms + accelerating sweep 160 ms). The ring
      // cue below runs exactly that long (280 ms), so the orb
      // launches as the sweep completes — impact — and everything
      // downstream (projectile, burst, floater) keeps its timing.
      this.atkStart = this.time.now;
      const ring = this.add.image(fromPt.x, fromPt.y, style === 'english' ? 'fx-ripple' : 'fx-ring').setDepth(41).setAlpha(0.84);
      await this.tw({ targets: ring, alpha: 0, duration: 280, ease: 'Quad.easeIn' });
      ring.destroy();
    } else {
      this.burstAt(fromPt.x, fromPt.y, style, 8);
      // §100: release the guard-chance windup pose into the slam —
      // the pullback lunges forward and the opened arm slams shut,
      // then settles back to rest (explicit two-step, no yoyo back
      // to the wound-up angle).
      this.foeWindup = false;
      this.tweens.killTweensOf(bm.fx);
      this.tweens.add({ targets: bm.fx, dx: 0, duration: 110, ease: 'Quad.easeIn' });
      // The stapler foe SLAMS its arm shut as it attacks (딸깍).
      if (bm.obj?.arm) {
        this.tweens.killTweensOf(bm.obj.arm);
        this.tweens.add({ targets: bm.obj.arm, rotation: bm.obj.clickRad, duration: 110, ease: 'Quad.easeIn' });
        this.tweens.add({ targets: bm.obj.arm, rotation: 0, delay: 110, duration: 150, ease: 'Quad.easeOut' });
        // §49 ADD: when the slam lands, click sparks burst from the
        // MOUTH (front jaw), not the hinge — same anchor as the
        // patrol click, taken in container space (canvas (160,70) →
        // local (+FOE_MOUTH_DX, −FOE_MOUTH_DY)) so the container's
        // world matrix handles rotation/flip/fx offsets.
        if (this.fxSpark) this.time.delayedCall(110, () => {
          if (!this.battleMode || !bm.obj?.spr) return;
          const mp = bm.obj.spr.getWorldTransformMatrix().transformPoint(FOE_MOUTH_DX, -FOE_MOUTH_DY, { x: 0, y: 0 });
          this.fxSpark.setParticleTint(0xffe9a3);
          this.fxSpark.explode(5, mp.x, mp.y);
        });
      }
    }
    // §185 (user order): 슝 — magic orb launch/travel whoosh as the
    // orb leaves; 팡 — magic pop burst the moment it lands. Player
    // attack only (enemy keeps enemy-attack/hurt).
    if (!fromEnemy) bridge.sound('orb-launch');
    await this.projectileFx(fromPt, toPt, style, fromEnemy, projectile,
      { s0: fromEnemy ? bm.sPx : bm.heroS, s1: fromEnemy ? bm.heroS : bm.sPx });
    if (!fromEnemy) bridge.sound(braced ? 'guard' : (weak || critical || instant) ? 'hit-big' : 'hit');
    const major = instant || critical || quake > 0;
    if (fromEnemy && quake && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.cameras.main.shake(155, quake, true);
    }
    // §52 (user order): critical & weakness hits are FELT, not read —
    // screen shake + a glamorous burst at impact (crit = gold stars,
    // weakness = element-coloured explosion), on top of the normal
    // burst. The matching word callouts are removed from the notes.
    const glam = critical || weak;
    if (glam && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.cameras.main.shake(critical ? 230 : 180, critical ? 0.012 : 0.008, true);
    }
    this.burstAt(toPt.x, toPt.y, style, major ? 35 : weak ? 27 : 18);
    if (glam) this.glamBurstAt(toPt.x, toPt.y, style, critical);
    if (braced) { // §174: the hit lands on the foe's barrier ring
      this.burstAt(toPt.x, toPt.y, 'guard', 28);
      this.guardRingFx(toPt.x, toPt.y);
      this.clearFoeGuard(true);
    }
    await wait(major ? 104 : weak ? 78 : 56);
    const recoil = (major ? 9 : weak ? 7 : 5) * (fromEnemy ? -1 : 1);
    if (fromEnemy) {
      await this.tw({ targets: this.charFx, dx: recoil, alpha: 1, duration: 100, yoyo: true });
      this.charFx.dx = 0;
    } else {
      await this.tw({ targets: bm.fx, dx: recoil, duration: 100, yoyo: true });
      bm.fx.dx = 0;
    }
    // §53 (user order): the damage FLOATER carries the weakness/crit
    // signal (no word callouts) — weak hits float ~1.4x in the
    // striking element's colour; crits float gold and larger;
    // weak+crit floats gold at the largest size. Normal hits keep
    // the original colour chain and size.
    const floatScale = critical && weak ? 1.8 : critical ? 1.5 : weak ? 1.4 : 1;
    this.bFloat(toPt.x, toPt.y - 20, instant ? 'いちげき！' : `−${amount}`,
      critical ? '#ffde91' : weak ? (ELEMENTS[SUBJECTS[subject]?.element]?.accent ?? '#a8fff4') : gearBonus ? '#bcf4db' : fromEnemy ? '#ffc1a3' : '#fff0a0',
      floatScale);
    // §163: hold until the damage number has been readable
    // (floater: 340ms solid + 490ms fade) — the strike does not
    // resolve, and the other side does not act, while the number
    // is still up.
    await wait(600);
    bm.acting = false;
  }
  a_showEnemyHp(hp) {
    if (!this.battleMode) return Promise.resolve();
    const damaged = hp < this.meter.fill;
    this.tweens.killTweensOf(this.meter);
    if (!damaged) this.meter.lag = hp;
    this.tweens.add({ targets: this.meter, fill: hp, duration: 178, ease: 'Quad.easeOut', onUpdate: () => this.drawMeter() });
    if (damaged) this.tweens.add({ targets: this.meter, lag: hp, delay: 165, duration: 275, ease: 'Cubic.easeOut', onUpdate: () => this.drawMeter() });
    return Promise.resolve();
  }
  async a_prepareFoe(tint) {
    if (!this.battleMode) return;
    this.clearFoeCue();
    const f = this.foePoint();
    // Charge cue (§50, user order): PARTICLES ONLY — a Phaser emitter
    // streams sparks INWARD into the foe for as long as the charged
    // state lasts. moveTo solves each particle's velocity so it
    // arrives at the foe point exactly at the end of its life: the
    // stream converges, which reads instantly as "모으기". Replaces
    // the old ring + orbiting-spark sprite rig and the foe body tint
    // (the charge colour now lives in the particles — tint arg).
    // COORDS (measured in probe51-snap/iso): in Phaser 3.60 a
    // particle's x/y are LOCAL to its emitter, and rendering applies
    // the emitter transform on top. So this emitter sits at (0,0) —
    // local == world — and BOTH the ring zone and the moveTo target
    // are given in world coords around the foe point. (An emitter
    // placed at the foe with world-coord zone points double-offsets
    // the stream off-screen.)
    const ringZone = { getRandomPoint: point => {
      const a = Math.random() * Math.PI * 2;
      const r = 42 + Math.random() * 16;
      point.x = f.x + Math.cos(a) * r;
      point.y = f.y + Math.sin(a) * r * 0.78;
      return point;
    } };
    // Texture/legibility (measured in probe51-iso/iso2): 'p-spark'
    // is a thin brown OUTLINE glyph — tinted, it vanishes into the
    // paper. The stream uses the SOLID 'p-dot' at a larger scale so
    // the telegraph actually reads on stage.
    this.fxCharge = this.add.particles(0, 0, 'p-dot', {
      emitZone: { type: 'random', source: ringZone },
      moveToX: f.x, moveToY: f.y,
      lifespan: { min: 400, max: 580 },
      alpha: { start: 1, end: 0 },
      scale: { start: 1.1, end: 0 },
      frequency: 34, quantity: 1,
    }).setDepth(24);
    this.fxCharge.setParticleTint(tint);
    await wait(360);
  }
  clearFoeCue() {
    // §50: the charge cue is a single emitter now — destroying it
    // stops the stream and frees its particles. No tint restore:
    // the foe body is never tinted anymore.
    if (this.fxCharge) { this.fxCharge.destroy(); this.fxCharge = null; }
  }
  async a_recoverFoe(amount) {
    if (!this.battleMode) return;
    const f = this.foePoint();
    this.burstAt(f.x, f.y, 'japanese', 24);
    this.bFloat(f.x, f.y - 24, `＋${amount}`, '#d8ffb2');
    // §163: same floater hold as a_strike — the heal number is
    // read before HP is restored and the turn passes back.
    await wait(650);
  }
  // §100 (user order): guard-chance windup — the foe visibly winds
  // up WITH the enemy action message (arm opens, body pulls back
  // away from the hero) and holds the pose through the message
  // beat and the defense quiz. The pose releases into the slam
  // when the strike actually runs (a_strike / a_guard).
  a_windupFoe() {
    if (!this.battleMode) return Promise.resolve();
    const bm = this.battleMode;
    this.foeWindup = true;   // probe/verify handle
    if (bm.obj?.arm) {
      this.tweens.killTweensOf(bm.obj.arm);
      this.tweens.add({ targets: bm.obj.arm, rotation: -bm.obj.clickRad * 0.9, duration: 260, ease: 'Sine.easeOut' });
    }
    this.tweens.killTweensOf(bm.fx);
    this.tweens.add({ targets: bm.fx, dx: 9, duration: 260, ease: 'Sine.easeOut' });
    const fp = this.foePoint();
    this.burstAt(fp.x, fp.y, 'hit', 6);
    return Promise.resolve();
  }
  a_cueGuard() {
    // §52: particles, not the old fx-barrier sprite shimmer — a small
    // shield-blue spark puff over the hero as the guard cue.
    const h = this.heroPoint();
    if (this.fxSpark) {
      this.fxSpark.setParticleTint(0x9be8f5);
      this.fxSpark.explode(10, h.x, h.y);
    }
    return Promise.resolve();
  }
  // §52 guard success particles (shield-blue ring + burst). §86 ADD
  // (user order): the particle ring alone did not read as a shield,
  // so a_guard ALSO pops the light-blue doodle barrier ring around
  // the hero — particles stay as the impact celebration.
  guardRingFx(x, y) {
    if (this.fxRing) { this.fxRing.setParticleTint(0x9be8f5); this.fxRing.explode(18, x, y); }
    if (this.fxStar) { this.fxStar.setParticleTint(0xa8fff4); this.fxStar.explode(14, x, y); }
    if (this.fxSpark) { this.fxSpark.setParticleTint(0xbdf7ff); this.fxSpark.explode(12, x, y); }
  }
  // §174 (user order): enemy まもる shows the SAME shield/barrier
  // visual as the player's guard chance — the light-blue doodle
  // barrier ring pops in around the foe and stays up while braced,
  // until the player's hit lands on it (a_strike braced) or battle ends.
  async a_guardFoe() {
    if (!this.battleMode) return;
    this.clearFoeGuard();
    const f = this.foePoint();
    const shield = this.add.image(f.x, f.y, 'fx-barrier')
      .setDepth(43).setAlpha(0).setScale(0.55); // §189 rollback: barrier scale pop-in
    this.foeGuardShield = shield;   // probe/verify handle
    this.guardRingFx(f.x, f.y);
    await this.tw({ targets: shield, alpha: 0.95, scaleX: 0.9, scaleY: 0.9, duration: 180, ease: 'Back.easeOut' });
  }
  clearFoeGuard(fade = false) {
    const shield = this.foeGuardShield;
    if (!shield) return;
    this.foeGuardShield = null;
    if (fade) this.tw({ targets: shield, alpha: 0, scaleX: 1.05, scaleY: 1.05, duration: 340, ease: 'Sine.easeIn' })
      .then(() => shield.destroy());
    else shield.destroy();
  }
  async a_guardLabel(success) {
    const h = this.heroScreen();
    const label = this.add.text(h.x, h.top - 6, success ? 'ガードせいこう！' : 'ガードしっぱい！', {
      fontFamily: 'sans-serif', fontSize: '15px', fontStyle: 'bold', color: success ? '#c7fbff' : '#ffca9f',
      stroke: success ? '#1d3547' : '#462638', strokeThickness: 3,
    }).setOrigin(0.5, 1).setDepth(46);
    await this.tw({ targets: label, y: label.y - 18, alpha: 0, duration: TUNING.defenseResultMs, ease: 'Sine.easeOut' });
    label.destroy();
  }
  async a_guard(onBlock, incoming = {}) {
    if (!this.battleMode) return;
    const caption = this.a_guardLabel(true);
    const hp0 = this.heroPoint();
    const hero = this.heroScreen();
    // §86 ADD (user order): restore the clear light-blue shield
    // around the player on guard success — the §52 particle ring
    // alone read as sparkles, not a barrier. The doodle ring pops
    // in around the hero BEFORE the orb arrives, the orb strikes
    // the ring's edge, then the ring fades after the block.
    const center = { x: hero.x, y: hero.y - 82 };
    const radius = 96;   // ring edge (216 sprite, band inside ~108)
    const shield = this.add.image(center.x, center.y, 'fx-barrier')
      .setDepth(43).setAlpha(0).setScale(0.6); // §189 rollback: barrier scale pop-in
    this.guardShield = shield;   // probe/verify handle
    await this.tw({ targets: shield, alpha: 0.95, scaleX: 1, scaleY: 1, duration: 180, ease: 'Back.easeOut' });
    if (incoming.charged) this.clearFoeCue();
    this.battleMode.acting = true;
    const fp = this.foePoint();
    // §100: release the windup pose into the slam (same as a_strike).
    this.foeWindup = false;
    this.tweens.killTweensOf(this.battleMode.fx);
    this.tweens.add({ targets: this.battleMode.fx, dx: 0, duration: 110, ease: 'Quad.easeIn' });
    if (this.battleMode.obj?.arm) {
      const arm = this.battleMode.obj.arm;
      this.tweens.killTweensOf(arm);
      this.tweens.add({ targets: arm, rotation: this.battleMode.obj.clickRad, duration: 110, ease: 'Quad.easeIn' });
      this.tweens.add({ targets: arm, rotation: 0, delay: 110, duration: 150, ease: 'Quad.easeOut' });
    }
    this.burstAt(fp.x, fp.y, incoming.style || 'hit', 8);
    const dx = fp.x - center.x, dy = fp.y - center.y;
    const k = radius / Math.max(radius, Math.hypot(dx, dy));
    const impact = { x: center.x + dx * k, y: center.y + dy * k };
    await this.projectileFx(fp, impact, incoming.style || 'hit', true, incoming.projectile,
      { s0: this.battleMode.sPx, s1: this.battleMode.heroS + 46 });
    this.burstAt(impact.x, impact.y, 'guard', 28);
    this.guardRingFx(center.x, center.y);
    this.bFloat(hp0.x, hp0.y - 20, '0', '#b7f9eb');
    onBlock();
    await Promise.all([caption,
      this.tw({ targets: shield, alpha: 0, scaleX: 1.18, scaleY: 1.18, duration: 340, ease: 'Sine.easeIn' })]);
    await wait(150);   // §163: let the 「0」 floater finish before the turn passes back
    shield.destroy();
    if (this.guardShield === shield) this.guardShield = null;
    this.battleMode.acting = false;
  }
  async a_heal(amount, critical = false, gearBonus = 0) {
    const h = this.heroPoint();
    this.burstAt(h.x, h.y, 'guard', critical ? 34 : 20);
    if (this.fxSpark) {
      this.fxSpark.setParticleTint(0xc9ffa8);
      this.fxSpark.explode(critical ? 24 : 17, h.x, h.y - 12);   // §49: heal sparkles ×1.5 (was 16/11)
    }
    this.bFloat(h.x, h.y - 26, `＋${amount}`, '#d7ffab');
    // A soft orb circles the player once, rising (§48 heal staging).
    const orb = this.add.image(h.x, h.y, 'fx-orb').setDepth(43).setTint(0xaef29a);
    const st = { k: 0 };
    await Promise.all([
      this.tw({ targets: st, k: 1, duration: 520, onUpdate: () => {
        const a = -Math.PI / 2 + st.k * Math.PI * 2;
        orb.setPosition(h.x + Math.cos(a) * 42, h.y - 18 + Math.sin(a) * 30 - st.k * 30);
      } }),
      this.tw({ targets: this.char, alpha: 0.72, duration: 180, yoyo: true }),
    ]);
    orb.destroy();
    this.char.setAlpha(1);
  }
  a_showSkillIcon(id) {
    const h = this.heroScreen();
    const icn = this.add.image(h.x, this.heroEquippedTop() - 8, `wicon-skill-${id}`).setDepth(46).setAlpha(0.75);
    this.tw({ targets: icn, y: icn.y - 12, alpha: 1, duration: 200, ease: 'Back.easeOut' })
      .then(() => this.tw({ targets: icn, alpha: 0, delay: 210, duration: 240, ease: 'Sine.easeIn' }))
      .then(() => icn.destroy());
    return Promise.resolve();
  }
  // Casting state (§51, user order): while a skill's quiz is open,
  // the skill NAME floats over the hero's head and element-coloured
  // particles converge/glow around the player — the §50 charge-cue
  // recipe (emitter at (0,0), ring zone, moveTo convergence, p-dot)
  // mirrored onto the hero. endCast resolves it: correct answers
  // flow into the strike, wrong answers fizzle (grey scatter).
  a_beginCast({ name, tint }) {
    this.clearCast();
    if (!this.battleMode) return Promise.resolve();
    const h = this.heroScreen();
    const hp = this.heroPoint();
    const label = this.add.text(h.x, this.heroEquippedTop() - 10, name, {
      fontFamily: 'sans-serif', fontSize: '17px', fontStyle: 'bold', color: '#fff3cf',
      stroke: '#243640', strokeThickness: 3,
    }).setOrigin(0.5, 1).setDepth(46).setAlpha(0);
    this.castLabel = label;
    this.tweens.add({ targets: label, alpha: 1, y: label.y - 6, duration: 180, ease: 'Back.easeOut' });
    const ringZone = { getRandomPoint: point => {
      const a = Math.random() * Math.PI * 2;
      const r = 48 + Math.random() * 18;
      point.x = hp.x + Math.cos(a) * r;
      point.y = hp.y + Math.sin(a) * r * 0.8;
      return point;
    } };
    this.fxCast = this.add.particles(0, 0, 'p-dot', {
      emitZone: { type: 'random', source: ringZone },
      moveToX: hp.x, moveToY: hp.y,
      lifespan: { min: 420, max: 620 },
      alpha: { start: 1, end: 0 },
      scale: { start: 1.05, end: 0 },
      frequency: 30, quantity: 1,
    }).setDepth(24);
    this.fxCast.setParticleTint(tint);
    return Promise.resolve();
  }
  a_endCast(fizzle = false) {
    if (fizzle && this.fxSpark && this.battleMode) {
      const hp = this.heroPoint();
      this.fxSpark.setParticleTint(0x9aa5ad);
      this.fxSpark.explode(10, hp.x, hp.y);
    }
    this.clearCast(fizzle);
    return Promise.resolve();
  }
  clearCast(fizzle = false) {
    if (this.fxCast) { this.fxCast.destroy(); this.fxCast = null; }
    if (this.castLabel) {
      const label = this.castLabel;
      this.castLabel = null;
      this.tweens.killTweensOf(label);
      this.tweens.add({ targets: label, alpha: 0, y: label.y + (fizzle ? 9 : -4), duration: 150,
        onComplete: () => label.destroy() });
    }
  }
  // ---- §94 battle-result presentation (user spec) ----
  // The game view carries ONLY the result title — win: drawn WIN!
  // lettering (§96) with confetti fluttering down around it and
  // the hero jumping-banzai looping for the whole result (§95);
  // lose: darken + drawn LOSE... lettering + hero slump held.
  // Detail lines live in
  // the panel (controller runBattleResult reveals them one by
  // one, then the next arrow (▶); tap after the arrow exits, tap
  // during the reveal fast-forwards — a_snapResult lands the
  // title at its final state).
  resultWait(ms) {
    return new Promise(resolve => {
      const t0 = performance.now();
      const tick = () => {
        if (this.resultSkip || performance.now() - t0 >= ms) resolve();
        else setTimeout(tick, 30);
      };
      tick();
    });
  }
  a_snapResult() {
    this.resultSkip = true;
    for (const o of this.resultObjs ?? []) {
      this.tweens.killTweensOf(o);
      o.setAlpha(o.getData('finalAlpha') ?? 1);
      o.setScale(o.getData('popScale') ?? 1);
      if (o.getData('finalY') != null) o.setY(o.getData('finalY'));
    }
    if (this.resultKind === 'win' && this.battleMode?.fx) {
      this.tweens.killTweensOf(this.battleMode.fx);
      this.battleMode.fx.alpha = 0.03;
      this.battleMode.fx.dy = 8;
    }
    if (this.resultKind === 'lose') {
      // §189 rollback: slump squash + sink restored.
      if (this.char) { this.tweens.killTweensOf(this.char); this.char.setScale(1, 0.9); }
      if (this.charFx) { this.tweens.killTweensOf(this.charFx); this.charFx.dy = 10; }
    }
    return Promise.resolve();
  }
  a_endResult() {
    this.resultBeat = 'done';
    this.cleanupResultFx();
    return Promise.resolve();
  }
  resultObj(obj) { (this.resultObjs ??= []).push(obj); return obj; }
  cleanupResultFx() {
    for (const t of this.resultTimers ?? []) t.remove();
    this.resultTimers = [];
    for (const t of this.resultTweens ?? []) t.destroy();
    this.resultTweens = [];
    for (const o of this.resultConfetti ?? []) { this.tweens.killTweensOf(o); o.destroy(); }
    this.resultConfetti = [];
    for (const o of this.resultObjs ?? []) { this.tweens.killTweensOf(o); o.destroy(); }
    this.resultObjs = [];
    this.resultFx = null;
    this.atkStart = null;
    this.banzaiStart = null;
    this.sulkStart = null;
    this.foeWindup = false;
    if (this.battleMode?.obj?.arm) {
      this.tweens.killTweensOf(this.battleMode.obj.arm);
      this.battleMode.obj.arm.setRotation(0);
    }
    if (this.battleMode?.fx) {
      this.tweens.killTweensOf(this.battleMode.fx);
      this.battleMode.fx.dx = 0;
    }
    if (this.charFx) { this.tweens.killTweensOf(this.charFx); this.charFx.dy = 0; }
    if (this.char) { this.tweens.killTweensOf(this.char); this.char.setScale(1); }
  }
  // §96: drawn WIN!/LOSE... lettering with a very subtle soft
  // shadow copy behind it so the pale crayon separates from the
  // paper background (no panel, no starburst — doodle look kept).
  resultLettering(cx, y, key, width) {
    // §189 rollback: lettering scale-pops in.
    const scale = width / 920;
    const shadow = this.resultObj(this.add.image(cx + 3, y + 17, key)
      .setDepth(46).setTint(0x5a4632).setScale(scale * 0.6).setAlpha(0));
    shadow.setData('popScale', scale);
    shadow.setData('finalY', y + 7);
    shadow.setData('finalAlpha', 0.16);
    const title = this.resultObj(this.add.image(cx, y + 10, key)
      .setDepth(47).setScale(scale * 0.6).setAlpha(0));
    title.setData('popScale', scale);
    title.setData('finalY', y);
    this.resultFx.shadow = shadow;
    this.resultFx.title = title;
    return { shadow, title };
  }
  resultPop(obj, ms = 300) {
    if (this.resultSkip) {
      obj.setScale(obj.getData('popScale') ?? 1).setAlpha(obj.getData('finalAlpha') ?? 1);
      if (obj.getData('finalY') != null) obj.setY(obj.getData('finalY'));
      return Promise.resolve();
    }
    return Promise.race([
      this.tw({ targets: obj, y: obj.getData('finalY') ?? obj.y, alpha: obj.getData('finalAlpha') ?? 1, scaleX: obj.getData('popScale') ?? 1, scaleY: obj.getData('popScale') ?? 1, duration: ms, ease: 'Back.easeOut' }),
      this.resultWait(ms + 60),
    ]);
  }
  // Looping celebration for the whole win result (§94/§96):
  // confetti pieces flutter gently DOWN from around the WIN!
  // lettering — slow fall, side sway, paper-flip rotation, no
  // burst/pop — looping until the result ends; hero keeps
  // jumping banzai (§95).
  startResultLoops(cx, titleW, titleY) {
    this.resultTimers = [];
    this.resultTweens = [];
    this.resultConfetti = [];
    this.resultFx.cycles = 0;
    const palette = [0xff8fab, 0x70c8fc, 0xffd166, 0xa5e487, 0xc3a6ff];
    const topY = titleY - 80;
    const bottomY = 650;
    const N = 42;
    for (let i = 0; i < N; i++) {
      const piece = this.add.image(0, 0, 'p-confetti')
        .setDepth(45).setTint(palette[i % palette.length]);
      const baseScale = 0.65 + Math.random() * 0.55;
      piece.setScale(baseScale);
      piece.rotation = Math.random() * Math.PI * 2;
      piece.setData('baseX', cx + (Math.random() * 2 - 1) * titleW * 0.54);
      const swayAmp = 16 + Math.random() * 26;
      const fallMs = 3000 + Math.random() * 2000;
      const startY = topY + Math.random() * 60;
      // Pre-scatter through the fall so the sky is already full of
      // drifting pieces when the title lands (no opening burst).
      const progress = Math.random();
      piece.setPosition(piece.getData('baseX'), startY + (bottomY - startY) * progress);
      this.resultConfetti.push(piece);
      // Side sway (sine yoyo around the piece's column).
      const sway = { v: -1 + Math.random() * 2 };
      this.resultTweens.push(this.tweens.add({
        targets: sway, v: sway.v > 0 ? -1 : 1,
        duration: 700 + Math.random() * 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
        onUpdate: () => { piece.x = piece.getData('baseX') + sway.v * swayAmp; },
      }));
      // §189 rollback: scaleX paper-flip restored.
      this.resultTweens.push(this.tweens.add({
        targets: piece, scaleX: baseScale * 0.15,
        duration: 480 + Math.random() * 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
      }));
      this.resultTweens.push(this.tweens.add({
        targets: piece, angle: piece.angle + 360,
        duration: 2600 + Math.random() * 2200, repeat: -1, ease: 'Linear',
      }));
      // Gentle fall; on landing, respawn up at the lettering.
      const fall = (fromY, dur) => {
        piece.y = fromY;
        this.resultTweens.push(this.tweens.add({
          targets: piece, y: bottomY, duration: dur, ease: 'Linear',
          onUpdate: () => {
            const fadeIn = Math.min(1, Math.max(0, (piece.y - topY) / 70));
            const fadeOut = Math.min(1, Math.max(0, (bottomY - piece.y) / 90));
            piece.setAlpha(0.95 * Math.min(fadeIn, fadeOut));
          },
          onComplete: () => {
            if (!this.resultConfetti?.includes(piece)) return;
            this.resultFx.cycles = (this.resultFx.cycles ?? 0) + 1;
            piece.setData('baseX', cx + (Math.random() * 2 - 1) * titleW * 0.54);
            fall(topY + Math.random() * 60, 3000 + Math.random() * 2000);
          },
        }));
      };
      fall(piece.y, fallMs * (1 - progress));
    }
    this.resultFx.flutter = this.resultConfetti;
    // §95: jumping banzai (both hands up) instead of the swing loop.
    this.banzaiStart = this.time.now;
    this.tw({ targets: this.charFx, dy: -34, duration: 260, yoyo: true, repeat: -1, ease: 'Quad.easeOut' });
  }
  async a_resultWin() {
    if (!this.battleMode) return;
    this.clearFoeCue();
    this.clearFoeGuard();
    // §49 addendum: foe HUD hides in the SAME frame as the burst.
    this.hud.setVisible(false);
    this.resultSkip = false;
    this.resultKind = 'win';
    this.resultObjs = [];
    this.resultFx = {};
    const cam = this.cameras.main;
    const cx = VIEW_W / 2;
    // Foe defeat burst (existing) + foe fades out.
    this.resultBeat = 'burst';
    const f = this.foePoint();
    this.burstAt(f.x, f.y, 'math', 24);
    this.tw({ targets: this.battleMode.fx, alpha: 0.03, dy: 8, duration: 380 });
    await this.resultWait(240);
    // Drawn WIN! lettering — title ONLY in the view (§96).
    this.resultBeat = 'title';
    const bw = Math.min(540, cam.width * 0.96);
    const { shadow, title } = this.resultLettering(cx, 272, 'fx-win', bw);
    await Promise.all([this.resultPop(shadow, 320), this.resultPop(title, 320)]);
    this.resultBeat = 'loop';
    this.startResultLoops(cx, bw, 272);
  }
  async a_resultLose() {
    if (!this.battleMode) return;
    this.clearFoeCue();
    this.hud.setVisible(false);
    this.resultSkip = false;
    this.resultKind = 'lose';
    this.resultObjs = [];
    this.resultTweens = [];
    this.resultFx = {};
    // §97: lose loops for the whole result — hero sulks (rigUpdate
    // pose) while the stapler keeps 딸깍-slamming toward the hero
    // (motion only: no orbs, no damage). Cleaned in cleanupResultFx.
    this.sulkStart = this.time.now;
    if (this.battleMode.obj?.arm) {
      const arm = this.battleMode.obj.arm;
      arm.setRotation(0);
      this.resultTweens.push(this.tweens.add({
        targets: arm, rotation: this.battleMode.obj.clickRad,
        duration: 130, yoyo: true, repeat: -1, repeatDelay: 430,
        ease: 'Quad.easeIn',
      }));
      this.resultTweens.push(this.tweens.add({
        targets: this.battleMode.fx, dx: -12,
        duration: 130, yoyo: true, repeat: -1, repeatDelay: 430,
        ease: 'Quad.easeIn',
      }));
    }
    const cam = this.cameras.main;
    const cx = VIEW_W / 2;
    this.resultBeat = 'lose';
    // Game view darkens over everything but the title.
    const overlay = this.resultObj(this.add.rectangle(cx, VIEW_H / 2, cam.width + 120, cam.height + 120, 0x1c2430, 0)
      .setDepth(40));
    overlay.setData('finalAlpha', 0.48);
    // Drawn LOSE... lettering (§96), no confetti on a loss.
    const bw = Math.min(540, cam.width * 0.96);
    const { shadow, title } = this.resultLettering(cx, 285, 'fx-lose', bw);
    this.resultFx.overlay = overlay;
    // Hero slumps via the sulk PART pose in rigUpdate (body down +
    // tilt, hands droop) + whole-rig squash/sink (§189 rollback).
    if (this.char) this.tw({ targets: this.char, scaleY: 0.9, duration: 460, ease: 'Sine.easeOut' });
    if (this.charFx) this.tw({ targets: this.charFx, dy: 10, duration: 460, ease: 'Sine.easeOut' });
    await Promise.race([
      Promise.all([
        this.tw({ targets: overlay, alpha: 0.48, duration: 460, ease: 'Sine.easeOut' }),
        this.resultPop(shadow, 460),
        this.resultPop(title, 460),
      ]),
      this.resultWait(520),
    ]);
    this.resultBeat = 'loop';
  }
}

showTitle();

// If world construction fails, say so in the loading label (never spin forever).
window.addEventListener('error', event => {
  const label = document.getElementById('loading-label');
  if (label) label.textContent = `エラー: ${event.message}`;
});

// §151 (user): Phaser boot + asset preload do NOT start on page
// load. They start only after the entry iris out has fully closed,
// so the closed iris is the actual loading screen. Idempotent:
// later entries (title -> game again) reuse the booted world.
let worldBooted = false;
function bootWorld() {
  if (worldBooted) return;
  worldBooted = true;
  new Phaser.Game({
    type: Phaser.WEBGL,
    parent: 'canvas',
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    render: { mipmapFilter: 'LINEAR_MIPMAP_LINEAR' },
    // Phaser 3.60 has no built-in COVER resize policy: COVER framing is
    // implemented manually in fitCamera() via scale.resize() — see there.
    scale: { mode: Phaser.Scale.NONE, autoCenter: Phaser.Scale.CENTER_BOTH, width: 1280, height: 720 },
    scene: [Game],
    backgroundColor: '#f8f3e4',
  });
}

