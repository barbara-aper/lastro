import { expect } from "chai";
import { id } from "ethers";
import { canonicalUrl } from "../../shared/canonical-url.js";

// URL canonica (D13, D25): a mesma noticia escrita de jeitos diferentes precisa gerar o mesmo
// contentHash, senao o Hub aceitaria alegacoes duplicadas.
describe("dApp · URL canônica", function () {
  it("aplica cada regra de normalização", function () {
    const regras: Array<[string, string, string]> = [
      [
        "esquema e host em minúsculas, caminho preservado",
        "HTTPS://Exemplo.COM/Noticia",
        "https://exemplo.com/Noticia",
      ],
      ["remove www.", "https://www.exemplo.com/a", "https://exemplo.com/a"],
      ["remove o #fragmento", "https://exemplo.com/a#secao-2", "https://exemplo.com/a"],
      ["remove barras finais", "https://exemplo.com/a///", "https://exemplo.com/a"],
      ["remove a barra da raiz", "https://exemplo.com/", "https://exemplo.com"],
      [
        "remove utm_*, fbclid e gclid",
        "https://exemplo.com/a?utm_source=zap&fbclid=1&gclid=2&id=7",
        "https://exemplo.com/a?id=7",
      ],
      ["ordena os parâmetros", "https://exemplo.com/a?z=1&b=2&m=3", "https://exemplo.com/a?b=2&m=3&z=1"],
      ["tira espaços e a porta padrão", "  http://exemplo.com:80/a  ", "http://exemplo.com/a"],
    ];
    for (const [regra, entrada, saida] of regras) expect(canonicalUrl(entrada), regra).to.equal(saida);
  });

  it("leva variações da mesma notícia ao mesmo contentHash de referência", function () {
    const variacoes = [
      "https://exemplo.com.br/noticia?a=1&b=2",
      "HTTPS://WWW.EXEMPLO.COM.BR/noticia/?b=2&a=1",
      "https://www.exemplo.com.br/noticia?utm_source=whatsapp&a=1&b=2#comentarios",
    ];
    for (const url of variacoes) expect(canonicalUrl(url)).to.equal("https://exemplo.com.br/noticia?a=1&b=2");

    // keccak256 do UTF-8 da URL canonica: o mesmo valor que o contrato recebe.
    expect(id(canonicalUrl("https://www.exemplo.com.br/noticia/?utm_source=x&b=2&a=1#topo"))).to.equal(
      "0xe4f26d9bce103e01b13a7916bc02357947bfee48da17901c394cb12ef337b1e2"
    );
  });

  it("recusa texto que não é URL e esquemas diferentes de http(s)", function () {
    expect(() => canonicalUrl("nao e url")).to.throw();
    expect(() => canonicalUrl("ftp://exemplo.com/a")).to.throw("Esquema nao suportado");
  });
});
