const { reply, isAuthorised, unauthorised } = require('../lib/guard.cjs');

exports.handler = async (event) => {
  if (!isAuthorised(event)) return unauthorised();

  const appToken = process.env.AKAHU_APP_TOKEN;
  const userToken = process.env.AKAHU_USER_TOKEN;

  const strip = (a) => ({
    id: a._id,
    name: a.name,
    balance: a.balance?.current,
    type: a.type,
    connection: a.connection?.name,
    status: a.status || null,
    refreshed: a.refreshed?.balance || null,
    // The id this account had before its bank moved to official open banking.
    ...(a._migrated ? { migratedFrom: a._migrated } : {}),
  });

  try {
    const response = await fetch('https://api.akahu.io/v1/accounts', {
      headers: {
        'Authorization': `Bearer ${userToken}`,
        'X-Akahu-ID': appToken,
      }
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 429 || data.status === 429) {
      return reply(429, { error: 'rate_limited', message: data.message || 'Rate limited' });
    }
    if (!response.ok || data.success === false || !Array.isArray(data.items)) {
      return reply(502, { error: 'akahu_error', message: data.message || 'Akahu error' });
    }
    return reply(200, { items: data.items.map(strip) });
  } catch (err) {
    return reply(502, { error: 'akahu_error', message: 'Could not reach Akahu' });
  }
};
