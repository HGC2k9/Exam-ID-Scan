from fastapi import Header
from app.core.supabase_client import get_supabase_client


def get_optional_user_id(authorization: str | None = Header(default=None)) -> str | None:
    """Lấy user_id từ Supabase JWT nếu có; trả về None nếu chưa đăng nhập."""
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        return None
    sb = get_supabase_client()
    if sb is None:
        return None
    try:
        res = sb.auth.get_user(token)
        if res and res.user:
            return str(res.user.id)
    except Exception:
        return None
    return None
