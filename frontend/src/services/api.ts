import {
  AgentLog,
  ArtifactRecord,
  ArtifactType,
  CaseDetail,
  CaseItem,
  CaseStatus,
  Decision,
  ECGSuperclass,
  IntegrityStatus,
  PipelineStep,
  PredictionData,
  StepStatus,
  User,
  UserRole,
  ValidationData,
  ValidationRule,
  VerificationHistory,
} from '../types';

/** Client de l'API REST `/api/v1` (TRD §10). Le jeton d'accès reste en mémoire ; le refresh est un cookie HttpOnly. */
const BASE = '/api/v1';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let accessToken: string | null = null;
let currentUser: User | null = null;
let refreshing: Promise<User | null> | null = null;

// ---------------------------------------------------------------- types de l'API

interface ApiUser {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
}

interface ApiSession {
  access_token: string;
  user: ApiUser;
}

interface ApiSummary {
  id: string;
  case_ref: string;
  status: string;
  created_at: string;
  predicted_class: ECGSuperclass | null;
  confidence: number | null;
  decision: Decision | null;
}

interface ApiArtifact {
  id: string;
  type: ArtifactType;
  parent_artifact_id: string | null;
  sha256: string;
  offchain_ref: string;
  created_by_agent: string;
  software_version: string;
  model_version: string | null;
  anchor_status: 'en_attente' | 'ancre' | 'echec';
  tx_id: string | null;
  anchored_at: string | null;
  created_at: string;
}

interface ApiStep {
  step: string;
  artifact_type: ArtifactType;
  status: 'a_venir' | 'en_cours' | 'ancre' | 'echec' | 'non_execute';
  artifact_id: string | null;
  sha256: string | null;
  tx_id: string | null;
}

interface ApiDetail extends ApiSummary {
  ecg_format: 'wfdb' | 'csv';
  has_report: boolean;
  quality_score: number | null;
  error_message: string | null;
  artifacts: ApiArtifact[];
  steps: ApiStep[];
  prediction: Record<string, unknown> | null;
  validation: Record<string, unknown> | null;
  explanation: Record<string, unknown> | null;
  final_result: Record<string, unknown> | null;
}

interface ApiLog {
  id: number | string;
  agent: string;
  step: string | null;
  status: 'succes' | 'echec' | 'ignore';
  message: string | null;
  started_at: string;
  duration_ms: number | null;
}

interface ApiHistoryItem {
  artifactId: string;
  txId: string;
  txTimestamp: string;
  creatorMspId: string;
  creatorId: string;
}

interface ApiVerification {
  id: string;
  completed_at: string;
  ledger_reachable: boolean;
  count_modifie: number;
  count_manquant: number;
  count_non_verifiable: number;
  items: {
    artifact_id: string;
    artifact_type: ArtifactType;
    status: IntegrityStatus;
    expected_sha256: string | null;
    computed_sha256: string | null;
  }[];
}

interface ApiSignal {
  values: number[][];
}

// ---------------------------------------------------------------- transport

async function parseError(res: Response): Promise<ApiError> {
  let code = 'ERROR';
  let message = 'Une erreur est survenue. Réessayer.';
  try {
    const body = await res.json();
    code = body?.error?.code ?? body?.detail?.error?.code ?? code;
    message = body?.error?.message ?? body?.detail?.error?.message ?? message;
  } catch {
    // corps non JSON : message générique
  }
  return new ApiError(res.status, code, message);
}

async function refresh(): Promise<User | null> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include' });
        if (!res.ok) return null;
        return acceptSession((await res.json()) as ApiSession);
      } catch {
        return null;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

function acceptSession(session: ApiSession): User {
  accessToken = session.access_token;
  currentUser = {
    id: session.user.id,
    email: session.user.email,
    fullName: session.user.display_name,
    role: session.user.role,
    isActive: true,
    lastLoginAt: null,
  };
  return currentUser;
}

async function request(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const headers = new Headers(init.headers);
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(`${BASE}${path}`, { ...init, headers, credentials: 'include' });
  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refresh()) return request(path, init, false);
    accessToken = null;
    currentUser = null;
    window.dispatchEvent(new Event('saam:session-expired'));
  }
  if (!res.ok) throw await parseError(res);
  return res;
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  return (await request(path, init)).json() as Promise<T>;
}

/** Appel facultatif : une panne (ledger injoignable, signal absent) ne bloque pas l'écran. */
async function optional<T>(path: string): Promise<T | null> {
  try {
    return await json<T>(path);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) throw error;
    return null;
  }
}

// ---------------------------------------------------------------- transformations

const STEP_LABELS: Record<string, string> = {
  ingestion: 'Ingestion',
  preparation: 'Préparation',
  features: 'Caractéristiques',
  prediction: 'Prédiction IA',
  validation: 'Validation',
  explanation: 'Explication',
  finalization: 'Finalisation',
};

const STEP_STATUS: Record<ApiStep['status'], StepStatus> = {
  a_venir: 'a_venir',
  en_cours: 'en_cours',
  ancre: 'ancre',
  echec: 'echec',
  non_execute: 'non_executee',
};

const CASE_STATUS: Record<string, CaseStatus> = {
  en_attente: 'en_attente',
  en_cours: 'en_cours',
  termine: 'termine',
  erreur_ancrage: 'erreur_ancrage',
  erreur: 'erreur',
};

function toItem(row: ApiSummary): CaseItem {
  return {
    id: row.id,
    caseRef: row.case_ref,
    createdAt: row.created_at,
    status: CASE_STATUS[row.status] ?? 'en_cours',
    format: 'WFDB',
    recordName: row.case_ref,
    predictedClass: row.predicted_class ?? undefined,
    confidence: row.confidence ?? undefined,
    decision: row.decision ?? undefined,
  };
}

function toRule(raw: Record<string, unknown>, index: number): ValidationRule {
  const id = String(raw.rule_id ?? raw.id ?? `R${index + 1}`) as ValidationRule['ruleId'];
  const passed = raw.passed ?? raw.ok;
  const status: ValidationRule['status'] =
    raw.status === 'non_applicable'
      ? 'non_applicable'
      : passed === false || raw.status === 'echec'
        ? 'echec'
        : 'ok';
  return {
    ruleId: id,
    title: String(raw.title ?? raw.name ?? id),
    description: String(raw.description ?? ''),
    status,
    measuredValue: raw.value === undefined ? '—' : String(raw.value),
    threshold: raw.threshold === undefined ? '—' : String(raw.threshold),
  };
}

function toPrediction(raw: Record<string, unknown> | null, createdAt?: string): PredictionData | undefined {
  const probabilities = raw?.probabilities as Record<ECGSuperclass, number> | undefined;
  if (!raw || !probabilities) return undefined;
  const predicted = (raw.predicted_class as ECGSuperclass | undefined) ?? 'NORM';
  return {
    predictedClass: predicted,
    confidence: Number(raw.confidence ?? probabilities[predicted] ?? 0),
    probabilities,
    modelName: String(raw.model_name ?? 'ecg-cnn1d'),
    modelVersion: String(raw.model_version ?? '—'),
    analyzedAt: createdAt ?? new Date().toISOString(),
  };
}

function toValidation(
  raw: Record<string, unknown> | null,
  decision: Decision | null,
  createdAt?: string,
): ValidationData | undefined {
  if (!raw) return undefined;
  const rules = Array.isArray(raw.rules) ? (raw.rules as Record<string, unknown>[]).map(toRule) : [];
  return {
    decision: (decision ?? (raw.decision as Decision | undefined) ?? 'revision_requise') as Decision,
    rules,
    summary: String(raw.summary ?? raw.message ?? ''),
    validatedAt: createdAt ?? new Date().toISOString(),
  };
}

function toLog(row: ApiLog, caseRef: string): AgentLog {
  return {
    id: String(row.id),
    timestamp: row.started_at,
    agentName: row.agent,
    stepName: row.step ?? '—',
    level: row.status === 'echec' ? 'ERROR' : row.status === 'ignore' ? 'WARN' : 'INFO',
    message: row.message ?? `${row.step ?? 'pipeline'} (${caseRef})`,
    durationMs: row.duration_ms ?? undefined,
  };
}

function toVerification(row: ApiVerification): VerificationHistory {
  const altered = row.count_modifie + row.count_manquant + row.count_non_verifiable > 0;
  return {
    id: row.id,
    verifiedAt: row.completed_at,
    overallStatus: altered ? 'altere' : 'valide',
    ledgerReachable: row.ledger_reachable,
    items: row.items.map((item) => ({
      artifactId: item.artifact_id,
      artifactType: item.artifact_type,
      onchainHash: item.expected_sha256 ?? '',
      calculatedHash: item.computed_sha256,
      status: item.status,
      verifiedAt: row.completed_at,
    })),
  };
}

// ---------------------------------------------------------------- API publique

export const api = {
  /** Restaure la session depuis le cookie refresh (rechargement de page). */
  async restoreSession(): Promise<User | null> {
    if (currentUser && accessToken) return currentUser;
    return refresh();
  },

  getCurrentUser(): User | null {
    return currentUser;
  },

  async login(email: string, password: string): Promise<User> {
    const res = await fetch(`${BASE}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw await parseError(res);
    return acceptSession((await res.json()) as ApiSession);
  },

  async logout(): Promise<void> {
    try {
      await fetch(`${BASE}/auth/logout`, { method: 'POST', credentials: 'include' });
    } finally {
      accessToken = null;
      currentUser = null;
    }
  },

  async getCases(): Promise<CaseItem[]> {
    const page = await json<{ items: ApiSummary[]; total: number }>('/cases?page=1&size=50');
    return page.items.map(toItem);
  },

  /** `light` : actualisation périodique, sans relire le registre Fabric ni l'historique des vérifications. */
  async getCase(caseRef: string, options: { light?: boolean } = {}): Promise<CaseDetail | null> {
    let detail: ApiDetail;
    try {
      detail = await json<ApiDetail>(`/cases/${encodeURIComponent(caseRef)}`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
    const ref = detail.case_ref;
    const [logs, signal, history, verifications] = await Promise.all([
      optional<ApiLog[]>(`/cases/${ref}/agent-logs`),
      optional<ApiSignal>(`/cases/${ref}/signal`),
      options.light ? Promise.resolve(null) : optional<ApiHistoryItem[]>(`/cases/${ref}/history`),
      options.light
        ? Promise.resolve(null)
        : optional<{ items: ApiVerification[] }>(`/cases/${ref}/verifications?page=1&size=10`),
    ]);

    const receipts = new Map((history ?? []).map((item) => [item.artifactId, item]));
    const durations = new Map<string, number>();
    for (const log of logs ?? []) {
      if (log.step && log.duration_ms != null) durations.set(log.step, log.duration_ms);
    }

    const artifacts: ArtifactRecord[] = detail.artifacts.map((art) => {
      const receipt = receipts.get(art.id);
      return {
        artifactId: art.id,
        caseId: ref,
        artifactType: art.type,
        sha256: art.sha256,
        txId: receipt?.txId ?? art.tx_id ?? '',
        txTimestamp: receipt?.txTimestamp ?? art.anchored_at ?? art.created_at,
        parentArtifactId: art.parent_artifact_id,
        creatorMspId: receipt?.creatorMspId ?? '—',
        creatorId: receipt?.creatorId ?? art.created_by_agent,
        softwareVersion: art.software_version,
        modelVersion: art.model_version ?? undefined,
        isAnchored: art.anchor_status === 'ancre',
        storageRef: art.offchain_ref,
      };
    });

    const steps: PipelineStep[] = detail.steps.map((step) => ({
      id: `${ref}-${step.step}`,
      name: STEP_LABELS[step.step] ?? step.step,
      agent: `agent-${step.step}`,
      status: STEP_STATUS[step.status],
      artifactType: step.artifact_type,
      sha256: step.sha256 ?? undefined,
      txId: step.tx_id ?? undefined,
      durationMs: durations.get(step.step),
    }));

    const finalAt = detail.artifacts.find((a) => a.type === 'final_result')?.created_at;
    return {
      ...toItem(detail),
      format: detail.ecg_format === 'csv' ? 'CSV' : 'WFDB',
      artifacts,
      steps,
      prediction: toPrediction(detail.prediction, detail.artifacts.find((a) => a.type === 'prediction')?.created_at),
      validation: toValidation(detail.validation, detail.decision, finalAt),
      explanation: detail.explanation
        ? { text: String(detail.explanation.text ?? ''), isPrototype: true }
        : undefined,
      logs: (logs ?? []).map((row) => toLog(row, ref)),
      verifications: (verifications?.items ?? []).map(toVerification),
      signalData: signal?.values,
    };
  },

  /** Envoie le multipart de `POST /cases` (IF-01) ; le serveur répond 202 et le worker traite le cas. */
  async createCase(data: {
    ecgFiles: File[];
    samplingRate?: number;
    reportText?: string;
  }): Promise<{ id: string; caseRef: string }> {
    const form = new FormData();
    for (const file of data.ecgFiles) form.append('ecg_files[]', file, file.name);
    if (data.samplingRate !== undefined) form.append('csv_sampling_rate', String(data.samplingRate));
    if (data.reportText && data.reportText.trim()) form.append('report_text', data.reportText);
    const res = await json<{ id: string; case_ref: string }>('/cases', { method: 'POST', body: form });
    return { id: res.id, caseRef: res.case_ref };
  },

  async verifyIntegrity(caseRef: string): Promise<VerificationHistory> {
    const row = await json<ApiVerification>(`/cases/${encodeURIComponent(caseRef)}/verifications`, {
      method: 'POST',
    });
    return toVerification(row);
  },

  /** Aucune route d'administration des comptes en v1 : seul le compte connecté est connu. */
  async getUsers(): Promise<User[]> {
    const me = await json<ApiUser>('/me');
    return [
      { id: me.id, email: me.email, fullName: me.display_name, role: me.role, isActive: true, lastLoginAt: null },
    ];
  },
};
