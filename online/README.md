# Roque Online — Multiplayer de Xadrez pela Internet

Aplicação web independente para partidas privadas de xadrez pela internet com contas reais, perfis completos e servidor autoritativo (`chess.js`), sem dependências adicionais além do Node.js 22+ e dos arquivos já presentes na raiz do projeto Roque.

## Requisitos

- **Node.js 22.5+** (usa `node:http`, `node:sqlite`, `node:crypto` e `fetch` nativos).
- Arquivos raiz já existentes do Roque: `node_modules/chess.js`, `lib.js` e CSS do `@lichess-org/chessground` (servidos apenas via allowlist explícita).

## Executar localmente

Na raiz do repositório:

```bash
node online/server.cjs
```

Por padrão, o servidor sobe em `http://127.0.0.1:8787`.

- App web: `http://127.0.0.1:8787/`
- Callback Google OAuth: `http://127.0.0.1:8787/auth/google/callback`

## Executar testes de integração

```bash
node online/test.cjs
```

Os testes cobrem: allowlist de arquivos estáticos, cadastro/login com `scrypt` assíncrono, sessões `HttpOnly`/`SameSite`, proteção CSRF por origem, limite de corpo (`413`), rate limiting (`429`), criação/edição de perfil com bloqueio de SVG/spoofing e imutabilidade do rating inicial, fluxo Google OAuth (mock local sem internet, uso único e sem auto-vinculação por e-mail), salas privadas entre duas contas, bloqueio de terceiros (`403`), validação autoritativa de turnos e lances com `chess.js`, eventos SSE em tempo real, persistência SQLite após reinício, desistência, revanche com troca de cores e estatísticas pessoais (`GET /api/stats`) com isolamento de privacidade e cálculos de V/E/D e aproveitamento.

---

## Variáveis de ambiente

Nunca versione segredos reais no repositório. Configure via ambiente do servidor ou gerenciador de segredos:

| Variável | Obrigatória | Padrão | Descrição |
| --- | --- | --- | --- |
| `PORT` | Não | `8787` | Porta HTTP onde o processo Node escuta. |
| `HOST` | Não | `127.0.0.1` | Interface de bind (`127.0.0.1` atrás de proxy reverso, ou `0.0.0.0` em container). |
| `PUBLIC_URL` | Obrigatória em produção e para Google OAuth fora de loopback | *(vazio)* | URL pública completa com HTTPS, sem barra final (ex.: `https://online.seu-dominio.com`). Quando presente e válida, restringe a validação de `Origin` (CSRF) exclusivamente a ela e fixa `redirect_uri` do Google OAuth (sem derivar de `Host` arbitrário). |
| `ROQUE_ONLINE_DB` | Recomendada em produção | `online/data/roque-online.sqlite` | Caminho absoluto persistente do banco SQLite. |
| `TRUST_PROXY` | Sim, se atrás de Nginx/Caddy/LB | `0` | Defina `1` apenas quando houver proxy reverso confiável enviando `X-Forwarded-Proto` e `X-Forwarded-For`. |
| `COOKIE_SECURE` | Não | Automático via HTTPS/`PUBLIC_URL` | Força atributo `Secure` nos cookies (`1` em produção HTTPS). |
| `GOOGLE_CLIENT_ID` | Opcional | *(vazio)* | Client ID OAuth 2.0 Web do Google Cloud Console. |
| `GOOGLE_CLIENT_SECRET` | Opcional | *(vazio)* | Client Secret OAuth 2.0 Web do Google Cloud Console. |

> Se `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` não forem definidos, o login local com usuário e senha funciona normalmente e o botão do Google fica oculto. Se definidos sem `PUBLIC_URL` explícito e válido, o login com Google fica bloqueado fora de host loopback local validado (sem proxy).

---

## Configuração do Google OAuth (Web Server Flow)

1. No **Google Cloud Console**, acesse **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth**.
2. Selecione tipo **Aplicativo da Web**.
3. Em **URIs de redirecionamento autorizados**, cadastre exatamente:
   - Produção: `https://online.seu-dominio.com/auth/google/callback`
   - Desenvolvimento local (opcional): `http://127.0.0.1:8787/auth/google/callback`
4. Defina `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `PUBLIC_URL` no ambiente do servidor.

**Detalhes de segurança implementados no fluxo Google:**
- `PUBLIC_URL` explícito e válido é obrigatório para habilitar Google OAuth fora de loopback local validado (sem `TRUST_PROXY`); o servidor nunca aceita callback derivado de cabeçalho `Host` arbitrário.
- `state` aleatório de 256 bits vinculado a um cookie `HttpOnly` (`roque_oauth_nonce`) no navegador que iniciou o login.
- Prazo de expiração curto (10 minutos) e consumo atômico de **uso único** em `oauth_states`.
- Identificação exclusivamente por `sub` do endpoint `userinfo` do Google — **nunca** vincula automaticamente contas locais por e-mail.

---

## Implantação em produção com HTTPS

Execute `node online/server.cjs` atrás de um proxy reverso TLS (Caddy ou Nginx). Como as partidas usam **Server-Sent Events (SSE)** em `/api/rooms/:token/events`, é importante **desativar buffering de resposta** nessa rota.

### Exemplo com Caddy (HTTPS automático via Let's Encrypt)

```caddyfile
online.seu-dominio.com {
  encode zstd gzip
  reverse_proxy 127.0.0.1:8787 {
    flush_interval -1
  }
}
```

### Exemplo com Nginx

```nginx
server {
  listen 443 ssl http2;
  server_name online.seu-dominio.com;

  # Certificados TLS (ex.: Certbot / Let's Encrypt)
  ssl_certificate     /etc/letsencrypt/live/online.seu-dominio.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/online.seu-dominio.com/privkey.pem;

  client_max_body_size 256k;

  location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header Connection "";
    proxy_buffering off;
    proxy_read_timeout 3600s;
  }
}
```

### Exemplo de unidade `systemd`

```ini
[Unit]
Description=Roque Online Chess Server
After=network.target

[Service]
Type=simple
WorkingDirectory=/caminho/para/Roque
ExecStart=/usr/bin/node online/server.cjs
Restart=on-failure
RestartSec=3
Environment=NODE_ENV=production
Environment=HOST=127.0.0.1
Environment=PORT=8787
Environment=PUBLIC_URL=https://online.seu-dominio.com
Environment=ROQUE_ONLINE_DB=/var/lib/roque-online/roque-online.sqlite
Environment=TRUST_PROXY=1
Environment=COOKIE_SECURE=1
EnvironmentFile=-/etc/roque-online/secrets.env

[Install]
WantedBy=multi-user.target
```

Mantenha `/etc/roque-online/secrets.env` com permissão `chmod 600` (contendo apenas `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`).

---

## Persistência e backups do SQLite

- O banco usa modo **WAL** (`journal_mode = WAL`), `foreign_keys = ON` e `busy_timeout = 5000`.
- Em containers (Docker/Fly/Render/Railway), monte um **volume persistente** no diretório de `ROQUE_ONLINE_DB` (por exemplo `/data/roque-online.sqlite`).
- Para backup consistente a quente sem parar o servidor:

```bash
sqlite3 /var/lib/roque-online/roque-online.sqlite ".backup '/var/backups/roque-online-$(date +%F).sqlite'"
```

- **Processo único:** o hub SSE e o rate limiter ficam em memória no processo Node; execute 1 instância por banco SQLite.

---

## Estrutura de arquivos (`online/`)

- `online/server.cjs` — Servidor HTTP, allowlist estática, rotas de auth/OAuth/perfil/estatísticas/salas e hub SSE.
- `online/db.cjs` — Schema SQLite (`users`, `sessions`, `oauth_states`, `rooms`) e limpeza de registros expirados.
- `online/security.cjs` — Hash `scrypt` assíncrono, cookies, CSRF/Origin, limite de corpo, rate limit e validação binária de avatar.
- `online/chess-rooms.cjs` — Motor autoritativo de salas privadas usando `chess.js` da raiz.
- `online/stats.cjs` — Agregação de estatísticas pessoais (`GET /api/stats`) apenas a partir de partidas encerradas da sessão autenticada (V/E/D, aproveitamento com meio ponto por empate, desempenho por cor, motivos de término, tendências e dica proporcional à amostra).
- `online/countries.cjs` — Lista de países/nacionalidades com bandeiras.
- `online/public/` — Frontend responsivo pt-BR (`index.html`, `app.css`, `app.mjs`, `board.mjs`, `avatar.mjs`, `countries.mjs`).
- `online/test.cjs` — Suíte automatizada de testes de integração.
