/** Penanda halaman yang belum dipindahkan dari versi web. Dihapus setelah fase D6. */
export default function Pending({ title, phase }: { title: string; phase: string }) {
    return <main className="page">
        <h1>{title}</h1>
        <p>Halaman ini sedang dipindahkan ke versi desktop (fase {phase}).</p>
    </main>;
}
