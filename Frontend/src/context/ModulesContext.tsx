import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { pharmacyService } from '../services/pharmacyService';
import type { CustomModule } from '../types/api';

interface ModulesContextValue {
  modules: CustomModule[];
  loaded: boolean;
  refreshModules: () => Promise<void>;
}

const ModulesContext = createContext<ModulesContextValue>({ modules: [], loaded: false, refreshModules: async () => {} });

// Loads the modules the Super Admin created that THIS user is allowed to open (shown in the sidebar).
export const ModulesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [modules, setModules] = useState<CustomModule[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refreshModules = useCallback(async () => {
    if (!user) {
      setModules([]);
      setLoaded(false);
      return;
    }
    try {
      setModules(await pharmacyService.getModules(false));
    } catch {
      setModules([]);
    } finally {
      setLoaded(true);
    }
  }, [user]);

  useEffect(() => {
    refreshModules();
  }, [refreshModules]);

  const value = useMemo(() => ({ modules, loaded, refreshModules }), [modules, loaded, refreshModules]);
  return <ModulesContext.Provider value={value}>{children}</ModulesContext.Provider>;
};

export function useModules(): ModulesContextValue {
  return useContext(ModulesContext);
}
