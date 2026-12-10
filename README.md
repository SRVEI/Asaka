# TaskFlow

Aplikasi todo list dan project tracker bergaya Notion, dengan flowchart dependensi antar tugas. Data tersimpan di browser (localStorage), tanpa backend.

## Fitur

- Empat tampilan: Ringkasan, Tabel, Papan (drag and drop antar status), dan Flowchart.
- Flowchart dependensi: tata letak otomatis, jalur kritis disorot merah, tarik titik di sisi kanan kartu ke kartu lain untuk membuat dependensi, klik panah untuk menghapusnya, zoom 50 sampai 150 persen.
- Deteksi siklus: dependensi yang akan membentuk lingkaran ditolak.
- Tugas terblokir otomatis ditandai selama dependensinya belum selesai.
- Prioritas, tenggat (dengan penanda terlambat), label, sub-tugas, dan catatan per tugas.
- Banyak proyek, pencarian, filter sembunyikan selesai, mode gelap.
- Ekspor dan impor data JSON.
- Pintasan: `n` tugas baru, `/` cari, `1` sampai `4` ganti tampilan.

## Menjalankan

```bash
pnpm install
pnpm dev
```

Build produksi: `pnpm build` (hasil di `dist/`).

## Stack

React, TypeScript, Vite, Tailwind CSS 3, shadcn/ui, date-fns.
