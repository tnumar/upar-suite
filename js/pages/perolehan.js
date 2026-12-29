// Perolehan (tab dalam Inventori): cadangan pesanan → pra-pembelian → dipesan → diterima, teks eP, sejarah & bajet tahunan.
// Dipanggil oleh inventori.js dengan konteks X (fungsi & data Inventori) supaya tiada import berkitar.
import { api, kemasCache, lupaCache } from '../api.js';
import { $, $$, esc, toast, ralat, sibuk, dialog, sahkan, salin, simpan, ambil } from '../ui.js';
import { ic } from '../icons.js';

let B = null, X = null, E = null;
let sub = ambil('inv.beli') || 'cadangan';
const pilih = new Set();
const st = { q: '', semua: false, tahun: '', bTahun: '', bPenampan: null, bUbah: {} };

const rm = (n) => (n == null ? '—' : 'RM ' + Number(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const tarikh = (t) => (t ? t.slice(0, 10).split('-').reverse().join('/') : '—');
const tambahHari = (t, n) => { const [y, m, d] = t.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const itemOf = (kod) => X.D.items.find((i) => i.kod === kod);
const nampak = (kod) => { const s = itemOf(kod); return !s || X.dlmKat(s); };
const fq = (n, kod) => X.fq(n, itemOf(kod));
const cocok = (...t) => !st.q || t.join(' ').toLowerCase().includes(st.q.toLowerCase());
const jumlahKos = (L) => L.reduce((s, p) => s + (p.kos || 0), 0);
/** Kemas kini data selepas tindakan tulis. */
function guna(r) { B = r; kemasCache('inventori.beli', {}, r); lupaCache('inventori.ringkasan', {}); selaras(); lukis(); }
/** Pesanan terbuka pada data item (borang Terima & butiran item) mesti sepadan dengan data perolehan terkini. */
function selaras() {
  const m = {};
  B.pesanan.filter((p) => p.peringkat === 'DIPESAN').sort((a, b) => a.tarikhPesan.localeCompare(b.tarikhPesan)).forEach((p) => (m[p.kod] = m[p.kod] || []).push({ id: p.id, noPO: p.noPO, eta: p.eta, baki: p.baki, pembekal: p.pembekal, tarikhPesan: p.tarikhPesan }));
  X.D.items.forEach((s) => { if (m[s.kod]) s.pesanan = m[s.kod]; else delete s.pesanan; });
}

const rancang = () => B.pesanan.filter((p) => p.peringkat === 'RANCANG' && nampak(p.kod));
const buka = () => B.pesanan.filter((p) => p.peringkat === 'DIPESAN' && nampak(p.kod));
const sejarah = () => B.pesanan.filter((p) => (p.peringkat === 'SELESAI' || p.peringkat === 'BATAL') && nampak(p.kod));
const cadangan = () => X.D.items.filter((s) => s.aktif && X.dlmKat(s) && B.cadangan[s.kod]).map((s) => ({ s, c: B.cadangan[s.kod], i: B.info[s.kod] }));
const perlu = () => cadangan().filter((x) => x.c.desakan && !x.c.rancang);

export async function lBeli(el, ctx) {
  X = ctx; E = el;
  const lengkap = () => B && X.D.items.every((s) => B.info[s.kod]);
  if (lengkap()) lukis(); else el.innerHTML = '<div class="skel" style="height:320px"></div>';
  try {
    B = await api('inventori.beli', {}, { cache: true });
    if (!lengkap()) { B = await api('inventori.beli'); kemasCache('inventori.beli', {}, B); } // ada item baharu
  }
  catch (e) { el.innerHTML = `<div class="card empty">${ic('alert')}<p>${esc(e.message)}</p></div>`; return; }
  if (E === el) { selaras(); lukis(); }
}
/** Selepas penerimaan direkod: ambil semula data. */
export function segarBeli() { lupaCache('inventori.beli', {}); }

const SUB = [['cadangan', 'Perlu dipesan', () => perlu().length], ['rancang', 'Pra-pembelian', () => rancang().length], ['pesan', 'Dalam pesanan', () => buka().length],
  ['sejarah', 'Sejarah'], ['bajet', 'Bajet'], ['maklumat', 'Harga & pembekal']];
function lukis() {
  if (!SUB.some(([k]) => k === sub)) sub = 'cadangan';
  E.innerHTML = `<div class="tabs bl-tabs">${SUB.map(([k, n, f]) => { const c = f ? f() : 0; return `<button type="button" data-sub="${k}" class="${sub === k ? 'on' : ''}">${n}${c ? ` <span class="bl-n">${c}</span>` : ''}</button>`; }).join('')}</div><div id="blV"></div>`;
  $$('[data-sub]', E).forEach((b) => (b.onclick = () => { sub = b.dataset.sub; simpan('inv.beli', sub); pilih.clear(); st.q = ''; lukis(); }));
  ({ cadangan: vCadangan, rancang: vRancang, pesan: vPesan, sejarah: vSejarah, bajet: vBajet, maklumat: vMaklumat })[sub]($('#blV', E));
}
const kosong = (t, k = '') => `<div class="card empty">${ic('box')}<p style="margin:0">${t}</p>${k ? `<p class="small muted" style="margin:6px 0 0">${k}</p>` : ''}</div>`;
const cariHTML = (ph) => `<div class="search" style="flex:1 1 220px">${ic('search')}<input class="in" id="blQ" type="search" placeholder="${ph}" value="${esc(st.q)}"></div>`;
function ikatCari(el, isi) { const q = $('#blQ', el); if (q) q.oninput = () => { st.q = q.value.trim(); isi(); }; }
const pilihan = (el, isi) => { $$('[data-cek]', el).forEach((c) => (c.onchange = () => { c.checked ? pilih.add(c.dataset.cek) : pilih.delete(c.dataset.cek); isi && isi(); })); };

/* ============================ 1. Perlu dipesan ============================ */
function vCadangan(el) {
  const u = B.boleh.urus, T = B.tetapan;
  el.innerHTML = `<div class="row inv-alat">${cariHTML('Cari item')}<label class="switch small"><input type="checkbox" id="blS" ${st.semua ? 'checked' : ''}> Semua item</label>${u ? `<button class="btn pri" id="blT" disabled>${ic('plus')} Tambah ke pra-pembelian</button>` : ''}</div>
    <p class="small muted" style="margin:0 0 10px">Dikira daripada purata penggunaan, tempoh hantar pembekal (lalai ${T.minggu} minggu) dan ${T.selamat} bulan stok keselamatan. Cadangan kuantiti cukup untuk ${T.tampung} bulan, selepas ditolak stok dan pesanan yang belum sampai.</p><div id="blO"></div>`;
  const isi = () => {
    const urut = { sekarang: 0, segera: 1, '': 2 };
    const L = (st.semua ? cadangan() : perlu()).filter((x) => cocok(x.s.desk, x.s.kod, x.i.pembekal)).sort((a, b) => urut[a.c.desakan] - urut[b.c.desakan] || (a.c.habis || '9').localeCompare(b.c.habis || '9') || a.s.desk.localeCompare(b.s.desk));
    $('#blO', el).innerHTML = L.length ? `<div class="card scroll-x"><table class="tbl tbl-kad bl-t"><thead><tr>${u ? '<th></th>' : ''}<th>Item</th><th>Stok</th><th>Guna sebulan</th><th>Dijangka habis</th><th>Cadangan</th><th style="text-align:right">Anggaran kos</th></tr></thead><tbody>
      ${L.map(({ s, c, i }) => `<tr>${u ? `<td class="bl-c">${c.rancang ? '' : `<input type="checkbox" data-cek="${esc(s.kod)}" ${pilih.has(s.kod) ? 'checked' : ''} aria-label="Pilih ${esc(s.desk)}">`}</td>` : ''}
        <td class="bl-i"><button type="button" class="bl-nama" data-item="${esc(s.kod)}">${esc(s.desk)}</button><small class="muted">${esc(i.pembekal || 'Pembekal belum diisi')} · hantar ${c.minggu} minggu${c.mingguLalai ? ' (lalai)' : ''}</small>
          <div>${c.rancang ? '<span class="badge">Dalam pra-pembelian</span>' : c.desakan === 'sekarang' ? '<span class="badge bad">Pesan sekarang</span>' : c.desakan === 'segera' ? `<span class="badge warn">Pesan sebelum ${tarikh(c.pesanSebelum)}</span>` : '<span class="badge ok">Mencukupi</span>'}</div></td>
        <td data-l="Stok"><b>${esc(fq(c.guna, s.kod))}</b>${c.luput ? `<small class="bl-m">+ ${esc(fq(c.luput, s.kod))} telah luput</small>` : ''}${c.dalam ? `<small class="muted">+ ${esc(fq(c.dalam, s.kod))} dalam pesanan</small>` : ''}</td>
        <td data-l="Guna sebulan">${c.purata ? esc(fq(Math.round(c.purata), s.kod)) : '—'}</td><td data-l="Dijangka habis">${c.guna <= 0 ? '<span class="bl-m">Sudah habis</span>' : !c.habis ? '—' : c.habis > tambahHari(B.today, 730) ? 'Lebih 2 tahun' : tarikh(c.habis)}</td>
        <td data-l="Cadangan">${c.qty ? `<b>${c.qty} ${esc(i.unitPesan)}</b>${i.isiPesan > 1 ? `<small class="muted">${c.qty * i.isiPesan} ${esc(s.unit)}</small>` : ''}` : '—'}</td><td data-l="Anggaran kos" style="text-align:right">${c.qty ? (i.harga == null ? '<span class="muted">Harga belum diisi</span>' : rm(c.qty * i.harga)) : '—'}</td></tr>`).join('')}</tbody></table></div>`
      : st.q ? kosong('Tiada item sepadan.') : kosong('Tiada item perlu dipesan sekarang.', 'Tandakan "Semua item" untuk melihat atau memesan item lain.');
    const bt = $('#blT', el), kira = () => { if (bt) { bt.disabled = !pilih.size; bt.innerHTML = `${ic('plus')} Tambah ke pra-pembelian${pilih.size ? ` (${pilih.size})` : ''}`; } };
    pilihan(el, kira); kira();
    $$('[data-item]', el).forEach((b) => (b.onclick = () => X.butiranItem(b.dataset.item)));
  };
  isi(); ikatCari(el, isi);
  $('#blS', el).onchange = (e) => { st.semua = e.target.checked; isi(); };
  if (u) $('#blT', el).onclick = (e) => sibuk(e.currentTarget, async () => {
    const baris = [...pilih].map((kod) => ({ kod, qty: B.cadangan[kod].qty || B.info[kod].moq }));
    try { const r = await api('inventori.pesanSimpan', { baris }); pilih.clear(); sub = 'rancang'; simpan('inv.beli', sub); toast(`${baris.length} item ditambah ke pra-pembelian`, 'ok'); guna(r); } catch (err) { ralat(err); }
  });
}

/* ============================ 2. Pra-pembelian ============================ */
function ikutPembekal(L) { const m = new Map(); L.forEach((p) => { const k = p.pembekal || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(p); }); return [...m].sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1) || a[0].localeCompare(b[0])); }
function vRancang(el) {
  const L = rancang(), u = B.boleh.urus;
  [...pilih].forEach((id) => { if (!L.some((p) => p.id === id)) pilih.delete(id); });
  if (!L.length) { el.innerHTML = kosong('Senarai pra-pembelian kosong.', 'Pilih item dalam "Perlu dipesan" untuk menambahnya di sini.'); return; }
  el.innerHTML = `<div class="row inv-alat"><b>${L.length} item · ${rm(jumlahKos(L))}</b><span class="spacer"></span><button class="btn" id="blP">${ic('print')}<span class="hide-s">Cetak</span></button>${u ? `<button class="btn pri" id="blD" disabled>${ic('check')} Tandakan dipesan</button>` : ''}</div>
    ${ikutPembekal(L).map(([pb, R]) => `<section class="card bl-g"><header><div><b>${esc(pb || 'Pembekal belum diisi')}</b><small class="muted">${R.length} item · ${rm(jumlahKos(R))}</small></div>${u ? `<label class="switch small"><input type="checkbox" data-semua="${esc(pb)}"> Pilih semua</label>` : ''}</header>
      <div class="scroll-x"><table class="tbl tbl-kad bl-t"><tbody>${R.map((p) => `<tr>${u ? `<td class="bl-c"><input type="checkbox" data-cek="${p.id}" data-pb="${esc(pb)}" ${pilih.has(p.id) ? 'checked' : ''} aria-label="Pilih ${esc(p.desk)}"></td>` : ''}
        <td class="bl-i"><b>${esc(p.desk)}</b><small class="muted">${esc(p.kod)}${p.catatan ? ' · ' + esc(p.catatan) : ''}</small></td>
        <td data-l="Kuantiti (${esc(p.unitPesan)})">${u ? `<input class="in bl-q" type="number" min="1" step="1" value="${p.qty}" data-qty="${p.id}" aria-label="Kuantiti ${esc(p.desk)}">` : `<b>${p.qty}</b>`} <span class="bl-u">${esc(p.unitPesan)}${p.isiPesan > 1 ? ` <small class="muted">= ${p.jumlah} ${esc((itemOf(p.kod) || {}).unit || '')}</small>` : ''}</span></td>
        <td data-l="Kos" style="text-align:right"><b>${rm(p.kos)}</b>${p.harga == null ? `<small class="bl-m">Harga belum diisi</small>` : `<small class="muted">${rm(p.harga)}/${esc(p.unitPesan)}</small>`}</td>
        <td class="tk-aksi" style="white-space:nowrap;text-align:right"><button class="btn sm" data-ep="${p.id}">${ic('copy')} Teks eP</button>${u ? `<button class="btn ghost icon" data-info="${esc(p.kod)}" aria-label="Harga & pembekal" title="Harga & pembekal">${ic('edit')}</button><button class="btn ghost icon" data-buang="${p.id}" aria-label="Buang" title="Buang">${ic('trash')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div></section>`).join('')}`;
  const cari = (id) => L.find((p) => p.id === id);
  const kira = () => { const b = $('#blD', el); if (b) { b.disabled = !pilih.size; b.innerHTML = `${ic('check')} Tandakan dipesan${pilih.size ? ` (${pilih.size})` : ''}`; } };
  pilihan(el, kira); kira();
  $$('[data-semua]', el).forEach((c) => (c.onchange = () => { $$('[data-cek]', el).filter((x) => x.dataset.pb === c.dataset.semua).forEach((x) => { x.checked = c.checked; x.onchange(); }); }));
  $$('[data-qty]', el).forEach((i) => (i.onchange = async () => {
    const p = cari(i.dataset.qty), v = Number(i.value);
    if (!(v > 0) || !Number.isInteger(v)) { i.value = p.qty; return toast('Kuantiti mesti nombor bulat lebih daripada 0', 'bad'); }
    const moq = (B.info[p.kod] || {}).moq || 1;
    if (v < moq) toast(`Kurang daripada MOQ pembekal (${moq} ${p.unitPesan})`, 'bad');
    i.disabled = true;
    try { guna(await api('inventori.pesanSimpan', { id: p.id, qty: v })); } catch (err) { i.value = p.qty; i.disabled = false; ralat(err); }
  }));
  $$('[data-ep]', el).forEach((b) => (b.onclick = () => teksEP(cari(b.dataset.ep))));
  $$('[data-info]', el).forEach((b) => (b.onclick = () => borangInfo(b.dataset.info)));
  $$('[data-buang]', el).forEach((b) => (b.onclick = async () => { const p = cari(b.dataset.buang); if (!(await sahkan(`Buang ${p.desk} daripada pra-pembelian?`, { ya: 'Buang', bahaya: true }))) return; try { guna(await api('inventori.pesanStatus', { ids: [p.id], ke: 'BATAL' })); toast('Dibuang'); } catch (err) { ralat(err); } }));
  $('#blP', el).onclick = () => X.cetakJadual('Senarai pra-pembelian', tarikh(B.today), ['Bil', 'Item', 'Pembekal', 'Kuantiti', 'Harga seunit pesan', 'Jumlah'], L.map((p, i) => [i + 1, p.desk, p.pembekal || '—', `${p.qty} ${p.unitPesan}${p.isiPesan > 1 ? ` (${p.jumlah})` : ''}`, rm(p.harga), rm(p.kos)]), 'Jumlah anggaran: ' + rm(jumlahKos(L)), [{}, {}, {}, {}, { a: 1 }, { a: 1 }]);
  if (u) $('#blD', el).onclick = () => borangPesan(L.filter((p) => pilih.has(p.id)), 'DIPESAN');
}
/** Tarikh pesanan, no. PO & ETA (baharu atau ubah). */
function borangPesan(L, ke) {
  const p0 = L[0], minggu = Math.max(...L.map((p) => (B.cadangan[p.kod] || {}).minggu || B.tetapan.minggu)), baru = ke === 'DIPESAN';
  const d = dialog({ tajuk: baru ? `Tandakan ${L.length} item sebagai dipesan` : 'Ubah maklumat pesanan', saiz: 'sm',
    badan: `<form id="fP" autocomplete="off"><p class="small muted" style="margin:0 0 12px">${L.map((p) => esc(p.desk)).slice(0, 4).join(', ')}${L.length > 4 ? ` dan ${L.length - 4} lagi` : ''}</p>
      <label class="field"><span>Tarikh pesanan *</span><input class="in" type="date" name="t" max="${B.today}" value="${baru ? B.today : p0.tarikhPesan}" required></label>
      <label class="field"><span>No. PO / rujukan eP</span><input class="in" name="po" maxlength="80" value="${baru ? '' : esc(p0.noPO)}"></label>
      <label class="field"><span>Dijangka sampai (ETA)</span><input class="in" type="date" name="eta" value="${baru ? tambahHari(B.today, minggu * 7) : p0.eta}"><small>${baru ? `Ikut tempoh hantar pembekal: ${minggu} minggu. Boleh diubah.` : ''}</small></label></form>`,
    kaki: '<button class="btn" data-tutup>Batal</button><button class="btn pri" data-ok>Simpan</button>' });
  const f = $('#fP', d);
  $('[data-ok]', d).onclick = (e) => sibuk(e.currentTarget, async () => {
    try { const r = await api('inventori.pesanStatus', { ids: L.map((p) => p.id), ke, tarikhPesan: f.t.value, noPO: f.po.value.trim(), eta: f.eta.value }); d.close(); pilih.clear(); if (baru) { sub = 'pesan'; simpan('inv.beli', sub); } toast(baru ? 'Pesanan direkod' : 'Disimpan', 'ok'); guna(r); } catch (err) { ralat(err); }
  });
}

/* ---------- teks untuk eP ---------- */
const teksKuantiti = (p) => { const u = ((itemOf(p.kod) || {}).unit || 'pcs').toUpperCase(); return p.isiPesan > 1 ? `${p.qty} ${p.unitPesan.toUpperCase()} X ${p.isiPesan} ${u} (${p.jumlah} ${u})` : `${p.qty} ${p.unitPesan.toUpperCase()}`; };
function draf(p) {
  const i = B.info[p.kod] || {}, s = itemOf(p.kod) || { desk: p.desk, kodHospital: '', unit: 'pcs' }, nama = s.desk.toUpperCase();
  const bungkus = (i.bungkus || (p.isiPesan > 1 ? `${p.isiPesan} ${s.unit}/${p.unitPesan}` : `1 ${p.unitPesan}`)).toUpperCase();
  return { tajuk: i.tajuk || B.tetapan.tajuk.split('{item}').join(nama), spek: i.spek || [`NAMA : ${nama}`, s.kodHospital ? `KOD : ${s.kodHospital.toUpperCase()}` : '', `PEMBUNGKUSAN : ${bungkus}`, 'KUANTITI DIPERLUKAN : {kuantiti}'].filter(Boolean).join('\n') };
}
function teksEP(p) {
  const k = teksKuantiti(p), t = draf(p), u = B.boleh.urus;
  const d = dialog({ tajuk: 'Teks untuk eP', badge: p.desk,
    badan: `<label class="field"><span>Tajuk</span><textarea class="in" id="eT" rows="3">${esc(t.tajuk)}</textarea></label><button class="btn sm" data-s="eT" style="margin:-4px 0 14px">${ic('copy')} Salin tajuk</button>
      <label class="field"><span>Spesifikasi</span><textarea class="in" id="eS" rows="8">${esc(t.spek.split('{kuantiti}').join(k))}</textarea></label><button class="btn sm" data-s="eS" style="margin:-4px 0 0">${ic('copy')} Salin spesifikasi</button>
      <p class="small muted" style="margin:14px 0 0">Salin dan tampal ke dalam sistem eP.${u ? ' Jika anda betulkan teks di atas, simpan supaya digunakan semula untuk item ini. Kuantiti sentiasa dikemas kini sendiri.' : ''}</p>`,
    kaki: `<button class="btn" data-tutup>Tutup</button>${u ? '<button class="btn pri" data-ok>Simpan teks untuk item ini</button>' : ''}` });
  $$('[data-s]', d).forEach((b) => (b.onclick = () => salin($('#' + b.dataset.s, d).value)));
  const ok = $('[data-ok]', d);
  if (ok) ok.onclick = () => sibuk(ok, async () => {
    const i = B.info[p.kod], spek = $('#eS', d).value.trim();
    if (!spek.includes(k)) toast('Kuantiti tidak dijumpai dalam teks, jadi ia tidak akan dikemas kini sendiri', 'bad');
    try { const r = await api('inventori.beliSimpan', { kod: p.kod, ...i, tajuk: $('#eT', d).value.trim(), spek: spek.split(k).join('{kuantiti}') }); d.close(); toast('Teks disimpan untuk item ini', 'ok'); guna(r); } catch (err) { ralat(err); }
  });
}

/* ============================ 3. Dalam pesanan ============================ */
function vPesan(el) {
  const L = buka().sort((a, b) => (a.eta || '9').localeCompare(b.eta || '9')), u = B.boleh.urus, tulis = X.D.boleh.tulis;
  if (!L.length) { el.innerHTML = kosong('Tiada pesanan yang sedang ditunggu.'); return; }
  const lewat = L.filter((p) => p.eta && p.eta < B.today).length;
  el.innerHTML = `<div class="row inv-alat"><b>${L.length} pesanan · ${rm(jumlahKos(L))}</b>${lewat ? `<span class="badge bad">${lewat} lewat</span>` : ''}</div>
    <div class="card scroll-x"><table class="tbl tbl-kad bl-t"><thead><tr><th>Item</th><th>No. PO</th><th>Dipesan</th><th>ETA</th><th>Diterima</th><th></th></tr></thead><tbody>${L.map((p) => { const l = p.eta && p.eta < B.today; return `<tr>
      <td class="bl-i"><b>${esc(p.desk)}</b><small class="muted">${p.qty} ${esc(p.unitPesan)} · ${esc(p.pembekal || 'Tiada pembekal')} · ${rm(p.kos)}</small>${p.catatan ? `<small class="muted">${esc(p.catatan)}</small>` : ''}</td>
      <td data-l="No. PO">${esc(p.noPO || '—')}</td><td data-l="Dipesan">${tarikh(p.tarikhPesan)}</td><td data-l="ETA">${tarikh(p.eta)}${l ? ' <span class="badge bad">Lewat</span>' : ''}</td>
      <td data-l="Diterima"><b>${esc(fq(p.terima, p.kod))}</b><small class="muted">daripada ${esc(fq(p.jumlah, p.kod))}</small><div class="bl-bar"><i style="width:${Math.min(100, (p.terima / p.jumlah) * 100)}%"></i></div></td>
      <td class="tk-aksi" style="white-space:nowrap;text-align:right">${tulis ? `<button class="btn pri sm" data-terima="${p.id}">Terima</button>` : ''}<button class="btn ghost icon" data-ep="${p.id}" title="Teks eP" aria-label="Teks eP">${ic('copy')}</button>${u ? `<button class="btn ghost icon" data-ubah="${p.id}" title="Ubah PO / ETA" aria-label="Ubah">${ic('edit')}</button><button class="btn ghost icon" data-tutupP="${p.id}" title="${p.terima ? 'Tutup pesanan' : 'Batalkan pesanan'}" aria-label="${p.terima ? 'Tutup pesanan' : 'Batalkan pesanan'}">${ic('x')}</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
  const cari = (id) => L.find((p) => p.id === id);
  $$('[data-terima]', el).forEach((b) => (b.onclick = () => X.borangTx('R', cari(b.dataset.terima).kod, { pesanan: b.dataset.terima })));
  $$('[data-ep]', el).forEach((b) => (b.onclick = () => teksEP(cari(b.dataset.ep))));
  $$('[data-ubah]', el).forEach((b) => (b.onclick = () => borangPesan([cari(b.dataset.ubah)], 'UBAH')));
  $$('[data-tutupP]', el).forEach((b) => (b.onclick = () => borangTutup(cari(b.getAttribute('data-tutupP')))));
}
function borangTutup(p) {
  const tutup = p.terima > 0;
  const d = dialog({ tajuk: tutup ? 'Tutup pesanan' : 'Batalkan pesanan', saiz: 'sm', badan: `<p style="margin:0 0 12px"><b>${esc(p.desk)}</b><br><span class="muted">${tutup ? `Diterima ${esc(fq(p.terima, p.kod))}. Baki ${esc(fq(p.baki, p.kod))} tidak lagi ditunggu.` : 'Tiada penghantaran direkod lagi.'}</span></p>
    <label class="field"><span>Sebab *</span><input class="in" id="tS" maxlength="200" placeholder="cth Pembekal kehabisan stok"></label>`, kaki: `<button class="btn" data-tutup>Kembali</button><button class="btn bad" data-ok>${tutup ? 'Tutup pesanan' : 'Batalkan pesanan'}</button>` });
  $('#tS', d).focus();
  $('[data-ok]', d).onclick = (e) => sibuk(e.currentTarget, async () => {
    const sebab = $('#tS', d).value.trim(); if (sebab.length < 3) return toast('Nyatakan sebab', 'bad');
    try { const r = await api('inventori.pesanStatus', { ids: [p.id], ke: tutup ? 'SELESAI' : 'BATAL', sebab }); d.close(); toast('Disimpan', 'ok'); guna(r); } catch (err) { ralat(err); }
  });
}

/* ============================ 4. Sejarah ============================ */
function vSejarah(el) {
  const semua = sejarah(), thn = [...new Set(semua.map((p) => (p.tarikhPesan || p.masa).slice(0, 4)))].sort().reverse();
  if (!semua.length) { el.innerHTML = kosong('Belum ada sejarah pembelian.', 'Pesanan yang selesai diterima atau dibatalkan akan disenaraikan di sini.'); return; }
  if (!thn.includes(st.tahun)) st.tahun = '';
  el.innerHTML = `<div class="row inv-alat">${cariHTML('Cari item, pembekal, no. PO')}<select class="in" id="blY" style="width:auto"><option value="">Semua tahun</option>${thn.map((y) => `<option ${y === st.tahun ? 'selected' : ''}>${y}</option>`).join('')}</select><button class="btn" id="blX">${ic('install')} Excel</button></div><div id="blO"></div>`;
  const pilihL = () => semua.filter((p) => (!st.tahun || (p.tarikhPesan || p.masa).startsWith(st.tahun)) && cocok(p.desk, p.kod, p.pembekal, p.noPO));
  // kos sebenar: pesanan yang ditutup awal dikira ikut kuantiti diterima
  const sebenar = (p) => (p.peringkat === 'BATAL' || p.kos == null ? 0 : p.terima < p.jumlah ? p.kos * (p.terima / p.jumlah) : p.kos);
  const isi = () => {
    const L = pilihL();
    $('#blO', el).innerHTML = L.length ? `<p class="small" style="margin:0 0 8px"><b>${L.filter((p) => p.peringkat === 'SELESAI').length} pembelian · ${rm(L.reduce((s, p) => s + sebenar(p), 0))}</b></p><div class="card scroll-x"><table class="tbl tbl-kad bl-t"><thead><tr><th>Item</th><th>Dipesan</th><th>No. PO</th><th>Diterima</th><th style="text-align:right">Kos</th><th></th></tr></thead><tbody>
      ${L.map((p) => `<tr${p.peringkat === 'BATAL' ? ' style="opacity:.6"' : ''}><td class="bl-i"><b>${esc(p.desk)}</b><small class="muted">${p.qty} ${esc(p.unitPesan)} · ${esc(p.pembekal || '—')}</small>${p.catatan ? `<small class="muted">${esc(p.catatan)}</small>` : ''}</td><td data-l="Dipesan">${tarikh(p.tarikhPesan)}</td><td data-l="No. PO">${esc(p.noPO || '—')}</td>
        <td data-l="Diterima">${p.peringkat === 'BATAL' ? '<span class="badge grey">Dibatalkan</span>' : `${esc(fq(p.terima, p.kod))}${p.hantaran.map((h) => `<small class="muted">${tarikh(h.tarikh)}${h.noDO ? ' · DO ' + esc(h.noDO) : ''}</small>`).join('')}`}</td><td data-l="Kos" style="text-align:right">${p.peringkat === 'BATAL' ? '—' : p.kos == null ? '—' : rm(sebenar(p))}</td>
        <td class="tk-aksi" style="text-align:right">${B.boleh.urus && p.status === 'SELESAI' ? `<button class="btn ghost sm" data-buka="${p.id}">Buka semula</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : kosong('Tiada rekod sepadan.');
    $$('[data-buka]', el).forEach((b) => (b.onclick = () => sibuk(b, async () => { try { guna(await api('inventori.pesanStatus', { ids: [b.dataset.buka], ke: 'BUKA' })); toast('Pesanan dibuka semula', 'ok'); } catch (err) { ralat(err); } })));
  };
  isi(); ikatCari(el, isi);
  $('#blY', el).onchange = (e) => { st.tahun = e.target.value; isi(); };
  $('#blX', el).onclick = () => { const L = pilihL(); X.excelLap({ jenis: 'pembelian', tajuk: 'Sejarah pembelian', subtajuk: st.tahun || 'Semua tahun', lajur: ['Tarikh pesanan', 'No. PO', 'Kod', 'Item', 'Pembekal', 'Kuantiti', 'Unit', 'Harga (RM)', 'Kos (RM)', 'Diterima', 'Status'].map((l, i) => ({ l, a: [5, 7, 8].includes(i) })),
    baris: L.map((p) => [tarikh(p.tarikhPesan), p.noPO, p.kod, p.desk, p.pembekal, p.qty, p.unitPesan, p.harga ?? '', sebenar(p).toFixed(2), fq(p.terima, p.kod), p.peringkat === 'BATAL' ? 'Dibatalkan' : 'Selesai']), kaki: 'Jumlah: ' + rm(L.reduce((s, p) => s + sebenar(p), 0)) }); };
}

/* ============================ 5. Bajet tahunan ============================ */
function vBajet(el) {
  const depan = String(Number(B.today.slice(0, 4)) + 1);
  if (!st.bTahun) st.bTahun = depan;
  const ada = B.bajet.find((b) => b.tahun === st.bTahun), u = B.boleh.urus, thn = [...new Set([...B.bajet.map((b) => b.tahun), B.today.slice(0, 4), depan, st.bTahun])].sort();
  const pn = st.bPenampan != null ? st.bPenampan : ada ? ada.penampan : 10, snap = {};
  if (ada) ada.baris.forEach((b) => { snap[b.kod] = b; });
  const L = X.D.items.filter((s) => s.aktif && X.dlmKat(s)).sort((a, b) => a.desk.localeCompare(b.desk)).map((s) => {
    const i = B.info[s.kod], tahunan = Math.ceil((s.purata || 0) * 12 * (1 + pn / 100)), cad = tahunan > 0 ? Math.max(i.moq, Math.ceil(tahunan / i.isiPesan)) : 0;
    const asal = st.bPenampan == null && snap[s.kod] && snap[s.kod].isi === i.isiPesan ? snap[s.kod].qty : cad;
    return { s, i, tahunan, qty: st.bUbah[s.kod] !== undefined ? st.bUbah[s.kod] : asal };
  });
  const jum = () => L.reduce((n, x) => n + x.qty * (x.i.harga || 0), 0), tanpa = L.filter((x) => x.i.harga == null).length;
  el.innerHTML = `<div class="row inv-alat"><label class="bl-f">Tahun <select class="in" id="bY">${thn.map((y) => `<option ${y === st.bTahun ? 'selected' : ''}>${y}</option>`).join('')}</select></label><label class="bl-f">Penampan <input class="in" id="bP" type="number" min="0" max="200" step="1" value="${pn}">%</label>
      <span class="spacer"></span><button class="btn" id="bC">${ic('print')}<span class="hide-s">Cetak</span></button><button class="btn" id="bX">${ic('install')}<span class="hide-s">Excel</span></button>${u ? '<button class="btn pri" id="bS">Simpan bajet</button>' : ''}</div>
    <p class="small muted" style="margin:0 0 10px">Anggaran = purata penggunaan sebulan × 12, ditambah penampan, dibundarkan kepada unit pesan.${ada ? ` Disimpan oleh ${esc(ada.oleh)} pada ${tarikh(ada.pada)}.` : ' Belum disimpan.'}${tanpa ? ` <b>${tanpa} item belum ada harga</b> dan tidak dikira dalam jumlah.` : ''}</p>
    <div class="card scroll-x"><table class="tbl tbl-kad bl-t"><thead><tr><th>Item</th><th>Guna setahun</th><th>Kuantiti</th><th style="text-align:right">Harga</th><th style="text-align:right">Jumlah</th></tr></thead><tbody>${L.map((x) => `<tr><td class="bl-i"><b>${esc(x.s.desk)}</b><small class="muted">${esc(x.i.pembekal || 'Pembekal belum diisi')}</small></td><td data-l="Guna setahun">${x.tahunan ? esc(fq(x.tahunan, x.s.kod)) : '—'}</td>
      <td data-l="Kuantiti (${esc(x.i.unitPesan)})"><input class="in bl-q" type="number" min="0" step="1" value="${x.qty}" data-b="${esc(x.s.kod)}" ${u ? '' : 'disabled'} aria-label="Kuantiti ${esc(x.s.desk)}"> <span class="bl-u">${esc(x.i.unitPesan)}</span></td><td data-l="Harga" style="text-align:right">${rm(x.i.harga)}</td><td data-l="Jumlah" style="text-align:right"><b data-j="${esc(x.s.kod)}">${x.i.harga == null ? '—' : rm(x.qty * x.i.harga)}</b></td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="4"><b>Jumlah anggaran ${st.bTahun}</b></td><td style="text-align:right"><b id="bJ">${rm(jum())}</b></td></tr></tfoot></table></div>`;
  $('#bY', el).onchange = (e) => { st.bTahun = e.target.value; st.bPenampan = null; st.bUbah = {}; vBajet(el); };
  $('#bP', el).onchange = (e) => { st.bPenampan = Math.min(200, Math.max(0, Math.round(Number(e.target.value) || 0))); st.bUbah = {}; vBajet(el); };
  $$('[data-b]', el).forEach((i) => (i.oninput = () => { const x = L.find((y) => y.s.kod === i.dataset.b); x.qty = Math.max(0, Math.floor(Number(i.value) || 0)); st.bUbah[x.s.kod] = x.qty; const j = $$('[data-j]', el).find((y) => y.dataset.j === x.s.kod); j.textContent = x.i.harga == null ? '—' : rm(x.qty * x.i.harga); $('#bJ', el).textContent = rm(jum()); }));
  const lajur = ['Bil', 'Item', 'Pembekal', 'Guna setahun', 'Kuantiti', 'Harga (RM)', 'Jumlah (RM)'], isiB = () => L.filter((x) => x.qty > 0).map((x, n) => [n + 1, x.s.desk, x.i.pembekal || '—', fq(x.tahunan, x.s.kod), `${x.qty} ${x.i.unitPesan}${x.i.isiPesan > 1 ? ` (${x.i.isiPesan} ${x.s.unit}/${x.i.unitPesan})` : ''}`, x.i.harga == null ? '—' : Number(x.i.harga).toFixed(2), x.i.harga == null ? '—' : (x.qty * x.i.harga).toFixed(2)]);
  const tj = `Anggaran keperluan alat pakai habis ${st.bTahun}`, meta = lajur.map((l, n) => ({ l, a: n > 4 }));
  $('#bC', el).onclick = () => X.cetakJadual(tj, `Penampan ${pn}%`, lajur, isiB(), 'JUMLAH: ' + rm(jum()), meta);
  $('#bX', el).onclick = () => X.excelLap({ jenis: 'bajet-' + st.bTahun, tajuk: tj, subtajuk: `Penampan ${pn}%`, lajur: meta, baris: isiB(), kaki: 'JUMLAH: ' + rm(jum()) });
  if (u) $('#bS', el).onclick = (e) => sibuk(e.currentTarget, async () => {
    // item di luar penapis kategori dikekalkan daripada bajet tersimpan
    const luar = ada ? ada.baris.filter((b) => !L.some((x) => x.s.kod === b.kod)) : [];
    try { const r = await api('inventori.bajetSimpan', { tahun: st.bTahun, penampan: pn, baris: [...L.map((x) => ({ kod: x.s.kod, qty: x.qty, unit: x.i.unitPesan, isi: x.i.isiPesan, harga: x.i.harga })), ...luar] }); st.bUbah = {}; st.bPenampan = null; toast(`Bajet ${st.bTahun} disimpan`, 'ok'); guna(r); } catch (err) { ralat(err); }
  });
}

/* ============================ 6. Harga & pembekal ============================ */
function vMaklumat(el) {
  const u = B.boleh.urus, tanpa = X.D.items.filter((s) => s.aktif && X.dlmKat(s) && B.info[s.kod].harga == null).length;
  el.innerHTML = `<div class="row inv-alat">${cariHTML('Cari item atau pembekal')}${u ? `<button class="btn" id="blN">${ic('plus')} Pembekal baharu</button>` : ''}</div>${tanpa ? `<p class="small muted" style="margin:0 0 10px">${tanpa} item belum ada harga.</p>` : ''}<div id="blO"></div>`;
  const isi = () => {
    const L = X.D.items.filter((s) => s.aktif && X.dlmKat(s) && cocok(s.desk, s.kod, B.info[s.kod].pembekal)).sort((a, b) => a.desk.localeCompare(b.desk)), Pb = B.pembekal.filter((p) => cocok(p.nama));
    $('#blO', el).innerHTML = `<div class="card scroll-x"><table class="tbl tbl-kad bl-t"><thead><tr><th>Item</th><th>Pembekal</th><th>Unit pesan</th><th>MOQ</th><th style="text-align:right">Harga</th><th></th></tr></thead><tbody>${L.map((s) => { const i = B.info[s.kod]; return `<tr><td class="bl-i"><b>${esc(s.desk)}</b><small class="muted">${esc(s.kod)}</small></td><td data-l="Pembekal">${esc(i.pembekal || '—')}</td><td data-l="Unit pesan">${esc(i.unitPesan)}${i.isiPesan > 1 ? ` <small class="muted">${i.isiPesan} ${esc(s.unit)}</small>` : ''}</td><td data-l="MOQ">${i.moq}</td><td data-l="Harga" style="text-align:right">${i.harga == null ? '<span class="muted">Belum diisi</span>' : rm(i.harga)}</td>
        <td class="tk-aksi" style="text-align:right">${u ? `<button class="btn ghost icon" data-info="${esc(s.kod)}" aria-label="Ubah ${esc(s.desk)}">${ic('edit')}</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Tiada item sepadan.</td></tr>'}</tbody></table></div>
      <h2 class="sec">Pembekal</h2>${Pb.length ? `<div class="card scroll-x"><table class="tbl tbl-kad bl-t"><thead><tr><th>Nama</th><th>Tempoh hantar</th><th>Hubungi</th><th></th></tr></thead><tbody>${Pb.map((p) => `<tr><td class="bl-i"><b>${esc(p.nama)}</b>${p.catatan ? `<small class="muted">${esc(p.catatan)}</small>` : ''}</td><td data-l="Tempoh hantar">${p.minggu == null ? `<span class="muted">${B.tetapan.minggu} minggu (lalai)</span>` : p.minggu + ' minggu'}</td><td data-l="Hubungi">${esc([p.telefon, p.emel].filter(Boolean).join(' · ') || '—')}</td><td class="tk-aksi" style="text-align:right">${u ? `<button class="btn ghost icon" data-pb="${esc(p.nama)}" aria-label="Ubah ${esc(p.nama)}">${ic('edit')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : kosong('Belum ada pembekal.')}`;
    $$('[data-info]', el).forEach((b) => (b.onclick = () => borangInfo(b.dataset.info)));
    $$('[data-pb]', el).forEach((b) => (b.onclick = () => borangPembekal(B.pembekal.find((p) => p.nama === b.dataset.pb))));
  };
  isi(); ikatCari(el, isi);
  if (u) $('#blN', el).onclick = () => borangPembekal(null);
}
function borangInfo(kod) {
  const s = itemOf(kod), i = B.info[kod];
  const d = dialog({ tajuk: 'Harga & pembekal', badge: s.desk, badan: `<form id="fI" autocomplete="off"><label class="field"><span>Pembekal</span><input class="in" name="pembekal" list="dlPb" maxlength="120" value="${esc(i.pembekal)}"><datalist id="dlPb">${B.pembekal.map((p) => `<option value="${esc(p.nama)}">`).join('')}</datalist></label>
      <div class="bl-2"><label class="field"><span>Unit pesan *</span><input class="in" name="unitPesan" maxlength="30" value="${esc(i.unitPesan)}" placeholder="cth box"></label><label class="field"><span>Isi seunit pesan (${esc(s.unit)}) *</span><input class="in" name="isiPesan" type="number" min="1" step="1" value="${i.isiPesan}"></label>
      <label class="field"><span>Harga seunit pesan (RM)</span><input class="in" name="harga" inputmode="decimal" value="${i.harga == null ? '' : i.harga}"><small id="hS"></small></label><label class="field"><span>MOQ (unit pesan)</span><input class="in" name="moq" type="number" min="1" step="1" value="${i.moq}"></label></div>
      <label class="field"><span>Pembungkusan (untuk teks eP)</span><input class="in" name="bungkus" maxlength="120" value="${esc(i.bungkus)}" placeholder="cth 100 pcs/box"></label></form>${s.isiPek > 1 ? `<p class="small muted" style="margin:0">Dalam stor: 1 ${esc(s.unitPek)} = ${s.isiPek} ${esc(s.unit)}.</p>` : ''}`,
    kaki: '<button class="btn" data-tutup>Batal</button><button class="btn pri" data-ok>Simpan</button>' });
  const f = $('#fI', d), kira = () => { const h = Number(f.harga.value.replace(/[, ]/g, '')), n = Number(f.isiPesan.value); $('#hS', d).textContent = h > 0 && n > 1 ? `= RM ${(h / n).toFixed(4).replace(/0{1,2}$/, '')} setiap ${s.unit}` : ''; };
  f.harga.oninput = f.isiPesan.oninput = kira; kira();
  $('[data-ok]', d).onclick = (e) => sibuk(e.currentTarget, async () => {
    try { const r = await api('inventori.beliSimpan', { kod, pembekal: f.pembekal.value.trim(), harga: f.harga.value, unitPesan: f.unitPesan.value.trim(), isiPesan: f.isiPesan.value, moq: f.moq.value, bungkus: f.bungkus.value.trim(), tajuk: i.tajuk, spek: i.spek }); d.close(); toast('Disimpan', 'ok'); guna(r); } catch (err) { ralat(err); }
  });
}
function borangPembekal(p) {
  const d = dialog({ tajuk: p ? 'Ubah pembekal' : 'Pembekal baharu', saiz: 'sm', badan: `<form id="fB" autocomplete="off"><label class="field"><span>Nama *</span><input class="in" name="nama" maxlength="120" value="${esc(p ? p.nama : '')}" ${p ? 'readonly' : ''}></label>
      <label class="field"><span>Tempoh hantar (minggu)</span><input class="in" name="minggu" type="number" min="0" max="104" value="${p && p.minggu != null ? p.minggu : ''}" placeholder="${B.tetapan.minggu} (lalai)"><small>Dari tarikh pesanan hingga barang sampai. Digunakan untuk mengira bila perlu memesan.</small></label>
      <label class="field"><span>Telefon</span><input class="in" name="telefon" maxlength="60" value="${esc(p ? p.telefon : '')}"></label><label class="field"><span>Emel</span><input class="in" name="emel" type="email" maxlength="120" value="${esc(p ? p.emel : '')}"></label><label class="field"><span>Catatan</span><input class="in" name="catatan" maxlength="300" value="${esc(p ? p.catatan : '')}"></label></form>`,
    kaki: '<button class="btn" data-tutup>Batal</button><button class="btn pri" data-ok>Simpan</button>' });
  const f = $('#fB', d); if (!p) f.nama.focus();
  $('[data-ok]', d).onclick = (e) => sibuk(e.currentTarget, async () => {
    try { const r = await api('inventori.pembekalSimpan', { nama: f.nama.value.trim(), minggu: f.minggu.value, telefon: f.telefon.value.trim(), emel: f.emel.value.trim(), catatan: f.catatan.value.trim() }); d.close(); toast('Pembekal disimpan', 'ok'); guna(r); } catch (err) { ralat(err); }
  });
}
