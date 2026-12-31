/** @type {import('expo/config').ExpoConfig} */
module.exports = ({ config }) => {
  const base = require('./app.json').expo;
  const apiUrl = (process.env.EXPO_PUBLIC_API_URL || base.extra?.apiUrl || '').trim();

  return {
    ...base,
    extra: {
      ...base.extra,
      apiUrl,
      eas: base.extra?.eas?.projectId
        ? { projectId: base.extra.eas.projectId }
        : undefined,
    },
  };
};