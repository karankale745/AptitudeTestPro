
const API = '';
(async()=>{try{const r=await fetch('/api/student/me');if(!r.ok){sessionStorage.setItem('afterLogin','index.html');location.replace('auth.html')}}catch(e){location.replace('auth.html')}})();
function showPage(id){
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active-page'));
  const page=document.getElementById(id); if(page) page.classList.add('active-page');
  document.querySelectorAll('.nav-link[data-page]').forEach(a=>a.classList.toggle('active',a.dataset.page===id));
  history.replaceState(null,'','#'+id);
  document.getElementById('sidebar').classList.remove('open');
  if(id==='results') loadStudentResults();
  if(id==='analytics') loadAnalytics();
  if(id==='leaderboard') loadLeaderboard();
  if(id==='aptitude'||id==='company'||id==='mock') loadAvailableTests();
}
document.querySelectorAll('.nav-link[data-page],a[data-page]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();showPage(a.dataset.page)}));
document.getElementById('menuBtn').addEventListener('click',()=>document.getElementById('sidebar').classList.toggle('open'));
function toast(message){const t=document.getElementById('toast');t.textContent=message;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2400)}
async function api(url,options={}){const r=await fetch(url,{headers:{'Content-Type':'application/json',...(options.headers||{})},...options});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Server error');return d}
async function loadDashboard(){
 try{
  const d=await api('/api/student/dashboard');
  const cards=document.querySelectorAll('#dashboard .stats-grid .stat-card');
  if(cards[0])cards[0].querySelector('.stat-number').textContent=d.tests_attempted;
  if(cards[1])cards[1].querySelector('.stat-number').textContent=d.average_score+'%';
  if(cards[2])cards[2].querySelector('.stat-number').textContent=d.accuracy+'%';
  if(cards[3])cards[3].querySelector('.stat-number').textContent=d.best_score+'%';
  const recent=document.querySelector('#dashboard .recent');
  if(recent){recent.querySelectorAll('.recent-item').forEach(x=>x.remove());document.getElementById('recentEmpty')?.remove();if(!d.recent.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='No completed tests yet.';recent.appendChild(empty)}d.recent.forEach(x=>{const el=document.createElement('div');el.className='recent-item';el.innerHTML=`<div class="test-icon blue-bg">▣</div><div class="recent-info"><b></b><small></small></div><strong class="score"></strong>`;el.querySelector('b').textContent=x.test_name;el.querySelector('small').textContent=new Date(x.created_at).toLocaleDateString()+' · '+x.total_questions+' Questions';el.querySelector('.score').textContent=x.score+'%';recent.appendChild(el)})}
  const canvas=document.getElementById('performanceChart');if(canvas&&window.Chart){if(window.studentPerformanceChart)window.studentPerformanceChart.destroy();const items=[...(d.recent||[])].reverse();window.studentPerformanceChart=new Chart(canvas,{type:'line',data:{labels:items.length?items.map(x=>new Date(x.created_at).toLocaleDateString()):['No attempts yet'],datasets:[{label:'Score (%)',data:items.length?items.map(x=>Number(x.score)||0):[0],borderColor:'#1459ed',backgroundColor:'rgba(38,103,245,.14)',borderWidth:3,fill:true,tension:0,pointRadius:6,pointHoverRadius:8,pointBackgroundColor:'#1459ed',spanGaps:true}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,max:100,ticks:{stepSize:20}},x:{grid:{display:false}}}}})}
  loadAnalytics();loadBankDistribution();
 }catch(e){if(e.message.includes('login')){sessionStorage.setItem('afterLogin','index.html');location.href='auth.html'}else console.warn(e)}
}
async function loadBankDistribution(){try{const d=await api('/api/student/question-bank/summary');const cats=document.getElementById('studentCategoryBreakdown');const levs=document.getElementById('studentLevelBreakdown');const cards=document.getElementById('studentQuestionCategories');if(cats){cats.innerHTML='';if(!d.categories.length)cats.textContent='No questions have been uploaded yet.';d.categories.forEach(x=>{const row=document.createElement('p');row.textContent=`${x.category} — ${x.count} questions`;cats.appendChild(row)})}if(levs){levs.innerHTML='';if(!d.levels.length)levs.textContent='No question levels available yet.';(d.levels||[]).forEach(x=>{const row=document.createElement('p');row.textContent=`${x.level} — ${x.count} questions`;levs.appendChild(row)})}if(cards){cards.innerHTML='';if(!d.categories.length){cards.textContent='No question categories uploaded yet.'}d.categories.forEach(x=>{const card=document.createElement('article');card.className='category-card';const title=document.createElement('h3');title.textContent=x.category;const count=document.createElement('p');count.textContent=`${x.count} questions available`;card.append(title,count);cards.appendChild(card)})}}catch(e){console.warn('Question bank distribution unavailable',e.message)}}
async function loadAvailableTests(){
 try{
  const d=await api('/api/tests');
  const targets=[['aptitude',t=>true],['company',t=>/tcs|infosys|wipro|accenture|company|placement/i.test(t.title+' '+t.category)],['mock',t=>/mock|full.length|general aptitude/i.test(t.title+' '+t.category)]];
  targets.forEach(([id,filter])=>{const section=document.getElementById(id);const grid=section?.querySelector('.test-grid');if(!grid)return;const list=d.tests.filter(filter);grid.innerHTML='';if(!list.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='No active tests available yet.';grid.appendChild(empty);return}list.forEach(t=>{const card=document.createElement('article');card.className='test-card';card.innerHTML='<span class="pill blue-pill"></span><h3></h3><p></p><div class="test-meta"></div><button class="btn btn-primary full">Start Test →</button>';card.querySelector('.pill').textContent=(t.category||'General Aptitude').toUpperCase();card.querySelector('h3').textContent=t.title;card.querySelector('p').textContent=t.description||'Practice and improve your skills.';card.querySelector('.test-meta').textContent=`${t.question_count} Questions · ${t.duration_minutes} Minutes · ${t.difficulty||'Mixed levels'}`;card.querySelector('button').onclick=()=>startTest(t.id);grid.appendChild(card)})});
 }catch(e){if(e.message.includes('login'))location.href='auth.html';else console.warn(e)}
}
async function startTest(testId=null){
 try{const d=await api('/api/tests/start',{method:'POST',body:JSON.stringify({test_id:testId})});sessionStorage.setItem('activeAttemptId',d.attempt_id);location.href='test.html'}
 catch(e){toast(e.message)}
}
async function loadStudentResults(){
 try{const d=await api('/api/student/results');const table=document.querySelector('#results tbody');if(!table)return;table.innerHTML='';d.results.forEach(r=>{const tr=document.createElement('tr');[r.test_name,new Date(r.created_at).toLocaleDateString(),r.total,r.score+'%','Completed'].forEach((v,i)=>{const td=document.createElement('td');td.textContent=v;if(i===3)td.innerHTML=`<b class="score">${v}</b>`;tr.appendChild(td)});table.appendChild(tr)})}catch(e){toast(e.message)}
}
async function loadAnalytics(){
 try{
  const d=await api('/api/student/analytics');
  const set=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value};
  set('analyticsAccuracy',`${d.overall_accuracy}%`);
  const mins=Math.floor((d.average_time_seconds||0)/60),secs=(d.average_time_seconds||0)%60;
  set('analyticsAverageTime',d.tests_attempted?`${mins}m ${secs}s`:'—');
  set('analyticsStreak',`${d.day_streak} ${d.day_streak===1?'day':'days'}`);
  set('analyticsRanking',d.ranking);
  const box=document.getElementById('categoryAnalytics');if(box)box.innerHTML='';
  const cats=document.getElementById('studentCategoryBreakdown');if(cats)cats.innerHTML='';
  const levs=document.getElementById('studentLevelBreakdown');if(levs)levs.innerHTML='';
  if(!d.categories.length){if(box)box.textContent='No completed question data yet.';if(cats)cats.textContent='No completed tests yet.';if(levs)levs.textContent='No completed tests yet.';return;}
  d.categories.forEach(x=>{
   const p=document.createElement('p');p.textContent=`${x.category}: ${x.correct}/${x.questions} correct · ${x.accuracy}% accuracy`;box?.appendChild(p);
   if(cats){const row=document.createElement('p');row.textContent=`${x.category} — ${x.correct}/${x.questions} correct (${x.accuracy}%)`;cats.appendChild(row);}
  });
  (d.levels||[]).forEach(x=>{if(levs){const row=document.createElement('p');row.textContent=`${x.level} — ${x.correct}/${x.questions} correct (${x.accuracy}%)`;levs.appendChild(row);}});
 }catch(e){toast(e.message)}
}
async function loadLeaderboard(){try{const d=await api('/api/student/leaderboard');const tb=document.querySelector('#leaderboard tbody');tb.innerHTML='';d.rows.forEach((x,i)=>{const tr=document.createElement('tr');[i+1,x.name,x.tests,x.average+'%'].forEach(v=>{const td=document.createElement('td');td.textContent=v;tr.appendChild(td)});tb.appendChild(tr)})}catch(e){toast(e.message)}}
async function studentLogout(){try{await api('/api/student/logout',{method:'POST',body:'{}'})}catch(e){}sessionStorage.clear();location.href='auth.html'}
document.getElementById('studentLogout')?.addEventListener('click',studentLogout);document.getElementById('studentLogoutSettings')?.addEventListener('click',studentLogout);
if(location.hash&&document.getElementById(location.hash.slice(1)))showPage(location.hash.slice(1));
(async()=>{try{const u=await api('/api/student/me');const name=u.name.split(' ')[0];const welcome=document.querySelector('#dashboard .welcome-row h1');if(welcome)welcome.textContent='Welcome back, '+name+'! 👋';const profile=document.querySelector('#profile .profile-panel');if(profile){profile.querySelector('h2').textContent=u.name;profile.querySelector('.muted').textContent='Student · Aptitude Test Pro';profile.querySelector('p:last-child').textContent='Email: '+u.email}}catch(e){}})();loadDashboard();loadAvailableTests();
