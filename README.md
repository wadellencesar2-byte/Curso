# Lumina Learn 🎓

App/site de venda de cursos em vídeo (estilo Udemy/Hotmart) construído com **Expo React Native (web + mobile)** + **FastAPI** + **MongoDB**. 100% self-hosted, sem dependências externas.

## Recursos

- Cadastro/Login com email e senha (JWT + bcrypt)
- Catálogo de cursos com busca, filtros por categoria (tags)
- Detalhe do curso com aulas em vídeo, instrutor, preço
- Matrícula simulada (sem gateway de pagamento)
- Player de vídeo MP4 para as aulas
- Progresso por aula e por curso
- Painel Admin: criar/editar/deletar cursos, adicionar aulas, upload de MP4 e imagens
- Cupons de desconto (código, % e validade em dias)
- Certificado em PDF quando o aluno conclui 100% do curso
- 6 cursos de exemplo pré-cadastrados

## Requisitos

- **Python 3.10+** (backend)
- **Node.js 18+** e **Yarn 1.22+** (frontend)
- **MongoDB 5+** rodando localmente ou em Atlas

## Como rodar localmente

### 1) Backend (FastAPI)

```bash
cd backend

# Instalar dependências
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Configurar .env (copie o .env.example ou edite o .env existente)
# IMPORTANTE: gere um JWT_SECRET forte:
#   python -c "import secrets; print(secrets.token_hex(64))"

# Rodar
uvicorn server:app --reload --host 0.0.0.0 --port 8001
```

O backend sobe em `http://localhost:8001`. Todas as rotas ficam sob `/api/*`.
Os uploads (imagens e vídeos MP4) vão para a pasta `backend/uploads/`. Faça backup dela regularmente.

### 2) Frontend (Expo React Native)

```bash
cd frontend

# Instalar dependências
yarn install

# Editar frontend/.env e apontar para o backend
# EXPO_PUBLIC_BACKEND_URL=http://localhost:8001

# Rodar como site (navegador)
yarn start --web
# ou:
yarn web
```

O site abre em `http://localhost:3000`. Para testar em celular use o app **Expo Go** e escaneie o QR code do terminal.

### 3) Primeiro acesso

- Abra o site, clique em **Criar conta** e cadastre-se
- **O primeiro usuário cadastrado vira admin automaticamente**
- Volte para a tela do Perfil → **Painel Admin** → gerencie cursos, aulas e cupons

## Estrutura do projeto

```
lumina-learn/
├── backend/
│   ├── server.py          # API FastAPI completa (auth, cursos, upload, PDF)
│   ├── requirements.txt
│   ├── .env               # MONGO_URL, JWT_SECRET, UPLOAD_DIR, etc.
│   └── uploads/           # arquivos enviados (auto-gerado)
├── frontend/
│   ├── app/               # rotas do Expo Router
│   │   ├── (tabs)/        # home, buscar, meus cursos, perfil
│   │   ├── admin/         # painel admin (cursos + cupons)
│   │   ├── course/[id].tsx
│   │   ├── lesson/[id].tsx
│   │   ├── login.tsx
│   │   └── _layout.tsx
│   ├── src/               # api client, auth context, theme, utils
│   ├── package.json
│   └── .env               # EXPO_PUBLIC_BACKEND_URL
└── README.md
```

## Endpoints principais da API

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| POST | `/api/auth/register` | — | Criar conta (primeira vira admin) |
| POST | `/api/auth/login` | — | Login (retorna `session_token`) |
| GET | `/api/auth/me` | Bearer | Dados do usuário logado |
| POST | `/api/auth/logout` | Bearer | Encerrar sessão |
| GET | `/api/courses` | — | Lista de cursos (`?tag=...&q=...`) |
| GET | `/api/courses/tags` | — | Categorias disponíveis |
| GET | `/api/courses/{id}` | — | Detalhe + aulas |
| POST | `/api/courses` | Admin | Criar curso |
| PUT | `/api/courses/{id}` | Admin | Editar curso |
| DELETE | `/api/courses/{id}` | Admin | Remover curso |
| POST | `/api/courses/{id}/lessons` | Admin | Adicionar aula |
| POST | `/api/lessons/{id}/video` | Admin | Anexar MP4 a uma aula |
| POST | `/api/upload` | Admin | Upload de arquivo (imagem/vídeo) |
| GET | `/api/files/{path}?token=` | Bearer ou token | Servir arquivo |
| POST | `/api/enrollments?course_id=&coupon_code=` | Bearer | Matricular |
| GET | `/api/enrollments` | Bearer | Meus cursos |
| POST | `/api/lessons/{id}/progress` | Bearer | Marcar aula |
| POST | `/api/coupons/validate` | — | Validar cupom |
| POST | `/api/admin/coupons` | Admin | Criar cupom |
| GET | `/api/admin/coupons` | Admin | Listar cupons |
| DELETE | `/api/admin/coupons/{code}` | Admin | Remover cupom |
| GET | `/api/courses/{id}/certificate` | Bearer | PDF do certificado (100%) |

## Deploy em produção

### Opção 1: VPS (Linux)

**Backend (com systemd):**

```bash
# Instale MongoDB, Python 3.10+, git
git clone <seu-repo>
cd lumina-learn/backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# .env de produção — gere um JWT_SECRET novo!
# JWT_SECRET=$(python -c "import secrets; print(secrets.token_hex(64))")
# MONGO_URL=mongodb://localhost:27017
# CORS_ORIGINS=https://seudominio.com

# Rode com gunicorn + uvicorn workers
pip install gunicorn
gunicorn -k uvicorn.workers.UvicornWorker server:app -b 0.0.0.0:8001 -w 2
```

Use **nginx** como reverse proxy: HTTPS via Let's Encrypt, proxy `/api/*` → `localhost:8001` e sirva o build web do frontend.

**Frontend (build estático):**

```bash
cd frontend
yarn install
# Aponte para o backend público:
echo "EXPO_PUBLIC_BACKEND_URL=https://seudominio.com" > .env
npx expo export --platform web
# Sirva o conteúdo de dist/ pelo nginx
```

### Opção 2: Serviços gerenciados

- **Backend**: Railway, Render, Fly.io (Python) — configure as variáveis de ambiente do `.env` no painel
- **Banco**: MongoDB Atlas (grátis até 512 MB)
- **Frontend web**: Vercel, Netlify, Cloudflare Pages (rodar `npx expo export --platform web` no build; publish dir = `dist/`)
- **Uploads**: no VPS ficam na pasta `uploads/`. Em serviços serverless, considere trocar para S3/Cloudinary (basta editar as funções `upload_file` e `serve_file` em `server.py`)

## Variáveis de ambiente

### `backend/.env`

| Variável | Descrição |
|----------|-----------|
| `MONGO_URL` | String de conexão MongoDB |
| `DB_NAME` | Nome do banco |
| `JWT_SECRET` | Segredo do JWT (gere com `secrets.token_hex(64)`) |
| `JWT_ISSUER` | Identificador do emissor (ex: `lumina-learn`) |
| `JWT_AUDIENCE` | Identificador do público |
| `ACCESS_TOKEN_DAYS` | Validade do login em dias (default 7) |
| `UPLOAD_DIR` | Pasta onde os arquivos são salvos |
| `CORS_ORIGINS` | Origens permitidas, separadas por vírgula (`*` só em dev) |

### `frontend/.env`

| Variável | Descrição |
|----------|-----------|
| `EXPO_PUBLIC_BACKEND_URL` | URL pública do backend (ex: `https://api.seudominio.com`) |

## Personalização

- **Cores e tema**: edite `frontend/src/theme.ts`
- **Cursos de exemplo**: edite `SEED_COURSES` em `backend/server.py` (ou apague o array para começar vazio)
- **Textos da tela de login**: `frontend/app/login.tsx`
- **Nome do app / logo**: `frontend/app/login.tsx` (texto "Lumina Learn") e `frontend/app.json`

## Segurança em produção — checklist

- [ ] Troque `JWT_SECRET` por um valor aleatório de 64+ bytes
- [ ] Configure `CORS_ORIGINS` apenas com seus domínios (nunca `*` em prod)
- [ ] Rode atrás de HTTPS (Let's Encrypt via nginx/Caddy)
- [ ] Faça backup regular da pasta `uploads/` e do MongoDB
- [ ] Limite tamanho de upload no nginx (`client_max_body_size 500M;` para vídeos)
- [ ] Considere rate limiting em `/api/auth/login` e `/api/auth/register`

## Licença

MIT — use como quiser.
