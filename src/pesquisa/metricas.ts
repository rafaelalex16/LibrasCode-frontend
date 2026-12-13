import { progressoDeEventos, type EventoAprendizagem } from "../aprendizagem/progressoDeEventos";
import { modulos } from "../trilha/conteudo";
import { moduloConcluido } from "../trilha/progresso";

// Métricas da validação do LibrasCode (PDF, seções 2 e 7):
// H1 — tempo de correção de erros (grupo LibrasCode x grupo controle), Escala SUS (meta >= 80) e autonomia.

export type Grupo = "librascode" | "controle";

// Intervalos maiores que isto contam como "o aluno saiu", não como tempo de correção
export const LIMITE_CORRECAO_MS = 30 * 60 * 1000;

// Escala SUS (System Usability Scale), 10 itens, de 1 (discordo totalmente) a 5 (concordo totalmente).
// Tradução usada em pesquisas brasileiras; a equipe deve confirmar que é a mesma versão citada na metodologia.
export const PERGUNTAS_SUS = [
  "Eu acho que gostaria de usar esse sistema com frequência.",
  "Eu acho o sistema desnecessariamente complexo.",
  "Eu achei o sistema fácil de usar.",
  "Eu acho que precisaria de ajuda de uma pessoa com conhecimentos técnicos para usar o sistema.",
  "Eu acho que as várias funções do sistema estão muito bem integradas.",
  "Eu acho que o sistema apresenta muita inconsistência.",
  "Eu imagino que as pessoas aprenderão como usar esse sistema rapidamente.",
  "Eu achei o sistema atrapalhado de usar.",
  "Eu me senti confiante ao usar o sistema.",
  "Eu precisei aprender várias coisas novas antes de conseguir usar o sistema.",
];

export const OPCOES_SUS = ["Discordo totalmente", "Discordo", "Neutro", "Concordo", "Concordo totalmente"];

// Itens ímpares valem (resposta - 1), pares valem (5 - resposta); soma x 2,5 (0 a 100)
export function pontuacaoSus(respostas: number[]) {
  if (respostas.length !== 10 || respostas.some((r) => r < 1 || r > 5)) return null;
  return respostas.reduce((soma, r, i) => soma + (i % 2 === 0 ? r - 1 : 5 - r), 0) * 2.5;
}

export function media(valores: number[]) {
  return valores.length ? Math.round((valores.reduce((a, b) => a + b, 0) / valores.length) * 10) / 10 : null;
}

function porAluno(eventos: EventoAprendizagem[]) {
  const grupos = new Map<string, EventoAprendizagem[]>();
  for (const evento of [...eventos].sort((a, b) => a.criado_em.localeCompare(b.criado_em))) {
    const lista = grupos.get(evento.aluno_id) ?? [];
    lista.push(evento);
    grupos.set(evento.aluno_id, lista);
  }
  return grupos;
}

const milissegundos = (data: string) => new Date(data).getTime();

// IDE: do primeiro erro até a próxima execução sem erro (em segundos)
export function temposDeCorrecaoIde(eventos: EventoAprendizagem[]) {
  const tempos: number[] = [];
  for (const lista of porAluno(eventos).values()) {
    let inicio: number | null = null;
    for (const evento of lista) {
      if (evento.tipo === "erro_ide" && inicio === null) inicio = milissegundos(evento.criado_em);
      if (evento.tipo === "execucao_ide" && inicio !== null) {
        const duracao = milissegundos(evento.criado_em) - inicio;
        if (duracao <= LIMITE_CORRECAO_MS) tempos.push(duracao / 1000);
        inicio = null;
      }
    }
  }
  return tempos;
}

// Trilha: da primeira tentativa errada até o acerto do mesmo exercício (em segundos)
export function temposDeCorrecaoTrilha(eventos: EventoAprendizagem[]) {
  const tempos: number[] = [];
  for (const lista of porAluno(eventos).values()) {
    const abertos = new Map<string, number>();
    const concluidos = new Set<string>();
    for (const evento of lista) {
      if (evento.tipo !== "tentativa" || !evento.item) continue;
      const chave = `${evento.modulo}/${evento.item}`;
      if (concluidos.has(chave)) continue;
      if (!evento.aprovado) {
        if (!abertos.has(chave)) abertos.set(chave, milissegundos(evento.criado_em));
        continue;
      }
      concluidos.add(chave);
      const inicio = abertos.get(chave);
      if (inicio !== undefined) {
        const duracao = milissegundos(evento.criado_em) - inicio;
        if (duracao <= LIMITE_CORRECAO_MS) tempos.push(duracao / 1000);
      }
    }
  }
  return tempos;
}

export interface Participante {
  id: string;
  grupo: Grupo;
  turma: string;
  menorDeIdade: boolean;
  aceitouPesquisa: boolean;
  // Data de início do experimento na turma (AAAA-MM-DD): o que veio antes é o pré-teste
  inicioExperimento?: string | null;
}

export interface MedicaoDeLatencia {
  aluno_id: string;
  total_ms: number;
}

export interface RespostaSus {
  usuario_id: string;
  pontuacao: number;
  criado_em: string;
}

// Uma linha por participante, sem nome nem e-mail (código P01, P02...)
export interface LinhaPesquisa {
  codigo: string;
  grupo: Grupo;
  turma: string;
  menor_de_idade: boolean;
  sus: number | null;
  erros_ide: number;
  correcoes_ide: number;
  tempo_medio_correcao_ide_s: number | null; // durante o experimento (depois da data de início)
  tempo_medio_correcao_ide_pre_s: number | null; // pré-teste: antes da data de início (linha de base)
  tempo_medio_correcao_trilha_s: number | null;
  modulos_concluidos: number;
  media_tentativas_trilha: number | null;
  latencia_media_s: number | null; // fala do professor até o avatar (H4)
}

export function linhasPesquisa(
  participantes: Participante[],
  eventos: EventoAprendizagem[],
  respostasSus: RespostaSus[],
  latencias: MedicaoDeLatencia[] = [],
): LinhaPesquisa[] {
  return participantes
    .filter((p) => p.aceitouPesquisa)
    .sort((a, b) => a.grupo.localeCompare(b.grupo) || a.id.localeCompare(b.id))
    .map((participante, indice) => {
      const todos = eventos.filter((e) => e.aluno_id === participante.id);
      // Com data de início, o pré-teste fica separado e as demais métricas contam só o experimento
      const inicio = participante.inicioExperimento?.slice(0, 10);
      const preTeste = inicio ? todos.filter((e) => e.criado_em.slice(0, 10) < inicio) : [];
      const seus = inicio ? todos.filter((e) => e.criado_em.slice(0, 10) >= inicio) : todos;
      const temposIde = temposDeCorrecaoIde(seus);
      const progresso = progressoDeEventos(seus);
      const tentativas = Object.values(progresso).flatMap((p) => Object.values(p.exercicios).filter((e) => e.concluido).map((e) => e.tentativas));
      // Vale a resposta SUS mais recente
      const ultimoSus = respostasSus
        .filter((r) => r.usuario_id === participante.id)
        .sort((a, b) => b.criado_em.localeCompare(a.criado_em))[0];

      return {
        codigo: `P${String(indice + 1).padStart(2, "0")}`,
        grupo: participante.grupo,
        turma: participante.turma,
        menor_de_idade: participante.menorDeIdade,
        sus: ultimoSus ? Number(ultimoSus.pontuacao) : null,
        erros_ide: seus.filter((e) => e.tipo === "erro_ide").length,
        correcoes_ide: temposIde.length,
        tempo_medio_correcao_ide_s: media(temposIde),
        tempo_medio_correcao_ide_pre_s: media(temposDeCorrecaoIde(preTeste)),
        tempo_medio_correcao_trilha_s: media(temposDeCorrecaoTrilha(seus)),
        modulos_concluidos: modulos.filter((m) => moduloConcluido(m, progresso[m.id])).length,
        media_tentativas_trilha: media(tentativas),
        latencia_media_s: media(latencias.filter((l) => l.aluno_id === participante.id).map((l) => l.total_ms / 1000)),
      };
    });
}

export interface ResumoGrupo {
  grupo: Grupo;
  participantes: number;
  susMedio: number | null;
  respostasSus: number;
  tempoMedioCorrecaoIde: number | null;
  tempoMedioCorrecaoIdePre: number | null;
  mediaTentativasTrilha: number | null;
}

export function resumoPorGrupo(linhas: LinhaPesquisa[]): ResumoGrupo[] {
  return (["librascode", "controle"] as Grupo[]).map((grupo) => {
    const doGrupo = linhas.filter((l) => l.grupo === grupo);
    const sus = doGrupo.map((l) => l.sus).filter((v): v is number => v !== null);
    return {
      grupo,
      participantes: doGrupo.length,
      susMedio: media(sus),
      respostasSus: sus.length,
      tempoMedioCorrecaoIde: media(doGrupo.map((l) => l.tempo_medio_correcao_ide_s).filter((v): v is number => v !== null)),
      tempoMedioCorrecaoIdePre: media(doGrupo.map((l) => l.tempo_medio_correcao_ide_pre_s).filter((v): v is number => v !== null)),
      mediaTentativasTrilha: media(doGrupo.map((l) => l.media_tentativas_trilha).filter((v): v is number => v !== null)),
    };
  });
}

// CSV no padrão do Excel em português: separador ";" e vírgula decimal
export function paraCsv(linhas: LinhaPesquisa[]) {
  const colunas = [
    "codigo", "grupo", "turma", "menor_de_idade", "sus", "erros_ide", "correcoes_ide",
    "tempo_medio_correcao_ide_s", "tempo_medio_correcao_ide_pre_s", "tempo_medio_correcao_trilha_s", "modulos_concluidos", "media_tentativas_trilha",
    "latencia_media_s",
  ] as const;
  const celula = (valor: unknown) => {
    if (valor === null || valor === undefined) return "";
    if (typeof valor === "boolean") return valor ? "sim" : "não";
    if (typeof valor === "number") return String(valor).replace(".", ",");
    const texto = String(valor);
    return /[;"\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
  };
  return [colunas.join(";"), ...linhas.map((linha) => colunas.map((c) => celula(linha[c])).join(";"))].join("\n");
}
