// A versão para celular (`npm run build:phone`): site estático que se instala pela web e abre sem internet.

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const here = fileURLToPath(new URL(".", import.meta.url));
const run = promisify(execFile);
/** Bytes a partir dos quais um som ou vídeo só é guardado depois de tocado. */
const HEAVY = 300_000;
const ICONS = ["icon-180.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png"];

const MANIFEST = {
  name: "Rise of Empires",
  short_name: "RoE",
  description: "Estratégia em tempo real, da Antiguidade à Era da Pólvora",
  lang: "pt-BR",
  id: "./",
  start_url: "./",
  scope: "./",
  display: "standalone",
  display_override: ["fullscreen", "standalone"],
  background_color: "#22100a",
  theme_color: "#22100a",
  categories: ["games"],
  icons: [
    { src: "icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};

/** Os navegadores da Apple não tocam direito Opus em Ogg nem WebM: cada arquivo ganha uma cópia que eles tocam. */
const COPIES = [
  { from: ".opus", to: ".m4a", args: ["-vn", "-c:a", "aac", "-b:a", "112k", "-movflags", "+faststart"] },
  {
    from: ".webm", to: ".mp4",
    args: ["-an", "-c:v", "libx264", "-crf", "26", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart"],
  },
];

/** Converte com o ffmpeg, guardando o resultado para a próxima vez. */
async function convert(source, { from, to, args }) {
  const cache = join(here, "node_modules/.cache/phone");
  await mkdir(cache, { recursive: true });
  const key = createHash("sha256").update(source).update(args.join()).digest("hex").slice(0, 24);
  const target = join(cache, key + to);
  try {
    return await readFile(target);
  } catch {
    const input = join(tmpdir(), `roe-${process.pid}-${key}${from}`);
    const partial = join(cache, `${key}.${process.pid}${to}`);
    await writeFile(input, source);
    await run("ffmpeg", ["-v", "error", "-y", "-i", input, "-map_metadata", "-1", ...args, partial]);
    await rename(partial, target);
    await rm(input, { force: true });
    return readFile(target);
  }
}

/** @returns {import("vite").Plugin} */
export function phone() {
  return {
    name: "roe-phone",
    apply: "build",
    transformIndexHtml: () => [
      { tag: "link", attrs: { rel: "manifest", href: "./manifest.webmanifest" } },
      { tag: "link", attrs: { rel: "apple-touch-icon", href: "./icon-180.png" } },
    ],
    generateBundle: {
      order: "post",
      async handler(_options, bundle) {
        const jobs = Object.values(bundle).flatMap((file) => {
          const copy = COPIES.find(({ from }) => file.fileName.endsWith(from));
          return copy && file.type === "asset" ? [{ file, copy }] : [];
        });
        await Promise.all(Array.from({ length: availableParallelism() }, async () => {
          for (let job; (job = jobs.pop()); ) {
            const { file, copy } = job;
            const fileName = file.fileName.slice(0, -copy.from.length) + copy.to;
            this.emitFile({ type: "asset", fileName, source: await convert(file.source, copy) });
          }
        }));
        for (const name of ICONS) this.emitFile({ type: "asset", fileName: name, source: await readFile(join(here, "phone", name)) });
        this.emitFile({ type: "asset", fileName: "manifest.webmanifest", source: JSON.stringify(MANIFEST) });
      },
    },
    /** Depois de tudo gravado: a lista de arquivos do jogo, para o service worker guardar de uma vez. */
    async writeBundle(options, bundle) {
      const files = Object.values(bundle).filter((file) => file.fileName !== "sw.js" && !file.fileName.endsWith(".map"));
      const hash = createHash("sha256");
      for (const file of files) hash.update(file.fileName).update(file.type === "asset" ? file.source : file.code);
      const template = await readFile(join(here, "phone/sw.js"), "utf8");
      const names = files.map((file) => file.fileName).sort();
      const heavy = files.filter((file) => file.type === "asset" && /\.(opus|m4a|webm|mp4)$/.test(file.fileName) && file.source.length > HEAVY);
      await writeFile(join(options.dir, "sw.js"), template
        .replace("__VERSION__", hash.update(template).digest("hex").slice(0, 12))
        .replace("[/* arquivos */]", JSON.stringify(names))
        .replace("[/* pesados */]", JSON.stringify(heavy.map((file) => file.fileName))));
    },
  };
}
