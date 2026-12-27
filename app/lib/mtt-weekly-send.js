// Logica pura per l'invio settimanale MTT via Telegram + newsletter.
// Estratta dal workflow GitHub mtt-weekly-workouts.yml per essere testabile
// in isolamento (nessuna dipendenza da Supabase, fetch o variabili d'ambiente).

/**
 * Calcola la settimana ISO 8601 di una data.
 * Restituisce { isoYear, isoWeek } accoppiati: anno e settimana sono
 * vincolati al confine d'anno (es. 3-gen-2027 è W53/2026, 4-gen-2027 è W01/2027).
 * Allineato al frontend e a periodization.ts.
 */
export function getISOWeek(d) {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = date.getUTCDay() || 7; // 1=Lun … 7=Dom
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const isoWeek = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { isoYear: date.getUTCFullYear(), isoWeek };
}

/**
 * Ora corrente a Europe/Rome (0-23). Usata per la guardia DST: invia solo
 * quando in Italia sono almeno le 16:00.
 */
export function romeHour(date) {
  return Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Rome',
      hour: 'numeric',
      hour12: false,
    }).format(date)
  );
}

/**
 * Decisione per le run schedulate (cron domenicali 14:00 e 15:00 UTC).
 *
 * La sola guardia `romeHour < 16` confonde un run in ritardo con un run
 * anticipato: se GitHub esegue il cron con molte ore di ritardo (es. lunedì
 * alle 05:00 CET), l'orario romano è < 16 e il run esce senza inviare nulla.
 *
 * Si confronta invece `now` con le due finestre cron della domenica:
 * - prima delle 14:00 UTC di domenica -> troppo presto, salta;
 * - tra 14:00 e 15:00 UTC con ora di Roma < 16 -> prima cron DST (inverno),
 *   in attesa della seconda;
 * - dalle 15:00 UTC in poi (compresi run in ritardo di ore o al lunedì) ->
 *   esegue come catch-up.
 */
export function scheduledRunDecision(now) {
  const day = now.getUTCDay(); // 0=Dom … 6=Sab
  const sundayMidnightUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() - day
  );
  const firstSlot = new Date(sundayMidnightUtc + 14 * 3600000);
  const secondSlot = new Date(sundayMidnightUtc + 15 * 3600000);
  const h = romeHour(now);

  if (now < firstSlot) {
    return {
      run: false,
      delayed: false,
      reason: `It's ${h}:00 in Rome — prima della finestra cron delle 14:00 UTC`,
    };
  }
  if (now < secondSlot && h < 16) {
    return {
      run: false,
      delayed: false,
      reason: `It's ${h}:00 in Rome — prima cron DST, in attesa della seconda`,
    };
  }
  const delayed = now.getTime() - firstSlot.getTime() > 2 * 3600000;
  return {
    run: true,
    delayed,
    reason: delayed
      ? `Run schedulata in ritardo (catch-up): ${h}:00 in Rome, oltre le 14:00 UTC di domenica`
      : `Finestra cron attiva: ${h}:00 in Rome`,
  };
}

/**
 * La preparazione della settimana successiva non dipende dall'esito dell'invio:
 * una run senza record da inviare non deve interrompere la catena settimanale.
 */
export function shouldPrepareNextWeek(isScheduled, freshnessOk) {
  return Boolean(isScheduled && freshnessOk);
}

/**
 * Guardia freschezza: accetta solo target >= now in termini di (anno, settimana) ISO.
 * Mai settimane passate, indipendentemente dall'anno calendario.
 */
export function isFreshnessOk(target, now) {
  const { isoYear: ty, isoWeek: tw } = getISOWeek(target);
  const { isoYear: ny, isoWeek: nw } = getISOWeek(now);
  if (ty < ny) return false;
  if (ty === ny && tw < nw) return false;
  return true;
}

/**
 * Idempotenza: salta se già inviato (status 'sent' o message_ids presenti).
 */
export function shouldSkipSent(workout) {
  return (
    workout.status === 'sent' ||
    (workout.telegram_message_ids && Array.isArray(workout.telegram_message_ids) && workout.telegram_message_ids.length > 0)
  );
}

/**
 * Retry per record in 'error': max3, compatibile prima/dopo migrazione L3
 * (retry_count assente => 0).
 */
export function shouldRetryError(workout, maxRetry) {
  maxRetry = maxRetry || 3;
  return (
    workout.status === 'error' &&
    typeof (workout.retry_count ?? 0) === 'number' &&
    (workout.retry_count ?? 0) < maxRetry
  );
}

/**
 * Auto-approva draft validi: status draft, sent_at nullo, ai_prompt_used contiene
 * 'numerical=ok', e (se presente) generated_by non indica già un rendering AI
 * completato. Il gate evita doppie approvazioni e approvazioni di contenuti
 * non validati numericamente.
 */
export function shouldAutoApprove(workout, autoApprove) {
  if (!autoApprove) return false;
  return (
    workout.status === 'draft' &&
    workout.sent_at === null &&
    typeof workout.ai_prompt_used === 'string' &&
    workout.ai_prompt_used.includes('numerical=ok') &&
    // Se generated_by è già 'ai', il contenuto è stato validato: non ri-approvare.
    (workout.generated_by === undefined || workout.generated_by === 'rules' || workout.generated_by === null)
  );
}

/**
 * Sanitizza messaggi di errore per i log: troncamento e mascheramento di
 * stringhe lunghe (potenziali token/chat ID/URL interni).
 */
export function sanitizeError(err) {
  if (!err) return 'errore sconosciuto';
  const msg = String(err.message || err);
  return msg.replace(/[A-Za-z0-9_\-]{20,}/g, '[TOKEN_REDACTED]').slice(0, 300);
}

/**
 * Sanitizza un chat ID per i log: mostra solo gli ultimi 4 caratteri se numerico,
 * altrimenti mascherato.
 */
export function sanitizeChatId(chatId) {
  if (!chatId) return 'non configurato';
  const s = String(chatId);
  if (/^-?\d+$/.test(s)) return '…' + s.slice(-4);
  return '[REDACTED]';
}

/**
 * Claim atomico: un workout è candidabile al claim solo se in 'approved' o 'scheduled'.
 */
export function isClaimable(workout) {
  return workout.status === 'approved' || workout.status === 'scheduled';
}

/**
 * Recupero sending stantio: vero se status 'sending' e (last_attempt_at null
 * oppure più vecchio di cutoffMinutes minuti).
 */
export function isStaleSending(workout, cutoffMinutes = 30) {
  if (workout.status !== 'sending') return false;
  if (!workout.last_attempt_at) return true; // mai tentato: considerato stantio
  const cutoff = new Date(Date.now() - cutoffMinutes * 60000);
  return new Date(workout.last_attempt_at) < cutoff;
}

/**
 * Invio parziale: vero se non ci sono nuovi message_ids e non ce n'erano già.
 * In questo caso serve un alert esplicito invece di un salto silenzioso.
 */
export function isPartialSend(workout, newMessageCount) {
  const hadExistingIds =
    workout.telegram_message_ids && Array.isArray(workout.telegram_message_ids) && workout.telegram_message_ids.length > 0;
  return newMessageCount === 0 && !hadExistingIds;
}

/**
 * Rete di sicurezza: se la settimana target non ha record in DB, la genera
 * come draft invece di terminare no-op. Invia avvisi Telegram e restituisce
 * { ok, error }. Dipendenze iniettate per testabilità (nessuna Supabase
 * diretta in questo modulo).
 */
export async function handleMissingTarget(supabase, sendTelegramFn, targetYear, weekNumber, sanitizeErrorFn) {
  // Controllo se esiste già un record per questa settimana/anno in qualsiasi stato
  // (incluso 'sent'), per evitare doppie bozze o reinvii duplicati quando una
  // run successiva della stessa domenica trova la query principale vuota.
  const { data: existing } = await supabase
    .from('team_workouts')
    .select('id, status')
    .eq('team_id', 'mtt')
    .eq('year', targetYear)
    .eq('week_number', weekNumber)
    .maybeSingle();

  if (existing) {
    console.log(
      `Settimana ${weekNumber}/${targetYear} già presente (stato: ${existing.status}), nessuna generazione.`
    );
    await sendTelegramFn(
      `ℹ️ *Settimana ${weekNumber}/${targetYear} già presente*\nStato: ${existing.status}. Nessuna bozza generata.`
    );
    return { ok: true, skipped: true };
  }

  console.log(`Nessun record per settimana ${weekNumber}/${targetYear}`);
  await sendTelegramFn(`⚠️ *Nessun allenamento per settimana ${weekNumber}/${targetYear}*\nNessun record in DB: genero bozza automatica come draft.`);

  let genError = null;
  try {
    const result = await supabase.functions.invoke('mtt-weekly-workouts', {
      body: { action: 'generate', year: targetYear, week_number: weekNumber },
    });
    genError = result.error;
  } catch (e) {
    genError = e;
  }
  if (genError) {
    console.error('Generate missing target week error:', sanitizeErrorFn(genError));
    await sendTelegramFn(`❌ *Errore generazione settimana ${weekNumber}/${targetYear}*\n${sanitizeErrorFn(genError)}`);
    return { ok: false, error: genError };
  }

  console.log(`Generata settimana ${weekNumber}/${targetYear} come draft`);
  await sendTelegramFn(`📅 *Settimana ${weekNumber}/${targetYear} generata*\nBozza creata come draft. Puoi modificarla dall'app prima di domenica.`);
  return { ok: true };
}

/**
 * Sanitizza il body di una richiesta per i log: rimuove token/chat ID lunghi.
 */
export function sanitizeBody(body) {
  if (!body) return '[vuoto]';
  const s = JSON.stringify(body);
  return s.replace(/[A-Za-z0-9_\-]{20,}/g, '[TOKEN_REDACTED]').slice(0, 300);
}
