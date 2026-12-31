import { NextResponse } from "next/server";

const ALLOWED_LANGS = new Set(["gu", "hi", "mr", "en", "ta", "bn"]);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawText = (searchParams.get("text") ?? "").trim();
  const rawLang = (searchParams.get("lang") ?? "gu").trim().toLowerCase().split("-")[0];
  const lang = ALLOWED_LANGS.has(rawLang) ? rawLang : "en";

  if (!rawText) {
    return NextResponse.json({ error: "Text is required." }, { status: 400 });
  }

  const text = rawText.slice(0, 200);
  const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(
    lang
  )}&q=${encodeURIComponent(text)}`;

  try {
    const res = await fetch(ttsUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0",
        Referer: "https://translate.google.com/",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "TTS audio unavailable." },
        { status: res.status }
      );
    }

    const audioBuffer = await res.arrayBuffer();
    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Could not fetch TTS audio." },
      { status: 502 }
    );
  }
}
