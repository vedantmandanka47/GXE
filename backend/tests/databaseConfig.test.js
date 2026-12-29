describe('database selection', () => {
  const original = process.env;
  beforeEach(() => {
    jest.resetModules();
    process.env = {
      ...original,
      NODE_ENV: 'production',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_PROJECT_REF: 'example',
      POSTGRES_PRISMA_URL: 'postgresql://localhost:6543/managed',
      DATABASE_URL: 'postgresql://localhost:5432/local'
    };
  });
  afterEach(() => { process.env = original; });

  test('production uses the managed URL even with a malformed manual URL', () => {
    process.env.DATABASE_URL = 'postgresql://localhost:invalid/local';
    expect(require('../src/config/env').env.DATABASE_URL).toBe(process.env.POSTGRES_PRISMA_URL);
  });
  test('manual configuration remains supported', () => {
    process.env.POSTGRES_PRISMA_URL = '';
    expect(require('../src/config/env').env.DATABASE_URL).toBe(process.env.DATABASE_URL);
  });
  test('tests stay on the explicitly selected database', () => {
    process.env.NODE_ENV = 'test';
    expect(require('../src/config/env').env.DATABASE_URL).toBe(process.env.DATABASE_URL);
  });
  test('mismatched projects fail before connecting', () => {
    process.env.SUPABASE_PROJECT_REF = 'other';
    expect(() => require('../src/config/env')).toThrow('same project');
  });
});
