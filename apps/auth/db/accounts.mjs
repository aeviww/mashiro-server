export async function lockProfile(db, accountId) {
  await db.query("SELECT id FROM mashiro_auth.accounts WHERE id = $1 FOR NO KEY UPDATE", [accountId]);
}

export async function selectPrimary(db, accountId, identityId) {
  const result = await db.query(`
    UPDATE mashiro_auth.accounts AS profile SET primary_identity_id = identity.id
    FROM mashiro_auth.accounts AS identity
    WHERE profile.id = $1 AND identity.id::text = $2 AND identity.subject IS NOT NULL
      AND (identity.id = profile.id OR identity.owner_id = profile.id)
  `, [accountId, identityId]);
  return result.rowCount > 0;
}

async function canRemoveMethod(db, accountId) {
  const { rows } = await db.query(`
    SELECT
      (SELECT count(*) FROM mashiro_auth.accounts
        WHERE (id = $1 OR owner_id = $1) AND subject IS NOT NULL)
      + (SELECT count(*) FROM mashiro_auth.passkeys WHERE account_id = $1) > 1 AS allowed
  `, [accountId]);
  return rows[0].allowed;
}

export async function unlinkAccount(db, accountId, identityId) {
  const { rows: [identity] } = await db.query(`
    SELECT id, provider FROM mashiro_auth.accounts WHERE id::text = $2 AND subject IS NOT NULL
      AND (id = $1 OR owner_id = $1)
  `, [accountId, identityId]);
  if (!identity) return 404;
  if (!await canRemoveMethod(db, accountId)) return 409;

  // Only legacy app keys depend on Yandex identity; new keys explicitly pair to this site profile.
  if (identity.provider === "yandex") {
    await db.query("DELETE FROM mashiro_auth.app_tokens WHERE account_id = $1 AND login_token_hash IS NULL", [accountId]);
  }
  if (identity.id === accountId) {
    await db.query(`
      UPDATE mashiro_auth.accounts SET subject = NULL, name = 'Профиль', avatar_url = NULL,
        primary_identity_id = nullif(primary_identity_id, id)
      WHERE id = $1
    `, [accountId]);
  } else {
    await db.query("DELETE FROM mashiro_auth.accounts WHERE id = $1", [identity.id]);
  }
  return 204;
}

export async function removePasskey(db, accountId, keyId) {
  const { rowCount } = await db.query(
    "SELECT 1 FROM mashiro_auth.passkeys WHERE account_id = $1 AND id = $2", [accountId, keyId],
  );
  if (!rowCount) return 204;
  if (!await canRemoveMethod(db, accountId)) return 409;
  await db.query("DELETE FROM mashiro_auth.passkeys WHERE account_id = $1 AND id = $2", [accountId, keyId]);
  return 204;
}
