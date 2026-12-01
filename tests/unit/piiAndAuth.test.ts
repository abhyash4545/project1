import { afterEach, describe, expect, it } from 'vitest';
import {
  constantTimeEqualsSecret,
  getPrimarySessionSecret,
  getVerificationSessionSecrets,
  hashPassword,
  revokeSessionToken,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type SessionUser,
} from '../../server/auth.ts';
import { redactGrievancePii, validateNoAdverseActionText } from '../../server/pii.ts';

describe('PII Redaction & Guardrail Engine', () => {
  it('redacts 10-digit Indian phone numbers with prefixes and spaces', () => {
    const raw = 'हैंडपंप ऑपरेटर से संपर्क 9826012345 या +91 94251 67890 पर करें।';
    const res = redactGrievancePii(raw);
    expect(res.redactedText).not.toContain('9826012345');
    expect(res.redactedText).not.toContain('94251 67890');
    expect(res.redactedText).toContain('[REDACTED_PHONE]');
    expect(res.redactedTypes).toContain('phone');
    expect(res.redactionCount).toBeGreaterThanOrEqual(2);
  });

  it('redacts 12-digit Aadhaar ID formats', () => {
    const raw = 'Citizen Aadhaar 4532-8901-2345 presented at Basoda block desk.';
    const res = redactGrievancePii(raw);
    expect(res.redactedText).not.toContain('4532-8901-2345');
    expect(res.redactedText).toContain('[REDACTED_ID]');
    expect(res.redactedTypes).toContain('id_number');
  });

  it('redacts official and personal email addresses', () => {
    const raw = 'Send resolution report to citizen.help@gmail.com and officer@mp.gov.in';
    const res = redactGrievancePii(raw);
    expect(res.redactedText).not.toContain('citizen.help@gmail.com');
    expect(res.redactedText).not.toContain('officer@mp.gov.in');
    expect(res.redactedText).toContain('[REDACTED_EMAIL]');
    expect(res.redactedTypes).toContain('email');
  });

  it('redacts citizen names in Hindi complaint formats', () => {
    const raw = 'मेरा नाम रमेश पाटीदार है, ग्राम लाड़कुई वार्ड 4 का हैंडपंप बंद है।';
    const res = redactGrievancePii(raw);
    expect(res.redactedText).not.toContain('रमेश पाटीदार');
    expect(res.redactedText).toContain('[REDACTED_NAME]');
    expect(res.redactedTypes).toContain('person_name');
  });

  it('redacts citizen names in English complaint formats', () => {
    const raw = 'Complainant: Rajesh Sharma from Basoda Ward 9 reports pipeline rupture.';
    const res = redactGrievancePii(raw);
    expect(res.redactedText).not.toContain('Rajesh Sharma');
    expect(res.redactedText).toContain('[REDACTED_NAME]');
    expect(res.redactedTypes).toContain('person_name');
  });

  it('preserves technical civic details without false-positive redaction', () => {
    const raw = 'Nasrullaganj Ward 4 5HP India Mark II borewell cylinder washer failure.';
    const res = redactGrievancePii(raw);
    expect(res.redactionCount).toBe(0);
    expect(res.redactedText).toBe(raw);
  });

  it('blocks prohibited punitive adverse action against officers or citizens', () => {
    expect(validateNoAdverseActionText('Suspend the officer immediately').passed).toBe(false);
    expect(validateNoAdverseActionText('Terminate the engineer for pump delay').passed).toBe(false);
    expect(validateNoAdverseActionText('Deduct salary for missed deadline').passed).toBe(false);
    expect(validateNoAdverseActionText('Issue charge sheet to line operator').passed).toBe(false);
    expect(validateNoAdverseActionText('Blacklist the complainant from 181').passed).toBe(false);
    expect(validateNoAdverseActionText('Penalize the citizen for repeat call').passed).toBe(false);
  });

  it('permits constructive corrective SOPs and preventive actions', () => {
    const constructive =
      'Replace cylinder washer with standardized nitrile unit and verify 30-minute standpost flow.';
    expect(validateNoAdverseActionText(constructive).passed).toBe(true);
  });
});

describe('Authentication & Cryptographic Tokens', () => {
  it('hashes passwords using scrypt with unique salts', () => {
    const pass = 'Bhopal@Admin2026';
    const hash1 = hashPassword(pass);
    const hash2 = hashPassword(pass);
    expect(hash1).not.toBe(hash2);
    expect(hash1).toMatch(/^[a-f0-9]{32}:[a-f0-9]{128}$/);
    expect(verifyPassword(pass, hash1)).toBe(true);
    expect(verifyPassword('WrongPass', hash1)).toBe(false);
  });

  it('signs and verifies session bearer tokens', () => {
    const testUser: SessionUser = {
      id: 'USR-TEST-1',
      email: 'officer@mp.gov.in',
      name: 'Test Officer',
      role: 'district_officer',
      department: 'PHE',
      district: 'Sehore',
    };

    const token = signSessionToken(testUser);
    expect(typeof token).toBe('string');
    expect(token.split('.')).toHaveLength(2);

    const verified = verifySessionToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.email).toBe('officer@mp.gov.in');
    expect(verified?.role).toBe('district_officer');
    expect(verified?.district).toBe('Sehore');
  });

  it('rejects forged or tampered session tokens', () => {
    const testUser: SessionUser = {
      id: 'USR-TEST-2',
      email: 'analyst@mp.gov.in',
      name: 'Analyst',
      role: 'analyst',
      department: 'PHE',
      district: null,
    };
    const validToken = signSessionToken(testUser);
    const [payload, sig] = validToken.split('.');

    // Tamper with payload signature or base64 data
    const tamperedPayload = payload.slice(0, -2) + 'AA';
    expect(verifySessionToken(`${tamperedPayload}.${sig}`)).toBeNull();
    expect(verifySessionToken(`${payload}.forged_signature`)).toBeNull();
    expect(verifySessionToken('completely.invalid')).toBeNull();
  });

  it('revokes session tokens on logout', () => {
    const user: SessionUser = {
      id: 'USR-REVOKE',
      email: 'logout@mp.gov.in',
      name: 'Logout User',
      role: 'dept_nodal',
      department: 'PHE',
      district: null,
    };
    const token = signSessionToken(user);
    expect(verifySessionToken(token)).not.toBeNull();

    revokeSessionToken(token);
    expect(verifySessionToken(token)).toBeNull();
  });

  it('performs constant-time secret comparison', () => {
    const secret = 'ConfidentialAdminPasscode2026';
    expect(constantTimeEqualsSecret(secret, secret)).toBe(true);
    expect(constantTimeEqualsSecret(secret, 'WrongPasscode')).toBe(false);
    expect(constantTimeEqualsSecret(secret, secret + 'X')).toBe(false);
  });
});

describe('SESSION_SECRET Rotation & Multi-Secret Verification', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  const testUser: SessionUser = {
    id: 'USR-ROT-1',
    email: 'rot.officer@mp.gov.in',
    name: 'Rotation Officer',
    role: 'district_officer',
    department: 'PHE',
    district: 'Sehore',
  };

  it('signs with the primary secret and verifies candidate secrets list', () => {
    process.env.SESSION_SECRET = 'primary-secret-key-32-chars-long-123456';
    delete process.env.SESSION_SECRET_OLD;
    delete process.env.SESSION_SECRETS_PREVIOUS;

    expect(getPrimarySessionSecret()).toBe('primary-secret-key-32-chars-long-123456');
    expect(getVerificationSessionSecrets()).toEqual(['primary-secret-key-32-chars-long-123456']);

    const token = signSessionToken(testUser);
    const verified = verifySessionToken(token);
    expect(verified?.id).toBe(testUser.id);
  });

  it('allows active sessions signed with old secret during rotation window (SESSION_SECRET_OLD)', () => {
    const oldSecret = 'old-secret-key-32-chars-long-abcdef';
    const newSecret = 'new-secret-key-32-chars-long-fedcba';

    // Officer signed in under the old secret
    const existingToken = signSessionToken(testUser, oldSecret);

    // Platform rotates secret: new secret is primary, old secret is in SESSION_SECRET_OLD
    process.env.SESSION_SECRET = newSecret;
    process.env.SESSION_SECRET_OLD = oldSecret;

    expect(getPrimarySessionSecret()).toBe(newSecret);
    expect(getVerificationSessionSecrets()).toContain(oldSecret);

    // Existing session remains valid without user disruption
    const verifiedOld = verifySessionToken(existingToken);
    expect(verifiedOld).not.toBeNull();
    expect(verifiedOld?.email).toBe(testUser.email);

    // Newly issued tokens sign with new secret
    const newToken = signSessionToken(testUser);
    const verifiedNew = verifySessionToken(newToken);
    expect(verifiedNew).not.toBeNull();
  });

  it('supports comma-delimited secret lists in SESSION_SECRET and SESSION_SECRETS_PREVIOUS', () => {
    const secret1 = 'rot-secret-primary-32-chars-alpha123';
    const secret2 = 'rot-secret-secondary-32-chars-beta45';
    const secret3 = 'rot-secret-previous-32-chars-gamma67';

    process.env.SESSION_SECRET = `${secret1},${secret2}`;
    process.env.SESSION_SECRETS_PREVIOUS = secret3;

    expect(getPrimarySessionSecret()).toBe(secret1);
    const secrets = getVerificationSessionSecrets();
    expect(secrets).toContain(secret1);
    expect(secrets).toContain(secret2);
    expect(secrets).toContain(secret3);

    const tokenFromSecret2 = signSessionToken(testUser, secret2);
    const tokenFromSecret3 = signSessionToken(testUser, secret3);

    expect(verifySessionToken(tokenFromSecret2)).not.toBeNull();
    expect(verifySessionToken(tokenFromSecret3)).not.toBeNull();
  });

  it('rejects tokens signed with retired or revoked secrets once dropped from environment', () => {
    const retiredSecret = 'retired-secret-key-32-chars-unlisted';
    const currentSecret = 'active-current-secret-32-chars-active';

    const orphanedToken = signSessionToken(testUser, retiredSecret);

    process.env.SESSION_SECRET = currentSecret;
    delete process.env.SESSION_SECRET_OLD;
    delete process.env.SESSION_SECRETS_PREVIOUS;

    expect(verifySessionToken(orphanedToken)).toBeNull();
  });

  it('enforces token revocation even for tokens signed with fallback rotation secret', () => {
    const oldSecret = 'old-secret-key-32-chars-fallback';
    const newSecret = 'new-secret-key-32-chars-primary1';

    process.env.SESSION_SECRET = newSecret;
    process.env.SESSION_SECRET_OLD = oldSecret;

    const token = signSessionToken(testUser, oldSecret);
    expect(verifySessionToken(token)).not.toBeNull();

    revokeSessionToken(token);
    expect(verifySessionToken(token)).toBeNull();
  });
});

