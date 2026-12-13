import { BookOpen, GitBranch, Keyboard, ListOrdered, Monitor, Repeat, type LucideIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { supabase, supabaseConfigurado } from "../supabase/cliente";
import { assinarModulos, modulos, substituirModulos, versaoModulos, type Exercicio, type Modulo } from "./conteudo";

// Ícones que podem ser escolhidos na coluna "icone" da tabela trilha_modulos
const ICONES: Record<string, LucideIcon> = { BookOpen, GitBranch, Keyboard, ListOrdered, Monitor, Repeat };

interface LinhaTrilha {
  id: string;
  numero: number;
  icone: string;
  conteudo: Omit<Modulo, "id" | "numero" | "icone">;
}

function exercicioValido(exercicio: Exercicio) {
  return typeof exercicio?.id === "string" && typeof exercicio.enunciado === "string" && Array.isArray(exercicio.casos) && exercicio.casos.length > 0;
}

// Confere o conteúdo vindo do banco: um módulo editado com erro não pode quebrar a Trilha
export function linhasParaModulos(linhas: LinhaTrilha[]): Modulo[] | null {
  const ordenadas = [...linhas].sort((a, b) => a.numero - b.numero);
  const resultado: Modulo[] = [];
  for (const [indice, linha] of ordenadas.entries()) {
    const c = linha.conteudo;
    const valido =
      typeof c?.titulo === "string" &&
      typeof c.resumo === "string" &&
      Array.isArray(c.passos) &&
      Array.isArray(c.exercicios) &&
      c.exercicios.length === 2 &&
      c.exercicios.every(exercicioValido) &&
      Array.isArray(c.pergunta?.opcoes) &&
      typeof c.pergunta?.correta === "number";
    if (!valido) {
      console.warn(`Módulo "${linha.id}" da Trilha no banco está incompleto: usando o conteúdo embutido.`);
      return null;
    }
    // A numeração segue a ordem (1, 2, 3...), mesmo que o banco pule números
    resultado.push({ ...c, id: linha.id, numero: indice + 1, icone: ICONES[linha.icone] ?? BookOpen });
  }
  return resultado.length ? resultado : null;
}

// Busca o conteúdo da Trilha no Supabase. Sem internet ou sem a tabela, fica o conteúdo embutido.
export async function carregarTrilhaDoBanco() {
  if (!supabaseConfigurado) return;
  const { data, error } = await supabase.from("trilha_modulos").select("id, numero, icone, conteudo");
  if (error || !data?.length) return;
  const lista = linhasParaModulos(data as LinhaTrilha[]);
  if (lista) substituirModulos(lista);
}

// Lista atual dos módulos; a tela atualiza quando a versão do banco chega
export function useModulos(): Modulo[] {
  useSyncExternalStore(assinarModulos, versaoModulos);
  return modulos;
}
