import { Book, ClipboardCheck, Code2, LogOut, Route, UserRound, Video } from "lucide-react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, type ReactNode } from "react";
import { sincronizarTrilha } from "../../aprendizagem/sincronizarTrilha";
import { definirDonoDoProgresso } from "../../trilha/progresso";
import { useAuth } from "../../auth/contextoAuth";
import { LOGIN_ATIVO, SALA_SEM_LOGIN } from "../../config";
import { AulaAoVivoProvider } from "../../aulaAoVivo/AulaAoVivoProvider";
import { SinaisDetectados } from "../../aulaAoVivo/SinaisDetectados";
import { LimiteDeErro } from "../../componentes/LimiteDeErro";
import { MenuLateral } from "../../componentes/MenuLateral";
import { emPreTeste, TELAS_GRUPO_CONTROLE, type ContextoPortalAluno } from "../../pesquisa/modoPesquisa";
import { SeletorTurma } from "../../turmas/SeletorTurma";
import { useTurmas } from "../../turmas/useTurmas";
import { EspacoAvatar } from "../../vlibras/EspacoAvatar";

const estiloLink = `w-full bg-blue-100 text-sm text-blue-600 flex items-center
            gap-3 px-3 py-2 rounded-md font-bold hover:bg-blue-200 transition`;

function ItemMenu({ para, icone, children }: { para: string; icone: ReactNode; children: ReactNode }) {
  return (
    <Link to={para} className={estiloLink}>
      {icone}
      {children}
    </Link>
  );
}

export default function PortalAluno() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { perfil, sair } = useAuth();
  const { turmas, turmaAtual, escolher, recarregar } = useTurmas("librascode:turmaAluno");

  // Com o login desligado todos ficam na mesma sala
  const turmaId = LOGIN_ATIVO ? turmaAtual?.id ?? null : SALA_SEM_LOGIN;
  // Grupo controle, ou qualquer turma ainda no pré-teste: IDE sem os recursos de Libras
  const semLibras = LOGIN_ATIVO && (turmaAtual?.grupo === "controle" || emPreTeste(turmaAtual?.inicioExperimento));

  // Com login, a Trilha continua de onde o aluno parou em qualquer computador
  useEffect(() => {
    if (!LOGIN_ATIVO) return;
    // Progresso guardado separado por aluno, depois completado com o que está no banco
    definirDonoDoProgresso(perfil?.id ?? null);
    if (perfil?.papel === "aluno") void sincronizarTrilha();
  }, [perfil]);

  // Esconde o botão e a janela do VLibras para o grupo controle
  useEffect(() => {
    document.body.classList.toggle("sem-libras", semLibras);
    return () => document.body.classList.remove("sem-libras");
  }, [semLibras]);

  if (semLibras && !TELAS_GRUPO_CONTROLE.includes(pathname.toLowerCase())) {
    return <Navigate to="/aluno/ide" replace />;
  }

  const sairDaConta = async () => {
    if (LOGIN_ATIVO) await sair();
    navigate("/home", { replace: true });
  };

  const contexto: ContextoPortalAluno = { semLibras };

  const layout = (
    <div className="bg-slate-100 flex flex-col md:flex-row h-screen overflow-hidden">
      <MenuLateral>
        {/* Menu de Navegação Estudante */}
        <div className="p-3 space-y-4 flex-col items-start ">
          {/* Cabeçalho */}
          <div className="flex flex-col border-1 border-b border-gray-200">
            <h2 className="text-blue-600 font-bold mt-3 ml-3 text-2xl ">
              Portal do Aluno
            </h2>
            <h6 className="text-gray-500 ml-3 text-xs pb-3">{perfil?.nome ?? "LibrasCode"}</h6>
          </div>

          {LOGIN_ATIVO && (
            <SeletorTurma
              turmas={turmas}
              turmaAtual={turmaAtual}
              escolher={escolher}
              aoEntrar={async (id) => {
                await recarregar();
                escolher(id);
              }}
            />
          )}

          {/* Items do menu  */}
          <ItemMenu para="/aluno/ide" icone={<Code2 className="text-blue-600" size={20} />}>IDE Python</ItemMenu>

          {!semLibras && (
            <>
              <ItemMenu para="/aluno/aula" icone={<Video className="text-blue-600" size={20} />}>Aula ao Vivo</ItemMenu>
              <ItemMenu para="/aluno/trilha" icone={<Route className="text-blue-600" size={20} />}>Trilha</ItemMenu>
              <ItemMenu para="/aluno/glossario" icone={<Book className="text-blue-600" size={20} />}>Glossário</ItemMenu>
            </>
          )}

          {LOGIN_ATIVO && (
            <>
              <ItemMenu para="/aluno/avaliacao" icone={<ClipboardCheck className="text-blue-600" size={20} />}>
                Avaliar o LibrasCode
              </ItemMenu>
              <ItemMenu para="/aluno/conta" icone={<UserRound className="text-blue-600" size={20} />}>Minha conta</ItemMenu>
            </>
          )}
        </div>

        {/* Botão de Sair */}
        <div className="p-3 border-t border-gray-200">
          <button
            onClick={() => void sairDaConta()}
            className="w-full bg-red-100 text-sm text-blue-600
            flex items-center gap-3 px-3 py-2 rounded-md
            font-bold hover:bg-red-200 transition"
          >
            <LogOut size={18} />
            Sair
          </button>
        </div>
      </MenuLateral>

      {/* Conteúdo Principal (em telas pequenas, o espaço do botão de menu fica livre no topo) */}
      <main className="flex-1 min-h-0 bg-slate-50 p-3 pt-14 sm:p-6 sm:pt-14 lg:pt-6 overflow-y-auto">
        <LimiteDeErro key={pathname}>
          <Outlet context={contexto} />
        </LimiteDeErro>
      </main>

      {!semLibras && (
        // Avatar: coluna da direita; em celulares, faixa embaixo da tela
        <aside className="h-[42vh] md:h-screen w-full md:w-72 xl:w-96 shrink-0 px-3 xl:px-5 pb-2 border border-gray-200 bg-white flex flex-col justify-between">
          {/* Avatar VLibras encaixado acima dos sinais detectados */}
          <EspacoAvatar />

          {/* Palavras detectadas na aula ao vivo */}
          <SinaisDetectados />
        </aside>
      )}
    </div>
  );

  // O provider mantém a aula ao vivo da turma conectada em todas as telas do aluno (o grupo controle não usa)
  return semLibras ? (
    layout
  ) : (
    <AulaAoVivoProvider key={turmaId ?? "sem-turma"} turmaId={turmaId}>
      {layout}
    </AulaAoVivoProvider>
  );
}
