import { describe, expect, it } from "vitest";
import type { EventoAprendizagem } from "../aprendizagem/progressoDeEventos";
import { linhasPesquisa, paraCsv, pontuacaoSus, resumoPorGrupo, temposDeCorrecaoIde, temposDeCorrecaoTrilha } from "../pesquisa/metricas";
import { emPreTeste } from "../pesquisa/modoPesquisa";

const base = Date.UTC(2026, 11, 1, 10, 0, 0);
const ev = (aluno: string, segundos: number, dados: Partial<EventoAprendizagem>) =>
  ({
    aluno_id: aluno, modulo: null, item: null, termo: null, erro_tipo: null, aprovado: null,
    criado_em: new Date(base + segundos * 1000).toISOString(), ...dados,
  }) as EventoAprendizagem;

describe("Escala SUS", () => {
  it("calcula como o banco", () => {
    expect(pontuacaoSus([4, 2, 4, 2, 4, 2, 4, 2, 4, 2])).toBe(75);
    expect(pontuacaoSus([5, 1, 5, 1, 5, 1, 5, 1, 5, 1])).toBe(100);
    expect(pontuacaoSus([1, 5, 1, 5, 1, 5, 1, 5, 1, 5])).toBe(0);
    expect(pontuacaoSus([3, 3, 3])).toBeNull();
  });
});

describe("tempo de correção (H1)", () => {
  it("IDE: do primeiro erro até a execução sem erro, ignorando pausas longas", () => {
    const tempos = temposDeCorrecaoIde([
      ev("a", 0, { tipo: "erro_ide" }), ev("a", 30, { tipo: "erro_ide" }), ev("a", 90, { tipo: "execucao_ide" }),
      ev("a", 100, { tipo: "execucao_ide" }),
      ev("a", 200, { tipo: "erro_ide" }), ev("a", 200 + 3600, { tipo: "execucao_ide" }),
      ev("b", 10, { tipo: "erro_ide" }), ev("b", 40, { tipo: "execucao_ide" }),
    ]);
    expect(tempos).toEqual([90, 30]);
  });

  it("Trilha: do primeiro erro ao acerto; acerto de primeira não entra", () => {
    const tentativa = (s: number, item: string, aprovado: boolean) => ev("a", s, { tipo: "tentativa", modulo: "repeticao", item, aprovado });
    expect(
      temposDeCorrecaoTrilha([tentativa(0, "tabuada", false), tentativa(50, "tabuada", false), tentativa(120, "tabuada", true), tentativa(130, "tabuada", false), tentativa(140, "um-a-cinco", true)]),
    ).toEqual([120]);
  });
});

describe("linhas da pesquisa", () => {
  const participantes = [
    { id: "z-lib", grupo: "librascode" as const, turma: "DS 1;A", menorDeIdade: true, aceitouPesquisa: true },
    { id: "a-ctl", grupo: "controle" as const, turma: "DS 1B", menorDeIdade: false, aceitouPesquisa: true },
    { id: "sem", grupo: "librascode" as const, turma: "DS 1A", menorDeIdade: false, aceitouPesquisa: false },
  ];
  const eventos = [
    ev("z-lib", 0, { tipo: "erro_ide" }), ev("z-lib", 20, { tipo: "execucao_ide" }),
    ev("a-ctl", 0, { tipo: "erro_ide" }), ev("a-ctl", 80, { tipo: "execucao_ide" }),
    ev("sem", 0, { tipo: "erro_ide" }), ev("sem", 5, { tipo: "execucao_ide" }),
  ];
  const sus = [
    { usuario_id: "z-lib", pontuacao: 70, criado_em: "2026-12-01T00:00:00Z" },
    { usuario_id: "z-lib", pontuacao: 85, criado_em: "2026-12-05T00:00:00Z" },
    { usuario_id: "sem", pontuacao: 10, criado_em: "2026-12-05T00:00:00Z" },
  ];
  const linhas = linhasPesquisa(participantes, eventos, sus);

  it("só quem aceitou, identificado por código", () => {
    expect(linhas).toHaveLength(2);
    expect(linhas.every((l) => /^P\d\d$/.test(l.codigo))).toBe(true);
    expect(JSON.stringify(linhas)).not.toContain("z-lib");
  });

  it("SUS mais recente e comparação entre grupos", () => {
    expect(linhas.find((l) => l.grupo === "librascode")!.sus).toBe(85);
    const [lib, ctl] = resumoPorGrupo(linhas);
    expect([lib.tempoMedioCorrecaoIde, ctl.tempoMedioCorrecaoIde]).toEqual([20, 80]);
    expect(ctl.susMedio).toBeNull();
  });

  it("CSV no padrão do Excel em português", () => {
    const csv = paraCsv(linhas);
    expect(csv.split("\n")[0]).toMatch(/^codigo;grupo;turma/);
    expect(csv).toContain('"DS 1;A"');
    expect(csv).toContain("tempo_medio_correcao_ide_pre_s");
  });

  it("pré-teste: erros antes da data de início ficam na linha de base", () => {
    const aluno = { id: "p", grupo: "librascode" as const, turma: "T", menorDeIdade: false, aceitouPesquisa: true, inicioExperimento: "2026-12-02" };
    const dia = 24 * 3600;
    const [linha] = linhasPesquisa(
      [aluno],
      [
        ev("p", 0, { tipo: "erro_ide" }), ev("p", 120, { tipo: "execucao_ide" }), // 1/dez: pré-teste, 120 s
        ev("p", dia, { tipo: "erro_ide" }), ev("p", dia + 30, { tipo: "execucao_ide" }), // 2/dez: experimento, 30 s
      ],
      [],
    );
    expect(linha.tempo_medio_correcao_ide_pre_s).toBe(120);
    expect(linha.tempo_medio_correcao_ide_s).toBe(30);
    expect(linha.erros_ide).toBe(1);
  });

  it("emPreTeste compara só a data", () => {
    expect(emPreTeste("2026-12-10", new Date(2026, 11, 9, 23, 59))).toBe(true);
    expect(emPreTeste("2026-12-10", new Date(2026, 11, 10, 0, 1))).toBe(false);
    expect(emPreTeste(null)).toBe(false);
  });
});
