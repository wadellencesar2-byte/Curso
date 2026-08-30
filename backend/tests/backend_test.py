"""Backend API tests for Lumina Learn (self-hosted rewrite).

Covers the new JWT email/password auth, local disk storage upload/download,
and full end-to-end happy path (register admin -> create course -> upload ->
enroll -> complete lessons -> generate certificate). Also keeps regression
checks on public course endpoints and public coupon validation.
"""
import os
import uuid
import pytest
import requests

BASE_URL = (
    os.environ.get("EXPO_PUBLIC_BACKEND_URL")
    or os.environ.get("EXPO_BACKEND_URL")
    or "https://course-sales-app-2.preview.emergentagent.com"
).rstrip("/")
API = f"{BASE_URL}/api"


@pytest.fixture(scope="module")
def s():
    sess = requests.Session()
    return sess


def _rand_email(prefix="admin"):
    # Avoid reserved TLDs (.test/.invalid) which EmailStr rejects.
    return f"test_{prefix}_{uuid.uuid4().hex[:10]}@lumina-test.com"


# Module-scoped state shared across happy-path tests
STATE = {}


# ---------- Regression: public course endpoints ----------
class TestCoursesPublic:
    def test_list_courses(self, s):
        r = s.get(f"{API}/courses", timeout=30)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "courses" in data and isinstance(data["courses"], list)
        assert len(data["courses"]) >= 6
        c0 = data["courses"][0]
        for k in ("course_id", "title", "tags", "price", "lessons_count"):
            assert k in c0

    def test_list_tags_starts_with_todos(self, s):
        r = s.get(f"{API}/courses/tags", timeout=30)
        assert r.status_code == 200
        tags = r.json()["tags"]
        assert tags[0] == "Todos"
        assert len(tags) > 1

    def test_course_detail(self, s):
        cid = s.get(f"{API}/courses", timeout=30).json()["courses"][0]["course_id"]
        r = s.get(f"{API}/courses/{cid}", timeout=30)
        assert r.status_code == 200
        c = r.json()["course"]
        assert c["course_id"] == cid
        assert isinstance(c["lessons"], list) and len(c["lessons"]) >= 1

    def test_course_detail_404(self, s):
        r = s.get(f"{API}/courses/does_not_exist_zzz", timeout=30)
        assert r.status_code == 404

    def test_search_q(self, s):
        r = s.get(f"{API}/courses", params={"q": "react"}, timeout=30)
        assert r.status_code == 200


# ---------- Auth: register ----------
class TestAuthRegister:
    def test_register_first_user_becomes_admin(self, s):
        email = _rand_email("admin")
        r = s.post(f"{API}/auth/register",
                   json={"email": email, "password": "secret123", "name": "Admin User"},
                   timeout=30)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "session_token" in body and body["session_token"]
        assert body["user"]["email"] == email.lower()
        assert body["user"]["is_admin"] is True, "First registered user must be admin"
        STATE["admin"] = {"email": email, "password": "secret123",
                          "token": body["session_token"],
                          "user_id": body["user"]["user_id"]}

    def test_register_second_user_is_not_admin(self, s):
        email = _rand_email("student")
        r = s.post(f"{API}/auth/register",
                   json={"email": email, "password": "secret123", "name": "Student A"},
                   timeout=30)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["user"]["is_admin"] is False
        STATE["student"] = {"email": email, "password": "secret123",
                            "token": body["session_token"],
                            "user_id": body["user"]["user_id"]}

    def test_register_duplicate_email_409(self, s):
        admin = STATE["admin"]
        r = s.post(f"{API}/auth/register",
                   json={"email": admin["email"], "password": "secret123", "name": "Dup"},
                   timeout=30)
        assert r.status_code == 409, r.text
        assert r.json().get("detail") == "email_already_registered"

    def test_register_short_password_422(self, s):
        r = s.post(f"{API}/auth/register",
                   json={"email": _rand_email("x"), "password": "abc", "name": "X"},
                   timeout=30)
        assert r.status_code == 422, r.text

    def test_register_invalid_email_422(self, s):
        r = s.post(f"{API}/auth/register",
                   json={"email": "not-an-email", "password": "secret123", "name": "X"},
                   timeout=30)
        assert r.status_code == 422, r.text


# ---------- Auth: login / me / logout ----------
class TestAuthLoginMeLogout:
    def test_login_success(self, s):
        admin = STATE["admin"]
        r = s.post(f"{API}/auth/login",
                   json={"email": admin["email"], "password": admin["password"]},
                   timeout=30)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["session_token"]
        assert body["user"]["is_admin"] is True

    def test_login_wrong_password_401(self, s):
        admin = STATE["admin"]
        r = s.post(f"{API}/auth/login",
                   json={"email": admin["email"], "password": "WRONG_pass_9"},
                   timeout=30)
        assert r.status_code == 401
        assert r.json().get("detail") == "invalid_credentials"

    def test_login_unknown_email_401(self, s):
        r = s.post(f"{API}/auth/login",
                   json={"email": "nobody_xyz@lumina-test.com", "password": "whatever"},
                   timeout=30)
        assert r.status_code == 401
        assert r.json().get("detail") == "invalid_credentials"

    def test_me_without_token_401(self, s):
        r = requests.get(f"{API}/auth/me", timeout=30)
        assert r.status_code == 401

    def test_me_with_bad_token_401(self, s):
        r = requests.get(f"{API}/auth/me",
                         headers={"Authorization": "Bearer not.a.jwt"}, timeout=30)
        assert r.status_code == 401

    def test_me_with_malformed_header_401(self, s):
        r = requests.get(f"{API}/auth/me",
                         headers={"Authorization": STATE["admin"]["token"]}, timeout=30)
        assert r.status_code == 401  # missing 'Bearer '

    def test_me_with_valid_token_returns_user(self, s):
        admin = STATE["admin"]
        r = requests.get(f"{API}/auth/me",
                         headers={"Authorization": f"Bearer {admin['token']}"}, timeout=30)
        assert r.status_code == 200, r.text
        u = r.json()["user"]
        assert u["email"] == admin["email"].lower()
        assert u["is_admin"] is True

    def test_logout_invalidates_token(self, s):
        # Login a fresh session for the student, then log it out and check.
        st = STATE["student"]
        r = s.post(f"{API}/auth/login",
                   json={"email": st["email"], "password": st["password"]}, timeout=30)
        assert r.status_code == 200
        tok = r.json()["session_token"]
        # /me works
        assert requests.get(f"{API}/auth/me",
                            headers={"Authorization": f"Bearer {tok}"}, timeout=30
                            ).status_code == 200
        # logout
        lo = requests.post(f"{API}/auth/logout",
                            headers={"Authorization": f"Bearer {tok}"}, timeout=30)
        assert lo.status_code == 200 and lo.json().get("ok") is True
        # /me now fails
        r2 = requests.get(f"{API}/auth/me",
                          headers={"Authorization": f"Bearer {tok}"}, timeout=30)
        assert r2.status_code == 401

    def test_logout_without_token_still_ok(self, s):
        r = requests.post(f"{API}/auth/logout", timeout=30)
        assert r.status_code == 200 and r.json().get("ok") is True


# ---------- Uploads / file serving ----------
class TestUploadDownload:
    def test_upload_without_token_401(self):
        r = requests.post(f"{API}/upload",
                          files={"file": ("t.jpg", b"x", "image/jpeg")},
                          data={"kind": "image"}, timeout=30)
        assert r.status_code in (401, 403)

    def test_upload_as_non_admin_403(self):
        tok = STATE["student"]["token"]
        r = requests.post(f"{API}/upload",
                          headers={"Authorization": f"Bearer {tok}"},
                          files={"file": ("t.jpg", b"x", "image/jpeg")},
                          data={"kind": "image"}, timeout=30)
        assert r.status_code == 403, r.text
        assert r.json().get("detail") == "admin_required"

    def test_admin_upload_success(self):
        tok = STATE["admin"]["token"]
        blob = b"\x89PNG-fake-bytes-1234567890"
        r = requests.post(f"{API}/upload",
                          headers={"Authorization": f"Bearer {tok}"},
                          files={"file": ("thumb.png", blob, "image/png")},
                          data={"kind": "image"}, timeout=30)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "path" in body and body["path"].startswith("uploads/")
        assert body["size"] == len(blob)
        assert body["content_type"].startswith("image/")
        STATE["upload_path"] = body["path"]
        STATE["upload_bytes"] = blob

    def test_get_file_without_auth_401(self):
        path = STATE["upload_path"]
        r = requests.get(f"{API}/files/{path}", timeout=30)
        assert r.status_code == 401

    def test_get_file_with_bearer_serves_content(self):
        path = STATE["upload_path"]
        tok = STATE["admin"]["token"]
        r = requests.get(f"{API}/files/{path}",
                         headers={"Authorization": f"Bearer {tok}"}, timeout=30)
        assert r.status_code == 200, r.text
        assert r.content == STATE["upload_bytes"]

    def test_get_file_with_short_lived_token(self):
        # /files/token issues a query token that also works.
        path = STATE["upload_path"]
        adm = STATE["admin"]["token"]
        t = requests.post(f"{API}/files/token", params={"path": path},
                          headers={"Authorization": f"Bearer {adm}"}, timeout=30)
        assert t.status_code == 200, t.text
        qtok = t.json()["token"]
        r = requests.get(f"{API}/files/{path}", params={"token": qtok}, timeout=30)
        assert r.status_code == 200 and r.content == STATE["upload_bytes"]

    def test_upload_path_traversal_protected(self):
        # POST /api/upload cannot receive a user-controlled path (server
        # generates it), so traversal is inherently impossible there.
        # For GET /api/files/{path}, exercise a traversal attempt using
        # url-encoded dots so requests won't normalise the path before send.
        adm = STATE["admin"]["token"]
        traversal = "%2E%2E%2F%2E%2E%2Fetc%2Fpasswd"
        r = requests.get(f"{API}/files/{traversal}",
                         headers={"Authorization": f"Bearer {adm}"}, timeout=30,
                         allow_redirects=False)
        # Server must not serve /etc/passwd. Acceptable: 400 invalid_path or 404 not_found.
        assert r.status_code in (400, 404), f"unexpected {r.status_code}: {r.text[:200]}"
        assert b"root:" not in r.content, "Path traversal LEAKED /etc/passwd content"


# ---------- Full happy path: course -> lesson -> enroll -> progress -> certificate ----------
class TestFullFlow:
    def test_admin_creates_course(self):
        tok = STATE["admin"]["token"]
        thumb = STATE.get("upload_path")
        payload = {
            "title": "TEST_E2E Curso", "subtitle": "e2e",
            "description": "Curso de teste E2E",
            "instructor_name": "Prof E2E", "thumbnail_path": thumb,
            "price": 100.0, "tags": ["TEST"], "level": "iniciante",
        }
        r = requests.post(f"{API}/courses", json=payload,
                          headers={"Authorization": f"Bearer {tok}"}, timeout=30)
        assert r.status_code == 200, r.text
        c = r.json()["course"]
        assert c["title"] == payload["title"] and c["price"] == 100.0
        STATE["course_id"] = c["course_id"]

    def test_admin_adds_lessons(self):
        tok = STATE["admin"]["token"]
        cid = STATE["course_id"]
        lessons = []
        for i, title in enumerate(["L1", "L2"], start=1):
            r = requests.post(f"{API}/courses/{cid}/lessons",
                              json={"title": title, "duration_minutes": 5, "order": i},
                              headers={"Authorization": f"Bearer {tok}"}, timeout=30)
            assert r.status_code == 200, r.text
            lessons.append(r.json()["lesson"]["lesson_id"])
        STATE["lesson_ids"] = lessons

    def test_admin_creates_coupon(self):
        tok = STATE["admin"]["token"]
        code = f"TEST{uuid.uuid4().hex[:6].upper()}"
        r = requests.post(f"{API}/admin/coupons",
                          json={"code": code, "discount_percent": 25, "valid_days": 30},
                          headers={"Authorization": f"Bearer {tok}"}, timeout=30)
        assert r.status_code == 200, r.text
        STATE["coupon_code"] = code

    def test_validate_coupon_public(self):
        cid = STATE["course_id"]
        code = STATE["coupon_code"]
        r = requests.post(f"{API}/coupons/validate",
                          json={"code": code, "course_id": cid}, timeout=30)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["original_price"] == 100.0
        assert body["discount_amount"] == 25.0
        assert body["final_price"] == 75.0

    def test_validate_unknown_coupon_404(self):
        cid = STATE["course_id"]
        r = requests.post(f"{API}/coupons/validate",
                          json={"code": "NOPE_ZZZ_999", "course_id": cid}, timeout=30)
        assert r.status_code == 404
        assert r.json().get("detail") == "invalid_coupon"

    def test_student_enrolls_with_coupon(self):
        # Fresh student token
        st = STATE["student"]
        r = requests.post(f"{API}/auth/login",
                          json={"email": st["email"], "password": st["password"]},
                          timeout=30)
        assert r.status_code == 200
        STATE["student"]["token"] = r.json()["session_token"]

        tok = STATE["student"]["token"]
        cid = STATE["course_id"]
        code = STATE["coupon_code"]
        r = requests.post(f"{API}/enrollments",
                          params={"course_id": cid, "coupon_code": code},
                          headers={"Authorization": f"Bearer {tok}"}, timeout=30)
        assert r.status_code == 200, r.text
        e = r.json()["enrollment"]
        assert e["course_id"] == cid
        assert e["price_paid"] == 75.0
        assert e["coupon_code"] == code

    def test_get_my_enrollments(self):
        tok = STATE["student"]["token"]
        r = requests.get(f"{API}/enrollments",
                         headers={"Authorization": f"Bearer {tok}"}, timeout=30)
        assert r.status_code == 200
        enrs = r.json()["enrollments"]
        assert any(e["course_id"] == STATE["course_id"] for e in enrs)

    def test_certificate_not_completed_400(self):
        tok = STATE["student"]["token"]
        cid = STATE["course_id"]
        r = requests.get(f"{API}/courses/{cid}/certificate",
                         headers={"Authorization": f"Bearer {tok}"}, timeout=30)
        assert r.status_code == 400, r.text
        assert r.json().get("detail") == "not_completed"

    def test_mark_all_lessons_complete(self):
        tok = STATE["student"]["token"]
        for lid in STATE["lesson_ids"]:
            r = requests.post(f"{API}/lessons/{lid}/progress",
                              json={"completed": True},
                              headers={"Authorization": f"Bearer {tok}"}, timeout=30)
            assert r.status_code == 200, r.text
        # verify progress = 1.0
        cid = STATE["course_id"]
        r = requests.get(f"{API}/enrollments/{cid}",
                         headers={"Authorization": f"Bearer {tok}"}, timeout=30)
        assert r.status_code == 200
        assert r.json()["enrollment"]["progress"] == 1.0

    def test_certificate_pdf_generated(self):
        tok = STATE["student"]["token"]
        cid = STATE["course_id"]
        r = requests.get(f"{API}/courses/{cid}/certificate",
                         headers={"Authorization": f"Bearer {tok}"}, timeout=30)
        assert r.status_code == 200, r.text
        assert r.headers.get("content-type", "").startswith("application/pdf")
        assert r.content.startswith(b"%PDF")

    def test_certificate_without_auth_401(self):
        cid = STATE["course_id"]
        r = requests.get(f"{API}/courses/{cid}/certificate", timeout=30)
        assert r.status_code == 401

    def test_cleanup_delete_course(self):
        tok = STATE["admin"]["token"]
        cid = STATE["course_id"]
        r = requests.delete(f"{API}/courses/{cid}",
                            headers={"Authorization": f"Bearer {tok}"}, timeout=30)
        assert r.status_code == 200
        # coupon cleanup
        code = STATE.get("coupon_code")
        if code:
            requests.delete(f"{API}/admin/coupons/{code}",
                             headers={"Authorization": f"Bearer {tok}"}, timeout=30)


# ---------- Coupon guards (auth) ----------
class TestCouponGuards:
    def test_admin_coupons_list_no_auth_401(self):
        r = requests.get(f"{API}/admin/coupons", timeout=30)
        assert r.status_code in (401, 403)

    def test_admin_coupons_create_no_auth_401(self):
        r = requests.post(f"{API}/admin/coupons",
                          json={"code": "X", "discount_percent": 10, "valid_days": 5},
                          timeout=30)
        assert r.status_code in (401, 403)

    def test_admin_coupons_create_as_student_403(self):
        tok = STATE["student"]["token"]
        r = requests.post(f"{API}/admin/coupons",
                          json={"code": "STUDENT_X", "discount_percent": 10, "valid_days": 5},
                          headers={"Authorization": f"Bearer {tok}"}, timeout=30)
        assert r.status_code == 403

    def test_validate_coupon_public_missing_body_422(self):
        r = requests.post(f"{API}/coupons/validate", json={}, timeout=30)
        assert r.status_code == 422


# ---------- Protected endpoint guards ----------
class TestProtectedGuards:
    def test_enroll_without_token_401(self):
        r = requests.post(f"{API}/enrollments", params={"course_id": "any"}, timeout=30)
        assert r.status_code == 401

    def test_my_enrollments_without_token_401(self):
        r = requests.get(f"{API}/enrollments", timeout=30)
        assert r.status_code == 401

    def test_progress_without_token_401(self):
        r = requests.post(f"{API}/lessons/xxx/progress", json={"completed": True}, timeout=30)
        assert r.status_code == 401

    def test_create_course_as_student_403(self):
        tok = STATE["student"]["token"]
        r = requests.post(f"{API}/courses", json={"title": "TEST_X"},
                          headers={"Authorization": f"Bearer {tok}"}, timeout=30)
        assert r.status_code == 403

    def test_admin_promote_when_admin_exists_403(self):
        tok = STATE["student"]["token"]
        r = requests.post(f"{API}/admin/promote",
                          headers={"Authorization": f"Bearer {tok}"}, timeout=30)
        assert r.status_code == 403
