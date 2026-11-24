/**
 * NotesBazaar – Custom Authentication & Session Management (Authentication.gs)
 * Zero-Firebase custom auth with salted stretched SHA-256 passwords,
 * expiring signed tokens, email verification, and password reset tokens.
 */

function nbIsAdminEmail(email) {
  var clean = nbSanitizeEmail(email);
  if (!clean) return false;
  if (NB_CONFIG.DEFAULT_FOUNDER_ADMINS.indexOf(clean) !== -1) return true;
  var row = nbFindRow('Admins', function(r) {
    return String(r.email || '').toLowerCase() === clean && nbToBoolean(r.is_active);
  });
  return Boolean(row);
}

function nbSerializeUser(userRow) {
  if (!userRow) return null;
  var entitlements = nbReadAllRows('Entitlements').filter(function(e) {
    return String(e.user_email || '').toLowerCase() === String(userRow.email || '').toLowerCase() &&
      String(e.status || '') === 'active';
  });
  var purchasedNotes = [];
  for (var i = 0; i < entitlements.length; i++) {
    var pid = String(entitlements[i].product_id || '');
    if (pid && purchasedNotes.indexOf(pid) === -1) {
      purchasedNotes.push(pid);
    }
  }
  var isAdmin = nbIsAdminEmail(userRow.email) || String(userRow.role || '') === 'admin';
  return {
    uid: String(userRow.user_id),
    email: String(userRow.email),
    displayName: String(userRow.display_name || 'Aspirant'),
    role: isAdmin ? 'admin' : 'user',
    status: String(userRow.status || 'active'),
    emailVerified: nbToBoolean(userRow.email_verified),
    purchasedNotes: purchasedNotes,
    membershipType: String(userRow.membership_type || 'none'),
    membershipExpiry: userRow.membership_expiry ? Number(userRow.membership_expiry) : undefined,
    referralCode: String(userRow.referral_code || ''),
    phone: String(userRow.phone || ''),
    createdAt: String(userRow.created_at || '')
  };
}

function nbAuthenticateRequest(token) {
  var decoded = nbVerifySignedToken(token);
  if (!decoded || !decoded.uid || !decoded.email) return null;
  var userRow = nbFindRow('Users', function(r) {
    return String(r.user_id) === String(decoded.uid) &&
      String(r.email).toLowerCase() === String(decoded.email).toLowerCase();
  });
  if (!userRow || String(userRow.status) === 'suspended') return null;
  return userRow;
}

function nbRequireAuth(token) {
  var userRow = nbAuthenticateRequest(token);
  if (!userRow) {
    throw new Error('Authentication required. Please sign in to continue.');
  }
  return userRow;
}

function nbRequireAdmin(token) {
  var userRow = nbRequireAuth(token);
  var isAdmin = nbIsAdminEmail(userRow.email) || String(userRow.role) === 'admin';
  if (!isAdmin) {
    nbLogAudit(userRow.email, 'user', 'ADMIN_ACCESS_DENIED', 'Admin', userRow.user_id, 'Unauthorized admin call');
    throw new Error('Administrator privileges required.');
  }
  return userRow;
}

function nbHandleRegister(payload) {
  var email = nbSanitizeEmail(payload.email);
  var password = String(payload.password || '');
  var displayName = nbSanitizeString(payload.displayName || payload.name || '', 80);

  if (!email) throw new Error('Please enter a valid email address.');
  if (!nbCheckRateLimit('register:' + email, 10, 300)) {
    throw new Error('Too many registration attempts. Please try again in a few minutes.');
  }
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }
  if (!displayName) {
    displayName = email.split('@')[0];
  }

  var existing = nbFindRow('Users', function(r) {
    return String(r.email || '').toLowerCase() === email;
  });
  if (existing) {
    throw new Error('An account with this email already exists. Please sign in instead.');
  }

  var userId = nbGenerateId('USR');
  var salt = nbGenerateSalt();
  var passwordHash = nbHashPassword(password, salt);
  var verificationToken = Utilities.getUuid().replace(/-/g, '');
  var verificationExpires = new Date(Date.now() + NB_CONFIG.TOKEN_TTL_MINUTES * 60 * 1000).toISOString();
  var role = nbIsAdminEmail(email) ? 'admin' : 'user';
  var now = nbNowIso();

  var newUser = nbAppendRow('Users', {
    user_id: userId,
    email: email,
    display_name: displayName,
    password_hash: passwordHash,
    role: role,
    status: 'active',
    email_verified: false,
    verification_token: verificationToken,
    verification_expires_at: verificationExpires,
    reset_token: '',
    reset_expires_at: '',
    membership_type: 'none',
    membership_expiry: '',
    referral_code: 'NB-' + userId.slice(-6),
    phone: nbSanitizeString(payload.phone || '', 20),
    created_at: now,
    updated_at: now,
    last_login_at: now
  });

  var sessionToken = nbCreateSignedToken({ uid: userId, email: email, role: role });

  try {
    nbSendWelcomeEmail(email, displayName, verificationToken);
  } catch (e) {
    Logger.log('Welcome email warning: ' + e);
  }

  nbLogAudit(email, role, 'USER_REGISTER', 'User', userId, 'Account created');

  return {
    token: sessionToken,
    user: nbSerializeUser(newUser)
  };
}

function nbHandleLogin(payload) {
  var email = nbSanitizeEmail(payload.email);
  var password = String(payload.password || '');
  var requireAdminRole = Boolean(payload.requireAdmin);

  if (!email || !password) {
    throw new Error('Email and password are required.');
  }
  if (!nbCheckRateLimit('login:' + email, 10, 300)) {
    throw new Error('Too many login attempts. Please wait 5 minutes before trying again.');
  }

  var userRow = nbFindRow('Users', function(r) {
    return String(r.email || '').toLowerCase() === email;
  });

  if (!userRow || !nbVerifyPassword(password, String(userRow.password_hash || ''))) {
    nbLogAudit(email, 'anonymous', 'LOGIN_FAILED', 'User', email, 'Invalid credentials');
    throw new Error('Invalid email or password.');
  }

  if (String(userRow.status || 'active') === 'suspended') {
    throw new Error('This account has been suspended. Please contact NotesBazaar support.');
  }

  var isAdmin = nbIsAdminEmail(email) || String(userRow.role) === 'admin';
  if (requireAdminRole && !isAdmin) {
    nbLogAudit(email, 'user', 'ADMIN_LOGIN_DENIED', 'Admin', userRow.user_id, 'Non-admin attempted admin login');
    throw new Error('This account does not have administrator privileges.');
  }

  var now = nbNowIso();
  nbUpdateRowByIndex('Users', userRow._rowIndex, {
    last_login_at: now,
    updated_at: now,
    role: isAdmin ? 'admin' : 'user'
  });

  var token = nbCreateSignedToken({
    uid: String(userRow.user_id),
    email: email,
    role: isAdmin ? 'admin' : 'user'
  });

  nbLogAudit(email, isAdmin ? 'admin' : 'user', requireAdminRole ? 'ADMIN_LOGIN' : 'USER_LOGIN', 'User', userRow.user_id, 'Authenticated');

  userRow.role = isAdmin ? 'admin' : 'user';
  return {
    token: token,
    user: nbSerializeUser(userRow)
  };
}

function nbHandleLogout(token) {
  if (token) {
    nbRevokeToken(token);
  }
  return { loggedOut: true };
}

function nbHandleVerifyEmail(payload) {
  var tokenStr = nbSanitizeString(payload.verificationToken || payload.token || '', 128);
  if (!tokenStr) throw new Error('Verification token is required.');

  var userRow = nbFindRow('Users', function(r) {
    return String(r.verification_token || '') === tokenStr;
  });
  if (!userRow) throw new Error('Invalid or already used verification token.');

  if (userRow.verification_expires_at && new Date(userRow.verification_expires_at).getTime() < Date.now()) {
    throw new Error('Verification link has expired. Please request a new one.');
  }

  nbUpdateRowByIndex('Users', userRow._rowIndex, {
    email_verified: true,
    verification_token: '',
    verification_expires_at: '',
    updated_at: nbNowIso()
  });

  return { verified: true, email: userRow.email };
}

function nbHandleRequestPasswordReset(payload) {
  var email = nbSanitizeEmail(payload.email);
  if (!email) throw new Error('Please enter a valid email address.');
  if (!nbCheckRateLimit('pwreset:' + email, 5, 600)) {
    throw new Error('Too many password reset requests. Please try again later.');
  }

  var userRow = nbFindRow('Users', function(r) {
    return String(r.email || '').toLowerCase() === email;
  });

  // Always return neutral message to prevent email enumeration
  if (userRow) {
    var resetToken = Utilities.getUuid().replace(/-/g, '').substring(0, 12).toUpperCase();
    var expiresAt = new Date(Date.now() + NB_CONFIG.TOKEN_TTL_MINUTES * 60 * 1000).toISOString();
    nbUpdateRowByIndex('Users', userRow._rowIndex, {
      reset_token: resetToken,
      reset_expires_at: expiresAt,
      updated_at: nbNowIso()
    });
    try {
      nbSendPasswordResetEmail(email, userRow.display_name || 'Aspirant', resetToken);
    } catch (e) {
      Logger.log('Password reset email error: ' + e);
    }
    nbLogAudit(email, userRow.role || 'user', 'PASSWORD_RESET_REQUESTED', 'User', userRow.user_id, 'Token issued');
  }

  return {
    requested: true,
    message: 'If an account matches this email, a reset token has been sent.'
  };
}

function nbHandleResetPassword(payload) {
  var email = nbSanitizeEmail(payload.email);
  var resetToken = nbSanitizeString(payload.resetToken || payload.token || '', 64);
  var newPassword = String(payload.newPassword || '');

  if (!email || !resetToken) throw new Error('Email and reset token are required.');
  if (newPassword.length < 8) throw new Error('New password must be at least 8 characters long.');

  var userRow = nbFindRow('Users', function(r) {
    return String(r.email || '').toLowerCase() === email &&
      nbConstantTimeEquals(String(r.reset_token || ''), resetToken);
  });

  if (!userRow) throw new Error('Invalid or expired password reset token.');
  if (userRow.reset_expires_at && new Date(userRow.reset_expires_at).getTime() < Date.now()) {
    throw new Error('Password reset token has expired. Please request a new one.');
  }

  var salt = nbGenerateSalt();
  var newHash = nbHashPassword(newPassword, salt);
  nbUpdateRowByIndex('Users', userRow._rowIndex, {
    password_hash: newHash,
    reset_token: '',
    reset_expires_at: '',
    updated_at: nbNowIso()
  });

  nbLogAudit(email, userRow.role || 'user', 'PASSWORD_RESET_COMPLETED', 'User', userRow.user_id, 'Password updated');
  return { reset: true };
}

function nbHandleUpdateProfile(token, payload) {
  var userRow = nbRequireAuth(token);
  var displayName = nbSanitizeString(payload.displayName || userRow.display_name, 80);
  var phone = nbSanitizeString(payload.phone || userRow.phone || '', 20);
  var patch = {
    display_name: displayName || userRow.display_name,
    phone: phone,
    updated_at: nbNowIso()
  };

  if (payload.currentPassword && payload.newPassword) {
    if (!nbVerifyPassword(String(payload.currentPassword), String(userRow.password_hash || ''))) {
      throw new Error('Current password is incorrect.');
    }
    if (String(payload.newPassword).length < 8) {
      throw new Error('New password must be at least 8 characters long.');
    }
    patch.password_hash = nbHashPassword(String(payload.newPassword), nbGenerateSalt());
  }

  nbUpdateRowByIndex('Users', userRow._rowIndex, patch);
  var updatedRow = Object.assign({}, userRow, patch);
  return { user: nbSerializeUser(updatedRow) };
}
