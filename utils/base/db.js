const fs = require("node:fs");
const path = require("node:path");

const PASTA = path.resolve(__dirname, "..", "..", "database");

function criarBanco(nome) {
  const arquivo = path.join(PASTA, `${nome}.json`);
  let cache = null;

  function ler() {
    if (cache) {
      return cache;
    }

    try {
      cache = fs.existsSync(arquivo)
        ? JSON.parse(fs.readFileSync(arquivo, "utf8"))
        : { grupos: {} };
    } catch (error) {
      try {
        fs.renameSync(arquivo, `${arquivo}.corrompido`);
      } catch (renameError) {
        cache = null;
      }

      cache = { grupos: {} };
    }

    if (!cache || typeof cache !== "object" || Array.isArray(cache)) {
      cache = { grupos: {} };
    }

    if (!cache.grupos || typeof cache.grupos !== "object") {
      cache.grupos = {};
    }

    return cache;
  }

  function salvar() {
    try {
      fs.mkdirSync(PASTA, { recursive: true });

      const temporario = `${arquivo}.tmp`;

      fs.writeFileSync(temporario, JSON.stringify(ler(), null, 2));
      fs.renameSync(temporario, arquivo);

      return true;
    } catch (error) {
      return false;
    }
  }

  return { ler, salvar };
}

module.exports = { criarBanco };
