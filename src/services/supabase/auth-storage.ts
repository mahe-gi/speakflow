import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Adapter wrapping React Native AsyncStorage for Supabase Auth session persistence.
 */
export const authStorage = {
  getItem: async (key: string): Promise<string | null> => {
    return AsyncStorage.getItem(key);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    return AsyncStorage.setItem(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    return AsyncStorage.removeItem(key);
  },
};
