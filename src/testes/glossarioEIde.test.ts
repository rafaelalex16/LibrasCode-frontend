import { describe, expect, it } from "vitest";
import { detectarTermos } from "../glossario/detectarTermos";
import { glossarioParaCsv, glossarioParaJson } from "../glossario/exportarGlossario";
import { glossario } from "../glossario/glossario";
import { explicarErro } from "../ide/errosPython";

describe("glossário", () => {
  it("detecta termos na fala do professor", () => {
    const termos = detectarTermos("agora vamos usar o laço while para repetir").map((t) => t.termo);
    expect(termos).toContain("while");
  });

  it("exporta CSV e JSON com licença aberta", () => {
    const csv = glossarioParaCsv(glossario);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.split("\r\n")).toHaveLength(glossario.length + 1);
    const json = JSON.parse(glossarioParaJson(glossario, new Date("2026-12-12T00:00:00Z")));
    expect(json.licenca).toContain("CC BY 4.0");
    expect(json.total).toBe(glossario.length);
  });
});

describe("erros do Python explicados", () => {
  it("reconhece NameError com a linha", () => {
    const erro = explicarErro('Traceback (most recent call last):\n  File "<exec>", line 3, in <module>\nNameError: name \'nme\' is not defined');
    expect(erro.tipo).toBe("NameError");
    expect(erro.linha).toBe(3);
  });
});
