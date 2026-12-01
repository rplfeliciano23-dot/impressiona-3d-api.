const MESHY_BASE = "https://api.meshy.ai";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders }
  });
}

function cleanError(data, fallback) {
  return data?.message || data?.error || data?.detail || fallback;
}

async function meshy(path, method, apiKey, body) {
  const response = await fetch(MESHY_BASE + path, {
    method,
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; }
  catch { data = { raw: text }; }

  if (!response.ok) {
    return json({
      error: "MESHY_REQUEST_FAILED",
      status: response.status,
      message: cleanError(data, "A Meshy recusou a solicitação.")
    }, response.status);
  }
  return json(data, response.status);
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "Impressiona 3D API", meshyConfigured: Boolean(env.MESHY_API_KEY) });
    }

    if (!env.MESHY_API_KEY) {
      return json({ error: "SERVER_NOT_CONFIGURED", message: "A chave MESHY_API_KEY ainda não foi configurada no Worker." }, 503);
    }

    if (request.method === "POST" && url.pathname === "/api/text-to-3d") {
      let input;
      try { input = await request.json(); }
      catch { return json({ error: "INVALID_JSON", message: "Envie um JSON válido." }, 400); }

      const prompt = typeof input.prompt === "string" ? input.prompt.trim() : "";
      if (!prompt || prompt.length < 5 || prompt.length > 2000) {
        return json({ error: "INVALID_PROMPT", message: "A descrição deve ter entre 5 e 2000 caracteres." }, 400);
      }

      const body = {
        mode: "preview",
        prompt,
        ai_model: "meshy-7.1",
        ...(Array.isArray(input.target_formats) ? { target_formats: input.target_formats.filter(x => ["glb", "fbx", "obj", "usdz", "stl"].includes(x)) } : { target_formats: ["glb"] })
      };
      return meshy("/openapi/v2/text-to-3d", "POST", env.MESHY_API_KEY, body);
    }

    if (request.method === "POST" && url.pathname === "/api/text-to-3d/refine") {
      let input;
      try { input = await request.json(); }
      catch { return json({ error: "INVALID_JSON", message: "Envie um JSON válido." }, 400); }

      const previewTaskId = typeof input.preview_task_id === "string" ? input.preview_task_id.trim() : "";
      if (!/^[0-9a-f-]{20,64}$/i.test(previewTaskId)) {
        return json({ error: "INVALID_TASK_ID", message: "ID da prévia inválido." }, 400);
      }
      return meshy("/openapi/v2/text-to-3d", "POST", env.MESHY_API_KEY, {
        mode: "refine",
        preview_task_id: previewTaskId,
        enable_pbr: true,
        ...(Array.isArray(input.target_formats) ? { target_formats: input.target_formats } : { target_formats: ["glb"] })
      });
    }

    if (request.method === "POST" && url.pathname === "/api/image-to-3d") {
      let input;
      try { input = await request.json(); }
      catch { return json({ error: "INVALID_JSON", message: "Envie um JSON válido." }, 400); }

      const imageUrl = typeof input.image_url === "string" ? input.image_url.trim() : "";
      if (!imageUrl || !(imageUrl.startsWith("https://") || /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(imageUrl))) {
        return json({ error: "INVALID_IMAGE", message: "Envie uma URL HTTPS ou uma imagem em data URI (PNG, JPEG ou WebP)." }, 400);
      }
      if (imageUrl.length > 25_000_000) {
        return json({ error: "IMAGE_TOO_LARGE", message: "A imagem excede o limite aceito." }, 413);
      }

      return meshy("/openapi/v1/image-to-3d", "POST", env.MESHY_API_KEY, {
        image_url: imageUrl,
        ai_model: "meshy-7.1",
        should_texture: true,
        target_formats: ["glb"]
      });
    }

    const taskMatch = url.pathname.match(/^\/api\/(text-to-3d|image-to-3d)\/([0-9a-f-]{20,64})$/i);
    if (request.method === "GET" && taskMatch) {
      const kind = taskMatch[1];
      const taskId = taskMatch[2];
      const versionedPath = kind === "text-to-3d" ? "v2" : "v1";
      return meshy(`/openapi/${versionedPath}/${kind}/${taskId}`, "GET", env.MESHY_API_KEY);
    }

    return json({ error: "NOT_FOUND", message: "Rota não encontrada." }, 404);
  }
};
