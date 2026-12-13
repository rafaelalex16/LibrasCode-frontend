// Quando cortar o áudio do professor em blocos para o Whisper.
// Cortar a cada 3 segundos fixos partia palavras ao meio; agora o corte espera uma pausa na fala,
// sem deixar o bloco ficar longo demais (a meta da H4 é menos de 4 segundos até o avatar).

export const BLOCO_MINIMO_MS = 1200;
export const BLOCO_MAXIMO_MS = 5000;
// Silêncio que conta como pausa entre frases ou palavras
export const PAUSA_MS = 350;
// Volume (0 a 1) abaixo do qual o microfone é considerado em silêncio
export const LIMIAR_SILENCIO = 0.015;

export interface EstadoBloco {
  // quando o bloco atual começou
  inicio: number;
  // desde quando está em silêncio (null = falando agora)
  silencioDesde: number | null;
  // se houve fala em algum momento do bloco
  teveFala: boolean;
}

export function novoBloco(agora: number): EstadoBloco {
  return { inicio: agora, silencioDesde: agora, teveFala: false };
}

// Atualiza o estado com o volume medido agora
export function registrarVolume(estado: EstadoBloco, volume: number, agora: number): EstadoBloco {
  if (volume >= LIMIAR_SILENCIO) return { ...estado, silencioDesde: null, teveFala: true };
  return { ...estado, silencioDesde: estado.silencioDesde ?? agora };
}

// "cortar": fecha o bloco e envia; "descartar": bloco só de silêncio, fecha sem enviar; "continuar": segue gravando
export function decidirCorte(estado: EstadoBloco, agora: number): "cortar" | "descartar" | "continuar" {
  const duracao = agora - estado.inicio;
  const emPausa = estado.silencioDesde !== null && agora - estado.silencioDesde >= PAUSA_MS;
  if (!estado.teveFala) return duracao >= BLOCO_MAXIMO_MS ? "descartar" : "continuar";
  if (duracao >= BLOCO_MAXIMO_MS) return "cortar";
  if (duracao >= BLOCO_MINIMO_MS && emPausa) return "cortar";
  return "continuar";
}

// Volume médio (RMS) de um trecho de áudio com amostras entre -1 e 1
export function volumeRms(amostras: Float32Array): number {
  let soma = 0;
  for (const amostra of amostras) soma += amostra * amostra;
  return amostras.length ? Math.sqrt(soma / amostras.length) : 0;
}
