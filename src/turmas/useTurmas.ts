import { useCallback, useEffect, useState } from "react";
import { LOGIN_ATIVO } from "../config";
import type { Grupo } from "../pesquisa/metricas";
import { supabase } from "../supabase/cliente";
import { guardarCopia, lerCopia } from "../supabase/copiaLocal";

export interface TurmaResumo {
  id: string;
  nome: string;
  grupo: Grupo; // grupo da pesquisa: "controle" usa a IDE sem Libras
  inicioExperimento: string | null; // antes desta data a turma está no pré-teste (sem Libras)
}

interface LinhaTurma {
  id: string;
  nome: string;
  grupo: Grupo;
  inicio_experimento?: string | null;
}

function lerEscolha(chave: string) {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

// Turmas do usuário logado (as que ensina ou em que está matriculado; o RLS do banco filtra)
// e a turma escolhida, lembrada neste navegador. Com o login desligado não há turmas.
export function useTurmas(chaveEscolha: string) {
  const [turmas, setTurmas] = useState<TurmaResumo[]>([]);
  const [carregando, setCarregando] = useState(LOGIN_ATIVO);
  const [escolhida, setEscolhida] = useState<string | null>(() => lerEscolha(chaveEscolha));

  const carregar = useCallback(async () => {
    const comData = await supabase.from("turmas").select("id, nome, grupo, inicio_experimento").order("criado_em");
    // Banco sem a migração do pré-teste ainda: carrega sem a data
    const { data, error } = comData.error ? await supabase.from("turmas").select("id, nome, grupo").order("criado_em") : comData;
    if (error) {
      // Sem internet: a última cópia mantém o grupo da pesquisa certo (controle continua sem Libras)
      setTurmas(lerCopia<TurmaResumo[]>("turmas") ?? []);
      setCarregando(false);
      return;
    }
    const lista = ((data ?? []) as LinhaTurma[]).map((t) => ({ id: t.id, nome: t.nome, grupo: t.grupo, inicioExperimento: t.inicio_experimento ?? null }));
    setTurmas(lista);
    guardarCopia("turmas", lista);
    setCarregando(false);
  }, []);

  useEffect(() => {
    if (!LOGIN_ATIVO) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void carregar();
  }, [carregar]);

  const escolher = useCallback(
    (id: string) => {
      setEscolhida(id);
      try {
        localStorage.setItem(chaveEscolha, id);
      } catch {
        // sem armazenamento: a escolha vale só nesta sessão
      }
    },
    [chaveEscolha],
  );

  // Se a turma lembrada não existe mais, usa a primeira
  const turmaAtual = turmas.find((t) => t.id === escolhida) ?? turmas[0] ?? null;

  return { turmas, turmaAtual, carregando, escolher, recarregar: carregar };
}
