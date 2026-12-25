import {env, pipeline} from '@huggingface/transformers'

env.allowLocalModels = false
env.backends.onnx.wasm!.numThreads = 1
const send = (data:object) => self.postMessage(data)
const now = () => performance.now()
const elapsed = (start:number) => Math.round(now()-start)

const report = (status:string) => send({status})
const logs:string[]=[]
function describe(value:unknown):string {
  if(value instanceof Error) return [value.name+': '+value.message,value.stack,value.cause && String(value.cause)].filter(Boolean).join('\n')
  return String(value)
}
// WASM が数値だけを投げる場合に備え、直前の診断出力を保持する
for(const key of ['warn','error'] as const){
  const original=console[key].bind(console)
  console[key]=(...args:unknown[])=>{
    original(...args)
    logs.push(args.map(describe).join(' ').slice(0,480))
    if(logs.length>4) logs.shift()
  }
}
let lastFile='', lastMB=-1
function progress(p:{status:string,file?:string,loaded?:number}){
  const file=p.file
  if(!file) return
  const label=file.includes('tokenizer')?'Tokenizer':file.includes('onnx')?'Model':'Configuration'
  if(p.status==='initiate'||p.status==='download') report(label+' · Loading '+file)
  if(p.status==='progress' && file.endsWith('model_quantized.onnx')){
    const mb=Math.floor((p.loaded??0)/1e6)
    if(mb!==lastMB) report('Model · Loading weights · '+mb+' MB')
    lastMB=mb
  }
  if(p.status==='done'){
    lastFile=file
    report(file.endsWith('model_quantized.onnx')?'Weights loaded · Preparing ONNX runtime and session':label+' · Loaded '+file)
  }
}
function failure(e:unknown){
  const details=[describe(e).slice(0,1200),lastFile && 'Last file loaded: '+lastFile,...logs]
  send({error:details.filter(Boolean).join('\n')||'Unknown runtime error'})
}
self.addEventListener('unhandledrejection',e=>failure(e.reason))
async function load(){
  report('Loading SmolLM2 files…')
  const start = now()
  const generator = await pipeline('text-generation','HuggingFaceTB/SmolLM2-135M-Instruct',{
    dtype:'q8', device:'wasm',
    progress_callback: progress
  })
  report('ONNX session ready')
  send({init:elapsed(start)})
  return async (prompt:string,limit:number) => {
    const output = await generator([{role:'user',content:prompt}],{
      max_new_tokens:limit,do_sample:false,return_full_text:false
    })
    const value = (output[0] as {generated_text:unknown}).generated_text
    const text = Array.isArray(value) ? value.at(-1)?.content : value
    if(typeof text !== 'string') throw Error('Unexpected response format.')
    return text
  }
}

let generate:Awaited<ReturnType<typeof load>> | undefined
self.onmessage = async ({data:{question,answers,test,limit}}) => {
  try {
    logs.length=0
    generate ??= await load()
    for(const answer of answers){
      const sample = 'Question: '+JSON.stringify(question)+'\nAnswer: '+JSON.stringify(answer)
      send({status:'Checking…'})
      const start = now()
      const raw = await generate('Judge the English answer. Accept natural short replies, negatives and omitted details already in the question. Reject grammar errors, unrelated replies and wrong time frames. Reply only YES or NO.\n'+sample,limit)
      const verdict = raw.trim().match(/^(?:\*\*)?(yes|no)\b/i)?.[1]?.toLowerCase() ?? 'unknown'
      send({verdict,raw,ms:elapsed(start),answer})
      if(test || verdict==='unknown') continue
      send({status:'Writing feedback…'})
      const t = now()
      const task = verdict==='yes'
        ? 'Give a natural alternative with the same meaning, then explain why the original works.'
        : 'Correct the answer with minimal edits. If unrelated, give an example answer. Explain the problem.'
      const feedback = await generate('You teach conversational English. '+task+' Use exactly two lines in English, without markdown:\nSentence: <one English sentence>\nWhy: <one short explanation>\n'+sample,88)
      send({feedback:feedback.trim(),delay:elapsed(t)})
    }
    send({done:true})
  } catch(e){ failure(e) }
}
