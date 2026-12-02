import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { ReportDataResponse } from '../types/app';

const DEFAULT_LOGO_PATH = '/src/assets/images/madrasah_emblem_crest_1796231697763.jpg';

async function loadImageAsDataUrl(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 200;
        canvas.height = img.naturalHeight || 200;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function exportAttendancePdf(data: ReportDataResponse) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const inst = data.institution;

  // Load school logo
  const logoSrc = inst.logoDataUrl?.trim() || DEFAULT_LOGO_PATH;
  const logoData = await loadImageAsDataUrl(logoSrc);
  if (logoData) {
    doc.addImage(logoData, 'PNG', 16, 12, 20, 20);
  }

  // Kop Surat Lembaga
  doc.setTextColor(15, 38, 71); // Navy
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(inst.schoolName.toUpperCase(), pageWidth / 2 + 6, 17, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(inst.address, pageWidth / 2 + 6, 22.5, { align: 'center' });

  const metaLine = [
    inst.npsn ? `NPSN: ${inst.npsn}` : null,
    `Tahun Pelajaran: ${inst.academicYear}`,
    `Semester: ${inst.semester}`,
  ]
    .filter(Boolean)
    .join('  |  ');
  doc.setFontSize(8.5);
  doc.text(metaLine, pageWidth / 2 + 6, 27.5, { align: 'center' });

  // Double horizontal border (Navy & Gold)
  doc.setDrawColor(15, 38, 71);
  doc.setLineWidth(0.9);
  doc.line(14, 35, pageWidth - 14, 35);
  doc.setDrawColor(197, 155, 39);
  doc.setLineWidth(0.4);
  doc.line(14, 36.5, pageWidth - 14, 36.5);

  // Report Header
  doc.setTextColor(15, 38, 71);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('LAPORAN KEHADIRAN GURU', pageWidth / 2, 44, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`Periode: ${data.period.label}`, 14, 51);
  doc.text(`Hari Kerja Efektif: ${data.workingDaysCount} hari`, pageWidth - 14, 51, {
    align: 'right',
  });

  // Table 1: Recapitulation
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 38, 71);
  doc.text('A. Rekapitulasi Kehadiran Guru', 14, 58);

  autoTable(doc, {
    startY: 61,
    head: [
      [
        'No',
        'Nama Guru',
        'NIP / NUPTK',
        'Hadir',
        'Telat',
        'Izin',
        'Sakit',
        'Dinas',
        'Alpa',
        'Telat (mnt)',
        'Hadir %',
      ],
    ],
    body: data.recap.map((row, idx) => [
      String(idx + 1),
      row.fullName,
      row.nip || '-',
      String(row.hadir),
      String(row.terlambat),
      String(row.izin),
      String(row.sakit),
      String(row.dinasLuar),
      String(row.alpa),
      String(row.totalLateMinutes),
      `${row.attendanceRatePercent}%`,
    ]),
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 38, 71],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      3: { halign: 'center' },
      4: { halign: 'center' },
      5: { halign: 'center' },
      6: { halign: 'center' },
      7: { halign: 'center' },
      8: { halign: 'center' },
      9: { halign: 'right' },
      10: { halign: 'right' },
    },
    margin: { left: 14, right: 14 },
  });

  const afterRecapY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 110;

  // Table 2: Detailed Log
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 38, 71);
  doc.text('B. Rincian Catatan Kehadiran', 14, afterRecapY + 9);

  autoTable(doc, {
    startY: afterRecapY + 12,
    head: [['No', 'Tanggal', 'Nama Guru', 'Datang', 'Pulang', 'Status', 'Keterangan']],
    body:
      data.records.length > 0
        ? data.records.map((r, idx) => [
            String(idx + 1),
            r.date,
            r.fullName,
            r.checkInTimeStr || '-',
            r.checkOutTimeStr || '-',
            r.status,
            r.notes || r.correctionReason || (r.lateMinutes > 0 ? `Terlambat ${r.lateMinutes} mnt` : '-'),
          ])
        : [['-', '-', 'Tidak ada catatan kehadiran pada periode ini', '-', '-', '-', '-']],
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [15, 38, 71],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { cellWidth: 23 },
      3: { halign: 'center', cellWidth: 20 },
      4: { halign: 'center', cellWidth: 20 },
      5: { cellWidth: 24 },
    },
    margin: { left: 14, right: 14 },
  });

  const afterDetailY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 180;
  const pageHeight = doc.internal.pageSize.getHeight();
  let signY = afterDetailY + 14;
  if (signY + 42 > pageHeight) {
    doc.addPage();
    signY = 24;
  }

  const printDate = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const signX = pageWidth - 76;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Karyamukti, ${printDate}`, signX, signY);
  doc.text('Mengetahui,', signX, signY + 5);
  doc.text('Kepala Madrasah,', signX, signY + 10);

  doc.setFont('helvetica', 'bold');
  doc.text(inst.principalName || 'Kepala Madrasah', signX, signY + 32);
  if (inst.principalNip) {
    doc.setFont('helvetica', 'normal');
    doc.text(`NIP. ${inst.principalNip}`, signX, signY + 37);
  }

  const filename = `Laporan-Kehadiran-Guru-${data.period.startDate}-${data.period.endDate}.pdf`;
  doc.save(filename);
}

export function exportAttendanceExcel(data: ReportDataResponse) {
  const wb = XLSX.utils.book_new();
  const inst = data.institution;

  const recapRows = [
    [inst.schoolName.toUpperCase()],
    [inst.address],
    [`Laporan Rekapitulasi Kehadiran Guru - ${data.period.label}`],
    [`Tahun Pelajaran: ${inst.academicYear} | Semester: ${inst.semester} | Hari Kerja Efektif: ${data.workingDaysCount} hari`],
    [],
    [
      'No',
      'Nama Guru',
      'NIP / NUPTK',
      'Jabatan',
      'Hadir',
      'Terlambat',
      'Izin',
      'Sakit',
      'Dinas Luar',
      'Alpa',
      'Total Menit Terlambat',
      'Kehadiran Efektif',
      'Persentase (%)',
    ],
    ...data.recap.map((r, idx) => [
      idx + 1,
      r.fullName,
      r.nip || '-',
      r.position,
      r.hadir,
      r.terlambat,
      r.izin,
      r.sakit,
      r.dinasLuar,
      r.alpa,
      r.totalLateMinutes,
      r.totalEffectivePresent,
      `${r.attendanceRatePercent}%`,
    ]),
  ];

  const wsRecap = XLSX.utils.aoa_to_sheet(recapRows);
  wsRecap['!cols'] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 20 },
    { wch: 20 },
    { wch: 8 },
    { wch: 11 },
    { wch: 8 },
    { wch: 8 },
    { wch: 12 },
    { wch: 8 },
    { wch: 20 },
    { wch: 18 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRecap, 'Rekapitulasi');

  const detailRows = [
    ['No', 'Tanggal', 'Nama Guru', 'NIP / NUPTK', 'Jabatan', 'Jam Datang', 'Jam Pulang', 'Status', 'Menit Telat', 'Keterangan', 'Alasan Koreksi'],
    ...data.records.map((r, idx) => [
      idx + 1,
      r.date,
      r.fullName,
      r.nip || '-',
      r.position,
      r.checkInTimeStr || '-',
      r.checkOutTimeStr || '-',
      r.status,
      r.lateMinutes,
      r.notes || '-',
      r.correctionReason || '-',
    ]),
  ];

  const wsDetail = XLSX.utils.aoa_to_sheet(detailRows);
  wsDetail['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 28 },
    { wch: 20 },
    { wch: 20 },
    { wch: 12 },
    { wch: 12 },
    { wch: 14 },
    { wch: 12 },
    { wch: 28 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Detail Kehadiran');

  const filename = `Laporan-Kehadiran-Guru-${data.period.startDate}-${data.period.endDate}.xlsx`;
  XLSX.writeFile(wb, filename);
}
