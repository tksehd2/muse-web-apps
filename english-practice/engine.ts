import {env, pipeline} from '@huggingface/transformers'

env.allowLocalModels = false
env.backends.onnx.wasm!.numThreads = 1
const send = (data:object) => self.postMessage(data)
const now = () => performance.now()
const elapsed = (start:number) => Math.round(now()-start)

async function load(){
  const start = now()
  const generator = await pipeline('text-generation','onnx-community/gemma-3-270m-it-ONNX',{
    dtype:'q4', device:'wasm',
    progress_callback: (p:any) => {
      if(p.status==='progress' && p.file?.endsWith('onnx_data'))
        send({status:'Loading Gemma · '+Math.round(p.loaded/1e6)+' MB'})
    }
  })
  send({init:elapsed(start)})
  return async (prompt:string,limit:number) => {
    const output = await generator([{role:'user',content:prompt}],{
      max_new_tokens:limit,do_sample:false,return_full_text:false
    })
    const value = (output[0] as {generated_text:unknown}).generated_text
    const text = Array.isArray(value) ? value.at(-1)?.content : value
    if(typeof text !== 'string') throw Error('Unexpected response format.')
    return text.trim()
  }
}

let generate:Awaited<ReturnType<typeof load>> | undefined
self.onmessage = async ({data:{question,answers,test}}) => {
  try {
    generate ??= await load()
    for(const answer of answers){
      const sample = 'Question: '+JSON.stringify(question)+'\nAnswer: '+JSON.stringify(answer)
      send({status:'Checking…'})
      const start = now()
      const raw = await generate('Judge the English answer. Accept natural short replies, negatives and omitted details already in the question. Reject grammar errors, unrelated replies and wrong time frames. Reply only YES or NO.\n'+sample,4)
      const verdict = raw.match(/^(?:\*\*)?(yes|no)\b/i)?.[1]?.toLowerCase() ?? 'unknown'
      send({verdict,ms:elapsed(start),answer})
      if(test || verdict==='unknown') continue
      send({status:'Writing feedback…'})
      const t = now()
      const task = verdict==='yes'
        ? 'Give a natural alternative with the same meaning, then explain why the original works.'
        : 'Correct the answer with minimal edits. If unrelated, give an example answer. Explain the problem.'
      const feedback = await generate('You teach conversational English. '+task+' Use exactly two lines in English, without markdown:\nSentence: <one English sentence>\nWhy: <one short explanation>\n'+sample,88)
      send({feedback,delay:elapsed(t)})
    }
    send({done:true})
  } catch(e){ send({error:String(e).slice(0,230)}) }
}

