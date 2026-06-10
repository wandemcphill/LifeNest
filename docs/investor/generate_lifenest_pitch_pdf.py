from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import landscape, letter
from reportlab.lib.utils import simpleSplit
from reportlab.pdfgen import canvas


OUT_DIR = Path(__file__).resolve().parent
PDF_PATH = OUT_DIR / "LifeNest_Investor_Pitch.pdf"
ASSUMPTIONS_PATH = OUT_DIR / "LifeNest_Investor_Pitch_Assumptions.md"

PAGE_W, PAGE_H = landscape(letter)
M = 42

C = {
    "ink": colors.HexColor("#1C1A17"),
    "ink2": colors.HexColor("#403B34"),
    "muted": colors.HexColor("#6E665C"),
    "paper": colors.HexColor("#FBF8F3"),
    "line": colors.HexColor("#E8E2D8"),
    "ember": colors.HexColor("#F5A524"),
    "vively": colors.HexColor("#F65C7E"),
    "men": colors.HexColor("#2D5BFF"),
    "next": colors.HexColor("#8B5CF6"),
    "med": colors.HexColor("#1E8FA8"),
    "herbal": colors.HexColor("#2E9E5B"),
    "fit": colors.HexColor("#FF5A2C"),
    "mint": colors.HexColor("#36E0B0"),
    "red": colors.HexColor("#E5484D"),
    "soft_gold": colors.HexColor("#FFF4DD"),
    "soft_med": colors.HexColor("#ECF9FB"),
}

CHART = [C["med"], C["ember"], C["men"], C["vively"], C["herbal"], C["fit"], C["next"], C["mint"]]

market = {
    "population_m": 232.679478,
    "internet_pct": 41.21139908,
    "internet_m": 232.679478 * 41.21139908 / 100,
    "mobile_connections_m": 165.0,
    "health_spend_pc": 66.82009125,
    "oop_pct": 71.90481567,
    "physicians_per_1000": 0.38,
    "africa_digital_health_2023_b": 3.8,
    "africa_digital_health_2030_b": 16.6,
    "nigeria_digital_health_b": 1.5,
}

years = ["Y1", "Y2", "Y3", "Y4", "Y5"]
conservative_rev = [0.4, 1.6, 4.7, 9.8, 16.8]
base_rev = [0.8, 3.2, 8.9, 18.6, 31.5]
upside_rev = [1.2, 5.5, 16.5, 38.0, 82.0]
maus = [0.12, 0.35, 0.80, 1.50, 2.60]
gmv = [5, 19, 48, 103, 190]
cac = [3.8, 3.2, 2.7, 2.3, 2.0]
arpu = [6.7, 9.1, 11.1, 12.4, 12.1]
ltv = [16, 25, 40, 58, 72]

revenue_mix = [
    ("Consumer premium", 7.2),
    ("Enterprise PMPM", 3.6),
    ("Provider subscriptions", 3.6),
    ("Facility SaaS", 2.7),
    ("Commerce take-rate", 5.3),
    ("Consultation take-rate", 2.4),
    ("Creator appreciation", 3.6),
    ("Payments net fee", 1.1),
    ("Data/API/insights", 2.0),
]

use_of_funds = [
    ("Engineering + security", 30),
    ("Clinical/provider ops", 25),
    ("Growth + partnerships", 25),
    ("Compliance/legal", 10),
    ("Working capital", 10),
]

sources = [
    ("World Bank Open Data, Nigeria population 2024: 232,679,478", "https://data.worldbank.org/country/nigeria"),
    ("World Bank WDI API, Nigeria internet users 2024: 41.21%; mobile subscriptions 2024: 70.76 per 100", "https://api.worldbank.org/v2/country/NGA/indicator/IT.NET.USER.ZS?format=json"),
    ("World Bank/WHO GHED, Nigeria health expenditure per capita 2023: USD 66.82; out-of-pocket share 2023: 71.9%", "https://data.worldbank.org/indicator/SH.XPD.CHEX.PC.CD?locations=NG"),
    ("World Bank WDI API, Nigeria physicians 2023: 0.38 per 1,000 people", "https://data.worldbank.org/indicator/SH.MED.PHYS.ZS?locations=NG"),
    ("DataReportal Digital 2026 Nigeria: 165 million cellular mobile connections in late 2025", "https://datareportal.com/reports/digital-2026-nigeria"),
    ("WHO Africa: projected shortage of 6.1 million health workers by 2030", "https://www.afro.who.int/news/countries-experts-agree-10-year-africa-health-workforce-agenda"),
    ("Grand View Research: Africa digital health market USD 3.8B in 2023, CAGR 23.4%, USD 16.6B by 2030", "https://www.grandviewresearch.com/industry-analysis/africa-digital-health-market-report"),
    ("Ken Research: Nigeria digital health and telemedicine market valued at about USD 1.5B", "https://www.kenresearch.com/nigeria-digital-health-and-telemedicine-market"),
    ("LifeNest repository docs: Platform Vision, Application Audit and Launch Readiness Board", "docs/product/LIFENEST_PLATFORM_VISION.md; docs/APP_AUDIT_REPORT.md; docs/FINAL_LAUNCH_READINESS_BOARD.md"),
]

feature_sections = {
    "Consumer wellness": [
        "Six districts: Vively, ThriveMen, NextGen, MedSphere, HerbalNest and FitCircle.",
        "NestReel short wellness media with save, appreciate, report and completion actions.",
        "Support circles, anonymous-safe groups, live rooms, replays and calm community mechanics.",
        "Health Vault, reports, attachments, profile, notifications, settings and guided wellness surfaces.",
        "Wallet, payment history, protected transaction status and trusted user identity flows.",
    ],
    "Healthcare access": [
        "Verified provider marketplace for doctors, hospitals, labs, pharmacies and professionals.",
        "Consultation booking, slot holds, live consultation rooms and continuity timelines.",
        "Clinical attachments, prescriptions, lab orders, professional review triage and records.",
        "Provider trust state, suspension propagation and moderation-safe discovery.",
        "Upload and download flows for avatars, credentials, chat, NestReel media and clinical attachments.",
    ],
    "Trust and operations": [
        "OTP/contact verification, role checks and participant/provider/admin access control.",
        "Durable moderation lineage, audit trails, incident snapshots and operational runbooks.",
        "Wallet ledger, Paystack/Korapay payment paths, escrow and reconciliation logic.",
        "Realtime chat, notifications, room events, missed-event recovery and state reconciliation.",
        "Admin operations for moderation, trust, revenue, observability, reports and verification.",
    ],
}

problem_cards = [
    ("Access gap", "Patients need faster access to trusted care without fragmented offline discovery.", "Verified marketplace, booking and live consult rooms."),
    ("Trust gap", "Users struggle to know which provider, content or commerce path is safe.", "Verification, moderation and provider suspension propagation."),
    ("Payment risk", "Patients and providers need safer money movement before care is complete.", "Wallet ledger, escrow, protected transactions and reconciliation."),
    ("Continuity gap", "Care events, files and instructions are scattered across chat, paper, labs and pharmacies.", "Health Vault, clinical timeline, lab order and prescription lineage."),
    ("Loneliness gap", "Wellness is social, but social platforms reward unsafe amplification.", "Districts, support circles and anti-gamification wellness media."),
    ("Operations gap", "Healthcare platforms fail when incidents are invisible.", "Observability, correlation IDs, snapshots and replayable queues."),
]

business_rows = [
    ("Consultations", "12% platform fee on paid consultation GMV", "LifeNest earns when care is completed."),
    ("Protected transactions", "1.0% escrow/protection fee or provider bundle", "Safety layer monetizes trust."),
    ("Provider subscription", "USD 8-20/month per professional", "Recurring SaaS for discovery, trust and booking."),
    ("Facility SaaS", "USD 50-120/month for clinics, labs, pharmacies and hospitals", "Multi-seat workflow and facility pages."),
    ("Consumer premium", "USD 1-2/month equivalent in naira", "Low ARPU but large reachable base."),
    ("Commerce", "6%-10% take-rate on approved wellness products/services", "Safety-gated marketplace."),
    ("Creator appreciation", "10%-15% take-rate on appreciation and premium replays", "Trusted creator economy without vanity mechanics."),
    ("Enterprise", "USD 0.25-0.60 PMPM", "Employers, schools, NGOs and communities sponsor access."),
]


def bg(pdf, title, subtitle=""):
    pdf.setFillColor(C["paper"])
    pdf.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    pdf.setFillColor(C["ink"])
    pdf.setFont("Helvetica-Bold", 20)
    pdf.drawString(M, PAGE_H - 42, title)
    if subtitle:
        pdf.setFont("Helvetica", 9.5)
        pdf.setFillColor(C["muted"])
        pdf.drawString(M, PAGE_H - 58, subtitle)
    pdf.setStrokeColor(C["line"])
    pdf.line(M, PAGE_H - 70, PAGE_W - M, PAGE_H - 70)


def footer(pdf, page):
    pdf.setFont("Helvetica", 7.5)
    pdf.setFillColor(C["muted"])
    pdf.drawString(M, 22, "LifeNest investor pitch | Generated June 2026 | Figures are directional assumptions unless source-labeled")
    pdf.drawRightString(PAGE_W - M, 22, str(page))


def wrap(pdf, text, x, y, w, font="Helvetica", size=10, leading=13, color=None, max_lines=None):
    color = color or C["ink"]
    pdf.setFont(font, size)
    pdf.setFillColor(color)
    lines = simpleSplit(str(text), font, size, w)
    if max_lines:
        lines = lines[:max_lines]
    for line in lines:
        pdf.drawString(x, y, line)
        y -= leading
    return y


def card(pdf, x, y, w, h, title, body="", accent=None, fill=colors.white):
    pdf.setFillColor(fill)
    pdf.setStrokeColor(C["line"])
    pdf.roundRect(x, y, w, h, 8, fill=1, stroke=1)
    if accent:
        pdf.setFillColor(accent)
        pdf.roundRect(x, y + h - 7, w, 7, 8, fill=1, stroke=0)
    pdf.setFillColor(C["ink"])
    pdf.setFont("Helvetica-Bold", 12)
    pdf.drawString(x + 14, y + h - 28, title)
    if body:
        wrap(pdf, body, x + 14, y + h - 46, w - 28, "Helvetica", 9, 12, C["muted"])


def metric(pdf, x, y, label, value, note="", color=None, w=160):
    color = color or C["med"]
    pdf.setFillColor(colors.white)
    pdf.setStrokeColor(C["line"])
    pdf.roundRect(x, y, w, 88, 8, fill=1, stroke=1)
    pdf.setFillColor(color)
    pdf.setFont("Helvetica-Bold", 22)
    pdf.drawString(x + 14, y + 46, value)
    pdf.setFillColor(C["ink"])
    pdf.setFont("Helvetica-Bold", 9)
    pdf.drawString(x + 14, y + 28, label)
    if note:
        wrap(pdf, note, x + 14, y + 15, w - 28, "Helvetica", 7.5, 9, C["muted"], 2)


def district_strip(pdf, x, y, w):
    districts = [
        ("Vively", C["vively"]),
        ("ThriveMen", C["men"]),
        ("NextGen", C["next"]),
        ("MedSphere", C["med"]),
        ("HerbalNest", C["herbal"]),
        ("FitCircle", C["fit"]),
    ]
    gap = 8
    bw = (w - gap * (len(districts) - 1)) / len(districts)
    for i, (name, col) in enumerate(districts):
        bx = x + i * (bw + gap)
        pdf.setFillColor(col)
        pdf.roundRect(bx, y, bw, 34, 6, fill=1, stroke=0)
        pdf.setFillColor(colors.white)
        pdf.setFont("Helvetica-Bold", 8.5)
        pdf.drawCentredString(bx + bw / 2, y + 12, name)


def draw_logo(pdf, x, y, scale=1.0):
    pdf.setStrokeColor(C["ink"])
    pdf.setLineWidth(3 * scale)
    for r in (22, 16, 10):
        pdf.arc(x - r * scale, y - r * scale, x + r * scale, y + r * scale, 205, 130)
    pdf.setFillColor(C["ember"])
    pdf.circle(x, y + 6 * scale, 5 * scale, fill=1, stroke=0)


def bullets(pdf, items, x, y, w, color=None):
    color = color or C["ember"]
    for item in items:
        pdf.setFillColor(color)
        pdf.circle(x + 3, y + 3, 2.2, fill=1, stroke=0)
        y = wrap(pdf, item, x + 12, y, w - 12, "Helvetica", 9.4, 13, C["ink2"])
        y -= 3
    return y


def bar_chart(pdf, x, y, w, h, labels, values, title, color=None, max_value=None, suffix="", note=""):
    color = color or C["med"]
    max_value = max_value or max(values) * 1.15
    pdf.setFillColor(colors.white)
    pdf.setStrokeColor(C["line"])
    pdf.roundRect(x, y, w, h, 8, fill=1, stroke=1)
    pdf.setFillColor(C["ink"])
    pdf.setFont("Helvetica-Bold", 11)
    pdf.drawString(x + 14, y + h - 24, title)
    cx, cy = x + 38, y + 42
    cw, ch = w - 62, h - 78
    pdf.setStrokeColor(C["line"])
    pdf.line(cx, cy, cx + cw, cy)
    gap = cw / len(values)
    for i, val in enumerate(values):
        bh = ch * val / max_value
        bx = cx + i * gap + gap * 0.2
        bw = gap * 0.6
        pdf.setFillColor(color[i % len(color)] if isinstance(color, list) else color)
        pdf.roundRect(bx, cy, bw, bh, 3, fill=1, stroke=0)
        pdf.setFillColor(C["ink"])
        pdf.setFont("Helvetica-Bold", 8)
        pdf.drawCentredString(bx + bw / 2, cy + bh + 5, f"{val:g}{suffix}")
        pdf.setFont("Helvetica", 8)
        pdf.setFillColor(C["muted"])
        pdf.drawCentredString(bx + bw / 2, cy - 14, labels[i])
    if note:
        wrap(pdf, note, x + 14, y + 15, w - 28, "Helvetica", 7.5, 9, C["muted"])


def line_chart(pdf, x, y, w, h, series, title):
    pdf.setFillColor(colors.white)
    pdf.setStrokeColor(C["line"])
    pdf.roundRect(x, y, w, h, 8, fill=1, stroke=1)
    pdf.setFillColor(C["ink"])
    pdf.setFont("Helvetica-Bold", 12)
    pdf.drawString(x + 14, y + h - 25, title)
    cx, cy = x + 48, y + 45
    cw, ch = w - 78, h - 88
    maxv = max(max(vals) for _, vals, _ in series) * 1.08
    pdf.setStrokeColor(C["line"])
    for i in range(5):
        yy = cy + ch * i / 4
        pdf.line(cx, yy, cx + cw, yy)
        pdf.setFont("Helvetica", 7)
        pdf.setFillColor(C["muted"])
        pdf.drawRightString(cx - 8, yy - 3, f"{maxv * i / 4:.0f}")
    pdf.setStrokeColor(C["ink2"])
    pdf.line(cx, cy, cx, cy + ch)
    pdf.line(cx, cy, cx + cw, cy)
    for name, vals, col in series:
        pts = []
        for i, v in enumerate(vals):
            px = cx + cw * i / (len(vals) - 1)
            py = cy + ch * v / maxv
            pts.append((px, py))
        pdf.setStrokeColor(col)
        pdf.setLineWidth(2.5)
        for a, b in zip(pts, pts[1:]):
            pdf.line(a[0], a[1], b[0], b[1])
        pdf.setFillColor(col)
        for px, py in pts:
            pdf.circle(px, py, 3.5, fill=1, stroke=0)
        pdf.setFont("Helvetica-Bold", 8)
        pdf.drawString(pts[-1][0] + 6, pts[-1][1] - 3, name)
    for i, label in enumerate(years):
        px = cx + cw * i / (len(years) - 1)
        pdf.setFont("Helvetica", 8)
        pdf.setFillColor(C["muted"])
        pdf.drawCentredString(px, cy - 18, label)
    pdf.setFont("Helvetica", 7.5)
    pdf.setFillColor(C["muted"])
    pdf.drawString(x + 14, y + 15, "Assumptions-based revenue model in USD millions; not guaranteed revenue.")


def pie(pdf, x, y, r, data, legend_x=None, legend_y=None, title=None, center_label=None):
    total = sum(v for _, v in data)
    start = 90
    for i, (_, value) in enumerate(data):
        extent = 360 * value / total
        pdf.setFillColor(CHART[i % len(CHART)])
        pdf.wedge(x - r, y - r, x + r, y + r, start, start - extent, fill=1, stroke=0)
        start -= extent
    pdf.setFillColor(C["paper"])
    pdf.circle(x, y, r * 0.48, fill=1, stroke=0)
    pdf.setFillColor(C["ink"])
    pdf.setFont("Helvetica-Bold", 14)
    pdf.drawCentredString(x, y + 3, center_label or f"${total:.1f}M")
    pdf.setFont("Helvetica", 8)
    pdf.drawCentredString(x, y - 11, "Year 5 base")
    if title:
        pdf.setFont("Helvetica-Bold", 11)
        pdf.drawCentredString(x, y + r + 18, title)
    if legend_x is not None:
        ly = legend_y
        pdf.setFont("Helvetica", 8)
        for i, (label, value) in enumerate(data):
            pdf.setFillColor(CHART[i % len(CHART)])
            pdf.rect(legend_x, ly - 7, 8, 8, fill=1, stroke=0)
            pdf.setFillColor(C["ink2"])
            label_text = f"{label}: {value:g}%" if center_label else f"{label}: ${value:.1f}M"
            pdf.drawString(legend_x + 13, ly - 6, label_text)
            ly -= 15


def table(pdf, x, y, col_widths, rows, row_h=30, font_size=8):
    total_w = sum(col_widths)
    for r, row in enumerate(rows):
        yy = y - r * row_h
        pdf.setFillColor(C["soft_med"] if r == 0 else colors.white)
        pdf.setStrokeColor(C["line"])
        pdf.rect(x, yy - row_h, total_w, row_h, fill=1, stroke=1)
        xx = x
        for ci, text in enumerate(row):
            pdf.setStrokeColor(C["line"])
            pdf.line(xx, yy - row_h, xx, yy)
            font = "Helvetica-Bold" if r == 0 else "Helvetica"
            pdf.setFont(font, font_size)
            pdf.setFillColor(C["ink"] if r == 0 else C["ink2"])
            lines = simpleSplit(str(text), font, font_size, col_widths[ci] - 10)
            ly = yy - 10
            for line in lines[:3]:
                pdf.drawString(xx + 5, ly, line)
                ly -= font_size + 2
            xx += col_widths[ci]


def platform_diagram(pdf, x, y, w, h):
    layers = [
        ("Consumer super-app", "Districts, NestReel, wallet, support circles, health vault", C["ember"]),
        ("Healthcare marketplace", "Verified providers, consults, facilities, labs, pharmacies", C["med"]),
        ("Trust + payments", "Identity, moderation, escrow, wallet ledger, reconciliation", C["men"]),
        ("Runtime infrastructure", "Postgres, Redis/BullMQ, realtime, storage, observability", C["herbal"]),
    ]
    layer_h = h / len(layers) - 7
    for i, (name, desc, col) in enumerate(layers):
        yy = y + h - (i + 1) * (layer_h + 7)
        card(pdf, x, yy, w, layer_h, name, desc, col)


def new_page(pdf, title, subtitle, page):
    bg(pdf, title, subtitle)
    return page


def make_pdf():
    pdf = canvas.Canvas(str(PDF_PATH), pagesize=landscape(letter))
    page = 1

    # 1 Cover
    pdf.setFillColor(C["paper"])
    pdf.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    pdf.setFillColor(C["soft_med"])
    pdf.circle(PAGE_W - 110, PAGE_H - 90, 190, fill=1, stroke=0)
    pdf.setFillColor(C["soft_gold"])
    pdf.circle(PAGE_W - 55, 75, 210, fill=1, stroke=0)
    draw_logo(pdf, M + 35, PAGE_H - 85, 1.5)
    pdf.setFillColor(C["ink"])
    pdf.setFont("Helvetica-Bold", 42)
    pdf.drawString(M, PAGE_H - 160, "LifeNest")
    pdf.setFont("Helvetica-Bold", 20)
    pdf.drawString(M, PAGE_H - 192, "The wellness and healthcare operating system for Africa")
    wrap(pdf, "A calm consumer super-app connected to verified healthcare providers, protected payments, trusted communities, clinical continuity and safety-first wellness media.", M, PAGE_H - 230, 475, "Helvetica", 12, 16, C["ink2"])
    district_strip(pdf, M, 130, PAGE_W - 2 * M - 220)
    metric(pdf, PAGE_W - 260, PAGE_H - 180, "Base Year 5 revenue", "$31.5M", "<2.8% of Nigeria internet users", C["med"], 190)
    metric(pdf, PAGE_W - 260, PAGE_H - 285, "Year 5 GMV", "$190M", "Payments, consults, commerce, appreciation", C["ember"], 190)
    metric(pdf, PAGE_W - 260, PAGE_H - 390, "Proposed seed", "$1.5M", "18-month run to certified pilot + scale", C["men"], 190)
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 2 Executive summary
    bg(pdf, "Executive Summary", "What LifeNest is and why it can become a category-defining platform")
    card(pdf, M, PAGE_H - 190, 245, 110, "What it is", "Nigeria-first wellness and healthcare operating system: consumer app, provider marketplace, trusted content, payments, live rooms, records, moderation and admin operations.", C["ember"])
    card(pdf, M + 265, PAGE_H - 190, 245, 110, "Why now", "Nigeria has 232.7M people, about 96M internet users, 165M mobile connections and high out-of-pocket healthcare spend.", C["med"])
    card(pdf, M + 530, PAGE_H - 190, 200, 110, "Investor thesis", "Own the trusted front door to everyday care, wellness content, support communities and protected healthcare transactions.", C["men"])
    bar_chart(pdf, M, 145, 350, 230, ["Population", "Internet", "Target SAM", "Y5 MAU"], [232.7, 95.9, 25.0, 2.6], "Nigeria addressable funnel, millions", [C["ink2"], C["med"], C["ember"], C["men"]], 240, "M", "Population and internet figures are source-backed; SAM and MAU are LifeNest assumptions.")
    line_chart(pdf, M + 385, 145, 365, 230, [("Conservative", conservative_rev, C["muted"]), ("Base", base_rev, C["med"]), ("Upside", upside_rev, C["ember"])], "Revenue trajectory: three scenarios")
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 3 Problems cured
    bg(pdf, "The Problems LifeNest Cures", "LifeNest cures structural access, trust, payment and continuity gaps - not medical conditions")
    metrics = [
        ("Nigeria population", "232.7M", "World Bank, 2024", C["ink2"]),
        ("Out-of-pocket spend", "71.9%", "World Bank/WHO, 2023", C["red"]),
        ("Physicians per 1,000", "0.38", "World Bank, 2023", C["med"]),
        ("Mobile connections", "165M", "DataReportal, late 2025", C["ember"]),
    ]
    for i, (label, value, note, col) in enumerate(metrics):
        metric(pdf, M + i * 185, PAGE_H - 165, label, value, note, col, 170)
    cw = (PAGE_W - 2 * M - 24) / 3
    for i, (title, body, response) in enumerate(problem_cards):
        x = M + (i % 3) * (cw + 12)
        y = PAGE_H - 285 - (i // 3) * 105
        card(pdf, x, y, cw, 92, title, body + " Product response: " + response, CHART[i])
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 4 Product overview
    bg(pdf, "Product Overview", "A full-stack wellness platform, not a single-purpose telemedicine app")
    platform_diagram(pdf, M, 100, 330, 330)
    card(pdf, M + 365, PAGE_H - 175, 350, 100, "Core user promise", "Find trusted wellness guidance, connect to verified care, pay safely, keep records organized and get support without unsafe social-media mechanics.", C["ember"])
    card(pdf, M + 365, PAGE_H - 290, 350, 100, "Core provider promise", "Acquire patients, manage appointments, run consultation rooms, receive protected payments, share files and build trust with verified profiles.", C["med"])
    card(pdf, M + 365, PAGE_H - 405, 350, 100, "Core operator promise", "See incidents, moderation, payments, queues, storage, realtime and trust signals with audit lineage and recovery workflows.", C["men"])
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 5 Consumer features
    bg(pdf, "Features and Functions: Consumer App", "What users experience inside LifeNest")
    consumer_cards = [
        ("Six wellness districts", feature_sections["Consumer wellness"][0], C["ember"]),
        ("NestReel", feature_sections["Consumer wellness"][1], C["vively"]),
        ("Support circles", feature_sections["Consumer wellness"][2], C["next"]),
        ("Health Vault", feature_sections["Consumer wellness"][3], C["med"]),
        ("Wallet + payments", feature_sections["Consumer wellness"][4], C["herbal"]),
        ("Notifications + realtime", "Missed-event recovery, chat, room updates, payment status, unread counts and badge refresh surfaces.", C["men"]),
    ]
    cw = (PAGE_W - 2 * M - 24) / 3
    for i, (title, body, col) in enumerate(consumer_cards):
        card(pdf, M + (i % 3) * (cw + 12), PAGE_H - 188 - (i // 3) * 140, cw, 118, title, body, col)
    district_strip(pdf, M, 75, PAGE_W - 2 * M)
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 6 Healthcare features
    bg(pdf, "Features and Functions: Healthcare Platform", "The MedSphere layer connects care, records, payments and provider trust")
    for i, item in enumerate(feature_sections["Healthcare access"]):
        card(pdf, M + (i % 2) * 375, PAGE_H - 150 - (i // 2) * 112, 350, 88, f"Healthcare function {i + 1}", item, CHART[i])
    card(pdf, M, 68, PAGE_W - 2 * M, 80, "Healthcare safety posture", "LifeNest should not be marketed as an AI doctor or diagnostic replacement. The safe pitch is navigation, professional review, access, records, payments, escalation and continuity infrastructure.", C["red"], C["soft_gold"])
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 7 Trust operations
    bg(pdf, "Trust, Payment and Operations Engine", "The trust layer is the economic moat")
    for i, item in enumerate(feature_sections["Trust and operations"]):
        card(pdf, M + i * 146, PAGE_H - 185, 132, 112, f"0{i + 1}", item, CHART[i])
    nodes = [("Verify", C["med"]), ("Book", C["ember"]), ("Escrow", C["men"]), ("Consult", C["herbal"]), ("Release", C["fit"]), ("Audit", C["next"])]
    x0, y0 = M + 45, 170
    for i, (name, col) in enumerate(nodes):
        x = x0 + i * 125
        pdf.setFillColor(col)
        pdf.circle(x, y0, 28, fill=1, stroke=0)
        pdf.setFillColor(colors.white)
        pdf.setFont("Helvetica-Bold", 9)
        pdf.drawCentredString(x, y0 - 3, name)
        if i < len(nodes) - 1:
            pdf.setStrokeColor(C["ink2"])
            pdf.line(x + 32, y0, x0 + (i + 1) * 125 - 32, y0)
    wrap(pdf, "Logic: every high-trust healthcare transaction needs identity, provider trust, payment protection, clinical context, replay/audit and incident recovery. LifeNest monetizes these rails through transaction fees, subscriptions and enterprise access.", M, 85, PAGE_W - 2 * M, "Helvetica", 11, 15, C["ink2"])
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 8 Market opportunity
    bg(pdf, "Market Opportunity", "Nigeria-first wedge, Africa-scale upside")
    bar_chart(pdf, M, PAGE_H - 300, 350, 220, ["2023", "2030"], [3.8, 16.6], "Africa digital health market, USD billions", C["med"], 18, "B", "Grand View Research reports Africa digital health growing at 23.4% CAGR to 2030.")
    bar_chart(pdf, M + 385, PAGE_H - 300, 350, 220, ["CHE pc", "OOP", "Internet", "Mobile"], [66.8, 71.9, 41.2, 70.8], "Nigeria demand indicators", [C["ember"], C["red"], C["med"], C["men"]], 80, "", "CHE per capita is USD; other values are percentages/per-100 mobile subscriptions.")
    card(pdf, M, 82, PAGE_W - 2 * M, 100, "TAM / SAM / SOM logic", "TAM: Nigeria digital health and telemedicine market is directionally estimated around USD 1.5B. SAM: digitally reachable consumers plus provider/facility workflow spend, initially about USD 250M-400M. SOM: base model targets USD 31.5M revenue by Year 5, about 2.1% of a USD 1.5B Nigeria estimate before Africa expansion.", C["ember"])
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 9 Business model
    bg(pdf, "Monetization Model", "Multiple revenue lines from one trust-and-care network")
    table(pdf, M, PAGE_H - 92, [145, 275, 310], [("Stream", "Pricing logic", "Why it works")] + business_rows, 42, 7.7)
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 10 Monetization logic
    bg(pdf, "The Monetization Logic", "LifeNest earns where trust, convenience and workflow savings are visible")
    logic_cards = [
        ("1. Start with free trust", "Free discovery, districts, NestReel, support and basic provider pages build user liquidity."),
        ("2. Convert on moments of need", "Booking, wallet, protected transactions, attachments, replays and premium support convert users naturally."),
        ("3. Charge providers for demand", "Verified providers and facilities pay for acquisition, workflow, reputation and safer payments."),
        ("4. Add enterprise distribution", "Employers, schools, NGOs and communities can sponsor access at low PMPM pricing."),
    ]
    for i, (title, body) in enumerate(logic_cards):
        card(pdf, M + (i % 2) * 380, PAGE_H - 168 - (i // 2) * 135, 355, 105, title, body, CHART[i])
    pie(pdf, M + 165, 128, 72, revenue_mix, M + 330, 180, "Revenue mix")
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 11 Forecast
    bg(pdf, "Financial Projection", "Base case: 2.6M MAU by Year 5, still below 3% of Nigeria internet users")
    line_chart(pdf, M, PAGE_H - 360, 455, 280, [("Conservative", conservative_rev, C["muted"]), ("Base", base_rev, C["med"]), ("Upside", upside_rev, C["ember"])], "Annual revenue scenarios, USD millions")
    bar_chart(pdf, M + 490, PAGE_H - 360, 245, 280, years, maus, "MAU growth, millions", C["men"], 3, "M", "Base MAU target remains a small share of Nigeria internet users.")
    table(pdf, M, 112, [160, 80, 80, 80, 80, 80], [("Metric", "Y1", "Y2", "Y3", "Y4", "Y5"), ("MAU (M)", *maus), ("Revenue (USD M)", *base_rev), ("GMV (USD M)", *gmv), ("Blended ARPU/user/year", *arpu)], 28, 8)
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 12 How much it can generate
    bg(pdf, "How Much LifeNest Can Generate", "Base model Year 5 build-up: USD 31.5M annual revenue on about USD 190M GMV")
    pie(pdf, M + 165, PAGE_H - 270, 120, revenue_mix, M + 330, PAGE_H - 140, "Year 5 base revenue by stream")
    card(pdf, M + 520, PAGE_H - 225, 205, 120, "Base case headline", "USD 31.5M annual revenue by Year 5 with 2.6M MAU, 25k providers, 3k facilities, 400k premium users and 1M enterprise-covered lives.", C["med"])
    card(pdf, M + 520, PAGE_H - 365, 205, 120, "Upside case", "USD 82M+ annual revenue if LifeNest expands across major African urban markets and reaches 6M+ MAU with deeper enterprise/provider penetration.", C["ember"])
    bar_chart(pdf, M, 72, 735, 145, ["Consult", "Commerce", "Creator", "Enterprise", "Premium", "Provider/SaaS", "Payments/Data"], [2.4, 5.3, 3.6, 3.6, 7.2, 6.3, 3.1], "Year 5 base revenue components, USD millions", CHART, 8, "")
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 13 Unit economics
    bg(pdf, "Unit Economics and Margin Logic", "Platform economics improve as provider liquidity and repeat usage compound")
    bar_chart(pdf, M, PAGE_H - 315, 350, 235, years, cac, "Blended CAC target, USD", C["red"], 5, "")
    bar_chart(pdf, M + 385, PAGE_H - 315, 350, 235, years, ltv, "Blended LTV target, USD", C["herbal"], 80, "")
    card(pdf, M, 105, 232, 105, "Gross margin logic", "Software subscription, premium and enterprise lines can run 75%-85% gross margin. Transaction lines are lower after payment/provider costs but scale with trust.", C["med"])
    card(pdf, M + 252, 105, 232, 105, "Retention logic", "Users return for support, content, wallet records, follow-up care, prescriptions, lab orders and provider relationships.", C["ember"])
    card(pdf, M + 504, 105, 232, 105, "Network logic", "More verified providers improve user conversion; more users improve provider willingness to pay; safer payments deepen both.", C["men"])
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 14 GTM
    bg(pdf, "Go-to-Market Plan", "Launch with a narrow high-trust wedge, then expand the operating system")
    phases = [
        ("Phase 1: Controlled pilot", "Lagos and Abuja; women, men and MedSphere care journeys; 200 providers; live payments/storage/messaging certification."),
        ("Phase 2: Provider density", "Add Port Harcourt and Ibadan; facility pages, labs, pharmacies, support circles and employer partnerships."),
        ("Phase 3: Consumer growth", "NestReel trusted content, district communities, creator appreciation and premium support products."),
        ("Phase 4: Africa expansion", "Replicate city/provider playbook in Ghana, Kenya and South Africa after Nigeria product-market fit."),
    ]
    for i, (title, body) in enumerate(phases):
        card(pdf, M + i * 185, PAGE_H - 245, 170, 150, title, body, CHART[i])
    wrap(pdf, "Primary acquisition: provider referrals, creator/provider content, clinic partnerships, employer benefits, women/men wellness communities, pharmacy/lab hooks and safety-first short video.", M, 142, PAGE_W - 2 * M, "Helvetica-Bold", 13, 17, C["ink"])
    wrap(pdf, "Why this is efficient: content, support circles and wallet records create low-cost retention while provider workflows create repeated transaction moments.", M, 96, PAGE_W - 2 * M, "Helvetica", 11, 15, C["ink2"])
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 15 Competition
    bg(pdf, "Competition and Moat", "LifeNest is broader than telemedicine and safer than social wellness")
    rows = [
        ("Category", "Strength", "Gap LifeNest exploits"),
        ("Telemedicine apps", "Care access", "Usually narrow consult booking; weak community/content/payment trust layer."),
        ("Social wellness apps", "Engagement", "Content first; often unsafe for healthcare claims and lacks verified care rails."),
        ("Marketplaces", "Discovery", "Can list providers but often lacks escrow, continuity, moderation and clinical lineage."),
        ("LifeNest", "Operating system", "Combines verified healthcare, districts, content, wallet, escrow, realtime rooms and admin operations."),
    ]
    table(pdf, M, PAGE_H - 110, [165, 185, 380], rows, 58, 8.5)
    moats = [
        ("Trust graph", "Verification, suspension, access control, moderation and audit lineage."),
        ("Payment graph", "Wallet, protected transactions, escrow, reconciliation and webhook durability."),
        ("Continuity graph", "Clinical timeline, attachments, lab orders, prescriptions, rooms and records."),
        ("Community graph", "Districts, support circles, NestReel and creator appreciation under healthcare-safe rules."),
    ]
    for i, (title, body) in enumerate(moats):
        card(pdf, M + i * 185, 72, 170, 105, title, body, CHART[i])
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 16 Maturity
    bg(pdf, "Current Build Status and De-risking", "Transparent investor view: strong source assets, live certification still required")
    status = [
        ("Built assets", "NestJS API, Prisma/Postgres model, Redis/BullMQ queues, Flutter app, Next admin, wallet, escrow, payments, storage, moderation, rooms, clinical continuity and realtime surfaces."),
        ("Launch blockers to close", "Live infrastructure certification, real provider smoke tests, production messaging, OpenSearch or constrained search claims, mobile wiring and clinical/legal SOP approval."),
        ("Why fund now", "The hardest domain model and trust/payment architecture exist. Seed capital turns source-level product into certified pilot evidence and commercial traction."),
    ]
    for i, (title, body) in enumerate(status):
        card(pdf, M + i * 245, PAGE_H - 235, 225, 150, title, body, [C["herbal"], C["red"], C["ember"]][i])
    bar_chart(pdf, M, 82, 735, 150, ["Backend rails", "Mobile surfaces", "Provider cert", "Ops evidence"], [85, 55, 35, 45], "Readiness snapshot, directional score", [C["herbal"], C["ember"], C["red"], C["med"]], 100, "%")
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 17 Ask
    bg(pdf, "Investment Ask", "Proposed seed round to convert LifeNest into a certified commercial pilot")
    card(pdf, M, PAGE_H - 185, 250, 105, "Raise", "USD 1.5M seed for an 18-month runway: live provider certification, mobile vertical completion, provider acquisition, clinical governance and controlled launch.", C["ember"])
    card(pdf, M + 270, PAGE_H - 185, 250, 105, "Milestones", "1) Live infra certified. 2) Lagos/Abuja pilot. 3) 200 providers. 4) 100k MAU. 5) USD 5M annualized GMV. 6) Enterprise pilots.", C["med"])
    card(pdf, M + 540, PAGE_H - 185, 190, 105, "Target outcome", "Seed-to-Series A readiness with real transaction data, retention, provider density and repeatable city playbook.", C["men"])
    pie(pdf, M + 165, 145, 88, use_of_funds, M + 315, 215, "Use of funds", "Seed")
    wrap(pdf, "Capital priority: do not over-expand before trust. The first milestone is a certified, safe, revenue-generating Nigeria pilot that investors can diligence with real provider/payment/storage/realtime evidence.", M + 430, 210, 300, "Helvetica-Bold", 12, 16, C["ink2"])
    footer(pdf, page)
    pdf.showPage()
    page += 1

    # 18 Sources
    bg(pdf, "Sources, Assumptions and Notes", "Source-backed market facts plus clearly labeled LifeNest assumptions")
    y = PAGE_H - 98
    for i, (name, url) in enumerate(sources, 1):
        pdf.setFillColor(C["ember"])
        pdf.circle(M + 4, y + 3, 2, fill=1, stroke=0)
        y = wrap(pdf, f"{i}. {name} - {url}", M + 14, y, PAGE_W - 2 * M - 14, "Helvetica", 8, 10.5, C["ink2"])
        y -= 5
    card(pdf, M, 60, PAGE_W - 2 * M, 72, "Projection disclaimer", "Revenue projections are illustrative planning assumptions, not guarantees. They exclude regulated float income and assume compliant healthcare operations, live provider integrations, production infrastructure certification and market execution. LifeNest should not claim to diagnose, treat or cure medical conditions.", C["red"], C["soft_gold"])
    footer(pdf, page)
    pdf.showPage()

    pdf.save()


def write_assumptions():
    lines = [
        "# LifeNest Investor Pitch Assumptions",
        "",
        "Generated June 2026.",
        "",
        "## Market facts used",
        f"- Nigeria population: {market['population_m']:.1f}M (World Bank, 2024).",
        f"- Nigeria internet users: {market['internet_pct']:.1f}% / about {market['internet_m']:.1f}M people (World Bank, 2024).",
        f"- Nigeria mobile connections: {market['mobile_connections_m']:.0f}M (DataReportal Digital 2026 Nigeria, late 2025).",
        f"- Nigeria current health expenditure per capita: USD {market['health_spend_pc']:.2f} (World Bank/WHO, 2023).",
        f"- Out-of-pocket share of health expenditure: {market['oop_pct']:.1f}% (World Bank/WHO, 2023).",
        f"- Physicians per 1,000 people: {market['physicians_per_1000']:.2f} (World Bank, 2023).",
        "- Africa projected health worker shortage: 6.1M by 2030 (WHO Africa).",
        "- Africa digital health market: USD 3.8B in 2023, projected USD 16.6B by 2030 at 23.4% CAGR (Grand View Research).",
        "- Nigeria digital health and telemedicine market: directionally USD 1.5B (Ken Research).",
        "",
        "## Base financial model",
        "- Year 5 base annual revenue: USD 31.5M.",
        "- Year 5 GMV: USD 190M.",
        "- Year 5 MAU: 2.6M, under 3% of estimated Nigeria internet users.",
        "- Revenue lines: consumer premium, enterprise PMPM, provider subscriptions, facility SaaS, commerce take-rate, consultation take-rate, creator appreciation, payments net fee and data/API insights.",
        "",
        "## Healthcare-safe language",
        "- The deck says LifeNest cures structural access, trust, payment, continuity and operations gaps.",
        "- It does not claim to cure, diagnose or treat medical conditions.",
    ]
    ASSUMPTIONS_PATH.write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    make_pdf()
    write_assumptions()
    print(PDF_PATH.resolve())
    print(ASSUMPTIONS_PATH.resolve())
