import { ClipboardCheck, Hand, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/contextoAuth";
import { OPCOES_SUS, PERGUNTAS_SUS } from "../pesquisa/metricas";
import { supabase } from "../supabase/cliente";
import { portalDoPapel, traduzirErro } from "../supabase/tipos";
import { sinalizar } from "../vlibras/vlibras";

interface UltimaResposta {
  pontuacao: number;
  criado_em: string;
}

// Questionário de usabilidade (Escala SUS), respondido por alunos e professores que participam da pesquisa
export function AvaliacaoSus() {
  const { perfil } = useAuth();
  const [respostas, setRespostas] = useState<(number | null)[]>(() => PERGUNTAS_SUS.map(() => null));
  const [ultima, setUltima] = useState<UltimaResposta | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (!perfil) return;
    void supabase
      .from("respostas_sus")
      .select("pontuacao, criado_em")
      .eq("usuario_id", perfil.id)
      .order("criado_em", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setUltima(data as UltimaResposta | null));
  }, [perfil]);

  if (!perfil) return null;

  if (!perfil.consentimento_pesquisa_em) {
    return (
      <div className="flex flex-col gap-3 items-start text-start">
        <h1 className="flex items-center gap-2 font-bold text-lg">
          <ClipboardCheck size={20} />
          Avaliar o LibrasCode
        </h1>
        <p className="text-gray-600">
          Este questionário faz parte da pesquisa de validação. Para responder, aceite participar da pesquisa em Minha conta.
        </p>
        <Link to={`${portalDoPapel(perfil.papel)}/conta`} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
          Ir para Minha conta
        </Link>
      </div>
    );
  }

  const completo = respostas.every((r) => r !== null);

  const enviar = async () => {
    setErro("");
    setEnviando(true);
    const { data, error } = await supabase.from("respostas_sus").insert({ respostas }).select("pontuacao, criado_em").single();
    setEnviando(false);
    if (error) return setErro(traduzirErro(error.message));
    setUltima(data as UltimaResposta);
    setRespostas(PERGUNTAS_SUS.map(() => null));
  };

  return (
    <div className="flex flex-col gap-4 text-start">
      <div>
        <h1 className="flex items-center gap-2 font-bold text-lg">
          <ClipboardCheck size={20} />
          Avaliar o LibrasCode
        </h1>
        <p className="text-gray-500 text-sm">
          Para cada frase, marque o quanto você concorda. Não existe resposta certa ou errada.
        </p>
      </div>

      {ultima && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          Obrigado! Sua última avaliação ({new Date(ultima.criado_em).toLocaleDateString("pt-BR")}) deu{" "}
          <strong>{Number(ultima.pontuacao)} pontos</strong> de 100. Você pode responder de novo se a sua opinião mudar.
        </div>
      )}

      {PERGUNTAS_SUS.map((pergunta, indice) => (
        <div key={indice} className="bg-white border rounded-lg p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <p className="font-semibold text-slate-800">
              {indice + 1}. {pergunta}
            </p>
            <button
              onClick={() => sinalizar(pergunta)}
              className="shrink-0 flex items-center gap-1 rounded-md bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-200"
            >
              <Hand size={12} />
              Ver em Libras
            </button>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {OPCOES_SUS.map((opcao, valor) => (
              <button
                key={opcao}
                onClick={() => setRespostas((atuais) => atuais.map((r, i) => (i === indice ? valor + 1 : r)))}
                className={`rounded-md border px-2 py-2 text-xs font-semibold transition ${
                  respostas[indice] === valor + 1 ? "border-blue-600 bg-blue-600 text-white" : "hover:bg-slate-50 text-gray-600"
                }`}
              >
                {valor + 1}
                <span className="block font-normal">{opcao}</span>
              </button>
            ))}
          </div>
        </div>
      ))}

      {erro && <p className="text-sm font-semibold text-red-600">{erro}</p>}
      <button
        onClick={() => void enviar()}
        disabled={!completo || enviando}
        className="self-start flex items-center gap-2 rounded-md bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
      >
        {enviando && <Loader2 size={16} className="animate-spin" />}
        {completo ? "Enviar avaliação" : `Responda as ${respostas.filter((r) => r === null).length} frases que faltam`}
      </button>
    </div>
  );
}
