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
 * Sanitizza il body di una richiesta per i log: rimuove token/chat ID lunghi.
 */
export function sanitizeBody(body) {
  if (!body) return '[vuoto]';
  const s = JSON.stringify(body);
  return s.replace(/[A-Za-z0-9_\-]{20,}/g, '[TOKEN_REDACTED]').slice(0, 300);
}
