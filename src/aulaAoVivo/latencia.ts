// Latência da sinalização (hipótese H4 do PDF: menos de 4 segundos da fala até o avatar sinalizar)

export const META_LATENCIA_MS = 4000;

// Para a sinalização não ir ficando cada vez mais atrasada: no máximo 2 falas esperando
// e nenhuma esperando mais de 15 segundos. As puladas continuam no histórico.
export const MAXIMO_NA_FILA = 2;
export const ESPERA_MAXIMA_MS = 15000;

export function enfileirar<T>(fila: T[], nova: T) {
  const juntas = [...fila, nova];
  const puladas = Math.max(0, juntas.length - MAXIMO_NA_FILA);
  return { fila: juntas.slice(puladas), puladas };
}

// Primeira fala que ainda vale sinalizar (as que esperaram demais são puladas)
export function proximaDaFila<T extends { chegada: number }>(fila: T[], agora: number) {
  const indice = fila.findIndex((fala) => agora - fala.chegada <= ESPERA_MAXIMA_MS);
  return indice === -1 ? { fala: null, puladas: fila.length } : { fala: fila[indice], puladas: indice };
}

// Tempos que o servidor mede em cada fala (Whisper e Gemini)
export interface MetricasServidor {
  transcricao_ms: number | null;
  gemini_ms: number | null;
  processamento_ms: number | null;
}

// Fala esperando o avatar
export interface FalaNaFila {
  texto: string; // o que o avatar sinaliza (versão SOV, quando existe)
  chegada: number; // quando chegou a este navegador
  capturadoEm: number | null; // quando o professor falou (relógio do computador do professor)
  aulaId: string | null;
  origem: "whisper" | "navegador" | "anotacao" | null;
  metricas: MetricasServidor | null;
}

export interface MedicaoLatencia {
  aula_id: string | null;
  origem: FalaNaFila["origem"];
  captura_ate_chegada_ms: number;
  transcricao_ms: number | null;
  gemini_ms: number | null;
  chegada_ate_avatar_ms: number;
  total_ms: number;
}

const inteiro = (valor: number | null | undefined) => (typeof valor === "number" && Number.isFinite(valor) ? Math.max(0, Math.round(valor)) : null);

// Monta a medição quando o avatar começa a sinalizar. Sem a hora da captura não dá para medir.
export function medirLatencia(fala: FalaNaFila, avatarComecouEm: number): MedicaoLatencia | null {
  if (fala.capturadoEm === null) return null;
  // Os relógios do professor e do aluno podem diferir um pouco; tempo negativo vira zero
  const capturaAteChegada = inteiro(fala.chegada - fala.capturadoEm) ?? 0;
  const chegadaAteAvatar = inteiro(avatarComecouEm - fala.chegada) ?? 0;
  return {
    aula_id: fala.aulaId,
    origem: fala.origem,
    captura_ate_chegada_ms: capturaAteChegada,
    transcricao_ms: inteiro(fala.metricas?.transcricao_ms),
    gemini_ms: inteiro(fala.metricas?.gemini_ms),
    chegada_ate_avatar_ms: chegadaAteAvatar,
    total_ms: capturaAteChegada + chegadaAteAvatar,
  };
}

export function resumirLatencias(totais: number[]) {
  if (!totais.length) return { media: null, p95: null, abaixoDaMeta: null, medicoes: 0 };
  const ordenados = [...totais].sort((a, b) => a - b);
  return {
    media: Math.round(ordenados.reduce((a, b) => a + b, 0) / ordenados.length),
    p95: ordenados[Math.min(ordenados.length - 1, Math.ceil(ordenados.length * 0.95) - 1)],
    abaixoDaMeta: Math.round((ordenados.filter((t) => t < META_LATENCIA_MS).length / ordenados.length) * 100),
    medicoes: ordenados.length,
  };
}
