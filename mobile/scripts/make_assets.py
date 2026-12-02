import pathlib
import struct
import zlib

def write_png(path, w, h, rgb):
    rows = []
    for _ in range(h):
        rows.append(b"\x00" + bytes(rgb) * w)
    raw = b"".join(rows)
    comp = zlib.compress(raw, 9)

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    payload = chunk(b"IHDR", ihdr) + chunk(b"IDAT", comp) + chunk(b"IEND", b"")
    pathlib.Path(path).write_bytes(b"\x89PNG\r\n\x1a\n" + payload)


if __name__ == "__main__":
    assets = pathlib.Path(__file__).resolve().parent.parent / "assets"
    assets.mkdir(exist_ok=True)
    blue = (21, 101, 192)
    for name in ("icon.png", "splash-icon.png", "adaptive-icon.png", "favicon.png"):
        write_png(assets / name, 512, 512, blue)
    print("Assets written to", assets)