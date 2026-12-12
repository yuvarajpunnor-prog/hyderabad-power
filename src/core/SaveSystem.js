const SAVE_KEY = 'hyderabad_power_save_v1';
const SETTINGS_KEY = 'hyderabad_power_settings_v1';

export const DEFAULT_SETTINGS = {
  quality: 'medium',
  volume: 70,
  sensitivity: 100,
  dayNightMode: 'normal',
  weather: 'clear',
};

export const SaveSystem = {
  loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  },

  saveSettings(settings) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  },

  hasSave() {
    try {
      return Boolean(localStorage.getItem(SAVE_KEY));
    } catch {
      return false;
    }
  },

  loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  saveGame(state) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        ...state,
        savedAt: Date.now(),
      }));
    } catch {
      // Ignore storage quota errors
    }
  },

  clearSave() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // Ignore
    }
  },
};
