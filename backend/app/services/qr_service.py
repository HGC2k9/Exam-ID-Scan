import base64
from io import BytesIO
import qrcode
from app.core.config import settings


def generate_qr_base64(short_id: str) -> str:
    """Tạo ảnh QR code dạng data URL (base64 PNG) trỏ tới trang check ID."""
    target_url = f"{settings.frontend_url.rstrip('/')}/q/{short_id}"
    qr = qrcode.QRCode(version=1, box_size=8, border=3)
    qr.add_data(target_url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    buffer = BytesIO()
    img.save(buffer, format="PNG")
    encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"
