/**
 * Test helper (excluded from the build, tsconfig.build.json): stands in for
 * `repo.createQueryBuilder().update(User).set({...}).where('id = :id', { id }).returning(...).execute()`
 * as used by auth/session.ts bumpTokenVersion, on an in-memory row. A function value (raw SQL such as
 * `token_version + 1`) is applied as "+ 1".
 */
export function fakeUsersQueryBuilder(find: (id: string) => Record<string, any> | null | undefined) {
  return jest.fn(() => {
    let values: Record<string, unknown> = {};
    let id = '';
    const chain = {
      update: () => chain,
      set: (v: Record<string, unknown>) => ((values = v), chain),
      where: (_sql: string, params: { id: string }) => ((id = params.id), chain),
      returning: () => chain,
      execute: async () => {
        const row = find(id);
        if (!row) return { raw: [], affected: 0 };
        for (const [k, v] of Object.entries(values)) row[k] = typeof v === 'function' ? (row[k] ?? 0) + 1 : v;
        return { raw: [{ token_version: row.tokenVersion }], affected: 1 };
      },
    };
    return chain;
  });
}
