import { beforeEach, describe, expect, it, vi } from "vitest";
import { linhasParaModulos } from "../trilha/carregarTrilha";
import { modulos, modulosEmbutidos } from "../trilha/conteudo";
import { avaliar, normalizarSaida } from "../trilha/corrigir";
import { definirDonoDoProgresso, lerProgresso, mesclarProgresso, moduloLiberado, registrarTentativa } from "../trilha/progresso";

// localStorage simples (os testes rodam no Node)
const guardado = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => guardado.get(k) ?? null,
  setItem: (k: string, v: string) => void guardado.set(k, v),
  removeItem: (k: string) => void guardado.delete(k),
});

describe("correção dos exercícios pela saída", () => {
  const exercicio = modulosEmbutidos[0].exercicios[0];

  it("aceita a saída certa e ignora espaços e linhas sobrando no fim", () => {
    expect(normalizarSaida("Eu programo em Python  \n\n")).toBe("Eu programo em Python");
    expect(normalizarSaida("  recuado")).toBe("  recuado"); // espaço no começo faz parte da saída
    expect(avaliar(exercicio, 'print("Eu programo em Python")', [{ saida: "Eu programo em Python\n" }]).aprovado).toBe(true);
  });

  it("explica o erro, a saída diferente e o laço infinito", () => {
    expect(avaliar(exercicio, "", [{ saida: "outra coisa" }]).motivo).toContain("mas mostrou");
    expect(avaliar(exercicio, "", [{ saida: "", erro: "NameError" }]).aprovado).toBe(false);
    expect(avaliar(exercicio, "", [{ saida: "", tempoEsgotado: true }]).motivo).toContain("laço infinito");
  });
});

describe("progresso por aluno (computador compartilhado)", () => {
  beforeEach(() => guardado.clear());

  it("cada aluno vê só o próprio progresso", () => {
    const [m1] = modulos;
    definirDonoDoProgresso("ana");
    registrarTentativa(m1.id, m1.exercicios[0].id, true);
    expect(lerProgresso()[m1.id]?.exercicios[m1.exercicios[0].id].concluido).toBe(true);

    definirDonoDoProgresso("bruno");
    expect(lerProgresso()[m1.id]).toBeUndefined();

    definirDonoDoProgresso("ana");
    expect(lerProgresso()[m1.id]?.exercicios[m1.exercicios[0].id].concluido).toBe(true);
    expect([...guardado.keys()]).toEqual(["librascode:trilha:ana"]);
  });

  it("mesclar com o banco guarda o maior avanço", () => {
    definirDonoDoProgresso("carla");
    const [m1] = modulos;
    registrarTentativa(m1.id, m1.exercicios[0].id, false);
    mesclarProgresso({ [m1.id]: { passosVistos: 3, pergunta: true, exercicios: { [m1.exercicios[0].id]: { concluido: true, tentativas: 4 } } } });
    const p = lerProgresso()[m1.id];
    expect(p.passosVistos).toBe(3);
    expect(p.exercicios[m1.exercicios[0].id]).toEqual({ concluido: true, tentativas: 4 });
  });

  it("módulos abrem em ordem", () => {
    definirDonoDoProgresso("davi");
    expect(moduloLiberado(modulos[0], {})).toBe(true);
    expect(moduloLiberado(modulos[1], {})).toBe(false);
  });
});

describe("Trilha vinda do banco", () => {
  const linhas = modulosEmbutidos.map((modulo, i) => {
    const conteudo: Partial<typeof modulo> = { ...modulo };
    delete conteudo.icone;
    return { id: modulo.id, numero: (i + 1) * 10, icone: i === 0 ? "Monitor" : "Inexistente", conteudo: conteudo as Omit<typeof modulo, "id" | "numero" | "icone"> };
  });

  it("ordena, renumera e troca ícone desconhecido pelo padrão", () => {
    const lista = linhasParaModulos([...linhas].reverse())!;
    expect(lista.map((m) => m.numero)).toEqual([1, 2, 3, 4, 5]);
    expect(lista[0].id).toBe(modulosEmbutidos[0].id);
    expect(lista[0].icone).toBe(modulosEmbutidos[0].icone);
    expect(lista[1].icone).toBeTruthy();
  });

  it("conteúdo editado com erro mantém o embutido", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const quebrada = { ...linhas[0], conteudo: { ...linhas[0].conteudo, exercicios: [] } };
    expect(linhasParaModulos([quebrada as never])).toBeNull();
  });
});
