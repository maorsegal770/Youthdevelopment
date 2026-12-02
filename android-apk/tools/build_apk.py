"""Assemble an unsigned APK: binary manifest (pyaxml), hand-written resources.arsc with one
launcher icon, classes.dex and the web game under assets/www. Stored entries are 4-byte aligned."""
import os, struct, sys, zipfile, zlib
import pyaxml
from PIL import Image, ImageDraw, ImageFilter

ROOT = sys.argv[1]
OUT = os.path.join(ROOT, 'unsigned.apk')
CLASS_PKG = 'org.youthdevelopment.seforim'  # package of MainActivity (Java)
PKG = os.environ.get('APK_PACKAGE', CLASS_PKG)  # application id (a different one lets two builds coexist)
LABEL = os.environ.get('APK_LABEL', 'מסע הספרים')
ICON_ID = 0x7F010000

# ---------------------------------------------------------------- icon (192 px)
def make_icon(size=192):
    s = size * 4
    img = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    bg = Image.new('RGBA', (s, s))
    px = bg.load()
    for y in range(s):
        t = y / s
        c = (int(251 - 20 * t), int(191 - 80 * t), int(36 + 20 * t), 255)
        for x in range(s):
            px[x, y] = c
    mask = Image.new('L', (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=255)
    img.paste(bg, (0, 0), mask)
    d = ImageDraw.Draw(img)
    cx, cy = s / 2, s * 0.56
    w, h = s * 0.30, s * 0.36
    # open book: two pages + spine
    d.polygon([(cx, cy - h * 0.42), (cx - w, cy - h * 0.55), (cx - w, cy + h * 0.45), (cx, cy + h * 0.58)], fill=(255, 251, 235, 255))
    d.polygon([(cx, cy - h * 0.42), (cx + w, cy - h * 0.55), (cx + w, cy + h * 0.45), (cx, cy + h * 0.58)], fill=(254, 243, 199, 255))
    d.line([(cx, cy - h * 0.42), (cx, cy + h * 0.58)], fill=(120, 53, 15, 255), width=int(s * 0.018))
    for i in range(4):
        y0 = cy - h * 0.3 + i * h * 0.2
        d.line([(cx - w * 0.82, y0 - h * 0.04), (cx - w * 0.15, y0 + h * 0.02)], fill=(180, 130, 60, 255), width=int(s * 0.012))
        d.line([(cx + w * 0.15, y0 + h * 0.02), (cx + w * 0.82, y0 - h * 0.04)], fill=(180, 130, 60, 255), width=int(s * 0.012))
    # star above the book
    import math
    sx, sy, r1, r2 = cx, s * 0.2, s * 0.11, s * 0.045
    pts = [(sx + math.cos(math.pi / 2 + i * math.pi / 5) * (r1 if i % 2 == 0 else r2) * -1 * -1,
            sy - math.sin(math.pi / 2 + i * math.pi / 5) * (r1 if i % 2 == 0 else r2)) for i in range(10)]
    d.polygon(pts, fill=(255, 255, 255, 255))
    return img.resize((size, size), Image.LANCZOS)

icon = make_icon(192)
icon_path = os.path.join(ROOT, 'ic_launcher.png')
icon.save(icon_path, optimize=True)
make_icon(512).save(os.path.join(ROOT, 'ic_launcher_512.png'), optimize=True)

# ---------------------------------------------------------------- resources.arsc
def pad4(b):
    return b + b'\0' * (-len(b) % 4)

def string_pool(strings):
    data, offsets = b'', []
    for st in strings:
        enc = st.encode('utf-8')
        assert len(st) < 128 and len(enc) < 128
        offsets.append(len(data))
        data += bytes([len(st), len(enc)]) + enc + b'\0'
    data = pad4(data)
    header_size = 28
    strings_start = header_size + 4 * len(strings)
    size = strings_start + len(data)
    return struct.pack('<HHIIIIII', 0x0001, header_size, size, len(strings), 0, 0x100, strings_start, 0) + \
        struct.pack('<%dI' % len(strings), *offsets) + data

def resources_arsc():
    global_pool = string_pool(['res/mipmap/ic_launcher.png'])
    type_pool = string_pool(['mipmap'])
    key_pool = string_pool(['ic_launcher'])
    type_spec = struct.pack('<HHIBBHI', 0x0202, 16, 20, 1, 0, 0, 1) + struct.pack('<I', 0)
    config = struct.pack('<I', 64) + b'\0' * 60
    entry = struct.pack('<HHI', 8, 0, 0) + struct.pack('<HBBI', 8, 0, 0x03, 0)
    type_header = 20 + len(config)
    type_chunk = struct.pack('<HHIBBHII', 0x0201, type_header, type_header + 4 + len(entry), 1, 0, 0, 1, type_header + 4) + \
        config + struct.pack('<I', 0) + entry
    pkg_header = 288
    name = PKG.encode('utf-16le').ljust(256, b'\0')
    body = type_pool + key_pool + type_spec + type_chunk
    pkg = struct.pack('<HHII', 0x0200, pkg_header, pkg_header + len(body), 0x7F) + name + \
        struct.pack('<IIIII', pkg_header, 1, pkg_header + len(type_pool), 1, 0) + body
    total = 12 + len(global_pool) + len(pkg)
    return struct.pack('<HHII', 0x0002, 12, total, 1) + global_pool + pkg

# ---------------------------------------------------------------- manifest
MANIFEST = f'''<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="{PKG}" android:versionCode="12" android:versionName="3.3">
  <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="34"/>
  <application android:label="{LABEL}" android:icon="{ICON_ID}" android:hardwareAccelerated="true" android:allowBackup="true">
    <activity android:name="{CLASS_PKG}.MainActivity" android:exported="true" android:configChanges="1952">
      <intent-filter>
        <action android:name="android.intent.action.MAIN"/>
        <category android:name="android.intent.category.LAUNCHER"/>
      </intent-filter>
    </activity>
  </application>
</manifest>'''

def string_at(d, i):
    sstart, = struct.unpack_from('<I', d, 28)
    flags, = struct.unpack_from('<I', d, 24)
    off, = struct.unpack_from('<I', d, 36 + 4 * i)
    o = 8 + sstart + off
    if flags & 0x100:
        n = d[o]; o += 2 if n & 0x80 else 1
        n2 = d[o]; o += 1
        if n2 & 0x80:
            n2 = ((n2 & 0x7F) << 8) | d[o]; o += 1
        return d[o:o + n2].decode()
    n, = struct.unpack_from('<H', d, o)
    return d[o + 2:o + 2 + 2 * n].decode('utf-16le')

def build_manifest():
    a = pyaxml.AXML()
    a.from_xml(MANIFEST)
    a.compute()
    d = bytearray(a.pack())
    off, patched, resmap = 8, False, None
    while off < len(d):
        t, h, sz = struct.unpack_from('<HHI', d, off)
        if t == 0x0180:
            resmap = struct.unpack_from('<%dI' % ((sz - 8) // 4), d, off + 8)
        if t == 0x0102:
            count, = struct.unpack_from('<H', d, off + 28)
            for k in range(count):
                a_off = off + 36 + k * 20
                name, = struct.unpack_from('<I', d, a_off + 4)
                if string_at(d, name) == 'icon':
                    assert d[a_off + 15] == 0x10
                    d[a_off + 15] = 0x01  # TYPE_REFERENCE
                    patched = True
        off += sz
    assert patched, 'icon attribute not found'
    needed = {'icon': 0x01010002, 'label': 0x01010001, 'name': 0x01010003, 'configChanges': 0x0101001F,
              'exported': 0x01010010, 'minSdkVersion': 0x0101020C, 'targetSdkVersion': 0x01010270}
    for nm, rid in needed.items():
        idxs = [i for i in range(len(resmap)) if string_at(d, i) == nm]
        assert idxs and resmap[idxs[0]] == rid, f'{nm} has resource id {hex(resmap[idxs[0]]) if idxs else None}'
    return bytes(d)

# ---------------------------------------------------------------- zip
def add_aligned(zf, name, data, compress):
    info = zipfile.ZipInfo(name, date_time=(2026, 12, 1, 0, 0, 0))
    info.compress_type = zipfile.ZIP_DEFLATED if compress else zipfile.ZIP_STORED
    info.external_attr = 0o644 << 16
    if not compress:
        header_offset = zf.fp.tell()
        base = header_offset + 30 + len(name.encode())
        pad = (-(base + 6)) % 4  # 4-byte extra header + 2-byte alignment field
        info.extra = struct.pack('<HH', 0xD935, 2 + pad) + struct.pack('<H', 4) + b'\0' * pad
    zf.writestr(info, data)

with zipfile.ZipFile(OUT, 'w') as zf:
    add_aligned(zf, 'AndroidManifest.xml', build_manifest(), True)
    add_aligned(zf, 'resources.arsc', resources_arsc(), False)
    add_aligned(zf, 'classes.dex', open(os.path.join(ROOT, 'classes.dex'), 'rb').read(), True)
    add_aligned(zf, 'res/mipmap/ic_launcher.png', open(icon_path, 'rb').read(), False)
    www = os.path.join(ROOT, 'www')
    for dirpath, _, files in os.walk(www):
        for f in sorted(files):
            full = os.path.join(dirpath, f)
            rel = os.path.relpath(full, www).replace(os.sep, '/')
            add_aligned(zf, 'assets/www/' + rel, open(full, 'rb').read(), True)
print('wrote', OUT, os.path.getsize(OUT))
