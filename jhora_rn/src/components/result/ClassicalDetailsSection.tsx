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

import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import { ChartData, PanchangaData } from '../../models/astroModels';
import { AstroConstants } from '../../constants/astroConstants';
import { TeluguPdfReportGenerator } from '../../services/teluguPdfReportGenerator';
import { PanchangaService } from '../../services/panchangaService';
import { ClassicalAstrologyService } from '../../services/classicalAstrologyService';
import { useTheme } from '../../context/ThemeContext';
import { useI18n } from '../../i18n';
import { formatLatLon } from '../../hooks/usePlaceSearch';
import { radius, spacing } from '../../theme/tokens';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface Props {
  chartData: ChartData;
  panchanga: PanchangaData;
}

export const ClassicalDetailsSection: React.FC<Props> = ({ chartData, panchanga }) => {
  const { colors, isDark } = useTheme();
  const { t, isTe } = useI18n();
  // Telugu text is unchanged; English replaces it when the app language is English.
  const L = (te: string, en: string) => (isTe ? te : en);
  const lordLabel = L('అధిపతి', 'Lord');

  // Accordion open/close states (default all open so user immediately sees all details)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    janana: true,
    panchanga: true,
    avakahada: true,
    ghata: true,
    adrushta: true,
  });

  const toggleSection = (key: string) => {
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const birth = chartData.birthData;
  const moon = chartData.planets.find(p => p.name === 'Moon') || chartData.planets[1];
  const sun = chartData.planets.find(p => p.name === 'Sun') || chartData.planets[0];

  const formatDms = (deg: number) => TeluguPdfReportGenerator.formatDms(deg);
  const formatTime = (d: Date | string | undefined) => {
    if (!d) return '-';
    return TeluguPdfReportGenerator.formatTime(d);
  };

  // Calculations
  const avakahada = ClassicalAstrologyService.calculateAvakahada(chartData);
  const ghata = ClassicalAstrologyService.calculateGhata(moon.rashiIndex);
  const adrushta = ClassicalAstrologyService.calculateAdrushta(moon.rashiIndex, chartData.ascendant.rashiIndex);

  const varaIdx = panchanga.varaIndex ?? (birth.dateTime ? new Date(birth.dateTime).getDay() : 0);
  const varaLord = PanchangaService.varaLordsTelugu[varaIdx % 7];
  const varaName = isTe ? PanchangaService.weekdaysTelugu[varaIdx % 7] : (panchanga.vara || PanchangaService.weekdays[varaIdx % 7]);

  const nakIdx = panchanga.nakshatraIndex ?? moon.nakshatraIndex;
  const nakLord = AstroConstants.nakshatraLordsTelugu[nakIdx] || '-';
  const nakName = AstroConstants.nakshatrasTelugu[nakIdx];
  const nakPada = panchanga.nakshatraPada ?? moon.pada;

  const tithiName = TeluguPdfReportGenerator.tithisTelugu[panchanga.tithiIndex % 30] || panchanga.tithi || '';
  const pakshaName = isTe
    ? (panchanga.paksha === 'Shukla Paksha' ? 'శుక్ల పక్ష ' : 'కృష్ణ పక్ష ')
    : `${panchanga.paksha} `;

  const yogaName = TeluguPdfReportGenerator.yogasTelugu[panchanga.yogaIndex % 27] || panchanga.yoga || '';
  const karanaName = TeluguPdfReportGenerator.karanasTelugu[panchanga.karana] || panchanga.karana || '';

  const abhijitRange = panchanga.abhijitMuhurtham || panchanga.abhijitMuhurtha;
  const brahmaRange = panchanga.brahmaMuhurtham;
  const gulikaRange = panchanga.gulikaKalam || panchanga.gulika;

  const headerBg = isDark ? '#2D1F13' : '#FEF3C7';
  const headerBorder = isDark ? '#B45309' : '#FDE68A';
  const headerTextColor = isDark ? '#F59E0B' : '#78350F';
  const cardBg = isDark ? '#1F2937' : '#FFFFFF';
  const rowBorder = isDark ? 'rgba(255,255,255,0.08)' : '#F3F4F6';
  const altRowBg = isDark ? 'rgba(255,255,255,0.02)' : '#FAF5EA';

  const renderAccordionHeader = (title: string, key: string, countInfo?: string) => {
    const isOpen = !!openSections[key];
    return (
      <TouchableOpacity
        onPress={() => toggleSection(key)}
        activeOpacity={0.8}
        style={[
          styles.accordionHeader,
          {
            backgroundColor: headerBg,
            borderColor: headerBorder,
          },
        ]}
      >
        <Text style={[styles.accordionTitle, { color: headerTextColor }]}>
          {title}
        </Text>
        <View style={styles.headerRightGroup}>
          {countInfo && (
            <Text style={[styles.countBadge, { color: colors.textSecondary }]}>
              {countInfo}
            </Text>
          )}
          <Text style={[styles.chevron, { color: headerTextColor }]}>
            {isOpen ? '⌃' : '⌄'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderDataRow = (label: string, value: string, isLast = false, isAlt = false, highlight = false) => (
    <View
      key={label}
      style={[
        styles.dataRow,
        {
          borderBottomColor: isLast ? 'transparent' : rowBorder,
          backgroundColor: isAlt ? altRowBg : 'transparent',
        },
      ]}
    >
      <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text
        style={[
          styles.rowValue,
          { color: highlight ? colors.gold : colors.text },
          highlight && styles.highlightValue,
        ]}
      >
        {value}
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* ── 1. జనన వివరములు (Janana Vivaramulu) ── */}
      <View style={[styles.accordionCard, { borderColor: headerBorder, backgroundColor: cardBg }]}>
        {renderAccordionHeader(L('జనన వివరములు', 'Birth Details'), 'janana')}
        {openSections.janana && (
          <View style={styles.accordionBody}>
            {renderDataRow(L('పేరు (Name):', 'Name:'), birth.name || L('జాతకుడు', 'Native'), false, false, true)}
            {renderDataRow(L('జన్మ తేదీ (Date of Birth):', 'Date of Birth:'), TeluguPdfReportGenerator.formatDate(birth.dateTime), false, true)}
            {renderDataRow(L('జన్మ సమయము (Time):', 'Time of Birth:'), formatTime(birth.dateTime), false, false)}
            {renderDataRow(L('జన్మ స్థలము (Place):', 'Place of Birth:'), birth.placeName, false, true)}
            {renderDataRow(L('అక్షాంశం / రేఖాంశం:', 'Latitude / Longitude:'), formatLatLon(birth.latitude, birth.longitude), false, false)}
            {renderDataRow(L('ఆయనాంశము (Ayanamsa):', 'Ayanamsa:'), `${L('లాహిరి', 'Lahiri')} (${formatDms(chartData.ayanamsa)})`, false, true)}
            {renderDataRow(L('జన్మ లగ్నము (Ascendant):', 'Ascendant:'), `${AstroConstants.rashisTelugu[chartData.ascendant.rashiIndex]} (${formatDms(chartData.ascendant.degreesInRashi)})`, false, false, true)}
            {renderDataRow(L('జన్మ రాశి (Moon Sign):', 'Moon Sign:'), `${AstroConstants.rashisTelugu[moon.rashiIndex]} (${formatDms(moon.degreesInRashi)})`, false, true, true)}
            {renderDataRow(L('జన్మ నక్షత్రం (Nakshatra):', 'Birth Nakshatra:'), `${nakName} (${nakPada}${t('chartResult.padaSuffix')})`, false, false, true)}
            {renderDataRow(L('సూర్య రాశి (Sun Sign):', 'Sun Sign:'), `${AstroConstants.rashisTelugu[sun.rashiIndex]} (${formatDms(sun.degreesInRashi)})`, true, true)}
          </View>
        )}
      </View>

      {/* ── 2. పంచాంగ వివరాలు (Panchanga Vivaralu) ── */}
      <View style={[styles.accordionCard, { borderColor: headerBorder, backgroundColor: cardBg }]}>
        {renderAccordionHeader(L('పంచాంగ వివరాలు', 'Panchanga Details'), 'panchanga')}
        {openSections.panchanga && (
          <View style={styles.accordionBody}>
            {renderDataRow(L('తిథి (Tithi):', 'Tithi:'), `${pakshaName}${tithiName}`, false, false, true)}
            {renderDataRow(L('వారం (Weekday):', 'Weekday:'), `${varaName} (${lordLabel}: ${varaLord})`, false, true)}
            {renderDataRow(L('నక్షత్రం (Nakshatra):', 'Nakshatra:'), `${nakName} (${nakPada}${t('chartResult.padaSuffix')} - ${lordLabel}: ${nakLord})`, false, false, true)}
            {renderDataRow(L('నిత్య యోగం (Yoga):', 'Yoga:'), yogaName, false, true)}
            {renderDataRow(L('కరణం (Karana):', 'Karana:'), karanaName, false, false)}
            {renderDataRow(L('సూర్యోదయం (Sunrise):', 'Sunrise:'), formatTime(panchanga.sunrise), false, true)}
            {renderDataRow(L('సూర్యాస్తమయం (Sunset):', 'Sunset:'), formatTime(panchanga.sunset), false, false)}
            {abhijitRange && abhijitRange[0] && renderDataRow(L('అభిజిత్ ముహూర్తం (శుభం):', 'Abhijit Muhurtham (auspicious):'), `${formatTime(abhijitRange[0])} - ${formatTime(abhijitRange[1])}`, false, true, true)}
            {brahmaRange && brahmaRange[0] && renderDataRow(L('బ్రహ్మ ముహూర్తం (శుభం):', 'Brahma Muhurtham (auspicious):'), `${formatTime(brahmaRange[0])} - ${formatTime(brahmaRange[1])}`, false, false)}
            {panchanga.rahuKalam && panchanga.rahuKalam[0] && renderDataRow(L('రాహు కాలం (వర్జ్యం):', 'Rahu Kalam (avoid):'), `${formatTime(panchanga.rahuKalam[0])} - ${formatTime(panchanga.rahuKalam[1])}`, false, true)}
            {panchanga.yamagandam && panchanga.yamagandam[0] && renderDataRow(L('యమగండం (వర్జ్యం):', 'Yamagandam (avoid):'), `${formatTime(panchanga.yamagandam[0])} - ${formatTime(panchanga.yamagandam[1])}`, false, false)}
            {gulikaRange && gulikaRange[0] && renderDataRow(L('గుళిక కాలం:', 'Gulika Kalam:'), `${formatTime(gulikaRange[0])} - ${formatTime(gulikaRange[1])}`, true, true)}
          </View>
        )}
      </View>

      {/* ── 3. అవకహడ చక్రం (Avakahada Chakram) ── */}
      <View style={[styles.accordionCard, { borderColor: headerBorder, backgroundColor: cardBg }]}>
        {renderAccordionHeader(L('అవకహడ చక్రం', 'Avakahada Chakra'), 'avakahada')}
        {openSections.avakahada && (
          <View style={styles.accordionBody}>
            {renderDataRow(L('వర్ణము (Varna):', 'Varna:'), `${avakahada.varna} (${lordLabel}: ${avakahada.varnaLord})`, false, false, true)}
            {renderDataRow(L('వశ్యము (Vashya):', 'Vashya:'), avakahada.vashya, false, true)}
            {renderDataRow(L('యోని (Yoni):', 'Yoni:'), avakahada.yoni, false, false, true)}
            {renderDataRow(L('గణము (Gana):', 'Gana:'), avakahada.gana, false, true, true)}
            {renderDataRow(L('నాడి (Nadi):', 'Nadi:'), avakahada.nadi, false, false, true)}
            {renderDataRow(L('రజ్జువు (Rajju):', 'Rajju:'), avakahada.rajju, false, true)}
            {renderDataRow(L('నామ అక్షరము (Nama Akshara):', 'Nama Akshara:'), avakahada.namaAkshara, false, false, true)}
            {renderDataRow(L('తార (Tara):', 'Tara:'), avakahada.tara, false, true)}
            {renderDataRow(L('చంద్ర రాశి:', 'Moon Sign:'), avakahada.chandraRashi, false, false)}
            {renderDataRow(L('జన్మ లగ్నము:', 'Ascendant:'), avakahada.janmaLagna, true, true)}
          </View>
        )}
      </View>

      {/* ── 4. ఘాత చక్రం (Ghata Chakram) ── */}
      <View style={[styles.accordionCard, { borderColor: headerBorder, backgroundColor: cardBg }]}>
        {renderAccordionHeader(L('ఘాత చక్రం', 'Ghata Chakra'), 'ghata')}
        {openSections.ghata && (
          <View style={styles.accordionBody}>
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>
                {L(
                  'గమనిక: ఈ క్రింది రాశి, తిథి, వారములు శుభకార్యములకు విడిచిపెట్టడం ప్రశస్తము.',
                  'Note: it is best to avoid the following rashi, tithi and weekday for auspicious events.'
                )}
              </Text>
            </View>
            {renderDataRow(L('ఘాత రాశి (Ghata Rashi):', 'Ghata Rashi:'), ghata.ghataRashi, false, false, true)}
            {renderDataRow(L('ఘాత మాసం (Ghata Month):', 'Ghata Month:'), ghata.ghataMasa, false, true)}
            {renderDataRow(L('ఘాత తిథి (Ghata Tithi):', 'Ghata Tithi:'), ghata.ghataTithi, false, false, true)}
            {renderDataRow(L('ఘాత వారం (Ghata Weekday):', 'Ghata Weekday:'), ghata.ghataVara, false, true, true)}
            {renderDataRow(L('ఘాత నక్షత్రం (Ghata Nakshatra):', 'Ghata Nakshatra:'), ghata.ghataNakshatra, false, false, true)}
            {renderDataRow(L('ఘాత లగ్నం (Ghata Lagna):', 'Ghata Lagna:'), ghata.ghataLagna, false, true)}
            {renderDataRow(L('ఘాత ప్రహర / వేళ:', 'Ghata Prahar / Time:'), ghata.ghataPrahar, true, false)}
          </View>
        )}
      </View>

      {/* ── 5. అదృష్ట విషయాలు (Adrushta Vishayalu) ── */}
      <View style={[styles.accordionCard, { borderColor: headerBorder, backgroundColor: cardBg }]}>
        {renderAccordionHeader(L('అదృష్ట విషయాలు', 'Lucky Factors'), 'adrushta')}
        {openSections.adrushta && (
          <View style={styles.accordionBody}>
            {renderDataRow(L('రాశ్యాధిపతి (Rashi Lord):', 'Rashi Lord:'), adrushta.rashiLord, false, false, true)}
            {renderDataRow(L('లగ్నాధిపతి (Lagna Lord):', 'Lagna Lord:'), adrushta.lagnaLord, false, true, true)}
            {renderDataRow(L('అదృష్ట సంఖ్యలు (Lucky Numbers):', 'Lucky Numbers:'), adrushta.luckyNumbers, false, false, true)}
            {renderDataRow(L('అదృష్ట వారాలు (Lucky Days):', 'Lucky Days:'), adrushta.luckyDays, false, true)}
            {renderDataRow(L('అదృష్ట రంగులు (Lucky Colors):', 'Lucky Colors:'), adrushta.luckyColors, false, false)}
            {renderDataRow(L('అదృష్ట రత్నం (Lucky Gemstone):', 'Lucky Gemstone:'), adrushta.luckyGemstone, false, true, true)}
            {renderDataRow(L('అదృష్ట దిక్కు (Lucky Direction):', 'Lucky Direction:'), adrushta.luckyDirection, false, false)}
            {renderDataRow(L('ఇష్ట దైవం (Ishta Devata):', 'Ishta Devata:'), adrushta.ishtaDevata, false, true, true)}
            {renderDataRow(L('మిత్ర రాశులు (Friendly Rashis):', 'Friendly Rashis:'), adrushta.friendlyRashis, true, false)}
          </View>
        )}
      </View>

      {/* ── 6. జ్యోతిష్యాలయ సంప్రదింపుల వివరాలు (Astrologer Contact Card - Image 3) ── */}
      <View style={[styles.astroCard, { borderColor: '#8b2500', backgroundColor: isDark ? '#26190e' : '#FFFDF5' }]}>
        <Text style={[styles.astroBlessing, { color: '#8b2500' }]}>
          || శుభం భూయాత్ • సర్వేజనాః సుఖినో భవంతు ||
        </Text>
        <Text style={[styles.astroServices, { color: isDark ? '#d4af37' : '#78350f' }]}>
          జాతక పరిశీలన, వివాహ పొంతనలు, వాస్తు నిర్ణయాలు & సంఖ్యాశాస్త్ర సంప్రదింపులకు:
        </Text>
        <Text style={[styles.astroScholar, { color: '#8b2500' }]}>
          జ్యోతిష విద్యాభూషణ-M.B.S.Sastry-9030166610
        </Text>
        <Text style={[styles.astroAddress, { color: colors.text }]}>
          కార్యాలయ చిరునామా: భవానీపురం, విజయవాడ - 12 (BHAVANIPURAM VIJAYAWADA 12)
        </Text>
        <Text style={[styles.astroTitle, { color: '#6b1111' }]}>
          సాయి బాలా త్రిపుర సుందరీ జ్యోతిష్యాలయం — సంపూర్ణ వేద జ్యోతిష సేవా నిలయం
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: spacing.xs,
  },
  accordionCard: {
    borderRadius: radius.md,
    borderWidth: 1,
    marginBottom: spacing.sm,
    overflow: 'hidden',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  accordionTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  countBadge: {
    fontSize: 11,
    fontWeight: '600',
  },
  chevron: {
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 20,
  },
  accordionBody: {
    paddingVertical: 2,
  },
  dataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1.1,
    paddingRight: 6,
  },
  rowValue: {
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1.3,
    textAlign: 'right',
  },
  highlightValue: {
    fontWeight: '800',
  },
  noticeBox: {
    margin: 8,
    padding: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderLeftWidth: 3,
    borderLeftColor: '#EF4444',
  },
  noticeText: {
    fontSize: 11,
    color: '#B91C1C',
    fontWeight: '600',
    lineHeight: 15,
  },
  astroCard: {
    marginTop: spacing.md,
    marginBottom: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  astroBlessing: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.4,
    textAlign: 'center',
    marginBottom: 6,
  },
  astroServices: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 4,
  },
  astroScholar: {
    fontSize: 13.5,
    fontWeight: '800',
    textAlign: 'center',
    marginVertical: 4,
  },
  astroAddress: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 4,
  },
  astroTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 2,
  },
});

