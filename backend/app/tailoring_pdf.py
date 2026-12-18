"""Versioned tailoring specification. Geometry is illustrative, never fit simulation."""
import io
from xml.sax.saxutils import escape

from reportlab.graphics.shapes import Drawing, Polygon, Line, String, Rect, Path
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, Image


def garment_sketch(design, back=False):
    drawing = Drawing(140, 180)
    garment = design.get('garment') or 'Kameez'
    sleeve = {'Full':90,'Three-quarter':112,'Short':135,'Sleeveless':150}.get(design['sleeves'],112)
    hem_x = {'Straight':38,'A-line':25,'Flared':12}.get(design['silhouette'],25)
    hem_y = {'Top':55,'Kurti':30,'Dress':8}.get(garment,15)
    if garment == 'Dress': hem_x = max(7, hem_x - 8)
    elif garment == 'Top': hem_x = min(50, hem_x + 12)
    outline = ([49,158,39,150,43,124,43,92,hem_x,hem_y,140-hem_x,hem_y,97,92,97,124,101,150,91,158]
               if design['sleeves']=='Sleeveless' else
               [49,158,32,150,12,sleeve,28,sleeve-6,43,124,43,92,hem_x,hem_y,140-hem_x,hem_y,97,92,97,124,112,sleeve-6,128,sleeve,108,150,91,158])
    body = Polygon(outline,
                   fillColor=colors.HexColor(design['color']),strokeColor=colors.HexColor('#40584d'),strokeWidth=1)
    drawing.add(body)
    neck = Path(fillColor=colors.white,strokeColor=colors.HexColor('#40584d'))
    neck.moveTo(57,158)
    if back:neck.curveTo(58,145,82,145,83,158)
    elif design['neckline']=='V-neck':neck.lineTo(70,129);neck.lineTo(83,158)
    elif design['neckline']=='Square':neck.lineTo(57,137);neck.lineTo(83,137);neck.lineTo(83,158)
    elif design['neckline']=='Boat':neck.curveTo(62,145,78,145,83,158)
    elif design['neckline']=='Collar':neck.lineTo(64,144);neck.lineTo(70,151);neck.lineTo(76,144);neck.lineTo(83,158)
    else:neck.curveTo(57,129,83,129,83,158)
    neck.closePath();drawing.add(neck)
    drawing.add(String(70,0,f"{'Back' if back else 'Front'} · {garment}",textAnchor='middle',fontSize=8))
    return drawing


def build_specification(identifier, version, inspiration_path=None):
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name='Detail',parent=styles['Normal'],fontSize=8,leading=11,spaceAfter=3))
    styles.add(ParagraphStyle(name='Muted',parent=styles['Detail'],textColor=colors.HexColor('#59675e')))
    def paragraph(text,style='Detail'):
        return Paragraph(escape(str(text or 'To confirm with tailor')).replace('\n','<br/>'),styles[style])
    def table(rows,widths=(155,340)):
        result=Table([[paragraph(c) for c in row] for row in rows],colWidths=widths,hAlign='LEFT',repeatRows=1)
        result.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#e9eee7')),
            ('VALIGN',(0,0),(-1,-1),'TOP'),('LINEBELOW',(0,0),(-1,-1),.3,colors.HexColor('#dce2dc')),
            ('LEFTPADDING',(0,0),(-1,-1),7),('RIGHTPADDING',(0,0),(-1,-1),7),
            ('TOPPADDING',(0,0),(-1,-1),5),('BOTTOMPADDING',(0,0),(-1,-1),5)]))
        return result
    v=version;m=v['measurements'];construction=v.get('construction') or {};finished=v.get('finished_dimensions') or {}
    reference=f"{identifier[:8].upper()} | Design v{v['version']} | SilaiID v{m['version']}"
    story=[paragraph('silaiD / Tailoring Specification','Title'),paragraph('Visual Design Sheet','Heading1'),
           paragraph(reference,'Muted'),paragraph(v['name'],'Heading2')]
    if inspiration_path and inspiration_path.is_file():
        image=Image(str(inspiration_path));image._restrictSize(145,180)
        reference_cell=[paragraph('Original reference'),image]
    else:reference_cell=[paragraph('Original reference'),paragraph('No reference photograph supplied. Confirm construction with the customer.')]
    visuals=Table([[reference_cell,garment_sketch(v),garment_sketch(v,True)]],colWidths=[165,165,165])
    visuals.setStyle(TableStyle([('VALIGN',(0,0),(-1,-1),'TOP')]))
    story += [visuals,Spacer(1,9),paragraph('Illustrations show neckline, sleeve length, silhouette and color approximately. Fabric, pattern, sleeve style and construction are specified below; they are not fully rendered. Back neckline is a schematic placeholder, not an inferred back design. Visualization - not a fitting guarantee.','Muted')]
    story.append(table([['DESIGN DETAIL','CONFIRMED REQUIREMENT']]+[[label,v.get(key)] for key,label in [
        ('garment','Garment'),('neckline','Front neckline'),('sleeves','Sleeve length'),('sleeve_style','Sleeve style'),
        ('silhouette','Silhouette'),('color','Color (approximate hex)'),('fabric','Fabric preference'),('pattern','Surface detail')]]+
        [['Decoration',', '.join(v.get('decoration',[])) or 'To confirm'],
         ['Front details',construction.get('front_details')],['Back details',construction.get('back_details')]]))
    story += [Spacer(1,8),paragraph('Approved: '+v.get('confirmed','Not recorded')+' | '+reference,'Muted'),PageBreak(),
              paragraph('Measurements & Construction','Heading1'),paragraph(reference,'Muted'),
              paragraph('Approved measurement snapshot','Heading2')]
    def dimension(source, key, description=''):
        label = ' - Photo estimate' if key in source.get('photo_estimates', []) else ''
        return f"{source[key]} cm{label}{description}"

    body_keys = ['bust', 'waist', 'hip', 'shoulder']
    story.append(table([['BODY MEASUREMENT','VALUE (CM)']]+[
        [key.title(),dimension(m, key)] for key in body_keys]))
    rows=[['FINISHED / PREFERRED DIMENSION','VALUE (CM) AND SOURCE']]
    for key in [*body_keys, 'sleeve', 'length']:
        if key == 'shoulder' and finished.get(key) is None: continue
        if finished.get(key) is not None:value=dimension(finished, key, ' - customer-specified finished dimension')
        elif key in ['sleeve','length']:value=dimension(m, key, ' - preferred garment dimension from SilaiID')
        else:value='Not supplied; tailor to confirm. Body circumference is not a finished garment dimension.'
        rows.append(['Shoulder seam to seam' if key == 'shoulder' else key.title(),value])
    story += [Spacer(1,8),table(rows)]
    if finished.get('photo_estimates') or any(
        key in body_keys or finished.get(key) is None for key in m.get('photo_estimates', [])
    ):
        story.append(paragraph('Verify each photo estimate with a measuring tape before cutting fabric.'))
    story += [paragraph('Fit preference: '+m['fit'],'Detail'),paragraph('Construction decisions','Heading2')]
    fields=[('closure','Closure'),('lining','Lining'),('pockets','Pockets'),('sleeve_finish','Sleeve finish'),
            ('embellishment_placement','Decoration placement'),('garment_length_note','Length / hem instructions')]
    story.append(table([['CONSTRUCTION','CUSTOMER REQUIREMENT']]+[[label,construction.get(key)] for key,label in fields]))
    unresolved=[label for key,label in fields if not construction.get(key)]
    if not construction.get('back_details'):unresolved.append('Back design / back neckline')
    questions=construction.get('unresolved_questions')
    for key in ['sleeve','length']:
        if finished.get(key) is not None and finished[key]!=m[key]:
            unresolved.append(f"{key.title()}: design dimension differs from SilaiID preference; confirm intended value")
    story += [paragraph('Customer instructions','Heading2'),paragraph(v.get('notes') or 'No additional instructions.'),
              paragraph('Questions for the tailor','Heading2'),paragraph('; '.join(unresolved) if unresolved else 'Confirm cutting and construction before work begins.'),
              paragraph(questions) if questions else Spacer(1,1),
              paragraph('Seam allowance, ease, fabric quantity, neckline depth, price and delivery date require tailor confirmation unless explicitly supplied.','Muted')]
    buffer=io.BytesIO()
    def footer(canvas,doc):
        canvas.saveState();canvas.setFont('Helvetica',8);canvas.setFillColor(colors.HexColor('#59675e'))
        canvas.drawString(48,25,reference);canvas.drawRightString(A4[0]-48,25,f'Page {doc.page}');canvas.restoreState()
    SimpleDocTemplate(buffer,pagesize=A4,leftMargin=48,rightMargin=48,topMargin=30,bottomMargin=40,
                      title='silaiD tailoring specification').build(story,onFirstPage=footer,onLaterPages=footer)
    return buffer.getvalue()
