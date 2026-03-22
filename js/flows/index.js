/* ── FLOW · INDEX · Landing page scripts ── */

// Hora España (Europe/Madrid) — referencia operativa
(function(){
  const el=document.getElementById('hdr-clock');
  const fmt=new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
  function tick(){
    const p=fmt.formatToParts(new Date());
    const g=t=>(p.find(x=>x.type===t)||{}).value||'00';
    el.textContent=`${g('hour')}:${g('minute')}:${g('second')}`;
  }
  tick();setInterval(tick,1000);
})();

// Feedback: modal + lista bajo equipos HGU (localStorage)
(function(){
  const STORAGE='inelcom_feedback_v1';
  const MAX=500;
  const backdrop=document.getElementById('modal-feedback-backdrop');
  const dialog=document.getElementById('modal-feedback');
  const openBtn=document.getElementById('open-feedback');
  const form=document.getElementById('form-feedback');
  const nameEl=document.getElementById('fb-name');
  const textEl=document.getElementById('fb-text');
  const countEl=document.getElementById('fb-count');
  const errEl=document.getElementById('fb-err');
  const listEl=document.getElementById('feedback-list');
  const emptyEl=document.getElementById('feedback-empty');
  const btnCancel=document.getElementById('fb-cancel');

  function load(){
    try{
      const raw=localStorage.getItem(STORAGE);
      if(!raw)return [];
      const a=JSON.parse(raw);
      return Array.isArray(a)?a:[];
    }catch(e){return[];}
  }
  function save(items){localStorage.setItem(STORAGE,JSON.stringify(items));}
  function esc(s){
    const d=document.createElement('div');
    d.textContent=s;
    return d.innerHTML;
  }
  function render(){
    const items=load().sort((a,b)=>(b.ts||0)-(a.ts||0));
    listEl.innerHTML='';
    if(!items.length){
      emptyEl.hidden=false;
      return;
    }
    emptyEl.hidden=true;
    for(const it of items){
      const div=document.createElement('div');
      div.className='feedback-item';
      const when=it.ts?new Date(it.ts).toLocaleString('es-ES',{timeZone:'Europe/Madrid',dateStyle:'short',timeStyle:'short'}):'';
      div.innerHTML=`<div class="feedback-item-name">${esc(it.name||'Anónimo')}</div><div class="feedback-item-text">${esc(it.text||'').replace(/\n/g,'<br>')}</div><div class="feedback-item-date">${esc(when)}</div>`;
      listEl.appendChild(div);
    }
  }
  function openModal(){
    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden','false');
    document.body.style.overflow='hidden';
    errEl.textContent='';
    nameEl.focus();
  }
  function closeModal(){
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden','true');
    document.body.style.overflow='';
  }
  function updateCount(){
    const n=textEl.value.length;
    countEl.textContent=`${n} / ${MAX}`;
    countEl.style.color=n>MAX?'var(--red)':'var(--text3)';
  }

  openBtn.addEventListener('click',openModal);
  btnCancel.addEventListener('click',closeModal);
  dialog.addEventListener('click',function(e){e.stopPropagation();});
  backdrop.addEventListener('click',closeModal);
  textEl.addEventListener('input',updateCount);
  updateCount();

  form.addEventListener('submit',function(e){
    e.preventDefault();
    errEl.textContent='';
    const name=nameEl.value.trim();
    const text=textEl.value.trim();
    if(!name){errEl.textContent='Indica un nombre.';nameEl.focus();return;}
    if(!text){errEl.textContent='Escribe un comentario.';textEl.focus();return;}
    if(text.length>MAX){errEl.textContent=`Máximo ${MAX} caracteres.`;textEl.focus();return;}
    const items=load();
    items.push({name,text,ts:Date.now()});
    save(items);
    render();
    form.reset();
    updateCount();
    closeModal();
  });

  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&backdrop.classList.contains('is-open'))closeModal();
  });

  render();
})();

// Ver más / menos · accesos extra
(function(){
  const w=document.getElementById('tools-wrap');
  const btn=document.getElementById('tools-toggle');
  const lbl=btn.querySelector('.tools-more-label');
  btn.addEventListener('click',()=>{
    const open=w.classList.toggle('is-open');
    btn.setAttribute('aria-expanded',open);
    lbl.textContent=open?'Ver menos':'Ver más enlaces';
  });
})();

// Toggle notas
function toggleNota(btn){
  const full=btn.nextElementSibling;
  const open=full.classList.toggle('open');
  btn.textContent=open?'▾ Ocultar':'▸ Ver más';
}
