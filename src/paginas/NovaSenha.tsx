import { Code2, Loader2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/contextoAuth";
import { supabase } from "../supabase/cliente";
import { portalDoPapel, traduzirErro } from "../supabase/tipos";

const campo = "w-full border border-gray-300 rounded-md px-3 py-2 outline-none focus:border-blue-500";

// Página aberta pelo link de "Esqueci minha senha" (o Supabase entra com uma sessão temporária de recuperação)
export function NovaSenha() {
  const { perfil } = useAuth();
  const navigate = useNavigate();
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [temSessao, setTemSessao] = useState<boolean | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setTemSessao(Boolean(data.session)));
    const { data } = supabase.auth.onAuthStateChange((_evento, sessao) => setTemSessao(Boolean(sessao)));
    return () => data.subscription.unsubscribe();
  }, []);

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    setErro("");
    if (senha !== confirmacao) return setErro("As duas senhas não são iguais.");
    setEnviando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setEnviando(false);
    if (error) return setErro(traduzirErro(error.message));
    setPronto(true);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md bg-white border rounded-2xl shadow-sm p-6 flex flex-col gap-5 text-start">
        <Link to="/home" className="flex items-center gap-3 self-center">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center">
            <Code2 className="text-white" size={22} />
          </div>
          <span className="text-2xl font-extrabold text-slate-800">LibrasCode</span>
        </Link>
        <h1 className="text-lg font-bold">Criar nova senha</h1>

        {pronto ? (
          <>
            <p className="text-sm font-semibold text-green-600">Senha alterada!</p>
            <button
              onClick={() => navigate(perfil ? portalDoPapel(perfil.papel) : "/entrar", { replace: true })}
              className="rounded-md bg-blue-600 py-2 font-semibold text-white hover:bg-blue-500"
            >
              Continuar
            </button>
          </>
        ) : temSessao === false ? (
          <p className="text-sm text-gray-600">
            O link expirou ou já foi usado.{" "}
            <Link to="/entrar" className="font-semibold text-blue-600 underline">
              Peça um novo em "Esqueci minha senha"
            </Link>
            .
          </p>
        ) : (
          <form onSubmit={enviar} className="flex flex-col gap-3">
            <label className="text-sm font-semibold text-gray-700">
              Nova senha
              <input required type="password" minLength={6} value={senha} onChange={(e) => setSenha(e.target.value)} className={campo} autoComplete="new-password" />
            </label>
            <label className="text-sm font-semibold text-gray-700">
              Repita a nova senha
              <input required type="password" minLength={6} value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} className={campo} autoComplete="new-password" />
            </label>
            {erro && <p className="text-sm font-semibold text-red-600">{erro}</p>}
            <button
              type="submit"
              disabled={enviando || temSessao === null}
              className="flex items-center justify-center gap-2 rounded-md bg-blue-600 py-2 font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
            >
              {enviando && <Loader2 size={16} className="animate-spin" />}
              Salvar nova senha
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
