// URL canonica do Lastro (decisao D13). JavaScript puro e sem dependencias (D21): o mesmo arquivo
// e importado pelos testes e pela dApp, para que os dois lados cheguem ao mesmo contentHash.
//
// Regras, nesta ordem:
//   1. so http e https (outro esquema ou texto que nao e URL => Error);
//   2. esquema e host em minusculas (o proprio URL do JS ja faz isso, e tira a porta padrao);
//   3. sem "www." no inicio do host;
//   4. sem #fragmento;
//   5. sem barra no final do caminho ("https://a.com/" vira "https://a.com");
//   6. sem parametros de rastreamento (utm_*, fbclid, gclid);
//   7. demais parametros em ordem alfabetica de nome.
// Usuario e senha embutidos na URL (https://user:senha@host) sao descartados.
//
// O hash fica com quem chama: contentHash = ethers.id(canonicalUrl(texto)), ou seja,
// keccak256 dos bytes UTF-8 da URL canonica.

const TRACKING_PARAMS = new Set(["fbclid", "gclid"]);

function isTrackingParam(name) {
  return name.startsWith("utm_") || TRACKING_PARAMS.has(name);
}

/**
 * Normaliza uma URL segundo a D13.
 * @param {string} input URL digitada pelo usuario.
 * @returns {string} URL canonica.
 */
export function canonicalUrl(input) {
  const url = new URL(String(input).trim()); // lanca TypeError se nao for URL

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`Esquema nao suportado: ${url.protocol}`);
  }

  const host = url.host.startsWith("www.") ? url.host.slice(4) : url.host;
  const path = url.pathname.replace(/\/+$/, "");

  const params = new URLSearchParams();
  for (const [name, value] of url.searchParams) {
    if (!isTrackingParam(name)) params.append(name, value);
  }
  params.sort(); // ordena por nome; parametros repetidos mantem a ordem original
  const query = params.toString();

  return `${url.protocol}//${host}${path}${query ? `?${query}` : ""}`;
}
