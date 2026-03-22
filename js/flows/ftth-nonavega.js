/* ── FLOW · FTTH NO NAVEGA · Árbol de diagnóstico ── */
/* Requiere: window.AppAPI (api.js) */

async function callAI(prompt, maxTokens=500){ return window.AppAPI.callAI(prompt, maxTokens); }

const S={cif:'',nombre:'',linea:'',telContacto:'',horaDesde:'',horaHasta:'',esLineaFija:false,tipoConexion:'',resultadoPing:'',equipoIntegrado:null,telAlternativo:'',estadoGPON:'',estadoOLT:'',estadoAutofind:'',noCoopera:false,pasoNoCoopera:'',trail:[],historialPasos:[],resultado:'',motivoFin:''};

// Timer de llamada
let timerInterval=null, timerStart=null;
function iniciarTimer(){
  timerStart=Date.now();
  timerInterval=setInterval(()=>{
    const e=Math.floor((Date.now()-timerStart)/1000);
    const el=document.getElementById('call-timer');
    if(el){ el.textContent=`${String(Math.floor(e/60)).padStart(2,'0')}:${String(e%60).padStart(2,'0')}`;
      el.style.color=e>=480?'var(--red)':e>=300?'var(--amber)':'var(--amber)'; }
  },1000);
}
function resetTimer(){
  if(timerInterval)clearInterval(timerInterval);
  const el=document.getElementById('call-timer');
  if(el){el.textContent='00:00';el.style.color='var(--amber)';}
}

const pasos={
  1:{tipo:'v',tag:'VALIDACIÓN',tagCls:'tag-v',pregunta:'¿Es una línea IP Gestión?',hint:'Verificar en Magia → Clase de Servicio. Las líneas IP Gestión solo tienen VOZ, nunca DATOS.',tool:'Magia',si:'info:ip_gestion',no:2},
  2:{tipo:'v',tag:'VALIDACIÓN',tagCls:'tag-v',pregunta:'¿Existe incidencia masiva o afectación activa en la zona?',hint:'Consultar en Magia y Arte. Si hay afectación, informar al cliente y no intervenir.',tool:'Magia / Arte',si:'info:masiva',no:3},
  3:{tipo:'v',tag:'VALIDACIÓN',tagCls:'tag-v',pregunta:'¿El cliente tiene órdenes pendientes o incidencias pendientes?',hint:'Verificar en Magia: órdenes en curso, incidencias previas abiertas, estado de línea.',tool:'Magia',si:'comercial:orden_pendiente',no:4},
  4:{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿Todos los equipos están encendidos?',hint:'Pedir al cliente que compruebe visualmente todos los dispositivos de red.',si:5,no:'4b'},
  '4b':{tipo:'a',tag:'ACCIÓN CLIENTE',tagCls:'tag-a',pregunta:'Indicar al cliente que encienda todos los equipos de red y espere 1 minuto.',hint:'Esperar confirmación del cliente antes de continuar.',ok:5},
  5:{tipo:'v',tag:'VALIDACIÓN MAGIA',tagCls:'tag-v',pregunta:'¿El puerto GPON o la tarjeta OLT están en estado DISABLED?',hint:'Comprobar estado en Magia.',tool:'Magia',si:'sam:gpon_disabled',no:6,onSi:()=>{S.estadoGPON='disabled';S.estadoOLT='disabled';},onNo:()=>{S.estadoGPON='enabled';S.estadoOLT='enabled';}},
  6:{tipo:'v',tag:'VALIDACIÓN MAGIA',tagCls:'tag-v',pregunta:'¿La ONT se encuentra en estado AUTOFIND?',hint:'Verificar estado de la ONT en Magia.',tool:'Magia',si:'sam:autofind',no:7,onSi:()=>{S.estadoAutofind='si';},onNo:()=>{S.estadoAutofind='no';}},
  7:{tipo:'v',tag:'VERIFICACIÓN',tagCls:'tag-warn',pregunta:'¿El cliente está llamando desde la misma línea fija afectada?',hint:'IMPORTANTE: Si llama desde la línea afectada, NO hacer reinicio eléctrico ni reset — se cortaría la llamada.',si:'7b',no:8,onSi:()=>{S.esLineaFija=true;},onNo:()=>{S.esLineaFija=false;}},
  '7b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El cliente puede facilitarnos un número alternativo (móvil u otro fijo) para devolverle la llamada y realizar las pruebas?',hint:'El cliente llama desde la línea afectada — no podemos hacer reinicio ni reset sin cortarle. Necesitamos un número alternativo para llamarle y ejecutar las pruebas directamente en el router.',especial:'opciones_linea_fija'},
  8:{tipo:'v',tag:'VERIFICACIÓN OPERADOR',tagCls:'tag-v',pregunta:'¿El cliente dispone de equipo integrado (HGU)?',hint:'Verificar en Magia → PS/Equipos o en INTI → P/S.',tool:'Magia / INTI',si:9,no:9,onSi:()=>{S.equipoIntegrado=true;},onNo:()=>{S.equipoIntegrado=false;}},
  9:{tipo:'v',tag:'ACCIÓN TÉCNICA',tagCls:'tag-a',pregunta:'Realizar prueba PING ESR desde Magia. ¿Cuál es el resultado?',hint:'Ejecutar prueba PING ESR en Magia. Esperar resultado completo.',tool:'Magia',especial:'opciones_ping_esr'},
  10:{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El problema ocurre en uno o en varios equipos?',hint:'Preguntar al cliente cuántos dispositivos tienen el problema.',especial:'opciones_equipos'},
  11:{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿Cómo está conectado el equipo que no navega?',hint:'Preguntar al cliente el tipo de conexión del equipo afectado.',especial:'opciones_conexion'},
  12:{tipo:'a',tag:'ACCIÓN CLIENTE',tagCls:'tag-a',pregunta:'Reinicio eléctrico del router: desenchufar de la corriente, esperar 15 segundos, volver a enchufar. Esperar 1 minuto completo.',hint:'Solo si el cliente NO llama desde la línea afectada.',ok:'12b'},
  '12b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El cliente puede navegar tras el reinicio eléctrico?',hint:'Confirmar con el cliente.',si:'resuelto:reinicio_electrico',no:13},
  13:{tipo:'a',tag:'ACCIÓN CLIENTE · CMD',tagCls:'tag-cmd',pregunta:'Indicar al cliente que ejecute ipconfig en su equipo.',hint:'Windows: Windows+R → cmd → ipconfig. Mac: Finder → Aplicaciones → Utilidades → Terminal → ifconfig.',especial:'cmd_ipconfig',ok:'13b'},
  '13b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿Cuál es el resultado del ipconfig?',hint:'El cliente lee lo que aparece en pantalla.',especial:'opciones_ipconfig'},
  20:{tipo:'a',tag:'ACCIÓN CLIENTE · CMD',tagCls:'tag-cmd',pregunta:'Indicar al cliente que ejecute ncpa.cpl para ver las conexiones de red.',hint:'Windows+R → ncpa.cpl. Buscar "Conexión de área local" o "Ethernet".',especial:'cmd_ncpa',ok:'20b'},
  '20b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿Aparece la tarjeta de área local en las conexiones?',hint:'Si no aparece puede ser que la tarjeta no esté instalada o reconocida.',si:'20c',no:'sam:tarjeta_no_detectada'},
  '20c':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿La conexión de área local está habilitada?',hint:'Si aparece con una X o icono gris, está deshabilitada.',si:'20d',no:'20e'},
  '20d':{tipo:'a',tag:'ACCIÓN CLIENTE',tagCls:'tag-a',pregunta:'Tarjeta habilitada pero sin conexión. Indicar: botón derecho → Deshabilitar → 5 segundos → botón derecho → Habilitar.',hint:'Este ciclo reset de tarjeta suele resolver problemas de configuración.',ok:'20f'},
  '20e':{tipo:'a',tag:'ACCIÓN CLIENTE',tagCls:'tag-a',pregunta:'Tarjeta deshabilitada. Indicar al cliente: botón derecho sobre la conexión → Habilitar.',hint:'Esperar a que se habilite y compruebe conexión.',ok:'20f'},
  '20f':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El cliente tiene internet ahora?',hint:'Probar cargando una web en el navegador.',si:'resuelto:tarjeta_red',no:'cliente_equipo'},
  30:{tipo:'a',tag:'ACCIÓN CLIENTE · CMD',tagCls:'tag-cmd',pregunta:'Indicar al cliente que realice ping a la puerta de enlace del router.',hint:'La puerta de enlace suele ser 192.168.1.1 o 192.168.0.1. Verificar en Magia ARCE/HDM.',especial:'cmd_ping_gateway',tool:'Magia ARCE / HDM',ok:'30b'},
  '30b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El ping a la puerta de enlace es correcto?',hint:'Correcto = respuesta con tiempo ms y 0% pérdida.',si:31,no:'30c'},
  '30c':{tipo:'a',tag:'ACCIÓN',tagCls:'tag-a',pregunta:'Ping gateway incorrecto. Realizar reset del router (previo aviso de pérdida de configuración interna).',hint:'Informar al cliente que perderá configuración WiFi y ajustes personalizados.',ok:'30d'},
  '30d':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El cliente puede navegar tras el reset?',hint:'',si:'resuelto:reset',no:'sam:no_navega_post_reset'},
  31:{tipo:'a',tag:'ACCIÓN CLIENTE · CMD',tagCls:'tag-cmd',pregunta:'Indicar al cliente que realice ping a google.es',hint:'Comprueba resolución DNS y conectividad exterior.',especial:'cmd_ping_google',ok:'31b'},
  '31b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El ping a google.es es correcto?',hint:'Correcto = respuesta con tiempos ms y sin pérdida.',si:32,no:'31c'},
  '31c':{tipo:'a',tag:'ACCIÓN',tagCls:'tag-a',pregunta:'Ping a google incorrecto. Indicar al cliente que pruebe con otro navegador. Si persiste, realizar reset del router.',hint:'Previo aviso de pérdida de configuración.',ok:'31d'},
  '31d':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El cliente navega tras el reset del router?',hint:'',si:'resuelto:reset',no:'sam:no_navega_post_reset'},
  32:{tipo:'a',tag:'ACCIÓN CLIENTE',tagCls:'tag-a',pregunta:'Ping correcto pero sin internet. Indicar al cliente que pruebe en otro navegador diferente al habitual.',hint:'Si navega en otro navegador, el problema está en el navegador original.',ok:'32b'},
  '32b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El cliente navega usando otro navegador?',hint:'',si:'cliente_equipo',no:33},
  33:{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El cliente tiene activado algún programa que pueda bloquear internet? (antivirus con cortafuegos, VPN...)',hint:'Kaspersky, Norton con firewall, Bitdefender, VPNs pueden bloquear la navegación.',si:34,no:'33b'},
  '33b':{tipo:'a',tag:'ACCIÓN',tagCls:'tag-a',pregunta:'Sin programas de bloqueo. Realizar reset del router (previo aviso de pérdida de configuración). Autoagendar en 30 minutos.',hint:'',ok:'33c'},
  '33c':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El cliente navega tras el reset?',hint:'',si:'resuelto:reset',no:'sam:no_navega_post_reset'},
  34:{tipo:'a',tag:'ACCIÓN CLIENTE · CMD',tagCls:'tag-cmd',pregunta:'Indicar al cliente: Windows+R → services.msc → buscar el antivirus/cortafuegos → intentar detener el servicio.',hint:'Botón derecho → Detener. Tipo de inicio debe quedar en Automático.',especial:'cmd_services',ok:'34b'},
  '34b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El cliente navega tras detener el antivirus/cortafuegos?',hint:'Si navega, el problema es el programa de seguridad.',si:'cliente_equipo_antivirus',no:'34c'},
  '34c':{tipo:'a',tag:'ACCIÓN',tagCls:'tag-a',pregunta:'Antivirus detenido pero sin navegación. Realizar reset del router (previo aviso). Autoagendar en 30 minutos.',hint:'',ok:'34d'},
  '34d':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El cliente navega tras el reset?',hint:'',si:'resuelto:reset',no:'sam:no_navega_post_reset'},
  40:{tipo:'a',tag:'ACCIÓN CLIENTE · CMD',tagCls:'tag-cmd',pregunta:'IP incorrecta detectada. Indicar al cliente que abra ncpa.cpl → propiedades de la conexión de área local → Protocolo IPv4.',hint:'Windows+R → ncpa.cpl → doble clic en Conexión de área local → Propiedades → doble clic en Protocolo IPv4.',especial:'cmd_ncpa',ok:'40b'},
  '40b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El Protocolo IPv4 está configurado en automático?',hint:'Si está en manual/estático, el cliente tiene una IP configurada a mano.',si:'40c',no:'40d'},
  '40c':{tipo:'a',tag:'ACCIÓN',tagCls:'tag-a',pregunta:'IPv4 en automático pero IP incorrecta. Realizar reset del router (previo aviso). El reset forzará nueva asignación DHCP.',hint:'',ok:'40e'},
  '40d':{tipo:'a',tag:'ACCIÓN CLIENTE',tagCls:'tag-a',pregunta:'IPv4 en manual. Anotar la configuración actual y cambiar a automático. Si persiste, reset del router.',hint:'Anotar IP, máscara, puerta de enlace y DNS antes de cambiar.',ok:'40e'},
  '40e':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El cliente navega ahora?',hint:'',si:'resuelto:ip_corregida',no:'sam:no_navega_post_reset'},
  50:{tipo:'a',tag:'ACCIÓN CLIENTE',tagCls:'tag-a',pregunta:'Conexión por switch. Reiniciar router y switch. Revisar cableado entre PC, switch y router.',hint:'Verificar cables RJ45. Si llama desde línea fija afectada, NO reiniciar.',ok:'50b'},
  '50b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El cliente navega tras reiniciar y revisar el cableado?',hint:'',si:'resuelto:switch_reinicio',no:13},
  60:{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿Los LEDs del PLC están correctos (luz ESTADO en verde)?',hint:'LED estado verde = OK. LED estado rojo = problema. Sin luz = sin alimentación.',si:'60_ok',no:'60a'},
  '60a':{tipo:'a',tag:'ACCIÓN CLIENTE · PLC 1.0',tagCls:'tag-a',pregunta:'Reset PLC paso 1 de 6: Conectar el PLC1 directamente en un enchufe. ¿Se enciende alguna luz?',hint:'Si no enciende, verificar que el enchufe tiene alimentación.',ok:'60b'},
  '60b':{tipo:'a',tag:'ACCIÓN CLIENTE · PLC 1.1',tagCls:'tag-a',pregunta:'Reset PLC paso 2 de 6: Mantener pulsado el botón CONFIG/RESET hasta que parpadee la luz PUNTO DE ACCESO.',hint:'Si no parpadea, el PLC puede estar averiado → operativa de sustitución.',ok:'60c'},
  '60c':{tipo:'a',tag:'ACCIÓN CLIENTE · PLC 1.2',tagCls:'tag-a',pregunta:'Reset PLC paso 3 de 6: Cuando quede solo la luz ESTADO en rojo, indicar al cliente que suelte el botón CONFIG/RESET.',hint:'Algunos modelos tienen además un led de encendido en verde.',ok:'60d'},
  '60d':{tipo:'a',tag:'ACCIÓN CLIENTE · PLC 1.3',tagCls:'tag-a',pregunta:'Reset PLC paso 4 de 6: Retirar el PLC1 reseteado y conectar el PLC2 en un enchufe. ¿Se enciende alguna luz?',hint:'Si no enciende, verificar alimentación.',ok:'60e'},
  '60e':{tipo:'a',tag:'ACCIÓN CLIENTE · PLC 1.4-1.5',tagCls:'tag-a',pregunta:'Reset PLC paso 5 de 6: Repetir el mismo proceso de reset con el PLC2 (mantener CONFIG/RESET hasta parpadee PUNTO DE ACCESO, soltar cuando ESTADO quede en rojo).',hint:'Mismo proceso que el PLC1.',ok:'60f'},
  '60f':{tipo:'a',tag:'ACCIÓN CLIENTE · PLC CONFIG',tagCls:'tag-a',pregunta:'Reset PLC paso 6 de 6: Pulsar brevemente CONFIG/RESET en PLC2 hasta que PUNTO DE ACCESO parpadee. Colocar PLC1 encima del PLC2. Esperar que ambas luces ESTADO queden fijas en verde.',hint:'Verde fijo = emparejados. Conectar PLC2 al router con RJ45 y PLC1 al equipo del cliente.',ok:'60g'},
  '60g':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿Los PLC sincronizan y el cliente puede navegar?',hint:'Verificar luz ETHERNET en verde en ambos PLC.',si:'resuelto:plc_reset',no:'60h'},
  '60h':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿Los PLC sincronizan juntos pero no al llevarlos a su lugar original?',hint:'Sí = problema de red eléctrica. No = PLCs averiados.',si:'info:plc_red_electrica',no:'60i'},
  '60i':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿Cuántos PLC están averiados?',hint:'Determinar para la operativa de sustitución.',especial:'opciones_plc_averia'},
  '60_ok':{tipo:'a',tag:'ACCIÓN',tagCls:'tag-a',pregunta:'LEDs del PLC correctos. Continuar con pruebas de conectividad desde el equipo.',hint:'',ok:13},
  70:{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿Todos los equipos no navegan o solo algunos?',hint:'',especial:'opciones_varios_equipos'},
  80:{tipo:'a',tag:'ACCIÓN CLIENTE',tagCls:'tag-a',pregunta:'Equipo por WiFi. Realizar reinicio eléctrico del router y luego reset si es necesario (previo aviso de pérdida de configuración). Verificar si puede navegar por cable.',hint:'Si no llama desde línea fija afectada.',ok:'80b'},
  '80b':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El cliente puede navegar por cable pero no por WiFi?',hint:'Si navega por cable = problema en configuración WiFi.',si:'sam:conecta_no_navega_wifi',no:'80c'},
  '80c':{tipo:'p',tag:'PREGUNTA',tagCls:'tag-p',pregunta:'¿El cliente navega por WiFi tras el reset?',hint:'',si:'resuelto:wifi_reset',no:'sam:no_navega_post_reset'}
};

const ordenPasos=[1,2,3,4,'4b',5,6,7,'7b',8,9,10,11,12,'12b',13,'13b',20,'20b','20c','20d','20e','20f',30,'30b','30c','30d',31,'31b','31c','31d',32,'32b',33,'33b','33c',34,'34b','34c','34d',40,'40b','40c','40d','40e',50,'50b',60,'60a','60b','60c','60d','60e','60f','60g','60h','60i','60_ok',70,80,'80b','80c'];

const motivoLabels={ip_gestion:'Línea IP Gestión — solo voz, sin datos',masiva:'Afectación general activa en la zona',orden_pendiente:'Orden pendiente / incidencia previa — derivar a Comercial',gpon_disabled:'Puerto GPON / OLT en estado DISABLED',autofind:'ONT en estado AUTOFIND',no_navega_post_reset:'No navega tras reinicio y reset de router',tarjeta_no_detectada:'Tarjeta de red no detectada en el equipo del cliente',conecta_no_navega_wifi:'Conecta por cable, no navega por WiFi',plc_red_electrica:'Problema en la red eléctrica del cliente (PLC)',reinicio_electrico:'Navega tras reinicio eléctrico del router',reset:'Navega tras reset del router',tarjeta_red:'Problema en tarjeta de red del equipo del cliente',ip_corregida:'Navega tras corrección de configuración IP',switch_reinicio:'Navega tras reinicio de switch y revisión de cableado',plc_reset:'Navega tras reset y configuración de PLC',wifi_reset:'Navega por WiFi tras reset del router',no_navega_linea_fija:'No navega — cliente llama desde línea afectada',plc_1_averiado:'1 PLC averiado — envío por logística',plc_2_averiados:'2 PLC averiados — apertura SAM sin logística',linea_fija_devolver_llamada:'Cliente llama desde línea fija afectada — devolución de llamada a número alternativo para realizar pruebas',linea_fija_solo_remoto:'Cliente llama desde línea fija afectada sin alternativa — solo pruebas remotas de plataforma',no_colabora_pruebas:'Cliente no colabora con las pruebas — SAM directo. ADVERTENCIA: Si el técnico asignado valida que la incidencia no pertenece a Movistar, se generará cargo en facturación'};

const CMDS={ipconfig:{label:'Windows CMD / Mac Terminal',lines:[{pre:'Windows+R → escribir:',cmd:'cmd',note:'y pulsar Aceptar'},{pre:'En la ventana negra escribir:',cmd:'ipconfig',note:'y pulsar Enter'}]},ncpa:{label:'Windows',lines:[{pre:'Windows+R → escribir:',cmd:'ncpa.cpl',note:'y pulsar Aceptar'}]},ping_gateway:{label:'CMD — verificar IP real en Magia ARCE',lines:[{pre:'En ventana CMD escribir:',cmd:'ping 192.168.1.1',note:'(sustituir con IP real)'}]},ping_google:{label:'CMD',lines:[{pre:'En ventana CMD escribir:',cmd:'ping google.es',note:''}]},services:{label:'Windows',lines:[{pre:'Windows+R → escribir:',cmd:'services.msc',note:'y pulsar Aceptar'}]}};

function numV(id){const i=ordenPasos.indexOf(id);return i>=0?i+1:'—';}
function showScreen(id){['screen-init','screen-step','screen-result','screen-tipif'].forEach(s=>document.getElementById(s).classList.add('hidden'));document.getElementById(id).classList.remove('hidden');}
function validarCampos(){let ok=true;[['cif','f-cif'],['nombre','f-nombre'],['linea','f-linea']].forEach(([id,fid])=>{const inp=document.getElementById(id),fld=document.getElementById(fid);if(!inp.value.trim()){fld.classList.add('has-error');inp.classList.add('error');ok=false;}else{fld.classList.remove('has-error');inp.classList.remove('error');}});return ok;}

function iniciarArbol(){
  if(!validarCampos())return;
  S.cif=document.getElementById('cif').value.trim();
  S.nombre=document.getElementById('nombre').value.trim();
  S.linea=document.getElementById('linea').value.trim();
  document.getElementById('sc-cif').textContent=S.cif;
  document.getElementById('sc-nombre').textContent=S.nombre;
  document.getElementById('sc-linea').textContent=S.linea;
  document.getElementById('sidebar-client').classList.remove('hidden');
  document.getElementById('h-client-name').textContent=S.nombre;
  document.getElementById('h-client-name').classList.remove('hidden');
  iniciarTimer();
  renderPaso(1);
}

function renderPaso(id){
  const p=pasos[id];if(!p)return;
  const idx=ordenPasos.indexOf(id);
  const pct=Math.round(((idx+1)/ordenPasos.length)*100);
  document.getElementById('progress-fill').style.width=pct+'%';
  document.getElementById('step-counter').textContent=`${idx+1} / ${ordenPasos.length}`;
  showScreen('screen-step');
  const toolH=p.tool?`<div class="tool-chip">${p.tool}</div>`:'';
  // Alerta línea fija: mostrar en pasos donde ya confirmamos que llama desde línea fija
  const alertaH=S.esLineaFija&&(p.ok!==undefined||(p.si&&typeof p.si==='number'))?`<div class="alerta-fija"><div class="alerta-fija-title">LÍNEA FIJA AFECTADA — NO REINICIAR</div><div class="alerta-fija-text">El cliente llama desde la línea afectada. No realizar reinicio eléctrico ni reset — se cortaría la llamada.</div></div>`:'';
  // En el paso 7 (la propia pregunta), mostrar alerta de advertencia siempre
  const alertaPaso7=String(id)==='7'?`<div class="alerta-fija"><div class="alerta-fija-title">VERIFICACIÓN CRÍTICA</div><div class="alerta-fija-text">Si el cliente llama desde la línea afectada, NO realizar reinicio eléctrico ni reset de fábrica durante toda la gestión — se cortaría la llamada.</div></div>`:'';
  const cmdKey=p.especial==='cmd_ipconfig'?'ipconfig':p.especial==='cmd_ncpa'?'ncpa':p.especial==='cmd_ping_gateway'?'ping_gateway':p.especial==='cmd_ping_google'?'ping_google':p.especial==='cmd_services'?'services':null;
  const cmdH=cmdKey?renderCmdBlock(cmdKey):'';
  const speechH=p.tipo!=='v'?`<div class="speech-wrap"><button class="btn-speech" onclick="generarSpeechPaso('${id}')">◎ &nbsp;GENERAR SPEECH</button><div id="so-${id}" style="display:none"></div></div>`:'';
  document.getElementById('step-content').innerHTML=`<div class="step-meta"><span class="step-type-tag ${p.tagCls}">${p.tag}</span>${toolH}</div>${alertaPaso7}${alertaH}${cmdH}<div class="step-q">${p.pregunta}</div>${p.hint?`<div class="step-hint">${p.hint}</div>`:''}${p.especial&&!cmdKey?renderEspecial(id,p.especial):''}${speechH}`;
  const scroll=document.getElementById('step-scroll');if(scroll)scroll.scrollTop=0;
  const retH=S.historialPasos.length>0?`<button class="btn-ret" onclick="retroceder()">← Retroceder</button>`:'';
  let botonesH='';
  if(p.especial&&!cmdKey){botonesH='';}
  else if(p.si!==undefined&&p.no!==undefined){botonesH=`<button class="btn-action btn-no" onclick="responder('${id}','no')">✗ &nbsp;No</button><button class="btn-action btn-si" onclick="responder('${id}','si')">✓ &nbsp;Sí</button>`;}
  else if(p.ok!==undefined){
    // Para pasos CMD (antes de ejecutar la prueba), añadir opción "no coopera"
    const esCMD = p.especial && ['cmd_ipconfig','cmd_ncpa','cmd_ping_gateway','cmd_ping_google','cmd_services'].includes(p.especial);
    const noCoopH = esCMD ? `<button class="btn-action" style="background:rgba(245,166,35,.1);border-color:rgba(245,166,35,.4);color:var(--amber);font-size:12px;min-width:auto;padding:0 16px;height:46px;" onclick="terminarNoCoopera('${p.tag}')" title="El cliente no quiere realizar la prueba">⚠ No coopera → SAM</button>` : '';
    botonesH=`${noCoopH}<button class="btn-action btn-ok" onclick="responder('${id}','ok')">Hecho, continuar →</button>`;
  }
  document.getElementById('step-footer').innerHTML=`${retH}<div class="btns-main">${botonesH}</div>`;
}

function noCooperaBtn(paso){return`<div class="no-coopera-divider">alternativa</div><button class="opcion-btn opcion-btn-nocoopera" onclick="terminarNoCoopera('${paso}')"><span class="opcion-label">⚠ Cliente no quiere / no puede realizar la prueba → SAM directo</span><span class="opcion-sub">El técnico avisará del posible cargo en facturación si la incidencia no es de Movistar</span></button>`;}

function renderEspecial(id,tipo){
  if(tipo==='opciones_linea_fija') return`<div class="opciones">
    <button class="opcion-btn opcion-btn-verde" onclick="responderLineaFijaSi('${id}')">
      <span class="opcion-label">✓ Sí — facilita número alternativo</span>
      <span class="opcion-sub">Anotar el número, generar tipificación y devolver la llamada para realizar pruebas en el router</span>
    </button>
    <button class="opcion-btn opcion-btn-rojo" onclick="responderLineaFijaNo('${id}')">
      <span class="opcion-label">✗ No — sin número alternativo</span>
      <span class="opcion-sub">Continuar solo con pruebas remotas de plataforma desde Magia/HDM</span>
    </button>
    <button class="opcion-btn opcion-btn-nocoopera" onclick="samDirectoLineaFija('${id}')">
      <span class="opcion-label">🔴 Cliente exige SAM ya / no acepta alternativas</span>
      <span class="opcion-sub">Apertura SAM directa — se informa al cliente del posible coste si la incidencia no es de Movistar</span>
    </button>
  </div>
  <div id="campo-tel-alternativo" style="display:none;margin-top:12px;">
    <div style="display:flex;gap:10px;align-items:flex-end;">
      <div style="flex:1;">
        <label style="font-family:var(--mono);font-size:9px;font-weight:600;color:var(--text3);letter-spacing:.07em;text-transform:uppercase;display:block;margin-bottom:6px;">Número alternativo *</label>
        <input type="tel" id="tel-alternativo" placeholder="6XX XXX XXX" style="background:var(--surface2);border:1px solid var(--border2);border-radius:8px;padding:12px 14px;color:var(--text);font-family:var(--mono);font-size:14px;outline:none;width:100%;transition:border-color .2s;" oninput="this.style.borderColor='var(--ftth)'">
      </div>
      <button onclick="confirmarTelAlternativo('${id}')" style="height:46px;padding:0 20px;background:var(--ftth);border:none;border-radius:8px;color:#fff;font-family:var(--display);font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap;" onmouseover="this.style.background='#8a5ae0'" onmouseout="this.style.background='var(--ftth)'">Confirmar →</button>
    </div>
  </div>`;

  if(tipo==='opciones_ping_esr')return`<div class="opciones">
    <button class="opcion-btn opcion-btn-verde" onclick="responderOpc('${id}','ping_correcto',10)"><span class="opcion-label">✓ Correcto</span><span class="opcion-sub">Ping responde OK — continuar con tipo de conexión</span></button>
    <button class="opcion-btn opcion-btn-rojo" onclick="responderOpcPingFail('${id}')"><span class="opcion-label">✗ Incorrecto</span><span class="opcion-sub">Ping falla — reinicio eléctrico + reset + SAM</span></button>
    <button class="opcion-btn opcion-btn-blanco" onclick="responderOpcHDM('${id}')"><span class="opcion-label">— No sale la prueba</span><span class="opcion-sub">Verificar en HDM IP › Conectividad-Usuario</span></button>
    ${noCooperaBtn('PING ESR')}
  </div>`;
  if(tipo==='opciones_equipos')return`<div class="opciones"><button class="opcion-btn" onclick="responderOpc('${id}','un_equipo',11)"><span class="opcion-label">Un solo equipo afectado</span><span class="opcion-sub">Continuar con tipo de conexión del equipo</span></button><button class="opcion-btn" onclick="responderOpc('${id}','varios_equipos',70)"><span class="opcion-label">Varios equipos afectados</span><span class="opcion-sub">Ver si todos o solo algunos no navegan</span></button></div>`;
  if(tipo==='opciones_conexion')return`<div class="opciones"><button class="opcion-btn" onclick="responderOpc('${id}','Cable RJ45',12);S.tipoConexion='cable'"><span class="opcion-label">Cable RJ45 directo al router</span><span class="opcion-sub">Conexión por cable Ethernet</span></button><button class="opcion-btn" onclick="responderOpc('${id}','Switch',50);S.tipoConexion='switch'"><span class="opcion-label">Mediante switch</span><span class="opcion-sub">Hay un switch entre el PC y el router</span></button><button class="opcion-btn" onclick="responderOpc('${id}','PLC',60);S.tipoConexion='plc'"><span class="opcion-label">Mediante PLC</span><span class="opcion-sub">Adaptadores de red por cable eléctrico</span></button><button class="opcion-btn" onclick="responderOpc('${id}','WiFi',80);S.tipoConexion='wifi'"><span class="opcion-label">WiFi</span><span class="opcion-sub">Conexión inalámbrica</span></button></div>`;
  if(tipo==='opciones_ipconfig')return`<div class="opciones">
    <button class="opcion-btn" onclick="responderOpc('${id}','Medios desconectados',20)"><span class="opcion-label">Medios desconectados</span><span class="opcion-sub">Aparece "Medios desconectados" en la tarjeta de red</span></button>
    <button class="opcion-btn" onclick="responderOpc('${id}','Datos correctos',30)"><span class="opcion-label">Datos aparentemente correctos</span><span class="opcion-sub">Tiene IP válida 192.168.x.x</span></button>
    <button class="opcion-btn" onclick="responderOpc('${id}','IP 169.x.x.x',40)"><span class="opcion-label">Dirección IP 169.x.x.x</span><span class="opcion-sub">IP de autoconfiguración (APIPA) — sin DHCP</span></button>
    <button class="opcion-btn" onclick="responderOpc('${id}','IP 0.0.0.0',40)"><span class="opcion-label">Dirección IP 0.0.0.0</span><span class="opcion-sub">Sin asignación IP — posible fallo DHCP</span></button>
    <button class="opcion-btn" onclick="responderOpc('${id}','Configuración Windows',20)"><span class="opcion-label">Configuración IP Windows</span><span class="opcion-sub">Datos de configuración general del sistema</span></button>
    ${noCooperaBtn('ipconfig')}
  </div>`;
  if(tipo==='opciones_varios_equipos')return`<div class="opciones"><button class="opcion-btn" onclick="responderOpc('${id}','Ninguno navega',11)"><span class="opcion-label">Ningún equipo navega</span><span class="opcion-sub">Proceder con las mismas pruebas que un equipo</span></button><button class="opcion-btn" onclick="responderOpc('${id}','Solo algunos no navegan',11)"><span class="opcion-label">Solo algunos equipos no navegan</span><span class="opcion-sub">Preguntar tipo de conexión de los afectados</span></button></div>`;
  if(tipo==='opciones_plc_averia')return`<div class="opciones"><button class="opcion-btn" onclick="terminar('sam','plc_1_averiado')"><span class="opcion-label">1 PLC averiado</span><span class="opcion-sub">Envío por logística</span></button><button class="opcion-btn" onclick="terminar('sam','plc_2_averiados')"><span class="opcion-label">2 PLC averiados</span><span class="opcion-sub">Apertura SAM sin envío por logística</span></button></div>`;
  return'';
}

function renderCmdBlock(key){
  const c=CMDS[key];if(!c)return'';
  const lines=c.lines.map(l=>`<div class="cmd-line"><span class="cmd-pre">${l.pre}</span><span class="cmd-text">${l.cmd}</span>${l.note?`<span class="cmd-note">${l.note}</span>`:''}<button class="cmd-copy" onclick="copiarCmd('${l.cmd}',this)">Copiar</button></div>`).join('');
  return`<div class="cmd-block"><div class="cmd-header"><span class="cmd-dot cmd-dot-red"></span><span class="cmd-dot cmd-dot-amber"></span><span class="cmd-dot cmd-dot-green"></span><span class="cmd-label">${c.label}</span></div><div class="cmd-body">${lines}</div></div>`;
}

function copiarCmd(cmd,btn){navigator.clipboard.writeText(cmd).then(()=>{btn.textContent='¡Copiado!';setTimeout(()=>{btn.textContent='Copiar';},2000);});}

function pushTrail(id,resp){const p=pasos[id];const lbl=p.pregunta.length>60?p.pregunta.substring(0,60)+'…':p.pregunta;S.historialPasos.push({pasoId:id,trailLength:S.trail.length});S.trail.push({paso:numV(id),label:lbl,respuesta:resp});renderTrail();}
function responder(id,resp){const p=pasos[id];if(resp==='si'&&p.onSi)p.onSi();if(resp==='no'&&p.onNo)p.onNo();pushTrail(id,resp);let sig=resp==='si'?p.si:resp==='no'?p.no:p.ok;navegarA(sig);}
function responderOpc(id,etiqueta,siguiente){S.historialPasos.push({pasoId:id,trailLength:S.trail.length});S.trail.push({paso:numV(id),label:etiqueta,respuesta:'ok'});renderTrail();if(typeof siguiente==='number'||typeof siguiente==='string')renderPaso(siguiente);}

function responderLineaFijaSi(id){
  document.getElementById('campo-tel-alternativo').style.display='block';
  document.getElementById('tel-alternativo').focus();
}
function responderLineaFijaNo(id){
  S.historialPasos.push({pasoId:id,trailLength:S.trail.length});
  S.trail.push({paso:numV(id),label:'Sin número alternativo — pruebas remotas',respuesta:'no'});
  renderTrail();
  renderPaso(8);
}
function samDirectoLineaFija(id){
  S.historialPasos.push({pasoId:id,trailLength:S.trail.length});
  S.trail.push({paso:numV(id),label:'Cliente exige SAM directo — informado de posible coste',respuesta:'no'});
  renderTrail();
  samClienteExige();
}
function samClienteExige(){
  S.resultado='sam';S.motivoFin='sam_cliente_exige_linea_fija';
  document.getElementById('progress-fill').style.width='100%';
  document.getElementById('step-counter').textContent='✓';
  showScreen('screen-result');
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card result-sam">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap;">
        <div style="background:rgba(240,82,82,.12);border:1px solid rgba(240,82,82,.3);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--red);letter-spacing:.1em;">APERTURA SAM</div>
        <div style="background:rgba(245,166,35,.12);border:1px solid rgba(245,166,35,.3);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--amber);letter-spacing:.1em;">CLIENTE INSISTE / LÍNEA FIJA</div>
      </div>
      <div class="result-title">SAM — Apertura por insistencia del cliente</div>
      <div class="result-desc">
        El cliente llama desde la línea afectada y exige apertura de SAM sin facilitar número alternativo ni permitir pruebas.<br><br>
        <div style="background:rgba(245,166,35,.08);border:1px solid rgba(245,166,35,.3);border-left:4px solid var(--amber);border-radius:8px;padding:12px 14px;margin:10px 0;">
          <div style="font-family:var(--mono);font-size:10px;font-weight:700;color:var(--amber);margin-bottom:5px;letter-spacing:.06em;">⚠ INFORMAR AL CLIENTE ANTES DE ABRIR SAM</div>
          <div style="font-size:13px;color:#f0c87a;line-height:1.6;">Si el técnico asignado valida que la incidencia <strong>no pertenece a Movistar</strong>, se generará un cargo adicional en la facturación. El cliente ha sido informado.</div>
        </div>
      </div>
      <div class="result-actions">
        <button class="btn-result amber" onclick="generarSpeechAvisoCoste()">◎ Speech de aviso de coste al cliente</button>
        <div id="speech-aviso-coste-out" style="display:none;margin-top:8px"></div>
        <button class="btn-result primary" onclick="abrirModal()" style="margin-top:4px">Introducir datos de contacto y abrir SAM →</button>
        ${S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:''}
      </div>
    </div>`;
}
function confirmarTelAlternativo(id){
  const tel=document.getElementById('tel-alternativo').value.trim();
  if(!tel){document.getElementById('tel-alternativo').style.borderColor='var(--red)';return;}
  S.telAlternativo=tel;
  S.historialPasos.push({pasoId:id,trailLength:S.trail.length});
  S.trail.push({paso:numV(id),label:`Número alternativo: ${tel}`,respuesta:'si'});
  renderTrail();
  cerrarLlamadaContacto(tel);
}
function cerrarLlamadaContacto(tel){
  S.resultado='gestion_contacto';S.motivoFin='linea_fija_devolver_llamada';
  document.getElementById('progress-fill').style.width='100%';
  document.getElementById('step-counter').textContent='✓';
  showScreen('screen-result');
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card" style="background:rgba(52,212,192,.07);border-color:rgba(52,212,192,.3);max-width:580px;">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">
        <div style="background:rgba(52,212,192,.15);border:1px solid rgba(52,212,192,.4);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--teal);letter-spacing:.1em;">GESTIÓN PENDIENTE</div>
        <div style="background:rgba(245,166,35,.12);border:1px solid rgba(245,166,35,.3);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--amber);letter-spacing:.1em;">DEVOLVER LLAMADA</div>
      </div>
      <div class="result-title" style="color:var(--teal);">Devolución de llamada programada</div>
      <div class="result-desc">El cliente llama desde la línea afectada. Se ha anotado un número alternativo para contactarle y realizar las pruebas en el router sin riesgo de cortar la llamada.<br><br>
        <div style="background:var(--surface2);border:1px solid var(--border2);border-radius:8px;padding:12px 16px;margin:12px 0;font-family:var(--mono);">
          <div style="font-size:9px;color:var(--text3);letter-spacing:.08em;text-transform:uppercase;margin-bottom:6px;">Número de contacto anotado</div>
          <div style="font-size:18px;font-weight:700;color:var(--teal);">${tel}</div>
        </div>
        <strong style="color:var(--amber);">Próximos pasos:</strong> Generar tipificación, cerrar la llamada actual con el speech adecuado y devolver la llamada para continuar el diagnóstico.
      </div>
      <div class="result-actions">
        <button class="btn-result primary" onclick="generarTipificacion()">Generar tipificación →</button>
        <button class="btn-result amber" onclick="generarSpeechCierreContacto()">◎ Speech de cierre con devolución</button>
        <div id="speech-cierre-contacto-out" style="display:none;margin-top:8px"></div>
        <button class="btn-result muted" onclick="nuevaGestion()">← Nueva gestión</button>
      </div>
    </div>`;
}
function responderOpcPingFail(id){S.historialPasos.push({pasoId:id,trailLength:S.trail.length});S.trail.push({paso:numV(id),label:'Ping ESR: Incorrecto',respuesta:'no'});renderTrail();if(!S.esLineaFija){terminar('sam','no_navega_post_reset');}else{terminar('sam','no_navega_linea_fija');}}
function responderOpcHDM(id){S.historialPasos.push({pasoId:id,trailLength:S.trail.length});S.trail.push({paso:numV(id),label:'Ping ESR: No sale — verificar HDM',respuesta:'ok'});renderTrail();mostrarHDMCheck();}
function mostrarHDMCheck(){showScreen('screen-result');document.getElementById('screen-result').innerHTML=`<div class="result-card result-cliente" style="max-width:520px"><div class="result-title">Verificar en HDM</div><div class="result-desc">IP › Conectividad-Usuario › Pruebas de Internet</div><div class="result-actions"><button class="btn-result" onclick="renderPaso(30)">Resultado correcto → continuar pruebas ping →</button><button class="btn-result amber" onclick="terminar('sam','no_navega_post_reset')">Resultado incorrecto → Apertura SAM</button><button class="btn-result muted" onclick="retroceder()">← Retroceder</button></div></div>`;}
function navegarA(sig){if(typeof sig==='string'){if(sig.startsWith('sam:'))terminar('sam',sig.split(':')[1]);else if(sig.startsWith('resuelto:'))terminar('resuelto',sig.split(':')[1]);else if(sig.startsWith('info:'))terminar('info',sig.split(':')[1]);else if(sig.startsWith('comercial:'))terminarComercial(sig.split(':')[1]);else if(sig==='cliente_equipo')terminarClienteEquipo('problema_equipo_cliente');else if(sig==='cliente_equipo_antivirus')terminarClienteEquipo('antivirus_cortafuegos');else renderPaso(sig);}else renderPaso(sig);}

function terminarNoCoopera(pasoLabel){
  S.noCoopera=true;S.pasoNoCoopera=pasoLabel;S.resultado='sam';S.motivoFin='no_colabora_pruebas';
  S.trail.push({paso:'→',label:`SAM · Cliente no colabora con pruebas (${pasoLabel})`,respuesta:'no'});
  renderTrail();
  document.getElementById('progress-fill').style.width='100%';
  document.getElementById('step-counter').textContent='✓';
  showScreen('screen-result');
  const retH=S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:'';
  document.getElementById('screen-result').innerHTML=`
    <div class="result-card result-sam">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
        <div style="background:rgba(245,166,35,.15);border:1px solid rgba(245,166,35,.4);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--amber);letter-spacing:.1em;text-transform:uppercase;">CLIENTE NO COLABORA</div>
        <div style="background:rgba(240,82,82,.12);border:1px solid rgba(240,82,82,.3);border-radius:6px;padding:4px 12px;font-family:var(--mono);font-size:9px;font-weight:700;color:var(--red);letter-spacing:.1em;">APERTURA SAM</div>
      </div>
      <div class="result-title">SAM — Cliente no colabora</div>
      <div class="result-desc">El cliente no ha podido o no ha querido realizar las pruebas de diagnóstico. Se procede con apertura de SAM.<br><br><strong style="color:var(--amber)">⚠ AVISO IMPORTANTE:</strong> Si el técnico asignado valida que la incidencia no pertenece a Movistar, se generará un cargo en la facturación del cliente. Debe quedar registrado en la tipificación.</div>
      <div class="result-actions">
        <button class="btn-result primary" onclick="abrirModal()">Introducir datos de contacto →</button>
        ${retH}
      </div>
    </div>`;
}

function retroceder(){if(!S.historialPasos.length)return;const ant=S.historialPasos.pop();S.trail=S.trail.slice(0,ant.trailLength);S.resultado='';S.motivoFin='';renderTrail();renderPaso(ant.pasoId);}

function renderTrail(){
  const list=document.getElementById('trail-list'),empty=document.getElementById('sidebar-empty'),count=document.getElementById('sidebar-count');
  if(S.trail.length===0){list.classList.add('hidden');empty.classList.remove('hidden');count.classList.remove('visible');return;}
  list.classList.remove('hidden');empty.classList.add('hidden');
  count.textContent=S.trail.length;count.classList.add('visible');
  list.innerHTML=S.trail.map(item=>{let bc='badge-ok',bl='HECHO';if(item.respuesta==='si'){bc='badge-si';bl='SÍ';}if(item.respuesta==='no'){bc='badge-no';bl='NO';}return`<div class="trail-item"><span class="trail-num">${String(item.paso).padStart(2,'0')}</span><span class="trail-q">${item.label}</span><span class="trail-badge ${bc}">${bl}</span></div>`;}).join('');
  list.scrollTop=list.scrollHeight;
}

function terminar(tipo,motivo){
  S.resultado=tipo;S.motivoFin=motivo;
  S.trail.push({paso:'→',label:tipo==='sam'?`SAM · ${motivoLabels[motivo]||motivo}`:tipo==='resuelto'?`Resuelto · ${motivoLabels[motivo]||motivo}`:`Info · ${motivoLabels[motivo]||motivo}`,respuesta:tipo==='sam'?'no':tipo==='resuelto'?'si':'ok'});
  renderTrail();
  document.getElementById('progress-fill').style.width='100%';
  document.getElementById('step-counter').textContent='✓';
  const retH=S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:'';
  showScreen('screen-result');
  if(tipo==='sam'){document.getElementById('screen-result').innerHTML=`<div class="result-card result-sam"><div class="result-title">Apertura SAM</div><div class="result-desc">${motivoLabels[motivo]||motivo}</div><div class="result-actions"><button class="btn-result primary" onclick="abrirModal()">Introducir datos de contacto →</button>${retH}</div></div>`;}
  else if(tipo==='resuelto'){document.getElementById('screen-result').innerHTML=`<div class="result-card result-ok"><div class="result-title">Incidencia resuelta</div><div class="result-desc">${motivoLabels[motivo]||motivo}</div><div class="result-actions"><button class="btn-result primary" onclick="generarTipificacion()">Generar tipificación →</button><button class="btn-result amber" onclick="generarSpeechCierre()">◎ Speech de cierre + encuesta</button><div id="speech-cierre-out" style="display:none;margin-top:8px"></div>${retH}</div></div>`;}
  else{document.getElementById('screen-result').innerHTML=`<div class="result-card result-info"><div class="result-title">Informar al cliente</div><div class="result-desc">${motivoLabels[motivo]||motivo}</div><div class="result-actions"><button class="btn-result primary" onclick="generarTipificacion()">Generar tipificación →</button><button class="btn-result amber" onclick="generarSpeechMasiva()">◎ Speech para el cliente</button><div id="speech-masiva-out" style="display:none;margin-top:8px"></div>${retH}</div></div>`;}
}

function terminarComercial(motivo){S.resultado='comercial';S.motivoFin=motivo;S.trail.push({paso:'→',label:`Comercial · ${motivoLabels[motivo]||motivo}`,respuesta:'ok'});renderTrail();document.getElementById('progress-fill').style.width='100%';document.getElementById('step-counter').textContent='✓';showScreen('screen-result');const retH=S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:'';document.getElementById('screen-result').innerHTML=`<div class="result-card result-comercial"><div class="result-title">Derivar a Área Comercial</div><div class="result-desc">${motivoLabels[motivo]||motivo}</div><div class="result-actions"><button class="btn-result primary" onclick="generarTipificacionComercial()">Generar tipificación →</button><button class="btn-result amber" onclick="generarSpeechComercial()">◎ Speech para el cliente</button><div id="speech-comercial-out" style="display:none;margin-top:8px"></div>${retH}</div></div>`;}

function terminarClienteEquipo(motivo){S.resultado='cliente';S.motivoFin=motivo;S.trail.push({paso:'→',label:`Equipo cliente · ${motivo}`,respuesta:'ok'});renderTrail();document.getElementById('progress-fill').style.width='100%';document.getElementById('step-counter').textContent='✓';showScreen('screen-result');const retH=S.historialPasos.length>0?`<button class="btn-result muted" onclick="retroceder()">← Retroceder</button>`:'';document.getElementById('screen-result').innerHTML=`<div class="result-card result-cliente"><div class="result-title">Incidencia en equipo del cliente</div><div class="result-desc">Tras las comprobaciones, la incidencia está localizada en los equipos del cliente, no en la línea Movistar.</div><div class="result-actions"><button class="btn-result primary" onclick="generarTipificacion()">Generar tipificación →</button><button class="btn-result amber" onclick="generarSpeechClienteEquipo()">◎ Speech para el cliente</button><div id="speech-cliente-out" style="display:none;margin-top:8px"></div><button class="btn-result" style="border-color:rgba(240,82,82,.3);color:var(--red)" onclick="abrirModal()">Abrir SAM si cliente insiste →</button>${retH}</div></div>`;}

function abrirModal(){document.getElementById('modal-sam').classList.remove('hidden');}
function cerrarModal(){document.getElementById('modal-sam').classList.add('hidden');}
function toggleHorario(v){document.getElementById('horario-fields').classList.toggle('hidden',!v);}
function confirmarSAM(){
  const tel=document.getElementById('tel-contacto').value.trim();
  const fld=document.getElementById('f-tel');
  if(!tel){fld.classList.add('has-error');document.getElementById('tel-contacto').classList.add('error');return;}
  fld.classList.remove('has-error');document.getElementById('tel-contacto').classList.remove('error');
  S.telContacto=tel;
  const ha=document.getElementById('toggle-horario').checked;
  S.horaDesde=ha?document.getElementById('hora-desde').value:'';
  S.horaHasta=ha?document.getElementById('hora-hasta').value:'';
  cerrarModal();generarTipificacion();
  setTimeout(()=>generarSpeechSAM(),300);
  setTimeout(()=>generarSpeechEncuesta('sam'),900);
}

function mostrarTipif(){
  showScreen('screen-tipif');
  document.getElementById('screen-tipif').innerHTML=`<div class="tipif-card"><div class="tipif-hdr"><span class="tipif-label">AI AGENT · FTTH · RAG SUPABASE</span><button class="btn-copy-tipif" id="btn-copy-tipif" onclick="copiarTipif()">Copiar</button></div><div class="tipif-body" id="tipif-body"><div class="loading-row"><div class="spinner"></div>Generando tipificación...</div></div></div><div class="speeches-post" id="speeches-post"></div><button class="btn-nueva" onclick="nuevaGestion()">← Nueva gestión</button>`;
}

function payloadCtx(){return{recorrido:S.trail.filter(t=>t.paso!=='→').map(t=>`${t.label}: ${t.respuesta.toUpperCase()}`).join(' | '),cliente:`${S.nombre} / CIF ${S.cif} / Línea ${S.linea}`,contexto:`Línea fija: ${S.esLineaFija}. Conexión: ${S.tipoConexion}. GPON: ${S.estadoGPON}. Autofind: ${S.estadoAutofind}.`};}

async function generarTipificacion(){
  mostrarTipif();
  const equipo=S.equipoIntegrado===true?'FTTH HGU integrado':S.equipoIntegrado===false?'FTTH ONT + router independientes':'FTTH';
  const gponStr=S.estadoGPON?`GPON y OLT en estado ${S.estadoGPON.toUpperCase()}.`:'';
  const autofindStr=S.estadoAutofind==='si'?'ONT en estado AUTOFIND.':S.estadoAutofind==='no'?'ONT sin autofind.':'';
  const obligatorios=S.resultado==='info'&&S.motivoFin==='masiva'?'Afectación activa en zona confirmada':'Sin incidencias masivas en zona / Sin órdenes pendientes / Sin línea en baja';
  const res=S.resultado==='sam'?`APERTURA SAM: ${motivoLabels[S.motivoFin]||S.motivoFin}`:S.resultado==='resuelto'?`RESUELTA: ${motivoLabels[S.motivoFin]||S.motivoFin}`:S.resultado==='cliente'?`INCIDENCIA EN EQUIPO CLIENTE`:S.resultado==='gestion_contacto'?`GESTIÓN PENDIENTE — DEVOLUCIÓN DE LLAMADA: Cliente llama desde línea fija afectada. Número alternativo anotado: ${S.telAlternativo}. Se contactará para realizar pruebas en el router`:`INFO/AFECTACIÓN: ${motivoLabels[S.motivoFin]||S.motivoFin}`;
  const extra=S.resultado==='info'&&S.motivoFin==='masiva'?' / Noprocede@masiva':'';
  const contacto=S.telContacto?` / Contacto: ${S.telContacto}`+(S.horaDesde&&S.horaHasta?` · Disponibilidad: ${S.horaDesde}–${S.horaHasta}`:''):'';
  const ctx=payloadCtx();
  const noCooperaStr=S.noCoopera?`IMPORTANTE: El cliente se negó a realizar las pruebas de diagnóstico en el paso "${S.pasoNoCoopera}". Incluir en la tipificación que el cliente no colaboró con las pruebas técnicas y que si el técnico asignado valida que la incidencia no pertenece a Movistar, se generará cargo en facturación.`:'';
  const prompt=`Tipificación SAM FTTH Movistar — SINCRONIZA Y NO NAVEGA. Texto corrido con " / ". Sin etiquetas ni título. Empieza con nombre del cliente.\nDATOS: ${S.nombre} / CIF ${S.cif} / Línea sin navegación (sincroniza) / ${equipo} / ${obligatorios} / ${gponStr} ${autofindStr}\nDIAGNÓSTICO: ${ctx.recorrido}\nRESULTADO: ${res}${contacto}${extra}\n${noCooperaStr}\nREGLAS: Máximo 3 frases. Terminología FTTH (ONT, GPON, OLT, PING ESR, ipconfig, reset). Sin Magia/HDM/INTI. Tercera persona formal. Si cliente no cooperó, mencionarlo explícitamente.`;
  try{const txt=await callAI(prompt,600);document.getElementById('tipif-body').textContent=txt;}
  catch(e){document.getElementById('tipif-body').textContent=`Error: ${e.message}`;}
}

async function generarTipificacionComercial(){
  mostrarTipif();
  const prompt=`Tipificación derivación Comercial Movistar FTTH. Texto corrido " / ". Sin etiquetas.\n${S.nombre} / CIF ${S.cif} / Línea FTTH ${S.linea} / Sincroniza sin navegación / Orden pendiente o estado línea requiere gestión comercial / Sin masivas en zona / Noprocede@Cex`;
  try{const txt=await callAI(prompt,400);document.getElementById('tipif-body').textContent=txt;}
  catch(e){document.getElementById('tipif-body').textContent=`Error: ${e.message}`;}
}

function copiarTipif(){const el=document.getElementById('tipif-body');if(!el)return;navigator.clipboard.writeText(el.textContent).then(()=>{const b=document.getElementById('btn-copy-tipif');b.textContent='¡Copiado!';b.classList.add('copied');setTimeout(()=>{b.textContent='Copiar';b.classList.remove('copied');},2000);});}

function showSpeechIn(elId,texto,regenFn){const el=document.getElementById(elId);if(!el)return;const uid=elId.replace(/[^a-z0-9]/gi,'_');el.style.display='block';el.innerHTML=`<div class="speech-output" id="st_${uid}">${texto}</div><div class="speech-actions"><button class="speech-action-btn" id="sc_${uid}" onclick="cpSpeech('st_${uid}','sc_${uid}')">Copiar texto</button><button class="speech-action-btn" onclick="${regenFn}">↺ Regenerar</button></div>`;}
function cpSpeech(tId,bId){const el=document.getElementById(tId);if(!el)return;navigator.clipboard.writeText(el.textContent).then(()=>{const b=document.getElementById(bId);b.textContent='¡Copiado!';b.classList.add('copied');setTimeout(()=>{b.textContent='Copiar texto';b.classList.remove('copied');},2000);});}
function loadingInSpeech(elId){const el=document.getElementById(elId);if(!el)return;el.style.display='block';el.innerHTML=`<div class="speech-output"><div class="loading-row"><div class="spinner"></div>Generando speech...</div></div>`;}

async function generarSpeechPaso(pasoId){
  const elId=`so-${pasoId}`;loadingInSpeech(elId);
  const p=pasos[pasoId];
  const ctx=S.trail.length>0?S.trail.map(t=>`${t.label}: ${t.respuesta.toUpperCase()}`).join(' | '):'Inicio.';
  const prompt=`Speech agente Movistar — cliente empresarial FTTH No navega.\nCLIENTE: ${S.nombre} | Línea: ${S.linea}\nCONTEXTO: ${ctx}\nPASO: "${p.pregunta}"\nNOTA: ${p.hint}\nREGLAS: Sin saludo. Formal empático empresa. Usa "router" siempre. Sin diminutivos. Si hay comandos de PC dictarlos exactamente. Si es pregunta: terminar con la pregunta al cliente. Máximo 3 frases. Solo texto a decir.`;
  try{const txt=await callAI(prompt,350);showSpeechIn(elId,txt,`generarSpeechPaso('${pasoId}')`);}
  catch(e){const el=document.getElementById(elId);if(el)el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechSAM(){
  const cont=document.getElementById('speeches-post');if(!cont)return;
  const blk=document.createElement('div');blk.id='blk-sam';
  blk.innerHTML=`<div class="tipif-card"><div class="tipif-hdr"><span class="tipif-label">SPEECH · APERTURA SAM</span><button class="btn-copy-tipif" onclick="generarSpeechSAM()">↺ Regenerar</button></div><div class="tipif-body" id="body-sam"><div class="loading-row"><div class="spinner"></div>Generando...</div></div></div>`;
  cont.appendChild(blk);
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const bodySam=document.getElementById('body-sam');if(!bodySam)return;
  const horario=S.horaDesde&&S.horaHasta?`entre las ${S.horaDesde} y las ${S.horaHasta}`:'en el plazo acordado';
  const prompt=`Speech apertura SAM — agente Movistar cliente empresarial FTTH No navega.\nCLIENTE: ${S.nombre} | Tel: ${S.telContacto} | Disponibilidad: ${horario}\nIncluir: 1) Apertura incidencia "código XXXXXXXX" 2) Técnico normalmente en primeras 24h (máx 48h) 3) No realizar configuraciones manuales hasta visita técnica 4) Empatía si cliente molesto 5) "¿Desea alguna otra consulta?"\nREGLAS: Sin saludo. Formal empático. Sin tecnicismos. Máximo 4-5 frases.`;
  try{const txt=await callAI(prompt,450);bodySam.textContent=txt;}
  catch(e){bodySam.textContent=`Error: ${e.message}`;}
}

async function generarSpeechEncuesta(tipoForzado){
  const cont=document.getElementById('speeches-post');if(!cont)return;
  const blkViejo=document.getElementById('blk-encuesta');if(blkViejo)blkViejo.remove();
  const blk=document.createElement('div');blk.id='blk-encuesta';
  blk.innerHTML=`<div class="tipif-card"><div class="tipif-hdr"><span class="tipif-label">SPEECH · ENCUESTA DE SATISFACCIÓN</span><button class="btn-copy-tipif" onclick="generarSpeechEncuesta('${tipoForzado||S.resultado}')">↺ Regenerar</button></div><div class="tipif-body" id="body-encuesta"><div class="loading-row"><div class="spinner"></div>Generando...</div></div></div>`;
  cont.appendChild(blk);
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const bodyEl=document.getElementById('body-encuesta');if(!bodyEl)return;
  const tipo=tipoForzado||S.resultado;
  const ctx=tipo==='resuelto'?'Incidencia resuelta.':tipo==='sam'?'SAM abierta para visita técnica.':'Cliente informado.';
  const prompt=`Speech cierre + encuesta — agente Movistar.\nCLIENTE: ${S.nombre} | CONTEXTO: ${ctx}\nIncluir: 1) Solicitar correo para encuesta 2) "recibirá encuesta del remitente Calidad, primera pregunta valorará mi atención, escala 1 al 5, su valoración es muy importante" 3) "¿Desea alguna otra consulta? Gracias por su llamada, buenos días/tardes."\nREGLAS: Sin saludo. Cálido profesional. Máximo 4 frases.`;
  try{const txt=await callAI(prompt,400);bodyEl.textContent=txt;}
  catch(e){bodyEl.textContent=`Error: ${e.message}`;}
}

async function generarSpeechCierre(){
  const el=document.getElementById('speech-cierre-out');if(!el)return;
  loadingInSpeech('speech-cierre-out');generarTipificacion();
  setTimeout(()=>generarSpeechEncuesta('resuelto'),900);
  const prompt=`Speech confirmación resolución FTTH No navega — agente Movistar.\nCLIENTE: ${S.nombre}. Confirmar que la navegación ha quedado restablecida. Pasar al cierre.\nREGLAS: Sin saludo. Cálido profesional. Máximo 2 frases.`;
  try{const txt=await callAI(prompt,200);showSpeechIn('speech-cierre-out',txt,'generarSpeechCierre()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechCierreContacto(){
  const el=document.getElementById('speech-cierre-contacto-out');if(!el)return;
  loadingInSpeech('speech-cierre-contacto-out');
  const prompt=`Speech cierre de llamada — agente Movistar FTTH No navega.\nCLIENTE: ${S.nombre} | Línea: ${S.linea} | Número alternativo: ${S.telAlternativo}\nSITUACIÓN: El cliente llama desde su línea fija que no tiene navegación. Para hacer pruebas en el router (reinicio, comandos en PC) necesitamos que la línea quede libre. Le devolveremos la llamada.\nIncluir: 1) Explicar que para las pruebas necesitamos que la línea esté libre 2) Confirmar que le llamaremos en breve al número alternativo 3) Despedida cordial.\nREGLAS: Sin saludo inicial. Formal empático. Sin tecnicismos. Máximo 3 frases.`;
  try{const txt=await callAI(prompt,300);showSpeechIn('speech-cierre-contacto-out',txt,'generarSpeechCierreContacto()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechAvisoCoste(){
  const el=document.getElementById('speech-aviso-coste-out');if(!el)return;
  loadingInSpeech('speech-aviso-coste-out');
  const prompt=`Speech aviso coste adicional — agente Movistar FTTH No navega.\nCLIENTE: ${S.nombre} | Línea: ${S.linea}\nSITUACIÓN: El cliente llama desde la línea fija afectada y exige apertura de SAM sin facilitar número alternativo ni realizar pruebas. Hay que informarle del posible coste antes de abrir la incidencia.\nIncluir: 1) Informar que se va a abrir incidencia con visita de técnico 2) IMPORTANTE: si el técnico verifica que la incidencia no pertenece a Movistar (equipos del cliente, red interna, configuración propia) se generará un cargo adicional en facturación 3) Preguntar si desea continuar con este conocimiento.\nREGLAS: Sin saludo. Formal empático. Tono informativo, no amenazante. Sin tecnicismos. Máximo 4 frases. Solo el texto a decir.`;
  try{const txt=await callAI(prompt,350);showSpeechIn('speech-aviso-coste-out',txt,'generarSpeechAvisoCoste()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechMasiva(){
  const el=document.getElementById('speech-masiva-out');if(!el)return;loadingInSpeech('speech-masiva-out');
  const prompt=`Speech afectación zona — agente Movistar.\nCLIENTE: ${S.nombre}. NUNCA decir masiva. Usar "afectación en la zona / incidencia general en el área". Formal empático. Equipo técnico trabaja en ello. Sin tiempos concretos. Máximo 3 frases.`;
  try{const txt=await callAI(prompt,300);showSpeechIn('speech-masiva-out',txt,'generarSpeechMasiva()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechComercial(){
  const el=document.getElementById('speech-comercial-out');if(!el)return;loadingInSpeech('speech-comercial-out');
  const prompt=`Speech derivación Comercial — agente Movistar.\nCLIENTE: ${S.nombre}. Gestión pendiente → Área Comercial. Número: 1489#2. Transferir. Sin saludo. Formal empático. Máximo 4 frases.`;
  try{const txt=await callAI(prompt,300);showSpeechIn('speech-comercial-out',txt,'generarSpeechComercial()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

async function generarSpeechClienteEquipo(){
  const el=document.getElementById('speech-cliente-out');if(!el)return;loadingInSpeech('speech-cliente-out');
  const prompt=`Speech incidencia en equipo del cliente — agente Movistar FTTH.\nCLIENTE: ${S.nombre}. Explicar que tras las comprobaciones la incidencia está en sus equipos, no en la línea. Informar que si solicita visita y el problema no es de Movistar, puede generarse coste en facturación. Sin saludo. Formal empático. Máximo 3 frases.`;
  try{const txt=await callAI(prompt,300);showSpeechIn('speech-cliente-out',txt,'generarSpeechClienteEquipo()');}
  catch(e){el.innerHTML=`<div class="speech-output" style="color:var(--red);font-style:normal">Error: ${e.message}</div>`;}
}

function nuevaGestion(){
  Object.assign(S,{cif:'',nombre:'',linea:'',telContacto:'',horaDesde:'',horaHasta:'',esLineaFija:false,tipoConexion:'',resultadoPing:'',equipoIntegrado:null,telAlternativo:'',estadoGPON:'',estadoOLT:'',estadoAutofind:'',noCoopera:false,pasoNoCoopera:'',trail:[],historialPasos:[],resultado:'',motivoFin:''});
  ['cif','nombre','linea'].forEach(id=>document.getElementById(id).value='');
  ['f-cif','f-nombre','f-linea'].forEach(fid=>{const f=document.getElementById(fid);f.classList.remove('has-error');f.querySelector('input').classList.remove('error');});
  document.getElementById('tel-contacto').value='';
  document.getElementById('toggle-horario').checked=false;
  document.getElementById('horario-fields').classList.add('hidden');
  document.getElementById('hora-desde').value='09:00';
  document.getElementById('hora-hasta').value='14:00';
  document.getElementById('sidebar-client').classList.add('hidden');
  document.getElementById('sidebar-empty').classList.remove('hidden');
  document.getElementById('trail-list').classList.add('hidden');
  document.getElementById('trail-list').innerHTML='';
  document.getElementById('sidebar-count').classList.remove('visible');
  document.getElementById('h-client-name').classList.add('hidden');
  document.getElementById('progress-fill').style.width='0%';
  document.getElementById('step-counter').textContent='—';
  resetTimer();
  showScreen('screen-init');
}
