import { Code2, Download } from "lucide-react";
import { Link } from "react-router-dom";
import { useGlossario } from "../glossario/carregarGlossario";
import { baixarArquivo, glossarioParaCsv, glossarioParaJson, LICENCA_GLOSSARIO } from "../glossario/exportarGlossario";

// Publicação aberta do glossário: qualquer pessoa pode ver e baixar, sem login
export function GlossarioAberto() {
  const termos = useGlossario();
  const validados = termos.filter((t) => t.validacao === "validado").length;
  const hoje = new Date().toISOString().slice(0, 10);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-5 text-start">
        <Link to="/home" className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center">
            <Code2 className="text-white" size={22} />
          </div>
          <span className="text-2xl font-extrabold text-slate-800">LibrasCode</span>
        </Link>

        <div>
          <h1 className="text-2xl font-bold">Glossário aberto de programação em Libras</h1>
          <p className="text-gray-600">
            {termos.length} termos de Python com explicação em estrutura de Libras (Sujeito-Objeto-Verbo). {validados} já validados pela
            comissão de surdos; os demais aguardam validação.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => baixarArquivo(`glossario-librascode-${hoje}.csv`, glossarioParaCsv(termos), "text/csv;charset=utf-8")}
            className="flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
          >
            <Download size={16} /> Baixar planilha (CSV)
          </button>
          <button
            onClick={() => baixarArquivo(`glossario-librascode-${hoje}.json`, glossarioParaJson(termos, new Date()), "application/json")}
            className="flex items-center gap-2 rounded-md border border-blue-600 px-4 py-2 text-sm font-semibold text-blue-600 hover:bg-blue-50"
          >
            <Download size={16} /> Baixar dados (JSON)
          </button>
        </div>

        <p className="rounded-lg border bg-white p-3 text-sm text-gray-600">
          Licença:{" "}
          <a href={LICENCA_GLOSSARIO.url} target="_blank" rel="noreferrer" className="font-semibold text-blue-600 underline">
            {LICENCA_GLOSSARIO.nome}
          </a>
          . Pode copiar, adaptar e redistribuir, inclusive em outros projetos, citando: “{LICENCA_GLOSSARIO.atribuicao}”.
        </p>

        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-100 text-left">
              <tr>
                <th className="p-2">Termo</th>
                <th className="p-2">Em português</th>
                <th className="p-2">Explicação (SOV)</th>
                <th className="p-2">Situação</th>
              </tr>
            </thead>
            <tbody>
              {termos.map((t) => (
                <tr key={t.termo} className="border-t align-top">
                  <td className="p-2 font-mono font-semibold">{t.termo}</td>
                  <td className="p-2">{t.traducao}</td>
                  <td className="p-2 text-gray-600">{t.explicacaoSOV}</td>
                  <td className="p-2">{t.validacao === "validado" ? "Validado" : "Aguardando validação"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
