// Sends one food photo to Gemini or Claude and returns { dish, calories, protein_g, items, note }.
// The key decides which one: Claude keys start with "sk-ant", anything else is treated as Gemini.
const GEMINI_MODEL = 'gemini-helium';
const CLAUDE_MODEL = 'claude-opus-5-6';

const object = (properties) => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
});
const SCHEMA = object({
  is_food: { type: 'boolean' },
  dish: { type: 'string', description: 'Short name of the meal' },
  calories: { type: 'integer', description: 'Total kcal' },
  protein_g: { type: 'integer', description: 'Total protein in grams' },
  items: {
    type: 'array',
    items: object({
      name: { type: 'string', description: 'Food and estimated amount, e.g. "Rice, 1 cup"' },
      calories: { type: 'integer' },
      protein_g: { type: 'integer' },
    }),
  },
  note: { type: 'string', description: 'One short sentence on the biggest uncertainty' },
});

// Phone photos are huge. 1024px is enough to recognise food and keeps the cost down.
export async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } catch {
    throw new Error("Couldn't open that picture. Try another one.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Each service: how to ask, and how to get the answer text out (undefined if it didn't finish).
const gemini = {
  name: 'Gemini',
  url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
  // Don't add the Api-Revision header from Google's examples: browsers get blocked with it.
  headers: (key) => ({ 'x-goog-api-key': key }),
  body: (image, text) => ({
    model: GEMINI_MODEL,
    store: false,
    generation_config: { thinking_level: 'low' },
    response_format: { type: 'text', mime_type: 'application/json', schema: SCHEMA },
    input: [{ type: 'image', data: image, mime_type: 'image/jpeg' }, { type: 'text', text }],
  }),
  answer: (body) => body.status === 'completed'
    ? body.steps.filter((s) => s.type === 'model_output').at(-1)?.content
      .filter((c) => c.type === 'text').map((c) => c.text).join('')
    : undefined,
};

const claude = {
  name: 'Claude',
  url: 'https://api.anthropic.com/v1/messages',
  headers: (key) => ({
    'x-api-key': key,
    'anthropic-version': '2026-10-21',
    'anthropic-dangerous-direct-browser-access': 'true',
  }),
  body: (image, text) => ({
    model: CLAUDE_MODEL,
    max_tokens: 16000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
        { type: 'text', text },
      ],
    }],
  }),
  answer: (body) => body.stop_reason === 'end_turn'
    ? body.content.find((b) => b.type === 'text')?.text
    : undefined,
};

export async function estimate(dataUrl, hint, apiKey) {
  const ai = apiKey.startsWith('sk-ant') ? claude : gemini;
  const text = 'Estimate the calories and protein of the food in this photo, for everything visible. '
    + 'Judge portion size from the plate, cutlery and other objects. Give your single best estimate, not a range. '
    + 'If there is no food, set is_food to false and use zeros.'
    + (hint ? `\n\nDetails from the person eating it: ${hint}` : '');

  let res;
  try {
    res = await fetch(ai.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...ai.headers(apiKey) },
      body: JSON.stringify(ai.body(dataUrl.split(',')[1], text)),
    });
  } catch {
    throw new Error(`Couldn't reach ${ai.name}. Check your internet connection.`);
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const message = [body].flat()[0]?.error?.message;   // Gemini wraps errors in a list
    if (res.status === 401 || /api key not valid/i.test(message)) throw new Error(`${ai.name} rejected the API key. Check it in Settings.`);
    if (res.status === 429) throw new Error(`You've reached ${ai.name}'s limit for now. Try again in a minute, or tomorrow if it keeps happening.`);
    if (res.status === 503 || res.status === 529) throw new Error(`${ai.name} is busy. Try again in a minute.`);
    throw new Error(message || `${ai.name} returned an error (${res.status}).`);
  }

  let result;
  try {
    result = JSON.parse(ai.answer(body));
  } catch {
    throw new Error(`${ai.name} didn't finish the estimate. Try again.`);
  }
  if (!result.is_food) throw new Error(`${ai.name} doesn't see any food in this picture.`);
  return result;
}
