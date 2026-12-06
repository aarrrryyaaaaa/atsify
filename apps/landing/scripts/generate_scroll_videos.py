"""Generate 3 seamless, frame-matched, all-intra (-g 1) camera-flight MP4 clips
and poster stills for the Atsify scroll-world landing page.

Palette: strictly Light-Only Analogous Warm (#FBF7F0, #FFFFFF, #F5EADB,
#E4CDBA, #D94F2A, #E6833A, #F2A949, #3D2117) — zero dark backgrounds, zero
complementary blue/green/purple, zero rounded corners (only open hollow
parallelogram drafting portals, 0-radius document sheets, and Atsify Nib).
"""
import math
import os
import subprocess
from PIL import Image, ImageDraw

W, H = 1280, 720
FPS = 30
FRAMES_PER_CLIP = 90  # 3.0s per clip, -g 1 all-intra for instant scroll scrubbing

BG_CANVAS = (251, 247, 240)
BG_TINT = (245, 234, 219)
BG_HIGHLIGHT = (252, 232, 221)
SURFACE = (255, 255, 255)
HAIRLINE = (228, 205, 186)
BORDER_STRONG = (217, 138, 95)
VERMILION = (217, 79, 42)
APRICOT = (230, 131, 58)
OCHRE = (242, 169, 73)
UMBER = (61, 33, 23)


def lerp(a, b, t):
    return a + (b - a) * t


def blend(c1, c2, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(lerp(c1[i], c2[i], t)) for i in range(3))


def project(x, y, z, cam_x, cam_y, cam_z):
    dz = z - cam_z
    if dz <= 0.35:
        return None
    fov = 720.0
    # Bias focal corridor slightly right (0.64 * W) so left-side copy stays breathable
    sx = W * 0.64 + ((x - cam_x) / dz) * fov
    sy = H * 0.48 + ((y - cam_y) / dz) * fov
    return sx, sy, fov / dz


def para_pts(cx, cy, w, h, shear):
    hw, hh = w * 0.5, h * 0.5
    return [
        (cx - hw + shear, cy - hh),
        (cx + hw + shear, cy - hh),
        (cx + hw - shear, cy + hh),
        (cx - hw - shear, cy + hh),
    ]


def draw_parallelogram_solid(draw, cx, cy, w, h, shear, fill, outline=None, width=2):
    pts = para_pts(cx, cy, w, h, shear)
    draw.polygon(pts, fill=fill)
    if outline:
        draw.line(pts + [pts[0]], fill=outline, width=width)


def draw_parallelogram_portal(draw, cx, cy, w, h, shear, stroke_col, accent_col, thickness):
    """Open hollow architectural parallelogram frame — camera flies THROUGH it cleanly."""
    pts = para_pts(cx, cy, w, h, shear)
    draw.line(pts + [pts[0]], fill=stroke_col, width=max(2, thickness))
    # Inner parallel hairline frame
    pts_in = para_pts(cx, cy, w * 0.90, h * 0.86, shear * 0.86)
    draw.line(pts_in + [pts_in[0]], fill=blend(stroke_col, BG_CANVAS, 0.55), width=max(1, thickness // 2))
    # Elongated accent tab along top beam
    draw_parallelogram_solid(
        draw,
        cx - w * 0.20 + shear * 0.4,
        cy - h * 0.5,
        w * 0.38,
        max(6, thickness * 2.2),
        max(4, shear * 0.14),
        accent_col,
    )


def draw_nib(draw, cx, cy, size, fill):
    s = size / 256.0
    ox, oy = cx - 128 * s, cy - 128 * s
    outer = [
        (123, 22), (35, 110), (59, 152), (37, 234), (84.7, 234),
        (96, 192), (160, 192), (171.3, 234), (219, 234), (197, 152),
        (221, 110), (133, 22), (133, 96), (123, 96),
    ]
    draw.polygon([(ox + x * s, oy + y * s) for x, y in outer], fill=fill)
    r = 16 * s
    bx, by = ox + 128 * s, oy + 96 * s
    draw.ellipse((bx - r, by - r, bx + r, by + r), fill=BG_CANVAS)
    tri = [(ox + 128 * s, oy + 134 * s), (ox + 104 * s, oy + 176 * s), (ox + 152 * s, oy + 176 * s)]
    draw.polygon(tri, fill=BG_CANVAS)


def render_frame(u: float) -> Image.Image:
    """u spans [0.0 .. 3.0] continuously across all 3 clips."""
    img = Image.new("RGB", (W, H), BG_CANVAS)
    draw = ImageDraw.Draw(img)

    # Sunlit horizon bands (strictly light warm paper)
    draw.rectangle([0, 0, W, int(H * 0.48)], fill=BG_CANVAS)
    draw.rectangle([0, int(H * 0.48), W, H], fill=blend(BG_CANVAS, BG_TINT, 0.5))

    cam_z = u * 9.0
    cam_x = math.sin(u * math.pi * 0.65) * 0.45
    cam_y = math.cos(u * math.pi * 0.5) * 0.18 - 0.10

    # Ground drafting grid
    grid_z_start = int(cam_z) + 1
    for gz in range(grid_z_start, grid_z_start + 24):
        p_left = project(-14.0, 2.2, gz, cam_x, cam_y, cam_z)
        p_right = project(14.0, 2.2, gz, cam_x, cam_y, cam_z)
        if p_left and p_right:
            fade = max(0.0, min(1.0, (gz - cam_z) / 22.0))
            col = blend(HAIRLINE, BG_TINT, fade * 0.8)
            draw.line([(p_left[0], p_left[1]), (p_right[0], p_right[1])], fill=col, width=1)

    for gx in range(-12, 13, 2):
        p1 = project(gx, 2.2, cam_z + 0.5, cam_x, cam_y, cam_z)
        p2 = project(gx, 2.2, cam_z + 24.0, cam_x, cam_y, cam_z)
        if p1 and p2:
            draw.line([(p1[0], p1[1]), (p2[0], p2[1])], fill=HAIRLINE, width=1)

    objects = []

    # Open architectural parallelogram portals along the flight path
    portal_specs = [
        (4.0, 0.0, 0.0, 5.2, 2.6, BORDER_STRONG, VERMILION),
        (8.0, 0.2, -0.1, 4.8, 2.4, APRICOT, VERMILION),
        (12.5, -0.15, 0.05, 5.0, 2.5, BORDER_STRONG, APRICOT),
        (17.0, 0.25, -0.05, 4.6, 2.3, OCHRE, VERMILION),
        (21.5, -0.1, 0.0, 5.0, 2.5, BORDER_STRONG, APRICOT),
        (26.0, 0.15, -0.05, 4.8, 2.4, APRICOT, VERMILION),
        (30.5, 0.0, 0.0, 5.2, 2.6, VERMILION, OCHRE),
    ]
    for pz, px, py, pw, ph, sc, ac in portal_specs:
        if cam_z + 0.45 < pz < cam_z + 24.0:
            objects.append((pz, "portal", (px, py, pz, pw, ph, sc, ac)))

    # Floating crisp 0-radius contract sheets + signed stamps (Scene 1 -> Scene 2 -> Scene 3)
    doc_specs = [
        (6.4, 1.35, -0.1, 1.35, 1.85),
        (11.0, -1.25, 0.12, 1.45, 1.95),
        (14.8, 1.15, -0.08, 1.55, 2.05),
        (19.6, -1.10, 0.10, 1.45, 1.95),
        (24.2, 1.25, -0.05, 1.40, 1.88),
    ]
    for dz, dx, dy, dw, dh in doc_specs:
        if cam_z + 0.6 < dz < cam_z + 22.0:
            objects.append((dz, "doc", (dx, dy, dz, dw, dh)))

    # Morph conversion parallelogram ribbons in Scene 2-3
    morph_specs = [
        (16.2, 0.0, 0.42, 2.5, 0.55, VERMILION),
        (20.6, 0.35, -0.35, 2.7, 0.55, APRICOT),
        (25.0, -0.25, 0.35, 2.6, 0.55, OCHRE),
        (28.4, 0.0, 0.48, 2.8, 0.58, VERMILION),
    ]
    for mz, mx, my, mw, mh, col in morph_specs:
        if cam_z + 0.6 < mz < cam_z + 22.0:
            objects.append((mz, "morph", (mx, my, mz, mw, mh, col)))

    # Atsify Nib landmarks (visible in Scene 1 & Finale Scene 3)
    for nz, nx in ((9.2, 0.1), (32.0, 0.0)):
        if cam_z + 1.0 < nz < cam_z + 25.0:
            objects.append((nz, "nib", (nx, nz)))

    objects.sort(key=lambda item: item[0], reverse=True)

    for _, kind, data in objects:
        if kind == "portal":
            px, py, pz, pw, ph, sc, ac = data
            proj = project(px, py, pz, cam_x, cam_y, cam_z)
            if not proj:
                continue
            sx, sy, scale = proj
            w, h = pw * scale, ph * scale
            shear = h * 0.25
            fade = max(0.0, min(1.0, (pz - cam_z - 1.5) / 20.0))
            draw_parallelogram_portal(
                draw, sx, sy, w, h, shear,
                blend(sc, HAIRLINE, fade * 0.75),
                blend(ac, BG_HIGHLIGHT, fade * 0.75),
                max(2, int(scale * 0.025)),
            )

        elif kind == "doc":
            dx, dy, dz, dw, dh = data
            proj = project(dx, dy, dz, cam_x, cam_y, cam_z)
            if not proj:
                continue
            sx, sy, scale = proj
            w, h = dw * scale, dh * scale
            fade = max(0.0, min(1.0, (dz - cam_z - 1.5) / 18.0))
            x0, y0, x1, y1 = sx - w * 0.5, sy - h * 0.5, sx + w * 0.5, sy + h * 0.5
            draw.rectangle([x0 + 6, y0 + 6, x1 + 6, y1 + 6], fill=blend(BG_TINT, BG_CANVAS, fade * 0.5))
            draw.rectangle([x0, y0, x1, y1], fill=SURFACE, outline=blend(BORDER_STRONG, HAIRLINE, fade * 0.65), width=max(2, int(scale * 0.015)))
            for row in range(4):
                ly = y0 + h * (0.2 + row * 0.12)
                lw = w * (0.68 if row != 3 else 0.44)
                draw.line([(x0 + w * 0.14, ly), (x0 + w * 0.14 + lw, ly)], fill=HAIRLINE, width=max(1, int(scale * 0.014)))
            if w > 34:
                sig_pts = [
                    (x0 + w * 0.20, y0 + h * 0.76),
                    (x0 + w * 0.36, y0 + h * 0.68),
                    (x0 + w * 0.48, y0 + h * 0.79),
                    (x0 + w * 0.72, y0 + h * 0.66),
                ]
                draw.line(sig_pts, fill=blend(UMBER, BG_CANVAS, fade * 0.5), width=max(2, int(scale * 0.022)))
                draw_parallelogram_solid(draw, sx + w * 0.14, y1 - h * 0.10, w * 0.48, max(7, h * 0.09), 5, blend(VERMILION, BG_HIGHLIGHT, fade * 0.65))

        elif kind == "morph":
            mx, my, mz, mw, mh, col = data
            proj = project(mx, my, mz, cam_x, cam_y, cam_z)
            if not proj:
                continue
            sx, sy, scale = proj
            w, h = mw * scale, mh * scale
            fade = max(0.0, min(1.0, (mz - cam_z - 1.5) / 18.0))
            draw_parallelogram_solid(draw, sx + 5, sy + 5, w, h, h * 0.28, BG_TINT)
            draw_parallelogram_solid(draw, sx, sy, w, h, h * 0.28, SURFACE, outline=blend(col, HAIRLINE, fade * 0.65), width=max(2, int(scale * 0.016)))
            draw_parallelogram_solid(draw, sx - w * 0.24, sy, w * 0.32, h * 0.56, h * 0.16, blend(col, BG_HIGHLIGHT, fade * 0.65))

        elif kind == "nib":
            nx, nz = data
            proj = project(nx, -0.05, nz, cam_x, cam_y, cam_z)
            if not proj:
                continue
            sx, sy, scale = proj
            size = min(320.0, scale * 1.85)
            fade = max(0.0, min(1.0, (nz - cam_z - 2.0) / 20.0))
            draw_nib(draw, sx, sy, size, blend(VERMILION, BG_HIGHLIGHT, fade * 0.6))

    return img


def encode_clip(out_path: str, u_start: float, u_end: float, still_path: str, still_t: float):
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-g", "1", "-crf", "20", "-movflags", "+faststart",
        out_path,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None
    still_idx = min(FRAMES_PER_CLIP - 1, max(0, int(round(still_t * (FRAMES_PER_CLIP - 1)))))
    for i in range(FRAMES_PER_CLIP):
        t = i / (FRAMES_PER_CLIP - 1)
        u = lerp(u_start, u_end, t)
        frame = render_frame(u)
        if i == still_idx:
            frame.save(still_path)
        proc.stdin.write(frame.tobytes())
    proc.stdin.close()
    ret = proc.wait()
    if ret != 0:
        raise RuntimeError(f"ffmpeg exited with {ret} for {out_path}")


def main():
    out_dir = os.path.join(os.path.dirname(__file__), "..", "public", "videos")
    os.makedirs(out_dir, exist_ok=True)
    encode_clip(os.path.join(out_dir, "flight-01.mp4"), 0.0, 1.0, os.path.join(out_dir, "still-01.png"), 0.0)
    encode_clip(os.path.join(out_dir, "flight-02.mp4"), 1.0, 2.0, os.path.join(out_dir, "still-02.png"), 0.5)
    encode_clip(os.path.join(out_dir, "flight-03.mp4"), 2.0, 3.0, os.path.join(out_dir, "still-03.png"), 0.75)
    print("Regenerated flight-01..03.mp4 and still-01..03.png successfully.")


if __name__ == "__main__":
    main()
