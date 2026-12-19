
let current=1, seconds=3600, questions=[], answers={}, reviews={}, attemptId=sessionStorage.getItem('activeAttemptId'), submitting=false;
const $=id=>document.getElementById(id);
async function api(url,options={}){const r=await fetch(url,{headers:{'Content-Type':'application/json'},...options});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Server error');return d}
function render(){
 if(!questions.length)return;
 const q=questions[current-1];$('qNum').textContent=current;$('qTotal').textContent=questions.length;$('questionText').textContent=q.question;let meta=document.getElementById('questionMeta');if(!meta){meta=document.createElement('div');meta.id='questionMeta';meta.className='muted tiny';$('questionText').before(meta)}meta.textContent=`${q.category||'Uncategorized'} · ${q.difficulty||'Unspecified'} level`;
 $('review').checked=!!reviews[q.id];
 const opts=$('options');opts.innerHTML='';
 Object.entries(q.options||{}).forEach(([k,v])=>{const label=document.createElement('label');const input=document.createElement('input');input.type='radio';input.name='answer';input.value=k;input.checked=answers[q.id]===k;label.append(input,document.createTextNode(' '+k+'. '+v));if(input.checked)label.classList.add('selected');opts.appendChild(label)});
 document.querySelectorAll('#numberGrid button').forEach((b,i)=>{b.className=(i+1===current?'current ':'')+(answers[questions[i]?.id]?'answered ':'')+(reviews[questions[i]?.id]?'review':'')});
 $('prevBtn').disabled=current===1;$('nextBtn').textContent=current===questions.length?'Finish / Submit':'Next ›';
}
function changeQ(n){if(n>0&&current===questions.length){finishTest();return}current=Math.max(1,Math.min(questions.length,current+n));render()}
async function saveProgress(){try{await api('/api/attempt/'+attemptId+'/save',{method:'POST',body:JSON.stringify({answers,reviews})})}catch(e){console.warn('Progress save failed',e.message)}}
function clearAnswer(){delete answers[questions[current-1].id];render();saveProgress()}
async function finishTest(force=false){
 if(submitting)return;
 if(!attemptId){alert('No active test found. Please start again.');location.href='index.html';return}
 if(!force&&!confirm('Submit your test now?'))return;
 try{submitting=true;const d=await api('/api/tests/submit',{method:'POST',body:JSON.stringify({attempt_id:attemptId,answers,reviews})});sessionStorage.setItem('lastResult',JSON.stringify(d.result));location.href='result.html'}catch(e){submitting=false;alert(e.message)}
}
async function init(){
 try{
  if(!attemptId){const d=await api('/api/tests/start',{method:'POST',body:JSON.stringify({})});attemptId=d.attempt_id;sessionStorage.setItem('activeAttemptId',attemptId)}
  const d=await api('/api/attempt/'+attemptId);questions=d.questions;seconds=d.remaining_seconds;answers=d.answers||{};reviews=d.reviews||{};
  if(!questions.length)throw new Error('No questions available. Ask admin to add questions.');
  document.querySelector('.exam-name b').textContent=d.title+' ('+questions.length+' Questions)';$('qTotal').textContent=questions.length;$('numberGrid').innerHTML='';questions.forEach((q,i)=>{const b=document.createElement('button');b.textContent=i+1;b.onclick=()=>{current=i+1;render()};$('numberGrid').appendChild(b)});
  render();const timer=setInterval(()=>{seconds--;if(seconds<=0){clearInterval(timer);finishTest(true)}$('timer').textContent=String(Math.floor(Math.max(0,seconds)/60)).padStart(2,'0')+':'+String(Math.max(0,seconds)%60).padStart(2,'0')},1000);
 }catch(e){$('questionText').textContent=e.message}
}
$('options').addEventListener('change',e=>{if(e.target.name==='answer'){answers[questions[current-1].id]=e.target.value;render();saveProgress()}});
$('review').addEventListener('change',e=>{reviews[questions[current-1].id]=e.target.checked;render();saveProgress()});
init();
