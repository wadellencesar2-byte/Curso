# Lumina Learn - Product Requirements

## Vision
A Portuguese-language mobile course marketplace (Udemy/Hotmart style) built with Expo React Native + FastAPI + MongoDB. Alunos discover, enroll and watch video courses; Admins manage courses and upload MP4 videos + thumbnails.

## Users
- **Aluno**: signs in with Google, discovers, enrolls (simulated), watches video lessons, tracks progress.
- **Admin**: first Google account to log in (or promoted via `/api/admin/promote` when no admin exists). Can create/edit/delete courses, add/remove lessons, upload MP4 videos and thumbnail images via Emergent Object Storage.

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
- **Emergent Google Auth**: `POST /api/auth/session` exchanges `session_id` → `session_token`.
- **Emergent Object Storage**: Videos and images uploaded via `POST /api/upload`, served through `GET /api/files/{path}?token=`.
- **Emergent LLM Key**: used only for Object Storage init (`EMERGENT_LLM_KEY` in backend/.env).

## Business Enhancement Idea
- Add referral codes / affiliate links so each aluno can share courses and get a % of simulated revenue back as store credit — perfect fit for the Hotmart-style e-learning space and drives viral growth.
