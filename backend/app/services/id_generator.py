import secrets

# Bảng chữ cái loại bỏ ký tự dễ nhầm lẫn (0/O, 1/I/L)
_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"


def generate_short_id(prefix: str = "M27", length: int = 4) -> str:
    """Sinh mã ID ngắn gọn dễ đọc cho câu hỏi, ví dụ: M27-8A3F."""
    suffix = "".join(secrets.choice(_ALPHABET) for _ in range(length))
    return f"{prefix}-{suffix}"
