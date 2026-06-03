const PDFDocument = require('pdfkit');
const { generateQRCodeDataURL } = require('./qr');

const C = {
  goldDk:  '#a07830',
  goldMid: '#c9a84c',
  goldLt:  '#f0d89a',
  pillBg:  '#fdf3dc',
  cream:   '#fdf8f0',
  white:   '#ffffff',
  text:    '#2c2c2c',
  muted:   '#6b6b6b',
  border:  '#e8e0d5',
  gray:    '#cccccc',
};

const W      = 400;
const H      = 580;
const MARGIN = 30;
const CW     = W - MARGIN * 2;
const BH     = 90;

async function generateInvitationPDF(guest, coupleNames = {}, photoBuffer = null) {
  const qrDataUrl = await generateQRCodeDataURL(guest.id, guest.qr_hmac);
  const qrBuffer  = Buffer.from(qrDataUrl.split(',')[1], 'base64');

  return new Promise((resolve, reject) => {
    const chunks = [];
    const doc = new PDFDocument({
      size: [W, H],
      margin: 0,
      info: {
        Title:  `Invitation — ${guest.first_name} ${guest.last_name}`,
        Author: 'Application Mariage',
      },
    });
    doc.on('data',  chunk => chunks.push(chunk));
    doc.on('end',   () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    _drawCard(doc, guest, qrBuffer, coupleNames, photoBuffer);
    doc.end();
  });
}

function _drawCard(doc, guest, qrBuffer, coupleNames = {}, photoBuffer = null) {
  const hasPhoto = !!photoBuffer;
  const PHOTO_R  = 42;   // rayon du cercle photo
  const PHOTO_CX = W / 2;
  const PHOTO_CY = BH + PHOTO_R + 6;  // légèrement sous la bannière
  const QS       = hasPhoto ? 176 : 218;  // QR réduit si photo présente

  // ── Fond crème ──────────────────────────────────────────────────────────────
  doc.rect(0, 0, W, H).fill(C.cream);

  // ── Bannière haute ──────────────────────────────────────────────────────────
  doc.rect(0, 0, W, BH).fill(C.goldDk);

  doc.fontSize(7.5).font('Helvetica').fillColor(C.goldLt)
    .text('CARTE D\'INVITATION', 0, 16, { align: 'center', width: W, characterSpacing: 3 });

  const coupleDisplay = (coupleNames.groom_name && coupleNames.bride_name)
    ? `${coupleNames.groom_name} & ${coupleNames.bride_name}`
    : null;

  if (coupleDisplay) {
    doc.fontSize(22).font('Helvetica-Bold').fillColor(C.white)
      .text(coupleDisplay, 0, 34, { align: 'center', width: W });
    doc.fontSize(8).font('Helvetica').fillColor(C.goldLt)
      .text('MARIAGE', 0, 60, { align: 'center', width: W, characterSpacing: 4 });
  } else {
    doc.fontSize(26).font('Helvetica-Bold').fillColor(C.white)
      .text('MARIAGE', 0, 38, { align: 'center', width: W, characterSpacing: 5 });
  }

  doc.fontSize(7).font('Helvetica').fillColor(C.goldLt)
    .text('Personnelle  •  Non cessible', 0, 74, { align: 'center', width: W });

  // Liserés dorés latéraux
  doc.rect(0, BH, 3, H - BH).fill(C.goldMid);
  doc.rect(W - 3, BH, 3, H - BH).fill(C.goldMid);

  // ── Photo circulaire (si présente) ──────────────────────────────────────────
  if (hasPhoto) {
    // Anneau blanc (fond)
    doc.circle(PHOTO_CX, PHOTO_CY, PHOTO_R + 4)
      .fillColor(C.white).fill();

    // Photo clippée en cercle
    doc.save();
    doc.circle(PHOTO_CX, PHOTO_CY, PHOTO_R).clip();
    try {
      doc.image(photoBuffer, PHOTO_CX - PHOTO_R, PHOTO_CY - PHOTO_R, {
        width:  PHOTO_R * 2,
        height: PHOTO_R * 2,
        cover:  [PHOTO_R * 2, PHOTO_R * 2],
        align:  'center',
        valign: 'center',
      });
    } catch (_) {
      // Si le format d'image n'est pas supporté, on dessine un cercle doré vide
      doc.circle(PHOTO_CX, PHOTO_CY, PHOTO_R).fillColor(C.pillBg).fill();
    }
    doc.restore();

    // Anneau doré par-dessus
    doc.circle(PHOTO_CX, PHOTO_CY, PHOTO_R + 4)
      .strokeColor(C.goldMid).lineWidth(2).stroke();
  }

  // ── Contenu ─────────────────────────────────────────────────────────────────
  let y = hasPhoto ? PHOTO_CY + PHOTO_R + 18 : BH + 26;

  // "Présenté à"
  doc.fontSize(8).font('Helvetica').fillColor(C.goldDk)
    .text('Présenté à', MARGIN, y, { align: 'center', width: CW, characterSpacing: 1 });
  y += 15;

  // Nom complet
  const name = `${guest.civility} ${guest.first_name} ${guest.last_name}`;
  doc.fontSize(hasPhoto ? 17 : 20).font('Helvetica-Bold').fillColor(C.text)
    .text(name, MARGIN, y, { align: 'center', width: CW });
  y += doc.heightOfString(name, { width: CW, fontSize: hasPhoto ? 17 : 20 }) + 10;

  // Badge côté famille
  const sideLabel = guest.family_side === 'marie' ? 'Famille du marié' : 'Famille de la mariée';
  const pW = 155, pH = 21, pX = (W - pW) / 2;
  doc.roundedRect(pX, y, pW, pH, pH / 2).fill(C.pillBg);
  doc.fontSize(8.5).font('Helvetica').fillColor(C.goldDk)
    .text(sideLabel, pX, y + 6, { width: pW, align: 'center' });
  y += pH + 18;

  // Séparateur
  doc.moveTo(MARGIN + 10, y).lineTo(W - MARGIN - 10, y)
    .strokeColor(C.border).lineWidth(0.8).stroke();
  y += 18;

  // ── QR code ─────────────────────────────────────────────────────────────────
  const qx      = (W - QS) / 2;
  const boxPad  = 10;

  doc.roundedRect(qx - boxPad, y - boxPad, QS + boxPad * 2, QS + boxPad * 2, 8)
    .fillAndStroke(C.white, C.border);

  doc.image(qrBuffer, qx, y, { width: QS, height: QS });
  y += QS + boxPad * 2 + 12;

  // Instructions
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor(C.text)
    .text('Présentez ce QR code à l\'entrée', MARGIN, y, { align: 'center', width: CW });
  y += 13;
  doc.fontSize(7.5).font('Helvetica').fillColor(C.muted)
    .text('Valable une seule fois — ne pas partager', MARGIN, y, { align: 'center', width: CW });

  // ── Pied de page ────────────────────────────────────────────────────────────
  const refY = H - 22;
  doc.moveTo(MARGIN, refY - 10).lineTo(W - MARGIN, refY - 10)
    .strokeColor(C.border).lineWidth(0.5).stroke();
  doc.fontSize(7).font('Helvetica').fillColor(C.gray)
    .text(`Réf. #${String(guest.id).padStart(4, '0')}`, 0, refY, { align: 'center', width: W });
}

module.exports = { generateInvitationPDF };
