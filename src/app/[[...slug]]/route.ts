import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

// Each crawled page is stored as a full HTML document in src/data/pages/*.json and served at its original path,
// so the original theme CSS/JS (jQuery, Swiper) runs unchanged.
const dir = path.join(process.cwd(), "src/data/pages");
export const dynamicParams = false;

export async function generateStaticParams() {
  return (await readdir(dir)).map((f) => ({ slug: f === "index.json" ? [] : f.replace(/\.json$/, "").split("__") }));
}

export async function GET(_: Request, { params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  const { html } = JSON.parse(await readFile(path.join(dir, `${slug.join("__") || "index"}.json`), "utf8"));
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
