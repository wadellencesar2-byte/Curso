from fastapi import FastAPI, APIRouter, HTTPException, Header, UploadFile, File, Form, Query
from fastapi.responses import Response
from fastapi.concurrency import run_in_threadpool
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
from datetime import datetime, timezone, timedelta
from pathlib import Path
from hashlib import sha256
import os
import io
import logging
import uuid
import secrets
import jwt
import mimetypes
from reportlab.lib.pagesizes import landscape, A4
from reportlab.lib.colors import HexColor
from reportlab.pdfgen import canvas as pdf_canvas
from reportlab.lib.units import mm

logging.basicConfig(level=logging.INFO,
                    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Mongo
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT
JWT_SECRET = os.environ['JWT_SECRET']
JWT_ISSUER = os.getenv('JWT_ISSUER', 'lumina-learn')
JWT_AUDIENCE = os.getenv('JWT_AUDIENCE', 'lumina-learn-client')
ACCESS_TOKEN_DAYS = int(os.getenv('ACCESS_TOKEN_DAYS', '7'))

# Local disk storage
UPLOAD_DIR = Path(os.getenv('UPLOAD_DIR', str(ROOT_DIR / 'uploads'))).resolve()
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# Password hashing (bcrypt_sha256 sidesteps bcrypt's 72-byte password truncation)
pwd_context = CryptContext(schemes=["bcrypt_sha256"], deprecated="auto")


app = FastAPI(title="Lumina Learn API")
api_router = APIRouter(prefix="/api")


# ---------- Models ----------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=200)
    name: str = Field(min_length=1, max_length=100)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class Lesson(BaseModel):
    lesson_id: str
    course_id: str
    title: str
    description: Optional[str] = ""
    order: int = 0
    duration_minutes: int = 0
    video_path: Optional[str] = None


class CourseCreateIn(BaseModel):
    title: str
    subtitle: Optional[str] = ""
    description: str = ""
    instructor_name: str = ""
    instructor_avatar: Optional[str] = None
    thumbnail_path: Optional[str] = None
    price: float = 0.0
    tags: List[str] = []
    level: str = "iniciante"


class CourseUpdateIn(BaseModel):
    title: Optional[str] = None
    subtitle: Optional[str] = None
    description: Optional[str] = None
    instructor_name: Optional[str] = None
    instructor_avatar: Optional[str] = None
    thumbnail_path: Optional[str] = None
    price: Optional[float] = None
    tags: Optional[List[str]] = None
    level: Optional[str] = None
    is_published: Optional[bool] = None


class LessonCreateIn(BaseModel):
    title: str
    description: Optional[str] = ""
    order: int = 0
    duration_minutes: int = 0
    video_path: Optional[str] = None


class LessonVideoIn(BaseModel):
    video_path: str


class LessonProgressIn(BaseModel):
    completed: bool = True


class CouponCreateIn(BaseModel):
    code: str
    discount_percent: float
    valid_days: int = 30


class CouponValidateIn(BaseModel):
    code: str
    course_id: str


# ---------- Auth helpers ----------
def _now() -> datetime:
    return datetime.now(timezone.utc)


def _token_fingerprint(jti: str) -> str:
    return sha256(jti.encode()).hexdigest()


def _make_jwt(user_id: str) -> tuple[str, str, datetime]:
    issued = _now()
    expires = issued + timedelta(days=ACCESS_TOKEN_DAYS)
    jti = secrets.token_urlsafe(32)
    payload = {"sub": user_id, "jti": jti, "iat": issued, "exp": expires,
               "iss": JWT_ISSUER, "aud": JWT_AUDIENCE}
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256"), jti, expires


def _public_user(u: dict) -> dict:
    return {"user_id": u["user_id"], "email": u["email"], "name": u["name"],
            "picture": u.get("picture"), "is_admin": bool(u.get("is_admin", False))}


async def _issue_session(user: dict) -> dict:
    token, jti, expires = _make_jwt(user["user_id"])
    await db.user_sessions.insert_one({
        "session_token": _token_fingerprint(jti),
        "user_id": user["user_id"],
        "created_at": _now(),
        "expires_at": expires,
    })
    return {"session_token": token, "expires_at": expires, "user": _public_user(user)}


async def get_current_user(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="not_authenticated")
    token = authorization.split(" ", 1)[1].strip()
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"],
                             issuer=JWT_ISSUER, audience=JWT_AUDIENCE)
        user_id = payload["sub"]
        jti = payload["jti"]
    except (jwt.InvalidTokenError, KeyError):
        raise HTTPException(status_code=401, detail="invalid_token")
    session = await db.user_sessions.find_one(
        {"session_token": _token_fingerprint(jti), "user_id": user_id},
        {"_id": 0},
    )
    if not session:
        raise HTTPException(status_code=401, detail="session_revoked")
    exp = session["expires_at"]
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < _now():
        raise HTTPException(status_code=401, detail="expired_session")
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="user_not_found")
    return user


async def require_admin(authorization: Optional[str] = Header(None)) -> dict:
    user = await get_current_user(authorization)
    if not user.get("is_admin"):
        raise HTTPException(status_code=403, detail="admin_required")
    return user


# ---------- Auth endpoints ----------
@api_router.post("/auth/register")
async def register(body: RegisterIn):
    email = str(body.email).strip().lower()
    if await db.users.find_one({"email": email}, {"_id": 0}):
        raise HTTPException(status_code=409, detail="email_already_registered")
    total = await db.users.count_documents({})
    user = {
        "user_id": f"user_{uuid.uuid4().hex[:12]}",
        "email": email,
        "name": body.name.strip(),
        "picture": None,
        "is_admin": total == 0,  # first user becomes admin
        "password_hash": pwd_context.hash(body.password),
        "created_at": _now(),
    }
    await db.users.insert_one(user)
    return await _issue_session(user)


@api_router.post("/auth/login")
async def login(body: LoginIn):
    email = str(body.email).strip().lower()
    user = await db.users.find_one({"email": email}, {"_id": 0})
    # Verify a hash even on missing user to reduce timing leaks.
    valid = pwd_context.verify(body.password, user["password_hash"]) if user else \
            pwd_context.verify(body.password, pwd_context.hash("dummy"))
    if not user or not valid:
        raise HTTPException(status_code=401, detail="invalid_credentials")
    return await _issue_session(user)


@api_router.get("/auth/me")
async def auth_me(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    return {"user": _public_user(user)}


@api_router.post("/auth/logout")
async def auth_logout(authorization: Optional[str] = Header(None)):
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ", 1)[1].strip()
        try:
            payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"],
                                 issuer=JWT_ISSUER, audience=JWT_AUDIENCE,
                                 options={"verify_exp": False})
            if payload.get("jti"):
                await db.user_sessions.delete_one(
                    {"session_token": _token_fingerprint(payload["jti"])}
                )
        except jwt.InvalidTokenError:
            pass
    return {"ok": True}


@api_router.post("/admin/promote")
async def promote_self(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    any_admin = await db.users.find_one({"is_admin": True}, {"_id": 0})
    if any_admin and any_admin["user_id"] != user["user_id"]:
        raise HTTPException(status_code=403, detail="admin_exists")
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"is_admin": True}})
    return {"ok": True}


# ---------- Local storage ----------
def _safe_upload_path(rel_path: str) -> Path:
    # Prevent path traversal - resolved path must stay inside UPLOAD_DIR.
    candidate = (UPLOAD_DIR / rel_path).resolve()
    try:
        candidate.relative_to(UPLOAD_DIR)
    except ValueError:
        raise HTTPException(status_code=400, detail="invalid_path")
    return candidate


@api_router.post("/upload")
async def upload_file(file: UploadFile = File(...), kind: str = Form("image"),
                       authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    if not user.get("is_admin"):
        raise HTTPException(status_code=403, detail="admin_required")
    data = await file.read()
    ext = (file.filename or "").split(".")[-1].lower() or ("mp4" if kind == "video" else "jpg")
    rel_path = f"{user['user_id']}/{uuid.uuid4().hex}.{ext}"
    dest = _safe_upload_path(rel_path)
    dest.parent.mkdir(parents=True, exist_ok=True)

    def _write():
        with open(dest, "wb") as f:
            f.write(data)
    await run_in_threadpool(_write)

    content_type = file.content_type or mimetypes.guess_type(dest.name)[0] or "application/octet-stream"
    await db.uploads.insert_one({
        "path": rel_path,
        "owner_id": user["user_id"],
        "kind": kind,
        "content_type": content_type,
        "size": len(data),
        "created_at": _now(),
    })
    return {"path": rel_path, "size": len(data), "content_type": content_type}


@api_router.post("/files/token")
async def create_file_token(path: str = Query(...),
                             authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    up = await db.uploads.find_one({"path": path}, {"_id": 0})
    if not up:
        raise HTTPException(status_code=404, detail="not_found")
    tok = secrets.token_urlsafe(24)
    await db.file_tokens.insert_one({
        "token": tok, "path": path, "user_id": user["user_id"],
        "expires_at": _now() + timedelta(hours=6),
    })
    return {"token": tok}


@api_router.get("/files/{path:path}")
async def serve_file(path: str, token: Optional[str] = Query(None),
                      authorization: Optional[str] = Header(None)):
    authorized = False
    if authorization and authorization.startswith("Bearer "):
        try:
            await get_current_user(authorization)
            authorized = True
        except HTTPException:
            authorized = False
    if not authorized and token:
        rec = await db.file_tokens.find_one({"token": token, "path": path}, {"_id": 0})
        if rec:
            exp = rec["expires_at"]
            if exp.tzinfo is None:
                exp = exp.replace(tzinfo=timezone.utc)
            if exp >= _now():
                authorized = True
    if not authorized:
        raise HTTPException(status_code=401, detail="not_authenticated")
    up = await db.uploads.find_one({"path": path}, {"_id": 0})
    if not up:
        raise HTTPException(status_code=404, detail="not_found")
    dest = _safe_upload_path(path)
    if not dest.exists():
        raise HTTPException(status_code=404, detail="not_found")

    def _read():
        with open(dest, "rb") as f:
            return f.read()
    content = await run_in_threadpool(_read)
    return Response(content=content, media_type=up.get("content_type", "application/octet-stream"))


# ---------- Courses ----------
async def _lesson_count(course_id: str) -> int:
    return await db.lessons.count_documents({"course_id": course_id})


async def _course_public(course: dict) -> dict:
    course["lessons_count"] = await _lesson_count(course["course_id"])
    return course


@api_router.get("/courses")
async def list_courses(tag: Optional[str] = None, q: Optional[str] = None, limit: int = 50):
    query: dict = {"is_published": True}
    if tag and tag != "Todos":
        query["tags"] = tag
    if q:
        query["$or"] = [
            {"title": {"$regex": q, "$options": "i"}},
            {"subtitle": {"$regex": q, "$options": "i"}},
            {"description": {"$regex": q, "$options": "i"}},
        ]
    cursor = db.courses.find(query, {"_id": 0}).sort("created_at", -1).limit(limit)
    courses = []
    async for c in cursor:
        courses.append(await _course_public(c))
    return {"courses": courses}


@api_router.get("/courses/tags")
async def list_tags():
    tags = await db.courses.distinct("tags", {"is_published": True})
    return {"tags": ["Todos"] + sorted([t for t in tags if t])}


@api_router.get("/courses/{course_id}")
async def get_course(course_id: str):
    c = await db.courses.find_one({"course_id": course_id}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="not_found")
    lessons = await db.lessons.find({"course_id": course_id}, {"_id": 0}).sort("order", 1).to_list(200)
    c["lessons"] = lessons
    c["lessons_count"] = len(lessons)
    return {"course": c}


@api_router.post("/courses")
async def create_course(payload: CourseCreateIn, authorization: Optional[str] = Header(None)):
    admin = await require_admin(authorization)
    course = {
        "course_id": f"course_{uuid.uuid4().hex[:12]}",
        "title": payload.title,
        "subtitle": payload.subtitle or "",
        "description": payload.description or "",
        "instructor_name": payload.instructor_name or admin["name"],
        "instructor_avatar": payload.instructor_avatar,
        "thumbnail_path": payload.thumbnail_path,
        "price": payload.price,
        "tags": payload.tags,
        "level": payload.level,
        "rating": 4.8,
        "students": 0,
        "created_by": admin["user_id"],
        "is_published": True,
        "created_at": _now(),
    }
    await db.courses.insert_one(course)
    course.pop("_id", None)
    return {"course": course}


@api_router.put("/courses/{course_id}")
async def update_course(course_id: str, payload: CourseUpdateIn,
                         authorization: Optional[str] = Header(None)):
    await require_admin(authorization)
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(status_code=400, detail="no_updates")
    r = await db.courses.update_one({"course_id": course_id}, {"$set": updates})
    if r.matched_count == 0:
        raise HTTPException(status_code=404, detail="not_found")
    c = await db.courses.find_one({"course_id": course_id}, {"_id": 0})
    return {"course": c}


@api_router.delete("/courses/{course_id}")
async def delete_course(course_id: str, authorization: Optional[str] = Header(None)):
    await require_admin(authorization)
    await db.courses.delete_one({"course_id": course_id})
    await db.lessons.delete_many({"course_id": course_id})
    return {"ok": True}


@api_router.post("/courses/{course_id}/lessons")
async def add_lesson(course_id: str, payload: LessonCreateIn,
                      authorization: Optional[str] = Header(None)):
    await require_admin(authorization)
    course = await db.courses.find_one({"course_id": course_id}, {"_id": 0})
    if not course:
        raise HTTPException(status_code=404, detail="course_not_found")
    if not payload.order:
        payload.order = (await db.lessons.count_documents({"course_id": course_id})) + 1
    lesson = {
        "lesson_id": f"lesson_{uuid.uuid4().hex[:12]}",
        "course_id": course_id,
        "title": payload.title,
        "description": payload.description or "",
        "order": payload.order,
        "duration_minutes": payload.duration_minutes,
        "video_path": payload.video_path,
        "created_at": _now(),
    }
    await db.lessons.insert_one(lesson)
    lesson.pop("_id", None)
    return {"lesson": lesson}


@api_router.post("/lessons/{lesson_id}/video")
async def set_lesson_video(lesson_id: str, payload: LessonVideoIn,
                            authorization: Optional[str] = Header(None)):
    await require_admin(authorization)
    r = await db.lessons.update_one(
        {"lesson_id": lesson_id}, {"$set": {"video_path": payload.video_path}},
    )
    if r.matched_count == 0:
        raise HTTPException(status_code=404, detail="not_found")
    lesson = await db.lessons.find_one({"lesson_id": lesson_id}, {"_id": 0})
    return {"lesson": lesson}


@api_router.delete("/lessons/{lesson_id}")
async def delete_lesson(lesson_id: str, authorization: Optional[str] = Header(None)):
    await require_admin(authorization)
    r = await db.lessons.delete_one({"lesson_id": lesson_id})
    if r.deleted_count == 0:
        raise HTTPException(status_code=404, detail="not_found")
    return {"ok": True}


# ---------- Enrollments ----------
@api_router.post("/enrollments")
async def enroll(course_id: str = Query(...), coupon_code: Optional[str] = Query(None),
                  authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    course = await db.courses.find_one({"course_id": course_id}, {"_id": 0})
    if not course:
        raise HTTPException(status_code=404, detail="course_not_found")
    existing = await db.enrollments.find_one(
        {"user_id": user["user_id"], "course_id": course_id}, {"_id": 0}
    )
    if existing:
        return {"enrollment": existing, "already": True}

    price_paid = float(course.get("price", 0))
    applied_coupon = None
    if coupon_code:
        coupon = await db.coupons.find_one({"code": coupon_code.strip().upper()}, {"_id": 0})
        if coupon and coupon.get("active", True):
            valid_until = coupon["valid_until"]
            if valid_until.tzinfo is None:
                valid_until = valid_until.replace(tzinfo=timezone.utc)
            if valid_until >= _now():
                price_paid = max(0.0, round(price_paid * (1 - coupon["discount_percent"] / 100.0), 2))
                applied_coupon = coupon["code"]

    enr = {
        "enrollment_id": f"enr_{uuid.uuid4().hex[:12]}",
        "user_id": user["user_id"],
        "course_id": course_id,
        "progress": 0.0,
        "completed_lessons": [],
        "price_paid": price_paid,
        "coupon_code": applied_coupon,
        "enrolled_at": _now(),
    }
    await db.enrollments.insert_one(enr)
    await db.courses.update_one({"course_id": course_id}, {"$inc": {"students": 1}})
    enr.pop("_id", None)
    return {"enrollment": enr, "already": False}


@api_router.get("/enrollments")
async def my_enrollments(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    enrs = await db.enrollments.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(500)
    course_ids = [e["course_id"] for e in enrs]
    courses = {}
    async for c in db.courses.find({"course_id": {"$in": course_ids}}, {"_id": 0}):
        c["lessons_count"] = await _lesson_count(c["course_id"])
        courses[c["course_id"]] = c
    result = []
    for e in enrs:
        c = courses.get(e["course_id"])
        if c:
            result.append({**e, "course": c})
    return {"enrollments": result}


@api_router.get("/enrollments/{course_id}")
async def enrollment_detail(course_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    enr = await db.enrollments.find_one(
        {"user_id": user["user_id"], "course_id": course_id}, {"_id": 0}
    )
    return {"enrollment": enr}


@api_router.post("/lessons/{lesson_id}/progress")
async def mark_progress(lesson_id: str, payload: LessonProgressIn,
                         authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    lesson = await db.lessons.find_one({"lesson_id": lesson_id}, {"_id": 0})
    if not lesson:
        raise HTTPException(status_code=404, detail="not_found")
    enr = await db.enrollments.find_one(
        {"user_id": user["user_id"], "course_id": lesson["course_id"]}, {"_id": 0}
    )
    if not enr:
        raise HTTPException(status_code=400, detail="not_enrolled")
    completed = set(enr.get("completed_lessons", []))
    if payload.completed:
        completed.add(lesson_id)
    else:
        completed.discard(lesson_id)
    total = await db.lessons.count_documents({"course_id": lesson["course_id"]})
    progress = (len(completed) / total) if total else 0.0
    await db.enrollments.update_one(
        {"enrollment_id": enr["enrollment_id"]},
        {"$set": {"completed_lessons": list(completed), "progress": progress}},
    )
    return {"progress": progress, "completed_lessons": list(completed)}


# ---------- Coupons ----------
@api_router.post("/admin/coupons")
async def create_coupon(payload: CouponCreateIn, authorization: Optional[str] = Header(None)):
    await require_admin(authorization)
    code = payload.code.strip().upper()
    if not code:
        raise HTTPException(status_code=400, detail="invalid_code")
    if not (0 < payload.discount_percent <= 100):
        raise HTTPException(status_code=400, detail="invalid_percent")
    existing = await db.coupons.find_one({"code": code}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="coupon_exists")
    doc = {
        "code": code,
        "discount_percent": float(payload.discount_percent),
        "valid_until": _now() + timedelta(days=max(1, payload.valid_days)),
        "active": True,
        "created_at": _now(),
    }
    await db.coupons.insert_one(doc)
    doc.pop("_id", None)
    return {"coupon": doc}


@api_router.get("/admin/coupons")
async def list_coupons(authorization: Optional[str] = Header(None)):
    await require_admin(authorization)
    coupons = await db.coupons.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return {"coupons": coupons}


@api_router.delete("/admin/coupons/{code}")
async def delete_coupon(code: str, authorization: Optional[str] = Header(None)):
    await require_admin(authorization)
    r = await db.coupons.delete_one({"code": code.upper()})
    if r.deleted_count == 0:
        raise HTTPException(status_code=404, detail="not_found")
    return {"ok": True}


@api_router.post("/coupons/validate")
async def validate_coupon(payload: CouponValidateIn):
    coupon = await db.coupons.find_one({"code": payload.code.strip().upper()}, {"_id": 0})
    if not coupon or not coupon.get("active", True):
        raise HTTPException(status_code=404, detail="invalid_coupon")
    valid_until = coupon["valid_until"]
    if valid_until.tzinfo is None:
        valid_until = valid_until.replace(tzinfo=timezone.utc)
    if valid_until < _now():
        raise HTTPException(status_code=400, detail="expired_coupon")
    course = await db.courses.find_one({"course_id": payload.course_id}, {"_id": 0})
    if not course:
        raise HTTPException(status_code=404, detail="course_not_found")
    original = float(course.get("price", 0))
    discount_amount = round(original * (coupon["discount_percent"] / 100.0), 2)
    final_price = max(0.0, round(original - discount_amount, 2))
    return {"coupon": coupon, "original_price": original,
            "discount_amount": discount_amount, "final_price": final_price}


# ---------- Certificate ----------
def _render_certificate_pdf(student_name: str, course_title: str,
                             instructor_name: str, issued_at: datetime,
                             cert_id: str) -> bytes:
    buf = io.BytesIO()
    page_w, page_h = landscape(A4)
    c = pdf_canvas.Canvas(buf, pagesize=landscape(A4))
    c.setFillColor(HexColor("#0D0D12"))
    c.rect(0, 0, page_w, page_h, stroke=0, fill=1)
    c.setStrokeColor(HexColor("#FF6B35"))
    c.setLineWidth(3)
    c.rect(15 * mm, 15 * mm, page_w - 30 * mm, page_h - 30 * mm, stroke=1, fill=0)
    c.setStrokeColor(HexColor("#9D4EDD"))
    c.setLineWidth(1)
    c.rect(20 * mm, 20 * mm, page_w - 40 * mm, page_h - 40 * mm, stroke=1, fill=0)
    c.setFillColor(HexColor("#FF6B35"))
    c.setFont("Helvetica-Bold", 12)
    c.drawCentredString(page_w / 2, page_h - 40 * mm, "LUMINA LEARN")
    c.setFillColor(HexColor("#F8F8F8"))
    c.setFont("Helvetica-Bold", 32)
    c.drawCentredString(page_w / 2, page_h - 60 * mm, "Certificado de Conclusão")
    c.setFillColor(HexColor("#A1A1AA"))
    c.setFont("Helvetica", 14)
    c.drawCentredString(page_w / 2, page_h - 78 * mm, "Certificamos que")
    c.setFillColor(HexColor("#F8F8F8"))
    c.setFont("Helvetica-Bold", 28)
    c.drawCentredString(page_w / 2, page_h - 100 * mm, student_name)
    c.setFillColor(HexColor("#A1A1AA"))
    c.setFont("Helvetica", 14)
    c.drawCentredString(page_w / 2, page_h - 118 * mm, "concluiu com êxito o curso")
    c.setFillColor(HexColor("#9D4EDD"))
    c.setFont("Helvetica-Bold", 22)
    c.drawCentredString(page_w / 2, page_h - 138 * mm, course_title)
    c.setFillColor(HexColor("#C2C2CC"))
    c.setFont("Helvetica", 11)
    c.drawCentredString(page_w / 2, page_h - 170 * mm, f"Emitido em {issued_at.strftime('%d/%m/%Y')}")
    if instructor_name:
        c.drawCentredString(page_w / 2, page_h - 178 * mm, f"Instrutor: {instructor_name}")
    c.setFillColor(HexColor("#4B4B63"))
    c.setFont("Helvetica", 8)
    c.drawCentredString(page_w / 2, 22 * mm, f"ID de verificação: {cert_id}")
    c.showPage()
    c.save()
    return buf.getvalue()


@api_router.get("/courses/{course_id}/certificate")
async def get_certificate(course_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    enr = await db.enrollments.find_one(
        {"user_id": user["user_id"], "course_id": course_id}, {"_id": 0}
    )
    if not enr:
        raise HTTPException(status_code=403, detail="not_enrolled")
    if (enr.get("progress") or 0) < 1.0:
        raise HTTPException(status_code=400, detail="not_completed")
    course = await db.courses.find_one({"course_id": course_id}, {"_id": 0})
    if not course:
        raise HTTPException(status_code=404, detail="course_not_found")
    cert_id = enr.get("certificate_id") or f"cert_{uuid.uuid4().hex[:12]}"
    issued_at = enr.get("certificate_issued_at") or _now()
    if not enr.get("certificate_id"):
        await db.enrollments.update_one(
            {"enrollment_id": enr["enrollment_id"]},
            {"$set": {"certificate_id": cert_id, "certificate_issued_at": issued_at}},
        )
    if issued_at.tzinfo is None:
        issued_at = issued_at.replace(tzinfo=timezone.utc)
    pdf_bytes = await run_in_threadpool(
        _render_certificate_pdf, user["name"], course["title"],
        course.get("instructor_name", ""), issued_at, cert_id,
    )
    filename = f"certificado-{course['course_id']}.pdf"
    return Response(content=pdf_bytes, media_type="application/pdf",
                    headers={"Content-Disposition": f'inline; filename="{filename}"'})


# ---------- Seed ----------
SEED_COURSES = [
    {"title": "React Native do Zero ao Avançado", "subtitle": "Construa apps mobile profissionais com Expo",
     "description": "Aprenda a construir aplicativos móveis modernos com React Native e Expo. Do básico ao deploy nas lojas.",
     "instructor_name": "Ana Souza", "instructor_avatar": "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200",
     "thumbnail_url": "https://images.unsplash.com/photo-1607799279861-4dd421887fb3?w=800",
     "price": 197.00, "tags": ["Programação", "Mobile"], "level": "iniciante", "rating": 4.9, "students": 1240},
    {"title": "UI/UX Design para Mobile", "subtitle": "Design de interfaces modernas",
     "description": "Descubra o processo completo de design de produtos digitais mobile-first.",
     "instructor_name": "Carlos Mendes", "instructor_avatar": "https://images.unsplash.com/photo-1587397845856-e6cf49176c70?w=200",
     "thumbnail_url": "https://images.unsplash.com/photo-1586717799252-bd134ad00e26?w=800",
     "price": 149.00, "tags": ["Design"], "level": "intermediário", "rating": 4.8, "students": 890},
    {"title": "Marketing Digital Estratégico", "subtitle": "Da estratégia ao ROI",
     "description": "Aprenda a criar campanhas de marketing digital que convertem.",
     "instructor_name": "Beatriz Lima", "instructor_avatar": "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200",
     "thumbnail_url": "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800",
     "price": 129.00, "tags": ["Marketing", "Negócios"], "level": "iniciante", "rating": 4.7, "students": 2100},
    {"title": "Python para Ciência de Dados", "subtitle": "Domine pandas, numpy e machine learning",
     "description": "Aprenda ciência de dados com Python do zero.",
     "instructor_name": "Pedro Alves", "instructor_avatar": "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200",
     "thumbnail_url": "https://images.unsplash.com/photo-1526379095098-d400fd0bf935?w=800",
     "price": 219.00, "tags": ["Programação", "Dados"], "level": "avançado", "rating": 4.9, "students": 1560},
    {"title": "Fotografia Mobile Profissional", "subtitle": "Fotos incríveis com seu celular",
     "description": "Aprenda técnicas de composição, iluminação e edição para mobile.",
     "instructor_name": "Julia Ramos", "instructor_avatar": "https://images.unsplash.com/photo-1544723795-3fb6469f5b39?w=200",
     "thumbnail_url": "https://images.unsplash.com/photo-1502920917128-1aa500764cbd?w=800",
     "price": 99.00, "tags": ["Fotografia", "Criativo"], "level": "iniciante", "rating": 4.6, "students": 720},
    {"title": "Finanças Pessoais Inteligentes", "subtitle": "Organize sua vida financeira",
     "description": "Curso prático para investir, poupar e prosperar.",
     "instructor_name": "Rafael Costa", "instructor_avatar": "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=200",
     "thumbnail_url": "https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=800",
     "price": 89.00, "tags": ["Finanças", "Negócios"], "level": "iniciante", "rating": 4.8, "students": 3400},
]
SEED_LESSONS = [
    {"title": "Boas-vindas ao curso", "description": "Apresentação e visão geral", "duration_minutes": 5},
    {"title": "Configurando o ambiente", "description": "Instalação e primeiros passos", "duration_minutes": 12},
    {"title": "Fundamentos essenciais", "description": "Conceitos que você precisa saber", "duration_minutes": 18},
    {"title": "Projeto prático parte 1", "description": "Mão na massa", "duration_minutes": 22},
    {"title": "Projeto prático parte 2", "description": "Finalizando o projeto", "duration_minutes": 26},
    {"title": "Próximos passos", "description": "Como continuar sua jornada", "duration_minutes": 8},
]


@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.user_sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.courses.create_index("course_id", unique=True)
    await db.lessons.create_index("lesson_id", unique=True)
    await db.enrollments.create_index([("user_id", 1), ("course_id", 1)], unique=True)
    await db.file_tokens.create_index("expires_at", expireAfterSeconds=0)
    await db.coupons.create_index("code", unique=True)

    if await db.courses.count_documents({}) == 0:
        for s in SEED_COURSES:
            cid = f"course_{uuid.uuid4().hex[:12]}"
            await db.courses.insert_one({
                "course_id": cid, "title": s["title"], "subtitle": s["subtitle"],
                "description": s["description"], "instructor_name": s["instructor_name"],
                "instructor_avatar": s["instructor_avatar"], "thumbnail_path": None,
                "thumbnail_url": s["thumbnail_url"], "price": s["price"],
                "tags": s["tags"], "level": s["level"], "rating": s["rating"],
                "students": s["students"], "created_by": None,
                "is_published": True, "created_at": _now(),
            })
            for i, l in enumerate(SEED_LESSONS):
                await db.lessons.insert_one({
                    "lesson_id": f"lesson_{uuid.uuid4().hex[:12]}",
                    "course_id": cid, "title": l["title"], "description": l["description"],
                    "order": i + 1, "duration_minutes": l["duration_minutes"],
                    "video_path": None, "created_at": _now(),
                })


app.include_router(api_router)

cors_env = os.getenv("CORS_ORIGINS", "*")
cors_origins = [o.strip() for o in cors_env.split(",")] if cors_env != "*" else ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=(cors_env != "*"),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
