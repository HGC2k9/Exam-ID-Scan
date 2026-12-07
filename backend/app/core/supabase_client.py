from functools import lru_cache
from supabase import Client, create_client
from app.core.config import settings


@lru_cache(maxsize=1)
def get_supabase_client() -> Client | None:
    """Trả về Supabase client nếu đã cấu hình URL và Key; ngược lại trả về None."""
    key = settings.supabase_service_key or settings.supabase_anon_key
    if not settings.supabase_url or not key or "your-project" in settings.supabase_url:
        return None
    return create_client(settings.supabase_url, key)
