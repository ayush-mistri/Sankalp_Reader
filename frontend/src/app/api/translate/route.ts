import { NextResponse } from "next/server";

const ALLOWED_TARGETS = new Set(["gu", "hi", "en", "mr", "ta", "bn"]);
const MAX_TRANSLATE_CHARS = 2000;

async function handleTranslate(rawText: string, rawTarget: string) {
  const trimmed = rawText.trim();
  const normalizedTarget = rawTarget.trim().toLowerCase();
  const target = ALLOWED_TARGETS.has(normalizedTarget) ? normalizedTarget : "gu";

  if (!trimmed) {
    return NextResponse.json({ error: "Text is required." }, { status: 400 });
  }

  const text = trimmed.slice(0, MAX_TRANSLATE_CHARS);
  const truncated = trimmed.length > MAX_TRANSLATE_CHARS;

  try {
    const body = new URLSearchParams({ q: text });
    const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
      target
    )}&dt=t&dt=bd`;

    const res = await fetch(gtxUrl, {
      method: "POST",
      headers: {
        "User-Agent": "SankalpReader/1.0",
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body: body.toString(),
      cache: "no-store",
    });

    if (res.ok) {
      const data = (await res.json()) as [
        Array<[string, string]> | null,
        Array<[string, string[]]> | null,
        string | null
      ];

      const translatedText = Array.isArray(data?.[0])
        ? data[0]
            .map((seg) => (Array.isArray(seg) ? seg[0] : ""))
            .join("")
            .trim()
        : "";

      const definitions = Array.isArray(data?.[1])
        ? data[1]
            .map((entry) => ({
              partOfSpeech: typeof entry?.[0] === "string" ? entry[0] : "",
              terms: Array.isArray(entry?.[1]) ? entry[1].slice(0, 5) : [],
            }))
            .filter((d) => d.terms.length > 0)
        : [];

      const detectedLang = typeof data?.[2] === "string" ? data[2] : "auto";

      if (translatedText) {
        return NextResponse.json({
          translatedText,
          detectedLang,
          definitions,
          truncated,
        });
      }
    }
  } catch {
    // Fall back to MyMemory below
  }

  try {
    const sourceHint = target === "en" ? "gu" : "en";
    const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text.slice(0, 500)
    )}&langpair=${sourceHint}|${encodeURIComponent(target)}`;
    const mmRes = await fetch(mmUrl, { cache: "no-store" });
    if (mmRes.ok) {
      const mmData = (await mmRes.json()) as {
        responseData?: { translatedText?: string };
      };
      const translatedText = mmData.responseData?.translatedText?.trim();
      if (translatedText) {
        return NextResponse.json({
          translatedText,
          detectedLang: sourceHint,
          definitions: [],
          truncated: truncated || text.length > 500,
        });
      }
    }
  } catch {
    // Ignore and return error below
  }

  return NextResponse.json(
    { error: "Translation service is temporarily unavailable." },
    { status: 502 }
  );
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  return handleTranslate(
    searchParams.get("text") ?? "",
    searchParams.get("target") ?? "gu"
  );
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { text?: string; target?: string };
    return handleTranslate(body?.text ?? "", body?.target ?? "gu");
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
}
