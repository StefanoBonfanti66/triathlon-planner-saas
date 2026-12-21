import assert from 'node:assert';
import {
  getISOWeek,
  romeHour,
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
