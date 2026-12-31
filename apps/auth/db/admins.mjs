// The handle is only used once, to find the first administrator. After that the right belongs
// to the account: handles can be changed and taken by somebody else.
export async function claimAdmin(db, handle) {
  await db.query(`INSERT INTO mashiro_auth.admins (account_id)
    SELECT account_id FROM mashiro_auth.profiles
    WHERE handle = $1 AND NOT EXISTS (SELECT 1 FROM mashiro_auth.admins)`, [handle]);
}

export async function isAdmin(db, accountId) {
  const { rowCount } = await db.query("SELECT 1 FROM mashiro_auth.admins WHERE account_id = $1", [accountId]);
  return rowCount > 0;
}
