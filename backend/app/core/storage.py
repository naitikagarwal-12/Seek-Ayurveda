import asyncio
from dataclasses import dataclass
from io import BytesIO
from urllib.parse import urlparse
import cloudinary
import cloudinary.uploader
from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageFilter, ImageOps, ImageStat, UnidentifiedImageError
from app.core.config import settings

MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB
MAX_IMAGE_DIM = 1600
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "MPO"}
BLUR_VARIANCE_THRESHOLD = 18.0

_cloudinary_configured = False


@dataclass
class ProcessedImage:
    webp_bytes: bytes
    width: int
    height: int
    sharpness_score: float
    is_blurry: bool


def _ensure_cloudinary_configured() -> bool:
    global _cloudinary_configured
    if _cloudinary_configured:
        return True
    if not settings.CLOUDINARY_URL:
        return False

    parsed = urlparse(settings.CLOUDINARY_URL)
    if parsed.scheme != "cloudinary" or not parsed.hostname or not parsed.username or not parsed.password:
        return False

    cloudinary.config(
        cloud_name=parsed.hostname,
        api_key=parsed.username,
        api_secret=parsed.password,
        secure=True,
    )
    _cloudinary_configured = True
    return True


def _compute_sharpness(img: Image.Image) -> float:
    gray = img.convert("L")
    gray.thumbnail((800, 800), Image.Resampling.BILINEAR)
    laplacian = ImageFilter.Kernel(
        size=(3, 3),
        kernel=[0, 1, 0, 1, -4, 1, 0, 1, 0],
        scale=1,
        offset=128,
    )
    edges = gray.filter(laplacian)
    return round(float(ImageStat.Stat(edges).var[0]), 2)


def _process_image_bytes(raw_bytes: bytes) -> ProcessedImage:
    if not raw_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded image file is empty.")
    if len(raw_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Image exceeds the 8 MB maximum file size.",
        )

    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            if img.format not in ALLOWED_FORMATS:
                raise HTTPException(
                    status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                    detail="Unsupported image format. Please upload JPEG, PNG, or WebP.",
                )
            img = ImageOps.exif_transpose(img)
            rgb = img.convert("RGB")
            rgb.thumbnail((MAX_IMAGE_DIM, MAX_IMAGE_DIM), Image.Resampling.LANCZOS)

            sharpness = _compute_sharpness(rgb)
            width, height = rgb.size

            out = BytesIO()
            rgb.save(out, format="WEBP", quality=82, method=4)
            return ProcessedImage(
                webp_bytes=out.getvalue(),
                width=width,
                height=height,
                sharpness_score=sharpness,
                is_blurry=sharpness < BLUR_VARIANCE_THRESHOLD,
            )
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or corrupted image file.",
        )


async def process_upload_image(upload: UploadFile) -> ProcessedImage:
    raw_bytes = await upload.read()
    return await asyncio.to_thread(_process_image_bytes, raw_bytes)


def _upload_sync(webp_bytes: bytes, folder: str) -> str | None:
    if not _ensure_cloudinary_configured():
        return None
    try:
        result = cloudinary.uploader.upload(
            BytesIO(webp_bytes),
            folder=folder,
            resource_type="image",
            format="webp",
            unique_filename=True,
        )
        return result.get("secure_url")
    except Exception:
        return None


async def upload_webp_to_cloudinary(webp_bytes: bytes, folder: str = "seekayurveda/scans") -> str | None:
    return await asyncio.to_thread(_upload_sync, webp_bytes, folder)