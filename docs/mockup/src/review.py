"""Membuat halaman tinjauan HTML satu file dari PNG hasil ekspor FigCraft."""
import base64
import html
import io
import sys

SCREENS = [
    ("01-hari-ini", "01 · Hari ini", [
        "Guru langsung melihat siapa yang <b>belum setor</b> (oranye) dan mengisi setoran santri terpilih di kanan.",
        "Ayat awal terisi sendiri dari setoran terakhir. Guru cukup memilih ayat terakhir yang disetor.",
        "Bisa penuh dengan keyboard: <kbd>↑</kbd> <kbd>↓</kbd> pilih santri, <kbd>Z</kbd> <kbd>M</kbd> <kbd>T</kbd> "
        "jenis setoran, <kbd>1</kbd>–<kbd>3</kbd> kelancaran, <kbd>+</kbd> <kbd>−</kbd> jumlah salah, "
        "<kbd>⇧ Enter</kbd> simpan lalu pindah ke santri berikutnya."]),
    ("02-santri", "02 · Santri", [
        "Daftar santri satu halaqah: wali, hafalan terakhir, gambaran 30 juz, total hafalan, dan hari setor terakhir.",
        "Santri yang tidak setor lebih dari 2 hari ditandai oranye."]),
    ("03-profil-santri", "03 · Profil santri", [
        "Hafalan 30 juz ukuran besar, jumlah ayat hafal, dan hafalan terakhir.",
        "Grafik menjawab satu pertanyaan: berapa ayat ziyadah tiap pekan. Pekan libur ditulis \"libur\".",
        "Kanan: target, riwayat setoran, dan penilaian terakhir."]),
    ("04-penilaian", "04 · Penilaian", [
        "Kiri lembar ayat; guru menandai kata yang salah dengan tombol <kbd>L</kbd> <kbd>S</kbd> <kbd>H</kbd>.",
        "Teks ayat diganti blok abu-abu. Aplikasi memakai teks mushaf Tanzil, tidak ditampilkan di mockup.",
        "Kanan nilai sementara yang berubah setiap ada tanda baru, dan tersimpan sendiri."]),
    ("05-kriteria-nilai", "05 · Kriteria nilai", [
        "Kriteria, bobot (harus berjumlah 100), potongan per kesalahan, dan predikat.",
        "Mengubah kriteria membuat versi baru, nilai lama tidak ikut berubah."]),
    ("06-rekap-wali", "06 · Rekap untuk wali", [
        "Pilih santri dan periode, lihat pratinjau A4, lalu cetak/simpan PDF atau salin teks WhatsApp.",
        "Aplikasi tidak mengirim pesan sendiri; guru yang menempel teksnya."]),
    ("07-cadangan-data", "07 · Cadangan data", [
        "Waktu cadangan terakhir dan tombol \"Cadangkan sekarang\" paling atas.",
        "Memulihkan data selalu menampilkan isi file dulu dan meminta guru mengetik GANTI DATA."]),
    ("08-daftar-penilaian", "08 · Penilaian (daftar)", [
        "Pintu masuk menu Penilaian: penilaian yang belum selesai bisa dilanjutkan, yang selesai bisa dilihat.",
        "Setoran harian tidak muncul di sini; tempatnya di Hari ini."]),
    ("09-al-quran", "09 · Al-Qur’an", [
        "Baca mushaf per surah, juz, atau halaman, dengan ukuran huruf yang bisa diatur.",
        "Teks ayat diganti blok abu-abu. Keterangan sumber Tanzil (CC BY 3.0) wajib tampil."]),
    ("10-rekap-hafalan", "10 · Rekap hafalan", [
        "Menjawab satu pertanyaan: siapa yang belum mencapai target ziyadah pekan ini.",
        "Bisa diganti ke bulan ini atau tanggal tertentu, dan diunduh sebagai CSV untuk laporan ke kepala sekolah."]),
    ("11-kelompok-halaqah", "11 · Kelompok halaqah", [
        "Membuat, mengganti nama, dan mengarsipkan halaqah; memindahkan santri antar halaqah."]),
    ("12-kurikulum-hafalan", "12 · Kurikulum hafalan", [
        "Urutan hafalan dan target bulan selesai, beserta berapa santri yang sudah hafal tiap bagian.",
        "Perubahan membuat versi baru supaya catatan lama tidak berubah."]),
    ("13-kalender-libur", "13 · Kalender libur", [
        "Libur pekanan dan libur khusus. Hari libur tidak dihitung sebagai hari tidak setor."]),
    ("14-pengaturan", "14 · Pengaturan · Umum", [
        "Nama guru dan lembaga untuk rekap wali, awal pekan, tema, ukuran huruf ayat, dan pengingat cadangan."]),
    ("15-pengaturan-setoran", "15 · Pengaturan · Setoran dan kelancaran", [
        "Tingkat kelancaran (urutan = tombol 1–3) dan jenis kegiatan penilaian."]),
    ("16-riwayat-perubahan", "16 · Pengaturan · Riwayat perubahan", [
        "Catatan setiap perubahan dan penghapusan beserta alasannya. Tidak bisa diubah."]),
    ("17-tentang-aplikasi", "17 · Pengaturan · Tentang aplikasi", [
        "Versi, folder data, daftar pintasan keyboard, dan lisensi (termasuk atribusi Tanzil yang wajib)."]),
    ("18-mulai-pertama-kali", "18 · Mulai pertama kali", [
        "Empat langkah saat aplikasi pertama dibuka: mushaf diperiksa, nama guru, kata sandi cadangan, halaqah pertama."]),
    ("19-dialog", "19 · Dialog", [
        "Tambah santri, pulihkan data (tombol baru aktif setelah GANTI DATA diketik lengkap), dan batalkan nilai dengan "
        "alasan wajib."]),
    ("20-hari-libur", "20 · Hari ini saat libur, menu disembunyikan", [
        "Hari libur tidak menandai siapa pun belum setor, tapi setoran tetap bisa dicatat.",
        "Menu samping versi ringkas: hanya ikon, menu yang dibuka tetap bertanda."]),
    ("00-komponen", "00 · Komponen tampilan", [
        "Warna terang dan gelap, huruf, tombol, kotak isian, pilihan cepat, status, hafalan 30 juz, baris daftar, "
        "menu samping, dan kondisi layar (kosong, gagal, sedang dimuat, status simpan)."]),
]

CSS = """:root{--bg:#F5F9F5;--card:#fff;--fg:#162018;--muted:#565D57;--border:#DCE1DD;--primary:#007F35}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);
font:14px/1.5 "Plus Jakarta Sans",system-ui,sans-serif}
main{max-width:1440px;margin:0 auto;padding:32px 24px 64px}h1{font-size:24px;margin:0}
.lead{color:var(--muted);margin:4px 0 16px}nav{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:24px}
nav a{color:var(--fg);text-decoration:none;border:1px solid var(--border);background:var(--card);border-radius:6px;
padding:4px 10px;font-size:13px}nav a:hover{border-color:#7B837C}
section{background:var(--card);border:1px solid var(--border);border-radius:8px;padding:20px;margin-bottom:24px;
scroll-margin-top:16px}section header{display:flex;align-items:center;gap:12px}h2{font-size:16px;margin:0}
.seg{margin-left:auto;display:flex;gap:2px;padding:2px;border:1px solid var(--border);border-radius:6px;
background:var(--bg)}.seg button{font:inherit;font-size:13px;border:1px solid transparent;background:none;
border-radius:4px;padding:4px 12px;cursor:pointer;color:var(--muted)}
.seg button[aria-pressed=true]{background:var(--card);border-color:#7B837C;color:var(--fg);font-weight:600}
.seg button:focus-visible,nav a:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
ul{color:var(--muted);margin:12px 0 16px;padding-left:20px}li b{color:var(--fg)}
kbd,code{font:12px ui-monospace,monospace;border:1px solid var(--border);border-radius:4px;padding:0 4px;
color:var(--fg)}figure{margin:0;border:1px solid var(--border);border-radius:6px;overflow:hidden}
img{display:block;width:100%;height:auto}"""

JS = """document.querySelectorAll('.seg button').forEach(b=>b.addEventListener('click',()=>{
const img=document.getElementById(b.dataset.k);img.src=img.dataset[b.dataset.m];
b.parentElement.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));}));"""


def main(src, dst):
    def img(name):
        path = f"{src}/{name}@2x.png"
        try:
            from PIL import Image
        except ImportError:
            with open(path, "rb") as f:
                return "data:image/png;base64," + base64.b64encode(f.read()).decode()
        buf = io.BytesIO()
        Image.open(path).save(buf, "WEBP", quality=88, method=6)
        return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()

    nav = "".join(f'<a href="#{k}">{html.escape(t)}</a>' for k, t, _ in SCREENS)
    secs = []
    for key, title, notes in SCREENS:
        light, dark = img(f"{key}-terang"), img(f"{key}-gelap")
        secs.append(
            f'<section id="{key}"><header><h2>{html.escape(title)}</h2>'
            f'<div class="seg" role="group" aria-label="Tema {html.escape(title)}">'
            f'<button aria-pressed="true" data-k="img-{key}" data-m="terang">Terang</button>'
            f'<button aria-pressed="false" data-k="img-{key}" data-m="gelap">Gelap</button></div></header>'
            f'<ul>{"".join(f"<li>{n}</li>" for n in notes)}</ul>'
            f'<figure><img id="img-{key}" alt="{html.escape(title)}" src="{light}" data-terang="{light}" '
            f'data-gelap="{dark}"></figure></section>')
    page = (f'<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">'
            f'<meta name="viewport" content="width=device-width,initial-scale=1">'
            f"<title>Mockup Mutaba'ah Tahfidz</title><style>{CSS}</style></head><body><main>"
            f"<h1>Mockup Mutaba'ah Tahfidz</h1>"
            f'<p class="lead">Versi 1 · 19 Desember 2026 · dibuat dengan FigCraft CLI. File yang bisa diubah: '
            f'<code>docs/mockup/mutabaah-tahfidz.figcraft</code>. Nama santri di mockup bukan orang sungguhan.</p>'
            f'<nav aria-label="Daftar layar">{nav}</nav>{"".join(secs)}</main><script>{JS}</script></body></html>')
    with open(dst, "w") as f:
        f.write(page)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
