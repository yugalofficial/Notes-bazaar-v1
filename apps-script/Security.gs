/**
 * NotesBazaar – Security, Password Hashing, Tokens, Rate Limiting & Audit Logging (Security.gs)
 */

function nbSha256Hex(text) {
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(text),
    Utilities.Charset.UTF_8
  );
  return nbBytesToHex(digest);
}

function nbHmacSha256Hex(message, secret) {
  var sig = Utilities.computeHmacSha256Signature(
    String(message),
    String(secret),
    Utilities.Charset.UTF_8
  );
  return nbBytesToHex(sig);
}

function nbConstantTimeEquals(a, b) {
  var strA = String(a || '');
  var strB = String(b || '');
  if (strA.length !== strB.length || strA.length === 0) return false;
  var diff = 0;
  for (var i = 0; i < strA.length; i++) {
    diff |= strA.charCodeAt(i) ^ strB.charCodeAt(i);
  }
  return diff === 0;
}

function nbGenerateSalt() {
  return Utilities.getUuid().replace(/-/g, '').substring(0, 24);
}

/**
 * Stretched salted SHA-256 password hash (250 rounds + salt + server pepper).
 * Safe within Apps Script execution time limits while protecting stored hashes.
 */
function nbHashPassword(password, salt) {
  var pepper = nbEnsureSigningSecret();
  var current = salt + '::' + String(password) + '::' + pepper;
  for (var i = 0; i < 250; i++) {
    current = nbSha256Hex(current + ':' + i);
  }
  return 'sha256$250$' + salt + '$' + current;
}

function nbVerifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  var parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'sha256') return false;
  var salt = parts[2];
  var candidate = nbHashPassword(password, salt);
  return nbConstantTimeEquals(candidate, storedHash);
}

/**
 * Creates an HMAC-signed stateless + revocable session token.
 */
function nbCreateSignedToken(payloadObj, ttlMinutes) {
  var secret = nbEnsureSigningSecret();
  var nowMs = Date.now();
  var expMs = nowMs + (ttlMinutes || NB_CONFIG.SESSION_TTL_HOURS * 60) * 60 * 1000;
  var body = Object.assign({}, payloadObj, {
    iat: nowMs,
    exp: expMs,
    jti: Utilities.getUuid().replace(/-/g, '').substring(0, 12)
  });
  var encoded = Utilities.base64EncodeWebSafe(JSON.stringify(body));
  var sig = nbHmacSha256Hex(encoded, secret);
  return encoded + '.' + sig;
}

function nbVerifySignedToken(token) {
  if (!token || typeof token !== 'string' || token.indexOf('.') === -1) return null;
  var parts = token.split('.');
  if (parts.length !== 2) return null;
  var encoded = parts[0];
  var providedSig = parts[1];
  var expectedSig = nbHmacSha256Hex(encoded, nbEnsureSigningSecret());
  if (!nbConstantTimeEquals(expectedSig, providedSig)) return null;

  try {
    var decodedBytes = Utilities.base64DecodeWebSafe(encoded);
    var jsonStr = Utilities.newBlob(decodedBytes).getDataAsString('UTF-8');
    var parsed = JSON.parse(jsonStr);
    if (!parsed || !parsed.exp || Date.now() > Number(parsed.exp)) {
      return null;
    }
    // Check revocation list in CacheService
    var cache = CacheService.getScriptCache();
    if (parsed.jti && cache.get('revoked_' + parsed.jti)) {
      return null;
    }
    return parsed;
  } catch (e) {
    return null;
  }
}

function nbRevokeToken(token) {
  var payload = nbVerifySignedToken(token);
  if (payload && payload.jti) {
    try {
      CacheService.getScriptCache().put('revoked_' + payload.jti, '1', 21600);
    } catch (e) {}
  }
}

/**
 * CacheService-backed per-action rate limiter.
 */
function nbCheckRateLimit(bucketKey, maxAttempts, windowSeconds) {
  try {
    var cache = CacheService.getScriptCache();
    var key = 'rl_' + nbSha256Hex(bucketKey).substring(0, 24);
    var raw = cache.get(key);
    var count = raw ? Number(raw) : 0;
    if (count >= maxAttempts) {
      return false;
    }
    cache.put(key, String(count + 1), Math.min(windowSeconds || 60, 21600));
    return true;
  } catch (e) {
    return true;
  }
}

/**
 * Appends an immutable audit trail entry into AuditLogs sheet.
 */
function nbLogAudit(actorEmail, actorRole, action, entityType, entityId, details) {
  try {
    nbAppendRow('AuditLogs', {
      log_id: nbGenerateId('LOG'),
      actor_email: actorEmail || 'system',
      actor_role: actorRole || 'system',
      action: action || 'unknown',
      entity_type: entityType || '',
      entity_id: entityId || '',
      details: typeof details === 'string' ? details : JSON.stringify(details || {}),
      created_at: nbNowIso()
    });
  } catch (e) {
    Logger.log('Audit log write skipped: ' + e);
  }
}
