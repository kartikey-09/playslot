export type Config = {
  databaseUrl: string;
  port: number;
  production: boolean;
  cookieSecure: boolean;
  trustProxy: number;
  admin: { email: string; password: string } | null;
  seedDemo: boolean;
  webDist: string | null;
  rateLimit: boolean;
  queryTimeoutMs: number;
};

export function loadConfig(env: Record<string, string | undefined>): Config {
  const problems: string[] = [];
  // Compose passes unset variables as empty strings.
  const read = (name: string) => env[name]?.trim() || undefined;

  const flag = (name: string, fallback: boolean) => {
    const value = read(name);
    if (value === undefined) return fallback;
    if (value !== 'true' && value !== 'false') problems.push(`${name} must be true or false`);
    return value === 'true';
  };
  const integer = (name: string, fallback: number, max: number) => {
    const value = read(name);
    if (value === undefined) return fallback;
    if (!/^\d+$/.test(value) || Number(value) > max) problems.push(`${name} must be a whole number from 0 to ${max}`);
    return Number(value);
  };

  const nodeEnv = read('NODE_ENV') ?? 'development';
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    problems.push('NODE_ENV must be development, test or production');
  }
  const production = nodeEnv === 'production';

  const databaseUrl = read('DATABASE_URL') ?? '';
  if (!/^postgres(ql)?:\/\//.test(databaseUrl)) {
    problems.push('DATABASE_URL is required and must start with postgres:// or postgresql://');
  }

  const email = read('ADMIN_EMAIL')?.toLowerCase();
  const password = env.ADMIN_PASSWORD || undefined;
  if (production && !(email && password)) {
    problems.push('ADMIN_EMAIL and ADMIN_PASSWORD are required in production');
  } else if (!email !== !password) {
    problems.push('ADMIN_EMAIL and ADMIN_PASSWORD must be set together');
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push('ADMIN_EMAIL must be an email address');
  if (production && password && password.length < 12) {
    problems.push('ADMIN_PASSWORD must be at least 12 characters in production');
  }
  if (password && password.length > 128) problems.push('ADMIN_PASSWORD must be at most 128 characters');

  const config: Config = {
    databaseUrl,
    port: integer('PORT', 3000, 65535),
    production,
    cookieSecure: flag('COOKIE_SECURE', production),
    trustProxy: integer('TRUST_PROXY', 0, 10),
    admin: email && password ? { email, password } : null,
    seedDemo: flag('SEED_DEMO', false),
    webDist: read('WEB_DIST') ?? null,
    rateLimit: production || read('RATE_LIMIT') !== 'off',
    queryTimeoutMs: 15_000,
  };
  if (problems.length > 0) throw new Error(`Invalid configuration:\n- ${problems.join('\n- ')}`);
  return config;
}
