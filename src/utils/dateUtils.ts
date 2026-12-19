import { EventStatus, MicrostockEvent } from '../types';

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function formatISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, days: number): string {
  const dt = parseISODate(dateStr);
  dt.setDate(dt.getDate() + days);
  return formatISODate(dt);
}

export function diffCalendarDays(fromISO: string, toISO: string): number {
  const a = parseISODate(fromISO);
  const b = parseISODate(toISO);
  const msPerDay = 86400000;
  return Math.round((b.getTime() - a.getTime()) / msPerDay);
}

export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '—';
  const dt = parseISODate(dateStr);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '—';
  const dt = parseISODate(dateStr);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export interface EventMilestones {
  eventDate: string;
  productionStartDate: string;
  checkpoint30Day: string;
  checkpoint15Day: string;
  uploadPrep7Day: string;
  daysUntilEvent: number;
  daysUntilStart: number;
  computedStatus: EventStatus;
}

export function calculateEventMilestones(
  event: Pick<MicrostockEvent, 'date' | 'leadTimeDays' | 'opportunityScore' | 'confidence' | 'manualStatus' | 'productionProgress'>,
  overrideLeadDays?: number,
  todayISO: string = getTodayISO()
): EventMilestones {
  const lead = overrideLeadDays ?? event.leadTimeDays ?? 45;
  const productionStartDate = addDays(event.date, -lead);
  const checkpoint30Day = addDays(event.date, -30);
  const checkpoint15Day = addDays(event.date, -15);
  const uploadPrep7Day = addDays(event.date, -7);
  const daysUntilEvent = diffCalendarDays(todayISO, event.date);
  const daysUntilStart = diffCalendarDays(todayISO, productionStartDate);

  let computedStatus: EventStatus;

  if (event.manualStatus === 'COMPLETED') {
    computedStatus = 'COMPLETED';
  } else if (event.manualStatus === 'IN PRODUCTION' || ((event.productionProgress ?? 0) > 0 && (event.productionProgress ?? 0) < 100 && daysUntilEvent >= 0)) {
    computedStatus = 'IN PRODUCTION';
  } else if (daysUntilEvent <= 14) {
    // Marketplace approval, review, and buyer indexing require ~2+ weeks; under 14 days is past the sales window.
    computedStatus = 'MISSED';
  } else if (event.confidence === 'Insufficient Data') {
    computedStatus = 'RESEARCH REQUIRED';
  } else if (daysUntilStart === 0) {
    computedStatus = 'START TODAY';
  } else if (daysUntilStart < 0 && daysUntilEvent > 14) {
    computedStatus = 'START IMMEDIATELY';
  } else if (daysUntilStart > 0 && daysUntilStart <= 14) {
    computedStatus = event.opportunityScore >= 80 ? 'HIGH OPPORTUNITY' : 'UPCOMING';
  } else if (daysUntilStart > 14 && daysUntilStart <= 60) {
    if (event.opportunityScore >= 82) computedStatus = 'HIGH OPPORTUNITY';
    else if (event.opportunityScore >= 65) computedStatus = 'MEDIUM OPPORTUNITY';
    else computedStatus = 'LOW OPPORTUNITY';
  } else {
    computedStatus = 'FUTURE OPPORTUNITY';
  }

  return {
    eventDate: event.date,
    productionStartDate,
    checkpoint30Day,
    checkpoint15Day,
    uploadPrep7Day,
    daysUntilEvent,
    daysUntilStart,
    computedStatus,
  };
}

export interface EventOverlap {
  eventA: MicrostockEvent;
  eventB: MicrostockEvent;
  overlapStart: string;
  overlapEnd: string;
  overlapDays: number;
  recommendedPrimary: string;
}

export function detectEventOverlaps(
  events: MicrostockEvent[],
  overrideLeadDays?: number,
  todayISO: string = getTodayISO()
): EventOverlap[] {
  const active = events
    .filter((e) => !e.ignored)
    .map((e) => ({ event: e, ms: calculateEventMilestones(e, overrideLeadDays, todayISO) }))
    .filter(({ ms }) => ms.daysUntilEvent >= 0 && ms.daysUntilEvent <= 120)
    .sort((a, b) => a.ms.productionStartDate.localeCompare(b.ms.productionStartDate));

  const overlaps: EventOverlap[] = [];

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      const overlapStart = a.ms.productionStartDate > b.ms.productionStartDate ? a.ms.productionStartDate : b.ms.productionStartDate;
      const overlapEnd = a.ms.uploadPrep7Day < b.ms.uploadPrep7Day ? a.ms.uploadPrep7Day : b.ms.uploadPrep7Day;
      const overlapDays = diffCalendarDays(overlapStart, overlapEnd);

      if (overlapDays >= 7) {
        const primary = a.event.opportunityScore >= b.event.opportunityScore ? a.event.name : b.event.name;
        overlaps.push({
          eventA: a.event,
          eventB: b.event,
          overlapStart,
          overlapEnd,
          overlapDays,
          recommendedPrimary: primary,
        });
      }
    }
  }

  return overlaps.sort((a, b) => b.overlapDays - a.overlapDays).slice(0, 12);
}
