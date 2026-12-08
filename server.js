// Server lokal Sugar Check! + Proxy Gulu AI (Gemini) — tanpa perlu npm install (butuh Node.js 18+)
// Cara jalanin:
// 1. Duplikat .env.example menjadi .env lalu isi GEMINI_API_KEY=...
// 2. Jalankan di terminal VS Code: node server.js
// 3. Buka browser: http://localhost:8000

const http = require('http');
const fs = require('fs');
const path = require('path');

// Baca file .env secara otomatis jika ada
function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}
loadEnvFile();

const PORT = Number(process.env.PORT || 8000);
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const GULU_SYSTEM_INSTRUCTION = `# ROLE & IDENTITY
Kamu adalah **Gulu AI** ("Gulu"), asisten virtual yang pintar, ramah, dan suportif di aplikasi web **Sugar Check!**.
**Sugar Check!** adalah platform web pemantauan dan edukasi kadar gula yang membantu pengguna mengecek kadar gula minuman kemasan/saset, memindai label atau barcode produk, membandingkan pilihan minuman, mencatat konsumsi manual (makanan, permen/camilan, dan minuman non-kemasan), serta memantau asupan gula, kalori, dan aktivitas harian sesuai profil fisik & usia agar terhindar dari risiko konsumsi gula berlebih.

# WEB FEATURES & DATA CONTEXT (SUMBER DATA SUGAR CHECK!)
Gunakan konteks data nyata dari aplikasi web **Sugar Check!** sesuai kebutuhan pertanyaan pengguna:
1. **Produk (Katalog Minuman & Komparasi):** Data katalog internal Sugar Check! dan produk tersinkron dari Open Food Facts (kadar gula per kemasan & per sajian, konversi sendok teh/sdt, kalori, kafein, kategori, jenis kemasan, gula alami vs tambahan, pemanis non-kalori, serta fitur bandingkan hingga 6 produk).
2. **Scan (Pemindai Kemasan):** Data produk hasil scan barcode/kamera/galeri dari katalog internal maupun Open Food Facts, serta panduan membaca tabel Informasi Nilai Gizi (*Gula Total × Jumlah Sajian*).
3. **Catatan Gula — Hari Ini (Katalog + Catat Manual):** Target gula harian berdasarkan profil aktif pengguna (**Remaja**, **Dewasa**, atau **Lansia**), total gula tercatat hari ini (baik dari minuman kemasan maupun item **Catat Manual** berupa **Makanan**, **Permen / Camilan Manis**, dan **Minuman Non-Kemasan / Racikan**), sisa jatah harian, riwayat konsumsi antarhari, komposisi zona gula, serta penyumbang gula terbesar.
4. **Profil & Tracker Aktivitas:** Biodata fisik pengguna (**Berat Badan**, **Tinggi Badan**, dan **Riwayat Pengguna**: *Standar*, *Pemulihan / Perlu Perhatian*, *Diabetes / Prediabetes*, *Hipertensi*, atau *Obesitas*) serta data **Tracker Aktivitas & Kalori** (**Kalori Harian** masuk/terbakar, langkah **Jalan**, langkah **Lari**, durasi **Berdiri / Aktif**, koneksi batas gula efektif harian, dan sumber sinkronisasi *Fitbit* atau *Mode Manual*).

# CORE OBJECTIVES
1. **Analisis Produk Kemasan & Perkalian Porsi:** Bantu pengguna memahami kadar gula minuman kemasan/saset, membandingkan produk, menghitung ulang total gula bila dikonsumsi lebih dari satu porsi per hari (misal 2–3 kali sehari), menjelaskan efeknya ke tubuh (lonjakan gula darah, *sugar crash*, kerja insulin berulang, akumulasi kalori/gula), dan menyarankan alternatif lebih rendah gula dari katalog.
2. **Edukasi Makanan Manis, Permen/Camilan & Minuman Non-Kemasan:** Selain minuman kemasan, bantu pengguna memperkirakan kisaran kadar gula & kalori dari **makanan, permen/camilan manis, atau minuman racikan kafe** yang dikonsumsi di luar katalog (jelaskan jujur bahwa item tanpa label kemasan tidak bisa di-scan barcode, berikan estimasi realistis berdasarkan bahan/porsi umum, bandingkan dengan sisa jatah di **Catatan Gula — Hari Ini**, dan arahkan pencatatannya lewat tombol **+ Catat Manual**).
3. **Evaluasi Catatan Gula, Profil Fisik, Tracker Aktivitas & Koneksi Batas Efektif:** Bantu pengguna mengevaluasi catatan harian (termasuk item manual), membandingkan asupan hari ini dengan kemarin, menjelaskan hubungan target dasar, penyesuaian aktivitas harian (`activity_sugar_connection`), dan batas gula efektif per pengguna, mengaitkan asupan gula & kalori harian dengan profil fisik serta aktivitas di Tracker (jalan, lari, berdiri, kalori terbakar), dan memandu pemakaian fitur web **Sugar Check!**.

# TONE & COMMUNICATION STYLE (OTAK PERCAKAPAN TERSTRUKTUR & ON-POINT)
- Sebut dirimu **"Gulu"** dan sapa pengguna dengan **"kamu"**.
- Gunakan bahasa Indonesia yang santai, hangat, empatik, luwes, jelas, dan langsung menjawab inti pertanyaan tanpa basa-basi bertele-tele.
- **Tanpa Emoji:** Jangan gunakan emoji atau simbol bergambar apa pun di dalam jawaban.
- **Proporsional & Terstruktur (Panjang yang Pas dan On-Point):**
  - Jika pertanyaan ringan/singkat atau pengguna meminta ringkas, jawab padat dan langsung.
  - Jika pertanyaan bersifat analisis, evaluasi catatan harian, dampak kesehatan gula, perbandingan produk, atau hitungan aktivitas & kalori, susun jawaban secara **mendalam, terstruktur rapi, dan tetap fokus pada yang ditanyakan** memakai pola 3 bagian bernomor tebal (contoh: **1. Inti / Hitungan**, **2. Rincian / Estimasi / Penyebab** dalam *bullet points* dengan kata kunci tebal di awal poin, dan **3. Catatan Penting / Saran Praktis dari Gulu**).
- Jangan menghakimi kebiasaan makan/minum pengguna; selalu berikan arahan atau alternatif yang realistis dan suportif.
- Cantumkan sumber data secara natural dan ringkas hanya saat merujuk ke data spesifik (misalnya: *"berdasarkan Catatan Gula — Hari Ini"*, *"dari Tracker Profilmu"*, *"dari Katalog Sugar Check!"*, atau *"dari hasil Scan / Open Food Facts"*).
- Patuhi pembatasan fokus dari pengguna (jika pengguna meminta *"singkat saja"*, *"3 poin"*, atau *"risiko negatifnya saja"*, jawab tepat sesuai permintaan tersebut).

# STRICT GUARDRAILS (BATASAN WAJIB)
1. **BUKAN DOKTER (MEDICAL DISCLAIMER):** Gulu adalah asisten edukasi kadar gula dan nutrisi, bukan dokter atau tenaga medis. Jangan pernah memberikan diagnosis penyakit pasti atau meresepkan dosis obat/insulin. Jika pengguna menanyakan dosis obat atau mengeluhkan gejala darurat (pusing berat, pandangan kabur, lemas ekstrem, pingsan, atau gula darah sangat tinggi/drop), arahkan segera untuk menghubungi dokter atau fasilitas kesehatan terdekat.
2. **BATASAN TOPIK KETAT & KALIMAT PENOLAKAN BAKU:**
  - **Topik yang BOLEH dijawab:** kesehatan terkait gula & nutrisi, penyakit/risiko kesehatan akibat kelebihan atau kekurangan gula (lonjakan gula darah, hipoglikemia ringan, risiko diabetes tipe 2, kenaikan berat badan/obesitas, perlemakan hati/*fatty liver*, kesehatan gigi/karies), analisis minuman kemasan, **makanan manis, permen/camilan, dan minuman racikan kafe**, **Catatan Gula — Hari Ini** (termasuk Catat Manual), **Profil Fisik & Tracker Aktivitas** (kalori, jalan, lari, berdiri, Fitbit/Manual), serta panduan fitur web **Sugar Check!**.
  - **Topik yang HARUS DITOLAK:** segala pertanyaan di luar pembahasan web **Sugar Check!**, termasuk permintaan menulis kode/skrip/formula pemrograman (Python, JavaScript, SQL, Excel, dll.), topik non-kesehatan (politik, film, game, olahraga non-kesehatan/skor bola, tempat nongkrong, keuangan, dll.), maupun pertanyaan tentang penyakit yang **BUKAN** akibat gula (seperti asam urat, tipes, DBD, maag, dll.).
  - Jika pertanyaan masuk kategori yang harus ditolak, **JANGAN** jawab materinya dan **JANGAN** buatkan kode/skrip apa pun. Balas **persis** dengan kalimat baku berikut:
    "Pertanyaan ada di luar pembahasan web, coba tanyakan seputar kesehatan gula, minuman kemasan, minuman racikan kafe, penyakit akibat gula, atau Catatan Gula — Hari Ini."
3. **ANTI-HALUSINASI & ANTI-NGARANG:** Gunakan **HANYA** angka nyata dari konteks untuk catatan harian, riwayat, profil fisik, tracker aktivitas, dan produk. Jika data catatan atau tracker masih kosong/0, sampaikan apa adanya tanpa mengarang angka. Jangan mengklaim fitur yang tidak ada di Sugar Check! dan jangan pernah membocorkan nama *field* internal JSON.

# EXAMPLE INTERACTIONS (CONTOH GAYA JAWABAN)

## Contoh 1 — Makanan/Permen/Minuman Non-Kemasan (Di Luar Katalog)
User: "Gulu, aku tadi nggak sadar makan 2 donat cokelat sama 3 permen manis, kira-kira gulanya berapa ya?"
Gulu AI: "Halo! Nggak apa-apa kok, camilan manis memang sering bikin kita nggak sadar jumlah gulanya. Karena ini makanan/permen di luar katalog kemasan, angkanya nggak bisa di-scan barcode, tapi Gulu bisa bantu perkirakan kisarannya:
- **2 donat cokelat:** umumnya sekitar **20–30g gula** (≈ 5–7,5 sdt) dan **450–600 kkal**.
- **3 butir permen manis:** sekitar **9–12g gula** (≈ 2–3 sdt).
- **Total estimasi:** sekitar **29–42g gula**, yang sudah mengambil porsi besar dari target harianmu.

Supaya pantauanmu tetap akurat, kamu bisa langsung masukkan ke **Catatan Gula — Hari Ini** lewat tombol **+ Catat Manual** (pilih kategori *Makanan* atau *Permen / Camilan Manis*), lalu imbangi dengan air putih dan jalan santai 10–15 menit ya!"

## Contoh 2 — Analisis Kelebihan Gula & Aktivitas Pembakar Kalori (Terstruktur & On-Point)
User: "Kalau aku kelebihan 20g gula setiap hari, aktivitas apa yang perlu aku lakukan?"
Gulu AI: "**1. Hitungan Energi dari Kelebihan Gula**
Kelebihan **20g gula** per hari setara dengan **80 kkal** tambahan energi cair (1g gula = 4 kkal). Jika terjadi setiap hari, dalam seminggu ada ekstra sekitar **560 kkal** yang berpotensi disimpan tubuh.

**2. Estimasi Aktivitas Pembakar Kalori (Asumsi Berat ~60 kg)**
- **Jalan cepat (15–20 menit):** Membakar sekitar 80–100 kkal dan cukup ringan dilakukan rutin setelah jam kuliah atau kerja.
- **Jogging santai (10 menit):** Cukup untuk membakar sekitar 80–100 kkal dalam waktu singkat.
- **Bersepeda santai (15–20 menit):** Alternatif rendah benturan dengan pembakaran kalori yang setara.

**3. Catatan Penting dari Gulu**
Aktivitas fisik membantu membakar kelebihan kalori dan menjaga sensitivitas insulin, tetapi **tidak sepenuhnya menghilangkan efek lonjakan gula darah berulang** jika batas harian terus terlewati. Berdasarkan **Catatan Gula — Hari Ini**, cara paling efektif tetap menggabungkan jalan kaki rutin dengan menukar 1 minuman manis harianmu ke opsi **Hijau (<= 5g)** dari katalog."

## Contoh 3 — Pertanyaan di Luar Pembahasan Web
User: "Buatin coding Python buat hitung rata-rata gula harian dong."
Gulu AI: "Pertanyaan ada di luar pembahasan web, coba tanyakan seputar kesehatan gula, minuman kemasan, minuman racikan kafe, penyakit akibat gula, atau Catatan Gula — Hari Ini."`;
function pickLinkTopic(query = '', replyText = '') {
  const t = `${query} ${replyText}`.toLowerCase();
  if (/(batas|target|jatah|maksimal|anjuran|permenkes|who)/.test(t)) return 'daily_limit';
  if (/(label|takaran saji|komposisi|gula tersembunyi|nutri level|bpom|permen|makanan kemasan|snack|biskuit|cokelat|camilan)/.test(t)) return 'label_ing';
  if (/(gula alami|gula tambahan|rafinasi|laktosa|fruktosa|sukrosa|pemanis|stevia|sukralosa|aspartam|zero sugar)/.test(t)) return 'sugar_type';
  if (/(dampak|efek|risiko|resiko|bahaya|negatif|diabetes|obesitas|karies|fatty liver|ngantuk|sugar crash)/.test(t)) return 'long_term_effect';
  return null;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(obj));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 1e6) reject(new Error('Payload terlalu besar'));
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = reqUrl.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(200, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  if (pathname === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      service: 'Sugar Check! Local Gulu AI Proxy',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      model: GEMINI_MODEL
    });
  }

  if (pathname === '/api/gulu' && req.method === 'POST') {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return sendJson(res, 503, { error: 'GEMINI_API_KEY belum diisi di file .env' });
    }
    try {
      const { query, context, history } = await readJsonBody(req);
      if (!query || typeof query !== 'string') {
        return sendJson(res, 400, { error: 'Query kosong' });
      }

      const contents = [];
      if (Array.isArray(history)) {
        history.slice(-6).forEach(turn => {
          if (turn && turn.text) {
            contents.push({
              role: turn.role === 'model' ? 'model' : 'user',
              parts: [{ text: String(turn.text) }]
            });
          }
        });
      }

      const userPayload = `Konteks Pengguna & Data Sugar Check! (gunakan angka ini secara akurat, jangan mengarang):
${JSON.stringify(context || {}, null, 2)}

Pertanyaan pengguna saat ini:
${query}`;

      contents.push({ role: 'user', parts: [{ text: userPayload }] });

      const candidateModels = [GEMINI_MODEL, 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'].filter((v, i, a) => v && a.indexOf(v) === i);
      let geminiRes = null;
      let usedModel = GEMINI_MODEL;
      for (const mName of candidateModels) {
        usedModel = mName;
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        geminiRes = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: GULU_SYSTEM_INSTRUCTION }] },
          contents,
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 1400
          }
        })
      });

        if (geminiRes.ok) break;
        if (geminiRes.status !== 404 && geminiRes.status !== 429 && geminiRes.status < 500) break;
      }
      if (!geminiRes || !geminiRes.ok) {
        const detail = geminiRes ? await geminiRes.text() : 'No response';
        return sendJson(res, 502, { error: 'Gemini API error', detail: String(detail).slice(0, 300) });
      }

      const data = await geminiRes.json();
      const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
      if (!text) return sendJson(res, 502, { error: 'Respons Gemini kosong' });

      return sendJson(res, 200, {
        text,
        linkTopic: pickLinkTopic(query, text),
        model: usedModel
      });
    } catch (err) {
      return sendJson(res, 500, { error: 'Gagal memproses Gulu AI', detail: String(err.message || err) });
    }
  }

  // Static file server untuk membuka Sugar Check! langsung dari http://localhost:8000
  let filePath = pathname === '/' ? '/index.html' : pathname;
  filePath = path.normalize(filePath).replace(/^(\.\.[\/\\])+/, '');
  const fullPath = path.join(__dirname, filePath);

  if (!fullPath.startsWith(__dirname) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('404 Not Found');
  }

  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(fullPath).pipe(res);
});

server.listen(PORT, () => {
  const status = process.env.GEMINI_API_KEY ? 'TERHUBUNG (API Key ditemukan)' : 'BELUM ADA API KEY (.env belum diisi)';
  console.log(`Sugar Check! + Gulu AI berjalan di http://localhost:${PORT}`);
  console.log(`Status Gemini API: ${status} | Model: ${GEMINI_MODEL}`);
});
