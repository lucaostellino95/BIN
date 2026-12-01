import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const MODEL = "gemini-3.1-flash-lite";
const MAX_BASE64_LENGTH = 8 * 1024 * 1024;
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const CATEGORIES = {
  acqua: ["fontanelle", "chioschi-acqua"],
  servizi: [
    "cestini", "bagni-pubblici", "docce-pubbliche",
    "parcheggi-gratuiti", "parcheggi-pagamento", "dae",
    "primo-soccorso", "dispositivi-emergenza",
  ],
  accessibilita: ["rampe", "ascensori", "percorsi-accessibili", "parcheggi-riservati"],
  comfort: ["panchine", "tavoli", "picnic", "giochi"],
  animali: ["aree-cani", "fontanelle-animali", "distributori-sacchetti"],
  attivita: ["sport"],
} as const;

const allowed = new Set(
  Object.entries(CATEGORIES).flatMap(([category, subcategories]) =>
    subcategories.map((subcategory) => `${category}:${subcategory}`)
  ),
);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Metodo non supportato." }, 405);

  try {
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) return json({ error: "Servizio AI non configurato." }, 503);

    const body = await req.json();
    const imageBase64 = body?.imageBase64;
    const mimeType = body?.mimeType;

    if (typeof imageBase64 !== "string" || imageBase64.length === 0 ||
        imageBase64.length > MAX_BASE64_LENGTH) {
      return json({ error: "Immagine non valida o troppo grande." }, 400);
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
      return json({ error: "Formato immagine non supportato." }, 400);
    }
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(imageBase64)) {
      return json({ error: "Dati immagine non validi." }, 400);
    }

    const categoryList = Object.entries(CATEGORIES)
      .map(([category, subcategories]) => `${category}: ${subcategories.join(", ")}`)
      .join("\n");

    const prompt = `Analizza la fotografia per riconoscere l'oggetto o il servizio visibile e preparare una bozza per una possibile scheda BIN.
Scegli esclusivamente una coppia categoria/sottocategoria presente nell'elenco. Classifica ciò che è visibile, senza presumere che si trovi in un luogo pubblico: sarà la persona a decidere se è un punto adatto a BIN.
Se l'oggetto è almeno plausibilmente riconoscibile, proponi anche:
- title: un nome breve e neutro, massimo 70 caratteri.
- description: una descrizione utile e concisa, massimo 300 caratteri, basata esclusivamente su dettagli chiaramente visibili.
Non inventare indirizzi, nomi propri, posizione, proprietà, accessibilità, orari o stato di funzionamento. Non affermare che un servizio funzioni se la foto non lo dimostra.
Se l'oggetto non è riconoscibile neppure in modo plausibile, se ci sono più oggetti incompatibili o se la foto non mostra nulla classificabile, restituisci categoryId e subcategoryId null, title e description stringhe vuote, confidence 0 e uncertain true. Se riconosci una categoria ma hai qualche dubbio, indica comunque la coppia più probabile e abbassa confidence: non scartare un candidato solo perché non sei completamente certo. In caso di dubbio, spiega brevemente cosa andrà verificato.
Categorie e sottocategorie consentite:
${categoryList}

Rispondi esclusivamente con JSON: {"categoryId": string|null, "subcategoryId": string|null, "title": string, "description": string, "confidence": number, "uncertain": boolean, "reason": string}.
confidence deve essere compresa tra 0 e 1. reason deve essere breve e descrivere solo ciò che è visibile.`;

    const geminiResponse = await fetch(GEMINI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{
          role: "user",
          parts: [
            { text: prompt },
            { inlineData: { mimeType, data: imageBase64 } },
          ],
        }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 400,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(25000),
    });

    if (geminiResponse.status === 429) {
      return json({ error: "Limite temporaneo del servizio AI raggiunto.", fallback: true }, 429);
    }
    if (!geminiResponse.ok) {
      // Non inoltriamo al client dettagli del provider o contenuti della richiesta.
      return json({ error: "Riconoscimento AI temporaneamente non disponibile.", fallback: true }, 502);
    }

    const result = await geminiResponse.json();
    const text = result?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text ?? "")
      .join("")
      .trim();

    if (!text) return json({ error: "Nessun suggerimento disponibile.", fallback: true }, 502);

    let parsed: {
      categoryId?: unknown;
      subcategoryId?: unknown;
      confidence?: unknown;
      uncertain?: unknown;
      reason?: unknown;
      title?: unknown;
      description?: unknown;
    };
    try {
      parsed = JSON.parse(text);
    } catch {
      return json({ error: "Risposta AI non interpretabile.", fallback: true }, 502);
    }

    const categoryId = typeof parsed.categoryId === "string" ? parsed.categoryId : null;
    const subcategoryId = typeof parsed.subcategoryId === "string" ? parsed.subcategoryId : null;
    const confidence = typeof parsed.confidence === "number"
      ? Math.max(0, Math.min(1, parsed.confidence))
      : 0;
    const validPair = categoryId !== null && subcategoryId !== null &&
      allowed.has(`${categoryId}:${subcategoryId}`);

    if (!validPair || confidence < 0.45) {
      return json({
        categoryId: null,
        subcategoryId: null,
        title: "",
        description: "",
        confidence,
        uncertain: true,
        reason: typeof parsed.reason === "string" ? parsed.reason.slice(0, 180) : "Immagine non sufficientemente chiara.",
      });
    }

    // Da 0.45 a 0.64 mostriamo comunque la proposta, ma chiediamo verifica umana.
    const needsReview = confidence < 0.65 || parsed.uncertain === true;
    return json({
      categoryId,
      subcategoryId,
      title: typeof parsed.title === "string" ? parsed.title.trim().slice(0, 70) : "",
      description: typeof parsed.description === "string" ? parsed.description.trim().slice(0, 300) : "",
      confidence,
      uncertain: needsReview,
      reason: typeof parsed.reason === "string" ? parsed.reason.slice(0, 180) : "",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return json({ error: "Il riconoscimento sta impiegando troppo tempo.", fallback: true }, 504);
    }
    return json({ error: "Riconoscimento AI non disponibile.", fallback: true }, 500);
  }
});
