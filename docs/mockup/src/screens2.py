"""Layar 08–19: menu sisanya, pengaturan, mulai pertama kali, dialog, dan keadaan libur."""
from components import (H, STUDENTS, W, border_bottom, box, brand_mark, button, field, icon_button, kbd,
                        segmented, spacer, status, text_input, topbar, vspacer, NAV, nav_item)
from fc import F, T, V, icon
from screens import ayah_line, bar, card, cell, page_header, shell, table, trow


def check(label, on=True, muted=False):
    b = F("cek", [icon("check", 14, "pfg")] if on else [], width=18, height=18, cornerRadius=4,
          fill=V("primary") if on else V("card"), stroke=V("primary" if on else "input"), strokeWeight=1,
          mainAlign="center", crossAlign="center")
    return F(f"pilih {label}", [b, T(label, 13, 400, "muted" if muted else "fg")], gap=8, crossAlign="center",
             height=28)


def select(value, width=None):
    p = dict(height=36, padding=[0, 10, 0, 10], crossAlign="center", cornerRadius=6, stroke=V("input"),
             strokeWeight=1, fill=V("card"))
    if width:
        p["width"] = width
    else:
        p["sizingH"] = "fill"
    return F("pilihan", [T(value, 14, 500), spacer(), icon("chevron-down", 16, "muted")], **p)


def list_item(title, meta, on=False, right=None):
    kids = [F("t", [T(title, 14, 600 if on else 500, "primary" if on else "fg"), T(meta, 12, 400, "muted")],
              layout="vertical", gap=0, sizingH="fill")]
    if right:
        kids.append(right)
    return F("item", kids, padding=[10, 12, 10, 12], cornerRadius=6, fill=V("tintP") if on else "none",
             sizingH="fill", crossAlign="center")


def info(text, ic="circle-alert", color="muted"):
    return F("info", [icon(ic, 16, color), T(text, 13, 400, "muted", fill_w=True)], gap=8, crossAlign="center",
             sizingH="fill", padding=[10, 12, 10, 12], fill=V("bg"), cornerRadius=6)


def th(label, width=None, fill=False, right=False):
    return cell(label, width, "muted", 500, 12, fill=fill, **({"align": "right"} if right else {}))


# ---------- 08 Penilaian: daftar ----------
def screen_assessments():
    rows = [trow([th("Tanggal", 110), th("Santri", fill=True), th("Kegiatan", 130), th("Rentang", 170),
                  th("Nilai", 60, right=True), th("Predikat", 120), th("", 120)], head=True)]
    data = [("Sab, 19 Des", "Ahmad Fauzan", "Ujian juz 30", "An-Naba’ 1–40", "—", "—", "draft"),
            ("Sab, 12 Des", "Ahmad Fauzan", "Ujian juz 30", "An-Nas – Al-Fajr", "88,50", "Jayyid jiddan", "ok"),
            ("Sab, 12 Des", "Naufal Hakim", "Tasmi’", "Juz 30", "92,00", "Mumtaz", "ok"),
            ("Kam, 10 Des", "Hafidz Nur Ikhsan", "Ujian juz 30", "An-Nas – Al-Ghasyiyah", "81,25", "Jayyid jiddan",
             "ok"),
            ("Sab, 5 Des", "Zaid Al-Farisi", "Ujian juz 30", "An-Nas – Al-‘Alaq", "64,00", "Perlu mengulang",
             "ok"),
            ("Sab, 5 Des", "Fathan Mubina", "Ujian juz 30", "An-Nas – Al-Fajr", "86,75", "Jayyid jiddan", "ok"),
            ("Sab, 28 Nov", "Yusuf Habibi", "Ujian juz 30", "An-Nas – Al-Fajr", "—", "—", "void"),
            ("Sab, 28 Nov", "Ilyas Ramadhan", "Ujian juz 30", "An-Nas – Al-Qadr", "90,50", "Mumtaz", "ok")]
    for d, s, k, r, n, p, st in data:
        if st == "draft":
            end = F("a", [T("Lanjutkan", 13, 600, "primary")], width=120, mainAlign="max")
            pred = F("p", [status("belum")], width=120)
        elif st == "void":
            end = F("a", [T("Dibatalkan", 13, 500, "muted")], width=120, mainAlign="max")
            pred = cell("—", 120, "muted")
        else:
            end = F("a", [T("Lihat", 13, 600, "primary")], width=120, mainAlign="max")
            pred = cell(p, 120, "accent" if p == "Perlu mengulang" else "fg", 500)
        rows.append(trow([cell(d, 110, "muted"), cell(s, fill=True, w=500, size=14), cell(k, 130), cell(r, 170),
                          cell(n, 60, w=600, align="right"), pred, end]))
    # status("belum") memberi teks "Belum setor"; untuk daftar penilaian ganti teksnya
    draft_pred = rows[1]["children"][5]
    draft_pred["children"][0]["children"][1]["text"] = "Belum selesai"
    return shell("08-daftar-penilaian-terang", "Penilaian", ["Halaqah", "Penilaian"], [
        page_header("Penilaian", "Ujian dan tasmi’ yang dinilai dengan kriteria nilai. Setoran harian dicatat di "
                                 "Hari ini.", [button("Mulai penilaian", "primary", icon_name="plus")]),
        F("alat", [segmented([("Semua", None, None), ("Belum selesai 1", None, None), ("Selesai", None, None),
                              ("Dibatalkan", None, None)], 0), spacer(),
                   text_input(placeholder="Cari santri", icon_name="search", trailing=kbd("/"), width=240, h=32)],
          gap=12, crossAlign="center", sizingH="fill"),
        table("daftar-penilaian", rows)])


# ---------- 09 Al-Qur'an ----------
SURAH = [(78, "An-Naba’", 40), (79, "An-Nazi‘at", 46), (80, "‘Abasa", 42), (81, "At-Takwir", 29),
         (82, "Al-Infithar", 19), (83, "Al-Muthaffifin", 36), (84, "Al-Insyiqaq", 25), (85, "Al-Buruj", 22),
         (86, "Ath-Thariq", 17), (87, "Al-A‘la", 19), (88, "Al-Ghasyiyah", 26)]


def screen_quran():
    items = []
    for no, nm, ay in SURAH:
        on = no == 78
        items.append(F("surah", [T(str(no), 12, 500, "muted", tnum=True, width=24, align="right"),
                                 T(nm, 14, 600 if on else 500, "primary" if on else "fg", sizingH="fill"),
                                 T(f"{ay} ayat", 12, 400, "muted", tnum=True)],
                       gap=10, crossAlign="center", sizingH="fill", height=36, padding=[0, 10, 0, 6],
                       cornerRadius=6, fill=V("tintP") if on else "none"))
    left = card("daftar-surah", [segmented([("Surah", None, None), ("Juz", None, None), ("Halaman", None, None)],
                                           0, fill_w=True),
                                 text_input(placeholder="Cari surah", icon_name="search", h=32),
                                 T("Juz 30", 12, 500, "muted")] + items,
                width=280, sizingH="fixed", sizingV="fill", gap=4, clip=True)
    import random
    random.seed(3)
    lines = [ayah_line([random.choice([40, 52, 64, 76, 90]) for _ in range(random.choice([5, 6, 7]))], n)
             for n in range(1, 11)]
    head = F("kepala", [F("t", [T("An-Naba’", 16, 600), T("Surah ke-78 · 40 ayat · Makkiyah · juz 30 · halaman "
                                                         "582–583", 12, 400, "muted", tnum=True)],
                          layout="vertical", gap=0, sizingH="fill"),
                        F("hal", [icon_button("chevron-left"), T("Halaman 582", 13, 600, tnum=True),
                                  icon_button("chevron-right")], gap=8, crossAlign="center"),
                        F("ukuran", [icon_button("minus"), T("28", 13, 500, "muted", tnum=True),
                                     icon_button("plus")], gap=6, crossAlign="center")],
                gap=16, crossAlign="center", sizingH="fill", padding=[0, 0, 12, 0], **border_bottom())
    basmalah = F("basmalah", [box("b", 260, 14, "border", radius=3)], mainAlign="center", sizingH="fill",
                 padding=[14, 0, 6, 0])
    note = info("Blok abu-abu mewakili teks ayat. Aplikasi menampilkan teks mushaf Tanzil (Utsmani) apa adanya.",
                "book-marked")
    foot = T("Teks Al-Qur’an: Tanzil Quran Text (Uthmani, versi 1.1) · CC BY 3.0 · tanzil.net", 11, 400, "muted",
             fill_w=True, align="center")
    reader = card("bacaan", [head, note, basmalah] + lines + [vspacer(), foot], gap=0, sizingV="fill", clip=True)
    return shell("09-al-quran-terang", "Al-Qur’an", ["Halaqah", "Al-Qur’an", "An-Naba’"], [
        F("isi", [left, reader], gap=16, sizingH="fill", sizingV="fill")])


# ---------- 10 Rekap hafalan (halaqah) ----------
RECAP = [("Ahmad Fauzan", 15, 25, "8", 6, 0), ("Muhammad Rafi Pratama", 30, 25, "5", 5, 0),
         ("Ilyas Ramadhan", 0, 0, "9", 6, 1), ("Hafidz Nur Ikhsan", 28, 25, "6", 6, 0),
         ("Zaid Al-Farisi", 12, 20, "4", 5, 2), ("Naufal Hakim", 26, 25, "7", 6, 0),
         ("Rizky Maulana", 9, 20, "3", 4, 0), ("Fathan Mubina", 25, 25, "6", 6, 0),
         ("Umar Abdullah", 18, 20, "5", 6, 1), ("Daffa Alfarizi", 6, 20, "2", 3, 0),
         ("Yusuf Habibi", 27, 25, "6", 6, 0), ("Hanif Syauqi", 0, 20, "1", 2, 0)]


def screen_recap():
    rows = [trow([th("Santri", fill=True), th("Ziyadah pekan ini", 230), th("Murajaah", 80, right=True),
                  th("Hari setor", 90, right=True), th("Perlu diulang", 100, right=True), th("Target", 140)],
                 head=True)]
    for nm, z, t, m, d, ul in RECAP:
        if t == 0:
            tgt = cell("murajaah saja", 140, "muted")
            zcell = cell("—", 230, "muted")
        else:
            ok = z >= t
            zcell = F("z", [T(f"{z} / {t} ayat", 13, 500, tnum=True, width=86), bar(min(1, z / t), 120,
                                                                                        color="primary")],
                      gap=12, crossAlign="center", width=230)
            tgt = (F("t", [icon("circle-check", 16, "success"), T("Tercapai", 13, 500, "success")], gap=6,
                     crossAlign="center", width=140) if ok else
                   F("t", [icon("circle-dashed", 16, "accent"), T(f"Kurang {t - z} ayat", 13, 500, "accent")],
                     gap=6, crossAlign="center", width=140))
        rows.append(trow([cell(nm, fill=True, w=500, size=14), zcell, cell(f"{m} hlm", 80, align="right"),
                          cell(f"{d} dari 6", 90, "accent" if d <= 3 else "fg", align="right"),
                          cell(str(ul) if ul else "—", 100, "accent" if ul else "muted", align="right"), tgt]))
    actions = [segmented([("Pekan ini", None, None), ("Bulan ini", None, None), ("Atur tanggal", None, None)], 0,
                         h=36), button("Unduh CSV", "secondary", icon_name="download")]
    return shell("10-rekap-hafalan-terang", "Rekap hafalan", ["Laporan", "Rekap hafalan"], [
        page_header("Rekap hafalan", "Halaqah 3 · Sen 14 – Sab 19 Des 2026 · 6 hari halaqah", actions),
        T("Siapa yang belum mencapai target ziyadah pekan ini?", 16, 600),
        table("rekap", rows),
        T("5 dari 11 santri bertarget sudah tercapai. Klik nama untuk membuka profil dan rekap untuk wali.", 12,
          400, "muted", fill_w=True)])


# ---------- 11 Kelompok halaqah ----------
def screen_groups():
    groups = card("daftar-halaqah", [list_item("Halaqah 1", "10 santri"), list_item("Halaqah 2", "11 santri"),
                                     list_item("Halaqah 3", "12 santri", on=True), list_item("Halaqah tahsin",
                                                                                              "8 santri"),
                                     T("Diarsipkan", 12, 500, "muted"),
                                     list_item("Halaqah Ramadhan 2026", "selesai 30 Mar"),
                                     vspacer(), button("Buat halaqah baru", "secondary", icon_name="plus",
                                                       fill_w=True)],
                  title="Kelompok halaqah", width=280, sizingH="fixed", sizingV="fill", gap=4)
    rows = [trow([F("c", [check("", False)], width=24), th("Nama santri", fill=True), th("Kode", 70),
                  th("Bergabung", 110), th("Hafalan terakhir", 160)], head=True)]
    joined = ["15 Jul 2026"] * 10 + ["2 Sep 2026", "2 Sep 2026"]
    for i, s in enumerate(STUDENTS):
        rows.append(trow([F("c", [check("", i in (9, 11))], width=24), cell(s[1], fill=True, w=500, size=14),
                          cell(s[2], 70, "muted"), cell(joined[i], 110, "muted"), cell(s[3], 160)], h=38))
    sel_bar = F("terpilih", [T("2 santri dipilih", 13, 600), spacer(), button("Pindahkan ke halaqah lain…",
                                                                                "secondary", h=32)],
                gap=12, crossAlign="center", sizingH="fill", padding=[8, 12, 8, 12], fill=V("tintP"),
                cornerRadius=6)
    detail = card("detail", [sel_bar, table("anggota", rows)], title="Halaqah 3 · 12 santri",
                  right=F("aksi", [button("Ganti nama", "ghost", h=32), button("Arsipkan", "ghost", h=32),
                                   button("Tambah santri", "secondary", icon_name="user-plus", h=32)], gap=4),
                  gap=12, sizingV="fill", clip=True)
    return shell("11-kelompok-halaqah-terang", "Kelompok halaqah", ["Persiapan", "Kelompok halaqah"], [
        F("isi", [groups, detail], gap=16, sizingH="fill", sizingV="fill")])


# ---------- 12 Kurikulum hafalan ----------
def screen_program():
    progs = card("daftar-kurikulum", [list_item("Juz 30 untuk kelas 7", "versi 2 · 12 santri", on=True),
                                      list_item("Juz 29 untuk kelas 8", "versi 1 · 11 santri"),
                                      list_item("Tasmi’ juz 30", "versi 1 · belum diterbitkan"),
                                      vspacer(), button("Buat kurikulum baru", "secondary", icon_name="plus",
                                                        fill_w=True)],
                 title="Kurikulum hafalan", width=280, sizingH="fixed", sizingV="fill", gap=4)
    rows = [trow([th("Urutan", 50, right=True), th("Rentang hafalan", fill=True), th("Ayat", 60, right=True),
                  th("Target selesai", 120), th("Sudah hafal", 150)], head=True)]
    data = [("An-Nas – Al-Qadr", 111, "Agu 2026", 12), ("Al-‘Alaq – Adh-Dhuha", 46, "Agu 2026", 12),
            ("Al-Lail – Al-Fajr", 86, "Sep 2026", 11), ("Al-Ghasyiyah – Ath-Thariq", 62, "Okt 2026", 9),
            ("Al-Buruj – Al-Muthaffifin", 83, "Okt 2026", 7), ("Al-Infithar – ‘Abasa", 90, "Nov 2026", 6),
            ("An-Nazi‘at – An-Naba’", 86, "Des 2026", 4)]
    for i, (r, a, t, done) in enumerate(data, 1):
        rows.append(trow([cell(str(i), 50, "muted", align="right"), cell(r, fill=True, w=500, size=14),
                          cell(str(a), 60, align="right"), cell(t, 120, "muted"),
                          F("s", [bar(done / 12, 80), T(f"{done} dari 12", 12, 400, "muted", tnum=True)], gap=8,
                            crossAlign="center", width=150)]))
    rows.append(trow([cell("", 50), cell("Jumlah", fill=True, w=600), cell("564", 60, w=600, align="right"),
                      cell("1 juz", 120, "muted"), cell("", 150)], fill="bg"))
    detail = card("detail", [
        T("Hafalan juz 30 dari An-Nas mundur ke An-Naba’, satu semester. Berlaku 15 Jul – 19 Des 2026.", 13, 400,
          "muted", fill_w=True),
        info("Versi 2 terbit 1 Agu 2026. Mengubah urutan membuat versi 3; santri tetap di versi 2 sampai "
             "dipindahkan."),
        table("urutan", rows)],
        title="Juz 30 untuk kelas 7 · versi 2",
        right=F("aksi", [button("Atur peserta", "ghost", h=32), button("Ubah urutan", "secondary", h=32)], gap=4),
        gap=12, sizingV="fill")
    return shell("12-kurikulum-hafalan-terang", "Kurikulum hafalan", ["Persiapan", "Kurikulum hafalan"], [
        F("isi", [progs, detail], gap=16, sizingH="fill", sizingV="fill")])


# ---------- 13 Kalender libur ----------
CW = 94


def screen_calendar():
    days = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Ahd"]
    head = F("hari", [T(d, 12, 500, "muted", align="center", width=CW) for d in days], gap=4)
    weeks = []
    day = 1 - 1  # Des 2026 mulai Selasa
    special = {10: "Ujian semester"}
    for wk in range(5):
        cells = []
        for col in range(7):
            n = wk * 7 + col  # 0 = Senin 30 Nov
            d = n  # 1 Des = indeks 1
            if d < 1 or d > 31:
                cells.append(F("kosong", [], width=CW, height=72))
                continue
            sunday = col == 6
            semester = d >= 21
            off = sunday or d in special or semester
            today = d == 19
            label = "Libur pekanan" if sunday else special.get(d, "Libur semester" if semester else "")
            kids = [F("n", [T(str(d), 13, 700 if today else 500, "pfg" if today else ("c6" if off else "fg"),
                              tnum=True)], width=24, height=24, cornerRadius=12, mainAlign="center",
                      crossAlign="center", fill=V("primary") if today else "none")]
            if label and not (semester and not sunday and d not in (21,)):
                kids.append(T(label, 11, 500, "c6", fill_w=True))
            cells.append(F(f"tgl {d}", kids, layout="vertical", gap=2, padding=6, width=CW, height=72,
                           cornerRadius=6, fill=V("bg") if off else V("card"), stroke=V("border"), strokeWeight=1))
        weeks.append(F(f"pekan {wk}", cells, gap=4))
    grid = card("bulan", [F("nav", [icon_button("chevron-left"), T("Desember 2026", 16, 600),
                                    icon_button("chevron-right"), spacer(),
                                    F("leg", [icon("calendar-off", 16, "c6"), T("hari libur", 12, 400, "muted")],
                                      gap=6, crossAlign="center")], gap=8, crossAlign="center", sizingH="fill"),
                          head] + weeks, gap=6, sizingV="fill")
    weekly = card("pekanan", [T("Hari halaqah tidak berjalan setiap pekan.", 12, 400, "muted", fill_w=True)] +
                  [check(d, d == "Ahad") for d in ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Ahad"]],
                  title="Libur pekanan", gap=2)
    special_card = card("khusus", [
        F("l1", [F("t", [T("Kam, 10 Des 2026", 13, 600, tnum=True), T("Ujian semester", 12, 400, "muted")],
                   layout="vertical", gap=0, sizingH="fill"), icon_button("trash-2")], crossAlign="center",
          sizingH="fill"),
        F("l2", [F("t", [T("21 Des 2026 – 2 Jan 2027", 13, 600, tnum=True), T("Libur semester", 12, 400, "muted")],
                   layout="vertical", gap=0, sizingH="fill"), icon_button("trash-2")], crossAlign="center",
          sizingH="fill"),
        button("Tambah hari libur", "secondary", icon_name="plus", fill_w=True)], title="Libur khusus", gap=10)
    right = F("kanan", [weekly, special_card,
                        info("Hari libur tidak dihitung pada hari setor, target harian, dan runtun setoran.")],
              layout="vertical", gap=16, width=320)
    return shell("13-kalender-libur-terang", "Kalender libur", ["Persiapan", "Kalender libur"], [
        F("isi", [grid, right], gap=16, sizingH="fill", sizingV="fill")])


# ---------- 14–16 Pengaturan ----------
TABS = ["Umum", "Setoran dan kelancaran", "Riwayat perubahan", "Tentang aplikasi"]


def tabs(active):
    items = []
    for t in TABS:
        on = t == active
        items.append(F(f"tab {t}", [T(t, 14, 600 if on else 500, "primary" if on else "muted")],
                       padding=[0, 2, 0, 2], height=40, crossAlign="center", stroke=V("primary" if on else "border"),
                       strokeTopWeight=0, strokeLeftWeight=0, strokeRightWeight=0, strokeBottomWeight=2 if on else 0))
    return F("tab", items, gap=24, sizingH="fill", **border_bottom())


def settings_shell(key, active, body):
    return shell(key, "Pengaturan", ["Lainnya", "Pengaturan", active], [
        page_header("Pengaturan", "Berlaku untuk seluruh aplikasi di komputer ini."), tabs(active)] + body)


def screen_settings():
    umum = card("umum", [
        F("r", [field("Nama guru", text_input("Ust. Mahmud")),
                field("Nama pondok atau sekolah", text_input(placeholder="Ditulis di kop rekap wali"))],
          gap=16, sizingH="fill"),
        F("r2", [field("Awal pekan", segmented([("Senin", None, None), ("Sabtu", None, None), ("Ahad", None, None)],
                                               0, fill_w=True, h=36)),
                 field("Kriteria nilai yang langsung dipilih", select("Tahfidz dasar"))], gap=16, sizingH="fill"),
        field("Penutup rekap wali", F("ta", [T("Jazakumullah khairan. Ust. Mahmud", 14, 400)], height=56,
                                      sizingH="fill", padding=[8, 10, 8, 10], cornerRadius=6, stroke=V("input"),
                                      strokeWeight=1, fill=V("card")),
              helper="Ditambahkan di akhir teks WhatsApp dan di bawah rekap cetak.")],
        title="Umum", gap=14)
    tampil = card("tampilan", [
        field("Tema", segmented([("Terang", "sun", None), ("Gelap", "moon", None), ("Ikuti sistem", "monitor", None)],
                                2, fill_w=True, h=36)),
        field("Ukuran huruf ayat", F("ukuran", [icon_button("minus", 36),
                                                F("v", [T("28 px", 14, 600, tnum=True)], width=64, height=36,
                                                  mainAlign="center", crossAlign="center"),
                                                icon_button("plus", 36), spacer(),
                                                T("22–40 px", 12, 400, "muted", tnum=True)],
                                     gap=6, crossAlign="center", sizingH="fill")),
        field("Pengingat cadangan", segmented([("3 hari", None, None), ("7 hari", None, None),
                                               ("Tidak", None, None)], 1, fill_w=True, h=36))],
        title="Tampilan dan pengingat", gap=14, width=420, sizingH="fixed")
    return settings_shell("14-pengaturan-terang", "Umum", [
        F("isi", [umum, tampil], gap=16, sizingH="fill", crossAlign="min"),
        F("aksi", [spacer(), T("Perubahan tersimpan sendiri", 12, 400, "muted")], sizingH="fill")])


def screen_settings_kinds():
    def row(name, meta, tags=(), handle=True):
        kids = []
        if handle:
            kids.append(icon("grip-vertical", 16, "muted"))
        kids += [F("t", [T(name, 14, 500), T(meta, 12, 400, "muted")], layout="vertical", gap=0, sizingH="fill")]
        kids += list(tags)
        kids.append(icon_button("pencil"))
        return F("baris", kids, gap=10, crossAlign="center", sizingH="fill", padding=[8, 0, 8, 0], **border_bottom())
    kinds = card("jenis", [
        T("Jenis kegiatan di penilaian. Hanya yang dihitung yang menambah hafalan santri.", 12, 400, "muted",
          fill_w=True),
        row("Setoran", "dihitung sebagai hafalan", [F("x", [icon("check", 14, "success"),
                                                            T("dihitung", 12, 500, "success")], gap=4,
                                                      crossAlign="center")], handle=False),
        row("Murajaah", "tidak menambah hafalan", handle=False),
        row("Tasmi’", "dihitung sebagai hafalan", [F("x", [icon("check", 14, "success"),
                                                           T("dihitung", 12, 500, "success")], gap=4,
                                                     crossAlign="center")], handle=False),
        button("Tambah jenis kegiatan", "secondary", icon_name="plus")], title="Jenis kegiatan penilaian", gap=4)
    lv = card("kelancaran", [
        T("Pilihan Kelancaran di formulir setoran. Tombol 1–3 mengikuti urutan ini; geser untuk mengubah urutan.",
          12, 400, "muted", fill_w=True),
        row("Lancar", "tombol 1"), row("Cukup", "tombol 2"),
        row("Perlu diulang", "tombol 3 · setoran tidak dihitung sampai diulang",
            [F("x", [icon("rotate-ccw", 14, "accent"), T("diulang", 12, 500, "accent")], gap=4,
               crossAlign="center")]),
        button("Tambah tingkat", "secondary", icon_name="plus")], title="Tingkat kelancaran", gap=4)
    return settings_shell("15-pengaturan-setoran-terang", "Setoran dan kelancaran", [
        F("isi", [lv, kinds], gap=16, sizingH="fill", crossAlign="min")])


def screen_audit():
    rows = [trow([th("Waktu", 150), th("Perubahan", fill=True), th("Alasan", 260)], head=True)]
    data = [("Sab, 19 Des · 09.31", "Setoran Zaid Al-Farisi (At-Takwir 1–29): kelancaran Cukup → Perlu diulang",
             "salah dengar, dicek ulang"),
            ("Sab, 19 Des · 07.02", "Setoran Rizky Maulana (An-Nazi‘at 1–46) dihapus", "tercatat dua kali"),
            ("Jum, 18 Des · 21.10", "Data dicadangkan ke Dokumen/Cadangan Tahfidz", "—"),
            ("Kam, 17 Des · 10.15", "Target ziyadah Hafidz Nur Ikhsan: 20 → 25 ayat per pekan", "—"),
            ("Sab, 12 Des · 11.40", "Nilai Yusuf Habibi (Ujian juz 30) dibatalkan", "santri sakit, diulang pekan depan"),
            ("Sab, 12 Des · 10.02", "Kriteria Tahfidz dasar versi 2 dipakai pertama kali", "—"),
            ("Rab, 2 Sep · 08.00", "Daffa Alfarizi dan Hanif Syauqi masuk Halaqah 3", "—")]
    for t, c, r in data:
        rows.append(trow([cell(t, 150, "muted"), cell(c, fill=True, size=13), cell(r, 260, "muted")], h=44))
    return settings_shell("16-riwayat-perubahan-terang", "Riwayat perubahan", [
        F("alat", [segmented([("Semua", None, None), ("Setoran", None, None), ("Penilaian", None, None),
                              ("Santri dan halaqah", None, None)], 0), spacer(),
                   text_input(placeholder="Cari nama santri", icon_name="search", width=240, h=32)],
          gap=12, crossAlign="center", sizingH="fill"),
        table("riwayat", rows),
        T("Riwayat tidak bisa diubah atau dihapus. Setoran yang dihapus tetap tercatat di sini beserta alasannya.",
          12, 400, "muted", fill_w=True)])


def screen_about():
    def lic(name, what, license_):
        return F("lisensi", [F("t", [T(name, 14, 500), T(what, 12, 400, "muted", fill_w=True)], layout="vertical",
                               gap=0, sizingH="fill"), T(license_, 13, 500, "muted")], gap=12, crossAlign="center",
                 sizingH="fill", padding=[8, 0, 8, 0], **border_bottom())
    app = card("aplikasi", [
        F("b", [brand_mark(), F("t", [T("Mutaba’ah Tahfidz", 16, 700), T("Versi 0.1.0 · data versi 7", 12, 400,
                                                                         "muted", tnum=True)],
                                layout="vertical", gap=0)], gap=12, crossAlign="center"),
        field("Folder data", text_input("~/.local/share/id.tahfidz.mutabaah", state="disabled",
                                        trailing=T("Buka folder", 13, 600, "primary"))),
        T("Aplikasi bekerja tanpa internet dan tidak mengirim data ke mana pun.", 13, 400, "muted", fill_w=True)],
        title="Aplikasi", gap=12, width=420, sizingH="fixed")
    keys = card("pintasan", [F("k", [T(a, 13, 400, sizingH="fill"), kbd(b)], sizingH="fill", crossAlign="center",
                               height=30)
                             for a, b in [("Santri sebelumnya / berikutnya", "↑ ↓"), ("Ziyadah / Murajaah / Tasmi’",
                                                                                     "Z M T"),
                                          ("Kelancaran", "1 2 3"), ("Tambah / kurangi salah", "+ −"),
                                          ("Simpan lalu santri berikutnya", "⇧ Enter"), ("Cari", "/"),
                                          ("Sembunyikan menu", "Ctrl B"), ("Batalkan tanda terakhir", "Ctrl Z")]],
                title="Pintasan keyboard", gap=0, width=420, sizingH="fixed")
    lics = card("lisensi", [
        lic("Teks Al-Qur’an", "Tanzil Quran Text, Uthmani versi 1.1 · tanzil.net · dipakai tanpa perubahan", "CC BY 3.0"),
        lic("Plus Jakarta Sans", "huruf antarmuka · Tokotype", "OFL 1.1"),
        lic("Amiri Quran", "huruf ayat", "OFL 1.1"),
        lic("Lucide", "ikon", "ISC"),
        lic("Tauri, SQLite, React", "kerangka aplikasi", "MIT / Apache 2.0 / domain publik")],
        title="Sumber dan lisensi", gap=0)
    return settings_shell("17-tentang-aplikasi-terang", "Tentang aplikasi", [
        F("isi", [F("kiri", [app, keys], layout="vertical", gap=16), lics], gap=16, sizingH="fill",
          crossAlign="min")])


# ---------- 18 Mulai pertama kali ----------
def screen_onboarding():
    steps = []
    for i, (t, d, st) in enumerate([("Menyiapkan mushaf", "114 surah dan 6.236 ayat sudah diperiksa", "done"),
                                     ("Nama guru dan lembaga", "Dipakai di rekap untuk wali", "now"),
                                     ("Kata sandi cadangan", "Untuk membuka file cadangan", "next"),
                                     ("Halaqah pertama", "Nama halaqah dan santri", "next")], 1):
        dot = (F("d", [icon("check", 14, "pfg")], fill=V("success")) if st == "done" else
               F("d", [T(str(i), 12, 700, "pfg" if st == "now" else "muted")],
                 fill=V("primary") if st == "now" else V("card"), stroke=V("input"), strokeWeight=0 if st == "now"
                 else 1))
        dot["props"].update(width=24, height=24, cornerRadius=12, mainAlign="center", crossAlign="center")
        dot["width"], dot["height"] = 24, 24
        steps.append(F(f"langkah {i}", [dot, F("t", [T(t, 14, 600 if st == "now" else 500,
                                                       "fg" if st != "next" else "muted"),
                                                     T(d, 12, 400, "muted")], layout="vertical", gap=0)],
                       gap=12, crossAlign="center", height=52))
    side = F("langkah", [F("b", [brand_mark(), T("Mutaba’ah Tahfidz", 16, 700)], gap=10, crossAlign="center"),
                         T("Persiapan sekali saja, sekitar dua menit.", 13, 400, "muted")] + steps,
             layout="vertical", gap=12, width=300, padding=32, sizingV="fill", fill=V("card"),
             stroke=V("border"), strokeTopWeight=0, strokeLeftWeight=0, strokeBottomWeight=0, strokeRightWeight=1)
    form = F("form", [T("Langkah 2 dari 4", 12, 500, "muted"), T("Nama guru dan lembaga", 24, 700),
                      T("Nama ini tertulis di rekap hafalan yang dikirim ke wali santri. Bisa diubah nanti di "
                        "Pengaturan.", 14, 400, "muted", fill_w=True),
                      field("Nama guru", text_input("Ust. Mahmud", state="focus")),
                      field("Nama pondok atau sekolah", text_input(placeholder="Boleh dikosongkan")),
                      field("Awal pekan", segmented([("Senin", None, None), ("Sabtu", None, None),
                                                     ("Ahad", None, None)], 0, fill_w=True, h=36)),
                      F("aksi", [button("Kembali", "ghost"), spacer(), button("Lanjut", "primary", kb="Enter")],
                        sizingH="fill", crossAlign="center", padding=[12, 0, 0, 0])],
             layout="vertical", gap=16, width=480)
    main = F("utama", [form], sizingH="fill", sizingV="fill", mainAlign="center", crossAlign="center")
    return F("18-mulai-pertama-kali-terang", [side, main], width=W, height=H, fill=V("bg"), clip=True)


# ---------- 19 Dialog ----------
def dialog(name, title, body, actions, width=440):
    return F(name, [T(title, 16, 600)] + body + [F("aksi", [spacer()] + actions, gap=8, sizingH="fill",
                                                   padding=[8, 0, 0, 0])],
             layout="vertical", gap=14, width=width, sizingV="hug", padding=24, fill=V("card"), cornerRadius=8,
             stroke=V("border"), strokeWeight=1,
             effects=[{"type": "dropShadow", "color": "#0000002E", "offset": [0, 12], "radius": 32}])


def locked_button(label):
    b = button(label, "destructive")
    b["props"]["opacity"] = 0.45
    return b


def screen_dialogs():
    add = dialog("tambah-santri", "Tambah santri", [
        field("Nama lengkap", text_input(placeholder="Sesuai buku induk", state="focus")),
        F("r", [field("Kode santri", text_input("MT-013"), helper="Terisi otomatis, boleh diganti"),
                field("Halaqah", select("Halaqah 3"))], gap=12, sizingH="fill"),
        F("r2", [field("Nama wali", text_input(placeholder="Ayah atau ibu")),
                 field("No. HP wali", text_input(placeholder="08…"), helper="Untuk teks WhatsApp")], gap=12,
          sizingH="fill")],
        [button("Batal", "ghost"), button("Simpan santri", "primary", kb="Enter")], width=460)
    restore = dialog("pulihkan", "Pulihkan data dari cadangan?", [
        T("File: cadangan-2026-12-11.mtbackup · dibuat 11 Des 2026, 21.04", 13, 400, "muted", fill_w=True, tnum=True),
        table("banding", [trow([th("Data", fill=True), th("Sekarang", 80, right=True), th("Dari file", 80, right=True)],
                               head=True, pad=12)] +
              [trow([cell(a, fill=True), cell(b, 80, align="right"), cell(c, 80, "accent" if b != c else "fg",
                                                                          align="right")], h=34, pad=12)
               for a, b, c in [("Santri", "12", "12"), ("Setoran", "214", "168"), ("Penilaian", "9", "7")]]),
        T("Data sekarang akan diganti seluruhnya. Salinan data sekarang disimpan dulu di folder data.", 13, 400,
          fill_w=True),
        field("Ketik GANTI DATA untuk melanjutkan", text_input("GANTI DA", state="focus"))],
        [button("Batal", "ghost"), locked_button("Ganti data")])
    void = dialog("batalkan-nilai", "Batalkan nilai Yusuf Habibi?", [
        T("Ujian juz 30 · Sab, 28 Nov · nilai tidak lagi dipakai di rekap dan profil. Riwayatnya tetap tersimpan.",
          13, 400, "muted", fill_w=True),
        field("Alasan", F("ta", [T("Santri sakit, diulang pekan depan", 14, 400)], height=64, sizingH="fill",
                          padding=[8, 10, 8, 10], cornerRadius=6, stroke=V("primary"), strokeWeight=2,
                          fill=V("card")), helper="Wajib diisi, tercatat di Riwayat perubahan")],
        [button("Tidak jadi", "ghost"), button("Batalkan nilai", "destructive")], width=400)
    return F("19-dialog-terang", [add, restore, void], width=W, height=H, fill=V("hover"), gap=24, padding=32,
             crossAlign="center", mainAlign="center", clip=True)


# ---------- 20 Hari ini libur, menu disembunyikan ----------
def rail(active):
    items = [F("b", [brand_mark()], height=40, mainAlign="center", crossAlign="center", sizingH="fill")]
    for _, group in NAV:
        items.append(box("sekat", 32, 1, "border"))
        for label, ic in group:
            items.append(nav_item("", ic, "active" if label == active else "default", collapsed=True))
    items += [vspacer(), F("c", [icon("panel-left", 16, "muted")], height=36, mainAlign="center",
                           crossAlign="center", sizingH="fill")]
    return F("menu-ringkas", items, layout="vertical", width=64, sizingV="fill", fill=V("card"), padding=[12, 8, 12, 8],
             gap=4, crossAlign="center", stroke=V("border"), strokeTopWeight=0, strokeLeftWeight=0,
             strokeBottomWeight=0, strokeRightWeight=1)


def screen_holiday():
    empty = F("libur", [icon("calendar-off", 20, "c6"), T("Ahad libur pekanan", 16, 600),
                        T("Halaqah 3 tidak berjalan hari ini, jadi tidak ada yang ditandai belum setor. Bila ada "
                          "santri yang tetap setor, catat seperti biasa.", 14, 400, "muted", fill_w=True,
                          align="center"),
                        F("a", [button("Catat setoran tetap", "secondary", icon_name="plus"),
                                button("Ke hari Sabtu", "ghost", icon_name="chevron-left")], gap=8)],
                layout="vertical", gap=10, crossAlign="center", width=460, padding=32, fill=V("card"),
                cornerRadius=8, stroke=V("border"), strokeWeight=1)
    header = F("judul", [T("Hari ini", 24, 700), T("Ahad, 20 Desember 2026 · libur pekanan", 14, 400, "muted")],
               layout="vertical", gap=4, sizingH="fill")
    content = F("konten", [header, F("tengah", [empty], sizingH="fill", sizingV="fill", mainAlign="center",
                                     crossAlign="center")],
                layout="vertical", padding=[20, 24, 20, 24], gap=16, sizingH="fill", sizingV="fill")
    tb = topbar(["Halaqah", "Hari ini"])
    tb["children"][3]["children"][1]["text"] = "Ahd, 20 Des 2026"
    main = F("utama", [tb, content], layout="vertical", sizingH="fill", sizingV="fill")
    return F("20-hari-libur-terang", [rail("Hari ini"), main], width=W, height=H, fill=V("bg"), clip=True)


SCREENS2 = [("08-daftar-penilaian", screen_assessments), ("09-al-quran", screen_quran),
            ("10-rekap-hafalan", screen_recap), ("11-kelompok-halaqah", screen_groups),
            ("12-kurikulum-hafalan", screen_program), ("13-kalender-libur", screen_calendar),
            ("14-pengaturan", screen_settings), ("15-pengaturan-setoran", screen_settings_kinds),
            ("16-riwayat-perubahan", screen_audit), ("17-tentang-aplikasi", screen_about),
            ("18-mulai-pertama-kali", screen_onboarding), ("19-dialog", screen_dialogs),
            ("20-hari-libur", screen_holiday)]
