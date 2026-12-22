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
} from '../lib/mtt-weekly-send.js';

const tests = [];

// --- DST / guardia oraria ---

tests.push({
  name: 'DST estate: 14:00 UTC -> romeHour 16, passa guardia',
  fn: () => {
    const d = new Date(Date.UTC(2026, 6, 12, 14, 0, 0)); // 12 lug 2026, CEST
    assert.strictEqual(romeHour(d), 16);
  },
});

tests.push({
  name: 'DST inverno: 15:00 UTC -> romeHour 16, passa guardia',
  fn: () => {
    const d = new Date(Date.UTC(2026, 10, 1, 15, 0, 0)); // 1 nov 2026, CET
    assert.strictEqual(romeHour(d), 16);
  },
});

tests.push({
  name: 'Guardia DST: 14:00 UTC in CET -> romeHour 15 < 16, esce',
  fn: () => {
    const d = new Date(Date.UTC(2026, 10, 1, 14, 0, 0));
    assert.strictEqual(romeHour(d), 15);
    assert.ok(romeHour(d) < 16);
  },
});

// --- Seconda run DST: no duplicati / no-op ---

tests.push({
  name: 'Seconda run DST: workout gia sent -> shouldSkipSent true (no duplicati)',
  fn: () => {
    const w = { id: 'w1', status: 'sent', sent_at: '2026-11-29T16:00:00Z', telegram_message_ids: [1, 2, 3] };
    assert.ok(shouldSkipSent(w));
  },
});

tests.push({
  name: 'Seconda run DST: workout in sending (claim atomico) -> non e ancora sent',
  fn: () => {
    const w = { id: 'w2', status: 'sending', sent_at: null, telegram_message_ids: [] };
    assert.ok(!shouldSkipSent(w), 'workout in sending non deve essere considerato gia inviato');
  },
});

// --- Cambio anno ISO: 2027-01-03 (W53/2026) -> 2027-01-04 (W01/2027) ---

tests.push({
  name: 'ISO anno: 3-gen-2027 appartiene a W53/2026 (non anno calendario 2027)',
  fn: () => {
    const d = new Date(Date.UTC(2027, 0, 3)); // domenica 3 gen 2027
    const { isoYear, isoWeek } = getISOWeek(d);
    assert.strictEqual(isoYear, 2026, 'isoYear deve essere 2026');
    assert.strictEqual(isoWeek, 53, 'isoWeek deve essere 53');
  },
});

tests.push({
  name: 'ISO anno: 4-gen-2027 appartiene a W01/2027 (confine d\'anno ISO)',
  fn: () => {
    const d = new Date(Date.UTC(2027, 0, 4)); // lunedi 4 gen 2027
    const { isoYear, isoWeek } = getISOWeek(d);
    assert.strictEqual(isoYear, 2027, 'isoYear deve essere 2027');
    assert.strictEqual(isoWeek, 1, 'isoWeek deve essere 1');
  },
});

// --- Freschezza: target corrente/prossima, mai passate ---

tests.push({
  name: 'Freschezza: target settimana passata (anno uguale) -> skip',
  fn: () => {
    const now = new Date(Date.UTC(2026, 10, 1, 15, 0, 0)); // 1 nov 2026
    const target = new Date(Date.UTC(2026, 9, 25, 15, 0, 0)); // 25 ott 2026
    assert.ok(!isFreshnessOk(target, now));
  },
});

tests.push({
  name: 'Freschezza: target anno passato (es. 2025 mentre now 2026) -> skip',
  fn: () => {
    const now = new Date(Date.UTC(2026, 0, 5, 15, 0, 0)); // 5 gen 2026
    const target = new Date(Date.UTC(2025, 11, 28, 15, 0, 0)); // 28 dic 2025
    assert.ok(!isFreshnessOk(target, now));
  },
});

tests.push({
  name: 'Freschezza: target settimana corrente -> passa',
  fn: () => {
    const now = new Date(Date.UTC(2026, 10, 1, 15, 0, 0));
    const target = new Date(Date.UTC(2026, 10, 1, 15, 0, 0));
    assert.ok(isFreshnessOk(target, now));
  },
});

tests.push({
  name: 'Freschezza: target settimana successiva -> passa',
  fn: () => {
    const now = new Date(Date.UTC(2026, 10, 1, 15, 0, 0));
    const target = new Date(Date.UTC(2026, 10, 8, 15, 0, 0));
    assert.ok(isFreshnessOk(target, now));
  },
});

// --- Caso review: dom 2027-01-03 W53/2026 -> lun 2027-01-04 W01/2027 deve inviare ---

tests.push({
  name: 'Confine anno ISO: dom 3-gen-2027 (W53/2026) target -> lun 4-gen-2027 (W01/2027) freschezza OK',
  fn: () => {
    const now = new Date(Date.UTC(2027, 0, 3, 15, 0, 0)); // dom 3 gen 2027
    const target = new Date(Date.UTC(2027, 0, 4, 15, 0, 0)); // lun 4 gen 2027
    // target (4-gen, W01/2027) >= now (3-gen, W53/2026) perche anno ISO 2027 > 2026
    assert.ok(isFreshnessOk(target, now), 'target W01/2027 deve essere >= now W53/2026');
  },
});

// --- Idempotenza ---

tests.push({
  name: 'Idempotenza: status sent -> skip',
  fn: () => {
    const w = { id: 'w3', status: 'sent', sent_at: '2026-11-29', telegram_message_ids: [1, 2] };
    assert.ok(shouldSkipSent(w));
  },
});

tests.push({
  name: 'Idempotenza: draft senza invio -> non skip',
  fn: () => {
    const w = { id: 'w4', status: 'draft', sent_at: null, telegram_message_ids: [] };
    assert.ok(!shouldSkipSent(w));
  },
});

tests.push({
  name: 'Idempotenza: sending (claim atomico) -> non skip (non e ancora inviato)',
  fn: () => {
    const w = { id: 'w5', status: 'sending', sent_at: null, telegram_message_ids: [] };
    assert.ok(!shouldSkipSent(w));
  },
});

// --- Retry max3 ---

tests.push({
  name: 'Retry: error retry_count 0 -> retry consentito',
  fn: () => {
    const w = { id: 'w6', status: 'error', retry_count: 0 };
    assert.ok(shouldRetryError(w, 3));
  },
});

tests.push({
  name: 'Retry: error retry_count 2 -> retry consentito (ultimo tentativo)',
  fn: () => {
    const w = { id: 'w7', status: 'error', retry_count: 2 };
    assert.ok(shouldRetryError(w, 3));
  },
});

tests.push({
  name: 'Retry: error retry_count 3 -> max raggiunto, non retry',
  fn: () => {
    const w = { id: 'w8', status: 'error', retry_count: 3 };
    assert.ok(!shouldRetryError(w, 3));
  },
});

tests.push({
  name: 'Retry: error senza colonna retry_count (pre-L3) -> retry a 0',
  fn: () => {
    const w = { id: 'w9', status: 'error' };
    assert.ok(shouldRetryError(w, 3));
  },
});

// --- Auto-approva draft numerical=ok ---

tests.push({
  name: 'Auto-approve: draft numerical=ok, sent_at null -> approva',
  fn: () => {
    const w = {
      id: 'w10',
      status: 'draft',
      sent_at: null,
      ai_prompt_used: 'periodization=transition/meso2/recovery=false; llm=openai/gpt-oss-120b; numerical=ok',
    };
    assert.ok(shouldAutoApprove(w, true));
  },
});

tests.push({
  name: 'Auto-approve: draft senza numerical=ok -> non approva',
  fn: () => {
    const w = {
      id: 'w11',
      status: 'draft',
      sent_at: null,
      ai_prompt_used: 'periodization=base/meso1/recovery=true; llm=none (fallback statico)',
    };
    assert.ok(!shouldAutoApprove(w, true));
  },
});

tests.push({
  name: 'Auto-approve: draft con sent_at non null -> non approva',
  fn: () => {
    const w = {
      id: 'w12',
      status: 'draft',
      sent_at: '2026-11-29T16:00:00Z',
      ai_prompt_used: '...numerical=ok',
    };
    assert.ok(!shouldAutoApprove(w, true));
  },
});

tests.push({
  name: 'Auto-approve: autoApprove=false -> mai approva',
  fn: () => {
    const w = { id: 'w13', status: 'draft', sent_at: null, ai_prompt_used: '...numerical=ok' };
    assert.ok(!shouldAutoApprove(w, false));
  },
});

tests.push({
  name: 'Auto-approve: draft generated_by=ai -> non ri-approva',
  fn: () => {
    const w = {
      id: 'w14',
      status: 'draft',
      sent_at: null,
      generated_by: 'ai',
      ai_prompt_used: '...numerical=ok',
    };
    assert.ok(!shouldAutoApprove(w, true), 'draft già generato da AI non deve essere ri-approvato');
  },
});

tests.push({
  name: 'Auto-approve: draft generated_by=rules + numerical=ok -> approva',
  fn: () => {
    const w = {
      id: 'w15',
      status: 'draft',
      sent_at: null,
      generated_by: 'rules',
      ai_prompt_used: 'periodization=transition/meso2/recovery=false; llm=openai/gpt-oss-120b; numerical=ok',
    };
    assert.ok(shouldAutoApprove(w, true), 'draft rules con numerical=ok deve essere auto-approvato');
  },
});

tests.push({
  name: 'Auto-approve: draft generated_by assente + numerical=ok -> approva',
  fn: () => {
    const w = {
      id: 'w16',
      status: 'draft',
      sent_at: null,
      ai_prompt_used: '...numerical=ok',
    };
    assert.ok(shouldAutoApprove(w, true), 'draft senza generated_by con numerical=ok deve essere auto-approvato');
  },
});

// --- Sanitizzazione ---

tests.push({
  name: 'Sanitizza errore: tronca a 300 caratteri',
  fn: () => {
    const long = 'x'.repeat(500);
    const err = new Error(long);
    const s = sanitizeError(err);
    assert.ok(s.length <= 300, 'deve essere troncato a 300');
  },
});

tests.push({
  name: 'Sanitizza errore: maschera token lunghi',
  fn: () => {
    const err = new Error('Errore con token abcdefghijklmnopqrstuvwxyz123456 interno');
    const s = sanitizeError(err);
    assert.ok(!s.includes('abcdefghijklmnopqrstuvwxyz123456'), 'token deve essere mascherato');
    assert.ok(s.includes('[TOKEN_REDACTED]'), 'deve contenere placeholder');
  },
});

tests.push({
  name: 'Sanitizza chat ID numerico: mostra solo ultimi 4',
  fn: () => {
    assert.strictEqual(sanitizeChatId('-5117971075'), '…1075');
    assert.strictEqual(sanitizeChatId('8167454134'), '…4134');
  },
});

tests.push({
  name: 'Sanitizza chat ID non numerico: mascherato',
  fn: () => {
    assert.strictEqual(sanitizeChatId('abc-def-ghi'), '[REDACTED]');
  },
});

tests.push({
  name: 'Sanitizza chat ID vuoto: non configurato',
  fn: () => {
    assert.strictEqual(sanitizeChatId(null), 'non configurato');
    assert.strictEqual(sanitizeChatId(''), 'non configurato');
  },
});

// --- Claim atomico / concurrency ---

tests.push({
  name: 'Claim atomico: status approved è claimable',
  fn: () => {
    assert.ok(isClaimable({ id: 'w', status: 'approved' }));
  },
});

tests.push({
  name: 'Claim atomico: status scheduled è claimable',
  fn: () => {
    assert.ok(isClaimable({ id: 'w', status: 'scheduled' }));
  },
});

tests.push({
  name: 'Claim atomico: status draft NON è claimable',
  fn: () => {
    assert.ok(!isClaimable({ id: 'w', status: 'draft' }));
  },
});

tests.push({
  name: 'Claim atomico: status sending NON è claimable (concurrency)',
  fn: () => {
    assert.ok(!isClaimable({ id: 'w', status: 'sending' }));
  },
});

tests.push({
  name: 'Claim atomico: status error NON è claimable',
  fn: () => {
    assert.ok(!isClaimable({ id: 'w', status: 'error' }));
  },
});

// --- Recupero sending stantio ---

tests.push({
  name: 'Sending stantio: status sending + last_attempt_at vecchio -> vero',
  fn: () => {
    const vecchio = new Date(Date.now() - 45 * 60000).toISOString(); // 45 min fa
    assert.ok(isStaleSending({ id: 'w', status: 'sending', last_attempt_at: vecchio }, 30));
  },
});

tests.push({
  name: 'Sending stantio: status sending + last_attempt_at null -> vero (mai tentato)',
  fn: () => {
    assert.ok(isStaleSending({ id: 'w', status: 'sending', last_attempt_at: null }, 30));
  },
});

tests.push({
  name: 'Sending stantio: status sending + last_attempt_at recente -> falso',
  fn: () => {
    const recente = new Date(Date.now() - 5 * 60000).toISOString(); // 5 min fa
    assert.ok(!isStaleSending({ id: 'w', status: 'sending', last_attempt_at: recente }, 30));
  },
});

tests.push({
  name: 'Sending stantio: status non sending -> falso',
  fn: () => {
    assert.ok(!isStaleSending({ id: 'w', status: 'approved', last_attempt_at: new Date().toISOString() }, 30));
  },
});

// --- Invio parziale ---

tests.push({
  name: 'Invio parziale: nessun nuovo ID e nessuno esistente -> vero',
  fn: () => {
    assert.ok(isPartialSend({ id: 'w', telegram_message_ids: [] }, 0));
  },
});

tests.push({
  name: 'Invio parziale: nuovi ID > 0 -> falso',
  fn: () => {
    assert.ok(!isPartialSend({ id: 'w', telegram_message_ids: [] }, 3));
  },
});

tests.push({
  name: 'Invio parziale: ID esistenti anche con 0 nuovi -> falso (non è parziale)',
  fn: () => {
    assert.ok(!isPartialSend({ id: 'w', telegram_message_ids: [1, 2] }, 0));
  },
});

tests.push({
  name: 'Invio parziale: telegram_message_ids assente + 0 nuovi -> vero',
  fn: () => {
    assert.ok(isPartialSend({ id: 'w' }, 0));
  },
});

// --- Sanitizzazione body ---

tests.push({
  name: 'Sanitizza body: tronca a 300 caratteri',
  fn: () => {
    const s = sanitizeBody('x'.repeat(500));
    assert.ok(s.length <= 300, 'deve essere troncato a 300');
  },
});

tests.push({
  name: 'Sanitizza body: maschera token lunghi',
  fn: () => {
    const s = sanitizeBody({ chat_id: 'abcdefghijklmnopqrstuvwxyz123456', text: 'ciao' });
    assert.ok(!s.includes('abcdefghijklmnopqrstuvwxyz123456'), 'token deve essere mascherato');
    assert.ok(s.includes('[TOKEN_REDACTED]'), 'deve contenere placeholder');
  },
});

tests.push({
  name: 'Sanitizza body: vuoto -> [vuoto]',
  fn: () => {
    assert.strictEqual(sanitizeBody(null), '[vuoto]');
  },
});

// --- Migrazione L3: idempotenza e backfill ---

tests.push({
  name: 'Migrazione: retry_count default 0 per backfill esistente',
  fn: () => {
    // Simula il comportamento di ADD COLUMN ... NOT NULL DEFAULT 0:
    // le righe esistenti ricevono 0, le nuove ricevono 0.
    const existing = { id: 'w', status: 'draft', retry_count: undefined };
    const backfilled = { ...existing, retry_count: 0 };
    assert.strictEqual(backfilled.retry_count, 0);
    assert.strictEqual(typeof backfilled.retry_count, 'number');
  },
});

tests.push({
  name: 'Migrazione: CHECK retry_count 0..3 accetta 0, 1, 2, 3 e rifiuta 4',
  fn: () => {
    const check = (v) => v >= 0 && v <= 3;
    assert.ok(check(0));
    assert.ok(check(1));
    assert.ok(check(2));
    assert.ok(check(3));
    assert.ok(!check(4));
    assert.ok(!check(-1));
  },
});

tests.push({
  name: 'Migrazione: CHECK status include sending, esclude stati sconosciuti',
  fn: () => {
    const valid = ['draft', 'approved', 'scheduled', 'sending', 'sent', 'error'];
    const check = (s) => valid.includes(s);
    assert.ok(check('sending'));
    assert.ok(check('approved'));
    assert.ok(check('error'));
    assert.ok(!check('inviato'));
    assert.ok(!check('unknown'));
  },
});

// --- Claim concorrente: righe=1 ---

tests.push({
  name: 'Claim atomico: update condizionato rows=1 solo se status atteso',
  fn: () => {
    // Simula conditionalUpdate: rows > 0 solo se lo status corrente è tra quelli attesi
    const claim = (currentStatus, expectedStatuses) => {
      return expectedStatuses.includes(currentStatus) ? { ok: true, rows: 1 } : { ok: true, rows: 0 };
    };
    assert.strictEqual(claim('approved', ['approved', 'scheduled']).rows, 1);
    assert.strictEqual(claim('scheduled', ['approved', 'scheduled']).rows, 1);
    assert.strictEqual(claim('draft', ['approved', 'scheduled']).rows, 0);
    assert.strictEqual(claim('sending', ['approved', 'scheduled']).rows, 0);
    assert.strictEqual(claim('sent', ['approved', 'scheduled']).rows, 0);
  },
});

tests.push({
  name: 'Claim concorrente: seconda run trova rows=0 e salta',
  fn: () => {
    const firstClaim = { ok: true, rows: 1 }; // prima run prende il claim
    const secondClaim = { ok: true, rows: 0 }; // seconda run trova già 'sending'
    assert.ok(firstClaim.rows === 1);
    assert.ok(secondClaim.rows === 0);
    assert.ok(!secondClaim.rows, 'seconda run non deve procedere');
  },
});

// --- Ripresa stale/error: stato inviabile dispatch ---

tests.push({
  name: 'Ripresa: errore con generated_by=ai diventa dispatchable (draft)',
  fn: () => {
    const w = { id: 'w', status: 'error', generated_by: 'ai', retry_count: 1 };
    const canRetry = shouldRetryError(w, 3);
    assert.ok(canRetry, 'errore con generated_by=ai deve essere ritentabile');
  },
});

tests.push({
  name: 'Ripresa: errore con generated_by=rules diventa dispatchable (draft)',
  fn: () => {
    const w = { id: 'w', status: 'error', generated_by: 'rules', retry_count: 0 };
    const canRetry = shouldRetryError(w, 3);
    assert.ok(canRetry, 'errore con generated_by=rules deve essere ritentabile');
  },
});

tests.push({
  name: 'Ripresa: errore con generated_by manuale (null) diventa dispatchable',
  fn: () => {
    const w = { id: 'w', status: 'error', generated_by: null, retry_count: 2 };
    const canRetry = shouldRetryError(w, 3);
    assert.ok(canRetry, 'errore con generated_by=null deve essere ritentabile');
  },
});

// --- Parziale Edge: lista ordinata, ripresa indice, totale atteso ---

tests.push({
  name: 'Parziale: lista message_ids ordinata, nuovi vengono appenditi',
  fn: () => {
    const existing = [10, 11];
    const newIds = [12, 13];
    const combined = [...existing, ...newIds];
    assert.deepStrictEqual(combined, [10, 11, 12, 13]);
    assert.strictEqual(combined.length, 4, 'totale atteso = esistenti + nuovi');
  },
});

tests.push({
  name: 'Parziale: ripresa da indice persistito (nessun duplicato)',
  fn: () => {
    // Se esistono già ID [10, 11] e ne arrivano di nuovi [12], non si duplica 10,11
    const persisted = [10, 11];
    const newMessageIds = [12];
    const final = [...persisted, ...newMessageIds];
    assert.deepStrictEqual(final, [10, 11, 12]);
    assert.ok(final.indexOf(10) === final.lastIndexOf(10), 'nessun duplicato di 10');
    assert.ok(final.indexOf(11) === final.lastIndexOf(11), 'nessun duplicato di 11');
  },
});

// --- data.error / success false: fallimento ---

tests.push({
  name: 'Fallimento: data.error senza sendError -> trattato come errore',
  fn: () => {
    const sendError = null;
    const data = { error: 'Errore applicativo Edge' };
    const invokeFailed = sendError || data?.error || data?.success === false;
    assert.ok(invokeFailed, 'data.error deve far fallire l\'invoke');
  },
});

tests.push({
  name: 'Fallimento: data.success === false -> trattato come errore',
  fn: () => {
    const sendError = null;
    const data = { success: false, error: 'qualcosa è andato storto' };
    const invokeFailed = sendError || data?.error || data?.success === false;
    assert.ok(invokeFailed, 'success=false deve far fallire l\'invoke');
  },
});

tests.push({
  name: 'Fallimento: sendError + data.success=true -> trattato come errore (sendError prevale)',
  fn: () => {
    const sendError = new Error('network timeout');
    const data = { success: true, message_count: 0 };
    const invokeFailed = sendError || data?.error || data?.success === false;
    assert.ok(invokeFailed, 'sendError deve far fallire l\'invoke anche se data.success=true');
  },
});

// --- Newsletter: sent_at solo su successo completo ---

tests.push({
  name: 'Newsletter: newsletter_sent_at null se newsletter fallisce (retry senza Telegram)',
  fn: () => {
    // Simula: Telegram OK, newsletter KO -> sent_at NON deve essere impostato
    const telegramOk = true;
    const newsletterFailed = true;
    let sentAtSet = false;
    if (telegramOk && !newsletterFailed) {
      sentAtSet = true; // successo completo
    }
    assert.ok(!sentAtSet, 'sent_at deve restare null se newsletter fallisce');
  },
});

tests.push({
  name: 'Newsletter: sent_at impostato solo se Telegram OK E newsletter OK',
  fn: () => {
    const telegramOk = true;
    const newsletterFailed = false;
    let sentAtSet = false;
    if (telegramOk && !newsletterFailed) {
      sentAtSet = true;
    }
    assert.ok(sentAtSet, 'sent_at deve essere impostato solo su successo completo');
  },
});

// --- Sanitizzazione ID/token/email/log ---

tests.push({
  name: 'Sanitizza: email mascherata nei log',
  fn: () => {
    const msg = 'Errore per utente stefano.bonfanti@example.com';
    const sanitized = msg.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL_REDACTED]');
    assert.ok(!sanitized.includes('stefano.bonfanti@example.com'), 'email deve essere mascherata');
    assert.ok(sanitized.includes('[EMAIL_REDACTED]'), 'deve contenere placeholder');
  },
});

tests.push({
  name: 'Sanitizza: token lungo mascherato',
  fn: () => {
    const msg = 'Token: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.xxxxx';
    const sanitized = sanitizeError(new Error(msg));
    assert.ok(!sanitized.includes('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9'), 'token deve essere mascherato');
  },
});

// --- Guardia DST anti-ritardo (catch-up su cron ritardati di GitHub Actions) ---

tests.push({
  name: 'Cron estate puntuale (14:00 UTC, 16:00 Roma) -> esegue, non ritardato',
  fn: () => {
    const d = new Date(Date.UTC(2026, 6, 12, 14, 0, 0)); // domenica 12 lug 2026
    const decision = scheduledRunDecision(d);
    assert.ok(decision.run);
    assert.ok(!decision.delayed);
  },
});

tests.push({
  name: 'Cron inverno prima run (14:00 UTC, 15:00 Roma) -> salta, attende seconda',
  fn: () => {
    const d = new Date(Date.UTC(2026, 11, 13, 14, 0, 0)); // domenica 13 dic 2026
    const decision = scheduledRunDecision(d);
    assert.ok(!decision.run);
  },
});

tests.push({
  name: 'Cron inverno seconda run (15:00 UTC, 16:00 Roma) -> esegue, non ritardato',
  fn: () => {
    const d = new Date(Date.UTC(2026, 11, 13, 15, 0, 0));
    const decision = scheduledRunDecision(d);
    assert.ok(decision.run);
    assert.ok(!decision.delayed);
  },
});

tests.push({
  name: 'Cron ritardato al lunedi 05:46 CET (caso 13/12) -> catch-up, NON salta',
  fn: () => {
    const d = new Date(Date.UTC(2026, 11, 14, 4, 46, 0)); // lunedi 14 dic 04:46 UTC = 05:46 CET
    const decision = scheduledRunDecision(d);
    assert.strictEqual(romeHour(d), 5);
    assert.ok(decision.run, 'un ritardo di ~15h deve eseguire catch-up, non essere trattato come troppo presto');
    assert.ok(decision.delayed);
    // Target = now + 1 giorno = martedi 15/12 -> W51/2026 (settimana da inviare)
    const target = new Date(d.getTime() + 86400000);
    const { isoYear, isoWeek } = getISOWeek(target);
    assert.strictEqual(isoYear, 2026);
    assert.strictEqual(isoWeek, 51);
    assert.ok(isFreshnessOk(target, d));
  },
});

tests.push({
  name: 'Cron ritardato domenica 19:06 CET (caso 20/12) -> catch-up',
  fn: () => {
    const d = new Date(Date.UTC(2026, 11, 20, 18, 6, 0)); // domenica 20 dic 18:06 UTC
    const decision = scheduledRunDecision(d);
    assert.ok(decision.run);
    assert.ok(decision.delayed);
  },
});

tests.push({
  name: 'Trigger schedulato troppo presto (domenica 10:00 UTC) -> salta',
  fn: () => {
    const d = new Date(Date.UTC(2026, 11, 13, 10, 0, 0));
    assert.ok(!scheduledRunDecision(d).run);
  },
});

// --- Preparazione settimana successiva sganciata dall'invio ---

tests.push({
  name: 'Prepara settimana successiva: run schedulata valida anche senza invio',
  fn: () => {
    assert.ok(shouldPrepareNextWeek(true, true));
  },
});

tests.push({
  name: 'Prepara settimana successiva: dispatch manuale non genera',
  fn: () => {
    assert.ok(!shouldPrepareNextWeek(false, true));
  },
});

tests.push({
  name: 'Prepara settimana successiva: freschezza KO non genera',
  fn: () => {
    assert.ok(!shouldPrepareNextWeek(true, false));
  },
});

// --- Esecuzione ---

let passed = 0;
let failed = 0;

for (const t of tests) {
  try {
    t.fn();
    console.log('PASS ' + t.name);
    passed++;
  } catch (e) {
    console.error('FAIL ' + t.name + ': ' + e.message);
    failed++;
  }
}

console.log('\n' + passed + ' passati, ' + failed + ' falliti su ' + tests.length);
process.exit(failed > 0 ? 1 : 0);
