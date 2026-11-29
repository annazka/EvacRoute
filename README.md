# EvacRoute

Prototype perencanaan rute evakuasi banjir Jakarta Utara dan Jakarta Timur dengan **Dijkstra, A\*, Hybrid**, serta klasifikasi risiko jalan menggunakan **Random Forest**. Versi ini memakai HTML final `EvacRoute_ML_Integrated.html` dan model retrained yang disertakan oleh pemilik proyek.

Aplikasi berjalan di browser. Peta OpenStreetMap, ikon, font, JavaScript, dan generator PDF sudah tertanam dalam HTML. **Tidak membutuhkan backend, API key, npm install, atau koneksi internet untuk penggunaan lokal.** Model ML dimuat melalui pilihan file JSON di panel aplikasi.

## Menjalankan aplikasi

1. Unduh repository melalui **Code → Download ZIP**, lalu ekstrak semua berkas. Bisa juga memakai `git clone https://github.com/annazka/EvacRoute.git`.
2. Buka **`EvacRoute_ML_Integrated.html`** di browser desktop modern. `index.html` adalah pintasan menuju file yang sama.
3. Tentukan titik awal, jenis evakuasi, jumlah orang, shelter tujuan atau pilihan otomatis, dan opsi menghindari genangan berat.
4. Tekan **Cari rute evakuasi**. Peta akan menyesuaikan tampilan ke rute.
5. Buka **Analisis algoritma** untuk membandingkan hasil dan waktu komputasi. **Ekspor PDF** menyimpan laporan lokal.

Jika pembatasan browser mengganggu penggunaan file lokal, jalankan dari direktori repository:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Lalu buka `http://127.0.0.1:8000`. Python hanya diperlukan untuk pilihan server lokal ini. Repository menyediakan halaman masuk untuk hosting statis; GitHub Pages tidak diaktifkan otomatis.

## Menggunakan model ML yang disertakan

1. Klik **Prediksi Risiko ML**.
2. Pilih **`models/evacroute_random_forest_model_retrained.json`** pada input **File model JSON**.
3. Pilih tingkat skenario simulasi **0–3**.
4. Klik **Prediksi & Terapkan ke Jaringan**.
5. Tekan kembali **Cari rute evakuasi**. Prediksi memperbarui parameter graf; rute tidak dihitung ulang otomatis.

Model berukuran sekitar **20,3 MB** dan berisi **120 pohon keputusan**. Inferensi dijalankan lokal pada browser dan dapat membutuhkan waktu pada perangkat lambat. File JSON harus dipilih secara manual setiap kali membuka halaman; model tidak diunduh atau dimuat otomatis. Skenario dan riwayat disimpan di `localStorage` bila browser mengizinkan.

### Kebijakan kelas hasil prediksi

| Kelas | Label evaluasi | Label aplikasi | Faktor kecepatan | Delay per ruas | Mode aman | Mode darurat |
|---|---|---|---:|---:|---|---|
| 0 | Aman | Normal | 1,0 | 0 detik | Lolos | Lolos |
| 1 | Rendah | Ringan | 0,8 | 60 detik | Lolos | Lolos |
| 2 | Menengah | Berat | 0,5 | 180 detik | Ditolak | Lolos |
| 3 | Tinggi | Ditutup | 0,1 | 0 detik | Ditolak | Ditolak |

Faktor diterapkan pada kecepatan manual atau default **20 km/jam**, dibatasi 1–120 km/jam. Kelas 0 mempertahankan pengaturan manual yang sudah ada. Ruas tanpa akses kendaraan selalu dikecualikan. Nama mode darurat hanya menentukan batas risiko dalam simulasi; tombol telepon darurat tidak disertakan.

## Rumus dan algoritma

Biaya ruas pada mesin routing final:

```text
w(u,v) = 3,6 × L(u,v) / S(u,v) + delaySec(u,v)
```

`L` dalam meter, `S` dalam km/jam, dan hasil dalam detik. Tanpa perubahan ML/manual, `S = 20` dan `delaySec = 0`.

- **Dijkstra:** biaya perjalanan kumulatif.
- **A\*:** `f(n) = g(n) + h(n)`, dengan batas bawah jarak geografis dibagi kecepatan maksimum yang digunakan.
- **Hybrid:** Dijkstra terbalik dari kandidat shelter, kemudian A\* maju dengan biaya sisa sebagai heuristik.

Prediksi ML menjadi **snapshot bobot tetap selama satu pencarian**. Versi ini tidak mengevaluasi kecepatan sebagai fungsi waktu masuk ruas, tidak menerima sensor langsung, dan tidak melakukan rerouting dinamis otomatis.

Constraint mencakup akses kendaraan, risiko jalan, shelter aktif, kebutuhan medis, dan kapasitas. Pengungsi normal memakai kapasitas normal; pasien kritis memerlukan fasilitas medis serta kapasitas termasuk cadangan overload. Distribusi makanan mensyaratkan shelter aktif yang belum mencapai kapasitas normal.

Untuk `V` simpul, `E0` seluruh ruas berarah, `E` ruas lolos filter, dan `H` shelter yang diperiksa, gunakan `B = (V + E) log2(V + E + 2)`. Batas waktu implementasi heap lazy adalah `O(V + E0 + H + B)`; Hybrid menjalankan dua tahap pencarian, tetapi kelas Big-O tetap sama. Batas memori routing adalah `O(V + E0 + H)`, di luar model ML, geometri peta, DOM, dan salinan worker.

## Model dan hasil eksperimen yang disertakan

Model dilatih dari atribut graf HTML: `length_m`, `scenario_level`, serta 14 fitur one-hot `highway_*`. Label dibuat secara **sintetis**, dengan rumus:

```text
score = 0,65 × scenario_level
      + 0,75 × road_susceptibility(highway)
      + 0,30 × normalized_length + Gaussian noise
```

Ambang kelas: **0,75 / 1,50 / 2,25**. Seed **42**. Random Forest memakai 120 estimator, `max_depth=12`, `min_samples_leaf=3`, dan `class_weight="balanced_subsample"`. Run R0–R5 dipakai untuk training, R6–R7 untuk pengujian pada setiap skenario. Ruas yang sama dapat muncul pada train dan test dengan run noise berbeda; hasil ini bukan evaluasi generalisasi ke wilayah atau ruas yang belum pernah terlihat.

| Metrik dari berkas evaluasi pengguna | Nilai |
|---|---:|
| Accuracy | 92,11% |
| Precision macro | 87,39% |
| Recall macro | 92,11% |
| F1 macro | 89,23% |
| F1 weighted | 92,19% |

![Confusion matrix model retrained](results/ml/EvacRoute_Confusion_Matrix_Rerun.png)

Metrik ini mengukur kecocokan terhadap **label skenario sintetis**, bukan akurasi prediksi banjir nyata. Faktor kecepatan dan delay merupakan kebijakan simulasi.

### Benchmark routing yang diberikan pengguna

Graf: **30.884 simpul**, **70.705 ruas berarah**. Titik awal indeks **20.207**, tujuan **GOR Sunter** (simpul **13.692**), mode **emergency**. Satu pemanasan dan sepuluh pengukuran per metode.

| Kondisi | Ruas lolos | Perjalanan | Jarak | Median Dijkstra | Median A\* | Median Hybrid |
|---|---:|---:|---:|---:|---:|---:|
| Baseline tanpa ML | 46.560 | 9,91 menit | 3,302 km | 37,09 ms | 41,68 ms | 46,27 ms |
| ML skenario 2 | 15.766 | 232,82 menit | 3,303 km | 12,77 ms | 17,19 ms | 19,47 ms |

Ketiga metode memperoleh biaya perjalanan optimal yang sama pada setiap kondisi tersebut. Baseline dan skenario ML mewakili **dua kondisi jalan berbeda**; perubahan waktu perjalanan antarbaris bukan ukuran penghematan atau peningkatan akurasi model. Delay 60/180 detik dikenakan per ruas sehingga dapat menghasilkan waktu perjalanan sangat besar.

Angka runtime di atas berasal dari berkas benchmark yang diberikan pengguna, bukan hasil pengukuran baru pada perangkat pembaca. Waktu perjalanan (menit) berbeda dari waktu komputasi (ms). Perangkat, JIT, garbage collection, dan lingkungan memengaruhi runtime.

CSV operasi memakai proxy `N = V + E0 + 2E + popped + checked + pushed`. `relaxed` dilaporkan terpisah. Proxy menghitung event tingkat tinggi dan bukan instruksi CPU, estimasi RAM, atau rumus konversi ke ms. Lihat [catatan eksperimen asli](docs/README_EvacRoute_Routing_Complexity_ReRun.txt).

## Isi repository

```text
EvacRoute_ML_Integrated.html    HTML final lengkap, identik dengan file pengguna
index.html                    Pintasan halaman masuk
models/                       Model Random Forest retrained
notebooks/                    Notebook Google Colab untuk eksperimen ulang
results/ml/                   Metrik evaluasi dan confusion matrix
results/routing/              Benchmark asli dan CSV hitungan operasi
results/EvacRoute_Experiment_Results_ReRun.json
docs/                         Format model, catatan eksperimen, keterbatasan
licenses/                     Lisensi font yang tertanam
tests/verify.mjs               Pemeriksaan lokal tanpa dependency npm
package.json                  Perintah pengujian
requirements.txt              Dependency eksperimen Python/Colab
source-manifest.json          SHA-256 semua berkas yang diberikan pengguna
```

Tidak ada salinan versi HTML lama atau dataset sintetis CSV besar yang tidak dikirim pengguna. Notebook dapat membangkitkan ulang dataset dari graf HTML.

## Verifikasi dan eksperimen ulang

Dengan **Node.js 20 atau lebih baru**, jalankan:

```sh
npm test
```

Tidak perlu `npm install`. Pemeriksaan mencakup integritas berkas, sintaks JavaScript, struktur pohon model, prediksi dengan kode JavaScript HTML, kesamaan biaya Dijkstra/A\*/Hybrid, serta konsistensi metrik dan berkas hasil eksperimen. Tes tidak melatih ulang model dan bukan pengganti uji UI manual.

Untuk melatih ulang, buka [notebook](notebooks/EvacRoute_Routing_Complexity_Rerun.ipynb) di Google Colab, jalankan sel berurutan, dan unggah HTML final ketika diminta. Notebook memakai Python, `numpy`, `pandas`, `scikit-learn`, `matplotlib`, `seaborn`, Google Colab, serta Node.js untuk mengeksekusi core JavaScript asli. `requirements.txt` hanya diperlukan untuk lingkungan eksperimen; aplikasi HTML tidak memakainya. Versi dependency pada eksperimen asli tidak disertakan, sehingga pelatihan ulang tidak dijamin menghasilkan file byte-identik.

## Status versi final

HTML dan delapan berkas model/eksperimen disimpan **tanpa perubahan isi**. Dua keterbatasan yang ditemukan pada HTML final dicatat di [KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md): audit biaya ruas di analisis/PDF belum memasukkan delay ML, dan reset prediksi belum memulihkan seluruh nilai manual. Gunakan dokumentasi tersebut saat mengevaluasi hasil.

Ini adalah prototype simulasi. Kelayakan jalan, kapasitas shelter, dan prediksi model perlu diverifikasi melalui sumber operasional sebelum digunakan untuk evakuasi sebenarnya.

## Data dan atribusi

- Data jalan: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), lisensi [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
- Font tertanam: Plus Jakarta Sans, [SIL Open Font License](licenses/Plus-Jakarta-Sans-OFL.txt).
- HTML, model, notebook, dan hasil eksperimen disediakan oleh pemilik proyek. Repository ini tidak menetapkan lisensi baru untuk kode atau model; lihat [NOTICE.md](NOTICE.md).
