# Sugar Check! — Versi User v56 (Data Science & Strava-Ready Edition)

Peningkatan 3 Tahap Data Science pada paket `v56-user`:
1. **Tahap 1 — Dynamic Sugar Budget (*Feature Engineering & Weighted Scoring*):**
   - Perhitungan otomatis **Kalori Terbakar** (`estimateActivityCaloriesBurned`) berdasarkan berat badan, langkah jalan, langkah lari, dan durasi berdiri.
   - Kalkulasi otomatis **Indeks Massa Tubuh (BMI)** beserta kategori kesehatannya di kartu *Tracker Aktivitas & Kalori*.
   - Mesin **Dynamic Sugar Budget** (`computeActivitySugarAdjustment`) menghubungkan kalori terbakar & aktivitas harian menjadi penyesuaian batas gula efektif harian dengan *safety cap* (+12g standar / +15g sangat aktif) serta pembobotan kondisi medis (*Obesitas*, *Diabetes*, *Prediabetes*, *Hipertensi*, *Kontrol Ketat*).
2. **Tahap 2 — Rekomendasi Alternatif Pintar (*Content-Based Filtering / Cosine Similarity*):**
   - Menggunakan vektor fitur nutrisi 7 dimensi (`featureVector7D`) untuk menghitung kemiripan profil minuman (*Cosine Similarity*) dan merekomendasikan opsi rendah gula (`<= 5g`) paling mendekati beserta persentase kemiripan dan penghematan gram gula di Modal Detail Produk maupun Catatan Gula — Hari Ini.
3. **Tahap 3 — Arsitektur Siap Strava (`ActivitySyncAdapter`):**
   - Skema data aktivitas kanonik (`fromManual`, `fromStrava`, `fromFitbit`) di frontend (`app.js`) dan endpoint `api/tracker-sync.js` (`provider: 'strava'`) agar integrasi Strava OAuth di masa depan langsung terhubung ke mesin Dynamic Sugar Budget tanpa mengubah rumus perhitungan.
