// Última versão do perfil e das turmas de quem está logado, para os portais abrirem se a internet cair.
// É apagada ao sair da conta (computadores compartilhados).

const PREFIXO = "librascode:copia:";

export function guardarCopia(nome: string, dados: unknown) {
  try {
    localStorage.setItem(PREFIXO + nome, JSON.stringify(dados));
  } catch {
    // sem armazenamento: só não abre sem internet
  }
}

export function lerCopia<T>(nome: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(PREFIXO + nome) ?? "null") as T | null;
  } catch {
    return null;
  }
}

export function apagarCopias() {
  try {
    for (const chave of Object.keys(localStorage)) if (chave.startsWith(PREFIXO)) localStorage.removeItem(chave);
  } catch {
    // sem armazenamento
  }
}
