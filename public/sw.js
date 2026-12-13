// Service worker do LibrasCode (PWA): permite instalar o site e abrir a interface mesmo com internet instável.
// Guarda os arquivos do próprio site, o Python (Pyodide) e o editor de código (Monaco) depois do primeiro uso: assim a IDE e a Trilha
// funcionam no laboratório mesmo se a internet cair. Supabase, VLibras e o servidor da aula sempre usam a rede.

const CACHE = "librascode-v3";
// Endereços com a versão no nome: o conteúdo nunca muda, então pode ficar guardado
const CACHE_FERRAMENTAS = "librascode-ferramentas-v1";
const PREFIXOS_FERRAMENTAS = ["https://cdn.jsdelivr.net/pyodide/v", "https://cdn.jsdelivr.net/npm/monaco-editor@"];
const ESSENCIAIS = ["/", "/manifest.webmanifest", "/icone.svg", "/icone-192.png", "/icone-512.png"];

self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ESSENCIAIS)));
  self.skipWaiting();
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((chaves) =>
        Promise.all(chaves.filter((chave) => chave !== CACHE && chave !== CACHE_FERRAMENTAS).map((chave) => caches.delete(chave))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  if (pedido.method !== "GET") return;
  const url = new URL(pedido.url);

  // Python e editor da IDE: usa a cópia guardada; na primeira vez baixa e guarda.
  // Pede pelo endereço em modo "cors" porque a resposta de um <script> comum não pode ser conferida.
  if (PREFIXOS_FERRAMENTAS.some((prefixo) => pedido.url.startsWith(prefixo))) {
    evento.respondWith(
      caches.open(CACHE_FERRAMENTAS).then((cache) =>
        cache.match(pedido.url).then(
          (guardado) =>
            guardado ||
            fetch(pedido.url, { mode: "cors", credentials: "omit" }).then((resposta) => {
              if (resposta.ok) cache.put(pedido.url, resposta.clone());
              return resposta;
            }),
        ),
      ),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Páginas: tenta a rede (versão mais nova) e usa a cópia guardada sem internet
  if (pedido.mode === "navigate") {
    evento.respondWith(
      fetch(pedido)
        .then((resposta) => {
          const copia = resposta.clone();
          caches.open(CACHE).then((cache) => cache.put("/", copia));
          return resposta;
        })
        .catch(() => caches.match("/")),
    );
    return;
  }

  // Arquivos do build (nomes com hash nunca mudam): usa a cópia guardada
  if (url.pathname.startsWith("/assets/")) {
    evento.respondWith(
      caches.match(pedido).then(
        (guardado) =>
          guardado ||
          fetch(pedido).then((resposta) => {
            const copia = resposta.clone();
            caches.open(CACHE).then((cache) => cache.put(pedido, copia));
            return resposta;
          }),
      ),
    );
  }
});
