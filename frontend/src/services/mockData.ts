import { CaseDetail, CaseItem, User } from '../types';

export const MOCK_USERS: User[] = [
  {
    id: 'u-1',
    email: 'admin@saam.local',
    fullName: 'Administrateur Plateforme',
    role: 'admin',
    isActive: true,
    lastLoginAt: '2026-11-23T20:15:00Z',
  },
  {
    id: 'u-2',
    email: 'operator@saam.local',
    fullName: 'Dr. Sophie Bernard (Opératrice)',
    role: 'operator',
    isActive: true,
    lastLoginAt: '2026-11-23T21:40:00Z',
  },
  {
    id: 'u-3',
    email: 'auditor@saam.local',
    fullName: 'Marc Lefebvre (Auditeur Org2)',
    role: 'auditor',
    isActive: true,
    lastLoginAt: '2026-11-22T14:10:00Z',
  },
];

// Helper to generate a realistic 12-lead ECG waveform (1000 points, 10s @ 100Hz)
export function generateSynthetic12LeadECG(): number[][] {
  const points = 1000;
  const leads: number[][] = [];
  const heartRate = 72; // bpm
  const beatPeriod = Math.floor((60 / heartRate) * 100); // points per beat (~83 points)

  for (let l = 0; l < 12; l++) {
    const leadSignal: number[] = [];
    const leadGain = l === 1 ? 1.4 : l >= 6 ? 1.2 : 0.8; // lead II & precordial have higher amplitude
    const inversion = l === 3 ? -1 : 1; // aVR is typically inverted

    for (let i = 0; i < points; i++) {
      const beatPhase = (i % beatPeriod) / beatPeriod;
      let val = 0;

      // P wave (phase 0.1 - 0.2)
      if (beatPhase > 0.1 && beatPhase < 0.22) {
        val += 0.15 * Math.sin(((beatPhase - 0.1) / 0.12) * Math.PI);
      }
      // Q wave (phase 0.24 - 0.26)
      else if (beatPhase >= 0.24 && beatPhase < 0.27) {
        val -= 0.15 * Math.sin(((beatPhase - 0.24) / 0.03) * Math.PI);
      }
      // R wave (QRS spike, phase 0.27 - 0.32)
      else if (beatPhase >= 0.27 && beatPhase < 0.32) {
        val += 1.3 * Math.sin(((beatPhase - 0.27) / 0.05) * Math.PI);
      }
      // S wave (phase 0.32 - 0.35)
      else if (beatPhase >= 0.32 && beatPhase < 0.36) {
        val -= 0.3 * Math.sin(((beatPhase - 0.32) / 0.04) * Math.PI);
      }
      // T wave (phase 0.45 - 0.65)
      else if (beatPhase >= 0.45 && beatPhase < 0.65) {
        val += 0.35 * Math.sin(((beatPhase - 0.45) / 0.2) * Math.PI);
      }

      // Small baseline drift and noise
      val += Math.sin(i * 0.01) * 0.02 + (Math.random() - 0.5) * 0.03;
      leadSignal.push(parseFloat((val * leadGain * inversion).toFixed(3)));
    }
    leads.push(leadSignal);
  }

  return leads;
}

export const MOCK_CASES: Record<string, CaseDetail> = {
  'CASE-2026-00001': {
    id: 'c-1',
    caseRef: 'CASE-2026-00001',
    createdAt: '2026-11-23T21:04:12Z',
    status: 'termine',
    format: 'WFDB',
    recordName: 'ptbxl_00001_hr',
    medicalReportSnippet: 'Suspicion d infarctus du myocarde inférieur aigu. Douleur thoracique rétro-sternale.',
    predictedClass: 'MI',
    confidence: 0.88,
    decision: 'accepte',
    steps: [
      {
        id: 's-1',
        name: 'Ingestion',
        agent: 'agent-ingestion',
        status: 'ancre',
        artifactType: 'original',
        sha256: '4a9b5c28e932ff18721ad6829104b2a951d8b94172f8832a8761c56b0921ec56',
        txId: 'tx-fab-091a78c1992e',
        durationMs: 412,
        outputSnippet: 'En-têtes et métadonnées WFDB désidentifiés. Fichiers bruts hachés et chiffrés.',
      },
      {
        id: 's-2',
        name: 'Préparation',
        agent: 'agent-preparation',
        status: 'ancre',
        artifactType: 'processed',
        sha256: '88c3a102941fe817a549102c91823abf1092a839182cba9182903847102938a1',
        txId: 'tx-fab-108b92d4710c',
        durationMs: 1250,
        outputSnippet: 'Filtre FIR passe-bas 40 Hz appliqué. Décimation ×5 bit-exacte. Normalisation z-score.',
      },
      {
        id: 's-3',
        name: 'Caractéristiques',
        agent: 'agent-features',
        status: 'ancre',
        artifactType: 'features',
        sha256: 'd9182c94819028a7192837192083921829301928301928301928301928301928',
        txId: 'tx-fab-281c90a18293',
        durationMs: 380,
        outputSnippet: 'Vecteurs temporels et fréquentiels extraits pour les 12 dérivations.',
      },
      {
        id: 's-4',
        name: 'Prédiction IA',
        agent: 'agent-prediction',
        status: 'ancre',
        artifactType: 'prediction',
        sha256: 'e8192a09182b8192c01928391029381920391820938102938102938102938102',
        txId: 'tx-fab-391d81029384',
        durationMs: 640,
        outputSnippet: 'Modèle CNN-1D v1.0.0. Prédiction: MI (88%). Empreinte du modèle validée sur Fabric.',
      },
      {
        id: 's-5',
        name: 'Validation',
        agent: 'agent-validation',
        status: 'ancre',
        artifactType: 'validation',
        sha256: 'b192830192830192830192830192830192830192830192830192830192830192',
        txId: 'tx-fab-409e18293041',
        durationMs: 290,
        outputSnippet: 'Validation des 5 règles de cohérence: R1, R2, R3, R4, R5 validées.',
      },
      {
        id: 's-6',
        name: 'Explication',
        agent: 'agent-explanation',
        status: 'ancre',
        artifactType: 'explanation',
        sha256: 'c019283019283019283019283019283019283019283019283019283019283019',
        txId: 'tx-fab-510f29304152',
        durationMs: 220,
        outputSnippet: 'Synthèse clinique générée. Prototype pédagogique précisé.',
      },
      {
        id: 's-7',
        name: 'Finalisation',
        agent: 'agent-finalization',
        status: 'ancre',
        artifactType: 'final_result',
        sha256: 'f102938401928301928301928301928301928301928301928301928301928301',
        txId: 'tx-fab-621030415263',
        durationMs: 190,
        outputSnippet: 'Décision finale enregistrée: Accepté pour le prototype. Chaîne complète ancrée.',
      },
    ],
    artifacts: [
      {
        artifactId: 'art-001',
        caseId: 'CASE-2026-00001',
        artifactType: 'original',
        sha256: '4a9b5c28e932ff18721ad6829104b2a951d8b94172f8832a8761c56b0921ec56',
        txId: 'tx-fab-091a78c1992e',
        txTimestamp: '2026-11-23T21:04:13Z',
        parentArtifactId: null,
        creatorMspId: 'Org1MSP',
        creatorId: 'agent-ingestion',
        softwareVersion: '1.0.0',
        isAnchored: true,
      },
      {
        artifactId: 'art-002',
        caseId: 'CASE-2026-00001',
        artifactType: 'processed',
        sha256: '88c3a102941fe817a549102c91823abf1092a839182cba9182903847102938a1',
        txId: 'tx-fab-108b92d4710c',
        txTimestamp: '2026-11-23T21:04:15Z',
        parentArtifactId: 'art-001',
        creatorMspId: 'Org1MSP',
        creatorId: 'agent-preparation',
        softwareVersion: '1.0.0',
        isAnchored: true,
      },
      {
        artifactId: 'art-003',
        caseId: 'CASE-2026-00001',
        artifactType: 'features',
        sha256: 'd9182c94819028a7192837192083921829301928301928301928301928301928',
        txId: 'tx-fab-281c90a18293',
        txTimestamp: '2026-11-23T21:04:16Z',
        parentArtifactId: 'art-002',
        creatorMspId: 'Org1MSP',
        creatorId: 'agent-features',
        softwareVersion: '1.0.0',
        isAnchored: true,
      },
      {
        artifactId: 'art-004',
        caseId: 'CASE-2026-00001',
        artifactType: 'prediction',
        sha256: 'e8192a09182b8192c01928391029381920391820938102938102938102938102',
        txId: 'tx-fab-391d81029384',
        txTimestamp: '2026-11-23T21:04:17Z',
        parentArtifactId: 'art-003',
        creatorMspId: 'Org1MSP',
        creatorId: 'agent-prediction',
        softwareVersion: '1.0.0',
        modelVersion: 'ecg-cnn1d-v1.0.0',
        isAnchored: true,
      },
      {
        artifactId: 'art-005',
        caseId: 'CASE-2026-00001',
        artifactType: 'validation',
        sha256: 'b192830192830192830192830192830192830192830192830192830192830192',
        txId: 'tx-fab-409e18293041',
        txTimestamp: '2026-11-23T21:04:18Z',
        parentArtifactId: 'art-004',
        creatorMspId: 'Org1MSP',
        creatorId: 'agent-validation',
        softwareVersion: '1.0.0',
        isAnchored: true,
      },
      {
        artifactId: 'art-006',
        caseId: 'CASE-2026-00001',
        artifactType: 'explanation',
        sha256: 'c019283019283019283019283019283019283019283019283019283019283019',
        txId: 'tx-fab-510f29304152',
        txTimestamp: '2026-11-23T21:04:18Z',
        parentArtifactId: 'art-005',
        creatorMspId: 'Org1MSP',
        creatorId: 'agent-explanation',
        softwareVersion: '1.0.0',
        isAnchored: true,
      },
      {
        artifactId: 'art-007',
        caseId: 'CASE-2026-00001',
        artifactType: 'final_result',
        sha256: 'f102938401928301928301928301928301928301928301928301928301928301',
        txId: 'tx-fab-621030415263',
        txTimestamp: '2026-11-23T21:04:19Z',
        parentArtifactId: 'art-006',
        creatorMspId: 'Org1MSP',
        creatorId: 'agent-finalization',
        softwareVersion: '1.0.0',
        isAnchored: true,
      },
    ],
    prediction: {
      predictedClass: 'MI',
      confidence: 0.88,
      probabilities: {
        NORM: 0.04,
        MI: 0.88,
        STTC: 0.05,
        CD: 0.02,
        HYP: 0.01,
      },
      modelName: 'ecg-cnn1d',
      modelVersion: '1.0.0',
      analyzedAt: '2026-11-23T21:04:17Z',
    },
    validation: {
      decision: 'accepte',
      summary: 'Tous les contrôles configurés sont satisfaits.',
      validatedAt: '2026-11-23T21:04:18Z',
      rules: [
        {
          ruleId: 'R1',
          title: 'Confiance IA',
          description: 'Niveau de certitude du modèle',
          status: 'ok',
          measuredValue: '88 %',
          threshold: '≥ 70 %',
        },
        {
          ruleId: 'R2',
          title: 'Qualité du signal',
          description: 'Absence de bruit excessif ou valeurs manquantes',
          status: 'ok',
          measuredValue: 'Score 96/100',
          threshold: '≥ 80/100',
        },
        {
          ruleId: 'R3',
          title: 'Cohérence avec le rapport',
          description: 'Alignement sémantique entre lexique clinique et prédiction',
          status: 'ok',
          measuredValue: 'Cohérent (infarctus)',
          threshold: 'Pas de contradiction',
        },
        {
          ruleId: 'R4',
          title: 'Artefacts requis complets',
          description: 'Vérification de la présence des artefacts parents',
          status: 'ok',
          measuredValue: '4/4 présents',
          threshold: '4 requis',
        },
        {
          ruleId: 'R5',
          title: 'Intégrité des étapes antérieures',
          description: 'Hachage SHA-256 et ancrage blockchain valides',
          status: 'ok',
          measuredValue: '4/4 conformes',
          threshold: '100% conformes',
        },
      ],
    },
    explanation: {
      text: "L'analyse par le réseau de neurones convolutif 1D met en évidence des anomalies marquées du segment ST et de l'onde T compatibles avec un infarctus du myocarde (classe MI, probabilité 88 %). Le rapport textuel fait également mention d'une suspicion d'infarctus inférieur. Tous les critères de qualité et d'intégrité sont vérifiés.",
      isPrototype: true,
    },
    logs: [
      {
        id: 'l-1',
        timestamp: '2026-11-23T21:04:12.102Z',
        agentName: 'orchestrator',
        stepName: 'job_received',
        level: 'INFO',
        message: 'Cas CASE-2026-00001 pris en charge par le graphe LangGraph.',
      },
      {
        id: 'l-2',
        timestamp: '2026-11-23T21:04:12.514Z',
        agentName: 'agent-ingestion',
        stepName: 'ingestion_done',
        level: 'INFO',
        message: 'Artefact original généré et chiffré AES-256-GCM. SHA-256: 4a9b5c28... Ancré sur Fabric.',
        durationMs: 412,
      },
      {
        id: 'l-3',
        timestamp: '2026-11-23T21:04:13.764Z',
        agentName: 'agent-preparation',
        stepName: 'dsp_fir_done',
        level: 'INFO',
        message: 'Filtrage FIR passe-bas 40 Hz (111 coeffs Q1.15) et décimation x5 terminés.',
        durationMs: 1250,
      },
      {
        id: 'l-4',
        timestamp: '2026-11-23T21:04:14.404Z',
        agentName: 'agent-prediction',
        stepName: 'inference_done',
        level: 'INFO',
        message: 'Inférence CNN 1D effectuée en 640 ms. Score MI = 0.88.',
        durationMs: 640,
      },
      {
        id: 'l-5',
        timestamp: '2026-11-23T21:04:15.110Z',
        agentName: 'agent-validation',
        stepName: 'rules_evaluated',
        level: 'INFO',
        message: 'Évaluation des règles R1-R5: Statut ACCEPTÉ.',
        durationMs: 290,
      },
      {
        id: 'l-6',
        timestamp: '2026-11-23T21:04:15.520Z',
        agentName: 'agent-finalization',
        stepName: 'pipeline_completed',
        level: 'INFO',
        message: 'Dernier artefact final_result ancré avec succès sur Hyperledger Fabric.',
        durationMs: 190,
      },
    ],
    verifications: [
      {
        id: 'v-1',
        verifiedAt: '2026-11-23T21:10:00Z',
        overallStatus: 'valide',
        items: [
          {
            artifactId: 'art-001',
            artifactType: 'original',
            onchainHash: '4a9b5c28e932ff18721ad6829104b2a951d8b94172f8832a8761c56b0921ec56',
            calculatedHash: '4a9b5c28e932ff18721ad6829104b2a951d8b94172f8832a8761c56b0921ec56',
            status: 'valide',
            verifiedAt: '2026-11-23T21:10:00Z',
          },
          {
            artifactId: 'art-002',
            artifactType: 'processed',
            onchainHash: '88c3a102941fe817a549102c91823abf1092a839182cba9182903847102938a1',
            calculatedHash: '88c3a102941fe817a549102c91823abf1092a839182cba9182903847102938a1',
            status: 'valide',
            verifiedAt: '2026-11-23T21:10:00Z',
          },
          {
            artifactId: 'art-003',
            artifactType: 'features',
            onchainHash: 'd9182c94819028a7192837192083921829301928301928301928301928301928',
            calculatedHash: 'd9182c94819028a7192837192083921829301928301928301928301928301928',
            status: 'valide',
            verifiedAt: '2026-11-23T21:10:00Z',
          },
          {
            artifactId: 'art-004',
            artifactType: 'prediction',
            onchainHash: 'e8192a09182b8192c01928391029381920391820938102938102938102938102',
            calculatedHash: 'e8192a09182b8192c01928391029381920391820938102938102938102938102',
            status: 'valide',
            verifiedAt: '2026-11-23T21:10:00Z',
          },
          {
            artifactId: 'art-005',
            artifactType: 'validation',
            onchainHash: 'b192830192830192830192830192830192830192830192830192830192830192',
            calculatedHash: 'b192830192830192830192830192830192830192830192830192830192830192',
            status: 'valide',
            verifiedAt: '2026-11-23T21:10:00Z',
          },
          {
            artifactId: 'art-006',
            artifactType: 'explanation',
            onchainHash: 'c019283019283019283019283019283019283019283019283019283019283019',
            calculatedHash: 'c019283019283019283019283019283019283019283019283019283019283019',
            status: 'valide',
            verifiedAt: '2026-11-23T21:10:00Z',
          },
          {
            artifactId: 'art-007',
            artifactType: 'final_result',
            onchainHash: 'f102938401928301928301928301928301928301928301928301928301928301',
            calculatedHash: 'f102938401928301928301928301928301928301928301928301928301928301',
            status: 'valide',
            verifiedAt: '2026-11-23T21:10:00Z',
          },
        ],
      },
    ],
    signalData: generateSynthetic12LeadECG(),
  },

  'CASE-2026-00002': {
    id: 'c-2',
    caseRef: 'CASE-2026-00002',
    createdAt: '2026-11-23T19:30:00Z',
    status: 'termine',
    format: 'CSV',
    recordName: 'patient_control_ecg.csv',
    medicalReportSnippet: 'Bilan de santé systématique. Absence de symptomatologie cardiaque.',
    predictedClass: 'NORM',
    confidence: 0.94,
    decision: 'accepte',
    steps: [
      { id: 's1', name: 'Ingestion', agent: 'agent-ingestion', status: 'ancre', artifactType: 'original' },
      { id: 's2', name: 'Préparation', agent: 'agent-preparation', status: 'ancre', artifactType: 'processed' },
      { id: 's3', name: 'Caractéristiques', agent: 'agent-features', status: 'ancre', artifactType: 'features' },
      { id: 's4', name: 'Prédiction IA', agent: 'agent-prediction', status: 'ancre', artifactType: 'prediction' },
      { id: 's5', name: 'Validation', agent: 'agent-validation', status: 'ancre', artifactType: 'validation' },
      { id: 's6', name: 'Explication', agent: 'agent-explanation', status: 'ancre', artifactType: 'explanation' },
      { id: 's7', name: 'Finalisation', agent: 'agent-finalization', status: 'ancre', artifactType: 'final_result' },
    ],
    artifacts: [],
    prediction: {
      predictedClass: 'NORM',
      confidence: 0.94,
      probabilities: { NORM: 0.94, MI: 0.01, STTC: 0.02, CD: 0.02, HYP: 0.01 },
      modelName: 'ecg-cnn1d',
      modelVersion: '1.0.0',
      analyzedAt: '2026-11-23T19:30:15Z',
    },
    validation: {
      decision: 'accepte',
      summary: 'Tracé physiologique sans anomalie significative.',
      validatedAt: '2026-11-23T19:30:16Z',
      rules: [
        { ruleId: 'R1', title: 'Confiance IA', description: '≥ 70%', status: 'ok', measuredValue: '94 %', threshold: '≥ 70 %' },
        { ruleId: 'R2', title: 'Qualité signal', description: '≥ 80/100', status: 'ok', measuredValue: 'Score 99/100', threshold: '≥ 80/100' },
        { ruleId: 'R3', title: 'Cohérence', description: 'Sans contradiction', status: 'ok', measuredValue: 'Normal', threshold: 'Cohérent' },
        { ruleId: 'R4', title: 'Complétude', description: 'Artefacts présents', status: 'ok', measuredValue: '4/4', threshold: '4 requis' },
        { ruleId: 'R5', title: 'Intégrité', description: 'Ancrage blockchain', status: 'ok', measuredValue: '4/4 conformes', threshold: '100%' },
      ],
    },
    explanation: {
      text: 'Tracé normal (NORM 94%). Aucun signe d ischémie ni de trouble de la conduction.',
      isPrototype: true,
    },
    logs: [],
    verifications: [],
    signalData: generateSynthetic12LeadECG(),
  },

  'CASE-2026-00003': {
    id: 'c-3',
    caseRef: 'CASE-2026-00003',
    createdAt: '2026-11-23T18:15:00Z',
    status: 'termine',
    format: 'WFDB',
    recordName: 'ptbxl_00124_noisy',
    medicalReportSnippet: 'Enregistrement réalisé lors d un déplacement du patient. Bruit de ligne présent.',
    predictedClass: 'STTC',
    confidence: 0.64,
    decision: 'revision_requise',
    steps: [
      { id: 's1', name: 'Ingestion', agent: 'agent-ingestion', status: 'ancre', artifactType: 'original' },
      { id: 's2', name: 'Préparation', agent: 'agent-preparation', status: 'ancre', artifactType: 'processed' },
      { id: 's3', name: 'Caractéristiques', agent: 'agent-features', status: 'ancre', artifactType: 'features' },
      { id: 's4', name: 'Prédiction IA', agent: 'agent-prediction', status: 'ancre', artifactType: 'prediction' },
      { id: 's5', name: 'Validation', agent: 'agent-validation', status: 'ancre', artifactType: 'validation' },
      { id: 's6', name: 'Explication', agent: 'agent-explanation', status: 'ancre', artifactType: 'explanation' },
      { id: 's7', name: 'Finalisation', agent: 'agent-finalization', status: 'ancre', artifactType: 'final_result' },
    ],
    artifacts: [],
    prediction: {
      predictedClass: 'STTC',
      confidence: 0.64,
      probabilities: { NORM: 0.22, MI: 0.08, STTC: 0.64, CD: 0.04, HYP: 0.02 },
      modelName: 'ecg-cnn1d',
      modelVersion: '1.0.0',
      analyzedAt: '2026-11-23T18:15:15Z',
    },
    validation: {
      decision: 'revision_requise',
      summary: 'Confiance insuffisante (64% < 70%) et artéfacts de mouvement détectés.',
      validatedAt: '2026-11-23T18:15:16Z',
      rules: [
        { ruleId: 'R1', title: 'Confiance IA', description: '≥ 70%', status: 'echec', measuredValue: '64 %', threshold: '≥ 70 %' },
        { ruleId: 'R2', title: 'Qualité signal', description: '≥ 80/100', status: 'echec', measuredValue: 'Score 68/100', threshold: '≥ 80/100' },
        { ruleId: 'R3', title: 'Cohérence', description: 'Sans contradiction', status: 'ok', measuredValue: 'Aligné', threshold: 'Cohérent' },
        { ruleId: 'R4', title: 'Complétude', description: 'Artefacts présents', status: 'ok', measuredValue: '4/4', threshold: '4 requis' },
        { ruleId: 'R5', title: 'Intégrité', description: 'Ancrage blockchain', status: 'ok', measuredValue: '4/4 conformes', threshold: '100%' },
      ],
    },
    explanation: {
      text: 'Le score de confiance (64%) ne satisfait pas le seuil minimal de 70%. Des bruits parasites sur les dérivations précordiales nécessitent une révision manuelle.',
      isPrototype: true,
    },
    logs: [],
    verifications: [],
    signalData: generateSynthetic12LeadECG(),
  },
};

export const MOCK_CASE_LIST: CaseItem[] = Object.values(MOCK_CASES).map((c) => ({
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
