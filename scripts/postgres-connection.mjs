export function postgresConnectionOptions(connectionString) {
  const url = new URL(connectionString);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const localPlaintext = loopback && url.searchParams.get('sslmode') === 'disable';

  // node-postgres can replace an explicit ssl object when URL TLS options are present.
  for (const name of ['sslmode', 'ssl', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat']) {
    url.searchParams.delete(name);
  }
  return {
    connectionString: url.toString(),
    ssl: localPlaintext ? false : { rejectUnauthorized: true },
  };
}
