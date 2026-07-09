import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '../api/api';

interface Location {
  id: number;
  name: string;
  address: string;
  city: string;
  email: string;
  phone: string;
  businessId: number;
}

interface LocationContextType {
  locations: Location[];
  selectedLocationId: number;
  selectedLocation: Location | null;
  setSelectedLocationId: (locationId: number) => void;
  fetchLocations: () => Promise<void>;
  loading: boolean;
  isReady: boolean;
}

const LocationContext = createContext<LocationContextType | undefined>(undefined);

interface LocationProviderProps {
  children: ReactNode;
}

export const LocationProvider: React.FC<LocationProviderProps> = ({ children }) => {
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [hasInitialized, setHasInitialized] = useState<boolean>(false);

  // Încarcă locațiile la mount
  const fetchLocations = async () => {
    try {
      setLoading(true);
      const response = await api.get('/locations');
      setLocations(response.data);
      
      // Dacă avem locații și nu am inițializat încă, selectăm prima
      if (response.data.length > 0 && !hasInitialized) {
        setSelectedLocationId(response.data[0].id);
        setHasInitialized(true);
      }
      
      // Dacă avem o singură locație, o selectăm automat indiferent de starea de inițializare
      if (response.data.length === 1) {
        setSelectedLocationId(response.data[0].id);
        setHasInitialized(true);
      }
    } catch (error) {
      console.error('Eroare la încărcarea locațiilor:', error);
      setLocations([]);
    } finally {
      setLoading(false);
    }
  };

  // Încarcă locațiile la mount
  useEffect(() => {
    fetchLocations();
  }, []);

  // Încarcă selecția din localStorage
  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    const userId = savedUser ? JSON.parse(savedUser).id : null;
    
    if (userId) {
      const savedSelection = localStorage.getItem(`user-${userId}_selectedLocation`);
      if (savedSelection && !isNaN(parseInt(savedSelection))) {
        setSelectedLocationId(parseInt(savedSelection));
        setHasInitialized(true);
      } else {
        // Dacă nu avem nicio selecție salvată, marcam ca neinițializat
        setHasInitialized(false);
      }
    }
  }, []);

  // Efect pentru a selecta automat prima locație dacă nu avem nicio selecție
  useEffect(() => {
    if (locations.length > 0 && !selectedLocationId && !hasInitialized) {
      setSelectedLocationId(locations[0].id);
      setHasInitialized(true);
    }
  }, [locations, selectedLocationId, hasInitialized]);

  // Efect pentru a gestiona cazul când locația selectată nu mai există în lista de locații
  useEffect(() => {
    if (locations.length > 0 && selectedLocationId && !locations.find(loc => loc.id === selectedLocationId)) {
      // Dacă locația selectată nu mai există, selectăm prima locație disponibilă
      setSelectedLocationId(locations[0].id);
    }
  }, [locations, selectedLocationId]);

  // Efect pentru a selecta automat prima locație când se încarcă locațiile și nu avem nicio selecție
  useEffect(() => {
    if (locations.length > 0 && !selectedLocationId && hasInitialized) {
      setSelectedLocationId(locations[0].id);
    }
  }, [locations, selectedLocationId, hasInitialized]);

  // Efect pentru a selecta automat locația când există o singură locație
  useEffect(() => {
    if (locations.length === 1 && selectedLocationId !== locations[0].id) {
      setSelectedLocationId(locations[0].id);
    }
  }, [locations, selectedLocationId]);

  // Salvează selecția în localStorage
  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    const userId = savedUser ? JSON.parse(savedUser).id : null;
    
    if (userId && selectedLocationId) {
      localStorage.setItem(`user-${userId}_selectedLocation`, selectedLocationId.toString());
    }
    // Salvează și în sessionStorage pentru a fi disponibil imediat în interceptorul API
    if (selectedLocationId) {
      sessionStorage.setItem('currentLocationId', selectedLocationId.toString());
    }
  }, [selectedLocationId]);

  const selectedLocation = selectedLocationId 
    ? locations.find(loc => loc.id === selectedLocationId) || null 
    : null;

  const isReady = !loading && (locations.length === 0 || !!selectedLocationId);

  return (
    <LocationContext.Provider
      value={{
        locations,
        selectedLocationId,
        selectedLocation,
        setSelectedLocationId,
        fetchLocations,
        loading,
        isReady
      }}
    >
      {children}
    </LocationContext.Provider>
  );
};

export const useLocation = (): LocationContextType => {
  const context = useContext(LocationContext);
  if (!context) {
    throw new Error('useLocation must be used within a LocationProvider');
  }
  return context;
};