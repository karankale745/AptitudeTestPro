const grid=document.getElementById('publicTestGrid');
const year=document.getElementById('year');
if(year) year.textContent=new Date().getFullYear();
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function testIcon(t,i){
 const v=(String(t.category||'')+' '+String(t.title||'')).toLowerCase();
 if(/technical|program|python|sql|coding|computer/.test(v))return '‹/›';
 if(/placement|company|tcs|infosys|wipro|accenture/.test(v))return '▣';
 if(/mock|full/.test(v))return '🎓';
 if(/reason|logic/.test(v))return '🧩';
 return ['▦','‹/›','▣','🎓'][i%4];
}
async function loadPublicTests(){
 if(!grid)return;
 try{
  const r=await fetch('/api/tests');const d=await r.json();
  if(!r.ok)throw new Error(d.error||'Could not load tests');
  grid.innerHTML='';
  if(!d.tests?.length){grid.innerHTML='<div class="empty-tests">No tests are published yet. Please check again soon.</div>';return}
  d.tests.forEach((t,i)=>{
   const card=document.createElement('article');card.className='test-card';
   card.innerHTML=`<div class="test-icon">${testIcon(t,i)}</div><div class="test-copy"><h3>${esc(t.title)}</h3><p>${esc(t.description||'Practice and improve your skills.')}</p></div><div class="test-meta"><span>⊙ &nbsp;${Number(t.question_count)||0} Questions</span><span>◷ &nbsp;${Number(t.duration_minutes)||0} Min</span></div><a class="start-btn ${['purple-btn','green-btn','orange-btn','blue-btn'][i%4]}" href="auth.html">Start Test &nbsp;→</a>`;
   card.querySelector('.start-btn').addEventListener('click',()=>sessionStorage.setItem('pendingTestId',String(t.id)));
   grid.appendChild(card);
  });
 }catch(e){grid.innerHTML='<div class="empty-tests">Tests could not be loaded. Please refresh the page or try again later.</div>'}
}
loadPublicTests();

document.addEventListener('DOMContentLoaded',()=>{
 const toggle=document.getElementById('menuToggle');
 const links=document.getElementById('navLinks');
 if(toggle&&links){
  toggle.addEventListener('click',()=>{
   const opened=links.classList.toggle('open');
   toggle.setAttribute('aria-expanded',String(opened));
   toggle.textContent=opened?'✕':'☰';
  });
  links.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{
   links.classList.remove('open');toggle.setAttribute('aria-expanded','false');toggle.textContent='☰';
  }));
 }
});
