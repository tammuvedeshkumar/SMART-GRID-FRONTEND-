const API = import.meta.env.VITE_API_URL || 'https://grid-backend-4.onrender.com';

// Check backend health
(async()=>{
  console.log('📡 Connectivity check to:', API);
  try{
    const start = Date.now();
    const r = await fetch(`${API}/health`, { signal: AbortSignal.timeout(10000) });
    const d = await r.json();
    console.log(`✅ Backend online (${Date.now() - start}ms):`, d);
    document.getElementById('sysStatus').textContent = 'All systems operational';
    document.querySelector('.pulse').style.background = '#00d4aa';
  }catch(err){
    console.error('❌ Backend connection failed:', err);
    document.getElementById('sysStatus').textContent = 'Backend offline — start the server first';
    document.querySelector('.pulse').style.background = '#ef4444';
  }
})();

// Toggle password visibility
document.getElementById('togglePwd').addEventListener('click',()=>{
  const p=document.getElementById('password');
  p.type=p.type==='password'?'text':'password';
});

// Login form submission
document.getElementById('loginForm').addEventListener('submit',async(e)=>{
  e.preventDefault();
  const btn=document.getElementById('loginBtn');
  const err=document.getElementById('errorMsg');
  const email=document.getElementById('email').value.trim();
  const password=document.getElementById('password').value;

  btn.classList.add('loading');
  btn.disabled=true;
  err.classList.remove('show');

  try{
    const res=await fetch(`${API}/api/auth/login`,{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({email,password}),
    });
    
    if(!res.ok){
      if(res.status === 401) {
        err.textContent = 'Invalid email or password. Please try again.';
      } else if(res.status === 422) {
        err.textContent = 'Invalid request format. Contact support.';
      } else {
        err.textContent = 'Server error (' + res.status + '). Please try again later.';
      }
      err.classList.add('show');
      btn.classList.remove('loading');
      btn.disabled=false;
      return;
    }
    
    const data=await res.json();
    localStorage.setItem('gg_token',data.access_token);
    localStorage.setItem('gg_user',JSON.stringify(data.user));
    window.location.href='app.html';
  }catch(e){
    console.error('Login error:', e);
    err.textContent = 'Cannot reach server. Make sure the backend is running.';
    err.classList.add('show');
    btn.classList.remove('loading');
    btn.disabled=false;
  }
});

// Pre-fill if token exists
if(localStorage.getItem('gg_token')){window.location.href='app.html';}

// Register Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(reg => {
      console.log('SW Registered:', reg.scope);
    }).catch(err => {
      console.log('SW Registration Failed:', err);
    });
  });
}
