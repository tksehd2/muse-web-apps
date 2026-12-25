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
const cases = [
  ['I had rice yesterday.','yes'],['I played soccer yesterday.','no'],
  ['I will eat rice tomorrow.','no'],["I didn't eat anything.",'yes'],
  ['I had a sandwich.','yes'],['I had rice.','yes'],
  ['I had a sandwich yesterday.','yes'],['Just pizza.','yes'],
  ['I eat rice yesterday.','no'],['I ate pizza yesterday.','yes']
]
const get = (s:string)=>document.querySelector<HTMLElement>(s)!
const box = get('section')
const info = get('#status')
const time = get('#time')
const results = get('#results')
const input = document.querySelector('textarea')!
let worker:Worker|undefined
let index=0, init=0
function clear(){
  box.replaceChildren()
  time.textContent=info.textContent=''
}
function show(){
  clear()
  input.value=''
  get('small').textContent=(index+1)+' / '+questions.length
  document.querySelector('progress')!.value=index+1
  get('h1').textContent=questions[index]
  get('#next').textContent=index===questions.length-1?'Restart':'Next →'
}
show()
input.oninput=clear
get('#next').onclick=()=>{index=(index+1)%questions.length;show()}
function add(tag:string,text:string){
  const el=document.createElement(tag)
  el.textContent=text
  box.append(el)
  return el
}

// 共通する単語は残し、提案と異なる箇所だけを強調する
function compare(answer:string,suggestion:string){
  const split=(s:string)=>s.match(/[a-zA-Z'’]+|\s+|./gu)??[]
  const a=split(answer),b=split(suggestion)
  const table=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1))
  for(let i=a.length-1;i>=0;i--) for(let j=b.length-1;j>=0;j--)
    table[i][j]=a[i]===b[j]?1+table[i+1][j+1]:Math.max(table[i+1][j],table[i][j+1])
  add('b','Your answer')
  const before=add('p','')
  add('b','Suggested answer')
  const after=add('p','')
  let i=0,j=0
  while(i<a.length||j<b.length){
    if(a[i]===b[j]){before.append(a[i++]);after.append(b[j++]);continue}
    const remove=j===b.length || (i<a.length && table[i+1][j]>=table[i][j+1])
    const mark=document.createElement('mark')
    mark.textContent=remove?a[i++]:b[j++]
    if(remove) before.append(mark)
    else after.append(mark)
  }
}
const limitSelect=document.querySelector<HTMLSelectElement>('#limit')!
function busy(value:boolean){
  limitSelect.disabled=value
  input.readOnly=value
  document.querySelectorAll('button').forEach(b=>b.disabled=value)
}
function fail(message:string){
  worker?.terminate()
  worker=undefined
  const stage=info.textContent
  info.textContent=['Check failed · Please retry', 'Transformers.js 4.3.2 · SmolLM2-135M · Q8 · WASM', 'Last event: '+stage, message].join('\n')
  busy(false)
}
function run(test:boolean){
  const answer=input.value.trim()
  if(!test&&!/[a-z]/i.test(answer)){info.textContent='Type an English answer first.';return}
  clear()
  const limit=Number(limitSelect.value)
  busy(true)
  if(test) results.textContent='Token limit: '+limit+'\n\n'
  info.textContent=worker?'Checking…':'Preparing SmolLM2…'
  let count=0,hits=0,total=0,correct=false
  try{
    worker??=new Worker(new URL('./engine.ts',import.meta.url),{type:'module'})
    worker.onerror=e=>fail([e.message||'Worker stopped',e.filename,e.lineno].filter(Boolean).join(':'))
    worker.onmessageerror=()=>fail('Worker message could not be read.')
    worker.onmessage=({data:d})=>{
      if(d.error) return fail(d.error)
      if(d.status) info.textContent=d.status
      if(d.init!==undefined) init=d.init
      if(d.verdict){
        const raw='Raw output: '+JSON.stringify(d.raw)
        correct=d.verdict==='yes'
        const label=correct?'Correct':d.verdict==='no'?'Incorrect':'Not sure'
        if(test){
          const expected=cases[count++][1]
          total+=d.ms
          if(expected===d.verdict) hits++
          results.textContent+=d.answer+'\nExpected '+expected+' · Got '+d.verdict+' · '+d.ms+' ms\n'+raw+'\n\n'
          time.textContent=hits+' / '+count+' matched · Average '+Math.round(total/count)+' ms · Setup '+init+' ms'
        }else{
          add('h2',label)
          add('p','Token limit: '+limit+'\n'+raw)
          time.textContent='Check '+d.ms+' ms · Setup '+init+' ms'
          if(d.verdict==='unknown') add('p','No clear verdict. Try rephrasing.')
        }
      }
      if(d.feedback!==undefined){
        const match=d.feedback.replace(/\*\*/g,'').match(/^Sentence:\s*(.+?)\s+Why:\s*([\s\S]+)/i)
        if(match){
          if(correct){add('b','Another way to say it');add('p',match[1])}
          else compare(answer,match[1])
          add('b','Why');add('p',match[2])
        }else add('p',d.feedback||'No explanation available.')
        time.textContent+=' · Feedback '+d.delay+' ms'
      }
      if(d.done){busy(false);info.textContent=test?'Test complete.':''}
    }
    worker.postMessage({question:questions[test?0:index],answers:test?cases.map(c=>c[0]):[answer],test,limit})
  }catch(e){fail(String(e))}
}
get('#check').onclick=()=>run(false)
get('#test').onclick=()=>run(true)
