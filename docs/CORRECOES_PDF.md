# Correções sugeridas no texto do projeto (PDF "LIBRAS CODE: WEB IDE OFICIAL")

O PDF não pode ser editado direto pelo código. Esta lista indica o que trocar no documento original (Word/Google Docs) antes da próxima versão. Cada item diz **onde**, **o que está escrito**, **o problema** e **uma sugestão de texto**.

## 1. Quadro 4: dimensionamento de mercado (TAM / SAM / SOM)

### 1.1 SAM com erro de cálculo (10 vezes maior)
- **Está:** SAM = R$ 13,4 milhões/ano (~1.200 escolas no Nordeste).
- **Problema:** 1.200 escolas × R$ 93,50/mês × 12 meses = **R$ 1.346.400/ano**.
- **Sugestão:** "SAM — Mercado Acessível: ~1.200 escolas públicas com laboratório e curso técnico em T.I. no Nordeste → **R$ 1,35 milhão/ano** (1.200 × R$ 93,50 × 12)."

### 1.2 TAM calculado com a base errada
- **Está:** TAM = R$ 112 milhões/ano, com base em "~100 mil alunos surdos".
- **Problema:** o preço é por **escola** (R$ 93,50/mês), mas a base está em **alunos**. R$ 112 milhões só fecha com 100 mil escolas (100.000 × 93,50 × 12 ≈ R$ 112,2 mi).
- **Sugestão:** escolher uma das bases e manter as três camadas coerentes:
  - por escola: "TAM: escolas de ensino médio e técnico com alunos surdos matriculados no Brasil (N escolas, Censo Escolar/INEP) × R$ 93,50 × 12"; **ou**
  - por aluno: definir um preço por aluno/ano e recalcular TAM, SAM e SOM nessa unidade.
- Os ~100 mil alunos surdos continuam úteis no texto como **tamanho do público**, não como base de receita.

### 1.3 SOM
- **Está:** R$ 22.440 a R$ 33.660/ano (20 a 30 escolas). **Correto** (20 × 93,50 × 12 = 22.440; 30 × 93,50 × 12 = 33.660). Só confirmar que o texto diz "por ano".

## 2. Seção 3.3: diferenciais
- **Está:** anuncia "quatro atributos", lista "Primeiro", "Segundo" e salta para "Quarto".
- **Problema:** falta o terceiro diferencial.
- **Sugestão** (com base no que o protótipo já faz): "**Terceiro**, a validação em uso real: a plataforma registra, com consentimento (LGPD), o tempo de correção de erros, as tentativas na Trilha e a Escala SUS, comparando turmas com e sem os recursos de Libras (grupo controle e pré-teste). Assim, os resultados podem ser medidos, e não apenas declarados."
  - Alternativa: o **glossário aberto** (termos de programação em Libras publicados sob licença CC BY 4.0 para outras escolas reutilizarem).

## 3. Whisper: local ou API paga?
- **Está:** o texto diz que o Whisper-base roda localmente em máquinas de 4 GB, mas o Quadro 5 (custos) cobra "API Whisper (OpenAI)".
- **Problema:** as duas informações se contradizem.
- **Como está no código:** o Whisper roda **localmente no servidor** (faster-whisper, modelo base, int8 na CPU). Não há custo de API para transcrição.
- **Sugestão:** no Quadro 5, trocar "API Whisper (OpenAI)" por "Servidor para transcrição (Whisper local): VPS de 4 GB de RAM, cerca de R$ X/mês" e manter o Gemini como único custo de API (plano gratuito na fase piloto, com limite de pedidos por minuto).

## 4. Cronograma
- **Está:** teste-piloto de Jun a Set/2026, começando junto com a validação do glossário (Jun a Jul/2026).
- **Problema:** o piloto deveria usar o glossário **já validado** (Fase 2 antes da Fase 3).
- **Sugestão:** validação do glossário de Jun a Jul/2026, teste-piloto de Ago a Nov/2026. Ou deixar claro que o piloto começa com os termos validados até então e incorpora os demais ao longo do semestre.
- Incluir no cronograma o **pré-teste** (linha de base da H1): 1 a 2 semanas de uso da IDE sem Libras antes do início do experimento. O sistema já suporta isso com a "data de início do experimento" de cada turma.

## 5. MVP: o que o texto afirma × o que está pronto
Atualizar a descrição do MVP para refletir o estado real. Hoje o código tem:
- Whisper (servidor), Gemini (ordem SOV) e VLibras integrados na aula ao vivo, com medição de latência (H4). Ainda **não foram testados em sala real** com microfone e chave do Gemini.
- IDE Python no navegador com erros explicados em Libras.
- Trilha gamificada com 5 módulos, correção automática e desbloqueio em ordem.
- Glossário com 213 termos (validação Prolibras **pendente**) e publicação aberta.
- Login, turmas, painel do professor, coleta para a pesquisa (grupo controle, pré-teste, SUS) com LGPD.

## 6. Referências
- O texto cita "Oliveira et al. (2020)", mas a lista traz "DE OLIVEIRA". Padronizar a entrada pela ABNT (sobrenome principal) e a citação no texto do mesmo jeito.
- Há **duas entradas para INEP 2023**: juntar em uma ou diferenciar como 2023a e 2023b, conforme o documento citado.
- **INEP 2024** e **Decreto nº 5.626/2005** estão na lista, mas não são citados no texto: citar onde cabem (o Decreto 5.626 regulamenta a Lei de Libras, por exemplo na justificativa) ou retirar da lista.
- **SoberanIA** é citada, mas não há referência: incluir a fonte.
- Sugestão de inclusão, já que o projeto usa: VLibras (Governo Federal/UFPB), Whisper (RADFORD et al., 2023, "Robust Speech Recognition via Large-Scale Weak Supervision") e a Escala SUS (BROOKE, 1996).

## 7. Detalhes de revisão
- Seção 3: falta o ponto final em "...para iniciar a tradução".
- As figuras do PDF não foram revisadas, porque apenas o texto foi analisado.

## 8. Validação humana (não é do código)
- A explicação SOV dos 213 termos precisa ser validada pela comissão (intérpretes com certificação Prolibras + especialistas em T.I.). No banco, cada termo tem `validacao = 'pendente' | 'validado'`, e o site mostra quantos já foram validados.
- O avatar VLibras sinaliza a partir do texto em português. Sinais específicos de programação que não existam no dicionário do VLibras são soletrados. Vale registrar isso como limitação no texto.
