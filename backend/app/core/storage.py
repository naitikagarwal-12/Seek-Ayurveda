import asyncio
from dataclasses import dataclass, field
from io import BytesIO
from urllib.parse import urlparse
import cloudinary
import cloudinary.uploader
from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageFilter, ImageOps, ImageStat, UnidentifiedImageError
from app.core.config import settings

MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB
MAX_IMAGE_DIM = 1600
MAX_CROP_SOURCE_DIM = 2400
MAX_CROP_DIM = 1280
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
    zoom_crops: list[tuple[str, bytes]] = field(default_factory=list)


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


def _build_zoom_crops(rgb: Image.Image) -> list[tuple[str, bytes]]:
    """Generates overlapping high-res shelf/quadrant crops so small jars, boxes, and spices stay readable."""
    w, h = rgb.size
    if max(w, h) < 900:
        return []

    source = rgb.copy()
    source.thumbnail((MAX_CROP_SOURCE_DIM, MAX_CROP_SOURCE_DIM), Image.Resampling.LANCZOS)
    sw, sh = source.size

    if sh >= sw:
        regions = [
            ("top_section", (0, 0, sw, int(sh * 0.42))),
            ("middle_section", (0, int(sh * 0.29), sw, int(sh * 0.71))),
            ("bottom_section", (0, int(sh * 0.58), sw, sh)),
        ]
    else:
        regions = [
            ("top_left", (0, 0, int(sw * 0.56), int(sh * 0.56))),
            ("top_right", (int(sw * 0.44), 0, sw, int(sh * 0.56))),
            ("bottom_left", (0, int(sh * 0.44), int(sw * 0.56), sh)),
            ("bottom_right", (int(sw * 0.44), int(sh * 0.44), sw, sh)),
        ]

    crops: list[tuple[str, bytes]] = []
    for label, box in regions:
        cropped = source.crop(box)
        cropped.thumbnail((MAX_CROP_DIM, MAX_CROP_DIM), Image.Resampling.LANCZOS)
        buf = BytesIO()
        cropped.save(buf, format="WEBP", quality=85, method=4)
        crops.append((label, buf.getvalue()))
    return crops


def _process_image_bytes(raw_bytes: bytes, include_zoom_crops: bool = False) -> ProcessedImage:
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

            zoom_crops = _build_zoom_crops(rgb) if include_zoom_crops else []

            overview = rgb.copy()
            overview.thumbnail((MAX_IMAGE_DIM, MAX_IMAGE_DIM), Image.Resampling.LANCZOS)

            sharpness = _compute_sharpness(overview)
            width, height = overview.size

            out = BytesIO()
            overview.save(out, format="WEBP", quality=82, method=4)
            return ProcessedImage(
                webp_bytes=out.getvalue(),
                width=width,
                height=height,
                sharpness_score=sharpness,
                is_blurry=sharpness < BLUR_VARIANCE_THRESHOLD,
                zoom_crops=zoom_crops,
            )
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or corrupted image file.",
        )


async def process_upload_image(
    upload: UploadFile,
    include_zoom_crops: bool = False,
) -> ProcessedImage:
    raw_bytes = await upload.read()
    return await asyncio.to_thread(_process_image_bytes, raw_bytes, include_zoom_crops)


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