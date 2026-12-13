import { describe, expect, it } from "vitest";
import { BLOCO_MAXIMO_MS, BLOCO_MINIMO_MS, decidirCorte, novoBloco, PAUSA_MS, registrarVolume, volumeRms } from "../aulaAoVivo/blocosDeAudio";
import { enfileirar, ESPERA_MAXIMA_MS, medirLatencia, proximaDaFila, resumirLatencias, type FalaNaFila } from "../aulaAoVivo/latencia";

const fala = (dados: Partial<FalaNaFila>): FalaNaFila => ({
  texto: "x", chegada: 10_000, capturadoEm: 8_000, aulaId: "a", origem: "whisper", metricas: null, ...dados,
});

describe("latência (H4)", () => {
  it("mede da fala do professor até o avatar", () => {
    const medicao = medirLatencia(fala({ metricas: { transcricao_ms: 700.4, gemini_ms: 450, processamento_ms: 1200 } }), 11_500)!;
    expect(medicao.total_ms).toBe(3500);
    expect(medicao.transcricao_ms).toBe(700);
  });

  it("relógios diferentes não geram tempo negativo; sem captura, não mede", () => {
    expect(medirLatencia(fala({ capturadoEm: 12_000 }), 10_500)!.total_ms).toBe(500);
    expect(medirLatencia(fala({ capturadoEm: null }), 11_000)).toBeNull();
  });

  it("resumo com média, p95 e % abaixo da meta", () => {
    expect(resumirLatencias([1000, 2000, 3000, 5000])).toEqual({ media: 2750, p95: 5000, abaixoDaMeta: 75, medicoes: 4 });
    expect(resumirLatencias([]).medicoes).toBe(0);
  });
});

describe("fila do avatar não acumula atraso", () => {
  it("guarda no máximo 2 falas, pulando as mais antigas", () => {
    let fila: number[] = [];
    let puladas = 0;
    for (const n of [1, 2, 3, 4]) {
      const r = enfileirar(fila, n);
      fila = r.fila;
      puladas += r.puladas;
    }
    expect(fila).toEqual([3, 4]);
    expect(puladas).toBe(2);
  });

  it("pula falas que esperaram demais", () => {
    const agora = 100_000;
    const fila = [{ chegada: agora - ESPERA_MAXIMA_MS - 1 }, { chegada: agora - 1000 }];
    expect(proximaDaFila(fila, agora)).toEqual({ fala: fila[1], puladas: 1 });
    expect(proximaDaFila([{ chegada: 0 }], agora)).toEqual({ fala: null, puladas: 1 });
  });
});

describe("blocos de áudio cortados nas pausas", () => {
  const falando = (estado: ReturnType<typeof novoBloco>, t: number) => registrarVolume(estado, 0.2, t);
  const silencio = (estado: ReturnType<typeof novoBloco>, t: number) => registrarVolume(estado, 0.001, t);

  it("só silêncio: descarta sem enviar ao Whisper", () => {
    let e = novoBloco(0);
    e = silencio(e, 100);
    expect(decidirCorte(e, BLOCO_MINIMO_MS + PAUSA_MS)).toBe("continuar");
    expect(decidirCorte(e, BLOCO_MAXIMO_MS)).toBe("descartar");
  });

  it("corta na pausa depois do tamanho mínimo, nunca no meio da fala", () => {
    let e = falando(novoBloco(0), 100);
    e = falando(e, 1500);
    expect(decidirCorte(e, 1500)).toBe("continuar");
    e = silencio(e, 1600);
    expect(decidirCorte(e, 1600 + PAUSA_MS - 1)).toBe("continuar");
    expect(decidirCorte(e, 1600 + PAUSA_MS)).toBe("cortar");
  });

  it("pausa curta no começo não corta; fala contínua corta no máximo", () => {
    let e = falando(novoBloco(0), 100);
    e = silencio(e, 200);
    expect(decidirCorte(e, 200 + PAUSA_MS)).toBe("continuar");
    e = falando(e, 800);
    expect(decidirCorte(e, BLOCO_MAXIMO_MS)).toBe("cortar");
  });

  it("volume RMS", () => {
    expect(volumeRms(new Float32Array([0.5, -0.5]))).toBeCloseTo(0.5);
    expect(volumeRms(new Float32Array())).toBe(0);
  });
});
