import { Download, FlaskConical, Target } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { EventoAprendizagem } from "../../aprendizagem/progressoDeEventos";
import { META_LATENCIA_MS, resumirLatencias } from "../../aulaAoVivo/latencia";
import { useAuth } from "../../auth/contextoAuth";
import { LOGIN_ATIVO } from "../../config";
import {
  linhasPesquisa,
  paraCsv,
  resumoPorGrupo,
  type Grupo,
  type MedicaoDeLatencia,
  type Participante,
  type RespostaSus,
} from "../../pesquisa/metricas";
import { supabase } from "../../supabase/cliente";

// Metas do PDF (Quadro 6): redução de 50% no tempo de correção (H1) e SUS de 80 pontos
const META_REDUCAO_CORRECAO = 50;
const META_SUS = 80;

const NOME_GRUPO: Record<Grupo, string> = { librascode: "Grupo LibrasCode", controle: "Grupo controle" };

interface DadosPesquisa {
  participantes: Participante[];
  matriculados: Record<Grupo, number>;
  turmas: Record<Grupo, number>;
  eventos: EventoAprendizagem[];
  respostasSus: RespostaSus[];
  latencias: MedicaoDeLatencia[];
}

async function carregarPesquisa(): Promise<DadosPesquisa> {
  const comData = await supabase.from("turmas").select("id, nome, grupo, inicio_experimento");
  // Banco sem a migração do pré-teste ainda: carrega sem a data
  const { data: turmas } = comData.error ? await supabase.from("turmas").select("id, nome, grupo") : comData;
  const listaTurmas = (turmas ?? []) as { id: string; nome: string; grupo: Grupo; inicio_experimento?: string | null }[];
  const { data: matriculas } = listaTurmas.length
    ? await supabase
        .from("matriculas")
        .select("turma_id, aluno_id, perfis(menor_de_idade, consentimento_pesquisa_em)")
        .in("turma_id", listaTurmas.map((t) => t.id))
    : { data: [] };

  // Um aluno em duas turmas conta uma vez (na primeira)
  const participantes = new Map<string, Participante>();
  for (const m of (matriculas ?? []) as unknown as { turma_id: string; aluno_id: string; perfis: { menor_de_idade: boolean; consentimento_pesquisa_em: string | null } | null }[]) {
    const turma = listaTurmas.find((t) => t.id === m.turma_id);
    if (!turma || participantes.has(m.aluno_id)) continue;
    participantes.set(m.aluno_id, {
      id: m.aluno_id,
      grupo: turma.grupo,
      turma: turma.nome,
      menorDeIdade: m.perfis?.menor_de_idade ?? false,
      aceitouPesquisa: Boolean(m.perfis?.consentimento_pesquisa_em),
      inicioExperimento: turma.inicio_experimento ?? null,
    });
  }
  const ids = [...participantes.keys()];

  const [eventos, respostas, latencias] = ids.length
    ? await Promise.all([
        supabase.from("eventos_aprendizagem").select("*").in("aluno_id", ids).order("criado_em").limit(50000),
        supabase.from("respostas_sus").select("usuario_id, pontuacao, criado_em").in("usuario_id", ids),
        supabase.from("medicoes_latencia").select("aluno_id, total_ms").in("aluno_id", ids).limit(50000),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];

  const contar = (grupo: Grupo, lista: { grupo: Grupo }[]) => lista.filter((item) => item.grupo === grupo).length;
  return {
    participantes: [...participantes.values()],
    matriculados: { librascode: contar("librascode", [...participantes.values()]), controle: contar("controle", [...participantes.values()]) },
    turmas: { librascode: contar("librascode", listaTurmas), controle: contar("controle", listaTurmas) },
    eventos: (eventos.data ?? []) as EventoAprendizagem[],
    respostasSus: (respostas.data ?? []) as RespostaSus[],
    latencias: (latencias.data ?? []) as MedicaoDeLatencia[],
  };
}

function formatarSegundos(segundos: number | null) {
  if (segundos === null) return "—";
  if (segundos < 60) return `${(Math.round(segundos * 10) / 10).toLocaleString("pt-BR")} s`;
  const minutos = Math.floor(segundos / 60);
  const resto = Math.round(segundos % 60);
  return minutos ? `${minutos} min ${resto} s` : `${resto} s`;
}

export function Pesquisa() {
  const { perfil } = useAuth();
  const [dados, setDados] = useState<DadosPesquisa | null>(null);
  const [susProfessor, setSusProfessor] = useState<number | null>(null);

  useEffect(() => {
    if (!LOGIN_ATIVO || !perfil) return;
    void carregarPesquisa().then(setDados);
    void supabase
      .from("respostas_sus")
      .select("pontuacao")
      .eq("usuario_id", perfil.id)
      .order("criado_em", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setSusProfessor(data ? Number(data.pontuacao) : null));
  }, [perfil]);

  if (!LOGIN_ATIVO) {
    return (
      <div className="rounded-lg border border-yellow-300 bg-yellow-50 p-4 text-sm text-yellow-800 text-start">
        A coleta de dados da pesquisa precisa do login ligado (VITE_LOGIN_ATIVO=true), para cada aluno ter seus próprios dados e consentimento.
      </div>
    );
  }
  if (!dados) return <p className="text-sm text-gray-400">Carregando dados da pesquisa...</p>;

  const linhas = linhasPesquisa(dados.participantes, dados.eventos, dados.respostasSus, dados.latencias);
  // H4: só medições de quem aceitou participar
  const participantesAceitos = new Set(dados.participantes.filter((p) => p.aceitouPesquisa).map((p) => p.id));
  const latencia = resumirLatencias(dados.latencias.filter((l) => participantesAceitos.has(l.aluno_id)).map((l) => l.total_ms));
  const [lib, ctl] = resumoPorGrupo(linhas);
  const reducao =
    lib.tempoMedioCorrecaoIde !== null && ctl.tempoMedioCorrecaoIde
      ? Math.round(((ctl.tempoMedioCorrecaoIde - lib.tempoMedioCorrecaoIde) / ctl.tempoMedioCorrecaoIde) * 100)
      : null;

  const exportar = () => {
    // A marca BOM no início faz o Excel abrir os acentos corretamente
    const arquivo = new Blob([String.fromCharCode(0xfeff) + paraCsv(linhas)], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(arquivo);
    link.download = `librascode-pesquisa-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const metricas: [string, (r: typeof lib) => string][] = [
    ["Turmas", (r) => String(dados.turmas[r.grupo])],
    ["Alunos matriculados", (r) => String(dados.matriculados[r.grupo])],
    ["Participantes (aceitaram a pesquisa)", (r) => String(r.participantes)],
    ["Respostas da Escala SUS", (r) => String(r.respostasSus)],
    ["SUS médio (0 a 100)", (r) => (r.susMedio === null ? "—" : String(r.susMedio))],
    ["Pré-teste: tempo médio para corrigir um erro (antes do início)", (r) => formatarSegundos(r.tempoMedioCorrecaoIdePre)],
    ["Tempo médio para corrigir um erro na IDE", (r) => formatarSegundos(r.tempoMedioCorrecaoIde)],
    ["Média de tentativas até acertar na Trilha", (r) => (r.grupo === "controle" ? "não usa a Trilha" : r.mediaTentativasTrilha === null ? "—" : String(r.mediaTentativasTrilha))],
  ];

  return (
    <div className="flex flex-col gap-4 text-start">
      <div>
        <h1 className="flex items-center gap-2 font-bold text-lg">
          <FlaskConical size={20} />
          Pesquisa de validação
        </h1>
        <p className="text-sm text-gray-500">
          Compara as turmas do grupo LibrasCode com as do grupo controle (IDE sem Libras). Só entram alunos que aceitaram participar,
          identificados por código. Defina o grupo de cada turma em{" "}
          <Link to="/professor/turmas" className="text-blue-600 underline">Minhas turmas</Link>.
        </p>
      </div>

      {/* Metas do PDF */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <div className="bg-white border rounded-lg p-4 flex flex-col gap-1">
          <span className="flex items-center gap-2 text-sm font-bold text-gray-600">
            <Target size={16} />
            H4 · Latência da sinalização (meta: menos de {META_LATENCIA_MS / 1000} s)
          </span>
          {latencia.media === null ? (
            <span className="text-sm text-gray-400">Nenhuma fala sinalizada medida ainda.</span>
          ) : (
            <>
              <span className={`text-lg font-bold ${latencia.media < META_LATENCIA_MS ? "text-green-600" : "text-orange-600"}`}>
                média {formatarSegundos(latencia.media / 1000)}
              </span>
              <span className="text-xs text-gray-500">
                {latencia.abaixoDaMeta}% das {latencia.medicoes} falas abaixo da meta · 95% chegaram em até {formatarSegundos((latencia.p95 ?? 0) / 1000)}
              </span>
            </>
          )}
        </div>
        <div className="bg-white border rounded-lg p-4 flex flex-col gap-1">
          <span className="flex items-center gap-2 text-sm font-bold text-gray-600">
            <Target size={16} />
            H1 · Tempo de correção de erros (meta: {META_REDUCAO_CORRECAO}% menor)
          </span>
          {reducao === null ? (
            <span className="text-sm text-gray-400">Aguardando correções de erros nos dois grupos.</span>
          ) : (
            <span className={`text-lg font-bold ${reducao >= META_REDUCAO_CORRECAO ? "text-green-600" : "text-orange-600"}`}>
              {reducao >= 0 ? `${reducao}% menor no grupo LibrasCode` : `${-reducao}% maior no grupo LibrasCode`}
            </span>
          )}
        </div>
        <div className="bg-white border rounded-lg p-4 flex flex-col gap-1">
          <span className="flex items-center gap-2 text-sm font-bold text-gray-600">
            <Target size={16} />
            Escala SUS (meta: {META_SUS} pontos)
          </span>
          {lib.susMedio === null ? (
            <span className="text-sm text-gray-400">Nenhum aluno do grupo LibrasCode respondeu ainda.</span>
          ) : (
            <span className={`text-lg font-bold ${lib.susMedio >= META_SUS ? "text-green-600" : "text-orange-600"}`}>
              {lib.susMedio} pontos (alunos do grupo LibrasCode, {lib.respostasSus} respostas)
            </span>
          )}
          <span className="text-xs text-gray-500">
            Sua avaliação como professor: {susProfessor === null ? <Link to="/professor/avaliacao" className="text-blue-600 underline">responder</Link> : `${susProfessor} pontos`}
          </span>
        </div>
      </div>

      {/* Comparação entre os grupos */}
      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-gray-600">
            <tr>
              <th className="p-3 text-left font-semibold">Indicador</th>
              <th className="p-3 text-left font-semibold">{NOME_GRUPO.librascode}</th>
              <th className="p-3 text-left font-semibold">{NOME_GRUPO.controle}</th>
            </tr>
          </thead>
          <tbody>
            {metricas.map(([nome, valor]) => (
              <tr key={nome} className="border-t">
                <td className="p-3 text-gray-600">{nome}</td>
                <td className="p-3 font-semibold">{valor(lib)}</td>
                <td className="p-3 font-semibold">{valor(ctl)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Dados por participante (sem identificação) */}
      <div className="bg-white border rounded-lg">
        <div className="flex items-center justify-between gap-3 border-b p-4">
          <div>
            <h3 className="font-bold">Participantes</h3>
            <p className="text-xs text-gray-400">Sem nome nem e-mail. É o mesmo conteúdo do arquivo exportado.</p>
          </div>
          <button
            onClick={exportar}
            disabled={linhas.length === 0}
            className="flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            <Download size={14} />
            Exportar CSV
          </button>
        </div>
        {linhas.length === 0 ? (
          <p className="p-4 text-sm text-gray-400">Nenhum aluno aceitou participar da pesquisa ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-gray-600">
                <tr>
                  {["Código", "Grupo", "Turma", "Menor", "SUS", "Erros na IDE", "Tempo médio de correção", "Módulos", "Tentativas (média)", "Latência média"].map((titulo) => (
                    <th key={titulo} className="p-2 text-left font-semibold">{titulo}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {linhas.map((linha) => (
                  <tr key={linha.codigo} className="border-t">
                    <td className="p-2 font-mono font-bold">{linha.codigo}</td>
                    <td className="p-2">{linha.grupo === "controle" ? "Controle" : "LibrasCode"}</td>
                    <td className="p-2">{linha.turma}</td>
                    <td className="p-2">{linha.menor_de_idade ? "sim" : "não"}</td>
                    <td className="p-2">{linha.sus ?? "—"}</td>
                    <td className="p-2">{linha.erros_ide}</td>
                    <td className="p-2">{formatarSegundos(linha.tempo_medio_correcao_ide_s)}</td>
                    <td className="p-2">{linha.modulos_concluidos} de 5</td>
                    <td className="p-2">{linha.media_tentativas_trilha ?? "—"}</td>
                    <td className="p-2">{formatarSegundos(linha.latencia_media_s)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
