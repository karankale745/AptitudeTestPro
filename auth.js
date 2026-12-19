let registering=false;
const $=id=>document.getElementById(id);
async function afterLogin(){
  const pending=sessionStorage.getItem('pendingTestId');
  if(pending){
    try{
      const r=await fetch('/api/tests/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({test_id:Number(pending)})});
      const d=await r.json();
      if(!r.ok)throw new Error(d.error||('Could not start test (HTTP '+r.status+')'));
      sessionStorage.removeItem('pendingTestId');
      sessionStorage.setItem('activeAttemptId',d.attempt_id);
      location.href='test.html';
      return;
    }catch(e){$('authError').textContent=e.message;return}
  }
  const target=sessionStorage.getItem('afterLogin')||'index.html';
  sessionStorage.removeItem('afterLogin');
  location.href=target;
}
$('authToggle').onclick=()=>{
  registering=!registering;
  $('nameWrap').classList.toggle('hidden',!registering);
  $('studentName').required=registering;
  $('authTitle').textContent=registering?'Create your account':'Welcome back';
  $('authSubmit').textContent=registering?'Create account':'Sign in';
  $('authToggle').textContent=registering?'Already registered? Sign in':'Create a new account';
  $('studentPassword').autocomplete=registering?'new-password':'current-password';
  $('authError').textContent='';
};
$('studentAuth').onsubmit=async e=>{
  e.preventDefault();$('authError').textContent='Please wait…';
  try{
    const r=await fetch(registering?'/api/student/register':'/api/student/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:$('studentName').value,email:$('studentEmail').value,password:$('studentPassword').value})});
    const d=await r.json();if(!r.ok)throw Error(d.error||'Unable to continue');await afterLogin();
  }catch(err){$('authError').textContent=err.message}
};
async function setupGoogle(){
  try{
    const cfg=await fetch('/api/config').then(r=>r.json());
    if(!cfg.google_client_id){$('googleSignInButton').innerHTML='<button class=\"google-not-configured\" type=\"button\" disabled><img src=\"https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg\" alt=\"\">Continue with Google</button>';$('googleAuthHint').textContent='Google sign-in is not configured yet. Add your Web OAuth Client ID to the local .env file or Render Environment, then restart/redeploy.';return}
    let tries=0;
    const wait=setInterval(()=>{
      tries++;
      if(window.google?.accounts?.id){
        clearInterval(wait);
        google.accounts.id.initialize({client_id:cfg.google_client_id,callback:async response=>{
          $('authError').textContent='Verifying Google account…';
          try{
            const r=await fetch('/api/student/google-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential:response.credential})});
            const d=await r.json();if(!r.ok)throw Error(d.error||'Google sign-in failed');await afterLogin();
          }catch(err){$('authError').textContent=err.message}
        }});
        google.accounts.id.renderButton($('googleSignInButton'),{type:'standard',theme:'outline',size:'large',text:'continue_with',shape:'pill',width:320,logo_alignment:'left'});
        $('googleAuthHint').textContent='Secure sign-in with your Google account.';
      }else if(tries>=50){clearInterval(wait);$('googleAuthHint').textContent='Google sign-in could not load. Check your internet connection and Client ID.'}
    },200);
  }catch(e){$('googleAuthHint').textContent='Google Sign-In is currently unavailable.'}
}
setupGoogle();
