# Guia de implantação do LibrasCode

Como colocar o LibrasCode para os alunos usarem de verdade: na internet ou num servidor da própria escola.

## Visão geral

| Parte | O que é | Onde roda |
| --- | --- | --- |
| Site (este repositório) | React + Vite, gera arquivos estáticos em `dist/` | Qualquer hospedagem de site estático (Vercel, Netlify, GitHub Pages com ajuste, ou um Nginx/Caddy da escola) |
| Servidor da aula (`LibrasCode-backend`) | FastAPI + WebSocket + Whisper | Um computador ou VPS com Python 3.12 ou Docker, de preferência com 4 GB de RAM ou mais |
| Banco e login | Supabase | Nuvem do Supabase (plano gratuito atende a fase piloto) |
| Avatar | VLibras (governo federal) | Servidores do VLibras: **precisa de internet** |
| Python da IDE | Pyodide, roda no navegador do aluno | Baixado da CDN jsDelivr na primeira vez; depois fica guardado no navegador |

## 1. Banco (Supabase)

1. No **SQL Editor**, rode as migrações de `LibrasCode-backend/supabase/migrations/` em ordem, **uma vez cada**. Se aparecer "já existe" (`already exists`), aquela migração já foi aplicada: passe para a próxima. Só `20261113000100` e `20261212000000` podem ser rodadas de novo sem erro.
2. Crie o código de convite de professor (senão qualquer pessoa vira professor):
   ```sql
   insert into public.configuracoes values ('codigo_convite_professor', 'TROQUE-ESTE-CODIGO');
   ```
3. Em **Authentication → URL Configuration**:
   - **Site URL**: o endereço do site (ex.: `https://librascode.exemplo.com`).
   - **Redirect URLs**: adicione `https://SEU-SITE/entrar` e `https://SEU-SITE/nova-senha` (confirmação de e-mail e "Esqueci minha senha").
4. O plano gratuito do Supabase envia poucos e-mails por hora. Para uma turma inteira se cadastrando no mesmo dia, configure um SMTP próprio em **Authentication → Emails → SMTP Settings** ou desligue a confirmação de e-mail durante a aula de cadastro.
5. Projetos gratuitos **pausam depois de 7 dias sem uso**. Antes de cada período de aulas, abra o painel do Supabase e confira se o projeto está ativo.

## 2. Servidor da aula (backend)

O microfone do professor só funciona em **https** (ou `localhost`), e um site em https só consegue abrir WebSocket seguro (**wss**). Por isso o servidor da aula precisa de um endereço com certificado.

### Opção A: VPS ou computador com endereço público + Caddy (certificado automático)

```bash
git clone https://github.com/rafaelalex16/LibrasCode-backend.git
cd LibrasCode-backend
cp .env.example .env   # preencha SUPABASE_URL, SUPABASE_ANON_KEY, LOGIN_ATIVO, ORIGENS_PERMITIDAS, GEMINI_API_KEY
docker compose up -d --build
```

`Caddyfile` (o Caddy obtém e renova o certificado sozinho e já repassa o WebSocket):

```
aula.exemplo.com {
    reverse_proxy localhost:8003
}
```

No `.env` do backend:
- `ORIGENS_PERMITIDAS=https://librascode.exemplo.com` (o endereço do site; não deixe `*` em produção).
- `LOGIN_ATIVO=true` quando o login estiver ligado no site.
- `CODIGO_PROFESSOR=...` se for usar sem login (impede que um aluno transmita no lugar do professor).

A primeira vez que o servidor sobe, o Whisper baixa o modelo (cerca de 150 MB) e leva alguns minutos para ficar pronto. O Modo Aula avisa o professor quando ele ficar disponível. O volume `modelos-whisper` do Docker guarda o modelo entre reinícios.

### Opção B: servidor dentro da escola (rede local)

Funciona se o site também for servido pela rede da escola com https. Sem certificado, o navegador bloqueia o microfone. Alternativas:
- usar um túnel com https (Cloudflare Tunnel, por exemplo) apontando para `localhost:8003`;
- ou, só para testes, abrir o Modo Aula no próprio computador do servidor (`http://localhost`, onde o microfone é permitido).

## 3. Site (frontend)

Variáveis de ambiente no momento do build (`.env` ou painel da hospedagem):

| Variável | Valor |
| --- | --- |
| `VITE_SUPABASE_URL` | URL do projeto Supabase (sem `/rest/v1/`) |
| `VITE_SUPABASE_ANON_KEY` | chave publicável (anon) do Supabase |
| `VITE_LOGIN_ATIVO` | `true` para exigir login, turmas e coleta da pesquisa |
| `VITE_WS_URL` | endereço do servidor da aula, ex.: `wss://aula.exemplo.com/librasCodeWebsocket` |

```bash
npm ci
npm run build   # gera dist/
```

- **Vercel**: importe o repositório; o `vercel.json` já faz as rotas (`/aluno/ide`, `/nova-senha`...) abrirem o site.
- **Netlify**: o arquivo `public/_redirects` faz o mesmo.
- **Nginx/Caddy próprio**: sirva `dist/` e mande toda rota desconhecida para `index.html` (no Caddy: `try_files {path} /index.html`).

## 4. Laboratório da escola

- Navegador: **Google Chrome** ou **Microsoft Edge** atualizados (a transcrição pelo navegador, usada quando o Whisper não está pronto, só existe neles).
- Computador do professor: microfone (de preferência de lapela ou headset, que reduz ruído e melhora a transcrição). Na primeira aula, permita o microfone quando o navegador pedir.
- Computadores dos alunos: antes da primeira aula, com internet, abra a IDE, **recarregue a página e execute um código**. O editor e o Python ficam guardados e, se a internet cair, a IDE e a Trilha continuam funcionando.
- **Computadores compartilhados:** com o login ligado, o progresso da Trilha e o código da IDE ficam separados por aluno. Mesmo assim, peça que cada aluno clique em **Sair** ao terminar.
- O site pode ser instalado como aplicativo (ícone de instalar na barra de endereço), o que facilita o acesso no laboratório.

## 5. O que precisa de internet

| Recurso | Sem internet |
| --- | --- |
| IDE Python e Trilha (exercícios) | Funcionam, se um código já foi executado uma vez com internet. Com login, o aluno precisa ter entrado há menos de 1 hora; o progresso fica no navegador, mas os dados da pesquisa gerados sem internet não são salvos |
| Glossário | Funciona (cópia embutida) |
| Avatar VLibras | Não funciona: a tradução é feita pelos servidores do VLibras |
| Aula ao vivo | Só funciona se o servidor da aula estiver na rede local da escola |
| Login, turmas, painel e pesquisa | Não funcionam (Supabase) |
| Gemini (reescrita em SOV) | Não funciona: vai a frase original |

O site mostra uma faixa amarela quando a internet cai, explicando o que continua funcionando.

## 6. Conferência antes da primeira aula

1. Professor entra no Modo Aula: o status deve ficar "Sala da turma conectada" e a transcrição "Whisper (servidor)".
2. Um aluno de teste entra na Aula ao Vivo da mesma turma.
3. O professor fala uma frase curta. Em poucos segundos o texto e a versão SOV devem aparecer para o aluno e o avatar deve sinalizar. A linha de latência mostra o tempo (meta: menos de 4 s).
4. Na tela Pesquisa (professor), confira se as turmas estão no grupo certo e com a data de início do experimento.
