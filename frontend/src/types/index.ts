export type UserRole = 'operator' | 'auditor' | 'admin';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
}

export type CaseStatus = 'en_attente' | 'en_cours' | 'termine' | 'erreur_ancrage' | 'erreur' | 'rejete';
export type Decision = 'accepte' | 'revision_requise' | 'rejete';

export type ArtifactType =
  | 'original'
  | 'processed'
  | 'features'
  | 'prediction'
  | 'validation'
  | 'explanation'
  | 'final_result';

export interface ArtifactRecord {
  artifactId: string;
  caseId: string;
  artifactType: ArtifactType;
  sha256: string;
  txId: string;
  txTimestamp: string;
  parentArtifactId: string | null;
  creatorMspId: string;
  creatorId: string;
  softwareVersion: string;
  modelVersion?: string;
  isAnchored: boolean;
  storageRef?: string;
}

export type StepStatus = 'a_venir' | 'en_cours' | 'ancre' | 'echec' | 'non_executee';

export interface PipelineStep {
  id: string;
  name: string;
  agent: string;
  status: StepStatus;
  artifactType: ArtifactType;
  sha256?: string;
  txId?: string;
  durationMs?: number;
  outputSnippet?: string;
}

export type ECGSuperclass = 'NORM' | 'MI' | 'STTC' | 'CD' | 'HYP';

export interface PredictionData {
  predictedClass: ECGSuperclass;
  confidence: number;
  probabilities: Record<ECGSuperclass, number>;
  modelName: string;
  modelVersion: string;
  analyzedAt: string;
}

export interface ValidationRule {
  ruleId: 'R1' | 'R2' | 'R3' | 'R4' | 'R5';
  title: string;
  description: string;
  status: 'ok' | 'echec' | 'non_applicable';
  measuredValue: string;
  threshold: string;
}

export interface ValidationData {
  decision: Decision;
  rules: ValidationRule[];
  summary: string;
  validatedAt: string;
}

export interface ExplanationData {
  text: string;
  isPrototype: boolean;
}

export type IntegrityStatus = 'valide' | 'modifie' | 'manquant' | 'non_verifiable';

export interface VerificationItem {
  artifactId: string;
  artifactType: ArtifactType;
  onchainHash: string;
  calculatedHash: string | null;
  status: IntegrityStatus;
  verifiedAt: string;
}

export interface VerificationHistory {
  id: string;
  verifiedAt: string;
  overallStatus: 'valide' | 'altere';
  /** Faux quand Fabric était injoignable : tous les statuts sont alors « non vérifiable ». */
  ledgerReachable?: boolean;
  items: VerificationItem[];
}

export interface AgentLog {
  id: string;
  timestamp: string;
  agentName: string;
  stepName: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  message: string;
  durationMs?: number;
}

export interface CaseItem {
  id: string;
  caseRef: string;
  createdAt: string;
  status: CaseStatus;
  format: 'WFDB' | 'CSV';
  predictedClass?: ECGSuperclass;
  confidence?: number;
  decision?: Decision;
  recordName: string;
  medicalReportSnippet?: string;
}

export interface CaseDetail extends CaseItem {
  artifacts: ArtifactRecord[];
  steps: PipelineStep[];
  prediction?: PredictionData;
  validation?: ValidationData;
  explanation?: ExplanationData;
  logs: AgentLog[];
  verifications: VerificationHistory[];
  signalData?: number[][]; // 12 leads x points
}
