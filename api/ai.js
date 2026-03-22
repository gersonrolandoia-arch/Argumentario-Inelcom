// api/ai.js — Vercel Serverless Function
// La API key de Anthropic vive aquí, en el servidor. Nunca llega al navegador.

export default async function handler(req, res) {
  // Solo aceptar POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // CORS — permite que tu HTML en Vercel llame a esta función
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  const { prompt, maxTokens = 500 } = req.body;

  if (!prompt) {
    return res.status(400).json({ error: 'prompt requerido' });
  }

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,  // ← variable de entorno, nunca en el código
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
      console.error('Anthropic error:', data);
      return res.status(response.status).json({ error: data.error?.message || 'Error de API' });
    }

    const text = data.content?.[0]?.text || 'Error al generar respuesta.';
    return res.status(200).json({ text });

  } catch (err) {
    console.error('Error en función:', err);
    return res.status(500).json({ error: 'Error interno del servidor' });
  }
}
