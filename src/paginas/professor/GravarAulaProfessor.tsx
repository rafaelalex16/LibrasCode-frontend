import { AlertTriangle, Cpu, KeyRound, Mic, Send, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { LOGIN_ATIVO, SALA_SEM_LOGIN, URL_WEBSOCKET } from "../../config";
import { decidirCorte, novoBloco, registrarVolume, volumeRms } from "../../aulaAoVivo/blocosDeAudio";
import { detectarTermos } from "../../glossario/detectarTermos";
import { supabase } from "../../supabase/cliente";
import { traduzirErro } from "../../supabase/tipos";
import { useTurmas } from "../../turmas/useTurmas";

// Tipos mínimos da API de reconhecimento de voz do navegador
interface ResultadoFala {
  isFinal: boolean;
  0: { transcript: string };
}
interface EventoFala {
  resultIndex: number;
  results: ArrayLike<ResultadoFala>;
}
interface ReconhecimentoFala {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((evento: EventoFala) => void) | null;
  onend: (() => void) | null;
  onerror: ((evento: { error: string }) => void) | null;
  start(): void;
  stop(): void;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => ReconhecimentoFala;
    webkitSpeechRecognition?: new () => ReconhecimentoFala;
  }
}

type StatusSala = "conectando" | "conectado" | "desconectado" | "negado";
// Quem transcreve a fala: o Whisper no servidor (pipeline do projeto) ou o reconhecimento do próprio navegador
type Motor = "whisper" | "navegador";
type Origem = "whisper" | "navegador" | "anotacao";

interface FalaTranscrita {
  texto: string;
  textoSov: string | null;
  origem: Origem;
}

const TEXTO_STATUS: Record<StatusSala, string> = {
  conectando: "Conectando à sala da turma...",
  conectado: "Sala da turma conectada",
  desconectado: "Sem conexão com o servidor da aula",
  negado: LOGIN_ATIVO ? "Sem permissão para transmitir nesta turma" : "Código do professor incorreto",
};

// Sem login, o servidor pode exigir um código para transmitir (CODIGO_PROFESSOR no .env do backend)
const CHAVE_CODIGO_PROFESSOR = "librascode:codigoProfessor";
// Motor de transcrição que o professor escolheu por último neste navegador
const CHAVE_MOTOR = "librascode:motorTranscricao";
// Atraso a partir do qual o Whisper está lento demais neste servidor (a meta da H4 é 4 segundos)
const ATRASO_ALTO_MS = 10000;
// De quanto em quanto tempo o volume do microfone é conferido para achar as pausas
const INTERVALO_VOLUME_MS = 100;

export function GravarAulaProfessor() {
  const { turmas, turmaAtual, carregando, escolher } = useTurmas("librascode:turmaProfessor");
  const [gravando, setGravando] = useState(false);
  const [falas, setFalas] = useState<FalaTranscrita[]>([]);
  const [parcial, setParcial] = useState("");
  const [anotacao, setAnotacao] = useState("");
  const [aulaId, setAulaId] = useState<string | null>(null);
  const [statusSala, setStatusSala] = useState<StatusSala>("conectando");
  const [capacidades, setCapacidades] = useState({ whisper: false, gemini: false });
  const [motorEscolhido, setMotorEscolhido] = useState<Motor | null>(() => localStorage.getItem(CHAVE_MOTOR) as Motor | null);
  // Andamento do Whisper: trechos esperando, falha no último e atraso da última fala
  const [pendentes, setPendentes] = useState(0);
  const [transcricaoFalhou, setTranscricaoFalhou] = useState(false);
  const [atrasoMs, setAtrasoMs] = useState(0);
  const [erro, setErro] = useState("");
  // Falas que foram sem a versão SOV porque o Gemini falhou ou chegou ao limite de pedidos
  const [semSov, setSemSov] = useState({ limite: 0, erro: 0 });
  const [codigoProfessor, setCodigoProfessor] = useState(() => sessionStorage.getItem(CHAVE_CODIGO_PROFESSOR) ?? "");
  const [tentativaConexao, setTentativaConexao] = useState(0);

  const websocket = useRef<WebSocket | null>(null);
  const reconhecimento = useRef<ReconhecimentoFala | null>(null);
  const gravador = useRef<{ parar: () => void } | null>(null);
  const aulaRef = useRef<string | null>(null);
  const gravandoRef = useRef(false);
  // Aulas iniciadas nesta tela: o texto do Whisper pode chegar depois de a aula ser encerrada
  const aulasDaTela = useRef(new Set<string>());

  // Com o login desligado todos ficam na mesma sala
  const turmaId = LOGIN_ATIVO ? turmaAtual?.id ?? null : SALA_SEM_LOGIN;
  const suportaNavegador = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const suportaGravacao = typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
  // Usa o Whisper quando o servidor tem, a não ser que o professor escolha o navegador
  const whisperDisponivel = capacidades.whisper && suportaGravacao;
  const motor: Motor = whisperDisponivel && !(motorEscolhido === "navegador" && suportaNavegador) ? "whisper" : "navegador";
  const podeGravar = motor === "whisper" ? whisperDisponivel : suportaNavegador;
  const whisperLento = gravando && motor === "whisper" && atrasoMs > ATRASO_ALTO_MS;

  // Guarda a fala no histórico da aula (com a versão SOV, quando o Gemini respondeu)
  const salvarFala = (fala: FalaTranscrita, aula: string) => {
    if (!LOGIN_ATIVO) return;
    void supabase
      .from("falas")
      .insert({
        aula_id: aula,
        texto: fala.texto,
        texto_sov: fala.textoSov,
        origem: fala.origem,
        termos: detectarTermos(fala.texto).map((t) => t.termo),
      })
      .then(({ error }) => error && setErro(`A fala não foi salva no histórico: ${traduzirErro(error.message)}`));
  };

  // Envia um trecho de texto (transcrição do navegador ou anotação). A fala final volta do servidor
  // já com a versão SOV do Gemini; sem conexão, aparece e é salva direto.
  const transmitir = (tipo: "parcial" | "final", trecho: string, origem: Origem = "navegador") => {
    const limpo = trecho.trim();
    if (!limpo || !aulaRef.current) return;
    const conectado = websocket.current?.readyState === WebSocket.OPEN;
    if (conectado) {
      websocket.current!.send(JSON.stringify({ tipo, texto: limpo, origem, aula_id: aulaRef.current, capturado_em: Date.now() }));
    }
    if (tipo === "parcial") {
      setParcial(limpo);
    } else if (!conectado) {
      const fala = { texto: limpo, textoSov: null, origem };
      setFalas((anteriores) => [...anteriores, fala]);
      salvarFala(fala, aulaRef.current);
    }
  };
  const transmitirRef = useRef(transmitir);
  const salvarFalaRef = useRef(salvarFala);
  useEffect(() => {
    transmitirRef.current = transmitir;
    salvarFalaRef.current = salvarFala;
  });

  // Conexão com a sala da turma no servidor
  useEffect(() => {
    if (!turmaId) return;
    let encerrado = false;
    let reconexao: number | undefined;

    const conectar = () => {
      const socket = new WebSocket(`${URL_WEBSOCKET}/${turmaId}`);
      socket.binaryType = "arraybuffer";
      websocket.current = socket;
      socket.onopen = async () => {
        // A primeira mensagem identifica o professor; com login, o servidor confere o token e a turma
        const token = LOGIN_ATIVO ? (await supabase.auth.getSession()).data.session?.access_token ?? "" : "";
        const codigo = LOGIN_ATIVO ? undefined : sessionStorage.getItem(CHAVE_CODIGO_PROFESSOR) ?? "";
        socket.send(JSON.stringify({ tipo: "auth", token, papel: "professor", codigo }));
        setStatusSala("conectado");
      };
      socket.onmessage = (evento) => {
        let mensagem;
        try {
          mensagem = JSON.parse(String(evento.data));
        } catch {
          return;
        }
        if (mensagem.tipo === "capacidades") {
          setCapacidades({ whisper: mensagem.whisper === true, gemini: mensagem.gemini === true });
        } else if (mensagem.tipo === "andamento") {
          setPendentes(mensagem.pendentes);
          if (mensagem.falhou === true) setTranscricaoFalhou(true);
        } else if (mensagem.tipo === "final" && aulasDaTela.current.has(mensagem.aula_id)) {
          // Fala processada pelo servidor (Whisper e/ou Gemini): mostra e guarda no histórico
          if (mensagem.sem_sov === "limite" || mensagem.sem_sov === "erro") {
            const motivo: "limite" | "erro" = mensagem.sem_sov;
            setSemSov((anterior) => ({ ...anterior, [motivo]: anterior[motivo] + 1 }));
          }
          const fala: FalaTranscrita = { texto: mensagem.texto, textoSov: mensagem.texto_sov ?? null, origem: mensagem.origem ?? "navegador" };
          if (fala.origem === "whisper") {
            setTranscricaoFalhou(false);
            if (typeof mensagem.capturado_em === "number") setAtrasoMs(Date.now() - mensagem.capturado_em);
          }
          setParcial("");
          setFalas((anteriores) => [...anteriores, fala]);
          salvarFalaRef.current(fala, mensagem.aula_id);
        }
      };
      socket.onclose = (evento) => {
        if (encerrado) return;
        if (evento.code === 1008) return setStatusSala("negado");
        setStatusSala("desconectado");
        setPendentes(0);
        reconexao = window.setTimeout(() => {
          setStatusSala("conectando");
          conectar();
        }, 3000);
      };
    };

    conectar();
    return () => {
      encerrado = true;
      window.clearTimeout(reconexao);
      websocket.current?.close();
      websocket.current = null;
    };
  }, [turmaId, tentativaConexao]);

  // Reconhecimento de voz do navegador (usado quando o Whisper não está disponível)
  useEffect(() => {
    const ReconhecimentoDeFala = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!ReconhecimentoDeFala) return;

    const fala = new ReconhecimentoDeFala();
    fala.lang = "pt-BR";
    fala.continuous = true;
    fala.interimResults = true;

    // Envia só os trechos novos: "parcial" enquanto o professor fala, "final" quando a frase termina
    fala.onresult = (evento) => {
      for (let i = evento.resultIndex; i < evento.results.length; i++) {
        const resultado = evento.results[i];
        transmitirRef.current(resultado.isFinal ? "final" : "parcial", resultado[0].transcript);
      }
    };

    // O navegador encerra o reconhecimento depois de um silêncio: recomeça se ainda estiver gravando
    fala.onend = () => {
      if (gravandoRef.current) fala.start();
    };

    fala.onerror = ({ error }) => {
      if (error === "no-speech" || error === "aborted") return;
      gravandoRef.current = false;
      setGravando(false);
      setErro(
        error === "network"
          ? "A transcrição do navegador precisa de internet e não conseguiu se conectar."
          : "O navegador não conseguiu usar o microfone. Confira a permissão e se há um microfone ligado.",
      );
    };

    reconhecimento.current = fala;
    return () => {
      gravandoRef.current = false;
      fala.stop();
    };
  }, []);

  // Para a gravação ao sair da tela
  useEffect(() => () => gravador.current?.parar(), []);

  // Whisper: grava blocos de áudio e envia ao servidor. Cada bloco é um arquivo completo
  // (o gravador é reiniciado a cada bloco), para o servidor conseguir decodificar sozinho.
  // O corte acontece numa pausa da fala, para não partir palavras ao meio; blocos só de silêncio não são enviados.
  const iniciarWhisper = async () => {
    const microfone = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    const formato = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((tipo) => MediaRecorder.isTypeSupported(tipo));

    // Guardada agora: o último bloco só fica pronto depois que a aula é encerrada
    const aulaDaGravacao = aulaRef.current;

    const enviarBloco = async (audio: Blob, capturadoEm: number) => {
      const socket = websocket.current;
      if (!socket || socket.readyState !== WebSocket.OPEN || audio.size === 0) return;
      const dados = new Uint8Array(await audio.arrayBuffer());
      // Formato: 4 bytes com o tamanho do cabeçalho, cabeçalho JSON e o áudio
      const cabecalho = new TextEncoder().encode(JSON.stringify({ aula_id: aulaDaGravacao, capturado_em: capturadoEm }));
      const pacote = new Uint8Array(4 + cabecalho.length + dados.length);
      new DataView(pacote.buffer).setUint32(0, cabecalho.length);
      pacote.set(cabecalho, 4);
      pacote.set(dados, 4 + cabecalho.length);
      socket.send(pacote);
    };

    const novoGravador = () => {
      const gravacao = new MediaRecorder(microfone, formato ? { mimeType: formato } : undefined);
      const bloco = { gravacao, enviar: true };
      // A latência é medida a partir do fim do bloco (quando a fala termina)
      gravacao.ondataavailable = (evento) => bloco.enviar && void enviarBloco(evento.data, Date.now());
      gravacao.start();
      return bloco;
    };

    // Medidor de volume do microfone, para achar as pausas
    const contextoAudio = new AudioContext();
    const analisador = contextoAudio.createAnalyser();
    analisador.fftSize = 1024;
    contextoAudio.createMediaStreamSource(microfone).connect(analisador);
    const amostras = new Float32Array(analisador.fftSize);

    let atual = novoGravador();
    let estado = novoBloco(Date.now());
    const ciclo = window.setInterval(() => {
      const agora = Date.now();
      analisador.getFloatTimeDomainData(amostras);
      estado = registrarVolume(estado, volumeRms(amostras), agora);
      const decisao = decidirCorte(estado, agora);
      if (decisao === "continuar") return;
      const anterior = atual;
      anterior.enviar = decisao === "cortar";
      atual = novoGravador();
      anterior.gravacao.stop();
      estado = novoBloco(agora);
    }, INTERVALO_VOLUME_MS);

    gravador.current = {
      parar: () => {
        window.clearInterval(ciclo);
        atual.enviar = estado.teveFala;
        if (atual.gravacao.state !== "inactive") atual.gravacao.stop();
        microfone.getTracks().forEach((faixa) => faixa.stop());
        void contextoAudio.close();
        gravador.current = null;
      },
    };
  };

  const iniciarAula = async () => {
    if (aulaRef.current) return aulaRef.current;
    if (!turmaId) return null;

    // Sem login a aula não vai para o banco: só identifica a aula atual para os alunos
    if (!LOGIN_ATIVO) {
      aulaRef.current = crypto.randomUUID();
      aulasDaTela.current.add(aulaRef.current);
      setAulaId(aulaRef.current);
      return aulaRef.current;
    }

    const { data, error } = await supabase.from("aulas").insert({ turma_id: turmaId }).select("id").single();
    if (error) {
      setErro(`Não foi possível iniciar a aula: ${traduzirErro(error.message)}`);
      return null;
    }
    aulaRef.current = data.id;
    aulasDaTela.current.add(data.id);
    setAulaId(data.id);
    return data.id as string;
  };

  const pararGravacao = () => {
    gravandoRef.current = false;
    reconhecimento.current?.stop();
    gravador.current?.parar();
    setGravando(false);
  };

  const escolherMotor = (escolhido: Motor) => {
    localStorage.setItem(CHAVE_MOTOR, escolhido);
    setMotorEscolhido(escolhido);
  };

  // Troca do Whisper para o navegador no meio da aula, sem parar de gravar
  const passarParaNavegador = () => {
    gravador.current?.parar();
    escolherMotor("navegador");
    setAtrasoMs(0);
    reconhecimento.current?.start();
  };

  const alternarGravacao = async () => {
    setErro("");
    setAtrasoMs(0);
    setTranscricaoFalhou(false);
    if (gravando) return pararGravacao();
    if (!podeGravar || !(await iniciarAula())) return;

    try {
      // O motor fica fixo durante a gravação (o Whisper pode ficar pronto no meio dela)
      setMotorEscolhido(motor);
      if (motor === "whisper") await iniciarWhisper();
      else reconhecimento.current?.start();
    } catch {
      return setErro("Não foi possível usar o microfone. Permita o acesso ao microfone no navegador (o site precisa estar em https ou localhost).");
    }
    gravandoRef.current = true;
    setGravando(true);
  };

  const encerrarAula = async () => {
    if (gravando) pararGravacao();
    if (aulaRef.current && LOGIN_ATIVO) {
      await supabase.from("aulas").update({ encerrada_em: new Date().toISOString() }).eq("id", aulaRef.current);
    }
    aulaRef.current = null;
    setAulaId(null);
    setFalas([]);
    setParcial("");
    setSemSov({ limite: 0, erro: 0 });
  };

  const salvarCodigoProfessor = (evento: FormEvent) => {
    evento.preventDefault();
    sessionStorage.setItem(CHAVE_CODIGO_PROFESSOR, codigoProfessor.trim());
    setStatusSala("conectando");
    setTentativaConexao((n) => n + 1);
  };

  const enviarAnotacao = async (evento: FormEvent) => {
    evento.preventDefault();
    if (!anotacao.trim() || !(await iniciarAula())) return;
    transmitir("final", anotacao, "anotacao");
    setAnotacao("");
  };

  if (LOGIN_ATIVO && !carregando && turmas.length === 0) {
    return (
      <div className="flex flex-col gap-3 items-start">
        <h1 className="font-bold text-lg">Modo Aula</h1>
        <p className="text-gray-500">Crie uma turma primeiro para transmitir a aula aos alunos.</p>
        <Link to="/professor/turmas" className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
          Criar turma
        </Link>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-slate-50">
      {/* Cabeçalho */}
      <div className="bg-slate-50 flex flex-wrap items-start justify-between gap-4 mb-5">
        <div>
          <h1 className="font-bold text-lg">Modo Aula</h1>
          <h3 className="text-gray-500 font-semibold">
            Sua fala é convertida em texto em tempo real para os alunos acompanharem
          </h3>
        </div>

        <div className="flex flex-col items-end gap-1 text-sm">
          {LOGIN_ATIVO && (
          <select
            value={turmaId ?? ""}
            disabled={aulaId !== null}
            onChange={(e) => escolher(e.target.value)}
            className="border border-gray-300 rounded-md px-2 py-1"
          >
            {turmas.map((turma) => (
              <option key={turma.id} value={turma.id}>
                {turma.nome}
              </option>
            ))}
          </select>
          )}
          <span className={`text-xs font-semibold ${statusSala === "conectado" ? "text-green-600" : "text-red-500"}`}>
            {TEXTO_STATUS[statusSala]}
          </span>

          {/* Pipeline de IA */}
          <label className="flex items-center gap-1 text-xs text-gray-600">
            <Cpu size={12} />
            Transcrição:
            <select
              value={motor}
              disabled={gravando}
              onChange={(e) => escolherMotor(e.target.value as Motor)}
              className="border border-gray-300 rounded-md px-1 py-0.5"
            >
              <option value="whisper" disabled={!capacidades.whisper || !suportaGravacao}>
                Whisper (servidor){capacidades.whisper ? "" : " — indisponível"}
              </option>
              <option value="navegador" disabled={!suportaNavegador}>
                Navegador{suportaNavegador ? "" : " — indisponível"}
              </option>
            </select>
          </label>
          <span className={`text-xs ${capacidades.gemini ? "text-green-600" : "text-gray-400"}`}>
            {capacidades.gemini ? "Gemini: frases reescritas em SOV" : "Gemini desligado: vai a frase original"}
          </span>
          {capacidades.whisper && motor === "navegador" && !gravando && suportaGravacao && (
            <button onClick={() => escolherMotor("whisper")} className="text-xs font-semibold text-blue-600 underline">
              Whisper do servidor disponível: usar
            </button>
          )}
        </div>
      </div>

      {erro && <p className="mb-3 text-sm font-semibold text-red-600">{erro}</p>}

      {!LOGIN_ATIVO && statusSala === "negado" && (
        <form onSubmit={salvarCodigoProfessor} className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <KeyRound size={16} className="text-gray-500" />
          <label htmlFor="codigo-professor">O servidor pede o código do professor para transmitir:</label>
          <input
            id="codigo-professor"
            type="password"
            value={codigoProfessor}
            onChange={(e) => setCodigoProfessor(e.target.value)}
            className="rounded-md border border-gray-300 px-2 py-1"
          />
          <button type="submit" className="rounded-md bg-blue-600 px-3 py-1 font-semibold text-white">
            Conectar
          </button>
        </form>
      )}

      {whisperLento && (
        <div role="status" className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-800">
          <AlertTriangle size={16} className="shrink-0" />
          O Whisper está lento neste computador: a última fala levou {Math.round(atrasoMs / 1000)} s para virar texto.
          {suportaNavegador && (
            <>
              <button onClick={passarParaNavegador} className="rounded-md bg-amber-600 px-3 py-1 font-semibold text-white">
                Usar a transcrição do navegador
              </button>
              <span className="text-xs">É quase imediata, mas o áudio é processado pela empresa do navegador (Google ou Microsoft).</span>
            </>
          )}
        </div>
      )}

      {transcricaoFalhou && (
        <p className="mb-3 text-sm font-semibold text-red-600">
          O servidor não conseguiu transcrever o último trecho. Se continuar, veja a mensagem na janela do servidor.
        </p>
      )}

      {semSov.limite + semSov.erro > 0 && (
        <p className="mb-3 flex items-start gap-1 text-xs text-amber-700">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          {semSov.limite + semSov.erro} fala(s) foram aos alunos sem a versão em ordem de Libras (SOV)
          {semSov.limite > 0 && ` — ${semSov.limite} pelo limite de pedidos por minuto do Gemini (fale frases mais longas ou aumente o plano)`}
          {semSov.erro > 0 && ` — ${semSov.erro} por falha ou demora do Gemini`}.
        </p>
      )}

      {/* Conteudo 1 (MICROFONE) */}
      <div className="w-full h-[40%] bg-white border border-gray-200 gap-2 items-center mb-12 flex flex-col justify-center rounded-lg ">
        {podeGravar ? (
          <>
            <button onClick={() => void alternarGravacao()}>
              <div
                style={{ backgroundColor: gravando ? "red" : "blue" }}
                className="w-20 h-20 flex items-center justify-center rounded-full bg-red-600 "
              >
                <Mic className="text-white" size={30} />
              </div>
            </button>
            <h3 style={{ color: gravando ? "red" : "blue" }} className="font-bold">
              {gravando ? "Gravando — clique para parar " : aulaId ? "Aula pausada — clique para continuar" : "Clique para iniciar a aula"}
            </h3>
          </>
        ) : (
          <p className="text-gray-500 px-6 text-center">
            Nenhuma transcrição disponível: o Whisper do servidor não está pronto e este navegador não reconhece voz.
            Use o Google Chrome ou o Microsoft Edge, ou escreva as anotações abaixo.
          </p>
        )}

        {aulaId && (
          <button
            onClick={() => void encerrarAula()}
            className="flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-100"
          >
            <Square size={12} />
            Encerrar aula
          </button>
        )}
      </div>

      <div
        className="w-full h-[60%] bg-white border border-gray-200 gap-2 mb-12 flex flex-col
              rounded-lg "
      >
        <div className="border-b border-gray-200 p-4 flex items-center justify-between">
          <h3 className="flex font-bold text-start ">Transcrição da Aula</h3>
          <button
            onClick={() => {
              setFalas([]);
              setParcial("");
            }}
          >
            <h4 className="font-semibold text-xs text-gray-500 flex flex-row gap-1 ">
              <Trash2 className="text-gray-500" size={15} />
              Limpar
            </h4>
          </button>
        </div>

        {/* Conteudo 2 (transcrição da aula escrita, com a versão SOV que o avatar sinaliza)*/}
        <div className="w-[100%] h-[60%] bg-white flex flex-col items-start gap-2 rounded-lg overflow-y-auto px-8 py-3 text-start">
          {falas.map((fala, indice) => (
            <div key={indice} className="text-sm">
              <p className="text-gray-700">{fala.texto}</p>
              {fala.textoSov && <p className="text-xs font-semibold text-blue-600">Libras (SOV): {fala.textoSov}</p>}
            </div>
          ))}
          {parcial && <p className="text-sm italic text-gray-400">{parcial}</p>}
          {pendentes > 0 ? (
            <p className="text-sm italic text-gray-400">Transcrevendo o que você falou...</p>
          ) : (
            gravando && !parcial && <p className="text-sm italic text-gray-400">Ouvindo... o texto aparece quando você faz uma pausa.</p>
          )}
        </div>

        {/* Escrita manual: também vai para os alunos e para o histórico */}
        <form onSubmit={enviarAnotacao} className="gap-2 flex items-center justify-between">
          <input
            value={anotacao}
            onChange={(e) => setAnotacao(e.target.value)}
            maxLength={2000}
            placeholder="Adicionar anotação manualmente..."
            className="w-full mt-6 ml-7 mb-4 px-3 py-3 bg-white border border-gray-100 shadow-md rounded-lg outline-none focus:border-blue-400"
          />
          <button
            type="submit"
            className="w-24 h-12 ml-1 mr-5 mt-2 rounded-lg text-white bg-blue-600 flex items-center justify-center"
          >
            <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}
