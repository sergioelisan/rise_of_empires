// Compila crates/wasm. Usado pelo Vite (dev e build) e pelos testes.

import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

export const RULE_SOURCES = ["crates/sim/src", "crates/wasm/src", "data"].map((path) => root + path);

/**
 * Compila as regras e devolve o caminho do WebAssembly. Falha com a saída do rustc.
 * @param {"wasm-dev" | "release"} profile
 * @returns {Promise<string>}
 */
export function buildRules(profile = "wasm-dev") {
  const args = [
    "build", "--package", "roeWasm", "--lib", "--target", "wasm32-unknown-unknown",
    "--target-dir", "target/wasm", "--profile", profile, "--quiet",
  ];
  return new Promise((resolve, reject) => {
    const cargo = spawn("cargo", args, { cwd: root, stdio: ["ignore", "ignore", "pipe"] });
    let errors = "";
    cargo.stderr.on("data", (chunk) => (errors += chunk));
    cargo.on("error", (error) => reject(new Error(`não foi possível executar o cargo: ${error.message}`)));
    cargo.on("close", (code) => {
      if (code === 0) resolve(`${root}target/wasm/wasm32-unknown-unknown/${profile}/roeWasm.wasm`);
      else reject(new Error(errors));
    });
  });
}
