import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '../api/api';

interface SubscriptionContextType {
  subscriptionTypeId: number | null;
  subscriptionTypeName: string | null;
  loading: boolean;
  hasFeatureAccess: (feature: string) => boolean;
  refreshSubscription: () => Promise<void>;
}

const SubscriptionContext = createContext<SubscriptionContextType | undefined>(undefined);

export const useSubscription = () => {
  const context = useContext(SubscriptionContext);
  if (context === undefined) {
    throw new Error('useSubscription must be used within a SubscriptionProvider');
  }
  return context;
};

interface SubscriptionProviderProps {
  children: ReactNode;
}

export const SubscriptionProvider: React.FC<SubscriptionProviderProps> = ({ children }) => {
  const [subscriptionTypeId, setSubscriptionTypeId] = useState<number | null>(null);
  const [subscriptionTypeName, setSubscriptionTypeName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchSubscriptionInfo = async () => {
    try {
      const response = await api.get('/business/subscription-info');
      setSubscriptionTypeId(response.data.subscriptionTypeId);
      setSubscriptionTypeName(response.data.subscriptionTypeName);
    } catch (error) {
      console.error('Error fetching subscription info:', error);
      setSubscriptionTypeId(null);
      setSubscriptionTypeName(null);
    } finally {
      setLoading(false);
    }
  };

  const refreshSubscription = async () => {
    setLoading(true);
    await fetchSubscriptionInfo();
  };

  useEffect(() => {
    const token = sessionStorage.getItem('token');
    if (token) {
      fetchSubscriptionInfo();
    } else {
      setLoading(false);
    }
  }, []);

  const hasFeatureAccess = (feature: string): boolean => {
    if (!subscriptionTypeId) return false;

    switch (feature) {
      case 'dashboard':
        // Dashboard este disponibil pentru toate abonamentele
        return true;
      
      case 'advanced_reports':
        // Rapoarte avansate pentru Professional (id: 2) și Premium (id: 3)
        return subscriptionTypeId === 2 || subscriptionTypeId === 3;
      
      case 'google_calendar':
        // Integrare Google Calendar doar pentru Premium (id: 3)
        return subscriptionTypeId === 3;
      
      case 'expenses':
        // Modulul cheltuieli pentru Professional (id: 2) și Premium (id: 3)
        return subscriptionTypeId === 2 || subscriptionTypeId === 3;
      
      case 'unlimited_employees':
        // Angajați nelimitați doar pentru Premium (id: 3)
        return subscriptionTypeId === 3;
      
      case 'products':
        // Modulul produse doar pentru Professional (id: 2) și Premium (id: 3)
        return subscriptionTypeId === 2 || subscriptionTypeId === 3;
      
      case 'earnings':
        // Modulul încasări doar pentru Professional (id: 2) și Premium (id: 3)
        return subscriptionTypeId === 2 || subscriptionTypeId === 3;
      
      default:
        return true; // Toate celelalte funcționalități sunt disponibile
    }
  };

  const value: SubscriptionContextType = {
    subscriptionTypeId,
    subscriptionTypeName,
    loading,
    hasFeatureAccess,
    refreshSubscription,
  };

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}; 