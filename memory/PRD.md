# Lumina Learn - Product Requirements

## Vision
A Portuguese-language course marketplace (Udemy/Hotmart style) built with Expo React Native (mobile + web via react-native-web) + FastAPI + MongoDB. **Fully self-hosted** — no dependencies on the Emergent platform: JWT email/password auth and local disk file storage. Users can clone the repo and run it on any VPS or cloud service.

## Users
- **Aluno**: registers with email/password, logs in, discovers courses, enrolls (simulated), watches video lessons, tracks progress, downloads certificate on 100%.
- **Admin**: first registered account is auto-admin. Can create/edit/delete courses, add/remove lessons, upload MP4 videos + thumbnails, and manage discount coupons.

## Core Features (Implemented)
- Google Auth (Emergent managed) — mobile + web session flow with `expo-secure-store`/`localStorage`.
- Course catalog with categories (tags), search, and filters.
- Course detail with Overview / Lessons tabs, instructor bio, sticky CTA "Matricular-se".
- Simulated enrollment (no payment), student progress tracking per lesson.
- Video player using `expo-video` for MP4 lesson videos served through backend proxy.
- Admin panel: create course (with thumbnail upload), add lessons, upload MP4 per lesson, delete course/lesson.
- **Certificado em PDF (reportlab)**: gerado automaticamente quando o aluno atinge 100% de progresso; download com nome do aluno, curso, instrutor, data e ID de verificação. Botão "Baixar certificado" aparece na Biblioteca e no rodapé do curso.
- **Cupons de desconto**: admin cria cupons (código, % de desconto, dias de validade) em `/admin/coupons`. Alunos aplicam o cupom no detalhe do curso antes de se matricular; o preço com desconto é validado no backend e persistido na matrícula.
- 6 seeded courses with 6 lessons each (Programação, Design, Marketing, Dados, Fotografia, Finanças).

## Tech Stack
- Backend: FastAPI + Motor + MongoDB, `httpx` for Emergent Auth exchange, `requests` for Object Storage.
- Frontend: Expo SDK 54, expo-router, expo-image, expo-video, expo-image-picker, expo-file-system, react-native-safe-area-context.
- Design: Dark theme (#0D0D12) with Orange (#FF6B35) primary + Purple (#9D4EDD) accents.

## Integrations
- **JWT Auth (self-hosted)**: `POST /api/auth/register` + `POST /api/auth/login` return a JWT bearer session_token. Password hashed with `bcrypt_sha256`. Sessions revocable via MongoDB `user_sessions` (TTL 7 days).
- **Local disk storage**: Videos and thumbnails uploaded via `POST /api/upload`, stored under `backend/uploads/{user_id}/*`, served through `GET /api/files/{path}?token=` (short-lived token) or `Authorization: Bearer <jwt>`.
- **PDF certificates**: `reportlab` renders the certificate on demand when enrollment progress is 100%.
- **No external services** — no Google OAuth, no S3, no Emergent Object Storage.

## Business Enhancement Idea
- Add referral codes / affiliate links so each aluno can share courses and get a % of simulated revenue back as store credit — perfect fit for the Hotmart-style e-learning space and drives viral growth.
