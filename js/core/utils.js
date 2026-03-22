/* ── CORE · UTILS · Timer, trail, speech helpers ── */
/* Expuesto en window.AppUtils */

(function(){

  /* ── Timer de llamada ── */
  let timerInterval = null;
  let timerStart = null;

  function iniciarTimer(){
    timerStart = Date.now();
    timerInterval = setInterval(function(){
      const e = Math.floor((Date.now() - timerStart) / 1000);
      const el = document.getElementById('call-timer');
      if(el){
        el.textContent = String(Math.floor(e/60)).padStart(2,'0') + ':' + String(e%60).padStart(2,'0');
        el.style.color = e >= 480 ? 'var(--red)' : 'var(--amber)';
      }
    }, 1000);
  }

  function resetTimer(){
    if(timerInterval) clearInterval(timerInterval);
    timerInterval = null;
    timerStart = null;
    const el = document.getElementById('call-timer');
    if(el){ el.textContent = '00:00'; el.style.color = 'var(--amber)'; }
  }

  /* ── Trail / breadcrumb ── */
  function renderTrail(trail){
    const list  = document.getElementById('trail-list');
    const empty = document.getElementById('sidebar-empty');
    const count = document.getElementById('sidebar-count');
    if(!list) return;
    if(trail.length === 0){
      list.classList.add('hidden');
      if(empty) empty.classList.remove('hidden');
      if(count) count.classList.remove('visible');
      return;
    }
    list.classList.remove('hidden');
    if(empty) empty.classList.add('hidden');
    if(count){ count.textContent = trail.length; count.classList.add('visible'); }
    list.innerHTML = trail.map(function(item){
      let bc = 'badge-ok', bl = 'HECHO';
      if(item.respuesta === 'si'){ bc = 'badge-si'; bl = 'SÍ'; }
      if(item.respuesta === 'no'){ bc = 'badge-no'; bl = 'NO'; }
      return '<div class="trail-item">'
        + '<span class="trail-num">' + String(item.paso).padStart(2,'0') + '</span>'
        + '<span class="trail-q">' + item.label + '</span>'
        + '<span class="trail-badge ' + bc + '">' + bl + '</span>'
        + '</div>';
    }).join('');
    list.scrollTop = list.scrollHeight;
  }

  /* ── Speech helpers ── */
  function showSpeechIn(elId, texto, regenFn){
    const el = document.getElementById(elId);
    if(!el) return;
    const uid = elId.replace(/[^a-z0-9]/gi, '_');
    el.style.display = 'block';
    el.innerHTML = '<div class="speech-output" id="st_' + uid + '">' + texto + '</div>'
      + '<div class="speech-actions">'
      + '<button class="speech-action-btn" id="sc_' + uid + '" onclick="AppUtils.cpSpeech(\'st_' + uid + '\',\'sc_' + uid + '\')">Copiar texto</button>'
      + '<button class="speech-action-btn" onclick="' + regenFn + '">↺ Regenerar</button>'
      + '</div>';
  }

  function cpSpeech(tId, bId){
    const el = document.getElementById(tId);
    if(!el) return;
    navigator.clipboard.writeText(el.textContent).then(function(){
      const b = document.getElementById(bId);
      if(!b) return;
      b.textContent = '¡Copiado!';
      b.classList.add('copied');
      setTimeout(function(){ b.textContent = 'Copiar texto'; b.classList.remove('copied'); }, 2000);
    });
  }

  function loadingInSpeech(elId){
    const el = document.getElementById(elId);
    if(!el) return;
    el.style.display = 'block';
    el.innerHTML = '<div class="speech-output"><div class="loading-row"><div class="spinner"></div>Generando speech...</div></div>';
  }

  window.AppUtils = { iniciarTimer, resetTimer, renderTrail, showSpeechIn, cpSpeech, loadingInSpeech };
})();
