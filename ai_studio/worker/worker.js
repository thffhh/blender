const MODEL = '@cf/meta/llama-3.1-8b-instruct';
const ALLOWED_ORIGIN = 'https://blender-ai-studio.pages.dev';
const TYPES = new Set(['cube', 'sphere', 'cylinder', 'cone', 'torus']);

const fallbackObjects = [
  { name: 'Main Structure', type: 'cube', position: [0, 0, 1], scale: [2.2, 1.5, 1], color: '#48516D' },
  { name: 'Accent Sphere', type: 'sphere', position: [0, 0, 2.5], scale: [0.65, 0.65, 0.65], color: '#8B7CFF' },
  { name: 'Left Pillar', type: 'cylinder', position: [-1.65, 0, 0.8], scale: [0.28, 0.28, 0.8], color: '#40C8FF' },
  { name: 'Right Pillar', type: 'cylinder', position: [1.65, 0, 0.8], scale: [0.28, 0.28, 0.8], color: '#40C8FF' },
];

function fallbackScene(prompt) {
  const text = prompt.toLowerCase();
  let objects = fallbackObjects.map((item) => ({ ...item }));
  if (/(robot|character|anime)/.test(text)) {
    objects = [
      { name: 'Torso', type: 'cube', position: [0, 0, 1.5], scale: [0.65, 0.35, 0.85], color: '#29344F' },
      { name: 'Head', type: 'sphere', position: [0, 0, 2.65], scale: [0.52, 0.48, 0.55], color: '#E6DFFF' },
      { name: 'Left Eye', type: 'sphere', position: [-0.2, -0.43, 2.72], scale: [0.08, 0.05, 0.09], color: '#48DFFF' },
      { name: 'Right Eye', type: 'sphere', position: [0.2, -0.43, 2.72], scale: [0.08, 0.05, 0.09], color: '#48DFFF' },
      { name: 'Left Arm', type: 'cylinder', position: [-0.82, 0, 1.55], rotation: [0, 0, 0.3], scale: [0.18, 0.18, 0.7], color: '#8B7CFF' },
      { name: 'Right Arm', type: 'cylinder', position: [0.82, 0, 1.55], rotation: [0, 0, -0.3], scale: [0.18, 0.18, 0.7], color: '#8B7CFF' },
      { name: 'Left Leg', type: 'cylinder', position: [-0.28, 0, 0.55], scale: [0.2, 0.2, 0.6], color: '#29344F' },
      { name: 'Right Leg', type: 'cylinder', position: [0.28, 0, 0.55], scale: [0.2, 0.2, 0.6], color: '#29344F' },
    ];
  } else if (/(room|house|building)/.test(text)) {
    objects = [
      { name: 'Floor', type: 'cube', position: [0, 0, 0.1], scale: [3, 2.5, 0.1], color: '#414A62' },
      { name: 'Back Wall', type: 'cube', position: [0, 2.35, 1.5], scale: [3, 0.12, 1.5], color: '#68728D' },
      { name: 'Left Wall', type: 'cube', position: [-2.9, 0, 1.5], scale: [0.12, 2.4, 1.5], color: '#596580' },
      { name: 'Desk', type: 'cube', position: [0, 0.3, 0.85], scale: [1.4, 0.55, 0.12], color: '#A77C55' },
      { name: 'Desk Leg A', type: 'cylinder', position: [-1.1, 0.3, 0.42], scale: [0.06, 0.06, 0.42], color: '#30384E' },
      { name: 'Desk Leg B', type: 'cylinder', position: [1.1, 0.3, 0.42], scale: [0.06, 0.06, 0.42], color: '#30384E' },
      { name: 'Monitor', type: 'cube', position: [0, 0.5, 1.45], scale: [0.62, 0.08, 0.42], color: '#20283A' },
    ];
  }
  return { title: prompt.slice(0, 48), mode: 'procedural-fallback', objects };
}

function sanitize(data, prompt) {
  const source = Array.isArray(data?.objects) ? data.objects.slice(0, 40) : [];
  const vector = (value, fallback, absolute = false) => {
    if (!Array.isArray(value) || value.length !== 3) return fallback;
    return value.map((item) => {
      const number = Number(item);
      const safe = Number.isFinite(number) ? Math.max(-100, Math.min(100, number)) : 0;
      return absolute ? Math.max(0.05, Math.min(20, Math.abs(safe))) : safe;
    });
  };
  const objects = source.filter((item) => item && typeof item === 'object').map((item, index) => ({
    name: String(item.name || `Object ${index + 1}`).slice(0, 60),
    type: TYPES.has(item.type) ? item.type : 'cube',
    position: vector(item.position, [0, 0, 0.5]),
    rotation: vector(item.rotation, [0, 0, 0]),
    scale: vector(item.scale, [1, 1, 1], true),
    color: /^#[0-9a-fA-F]{6}$/.test(item.color || '') ? item.color : '#8B7CFF',
  }));
  return objects.length
    ? { title: String(data.title || prompt).slice(0, 60), mode: 'cloudflare-ai', objects }
    : fallbackScene(prompt);
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const corsOrigin = origin === ALLOWED_ORIGIN ? origin : ALLOWED_ORIGIN;
    const headers = {
      'Access-Control-Allow-Origin': corsOrigin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/health') {
      return new Response(JSON.stringify({ ok: true, aiBinding: Boolean(env.AI), service: 'Blender AI Studio' }), {
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }
    if (request.method !== 'POST' || url.pathname !== '/scene') {
      return new Response('Not found', { status: 404, headers });
    }
    try {
      const length = Number(request.headers.get('Content-Length') || 0);
      if (length > 12000) return new Response(JSON.stringify({ error: 'Prompt is too large.' }), { status: 413, headers });
      const body = await request.json();
      const prompt = String(body.prompt || '').trim().slice(0, 1200);
      if (!prompt) return new Response(JSON.stringify({ error: 'Please enter a scene prompt.' }), { status: 400, headers });
      let result = fallbackScene(prompt);
      if (env.AI?.run) {
        try {
          const system = 'You are a professional 3D scene planner. Return ONLY valid JSON with keys title and objects. objects must be an array of 6 to 24 objects. Each object has name, type (cube, sphere, cylinder, cone, torus), position [x,y,z], rotation [x,y,z] in radians, scale [x,y,z], and color as #RRGGBB. Use coherent proportions, a clear composition, and place objects above the ground. Do not include markdown.';
          const generated = await env.AI.run(MODEL, {
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: `Create an editable 3D scene plan for: ${prompt}` },
            ],
            max_tokens: 1800,
          });
          const raw = String(generated.response || generated.output || '');
          const jsonText = raw.match(/\\{[\\s\\S]*\\}/)?.[0];
          if (jsonText) {
            try {
              result = sanitize(JSON.parse(jsonText), prompt);
            } catch (parseError) {
              console.warn('AI response parse failed; using procedural fallback.', parseError);
            }
          }
        } catch (aiError) {
          console.warn('Workers AI inference unavailable; using procedural fallback.', aiError);
        }
      }
      return new Response(JSON.stringify(result), {
        headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    } catch (error) {
      console.error('Scene generation failed.', error);
      return new Response(JSON.stringify({ error: 'Scene generation failed. Please try again.' }), {
        status: 500,
        headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
      });
    }
  },
};
