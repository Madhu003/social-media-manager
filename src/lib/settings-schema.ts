// Shared (client + server) description of the settings each section holds.

export interface InstagramSettings {
  enabled: boolean;
  accessToken: string;
  igUserId: string;
  apiBase: string;
}
export interface TwitterSettings {
  enabled: boolean;
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  accessSecret: string;
}
export interface LinkedInSettings {
  enabled: boolean;
  accessToken: string;
  authorUrn: string;
  apiVersion: string;
}
export interface GeminiSettings {
  apiKey: string;
  textModel: string;
  imageModel: string;
  videoModel: string;
}
export interface GeneralSettings {
  publicBaseUrl: string;
  blobToken: string;
  autoSyncHours: number;
}

export interface AppSettings {
  instagram: InstagramSettings;
  twitter: TwitterSettings;
  linkedin: LinkedInSettings;
  gemini: GeminiSettings;
  general: GeneralSettings;
}

export type SettingsSection = keyof AppSettings;
export const SETTINGS_SECTIONS: SettingsSection[] = [
  "instagram",
  "twitter",
  "linkedin",
  "gemini",
  "general",
];

export const DEFAULT_SETTINGS: AppSettings = {
  instagram: {
    enabled: false,
    accessToken: "",
    igUserId: "",
    apiBase: "https://graph.facebook.com/v23.0",
  },
  twitter: {
    enabled: false,
    apiKey: "",
    apiSecret: "",
    accessToken: "",
    accessSecret: "",
  },
  linkedin: {
    enabled: false,
    accessToken: "",
    authorUrn: "",
    apiVersion: "202610",
  },
  gemini: {
    apiKey: "",
    textModel: "gemini-3.5-flash",
    imageModel: "gemini-3.1-flash-image-preview",
    videoModel: "veo-3.1-fast-generate-preview",
  },
  general: {
    publicBaseUrl: "",
    blobToken: "",
    autoSyncHours: 6,
  },
};

/** Fields that are secrets: masked when sent to the browser. */
export const SECRET_FIELDS: Record<SettingsSection, string[]> = {
  instagram: ["accessToken"],
  twitter: ["apiKey", "apiSecret", "accessToken", "accessSecret"],
  linkedin: ["accessToken"],
  gemini: ["apiKey"],
  general: ["blobToken"],
};

export const MASK_PREFIX = "••••";
