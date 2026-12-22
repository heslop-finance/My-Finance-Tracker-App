const { reply, isAuthorised, unauthorised } = require('../lib/guard.cjs');

exports.handler = async (event) => {
  if (!isAuthorised(event)) return unauthorised();

  const appToken = process.env.AKAHU_APP_TOKEN;
  const userToken = process.env.AKAHU_USER_TOKEN;
  const start = event.queryStringParameters?.start || null;

  const fetchPage = async (cursor) => {
    const params = new URLSearchParams();
    if (cursor) params.set('cursor', cursor);
    if (start) params.set('start', start);
    const url = `https://api.akahu.io/v1/transactions?${params.toString()}`;
    const res = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${userToken}`,
        'X-Akahu-ID': appToken,
      }
    });
    const data = await res.json().catch(() => ({}));
    return res.ok ? data : { ...data, success: false, status: res.status };
  };

  try {
    let allItems = [];
    let cursor = null;
    do {
      const data = await fetchPage(cursor);
      if (!data.success || !Array.isArray(data.items)) {
        if (data.status === 429) {
          return reply(429, { error: 'rate_limited', message: data.message || 'Rate limited' });
        }
        return reply(502, { error: 'akahu_error', message: data.message || 'Akahu error' });
      }
      allItems = allItems.concat(data.items);
      cursor = data.cursor?.next || null;
    } while (cursor);

    const stripped = allItems.map(t => ({
      id: t._id,
      account: t._account,
      date: t.date.slice(0, 10),
      timestamp: t.date,
      amount: t.amount,
      merchant: t.merchant?.name || null,
      description: t.description,
      akahuCategory: t.category?.groups?.personal_finance?.name || null,
      type: t.type || null,
      ...(t._migrated ? { migratedFrom: t._migrated } : {})
    }));

    return reply(200, { items: stripped });
  } catch (err) {
    return reply(502, { error: 'akahu_error', message: 'Could not reach Akahu' });
  }
};
