import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from './auth';
import {
  bankAccountInput,
  type BankAccount,
  type DocumentBankAccount,
} from '../shared/bank-accounts';

function fail(status: 404 | 409 | 422, message: string): never {
  throw new HTTPException(status, { message });
}
type BankRow = {
  id: string;
  bank_name: string;
  account_name: string;
  account_name_en: string;
  account_number: string;
  swift_code: string;
  is_default: number;
  active: number;
  sort_order: number;
  usage_count?: number;
};
const toAccount = (row: BankRow): BankAccount => ({
  id: row.id,
  bankName: row.bank_name,
  accountName: row.account_name,
  accountNameEn: row.account_name_en,
  accountNumber: row.account_number,
  swiftCode: row.swift_code ?? '',
  isDefault: !!row.is_default,
  active: !!row.active,
  sortOrder: row.sort_order,
  usageCount: row.usage_count ?? 0,
});
const toDocumentAccount = (row: BankRow): DocumentBankAccount => ({
  id: row.id,
  bankName: row.bank_name,
  accountName: row.account_name,
  accountNameEn: row.account_name_en,
  accountNumber: row.account_number,
  swiftCode: row.swift_code ?? '',
});

/**
 * The account printed on a document: the one chosen for it (even if it was
 * deactivated later, so old documents do not change), else the default account.
 */
export async function resolveBankAccount(
  database: D1Database,
  accountId: string | null | undefined,
): Promise<DocumentBankAccount | null> {
  const chosen = accountId
    ? await database
        .prepare('SELECT * FROM bank_accounts WHERE id=?')
        .bind(accountId)
        .first<BankRow>()
    : null;
  if (chosen) return toDocumentAccount(chosen);
  const fallback = await database
    .prepare('SELECT * FROM bank_accounts WHERE is_default=1 AND active=1')
    .first<BankRow>();
  return fallback ? toDocumentAccount(fallback) : null;
}

/** The id to store on a document: the chosen account, else the current default (or null if none). */
export async function pinnedBankAccountId(database: D1Database, accountId: string | null) {
  return (await resolveBankAccount(database, accountId))?.id ?? null;
}

/** Overlays the bank fields of a document's company block with the resolved account. */
export function withBankAccount<
  T extends { bankDetails: string; bankDetailsEn: string; bankAccountNumber: string },
>(company: T, account: DocumentBankAccount | null): T & { bankName: string; swiftCode: string } {
  if (!account) return { ...company, bankName: '', swiftCode: '' };
  return {
    ...company,
    bankName: account.bankName,
    bankDetails: account.accountName,
    bankDetailsEn: account.accountNameEn,
    bankAccountNumber: account.accountNumber,
    swiftCode: account.swiftCode,
  };
}

/**
 * Checks an account chosen on a document. A document may keep an account that
 * has since been deactivated (`current`), but cannot newly pick one.
 */
export async function assertBankAccountChoice(
  database: D1Database,
  accountId: string | null,
  current: string | null = null,
) {
  if (!accountId || accountId === current) return;
  const row = await database
    .prepare('SELECT active FROM bank_accounts WHERE id=?')
    .bind(accountId)
    .first<{ active: number }>();
  if (!row) fail(422, 'Choose a bank account from Settings.');
  if (!row.active) fail(422, 'That bank account is turned off.');
}

export const bankAccountRoutes = new Hono<AppEnv>();

const listSql =
  'SELECT b.*,(SELECT COUNT(*) FROM quotations q WHERE q.bank_account_id=b.id)+(SELECT COUNT(*) FROM invoices i WHERE i.bank_account_id=b.id) AS usage_count FROM bank_accounts b';

bankAccountRoutes.get('/', async (c) => {
  const rows = await c.env.DB.prepare(
    `${listSql} ORDER BY b.active DESC,b.sort_order,b.created_at,b.id`,
  ).all<BankRow>();
  return c.json(rows.results.map(toAccount));
});
bankAccountRoutes.post('/', async (c) => {
  const input = bankAccountInput.parse(await c.req.json());
  const now = new Date().toISOString();
  const accountId = crypto.randomUUID();
  const existing = await c.env.DB.prepare(
    'SELECT COUNT(*) AS total,COALESCE(MAX(sort_order),-1) AS top FROM bank_accounts',
  ).first<{ total: number; top: number }>();
  // The first account is always the default.
  const makeDefault = input.isDefault || !existing?.total;
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE bank_accounts SET is_default=0 WHERE is_default=1 AND ?=1').bind(
      makeDefault ? 1 : 0,
    ),
    c.env.DB.prepare(
      'INSERT INTO bank_accounts(id,bank_name,account_name,account_name_en,account_number,swift_code,is_default,active,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    ).bind(
      accountId,
      input.bankName,
      input.accountName,
      input.accountNameEn,
      input.accountNumber,
      input.swiftCode,
      makeDefault ? 1 : 0,
      makeDefault ? 1 : input.active ? 1 : 0,
      (existing?.top ?? -1) + 1,
      now,
      now,
    ),
  ]);
  const row = await c.env.DB.prepare(`${listSql} WHERE b.id=?`).bind(accountId).first<BankRow>();
  return c.json(toAccount(row as BankRow), 201);
});
bankAccountRoutes.patch('/:id', async (c) => {
  const accountId = c.req.param('id');
  const input = bankAccountInput.parse(await c.req.json());
  const row = await c.env.DB.prepare('SELECT * FROM bank_accounts WHERE id=?')
    .bind(accountId)
    .first<BankRow>();
  if (!row) fail(404, 'Bank account not found.');
  if (row.is_default && !input.isDefault)
    fail(409, 'Make another account the default before changing this one.');
  if (row.is_default && !input.active)
    fail(409, 'Make another account the default before turning this one off.');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE bank_accounts SET is_default=0 WHERE is_default=1 AND id<>? AND ?=1').bind(
      accountId,
      input.isDefault ? 1 : 0,
    ),
    c.env.DB.prepare(
      'UPDATE bank_accounts SET bank_name=?,account_name=?,account_name_en=?,account_number=?,swift_code=?,is_default=?,active=?,updated_at=? WHERE id=?',
    ).bind(
      input.bankName,
      input.accountName,
      input.accountNameEn,
      input.accountNumber,
      input.swiftCode,
      input.isDefault ? 1 : 0,
      input.active ? 1 : 0,
      new Date().toISOString(),
      accountId,
    ),
  ]);
  const saved = await c.env.DB.prepare(`${listSql} WHERE b.id=?`).bind(accountId).first<BankRow>();
  return c.json(toAccount(saved as BankRow));
});
bankAccountRoutes.delete('/:id', async (c) => {
  const accountId = c.req.param('id');
  const row = await c.env.DB.prepare(`${listSql} WHERE b.id=?`).bind(accountId).first<BankRow>();
  if (!row) fail(404, 'Bank account not found.');
  if (row.usage_count)
    fail(409, 'Quotations or invoices use this account. Turn it off instead of deleting it.');
  if (row.is_default) {
    const others = await c.env.DB.prepare('SELECT COUNT(*) AS total FROM bank_accounts WHERE id<>?')
      .bind(accountId)
      .first<{ total: number }>();
    if (others?.total) fail(409, 'Make another account the default before deleting this one.');
  }
  await c.env.DB.prepare('DELETE FROM bank_accounts WHERE id=?').bind(accountId).run();
  return c.json({ ok: true });
});
