import { Menu, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

// Menu da esquerda dos portais. Em telas grandes fica sempre aberto; em tablets e celulares
// vira uma gaveta aberta pelo botão de menu, que fecha sozinha ao trocar de tela.
export function MenuLateral({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAberto(false);
  }, [pathname]);

  useEffect(() => {
    document.body.classList.toggle("menu-aberto", aberto);
    return () => document.body.classList.remove("menu-aberto");
  }, [aberto]);

  return (
    <>
      <button
        onClick={() => setAberto(true)}
        aria-label="Abrir menu"
        className="fixed left-2 top-2 z-30 rounded-md border border-gray-200 bg-white p-2 text-blue-600 shadow-sm lg:hidden"
      >
        <Menu size={20} />
      </button>

      {aberto && <div onClick={() => setAberto(false)} className="fixed inset-0 z-40 bg-black/30 lg:hidden" aria-hidden="true" />}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col justify-between overflow-y-auto border border-l border-gray-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          aberto ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <button onClick={() => setAberto(false)} aria-label="Fechar menu" className="absolute right-2 top-2 p-1 text-gray-400 lg:hidden">
          <X size={18} />
        </button>
        {children}
      </aside>
    </>
  );
}
