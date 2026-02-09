import io
import os
from datetime import datetime
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import mm, cm
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, Image, HRFlowable
)
from reportlab.lib.enums import TA_LEFT, TA_RIGHT, TA_CENTER


BRAND_BLUE = colors.HexColor("#1a3a5c")
BRAND_LIGHT = colors.HexColor("#f0f4f8")
HEADER_BG = colors.HexColor("#1a3a5c")
ROW_ALT = colors.HexColor("#f7f9fc")

LOGO_ORIG_W = 3201
LOGO_ORIG_H = 882
LOGO_ASPECT = LOGO_ORIG_W / LOGO_ORIG_H


def _fmt_currency(val, currency="MXN"):
    try:
        if currency == "USD":
            return f"USD ${val:,.2f}"
        return f"${val:,.2f}"
    except (TypeError, ValueError):
        return "$0.00"


def _fmt_date(dt_val):
    if not dt_val:
        return datetime.now().strftime("%d-%b-%y")
    if isinstance(dt_val, str):
        try:
            dt_val = datetime.fromisoformat(dt_val.replace("Z", "+00:00"))
        except Exception:
            return dt_val
    return dt_val.strftime("%d-%b-%y")


def generate_quote_pdf(quote_data: dict) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        leftMargin=2 * cm,
        rightMargin=2 * cm,
        topMargin=1.5 * cm,
        bottomMargin=2 * cm,
    )

    styles = getSampleStyleSheet()

    style_normal = ParagraphStyle(
        "CustomNormal", parent=styles["Normal"],
        fontSize=9, leading=12, textColor=colors.HexColor("#333333"),
    )
    style_bold = ParagraphStyle(
        "CustomBold", parent=style_normal,
        fontName="Helvetica-Bold",
    )
    style_header = ParagraphStyle(
        "CustomHeader", parent=styles["Normal"],
        fontSize=14, fontName="Helvetica-Bold",
        textColor=BRAND_BLUE, leading=18,
    )
    style_section = ParagraphStyle(
        "SectionTitle", parent=styles["Normal"],
        fontSize=11, fontName="Helvetica-Bold",
        textColor=BRAND_BLUE, leading=16,
        spaceBefore=12, spaceAfter=6,
    )
    style_table_header = ParagraphStyle(
        "TableHeader", parent=styles["Normal"],
        fontSize=9, fontName="Helvetica-Bold",
        textColor=colors.white, leading=12,
    )
    style_terms = ParagraphStyle(
        "Terms", parent=style_normal,
        fontSize=8, leading=11, textColor=colors.HexColor("#555555"),
    )
    style_signature = ParagraphStyle(
        "Signature", parent=style_normal,
        fontSize=9, alignment=TA_CENTER, textColor=colors.HexColor("#333333"),
    )

    elements = []

    customer = quote_data.get("customer", {}) or {}
    folio = quote_data.get("folio", "")
    created_at = quote_data.get("created_at", "")
    city = quote_data.get("city", "")
    project_desc = quote_data.get("project_description", "")
    customer_name = customer.get("name", quote_data.get("customer_name", ""))
    contact_name = customer.get("contact_name", "")

    folio_short = folio
    parts = folio.split(" ", 1)
    if len(parts) > 0:
        folio_num = parts[0].replace("COT-", "")
        folio_short = folio_num

    logo_path = os.path.join(os.path.dirname(__file__), "..", "..", "..", "frontend", "public", "logo-intelico.jpg")
    logo_path = os.path.abspath(logo_path)

    logo_display_w = 4.8 * cm
    logo_display_h = logo_display_w / LOGO_ASPECT

    row1_left = []
    if os.path.exists(logo_path):
        try:
            logo = Image(logo_path, width=logo_display_w, height=logo_display_h)
            logo.hAlign = "LEFT"
            row1_left.append(logo)
        except Exception:
            row1_left.append(Paragraph("<b>INTÉLICO</b>", style_header))
    else:
        row1_left.append(Paragraph("<b>INTÉLICO</b>", style_header))

    info_right = f"""
    <b>COT:</b> {folio_short}<br/>
    <b>FECHA:</b> {_fmt_date(created_at)}<br/>
    <b>CIUDAD:</b> {city or 'N/A'}
    """
    right_style = ParagraphStyle(
        "RightInfo", parent=style_normal,
        alignment=TA_RIGHT, fontSize=9, leading=13,
    )

    header_table = Table(
        [[row1_left[0], Paragraph(info_right, right_style)]],
        colWidths=[10 * cm, 7 * cm],
    )
    header_table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ALIGN", (1, 0), (1, 0), "RIGHT"),
    ]))
    elements.append(header_table)
    elements.append(Spacer(1, 8 * mm))

    info_table_data = [
        [Paragraph("<b>PROYECTO:</b>", style_bold), Paragraph(customer_name or 'N/A', style_normal)],
        [Paragraph("<b>SOLICITA:</b>", style_bold), Paragraph(contact_name or customer_name or 'N/A', style_normal)],
    ]
    info_table = Table(info_table_data, colWidths=[3 * cm, 14 * cm])
    info_table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
    ]))
    elements.append(info_table)
    elements.append(Spacer(1, 2 * mm))

    elements.append(HRFlowable(width="100%", thickness=1, color=BRAND_BLUE, spaceAfter=4 * mm, spaceBefore=2 * mm))

    if project_desc:
        elements.append(Paragraph("<b>Descripción del proyecto</b>", style_section))
        elements.append(Paragraph(project_desc, style_normal))
        elements.append(Spacer(1, 4 * mm))

    currency = quote_data.get("currency", "MXN") or "MXN"
    exchange_rate = quote_data.get("exchange_rate")

    elements.append(Paragraph("<b>Inversión</b>", style_section))
    elements.append(Spacer(1, 2 * mm))

    versions = quote_data.get("versions", [])
    current_ver = quote_data.get("current_version", 1)
    version_items = []
    for v in versions:
        if v.get("version") == current_ver:
            version_items = v.get("items", [])
            break
    if not version_items and versions:
        version_items = versions[-1].get("items", [])

    table_header = [
        Paragraph("<b>SKU</b>", style_table_header),
        Paragraph("<b>Concepto</b>", style_table_header),
        Paragraph("<b>Cant.</b>", style_table_header),
        Paragraph("<b>P./ Unitario</b>", style_table_header),
        Paragraph("<b>Importe</b>", style_table_header),
    ]

    table_data = [table_header]
    grand_total = 0

    for item in version_items:
        sku = str(item.get("product_sku", "") or "")
        desc = item.get("description", "")
        qty = item.get("quantity", 0)
        unit_price = item.get("unit_price", 0)
        importe = qty * unit_price
        grand_total += importe

        table_data.append([
            Paragraph(sku, style_normal),
            Paragraph(desc, style_normal),
            Paragraph(str(int(qty) if qty == int(qty) else qty), ParagraphStyle("Qty", parent=style_normal, alignment=TA_CENTER)),
            Paragraph(_fmt_currency(unit_price, currency), ParagraphStyle("Price", parent=style_normal, alignment=TA_RIGHT)),
            Paragraph(_fmt_currency(importe, currency), ParagraphStyle("Amount", parent=style_normal, alignment=TA_RIGHT)),
        ])

    total_row = [
        "", "", "",
        Paragraph(f"<b>Total {currency}</b>", ParagraphStyle("TotalLabel", parent=style_bold, alignment=TA_RIGHT)),
        Paragraph(f"<b>{_fmt_currency(grand_total, currency)}</b>", ParagraphStyle("TotalVal", parent=style_bold, alignment=TA_RIGHT)),
    ]
    table_data.append(total_row)

    if currency == "USD" and exchange_rate:
        total_mxn = grand_total * exchange_rate
        table_data.append([
            "", "", "",
            Paragraph(f"<b>T.C.</b>", ParagraphStyle("XRateLabel", parent=style_normal, alignment=TA_RIGHT, fontSize=8)),
            Paragraph(f"${exchange_rate:,.2f}", ParagraphStyle("XRateVal", parent=style_normal, alignment=TA_RIGHT, fontSize=8)),
        ])
        table_data.append([
            "", "", "",
            Paragraph("<b>Total MXN</b>", ParagraphStyle("TotalMXNLabel", parent=style_bold, alignment=TA_RIGHT)),
            Paragraph(f"<b>{_fmt_currency(total_mxn)}</b>", ParagraphStyle("TotalMXNVal", parent=style_bold, alignment=TA_RIGHT)),
        ])

    col_widths = [2.5 * cm, 7.5 * cm, 1.5 * cm, 2.8 * cm, 2.8 * cm]
    items_table = Table(table_data, colWidths=col_widths, repeatRows=1)

    table_style_cmds = [
        ("BACKGROUND", (0, 0), (-1, 0), HEADER_BG),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, 0), 9),
        ("BOTTOMPADDING", (0, 0), (-1, 0), 8),
        ("TOPPADDING", (0, 0), (-1, 0), 8),
        ("ALIGN", (2, 0), (2, -1), "CENTER"),
        ("ALIGN", (3, 0), (4, -1), "RIGHT"),
        ("GRID", (0, 0), (-1, -2), 0.5, colors.HexColor("#dee2e6")),
        ("LINEBELOW", (0, -1), (-1, -1), 1, BRAND_BLUE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 1), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 1), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
    ]

    for i in range(1, len(table_data) - 1):
        if i % 2 == 0:
            table_style_cmds.append(("BACKGROUND", (0, i), (-1, i), ROW_ALT))

    items_table.setStyle(TableStyle(table_style_cmds))
    elements.append(items_table)
    elements.append(Spacer(1, 6 * mm))

    terms = quote_data.get("terms_conditions", "")
    if terms:
        elements.append(Paragraph("<b>Términos y Condiciones Comerciales</b>", style_section))
        elements.append(Spacer(1, 2 * mm))
        for line in terms.strip().split("\n"):
            line = line.strip()
            if line:
                elements.append(Paragraph(line, style_terms))
                elements.append(Spacer(1, 1 * mm))

    elements.append(Spacer(1, 15 * mm))

    sig_line = "______________________________________"
    sig_name = "Ing. Humberto E. Castro Guzmán"
    sig_title = "Dir. Gral. Intélico"

    sig_table = Table(
        [
            ["", Paragraph(sig_line, style_signature)],
            ["", Paragraph(f"<b>{sig_name}</b>", style_signature)],
            ["", Paragraph(sig_title, style_signature)],
        ],
        colWidths=[9 * cm, 8 * cm],
    )
    sig_table.setStyle(TableStyle([
        ("ALIGN", (1, 0), (1, -1), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    elements.append(sig_table)

    doc.build(elements)
    buffer.seek(0)
    return buffer.getvalue()
