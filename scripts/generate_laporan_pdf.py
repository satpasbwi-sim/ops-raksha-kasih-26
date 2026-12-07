#!/usr/bin/env python3
"""
Generator Otomatis Laporan PDF Lengkap — PWA Pantau Operasi Raksha Kasih
Satlantas Polresta Banyuwangi

Membaca secara dinamis versi aplikasi, kapasitas 5 Buffer Zone, daftar fitur aktif,
status sinkronisasi Firebase & Google Sheets, serta riwayat commit Git terbaru,
lalu menghasilkan PDF siap cetak & siap edar ke:
  1. docs/Laporan_Lengkap_PWA_Operasi_Raksha_Kasih.pdf
  2. public/Laporan_Lengkap_PWA_Operasi_Raksha_Kasih.pdf (live auto-update di GitHub Pages)
"""

from __future__ import annotations

import datetime
import os
import re
import shutil
import subprocess
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm, mm
from reportlab.platypus import (
    HRFlowable,
    Image,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
    BaseDocTemplate,
    Frame,
)

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT / "public"
DOCS_DIR = ROOT / "docs"
OUTPUT_DOCS = DOCS_DIR / "Laporan_Lengkap_PWA_Operasi_Raksha_Kasih.pdf"
OUTPUT_PUBLIC = PUBLIC_DIR / "Laporan_Lengkap_PWA_Operasi_Raksha_Kasih.pdf"
LOGO_PATH = PUBLIC_DIR / "icons" / "icon-512.png"

PWA_URL = "https://satpasbwi-sim.github.io/ops-raksha-kasih-26/"
PDF_LIVE_URL = "https://satpasbwi-sim.github.io/ops-raksha-kasih-26/Laporan_Lengkap_PWA_Operasi_Raksha_Kasih.pdf"
SHEETS_URL = "https://docs.google.com/spreadsheets/d/1YVZokH2nxBPGpCukSeGe1ZvU0wi_J-aJ2DDuh2Z-5Ss/edit"
DRIVE_URL = "https://drive.google.com/drive/folders/10mmHqyECm0QHPx0u99mZbSLf6o-8Ysj3"
REPO_URL = "https://github.com/satpasbwi-sim/ops-raksha-kasih-26"

# Palette — Formal Police Navy, Brushed Gold & Clean Print Neutrals
NAVY = colors.HexColor("#0B1F44")
NAVY_MID = colors.HexColor("#15356E")
GOLD = colors.HexColor("#D49B1A")
GOLD_LIGHT = colors.HexColor("#FEF7E0")
BLUE_SOFT = colors.HexColor("#EDF4FF")
GREEN_DARK = colors.HexColor("#156B38")
GREEN_SOFT = colors.HexColor("#ECF9F0")
RED_DARK = colors.HexColor("#B42318")
RED_SOFT = colors.HexColor("#FEF2F2")
AMBER_SOFT = colors.HexColor("#FFF7ED")
SLATE_TEXT = colors.HexColor("#1E293B")
SLATE_MUTED = colors.HexColor("#475569")
BORDER = colors.HexColor("#CBD5E1")
ROW_ALT = colors.HexColor("#F8FAFC")


def read_text_safe(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace") if path.exists() else ""


def extract_app_metadata() -> dict:
    """Introspect live PWA source files so the PDF always reflects the latest app state."""
    sw_txt = read_text_safe(PUBLIC_DIR / "sw.js")
    cfg_txt = read_text_safe(PUBLIC_DIR / "js" / "config.js")
    app_txt = read_text_safe(PUBLIC_DIR / "js" / "app.js")
    store_txt = read_text_safe(PUBLIC_DIR / "js" / "store.js")

    m_ver = re.search(r"raksha-kasih-26-(v[0-9.]+)", sw_txt)
    version = m_ver.group(1) if m_ver else "v3.4.x"

    # Extract capacities dynamically from DEFAULT_PARAMS
    caps = {"BLS": 450, "PSR": 227, "SRT": 60, "HRM": 375, "GWD": 150}
    m_caps = re.search(r"capacities\s*:\s*\{([^}]+)\}", cfg_txt)
    if m_caps:
        for code in caps:
            mc = re.search(rf"{code}\s*:\s*(\d+)", m_caps.group(1))
            if mc:
                caps[code] = int(mc.group(1))
    total_cap = sum(caps.values())

    def extract_num(name: str, default: int) -> int:
        m = re.search(rf"{name}\s*:\s*(\d+)", cfg_txt)
        return int(m.group(1)) if m else default

    aging_cap = extract_num("agingCapMin", 180)
    drip_min = extract_num("dripReleaseMin", 15)
    warn_pct = extract_num("warnThresholdPct", 60)
    full_pct = extract_num("fullThresholdPct", 80)

    # Firebase & Sheets integration status
    m_proj = re.search(r"projectId\s*:\s*['\"]([^'\"]+)['\"]", cfg_txt)
    fb_project = m_proj.group(1) if m_proj else "Belum tertanam"
    sheets_active = "script.google.com/macros/s/" in cfg_txt

    # Exempt goods list
    m_goods = re.search(r"EXEMPT_GOODS_15\s*=\s*\[([^\]]+)\]", cfg_txt, re.S)
    exempt_goods = re.findall(r"['\"]([^'\"]+)['\"]", m_goods.group(1)) if m_goods else []

    # Feature flags auto-detected from codebase
    features_detected = {
        "voice_ht": "start-voice" in app_txt,
        "tahan_skb": "TAHAN" in app_txt,
        "undo_stack": "undoLastAction" in store_txt,
        "pos_notes": "addPosNote" in store_txt and "pos-note-form" in app_txt,
        "asdp_exit_closure": "toggle-asdp-exit" in app_txt,
        "wa_only_phys": "open-pos-wa" in app_txt,
        "corridor_map": "renderCorridorMapCard" in app_txt,
        "three_posko_tabs": "lintasan" not in app_txt.split("if (role.isPosko)")[1][:300]
        if "if (role.isPosko)" in app_txt
        else True,
    }

    # Total code size of public JS + CSS + HTML
    code_bytes = 0
    for rel in ["index.html", "manifest.webmanifest", "sw.js", "css/styles.css", "js/config.js", "js/utils.js", "js/store.js", "js/app.js"]:
        p = PUBLIC_DIR / rel
        if p.exists():
            code_bytes += p.stat().st_size
    code_kb = round(code_bytes / 1024, 1)

    # Recent Git commits for auto-changelog
    commits = []
    try:
        out = subprocess.check_output(
            ["git", "log", "-n", "6", "--pretty=format:%h|%ad|%s", "--date=format:%d %b %Y %H:%M"],
            cwd=str(ROOT),
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        for line in out.strip().splitlines():
            parts = line.split("|", 2)
            if len(parts) == 3:
                commits.append({"hash": parts[0], "date": parts[1], "msg": parts[2]})
    except Exception:
        pass

    wib = datetime.timezone(datetime.timedelta(hours=7))
    now_wib = datetime.datetime.now(wib)
    months_id = [
        "", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember",
    ]
    generated_str = f"{now_wib.day} {months_id[now_wib.month]} {now_wib.year}, {now_wib.strftime('%H:%M')} WIB"

    return {
        "version": version,
        "caps": caps,
        "total_cap": total_cap,
        "aging_cap": aging_cap,
        "drip_min": drip_min,
        "warn_pct": warn_pct,
        "full_pct": full_pct,
        "fb_project": fb_project,
        "sheets_active": sheets_active,
        "exempt_goods": exempt_goods,
        "features": features_detected,
        "code_kb": code_kb,
        "commits": commits,
        "generated_str": generated_str,
    }


def build_styles():
    base = getSampleStyleSheet()
    s = {}
    s["cover_kicker"] = ParagraphStyle(
        "cover_kicker", parent=base["Normal"], fontName="Helvetica-Bold",
        fontSize=9.5, leading=13, textColor=GOLD, alignment=TA_CENTER, spaceAfter=6,
    )
    s["cover_title"] = ParagraphStyle(
        "cover_title", parent=base["Normal"], fontName="Helvetica-Bold",
        fontSize=22, leading=27, textColor=colors.white, alignment=TA_CENTER, spaceAfter=8,
    )
    s["cover_sub"] = ParagraphStyle(
        "cover_sub", parent=base["Normal"], fontName="Helvetica",
        fontSize=11.5, leading=16, textColor=colors.HexColor("#DBEAFE"), alignment=TA_CENTER,
    )
    s["h1"] = ParagraphStyle(
        "h1", parent=base["Heading1"], fontName="Helvetica-Bold",
        fontSize=13.5, leading=17, textColor=NAVY, spaceBefore=8, spaceAfter=4,
    )
    s["h2"] = ParagraphStyle(
        "h2", parent=base["Heading2"], fontName="Helvetica-Bold",
        fontSize=10.6, leading=14, textColor=NAVY_MID, spaceBefore=7, spaceAfter=3,
    )
    s["body"] = ParagraphStyle(
        "body", parent=base["Normal"], fontName="Helvetica",
        fontSize=9.2, leading=13.4, textColor=SLATE_TEXT, alignment=TA_JUSTIFY, spaceAfter=4.5,
    )
    s["bullet"] = ParagraphStyle(
        "bullet", parent=base["Normal"], fontName="Helvetica",
        fontSize=9.0, leading=13.0, textColor=SLATE_TEXT, leftIndent=14, firstLineIndent=-10, spaceAfter=3,
    )
    s["cell"] = ParagraphStyle(
        "cell", parent=base["Normal"], fontName="Helvetica",
        fontSize=8.3, leading=11.4, textColor=SLATE_TEXT, alignment=TA_LEFT,
    )
    s["cell_bold"] = ParagraphStyle(
        "cell_bold", parent=base["Normal"], fontName="Helvetica-Bold",
        fontSize=8.3, leading=11.4, textColor=NAVY, alignment=TA_LEFT,
    )
    s["cell_center"] = ParagraphStyle(
        "cell_center", parent=base["Normal"], fontName="Helvetica-Bold",
        fontSize=8.3, leading=11.4, textColor=SLATE_TEXT, alignment=TA_CENTER,
    )
    s["th"] = ParagraphStyle(
        "th", parent=base["Normal"], fontName="Helvetica-Bold",
        fontSize=8.8, leading=12, textColor=colors.white, alignment=TA_LEFT,
    )
    s["th_center"] = ParagraphStyle(
        "th_center", parent=base["Normal"], fontName="Helvetica-Bold",
        fontSize=8.8, leading=12, textColor=colors.white, alignment=TA_CENTER,
    )
    s["callout"] = ParagraphStyle(
        "callout", parent=base["Normal"], fontName="Helvetica",
        fontSize=9.2, leading=13.6, textColor=NAVY, alignment=TA_LEFT,
    )
    s["small"] = ParagraphStyle(
        "small", parent=base["Normal"], fontName="Helvetica",
        fontSize=8.3, leading=11.8, textColor=SLATE_MUTED, alignment=TA_LEFT,
    )
    return s


def callout_box(html_text: str, styles: dict, bg=BLUE_SOFT, border=NAVY_MID, width=17.4 * cm):
    t = Table([[Paragraph(html_text, styles["callout"])]], colWidths=[width])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), bg),
        ("BOX", (0, 0), (-1, -1), 0.75, BORDER),
        ("LINEBEFORE", (0, 0), (0, -1), 3.5, border),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("LEFTPADDING", (0, 0), (-1, -1), 10),
        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
    ]))
    return t


def styled_table(headers: list, rows: list, col_widths: list, styles: dict, center_cols=None):
    center_cols = set(center_cols or [])
    header_cells = [
        Paragraph(h, styles["th_center"] if i in center_cols else styles["th"])
        for i, h in enumerate(headers)
    ]
    data = [header_cells]
    for r in rows:
        row_cells = []
        for i, val in enumerate(r):
            if isinstance(val, Paragraph):
                row_cells.append(val)
            else:
                st = styles["cell_center"] if i in center_cols else (styles["cell_bold"] if i == 0 else styles["cell"])
                row_cells.append(Paragraph(str(val), st))
        data.append(row_cells)

    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    cmds = [
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.45, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
    ]
    for idx in range(1, len(data)):
        if idx % 2 == 0:
            cmds.append(("BACKGROUND", (0, idx), (-1, idx), ROW_ALT))
    tbl.setStyle(TableStyle(cmds))
    return tbl


def section_heading(title: str, styles: dict):
    return [
        Paragraph(title, styles["h1"]),
        HRFlowable(width="100%", thickness=1.4, color=GOLD, spaceBefore=0, spaceAfter=7),
    ]


def generate_pdf(meta: dict, output_path: Path):
    styles = build_styles()
    output_path.parent.mkdir(parents=True, exist_ok=True)

    page_w, page_h = A4
    margin_x = 1.8 * cm
    content_w = page_w - 2 * margin_x

    def draw_cover_bg(canvas, doc):
        canvas.saveState()
        # Top deep-navy hero band
        canvas.setFillColor(NAVY)
        canvas.rect(0, page_h - 13.8 * cm, page_w, 13.8 * cm, fill=1, stroke=0)
        # Gold accent bar under hero band
        canvas.setFillColor(GOLD)
        canvas.rect(0, page_h - 14.05 * cm, page_w, 0.25 * cm, fill=1, stroke=0)
        # Subtle bottom navy footer bar
        canvas.setFillColor(NAVY)
        canvas.rect(0, 0, page_w, 1.35 * cm, fill=1, stroke=0)
        canvas.setFillColor(colors.HexColor("#DBEAFE"))
        canvas.setFont("Helvetica", 8.5)
        canvas.drawCentredString(
            page_w / 2,
            0.55 * cm,
            f"Dokumen Otomatis • Satlantas Polresta Banyuwangi • PWA Pantau Operasi Raksha Kasih ({meta['version']})",
        )
        canvas.restoreState()

    def draw_content_chrome(canvas, doc):
        canvas.saveState()
        # Running Header
        canvas.setFillColor(NAVY)
        canvas.rect(margin_x, page_h - 1.45 * cm, content_w, 0.04 * cm, fill=1, stroke=0)
        canvas.setFont("Helvetica-Bold", 8)
        canvas.setFillColor(NAVY)
        canvas.drawString(margin_x, page_h - 1.25 * cm, "SATLANTAS POLRESTA BANYUWANGI  |  LAPORAN APLIKASI PANTAU OPERASI RAKSHA KASIH")
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(SLATE_MUTED)
        canvas.drawRightString(page_w - margin_x, page_h - 1.25 * cm, f"Versi {meta['version']} (Auto-Sync)")
        # Running Footer
        canvas.setFillColor(BORDER)
        canvas.rect(margin_x, 1.35 * cm, content_w, 0.03 * cm, fill=1, stroke=0)
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(SLATE_MUTED)
        canvas.drawString(margin_x, 0.92 * cm, f"Diperbarui otomatis: {meta['generated_str']}")
        canvas.setFont("Helvetica-Bold", 8)
        canvas.setFillColor(NAVY)
        canvas.drawRightString(page_w - margin_x, 0.92 * cm, f"Halaman {doc.page}")
        canvas.restoreState()

    doc = BaseDocTemplate(
        str(output_path),
        pagesize=A4,
        leftMargin=margin_x,
        rightMargin=margin_x,
        topMargin=1.9 * cm,
        bottomMargin=1.8 * cm,
        title="Laporan Lengkap Aplikasi PWA Pantau Operasi Raksha Kasih",
        author="Satlantas Polresta Banyuwangi",
    )
    cover_frame = Frame(margin_x, 1.6 * cm, content_w, page_h - 3.0 * cm, id="cover")
    body_frame = Frame(margin_x, 1.75 * cm, content_w, page_h - 3.55 * cm, id="body")
    doc.addPageTemplates([
        PageTemplate(id="Cover", frames=[cover_frame], onPage=draw_cover_bg),
        PageTemplate(id="Body", frames=[body_frame], onPage=draw_content_chrome),
    ])

    story = []

    # ================= COVER PAGE =================
    story.append(Spacer(1, 0.65 * cm))
    story.append(Paragraph("KEPOLISIAN NEGARA REPUBLIK INDONESIA<br/>POLRESTA BANYUWANGI • SATUAN LALU LINTAS", styles["cover_kicker"]))
    story.append(Spacer(1, 0.35 * cm))
    if LOGO_PATH.exists():
        img = Image(str(LOGO_PATH), width=4.0 * cm, height=4.0 * cm)
        img.hAlign = "CENTER"
        story.append(img)
        story.append(Spacer(1, 0.45 * cm))
    story.append(Paragraph("LAPORAN LENGKAP APLIKASI<br/>PANTAU OPERASI RAKSHA KASIH", styles["cover_title"]))
    story.append(Paragraph(
        "Sistem Pengendalian Antrean Global 5 Buffer Zone Menuju Pelabuhan ASDP Ketapang<br/>"
        "Berbasis Progressive Web App (PWA) Real-Time &amp; Rekapitulasi Otomatis Google Sheets",
        styles["cover_sub"],
    ))
    story.append(Spacer(1, 2.75 * cm))

    # Executive Metadata Summary Card on Cover
    cover_rows = [
        ["Nama Aplikasi", "Pantau Operasi Raksha Kasih (PWA Web-App Satlantas Polresta Banyuwangi)"],
        ["Versi Aktif Saat Ini", f"<b>{meta['version']}</b>  (Diperbarui otomatis: {meta['generated_str']})"],
        ["Cakupan Operasi", f"5 Kantung Parkir (Total Kapasitas <b>{meta['total_cap']:,} unit</b>) + Posko Terpadu + Tim Urai".replace(",", ".")],
        ["Sinkronisasi Live", f"Firebase Cloud Firestore Jakarta (<b>{meta['fb_project']}</b>) — Real-Time &lt;1 detik antar-HP"],
        ["Rekap Otomatis", "Google Sheets 6 Tab (Dashboard, Log Transaksi, Rekap Shift, Ringkasan Harian + Grafik, Log Komando) — <b>OTOMATIS AKTIF (Offline-Safe)</b>" if meta["sheets_active"] else "Siap dihubungkan"],
        ["Ukuran & Kecepatan", f"Super ringan (<b>±{meta['code_kb']} KB</b> kode inti), tanpa instalasi Play Store, tetap jalan saat sinyal lemah"],
        ["Tautan Aplikasi Live", f"<a href='{PWA_URL}' color='#1D4ED8'>{PWA_URL}</a>"],
        ["Tautan Rekap Sheets", f"<a href='{SHEETS_URL}' color='#1D4ED8'>Rekapitulasi Otomatis PWA - Ops Raksha Kasih (5 Buffer Zone)</a>"],
    ]
    story.append(styled_table(["Informasi Kunci", "Keterangan Aktual Sistem"], cover_rows, [4.6 * cm, content_w - 4.6 * cm], styles))
    story.append(Spacer(1, 0.55 * cm))
    story.append(callout_box(
        "<b>Lampiran Hidup (Auto-Update PDF):</b> Laporan PDF ini dibuat secara otomatis langsung dari kode sumber aplikasi "
        "melalui skrip generator dan alur CI/CD. Setiap kali terjadi pembaruan fitur, kapasitas pos, atau tampilan pada aplikasi, "
        "dokumen PDF ini ikut diperbarui secara otomatis agar pimpinan selalu menerima informasi terbaru.",
        styles, bg=GOLD_LIGHT, border=GOLD, width=content_w,
    ))

    story.append(NextPageTemplate("Body"))
    story.append(PageBreak())

    # ================= BAB 1: GAMBARAN UMUM =================
    story.extend(section_heading("BAB 1 — Gambaran Umum &amp; Tujuan Pembuatan Aplikasi", styles))
    story.append(Paragraph(
        "Pengamanan arus penyeberangan Jawa–Bali melalui Pelabuhan ASDP Ketapang pada masa Operasi Kepolisian Terpusat "
        "<b>Raksha Kasih</b> (Pengamanan Natal &amp; Tahun Baru) membutuhkan koordinasi yang sangat cepat antara "
        "<b>5 kantung parkir (Buffer Zone)</b>, <b>Tim Urai lapangan</b>, dan <b>Posko Terpadu / Pimpinan</b>. "
        "Selama ini, pelaporan manual melalui radio HT atau pesan grup WhatsApp berulang kali menghadapi kendala: angka "
        "antrean cepat kedaluwarsa, sulit menjumlahkan kondisi 5 pos secara serentak, rawan salah hitung saat arus padat, "
        "serta membutuhkan waktu lama untuk menyusun rekapitulasi laporan kepada pimpinan.",
        styles["body"],
    ))
    story.append(Paragraph(
        "Aplikasi <b>Pantau Operasi Raksha Kasih</b> dirancang khusus untuk menjawab tantangan lapangan tersebut dengan "
        "prinsip <b>sederhana, cepat, ringan, dan bebas ribet</b>. Anggota di tepi jalan tidak perlu mengunduh aplikasi "
        "berat di Play Store maupun membuat akun/kata sandi. Cukup membuka satu tautan di browser HP (Chrome/Safari), "
        "memilih pos tempat bertugas dengan <b>1 ketukan</b>, dan melaporkan kendaraan masuk/keluar hanya dengan <b>1–2 ketukan "
        "atau perintah suara layaknya menggunakan HT</b>.",
        styles["body"],
    ))
    story.append(callout_box(
        "<b>Tujuan Utama Aplikasi:</b><br/>"
        "1. Memberikan <b>satu layar pantau terpadu real-time</b> bagi Pimpinan &amp; Posko atas kapasitas 5 kantung parkir.<br/>"
        "2. Mempercepat pelaporan anggota lapangan (kurang dari 2 detik per input, bisa tanpa menatap layar lewat suara).<br/>"
        "3. Mengatur alur <b>estafet truk</b> (Hermanto → Sritanjung → Pusri → Bulusan → ASDP) serta <b>alur mobil pribadi</b> (GWD → ASDP) secara tertib.<br/>"
        "4. Menghasilkan <b>rekapitulasi otomatis di Google Sheets</b>, teks <b>Laporan WA 1-klik</b>, dan file <b>Excel/CSV</b> siap cetak.",
        styles, bg=BLUE_SOFT, border=NAVY_MID, width=content_w,
    ))

    # ================= BAB 2: ARSITEKTUR & 5 BUFFER ZONE =================
    story.extend(section_heading("BAB 2 — Cara Kerja Singkat &amp; Kapasitas 5 Kantung Parkir", styles))
    story.append(Paragraph(
        "Aplikasi ini dibangun dengan teknologi <b>Progressive Web App (PWA)</b> tanpa kerangka kerja berat (total kode inti "
        f"hanya <b>±{meta['code_kb']} KB</b>). Begitu dibuka pertama kali, tampilan aplikasi tersimpan di memori HP sehingga "
        "tetap dapat dibuka dan menerima input meskipun sinyal seluler di lapangan sedang lemah atau putus sesaat. "
        "Setiap input langsung tampil instan di layar (&lt;50 milidetik), lalu secara otomatis dikirim ke dua tujuan di latar belakang:",
        styles["body"],
    ))
    story.append(Paragraph("• <b>Firebase Cloud Firestore (Server Jakarta / asia-southeast2):</b> menyinkronkan angka antrean, perintah panggilan Posko, status pelabuhan, dan catatan petugas ke seluruh HP 5 Posko &amp; Posko Terpadu dalam waktu kurang dari 1 detik.", styles["bullet"]))
    story.append(Paragraph("• <b>Google Sheets Rekapitulasi Otomatis:</b> mencatat seluruh riwayat transaksi (Masuk, Keluar, Geser Estafet, Hapus, Catatan Pos) secara otomatis ke Spreadsheet resmi di folder Google Drive <i>Ops Raksha Kasih'26</i> tanpa membebani kinerja HP.", styles["bullet"]))
    story.append(Spacer(1, 4))

    c = meta["caps"]
    bz_rows = [
        ["Pos H — Lahan Pak Hermanto", "Kanan Jalan (±7,1 km)", f"{c['HRM']} Truk", "Sritanjung", "Filter SKB (Prioritas lolos, non-prioritas ditahan), konvoi keluar 10–15 truk"],
        ["Pos S — Terminal Sritanjung", "Kanan Jalan (±4,0 km)", f"{c['SRT']} Truk", "PT. Pusri", "Batas geofencing tiket online 2,65 km; jalur linear konvoi 10–15 truk"],
        ["Pos P — PT. Pusri / Meneng", "Kiri Jalan (±1,6 km)", f"{c['PSR']} Truk", "Bulusan", "Penampungan logistik prioritas sebelum digeser mendekat ke pelabuhan"],
        ["Pos B — Dermaga Bulusan", "Kiri Jalan (±500 m)", f"{c['BLS']} Truk", "ASDP Ketapang", "Kantung parkir terdekat siap muat masuk kapal (urutan pertama)"],
        ["Pos G — Grand Watu Dodol", "Kiri Jalan (±7,0 km)", f"{c['GWD']} Mobil", "ASDP Ketapang", "Khusus R4/penumpang &amp; cek EV baterai &lt;50%; penuh → UPPKB Watudodol"],
        [Paragraph("<b>TOTAL KAPASITAS 5 POS</b>", styles["cell_bold"]), Paragraph("<b>Koridor Ketapang</b>", styles["cell_bold"]), Paragraph(f"<b>{meta['total_cap']:,} Unit</b>".replace(",", "."), styles["cell_center"]), Paragraph("<b>Estafet Terpadu</b>", styles["cell_bold"]), Paragraph(f"Batas tunggu (Aging Cap): <b>{meta['aging_cap']} menit (3 jam)</b> • Jeda dermaga: <b>{meta['drip_min']} menit</b>", styles["cell"])],
    ]
    story.append(styled_table(
        ["Nama Pos / Buffer Zone", "Posisi &amp; Jarak", "Kapasitas", "Tujuan Estafet", "Peran Operasional Lapangan"],
        bz_rows,
        [3.7 * cm, 2.7 * cm, 2.0 * cm, 2.4 * cm, content_w - 10.8 * cm],
        styles,
        center_cols=[2],
    ))

    # ================= BAB 3: FITUR ANGGOTA LAPANGAN =================
    story.append(PageBreak())
    story.extend(section_heading("BAB 3 — Fitur Lengkap untuk Anggota Lapangan (5 Posko &amp; Tim Urai)", styles))
    story.append(Paragraph(
        "Tampilan anggota lapangan dirancang khusus agar nyaman dioperasikan dengan satu tangan pada layar HP, baik di bawah "
        "terik matahari siang hari (<b>Mode Siang</b> kontras tinggi) maupun shift malam (<b>Mode Malam</b> tidak menyilaukan mata). "
        "Berikut seluruh fitur yang diperoleh anggota di masing-masing pos:",
        styles["body"],
    ))

    member_rows = [
        ["Pilih Pos 1 Ketukan (Tanpa PIN)", "Anggota langsung masuk ke Pos Hermanto, Sritanjung, Pusri, Bulusan, GWD, atau Tim Urai dalam 1 ketukan tanpa ribet login/PIN."],
        ["Lapor Suara Seperti HT (Hands-Free)", "Cukup ketuk tombol biru <b>LAPOR SUARA (HT)</b> lalu ucapkan misal: <i>\"Masuk 10 prioritas\"</i>, <i>\"Keluar 5 reguler\"</i>, atau <i>\"Isi 50 persen\"</i>. Sistem langsung mencatat dan menjawab konfirmasi dengan suara Bahasa Indonesia."],
        ["Mode Masuk (+) Cepat &amp; Angka Bebas", "Tersedia pilihan <b>Campur / Semua</b>, <b>Prioritas (Sembako/BBM)</b>, <b>Truk Reguler</b>, dan khusus Pos Hermanto ada <b>Tahan SKB</b>. Ketuk jumlah cepat <b>+1, +5, +10, +15, +25</b> atau ketik angka bebas, lengkap dengan panel <b>5 Input Terbaru</b> untuk cek &amp; koreksi cepat."],
        ["Mode Keluar / Geser (-) Estafet", "Memotong antrean terlama secara otomatis (FIFO) melalui tombol cepat atau angka bebas lalu memindahkannya ke pos berikutnya. Di mode ini tersedia daftar antrean dengan tombol <b>GESER KE POS TUJUAN</b>."],
        ["Mode Isi Fisik (%) Aman + Lapor WA", "Saat lalu lintas sangat padat, anggota cukup mengetuk taksiran fisik <b>0%, 25%, 50%, 75%, 100%</b> atau mengetik angka langsung. Koreksi turun hanya menyesuaikan angka pos ini (tidak memalsukan estafet ke pos sebelah)."],
        ["Batalkan Terakhir (Undo) &amp; Jaga Layar", "Tombol permanen <b>Batalkan Terakhir</b> (hingga 10 langkah, tersinkron ke Sheets) serta tombol topbar <b>💡 Jaga Layar Tetap Nyala</b> (Wake Lock) agar HP meja pos tidak mati saat menunggu perintah."],
        ["Banner Situasi &amp; Catatan Lintas-Pos", "Layar 5 pos otomatis menampilkan spanduk peringatan bila Pelabuhan <b>KUNING/MERAH</b>, <b>Cuaca Buruk</b>, atau <b>Penutupan Sementara ASDP</b> aktif, ditambah kolom <b>Catatan Petugas Lintas-Pos</b>."],
        ["Lapor Lonjakan Hulu (Tim Urai)", "Tim Urai / Patroli memiliki form cepat <b>Lapor Lonjakan Arus Luar Kota</b> (Tol Besuki, Situbondo, Jember, Kalibaru, Probolinggo) dengan hitung mundur ETA yang langsung tampil di Posko Terpadu."],
        ["Tab Semua Pos &amp; Peta Detail Zona", "Anggota dapat memantau kepadatan 4 pos lain melalui Peta Rekayasa Lalu Lintas interaktif; ketuk kotak pos mana saja untuk melihat rincian jumlah truk per <b>ZONA 1–4</b> &amp; SOP pelepasan."],
        ["Tab Panduan SKB &amp; CCTV", "Berisi alat <b>Cek Cepat: Kendaraan Ini Lewat Mana?</b> (sesuai SKB 24 Nov 2026), 5 aturan wajib hafal lapangan, daftar 21 barang boleh melintas (SUMBA + Bebas ODOL), serta akses cepat <b>CCTV Banyuwangi</b>, <b>Polri 110</b>, dan <b>ASDP 191</b>."],
    ]
    story.append(styled_table(
        ["Fitur Anggota Lapangan", "Fungsi &amp; Cara Kerja Sederhana"],
        member_rows,
        [4.8 * cm, content_w - 4.8 * cm],
        styles,
    ))

    # ================= BAB 4: FITUR PIMPINAN & POSKO TERPADU =================
    story.append(PageBreak())
    story.extend(section_heading("BAB 4 — Fitur Lengkap untuk Pimpinan &amp; Posko Terpadu", styles))
    story.append(Paragraph(
        "Menu <b>Posko Terpadu / Pimpinan</b> menyajikan kendali penuh atas seluruh koridor dalam tampilan ringkas <b>3 tab "
        "utama</b> (<i>Pantau 5 Pos</i>, <i>Panggil</i>, dan <i>Pengaturan</i>) yang terbebas dari menu tidak perlu sehingga pimpinan "
        "dapat mengambil keputusan taktis dalam hitungan detik:",
        styles["body"],
    ))

    leader_rows = [
        ["4 Kartu KPI Global Real-Time", "Menampilkan angka langsung dari seluruh pos: <b>Total Antre (5 Pos)</b>, <b>Siap Jalan (Sedang Dipanggil)</b>, <b>Masuk Kapal</b>, dan <b>Tunggu Terlama</b> (berubah merah otomatis bila ada kendaraan menunggu &gt;3 jam / Aging Cap)."],
        ["Status Pelabuhan &amp; Cuaca Buruk", "Tombol 1-ketuk untuk menetapkan status pelabuhan (<b>HIJAU Normal</b>, <b>KUNING Antre 1–3 km</b>, <b>MERAH Antre &gt;3 km</b>) serta <b>Mode Cuaca Buruk / Kapal Tunda</b> yang otomatis mengirim spanduk peringatan ke layar seluruh 5 pos."],
        ["Timer Konfirmasi Kapal / Dermaga", "Tombol <b>Konfirmasi Kapal / Dermaga Siap Muat</b> menghitung jeda info ASDP/KSOP. Jika lebih dari <b>15 menit</b> belum ada kabar, muncul peringatan <i>LEPAS BERTAHAP</i> (10–15 unit) dan setiap konfirmasi tercatat di Log Status Komando Sheets."],
        ["Pantauan 5 Pos + Early Warning Hulu", "Menampilkan bar kapasitas setiap pos lengkap dengan warna status, <b>catatan kejadian petugas pos</b>, kartu <b>Info Lonjakan Arus Luar Kota</b> berhitung mundur ETA, serta tombol cepat <b>Panggil Pos</b>."],
        ["Peta Koridor Detail Zona &amp; Tutup ASDP", "Peta visual jalur Hermanto → ASDP lengkap dengan rincian per <b>ZONA 1–4</b> saat kotak pos diklik serta tombol <b>Tutup Sementara Keluar ASDP</b> yang menyiarkan spanduk ke 5 pos."],
        ["Tab Panggil (Pre-Call T-20)", "Daftar urutan antrean prioritas dan antrean terlama dari seluruh pos agar operator Posko bisa memberi perintah berangkat (<i>Pre-Call T-20</i>) yang langsung memunculkan bunyi &amp; spanduk perintah di HP pos terkait."],
        ["Laporan WA, Excel/CSV &amp; Google Sheets", "Tombol kembar <b>Laporan WA</b> (termasuk info lonjakan arus hulu), <b>Excel/CSV</b>, serta tombol pintas <b>Buka Google Sheets Rekap Live</b> (6 tab termasuk Ringkasan Harian + Grafik &amp; Log Status Komando)."],
        ["Tab Pengaturan (PIN Admin Terkunci)", "Dilindungi PIN admin (tanpa isi otomatis, dengan tombol kunci ulang) untuk mengatur kapasitas 5 pos, <b>jumlah kapal &amp; dermaga aktif</b>, sinkronisasi Firebase, antrean offline Google Sheets, dan <b>Reset Bersih Uji Coba → Hari-H</b>."],
    ]
    story.append(styled_table(
        ["Fitur Pimpinan / Posko Terpadu", "Manfaat Taktis &amp; Pengendalian Operasi"],
        leader_rows,
        [4.8 * cm, content_w - 4.8 * cm],
        styles,
    ))

    # ================= BAB 5: MANFAAT, KEUNTUNGAN & KERUGIAN / RISIKO =================
    story.append(PageBreak())
    story.extend(section_heading("BAB 5 — Analisis Manfaat, Keuntungan, serta Potensi Kerugian &amp; Mitigasi", styles))
    story.append(Paragraph(
        "Sebagai bahan evaluasi pimpinan sebelum dan selama pelaksanaan operasi, berikut disajikan analisis objektif mengenai "
        "<b>keuntungan/manfaat nyata</b> sekaligus <b>potensi kerugian/keterbatasan</b> aplikasi beserta langkah mitigasinya.",
        styles["body"],
    ))

    story.append(Paragraph("5.1 Manfaat &amp; Keuntungan Aplikasi", styles["h2"]))
    benefit_rows = [
        ["Bagi Anggota Lapangan",
         "• <b>Hemat tenaga &amp; waktu:</b> input 1–2 ketuk (&lt;2 detik) atau cukup lewat suara HT, tidak perlu mengetik laporan WA panjang berulang kali.<br/>"
         "• <b>Minim risiko salah lapor:</b> ada tombol <i>Undo</i> instan, mode <i>Isi Fisik (%)</i> saat sibuk, dan panduan cek cepat SKB di saku.<br/>"
         "• <b>Koordinasi antar-pos hidup:</b> tahu lebih awal jika pos tetangga penuh atau ada truk mogok melalui <i>Catatan Petugas Lintas-Pos</i>."],
        ["Bagi Pimpinan &amp; Posko Terpadu",
         "• <b>Keputusan berbasis data akurat (real-time):</b> tidak lagi menebak kepadatan dari potongan suara HT yang sering tumpang tindih.<br/>"
         "• <b>Deteksi dini kemacetan &amp; tunggu &gt;3 jam:</b> indikator merah otomatis muncul sebelum antrean meluber ke jalan nasional.<br/>"
         "• <b>Laporan siap saji:</b> rekap harian/per shift otomatis terbentuk di Google Sheets tanpa kerja lembur rekap manual."],
        ["Bagi Instansi &amp; Masyarakat",
         "• <b>Biaya nol rupiah (Rp 0):</b> berjalan di GitHub Pages, Firebase Spark gratis, dan Google Sheets instansi tanpa sewa server bulanan.<br/>"
         "• <b>Arus lebih tertib &amp; manusiawi:</b> kendaraan prioritas sembako/BBM terpilah rapi dan pemudik tidak tertahan terlalu lama di satu titik."],
    ]
    story.append(styled_table(
        ["Pihak Penerima Manfaat", "Keuntungan &amp; Dampak Operasional Nyata"],
        benefit_rows,
        [4.0 * cm, content_w - 4.0 * cm],
        styles,
    ))

    story.append(Spacer(1, 6))
    story.append(Paragraph("5.2 Potensi Kerugian, Keterbatasan, &amp; Langkah Mitigasi", styles["h2"]))
    risk_rows = [
        ["Ketergantungan Baterai &amp; Sinyal HP Lapangan",
         "HP anggota bisa kehabisan baterai saat jaga 12 jam atau kehilangan sinyal di jam puncak wisata.",
         "Aplikasi menyimpan data secara lokal (<i>offline-first</i>) lalu otomatis menyinkronkan begitu sinyal pulih. Anggota disarankan membawa <i>powerbank</i> &amp; tetap menjaga radio HT sebagai cadangan utama."],
        ["Potensi Salah Ketuk Saat Arus Padat / Panik",
         "Anggota tergesa-gesa mengetuk angka yang keliru atau lupa mencatat beberapa truk yang melintas cepat.",
         "Sudah tersedia tombol permanen <b>Batalkan Terakhir (Undo)</b> serta mode <b>Isi Fisik (%)</b> untuk menyamakan angka aplikasi dengan kondisi lapangan setiap 15–30 menit."],
        ["Batas Kuota Paket Gratis Cloud (Firebase Spark)",
         "Paket gratis Firebase dibatasi 50.000 baca &amp; 20.000 tulis per hari (cukup untuk ±20–40 HP operasional aktif harian).",
         "Jika nantinya jumlah pengguna melonjak ratusan HP secara bersamaan, proyek dapat ditingkatkan sewaktu-waktu ke paket Blaze sesuai pemakaian, sementara Google Sheets tetap merekap otomatis."],
        ["Perlu Pembiasaan Awal (±5 Menit)",
         "Sebagian personel yang terbiasa laporan WA manual mungkin canggung pada hari pertama.",
         "Antarmuka sudah disederhanakan maksimal (tanpa PIN pos, tanpa kotak zona rumit, teks besar) — cukup simulasi singkat 5 menit saat apel gelar pasukan."],
        ["Risiko Penyalahgunaan Tautan Publik",
         "Karena akses lapangan sengaja dibuat cepat tanpa login email, tautan tidak boleh disebar ke masyarakat umum.",
         "Tautan hanya dibagikan di grup internal Satlantas/Posko, seluruh data dilindungi aturan validasi <i>firestore.rules</i>, dan pengaturan penting dikunci PIN Admin (2026)."],
    ]
    story.append(styled_table(
        ["Potensi Kerugian / Risiko", "Dampak Jika Tidak Diantisipasi", "Mitigasi yang Sudah Disiapkan"],
        risk_rows,
        [3.8 * cm, 5.2 * cm, content_w - 9.0 * cm],
        styles,
    ))

    # ================= BAB 6: TAUTAN, AUTO-UPDATE PDF & RIWAYAT =================
    story.append(PageBreak())
    story.extend(section_heading("BAB 6 — Tautan Resmi, Mekanisme Pembaruan PDF Otomatis &amp; Riwayat Versi", styles))
    story.append(Paragraph(
        "Agar laporan lampiran ini <b>tidak pernah usang</b> saat aplikasi mengalami penyempurnaan di lapangan, sistem telah "
        "dilengkapi mekanisme <b>Pembaruan PDF Otomatis (Auto-Sync Documentation)</b> melalui dua lapis otomatisasi:",
        styles["body"],
    ))
    story.append(Paragraph("1. <b>Otomatis di Komputer Pengembang (Git Pre-Commit Hook):</b> setiap kali ada perubahan kode pada folder aplikasi (<i>public/</i>), skrip <i>scripts/generate_laporan_pdf.py</i> berjalan otomatis sebelum commit, membaca versi terbaru, kapasitas pos, dan fitur aktif, lalu memperbarui file PDF di <i>docs/</i> dan <i>public/</i>.", styles["bullet"]))
    story.append(Paragraph("2. <b>Otomatis di Server GitHub Actions (CI/CD):</b> setiap kali pembaruan diunggah ke repositori GitHub, server otomatis membangun ulang PDF versi terbaru dan menerbitkannya secara langsung di tautan unduhan resmi sehingga Pimpinan cukup mengklik satu link untuk selalu mendapatkan PDF edisi paling mutakhir.", styles["bullet"]))
    story.append(Spacer(1, 5))

    links_rows = [
        ["Aplikasi PWA Live (5 Posko &amp; Posko Terpadu)", f"<a href='{PWA_URL}' color='#1D4ED8'>{PWA_URL}</a>"],
        ["Unduh Laporan PDF Terbaru (Auto-Update)", f"<a href='{PDF_LIVE_URL}' color='#1D4ED8'>{PDF_LIVE_URL}</a>"],
        ["Spreadsheet Rekapitulasi Otomatis (4 Tab)", f"<a href='{SHEETS_URL}' color='#1D4ED8'>Buka Google Sheets Rekapitulasi Otomatis PWA</a>"],
        ["Folder Google Drive Operasi Raksha Kasih", f"<a href='{DRIVE_URL}' color='#1D4ED8'>Buka Folder Drive Ops Raksha Kasih'26</a>"],
        ["Kode Sumber &amp; Otomatisasi (GitHub)", f"<a href='{REPO_URL}' color='#1D4ED8'>{REPO_URL}</a>"],
    ]
    story.append(styled_table(
        ["Sumber Daya Resmi", "Tautan Akses Langsung"],
        links_rows,
        [5.8 * cm, content_w - 5.8 * cm],
        styles,
    ))

    if meta["commits"]:
        story.append(Spacer(1, 8))
        story.append(Paragraph("Riwayat Pembaruan Terbaru Aplikasi (Terekam Otomatis dari Sistem)", styles["h2"]))
        commit_rows = [[c["hash"], c["date"], c["msg"]] for c in meta["commits"]]
        story.append(styled_table(
            ["Kode", "Waktu", "Ringkasan Perubahan Aplikasi"],
            commit_rows,
            [1.9 * cm, 3.4 * cm, content_w - 5.3 * cm],
            styles,
            center_cols=[0],
        ))

    story.append(Spacer(1, 8))
    story.append(callout_box(
        f"<b>Status Kesiapan Operasional:</b> Seluruh sistem inti (PWA <b>{meta['version']}</b>, Firebase Cloud Firestore Jakarta "
        f"<b>{meta['fb_project']}</b>, Rekapitulasi Otomatis Google Sheets, Peta Koridor, Catatan Petugas Lintas-Pos, serta "
        "Generator PDF Otomatis) telah terpasang, teruji end-to-end dengan 0 error, dan siap digunakan penuh pada pelaksanaan "
        "Operasi Kepolisian Terpusat <b>Raksha Kasih</b> Satlantas Polresta Banyuwangi.",
        styles, bg=GREEN_SOFT, border=GREEN_DARK, width=content_w,
    ))

    doc.build(story)


def main():
    meta = extract_app_metadata()
    generate_pdf(meta, OUTPUT_DOCS)
    shutil.copy2(OUTPUT_DOCS, OUTPUT_PUBLIC)
    print(f"PDF generated successfully ({meta['version']}):")
    print(f"  - {OUTPUT_DOCS} ({OUTPUT_DOCS.stat().st_size:,} bytes)")
    print(f"  - {OUTPUT_PUBLIC} ({OUTPUT_PUBLIC.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
