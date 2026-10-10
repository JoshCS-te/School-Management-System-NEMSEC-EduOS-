/**
 * NEMSEC EduOS — Document Header Builder v1.9.5
 * Generates the school-branded header for all printed/exported documents.
 * NEMSEC branding stays inside the app — documents belong to the school.
 * Copyright © NEMSEC. All Rights Reserved.
 */

/**
 * Builds the HTML header block for print/export.
 * @param {object} profile - School profile from API
 * @param {string} documentTitle - e.g. "Master Timetable", "Teacher Timetable"
 * @param {string} subtitle - e.g. "2025/2026 · First Term"
 */
export function buildDocumentHeader(profile, documentTitle, subtitle = '') {
  const logoHTML = profile?.schoolLogo
    ? `<img src="${profile.schoolLogo}" alt="${profile.schoolName || 'School'} Logo"
        style="height:60px;width:auto;object-fit:contain;display:block;margin:0 auto 8px;">`
    : '';

  const nameHTML = profile?.schoolName
    ? `<div style="font-size:16px;font-weight:bold;text-transform:uppercase;letter-spacing:0.05em;color:#1a1a1a;">${profile.schoolName}</div>`
    : '';

  const mottoHTML = profile?.schoolMotto
    ? `<div style="font-size:11px;font-style:italic;color:#555;margin-top:2px;">${profile.schoolMotto}</div>`
    : '';

  const addressLine = [profile?.schoolAddress, profile?.schoolPhone, profile?.schoolEmail]
    .filter(Boolean).join('  ·  ');
  const addressHTML = addressLine
    ? `<div style="font-size:10px;color:#888;margin-top:4px;">${addressLine}</div>`
    : '';

  const subtitleHTML = subtitle
    ? `<div style="font-size:11px;color:#555;margin-top:4px;">${subtitle}</div>`
    : '';

  return `
    <div style="text-align:center;padding:16px 20px 12px;border-bottom:2px solid #2D6A4F;margin-bottom:14px;">
      ${logoHTML}
      ${nameHTML}
      ${mottoHTML}
      ${addressHTML}
      <div style="border-top:1px solid #ddd;margin:10px auto;width:60%;"></div>
      <div style="font-size:13px;font-weight:bold;color:#2D6A4F;text-transform:uppercase;letter-spacing:0.04em;">${documentTitle}</div>
      ${subtitleHTML}
      <div style="border-top:1px solid #ddd;margin:10px auto;width:60%;"></div>
    </div>
  `;
}

/**
 * Builds a complete print HTML page.
 */
export function buildPrintPage(profile, documentTitle, subtitle, gridHTML, styles) {
  return [
    '<!DOCTYPE html><html><head>',
    '<meta charset="UTF-8">',
    `<title>${documentTitle}</title>`,
    '<style>',
    styles,
    '@page { size: A3 landscape; margin: 10mm; }',
    'body { margin:0; padding:0; font-family:Arial,sans-serif; background:white; }',
    '.print-footer { text-align:center; font-size:9px; color:#bbb; margin-top:14px; padding-top:8px; border-top:1px solid #eee; }',
    'table { width:100% !important; font-size:10px !important; }',
    'td, th { padding:4px 6px !important; }',
    '.overflow-x-auto { overflow:visible !important; }',
    '* { -webkit-print-color-adjust:exact !important; print-color-adjust:exact !important; }',
    '</style></head><body>',
    buildDocumentHeader(profile, documentTitle, subtitle),
    gridHTML,
    '<div class="print-footer">',
    profile?.schoolName ? `${profile.schoolName}` : '',
    ' &nbsp;|&nbsp; Powered by NEMSEC EduOS',
    '</div>',
    '<script>window.onload=function(){window.print();setTimeout(()=>window.close(),1200);};<\/script>',
    '</body></html>',
  ].join('\n');
}
