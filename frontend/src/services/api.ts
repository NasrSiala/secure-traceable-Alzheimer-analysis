import {
  CaseDetail,
  CaseItem,
  CaseStatus,
  IntegrityStatus,
  User,
  VerificationHistory,
} from '../types';
import { MOCK_CASES, MOCK_CASE_LIST, MOCK_USERS, generateSynthetic12LeadECG } from './mockData';

// Storage keys
const TOKEN_KEY = 'saam_access_token';
const USER_KEY = 'saam_current_user';
const CASES_STORE_KEY = 'saam_local_cases_v1';
const TAMPER_KEY = 'saam_tampered_artifacts';

function getStoredCases(): Record<string, CaseDetail> {
  const data = localStorage.getItem(CASES_STORE_KEY);
  if (!data) {
    localStorage.setItem(CASES_STORE_KEY, JSON.stringify(MOCK_CASES));
    return { ...MOCK_CASES };
  }
  try {
    return JSON.parse(data);
  } catch {
    return { ...MOCK_CASES };
  }
}

function saveStoredCases(cases: Record<string, CaseDetail>) {
  localStorage.setItem(CASES_STORE_KEY, JSON.stringify(cases));
}

function getTamperedArtifacts(): string[] {
  try {
    return JSON.parse(localStorage.getItem(TAMPER_KEY) || '[]');
  } catch {
    return [];
  }
}

export function toggleArtifactTamper(artifactId: string): boolean {
  const current = getTamperedArtifacts();
  const exists = current.includes(artifactId);
  const updated = exists ? current.filter((id) => id !== artifactId) : [...current, artifactId];
  localStorage.setItem(TAMPER_KEY, JSON.stringify(updated));
  return !exists;
}

export function isArtifactTampered(artifactId: string): boolean {
  return getTamperedArtifacts().includes(artifactId);
}

export const api = {
  // Authentication
  async login(email: string): Promise<{ token: string; user: User }> {
    // Try matching mock user or create session
    const matched = MOCK_USERS.find((u) => u.email.toLowerCase() === email.toLowerCase());
    const user: User = matched || {
      id: 'u-custom',
      email,
      fullName: email.split('@')[0],
      role: 'operator',
      isActive: true,
      lastLoginAt: new Date().toISOString(),
    };

    const token = 'jwt-' + Math.random().toString(36).substring(2);
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
    return { token, user };
  },

  async logout(): Promise<void> {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  },

  getCurrentUser(): User | null {
    const raw = sessionStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  // Cases List
  async getCases(filterStatus?: CaseStatus): Promise<CaseItem[]> {
    const cases = getStoredCases();
    let list = Object.values(cases).map((c) => ({
      id: c.id,
      caseRef: c.caseRef,
      createdAt: c.createdAt,
      status: c.status,
      format: c.format,
      recordName: c.recordName,
      medicalReportSnippet: c.medicalReportSnippet,
      predictedClass: c.predictedClass,
      confidence: c.confidence,
      decision: c.decision,
    }));

    if (filterStatus) {
      list = list.filter((c) => c.status === filterStatus);
    }

    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  // Case Detail
  async getCase(caseRef: string): Promise<CaseDetail | null> {
    const cases = getStoredCases();
    return cases[caseRef] || null;
  },

  // Create Case
  async createCase(data: {
    format: 'WFDB' | 'CSV';
    samplingRate?: number;
    recordName: string;
    reportText?: string;
  }): Promise<CaseDetail> {
    const cases = getStoredCases();
    const count = Object.keys(cases).length + 1;
    const caseRef = `CASE-2026-${String(count).padStart(5, '0')}`;
    const now = new Date().toISOString();

    const newCase: CaseDetail = {
      id: `c-${count}`,
      caseRef,
      createdAt: now,
      status: 'termine',
      format: data.format,
      recordName: data.recordName,
      medicalReportSnippet: data.reportText || 'Examen standard transmis.',
      predictedClass: 'NORM',
      confidence: 0.91,
      decision: 'accepte',
      steps: [
        {
          id: `s-${caseRef}-1`,
          name: 'Ingestion',
          agent: 'agent-ingestion',
          status: 'ancre',
          artifactType: 'original',
          sha256: '9f83ab29c41029e8471029384710293847102938471029384710293847102938',
          txId: 'tx-fab-' + Math.random().toString(36).substring(2, 10),
          durationMs: 380,
          outputSnippet: 'Désidentification effectuée. Artefact original chiffré AES-256.',
        },
        {
          id: `s-${caseRef}-2`,
          name: 'Préparation',
          agent: 'agent-preparation',
          status: 'ancre',
          artifactType: 'processed',
          sha256: 'a1b2c3d4e5f60718293847561029384756102938475610293847561029384756',
          txId: 'tx-fab-' + Math.random().toString(36).substring(2, 10),
          durationMs: 1100,
          outputSnippet: 'Filtrage FIR bit-exact 40Hz appliqué.',
        },
        {
          id: `s-${caseRef}-3`,
          name: 'Caractéristiques',
          agent: 'agent-features',
          status: 'ancre',
          artifactType: 'features',
          sha256: '1029384756a1b2c3d4e5f6071829384756102938475610293847561029384756',
          txId: 'tx-fab-' + Math.random().toString(36).substring(2, 10),
          durationMs: 320,
          outputSnippet: 'Vecteurs extraits pour 12 dérivations.',
        },
        {
          id: `s-${caseRef}-4`,
          name: 'Prédiction IA',
          agent: 'agent-prediction',
          status: 'ancre',
          artifactType: 'prediction',
          sha256: 'c3d4e5f607182938475610293847561029384756102938475610293847561029',
          txId: 'tx-fab-' + Math.random().toString(36).substring(2, 10),
          durationMs: 590,
          outputSnippet: 'Prédiction CNN 1D: NORM (91%).',
        },
        {
          id: `s-${caseRef}-5`,
          name: 'Validation',
          agent: 'agent-validation',
          status: 'ancre',
          artifactType: 'validation',
          sha256: '5610293847561029384756102938475610293847561029384756102938475610',
          txId: 'tx-fab-' + Math.random().toString(36).substring(2, 10),
          durationMs: 250,
          outputSnippet: 'Contrôles R1-R5 validés avec succès.',
        },
        {
          id: `s-${caseRef}-6`,
          name: 'Explication',
          agent: 'agent-explanation',
          status: 'ancre',
          artifactType: 'explanation',
          sha256: '1829384756102938475610293847561029384756102938475610293847561029',
          txId: 'tx-fab-' + Math.random().toString(36).substring(2, 10),
          durationMs: 210,
          outputSnippet: 'Synthèse textuelle générée.',
        },
        {
          id: `s-${caseRef}-7`,
          name: 'Finalisation',
          agent: 'agent-finalization',
          status: 'ancre',
          artifactType: 'final_result',
          sha256: '4756102938475610293847561029384756102938475610293847561029384756',
          txId: 'tx-fab-' + Math.random().toString(36).substring(2, 10),
          durationMs: 180,
          outputSnippet: 'Résultat final ancré sur Hyperledger Fabric.',
        },
      ],
      artifacts: [
        {
          artifactId: `art-${count}-01`,
          caseId: caseRef,
          artifactType: 'original',
          sha256: '9f83ab29c41029e8471029384710293847102938471029384710293847102938',
          txId: 'tx-fab-' + Math.random().toString(36).substring(2, 10),
          txTimestamp: now,
          parentArtifactId: null,
          creatorMspId: 'Org1MSP',
          creatorId: 'agent-ingestion',
          softwareVersion: '1.0.0',
          isAnchored: true,
        },
        {
          artifactId: `art-${count}-02`,
          caseId: caseRef,
          artifactType: 'processed',
          sha256: 'a1b2c3d4e5f60718293847561029384756102938475610293847561029384756',
          txId: 'tx-fab-' + Math.random().toString(36).substring(2, 10),
          txTimestamp: now,
          parentArtifactId: `art-${count}-01`,
          creatorMspId: 'Org1MSP',
          creatorId: 'agent-preparation',
          softwareVersion: '1.0.0',
          isAnchored: true,
        },
        {
          artifactId: `art-${count}-03`,
          caseId: caseRef,
          artifactType: 'features',
          sha256: '1029384756a1b2c3d4e5f6071829384756102938475610293847561029384756',
          txId: 'tx-fab-' + Math.random().toString(36).substring(2, 10),
          txTimestamp: now,
          parentArtifactId: `art-${count}-02`,
          creatorMspId: 'Org1MSP',
          creatorId: 'agent-features',
          softwareVersion: '1.0.0',
          isAnchored: true,
        },
        {
          artifactId: `art-${count}-04`,
          caseId: caseRef,
          artifactType: 'prediction',
          sha256: 'c3d4e5f607182938475610293847561029384756102938475610293847561029',
          txId: 'tx-fab-' + Math.random().toString(36).substring(2, 10),
          txTimestamp: now,
          parentArtifactId: `art-${count}-03`,
          creatorMspId: 'Org1MSP',
          creatorId: 'agent-prediction',
          softwareVersion: '1.0.0',
          modelVersion: 'ecg-cnn1d-v1.0.0',
          isAnchored: true,
        },
        {
          artifactId: `art-${count}-05`,
          caseId: caseRef,
          artifactType: 'validation',
          sha256: '5610293847561029384756102938475610293847561029384756102938475610',
          txId: 'tx-fab-' + Math.random().toString(36).substring(2, 10),
          txTimestamp: now,
          parentArtifactId: `art-${count}-04`,
          creatorMspId: 'Org1MSP',
          creatorId: 'agent-validation',
          softwareVersion: '1.0.0',
          isAnchored: true,
        },
        {
          artifactId: `art-${count}-06`,
          caseId: caseRef,
          artifactType: 'explanation',
          sha256: '1829384756102938475610293847561029384756102938475610293847561029',
          txId: 'tx-fab-' + Math.random().toString(36).substring(2, 10),
          txTimestamp: now,
          parentArtifactId: `art-${count}-05`,
          creatorMspId: 'Org1MSP',
          creatorId: 'agent-explanation',
          softwareVersion: '1.0.0',
          isAnchored: true,
        },
        {
          artifactId: `art-${count}-07`,
          caseId: caseRef,
          artifactType: 'final_result',
          sha256: '4756102938475610293847561029384756102938475610293847561029384756',
          txId: 'tx-fab-' + Math.random().toString(36).substring(2, 10),
          txTimestamp: now,
          parentArtifactId: `art-${count}-06`,
          creatorMspId: 'Org1MSP',
          creatorId: 'agent-finalization',
          softwareVersion: '1.0.0',
          isAnchored: true,
        },
      ],
      prediction: {
        predictedClass: 'NORM',
        confidence: 0.91,
        probabilities: { NORM: 0.91, MI: 0.02, STTC: 0.04, CD: 0.02, HYP: 0.01 },
        modelName: 'ecg-cnn1d',
        modelVersion: '1.0.0',
        analyzedAt: now,
      },
      validation: {
        decision: 'accepte',
        summary: 'Tracé physiologique sans anomalie. Confiance élevée.',
        validatedAt: now,
        rules: [
          { ruleId: 'R1', title: 'Confiance IA', description: '≥ 70%', status: 'ok', measuredValue: '91 %', threshold: '≥ 70 %' },
          { ruleId: 'R2', title: 'Qualité signal', description: '≥ 80/100', status: 'ok', measuredValue: 'Score 97/100', threshold: '≥ 80/100' },
          { ruleId: 'R3', title: 'Cohérence', description: 'Sans contradiction', status: 'ok', measuredValue: 'Normal', threshold: 'Cohérent' },
          { ruleId: 'R4', title: 'Complétude', description: 'Artefacts présents', status: 'ok', measuredValue: '4/4', threshold: '4 requis' },
          { ruleId: 'R5', title: 'Intégrité', description: 'Ancrage blockchain', status: 'ok', measuredValue: '4/4 conformes', threshold: '100%' },
        ],
      },
      explanation: {
        text: 'Rythme sinusal régulier, sans altération de la repolarisation. Prototype pédagogique.',
        isPrototype: true,
      },
      logs: [
        {
          id: `l-${count}-1`,
          timestamp: now,
          agentName: 'orchestrator',
          stepName: 'pipeline_init',
          level: 'INFO',
          message: `Traitement démarré pour ${caseRef}.`,
        },
      ],
      verifications: [],
      signalData: generateSynthetic12LeadECG(),
    };

    cases[caseRef] = newCase;
    saveStoredCases(cases);
    return newCase;
  },

  // Perform Integrity Verification
  async verifyIntegrity(caseRef: string): Promise<VerificationHistory> {
    const cases = getStoredCases();
    const c = cases[caseRef];
    if (!c) throw new Error('Cas non trouvé');

    const tampered = getTamperedArtifacts();
    const now = new Date().toISOString();

    const items = c.artifacts.map((art) => {
      const isTampered = tampered.includes(art.artifactId);
      let calculatedHash = art.sha256;
      let status: IntegrityStatus = 'valide';

      if (isTampered) {
        // Alter the hash to simulate post-analysis tampering
        calculatedHash = 'ffff' + art.sha256.substring(4);
        status = 'modifie';
      }

      return {
        artifactId: art.artifactId,
        artifactType: art.artifactType,
        onchainHash: art.sha256,
        calculatedHash,
        status,
        verifiedAt: now,
      };
    });

    const hasAlteration = items.some((it) => it.status !== 'valide');
    const newVerification: VerificationHistory = {
      id: 'v-' + Date.now(),
      verifiedAt: now,
      overallStatus: hasAlteration ? 'altere' : 'valide',
      items,
    };

    c.verifications = [newVerification, ...(c.verifications || [])];
    cases[caseRef] = c;
    saveStoredCases(cases);
    return newVerification;
  },

  // Admin users list
  async getUsers(): Promise<User[]> {
    return MOCK_USERS;
  },
};
