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

import { Paths, File } from 'expo-file-system';
import { BirthData } from '../models/astroModels';

/** Where the astrologer contact details appear in the PDF report. */
export type ContactPlacement = 'both' | 'lastPage' | 'footer' | 'none';

export interface ReportContact {
  placement: ContactPlacement;
  title: string;
  name: string;
  phone: string;
  address: string;
  officeName: string;
}

export const DEFAULT_REPORT_CONTACT: ReportContact = {
  placement: 'both',
  title: 'జ్యోతిష విద్యాభూషణ',
  name: 'M.B.S.Sastry',
  phone: '9030166610',
  address: 'భవానీపురం, విజయవాడ - 12 (BHAVANIPURAM VIJAYAWADA 12)',
  officeName: 'సాయి బాలా త్రిపుర సుందరీ జ్యోతిషాలయం',
};

interface StoredPreferences {
  contact?: Partial<ReportContact>;
  /** Pariharalu text, keyed by ReportPreferencesService.horoscopeKey(). */
  pariharalu?: Record<string, string>;
}

const PLACEMENTS: ContactPlacement[] = ['both', 'lastPage', 'footer', 'none'];

/**
 * Stores PDF report preferences on the device: the astrologer contact card
 * (shared by all reports) and the Pariharalu text (one per horoscope).
 */
export class ReportPreferencesService {
  private static getFile(): File {
    return new File(Paths.document, 'report_preferences.json');
  }

  private static async readAll(): Promise<StoredPreferences> {
    const file = this.getFile();
    if (!file.exists) return {};
    try {
      const parsed = JSON.parse(await file.text());
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e: any) {
      console.error('[ReportPreferences] could not read preferences:', e?.message || e);
      return {};
    }
  }

  private static async writeAll(prefs: StoredPreferences): Promise<void> {
    const file = this.getFile();
    if (!file.exists) file.create();
    await file.write(JSON.stringify(prefs));
  }

  /**
   * Stable key for one horoscope. Built from the birth details rather than `id`,
   * because a chart only gets an `id` once it is saved.
   */
  static horoscopeKey(birth: BirthData): string {
    const dt = birth.dateTime instanceof Date ? birth.dateTime : new Date(birth.dateTime as any);
    const iso = isNaN(dt.getTime()) ? String(birth.dateTime) : dt.toISOString();
    return [
      (birth.name || '').trim(),
      iso,
      Number(birth.latitude).toFixed(4),
      Number(birth.longitude).toFixed(4),
    ].join('|');
  }

  static async getContact(): Promise<ReportContact> {
    const stored = (await this.readAll()).contact || {};
    const merged: ReportContact = { ...DEFAULT_REPORT_CONTACT };
    for (const key of ['title', 'name', 'phone', 'address', 'officeName'] as const) {
      if (typeof stored[key] === 'string') merged[key] = stored[key] as string;
    }
    if (stored.placement && PLACEMENTS.includes(stored.placement)) {
      merged.placement = stored.placement;
    }
    return merged;
  }

  static async saveContact(contact: ReportContact): Promise<void> {
    const prefs = await this.readAll();
    prefs.contact = contact;
    await this.writeAll(prefs);
  }

  static async getPariharalu(birth: BirthData): Promise<string> {
    const prefs = await this.readAll();
    return prefs.pariharalu?.[this.horoscopeKey(birth)] || '';
  }

  static async savePariharalu(birth: BirthData, text: string): Promise<void> {
    const prefs = await this.readAll();
    const map = { ...(prefs.pariharalu || {}) };
    const key = this.horoscopeKey(birth);
    if (text.trim()) {
      map[key] = text;
    } else {
      delete map[key];
    }
    prefs.pariharalu = map;
    await this.writeAll(prefs);
  }
}
