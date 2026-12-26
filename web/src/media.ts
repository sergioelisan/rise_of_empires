// Os arquivos de som e vídeo no formato que o navegador toca.

const TYPES: Record<string, string> = { opus: "audio/ogg", webm: "video/webm", m4a: "audio/mp4", mp4: "video/mp4" };
/** Os navegadores da Apple, inclusive todos os do iPhone, tropeçam em Opus no Ogg e em WebM. */
const apple = import.meta.env.MODE === "phone" && /apple/i.test(navigator.vendor);

/** Endereço e tipo do arquivo. A versão para celular leva também uma cópia em AAC ou H.264 (`phone.js`). */
export function media(url: string): { url: string; type: string } {
  if (apple) url = url.replace(/\.opus$/, ".m4a").replace(/\.webm$/, ".mp4");
  return { url, type: TYPES[url.slice(url.lastIndexOf(".") + 1)] };
}
