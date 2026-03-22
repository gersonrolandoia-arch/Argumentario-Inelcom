// api/ai.js — Vercel Serverless Function
// La API key de Anthropic vive aquí, en el servidor. Nunca llega al navegador.
 
module.exports = async function handler(req, res) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
 
  // Preflight OPTIONS
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
 
  // Solo aceptar POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
 
  const { prompt, maxTokens = 500 } = req.body || {};
 
  if (!prompt) {
    return res.status(400).json({ error: 'prompt requerido' });
  }
 
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY no configurada en Vercel' });
  }
 
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: maxTokens,
        messages: [{ role: 'user', content: prompt }]
      })
    });
 
    const data = await response.json();
 
    if (!response.ok) {
      console.error('Anthropic error:', JSON.stringify(data));
      return res.status(response.status).json({
        error: data.error?.message || `Error Anthropic: ${response.status}`
      });
    }
 
    const text = data.content?.[0]?.text || 'Error al generar respuesta.';
    return res.status(200).json({ text });
 
  } catch (err) {
    console.error('Error en función:', err.message);
    return res.status(500).json({ error: 'Error interno: ' + err.message });
  }
};