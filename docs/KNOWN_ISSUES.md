# Catatan pada HTML final pengguna

File `EvacRoute_ML_Integrated.html` dipertahankan byte-identik dengan file yang dikirim pada 29 November 2026. Catatan berikut menjelaskan perilaku kode yang ditemukan saat pemeriksaan, tanpa mengubah implementasi final.

## Audit biaya ruas belum memasukkan delay ML

`edgeState()` pada mesin rute menghitung `3,6L/S + delaySec`. Worker mengambil fungsi dari core yang sama, sehingga biaya pencarian memasukkan delay. Namun `erCreateAnalysisModel()` masih menghitung baris audit ruas menggunakan `3,6L/S` saja. Keterangan rumus statis dalam analisis juga belum mencerminkan penambahan delay.

Akibatnya, setelah prediksi ML diterapkan, penjumlahan kolom audit ruas pada panel analisis dan ekspor PDF dapat lebih kecil daripada waktu total rute yang dihitung mesin. Benchmark core dan total waktu rute tidak boleh disamakan dengan penjumlahan baris audit tersebut. Periksa `edgeState()` dan berkas benchmark asli saat menelaah biaya ML.

## Hapus prediksi ML tidak mengembalikan semua nilai manual

Penerapan prediksi menyimpan `_mlPreviousRisk`, `_mlPreviousSpeed`, dan `_mlPreviousDelaySec`. Penerapan ulang menggunakan nilai-nilai ini untuk memulihkan snapshot sebelum prediksi. Namun handler **Hapus prediksi ML** hanya menghapus risiko dan delay saat ini serta sebagian penanda; handler tersebut belum memulihkan seluruh nilai sebelumnya dan dapat meninggalkan kecepatan hasil konversi ML.

Untuk memulai kondisi jalan yang bersih, gunakan **Pengaturan → Jalan Terhalang → Reset Kondisi Jalan**, kemudian atur ulang perubahan manual yang dibutuhkan. Reset kondisi jalan menghapus semua perubahan jalan, termasuk perubahan manual. Pengaturan shelter tetap terpisah.

## Perbedaan reproduksi eksperimen

Notebook dan hasil JSON/CSV merupakan artefak yang diberikan pengguna. Skema keluaran notebook dapat berbeda dari nama/kunci tambahan dalam JSON hasil yang disertakan. Runtime akan berubah pada eksekusi baru; dependency versi eksperimen asli tidak dikunci.

Pemisahan train/test dilakukan berdasarkan run sintetis, dengan ruas yang sama dapat muncul pada keduanya. Metrik tidak menilai generalisasi ke ruas atau wilayah baru. Confusion matrix adalah hasil evaluasi sintetis, bukan validasi banjir lapangan.
