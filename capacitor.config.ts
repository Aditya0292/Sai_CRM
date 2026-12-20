import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.rushi.crm',
  appName: 'Rushi CRM',
  webDir: 'dist',
  server: {
    url: 'https://sai-crm-rxxl.vercel.app',
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    backgroundColor: '#efede8',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
