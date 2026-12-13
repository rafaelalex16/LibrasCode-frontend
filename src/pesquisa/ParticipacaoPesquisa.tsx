import { FlaskConical } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth/contextoAuth";
import { supabase } from "../supabase/cliente";
import { traduzirErro } from "../supabase/tipos";

// Aceite de participação na pesquisa de validação, separado do aceite de uso da plataforma.
// Texto base: deve seguir o TCLE/TALE aprovado pelo comitê de ética da pesquisa.
export function ParticipacaoPesquisa() {
  const { perfil, recarregarPerfil } = useAuth();
  const [responsavelAutorizou, setResponsavelAutorizou] = useState(false);
  const [erro, setErro] = useState("");

  if (!perfil) return null;
  const participa = perfil.consentimento_pesquisa_em !== null;

  const definir = async (aceita: boolean) => {
    setErro("");
    const { error } = await supabase.rpc("definir_participacao_pesquisa", {
      aceita,
      responsavel_autorizou: responsavelAutorizou,
    });
    if (error) return setErro(traduzirErro(error.message));
    await recarregarPerfil();
  };

  return (
    <div className="bg-white border rounded-lg p-4 flex flex-col gap-2 text-start">
      <h2 className="flex items-center gap-2 font-bold text-sm">
        <FlaskConical size={16} />
        Participação na pesquisa
      </h2>
      <p className="text-sm text-gray-600">
        O LibrasCode está sendo avaliado numa pesquisa escolar (PIBIC Júnior). Quem participa responde a um
        questionário de usabilidade (Escala SUS) e permite que seus dados de uso (tempo para corrigir erros,
        tentativas e progresso) entrem nos resultados, <strong>sem nome nem e-mail</strong>. A participação é
        voluntária e pode ser retirada a qualquer momento, sem prejuízo no uso da plataforma.
      </p>

      {participa ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-semibold text-green-700">
            Você participa desde {new Date(perfil.consentimento_pesquisa_em!).toLocaleDateString("pt-BR")}.
          </span>
          <button onClick={() => void definir(false)} className="rounded-md border px-3 py-1 text-sm font-semibold text-gray-600 hover:bg-gray-50">
            Deixar de participar
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {perfil.menor_de_idade && (
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={responsavelAutorizou}
                onChange={(e) => setResponsavelAutorizou(e.target.checked)}
                className="accent-blue-600 mt-1"
              />
              Meu responsável ({perfil.responsavel_nome}) autorizou minha participação na pesquisa.
            </label>
          )}
          <button
            onClick={() => void definir(true)}
            disabled={perfil.menor_de_idade && !responsavelAutorizou}
            className="self-start rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            Quero participar da pesquisa
          </button>
        </div>
      )}
      {erro && <p className="text-sm font-semibold text-red-600">{erro}</p>}
    </div>
  );
}
