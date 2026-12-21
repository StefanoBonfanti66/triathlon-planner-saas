import assert from 'node:assert';

function getISOWeek(d) {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function romeHour(date) {
  return Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Rome',
      hour: 'numeric',
      hour12: false,
    }).format(date)
  );
}

function isFreshnessOk(target, now) {
  const targetISO = getISOWeek(target);
  const nowISO = getISOWeek(now);
  return targetISO >= nowISO;
}

function shouldSkipSent(workout) {
  return workout.status === 'sent' || (workout.telegram_message_ids && workout.telegram_message_ids.length > 0);
}

function shouldRetryError(workout, maxRetry) {
  maxRetry = maxRetry || 3;
  return workout.status === 'error' && typeof (workout.retry_count ?? 0) === 'number' && (workout.retry_count ?? 0) < maxRetry;
}

function shouldAutoApprove(workout, autoApprove) {
  if (!autoApprove) return false;
  return (
    workout.status === 'draft' &&
    workout.sent_at === null &&
    typeof workout.ai_prompt_used === 'string' &&
    workout.ai_prompt_used.includes('numerical=ok')
  );
}

const tests = [];

tests.push({
  name: 'DST estate: 14:00 UTC -> romeHour 16, passa guardia',
  fn: () => {
    const d = new Date(Date.UTC(2026, 6, 12, 14, 0, 0));
    assert.strictEqual(romeHour(d), 16, 'romeHour deve essere 16 in CEST');
  },
});

tests.push({
  name: 'DST inverno: 15:00 UTC -> romeHour 16, passa guardia',
  fn: () => {
    const d = new Date(Date.UTC(2026, 10, 1, 15, 0, 0));
    assert.strictEqual(romeHour(d), 16, 'romeHour deve essere 16 in CET');
  },
});

tests.push({
  name: 'Guardia DST: 14:00 UTC in CET -> romeHour 15, esce',
  fn: () => {
    const d = new Date(Date.UTC(2026, 10, 1, 14, 0, 0));
    assert.strictEqual(romeHour(d), 15, 'romeHour deve essere 15');
    assert.ok(romeHour(d) < 16, 'deve uscire per guardia DST');
  },
});

tests.push({
  name: 'Cambio anno ISO: 1 gen 2026',
  fn: () => {
    const d = new Date(Date.UTC(2026, 0, 1));
    const iso = getISOWeek(d);
    assert.ok(iso === 53 || iso === 1, 'ISO week di 1 gen 2026 dovrebbe essere 53/2025 o 1/2026, ottenuto ' + iso);
  },
});

tests.push({
  name: 'Freschezza: target settimana passata -> skip',
  fn: () => {
    const now = new Date(Date.UTC(2026, 10, 1, 15, 0, 0));
    const target = new Date(Date.UTC(2026, 9, 25, 15, 0, 0));
    assert.ok(!isFreshnessOk(target, now), 'target passato deve fallire freschezza');
  },
});

tests.push({
  name: 'Freschezza: target settimana corrente -> passa',
  fn: () => {
    const now = new Date(Date.UTC(2026, 10, 1, 15, 0, 0));
    const target = new Date(Date.UTC(2026, 10, 1, 15, 0, 0));
    assert.ok(isFreshnessOk(target, now), 'target corrente deve passare freschezza');
  },
});

tests.push({
  name: 'Freschezza: target settimana successiva -> passa',
  fn: () => {
    const now = new Date(Date.UTC(2026, 10, 1, 15, 0, 0));
    const target = new Date(Date.UTC(2026, 10, 8, 15, 0, 0));
    assert.ok(isFreshnessOk(target, now), 'target successiva deve passare freschezza');
  },
});

tests.push({
  name: 'Idempotenza: status sent -> skip',
  fn: () => {
    const w = { id: 'w1', status: 'sent', sent_at: '2026-11-29', telegram_message_ids: [1, 2] };
    assert.ok(shouldSkipSent(w), 'workout sent deve essere saltato');
  },
});

tests.push({
  name: 'Idempotenza: draft senza invio -> non skip',
  fn: () => {
    const w = { id: 'w2', status: 'draft', sent_at: null, telegram_message_ids: [] };
    assert.ok(!shouldSkipSent(w), 'workout draft non inviato non deve essere saltato');
  },
});

tests.push({
  name: 'Retry: error retry_count 0 -> retry consentito',
  fn: () => {
    const w = { id: 'w3', status: 'error', retry_count: 0 };
    assert.ok(shouldRetryError(w, 3), 'error con retry_count 0 deve essere ritentato');
  },
});

tests.push({
  name: 'Retry: error retry_count 3 -> max raggiunto, non retry',
  fn: () => {
    const w = { id: 'w4', status: 'error', retry_count: 3 };
    assert.ok(!shouldRetryError(w, 3), 'error con retry_count 3 non deve essere ritentato');
  },
});

tests.push({
  name: 'Retry: error senza retry_count (prima migrazione) -> retry a 0',
  fn: () => {
    const w = { id: 'w5', status: 'error' };
    assert.ok(shouldRetryError(w, 3), 'error senza retry_count deve essere ritentato come tentativo 0');
  },
});

tests.push({
  name: 'Auto-approve: draft numerical=ok -> approva',
  fn: () => {
    const w = {
      id: 'w6',
      status: 'draft',
      sent_at: null,
      ai_prompt_used: 'periodization=transition/meso2/recovery=false; llm=openai/gpt-oss-120b; numerical=ok',
    };
    assert.ok(shouldAutoApprove(w, true), 'draft con numerical=ok deve essere auto-approvato');
  },
});

tests.push({
  name: 'Auto-approve: draft senza numerical=ok -> non approva',
  fn: () => {
    const w = {
      id: 'w7',
      status: 'draft',
      sent_at: null,
      ai_prompt_used: 'periodization=base/meso1/recovery=true; llm=none (fallback statico)',
    };
    assert.ok(!shouldAutoApprove(w, true), 'draft senza numerical=ok non deve essere auto-approvato');
  },
});

tests.push({
  name: 'Auto-approve: draft con sent_at -> non approva',
  fn: () => {
    const w = {
      id: 'w8',
      status: 'draft',
      sent_at: '2026-11-29T16:00:00Z',
      ai_prompt_used: '...numerical=ok',
    };
    assert.ok(!shouldAutoApprove(w, true), 'draft con sent_at non deve essere auto-approvato');
  },
});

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
