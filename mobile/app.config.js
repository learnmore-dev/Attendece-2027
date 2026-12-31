/** @type {import('expo/config').ExpoConfig} */
module.exports = ({ config }) => {
  const base = require('./app.json').expo;
  const apiUrl = (process.env.EXPO_PUBLIC_API_URL || base.extra?.apiUrl || '').trim();

  return {
    ...base,
    owner: base.owner || 'altaf2016s-team',
    extra: {
      ...base.extra,
      apiUrl,
      eas: {
        projectId: base.extra?.eas?.projectId || '',
      },
    },
  };
};