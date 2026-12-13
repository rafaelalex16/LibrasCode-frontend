import { WifiOff } from "lucide-react";
import { useSyncExternalStore } from "react";

function assinar(avisar: () => void) {
  window.addEventListener("online", avisar);
  window.addEventListener("offline", avisar);
  return () => {
    window.removeEventListener("online", avisar);
    window.removeEventListener("offline", avisar);
  };
}

// Faixa no topo quando a internet cai: diz o que continua funcionando
export function AvisoSemInternet() {
  const online = useSyncExternalStore(assinar, () => navigator.onLine);
  if (online) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-2 bg-amber-500 px-3 py-1 text-xs font-semibold text-white">
      <WifiOff size={14} />
      Sem internet: a IDE e a Trilha continuam funcionando (se já foram abertas antes); o avatar, a aula ao vivo e o salvamento no
      banco voltam quando a conexão voltar.
    </div>
  );
}
