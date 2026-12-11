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

import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Switch,
  Modal,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { useI18n } from '../i18n';
import { Screen, AppBar, Card, PrimaryButton, SegmentedControl, Chip, ThemedTextInput } from '../components/ui';
import { radius, spacing } from '../theme/tokens';
import {
  ChartData,
  AshtakavargaData,
  PlanetShadbala,
  DashaPeriod,
  SpecialPointsResult,
  PanchangaData,
  DoshaAnalysis,
} from '../models/astroModels';
import { AstroConstants } from '../constants/astroConstants';
import {
  PdfExportService,
  PdfStage,
  SavedReport,
} from '../services/pdfExportService';
import {
  TeluguPdfReportGenerator,
  PdfPreset,
  PdfSectionOptions,
} from '../services/teluguPdfReportGenerator';
import {
  ReportPreferencesService,
  ReportContact,
  ContactPlacement,
  DEFAULT_REPORT_CONTACT,
} from '../services/reportPreferencesService';
import { VedicYoga } from '../services/yogaService';
import { GocharAnalysis } from '../services/transitService';

interface Props {
  chartData: ChartData;
  ashtakavarga: AshtakavargaData;
  shadbala: PlanetShadbala[];
  special: SpecialPointsResult;
  panchanga: PanchangaData;
  dosha: DoshaAnalysis;
  dashas: DashaPeriod[];
  yogas?: VedicYoga[];
  gochar?: GocharAnalysis | null;
  onBack: () => void;
  onNavigateReports?: () => void;
  // Optional for backward compatibility with App.tsx
  isDark?: boolean;
  lang?: 'te' | 'en';
}

export const TeluguPdfReportScreen: React.FC<Props> = ({
  chartData,
  ashtakavarga,
  shadbala,
  special,
  panchanga,
  dosha,
  dashas,
  yogas,
  gochar,
  onBack,
  onNavigateReports,
}) => {
  const { colors } = useTheme();
  const { lang } = useI18n();
  const isTe = lang === 'te';

  const [preset, setPreset] = useState<PdfPreset>('standard');
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [sections, setSections] = useState<Required<PdfSectionOptions>>(() =>
    TeluguPdfReportGenerator.resolveSectionOptions({ preset: 'standard' })
  );

  const [stage, setStage] = useState<PdfStage>('idle');
  const [stageMessage, setStageMessage] = useState<string>('');
  const [lastSavedReport, setLastSavedReport] = useState<SavedReport | null>(null);

  // Contact card settings (shared by all reports) and Pariharalu text (per horoscope).
  const [contact, setContact] = useState<ReportContact>(DEFAULT_REPORT_CONTACT);
  const [showContactEditor, setShowContactEditor] = useState(false);
  const [pariharaluText, setPariharaluText] = useState('');
  const prefsLoaded = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [savedContact, savedText] = await Promise.all([
          ReportPreferencesService.getContact(),
          chartData?.birthData
            ? ReportPreferencesService.getPariharalu(chartData.birthData)
            : Promise.resolve(''),
        ]);
        if (!cancelled) {
          setContact(savedContact);
          setPariharaluText(savedText);
        }
      } catch (e: any) {
        console.error('[TeluguPdfReport] could not load report preferences:', e?.message || e);
      } finally {
        prefsLoaded.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chartData?.birthData]);

  /** Saves contact + Pariharalu. A failure is reported but never blocks the PDF. */
  const persistPreferences = async () => {
    if (!prefsLoaded.current) return;
    try {
      await ReportPreferencesService.saveContact(contact);
      if (chartData?.birthData) {
        await ReportPreferencesService.savePariharalu(chartData.birthData, pariharaluText);
      }
    } catch (e: any) {
      console.error('[TeluguPdfReport] could not save report preferences:', e?.message || e);
      Alert.alert(
        isTe ? 'సూచన' : 'Notice',
        isTe ? 'వివరాలు భద్రపరచడం విఫలమైంది. PDF మాత్రం తయారవుతుంది.' : 'Could not save these details. The PDF will still be created.'
      );
    }
  };

  const updateContact = (key: keyof ReportContact, value: string) => {
    setContact(prev => ({ ...prev, [key]: value }));
  };

  const handlePresetChange = (newPreset: string) => {
    const p = newPreset as PdfPreset;
    setPreset(p);
    setSections(TeluguPdfReportGenerator.resolveSectionOptions({ preset: p }));
  };

  const toggleSection = (key: keyof PdfSectionOptions) => {
    setSections(prev => {
      const updated = { ...prev, [key]: !prev[key] };
      return updated;
    });
  };

  const calculatedTotalPages = TeluguPdfReportGenerator.countTotalPages({
    preset,
    sections,
  });

  const birth = chartData?.birthData;
  const bDate = TeluguPdfReportGenerator.toDate(birth?.dateTime);
  const moon = chartData?.planets?.find(p => p.name === 'Moon') || chartData?.planets?.[1];
  const lagnaRashi = chartData?.ascendant ? AstroConstants.rashisTelugu[chartData.ascendant.rashiIndex] : '';
  const moonRashi = moon ? AstroConstants.rashisTelugu[moon.rashiIndex] : '';
  const moonNak = moon ? AstroConstants.nakshatrasTelugu[moon.nakshatraIndex] : '';

  const handleExport = async (mode: 'save' | 'share') => {
    setStage('preparing');
    await persistPreferences();
    try {
      const res = await PdfExportService.createReport(
        {
          chartData,
          ashtakavarga,
          shadbala,
          special,
          panchanga,
          dosha,
          dashas,
          yogas,
          gochar: gochar ?? undefined,
        },
        { preset, sections, contact, pariharaluText },
        (s, msg) => {
          setStage(s);
          if (msg) setStageMessage(msg);
        }
      );

      setLastSavedReport(res.report);

      if (mode === 'save') {
        setStage('saving');
        setStageMessage(isTe ? 'ఫోల్డర్‌లో భద్రపరుస్తోంది...' : 'Saving to selected folder...');
        const saveRes = await PdfExportService.saveToPhone(res.uri, res.fileName);
        setStage('complete');
        if (!saveRes.ok) {
          Alert.alert(isTe ? 'సూచన' : 'Notice', saveRes.message);
        }
      } else {
        setStage('complete');
        try {
          await PdfExportService.openReport(res.uri);
        } catch (shareErr: any) {
          Alert.alert(isTe ? 'లోపం' : 'Error', shareErr?.message || 'Failed to share PDF');
        }
      }
    } catch (err: any) {
      setStage('error');
      Alert.alert(isTe ? 'లోపం' : 'Error', err?.message || 'PDF Generation Error');
    }
  };

  const handleOpenPreview = async (uri: string) => {
    try {
      await PdfExportService.openReport(uri);
    } catch (e: any) {
      Alert.alert(isTe ? 'లోపం' : 'Error', e?.message || 'Failed to open PDF report');
    }
  };

  const presetPages = (p: PdfPreset) => TeluguPdfReportGenerator.countTotalPages({ preset: p });
  const presetOptions = [
    { key: 'summary', label: isTe ? `సంక్షిప్త (~${presetPages('summary')} పు.)` : `Summary (~${presetPages('summary')}p)` },
    { key: 'standard', label: isTe ? `ప్రామాణిక (~${presetPages('standard')} పు.)` : `Standard (~${presetPages('standard')}p)` },
    { key: 'full', label: isTe ? `సంపూర్ణ (~${presetPages('full')} పు.)` : `Full (~${presetPages('full')}p)` },
  ];

  const placementOptions: Array<{ key: ContactPlacement; label: string }> = [
    { key: 'both', label: isTe ? 'రెండూ' : 'Both' },
    { key: 'lastPage', label: isTe ? 'చివరి పుట' : 'Last page' },
    { key: 'footer', label: isTe ? 'ప్రతి పుట అడుగున' : 'Footer' },
    { key: 'none', label: isTe ? 'చూపవద్దు' : 'Hidden' },
  ];
  const placementHint: Record<ContactPlacement, string> = {
    both: isTe ? 'చివరి పుటలో కార్డు + ప్రతి పుట అడుగున ఫోన్ నంబరు.' : 'Card on the last page and phone in every page footer.',
    lastPage: isTe ? 'సంప్రదింపు కార్డు చివరి పుటలో మాత్రమే.' : 'Contact card on the last page only.',
    footer: isTe ? 'ప్రతి పుట అడుగున మాత్రమే (కార్డు ఉండదు).' : 'Only in every page footer (no card).',
    none: isTe ? 'ఫోన్ నంబరు, చిరునామా PDFలో చూపబడవు.' : 'Phone and address are not shown in the PDF.',
  };

  const sectionItems: Array<{
    key: keyof PdfSectionOptions;
    title: string;
    pages: number;
  }> = [
    { key: 'basicAndPanchanga', title: isTe ? '1. జాతక ప్రాథమిక వివరాలు & పంచాంగం' : '1. Basic Info & Panchangam', pages: 1 },
    { key: 'classicalChakras', title: isTe ? '2. అవకహడ, ఘాత చక్రాలు & అదృష్ట విషయాలు' : '2. Avakahada, Ghata & Lucky Factors', pages: 1 },
    { key: 'shodashavargaPart1', title: isTe ? '3. రాశి, నవాంశ, హోరా, ద్రేక్కాణ (D1-D3)' : '3. D1, D9, D2, D3 Charts', pages: 1 },
    { key: 'shodashavargaPart2', title: isTe ? '4. చతుర్థాంశ, సప్తాంశ, దశాంశ, ద్వాదశాంశ (D4-D12)' : '4. D4, D7, D10, D12 Charts', pages: 1 },
    { key: 'shodashavargaPart3', title: isTe ? '5. షోడశాంశ, వింశాంశ, చతుర్వింశాంశ, సప్తవింశాంశ' : '5. D16, D20, D24, D27 Charts', pages: 1 },
    { key: 'shodashavargaPart4', title: isTe ? '6. త్రింశాంశ, ఖవేదాంశ, అక్షవేదాంశ, షష్ట్యంశ' : '6. D30, D40, D45, D60 Charts', pages: 1 },
    { key: 'bhavaAndSav', title: isTe ? '7. ద్వాదశ భావాలు & సర్వాష్టకవర్గము (SAV 337)' : '7. 12 Houses & SAV 337', pages: 1 },
    { key: 'shadbalaAndSpecial', title: isTe ? '8. షడ్బల, భృగు బిందువు, యోగీ-అవయోగీ, చరకారకాలు' : '8. Shadbala, Destiny Pt & Karakas', pages: 1 },
    { key: 'yogasAndDoshas', title: isTe ? '9. విశేష యోగములు & సమగ్ర దోష విశ్లేషణ' : '9. Yogas & Dosha Analysis', pages: 1 },
    { key: 'gocharAnalysis', title: isTe ? '10. ప్రస్తుత గోచారము & ఏలినాటి శని దర్శిని' : '10. Current Transits & Sade Sati', pages: 1 },
    { key: 'dashaOverview', title: isTe ? '11. వింశోత్తరి మహాదశలు & అంతరదశలు (0-40 సం.)' : '11. Mahadashas & Antar (0-40y)', pages: 1 },
    { key: 'dashaAntar40to80', title: isTe ? '12. అంతర్దశల సమగ్ర పట్టిక (40-80+ సం.)' : '12. Antardashas (40-80+y)', pages: 1 },
    { key: 'pratyantarDashas', title: isTe ? '13. ప్రత్యంతర దశలు (Level 3)' : '13. Pratyantar Dashas (L3)', pages: 2 },
    { key: 'sookshmaDashas', title: isTe ? '14. సూక్ష్మ దశల విశ్లేషణ (Level 4)' : '14. Sookshma Dashas (L4)', pages: 1 },
    { key: 'pranaDashas', title: isTe ? '15. సమగ్ర ప్రాణ దశలు (Level 5)' : '15. Prana Dashas (L5)', pages: 5 },
    { key: 'blessingPage', title: isTe ? '16. పరిహారాలు (Pariharalu)' : '16. Pariharalu (Remedies)', pages: 1 },
  ];

  return (
    <Screen style={styles.container}>
      <AppBar
        title={isTe ? 'జాతక చక్రం PDF నివేదిక' : 'Horoscope PDF Report'}
        subtitle={isTe ? '100% ఆఫ్‌లైన్ ప్రింటింగ్ & సేవింగ్' : '100% Offline Printing & Saving'}
        onBack={onBack}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Profile Card & Astrological Snapshot */}
        <Card style={styles.profileCard}>
          <View style={styles.profileHeader}>
            <View>
              <Text style={[styles.profileName, { color: colors.text }]}>
                {birth.name || (isTe ? 'శ్రీ / కుమారి' : 'Horoscope')}
              </Text>
              <Text style={[styles.profileBirth, { color: colors.textSecondary }]}>
                {TeluguPdfReportGenerator.formatDate(bDate)} • {TeluguPdfReportGenerator.formatTime(bDate)} • {birth?.placeName || ''}
              </Text>
            </View>
            {onNavigateReports && (
              <TouchableOpacity
                style={[styles.myReportsBtn, { backgroundColor: `${colors.gold}20`, borderColor: colors.gold }]}
                onPress={onNavigateReports}
                activeOpacity={0.7}
              >
                <Text style={[styles.myReportsBtnText, { color: colors.primaryDark }]}>
                  📁 {isTe ? 'నా నివేదికలు' : 'My Reports'}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.chipsRow}>
            <Chip
              label={`${isTe ? 'లగ్నం' : 'Lagna'}: ${lagnaRashi}`}
              variant="gold"
            />
            <Chip
              label={`${isTe ? 'రాశి' : 'Rashi'}: ${moonRashi}`}
              variant="default"
            />
            <Chip
              label={`${isTe ? 'నక్షత్రం' : 'Star'}: ${moonNak} (${moon.pada}వ పాదం)`}
              variant="default"
            />
          </View>
        </Card>

        {/* Report Size Preset Selector */}
        <Card style={styles.presetCard}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>
            {isTe ? 'నివేదిక పరిమాణము ఎంచుకోండి' : 'Select Report Size'}
          </Text>

          <SegmentedControl
            options={presetOptions}
            selectedKey={preset}
            onSelect={handlePresetChange}
            style={styles.segmentedCtrl}
          />

          <View style={[styles.presetInfoBanner, { backgroundColor: colors.stripBg, borderColor: colors.border }]}>
            <Text style={[styles.presetDesc, { color: colors.textSecondary }]}>
              {preset === 'summary' &&
                (isTe
                  ? '✦ సంక్షిప్త జాతకం: ప్రాథమిక వివరాలు, D1, D9, భావములు, అష్టకవర్గము & 80 సం. మహాదశలు.'
                  : '✦ Summary Report: Basic details, D1, D9, Houses, SAV 337, and 80-year Mahadasha overview.')}
              {preset === 'standard' &&
                (isTe
                  ? '✦ ప్రామాణిక నివేదిక: సమగ్ర 16 షోడశవర్గ చక్రాలు, భావాలు, షడ్బల బలాబలాలు, లెవల్ 4 సూక్ష్మ దశల వరకు విశ్లేషణ.'
                  : '✦ Standard Report: All 16 divisional charts, Bhava Sputa, Shadbala, and up to Level 4 Sookshma Dashas.')}
              {preset === 'full' &&
                (isTe
                  ? `✦ సంపూర్ణ నివేదిక: సుమారు ${calculatedTotalPages} పుటల సమగ్ర వేద జ్యోతిష గ్రంథం, 80 సంవత్సరాల సమగ్ర ప్రాణ దశలతో (Level 5).`
                  : `✦ Full Complete Report: Comprehensive ~${calculatedTotalPages}-page report including all 10 stages of Level 5 Prana Dashas.`)}
            </Text>

            <View style={styles.totalBadgeRow}>
              <Text style={[styles.totalEstimateText, { color: colors.primaryDark }]}>
                {isTe ? 'మొత్తం పుటల అంచనా: ' : 'Estimated Pages: '}
                <Text style={{ fontWeight: '800' }}>
                  ~{calculatedTotalPages} {isTe ? 'పుటలు' : 'Pages'}
                </Text>
              </Text>
            </View>
          </View>
        </Card>

        {/* Customize Sections Toggle */}
        <Card style={styles.customizerCard}>
          <TouchableOpacity
            style={styles.customizerHeader}
            onPress={() => setShowCustomizer(!showCustomizer)}
            activeOpacity={0.7}
          >
            <View>
              <Text style={[styles.customizerTitle, { color: colors.text }]}>
                {isTe ? 'విభాగాలను సర్దుబాటు చేయండి' : 'Customize Sections'}
              </Text>
              <Text style={[styles.customizerSub, { color: colors.textSecondary }]}>
                {showCustomizer
                  ? (isTe ? 'విభాగాల జాబితాను దాచడానికి నొక్కండి' : 'Tap to collapse section list')
                  : (isTe ? 'వ్యక్తిగత విభాగాలను ఎంచుకోవడానికి నొక్కండి' : 'Tap to show/hide individual sections')}
              </Text>
            </View>
            <Text style={[styles.chevronText, { color: colors.gold }]}>
              {showCustomizer ? '▲' : '▼'}
            </Text>
          </TouchableOpacity>

          {showCustomizer && (
            <View style={styles.sectionsList}>
              {sectionItems.map(item => (
                <View
                  key={item.key}
                  style={[styles.switchRow, { borderBottomColor: colors.border }]}
                >
                  <View style={styles.switchInfo}>
                    <Text style={[styles.switchTitle, { color: colors.text }]}>
                      {item.title}
                    </Text>
                    <Text style={[styles.switchPageBadge, { color: colors.textMuted }]}>
                      {item.key === 'blessingPage'
                        ? (isTe ? 'ప్రత్యేక పుట' : 'own page')
                        : `${item.pages > 1 ? '~' + item.pages : '≤1'} ${isTe ? 'పుట' : 'page'}${item.pages > 1 ? (isTe ? 'లు' : 's') : ''}`}
                    </Text>
                  </View>
                  <Switch
                    value={!!sections[item.key]}
                    onValueChange={() => toggleSection(item.key)}
                    trackColor={{ false: colors.border, true: colors.primary }}
                    thumbColor={sections[item.key] ? colors.gold : '#f4f3f4'}
                  />
                </View>
              ))}
            </View>
          )}
        </Card>

        {/* Pariharalu (remedies) text, saved per horoscope */}
        {sections.blessingPage && (
          <Card style={styles.customizerCard}>
            <Text style={[styles.sectionTitle, { color: colors.primary }]}>
              {isTe ? 'పరిహారములు (PDF చివరి పుట)' : 'Pariharalu (last PDF page)'}
            </Text>
            <ThemedTextInput
              value={pariharaluText}
              onChangeText={setPariharaluText}
              onBlur={persistPreferences}
              multiline
              placeholder={isTe ? 'ఈ జాతకునికి పరిహారములు, సూచనలు ఇక్కడ వ్రాయండి...' : 'Type remedies and advice for this person...'}
              hint={isTe
                ? 'ఈ జాతకంతో భద్రపరచబడుతుంది. ఖాళీగా ఉంటే, చేతితో వ్రాయడానికి గీతలు మాత్రమే ముద్రించబడతాయి.'
                : 'Saved with this horoscope. If left empty, only ruled lines are printed for handwriting.'}
              style={styles.multilineInput}
            />
          </Card>
        )}

        {/* Astrologer contact card settings, remembered on the phone */}
        <Card style={styles.customizerCard}>
          <TouchableOpacity
            style={styles.customizerHeader}
            onPress={() => setShowContactEditor(!showContactEditor)}
            activeOpacity={0.7}
          >
            <View style={styles.switchInfo}>
              <Text style={[styles.customizerTitle, { color: colors.text }]}>
                {isTe ? 'సంప్రదింపు కార్డు' : 'Contact Card'}
              </Text>
              <Text style={[styles.customizerSub, { color: colors.textSecondary }]}>
                {placementHint[contact.placement]}
              </Text>
            </View>
            <Text style={[styles.chevronText, { color: colors.gold }]}>
              {showContactEditor ? '▲' : '▼'}
            </Text>
          </TouchableOpacity>

          <SegmentedControl
            options={placementOptions}
            selectedKey={contact.placement}
            onSelect={key => setContact(prev => ({ ...prev, placement: key as ContactPlacement }))}
            scrollable
            style={styles.segmentedCtrl}
          />

          {showContactEditor && (
            <View style={styles.sectionsList}>
              <ThemedTextInput
                label={isTe ? 'బిరుదు' : 'Title'}
                value={contact.title}
                onChangeText={v => updateContact('title', v)}
                onBlur={persistPreferences}
              />
              <ThemedTextInput
                label={isTe ? 'పేరు' : 'Name'}
                value={contact.name}
                onChangeText={v => updateContact('name', v)}
                onBlur={persistPreferences}
              />
              <ThemedTextInput
                label={isTe ? 'ఫోన్ నంబరు' : 'Phone'}
                value={contact.phone}
                onChangeText={v => updateContact('phone', v)}
                onBlur={persistPreferences}
                keyboardType="phone-pad"
              />
              <ThemedTextInput
                label={isTe ? 'చిరునామా' : 'Address'}
                value={contact.address}
                onChangeText={v => updateContact('address', v)}
                onBlur={persistPreferences}
                multiline
              />
              <ThemedTextInput
                label={isTe ? 'కార్యాలయం పేరు' : 'Office name'}
                value={contact.officeName}
                onChangeText={v => updateContact('officeName', v)}
                onBlur={persistPreferences}
              />
              <TouchableOpacity
                onPress={() => setContact({ ...DEFAULT_REPORT_CONTACT, placement: contact.placement })}
                activeOpacity={0.7}
              >
                <Text style={[styles.customizerSub, { color: colors.primary, marginTop: spacing.sm }]}>
                  {isTe ? '↺ అసలు వివరాలు పునరుద్ధరించండి' : '↺ Restore default details'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </Card>

        {/* Success Card (Shown after export) */}
        {lastSavedReport && stage === 'complete' && (
          <Card style={[styles.successCard, { borderColor: colors.accent.green, backgroundColor: `${colors.accent.green}10` }]}>
            <View style={styles.successHeader}>
              <Text style={styles.checkIcon}>✅</Text>
              <View style={styles.successTitleArea}>
                <Text style={[styles.successTitle, { color: colors.accent.green }]}>
                  {isTe ? 'PDF విజయవంతంగా రూపొందించబడింది!' : 'PDF Generated Successfully!'}
                </Text>
                <Text style={[styles.successDetails, { color: colors.text }]}>
                  {lastSavedReport.fileName} ({lastSavedReport.sizeFormatted} • {lastSavedReport.pageCount} {isTe ? 'పుటలు' : 'Pages'})
                </Text>
              </View>
            </View>

            <View style={styles.successActions}>
              <PrimaryButton
                title={isTe ? 'ఓపెన్ / ప్రివ్యూ' : 'Open / Preview'}
                onPress={() => handleOpenPreview(lastSavedReport.uri)}
                variant="primary"
                style={styles.successActionBtn}
              />
              <PrimaryButton
                title={isTe ? 'ఫోల్డర్‌కు సేవ్' : 'Save to Folder'}
                onPress={() => handleExport('save')}
                variant="gold"
                style={styles.successActionBtn}
              />
            </View>
          </Card>
        )}
      </ScrollView>

      {/* Sticky Bottom Action Bar */}
      <View style={[styles.bottomBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <View style={styles.bottomBarRow}>
          <PrimaryButton
            title={isTe ? `ఫోన్‌కు భద్రపరచండి (~${calculatedTotalPages} పుటలు)` : `Save to Phone (~${calculatedTotalPages}p)`}
            onPress={() => handleExport('save')}
            variant="gold"
            style={styles.mainSaveBtn}
          />
          <TouchableOpacity
            style={[styles.shareBtn, { backgroundColor: colors.stripBg, borderColor: colors.border }]}
            onPress={() => handleExport('share')}
            activeOpacity={0.7}
          >
            <Text style={[styles.shareBtnText, { color: colors.primary }]}>
              📤 {isTe ? 'షేర్' : 'Share'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Progress Stepper Modal */}
      <Modal
        visible={stage === 'preparing' || stage === 'generating' || stage === 'saving'}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.stepperBox, { backgroundColor: colors.surface, borderColor: colors.gold }]}>
            <ActivityIndicator size="large" color={colors.primary} style={styles.spinner} />
            <Text style={[styles.stepperTitle, { color: colors.primary }]}>
              {isTe ? 'నివేదిక తయారవుతోంది...' : 'Generating PDF Report...'}
            </Text>
            <Text style={[styles.stepperSub, { color: colors.textSecondary }]}>
              {stageMessage || (isTe ? 'దయచేసి వేచి ఉండండి...' : 'Please wait...')}
            </Text>

            <View style={styles.stagesTrack}>
              <View style={[styles.stageItem, stage === 'preparing' && styles.stageItemActive]}>
                <Text style={styles.stageNumber}>1</Text>
                <Text style={[styles.stageLabel, { color: colors.text }]}>
                  {isTe ? 'డేటా సిద్ధం' : 'Preparing'}
                </Text>
              </View>
              <View style={[styles.stageItem, stage === 'generating' && styles.stageItemActive]}>
                <Text style={styles.stageNumber}>2</Text>
                <Text style={[styles.stageLabel, { color: colors.text }]}>
                  {isTe ? 'PDF రూపకల్పన' : 'Rendering'}
                </Text>
              </View>
              <View style={[styles.stageItem, stage === 'saving' && styles.stageItemActive]}>
                <Text style={styles.stageNumber}>3</Text>
                <Text style={[styles.stageLabel, { color: colors.text }]}>
                  {isTe ? 'భద్రపరచడం' : 'Saving'}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: 110,
  },
  profileCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  profileHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  profileName: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 2,
  },
  profileBirth: {
    fontSize: 12,
  },
  myReportsBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  myReportsBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: 4,
  },
  presetCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: spacing.sm,
  },
  segmentedCtrl: {
    marginBottom: spacing.md,
  },
  presetInfoBanner: {
    padding: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  presetDesc: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 8,
  },
  totalBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  totalEstimateText: {
    fontSize: 14,
    fontWeight: '700',
  },
  customizerCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  customizerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  customizerTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 2,
  },
  customizerSub: {
    fontSize: 12,
  },
  chevronText: {
    fontSize: 16,
    fontWeight: '800',
  },
  sectionsList: {
    marginTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e5e7eb',
    paddingTop: spacing.xs,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  switchInfo: {
    flex: 1,
    marginRight: spacing.md,
  },
  switchTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  multilineInput: {
    minHeight: 120,
    textAlignVertical: 'top',
    alignSelf: 'stretch',
  },
  switchPageBadge: {
    fontSize: 11,
    marginTop: 2,
  },
  successCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1.5,
  },
  successHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  checkIcon: {
    fontSize: 24,
    marginRight: 10,
  },
  successTitleArea: {
    flex: 1,
  },
  successTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  successDetails: {
    fontSize: 12,
    marginTop: 2,
  },
  successActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  successActionBtn: {
    flex: 1,
    marginVertical: 0,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: -2 },
  },
  bottomBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  mainSaveBtn: {
    flex: 1,
    marginVertical: 0,
  },
  shareBtn: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  stepperBox: {
    width: '100%',
    maxWidth: 340,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    padding: spacing.xl,
    alignItems: 'center',
  },
  spinner: {
    marginBottom: spacing.md,
  },
  stepperTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 4,
    textAlign: 'center',
  },
  stepperSub: {
    fontSize: 13,
    marginBottom: spacing.lg,
    textAlign: 'center',
  },
  stagesTrack: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    paddingTop: spacing.xs,
  },
  stageItem: {
    alignItems: 'center',
    flex: 1,
    opacity: 0.4,
  },
  stageItemActive: {
    opacity: 1,
  },
  stageNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#8b2500',
    color: '#fff',
    textAlign: 'center',
    lineHeight: 26,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 4,
  },
  stageLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
});
