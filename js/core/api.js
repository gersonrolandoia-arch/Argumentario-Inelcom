/* ── CORE · API · callAI() ── */
/* Expuesto en window.AppAPI para todos los flujos diagnósticos */

(function(){
  const USE_ANTHROPIC = true;
  const N8N_URL = 'https://n8n.perualerta.com';

  // N8N_WEBHOOK se define por cada flujo que lo sobreescriba si hace falta,
  // pero la función principal siempre llama a /api/ai cuando USE_ANTHROPIC es true.
  async function callAI(prompt, maxTokens, webhookPath){
    if(maxTokens === undefined) maxTokens = 500;
    if(USE_ANTHROPIC){
      // Llama a la Vercel Function /api/ai (la API key vive en el servidor, segura)
      const r = await fetch('/api/ai', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({prompt, maxTokens})
      });
      const ct = r.headers.get('content-type') || '';
      if(!ct.includes('application/json')){
        throw new Error(r.status === 404
          ? 'Función /api/ai no encontrada — verifica api/ai.js en el repo y ANTHROPIC_API_KEY en Vercel.'
          : 'Error del servidor: ' + r.status);
      }
      const d = await r.json();
      if(!r.ok) throw new Error(d.error || 'Error del servidor: ' + r.status);
      return d.text || 'Error al generar respuesta.';
    } else {
      // n8n webhook (producción alternativa)
      // webhookPath: e.g. '/webhook/ftth-nonavega-speech'
      const r = await fetch(N8N_URL + (webhookPath || '/webhook/generic-speech'), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({prompt})
      });
      const d = await r.json();
      return d.speech || d.tipificacion || d.texto || JSON.stringify(d);
    }
  }

  window.AppAPI = { callAI };
})();
