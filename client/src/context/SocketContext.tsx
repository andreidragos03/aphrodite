import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';

// Interfață pentru detaliile de notificare
interface NotificationDetails {
  typeChanged?: boolean;
  oldType?: string;
  newType?: string;
  [key: string]: any; // Pentru alte detalii posibile
}

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  notifyDataChange: (
    type: string, 
    entityId?: string, 
    action?: 'create' | 'update' | 'delete',
    details?: NotificationDetails
  ) => void;
}

const SocketContext = createContext<SocketContextType>({
  socket: null,
  isConnected: false,
  notifyDataChange: () => {}
});

export const useSocket = () => useContext(SocketContext);

interface SocketProviderProps {
  children: React.ReactNode;
}

export const SocketProvider: React.FC<SocketProviderProps> = ({ children }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    // Conectare la server folosind același URL ca și API-ul
    const socketInstance = io(import.meta.env.VITE_APP_URL || 'http://localhost:8080');
    
    socketInstance.on('connect', () => {
      setIsConnected(true);
    });

    socketInstance.on('disconnect', () => {
      setIsConnected(false);
    });

    socketInstance.on('connect_error', () => {
      setIsConnected(false);
    });

    setSocket(socketInstance);

    // Curățare la demontare
    return () => {
      socketInstance.disconnect();
    };
  }, []);

  // Funcție pentru a notifica alte tab-uri despre modificări
  const notifyDataChange = (
    type: string, 
    entityId?: string, 
    action: 'create' | 'update' | 'delete' = 'update',
    details?: NotificationDetails
  ) => {
    if (socket && isConnected) {
      socket.emit('dataChanged', { type, entityId, action, details });
    }
  };

  return (
    <SocketContext.Provider value={{ socket, isConnected, notifyDataChange }}>
      {children}
    </SocketContext.Provider>
  );
}; 
