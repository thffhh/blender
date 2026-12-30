const MODEL = '@cf/meta/llama-3.1-8b-instruct';

const FALLBACK_OBJECTS = [
  { name: 'Main Structure', type: 'cube', position: [0, 0, 1], scale: [2.2, 1.5, 1] },
  { name: 'Accent Sphere', type: 'sphere', position: [0, 0, 2.5], scale: [0.65, 0.65, 0.65], color: '#8B7CFF' },
  { name: 'Left Pillar', type: 'cylinder', position: [-1.65, 0, 0.8], scale: [0.28, 0.28, 0.8], color: '#40C8FF' },
  { name: 'Right Pillar', type: 'cylinder', position: [1.65, 0, 0.8], scale: [0.28, 0.28, 0.8], color: '#40C8FF' },
];

function fallbackScene(prompt) {
  const text = prompt.toLowerCase();
  const objects = FALLBACK_OBJECTS.map((item) => ({ ...item }));
  if (text.includes('robot') || text.includes('character') || text.includes('anime')) {
    objects.splice(0, objects.length,
      { name: 'Torso', type: 'cube', position: [0, 0, 1.5], scale: [0.65, 0.35, 0.85], color: '#29344F' },
      { name: 'Head', type: 'sphere', position: [0, 0, 2.65], scale: [0.52, 0.48, 0.55], color: '#E6DFFF' },
      { name: 'Left Eye', type: 'sphere', position: [-0.2, -0.43, 2.72], scale: [0.08, 0.05, 0.09], color: '#48DFFF' },
      { name: 'Right Eye', type: 'sphere', position: [0.2, -0.43, 2.72], scale: [0.08, 0.05, 0.09], color: '#48DFFF' },
      { name: 'Left Arm', type: 'cylinder', position: [-0.82, 0, 1.55], rotation: [0, 0, 0.3], scale: [0.18, 0.18, 0.7], color: '#8B7CFF' },
      { name: 'Right Arm', type: 'cylinder', position: [0.82, 0, 1.55], rotation: [0, 0, -0.3], scale: [0.18, 0.18, 0.7], color: '#8B7CFF' },
      { name: 'Left Leg', type: 'cylinder', position: [-0.28, 0, 0.55], scale: [0.2, 0.2, 0.6], color: '#29344F' },
      { name: 'Right Leg', type: 'cylinder', position: [0.28, 0, 0.55], scale: [0.2, 0.2, 0.6], color: '#29344F' }
    );
  } else if (text.includes('room') || text.includes('house') || text.includes('building')) {
    objects.splice(0, objects.length,
      { name: 'Floor', type: 'cube', position: [0, 0, 0.1], scale: [3, 2.5, 0.1], color: '#414A62' },
      { name: 'Back Wall', type: 'cube', position: [0, 2.35, 1.5], scale: [3, 0.12, 1.5], color: '#68728D' },
      { name: 'Left Wall', type: 'cube', position: [-2.9, 0, 1.5], scale: [0.12, 2.4, 1.5], color: '#596580' },
      { name: 'Desk', type: 'cube', position: [0, 0.3, 0.85], scale: [1.4, 0.55, 0.12], color: '#A77C55' },
      { name: 'Desk Leg A', type: 'cylinder', position: [-1.1, 0.3, 0.42], scale: [0.06, 0.06, 0.42], color: '#30384E' },
      { name: 'Desk Leg B', type: 'cylinder', position: [1.1, 0.3, 0.42], scale: [0.06, 0.06, 0.42], color: '#30384E' },
      { name: 'Monitor', type: 'cube', position: [0, 0.5, 1.45], scale: [0.62, 0.08, 0.42], color: '#20283A' }
    );
  }
  return { title: prompt.slice(0, 48), mode: 'procedural-fallback', objects };
}

function sanitizeScene(data, prompt) {
  const allowed = new Set(['cube', 'sphere', 'cylinder', 'cone', 'torus']);
  const objects = Array.isArray(data?.objects) ? data.objects.slice(0, 40) : [];
  const clean = objects.filter((item) => item && typeof item === 'object').map((item, index) => {
    const vector = (value, fallback) => Array.isArray(value) && value.length === 3
      ? value.map((n) => Math.max(-100, Math.min(100, Number(n) || 0)))
      : fallback;
    const color = /^#[0-9a-fA-F]{6}$/.test(item.color || '') ? item.color : '#8B7CFF';
    return {
      name: String(item.name || `Object ${index + 1}`).slice(0, 60),
      type: allowed.has(item.type) ? item.type : 'cube',
      position: vector(item.position, [0, 0, 0.5]),
      rotation: vector(item.rotation, [0, 0, 0]),
      scale: vector(item.scale, [1, 1, 1]).map((n) => Math.max(0.05, Math.min(20, Math.abs(n)))),
      color,
    };
  });
  return clean.length ? { title: String(data.title || prompt).slice(0, 60), mode: 'cloudflare-ai', objects: clean } : fallbackScene(prompt);
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const prompt = String(body.prompt || '').trim().slice(0, 1200);
    if (!prompt) return Response.json({ error: 'Please enter a scene prompt.' }, { status: 400 });
    if (env.AI?.run) {
      const system = 'You are a professional 3D scene planner. Return ONLY valid JSON with keys title and objects. objects must be an array of 6 to 24 objects. Each object has name, type (cube, sphere, cylinder, cone, torus), position [x,y,z], rotation [x,y,z] in radians, scale [x,y,z], and color as #RRGGBB. Use coherent real-world proportions, a clear composition, and put objects above the ground. Do not include markdown.';
      const response = await env.AI.run(MODEL, {
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: `Create an editable 3D scene plan for: ${prompt}` },
        ],
        max_tokens: 1800,
      });
      const raw = String(response.response || response.output || '');
      const jsonText = raw.match(/\{[\s\S]*\}/)?.[0];
      if (jsonText) {
        try {
          return Response.json(sanitizeScene(JSON.parse(jsonText), prompt));
        } catch (parseError) {
          console.warn('AI scene response could not be parsed; using procedural fallback.', parseError);
        }
      }
    }
    return Response.json(fallbackScene(prompt));
  } catch (error) {
    console.error('AI Studio scene generation failed.', error);
    return Response.json({ error: 'Scene generation failed. Please try again.' }, { status: 500 });
  }
}
