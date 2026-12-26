import type { ConfigContext, ExpoConfig } from 'expo/config';

/** The app is described in app.json. This only adds the folder a web build is served from, such as /DayLog. */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  experiments: { ...config.experiments, baseUrl: process.env.WEB_BASE_PATH ?? '' },
});
