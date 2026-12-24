// Fala com o WebAssembly: pedido JSON entra, resposta JSON sai (ver crates/wasm/src/lib.rs).
// JavaScript puro para que os testes em Node usem exatamente o mesmo código do jogo.

/** @param {BufferSource} bytes */
export async function loadWasm(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const api = /** @type {any} */ (instance.exports);
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const output = (/** @type {number} */ length) =>
    new Uint8Array(api.memory.buffer, api.roeOutPtr(), length);

  return {
    /** @param {string} op @param {object} [args] @returns {any} */
    call(op, args = {}) {
      const request = encoder.encode(JSON.stringify({ op, ...args }));
      const ptr = api.roeAlloc(request.length);
      new Uint8Array(api.memory.buffer, ptr, request.length).set(request);
      const response = JSON.parse(decoder.decode(output(api.roeCall(ptr, request.length))));
      if (response.err !== undefined) throw new Error(response.err);
      return response.ok;
    },
    /** Cópia de uma grade binária do mapa. @param {number} kind @param {number} [arg] */
    grid(kind, arg = 0) {
      return output(api.roeGrid(kind, arg)).slice();
    },
  };
}
