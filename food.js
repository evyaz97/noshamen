// Sends one food photo to Claude and returns { dish, calories, protein_g, items, note }.
const MODEL = 'claude-opus-5-6';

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

export async function estimate(dataUrl, hint, apiKey) {
  const text = 'Estimate the calories and protein of the food in this photo, for everything visible. '
    + 'Judge portion size from the plate, cutlery and other objects. Give your single best estimate, not a range. '
    + 'If there is no food, set is_food to false and use zeros.'
    + (hint ? `\n\nDetails from the person eating it: ${hint}` : '');

  let res;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2026-10-21',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 16000,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: dataUrl.split(',')[1] } },
            { type: 'text', text },
          ],
        }],
      }),
    });
  } catch {
    throw new Error("Couldn't reach Claude. Check your internet connection.");
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401) throw new Error('Claude rejected the API key. Check it in Settings.');
    if (res.status === 429 || res.status === 529) throw new Error('Claude is busy. Try again in a minute.');
    throw new Error(body?.error?.message || `Claude returned an error (${res.status}).`);
  }
  if (body?.stop_reason !== 'end_turn') throw new Error("Claude couldn't finish the estimate. Try again.");

  let result;
  try {
    result = JSON.parse(body.content.find((b) => b.type === 'text').text);
  } catch {
    throw new Error("Couldn't read Claude's answer. Try again.");
  }
  if (!result.is_food) throw new Error("Claude doesn't see any food in this picture.");
  return result;
}
