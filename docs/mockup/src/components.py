"""Komponen bersama dan layar 01 Hari ini + 00 Komponen tampilan."""
import json
import os
import sys

sys.path.insert(0, ".")
from fc import F, T, V, box, icon, token_steps  # noqa: E402

FD = os.environ.get("FONT_DIR", "fonts")
W, H = 1366, 768


def spacer():
    return F("spacer", layout="horizontal", sizingH="fill", height=1)


def vspacer():
    return F("spacer", layout="vertical", sizingH="fill", sizingV="fill")


def border_bottom(color="border"):
    return dict(stroke=V(color), strokeTopWeight=0, strokeLeftWeight=0, strokeRightWeight=0, strokeBottomWeight=1)


def kbd(s, on_primary=False):
    return F(f"kbd/{s}", [T(s, 11, 500, "pfg" if on_primary else "muted")], padding=[1, 5, 1, 5], cornerRadius=4,
             stroke=V("pfg" if on_primary else "border"), strokeWeight=1, sizingH="hug", sizingV="hug",
             opacity=0.85 if on_primary else 1)


# ---------- pita 30 juz ----------
def juz_states(full=(), partial=()):
    return ["f" if j in full else "p" if j in partial else "e" for j in range(1, 31)]


def pita(states, seg_w=3, h=12, gap=1, name="pita-30-juz"):
    segs = []
    for j, s in enumerate(states, 1):
        hh = {"f": h, "p": h // 2, "e": 2}[s]
        col = "input" if s == "e" else "primary"
        segs.append(F(f"juz {j}", [box("isi", seg_w, hh, col, radius=1)], layout="vertical", mainAlign="max",
                      width=seg_w, height=h))
    return F(name, segs, gap=gap, sizingH="hug", sizingV="hug", crossAlign="max")


def pita_large(states):
    seg = F("pita-besar", [], gap=4, sizingH="hug")
    cols = []
    for j, s in enumerate(states, 1):
        hh = {"f": 28, "p": 14, "e": 3}[s]
        col = "input" if s == "e" else "primary"
        lab = T(str(j), 11, 500 if j % 5 == 0 or j == 1 else 400, "muted" if j % 5 and j != 1 else "fg", tnum=True,
                align="center", sizingH="fill")
        cols.append(F(f"juz {j}", [F("bar", [box("isi", 16, hh, col, radius=2)], layout="vertical", mainAlign="max",
                                     width=16, height=28), lab], layout="vertical", gap=6, crossAlign="center",
                      width=16, sizingV="hug"))
    seg["children"] = cols
    return seg


# ---------- primitives ----------
def button(label, kind="primary", icon_name=None, kb=None, fill_w=False, h=36, name=None):
    fills = {"primary": V("primary"), "secondary": V("card"), "ghost": "none", "destructive": V("destructive")}
    txt = {"primary": "pfg", "secondary": "fg", "ghost": "fg", "destructive": "pfg"}[kind]
    kids = []
    if icon_name:
        kids.append(icon(icon_name, 16, txt))
    kids.append(T(label, 14, 600, txt))
    if kb:
        kids.append(kbd(kb, on_primary=kind in ("primary", "destructive")))
    p = dict(fill=fills[kind], cornerRadius=6, padding=[0, 14, 0, 14], gap=8, crossAlign="center", mainAlign="center",
             height=h, sizingH="fill" if fill_w else "hug")
    if kind == "secondary":
        p.update(stroke=V("input"), strokeWeight=1)
    return F(name or f"button/{kind}", kids, **p)


def icon_button(name, size=32):
    return F(f"icon-button/{name}", [icon(name, 16, "fg")], width=size, height=size, cornerRadius=6,
             mainAlign="center", crossAlign="center", stroke=V("border"), strokeWeight=1, fill=V("card"))


def text_input(value=None, placeholder="", icon_name=None, state="default", trailing=None, fill_w=True, width=None,
               h=36, name="input"):
    kids = []
    if icon_name:
        kids.append(icon(icon_name, 16, "muted"))
    kids.append(T(value if value else placeholder, 14, 500 if value else 400, "fg" if value else "muted", tnum=True))
    kids.append(spacer())
    if trailing:
        kids.append(trailing)
    stroke = {"default": "input", "focus": "primary", "error": "destructive", "disabled": "border"}[state]
    p = dict(fill=V("bg" if state == "disabled" else "card"), cornerRadius=6, padding=[0, 10, 0, 10], gap=8,
             crossAlign="center", height=h, stroke=V(stroke), strokeWeight=2 if state in ("focus", "error") else 1)
    if width:
        p["width"] = width
    else:
        p["sizingH"] = "fill" if fill_w else "hug"
    if state == "disabled":
        p["opacity"] = 0.6
    return F(name, kids, **p)


def segmented(options, selected, fill_w=False, h=32, name="segmented"):
    items = []
    for i, opt in enumerate(options):
        label, ic, kb, color = (opt + (None, None, None))[:4] if isinstance(opt, tuple) else (opt, None, None, None)
        on = i == selected
        kids = []
        if ic:
            kids.append(icon(ic, 16, color or ("fg" if on else "muted")))
        kids.append(T(label, 13, 600 if on else 500, "fg" if on else "muted"))
        if kb:
            kids.append(kbd(kb))
        p = dict(cornerRadius=4, padding=[0, 10, 0, 10], gap=6, crossAlign="center", mainAlign="center",
                 sizingV="fill", sizingH="fill" if fill_w else "hug")
        if on:
            p.update(fill=V("card"), stroke=V("input"), strokeWeight=1)
        items.append(F(f"segment/{label}", kids, **p))
    return F(name, items, fill=V("bg"), cornerRadius=6, padding=2, gap=2, height=h,
             stroke=V("border"), strokeWeight=1, sizingH="fill" if fill_w else "hug")


def field(label, control, right=None, helper=None, helper_color="muted"):
    head = [T(label, 13, 500, "fg")]
    if right:
        head += [spacer(), right]
    kids = [F("label", head, sizingH="fill", crossAlign="center")]
    kids += control if isinstance(control, list) else [control]
    if helper:
        kids.append(T(helper, 12, 400, helper_color, fill_w=True, tnum=True))
    return F(f"field/{label}", kids, layout="vertical", gap=6, sizingH="fill")


STATUS = {
    "belum": ("circle-dashed", "accent", "Belum setor", "accent"),
    "ziyadah": ("book-open", "c1", "Ziyadah", "fg"),
    "murajaah": ("repeat", "c2", "Murajaah", "fg"),
    "tasmi": ("mic", "c3", "Tasmi’", "fg"),
    "ulang": ("rotate-ccw", "accent", "Perlu diulang", "accent"),
    "penilaian": ("clipboard-check", "c4", "Penilaian", "fg"),
    "target": ("target", "c5", "Target", "fg"),
    "libur": ("calendar-off", "c6", "Libur", "fg"),
}


def status(kind, detail=None):
    ic, icol, label, tcol = STATUS[kind]
    kids = [icon(ic, 16, icol), T(label, 13, 500, tcol)]
    if detail:
        kids.append(T(detail, 13, 400, "muted", tnum=True))
    return F(f"status/{kind}", kids, gap=6, crossAlign="center", sizingH="hug")


# ---------- table ----------
COLS = dict(no=24, pos=150, pita=124, st=168)


def table_head():
    return F("table-head", [T("No", 12, 500, "muted", width=COLS["no"], align="right"),
                            T("Santri", 12, 500, "muted", sizingH="fill"),
                            T("Hafalan terakhir", 12, 500, "muted", width=COLS["pos"]),
                            T("Hafalan 30 juz", 12, 500, "muted", width=COLS["pita"]),
                            T("Setoran hari ini", 12, 500, "muted", width=COLS["st"])],
             fill=V("bg"), height=32, padding=[0, 16, 0, 16], gap=12, crossAlign="center", sizingH="fill",
             **border_bottom())


def table_row(no, name, code, pos, st, detail, states, mode="default"):
    fill = {"default": V("card"), "hover": V("hover"), "selected": V("tintP")}[mode]
    who = T(name, 14, 600 if mode == "selected" else 500, "fg", sizingH="fill", textAutoResize="truncate", maxLines=1, name="santri")
    return F(f"row/{no}", [T(str(no), 13, 400, "muted", tnum=True, width=COLS["no"], align="right"), who,
                           T(pos, 13, 400, "fg", tnum=True, width=COLS["pos"]),
                           F("pita-cell", [pita(states)], width=COLS["pita"]),
                           F("status-cell", [status(st, detail)], width=COLS["st"])],
             fill=fill, height=40, padding=[0, 16, 0, 16], gap=12, crossAlign="center", sizingH="fill",
             **border_bottom())


J30 = juz_states(partial=[30])
J30F = juz_states(full=[30], partial=[29])
STUDENTS = [
    (1, "Ahmad Fauzan", "MT-001", "Al-Mulk 16–30", "ziyadah", "· 15 ayat", J30F),
    (2, "Muhammad Rafi Pratama", "MT-002", "An-Naba’ 1–30", "belum", None, J30),
    (3, "Ilyas Ramadhan", "MT-003", "‘Abasa 1–42", "murajaah", "· 2 hlm", J30),
    (4, "Hafidz Nur Ikhsan", "MT-004", "Al-Qalam 1–20", "ziyadah", "· 20 ayat", J30F),
    (5, "Zaid Al-Farisi", "MT-005", "At-Takwir 1–29", "ulang", None, J30),
    (6, "Naufal Hakim", "MT-006", "Al-Haqqah 1–52", "tasmi", "· Juz 30", J30F),
    (7, "Rizky Maulana", "MT-007", "An-Nazi‘at 1–46", "belum", None, J30),
    (8, "Fathan Mubina", "MT-008", "Nuh 1–28", "ziyadah", "· 12 ayat", J30F),
    (9, "Umar Abdullah", "MT-009", "Al-Muthaffifin 1–36", "murajaah", "· 1 hlm", J30),
    (10, "Daffa Alfarizi", "MT-010", "Al-Buruj 1–22", "belum", None, J30),
    (11, "Yusuf Habibi", "MT-011", "Al-Muddatstsir 1–31", "ziyadah", "· 10 ayat", J30F),
    (12, "Hanif Syauqi", "MT-012", "Al-Insyiqaq 1–25", "belum", None, J30),
]


# ---------- shell ----------
NAV = [("Halaqah", [("Hari ini", "calendar-check"), ("Santri", "users"), ("Penilaian", "clipboard-check"),
                    ("Al-Qur’an", "book-marked")]),
       ("Laporan", [("Rekap hafalan", "chart-column")]),
       ("Persiapan", [("Kelompok halaqah", "layers"), ("Kurikulum hafalan", "route"),
                      ("Kriteria nilai", "list-checks"), ("Kalender libur", "calendar-days")]),
       ("Lainnya", [("Pengaturan", "settings"), ("Cadangan data", "hard-drive-download")])]


def nav_item(label, ic, mode="default", collapsed=False):
    on = mode == "active"
    fill = {"default": "none", "hover": V("hover"), "active": V("tintP")}[mode]
    bar = box("penanda", 3, 18, "primary" if on else None, radius=2)
    kids = [bar, icon(ic, 16, "primary" if on else "muted")]
    if not collapsed:
        kids.append(T(label, 14, 600 if on else 500, "primary" if on else "fg"))
    return F(f"nav/{label}", kids, fill=fill, cornerRadius=6, height=36, gap=10, padding=[0, 10, 0, 0],
             crossAlign="center", sizingH="fill" if not collapsed else "hug")


def brand_mark():
    bars = [box("m", 3, h, "primary", radius=1) for h in (14, 14, 14, 7, 2)]
    return F("brand-mark", bars, gap=2, crossAlign="max", sizingH="hug", sizingV="hug")


def sidebar(active="Hari ini"):
    kids = [F("brand", [brand_mark(), T("Mutaba’ah Tahfidz", 15, 700, "fg")], gap=10, crossAlign="center",
              height=40, padding=[0, 8, 0, 8], sizingH="fill")]
    for group, items in NAV:
        kids.append(F(f"group/{group}", [T(group, 12, 500, "muted")], padding=[14, 8, 4, 8], sizingH="fill"))
        for label, ic in items:
            kids.append(nav_item(label, ic, "active" if label == active else "default"))
    kids.append(vspacer())
    kids.append(F("status-cadangan", [icon("shield-check", 16, "success"),
                                    T("Dicadangkan 18 Des, 21.10", 12, 400, "muted", fill_w=True, tnum=True)],
                  gap=8, padding=[8, 8, 8, 8], sizingH="fill", crossAlign="center"))
    kids.append(F("collapse", [icon("panel-left", 16, "muted"), T("Sembunyikan menu", 13, 500, "muted"), spacer(),
                               kbd("Ctrl B")], gap=10, height=36, padding=[0, 8, 0, 10], crossAlign="center",
                  sizingH="fill", cornerRadius=6))
    return F("sidebar", kids, layout="vertical", width=240, sizingV="fill", fill=V("card"), padding=12, gap=2,
             stroke=V("border"), strokeTopWeight=0, strokeLeftWeight=0, strokeBottomWeight=0, strokeRightWeight=1)


def topbar(crumbs, show_date=True):
    c = []
    for i, cr in enumerate(crumbs):
        if i:
            c.append(icon("chevron-right", 14, "muted"))
        c.append(T(cr, 13, 500 if i == len(crumbs) - 1 else 400, "fg" if i == len(crumbs) - 1 else "muted"))
    halaqah = F("pilih-halaqah", [icon("users", 16, "muted"), T("Halaqah 3", 13, 600, "fg"),
                                  T("12 santri", 13, 400, "muted"), icon("chevron-down", 16, "muted")],
                gap=8, height=32, padding=[0, 10, 0, 10], crossAlign="center", cornerRadius=6, stroke=V("input"),
                strokeWeight=1, fill=V("card"))
    date = F("tanggal", [icon_button("chevron-left"), T("Sab, 19 Des 2026", 13, 600, "fg", tnum=True),
                         icon_button("chevron-right")], gap=8, crossAlign="center")
    right = [halaqah, date] if show_date else [halaqah]
    return F("topbar", [F("breadcrumb", c, gap=6, crossAlign="center"), spacer()] + right + [icon_button("moon")],
             height=52, padding=[0, 24, 0, 24], gap=12, crossAlign="center", sizingH="fill", fill=V("card"),
             **border_bottom())


# ---------- 01 Hari ini ----------
def list_panel():
    toolbar = F("toolbar", [segmented([("Semua", None, None), ("Belum setor 4", "circle-dashed", None, "accent"),
                                       ("Sudah setor 8", None, None)], 1, name="filter"), spacer(),
                            text_input(placeholder="Cari santri", icon_name="search", trailing=kbd("/"), width=220,
                                       h=32, name="cari")],
                padding=[12, 16, 12, 16], gap=12, crossAlign="center", sizingH="fill", **border_bottom())
    rows = [table_row(*s, mode="selected" if s[0] == 2 else "default") for s in STUDENTS]
    return F("daftar-halaqah", [toolbar, table_head()] + rows, layout="vertical", sizingH="fill", sizingV="hug",
             fill=V("card"), cornerRadius=8, stroke=V("border"), strokeWeight=1, clip=True)


def form_panel():
    head = F("kepala", [T("Muhammad Rafi Pratama", 16, 600, "fg"),
                        T("MT-002 · Setoran terakhir Jum, 18 Des", 13, 400, "muted", tnum=True),
                        F("target", [icon("target", 16, "c5"), T("Target pekan ini", 12, 500, "muted"),
                                     T("Ziyadah 15 dari 25 ayat", 12, 600, "fg", tnum=True)],
                          gap=6, crossAlign="center", padding=[4, 0, 0, 0])],
             layout="vertical", gap=2, sizingH="fill")
    jenis = field("Jenis setoran", segmented([("Ziyadah", "book-open", "Z", "c1"), ("Murajaah", "repeat", "M", "c2"),
                                              ("Tasmi’", "mic", "T", "c3")], 0, fill_w=True, h=36))
    sampai = field("Sampai ayat", [F("rentang", [
        F("surah", [T("An-Naba’", 14, 500, "fg"), spacer(), icon("chevron-down", 16, "muted")], sizingH="fill",
          height=36, padding=[0, 10, 0, 10], crossAlign="center", cornerRadius=6, stroke=V("input"), strokeWeight=1,
          fill=V("card")),
        text_input("40", trailing=T("/ 40", 13, 400, "muted", tnum=True), state="focus", width=96, name="ayat")],
        gap=8, sizingH="fill")],
        right=T("dari An-Naba’ 31", 12, 400, "muted", tnum=True),
        helper="10 ayat · sekitar ½ halaman")
    lancar = field("Kelancaran", segmented([("Lancar", None, "1"), ("Cukup", None, "2"), ("Perlu diulang", None, "3")],
                                           0, fill_w=True, h=36))
    salah = field("Jumlah salah", [F("stepper", [icon_button("minus", 36),
                                                 F("nilai", [T("2", 16, 600, "fg", tnum=True)], width=56, height=36,
                                                   mainAlign="center", crossAlign="center"),
                                                 icon_button("plus", 36), spacer(),
                                                 kbd("−"), kbd("+")],
                                   gap=6, crossAlign="center", sizingH="fill")])
    catatan = field("Catatan", F("textarea", [T("Catatan untuk wali santri (boleh kosong)", 14, 400, "muted")], height=52,
                                 sizingH="fill", padding=[8, 10, 8, 10], cornerRadius=6, stroke=V("input"),
                                 strokeWeight=1, fill=V("card")))
    aksi = F("aksi", [button("Simpan & lanjut", "primary", kb="⇧ Enter", fill_w=True),
                      button("Simpan", "secondary", kb="Enter")], gap=8, sizingH="fill")
    return F("formulir-setoran", [head, jenis, sampai, lancar, salah, catatan, aksi], layout="vertical", width=384,
             sizingV="hug", fill=V("card"), cornerRadius=8, stroke=V("border"), strokeWeight=1, padding=20, gap=14)


def screen_today():
    header = F("judul", [T("Hari ini", 24, 700, "fg"),
                         T("Sabtu, 19 Desember 2026 · 8 dari 12 santri sudah setor", 14, 400, "muted", tnum=True)],
               layout="vertical", gap=4, sizingH="fill")
    body = F("isi", [list_panel(), form_panel()], gap=16, sizingH="fill", sizingV="hug", crossAlign="min")
    content = F("konten", [header, body], layout="vertical", padding=[20, 24, 20, 24], gap=16, sizingH="fill",
                sizingV="fill")
    main = F("utama", [topbar(["Halaqah", "Hari ini"]), content], layout="vertical", sizingH="fill", sizingV="fill")
    return F("01-hari-ini-terang", [sidebar(), main], width=W, height=H, fill=V("bg"), clip=True)


# ---------- 02 Lembar komponen ----------
def section(title, desc, content, wrap=True):
    kids = [T(title, 16, 600, "fg"), T(desc, 13, 400, "muted", fill_w=True)]
    kids += content if isinstance(content, list) else [content]
    return F(f"bagian/{title}", kids, layout="vertical", gap=12, sizingH="fill", fill=V("card"), padding=24,
             cornerRadius=8, stroke=V("border"), strokeWeight=1)


def row(children, gap=16, wrap=True, cross="center"):
    p = dict(gap=gap, sizingH="fill", crossAlign=cross)
    if wrap:
        p.update(wrap=True, crossGap=16)
    return F("baris", children, **p)


def labeled(label, node):
    return F(f"varian/{label}", [node, T(label, 12, 400, "muted")], layout="vertical", gap=6, sizingH="hug")


def swatch(token, label):
    return F(f"swatch/{token}", [box("warna", 112, 44, token, radius=6, stroke=V("border"), strokeWeight=1),
                                 T(label, 12, 600, "fg"), T(f"--{token}", 11, 400, "muted")],
             layout="vertical", gap=4, width=112)


def sheet():
    base = [("bg", "Latar"), ("card", "Panel"), ("fg", "Teks"), ("muted", "Teks redup"), ("border", "Garis"),
            ("input", "Garis kotak isian"), ("primary", "Utama"), ("tintP", "Utama muda"), ("accent", "Perhatian"),
            ("tintA", "Perhatian muda"), ("success", "Berhasil"), ("warning", "Peringatan"),
            ("destructive", "Hapus atau batal")]
    cats = [("c1", "Ziyadah"), ("c2", "Murajaah"), ("c3", "Tasmi’"), ("c4", "Penilaian"), ("c5", "Target"),
            ("c6", "Libur")]
    warna = section("Warna", "Setiap warna punya versi terang dan gelap. Warna kegiatan hanya untuk jenis setoran, bukan untuk status.",
                    [row([swatch(t, l) for t, l in base]), row([swatch(t, l) for t, l in cats])])
    tipo = section("Huruf", "Huruf Plus Jakarta Sans, ukuran dasar 14 px. Angka ayat, nilai, dan tanggal dibuat sama lebar supaya kolom rata.",
                   [row([labeled("24 · tebal · judul layar", T("Hari ini", 24, 700)),
                         labeled("16 · agak tebal · judul panel", T("Formulir setoran", 16, 600)),
                         labeled("14 · biasa · isi", T("Lanjut dari setoran kemarin", 14, 400)),
                         labeled("13 · sedang · nama kolom isian", T("Jumlah salah", 13, 500)),
                         labeled("12 · biasa · keterangan", T("Setoran terakhir Jum, 18 Des", 12, 400, "muted")),
                         labeled("angka sama lebar", T("Al-Mulk 16–30 · 87,50", 14, 500, tnum=True))], gap=32)])
    focus = F("fokus", [button("Simpan", "primary")], padding=2, cornerRadius=8, stroke=V("primary"), strokeWeight=2)
    disabled = button("Simpan", "primary")
    disabled["props"]["opacity"] = 0.45
    tombol = section("Tombol", "Satu tombol utama per panel. Hapus dan batalkan hasil selalu minta konfirmasi dulu.",
                     [row([labeled("utama", button("Simpan & lanjut", "primary", kb="⇧ Enter")),
                           labeled("biasa", button("Simpan", "secondary", kb="Enter")),
                           labeled("tanpa garis", button("Batal", "ghost")),
                           labeled("hapus atau batal", button("Batalkan hasil", "destructive")),
                           labeled("dengan ikon", button("Cadangkan sekarang", "secondary", icon_name="hard-drive-download")),
                           labeled("dipilih lewat keyboard", focus), labeled("tidak bisa dipakai", disabled),
                           labeled("tombol ikon", icon_button("moon"))])])
    masukan = section("Kotak isian", "Tinggi 36 px di formulir, 32 px di baris alat. Pesan salah isi menyebut aturannya.",
                      [row([F("i1", [field("Kosong", text_input(placeholder="Nama santri"))], width=240),
                            F("i2", [field("Sedang diisi", text_input("40", trailing=T("/ 40", 13, 400, "muted"),
                                                               state="focus"))], width=240),
                            F("i3", [field("Salah isi", text_input("44", trailing=T("/ 40", 13, 400, "muted"),
                                                               state="error"),
                                           helper="Ayat An-Naba’ hanya sampai 40.", helper_color="destructive")],
                              width=240),
                            F("i4", [field("Terkunci", text_input("An-Naba’ 31", state="disabled"))], width=240),
                            F("i5", [field("Cari", text_input(placeholder="Cari santri", icon_name="search",
                                                              trailing=kbd("/"), h=32))], width=240)], cross="min")])
    seg = section("Pilihan cepat dan penghitung", "Pilihan cepat dipakai untuk 2–4 pilihan. Tombol pintas keyboard ditulis langsung di pilihannya.",
                  [row([segmented([("Ziyadah", "book-open", "Z", "c1"), ("Murajaah", "repeat", "M", "c2"),
                                   ("Tasmi’", "mic", "T", "c3")], 0, h=36),
                        segmented([("Lancar", None, "1"), ("Cukup", None, "2"), ("Perlu diulang", None, "3")], 2,
                                  h=36),
                        F("stepper", [icon_button("minus", 36),
                                      F("nilai", [T("2", 16, 600, tnum=True)], width=48, height=36,
                                        mainAlign="center", crossAlign="center"), icon_button("plus", 36)],
                          gap=6, crossAlign="center"),
                        kbd("Shift Enter"), kbd("Ctrl Z")])])
    stat = section("Status setoran", "Status selalu berupa ikon dan kata, tidak hanya warna. Oranye hanya untuk yang perlu ditindaklanjuti guru.",
                   [row([status("belum"), status("ziyadah", "· 15 ayat"), status("murajaah", "· 2 hlm"),
                         status("tasmi", "· Juz 30"), status("ulang"), status("penilaian", "· 87,50"),
                         status("target", "· 15/25"), status("libur")], gap=28)])
    p_mini = row([labeled("baru mulai", pita(juz_states(partial=[30]))),
                  labeled("juz 30 hafal, juz 29 sebagian", pita(J30F)),
                  labeled("tiga juz", pita(juz_states(full=[1, 29, 30], partial=[2])))], gap=40)
    legend = row([F("l1", [box("f", 10, 14, "primary", radius=2), T("Hafal", 12, 400, "muted")], gap=6,
                    crossAlign="max"),
                   F("l2", [box("p", 10, 7, "primary", radius=2), T("Sebagian", 12, 400, "muted")], gap=6,
                     crossAlign="max"),
                   F("l3", [box("e", 10, 3, "input", radius=1), T("Belum", 12, 400, "muted")], gap=6,
                     crossAlign="max")], gap=20)
    pitas = section("Hafalan 30 juz", "Tinggi batang menunjukkan juz yang sudah hafal, hafal sebagian, atau belum. Tetap terbaca tanpa warna dan saat dicetak hitam putih.",
                    [p_mini, pita_large(juz_states(full=[1, 29, 30], partial=[2])), legend])
    tabel = section("Baris daftar", "Tinggi baris 40 px. Santri yang dipilih berlatar hijau muda dan namanya tebal.",
                    [F("tabel", [table_head(), table_row(*STUDENTS[0]),
                                 table_row(*STUDENTS[2], mode="hover"),
                                 table_row(*STUDENTS[1], mode="selected")], layout="vertical", width=760,
                       cornerRadius=8, stroke=V("border"), strokeWeight=1, clip=True),
                     row([T("dari atas: biasa · disorot kursor · dipilih", 12, 400, "muted")])])
    nav = section("Menu samping", "Menu yang sedang dibuka ditandai garis, latar hijau muda, dan huruf tebal. Saat menu disembunyikan, tandanya tetap ada.",
                  [row([F("nav-states", [nav_item("Santri", "users"), nav_item("Kriteria nilai", "list-checks", "hover"),
                                         nav_item("Hari ini", "calendar-check", "active")],
                          layout="vertical", width=216, gap=2),
                        F("rail", [nav_item("", "calendar-check", "active", collapsed=True),
                                   nav_item("", "users", collapsed=True),
                                   nav_item("", "clipboard-check", collapsed=True)],
                          layout="vertical", gap=2, padding=8, fill=V("card"), stroke=V("border"), strokeWeight=1,
                          cornerRadius=8)], cross="min", gap=40)])
    kosong = F("kosong", [icon("users", 20, "muted"), T("Halaqah 3 belum punya santri", 14, 600),
                          T("Tambahkan santri agar bisa mencatat setoran harian.", 13, 400, "muted", fill_w=True, align="center"),
                          button("Tambah santri", "secondary", icon_name="plus")],
               layout="vertical", gap=8, crossAlign="center", width=300, padding=24, cornerRadius=8,
               stroke=V("border"), strokeWeight=1, dashes=[4, 4])
    gagal = F("gagal", [F("t", [icon("circle-alert", 16, "destructive"),
                                T("Daftar santri gagal dimuat", 14, 600)], gap=8, crossAlign="center"),
                        T("Data sedang dibuka di jendela lain. Tutup jendela itu, lalu coba lagi.", 13,
                          400, "muted", fill_w=True),
                        button("Coba lagi", "secondary", icon_name="rotate-ccw")],
               layout="vertical", gap=8, width=300, padding=20, cornerRadius=8, stroke=V("border"), strokeWeight=1)
    skeleton = F("memuat", [F(f"sk{i}", [box("a", 24, 10, "hover", 3), box("b", 140, 10, "hover", 3),
                                         box("c", 80, 10, "hover", 3)], gap=12, height=40, crossAlign="center",
                              sizingH="fill", **border_bottom()) for i in range(4)],
                 layout="vertical", width=300, padding=[0, 16, 0, 16], cornerRadius=8, stroke=V("border"),
                 strokeWeight=1)
    simpan = F("simpan-otomatis", [F("s1", [icon("loader-circle", 16, "muted"), T("Menyimpan…", 13, 400, "muted")],
                                     gap=6, crossAlign="center"),
                                   F("s2", [icon("cloud-check", 16, "success"),
                                            T("Tersimpan 10.42", 13, 400, "muted", tnum=True)], gap=6,
                                     crossAlign="center"),
                                   F("s3", [icon("triangle-alert", 16, "destructive"),
                                            T("Gagal menyimpan", 13, 500, "destructive"),
                                            T("· Coba lagi", 13, 600, "fg")], gap=6, crossAlign="center")],
                   layout="vertical", gap=12)
    keadaan = section("Kondisi layar", "Daftar kosong menyebut sebabnya dan satu langkah. Pesan gagal menyebut apa yang terjadi. Status simpan ditulis di dekat judul.",
                      [row([labeled("daftar kosong", kosong), labeled("gagal", gagal), labeled("sedang dimuat", skeleton),
                            labeled("status simpan", simpan)], cross="min", gap=24)])
    title = F("judul", [T("Komponen tampilan", 24, 700), T("Mutaba’ah Tahfidz · versi 1 · 19 Des 2026", 13, 400,
                                                         "muted")], layout="vertical", gap=4)
    return F("00-komponen-terang", [title, warna, tipo, tombol, masukan, seg, stat, pitas, tabel, nav, keadaan],
             layout="vertical", width=W, sizingV="hug", fill=V("bg"), padding=32, gap=16)


def place(root, x, y, dark_name):
    exp = [{"format": "png", "size": {"by": "scale", "value": 2}}]
    root["props"]["exports"] = exp
    return [{"command": "node.create", "params": dict(root, x=x, y=y)},
            {"command": "edit.duplicate", "params": {"dx": W + 120, "dy": 0}},
            {"command": "variable.setMode", "params": {"collection": "Warna", "mode": "Gelap"}},
            {"command": "object.rename", "params": {"name": dark_name}}]


