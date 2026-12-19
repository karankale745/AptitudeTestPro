
function toast(msg){const t=document.getElementById('toast');if(!t)return;t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2400)}
async function api(url,options={}){const r=await fetch(url,{headers:{'Content-Type':'application/json',...(options.headers||{})},...options});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Request failed');return d}
const loginForm=document.getElementById('loginForm');
loginForm.addEventListener('submit',async e=>{
 e.preventDefault();
 const email=document.getElementById('adminEmail').value.trim();
 const password=document.getElementById('adminPassword').value;
 const message=document.getElementById('adminLoginMessage');
 const button=document.getElementById('adminLoginSubmit');
 if(message)message.textContent='';
 if(!email||!password){if(message)message.textContent='Enter both admin email and password.';return;}
 if(button){button.disabled=true;button.textContent='Signing in...';}
 try{await api('/api/admin/login',{method:'POST',body:JSON.stringify({email,password})});
 document.getElementById('adminPassword').value='';
 document.getElementById('adminLogin').classList.add('hidden');document.getElementById('adminApp').classList.remove('hidden');document.querySelector('.admin-sidebar')?.classList.remove('open');loadAdminData();loadQuestions();loadTests();loadStudents();loadAdminResults();setTimeout(initAdminChart,100)}
 catch(err){if(message)message.textContent=err.message;else toast(err.message)}
 finally{if(button){button.disabled=false;button.textContent='Login to Admin Panel';}}
});
async function adminLogout(){try{await api('/api/admin/logout',{method:'POST',body:'{}'})}catch(e){}document.getElementById('adminApp').classList.add('hidden');document.getElementById('adminLogin').classList.remove('hidden')}
function adminShow(id){document.querySelectorAll('.admin-page').forEach(p=>p.classList.remove('active-page'));const target=document.getElementById(id);if(!target)return;target.classList.add('active-page');document.querySelectorAll('[data-admin]').forEach(a=>a.classList.toggle('active',a.dataset.admin===id));history.replaceState(null,'','#'+id);if(id==='questions'){loadTests();loadQuestions();}if(id==='students')loadStudents();if(id==='tests')loadCompanies();if(id==='adminDashboard')loadAdminData();if(id==='adminResults')loadAdminResults()}
document.querySelectorAll('[data-admin]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();adminShow(a.dataset.admin)}));
document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active'));document.querySelectorAll('.tab-content').forEach(x=>x.classList.remove('active'));b.classList.add('active');document.getElementById(b.dataset.tab).classList.add('active')}));
document.querySelectorAll('input[name="jsonMode"]').forEach(r=>r.addEventListener('change',()=>{const paste=r.value==='paste'&&r.checked;document.getElementById('jsonPaste').classList.toggle('hidden',!paste);document.getElementById('jsonFile').classList.toggle('hidden',paste)}));
async function loadAdminData(){try{const d=await api('/api/admin/summary');initAdminChart();initQuestionCategoryChart();const nums=document.querySelectorAll('#adminDashboard .stats-grid .stat-number');[d.questions,d.tests,d.students,d.attempts].forEach((v,i)=>{if(nums[i])nums[i].textContent=v})}catch(e){if(e.message.includes('Admin'))adminLogout()}}
async function loadQuestions(){try{const d=await api('/api/admin/questions');const tbody=document.querySelector('#questions tbody');if(!tbody)return;tbody.innerHTML='';d.questions.forEach(q=>{const tr=document.createElement('tr');const vals=[q.question,q.category,q.difficulty,q.marks];vals.forEach(v=>{const td=document.createElement('td');td.textContent=v;tr.appendChild(td)});const td=document.createElement('td');td.innerHTML='<button class="small-btn">Edit</button> <button class="small-btn danger">Delete</button>';td.children[0].onclick=()=>editQuestion(q);td.children[1].onclick=()=>deleteQuestion(q.id);tr.appendChild(td);tbody.appendChild(tr)})}catch(e){toast(e.message)}}
function editQuestion(q){openQuestionEditModal(q)}
let questionEditTarget=null;
function openQuestionEditModal(q){
 questionEditTarget=q||null;const set=(id,v)=>{document.getElementById(id).value=v??''};
 document.getElementById('questionEditTitle').textContent=q?'Edit Question':'Add Question';
 set('qeQuestion',q?.question||'');set('qeCategory',q?.category||editingTest?.category||'General Aptitude');set('qeTopic',q?.topic||'');set('qeDifficulty',q?.difficulty||'Medium');set('qeMarks',q?.marks??1);
 for(const k of ['A','B','C','D'])set('qeOption'+k,q?.options?.[k]||'');set('qeAnswer',q?.answer||'A');set('qeExplanation',q?.explanation||'');set('qeError','');
 document.getElementById('questionEditModal').classList.remove('hidden');document.body.classList.add('question-edit-open');document.getElementById('qeQuestion').focus();
}
function closeQuestionEditModal(){document.getElementById('questionEditModal')?.classList.add('hidden');document.body.classList.remove('question-edit-open');questionEditTarget=null}
document.getElementById('closeQuestionEdit')?.addEventListener('click',closeQuestionEditModal);document.getElementById('cancelQuestionEdit')?.addEventListener('click',closeQuestionEditModal);
document.getElementById('questionEditModal')?.addEventListener('click',e=>{if(e.target.id==='questionEditModal')closeQuestionEditModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.getElementById('questionEditModal')?.classList.contains('hidden'))closeQuestionEditModal()});
document.getElementById('questionEditForm')?.addEventListener('submit',async e=>{
 e.preventDefault();const v=id=>document.getElementById(id).value.trim();
 const payload={question:v('qeQuestion'),category:v('qeCategory'),topic:v('qeTopic'),difficulty:v('qeDifficulty'),marks:Number(v('qeMarks')),options:{A:v('qeOptionA'),B:v('qeOptionB'),C:v('qeOptionC'),D:v('qeOptionD')},answer:v('qeAnswer'),explanation:v('qeExplanation')};
 const err=document.getElementById('qeError');if(!payload.question||!payload.category||Object.values(payload.options).some(x=>!x)){err.textContent='Question, category and all four options are required.';return}
 if(!Number.isInteger(payload.marks)||payload.marks<1||payload.marks>100){err.textContent='Marks must be a whole number between 1 and 100.';return}
 const btn=document.getElementById('saveQuestionEdit');btn.disabled=true;btn.textContent='Saving...';err.textContent='';
 try{if(questionEditTarget){await api('/api/admin/questions/'+questionEditTarget.id,{method:'PUT',body:JSON.stringify(payload)});toast('Question updated successfully')}
 else{const created=await api('/api/admin/questions',{method:'POST',body:JSON.stringify(payload)});toast('Question added successfully');if(created?.id&&editingTest){const assigned=await api('/api/admin/tests/'+editingTest.id+'/questions');const ids=[...(assigned.question_ids||[]),created.id];await api('/api/admin/tests/'+editingTest.id,{method:'PUT',body:JSON.stringify({title:editingTest.title,category:editingTest.category,question_count:ids.length,duration_minutes:editingTest.duration_minutes,question_ids:ids,is_active:!!editingTest.is_active})})}}
 closeQuestionEditModal();await loadQuestions();if(editingTest)await refreshTestQuestionEditor();
 }catch(ex){err.textContent=ex.message||'Unable to save question.'}finally{btn.disabled=false;btn.textContent='Save Question'}
});
async function deleteQuestion(id){if(!confirm('Delete this question?'))return;try{await api('/api/admin/questions/'+id,{method:'DELETE'});toast('Question deleted');loadQuestions()}catch(e){toast(e.message)}}
async function loadStudents(){try{const d=await api('/api/admin/students');const tb=document.querySelector('#students tbody');tb.innerHTML='';d.students.forEach(s=>{const tr=document.createElement('tr');[s.name,s.email,s.tests_attempted,s.average_score+'%'].forEach(v=>{const td=document.createElement('td');td.textContent=v;tr.appendChild(td)});tb.appendChild(tr)})}catch(e){toast(e.message)}}
async function loadTests(){try{const d=await api('/api/admin/tests');const box=document.getElementById('manageTestsList');if(!box)return;box.innerHTML='<h2>Existing tests</h2>';if(!d.tests.length){box.insertAdjacentHTML('beforeend','<p class="muted">No tests created yet.</p>');return}d.tests.forEach(t=>{const row=document.createElement('div');row.className='published-test-row';const info=document.createElement('div');const title=document.createElement('b');title.textContent=t.title;const meta=document.createElement('p');meta.className='muted';meta.textContent=`${t.category||'General Aptitude'} · ${t.assigned} questions · ${t.duration_minutes} minutes · ${t.is_active?'Active':'Inactive'}`;info.append(title,meta);const actions=document.createElement('div');actions.className='test-row-actions';const manage=document.createElement('button');manage.className='small-btn';manage.textContent='Manage Questions';manage.onclick=()=>openTestQuestionEditor(t);const edit=document.createElement('button');edit.className='small-btn';edit.textContent='Edit';edit.onclick=async()=>{const title=prompt('Test title',t.title);if(title===null)return;const duration=Number(prompt('Duration in minutes',t.duration_minutes)||t.duration_minutes);try{const assigned=await api('/api/admin/tests/'+t.id+'/questions');const ids=assigned.question_ids||[];await api('/api/admin/tests/'+t.id,{method:'PUT',body:JSON.stringify({title,category:t.category,question_count:Math.max(1,ids.length||t.question_count||1),duration_minutes:duration,question_ids:ids,is_active:!!t.is_active})});toast('Test details updated');loadTests()}catch(e){toast(e.message)}};const del=document.createElement('button');del.className='small-btn danger';del.textContent=t.is_active?'Archive':'Delete';del.onclick=async()=>{if(confirm('Archive/delete this test?')){await api('/api/admin/tests/'+t.id,{method:'DELETE'});loadTests()}};actions.append(manage,edit,del);row.append(info,actions);box.appendChild(row)})}catch(e){toast(e.message)}}
let editingTest=null;
async function openTestQuestionEditor(t){
 editingTest=t;const panel=document.getElementById('testQuestionEditor');panel.classList.remove('hidden');document.getElementById('questionEditorTitle').textContent='Manage Questions: '+t.title;document.getElementById('testQuestionMessage').textContent='Showing only questions assigned to this test.';
 await refreshTestQuestionEditor();
 document.getElementById('addQuestionToBank').onclick=()=>editQuestionForm(null);
 document.getElementById('selectAllTestQuestions').onclick=()=>{const boxes=[...document.querySelectorAll('#testQuestionChoices input[data-qid]')];const all=boxes.length>0&&boxes.every(x=>x.checked);boxes.forEach(x=>x.checked=!all);document.getElementById('selectAllTestQuestions').textContent=all?'Select All':'Deselect All'};
 document.getElementById('deleteSelectedTestQuestions').onclick=async()=>{const host=document.getElementById('testQuestionChoices');const boxes=[...host.querySelectorAll('input[data-qid]:checked')];if(!boxes.length){toast('Select questions to remove first.');return}if(!confirm(`Remove ${boxes.length} selected question(s) from this test? They will remain in the Question Bank.`))return;const remove=new Set(boxes.map(x=>Number(x.value)));const assigned=await api('/api/admin/tests/'+t.id+'/questions');const ids=(assigned.question_ids||[]).filter(id=>!remove.has(Number(id)));try{await api('/api/admin/tests/'+t.id,{method:'PUT',body:JSON.stringify({title:t.title,category:t.category,question_count:ids.length,duration_minutes:t.duration_minutes,question_ids:ids,is_active:!!t.is_active})});toast('Selected questions removed from this test');await refreshTestQuestionEditor();loadTests()}catch(e){toast(e.message)}};
 document.getElementById('saveTestQuestions').onclick=async()=>{const host=document.getElementById('testQuestionChoices');const ids=[...host.querySelectorAll('input[data-qid]:checked')].map(x=>Number(x.value));if(!ids.length){toast('Select at least one question.');return}try{await api('/api/admin/tests/'+t.id,{method:'PUT',body:JSON.stringify({title:t.title,category:t.category,question_count:ids.length,duration_minutes:t.duration_minutes,question_ids:ids,is_active:!!t.is_active})});document.getElementById('testQuestionMessage').textContent=`Saved ${ids.length} questions.`;toast('Test questions updated');loadTests()}catch(e){toast(e.message)}};
}
async function refreshTestQuestionEditor(){
 const t=editingTest;const [bank,assigned]=await Promise.all([api('/api/admin/questions'),api('/api/admin/tests/'+t.id+'/questions')]);const chosen=new Set(assigned.question_ids);const host=document.getElementById('testQuestionChoices');host.innerHTML='';
 bank.questions.filter(q=>chosen.has(q.id)).forEach((q,index)=>{const row=document.createElement('div');row.className='test-question-choice';const cb=document.createElement('input');cb.type='checkbox';cb.dataset.qid='1';cb.value=q.id;cb.checked=chosen.has(q.id);const wrap=document.createElement('div');wrap.className='test-question-choice-body';const text=document.createElement('span');text.textContent=`${index+1}. ${q.question} (${q.category||'General Aptitude'} · ${q.difficulty||'Unspecified'})`;text.className='test-question-numbered-text';const details=document.createElement('small');details.className='muted';details.textContent=`Options: ${Object.keys(q.options||{}).join(', ')} · Answer: ${q.answer} · Explanation: ${q.explanation||'Not added'}`;const actions=document.createElement('div');actions.className='test-row-actions';const edit=document.createElement('button');edit.className='small-btn';edit.textContent='Edit Question';edit.onclick=()=>editQuestionForm(q);const del=document.createElement('button');del.className='small-btn danger';del.textContent='Delete';del.onclick=async()=>{if(!confirm('Delete this question from the question bank?'))return;try{await api('/api/admin/questions/'+q.id,{method:'DELETE'});toast('Question deleted');await refreshTestQuestionEditor();loadQuestions()}catch(e){toast(e.message)}};actions.append(edit,del);wrap.append(text,details,actions);row.append(cb,wrap);host.append(row)});
}
async function editQuestionForm(q){openQuestionEditModal(q)}
async function loadCompanies(){try{const d=await api('/api/admin/tests');const select=document.getElementById('companyNameSelect');if(!select)return;const names=[...new Set(d.tests.map(t=>(t.category||'').startsWith('Company - ')?t.category.slice(10):'').filter(Boolean))];select.innerHTML='<option value="">Select company</option>'+names.map(n=>`<option value="${n.replaceAll('&','&amp;').replaceAll('\"','&quot;')}">${n}</option>`).join('')+'<option value="__new__">＋ Add new company</option>';}catch(e){toast(e.message)}}

async function initQuestionCategoryChart(){
 const canvas=document.getElementById('questionCategoryChart');
 if(!canvas)return;
 const totalEl=document.getElementById('questionBankTotal');
 const legend=document.getElementById('questionCategoryLegend');
 const palette=['#2479f4','#19ad78','#8c5bec','#f4a51c','#24b5cf','#b5a4ed','#e45b76','#64748b','#0f9d8a','#d97706'];
 const wrap=canvas.parentElement;
 try{
  const d=await api('/api/admin/question-bank/summary');
  const rows=Array.isArray(d.categories)?d.categories.filter(x=>Number(x.count)>0):[];
  const levelBox=document.getElementById('adminQuestionLevels');if(levelBox){levelBox.innerHTML='';(d.levels||[]).forEach(x=>{const line=document.createElement('p');line.textContent=`${x.level}: ${Number(x.count).toLocaleString()} questions`;levelBox.appendChild(line)});if(!(d.levels||[]).length)levelBox.textContent='No question levels available.';}
  const total=Number(d.total)||rows.reduce((sum,x)=>sum+(Number(x.count)||0),0);
  if(totalEl)totalEl.textContent=total.toLocaleString();
  // Use a native CSS doughnut instead of depending on Chart.js/CDN availability.
  if(window.questionCategoryChart){try{window.questionCategoryChart.destroy()}catch(_){}window.questionCategoryChart=null;}
  canvas.style.display='none';
  let fallback=wrap.querySelector('.chart-fallback');
  if(!fallback){fallback=document.createElement('div');fallback.className='chart-fallback';fallback.setAttribute('role','img');fallback.setAttribute('aria-label','Question category distribution');wrap.appendChild(fallback);}
  if(rows.length){
   let cursor=0;
   const stops=rows.map((x,i)=>{const begin=cursor;cursor+=total?Number(x.count)*100/total:0;return `${palette[i%palette.length]} ${begin}% ${cursor}%`;});
   fallback.style.display='block';
   fallback.style.background=`conic-gradient(${stops.join(',')})`;
   fallback.title=rows.map(x=>`${x.category}: ${x.count}`).join(' | ');
  }else{
   fallback.style.display='none';
  }
  if(legend){
   legend.innerHTML='';
   if(!rows.length){legend.textContent='No questions in the Question Bank yet.';}
   else rows.forEach((x,i)=>{
    const item=document.createElement('span');
    const dot=document.createElement('i');dot.style.background=palette[i%palette.length];item.appendChild(dot);
    const label=document.createElement('b');
    const count=Number(x.count)||0;const pct=total?count*100/total:0;
    label.textContent=`${x.category||'Uncategorized'}: ${count.toLocaleString()} (${pct.toFixed(1)}%)`;
    item.appendChild(label);legend.appendChild(item);
   });
  }
 }catch(e){
  if(totalEl)totalEl.textContent='0';
  if(legend){legend.innerHTML='';const item=document.createElement('span');item.className='muted';item.textContent='Category data could not be loaded. Check admin login and database connection, then refresh.';legend.appendChild(item);}
  console.error('Question bank chart:',e);
 }
}
async function initAdminChart(){
 const canvas=document.getElementById('adminAttemptsChart');if(!canvas)return;
 try{
  const d=await api('/api/admin/attempts/last-seven-days'),labels=Array.isArray(d.labels)?d.labels:[],counts=Array.isArray(d.counts)?d.counts.map(v=>Number(v)||0):[],dates=Array.isArray(d.dates)?d.dates:labels;
  if(window.adminChart){window.adminChart.destroy();window.adminChart=null;}
  if(window.Chart){
   canvas.style.display='';
   window.adminChart=new Chart(canvas,{type:'line',data:{labels,datasets:[{label:'Test Attempts',data:counts,borderColor:'#1459ed',backgroundColor:'rgba(38,103,245,.14)',borderWidth:3,fill:true,tension:0,pointRadius:5,pointBackgroundColor:'#1459ed'}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},tooltip:{callbacks:{title:(items)=>dates[items[0].dataIndex]||''}}},scales:{y:{beginAtZero:true,ticks:{precision:0,stepSize:1}},x:{grid:{display:false}}}}});
   canvas.parentElement.querySelector('.chart-fallback')?.remove();
  }else{
   canvas.style.display='none';const wrap=canvas.parentElement;let fallback=wrap.querySelector('.chart-fallback');
   if(!fallback){fallback=document.createElement('div');fallback.className='chart-fallback line-fallback';wrap.appendChild(fallback);}
   const max=Math.max(1,...counts),points=counts.map((v,i)=>`${counts.length>1?i*100/(counts.length-1):50},${90-v/max*75}`).join(' ');
   fallback.innerHTML=`<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="${points}" fill="none" stroke="#2479f4" stroke-width="2.5" vector-effect="non-scaling-stroke"/>${counts.map((v,i)=>`<circle cx="${counts.length>1?i*100/(counts.length-1):50}" cy="${90-v/max*75}" r="1.8" fill="#2479f4"/>`).join('')}</svg><div class="line-labels">${labels.map(x=>`<span>${x}</span>`).join('')}</div>`;
  }
 }catch(e){console.error('Could not load attempts chart:',e.message)}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&document.getElementById('adminApp')&&!document.getElementById('adminApp').classList.contains('hidden'))initAdminChart()});
// Keep the admin graph and counters current when a student submits from another tab/device.
setInterval(()=>{if(!document.hidden&&document.getElementById('adminApp')&&!document.getElementById('adminApp').classList.contains('hidden')){loadAdminData();}},30000);
const adminMenuBtn=document.getElementById('adminMenuBtn');
if(adminMenuBtn){adminMenuBtn.addEventListener('click',()=>{const side=document.querySelector('.admin-sidebar');const opened=side.classList.toggle('open');adminMenuBtn.setAttribute('aria-expanded',String(opened))});document.querySelectorAll('.admin-sidebar [data-admin]').forEach(link=>link.addEventListener('click',()=>document.querySelector('.admin-sidebar').classList.remove('open')))}

document.getElementById('saveManualQuestion')?.addEventListener('click',async()=>{
 const q={question:document.getElementById('manualQuestion').value,category:document.getElementById('manualCategory').value||'General Aptitude',options:{A:document.getElementById('manualA').value,B:document.getElementById('manualB').value,C:document.getElementById('manualC').value,D:document.getElementById('manualD').value},answer:document.getElementById('manualAnswer').value,explanation:document.getElementById('manualExplanation').value,difficulty:'Medium',marks:1};
 try{await api('/api/admin/questions',{method:'POST',body:JSON.stringify(q)});toast('Question saved');['manualQuestion','manualA','manualB','manualC','manualD','manualCategory','manualExplanation'].forEach(id=>document.getElementById(id).value='');document.getElementById('manualAnswer').value='';loadQuestions()}catch(e){toast(e.message)}
});
async function createTest(){const title=prompt('Test title');if(!title)return;const category=prompt('Category (Quantitative Aptitude / Logical Reasoning / Verbal Ability / Technical Aptitude / General Aptitude)','General Aptitude')||'General Aptitude';const count=Number(prompt('Number of questions (25, 50 or 100)','25')||25);const duration=Number(prompt('Duration in minutes','30')||30);try{const bank=await api('/api/admin/questions');const idsText=prompt('Optional: enter question IDs separated by commas to assign specific questions. Leave blank for automatic category selection. Available IDs: '+bank.questions.map(q=>q.id).join(', '),'');const ids=(idsText||'').split(',').map(x=>Number(x.trim())).filter(Number.isInteger).filter(x=>x>0);await api('/api/admin/tests',{method:'POST',body:JSON.stringify({title,category,question_count:count,duration_minutes:duration,description:'Aptitude practice test',question_ids:ids})});toast('Test created');loadTests()}catch(e){toast(e.message)}}

(async()=>{try{const r=await fetch('/api/admin/me');if(r.ok){document.getElementById('adminLogin').classList.add('hidden');document.getElementById('adminApp').classList.remove('hidden');loadAdminData();loadQuestions();loadTests();loadStudents();setTimeout(initAdminChart,100)}}catch(e){}})();

async function loadAdminResults(){try{const d=await api('/api/admin/results');const summary=document.getElementById('adminResultsSummary');if(summary){const total=d.results.length;const avg=total?d.results.reduce((a,x)=>a+Number(x.score||0),0)/total:0;summary.textContent=`${total} completed test attempts · ${avg.toFixed(1)}% average score.`;}const section=document.getElementById('adminResults');const panel=section.querySelector('.panel');panel.innerHTML='<h2>All submitted results</h2><p class="muted" id="adminResultsSummary"></p>';const liveSummary=panel.querySelector('#adminResultsSummary');if(liveSummary){const total=d.results.length;const avg=total?d.results.reduce((a,x)=>a+Number(x.score||0),0)/total:0;liveSummary.textContent=`${total} completed test attempts · ${avg.toFixed(1)}% average score.`;}const table=document.createElement('table');table.innerHTML='<thead><tr><th>Student</th><th>Email</th><th>Test</th><th>Score</th><th>Correct</th><th>Date</th></tr></thead><tbody></tbody>';const body=table.querySelector('tbody');d.results.forEach(r=>{const tr=document.createElement('tr');[r.name,r.email,r.test_name,r.score+'%',r.correct+'/'+r.total,new Date(r.submitted_at).toLocaleString()].forEach(v=>{const td=document.createElement('td');td.textContent=v;tr.appendChild(td)});body.appendChild(tr)});panel.appendChild(table)}catch(e){toast(e.message)}}

document.getElementById('adminPasswordForm')?.addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/admin/password',{method:'POST',body:JSON.stringify({current_password:document.getElementById('currentAdminPassword').value,new_password:document.getElementById('newAdminPassword').value})});document.getElementById('adminPasswordMessage').textContent='Password updated successfully.';document.getElementById('adminPasswordForm').reset()}catch(err){document.getElementById('adminPasswordMessage').textContent=err.message}});


// Manual test creation: select existing Question Bank records and publish them as a new test.
const manualTestSelected = new Set();
function updateManualTestSelection(){
 const count=manualTestSelected.size;const el=document.getElementById('manualQuestionCount');if(el)el.textContent=`${count} question${count===1?'':'s'} selected`;
 const btn=document.getElementById('selectAllManualQuestions');if(btn){const all=[...document.querySelectorAll('#manualTestQuestionList input[data-manual-qid]')];btn.textContent=all.length&&all.every(x=>x.checked)?'Deselect All':'Select All';}
}
async function loadManualTestQuestions(){
 const host=document.getElementById('manualTestQuestionList');if(!host)return;host.innerHTML='<p class="muted">Loading Question Bank...</p>';
 try{const d=await api('/api/admin/questions');host.innerHTML='';
  if(!d.questions.length){host.innerHTML='<p class="muted">Question Bank is empty. Upload or add questions first.</p>';updateManualTestSelection();return;}
  d.questions.forEach(q=>{const row=document.createElement('label');row.className='manual-test-question';const cb=document.createElement('input');cb.type='checkbox';cb.dataset.manualQid='1';cb.value=q.id;cb.checked=manualTestSelected.has(Number(q.id));cb.addEventListener('change',()=>{if(cb.checked)manualTestSelected.add(Number(q.id));else manualTestSelected.delete(Number(q.id));updateManualTestSelection()});const body=document.createElement('span');const title=document.createElement('b');title.textContent=q.question;const meta=document.createElement('small');meta.textContent=`${q.category||'Uncategorized'} · ${q.topic||'General'} · ${q.difficulty||'Medium'} · ID ${q.id}`;body.append(title,meta);row.append(cb,body);host.appendChild(row)});updateManualTestSelection();
 }catch(e){host.innerHTML='';const err=document.createElement('p');err.className='muted';err.textContent=e.message;host.appendChild(err)}
}
document.getElementById('toggleManualTest')?.addEventListener('click',()=>{const panel=document.getElementById('manualTestPanel');const opening=panel.classList.toggle('hidden')===false;document.getElementById('toggleManualTest').textContent=opening?'− Close Manual Test':'＋ Create Test Manually';if(opening)loadManualTestQuestions()});
document.getElementById('saveManualTestQuestion')?.addEventListener('click',async()=>{
 const val=id=>document.getElementById(id).value.trim();
 const msg=document.getElementById('manualTestQuestionSaveMessage');
 const q={question:val('manualTestQuestionText'),category:val('manualTestQuestionCategory'),topic:val('manualTestQuestionTopic'),difficulty:val('manualTestQuestionDifficulty'),marks:Number(val('manualTestQuestionMarks')||1),options:{A:val('manualTestOptionA'),B:val('manualTestOptionB'),C:val('manualTestOptionC'),D:val('manualTestOptionD')},answer:val('manualTestCorrectAnswer'),explanation:val('manualTestQuestionExplanation')};
 try{
  if(!q.question)throw Error('Enter the question text.');
  if(Object.values(q.options).some(x=>!x))throw Error('Fill all four options.');
  if(!q.answer)throw Error('Select the correct answer.');
  if(!Number.isInteger(q.marks)||q.marks<1||q.marks>100)throw Error('Marks must be between 1 and 100.');
  const result=await api('/api/admin/questions',{method:'POST',body:JSON.stringify(q)});
  if(result.id)manualTestSelected.add(Number(result.id));
  msg.textContent='Question saved to Question Bank and added to this test.';
  ['manualTestQuestionText','manualTestQuestionTopic','manualTestOptionA','manualTestOptionB','manualTestOptionC','manualTestOptionD','manualTestQuestionExplanation'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('manualTestQuestionCategory').value='Quantitative Aptitude';document.getElementById('manualTestQuestionDifficulty').value='Medium';document.getElementById('manualTestQuestionMarks').value='1';document.getElementById('manualTestCorrectAnswer').value='';
  await loadManualTestQuestions();
  if(result.id){const box=document.querySelector(`#manualTestQuestionList input[data-manual-qid][value="${result.id}"]`);if(box){box.checked=true;manualTestSelected.add(Number(result.id));updateManualTestSelection();}}
 }catch(e){msg.textContent=e.message;toast(e.message)}
});
document.getElementById('refreshManualQuestions')?.addEventListener('click',loadManualTestQuestions);
document.getElementById('selectAllManualQuestions')?.addEventListener('click',()=>{const boxes=[...document.querySelectorAll('#manualTestQuestionList input[data-manual-qid]')];const all=boxes.length&&boxes.every(x=>x.checked);boxes.forEach(x=>{x.checked=!all;if(x.checked)manualTestSelected.add(Number(x.value));else manualTestSelected.delete(Number(x.value))});updateManualTestSelection()});
document.getElementById('createManualTest')?.addEventListener('click',async()=>{
 const title=document.getElementById('manualTestTitle').value.trim();const category=document.getElementById('manualTestCategory').value;const duration=Number(document.getElementById('manualTestDuration').value||30);const description=document.getElementById('manualTestDescription').value.trim();const msg=document.getElementById('manualTestMessage');
 try{if(!title)throw Error('Enter a test title.');if(!Number.isInteger(duration)||duration<1||duration>300)throw Error('Duration must be between 1 and 300 minutes.');const ids=[...manualTestSelected];if(!ids.length)throw Error('Select at least one question from the Question Bank.');
  const result=await api('/api/admin/tests',{method:'POST',body:JSON.stringify({title,category,description,question_count:ids.length,duration_minutes:duration,question_ids:ids})});msg.textContent=`Test created successfully with ${ids.length} selected questions (Test ID: ${result.id}).`;toast('Manual test created and published');document.getElementById('manualTestTitle').value='';document.getElementById('manualTestDescription').value='';manualTestSelected.clear();await loadTests();await loadManualTestQuestions();
 }catch(e){msg.textContent=e.message;toast(e.message)}
});

// Upload Company, Mock, or Aptitude tests from a JSON question bank.
const uploadType=document.getElementById('testUploadType');
function syncUploadType(){const isCompany=uploadType?.value==='company';document.getElementById('companyNameWrap')?.classList.toggle('hidden',!isCompany);document.getElementById('companyTestDuration').value=isCompany?'60':(uploadType?.value==='mock'?'60':'30')}
document.getElementById('companyNameSelect')?.addEventListener('change',e=>{const fresh=e.target.value==='__new__';document.getElementById('companyName').classList.toggle('hidden',!fresh);if(fresh)document.getElementById('companyName').focus();else document.getElementById('companyName').value=e.target.value;});
uploadType?.addEventListener('change',syncUploadType);syncUploadType();
document.getElementById('uploadCompanyTest')?.addEventListener('click',async()=>{
 const type=uploadType?.value||'company';const pick=document.getElementById('companyNameSelect')?.value||'';const company=(pick==='__new__'?document.getElementById('companyName').value:pick).trim();
 const title=document.getElementById('companyTestTitle').value.trim();const duration=Number(document.getElementById('companyTestDuration').value||60);
 const file=document.getElementById('companyQuestionsFile').files[0];const msg=document.getElementById('companyUploadMessage');
 try{
  if(type==='company'&&!company)throw Error('Enter company name.');if(!title)throw Error('Enter test title.');if(!file)throw Error('Choose a questions JSON file.');
  const data=JSON.parse(await file.text());const questions=Array.isArray(data)?data:data.questions;
  if(!Array.isArray(questions)||!questions.length)throw Error('JSON must contain a non-empty questions array.');
  const result=await api('/api/admin/company-tests',{method:'POST',body:JSON.stringify({test_type:type,company_name:company,title,duration_minutes:duration,questions})});
  msg.textContent=`Created ${result.test_type} test with ${result.question_count} questions. Imported: ${result.imported}; duplicates reused: ${result.duplicates}.`;
  toast('Test published');loadTests();loadCompanies();document.getElementById('companyTestTitle').value='';document.getElementById('companyQuestionsFile').value='';
 }catch(e){msg.textContent=e.message;toast(e.message)}
});
