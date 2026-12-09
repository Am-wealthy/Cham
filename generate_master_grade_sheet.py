#!/usr/bin/env python3
"""
Master Grade Sheet PDF Generator
Target: 1-Page Landscape Tabloid (17 x 11 inches)
Library: ReportLab
"""

import sys
from reportlab.lib.pagesizes import tabloid, landscape
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

def generate_grade_sheet(
    filename="master_grade_sheet.pdf",
    school_name="THE TEACHER'S PRIDE ACADEMY",
    class_name="Grade 10",
    num_students=20,
    subjects=["Mathematics", "English Studies", "Basic Science", "Civic Education", "ICT", "Agricultural Science", "Business Studies", "CRS", "Social Studies", "Economics"]
):
    # Landscape Tabloid dimensions: 17 x 11 inches in landscape mode
    doc = SimpleDocTemplate(
        filename,
        pagesize=landscape(tabloid),
        leftMargin=36,
        rightMargin=36,
        topMargin=36,
        bottomMargin=36
    )

    story = []
    styles = getSampleStyleSheet()

    # School Name Style (Centered in the middle, bold, prominent)
    school_style = ParagraphStyle(
        'SchoolTitle',
        parent=styles['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=22,
        leading=26,
        alignment=1, # Center
        textColor=colors.black
    )

    # Subtitle Style
    subtitle_style = ParagraphStyle(
        'SheetSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=12,
        leading=16,
        alignment=1,
        textColor=colors.black
    )

    story.append(Paragraph(school_name.upper(), school_style))
    story.append(Spacer(1, 6))
    story.append(Paragraph(f"{class_name.upper()} • OFFICIAL MASTER GRADE SHEET", subtitle_style))
    story.append(Spacer(1, 12))

    # Calculate dynamic row height to strictly fit 1 page in landscape
    available_table_height = 600.0
    row_height = max(24.0, min(36.0, available_table_height / (num_students + 1)))

    # Table Headers with explicit 40, 60, 100 demarcation
    header_row_1 = ["S/N", "Student Full Name (Surname First - 3 Names)"]
    for subj in subjects:
        header_row_1.extend([subj, "", ""]) # Test, Exam, Total

    header_row_1.extend(["Total (100%)", "Average (%)", "Position", "Gender", "Teacher's Remark"])

    header_row_2 = ["", ""]
    for _ in subjects:
        header_row_2.extend(["Test (40)", "Exam (60)", "Tot (100)"])
    header_row_2.extend(["", "", "", "", ""])

    table_data = [header_row_1, header_row_2]

    for i in range(1, num_students + 1):
        row = [str(i), ""]
        for _ in subjects:
            row.extend(["", "", ""])
        row.extend(["", "", "", "", ""])
        table_data.append(row)

    sn_width = 32
    name_width = 210
    subj_col_width = 44 * 3 # 132 per subject
    summary_width = 44 * 4 # 176
    
    total_subj_width = len(subjects) * subj_col_width
    used_width = sn_width + name_width + total_subj_width + summary_width
    remark_width = max(140, 1152 - used_width)

    col_widths = [sn_width, name_width]
    for _ in subjects:
        col_widths.extend([44, 44, 44]) # 40, 60, 100 with distinct lines
    col_widths.extend([44, 44, 44, 40, remark_width])

    t = Table(table_data, colWidths=col_widths, repeatRows=2)

    # Table styling for prominent black borders and vertical lines between 40, 60, 100
    t_style = TableStyle([
        ('BACKGROUND', (0, 0), (-1, 1), colors.HexColor('#e2e8f0')),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('FONTNAME', (0, 0), (-1, 1), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 1), 10),
        ('FONTSIZE', (0, 2), (-1, -1), 10),
        ('TEXTCOLOR', (0, 0), (-1, -1), colors.black),
        ('GRID', (0, 0), (-1, -1), 1.5, colors.black),
        ('BOX', (0, 0), (-1, -1), 3.0, colors.black),
    ])

    # Span headers for subjects and clear vertical demarcations
    col_idx = 2
    for _ in subjects:
        t_style.add('SPAN', (col_idx, 0), (col_idx + 2, 0))
        # Explicit thick vertical line between 40 and 60, and between 60 and 100
        t_style.add('LINEAFTER', (col_idx, 1), (col_idx, -1), 1.5, colors.black)
        t_style.add('LINEAFTER', (col_idx + 1, 1), (col_idx + 1, -1), 1.5, colors.black)
        col_idx += 3

    t.setStyle(t_style)

    row_heights = [28, 24] + [row_height] * num_students
    t._argH = row_heights

    story.append(t)
    doc.build(story)
    print(f"Successfully generated landscape tabloid {filename}")

if __name__ == "__main__":
    num = int(sys.argv[1]) if len(sys.argv) > 1 else 20
    school = sys.argv[2] if len(sys.argv) > 2 else "THE TEACHER'S PRIDE ACADEMY"
    generate_grade_sheet(num_students=num, school_name=school)
