# Impressiona 3D API

Backend Cloudflare Worker para conectar o app Android Impressiona 3D à Meshy AI sem colocar a chave Meshy dentro do APK.

## Rotas disponíveis

- `GET /health`: verifica se o Worker está ativo e se a chave foi configurada.
- `POST /api/text-to-3d`: cria uma prévia 3D a partir de texto.
- `POST /api/text-to-3d/refine`: cria a etapa de refinamento/texturização a partir de uma prévia concluída.
- `GET /api/text-to-3d/{task_id}`: consulta uma tarefa de texto.
- `POST /api/image-to-3d`: cria um modelo 3D a partir de URL HTTPS ou data URI.
- `GET /api/image-to-3d/{task_id}`: consulta uma tarefa de imagem.

## Configurar a chave Meshy

No painel Cloudflare, abra o Worker e acesse **Settings → Variables and Secrets**. Adicione:

- Nome: `MESHY_API_KEY`
- Tipo: **Secret**
- Valor: sua chave privada da Meshy

Não coloque essa chave nos arquivos do GitHub, no app Android ou em mensagens.

## Deploy pelo GitHub

1. No Cloudflare, abra **Workers & Pages → Create application → Continue with GitHub**.
2. Selecione o repositório `impressiona-3d-api.`.
3. Configure o diretório raiz como `/`.
4. Use `src/index.js` como entry point (já definido em `wrangler.toml`).
5. Salve e faça o deploy.
6. Cadastre o Secret `MESHY_API_KEY` nas configurações do Worker e faça um novo deploy se solicitado.

Depois do deploy, teste `https://SEU-WORKER.workers.dev/health`. A resposta esperada inclui `"ok":true` e `"meshyConfigured":true`.

## Segurança importante

As rotas de geração consomem créditos Meshy. Este primeiro backend é uma base de integração e ainda precisa de autenticação de usuários e limites de uso antes de ser liberado publicamente. CORS não é autenticação. Configure regras de rate limiting no Cloudflare e monitore o consumo na Meshy.

## Fluxo de geração

Texto para 3D usa duas etapas assíncronas: primeiro `preview`, depois `refine` quando a prévia estiver concluída. As respostas incluem o ID da tarefa; consulte o endpoint de status até receber `SUCCEEDED`, `FAILED` ou `CANCELED`.

Os arquivos gerados pela Meshy têm prazo de retenção limitado. Baixe e armazene os modelos necessários no app ou em armazenamento próprio.
