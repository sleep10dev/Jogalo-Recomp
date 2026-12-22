from PIL import Image, ImageDraw

SRC = "assets/img/jogalo.png"
GREEN = (69, 155, 62, 255)

mascot = Image.open(SRC).convert("RGBA")
mascot = mascot.crop(mascot.getbbox())


def icon(size, rounded=False):
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    if rounded:
        draw.ellipse((0, 0, size - 1, size - 1), fill=GREEN)
    else:
        radius = int(size * 0.22)
        draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=GREEN)
    inner = int(size * 0.74)
    scale = min(inner / mascot.width, inner / mascot.height)
    art = mascot.resize((max(1, int(mascot.width * scale)), max(1, int(mascot.height * scale))), Image.LANCZOS)
    canvas.alpha_composite(art, ((size - art.width) // 2, (size - art.height) // 2))
    return canvas


sizes = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
for name, px in sizes.items():
    out = f"android/app/src/main/res/mipmap-{name}"
    import os

    os.makedirs(out, exist_ok=True)
    icon(px).save(f"{out}/ic_launcher.png")
    icon(px, rounded=True).save(f"{out}/ic_launcher_round.png")

icon(512).save("assets/icon.png")
icon(512).save(
    "assets/icon.ico",
    sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
)
print("ícones gerados")
