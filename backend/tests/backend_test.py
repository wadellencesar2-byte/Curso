"""Backend API tests for Lumina Learn (course sales app).

Covers:
- Public course listing / tags / detail / filter / search
- Auth endpoints reject invalid/missing tokens
- Admin-only endpoints reject non-admin / anonymous
- /admin/promote path checks
"""
import os
import pytest
import requests

# Public URL from frontend env (used to hit the app the way users do)
BASE_URL = (
    os.environ.get("EXPO_PUBLIC_BACKEND_URL")
    or os.environ.get("EXPO_BACKEND_URL")
    or "https://course-sales-app-2.preview.emergentagent.com"
).rstrip("/")

API = f"{BASE_URL}/api"


@pytest.fixture(scope="module")
def s():
    sess = requests.Session()
    sess.headers.update({"Content-Type": "application/json"})
    return sess


# ---------- Public course endpoints ----------
class TestCoursesPublic:
    def test_list_courses_returns_seeded(self, s):
        r = s.get(f"{API}/courses", timeout=30)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "courses" in data
        courses = data["courses"]
        assert isinstance(courses, list)
        # 6 seeded courses expected
        assert len(courses) >= 6, f"Expected >=6 seeded courses, got {len(courses)}"
        c0 = courses[0]
        for k in ("course_id", "title", "tags", "price", "lessons_count", "is_published"):
            assert k in c0, f"Missing field: {k}"
        # lessons_count should be 6 for seeded courses
        assert c0["lessons_count"] == 6, f"Expected 6 lessons per seeded course, got {c0['lessons_count']}"

    def test_list_tags_starts_with_todos(self, s):
        r = s.get(f"{API}/courses/tags", timeout=30)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "tags" in data
        tags = data["tags"]
        assert isinstance(tags, list) and len(tags) > 1
        assert tags[0] == "Todos", f"First tag must be 'Todos', got {tags[0]}"
        # seeded tags include Programação
        assert "Programação" in tags

    def test_course_detail_has_lessons_array(self, s):
        r = s.get(f"{API}/courses", timeout=30)
        assert r.status_code == 200
        cid = r.json()["courses"][0]["course_id"]

        d = s.get(f"{API}/courses/{cid}", timeout=30)
        assert d.status_code == 200, d.text
        payload = d.json()
        assert "course" in payload
        c = payload["course"]
        assert c["course_id"] == cid
        assert "lessons" in c and isinstance(c["lessons"], list)
        assert len(c["lessons"]) == 6, f"Expected 6 lessons, got {len(c['lessons'])}"
        l0 = c["lessons"][0]
        for k in ("lesson_id", "course_id", "title", "order", "duration_minutes"):
            assert k in l0
        # order should be sorted ascending
        orders = [l["order"] for l in c["lessons"]]
        assert orders == sorted(orders)

    def test_course_detail_404_for_unknown(self, s):
        r = s.get(f"{API}/courses/does_not_exist_xxx", timeout=30)
        assert r.status_code == 404

    def test_filter_by_tag_programacao(self, s):
        r = s.get(f"{API}/courses", params={"tag": "Programação"}, timeout=30)
        assert r.status_code == 200, r.text
        courses = r.json()["courses"]
        assert len(courses) >= 1
        for c in courses:
            assert "Programação" in c["tags"], f"Course {c['title']} missing tag Programação"

    def test_filter_tag_todos_returns_all(self, s):
        r_all = s.get(f"{API}/courses", timeout=30).json()["courses"]
        r_todos = s.get(f"{API}/courses", params={"tag": "Todos"}, timeout=30).json()["courses"]
        assert len(r_todos) == len(r_all)

    def test_search_by_title_react(self, s):
        r = s.get(f"{API}/courses", params={"q": "react"}, timeout=30)
        assert r.status_code == 200, r.text
        courses = r.json()["courses"]
        assert len(courses) >= 1, "Expected at least one course matching 'react'"
        # Case-insensitive match on title/subtitle/description
        assert any("react" in (c.get("title") or "").lower() for c in courses)

    def test_search_no_match_returns_empty(self, s):
        r = s.get(f"{API}/courses", params={"q": "zzzz_no_such_course_zzzz"}, timeout=30)
        assert r.status_code == 200
        assert r.json()["courses"] == []


# ---------- Auth endpoints ----------
class TestAuth:
    def test_session_invalid_id_returns_401(self, s):
        r = s.post(f"{API}/auth/session", json={"session_id": "invalid_bogus_session_id"}, timeout=30)
        assert r.status_code == 401, f"Expected 401, got {r.status_code}: {r.text}"

    def test_session_missing_id_returns_422_or_400(self, s):
        r = s.post(f"{API}/auth/session", json={}, timeout=30)
        # Pydantic gives 422; explicit missing_session_id would be 400
        assert r.status_code in (400, 422), r.text

    def test_me_without_token_returns_401(self, s):
        r = requests.get(f"{API}/auth/me", timeout=30)
        assert r.status_code == 401

    def test_me_with_bad_token_returns_401(self, s):
        r = requests.get(f"{API}/auth/me", headers={"Authorization": "Bearer bogus_token_xyz"}, timeout=30)
        assert r.status_code == 401

    def test_logout_is_idempotent(self, s):
        # Without auth header should still return ok:true
        r = requests.post(f"{API}/auth/logout", timeout=30)
        assert r.status_code == 200
        assert r.json().get("ok") is True


# ---------- Auth-protected endpoints ----------
class TestProtectedEndpoints:
    def test_enroll_without_token_401(self, s):
        r = requests.post(f"{API}/enrollments", params={"course_id": "any"}, timeout=30)
        assert r.status_code == 401

    def test_my_enrollments_without_token_401(self, s):
        r = requests.get(f"{API}/enrollments", timeout=30)
        assert r.status_code == 401

    def test_lesson_progress_without_token_401(self, s):
        r = requests.post(f"{API}/lessons/xxx/progress", json={"completed": True}, timeout=30)
        assert r.status_code == 401

    def test_create_course_without_token_401(self, s):
        r = requests.post(f"{API}/courses", json={"title": "TEST_x"}, timeout=30)
        assert r.status_code in (401, 403)

    def test_update_course_without_token_401(self, s):
        r = requests.put(f"{API}/courses/any", json={"title": "TEST_x"}, timeout=30)
        assert r.status_code in (401, 403)

    def test_delete_course_without_token_401(self, s):
        r = requests.delete(f"{API}/courses/any", timeout=30)
        assert r.status_code in (401, 403)

    def test_add_lesson_without_token_401(self, s):
        r = requests.post(f"{API}/courses/any/lessons", json={"title": "TEST"}, timeout=30)
        assert r.status_code in (401, 403)

    def test_upload_without_token_401(self, s):
        # Multipart request without auth
        r = requests.post(
            f"{API}/upload",
            files={"file": ("t.jpg", b"x", "image/jpeg")},
            data={"kind": "image"},
            timeout=30,
        )
        assert r.status_code in (401, 403)

    def test_upload_with_bad_token_401(self, s):
        r = requests.post(
            f"{API}/upload",
            headers={"Authorization": "Bearer bogus"},
            files={"file": ("t.jpg", b"x", "image/jpeg")},
            data={"kind": "image"},
            timeout=30,
        )
        assert r.status_code in (401, 403)

    def test_admin_promote_without_token_401(self, s):
        r = requests.post(f"{API}/admin/promote", timeout=30)
        assert r.status_code == 401



# ---------- Iteration 2: Coupons ----------
class TestCoupons:
    def test_admin_coupons_create_without_token_401(self, s):
        r = requests.post(
            f"{API}/admin/coupons",
            json={"code": "TEST_NOAUTH", "discount_percent": 10, "valid_days": 5},
            timeout=30,
        )
        assert r.status_code in (401, 403), r.text

    def test_admin_coupons_list_without_token_401(self, s):
        r = requests.get(f"{API}/admin/coupons", timeout=30)
        assert r.status_code in (401, 403), r.text

    def test_admin_coupons_delete_without_token_401(self, s):
        r = requests.delete(f"{API}/admin/coupons/SOMECODE", timeout=30)
        assert r.status_code in (401, 403), r.text

    def test_admin_coupons_create_with_bad_token_401(self, s):
        r = requests.post(
            f"{API}/admin/coupons",
            headers={"Authorization": "Bearer bogus"},
            json={"code": "TEST_BAD", "discount_percent": 10, "valid_days": 5},
            timeout=30,
        )
        assert r.status_code in (401, 403), r.text

    def test_validate_coupon_is_public_no_auth_needed(self, s):
        # Must NOT return 401/403 (public endpoint). Unknown code → 404 invalid_coupon.
        r = requests.post(
            f"{API}/coupons/validate",
            json={"code": "DEFINITELY_NOT_A_REAL_CODE_ZZZ", "course_id": "any"},
            timeout=30,
        )
        assert r.status_code not in (401, 403), (
            f"validate must be public, got {r.status_code}: {r.text}"
        )
        assert r.status_code == 404, f"Expected 404 for unknown coupon, got {r.status_code}: {r.text}"
        body = r.json()
        # FastAPI wraps HTTPException detail
        assert body.get("detail") == "invalid_coupon", body

    def test_validate_coupon_missing_body_returns_422(self, s):
        r = requests.post(f"{API}/coupons/validate", json={}, timeout=30)
        assert r.status_code == 422, r.text


# ---------- Iteration 2: Certificate ----------
class TestCertificate:
    def test_certificate_without_token_401(self, s):
        r = requests.get(f"{API}/courses/any_course_id/certificate", timeout=30)
        assert r.status_code == 401, r.text

    def test_certificate_with_bad_token_401(self, s):
        r = requests.get(
            f"{API}/courses/any_course_id/certificate",
            headers={"Authorization": "Bearer bogus_token"},
            timeout=30,
        )
        assert r.status_code == 401, r.text
