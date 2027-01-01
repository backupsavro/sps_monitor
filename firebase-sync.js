// ISI bagian ini dari Firebase Console > Project settings > Web app
const FB_CONFIG = { apiKey: "AIzaSyBAaBk9I3vUQdWPOMSbQnyBzUYmblaQTXc", authDomain: "selfphotostation-ebf3f.firebaseapp.com", projectId: "selfphotostation-ebf3f", appId: "1:714818288489:web:c1e19306fdd10a851cdbf8" };
// Akun khusus untuk PC ini (buat di Authentication > Users)
const BOOTH = { email: "backupsavro2@gmail.com", password: "GANTI_PASSWORD", nama: "Aksara" };

(function () {
  if (!window.firebase || FB_CONFIG.apiKey === "ISI_API_KEY") return console.warn("Firebase belum diisi");
  firebase.initializeApp(FB_CONFIG);
  const auth = firebase.auth(), db = firebase.firestore();
  let busy = false, loginGagal = false;
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch (e) { return []; } };

  const log = (jenis, pesan) => {
    const q = read("sps_log_queue");
    q.push({ id: Date.now() + "_" + Math.random().toString(36).slice(2, 7), waktu: Date.now(), jenis, pesan: String(pesan).slice(0, 200) });
    localStorage.setItem("sps_log_queue", JSON.stringify(q.slice(-500)));
  };
  log("info", "Aplikasi dibuka");
  window.addEventListener("error", e => log("error", e.message));
  window.addEventListener("online", () => log("info", "Internet tersambung lagi"));
  window.addEventListener("offline", () => log("warning", "Internet terputus"));
  const asli = window.alert;
  window.alert = m => { log("error", m); asli(m); };
  const klik = { "save-data-btn": "Tombol simpan foto ditekan", "save-system-config-btn": "Pengaturan control panel disimpan", "reset-kupon-btn": "Tombol reset kupon ditekan", "open-cam-settings-btn": "Control panel diminta dibuka" };
  document.addEventListener("click", e => { const b = e.target.closest("button"); if (b && klik[b.id]) log(b.id === "save-data-btn" ? "info" : "warning", klik[b.id]); }, true);
  let kupon = read("SPS_USED_COUPONS").length, trx = read("sps_transactions_log").length;
  setInterval(() => {
    const k = read("SPS_USED_COUPONS").length, t = read("sps_transactions_log").length;
    if (k > kupon) log("info", "Kupon dipakai: " + read("SPS_USED_COUPONS").slice(-1)[0]);
    if (t < trx) log("warning", "Riwayat transaksi di PC berkurang/dihapus");
    kupon = k; trx = t;
  }, 3000);
  let beat = 0;

  async function status() {
    if (Date.now() - beat < 60000) return;
    const cam = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput").length;
    await db.collection("booth").doc(auth.currentUser.uid).set({
      nama: BOOTH.nama, lastSeen: Date.now(), kamera: cam,
      printer: localStorage.getItem("SPS_PRINT") !== "OFF",
      kupon: localStorage.getItem("SPS_COUPON_MODE") !== "OFF",
      harga: Number(localStorage.getItem("SPS_PRICE") || 15000)
    });
    beat = Date.now();
  }

  async function sync() {
    if (busy || !navigator.onLine) return;
    busy = true;
    try {
      if (!auth.currentUser) {
        if (loginGagal) { busy = false; return; }
        try { await auth.signInWithEmailAndPassword(BOOTH.email, BOOTH.password); }
        catch (e) {
          if (e.code !== "auth/network-request-failed") { loginGagal = true; alert("Login Firebase booth gagal: " + e.code + ". Cek password di firebase-sync.js, lalu buka ulang aplikasi."); }
          throw e;
        }
      }
      await status();
      for (const l of read("sps_log_queue")) {
        await db.collection("log").doc(auth.currentUser.uid + "_" + l.id).set({ boothId: auth.currentUser.uid, booth: BOOTH.nama, waktu: l.waktu, jenis: l.jenis, pesan: l.pesan });
        localStorage.setItem("sps_log_queue", JSON.stringify(read("sps_log_queue").filter(x => x.id !== l.id)));
      }
      const done = new Set(read("sps_synced"));
      for (const t of read("sps_transactions_log")) {
        const id = String(t.id).replace(/\D/g, "");
        if (done.has(id)) continue;
        const p = id.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/);
        await db.collection("transaksi").doc(auth.currentUser.uid + "_" + id).set({
          boothId: auth.currentUser.uid, booth: BOOTH.nama,
          waktu: p ? new Date(p[1], p[2] - 1, p[3], p[4], p[5], p[6]).getTime() : 0,
          nama: t.name, wa: "***" + String(t.whatsapp).slice(-4),
          cetak: Number(t.qty) || 0, bayar: t.payment, harga: Number(t.price) || 0
        });
        done.add(id);
        localStorage.setItem("sps_synced", JSON.stringify([...done]));
      }
    } catch (e) { console.warn("Sync gagal, dicoba lagi:", e.message); }
    busy = false;
  }
  setInterval(sync, 15000);
  sync();
})();
