/**
 * Copyright (C) 2024-2026 Karrthikeya Sarma (SBJV Hora Team)
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { AstroConstants } from '../constants/astroConstants';
import {
  ChartData,
  AshtakavargaData,
  PlanetShadbala,
  DashaPeriod,
  SpecialPointsResult,
  PanchangaData,
  DoshaAnalysis,
  DivisionalChartType,
  PlanetPosition,
} from '../models/astroModels';
import { DivisionalChartService } from './divisionalChartService';
import { DashaService } from './dashaService';
import { ClassicalAstrologyService } from './classicalAstrologyService';
import { YogaService, VedicYoga } from './yogaService';
import { TransitService, GocharAnalysis } from './transitService';
import { getPdfFontCss } from './pdfFonts';
import { formatLatLon } from '../hooks/usePlaceSearch';
import { ReportContact, DEFAULT_REPORT_CONTACT } from './reportPreferencesService';

export type PdfPreset = 'summary' | 'standard' | 'full';

export interface PdfSectionOptions {
  basicAndPanchanga?: boolean; // P1
  classicalChakras?: boolean; // P2: Avakahada, Ghata & Adrushta Chakras
  shodashavargaPart1?: boolean; // D1, D9, D2, D3
  shodashavargaPart2?: boolean; // D4, D7, D10, D12
  shodashavargaPart3?: boolean; // D16, D20, D24, D27
  shodashavargaPart4?: boolean; // D30, D40, D45, D60
  bhavaAndSav?: boolean; // Houses + SAV 337
  shadbalaAndSpecial?: boolean; // Shadbala + Bhrigu Bindu + Chara Karakas
  yogasAndDoshas?: boolean; // Yogas & Doshas Analysis
  gocharAnalysis?: boolean; // Current Transits & Sade Sati
  dashaOverview?: boolean; // 120yr overview + 0-40 yrs
  dashaAntar40to80?: boolean; // 40-80 yrs
  pratyantarDashas?: boolean; // Level 3 (3 pages)
  sookshmaDashas?: boolean; // Level 4 (2 pages)
  pranaDashas?: boolean; // Level 5 (10 pages)
  blessingPage?: boolean; // Closing Pariharalu page
}

export interface PdfOptions {
  preset?: PdfPreset;
  sections?: PdfSectionOptions;
  /** Astrologer contact details and where they appear. Defaults to DEFAULT_REPORT_CONTACT. */
  contact?: ReportContact;
  /** Remedies typed by the astrologer, printed on the Pariharalu page. */
  pariharaluText?: string;
}

/**
 * Rough share of an A4 page each section fills once sections flow into each other.
 * Used only for the on-screen estimate; the real count is read from the finished PDF.
 */
const SECTION_PAGE_WEIGHTS: Record<keyof PdfSectionOptions, number> = {
  basicAndPanchanga: 1.0,
  classicalChakras: 0.75,
  shodashavargaPart1: 0.5,
  shodashavargaPart2: 0.5,
  shodashavargaPart3: 0.5,
  shodashavargaPart4: 0.5,
  bhavaAndSav: 0.65,
  shadbalaAndSpecial: 0.6,
  yogasAndDoshas: 0.8,
  gocharAnalysis: 0.6,
  dashaOverview: 0.9,
  dashaAntar40to80: 0.6,
  pratyantarDashas: 2.1,
  sookshmaDashas: 0.95,
  pranaDashas: 5.3,
  blessingPage: 0, // always starts on its own page; counted separately
};

/**
 * Professional, fully offline Telugu Vedic Astrology Report Generator
 * (|| శ్రీరస్తు శుభమస్తు విజయోస్తు || - సాయి బాలా త్రిపుర సుందరీ జ్యోతిషాలయం)
 */
export class TeluguPdfReportGenerator {
  static readonly blessingHeader = 'శ్రీరస్తు శుభమస్తు విజయోస్తు';
  static readonly guruBlessing = 'మా గురు,పితృదేవతల ఆశీర్వాదముతో';
  static readonly appTitle = 'సాయి బాలా త్రిపుర సుందరీ జ్యోతిషాలయం';
  static readonly expertiseLine = 'జ్యోతిష,వాస్తు,సంఖ్యాశాస్త్ర, ఆరాస్కానర్ నిపుణులు.';
  static readonly astrologerTitleAndMobile = 'జ్యోతిష విద్యాభూషణ-M.B.S.Sastry-9030166610';
  static readonly astrologerName = 'M.B.S.Sastry';
  static readonly astrologerMobile = '9030166610';
  static readonly astrologerAddress = 'భవానీపురం, విజయవాడ - 12 (BHAVANIPURAM VIJAYAWADA 12)';
  static readonly invocationShloka = 'జననీ జన్మ సౌఖ్యానాం,వర్ధనీ కుల సంపదాం!\nపదవీ పూర్వ పుణ్యానాం, లిఖ్యతే జన్మపత్రికా!!';

  static readonly weekdaysTelugu = [
    'ఆదివారం', 'సోమవారం', 'మంగళవారం', 'బుధవారం', 'గురువారం', 'శుక్రవారం', 'శనివారం'
  ];

  static readonly tithisTelugu = [
    'పాడ్యమి', 'విదియ', 'తదియ', 'చవితి', 'పంచమి',
    'షష్ఠి', 'సప్తమి', 'అష్టమి', 'నవమి', 'దశమి',
    'ఏకాదశి', 'ద్వాదశి', 'త్రయోదశి', 'చతుర్దశి', 'పూర్ణిమ',
    'పాడ్యమి', 'విదియ', 'తదియ', 'చవితి', 'పంచమి',
    'షష్ఠి', 'సప్తమి', 'అష్టమి', 'నవమి', 'దశమి',
    'ఏకాదశి', 'ద్వాదశి', 'త్రయోదశి', 'చతుర్దశి', 'అమావాస్య'
  ];

  static readonly yogasTelugu = [
    'విష్కంభం', 'ప్రీతి', 'ఆయుష్మాన్', 'సౌభాగ్యం', 'శోభనం',
    'అతిగండం', 'సుకర్మ', 'ధృతి', 'శూల', 'గండం',
    'వృద్ధి', 'ధ్రువం', 'వ్యాఘాతం', 'హర్షణ', 'వజ్రం',
    'సిద్ధి', 'వ్యతీపాతం', 'వరీయాన్', 'పరిఘ', 'శివ',
    'సిద్ధ', 'సాధ్య', 'శుభం', 'శుభ్రం', 'బ్రహ్మ',
    'ఐంద్రం', 'వైధృతి'
  ];

  static readonly karanasTelugu: Record<string, string> = {
    Bava: 'బవ',
    Balava: 'బాలవ',
    Kaulava: 'కౌలవ',
    Taitila: 'తైతుల',
    Gara: 'గరజ',
    Vanija: 'వణిజ',
    Vishti: 'విష్టి (భద్ర)',
    Kimstughna: 'కింస్తుఘ్నం',
    Shakuni: 'శకుని',
    Chatushpada: 'చతుష్పాత్',
    Naga: 'నాగవాని',
  };

  static resolveSectionOptions(options?: PdfOptions): Required<PdfSectionOptions> {
    const preset = options?.preset || 'full';
    let base: Required<PdfSectionOptions>;

    if (preset === 'summary') {
      base = {
        basicAndPanchanga: true,
        classicalChakras: true,
        shodashavargaPart1: true,
        shodashavargaPart2: true,
        shodashavargaPart3: false,
        shodashavargaPart4: false,
        bhavaAndSav: true,
        shadbalaAndSpecial: true,
        yogasAndDoshas: true,
        gocharAnalysis: false,
        dashaOverview: true,
        dashaAntar40to80: true,
        pratyantarDashas: false,
        sookshmaDashas: false,
        pranaDashas: false,
        blessingPage: true,
      };
    } else if (preset === 'standard') {
      base = {
        basicAndPanchanga: true,
        classicalChakras: true,
        shodashavargaPart1: true,
        shodashavargaPart2: true,
        shodashavargaPart3: true,
        shodashavargaPart4: true,
        bhavaAndSav: true,
        shadbalaAndSpecial: true,
        yogasAndDoshas: true,
        gocharAnalysis: true,
        dashaOverview: true,
        dashaAntar40to80: true,
        pratyantarDashas: true,
        sookshmaDashas: true,
        pranaDashas: false,
        blessingPage: true,
      };
    } else {
      // 'full'
      base = {
        basicAndPanchanga: true,
        classicalChakras: true,
        shodashavargaPart1: true,
        shodashavargaPart2: true,
        shodashavargaPart3: true,
        shodashavargaPart4: true,
        bhavaAndSav: true,
        shadbalaAndSpecial: true,
        yogasAndDoshas: true,
        gocharAnalysis: true,
        dashaOverview: true,
        dashaAntar40to80: true,
        pratyantarDashas: true,
        sookshmaDashas: true,
        pranaDashas: true,
        blessingPage: true,
      };
    }

    if (options?.sections) {
      base = { ...base, ...options.sections };
    }
    return base;
  }

  /**
   * Estimated page count. Sections flow into each other, so this is approximate;
   * the exact count is taken from the generated PDF (see PdfExportService).
   */
  static countTotalPages(options?: PdfOptions): number {
    const sec = this.resolveSectionOptions(options);
    let flowing = 0;
    for (const key of Object.keys(SECTION_PAGE_WEIGHTS) as Array<keyof PdfSectionOptions>) {
      if (sec[key]) flowing += SECTION_PAGE_WEIGHTS[key];
    }
    const total = Math.ceil(flowing) + (sec.blessingPage ? 1 : 0);
    return Math.max(1, total);
  }

  /** Quotes text for use in a CSS `content:` value. */
  static cssString(str: string): string {
    return `"${String(str).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]+/g, ' ')}"`;
  }

  static generateHtml(
    params: {
      chartData: ChartData;
      ashtakavarga: AshtakavargaData;
      shadbala: PlanetShadbala[];
      special: SpecialPointsResult;
      panchanga: PanchangaData;
      dosha: DoshaAnalysis;
      dashas: DashaPeriod[];
      yogas?: VedicYoga[];
      gochar?: GocharAnalysis | null;
    },
    options?: PdfOptions
  ): string {
    const { chartData, ashtakavarga, shadbala, special, panchanga, dosha, dashas } = params;
    const yogasList = params.yogas || YogaService.detectYogas(chartData);
    const gocharData = params.gochar || TransitService.calculateGochar(chartData, new Date(), ashtakavarga);
    const sec = this.resolveSectionOptions(options);

    // Contact card settings (editable on the PDF screen, stored on the phone).
    const contact: ReportContact = { ...DEFAULT_REPORT_CONTACT, ...(options?.contact || {}) };
    const officeName = contact.officeName.trim() || this.appTitle;
    const titleAndName = [contact.title.trim(), contact.name.trim()].filter(Boolean).join('-');
    const titleNamePhone = [titleAndName, contact.phone.trim()].filter(Boolean).join('-');
    const showContactInFooter = contact.placement === 'both' || contact.placement === 'footer';
    const showContactCard = contact.placement === 'both' || contact.placement === 'lastPage';
    const headerPill = contact.placement === 'none' ? titleAndName : titleNamePhone;
    const footerLeft = showContactInFooter && titleNamePhone ? `${officeName} • ${titleNamePhone}` : officeName;

    const birth = chartData.birthData;
    const birthDateTime = this.toDate(birth.dateTime);
    const moon = chartData.planets.find(p => p.name === 'Moon') || chartData.planets[1];

    const weekdayTel = this.weekdaysTelugu[birthDateTime.getDay() % 7];
    const tithiTel = `${panchanga.paksha === 'Shukla Paksha' ? 'శుక్ల పక్ష' : 'కృష్ణ పక్ష'} ${this.tithisTelugu[panchanga.tithiIndex % 30]}`;
    const nakTel = `${AstroConstants.nakshatrasTelugu[moon.nakshatraIndex]} (${moon.pada}వ పాదం)`;
    const yogaTel = this.yogasTelugu[panchanga.yogaIndex % 27];
    const karanaTel = this.karanasTelugu[panchanga.karana] || panchanga.karana;

    const now = new Date();
    const limit80 = new Date(birthDateTime.getTime() + 80 * 365.2425 * 86400 * 1000);

    const out: string[] = [];

    out.push('<!DOCTYPE html>');
    out.push('<html lang="te">');
    out.push('<head>');
    out.push('<meta charset="UTF-8">');
    out.push(`<title>${this.blessingHeader} • ${this.appTitle} - ${this.esc(birth.name || 'జాతక చక్రము')}</title>`);
    out.push('<style>');
    // Embedded 100% offline fonts (zero network call, airplane mode friendly)
    out.push(getPdfFontCss());
    // Pages flow naturally: Chromium's print engine splits sections and tables across
    // pages (repeating table headers), so there are no clipped tables or half-empty pages.
    // The running header, footer and page numbers are CSS page-margin boxes.
    out.push('  @page {');
    out.push('    size: 210mm 297mm;');
    out.push('    margin: 13mm 9mm 13mm 9mm;');
    out.push(`    @top-left { content: ${this.cssString(`|| ${this.blessingHeader} || • ${officeName}`)}; font-family: "NotoTelugu", "Noto Sans Telugu", sans-serif; font-size: 7.5pt; font-weight: 700; color: #6b1111; vertical-align: bottom; padding-bottom: 1.5mm; }`);
    out.push(`    @top-right { content: ${this.cssString(birth.name || '')}; font-family: "NotoTelugu", "Noto Sans Telugu", sans-serif; font-size: 7.5pt; font-weight: 700; color: #6b1111; vertical-align: bottom; padding-bottom: 1.5mm; }`);
    out.push(`    @bottom-left { content: ${this.cssString(footerLeft)}; font-family: "NotoTelugu", "Noto Sans Telugu", sans-serif; font-size: 7.2pt; color: #78350f; vertical-align: top; padding-top: 1.5mm; }`);
    out.push('    @bottom-right { content: "పుట " counter(page) " / " counter(pages); font-family: "NotoTelugu", "Noto Sans Telugu", sans-serif; font-size: 7.2pt; color: #78350f; vertical-align: top; padding-top: 1.5mm; }');
    out.push('  }');
    out.push('  @page :first { @top-left { content: none; } @top-right { content: none; } }');
    out.push('  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }');
    out.push('  html, body { margin: 0; padding: 0; background: #ffffff; font-family: "NotoTelugu", "Noto Sans Telugu", "Gautami", serif, sans-serif; color: #2b1d0c; font-size: 8.5pt; line-height: 1.35; }');
    // Fixed elements repeat on every printed page: this draws the gold page border.
    out.push('  .page-frame { position: fixed; top: -4mm; bottom: -4mm; left: -4mm; right: -4mm; border: 1.5px solid #d4af37; pointer-events: none; }');
    out.push('  .report-section { break-inside: auto; }');
    out.push('  .group-banner { display: flex; justify-content: center; border-top: 1.5px solid #d4af37; border-bottom: 1.5px solid #d4af37; background: #fdecc8; padding: 4px 6px; margin: 10px 0 4px 0; font-size: 10pt; font-weight: 800; color: #6b1111; break-after: avoid; page-break-after: avoid; }');
    out.push('  .main-header { text-align: center; border: 1.5px solid #8b2500; outline: 1px solid #d4af37; outline-offset: -3px; background: radial-gradient(circle at 50% 20%, #ffffff 0%, #fffcf2 45%, #faedd7 100%); padding: 8px 12px 6px 12px; border-radius: 6px; margin-bottom: 8px; box-shadow: 0 2px 8px rgba(107, 17, 17, 0.06); }');
    out.push('  .top-blessing-row { display: flex; justify-content: center; align-items: center; gap: 8px; margin-bottom: 2px; }');
    out.push('  .top-blessing { font-size: 11.5pt; font-weight: 800; color: #8b2500; margin: 0; letter-spacing: 0.5px; }');
    out.push('  .guru-blessing { font-size: 9.5pt; font-weight: 700; color: #92400e; font-style: italic; margin: 1px 0 2px 0; }');
    out.push('  .title-ornament { color: #d4af37; font-size: 11pt; font-weight: bold; }');
    out.push('  .app-title { font-size: 15.5pt; font-weight: 800; color: #6b1111; margin: 2px 0 1px 0; letter-spacing: 0.4px; }');
    out.push('  .title-divider { display: flex; align-items: center; justify-content: center; gap: 8px; margin: 2px 0; }');
    out.push('  .title-divider-line { flex: 1; max-width: 80px; height: 1px; background: linear-gradient(90deg, transparent, #d4af37, #8b2500, #d4af37, transparent); }');
    out.push('  .expertise-bar { font-size: 9pt; font-weight: 700; color: #78350f; margin-top: 1px; }');
    out.push('  .scholar-pill { display: inline-block; background: #6b1111; color: #ffffff; padding: 2px 10px; border-radius: 12px; font-size: 9.5pt; font-weight: 800; margin-top: 3px; letter-spacing: 0.2px; }');
    out.push('  .sloka-box { margin-top: 5px; font-size: 8.5pt; font-weight: 700; color: #6b1111; border-top: 1px dashed #d4af37; padding-top: 4px; line-height: 1.3; font-style: normal; }');
    out.push('  .sub-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1.2px solid #d4af37; background: #fffbf0; padding: 3px 6px; margin-bottom: 5px; font-size: 8pt; font-weight: 700; color: #6b1111; }');
    // Highlighted section titles: solid maroon band, white text, gold edge, so each section is easy to find.
    out.push('  .section-title { font-size: 10.5pt; font-weight: 800; color: #ffffff; background: linear-gradient(90deg, #5a0e0e 0%, #8b2500 70%, #b45309 100%); padding: 4px 8px; border-left: 5px solid #d4af37; border-bottom: 1.5px solid #d4af37; border-radius: 3px; margin: 9px 0 5px 0; letter-spacing: 0.3px; box-shadow: 0 1px 2px rgba(107, 17, 17, 0.25); }');
    out.push('  .grid-2 { display: flex; gap: 8px; }');
    out.push('  .grid-2 > div { flex: 1; }');
    out.push('  table.data-table { width: 100%; border-collapse: collapse; margin: 2px 0 4px 0; font-size: 7.8pt; }');
    out.push('  table.data-table th { background: #6b1111; color: #ffffff; font-weight: 700; padding: 2.5px 4px; border: 1px solid #6b1111; text-align: center; font-size: 7.8pt; }');
    out.push('  table.data-table td { border: 1px solid #d4af37; padding: 2.5px 4px; color: #220f00; font-size: 7.8pt; }');
    out.push('  table.data-table tr:nth-child(even) { background: #fdfbf7; }');
    out.push('  .bold { font-weight: 700; }');
    out.push('  .center { text-align: center; }');
    out.push('  .gold-text { color: #8b2500; font-weight: 700; }');
    out.push('  .chart-header-title { text-align: center; font-weight: 700; color: #6b1111; font-size: 8.5pt; margin-bottom: 2px; background: #fffbf0; padding: 2px 4px; border-radius: 3px; border: 1px solid #d4af37; }');
    out.push('  .si-chart { display: grid; grid-template-columns: repeat(4, 1fr); grid-template-rows: repeat(4, 1fr); border: 1.5px solid #8b2500; width: 100%; max-width: 235px; height: 205px; margin: 0 auto; background: #ffffff; }');
    out.push('  .si-cell { border: 1px solid #d4af37; padding: 1px 2px; position: relative; font-size: 7pt; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-start; }');
    out.push('  .si-cell.lagna-cell { background: #fff8eb; }');
    out.push('  .si-cell.center-box { grid-column: 2 / span 2; grid-row: 2 / span 2; background: #fffbf0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; font-weight: 800; font-size: 9pt; color: #6b1111; border: 1.5px solid #8b2500; padding: 1.5px; line-height: 1.2; }');
    out.push('  .si-sign-name { font-size: 6.5pt; color: #78350f; font-weight: 700; line-height: 1; }');
    out.push('  .si-planets { font-size: 7.2pt; font-weight: 700; color: #1e293b; margin-top: 1px; line-height: 1.2; text-align: center; }');
    out.push('  .lagna-badge { color: #b91c1c; font-weight: 800; }');
    out.push('  .highlight-card { background: #fffbf0; border: 1.2px solid #d4af37; border-radius: 4px; padding: 5px 8px; margin: 4px 0; }');
    out.push('  .section-title, .sub-block-title { break-after: avoid; page-break-after: avoid; break-inside: avoid; }');
    out.push('  table.data-table thead { display: table-header-group; }');
    out.push('  table.data-table tr, .keep-together, .highlight-card { break-inside: avoid; page-break-inside: avoid; }');
    out.push('  .parihara-page { break-before: page; page-break-before: always; }');
    out.push('  .parihara-title { text-align: center; border-bottom: 2px solid #8b2500; padding-bottom: 5px; margin: 2mm 0 4mm 0; font-size: 16pt; font-weight: 800; color: #8b2500; letter-spacing: 0.5px; }');
    out.push('  .parihara-box { border: 1.5px dashed #d4af37; border-radius: 8px; background: #fffdf8; padding: 4mm 5mm; margin-bottom: 4mm; }');
    out.push('  .parihara-head { font-size: 9.5pt; font-weight: 700; color: #8b2500; border-bottom: 1px dashed #d4af37; padding-bottom: 2mm; margin-bottom: 1mm; }');
    // Ruled lines: one line every 8mm, matching the text line height so typed text sits on them.
    out.push('  .parihara-text { font-size: 11pt; line-height: 8mm; white-space: pre-wrap; word-wrap: break-word; color: #2b1d0c; background-image: repeating-linear-gradient(to bottom, transparent 0, transparent 7.7mm, #e8d6a4 7.7mm, #e8d6a4 8mm); }');
    out.push('  .contact-card { break-inside: avoid; page-break-inside: avoid; border: 2px solid #8b2500; outline: 1px solid #d4af37; outline-offset: -3px; background: radial-gradient(circle at 50% 20%, #ffffff 0%, #fffcf2 45%, #faedd7 100%); padding: 12px 18px; border-radius: 8px; text-align: center; margin-top: 2mm; }');
    out.push('</style>');
    out.push('</head>');
    out.push('<body>');
    out.push('<div class="page-frame"></div>');

    // ── PAGE 1: ప్రాథమిక వివరాలు, పంచాంగం & నిరాయణ గ్రహ స్థానాలు ──
    if (sec.basicAndPanchanga) {
      out.push('<section class="report-section">');
      out.push('    <div class="main-header">');
      out.push('      <div class="top-blessing-row">');
      out.push('        <span class="title-ornament">卐</span>');
      out.push(`        <span class="top-blessing">|| ${this.blessingHeader} ||</span>`);
      out.push('        <span class="title-ornament">卐</span>');
      out.push('      </div>');
      out.push(`      <div class="guru-blessing">❖ ${this.guruBlessing} ❖</div>`);
      out.push('      <div class="title-divider">');
      out.push('        <div class="title-divider-line"></div>');
      out.push('        <span class="title-ornament">❖</span>');
      out.push('        <div class="title-divider-line"></div>');
      out.push('      </div>');
      out.push(`      <h1 class="app-title">${this.esc(officeName)}</h1>`);
      out.push(`      <div class="expertise-bar">${this.expertiseLine}</div>`);
      if (headerPill) out.push(`      <div class="scholar-pill">${this.esc(headerPill)}</div>`);
      out.push(`      <div class="sloka-box">${this.invocationShloka.replace(/\n/g, '<br>')}</div>`);
      out.push('    </div>');

      out.push('    <div class="grid-2">');
      out.push('      <div>');
      out.push('        <div class="section-title">1. జాతక ప్రాథమిక వివరాలు</div>');
      out.push('        <table class="data-table">');
      out.push(`          <tr><td class="bold" style="width:38%;">పేరు:</td><td><b>${this.esc(birth.name || 'శ్రీ / కుమారి')}</b></td></tr>`);
      out.push(`          <tr><td class="bold">తేదీ / వారం:</td><td>${this.formatDate(birth.dateTime)}, ${weekdayTel}</td></tr>`);
      out.push(`          <tr><td class="bold">సమయము:</td><td>${this.formatTime(birth.dateTime)}</td></tr>`);
      out.push(`          <tr><td class="bold">జన్మ స్థలము:</td><td>${this.esc(birth.placeName)}</td></tr>`);
      out.push(`          <tr><td class="bold">అక్షాంశ/రేఖాంశం:</td><td>${formatLatLon(birth.latitude, birth.longitude)}</td></tr>`);
      out.push(`          <tr><td class="bold">ఆయనాంశము:</td><td>లాహిరి (${this.formatDms(chartData.ayanamsa)})</td></tr>`);
      out.push('        </table>');
      out.push('      </div>');
      out.push('      <div>');
      out.push('        <div class="section-title">2. జన్మ పంచాంగ వివరములు</div>');
      out.push('        <table class="data-table">');
      out.push(`          <tr><td class="bold" style="width:38%;">తిథి:</td><td><b>${tithiTel}</b></td></tr>`);
      out.push(`          <tr><td class="bold">జన్మ నక్షత్రం:</td><td><b>${nakTel}</b></td></tr>`);
      out.push(`          <tr><td class="bold">నిత్య యోగం:</td><td>${yogaTel}</td></tr>`);
      out.push(`          <tr><td class="bold">కరణం:</td><td>${karanaTel}</td></tr>`);
      out.push(`          <tr><td class="bold">సూర్యోదయ/అస్తమయం:</td><td>${this.formatTime(panchanga.sunrise)} / ${this.formatTime(panchanga.sunset)}</td></tr>`);
      out.push(`          <tr><td class="bold">రాహు కాలం:</td><td>${this.formatTime(panchanga.rahuKalam[0])} - ${this.formatTime(panchanga.rahuKalam[1])}</td></tr>`);
      out.push('        </table>');
      out.push('      </div>');
      out.push('    </div>');

      out.push('    <div class="section-title">3. నిరాయణ గ్రహ స్థితిగతుల సమగ్ర పట్టిక (Planetary Positions & Dignities)</div>');
      out.push('    <table class="data-table">');
      out.push('      <thead><tr><th>గ్రహము</th><th>రాశి</th><th>అంశలు (స్పష్టం)</th><th>నక్షత్రం</th><th>పాదం</th><th>నక్షత్రాధిపతి</th><th>స్థితి</th></tr></thead>');
      out.push('      <tbody>');
      out.push(`        <tr style="background:#fff3e0; font-weight:700;"><td class="center gold-text">లగ్నము</td><td class="center">${AstroConstants.rashisTelugu[chartData.ascendant.rashiIndex]}</td><td class="center">${this.formatDms(chartData.ascendant.degreesInRashi)}</td><td class="center">${AstroConstants.nakshatrasTelugu[chartData.ascendant.nakshatraIndex]}</td><td class="center">${chartData.ascendant.pada}</td><td class="center">${AstroConstants.nakshatraLordsTelugu[chartData.ascendant.nakshatraIndex]}</td><td class="center gold-text">లగ్న కేంద్రం</td></tr>`);
      for (const p of chartData.planets) {
        const pTel = AstroConstants.planetNamesTelugu[p.name] || p.name;
        const rTel = AstroConstants.rashisTelugu[p.rashiIndex];
        const nTel = AstroConstants.nakshatrasTelugu[p.nakshatraIndex];
        const nLordTel = AstroConstants.nakshatraLordsTelugu[p.nakshatraIndex];
        const degStr = this.formatDms(p.degreesInRashi);
        const digHtml = this.getTeluguDignity(p);
        const retroStr = p.isRetrograde ? ' <span style="color:#c2410c; font-weight:700;">(వ)</span>' : '';
        const combStr = p.isCombust ? ' <span style="color:#ea580c; font-weight:700;">(మౌ)</span>' : '';
        out.push(`        <tr><td class="center bold">${pTel}${retroStr}${combStr}</td><td class="center">${rTel}</td><td class="center">${degStr}</td><td class="center">${nTel}</td><td class="center">${p.pada}</td><td class="center">${nLordTel}</td><td class="center">${digHtml}</td></tr>`);
      }
      out.push('      </tbody></table>');
      out.push('    <div style="font-size:8pt; color:#6b1111; margin-top:4px;">సూచన: <span style="color:#c2410c; font-weight:700;">(వ)</span> = వక్ర గ్రహము (Retrograde) • <span style="color:#ea580c; font-weight:700;">(మౌ)</span> = మౌఢ్య / అస్తంగత గ్రహము (Combust by Sun).</div>');
      out.push('</section>');
    }

    // ── PAGE 2: అవకహడ చక్రం, ఘాత చక్రం & అదృష్ట విషయములు ──
    if (sec.classicalChakras) {
      const moon = chartData.planets.find(p => p.name === 'Moon') || chartData.planets[1];
      const avakahada = ClassicalAstrologyService.calculateAvakahada(chartData);
      const ghata = ClassicalAstrologyService.calculateGhata(moon.rashiIndex);
      const adrushta = ClassicalAstrologyService.calculateAdrushta(moon.rashiIndex, chartData.ascendant.rashiIndex);

      const abhijitRange = panchanga.abhijitMuhurtham || panchanga.abhijitMuhurtha;
      const brahmaRange = panchanga.brahmaMuhurtham;
      const gulikaRange = panchanga.gulikaKalam || panchanga.gulika;

      out.push('<section class="report-section">');
      out.push(`    <div class="group-banner">అవకహడ, ఘాత చక్రములు & అదృష్ట విషయ దర్శిని</div>`);

      // 1. Avakahada Chakra
      out.push('    <div class="section-title">1. అవకహడ చక్రం (Avakahada Chakra)</div>');
      out.push('    <table class="data-table">');
      out.push(`      <tr><td class="bold" style="width:25%;">వర్ణము (Varna):</td><td style="width:25%;"><b>${avakahada.varna}</b></td><td class="bold" style="width:25%;">వర్ణాధిపతి:</td><td style="width:25%;">${avakahada.varnaLord}</td></tr>`);
      out.push(`      <tr><td class="bold">వశ్యము (Vashya):</td><td><b>${avakahada.vashya}</b></td><td class="bold">యోని (Yoni):</td><td><b>${avakahada.yoni}</b></td></tr>`);
      out.push(`      <tr><td class="bold">గణము (Gana):</td><td><b>${avakahada.gana}</b></td><td class="bold">నాడి (Nadi):</td><td><b>${avakahada.nadi}</b></td></tr>`);
      out.push(`      <tr><td class="bold">రజ్జువు (Rajju):</td><td><b>${avakahada.rajju}</b></td><td class="bold">నామ అక్షరము:</td><td><b style="font-size:9.5pt; color:#8b2500;">${avakahada.namaAkshara}</b></td></tr>`);
      out.push(`      <tr><td class="bold">జన్మ తార:</td><td>${avakahada.tara}</td><td class="bold">చంద్ర రాశి:</td><td>${avakahada.chandraRashi}</td></tr>`);
      out.push('    </table>');

      // 2. Ghata Chakra
      out.push('    <div class="section-title" style="margin-top:5px;">2. ఘాత చక్రం (Inauspicious Factors - జాగ్రత్త పడవలసిన అంశములు)</div>');
      out.push('    <div style="font-size:7.2pt; color:#6b1111; margin-bottom:2px; font-weight:600;">సూచన: ఈ క్రింది రాశి, తిథి, వారములు శుభకార్యాలు, ప్రయాణాలు మరియు నూతన ప్రారంభములకు విడిచిపెట్టవలెను.</div>');
      out.push('    <table class="data-table">');
      out.push(`      <tr><td class="bold" style="width:25%;">ఘాత రాశి:</td><td style="width:25%; color:#c2410c; font-weight:700;">${ghata.ghataRashi}</td><td class="bold" style="width:25%;">ఘాత మాసము:</td><td style="width:25%;">${ghata.ghataMasa}</td></tr>`);
      out.push(`      <tr><td class="bold">ఘాత తిథి:</td><td style="color:#c2410c; font-weight:700;">${ghata.ghataTithi}</td><td class="bold">ఘాత వారము:</td><td style="color:#c2410c; font-weight:700;">${ghata.ghataVara}</td></tr>`);
      out.push(`      <tr><td class="bold">ఘాత నక్షత్రం:</td><td style="color:#c2410c; font-weight:700;">${ghata.ghataNakshatra}</td><td class="bold">ఘాత లగ్నము:</td><td>${ghata.ghataLagna}</td></tr>`);
      out.push(`      <tr><td class="bold">ఘాత ప్రహర/వేళ:</td><td colspan="3">${ghata.ghataPrahar}</td></tr>`);
      out.push('    </table>');

      // 3. Adrushta Vishayalu
      out.push('    <div class="section-title" style="margin-top:5px;">3. అదృష్ట విషయాలు & శుభ మార్గదర్శనం (Lucky Factors & Auspicious Guide)</div>');
      out.push('    <table class="data-table">');
      out.push(`      <tr><td class="bold" style="width:25%;">రాశ్యాధిపతి:</td><td style="width:25%;"><b>${adrushta.rashiLord}</b></td><td class="bold" style="width:25%;">లగ్నాధిపతి:</td><td style="width:25%;"><b>${adrushta.lagnaLord}</b></td></tr>`);
      out.push(`      <tr><td class="bold">అదృష్ట సంఖ్యలు:</td><td><b style="color:#15803d;">${adrushta.luckyNumbers}</b></td><td class="bold">అదృష్ట వారాలు:</td><td>${adrushta.luckyDays}</td></tr>`);
      out.push(`      <tr><td class="bold">అదృష్ట రంగులు:</td><td>${adrushta.luckyColors}</td><td class="bold">అదృష్ట రత్నము:</td><td><b style="color:#8b2500;">${adrushta.luckyGemstone}</b></td></tr>`);
      out.push(`      <tr><td class="bold">అదృష్ట దిక్కు:</td><td>${adrushta.luckyDirection}</td><td class="bold">మిత్ర రాశులు:</td><td>${adrushta.friendlyRashis}</td></tr>`);
      out.push(`      <tr><td class="bold">ఇష్ట దైవము:</td><td colspan="3"><b style="color:#6b1111;">${adrushta.ishtaDevata}</b></td></tr>`);
      out.push('    </table>');

      // 4. Auspicious & Inauspicious Muhurthams
      out.push('    <div class="section-title" style="margin-top:5px;">4. విశేష కాలములు, శుభ ముహూర్తములు & వర్జ్యాలు</div>');
      out.push('    <table class="data-table">');
      out.push(`      <tr><td class="bold" style="width:25%;">సూర్యోదయము:</td><td style="width:25%; color:#b45309; font-weight:700;">${this.formatTime(panchanga.sunrise)}</td><td class="bold" style="width:25%;">సూర్యాస్తమయము:</td><td style="width:25%; color:#b45309; font-weight:700;">${this.formatTime(panchanga.sunset)}</td></tr>`);
      if (abhijitRange) {
        out.push(`      <tr><td class="bold">అభిజిత్ ముహూర్తం:</td><td style="color:#15803d; font-weight:700;">${this.formatTime(abhijitRange[0])} - ${this.formatTime(abhijitRange[1])}</td><td class="bold">బ్రహ్మ ముహూర్తం:</td><td style="color:#15803d; font-weight:700;">${brahmaRange ? `${this.formatTime(brahmaRange[0])} - ${this.formatTime(brahmaRange[1])}` : '-'}</td></tr>`);
      }
      out.push(`      <tr><td class="bold">రాహు కాలం (వర్జ్యం):</td><td style="color:#dc2626; font-weight:700;">${this.formatTime(panchanga.rahuKalam[0])} - ${this.formatTime(panchanga.rahuKalam[1])}</td><td class="bold">యమగండం (వర్జ్యం):</td><td style="color:#ea580c; font-weight:700;">${this.formatTime(panchanga.yamagandam[0])} - ${this.formatTime(panchanga.yamagandam[1])}</td></tr>`);
      if (gulikaRange) {
        out.push(`      <tr><td class="bold">గుళిక కాలం:</td><td colspan="3">${this.formatTime(gulikaRange[0])} - ${this.formatTime(gulikaRange[1])}</td></tr>`);
      }
      out.push('    </table>');

      out.push('</section>');
    }

    // ── PAGES 3 to 6: సమగ్ర షోడశవర్గ చక్రములు (16 Shodashavarga Charts) ──
    const vargaConfigs = [
      {
        enabled: sec.shodashavargaPart1,
        title: 'షోడశవర్గ చక్రములు - భాగము 1 (D1, D9, D2, D3)',
        charts: [DivisionalChartType.d1, DivisionalChartType.d9, DivisionalChartType.d2, DivisionalChartType.d3],
      },
      {
        enabled: sec.shodashavargaPart2,
        title: 'షోడశవర్గ చక్రములు - భాగము 2 (D4, D7, D10, D12)',
        charts: [DivisionalChartType.d4, DivisionalChartType.d7, DivisionalChartType.d10, DivisionalChartType.d12],
      },
      {
        enabled: sec.shodashavargaPart3,
        title: 'షోడశవర్గ చక్రములు - భాగము 3 (D16, D20, D24, D27)',
        charts: [DivisionalChartType.d16, DivisionalChartType.d20, DivisionalChartType.d24, DivisionalChartType.d27],
      },
      {
        enabled: sec.shodashavargaPart4,
        title: 'షోడశవర్గ చక్రములు - భాగము 4 (D30, D40, D45, D60)',
        charts: [DivisionalChartType.d30, DivisionalChartType.d40, DivisionalChartType.d45, DivisionalChartType.d60],
      },
    ];

    for (const vp of vargaConfigs) {
      if (!vp.enabled) continue;
      out.push('<section class="report-section">');
      out.push(`    <div class="section-title">${vp.title}</div>`);

      out.push('    <div class="grid-2 keep-together" style="margin-bottom: 8px;">');
      out.push('      <div>');
      out.push(`        <div class="chart-header-title">${DivisionalChartService.getDivisionalTitle(vp.charts[0])}</div>`);
      out.push(this.buildDivisionalChartHtml(chartData, vp.charts[0]));
      out.push('      </div>');
      out.push('      <div>');
      out.push(`        <div class="chart-header-title">${DivisionalChartService.getDivisionalTitle(vp.charts[1])}</div>`);
      out.push(this.buildDivisionalChartHtml(chartData, vp.charts[1]));
      out.push('      </div>');
      out.push('    </div>');

      out.push('    <div class="grid-2 keep-together">');
      out.push('      <div>');
      out.push(`        <div class="chart-header-title">${DivisionalChartService.getDivisionalTitle(vp.charts[2])}</div>`);
      out.push(this.buildDivisionalChartHtml(chartData, vp.charts[2]));
      out.push('      </div>');
      out.push('      <div>');
      out.push(`        <div class="chart-header-title">${DivisionalChartService.getDivisionalTitle(vp.charts[3])}</div>`);
      out.push(this.buildDivisionalChartHtml(chartData, vp.charts[3]));
      out.push('      </div>');
      out.push('    </div>');

      out.push('</section>');
    }

    // ── PAGE 6: ద్వాదశ భావ స్ఫుట పట్టిక & సర్వాష్టకవర్గము ──
    if (sec.bhavaAndSav) {
      out.push('<section class="report-section">');
      out.push('    <div class="section-title">4. ద్వాదశ భావ స్ఫుట పట్టిక (12 Houses Bhava Sputa Patika & Lords)</div>');
      out.push('    <table class="data-table">');
      out.push('      <thead><tr><th>భావము</th><th>భావ ఆరంభము</th><th>భావ మధ్యము (స్ఫుటం)</th><th>భావ అంత్యము</th><th>భావాధిపతి</th></tr></thead><tbody>');
      const lagnaLon = chartData.ascendant.longitude;
      for (let i = 0; i < 12; i++) {
        const h = i + 1;
        const midLon = (lagnaLon + (h - 1) * 30.0) % 360.0;
        const startLon = (midLon - 15.0 + 360.0) % 360.0;
        const endLon = (midLon + 15.0) % 360.0;
        const rIdx = Math.floor(midLon / 30.0) % 12;
        const lord = AstroConstants.rashiLordsTelugu[rIdx];
        out.push(`        <tr><td class="center bold gold-text">${h}వ భావము</td><td class="center">${this.formatDms(startLon)}</td><td class="center bold">${this.formatDms(midLon)}</td><td class="center">${this.formatDms(endLon)}</td><td class="center bold">${lord}</td></tr>`);
      }
      out.push('      </tbody></table>');

      out.push('    <div class="section-title">5. సర్వాష్టకవర్గ చక్రము & 337 బిందువుల సమగ్ర పట్టిక (SAV 337)</div>');
      out.push('    <div class="grid-2 keep-together" style="align-items:center;">');
      out.push('      <div>');
      out.push(this.buildSavChartHtml(ashtakavarga));
      out.push('      </div>');
      out.push('      <div>');
      out.push('        <table class="data-table" style="font-size:8pt;">');
      out.push('          <thead><tr><th>రాశి</th><th>రవి</th><th>చం</th><th>కు</th><th>బు</th><th>గు</th><th>శు</th><th>శని</th><th>SAV</th></tr></thead><tbody>');
      const planets7 = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
      for (let rIdx = 0; rIdx < 12; rIdx++) {
        const savPts = ashtakavarga.sav[rIdx] || 0;
        const isHigh = savPts >= 28;
        let rowHtml = `          <tr style="${isHigh ? 'background:#f0fdf4;' : ''}"><td class="bold">${AstroConstants.rashisTelugu[rIdx]}</td>`;
        for (const p of planets7) {
          const pts = ashtakavarga.bav[p]?.[rIdx] || 0;
          rowHtml += `<td class="center">${pts}</td>`;
        }
        rowHtml += `<td class="center bold ${isHigh ? 'gold-text' : ''}">${savPts}</td></tr>`;
        out.push(rowHtml);
      }
      out.push('        </tbody></table>');
      out.push('      </div>');
      out.push('    </div>');
      out.push('</section>');
    }

    // ── PAGE 7: షడ్బల బలాబలాలు, భృగు బిందువు, యోగీ-అవయోగీ & చరకారకములు ──
    if (sec.shadbalaAndSpecial) {
      out.push('<section class="report-section">');
      out.push('    <div class="section-title">6. షడ్బల బలాబలాల సమగ్ర పట్టిక (Shadbala Strength Analysis)</div>');
      out.push('    <table class="data-table" style="font-size:8pt;">');
      out.push('      <thead><tr><th>గ్రహము</th><th>స్థాన</th><th>దిగ్</th><th>కాల</th><th>చేష్ట</th><th>నైసర్గిక</th><th>దృగ్</th><th>మొత్తం రూపాలు</th><th>ర్యాంకు</th></tr></thead><tbody>');
      for (const sb of shadbala) {
        const pTel = AstroConstants.planetNamesTelugu[sb.planetName] || sb.planetName;
        out.push(`      <tr><td class="bold">${pTel}</td><td class="center">${sb.sthanaBala.toFixed(0)}</td><td class="center">${sb.digBala.toFixed(0)}</td><td class="center">${sb.kalaBala.toFixed(0)}</td><td class="center">${sb.chestaBala.toFixed(0)}</td><td class="center">${sb.naisargikaBala.toFixed(0)}</td><td class="center">${sb.drikBala.toFixed(0)}</td><td class="center bold">${sb.totalRupas.toFixed(1)}</td><td class="center bold gold-text">#${sb.rank}</td></tr>`);
      }
      out.push('    </tbody></table>');

      out.push('    <div class="section-title">7. భృగు బిందువు, యోగీ-అవయోగీ & జైమిని 7 చరకారకములు</div>');
      out.push('    <div class="grid-2">');
      out.push('      <div>');
      out.push('        <table class="data-table">');
      out.push(`          <tr><td class="bold" style="width:42%;">భృగు బిందువు (Bhrigu Bindu):</td><td><b>${special.bhriguBinduRashi} (${this.formatDms(special.bhriguBinduRashiDeg)})</b><br><span style="font-size:8pt; color:#8b2500;">భాగ్య బిందువు (${special.bhriguBinduHouse}వ భావం)</span></td></tr>`);
      out.push(`          <tr><td class="bold">యోగ గ్రహము (Yogi):</td><td><b>${special.yogiPlanet}</b> (${special.yogiRashi} - ${special.yogiNakshatra})</td></tr>`);
      out.push(`          <tr><td class="bold">సహయోగి గ్రహము:</td><td><b>${special.sahayogiPlanet}</b></td></tr>`);
      out.push(`          <tr><td class="bold">అవయోగ గ్రహము:</td><td><b>${special.avayogiPlanet}</b> (${special.avayogiRashi} - ${special.avayogiNakshatra})</td></tr>`);
      out.push('        </table>');
      out.push('      </div>');
      out.push('      <div>');
      out.push('        <table class="data-table">');
      out.push('          <thead><tr><th>చరకారకము</th><th>గ్రహము</th><th>రాశి స్థానం</th></tr></thead><tbody>');
      for (const k of special.charaKarakas) {
        out.push(`          <tr><td class="bold gold-text">${k.nameTelugu}</td><td class="center bold">${k.planetTelugu}</td><td class="center">${k.rashiTelugu} (${this.formatDms(k.degreeInRashi)})</td></tr>`);
      }
      out.push('        </tbody></table>');
      out.push('      </div>');
      out.push('    </div>');

      out.push('    <div class="highlight-card" style="margin-top: 8px;">');
      out.push('      <div style="font-weight:700; color:#6b1111; font-size:9pt; margin-bottom:2px;">✦ భృగు బిందువు విశేష ఫలితము:</div>');
      out.push('      <div style="font-size:8pt; color:#3e1b00; line-height:1.35;">రాహువు నుండి చంద్రుని వరకు గల దూరపు ఖచ్చితమైన మధ్య బిందువునే "భృగు బిందువు" (Destiny Point) అంటారు. గోచార గురుడు లేదా శుభ గ్రహములు ఈ బిందువును సంధించిన కాలంలో భాగ్యోదయము, వివాహము, ఉద్యోగ ప్రాప్తి మరియు విశేష ధనలాభములు సిద్ధించును.</div>');
      out.push('    </div>');
      out.push('</section>');
    }

    // ── PAGE: విశేష యోగములు & సమగ్ర దోష విశ్లేషణ ──
    if (sec.yogasAndDoshas) {
      out.push('<section class="report-section">');
      out.push(`    <div class="group-banner">విశేష యోగములు & సమగ్ర దోష విశ్లేషణ</div>`);

      // 1. Vedic Yogas
      out.push('    <div class="section-title">1. జాతకంలో గల విశేష యోగములు (Major Vedic Yogas)</div>');
      if (yogasList && yogasList.length > 0) {
        out.push('    <table class="data-table">');
        out.push('      <thead><tr><th style="width:28%;">యోగము పేరు</th><th style="width:20%;">కారక గ్రహాలు</th><th style="width:14%;">రకము</th><th>శాస్త్రీయ ఫలితము (Classical Effect)</th></tr></thead><tbody>');
        for (const yg of yogasList.slice(0, 7)) {
          const catTel = yg.category === 'raja' ? 'రాజయోగం' : (yg.category === 'dhana' ? 'ధనయోగం' : (yg.category === 'mahapurusha' ? 'మహాపురుష' : 'శుభయోగం'));
          const planetsTel = yg.planets.map((p: string) => AstroConstants.planetNamesTelugu[p] || p).join(', ');
          out.push(`        <tr><td class="bold gold-text">${this.esc(yg.teluguName || yg.name)}</td><td class="center">${this.esc(planetsTel)}</td><td class="center">${catTel}</td><td style="font-size:7.2pt;">${this.esc(yg.teluguDescription || yg.description)}</td></tr>`);
        }
        out.push('      </tbody></table>');
      } else {
        out.push('    <div class="highlight-card"><div style="font-size:8pt; color:#475569;">ఈ జాతకంలో సామాన్య గ్రహ స్థితి కలదు. ప్రధాన అరిష్ట యోగములు ఏవీ లేవు.</div></div>');
      }

      // 2. Comprehensive Dosha Analysis
      out.push('    <div class="section-title" style="margin-top:6px;">2. సమగ్ర దోష విశ్లేషణ (Dosha Analysis & Classical Cancellations)</div>');
      out.push('    <table class="data-table">');
      out.push('      <thead><tr><th style="width:22%;">దోషము</th><th style="width:22%;">స్థితి</th><th>శాస్త్రీయ వివరణ & మినహాయింపు (Cancellations)</th></tr></thead><tbody>');

      // Kuja Dosha
      const kdStatus = dosha.kujaDosha.hasDosha
        ? '<span style="color:#dc2626; font-weight:700;">దోషము కలదు</span>'
        : '<span style="color:#16a34a; font-weight:700;">దోషము లేదు / రద్దు</span>';
      out.push(`        <tr><td class="bold">కుజ దోషం (మంగళ)</td><td class="center">${kdStatus}</td><td style="font-size:7.2pt;">${this.esc(dosha.kujaDosha.description)}</td></tr>`);

      // Kalsarpa Dosha
      const ksdStatus = dosha.kaalSarpa.hasDosha
        ? `<span style="color:#dc2626; font-weight:700;">${this.esc(dosha.kaalSarpa.teluguTypeName)}</span>`
        : '<span style="color:#16a34a; font-weight:700;">దోషము లేదు</span>';
      out.push(`        <tr><td class="bold">కాలసర్ప దోషం</td><td class="center">${ksdStatus}</td><td style="font-size:7.2pt;">${this.esc(dosha.kaalSarpa.description)}</td></tr>`);

      out.push('      </tbody></table>');

      out.push('    <div class="highlight-card" style="margin-top:6px;">');
      out.push('      <div style="font-weight:700; color:#6b1111; font-size:8.5pt; margin-bottom:2px;">✦ పరాశర మహర్షి ప్రవచనము:</div>');
      out.push('      <div style="font-size:7.5pt; color:#3e1b00; line-height:1.35;">"సర్వేషాం చైవ దోషాణాం గురుదృష్ట్యా వినశ్యతి" — గురు దృష్టి లేదా లగ్నాధిపతి బలము వలన ఎటువంటి జాతక దోషములైనా శమించి శుభ ఫలితములను ఇచ్చును. నిత్య ఇష్టదైవ ప్రార్థన, సదాచారము సర్వదా రక్షించును.</div>');
      out.push('    </div>');

      out.push('</section>');
    }

    // ── PAGE: ప్రస్తుత గోచార గ్రహ సంచారము & ఏలినాటి శని దర్శిని ──
    if (sec.gocharAnalysis) {
      out.push('<section class="report-section">');
      out.push(`    <div class="group-banner">ప్రస్తుత గోచార గ్రహ సంచారము & ఏలినాటి శని</div>`);

      // 1. Current Transits Table
      out.push('    <div class="section-title">1. ప్రస్తుత గోచార గ్రహ సంచారము (Janma Rashi Transit Positions)</div>');
      out.push('    <table class="data-table">');
      out.push('      <thead><tr><th>గ్రహము</th><th>గోచార రాశి</th><th>చంద్రుని నుండి స్థానము</th><th>శుభ/అశుభ స్థితి</th><th>గోచార ఫలితము (Transit Influence)</th></tr></thead><tbody>');
      for (const tp of gocharData.transits) {
        const statusBadge = tp.isBenefic
          ? '<span style="color:#16a34a; font-weight:700;">శుభ ఫలప్రదం</span>'
          : '<span style="color:#dc2626; font-weight:700;">అశుభ / మధ్యమ</span>';
        out.push(`        <tr><td class="bold center">${this.esc(tp.teluguName)}</td><td class="center">${this.esc(tp.rashiTelugu)}</td><td class="center">${tp.houseFromMoon}వ భావము</td><td class="center">${statusBadge}</td><td style="font-size:7.2pt;">${this.esc(tp.effectTelugu)}</td></tr>`);
      }
      out.push('      </tbody></table>');

      // 2. Sade Sati / Shani Gochar
      out.push('    <div class="section-title" style="margin-top:6px;">2. శని గోచార స్థితి & ఏలినాటి శని సమగ్ర విశ్లేషణ (Saturn Transit & Sade Sati)</div>');
      out.push('    <div class="highlight-card">');
      out.push(`      <div style="font-size:8pt; line-height:1.4;">${this.esc(gocharData.sadeSatiStatus)}</div>`);
      out.push('    </div>');

      // 3. Guru Bala
      out.push('    <div class="section-title" style="margin-top:6px;">3. గురు బల విశ్లేషణ (Guru Bala / Jupiter Strength)</div>');
      out.push('    <div class="highlight-card">');
      out.push(`      <div style="font-size:8pt; line-height:1.4;">${this.esc(gocharData.guruBalaStatus)}</div>`);
      out.push('    </div>');

      out.push('</section>');
    }

    // ── DASHAS DATA PREPARATION (Level 2 to 5) ──
    const allAntars80: Array<{ mahaPlanet: string; antar: DashaPeriod; startAge: number; endAge: number }> = [];
    for (const m of dashas) {
      if (m.startDate.getTime() > limit80.getTime()) continue;
      const antars = DashaService.getSubPeriods(m);
      for (const a of antars) {
        if (a.startDate.getTime() < limit80.getTime()) {
          const sAge = (a.startDate.getTime() - birth.dateTime.getTime()) / (365.2425 * 86400 * 1000);
          const eAge = (a.endDate.getTime() - birth.dateTime.getTime()) / (365.2425 * 86400 * 1000);
          allAntars80.push({
            mahaPlanet: m.planet,
            antar: a,
            startAge: Math.max(0, sAge),
            endAge: eAge,
          });
        }
      }
    }

    // ── PAGE 8: మహాదశల సమగ్ర పట్టిక & అంతర్దశలు (0 - 40 సంవత్సరాలు) ──
    const antars0to40 = allAntars80.filter(x => x.startAge < 40.0);
    if (sec.dashaOverview) {
      out.push('<section class="report-section">');
      out.push('    <div class="section-title">8. వింశోత్తరి మహాదశల సమగ్ర కాలపరిమితి పట్టిక (120-Year Mahadasha Overview)</div>');
      out.push('    <table class="data-table">');
      out.push('      <thead><tr><th>మహాదశ</th><th>ప్రారంభ తేదీ</th><th>ముగింపు తేదీ</th><th>వ్యవధి</th><th>వయస్సు కాలపరిమితి</th><th>స్థితి</th></tr></thead><tbody>');
      for (const d of dashas) {
        const pTel = AstroConstants.planetNamesTelugu[d.planet] || d.planet;
        const dur = ((d.endDate.getTime() - d.startDate.getTime()) / (365.25 * 86400 * 1000)).toFixed(1);
        const isCurrent = now >= d.startDate && now < d.endDate;
        const startAge = Math.min(120, Math.max(0, (d.startDate.getTime() - birth.dateTime.getTime()) / (365.25 * 86400 * 1000))).toFixed(1);
        const endAge = Math.min(120, Math.max(0, (d.endDate.getTime() - birth.dateTime.getTime()) / (365.25 * 86400 * 1000))).toFixed(1);
        out.push(`      <tr style="${isCurrent ? 'background:#fef3c7; font-weight:700;' : ''}"><td class="center bold">${pTel} మహాదశ</td><td class="center">${this.formatDate(d.startDate)}</td><td class="center">${this.formatDate(d.endDate)}</td><td class="center">${dur} సం.</td><td class="center">${startAge} నుండి ${endAge} సం.</td><td class="center ${isCurrent ? 'gold-text' : ''}">${isCurrent ? '★ ప్రస్తుతం' : 'పూర్తి కాలం'}</td></tr>`);
      }
      out.push('    </tbody></table>');

      out.push('    <div class="section-title">9. అంతర్దశల సమగ్ర కాలచక్రం (జన్మ నుండి 40 సంవత్సరాల వయస్సు వరకు)</div>');
      out.push('    <table class="data-table" style="font-size:7.5pt;">');
      out.push('      <thead><tr><th>క్రమ</th><th>మహా / అంతర దశ</th><th>ప్రారంభ తేదీ</th><th>ముగింపు తేదీ</th><th>వ్యవధి</th><th>వయస్సు</th><th>స్థితి</th></tr></thead><tbody>');
      for (let i = 0; i < antars0to40.length; i++) {
        const item = antars0to40[i];
        const mTel = AstroConstants.planetNamesTelugu[item.mahaPlanet] || item.mahaPlanet;
        const aTel = AstroConstants.planetNamesTelugu[item.antar.planet] || item.antar.planet;
        const isActive = now >= item.antar.startDate && now < item.antar.endDate;
        const isPast = item.antar.endDate < now;
        const status = isActive ? '★ ప్రస్తుతం' : (isPast ? 'గతించినది' : 'రాబోవునది');
        out.push(`      <tr style="${isActive ? 'background:#fef3c7; font-weight:700;' : (isPast ? 'color:#6b7280;' : '')}"><td class="center">${i + 1}</td><td class="bold">${mTel} / ${aTel}</td><td class="center">${this.formatDate(item.antar.startDate)}</td><td class="center">${this.formatDate(item.antar.endDate)}</td><td class="center">${DashaService.formatDuration(item.antar.startDate, item.antar.endDate)}</td><td class="center">${item.startAge.toFixed(1)} - ${item.endAge.toFixed(1)} సం.</td><td class="center ${isActive ? 'gold-text' : ''}">${status}</td></tr>`);
      }
      out.push('    </tbody></table>');
      out.push('</section>');
    }

    // ── PAGE 9: అంతర్దశల సమగ్ర పట్టిక (40 నుండి 80+ సంవత్సరాలు) ──
    const antars40to80 = allAntars80.filter(x => x.startAge >= 40.0);
    if (sec.dashaAntar40to80) {
      out.push('<section class="report-section">');
      out.push('    <div class="section-title">10. అంతర్దశల సమగ్ర కాలచక్రం (40 నుండి 80+ సంవత్సరాల వయస్సు వరకు)</div>');
      out.push('    <table class="data-table" style="font-size:7.5pt;">');
      out.push('      <thead><tr><th>క్రమ</th><th>మహా / అంతర దశ</th><th>ప్రారంభ తేదీ</th><th>ముగింపు తేదీ</th><th>వ్యవధి</th><th>వయస్సు</th><th>స్థితి</th></tr></thead><tbody>');
      for (let i = 0; i < antars40to80.length; i++) {
        const item = antars40to80[i];
        const mTel = AstroConstants.planetNamesTelugu[item.mahaPlanet] || item.mahaPlanet;
        const aTel = AstroConstants.planetNamesTelugu[item.antar.planet] || item.antar.planet;
        const isActive = now >= item.antar.startDate && now < item.antar.endDate;
        const isPast = item.antar.endDate < now;
        const status = isActive ? '★ ప్రస్తుతం' : (isPast ? 'గతించినది' : 'రాబోవునది');
        out.push(`      <tr style="${isActive ? 'background:#fef3c7; font-weight:700;' : (isPast ? 'color:#6b7280;' : '')}"><td class="center">${antars0to40.length + i + 1}</td><td class="bold">${mTel} / ${aTel}</td><td class="center">${this.formatDate(item.antar.startDate)}</td><td class="center">${this.formatDate(item.antar.endDate)}</td><td class="center">${DashaService.formatDuration(item.antar.startDate, item.antar.endDate)}</td><td class="center">${item.startAge.toFixed(1)} - ${item.endAge.toFixed(1)} సం.</td><td class="center ${isActive ? 'gold-text' : ''}">${status}</td></tr>`);
      }
      out.push('    </tbody></table>');
      out.push('</section>');
    }

    // ── PAGES 10 to 12: ప్రత్యంతర దశల సమగ్ర కాలచక్రం (Level 3: Pratyantar Dashas up to 80 Years) ──
    if (sec.pratyantarDashas) {
      for (let pIdx = 0; pIdx < 3; pIdx++) {
        const pStart = pIdx * 3;
        const pageAntars = allAntars80.slice(pStart, pStart + 3);

        out.push('<section class="report-section">');
        out.push(`    <div class="section-title">11.${pIdx + 1} ప్రత్యంతర దశల సమగ్ర పట్టిక (Level 3: Pratyantar Dashas - భాగము ${pIdx + 1})</div>`);

        for (const aItem of pageAntars) {
          const a = aItem.antar;
          const mTel = AstroConstants.planetNamesTelugu[aItem.mahaPlanet] || aItem.mahaPlanet;
          const aTel = AstroConstants.planetNamesTelugu[a.planet] || a.planet;
          const pdList = DashaService.getSubPeriods(a);

          out.push(`    <div class="sub-block-title" style="font-size:7.5pt; font-weight:700; color:#6b1111; margin-top:3px; background:#fff7ed; padding:2px 6px; border-left:3px solid #8b2500;">✦ ${mTel} మహాదశ / ${aTel} అంతర (${this.formatDate(a.startDate)} నుండి ${this.formatDate(a.endDate)}):</div>`);
          out.push('    <table class="data-table" style="font-size:6.8pt; margin-bottom:3px;">');
          out.push('      <thead><tr><th>ప్రత్యంతర నాథుడు</th><th>ప్రారంభ తేదీ</th><th>ముగింపు తేదీ</th><th>వ్యవధి</th><th>స్థితి</th></tr></thead><tbody>');
          for (const pd of pdList) {
            const pdTel = AstroConstants.planetNamesTelugu[pd.planet] || pd.planet;
            const isPdActive = now >= pd.startDate && now < pd.endDate;
            out.push(`      <tr style="${isPdActive ? 'background:#ecfdf5; font-weight:700;' : ''}"><td class="center bold">${mTel}/${aTel}/${pdTel}</td><td class="center">${this.formatDate(pd.startDate)}</td><td class="center">${this.formatDate(pd.endDate)}</td><td class="center">${DashaService.formatDuration(pd.startDate, pd.endDate)}</td><td class="center ${isPdActive ? 'gold-text' : ''}">${isPdActive ? '★ ప్రస్తుతం' : ''}</td></tr>`);
          }
          out.push('      </tbody></table>');
        }

        out.push('</section>');
      }
    }

    // ── PAGES 13 & 14: సూక్ష్మ దశల సమగ్ర విశ్లేషణ (Level 4: Sookshma Dashas up to 80 Years) ──
    if (sec.sookshmaDashas) {
      const focalPds: Array<{ mTel: string; aTel: string; pdTel: string; pd: DashaPeriod }> = [];
      for (const aItem of allAntars80) {
        const a = aItem.antar;
        const pdList = DashaService.getSubPeriods(a);
        for (const pd of pdList) {
          const isPdActive = now >= pd.startDate && now < pd.endDate;
          if (isPdActive || focalPds.length < 8) {
            const mTel = AstroConstants.planetNamesTelugu[aItem.mahaPlanet] || aItem.mahaPlanet;
            const aTel = AstroConstants.planetNamesTelugu[a.planet] || a.planet;
            const pdTel = AstroConstants.planetNamesTelugu[pd.planet] || pd.planet;
            focalPds.push({ mTel, aTel, pdTel, pd });
          }
        }
      }

      for (let sPage = 0; sPage < 2; sPage++) {
        const sStart = sPage * 2;
        const currentBatch = focalPds.slice(sStart, sStart + 2);

        out.push('<section class="report-section">');
        out.push(`    <div class="section-title">12.${sPage + 1} సూక్ష్మ దశల సమగ్ర పట్టిక (Level 4: Sookshma Dashas - భాగము ${sPage + 1})</div>`);

        for (const fItem of currentBatch) {
          const sdList = DashaService.getSubPeriods(fItem.pd);
          out.push(`    <div class="sub-block-title" style="font-size:7.5pt; font-weight:700; color:#6b1111; margin-top:3px; background:#eff6ff; padding:2px 6px; border-left:3px solid #1e40af;">✦ ${fItem.mTel} / ${fItem.aTel} / ${fItem.pdTel} ప్రత్యంతర (${this.formatDate(fItem.pd.startDate)} నుండి ${this.formatDate(fItem.pd.endDate)}):</div>`);
          out.push('    <table class="data-table" style="font-size:6.5pt; margin-bottom:3px;">');
          out.push('      <thead><tr><th>సూక్ష్మ నాథుడు</th><th>ప్రారంభ తేదీ & సమయం</th><th>ముగింపు తేదీ & సమయం</th><th>వ్యవధి</th><th>స్థితి</th></tr></thead><tbody>');
          for (const sd of sdList) {
            const sdTel = AstroConstants.planetNamesTelugu[sd.planet] || sd.planet;
            const isSdActive = now >= sd.startDate && now < sd.endDate;
            out.push(`      <tr style="${isSdActive ? 'background:#e0f2fe; font-weight:700;' : ''}"><td class="center bold">${sdTel} సూక్ష్మ</td><td class="center">${this.formatDateTime(sd.startDate)}</td><td class="center">${this.formatDateTime(sd.endDate)}</td><td class="center">${DashaService.formatDuration(sd.startDate, sd.endDate)}</td><td class="center ${isSdActive ? 'gold-text' : ''}">${isSdActive ? '★ ప్రస్తుతం' : ''}</td></tr>`);
          }
          out.push('      </tbody></table>');
        }

        out.push('</section>');
      }
    }

    // ── PAGES 15 to 24: ప్రాణ దశల సమగ్ర విశ్లేషణ (Level 5: Prana Dashas for ALL 80 YEARS down to Seconds) ──
    if (sec.pranaDashas) {
      const pranaStages: Array<[number, number, string]> = [
        [0, 8, 'బాల్య కాలం & ప్రాథమిక వికాసం (Childhood 0-8 yrs)'],
        [8, 16, 'విద్యాభ్యాస కాలం & కౌమార దశ (Education & Growth 8-16 yrs)'],
        [16, 24, 'ఉన్నత విద్యాభ్యాసం & యవ్వన ప్రవేశం (Higher Studies & Youth 16-24 yrs)'],
        [24, 32, 'ఉద్యోగ ప్రాప్తి, వివాహం & జీవిత స్థిరత్వం (Career Launch & Marriage 24-32 yrs)'],
        [32, 40, 'కుటుంబ సౌభాగ్యం & వృత్తిపర పురోగతి (Family Settlement & Growth 32-40 yrs)'],
        [40, 48, 'ఆర్థిక పురోభివృద్ధి & సామాజిక గౌరవం (Mid-Career & Prosperity 40-48 yrs)'],
        [48, 56, 'పరిపక్వత, ఉన్నత విజయాలు & స్థిరసంపద (Peak Achievements 48-56 yrs)'],
        [56, 64, 'కీర్తి ప్రతిష్టలు, సంతాన సౌఖ్యం (Senior Leadership & Honours 56-64 yrs)'],
        [64, 72, 'విశ్రాంతి, దైవచింతన & ఆధ్యాత్మికోన్నతి (Retirement & Spirituality 64-72 yrs)'],
        [72, 80, 'పూర్ణాయుర్దాయం, ఆత్మశాంతి & మోక్ష సాధన (Longevity & Final Destiny 72-80+ yrs)'],
      ];

      for (let pIndex = 0; pIndex < pranaStages.length; pIndex++) {
        const stage = pranaStages[pIndex];
        const startYr = stage[0];
        const endYr = stage[1];
        const stageDesc = stage[2];

        out.push('<section class="report-section">');
        out.push(`    <div class="section-title">13.${pIndex + 1} ప్రాణ దశల సమగ్ర కాలచక్రం: వయస్సు ${startYr} నుండి ${endYr} సం. (${stageDesc})</div>`);

        out.push('    <div class="sub-block-title" style="background: linear-gradient(135deg, #2b1104 0%, #4a1c06 100%); color: #fff; padding: 6px 12px; border-radius: 6px; border: 1.5px solid #d4af37; margin-bottom: 6px; font-size: 8.5pt;">');
        out.push(`      <span style="color: #fde047; font-weight: 800;">వయస్సు దశ:</span> <b>${startYr} నుండి ${endYr} సంవత్సరములు</b> • <span style="color:#f472b6; font-weight:700;">ప్రతి సంవత్సరం సమగ్ర దశ & సూక్ష్మ/ప్రాణ క్రమము (Level 5 down to Seconds)</span>`);
        out.push('    </div>');

        out.push(`    <div class="sub-block-title" style="font-size:7.5pt; font-weight:700; color:#8b2500; margin: 3px 0 2px 0;">❖ వయస్సు ${startYr} నుండి ${endYr} సం. వరకు ప్రతి సంవత్సరం నడుచు సమగ్ర దశ & ప్రాణ నాథుడు:</div>`);
        out.push('    <table class="data-table" style="font-size:6.8pt; margin-bottom:5px;">');
        out.push('      <thead><tr><th>వయస్సు</th><th>సంవత్సర కాలం</th><th>మహా / అంతర / ప్రత్యంతర</th><th>సూక్ష్మ దశ</th><th>ప్రాణ నాథుడు</th><th>ప్రాణ ప్రారంభ సమయం</th><th>ప్రాణ ముగింపు సమయం</th><th>స్థితి</th></tr></thead><tbody>');

        let currentStageActiveSd: DashaPeriod | null = null;
        let stageMilestoneSd: DashaPeriod | null = null;

        for (let y = startYr; y < endYr; y++) {
          const yearStart = new Date(birth.dateTime.getTime() + y * 365.2425 * 86400 * 1000);
          const yearEnd = new Date(birth.dateTime.getTime() + (y + 1) * 365.2425 * 86400 * 1000);
          const midDate = new Date(birth.dateTime.getTime() + (y + 0.5) * 365.2425 * 86400 * 1000);

          const h = DashaService.findCurrentHierarchy(dashas, midDate);
          const mTel = h.maha ? (AstroConstants.planetNamesTelugu[h.maha.planet] || h.maha.planet) : '-';
          const aTel = h.antar ? (AstroConstants.planetNamesTelugu[h.antar.planet] || h.antar.planet) : '-';
          const pTel = h.pratyantar ? (AstroConstants.planetNamesTelugu[h.pratyantar.planet] || h.pratyantar.planet) : '-';
          const sTel = h.sookshma ? (AstroConstants.planetNamesTelugu[h.sookshma.planet] || h.sookshma.planet) : '-';
          const prTel = h.prana ? (AstroConstants.planetNamesTelugu[h.prana.planet] || h.prana.planet) : '-';

          const isYearActive = now >= yearStart && now < yearEnd;
          const isPastYear = yearEnd < now;
          const statusStr = isYearActive ? '★ ప్రస్తుత వయస్సు' : (isPastYear ? 'గతించినది' : 'రాబోవునది');

          const prStartStr = h.prana ? this.formatDateTime(h.prana.startDate) : '-';
          const prEndStr = h.prana ? this.formatDateTime(h.prana.endDate) : '-';

          if (isYearActive && h.sookshma) {
            currentStageActiveSd = h.sookshma;
          }
          if (y === startYr + 3 && h.sookshma) {
            stageMilestoneSd = h.sookshma;
          }

          out.push(`      <tr style="${isYearActive ? 'background:#fef3c7; font-weight:700;' : (isPastYear ? 'color:#6b7280;' : '')}">` +
            `<td class="center bold" style="color:${isYearActive ? '#8b2500' : 'inherit'};">${y} - ${y + 1} సం.</td>` +
            `<td class="center">${this.formatDate(yearStart)} - ${this.formatDate(yearEnd)}</td>` +
            `<td class="bold">${mTel} / ${aTel} / ${pTel}</td>` +
            `<td class="center">${sTel} సూక్ష్మ</td>` +
            `<td class="center bold" style="color:#b91c1c;">${prTel} ప్రాణ</td>` +
            `<td class="center">${prStartStr}</td>` +
            `<td class="center">${prEndStr}</td>` +
            `<td class="center bold" style="color:${isYearActive ? '#166534' : (isPastYear ? '#6b7280' : '#8b2500')};">${statusStr}</td>` +
          '</tr>');
        }
        out.push('      </tbody></table>');

        // Full 9 Prana Dashas sequence down to seconds for key focal period of this stage
        const fallbackMid = new Date(birth.dateTime.getTime() + (startYr + 1) * 365.2425 * 86400 * 1000);
        const detailedSd = currentStageActiveSd || stageMilestoneSd || DashaService.findCurrentHierarchy(dashas, fallbackMid).sookshma;

        if (detailedSd) {
          const testDate = new Date(detailedSd.startDate.getTime() + 3600 * 1000);
          const dHierarchy = DashaService.findCurrentHierarchy(dashas, testDate);
          const dM = dHierarchy.maha ? (AstroConstants.planetNamesTelugu[dHierarchy.maha.planet] || dHierarchy.maha.planet) : '';
          const dA = dHierarchy.antar ? (AstroConstants.planetNamesTelugu[dHierarchy.antar.planet] || dHierarchy.antar.planet) : '';
          const dP = dHierarchy.pratyantar ? (AstroConstants.planetNamesTelugu[dHierarchy.pratyantar.planet] || dHierarchy.pratyantar.planet) : '';
          const dS = AstroConstants.planetNamesTelugu[detailedSd.planet] || detailedSd.planet;

          const prList = DashaService.getSubPeriods(detailedSd);
          const isDetailedActive = now >= detailedSd.startDate && now < detailedSd.endDate;

          out.push('    <div class="sub-block-title" style="font-size:7.5pt; font-weight:700; color:#6b1111; margin-top:4px; background:#fdf2f8; padding:3px 6px; border-left:3px solid #be185d;">');
          out.push(`      ✦ సమగ్ర 9 ప్రాణ దశల పట్టిక: ${dM} (మహా) → ${dA} (అంతర) → ${dP} (ప్రత్యంతర) → ${dS} (సూక్ష్మ)<br>`);
          out.push(`      <span style="color:#78350f; font-weight:600;">కాలపరిమితి: ${this.formatDateTime(detailedSd.startDate)} నుండి ${this.formatDateTime(detailedSd.endDate)} (${DashaService.formatDuration(detailedSd.startDate, detailedSd.endDate)}) ${isDetailedActive ? '★ [ప్రస్తుతం నడుస్తున్న సూక్ష్మ దశ]' : ''}</span>`);
          out.push('    </div>');

          out.push('    <table class="data-table" style="font-size:6.5pt; margin-bottom:3px;">');
          out.push('      <thead><tr><th>ప్రాణ నాథుడు</th><th>ప్రారంభ సమయం (సెకన్లతో)</th><th>ముగింపు సమయం (సెకన్లతో)</th><th>వ్యవధి</th><th>స్థితి</th></tr></thead><tbody>');
          for (const pr of prList) {
            const prTel = AstroConstants.planetNamesTelugu[pr.planet] || pr.planet;
            const isPrActive = now >= pr.startDate && now < pr.endDate;
            const isPrPast = pr.endDate < now;
            out.push(`      <tr style="${isPrActive ? 'background:#fce7f3; font-weight:700;' : (isPrPast ? 'color:#6b7280;' : '')}">` +
              `<td class="center bold" style="color:${isPrActive ? '#be185d' : 'inherit'};">${prTel} ప్రాణ</td>` +
              `<td class="center">${this.formatDateTimeSeconds(pr.startDate)}</td>` +
              `<td class="center">${this.formatDateTimeSeconds(pr.endDate)}</td>` +
              `<td class="center">${DashaService.formatDuration(pr.startDate, pr.endDate)}</td>` +
              `<td class="center bold" style="color:${isPrActive ? '#be185d' : (isPrPast ? '#6b7280' : '#8b2500')};">${isPrActive ? '★ ప్రస్తుతం' : (isPrPast ? 'గతించినది' : 'రాబోవునది')}</td>` +
            '</tr>');
          }
          out.push('      </tbody></table>');
        }

        out.push('</section>');
      }
    }

    // ── CLOSING PAGE: పరిహారములు (Pariharalu) + astrologer contact card ──
    const contactCardHtml = (): string => {
      const lines: string[] = [];
      lines.push('<div class="contact-card">');
      lines.push('  <div style="font-size: 13pt; font-weight: 800; color: #8b2500; letter-spacing: 0.5px;">|| శుభం భూయాత్ • సర్వేజనాః సుఖినో భవంతు ||</div>');
      lines.push('  <div style="margin-top: 6px; font-size: 10pt; color: #3e1b00; font-weight: 700; line-height: 1.5;">');
      lines.push('    జాతక పరిశీలన, వివాహ పొంతనలు, వాస్తు నిర్ణయాలు & సంఖ్యాశాస్త్ర సంప్రదింపులకు:<br>');
      if (titleNamePhone) lines.push(`    <b style="font-size: 11.5pt; color: #8b2500;">${this.esc(titleNamePhone)}</b><br>`);
      if (contact.address.trim()) lines.push(`    కార్యాలయ చిరునామా: <b>${this.esc(contact.address.trim())}</b><br>`);
      lines.push(`    <span style="font-size: 9pt; color: #6b1111;"><b>${this.esc(officeName)}</b> — సంపూర్ణ వేద జ్యోతిష సేవా నిలయం</span>`);
      lines.push('  </div>');
      lines.push('</div>');
      return lines.join('\n');
    };

    if (sec.blessingPage) {
      // Usable page height is 297mm - 26mm margins = 271mm. Reserve room for the title,
      // the box chrome and (if shown) the contact card, and give the rest to ruled lines,
      // rounded down to whole 8mm lines, so the box fills the page without spilling over.
      const reservedMm = 16 + 21 + 6 + (showContactCard ? 50 : 0);
      const ruledMm = Math.floor((271 - reservedMm) / 8) * 8;
      const remedies = (options?.pariharaluText || '').replace(/\r\n/g, '\n').trim();

      out.push('<section class="report-section parihara-page">');
      out.push('  <div class="parihara-title">పరిహారములు (Pariharalu)</div>');
      out.push('  <div class="parihara-box">');
      out.push('    <div class="parihara-head">❖ జ్యోతిష్యుల వారి ప్రత్యేక సూచనలు / దైవ పరిహారములు (Astrologer\'s Recommendations & Remedies):</div>');
      out.push(`    <div class="parihara-text" style="min-height: ${ruledMm}mm;">${this.esc(remedies)}</div>`);
      out.push('  </div>');
      if (showContactCard) out.push(contactCardHtml());
      out.push('</section>');
    } else if (showContactCard) {
      out.push(contactCardHtml());
    }

    out.push('</body></html>');
    return out.join('\n');
  }

  static buildDivisionalChartHtml(chart: ChartData, type: DivisionalChartType): string {
    const placements = DivisionalChartService.getPlacementsForType(chart, type);
    const lagnaIdx = DivisionalChartService.getLagnaForType(chart, type);

    const signOccupants: string[][] = Array.from({ length: 12 }, () => []);
    signOccupants[lagnaIdx].push('<span class="lagna-badge">ల</span>');

    for (let sign = 0; sign < 12; sign++) {
      const list = placements[sign] || [];
      for (const p of list) {
        const abbr = AstroConstants.planetAbbrTelugu[p.name] || p.abbreviation;
        const retro = p.isRetrograde ? '(వ)' : '';
        const combust = p.isCombust ? '(మౌ)' : '';
        signOccupants[sign].push(`${abbr}${retro}${combust}`);
      }
    }

    const grid = AstroConstants.southIndianGrid;
    const lagnaName = AstroConstants.rashisTelugu[lagnaIdx];
    const centerCode = DivisionalChartService.getDivisionalCenterName(type);
    const centerSignif = DivisionalChartService.getDivisionalSignificance(type);

    const lines: string[] = ['<div class="si-chart">'];

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if ((r === 1 || r === 2) && (c === 1 || c === 2)) {
          if (r === 1 && c === 1) {
            lines.push(`<div class="si-cell center-box">卐<br><span style="font-size:8.5pt; font-weight:800; color:#6b1111;">${centerCode}</span><br><span style="font-size:6.5pt; color:#8b2500;">${centerSignif}</span><br><span style="font-size:6.5pt; color:#166534; font-weight:700;">లగ్నం: ${lagnaName}</span></div>`);
          }
          continue;
        }
        const signIdx = grid[r][c];
        const signName = AstroConstants.rashisTelugu[signIdx];
        const isLagna = signIdx === lagnaIdx;
        const planetsHtml = signOccupants[signIdx].join(' ');
        lines.push(`<div class="si-cell ${isLagna ? 'lagna-cell' : ''}"><span class="si-sign-name">${isLagna ? '★ ' + signName : signName}</span><div class="si-planets">${planetsHtml}</div></div>`);
      }
    }
    lines.push('</div>');
    return lines.join('\n');
  }

  static buildSavChartHtml(av: AshtakavargaData): string {
    const grid = AstroConstants.southIndianGrid;
    const lines: string[] = ['<div class="si-chart" style="max-width:220px; height:220px;">'];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if ((r === 1 || r === 2) && (c === 1 || c === 2)) {
          if (r === 1 && c === 1) {
            lines.push('<div class="si-cell center-box" style="font-size:9pt;"><span style="color:#6b1111;">SAV</span><br><b style="font-size:12pt; color:#8b2500;">337</b></div>');
          }
          continue;
        }
        const signIdx = grid[r][c];
        const signName = AstroConstants.rashisTelugu[signIdx];
        const pts = av.sav[signIdx] || 0;
        const isHigh = pts >= 28;
        lines.push(`<div class="si-cell" style="background:${isHigh ? '#f0fdf4' : '#ffffff'};"><span class="si-sign-name">${signName}</span><div class="si-planets" style="color:${isHigh ? '#166534' : '#991b1b'}; font-size:10pt;">${pts}</div></div>`);
      }
    }
    lines.push('</div>');
    return lines.join('\n');
  }

  static formatDms(deg: number): string {
    deg = ((deg % 360.0) + 360.0) % 360.0;
    let d = Math.floor(deg);
    const mTotal = (deg - d) * 60.0;
    let m = Math.floor(mTotal);
    let s = Math.round((mTotal - m) * 60.0);
    if (s === 60) {
      s = 0;
      m += 1;
    }
    if (m === 60) {
      m = 0;
      d += 1;
    }
    const mStr = String(m).padStart(2, '0');
    const sStr = String(s).padStart(2, '0');
    return `${d}°${mStr}'${sStr}"`;
  }

  static getTeluguDignity(p: PlanetPosition): string {
    switch (p.dignity) {
      case 'Exalted': return '<span style="color:#166534;">ఉచ్ఛ</span>';
      case 'Moolatrikona': return '<span style="color:#15803d;">మూలత్రికోణం</span>';
      case 'Own Sign': return '<span style="color:#0369a1;">స్వక్షేత్రం</span>';
      case 'Friendly': return 'మిత్రుడు';
      case 'Neutral': return 'సమం';
      case 'Enemy': return '<span style="color:#b45309;">శత్రువు</span>';
      case 'Debilitated': return '<span style="color:#b91c1c;">నీచ</span>';
      default: return p.dignity || 'సమం';
    }
  }

  static esc(str: any): string {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  static toDate(d: any): Date {
    if (!d) return new Date();
    if (d instanceof Date && !isNaN(d.getTime())) return d;
    const parsed = new Date(d);
    return isNaN(parsed.getTime()) ? new Date() : parsed;
  }

  static formatDate(d: any): string {
    const dt = this.toDate(d);
    const dd = String(dt.getDate()).padStart(2, '0');
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const yyyy = dt.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  }

  static formatTime(d: any): string {
    const dt = this.toDate(d);
    let hours = dt.getHours();
    const minutes = String(dt.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const hStr = String(hours).padStart(2, '0');
    return `${hStr}:${minutes} ${ampm}`;
  }

  static formatDateTime(d: any): string {
    return `${this.formatDate(d)} ${this.formatTime(d)}`;
  }

  static formatDateTimeSeconds(d: any): string {
    const dt = this.toDate(d);
    let hours = dt.getHours();
    const minutes = String(dt.getMinutes()).padStart(2, '0');
    const seconds = String(dt.getSeconds()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const hStr = String(hours).padStart(2, '0');
    return `${this.formatDate(dt)} ${hStr}:${minutes}:${seconds} ${ampm}`;
  }
}
