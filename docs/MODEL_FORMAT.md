# Model Random Forest untuk panel ML

Gunakan `models/evacroute_random_forest_model_retrained.json`, yang merupakan model asli dari pengguna. Model tidak di-embed ke HTML; pilih file melalui panel **Prediksi Risiko ML**. Tidak diperlukan layanan inferensi atau token API.

Format:

```json
{
  "model_type": "evacroute_random_forest",
  "version": 1,
  "feature_names": ["length_m", "scenario_level", "highway_motorway"],
  "classes": [0, 1, 2, 3],
  "trees": [],
  "speed_factors": [1, 0.8, 0.5, 0.1],
  "delay_seconds": [0, 60, 180, 0]
}
```

Cuplikan ini hanya ilustrasi struktur: `feature_names` harus berisi seluruh **16 fitur** dalam urutan di bawah dan `trees` tidak boleh kosong.

```text
length_m
scenario_level
highway_motorway
highway_trunk
highway_primary
highway_secondary
highway_tertiary
highway_unclassified
highway_residential
highway_living_street
highway_service
highway_track
highway_path
highway_footway
highway_cycleway
highway_other
```

Setiap pohon menyediakan lima array dengan panjang sama: `children_left`, `children_right`, `feature`, `threshold`, dan `values`. Indeks akar adalah 0. Daun memakai indeks anak -1. Pada simpul internal, nilai fitur `<= threshold` menuju anak kiri; lainnya menuju anak kanan. Setiap `values[node]` berisi empat bobot kelas berurutan 0–3.

Inferensi menormalkan bobot pada daun setiap pohon, mengambil rata-rata distribusi antar pohon, lalu memilih kelas dengan probabilitas rata-rata tertinggi. Nilai confidence bukan jaminan akurasi lapangan dan tidak dikalibrasi sebagai probabilitas banjir nyata.

Fitur panjang dan jenis jalan diambil dari graf OSM tertanam. `scenario_level` dipilih pengguna, bukan hasil pembacaan sensor. Jenis jalan yang tidak dikenali dipetakan ke `highway_other`.

`speed_factors` dan `delay_seconds` harus berisi empat angka yang sesuai dengan batas validasi core (kecepatan akhir 1–120 km/jam dan delay 0–3600 detik). Model yang disertakan memakai [1, 0.8, 0.5, 0.1] dan [0, 60, 180, 0]. Pemetaan ini merupakan kebijakan simulasi setelah klasifikasi.
