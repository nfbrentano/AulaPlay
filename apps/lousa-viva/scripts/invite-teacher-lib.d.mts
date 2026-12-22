export declare const DEFAULT_PROD_ORIGIN: string;

export declare function isValidInviteEmail(email: string): boolean;

export declare function buildCompleteSignupLinkUrl(origin?: string): string;

export declare function generateEphemeralPassword(): string;

export declare function parseDotEnvText(
  content: string,
): Record<string, string>;

export declare function loadFirebaseConfigFromEnv(
  appDir: string,
  env?: Record<string, string | undefined>,
): {
  env: Record<string, string | undefined>;
  firebaseConfig: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
  };
  isConfigured: boolean;
};

export declare function parseInviteCliArgs(
  argv: string[],
  env?: Record<string, string | undefined>,
):
  | { help: true }
  | {
      help: false;
      email: string;
      continueUrl: string;
      emulator: boolean;
      resend: boolean;
      dryRun: boolean;
    };
