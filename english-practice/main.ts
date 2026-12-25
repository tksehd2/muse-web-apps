const questions = `What did you eat yesterday?
How did you get to work today?
What do you usually do on weekends?
How are you feeling today?
What time did you wake up?
Where did you go last weekend?
What do you like to drink in the morning?
Who did you talk to today?
What are you going to do tomorrow?
How was your day?
What's your favorite season and why?
What do you do when it rains?
How often do you cook at home?
What was the last movie you watched?
Where would you like to travel next?
What kind of music do you listen to?
What did you buy recently?
How do you relax after work?
What do you usually have for lunch?
What sports do you enjoy?
What's the weather like today?
How do you spend your evenings?
What made you smile today?
What would you like to learn?
How long does it take you to get ready?
What do you like about your neighborhood?
What did you do before breakfast?
Who do you usually eat dinner with?
What's your favorite place to visit?
Why are you studying English?`.split('\n')

const input = document.querySelector('textarea')!
const result = document.querySelector('section')!
const check = document.querySelector<HTMLButtonElement>('#check')!
const next = document.querySelector<HTMLButtonElement>('#next')!
let index = 0
function show() {
  document.querySelector('small')!.textContent = (index+1)+' / '+questions.length
  document.querySelector('progress')!.value = index+1
  document.querySelector('h1')!.textContent = questions[index]
  input.value = result.textContent = ''
  next.textContent = index===questions.length-1 ? '最初に戻る' : '次の質問 →'
}
show()
next.onclick = () => { index=(index+1)%questions.length; show() }
input.oninput = () => { result.textContent = '' }

async function load(name:string) {
  const {env,AutoTokenizer,AutoModelForSequenceClassification} = await import('@huggingface/transformers')
  env.allowLocalModels = false
  env.backends.onnx.wasm!.numThreads = 1
  const id = 'Xenova/ms-marco-'+name+'-v2'
  const tokenizer = await AutoTokenizer.from_pretrained(id)
  const model = await AutoModelForSequenceClassification.from_pretrained(id,{dtype:'q8',device:'wasm'})
  return async (question:string,answer:string) => {
    const output = await model(tokenizer(question,{text_pair:answer}))
    const score = Number(output.logits.data[0])
    if (!Number.isFinite(score)) throw Error('スコアを取得できません')
    return score
  }
}
async function grammar() {
  const {LocalLinter} = await import('harper.js')
  const {binary} = await import('harper.js/binary')
  return new LocalLinter({binary})
}
let linter: Awaited<ReturnType<typeof grammar>> | undefined
const models = new Map<string,Awaited<ReturnType<typeof load>>>()
const ms = (start:number) => Math.round(performance.now()-start)+' ms'
check.onclick = async () => {
  const answer = input.value.trim()
  if(!/[a-z]/i.test(answer)){ result.textContent='英語で回答を入力してください。'; return }
  check.disabled = next.disabled = input.readOnly = true
  const lines:string[] = []
  const scores:number[] = []
  let issues:number|undefined
  try {
    for(const name of ['TinyBERT-L-2','MiniLM-L-6']){
      result.textContent = [...lines,name+' を準備中…'].join('\n')
      try {
        const start = performance.now()
        const cached = models.has(name)
        const run = models.get(name) ?? await load(name)
        models.set(name,run)
        const init = cached ? '' : ' ・ 初期化 '+ms(start)
        const t = performance.now()
        const score = await run(questions[index],answer)
        scores.push(score)
        lines.push(name+'　'+score.toFixed(2)+'\n推論 '+ms(t)+init)
      } catch(e) {lines.push(name+' 読み込み・推論エラー: '+String(e).slice(0,180))}
    }
    result.textContent = [...lines,'文法チェック中…'].join('\n')
    try {
      linter ??= await grammar()
      const hints = await linter.lint(answer)
      issues = hints.length
      lines.push('Harper ・ 指摘 '+issues+' 件', ...hints.map(h=>'・'+h.message()))
    } catch(e){ linter=undefined; lines.push('文法チェック失敗: '+String(e).slice(0,160)) }
    // 検索用モデルの生スコアを比較するための仮の境界値
    const verdict = scores.length!==2 || issues===undefined ? '判定保留 ・ 再試行してください'
      : issues ? '表現を確認しよう' : scores.every(s=>s>=0) ? 'OK（暫定）'
      : scores.every(s=>s<0) ? '質問との関連が弱いかも' : '判定が分かれました'
    result.textContent = [verdict,...lines,'関連度の生スコアを表示。両方が 0 以上で指摘なしの場合に仮の OK とします。'].join('\n\n')
  } finally {check.disabled = next.disabled = input.readOnly = false}
}
