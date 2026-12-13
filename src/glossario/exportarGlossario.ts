import type { TermoGlossario } from "./glossario";

// Licença da publicação aberta do glossário (Fase 3 do projeto). Troque aqui se a equipe escolher outra.
export const LICENCA_GLOSSARIO = {
  nome: "Creative Commons Atribuição 4.0 Internacional (CC BY 4.0)",
  url: "https://creativecommons.org/licenses/by/4.0/deed.pt_BR",
  atribuicao: "Glossário LibrasCode — termos de programação Python com explicações em estrutura de Libras (SOV)",
};

// CSV com ";" (abre direto no Excel em português) e BOM para manter os acentos
export function glossarioParaCsv(termos: TermoGlossario[]) {
  const colunas = ["termo", "traducao", "categoria", "explicacao_sov", "exemplo", "sinonimos", "eh_codigo", "validacao", "video"];
  const celula = (valor: string) => (/[;"\n]/.test(valor) ? `"${valor.replace(/"/g, '""')}"` : valor);
  const linhas = termos.map((t) =>
    [t.termo, t.traducao, t.categoria, t.explicacaoSOV, t.exemplo ?? "", t.sinonimos.join(", "), t.ehCodigo ? "sim" : "não", t.validacao, t.video ?? ""]
      .map(celula)
      .join(";"),
  );
  return String.fromCharCode(0xfeff) + [colunas.join(";"), ...linhas].join("\r\n");
}

export function glossarioParaJson(termos: TermoGlossario[], geradoEm: Date) {
  return JSON.stringify(
    {
      titulo: LICENCA_GLOSSARIO.atribuicao,
      licenca: LICENCA_GLOSSARIO.nome,
      licenca_url: LICENCA_GLOSSARIO.url,
      gerado_em: geradoEm.toISOString(),
      total: termos.length,
      validados: termos.filter((t) => t.validacao === "validado").length,
      termos,
    },
    null,
    2,
  );
}

export function baixarArquivo(nome: string, conteudo: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const link = Object.assign(document.createElement("a"), { href: url, download: nome });
  link.click();
  URL.revokeObjectURL(url);
}
