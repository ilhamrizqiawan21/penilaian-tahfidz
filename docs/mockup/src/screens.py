"""Layar 02–07: Santri, Profil santri, Penilaian, Kriteria nilai, Rekap wali, Cadangan data."""
from components import (H, J30, J30F, STUDENTS, W, border_bottom, box, button, field, icon_button, juz_states, kbd,
                        pita, pita_large, segmented, sidebar, spacer, status, text_input, topbar, vspacer)
from fc import F, T, V, icon


# ---------- kerangka ----------
def shell(name, active, crumbs, children, show_date=False):
    content = F("konten", children, layout="vertical", padding=[20, 24, 20, 24], gap=16, sizingH="fill",
                sizingV="fill")
    main = F("utama", [topbar(crumbs, show_date), content], layout="vertical", sizingH="fill", sizingV="fill")
    return F(name, [sidebar(active), main], width=W, height=H, fill=V("bg"), clip=True)


def page_header(title, meta, actions=(), back=None):
    left = []
    if back:
        left.append(F("kembali", [icon("chevron-left", 16, "muted"), T(back, 13, 500, "muted")], gap=4,
                      crossAlign="center"))
    left += [T(title, 24, 700), T(meta, 14, 400, "muted", tnum=True)]
    return F("judul", [F("teks", left, layout="vertical", gap=4, sizingH="fill")] + list(actions), gap=8,
             crossAlign="max", sizingH="fill")


def card(name, children, title=None, right=None, **props):
    kids = []
    if title:
        head = [T(title, 16, 600)]
        if right:
            head += [spacer(), right]
        kids.append(F("kepala", head, crossAlign="center", sizingH="fill"))
    kids += children
    p = dict(layout="vertical", fill=V("card"), stroke=V("border"), strokeWeight=1, cornerRadius=8, padding=20,
             gap=12, sizingH="fill")
    p.update(props)
    return F(name, kids, **p)


def cell(text, width=None, color="fg", w=400, size=13, fill=False, **kw):
    p = dict(tnum=True)
    if fill:
        p["sizingH"] = "fill"
    elif width:
        p["width"] = width
    p.update(kw)
    return T(text, size, w, color, **p)


def trow(cells, h=40, fill="card", head=False, pad=16):
    return F("baris", cells, fill=V("bg" if head else fill), height=32 if head else h, padding=[0, pad, 0, pad],
             gap=12, crossAlign="center", sizingH="fill", **border_bottom())


def table(name, rows, **props):
    p = dict(layout="vertical", sizingH="fill", fill=V("card"), cornerRadius=8, stroke=V("border"), strokeWeight=1,
             clip=True)
    p.update(props)
    return F(name, rows, **p)


def bar(frac, width=200, h=6, color="primary"):
    return F("batang", [box("isi", max(2, int(width * frac)), h, color, radius=3)], width=width, height=h,
             fill=V("border"), cornerRadius=3)


# ---------- 02 Santri ----------
WALI = ["Bpk. Hasan Basri", "Ibu Siti Rahmah", "Bpk. Imam Syafii", "Ibu Nurul Huda", "Bpk. Abdul Karim",
        "Ibu Fatimah Zahra", "Bpk. Ridwan Kamil", "Ibu Laila Sari", "Bpk. Usman Hadi", "Ibu Dewi Lestari",
        "Bpk. Yahya Rahman", "Ibu Aminah"]
TOTAL = ["≈ 1,1 juz", "≈ 0,6 juz", "≈ 0,8 juz", "≈ 1,4 juz", "≈ 0,5 juz", "≈ 1,6 juz", "≈ 0,7 juz", "≈ 1,4 juz",
         "≈ 0,7 juz", "≈ 0,6 juz", "≈ 1,6 juz", "≈ 0,5 juz"]
LAST = ["Hari ini", "Jum, 18 Des", "Hari ini", "Hari ini", "Hari ini", "Hari ini", "Kam, 17 Des", "Hari ini",
        "Hari ini", "Jum, 18 Des", "Hari ini", "Rab, 16 Des"]


def screen_students():
    head = trow([cell("No", 24, "muted", 500, 12, align="right"), cell("Nama santri", fill=True, color="muted", w=500,
                                                                        size=12),
                 cell("Kode", 64, "muted", 500, 12), cell("Wali santri", 150, "muted", 500, 12),
                 cell("Hafalan terakhir", 150, "muted", 500, 12), cell("Hafalan 30 juz", 124, "muted", 500, 12),
                 cell("Total hafal", 80, "muted", 500, 12), cell("Setor terakhir", 100, "muted", 500, 12)], head=True)
    rows = [head]
    for i, s in enumerate(STUDENTS):
        no, name, code, pos, st, _, states = s
        late = LAST[i] not in ("Hari ini",)
        rows.append(trow([cell(str(no), 24, "muted", align="right"), cell(name, fill=True, w=500, size=14),
                          cell(code, 64, "muted"), cell(WALI[i], 150), cell(pos, 150),
                          F("p", [pita(states)], width=124), cell(TOTAL[i], 80),
                          cell(LAST[i], 100, "accent" if LAST[i] == "Rab, 16 Des" else ("fg" if not late else "muted"),
                               500 if LAST[i] == "Rab, 16 Des" else 400)]))
    toolbar = F("alat", [segmented([("Aktif 12", None, None), ("Sudah keluar 1", None, None)], 0),
                         spacer(), text_input(placeholder="Cari nama, kode, atau wali", icon_name="search",
                                              trailing=kbd("/"), width=280, h=32)],
                gap=12, crossAlign="center", sizingH="fill")
    return shell("02-santri-terang", "Santri", ["Halaqah", "Santri"], [
        page_header("Santri", "Halaqah 3 · 12 santri aktif · diurutkan menurut nomor absen",
                    [button("Pindah halaqah", "secondary"), button("Tambah santri", "primary", icon_name="plus")]),
        toolbar, table("daftar-santri", rows),
        T("Hanif Syauqi belum setor 3 hari. Ditandai oranye bila lebih dari 2 hari berturut-turut tanpa setor.", 12,
          400, "muted", fill_w=True)])


# ---------- 03 Profil santri ----------
WEEKS = [("21 Sep", 30), ("28 Sep", 34), ("5 Okt", 18), ("12 Okt", 41), ("19 Okt", 36), ("26 Okt", 0),
         ("2 Nov", 28), ("9 Nov", 44), ("16 Nov", 39), ("23 Nov", 31), ("30 Nov", 47), ("7 Des", 35),
         ("14 Des", 15)]


def week_chart():
    mx = 50
    cols = []
    for lab, v in WEEKS[1:]:
        hh = max(2, int(120 * v / mx))
        cols.append(F(f"pekan {lab}", [T(str(v) if v else "libur", 11, 500, "fg" if v else "muted", tnum=True,
                                         align="center", sizingH="fill"),
                                       F("kolom", [box("isi", 28, hh, "c1" if v else "border", radius=3)],
                                         layout="vertical", mainAlign="max", crossAlign="center", width=28,
                                         height=120),
                                       T(lab, 11, 400, "muted", tnum=True, align="center", sizingH="fill")],
                      layout="vertical", gap=4, crossAlign="center", width=44))
    return F("grafik", [F("batang", cols, gap=6, crossAlign="max")], layout="vertical", gap=6)


HISTORY = [("Sab, 19 Des", "ziyadah", "Al-Mulk 16–30", "Lancar", "0"),
           ("Jum, 18 Des", "murajaah", "An-Naba’ – ‘Abasa", "Lancar", "1"),
           ("Kam, 17 Des", "murajaah", "Al-Mulk 1–15", "Cukup", "3"),
           ("Rab, 16 Des", "tasmi", "Juz 30", "Lancar", "2"),
           ("Sel, 15 Des", "murajaah", "At-Takwir – Al-Buruj", "Lancar", "0"),
           ("Sen, 14 Des", "murajaah", "An-Nas – Al-Fajr", "Perlu diulang", "6")]


def screen_profile():
    states = J30F
    summary = F("ringkas", [
        F("a", [T("594", 24, 700, tnum=True), T("ayat hafal", 12, 400, "muted")], layout="vertical", gap=0),
        F("b", [T("1 juz + 1 surah", 24, 700), T("juz 30 penuh · juz 29: Al-Mulk", 12, 400, "muted")],
          layout="vertical", gap=0),
        F("c", [T("Al-Mulk 30", 24, 700, tnum=True), T("hafalan terakhir, Sab 19 Des", 12, 400, "muted")],
          layout="vertical", gap=0)], gap=40)
    hafalan = card("hafalan", [summary, pita_large(states),
                               F("legenda", [F("l", [box("f", 10, 14, "primary", radius=2), T("Hafal", 12, 400,
                                                                                               "muted")],
                                               gap=6, crossAlign="max"),
                                             F("l", [box("p", 10, 7, "primary", radius=2),
                                                     T("Sebagian", 12, 400, "muted")], gap=6, crossAlign="max"),
                                             F("l", [box("e", 10, 3, "input", radius=1),
                                                     T("Belum", 12, 400, "muted")], gap=6, crossAlign="max")],
                                 gap=20)], title="Hafalan 30 juz")
    chart = card("grafik-pekan", [week_chart()], title="Berapa ayat ziyadah tiap pekan? (12 pekan terakhir)",
                 right=T("target 25 · rata-rata 33 ayat", 12, 500, "muted", tnum=True))
    left = F("kiri", [hafalan, chart], layout="vertical", gap=16, sizingH="fill")
    tgt = card("target", [
        F("t1", [icon("book-open", 16, "c1"), T("Ziyadah", 13, 500), spacer(),
                 T("15 dari 25 ayat · pekan ini", 13, 400, "muted", tnum=True)], gap=8, crossAlign="center",
          sizingH="fill"), bar(0.6, 292, color="primary"),
        F("t2", [icon("repeat", 16, "c2"), T("Murajaah", 13, 500), spacer(),
                 T("2 dari 2 hlm · hari ini", 13, 400, "muted", tnum=True)], gap=8, crossAlign="center",
          sizingH="fill"), bar(1.0, 292, color="success")], title="Target", gap=8,
        right=T("Ubah", 13, 600, "primary"))
    hist_rows = []
    for d, k, rng, fl, mis in HISTORY:
        ic, col = {"ziyadah": ("book-open", "c1"), "murajaah": ("repeat", "c2"), "tasmi": ("mic", "c3")}[k]
        hist_rows.append(F("riwayat", [icon(ic, 16, col),
                                       F("isi", [T(rng, 13, 500, tnum=True),
                                                 T(f"{d} · {fl} · salah {mis}", 12, 400,
                                                   "accent" if fl == "Perlu diulang" else "muted", tnum=True)],
                                         layout="vertical", gap=0, sizingH="fill")],
                             gap=10, crossAlign="center", sizingH="fill", padding=[6, 0, 6, 0], **border_bottom()))
    hist = card("riwayat", hist_rows, title="Riwayat setoran", right=T("Lihat semua", 13, 600, "primary"), gap=0)
    nilai = card("penilaian", [F("n", [icon("clipboard-check", 16, "c4"),
                                       F("i", [T("Ujian juz 30 · 88,50", 13, 600, tnum=True),
                                               T("Sab, 12 Des · Jayyid jiddan · lulus", 12, 400, "muted")],
                                         layout="vertical", gap=0, sizingH="fill")], gap=10, crossAlign="center",
                                 sizingH="fill")], title="Penilaian terakhir", gap=8)
    right = F("kanan", [tgt, hist, nilai], layout="vertical", gap=16, width=340)
    return shell("03-profil-santri-terang", "Santri", ["Halaqah", "Santri", "Ahmad Fauzan"], [
        page_header("Ahmad Fauzan", "MT-001 · Halaqah 3 · wali: Bpk. Hasan Basri",
                    [button("Rekap untuk wali", "secondary"), button("Catat setoran", "primary", icon_name="plus")],
                    back="Santri"),
        F("isi", [left, right], gap=16, sizingH="fill", crossAlign="min")])


# ---------- 04 Penilaian ----------
def ayah_line(widths, num, marks=()):
    """Satu baris ayat sebagai blok abu-abu (teks asli dari Tanzil, tidak ditampilkan di mockup)."""
    words = []
    for i, w in enumerate(widths):
        if i in marks:
            words.append(F("kata-ditandai", [box("kata", w, 12, "accent", radius=2, opacity=0.35)], padding=[4, 3, 4, 3],
                           fill=V("tintA"), cornerRadius=4, stroke=V("accent"), strokeWeight=1))
        else:
            words.append(box("kata", w, 12, "border", radius=2))
    words.append(F("nomor", [T(str(num), 11, 600, "muted", tnum=True)], width=24, height=24, cornerRadius=12,
                   stroke=V("input"), strokeWeight=1, mainAlign="center", crossAlign="center"))
    return F(f"ayat {num}", list(reversed(words)), gap=10, crossAlign="center", mainAlign="spaceBetween",
             sizingH="fill",
             height=44)


def screen_assessment():
    import random
    random.seed(7)
    lines = []
    marks = {12: [2], 15: [4], 18: [1]}
    for n in range(11, 21):
        ws = [random.choice([34, 46, 58, 70, 84]) for _ in range(random.choice([4, 5, 6, 7]))]
        lines.append(ayah_line(ws, n, marks.get(n, ())))
    note = F("catatan-teks", [icon("book-marked", 16, "muted"),
                              T("Baris di bawah mewakili teks ayat dari mushaf Tanzil. Teks asli tidak ditampilkan di "
                                "mockup.", 12, 400, "muted", fill_w=True)], gap=8, crossAlign="center", sizingH="fill",
                padding=[8, 12, 8, 12], fill=V("bg"), cornerRadius=6)
    tools = F("alat", [F("rentang", [icon_button("chevron-left"), T("An-Naba’ 11–20", 14, 600, tnum=True),
                                     icon_button("chevron-right")], gap=8, crossAlign="center"), spacer(),
                       segmented([("Lupa −2", None, "L"), ("Tersendat −1", None, "S"), ("Harakat −1", None, "H")], 0),
                       F("ukuran", [icon_button("minus"), T("28", 13, 500, "muted", tnum=True), icon_button("plus")],
                         gap=6, crossAlign="center")], gap=10, crossAlign="center", sizingH="fill",
                 padding=[0, 0, 12, 0], **border_bottom())
    sheet = card("lembar-ayat", [tools, note] + lines, gap=0, sizingV="fill", clip=True)
    score = F("nilai", [T("88,50", 40, 700, tnum=True),
                        F("ket", [T("Jayyid jiddan", 14, 600, "success"), T("batas lulus 70", 12, 400, "muted")],
                          layout="vertical", gap=0)], gap=12, crossAlign="center")
    crit = []
    for nm, how, wgt, val, sub in [("Hafalan", "100 − 6 kesalahan", "50%", "94", "47,00"),
                                   ("Tajwid", "isi langsung", "30%", "85", "25,50"),
                                   ("Fashahah", "isi langsung", "20%", "80", "16,00")]:
        ctrl = (T(val, 14, 600, tnum=True) if "kesalahan" in how else
                text_input(val, width=64, h=32, name="nilai-isi"))
        crit.append(F(f"kriteria {nm}", [F("n", [T(nm, 13, 600), T(f"{how} · bobot {wgt}", 12, 400, "muted")],
                                           layout="vertical", gap=0, sizingH="fill"), ctrl,
                                         T(sub, 13, 500, "muted", tnum=True, width=44, align="right")],
                      gap=10, crossAlign="center", sizingH="fill", padding=[8, 0, 8, 0], **border_bottom()))
    events = []
    for ay, kind, pts in [("An-Naba’ 12", "Lupa", "−2"), ("An-Naba’ 15", "Lupa", "−2"),
                          ("An-Naba’ 18", "Tersendat", "−1"), ("An-Naba’ 19", "Tersendat", "−1")]:
        events.append(F("kesalahan", [T(ay, 13, 500, tnum=True, sizingH="fill"), T(kind, 13, 400, "muted"),
                                      T(pts, 13, 600, "accent", tnum=True, width=24, align="right")],
                        gap=10, crossAlign="center", sizingH="fill", height=28))
    panel = card("nilai-berjalan", [score] + crit +
                 [F("kh", [T("Kesalahan hafalan", 13, 600), spacer(), T("4 · −6", 12, 500, "muted", tnum=True),
                           kbd("Ctrl Z")], gap=8, crossAlign="center", sizingH="fill", padding=[8, 0, 0, 0])] + events,
                 title="Nilai sementara", gap=6, width=340, sizingH="fixed", sizingV="fill")
    actions = [F("simpan", [icon("cloud-check", 16, "success"), T("Tersimpan 09.20", 13, 400, "muted", tnum=True)],
                 gap=6, crossAlign="center", padding=[0, 8, 0, 0]),
               button("Batalkan", "ghost"), button("Selesai dan simpan nilai", "primary")]
    return shell("04-penilaian-terang", "Penilaian", ["Halaqah", "Penilaian", "Ahmad Fauzan"], [
        page_header("Penilaian · Ahmad Fauzan", "Ujian juz 30 · An-Naba’ 1–40 · kriteria Tahfidz dasar (versi 2) · "
                                                "mulai 09.12", actions, back="Penilaian"),
        F("isi", [sheet, panel], gap=16, sizingH="fill", sizingV="fill")])


# ---------- 05 Kriteria nilai ----------
def screen_rubric():
    lst = []
    for nm, meta, on in [("Tahfidz dasar", "versi 2 · dipakai sejak 1 Des", True),
                         ("Ujian kenaikan juz", "versi 1 · belum dipakai", False),
                         ("Tasmi’ per juz", "versi 3 · dipakai sejak 2 Nov", False)]:
        lst.append(F("item", [F("t", [T(nm, 14, 600 if on else 500, "primary" if on else "fg"),
                                      T(meta, 12, 400, "muted")], layout="vertical", gap=0, sizingH="fill")],
                     padding=[10, 12, 10, 12], cornerRadius=6, fill=V("tintP") if on else "none", sizingH="fill"))
    left = card("daftar-kriteria", lst + [vspacer(), button("Buat kriteria baru", "secondary", icon_name="plus",
                                                            fill_w=True)],
                title="Kriteria nilai", gap=4, width=280, sizingH="fixed", sizingV="fill")
    hd = trow([cell("Kriteria", fill=True, color="muted", w=500, size=12), cell("Cara menilai", 200, "muted", 500, 12),
               cell("Bobot", 70, "muted", 500, 12, align="right"), cell("Nilai awal", 90, "muted", 500, 12,
                                                                         align="right")], head=True)
    rows = [hd] + [trow([cell(a, fill=True, w=500, size=14), cell(b, 200), cell(c, 70, align="right"),
                         cell(d, 90, align="right")])
                   for a, b, c, d in [("Hafalan", "dipotong tiap kesalahan", "50", "100"),
                                      ("Tajwid", "diisi langsung 0–100", "30", "—"),
                                      ("Fashahah", "diisi langsung 0–100", "20", "—")]]
    rows.append(trow([cell("Jumlah bobot", fill=True, w=600), F("ok", [icon("check", 16, "success"),
                                                                     T("100", 13, 600, "success", tnum=True)],
                                                              gap=4, crossAlign="center"), cell("", 90)],
                     fill="bg"))
    crit = table("kriteria", rows)
    rules = table("potongan", [trow([cell("Potongan pada Hafalan", fill=True, color="muted", w=500, size=12),
                                     cell("Pintasan", 60, "muted", 500, 12), cell("Poin", 60, "muted", 500, 12,
                                                                                align="right")], head=True)] +
                  [trow([cell(a, fill=True, size=14), F("k", [kbd(k)], width=60), cell(p, 60, "accent", 600,
                                                                                       align="right")])
                   for a, k, p in [("Lupa ayat atau kata", "L", "−2"), ("Tersendat, diulang sendiri", "S", "−1"),
                                   ("Salah harakat", "H", "−1")]], width=420)
    bands = table("predikat", [trow([cell("Predikat", fill=True, color="muted", w=500, size=12),
                                     cell("Rentang nilai", 120, "muted", 500, 12)], head=True)] +
                  [trow([cell(a, fill=True, size=14, w=500, color=c), cell(b, 120)])
                   for a, b, c in [("Mumtaz", "90 – 100", "fg"), ("Jayyid jiddan", "80 – di bawah 90", "fg"),
                                   ("Jayyid", "70 – di bawah 80", "fg"), ("Perlu mengulang", "di bawah 70", "accent")]],
                  sizingH="fill")
    info = F("info", [icon("circle-alert", 16, "muted"),
                      T("Mengubah kriteria membuat versi 3. Nilai yang sudah selesai tetap memakai versi 2.", 13, 400,
                        "muted", fill_w=True)], gap=8, crossAlign="center", sizingH="fill", padding=[10, 12, 10, 12],
                fill=V("bg"), cornerRadius=6)
    detail = card("detail", [info, crit, F("bawah", [rules, bands], gap=16, sizingH="fill", crossAlign="min"),
                             T("Batas lulus: 70. Nilai ditampilkan dua angka di belakang koma; kelulusan dihitung dari "
                               "nilai sebelum dibulatkan.", 12, 400, "muted", fill_w=True)],
                  title="Tahfidz dasar · versi 2", right=button("Ubah kriteria", "secondary"), gap=14, sizingV="fill")
    return shell("05-kriteria-nilai-terang", "Kriteria nilai", ["Persiapan", "Kriteria nilai"], [
        page_header("Kriteria nilai", "Cara menghitung nilai penilaian hafalan. Dipakai di layar Penilaian."),
        F("isi", [left, detail], gap=16, sizingH="fill", sizingV="fill")])


# ---------- 06 Rekap wali ----------
def screen_guardian():
    def check(label, on=True):
        box_ = F("cek", [icon("check", 14, "pfg")] if on else [], width=18, height=18, cornerRadius=4,
                 fill=V("primary") if on else V("card"), stroke=V("primary" if on else "input"), strokeWeight=1,
                 mainAlign="center", crossAlign="center")
        return F(f"pilih {label}", [box_, T(label, 13, 400)], gap=8, crossAlign="center", height=28)
    settings = card("pengaturan-rekap", [
        field("Santri", F("pilih", [T("Ahmad Fauzan", 14, 500), spacer(), icon("chevron-down", 16, "muted")],
                          height=36, padding=[0, 10, 0, 10], crossAlign="center", cornerRadius=6, stroke=V("input"),
                          strokeWeight=1, sizingH="fill")),
        field("Periode", segmented([("Pekan ini", None, None), ("Bulan ini", None, None), ("Atur", None, None)], 1,
                                   fill_w=True, h=36), helper="1–19 Desember 2026"),
        F("isi-rekap", [T("Yang dimuat", 13, 500), check("Setoran harian"), check("Target"),
                        check("Penilaian"), check("Catatan guru"), check("Hari tidak setor", False)],
          layout="vertical", gap=2, sizingH="fill"),
        vspacer(),
        button("Cetak atau simpan PDF", "primary", fill_w=True),
        button("Salin teks WhatsApp", "secondary", fill_w=True)],
        title="Rekap untuk wali", width=280, sizingH="fixed", sizingV="fill", gap=14)

    def line(a, b):
        return F("l", [T(a, 9, 400, "muted", sizingH="fill"), T(b, 9, 600, tnum=True)], sizingH="fill",
                 padding=[3, 0, 3, 0], **border_bottom())
    a4 = F("a4", [
        F("kop", [F("k", [T("Rekap Hafalan Bulan Desember 2026", 13, 700), T("Halaqah 3 · 1–19 Desember 2026", 9,
                                                                             400, "muted")],
                    layout="vertical", gap=2, sizingH="fill")], sizingH="fill", padding=[0, 0, 8, 0], **border_bottom()),
        F("nama", [T("Ahmad Fauzan", 12, 600), T("MT-001", 9, 400, "muted")], gap=6, crossAlign="center"),
        T("Hafalan 30 juz", 9, 600), F("pita", [pita(J30F, seg_w=9, h=16, gap=2)]),
        T("Juz 30 penuh dan juz 29 sampai Al-Mulk 30 · 594 ayat", 9, 400, "muted", fill_w=True),
        F("tabel", [line("Ziyadah", "58 ayat"), line("Murajaah", "18 halaman"), line("Tasmi’", "1 kali (juz 30)"),
                    line("Hari setor", "14 dari 16 hari"), line("Target ziyadah", "tercapai 2 dari 3 pekan")],
          layout="vertical", sizingH="fill"),
        T("Penilaian", 9, 600), F("tabel2", [line("Ujian juz 30 · Sab, 12 Des", "88,50 · Jayyid jiddan")],
                                  layout="vertical", sizingH="fill"),
        T("Catatan guru", 9, 600),
        T("Ananda lancar di Al-Mulk. Mohon dibantu murajaah An-Naba’ sampai ‘Abasa di rumah setelah Maghrib.", 9,
          400, fill_w=True),
        vspacer(),
        F("ttd", [spacer(), F("t", [T("Guru halaqah", 9, 400, "muted"), box("ruang", 80, 28, None),
                                    T("Ust. Mahmud", 9, 600)], layout="vertical", gap=2, crossAlign="center")],
          sizingH="fill")],
        layout="vertical", width=420, height=594, padding=28, gap=8, fill="#FFFFFF", stroke=V("border"),
        strokeWeight=1)
    preview = F("pratinjau", [F("lbl", [T("Pratinjau cetak · A4", 12, 500, "muted")]), a4], layout="vertical", gap=8,
                sizingV="fill", sizingH="fill", crossAlign="center")
    wa_text = ("Assalamu’alaikum, Bpk. Hasan Basri.\nRekap hafalan Ahmad Fauzan, 1–19 Des 2026:\n"
               "• Ziyadah 58 ayat, sekarang di Al-Mulk 30\n• Murajaah 18 halaman\n• Setor 14 dari 16 hari\n"
               "• Ujian juz 30: 88,50 (Jayyid jiddan)\nCatatan: mohon dibantu murajaah An-Naba’ sampai ‘Abasa "
               "di rumah setelah Maghrib.\nJazakumullah khairan. Ust. Mahmud")
    wa = card("teks-wa", [F("t", [T(wa_text, 13, 400, lh="150%", fill_w=True)], padding=12, fill=V("bg"),
                            cornerRadius=6, sizingH="fill"),
                          T("Teks disalin ke papan klip. Aplikasi tidak mengirim pesan sendiri.", 12, 400, "muted",
                            fill_w=True)],
              title="Teks WhatsApp", width=320, sizingH="fixed", sizingV="fill", gap=10)
    return shell("06-rekap-wali-terang", "Rekap hafalan", ["Laporan", "Rekap untuk wali"], [
        F("isi", [settings, preview, wa], gap=16, sizingH="fill", sizingV="fill")])


# ---------- 07 Cadangan data ----------
def screen_backup():
    status_card = card("status", [
        F("s", [icon("shield-check", 20, "success"),
                F("t", [T("Data terakhir dicadangkan Jum, 18 Des 2026 pukul 21.10", 14, 600, tnum=True),
                        T("File terenkripsi dengan kata sandi · 2,4 MB · folder Dokumen/Cadangan Tahfidz", 13, 400,
                          "muted", tnum=True)], layout="vertical", gap=2, sizingH="fill"),
                button("Cadangkan sekarang", "primary", icon_name="hard-drive-download")],
          gap=12, crossAlign="center", sizingH="fill")])
    hd = trow([cell("Waktu", fill=True, color="muted", w=500, size=12), cell("Ukuran", 80, "muted", 500, 12),
               cell("Isi", 230, "muted", 500, 12), cell("", 80)], head=True)
    rows = [hd]
    for t, sz, isi in [("18 Des 2026, 21.10", "2,4 MB", "12 santri · 214 setoran · 9 penilaian"),
                       ("11 Des 2026, 21.04", "2,2 MB", "12 santri · 168 setoran · 7 penilaian"),
                       ("4 Des 2026, 20.58", "2,0 MB", "12 santri · 121 setoran · 6 penilaian"),
                       ("27 Nov 2026, 21.15", "1,9 MB", "11 santri · 80 setoran · 4 penilaian")]:
        rows.append(trow([cell(t, fill=True, w=500, size=14), cell(sz, 80, "muted"), cell(isi, 230, "muted"),
                          F("a", [T("Pulihkan…", 13, 600, "primary")], width=80, mainAlign="max")]))
    history = card("riwayat", [table("riwayat-cadangan", rows)], title="Riwayat cadangan")
    setting = card("pengaturan", [
        F("r1", [F("t", [T("Kata sandi cadangan", 14, 500), T("Wajib untuk membuka file cadangan. Simpan baik-baik; "
                                                              "tanpa kata sandi file tidak bisa dibuka.", 12, 400,
                                                              "muted", fill_w=True)],
                   layout="vertical", gap=2, sizingH="fill"), button("Ganti kata sandi", "secondary")],
          gap=12, crossAlign="center", sizingH="fill"),
        F("r2", [F("t", [T("Pengingat cadangan", 14, 500),
                         T("Muncul di menu samping setelah 7 hari tanpa cadangan.", 12, 400, "muted")],
                   layout="vertical", gap=2, sizingH="fill"),
                 segmented([("3 hari", None, None), ("7 hari", None, None), ("Tidak", None, None)], 1)],
          gap=12, crossAlign="center", sizingH="fill")], title="Pengaturan", gap=16)
    restore = card("pulihkan", [
        F("w", [icon("triangle-alert", 16, "warning"),
                T("Memulihkan akan mengganti seluruh data sekarang dengan isi file cadangan. Sebelum mulai, aplikasi "
                  "menampilkan isi file dan meminta Anda mengetik GANTI DATA.", 13, 400, fill_w=True)],
          gap=8, sizingH="fill"),
        button("Pilih file cadangan…", "secondary")], title="Pulihkan dari file", gap=12)
    return shell("07-cadangan-data-terang", "Cadangan data", ["Lainnya", "Cadangan data"], [
        page_header("Cadangan data", "Semua data tersimpan di komputer ini saja. Cadangkan rutin ke flashdisk atau "
                                     "folder lain."),
        status_card,
        F("isi", [F("kiri", [history], layout="vertical", sizingH="fill"),
                  F("kanan", [setting, restore], layout="vertical", gap=16, width=440)], gap=16, sizingH="fill",
          crossAlign="min")])


SCREENS = [("02-santri", screen_students), ("03-profil-santri", screen_profile),
           ("04-penilaian", screen_assessment), ("05-kriteria-nilai", screen_rubric),
           ("06-rekap-wali", screen_guardian), ("07-cadangan-data", screen_backup)]
