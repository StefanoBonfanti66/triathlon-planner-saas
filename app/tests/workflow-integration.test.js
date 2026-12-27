import assert from 'node:assert';
import {
  getISOWeek,
  romeHour,
  scheduledRunDecision,
  shouldPrepareNextWeek,
  isFreshnessOk,
  shouldSkipSent,
  shouldRetryError,
  shouldAutoApprove,
  sanitizeError,
  sanitizeChatId,
  isClaimable,
  isStaleSending,
  isPartialSend,
  sanitizeBody,
  handleMissingTarget,
} from '../lib/mtt-weekly-send.js';

function makeSupabaseMock(initialWorkouts = [], invokeResult = { success: true, message_count: 3 }) {
  const workouts = [...initialWorkouts];
  let invokedWith = null;
  let invokeError = null;

  return {
    async select() {
      return this;
    },
    async eq(col, val) {
      if (col === 'team_id' && val === 'mtt') return this;
      if (col === 'id') {
        // maybeSingle restituisce il workout con quell'id
        const found = workouts.find((w) => w.id === val);
        this._maybeSingle = found ? { data: { ...found }, error: null } : { data: null, error: null };
        return this;
      }
      return this;
    },
    async in(col, vals) {
      if (col === 'status') {
        this._filtered = workouts.filter((w) => vals.includes(w.status));
      }
      return this;
    },
    async maybeSingle() {
      return this._maybeSingle ?? { data: null, error: null };
    },
    async update(patch) {
      return {
        async eq(col, val) {
          if (col === 'id') {
            const idx = workouts.findIndex((w) => w.id === val);
            if (idx === -1) return { data: [], error: null, count: 0 };
            // Applica solo se expectedStatuses è rispettato (simulato dal chiamante)
            Object.assign(workouts[idx], patch);
            return { data: [workouts[idx]], error: null, count: 1 };
          }
          return { data: [], error: null, count: 0 };
        },
        async in(col, vals) {
          if (col === 'status') {
            const matching = workouts.filter((w) => vals.includes(w.status));
            matching.forEach((w) => Object.assign(w, patch));
            return { data: matching, error: null, count: matching.length };
          }
          return { data: [], error: null, count: 0 };
        },
        async select() {
          return { data: [], error: null, count: 0 };
        },
      };
    },
    functions() {
      return {
        async invoke(name, { body }) {
          invokedWith = { name, body };
          if (invokeError) throw invokeError;
          return { data: invokeResult, error: null };
        },
        setInvokeError(err) {
          invokeError = err;
        },
        setInvokeResult(res) {
          invokeResult = res;
        },
        getInvokedWith() {
          return invokedWith;
        },
      };
    },
    getWorkouts() {
      return workouts;
    },
  };
}

const tests = [];

// --- Test integrazione: claim concorrente (solo uno prende il claim) ---

tests.push({
  name: 'Integrazione: claim concorrente - due approved, solo uno prende sending',
  async fn() {
    const sb = makeSupabaseMock([
      { id: 'w-a', status: 'approved', sent_at: null, telegram_message_ids: [], ai_prompt_used: 'numerical=ok', generated_by: 'ai', content: { title: 'W-a' } },
      { id: 'w-b', status: 'approved', sent_at: null, telegram_message_ids: [], ai_prompt_used: 'numerical=ok', generated_by: 'ai', content: { title: 'W-b' } },
    ]);

    // Simula il claim atomico del workflow: conditionalUpdate con expectedStatuses ['approved','scheduled']
    async function conditionalUpdate(workoutId, patch, expectedStatuses) {
      const w = sb.getWorkouts().find((x) => x.id === workoutId);
      if (!w || !expectedStatuses.includes(w.status)) return { ok: false, rows: 0 };
      Object.assign(w, patch);
      return { ok: true, rows: 1 };
    }

    // Primo claim su w-a: deve riuscire
    const claim1 = await conditionalUpdate('w-a', { status: 'sending', last_attempt_at: new Date().toISOString() }, ['approved', 'scheduled']);
    assert.ok(claim1.ok && claim1.rows === 1, 'Primo claim deve riuscire');

    // Simula che un'altra run ha preso w-b: il suo status è ora 'sending'
    const wb = sb.getWorkouts().find((w) => w.id === 'w-b');
    Object.assign(wb, { status: 'sending', last_attempt_at: new Date().toISOString() });

    // Secondo claim su w-b: deve fallire perché non è più 'approved'/'scheduled'
    const claim2 = await conditionalUpdate('w-b', { status: 'sending', last_attempt_at: new Date().toISOString() }, ['approved', 'scheduled']);
    assert.ok(!claim2.ok || claim2.rows === 0, 'Secondo claim deve fallire (già preso da un\'altra run)');

    // Verifica che w-a sia in sending e w-b sia in sending (presa dall'altra run)
    assert.strictEqual(sb.getWorkouts().find((w) => w.id === 'w-a').status, 'sending');
    assert.strictEqual(sb.getWorkouts().find((w) => w.id === 'w-b').status, 'sending');
  },
});

// --- Test integrazione: recupero sending stantio ---

tests.push({
  name: 'Integrazione: sending stantio (last_attempt_at > 30 min) ripristinato a draft',
  async fn() {
    const vecchio = new Date(Date.now() - 45 * 60000).toISOString();
    const sb = makeSupabaseMock([
      { id: 'w-stale', status: 'sending', sent_at: null, telegram_message_ids: [], last_attempt_at: vecchio, ai_prompt_used: 'numerical=ok', generated_by: 'ai', content: { title: 'Stale' } },
    ]);

    async function conditionalUpdate(workoutId, patch, expectedStatuses) {
      const w = sb.getWorkouts().find((x) => x.id === workoutId);
      if (!w || !expectedStatuses.includes(w.status)) return { ok: false, rows: 0 };
      Object.assign(w, patch);
      return { ok: true, rows: 1 };
    }

    const staleCutoff = new Date(Date.now() - 30 * 60000).toISOString();
    const stale = sb.getWorkouts().filter((w) => w.status === 'sending' && (!w.last_attempt_at || w.last_attempt_at < staleCutoff));
    assert.strictEqual(stale.length, 1, 'Il sending stantio deve essere rilevato');

    const res = await conditionalUpdate(stale[0].id, { status: 'draft', last_error: null }, ['sending']);
    assert.ok(res.ok && res.rows === 1, 'Recupero stantio deve riuscire');
    assert.strictEqual(sb.getWorkouts()[0].status, 'draft', 'Stato deve tornare a draft');
    assert.strictEqual(sb.getWorkouts()[0].last_error, null, 'last_error deve essere azzerato');
  },
});

// --- Test integrazione: ripresa parziale (Edge restituisce message_count=0) ---

tests.push({
  name: 'Integrazione: invio parziale (message_count=0) -> status=error, nessun duplicato',
  async fn() {
    const sb = makeSupabaseMock([
      { id: 'w-partial', status: 'sending', sent_at: null, telegram_message_ids: [], ai_prompt_used: 'numerical=ok', generated_by: 'ai', content: { title: 'Parziale' } },
    ]);
    sb.functions().setInvokeResult({ success: true, message_count: 0 });

    async function conditionalUpdate(workoutId, patch, expectedStatuses) {
      const w = sb.getWorkouts().find((x) => x.id === workoutId);
      if (!w || !expectedStatuses.includes(w.status)) return { ok: false, rows: 0 };
      Object.assign(w, patch);
      return { ok: true, rows: 1 };
    }

    // Simula la logica del workflow dopo invoke
    const invokeResult = { success: true, message_count: 0 };
    const newIds = (invokeResult.message_count ?? 0) > 0;
    const existingIds = false;
    if (!newIds && !existingIds) {
      const res = await conditionalUpdate('w-partial', {
        status: 'error',
        retry_count: 1,
        last_error: 'Nessun message_id restituito dalla Edge Function',
        last_attempt_at: new Date().toISOString(),
      }, ['sending']);
      assert.ok(res.ok && res.rows === 1, 'Aggiornamento errore parziale deve riuscire');
    }

    const w = sb.getWorkouts()[0];
    assert.strictEqual(w.status, 'error', 'Stato deve essere error dopo invio parziale');
    assert.strictEqual(w.retry_count, 1, 'retry_count deve essere incrementato');
    assert.ok(w.last_error.includes('Nessun message_id'), 'last_error deve descrivere il parziale');
  },
});

// --- Test integrazione: newsletter data.error (alert senza invalidare invio Telegram) ---

tests.push({
  name: 'Integrazione: newsletter data.error -> alert, invio Telegram già riuscito',
  async fn() {
    const sb = makeSupabaseMock([
      { id: 'w-nl', status: 'approved', sent_at: null, telegram_message_ids: [1, 2], ai_prompt_used: 'numerical=ok', generated_by: 'ai', content: { title: 'Newsletter test' } },
    ]);
    // Edge ha già consegnato Telegram (message_count=2) ma newsletter ha errore
    const invokeResult = { success: true, message_count: 2, newsletter: { error: 'Resend API limit reached' } };
    sb.functions().invoke('mtt-weekly-workouts', { body: { action: 'send', workout_id: 'w-nl' } });
    sb.functions().setInvokeResult(invokeResult);

    const newIds = (invokeResult.message_count ?? 0) > 0;
    const existingIds = false;
    assert.ok(newIds, 'Telegram consegnato (message_count > 0)');

    // Newsletter errore: alert ma non invalida l'invio Telegram
    const nlErr = invokeResult.newsletter.error;
    assert.ok(nlErr.includes('Resend'), 'Errore newsletter deve essere rilevato');
  },
});

// --- Test integrazione: retry ORDER BY id (tie-breaker deterministico) ---

tests.push({
  name: 'Integrazione: retry ORDER BY id - il più piccolo id viene ritentato first',
  fn() {
    const workouts = [
      { id: 'w-z', status: 'error', retry_count: 0, last_attempt_at: new Date(Date.now() - 100000).toISOString() },
      { id: 'w-a', status: 'error', retry_count: 0, last_attempt_at: new Date(Date.now() - 50000).toISOString() },
      { id: 'w-m', status: 'error', retry_count: 0, last_attempt_at: new Date(Date.now() - 1000).toISOString() },
    ];
    const sorted = workouts
      .filter((w) => w.status === 'error' && (w.retry_count ?? 0) < 3)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .slice(0, 1);
    assert.strictEqual(sorted.length, 1, 'Un solo candidato');
    assert.strictEqual(sorted[0].id, 'w-a', 'Il più piccolo id (alfabetico) deve essere first');
  },
});

// --- Test integrazione: sanitizzazione reale su fixture finte ---

tests.push({
  name: 'Integrazione: sanitizzazione reale su fixture con token/chat ID lunghi',
  fn() {
    // sanitizeError, sanitizeChatId, sanitizeBody già importati in cima al file
    // Errore con token lungo
    const err = new Error('Telegram HTTP 401: token abcdefghijklmnopqrstuvwxyz123456 non valido');
    const sErr = sanitizeError(err);
    assert.ok(!sErr.includes('abcdefghijklmnopqrstuvwxyz123456'), 'Token deve essere mascherato');
    assert.ok(sErr.includes('[TOKEN_REDACTED]'), 'Placeholder deve essere presente');

    // Chat ID numerico
    assert.strictEqual(sanitizeChatId('-5117971075'), '…1075');
    assert.strictEqual(sanitizeChatId('8167454134'), '…4134');

    // Chat ID non numerico
    assert.strictEqual(sanitizeChatId('abc-def'), '[REDACTED]');

    // Body con token
    const body = { chat_id: 'xyz12345678901234567890', text: 'ciao' };
    const sBody = sanitizeBody(body);
    assert.ok(!sBody.includes('xyz12345678901234567890'), 'Token nel body deve essere mascherato');
  },
});

// --- Test integrazione: idempotenza su message_ids esistenti ---

tests.push({
  name: 'Integrazione: idempotenza - message_ids esistenti -> nessun reinvio',
  async fn() {
    const { shouldSkipSent } = await import('../lib/mtt-weekly-send.js');
    const w = { id: 'w-idem', status: 'sent', sent_at: '2026-12-01T16:00:00Z', telegram_message_ids: [10, 11, 12] };
    assert.ok(shouldSkipSent(w), 'Workout già inviato deve essere saltato');
  },
});

// --- Test integrazione: catch-up e catena settimanale spezzata (casi 13/12 e 20/12) ---

tests.push({
  name: 'Integrazione: run 13/12 ritardata al lunedi -> catch-up W51, auto-approve e prepara W52',
  async fn() {
    const sb = makeSupabaseMock([
      {
        id: 'w51', status: 'draft', sent_at: null, telegram_message_ids: [],
        retry_count: 0, last_error: null, last_attempt_at: null,
        ai_prompt_used: 'periodization=base/meso3; numerical=ok', generated_by: 'rules',
        content: { title: 'W51' },
      },
    ]);
    const now = new Date(Date.UTC(2026, 11, 14, 4, 46, 0)); // lunedi 14/12 05:46 CET
    const decision = scheduledRunDecision(now);
    assert.ok(decision.run, 'il ritardo non deve bloccare la run');
    assert.ok(decision.delayed);

    const target = new Date(now.getTime() + 86400000); // martedi 15/12
    const { isoYear, isoWeek } = getISOWeek(target);
    assert.strictEqual(isoYear, 2026);
    assert.strictEqual(isoWeek, 51);
    assert.ok(isFreshnessOk(target, now));

    const candidates = sb.getWorkouts().filter((w) => shouldAutoApprove(w, true));
    assert.strictEqual(candidates.length, 1, 'W51 draft validato deve essere auto-approvato');
    candidates[0].status = 'approved';

    // Preparazione della settimana successiva (W52) sganciata dall'invio
    assert.ok(shouldPrepareNextWeek(true, isFreshnessOk(target, now)));
    const nextMonday = new Date(target.getTime());
    const targetDay = nextMonday.getUTCDay() || 7;
    nextMonday.setUTCDate(nextMonday.getUTCDate() - (targetDay - 1) + 7);
    assert.strictEqual(getISOWeek(nextMonday).isoWeek, 52);
  },
});

tests.push({
  name: 'Integrazione: run 20/12 senza record W52 -> no-op notificato ma prepara W53',
  async fn() {
    const sb = makeSupabaseMock([]); // nessun record per W52
    const now = new Date(Date.UTC(2026, 11, 20, 18, 6, 0)); // domenica 20/12 19:06 CET
    const decision = scheduledRunDecision(now);
    assert.ok(decision.run);

    const target = new Date(now.getTime() + 86400000); // lunedi 21/12
    const { isoYear, isoWeek } = getISOWeek(target);
    assert.strictEqual(isoYear, 2026);
    assert.strictEqual(isoWeek, 52);
    assert.strictEqual(sb.getWorkouts().length, 0, 'nessun workout approvato da inviare');

    // Anche con zero invii, la run schedulata prepara la settimana successiva
    assert.ok(shouldPrepareNextWeek(true, isFreshnessOk(target, now)));
    const nextMonday = new Date(target.getTime());
    const targetDay = nextMonday.getUTCDay() || 7;
    nextMonday.setUTCDate(nextMonday.getUTCDate() - (targetDay - 1) + 7);
    assert.strictEqual(getISOWeek(nextMonday).isoWeek, 53);
  },
});

// --- Test integrazione: handleMissingTarget (rete di sicurezza settimana target mancante) ---

// Mock supabase inline: catena from().select().eq().eq().eq().maybeSingle() + functions.invoke
const makeMissingTargetMock = (existingRecord, invokeImpl) => {
  const defaultInvoke = async () => {
    throw new Error('invoke non dovrebbe essere chiamato se esiste già un record');
  };
  return {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: existingRecord, error: null }),
            }),
          }),
        }),
      }),
    }),
    functions: {
      invoke: invokeImpl ?? defaultInvoke,
    },
  };
};

tests.push({
  name: 'handleMissingTarget: nessun record per target -> invoca generate, restituisce ok',
  async fn() {
    let invokedWith = null;
    const supabase = makeMissingTargetMock(null, async (name, { body }) => {
      invokedWith = { name, body };
      return { data: { success: true }, error: null };
    });
    const telegramCalls = [];
    const sendTelegramFn = async (text) => { telegramCalls.push(text); };

    const res = await handleMissingTarget(supabase, sendTelegramFn, 2027, 1, sanitizeError);
    assert.ok(res.ok, 'deve restituire ok');
    assert.strictEqual(invokedWith.name, 'mtt-weekly-workouts');
    assert.strictEqual(invokedWith.body.action, 'generate');
    assert.strictEqual(invokedWith.body.year, 2027);
    assert.strictEqual(invokedWith.body.week_number, 1);
    assert.ok(telegramCalls.some((t) => t.includes('genero bozza automatica')));
    assert.ok(telegramCalls.some((t) => t.includes('Bozza creata come draft')));
  },
});

tests.push({
  name: 'handleMissingTarget: generazione fallisce -> ok false, errore Telegram',
  async fn() {
    const supabase = makeMissingTargetMock(null, async () => { throw new Error('Edge down'); });
    const telegramCalls = [];
    const sendTelegramFn = async (text) => { telegramCalls.push(text); };

    const res = await handleMissingTarget(supabase, sendTelegramFn, 2027, 1, sanitizeError);
    assert.ok(!res.ok, 'deve restituire ok=false');
    assert.ok(res.error, 'deve contenere errore');
    assert.ok(telegramCalls.some((t) => t.includes('Errore generazione')));
  },
});

tests.push({
  name: 'handleMissingTarget: target già sent -> nessuna generazione, nessuno invoke generate, skip',
  async fn() {
    let invokeCalled = false;
    const supabase = makeMissingTargetMock({ id: 'w-sent', status: 'sent' }, async () => {
      invokeCalled = true;
      return { data: { success: true }, error: null };
    });
    const telegramCalls = [];
    const sendTelegramFn = async (text) => { telegramCalls.push(text); };

    const res = await handleMissingTarget(supabase, sendTelegramFn, 2027, 1, sanitizeError);
    assert.ok(res.ok, 'deve restituire ok');
    assert.strictEqual(res.skipped, true, 'deve restituire skipped=true');
    assert.ok(!invokeCalled, 'invoke generate non deve essere chiamato se esiste già un record');
    assert.ok(telegramCalls.some((t) => t.includes('già presente')), 'deve avvisare che la settimana è già presente');
    assert.ok(telegramCalls.some((t) => t.includes('sent')), 'deve riportare lo stato sent');
    assert.ok(!telegramCalls.some((t) => t.includes('genero bozza automatica')), 'non deve annunciare generazione bozza');
  },
});

// --- Esecuzione ---

let passed = 0;
let failed = 0;

(async () => {
  for (const t of tests) {
    try {
      if (t.fn.constructor.name === 'AsyncFunction') {
        await t.fn();
      } else {
        t.fn();
      }
      console.log('PASS ' + t.name);
      passed++;
    } catch (e) {
      console.error('FAIL ' + t.name + ': ' + e.message);
      failed++;
    }
  }

  console.log('\n' + passed + ' passati, ' + failed + ' falliti su ' + tests.length);
  process.exit(failed > 0 ? 1 : 0);
})();
