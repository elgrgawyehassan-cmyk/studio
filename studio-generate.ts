const CORS = {
  "Access-Control-Allow-Origin": "https://elgrgawyehassan-cmyk.github.io",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json"
};

const MODELS = ["gemini-3.1-flash-lite-image", "gemini-2.5-flash-image", "gemini-3.1-flash-image"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const key = Deno.env.get("STUDIO_GEMINI_KEY");
  if (!key) return new Response(JSON.stringify({ error: "missing STUDIO_GEMINI_KEY" }), { status: 500, headers: CORS });
  if (req.method === "GET") return new Response(JSON.stringify({ ok: true, key: "set" }), { headers: CORS });
  try {
    const body = await req.json();
    const prompt = String(body.prompt || "");
    const images = Array.isArray(body.images) ? body.images.slice(0, 3) : [];
    const chain = body.model ? [body.model, ...MODELS.filter((m) => m !== body.model)] : MODELS;
    const parts: any[] = [{ text: prompt }];
    for (const b64 of images) parts.push({ inline_data: { mime_type: "image/png", data: b64 } });
    let lastError = "";
    for (const model of chain) {
      const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(key);
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: { responseModalities: ["IMAGE"], temperature: 0.7 }
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        lastError = (json.error && json.error.message) || ("HTTP " + res.status);
        if (res.status === 404 || res.status === 400) continue;
        return new Response(JSON.stringify({ error: lastError }), { status: 502, headers: CORS });
      }
      for (const cand of json.candidates || []) {
        for (const p of (cand.content && cand.content.parts) || []) {
          const inline = p.inlineData || p.inline_data;
          if (inline && inline.data) {
            return new Response(JSON.stringify({ image: inline.data, mime: inline.mimeType || "image/png", model }), { headers: CORS });
          }
        }
      }
      lastError = "no image in response";
    }
    return new Response(JSON.stringify({ error: lastError || "generation failed" }), { status: 502, headers: CORS });
  } catch (e) {
    return new Response(JSON.stringify({ error: String((e && e.message) || e) }), { status: 500, headers: CORS });
  }
});
