"""Generate monochrome geometric OFFLY brand assets and Windows/Tauri icons."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ICONS_DIR = ROOT / "src-tauri" / "icons"
ASSETS_DIR = ROOT / "assets"
PUBLIC_DIR = ROOT / "public"

ICONS_DIR.mkdir(parents=True, exist_ok=True)
ASSETS_DIR.mkdir(parents=True, exist_ok=True)
PUBLIC_DIR.mkdir(parents=True, exist_ok=True)


def draw_mark(size: int, bg_color=(9, 9, 9, 255), fg_color=(255, 255, 255, 255), rounded=True) -> Image.Image:
    """Render the OFFLY geometric mark: an architectural off-center cut square / O-monogram."""
    scale = 4
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    if rounded:
        radius = int(s * 0.22)
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=radius, fill=bg_color)
        # Subtle inner hairline border for dark mode contrast
        border_w = max(2, int(s * 0.015))
        d.rounded_rectangle(
            [border_w // 2, border_w // 2, s - 1 - border_w // 2, s - 1 - border_w // 2],
            radius=radius,
            outline=(51, 51, 51, 255),
            width=border_w,
        )
    else:
        d.rectangle([0, 0, s - 1, s - 1], fill=bg_color)

    # Outer geometric ring (clean square-circle super-minimal architectural "O")
    pad = int(s * 0.22)
    outer_r = int(s * 0.14)
    thickness = int(s * 0.115)
    d.rounded_rectangle([pad, pad, s - pad, s - pad], radius=outer_r, outline=fg_color, width=thickness)

    # Minimal diagonal / horizontal precision cut on top-right corner ("OFF" switch / precision sheet notch)
    bar_h = int(s * 0.085)
    bar_w = int(s * 0.24)
    cx = s // 2
    cy = s // 2
    d.rounded_rectangle(
        [cx - bar_w // 2, cy - bar_h // 2, cx + bar_w // 2, cy + bar_h // 2],
        radius=bar_h // 2,
        fill=fg_color,
    )

    return img.resize((size, size), Image.Resampling.LANCZOS)


def generate_icons():
    # Core Tauri PNG sizes
    sizes = {
        "32x32.png": 32,
        "128x128.png": 128,
        "128x128@2x.png": 256,
        "icon.png": 512,
        "StoreLogo.png": 50,
        "Square30x30Logo.png": 30,
        "Square44x44Logo.png": 44,
        "Square71x71Logo.png": 71,
        "Square89x89Logo.png": 89,
        "Square107x107Logo.png": 107,
        "Square142x142Logo.png": 142,
        "Square150x150Logo.png": 150,
        "Square284x284Logo.png": 284,
        "Square310x310Logo.png": 310,
    }
    for name, sz in sizes.items():
        draw_mark(sz).save(ICONS_DIR / name, format="PNG")

    # Multi-resolution Windows ICO
    base_icon = draw_mark(512)
    base_icon.save(
        ICONS_DIR / "icon.ico",
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )

    # Public favicon & splash icon
    draw_mark(64).save(PUBLIC_DIR / "favicon.png", format="PNG")
    draw_mark(512).save(ASSETS_DIR / "offly-icon-dark.png", format="PNG")
    draw_mark(512, bg_color=(255, 255, 255, 255), fg_color=(9, 9, 9, 255)).save(
        ASSETS_DIR / "offly-icon-light.png", format="PNG"
    )

    # Clean vector SVG logo
    svg_logo = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none">
  <rect width="256" height="256" rx="56" fill="#090909"/>
  <rect x="2" y="2" width="252" height="252" rx="54" stroke="#333333" stroke-width="4"/>
  <rect x="58" y="58" width="140" height="140" rx="34" stroke="#FFFFFF" stroke-width="26"/>
  <rect x="98" y="117" width="60" height="22" rx="11" fill="#FFFFFF"/>
</svg>
"""
    (ASSETS_DIR / "offly-logo.svg").write_text(svg_logo, encoding="utf-8")
    (PUBLIC_DIR / "offly-logo.svg").write_text(svg_logo, encoding="utf-8")


def load_font(size: int, bold: bool = False):
    candidates = (
        [
            "C:/Windows/Fonts/segoeuib.ttf",
            "C:/Windows/Fonts/arialbd.ttf",
            "C:/Windows/Fonts/calibrib.ttf",
        ]
        if bold
        else [
            "C:/Windows/Fonts/segoeui.ttf",
            "C:/Windows/Fonts/arial.ttf",
            "C:/Windows/Fonts/calibri.ttf",
        ]
    )
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def generate_banner():
    w, h = 1280, 420
    img = Image.new("RGBA", (w, h), (9, 9, 9, 255))
    d = ImageDraw.Draw(img)

    # Subtle architectural grid lines
    for x in range(0, w, 64):
        d.line([(x, 0), (x, h)], fill=(20, 20, 20, 255), width=1)
    for y in range(0, h, 64):
        d.line([(0, y), (w, y)], fill=(20, 20, 20, 255), width=1)

    # Outer hairline frame
    d.rounded_rectangle([24, 24, w - 24, h - 24], radius=16, outline=(38, 38, 38, 255), width=2)

    # Logo mark centered left of title
    mark = draw_mark(116, bg_color=(23, 23, 23, 255), fg_color=(255, 255, 255, 255))
    img.alpha_composite(mark, (w // 2 - 220, 108))

    title_font = load_font(86, bold=True)
    tag_font = load_font(28, bold=False)
    sub_font = load_font(18, bold=False)

    d.text((w // 2 - 80, 114), "OFFLY", font=title_font, fill=(255, 255, 255, 255))
    d.text((w // 2 - 155, 244), "Less noise. More work.", font=tag_font, fill=(163, 163, 163, 255))
    d.text(
        (w // 2 - 252, 300),
        "OFFLINE-FIRST DESKTOP PRODUCTIVITY SUITE  ·  WORD  ·  SHEETS  ·  PDF",
        font=sub_font,
        fill=(115, 115, 115, 255),
    )

    img.convert("RGB").save(ASSETS_DIR / "readme-banner.png", format="PNG")

    # Social preview 1280x640
    sp = Image.new("RGBA", (1280, 640), (9, 9, 9, 255))
    sd = ImageDraw.Draw(sp)
    for x in range(0, 1280, 64):
        sd.line([(x, 0), (x, 640)], fill=(20, 20, 20, 255), width=1)
    for y in range(0, 640, 64):
        sd.line([(0, y), (1280, y)], fill=(20, 20, 20, 255), width=1)
    sd.rounded_rectangle([32, 32, 1248, 608], radius=20, outline=(42, 42, 42, 255), width=2)
    mark_lg = draw_mark(136, bg_color=(23, 23, 23, 255), fg_color=(255, 255, 255, 255))
    sp.alpha_composite(mark_lg, (1280 // 2 - 68, 120))
    t_font = load_font(96, bold=True)
    bbox = sd.textbbox((0, 0), "OFFLY", font=t_font)
    sd.text(((1280 - (bbox[2] - bbox[0])) // 2, 286), "OFFLY", font=t_font, fill=(255, 255, 255, 255))
    tb = sd.textbbox((0, 0), "Less noise. More work.", font=load_font(32))
    sd.text(((1280 - (tb[2] - tb[0])) // 2, 408), "Less noise. More work.", font=load_font(32), fill=(163, 163, 163, 255))
    sb = sd.textbbox((0, 0), "Local-first desktop workspace · Word · Sheets · PDF · SQLite · Tauri 2", font=load_font(20))
    sd.text(
        ((1280 - (sb[2] - sb[0])) // 2, 476),
        "Local-first desktop workspace · Word · Sheets · PDF · SQLite · Tauri 2",
        font=load_font(20),
        fill=(115, 115, 115, 255),
    )
    sp.convert("RGB").save(ASSETS_DIR / "social-preview.png", format="PNG")


if __name__ == "__main__":
    generate_icons()
    generate_banner()
    print("Generated OFFLY icons and brand assets successfully.")
