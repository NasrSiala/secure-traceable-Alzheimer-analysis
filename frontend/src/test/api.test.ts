import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '../services/api';

const USER = { id: 'u-1', email: 'operator@saam.local', display_name: 'Opérateur', role: 'operator' };
const SESSION = { access_token: 'tok-1', token_type: 'bearer', expires_in: 900, user: USER };

const CASE_ID = '11111111-1111-4111-8111-111111111111';
const REF = `CASE-${CASE_ID}`;
const ART_ID = '22222222-2222-4222-8222-222222222222';
const HASH = 'a'.repeat(64);

function reply(body: unknown, status = 200): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const DETAIL = {
  id: CASE_ID,
  case_ref: REF,
  status: 'termine',
  created_at: '2026-11-30T10:00:00Z',
  predicted_class: 'NORM',
  confidence: 0.8,
  decision: 'revision_requise',
  ecg_format: 'csv',
  has_report: false,
  quality_score: 0.97,
  error_message: null,
  artifacts: [
    {
      id: ART_ID,
      type: 'original',
      parent_artifact_id: null,
      sha256: HASH,
      offchain_ref: `artifact://${ART_ID}`,
      created_by_agent: 'ingestion',
      software_version: '0.1.0',
      model_version: null,
      anchor_status: 'ancre',
      tx_id: null,
      anchored_at: '2026-11-30T10:00:05Z',
      created_at: '2026-11-30T10:00:01Z',
    },
  ],
  steps: [
    { step: 'ingestion', artifact_type: 'original', status: 'ancre', artifact_id: ART_ID, sha256: HASH, tx_id: 't' },
    { step: 'preparation', artifact_type: 'processed', status: 'non_execute', artifact_id: null, sha256: null, tx_id: null },
  ],
  prediction: {
    predicted_class: 'NORM',
    probabilities: { NORM: 0.8, MI: 0.1, STTC: 0.04, CD: 0.03, HYP: 0.03 },
  },
  validation: { decision: 'revision_requise', rules: [{ id: 'R1', passed: false, value: '0.4', threshold: '0.7' }] },
  explanation: { text: 'Exemple synthétique.' },
  final_result: null,
};

describe('services/api (contrat IF-01)', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await api.logout();
    vi.unstubAllGlobals();
  });

  it('se connecte avec e-mail et mot de passe puis envoie le jeton en en-tête Bearer', async () => {
    fetchMock.mockResolvedValueOnce(reply(SESSION)).mockResolvedValueOnce(reply({ items: [], total: 0, page: 1, size: 50 }));

    const user = await api.login('operator@saam.local', 'secret');
    expect(user).toMatchObject({ id: 'u-1', fullName: 'Opérateur', role: 'operator' });
    const [loginUrl, loginInit] = fetchMock.mock.calls[0];
    expect(loginUrl).toBe('/api/v1/auth/login');
    expect(JSON.parse(loginInit.body)).toEqual({ email: 'operator@saam.local', password: 'secret' });

    await api.getCases();
    const [, listInit] = fetchMock.mock.calls[1];
    expect(new Headers(listInit.headers).get('Authorization')).toBe('Bearer tok-1');
  });

  it('remonte le message français du serveur lors d’un refus de connexion', async () => {
    fetchMock.mockResolvedValueOnce(
      reply({ error: { code: 'UNAUTHORIZED', message: 'Identifiants invalides.', details: {} } }, 401),
    );
    await expect(api.login('a@b.fr', 'x')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Identifiants invalides.',
    });
  });

  it('rafraîchit le jeton une fois sur 401 puis rejoue la requête', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(SESSION))
      .mockResolvedValueOnce(reply({ error: { code: 'UNAUTHORIZED', message: 'Expiré.' } }, 401))
      .mockResolvedValueOnce(reply({ ...SESSION, access_token: 'tok-2' }))
      .mockResolvedValueOnce(reply({ items: [], total: 0, page: 1, size: 50 }));

    await api.login('operator@saam.local', 'secret');
    await expect(api.getCases()).resolves.toEqual([]);

    expect(fetchMock.mock.calls[2][0]).toBe('/api/v1/auth/refresh');
    expect(new Headers(fetchMock.mock.calls[3][1].headers).get('Authorization')).toBe('Bearer tok-2');
  });

  it('assemble le détail du cas : artefacts, étapes, règles et signal', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === `/api/v1/cases/${REF}`) return reply(DETAIL);
      if (url.endsWith('/agent-logs')) {
        return reply([
          { id: 1, agent: 'ingestion', step: 'ingestion', status: 'succes', message: null, started_at: '2026-11-30T10:00:00Z', duration_ms: 42 },
          { id: 2, agent: 'preparation', step: 'preparation', status: 'echec', message: 'Signal saturé', started_at: '2026-11-30T10:00:02Z', duration_ms: 7 },
        ]);
      }
      if (url.endsWith('/signal')) return reply({ values: [[0, 1], [2, 3]] });
      if (url.endsWith('/history')) {
        return reply([
          { artifactId: ART_ID, txId: 'f'.repeat(64), txTimestamp: '2026-11-30T10:00:05Z', creatorMspId: 'Org1MSP', creatorId: 'agent-ingestion' },
        ]);
      }
      return reply({ error: { code: 'SERVICE_UNAVAILABLE', message: 'x' } }, 503);
    });

    const detail = await api.getCase(REF);

    expect(detail).not.toBeNull();
    expect(detail!.caseRef).toBe(REF);
    expect(detail!.format).toBe('CSV');
    expect(detail!.status).toBe('termine');
    expect(detail!.signalData).toEqual([[0, 1], [2, 3]]);
    expect(detail!.artifacts[0]).toMatchObject({
      artifactId: ART_ID,
      txId: 'f'.repeat(64),
      creatorMspId: 'Org1MSP',
      isAnchored: true,
    });
    expect(detail!.steps.map((s) => s.status)).toEqual(['ancre', 'non_executee']);
    expect(detail!.steps[0]).toMatchObject({ name: 'Ingestion', durationMs: 42 });
    expect(detail!.validation?.rules[0]).toMatchObject({ ruleId: 'R1', status: 'echec', measuredValue: '0.4' });
    expect(detail!.logs.map((l) => l.level)).toEqual(['INFO', 'ERROR']);
    expect(detail!.verifications).toEqual([]);
  });

  it('retourne null pour un cas inconnu (404)', async () => {
    fetchMock.mockResolvedValueOnce(reply({ error: { code: 'NOT_FOUND', message: 'Cas introuvable.' } }, 404));
    await expect(api.getCase('CASE-00000000-0000-4000-8000-000000000000')).resolves.toBeNull();
  });

  it('envoie les fichiers ECG en multipart ecg_files[] avec la fréquence CSV et le rapport', async () => {
    fetchMock.mockResolvedValueOnce(reply({ id: CASE_ID, case_ref: REF, status: 'en_attente' }, 202));

    const file = new File(['I,II\n0,0\n'], 'ecg.csv', { type: 'text/csv' });
    const created = await api.createCase({ ecgFiles: [file], samplingRate: 500, reportText: 'Rapport.' });

    expect(created).toEqual({ id: CASE_ID, caseRef: REF });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/v1/cases');
    expect(init.method).toBe('POST');
    const form = init.body as FormData;
    expect((form.getAll('ecg_files[]')[0] as File).name).toBe('ecg.csv');
    expect(form.get('csv_sampling_rate')).toBe('500');
    expect(form.get('report_text')).toBe('Rapport.');
    // Pas de Content-Type manuel : le navigateur ajoute la frontière multipart.
    expect(new Headers(init.headers).has('Content-Type')).toBe(false);
  });

  it('convertit une vérification en historique et signale l’altération', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(
        {
          id: 'v-1',
          completed_at: '2026-11-30T11:00:00Z',
          count_modifie: 1,
          count_manquant: 0,
          count_non_verifiable: 0,
          items: [
            { artifact_id: ART_ID, artifact_type: 'prediction', status: 'modifie', expected_sha256: HASH, computed_sha256: 'b'.repeat(64) },
          ],
        },
        201,
      ),
    );

    const verification = await api.verifyIntegrity(REF);

    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(verification.overallStatus).toBe('altere');
    expect(verification.items[0]).toMatchObject({ status: 'modifie', onchainHash: HASH, calculatedHash: 'b'.repeat(64) });
  });

  it("l'actualisation légère ne lit ni le registre ni l'historique des vérifications", async () => {
    const urls: string[] = [];
    fetchMock.mockImplementation(async (url: string) => {
      urls.push(url);
      if (url === `/api/v1/cases/${REF}`) return reply({ ...DETAIL, status: 'en_cours' });
      if (url.endsWith('/agent-logs')) return reply([]);
      return reply({ error: { code: 'NOT_FOUND', message: 'x' } }, 404);
    });

    const detail = await api.getCase(REF, { light: true });

    expect(detail?.status).toBe('en_cours');
    expect(urls.some((u) => u.endsWith('/history'))).toBe(false);
    expect(urls.some((u) => u.includes('/verifications'))).toBe(false);
  });

  it('signale un registre injoignable dans le résultat de vérification', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(
        {
          id: 'v-2',
          completed_at: '2026-11-30T11:00:00Z',
          ledger_reachable: false,
          count_modifie: 0,
          count_manquant: 0,
          count_non_verifiable: 1,
          items: [
            { artifact_id: ART_ID, artifact_type: 'original', status: 'non_verifiable', expected_sha256: null, computed_sha256: HASH },
          ],
        },
        201,
      ),
    );

    const verification = await api.verifyIntegrity(REF);

    expect(verification.ledgerReachable).toBe(false);
    expect(verification.overallStatus).toBe('altere');
    expect(verification.items[0].onchainHash).toBe('');
  });

  it('expose ApiError avec le statut HTTP', () => {
    const error = new ApiError(503, 'SERVICE_UNAVAILABLE', 'Indisponible.');
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(503);
  });
});
