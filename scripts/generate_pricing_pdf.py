#!/usr/bin/env python3
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image, HRFlowable, KeepTogether, PageBreak
from reportlab.lib.colors import HexColor
import pathlib

CHARCOAL = HexColor("#1d1b1a")
GOLD = HexColor("#c9a14a")
GOLD_LIGHT = HexColor("#e3c77f")
CREAM = HexColor("#faf6ee")
CREAM_DARK = HexColor("#f2eadb")
SAND = HexColor("#e5d9c3")
GREEN = HexColor("#1d7a3a")
GREEN_BG = HexColor("#f0faf0")
RED = HexColor("#b42318")

output = pathlib.Path("docs/pricing-tiers.pdf")
output.parent.mkdir(parents=True, exist_ok=True)
styles = getSampleStyleSheet()

s_title = ParagraphStyle('TitleCustom', parent=styles['Title'], fontSize=28, leading=32, textColor=CHARCOAL, alignment=TA_CENTER, fontName='Helvetica-Bold', spaceAfter=6)
s_subtitle = ParagraphStyle('Subtitle', parent=styles['Normal'], fontSize=11, leading=14, textColor=HexColor("#3b3532"), alignment=TA_CENTER, fontName='Helvetica', spaceAfter=4)
s_h1 = ParagraphStyle('H1', parent=styles['Heading1'], fontSize=18, leading=22, textColor=CHARCOAL, fontName='Helvetica-Bold', spaceBefore=14, spaceAfter=8, keepWithNext=False)
s_h2 = ParagraphStyle('H2', parent=styles['Heading2'], fontSize=13, leading=16, textColor=CHARCOAL, fontName='Helvetica-Bold', spaceBefore=10, spaceAfter=6)
s_body = ParagraphStyle('Body', parent=styles['Normal'], fontSize=9, leading=13, textColor=HexColor("#1d1b1a"), fontName='Helvetica', spaceAfter=4)
s_small = ParagraphStyle('Small', parent=styles['Normal'], fontSize=7.5, leading=10, textColor=HexColor("#6b6b6b"), fontName='Helvetica', spaceAfter=2)
s_price = ParagraphStyle('Price', parent=styles['Normal'], fontSize=22, leading=24, textColor=CHARCOAL, alignment=TA_CENTER, fontName='Helvetica-Bold')
s_price_sub = ParagraphStyle('PriceSub', parent=styles['Normal'], fontSize=7.5, leading=9, textColor=HexColor("#6b6b6b"), alignment=TA_CENTER, fontName='Helvetica', spaceAfter=6)
s_badge = ParagraphStyle('Badge', parent=styles['Normal'], fontSize=7, leading=9, textColor=colors.white, alignment=TA_CENTER, fontName='Helvetica-Bold')
s_table_header = ParagraphStyle('TableHeader', parent=styles['Normal'], fontSize=7, leading=9, textColor=colors.white, alignment=TA_CENTER, fontName='Helvetica-Bold')
s_table_cell = ParagraphStyle('TableCell', parent=styles['Normal'], fontSize=7.5, leading=10, textColor=CHARCOAL, alignment=TA_CENTER, fontName='Helvetica')
s_table_cell_left = ParagraphStyle('TableCellLeft', parent=s_table_cell, alignment=TA_LEFT, fontName='Helvetica-Bold', textColor=HexColor("#3b3532"))
s_table_cell_gold = ParagraphStyle('TableCellGold', parent=s_table_cell, textColor=GREEN, fontName='Helvetica-Bold')
s_small_center = ParagraphStyle('SmallCenter', parent=s_small, alignment=TA_CENTER)

def header_footer(canvas, doc):
    canvas.saveState()
    canvas.setFillColor(CHARCOAL)
    canvas.rect(0, A4[1]-14*mm, A4[0], 14*mm, stroke=0, fill=1)
    canvas.setFillColor(GOLD_LIGHT)
    canvas.setFont("Helvetica-Bold", 7)
    canvas.drawCentredString(A4[0]/2, A4[1]-8*mm, "DIRECT ORDERING  •  0% COMMISSION  •  YOU OWN EVERYTHING  •  7-DAY SETUP")
    canvas.setFont("Helvetica", 6)
    canvas.setFillColor(HexColor("#ffffffAA"))
    canvas.drawCentredString(A4[0]/2, A4[1]-11*mm, "Thai Courtyard  •  East Molesey  •  thaicourtyardmolesey.co.uk  •  07856 446509")
    canvas.setFillColor(HexColor("#9a9a9a"))
    canvas.setFont("Helvetica", 6)
    canvas.drawRightString(A4[0]-12*mm, 10*mm, f"{doc.page}")
    canvas.restoreState()

doc = SimpleDocTemplate(str(output), pagesize=A4, leftMargin=14*mm, rightMargin=14*mm, topMargin=18*mm, bottomMargin=12*mm, title="Pricing Tiers — Full Price Beat Breakdown vs eTakeawayMax & MealMap", author="Thai Courtyard")
story = []

# Logo — Thai Courtyard — use Thai Courtyard emblem
launchpad_path = pathlib.Path("public/images/logo-emblem-transparent.png")
logo_path = launchpad_path if launchpad_path.exists() else pathlib.Path("public/images/launchpad-logo.png")
if logo_path.exists():
    from PIL import Image as PILImage
    im = PILImage.open(str(logo_path)).convert("RGBA")
    # Preserve aspect: horizontal Launchpad logo vs square Thai logo
    bg = PILImage.new("RGBA", im.size, (255,255,255,0))
    # For PDF, composite on white if needed — Launchpad has dark blue bg already
    if logo_path.name == "launchpad-logo.png":
        # Horizontal logo 410x116 — use wider width, auto height
        tmp_logo = "/tmp/logo_for_pdf.png"
        # Resize proportionally to ~55mm wide
        target_w = int(55 * 11.8)  # ~649px at 300dpi
        aspect = im.size[1] / im.size[0]
        target_h = int(target_w * aspect)
        im2 = im.resize((target_w, target_h), PILImage.LANCZOS)
        im2.save(tmp_logo, "PNG")
        from reportlab.platypus import Image as RLImage
        story.append(RLImage(tmp_logo, width=55*mm, height=55*aspect*mm))
    else:
        bg = PILImage.new("RGB", im.size, (255,255,255))
        bg.paste(im, mask=im.split()[3])
        tmp_logo = "/tmp/logo_for_pdf.jpg"
        bg = bg.resize((680, 680), PILImage.LANCZOS)
        bg.save(tmp_logo, "JPEG", quality=92)
        from reportlab.platypus import Image as RLImage
        story.append(RLImage(tmp_logo, width=22*mm, height=22*mm))
    story.append(Spacer(1, 2*mm))
else:
    story.append(Spacer(1, 10*mm))

story.append(Paragraph("Stop Paying 35% + VAT to Online Ordering Platforms.<br/>Keep 100%* With Your Own Site.", s_title))
# Footnote for headline — Stripe fee disclosure
story.append(Paragraph("<font size=5 color='#9a9a9a'>*After Stripe 1.4% + 20p card fees — same on all. We take 0% commission; you keep the rest.</font>", ParagraphStyle('HeadFootnote', parent=s_small, alignment=TA_CENTER, fontSize=5, leading=6, textColor=HexColor("#9a9a9a"), spaceBefore=0, spaceAfter=1)))
story.append(Paragraph("Two simple tiers. No lock-in — your domain & data stay yours.", s_subtitle))
story.append(HRFlowable(width="30%", thickness=0.8, lineCap='round', color=GOLD, spaceBefore=2, spaceAfter=6, hAlign='CENTER'))
story.append(Spacer(1, 4*mm))

story.append(Spacer(1, 2*mm))  # win bar moved to beat intro

# Tiers header
story.append(Paragraph("Your Two Tiers", s_h1))
story.append(Paragraph("We work with what you have, or provide what you need at cost.", s_small))

# Lite table
lite_table = Table([
    [Paragraph('<font color="#ffffff"><b>MOST POPULAR FOR TAKEAWAYS — 7-DAY SETUP</b></font>', ParagraphStyle('PBadge', parent=s_small, alignment=TA_CENTER, textColor=colors.white))],
    [Paragraph('Lite — Direct Order', ParagraphStyle('CTitle', parent=s_h2, alignment=TA_CENTER, spaceBefore=2))],
    [Paragraph('<font size=20 color="#1d1b1a"><b>£599</b></font> <font size=8 color="#6b6b6b">setup</font>', ParagraphStyle('CPrice', parent=s_body, alignment=TA_CENTER))],
    [Paragraph('Have printer/system? We will work with it<br/><font size=7 color="#6b4226">Need anything? We provide it at cost</font>', ParagraphStyle('CSub', parent=s_small, alignment=TA_CENTER))],
    [HRFlowable(width="70%", thickness=0.4, color=SAND, hAlign='CENTER')],
    [Paragraph('<font size=7 color="#3b3532"><b>Ideal for:</b> Pizza, Chinese, Indian, Thai, kebab — 15-40 orders/day, collection only</font>', s_small)],
    [Paragraph('✓  Branded site + <b>/order</b> (30-min lead, pay on collection)<br/>✓  Menu, allergens, live pricing<br/>✓  Automatic kitchen printing — <b>we handle it free</b><br/>✓  Admin: Orders, Menu, Customers, Messages, Settings<br/>✓  Transparent video logo, Deliveroo link, 1-week setup', ParagraphStyle('CInc', parent=s_small, textColor=CHARCOAL, leading=11))],
    [Paragraph('<font color="#ffffff"><b>Then £29/mo</b> &nbsp;•&nbsp; No contracts, cancel anytime</font>', ParagraphStyle('CMonth', parent=s_small, alignment=TA_CENTER, textColor=colors.white, backColor=CHARCOAL, borderPadding=(6,0,6)))],
], colWidths=[82*mm])
lite_table.setStyle(TableStyle([
    ('BACKGROUND', (0,0), (-1,0), GOLD),
    ('ALIGN', (0,0), (-1,-1), 'CENTER'),
    ('VALIGN', (0,0), (-1,-1), 'TOP'),
    ('BOX', (0,0), (-1,-1), 0.8, GOLD_LIGHT),
    ('INNERGRID', (0,0), (-1,-1), 0.3, CREAM_DARK),
    ('BACKGROUND', (0,1), (-1,-2), colors.white),
    ('BACKGROUND', (0,-1), (-1,-1), CHARCOAL),
    ('TOPPADDING', (0,0), (-1,-1), 4),
    ('BOTTOMPADDING', (0,0), (-1,-1), 4),
    ('LEFTPADDING', (0,0), (-1,-1), 6),
    ('RIGHTPADDING', (0,0), (-1,-1), 6),
    ('ROUNDEDCORNERS', [6,6,6,6]),
]))

full_table = Table([
    [Paragraph('<font color="#c9a14a"><b>FOR DINE-IN RESTAURANTS — COURTYARD OS</b></font>', ParagraphStyle('PBadge2', parent=s_small, alignment=TA_CENTER, textColor=GOLD))],
    [Paragraph('Full — Courtyard OS', ParagraphStyle('CTitle2', parent=s_h2, alignment=TA_CENTER, spaceBefore=2))],
    [Paragraph('<font size=20 color="#1d1b1a"><b>£1,499</b></font> <font size=8 color="#6b6b6b">setup</font>', ParagraphStyle('CPrice2', parent=s_body, alignment=TA_CENTER))],
    [Paragraph('Have system? We will work with it<br/><font size=7 color="#6b4226">Need anything? We provide it at cost</font>', ParagraphStyle('CSub2', parent=s_small, alignment=TA_CENTER))],
    [HRFlowable(width="70%", thickness=0.4, color=SAND, hAlign='CENTER')],
    [Paragraph('<font size=7 color="#3b3532"><b>Ideal for:</b> Restaurants like Thai Courtyard (our pilot) — dine-in + collection + bookings</font>', s_small)],
    [Paragraph('✓  <b>Everything in Lite plus:</b><br/>✓  Book a Table, About, Reviews, Contact + SEO<br/>✓  Dashboard + Analytics (Sales, Food, Bookings)<br/>✓  Marketing, Social Studio, <b>Accounting CSVs</b> (QuickBooks/Xero/Sage/FreeAgent), Reports<br/>✓  Priority support & SEO — built to rank', ParagraphStyle('CInc2', parent=s_small, textColor=CHARCOAL, leading=11))],
    [Paragraph('<font color="#ffffff"><b>Then £49/mo</b> &nbsp;•&nbsp; No contracts</font>', ParagraphStyle('CMonth2', parent=s_small, alignment=TA_CENTER, textColor=colors.white, backColor=HexColor("#6b4226"), borderPadding=(6,0,6)))],
], colWidths=[82*mm])
full_table.setStyle(TableStyle([
    ('BACKGROUND', (0,0), (-1,0), CHARCOAL),
    ('ALIGN', (0,0), (-1,-1), 'CENTER'),
    ('VALIGN', (0,0), (-1,-1), 'TOP'),
    ('BOX', (0,0), (-1,-1), 0.8, HexColor("#282422")),
    ('INNERGRID', (0,0), (-1,-1), 0.3, CREAM_DARK),
    ('BACKGROUND', (0,1), (-1,-2), colors.white),
    ('BACKGROUND', (0,-1), (-1,-1), HexColor("#6b4226")),
    ('TOPPADDING', (0,0), (-1,-1), 4),
    ('BOTTOMPADDING', (0,0), (-1,-1), 4),
    ('LEFTPADDING', (0,0), (-1,-1), 6),
    ('RIGHTPADDING', (0,0), (-1,-1), 6),
    ('ROUNDEDCORNERS', [6,6,6,6]),
]))

tiers = Table([[lite_table, full_table]], colWidths=[86*mm, 86*mm], spaceBefore=4, spaceAfter=4)
tiers.setStyle(TableStyle([('VALIGN', (0,0), (-1,-1), 'TOP'), ('LEFTPADDING', (0,0), (-1,-1), 4), ('RIGHTPADDING', (0,0), (-1,-1), 4)]))
story.append(tiers)
story.append(Spacer(1, 2*mm))
story.append(Paragraph('<b>Hardware?</b> Already have it? We will work with it. Need anything? We can provide it at your expense.', ParagraphStyle('PrinterNote', parent=s_small, alignment=TA_CENTER, backColor=HexColor("#fff8e6"), borderPadding=(6,6,6), textColor=CHARCOAL)))
story.append(Spacer(1, 1*mm))
# --- What You Get - moved up so offer is clear before comparisons ---
story.append(Paragraph("What You Get — Your Domain & Data, No Lock-In", ParagraphStyle('WYGHead', parent=s_h2, spaceBefore=2, spaceAfter=1)))
story.append(Paragraph("Same stack as our pilot — your domain & customer data are yours to keep & export; the code & build stay with us, hosted & maintained.", s_small))
_wyg_style = ParagraphStyle('WYG', parent=s_small, fontSize=7, leading=9, spaceAfter=2)
_wyg_data = [
    [Paragraph('<font color="#c9a14a"><b>✓</b></font>  Bespoke site — fast, not a template', _wyg_style), Paragraph('<font color="#c9a14a"><b>✓</b></font>  Your <b>domain & customer data</b> — export anytime', _wyg_style)],
    [Paragraph('<font color="#c9a14a"><b>✓</b></font>  Auto kitchen print — <b>we handle it free</b>', _wyg_style), Paragraph('<font color="#c9a14a"><b>✓</b></font>  Deliveroo kept for delivery, direct for collection', _wyg_style)],
    [Paragraph('<font color="#c9a14a"><b>✓</b></font>  <b>Accounting CSVs</b> — QuickBooks/Xero/Sage/FreeAgent', _wyg_style), Paragraph('<font color="#c9a14a"><b>✓</b></font>  Live in 7 days — we build your menu', _wyg_style)],
]
_wyg_table = Table(_wyg_data, colWidths=[85*mm, 85*mm])
_wyg_table.setStyle(TableStyle([('VALIGN', (0,0), (-1,-1), 'TOP'), ('LEFTPADDING', (0,0), (-1,-1), 1), ('RIGHTPADDING', (0,0), (-1,-1), 1), ('TOPPADDING', (0,0), (-1,-1), 0), ('BOTTOMPADDING', (0,0), (-1,-1), 0)]))
story.append(_wyg_table)
story.append(Spacer(1, 2*mm))
# --- Pilot standout — replaces header pilot mention ---
story.append(Paragraph("Trusted by Thai Courtyard, East Molesey — Live & in Use", s_h2))
story.append(Paragraph("See it live: <b>thaicourtyardmolesey.co.uk</b> — same fast stack you'll get. Your admin below.", s_small))
# Admin preview images
import pathlib as _pl
from reportlab.platypus import Image as _RLImg
_admin1 = _pl.Path("public/images/admin-orders.png")
_admin2 = _pl.Path("public/images/admin-accounting.png")
if _admin1.exists() and _admin2.exists():
    # Use fixed height to keep layout tidy, preserve aspect via width
    _img1 = _RLImg(str(_admin1), width=58*mm, height=32*mm)
    _img1.hAlign = 'CENTER'
    _img2 = _RLImg(str(_admin2), width=58*mm, height=32*mm)
    _img2.hAlign = 'CENTER'
    _cap_style = ParagraphStyle('Cap', parent=s_small, alignment=TA_CENTER, fontSize=6.5, leading=8, textColor=HexColor("#6b6b6b"), spaceBefore=2)
    _admin_table = Table([
        [_img1, _img2],
        [Paragraph("<b>Orders</b> — live orders, statuses, kitchen print <font size=6 color='#888888'>(illustrative)</font>", _cap_style), Paragraph("<b>Accounting</b> — QuickBooks / Xero / Sage / FreeAgent CSVs <font size=6 color='#888888'>(illustrative)</font>", _cap_style)]
    ], colWidths=[80*mm, 80*mm])
    _admin_table.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('LEFTPADDING', (0,0), (-1,-1), 3),
        ('RIGHTPADDING', (0,0), (-1,-1), 3),
        ('TOPPADDING', (0,0), (-1,-1), 2),
        ('BOTTOMPADDING', (0,0), (-1,-1), 2),
        ('BOX', (0,0), (-1,0), 0.4, HexColor("#e5d9c3")),
        ('BOX', (0,0), (0,0), 0.4, HexColor("#e5d9c3")),
        ('BOX', (0,0), (-1,0), 0.4, HexColor("#e5d9c3")),
        ('ROUNDEDCORNERS', [6,6,6,6]),
    ]))
    story.append(_admin_table)
    story.append(Spacer(1, 2*mm))
    # pilot note removed to save space - header already covers it
    story.append(Spacer(1, 0.5*mm))
# --- cost table follows naturally --- 
# --- saving at a glance - moved from top so offer comes first ---
win_data = [
    [Paragraph('<font color="#1d1b1a"><b>Lite £29/mo</b> vs eTakeaway Gold £63/mo</font>', s_table_cell), Paragraph('<font color="#1d1b1a"><b>£34/mo saved</b></font>', s_table_cell), Paragraph('<font color="#1d1b1a"><b>vs MealMap £50/mo — £21/mo saved</b></font>', s_table_cell)],
]
win_table = Table(win_data, colWidths=[60*mm, 48*mm, 67*mm])
win_table.setStyle(TableStyle([
    ('BACKGROUND', (0,0), (-1,-1), HexColor("#fff8e6")),
    ('ROUNDEDCORNERS', [4,4,4,4]),
    ('BOX', (0,0), (-1,-1), 0.6, GOLD_LIGHT),
    ('INNERGRID', (0,0), (-1,-1), 0.4, GOLD_LIGHT),
    ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
    ('TOPPADDING', (0,0), (-1,-1), 4),
    ('BOTTOMPADDING', (0,0), (-1,-1), 4),
]))
story.append(Paragraph("The saving when you switch", ParagraphStyle('SaveLabel', parent=s_small, alignment=TA_CENTER, fontSize=7, leading=8, textColor=HexColor("#6b4226"), spaceBefore=1, spaceAfter=1)))
story.append(win_table)
story.append(Spacer(1, 3*mm))
# === FULL PRICE BEAT BREAKDOWN ===
story.append(Paragraph("Full Price Beat Breakdown — You vs eTakeawayMax & MealMap", s_h1))
story.append(Paragraph("Both competitors are 0% to you too — so compare the <b>real total cost + who charges your customer</b>. All prices ex VAT, Nov 2026 public pages. Stripe/PayPal fees (1.4%+20p) extra on all — you keep the rest.", s_small))

# Cost maths table - Year1, Year2, 3-year
# Columns: Metric | Lite (BYO) | Lite+Star | eTakeaway Gold | MealMap | Note
hdr_style = ParagraphStyle('HdrSmall', parent=s_table_header, fontSize=6.5, leading=8)
cell = ParagraphStyle('CellSmall', parent=s_table_cell, fontSize=6.5, leading=8)
cell_left = ParagraphStyle('CellLeftSm', parent=cell, alignment=TA_LEFT, fontName='Helvetica-Bold', textColor=HexColor("#3b3532"))
cell_green = ParagraphStyle('CellGreenSm', parent=cell, textColor=GREEN, fontName='Helvetica-Bold')
cell_red = ParagraphStyle('CellRedSm', parent=cell, textColor=RED)

cost_headers = [
    Paragraph('<b></b>', hdr_style),
    Paragraph('<b>eTakeawayMax<br/>Gold £14.50/wk</b>', hdr_style),
    Paragraph('<b>MealMap<br/>£49.99/mo</b>', hdr_style),
    Paragraph('<b>YOU — Lite<br/>Have it?</b>', hdr_style),
    Paragraph('<b>YOU — Lite<br/>Need it? +£199</b>', hdr_style),
]
cost_rows_raw = [
    ['Monthly rent', '£62.83<br/><font size=5>(£14.50×52÷12)</font>', '£49.99', '£29', '£29'],
    ['Year 1 total', '£953<br/><font size=5>£754+£199</font>', '£600<br/><font size=5>£49.99×12</font>', '<b>£947</b><br/><font size=5>£599+£348</font>', '£1,146<br/><font size=5>£599+£199+£348</font>'],
    ['Year 2+ /yr', '£754', '£600', '<b>£348</b>', '<b>£348</b>'],
    ['3-Year total', '£2,461<br/><font size=5>£953+£754×2</font>', '£1,800', '<b>£1,643</b><br/><font size=5>£947+£348×2</font>', '£1,842'],
    ['Save vs eTakeaway', '—', '—', '<b><font color="#1d7a3a">£818 / 3yr</font></b>', '£619 / 3yr'],
    ['Save vs MealMap', '—', '—', '<b><font color="#1d7a3a">£157 / 3yr</font></b>*', '−£42 / 3yr'],
]
cost_data = [cost_headers]
for r in cost_rows_raw:
    row = [Paragraph(f'<b>{r[0]}</b>', cell_left)]
    for i, c in enumerate(r[1:]):
        # Green for your wins
        if i in (2,3) and r[0] in ("Year 2+ /yr", "3-Year total"):
            row.append(Paragraph(c, cell_green))
        else:
            # Handle saves row green
            if "Save" in r[0] and i in (2,3):
                row.append(Paragraph(c, cell_green))
            else:
                row.append(Paragraph(c, cell))
    cost_data.append(row)

ct_cost = Table(cost_data, colWidths=[28*mm, 36*mm, 28*mm, 28*mm, 32*mm], repeatRows=1)
ct_cost.setStyle(TableStyle([
    ('BACKGROUND', (0,0), (-1,0), CHARCOAL),
    ('TEXTCOLOR', (0,0), (-1,0), colors.white),
    ('ALIGN', (0,0), (-1,-1), 'CENTER'),
    ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
    ('GRID', (0,0), (-1,-1), 0.4, HexColor("#d9c9a5")),
    ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, HexColor("#fcfaf5")]),
    ('BACKGROUND', (3,1), (4,-1), GREEN_BG),
    ('TOPPADDING', (0,0), (-1,-1), 4),
    ('BOTTOMPADDING', (0,0), (-1,-1), 4),
    ('LEFTPADDING', (0,0), (-1,-1), 3),
    ('RIGHTPADDING', (0,0), (-1,-1), 3),
    ('ROUNDEDCORNERS', [5,5,5,5]),
]))
story.append(ct_cost)
story.append(Spacer(1, 1.5*mm))
story.append(Paragraph('* 3-year Lite £1,643 vs MealMap £1,800 = £157 saved. Need hardware? Add ~£199 once — still £619 cheaper than eTakeaway Gold. MealMap looks cheaper Year 1, but Year 2+ Lite is £252/yr cheaper (£348 vs £600) and has no customer fee. eTakeaway Gold is £34/mo more than Lite forever. Prices: etakeawaymax.co.uk/packages (Silver £10, Gold £14.50, Platinum £20/wk) — printer £199 inc VAT. mealmapstore.co.uk — Fixed £49.99. Stripe fees extra on all.', s_small))
story.append(Spacer(1, 2*mm))

# Highlight Year2 onwards big save box
save_box = Table([
    [Paragraph('<b>After Year 1 you pay:</b>', s_table_cell), Paragraph('<font color="#1d7a3a"><b>Lite £29/mo vs eTakeaway £63/mo → £34/mo saved (£408/yr)</b></font>', ParagraphStyle('SaveBig', parent=s_table_cell, textColor=GREEN, fontName='Helvetica-Bold')), Paragraph('<font color="#1d7a3a"><b>Lite £29 vs MealMap £50 → £21/mo saved (£252/yr) + no customer fee</b></font>', ParagraphStyle('SaveBig2', parent=s_table_cell, textColor=GREEN, fontName='Helvetica-Bold'))]
], colWidths=[34*mm, 68*mm, 68*mm])
save_box.setStyle(TableStyle([
    ('BACKGROUND', (0,0), (-1,-1), HexColor("#fff8e6")),
    ('BOX', (0,0), (-1,-1), 0.6, GOLD_LIGHT),
    ('INNERGRID', (0,0), (-1,-1), 0.4, GOLD_LIGHT),
    ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
    ('TOPPADDING', (0,0), (-1,-1), 5),
    ('BOTTOMPADDING', (0,0), (-1,-1), 5),
    ('ROUNDEDCORNERS', [5,5,5,5]),
]))
story.append(save_box)
story.append(Spacer(1, 4*mm))

# Feature beat matrix vs eTakeaway & MealMap
story.append(Paragraph("Feature Beat — What They Don’t Give You", s_h2))
story.append(Paragraph("Both are 0% — so check <b>hidden costs, ownership, and what your customer pays</b>. This is your pitch script.", s_small))

feat_hdr = [
    Paragraph('<b></b>', hdr_style),
    Paragraph('<b>eTakeawayMax<br/>Gold</b>', hdr_style),
    Paragraph('<b>MealMap</b>', hdr_style),
    Paragraph('<b>YOU — Lite</b>', ParagraphStyle('HdrGold', parent=hdr_style, textColor=GOLD_LIGHT)),
    Paragraph('<b>YOU — Full</b>', ParagraphStyle('HdrGold2', parent=hdr_style, textColor=GOLD_LIGHT)),
]
feat_rows_raw = [
    ["0% commission to you", "✓ 0%", "✓ 0%", "<b>✓ 0%</b>", "<b>✓ 0%</b>"],
    ["Customer pays extra fee?", "No*<br/><font size=5>you add 50-60p</font>", "<b><font color=\"#b42318\">YES — platform fee</font></b><br/><font size=5>kills conversion</font>", "<b><font color=\"#1d7a3a\">NO</font></b>", "<b><font color=\"#1d7a3a\">NO</font></b>"],
    ["You own domain & data", "<font color=\"#b42318\">No</font> — they take control of domain", "No — on mealmapstore", "<b><font color=\"#1d7a3a\">YES</font></b>", "<b><font color=\"#1d7a3a\">YES</font></b>"],
    ["Hardware forced?", "£199 printer", "GPRS only", "<b>We work with it</b>", "<b>We work with it</b>"],
    ["Apps", "£14.50 inc but <font size=5>you pay Apple £79 + Google $25</font>", "Single app inc", "Website only (fast)", "Website + SEO"],
    ["Auto-print", "Wi-Fi printer", "GPRS + smart confirm", "<b>Automatic</b>", "<b>Automatic</b>"],
    ["Bookings / SEO", "Platinum only", "No", "No (by design)", "<b>YES</b> — Book, Reviews, SEO"],
    ["Analytics / CRM / Accounting", "No", "Menu only", "<b>YES</b> — Customers, Orders, Messages", "<b>YES</b> — Sales, Food, Reports + Accounting CSVs"],
    ["Contract", "Rolling 12-mo*<br/><font size=5>30d before renewal / 7d notice — conflicting</font>", "—", "<b>None</b>", "<b>None</b>"],
]

feat_data = [feat_hdr]
for r in feat_rows_raw:
    row = [Paragraph(f'<b>{r[0]}</b>', ParagraphStyle('FLeft', parent=cell, alignment=TA_LEFT, fontName='Helvetica-Bold', fontSize=6.5, leading=8))]
    for i, c in enumerate(r[1:]):
        bg = None
        if i >= 2:
            # your columns green bg
            bg = GREEN_BG
        # color the YES/NO
        row.append(Paragraph(c.replace("\n","<br/>"), ParagraphStyle(f'F{i}', parent=cell, backColor=bg, textColor=CHARCOAL)))
    feat_data.append(row)

ft = Table(feat_data, colWidths=[30*mm, 36*mm, 36*mm, 40*mm, 40*mm], repeatRows=1)
ft.setStyle(TableStyle([
    ('BACKGROUND', (0,0), (-1,0), CHARCOAL),
    ('ALIGN', (0,0), (-1,-1), 'CENTER'),
    ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
    ('GRID', (0,0), (-1,-1), 0.4, HexColor("#d9c9a5")),
    ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, HexColor("#fcfaf5")]),
    ('BACKGROUND', (3,1), (4,-1), GREEN_BG),
    ('TOPPADDING', (0,0), (-1,-1), 4),
    ('BOTTOMPADDING', (0,0), (-1,-1), 4),
    ('LEFTPADDING', (0,0), (-1,-1), 3),
    ('RIGHTPADDING', (0,0), (-1,-1), 3),
    ('ROUNDEDCORNERS', [5,5,5,5]),
]))
story.append(ft)
story.append(Spacer(1, 1.5*mm))
story.append(Paragraph('* eTakeawayMax FAQ: “You could cover the cost … through a combination of service charge (50 to 60p) and tips. This way eTakeawayMax becomes zero commission, zero cost” — that’s still your customer paying. Their packages page says “Extra charges for … more than one menu, or more than one branch. Prices assume a standard evening-trade takeaway with one menu.” MealMap “Users are instead charged a modest platform fee” (mealmap.co.uk/sell-with-us). Your Lite charges the customer <b>nothing extra</b> — menu price only.', s_small))
story.append(Spacer(1, 2*mm))

# Warning box for MealMap platform fee
warn = Table([
    [Paragraph('<b>⚠ MealMap warning to use in pitches:</b>  “We don’t charge you — we charge your diner.” That <b>modest platform fee</b> (amount shown at checkout) drives customers back to Just Eat. <b>Lite has no platform fee — better conversion, same 0% to you.</b>', ParagraphStyle('Warn', parent=s_small, textColor=RED, fontName='Helvetica-Bold', leading=10, alignment=TA_LEFT, borderPadding=(6,6,6)))]
], colWidths=[182*mm])
warn.setStyle(TableStyle([
    ('BACKGROUND', (0,0), (-1,-1), HexColor("#fef2f2")),
    ('BOX', (0,0), (-1,-1), 0.6, RED),
    ('ROUNDEDCORNERS', [5,5,5,5]),
]))
story.append(warn)
story.append(Spacer(1, 4*mm))

# Multi-site bundle
story.append(Paragraph("Multi-Site Bundle — Legend Kebab Example (3 Restaurants)", s_h2))
story.append(Paragraph("Same Lite, one admin to see all 3. Keep your existing kit, sack the flat monthly fee (Ordara POA) or £63/£50 each.", s_small))
bundle_data = [
    [Paragraph('<b></b>', s_table_header), Paragraph('<b>Ordara<br/>3 sites</b>', s_table_header), Paragraph('<b>eTakeaway Gold<br/>3 sites</b>', s_table_header), Paragraph('<b>MealMap<br/>3 sites</b>', s_table_header), Paragraph('<b>You — Lite Bundle<br/>3 sites</b>', ParagraphStyle('HGold', parent=s_table_header, textColor=GOLD_LIGHT))],
    [Paragraph('Year 1', s_table_cell_left), Paragraph('From £1,299*<br/><font size=5>POA monthly</font>', s_table_cell), Paragraph('£2,859<br/><font size=5>£2,262+£597</font>', s_table_cell), Paragraph('£1,800', s_table_cell), Paragraph('<b><font color="#1d7a3a">£2,447</font></b><br/><font size=5>£1,499+£948</font>', s_table_cell_gold)],
    [Paragraph('Year 2+ /yr', s_table_cell_left), Paragraph('POA*', s_table_cell), Paragraph('£2,262', s_table_cell), Paragraph('£1,800', s_table_cell), Paragraph('<b><font color="#1d7a3a">£948</font></b><br/><font size=5>£79×12</font>', s_table_cell_gold)],
    [Paragraph('Save vs you Y1', s_table_cell_left), Paragraph('<font color="#6b6b6b">POA* more</font>', s_table_cell), Paragraph('£412 more', s_table_cell), Paragraph('£647 less*', s_table_cell), Paragraph('<b>BASELINE</b>', s_table_cell_gold)],
    [Paragraph('Save vs you Y2+', s_table_cell_left), Paragraph('<font color="#6b6b6b">POA* more</font>', s_table_cell), Paragraph('£1,314 more', s_table_cell), Paragraph('£852 more', s_table_cell), Paragraph('<b>BASELINE</b>', s_table_cell_gold)],
]
bt = Table(bundle_data, colWidths=[24*mm, 38*mm, 38*mm, 32*mm, 42*mm])
bt.setStyle(TableStyle([
    ('BACKGROUND', (0,0), (-1,0), CHARCOAL),
    ('ALIGN', (0,0), (-1,-1), 'CENTER'),
    ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
    ('GRID', (0,0), (-1,-1), 0.4, HexColor("#d9c9a5")),
    ('BACKGROUND', (0,1), (0,-1), CREAM),
    ('BACKGROUND', (-1,1), (-1,-1), GREEN_BG),
    ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, HexColor("#fcfaf5")]),
    ('TOPPADDING', (0,0), (-1,-1), 5),
    ('BOTTOMPADDING', (0,0), (-1,-1), 5),
    ('ROUNDEDCORNERS', [5,5,5,5]),
]))
story.append(bt)
story.append(Spacer(1, 1.5*mm))
story.append(Paragraph('* MealMap Year 1 £1,800 is £647 cheaper than your bundle Year 1 — but charges your diners forever + you don’t own the site. Year 2 you are £852/yr cheaper and own everything. Example profit on 3-site Lite bundle after ~£10/mo infra per site: <b>~£2,087 Year 1 (~£58/mo/site)</b> ex VAT.', s_small))
story.append(Spacer(1, 2*mm))

# Head-to-head vs Ordara/eTakeaway/MealMap summary (keep existing)
story.append(Paragraph("Head to Head — All 5 at a Glance", s_h2))
comp_headers = [
    Paragraph('<b></b>', s_table_header),
    Paragraph('<b>Ordara<br/>Online</b>', s_table_header),
    Paragraph('<b>eTakeaway<br/>Gold</b>', s_table_header),
    Paragraph('<b>MealMap</b>', s_table_header),
    Paragraph('<b>YOU — Lite</b>', ParagraphStyle('HGoldHead', parent=s_table_header, textColor=GOLD_LIGHT)),
    Paragraph('<b>YOU — Full</b>', ParagraphStyle('HGoldHead2', parent=s_table_header, textColor=GOLD_LIGHT)),
]
comp_rows = [
    ["Upfront", "£1,299", "£0", "£0", "<b>£599</b>", "<b>£1,499</b>"],
    ["Printer", "Inc", "£199", "GPRS inc", "We work with it", "We work with it"],
    ["Monthly", "POA*", "£63", "£49.99", "<b>£29</b>", "<b>£49</b>"],
    ["For 3 sites", "POA*", "£189/mo", "£150/mo", "<b>£79/mo</b>", "£129/mo*"],
    ["Commission", "0%", "0%", "0%*<br/><font size=5>customer fee</font>", "<b>0%</b>", "<b>0%</b>"],
    ["Needs their EPOS?", "YES", "No", "No", "<b>No</b>", "<b>No</b>"],
    ["You own data?", "No", "No", "No", "<b>YES</b>", "<b>YES</b>"],
    ["Auto-print", "Included", "Included", "Included", "<b>Included</b>", "<b>Included</b>"],
    ["Contract", "No min", "12-mo rolling", "—", "<b>None</b>", "<b>None</b>"],
]
comp_data = [comp_headers]
for r in comp_rows:
    row = [Paragraph(f'<b>{r[0]}</b>', ParagraphStyle('CLeft', parent=s_table_cell, alignment=TA_LEFT, fontName='Helvetica-Bold', fontSize=6.5))]
    for i, c in enumerate(r[1:]):
        style = s_table_cell
        if i >= 3:
            style = ParagraphStyle(f'CGold{i}', parent=s_table_cell, textColor=GREEN, fontName='Helvetica-Bold', backColor=GREEN_BG)
            c = c.replace("\n", "<br/>")
            row.append(Paragraph(c, style))
        else:
            row.append(Paragraph(c.replace("\n", "<br/>"), style))
    comp_data.append(row)

ct = Table(comp_data, colWidths=[24*mm, 26*mm, 28*mm, 28*mm, 36*mm, 36*mm], repeatRows=1)
ct.setStyle(TableStyle([
    ('BACKGROUND', (0,0), (-1,0), CHARCOAL),
    ('ALIGN', (0,0), (-1,-1), 'CENTER'),
    ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
    ('GRID', (0,0), (-1,-1), 0.4, HexColor("#d9c9a5")),
    ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, HexColor("#fcfaf5")]),
    ('BACKGROUND', (4,1), (5,-1), GREEN_BG),
    ('TOPPADDING', (0,0), (-1,-1), 4),
    ('BOTTOMPADDING', (0,0), (-1,-1), 4),
    ('ROUNDEDCORNERS', [5,5,5,5]),
]))
story.append(ct)
story.append(Spacer(1, 1.5*mm))
story.append(Paragraph('* Multisite Full £129/mo = 3×£49 − £18 bundle discount. All ex VAT. Ordara monthly POA — from £1,299 upfront per site per ordara.co.uk/pricing. Sources Nov 2026.', s_small))
story.append(Spacer(1, 3*mm))

# How it works
cta_data = [[
    Paragraph('<b>Ready to keep your 35% + VAT?</b><br/><font size=8>Live demo: thaicourtyardmolesey.co.uk → /order</font>', ParagraphStyle('CTABig', parent=s_body, alignment=TA_CENTER, textColor=colors.white, fontName='Helvetica-Bold', leading=12)),
    Paragraph('<b>07856 446509</b><br/><font size=7>thaicourtyardmolesey.co.uk<br/>East Molesey, UK</font>', ParagraphStyle('CTAContact', parent=s_small, alignment=TA_CENTER, textColor=GOLD_LIGHT, fontName='Helvetica-Bold'))
]]
cta = Table(cta_data, colWidths=[110*mm, 56*mm])
cta.setStyle(TableStyle([('BACKGROUND', (0,0), (-1,-1), CHARCOAL), ('VALIGN', (0,0), (-1,-1), 'MIDDLE'), ('TOPPADDING', (0,0), (-1,-1), 10), ('BOTTOMPADDING', (0,0), (-1,-1), 10), ('LEFTPADDING', (0,0), (-1,-1), 8), ('RIGHTPADDING', (0,0), (-1,-1), 8), ('ROUNDEDCORNERS', [8,8,8,8])]))
story.append(cta)
story.append(Spacer(1, 4*mm))
# Pricing Notes — flows naturally, no forced blank page
story.append(Spacer(1, 3*mm))
story.append(HRFlowable(width="100%", thickness=0.6, color=HexColor("#e5d9c3"), spaceBefore=2, spaceAfter=2))
story.append(Paragraph("Pricing Notes & Next Steps", ParagraphStyle('PNHead', parent=s_h1, spaceBefore=6, spaceAfter=3)))
story.append(Paragraph("How we keep it cheap and you keep control — and how to go live in 7 days.", ParagraphStyle('PNSub', parent=s_small, spaceBefore=0, spaceAfter=4)))
notes = [
    ["<b>What’s included?</b>", "Your branded site instance hosted & maintained (colours/logo), menu build, Stripe & print, admin, 7-day support. You keep Deliveroo. Code/build is our IP — licensed while subscribed."],
    ["<b>Who owns what?</b>", "You own domain, brand & customer data — export CSV anytime. We own code/build & platform, hosted for you. Cancel anytime; we export & redirect domain."],
    ["<b>VAT & fees?</b>", "All ex VAT. Stripe 1.4% + 20p only fee. No SMS or MealMap-style customer fee."],
    ["<b>Contracts?</b>", "Monthly rolling. No 12-mo lock. 30 days notice to cancel."],
    ["<b>Multi-site?</b>", "Lite Bundle £1,499 + £79/mo for 3 sites. Win Year 2 by £852-£2,616/yr."],
    ["<b>Hardware?</b>", "Have it? We work with it. Need it? At cost."],
]
for title, desc in notes:
    story.append(Paragraph(f"<font color='#c9a14a'><b>▸</b></font>  <b>{title[3:-4]}</b> — {desc}", ParagraphStyle('NoteBullet', parent=s_small, leftIndent=6, leading=9, spaceAfter=1.5, fontSize=6.5)))
story.append(Spacer(1, 2*mm))
# Next steps flow
steps2 = Table([
    [Paragraph('<b>1. Demo</b><br/><font size=7>Try the live demo at thaicourtyardmolesey.co.uk/order</font>', s_small), Paragraph('<b>2. Setup</b><br/><font size=7>We build your menu & connect everything in 7 days</font>', s_small), Paragraph('<b>3. Keep 35% + VAT</b><br/><font size=7>Go live — orders print, money in your account</font>', s_small)],
], colWidths=[56*mm, 56*mm, 56*mm])
steps2.setStyle(TableStyle([('BACKGROUND', (0,0), (-1,-1), CREAM), ('BOX', (0,0), (-1,-1), 0.4, SAND), ('INNERGRID', (0,0), (-1,-1), 0.4, SAND), ('VALIGN', (0,0), (-1,-1), 'TOP'), ('TOPPADDING', (0,0), (-1,-1), 4), ('BOTTOMPADDING', (0,0), (-1,-1), 4), ('ROUNDEDCORNERS', [6,6,6,6])]))
story.append(steps2)
story.append(Spacer(1, 3*mm))
story.append(Paragraph("Questions? Call <b>07856 446509</b> or visit <b>thaicourtyardmolesey.co.uk</b> — we’ll show you the Thai Courtyard stack live.", ParagraphStyle('FinalNote', parent=s_small, alignment=TA_CENTER, textColor=CHARCOAL, fontName='Helvetica-Bold', backColor=HexColor('#fff8e6'), borderPadding=(4,4,4), fontSize=7, leading=9)))
# sources footer note
story.append(Spacer(1, 2*mm))
story.append(Paragraph('Sources: etakeawaymax.co.uk/packages, mealmapstore.co.uk, mealmap.co.uk/sell-with-us, ordara.co.uk/pricing (Nov 2026)', ParagraphStyle('Sources', parent=s_small, fontSize=6, leading=8, textColor=HexColor('#9a9a9a'))))

doc.build(story, onFirstPage=header_footer, onLaterPages=header_footer)
print(f"PDF saved to {output} — {output.stat().st_size} bytes")