import { expect } from "chai";
import { id } from "ethers";
import { canonicalUrl } from "../shared/canonical-url.js";

describe("shared/canonical-url (D13)", function () {
  it("poe esquema e host em minusculas, mas preserva o caminho", function () {
    expect(canonicalUrl("HTTPS://Exemplo.COM/Noticia")).to.equal("https://exemplo.com/Noticia");
  });

  it("remove o www. do inicio do host", function () {
    expect(canonicalUrl("https://www.exemplo.com/a")).to.equal("https://exemplo.com/a");
  });

  it("remove o #fragmento", function () {
    expect(canonicalUrl("https://exemplo.com/a#secao-2")).to.equal("https://exemplo.com/a");
  });

  it("remove a barra no final do caminho, inclusive na raiz", function () {
    expect(canonicalUrl("https://exemplo.com/a/")).to.equal("https://exemplo.com/a");
    expect(canonicalUrl("https://exemplo.com/a///")).to.equal("https://exemplo.com/a");
    expect(canonicalUrl("https://exemplo.com/")).to.equal("https://exemplo.com");
  });

  it("remove utm_*, fbclid e gclid", function () {
    expect(
      canonicalUrl("https://exemplo.com/a?utm_source=zap&utm_medium=x&fbclid=1&gclid=2&id=7"),
    ).to.equal("https://exemplo.com/a?id=7");
  });

  it("ordena os demais parametros pelo nome", function () {
    expect(canonicalUrl("https://exemplo.com/a?z=1&b=2&m=3")).to.equal(
      "https://exemplo.com/a?b=2&m=3&z=1",
    );
  });

  it("tira espacos das pontas e a porta padrao", function () {
    expect(canonicalUrl("  http://exemplo.com:80/a  ")).to.equal("http://exemplo.com/a");
  });

  it("leva variacoes da mesma noticia a mesma URL", function () {
    const variacoes = [
      "https://exemplo.com.br/noticia?a=1&b=2",
      "HTTPS://WWW.EXEMPLO.COM.BR/noticia/?b=2&a=1",
      "https://www.exemplo.com.br/noticia?utm_source=whatsapp&a=1&b=2#comentarios",
    ];
    for (const url of variacoes) {
      expect(canonicalUrl(url)).to.equal("https://exemplo.com.br/noticia?a=1&b=2");
    }
  });

  it("recusa texto que nao e URL e esquemas diferentes de http(s)", function () {
    expect(() => canonicalUrl("nao e url")).to.throw();
    expect(() => canonicalUrl("ftp://exemplo.com/a")).to.throw("Esquema nao suportado");
  });

  it("gera o contentHash de referencia (keccak256 do UTF-8 da URL canonica)", function () {
    const url = canonicalUrl("https://www.exemplo.com.br/noticia/?utm_source=x&b=2&a=1#topo");
    expect(id(url)).to.equal(
      "0xe4f26d9bce103e01b13a7916bc02357947bfee48da17901c394cb12ef337b1e2",
    );
  });
});
