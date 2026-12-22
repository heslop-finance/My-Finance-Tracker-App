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
  });

  try {
    const response = await fetch('https://api.akahu.io/v1/accounts', {
      headers: {
        'Authorization': `Bearer ${userToken}`,
        'X-Akahu-ID': appToken,
      }
    });
    const data = await response.json();
    return reply(200, { items: (data.items || []).map(strip) });
  } catch (err) {
    return reply(500, { error: err.message });
  }
};
