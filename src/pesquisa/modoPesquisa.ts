import { useOutletContext } from "react-router-dom";

// Informação que o Portal do Aluno passa para as telas filhas
export interface ContextoPortalAluno {
  semLibras: boolean; // aluno de turma do grupo controle: IDE sem os recursos de Libras
}

// Telas que o aluno do grupo controle pode abrir
export const TELAS_GRUPO_CONTROLE = ["/aluno/ide", "/aluno/conta", "/aluno/avaliacao"];

// Pré-teste (linha de base da H1): antes da data de início do experimento, toda turma usa a IDE sem Libras,
// para medir o tempo de correção dos alunos antes de terem os recursos de Libras.
export function emPreTeste(inicioExperimento: string | null | undefined, hoje = new Date()) {
  if (!inicioExperimento) return false;
  const dataHoje = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
  return dataHoje < inicioExperimento.slice(0, 10);
}

export function useSemLibras() {
  return useOutletContext<ContextoPortalAluno | undefined>()?.semLibras ?? false;
}
