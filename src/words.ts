import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter } from "three";

/** What each shape is made of. */
export const VOCAB = {
  flower: ["React", "TypeScript", "Next.js", "Node.js", "Python", "Rust", "Postgres", "pgvector", "RAG", "agents", "tool calling", "evals", "WebSockets", "Socket.IO", "SSE", "webhooks", "pub/sub", "OAuth", "Docker", "MCP", "Expo", "React Native", "Vue", "Supabase", "MongoDB", "Express", "Prisma", "LangSmith", "Langfuse", "Airflow", "Celery", "Vitest", "Jest", "S3", "EC2", "Tailwind", "SQL", "Java"],
  stem: ["build", "ship", "learn", "test", "try", "read", "ask", "fix", "start"],
  portrait: ["Madhav", "Mumbai", "Pune", "Helsinki", "Bangalore", "engineer", "interfaces", "agents", "full-stack", "curious", "open source", "real time"],
  gaminai: ["chunk", "embed", "retrieve", "rerank", "recall", "fusion", "cache", "query", "vector", "trace", "judge", "score", "ground", "faithful", "hybrid", "stream"],
  cite: ["[1]", "[2]", "[3]", "[4]", "[n]"],
  swar: ["सा", "रे", "ग", "म", "प", "ध", "नि", "sa", "re", "ga", "ma", "pa", "dha", "ni"],
  focus: ["focus", "breathe", "one tab", "deep work", "playlist", "offline", "again", "flow", "quiet"],
  run: ["run", "run", "run", "away", "faster", "go"],
  grass: ["grass", "rain", "wind", "field", "poppy", "daisy", "summer", "dusk"],
  film: ["noir", "western", "romance", "thriller", "comedy", "horror", "sci-fi", "drama", "musical", "mystery", "heist", "war", "crime", "fantasy"],
  hole: ["■"],
  hello: ["hello", "hi", "namaste", "नमस्ते", "hei", "moi", "hola", "bonjour", "ciao", "olá", "hallo", "salaam", "konnichiwa"],
} as const;

const SIZE = 2048;
const FONT = 60;
const LINE = 84;

export type Atlas = { texture: CanvasTexture; rect: Map<string, [number, number, number, number]> };

export async function buildAtlas(anisotropy: number): Promise<Atlas> {
  // A slow or blocked font must not hold the page hostage: fall back to Georgia.
  await Promise.race([
    document.fonts.load(`${FONT}px "Sorts Mill Goudy"`).catch(() => []),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.font = `${FONT}px "Sorts Mill Goudy", Georgia, "Nirmala UI", "Noto Sans Devanagari", serif`;
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";

  const rect: Atlas["rect"] = new Map();
  let x = 8, y = 8;
  for (const word of new Set(Object.values(VOCAB).flat())) {
    const w = Math.ceil(ctx.measureText(word).width) + 8;
    if (x + w > SIZE) { x = 8; y += LINE + 8; }
    ctx.fillText(word, x + 4, y + LINE / 2);
    rect.set(word, [x / SIZE, 1 - (y + LINE) / SIZE, w / SIZE, LINE / SIZE]);
    x += w + 8;
  }
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = anisotropy;
  return { texture, rect };
}
