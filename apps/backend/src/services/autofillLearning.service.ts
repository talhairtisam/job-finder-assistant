import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Maps common form field labels to profile field names for actionable insights
const LABEL_TO_PROFILE_FIELD: Record<string, string> = {
  'work authorization': 'workAuthorization',
  'authorized to work': 'workAuthorization',
  'visa status': 'workAuthorization',
  'salary': 'salaryExpectations',
  'expected salary': 'salaryExpectations',
  'salary expectation': 'salaryExpectations',
  'desired salary': 'salaryExpectations',
  'hourly rate': 'askingRate',
  'rate': 'askingRate',
  'availability': 'availability',
  'start date': 'availability',
  'linkedin': 'linkedinUrl',
  'github': 'githubUrl',
  'portfolio': 'portfolioUrl',
  'website': 'website',
  'address': 'address',
  'street address': 'address',
  'whatsapp': 'whatsappNumber',
};

function guessProfileField(fieldLabel: string): string {
  const normalized = fieldLabel.toLowerCase().trim();
  for (const [pattern, profileField] of Object.entries(LABEL_TO_PROFILE_FIELD)) {
    if (normalized.includes(pattern)) return profileField;
  }
  return '';
}

interface SaveSessionParams {
  userId: number;
  jobId?: number;
  pageUrl: string;
  pageTitle: string;
  fields: any[];
  values: { index: number; value: string; fieldLabel: string }[];
  empty: { index: number; fieldLabel: string; reason: string }[];
}

export async function saveSession(params: SaveSessionParams): Promise<number> {
  const { userId, jobId, pageUrl, pageTitle, fields, values, empty } = params;

  const session = await prisma.autofillSession.create({
    data: {
      userId,
      jobId: jobId || null,
      pageUrl,
      pageTitle,
      totalFields: fields.length,
      filledCount: values.length,
      emptyCount: empty.length,
      fieldsJson: JSON.stringify(fields),
      valuesJson: JSON.stringify(values),
      emptyJson: JSON.stringify(empty),
      confirmed: false,
      entries: {
        create: [
          ...values.map((v) => ({
            fieldLabel: v.fieldLabel.toLowerCase().trim(),
            fieldType: fields[v.index]?.type || '',
            profileField: guessProfileField(v.fieldLabel),
            filledValue: String(v.value ?? ''),
            wasEmpty: false,
            emptyReason: '',
          })),
          ...empty.map((e) => ({
            fieldLabel: e.fieldLabel.toLowerCase().trim(),
            fieldType: fields[e.index]?.type || '',
            profileField: guessProfileField(e.fieldLabel),
            filledValue: '',
            wasEmpty: true,
            emptyReason: e.reason,
          })),
        ],
      },
    },
  });

  return session.id;
}

export async function confirmSession(sessionId: number): Promise<void> {
  await prisma.autofillSession.update({
    where: { id: sessionId },
    data: { confirmed: true },
  });
}

interface MissingFieldInsight {
  fieldLabel: string;
  profileField: string;
  occurrences: number;
  totalSessions: number;
  percentage: number;
  commonReason: string;
}

interface InsightsResult {
  totalSessions: number;
  avgFillRate: number;
  missingFields: MissingFieldInsight[];
  recentSessions: {
    id: number;
    pageUrl: string;
    filledCount: number;
    emptyCount: number;
    createdAt: Date;
  }[];
}

export async function getInsights(userId: number): Promise<InsightsResult> {
  const totalSessions = await prisma.autofillSession.count({ where: { userId } });

  if (totalSessions === 0) {
    return { totalSessions: 0, avgFillRate: 0, missingFields: [], recentSessions: [] };
  }

  const sessions = await prisma.autofillSession.findMany({
    where: { userId },
    select: { id: true, pageUrl: true, filledCount: true, emptyCount: true, totalFields: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });

  const avgFillRate = sessions.reduce((sum, s) => {
    return sum + (s.totalFields > 0 ? (s.filledCount / s.totalFields) * 100 : 0);
  }, 0) / totalSessions;

  // Aggregate missing fields
  const emptyMappings = await prisma.autofillFieldMapping.findMany({
    where: { session: { userId }, wasEmpty: true },
    select: { fieldLabel: true, profileField: true, emptyReason: true },
  });

  const labelMap = new Map<string, { count: number; profileField: string; reasons: Map<string, number> }>();
  for (const m of emptyMappings) {
    const label = m.fieldLabel;
    if (!labelMap.has(label)) labelMap.set(label, { count: 0, profileField: m.profileField, reasons: new Map() });
    const entry = labelMap.get(label)!;
    entry.count++;
    entry.reasons.set(m.emptyReason, (entry.reasons.get(m.emptyReason) || 0) + 1);
  }

  const missingFields: MissingFieldInsight[] = Array.from(labelMap.entries())
    .map(([fieldLabel, data]) => {
      const topReason = [...data.reasons.entries()].sort((a, b) => b[1] - a[1])[0];
      return {
        fieldLabel,
        profileField: data.profileField,
        occurrences: data.count,
        totalSessions,
        percentage: Math.round((data.count / totalSessions) * 100),
        commonReason: topReason?.[0] || '',
      };
    })
    .sort((a, b) => b.occurrences - a.occurrences)
    .slice(0, 15);

  return {
    totalSessions,
    avgFillRate: Math.round(avgFillRate),
    missingFields,
    recentSessions: sessions.slice(0, 10).map((s) => ({
      id: s.id,
      pageUrl: s.pageUrl,
      filledCount: s.filledCount,
      emptyCount: s.emptyCount,
      createdAt: s.createdAt,
    })),
  };
}

interface PastMapping {
  fieldLabel: string;
  filledValue: string;
  fieldType: string;
}

export async function getPastMappings(userId: number, limit = 50): Promise<PastMapping[]> {
  const mappings = await prisma.autofillFieldMapping.findMany({
    where: {
      session: { userId, confirmed: true },
      wasEmpty: false,
    },
    select: { fieldLabel: true, filledValue: true, fieldType: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });

  // Deduplicate: keep the latest mapping per fieldLabel
  const seen = new Map<string, PastMapping>();
  for (const m of mappings) {
    if (!seen.has(m.fieldLabel)) {
      seen.set(m.fieldLabel, {
        fieldLabel: m.fieldLabel,
        filledValue: m.filledValue,
        fieldType: m.fieldType,
      });
    }
  }

  return Array.from(seen.values()).slice(0, limit);
}
