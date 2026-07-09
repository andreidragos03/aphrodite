import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import api from '../api/api';
import { useSocket } from './SocketContext';

type Permission = {
  id: number;
  name: string;
  type: 'Vizualizare' | 'Manipulare';
};

type PermissionContextType = {
  permissions: Permission[];
  loading: boolean;
  hasPermission: (permissionName: string, type?: 'Vizualizare' | 'Manipulare') => boolean;
  refreshPermissions: () => Promise<void>;
};

const PermissionContext = createContext<PermissionContextType>({
  permissions: [],
  loading: true,
  hasPermission: () => false,
  refreshPermissions: async () => {},
});

export const usePermissions = () => useContext(PermissionContext);

export const PermissionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const { socket } = useSocket();

  // Compară două array-uri de permisiuni pentru a verifica dacă există schimbări
  const permissionsAreEqual = (oldPerms: Permission[], newPerms: Permission[]): boolean => {
    if (oldPerms.length !== newPerms.length) return false;
    
    // Creăm un map pentru a verifica mai eficient
    const oldPermsMap = new Map(
      oldPerms.map(p => [`${p.name}-${p.type}`, p.id])
    );
    
    return newPerms.every(newP => {
      const key = `${newP.name}-${newP.type}`;
      return oldPermsMap.has(key);
    });
  };

  const fetchPermissions = useCallback(async () => {
    try {
      const savedUser = sessionStorage.getItem('user');
      if (!savedUser) {
        setLoading(false);
        return;
      }

      const user = JSON.parse(savedUser);
      const response = await api.get(`/users/permissions/${user.id}`);
      const newPermissions = response.data.permissions;
      
      // Comparăm permisiunile noi cu cele vechi pentru a evita rerendering inutil
      setPermissions(prevPermissions => {
        if (!permissionsAreEqual(prevPermissions, newPermissions)) {
          return newPermissions;
        }
        return prevPermissions;
      });
    } catch {
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshPermissions = async () => {
    await fetchPermissions();
  };

  useEffect(() => {
    fetchPermissions();
    
    // Adaugă listener pentru evenimentul de logare
    const handleLogin = () => {
      fetchPermissions();
    };
    
    window.addEventListener('userLogin', handleLogin);
    
    return () => {
      window.removeEventListener('userLogin', handleLogin);
    };
  }, [fetchPermissions]);

  // Adăugăm listener pentru socket.io pentru a actualiza permisiunile în timp real
  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = (data: { type: string }) => {
      // Actualizăm permisiunile când se modifică grupurile sau utilizatorii
      if (data.type === 'settings' || data.type === 'users') {
        fetchPermissions();
      }
    };
    
    socket.on('refreshData', handleRefreshData);
    
    return () => {
      socket.off('refreshData', handleRefreshData);
    };
  }, [socket, fetchPermissions]);

  const hasPermission = (permissionName: string, type?: 'Vizualizare' | 'Manipulare') => {
    if (loading) return false;
    
    // Verifică dacă utilizatorul are permisiunea specificată
    return permissions.some(permission => 
      permission.name === permissionName && 
      (type ? permission.type === type : true)
    );
  };

  return (
    <PermissionContext.Provider value={{ 
      permissions, 
      loading, 
      hasPermission,
      refreshPermissions
    }}>
      {children}
    </PermissionContext.Provider>
  );
}; 

