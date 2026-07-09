import React, { useContext, useEffect, useCallback } from 'react';
import { Box, Typography } from '@mui/material';
import { ThemeContext } from '../context/ThemeContext';
import { ErrorOutline } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { usePermissions } from '../context/PermissionContext';
import { useSocket } from '../context/SocketContext';

const NoPermissions: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { hasPermission, loading } = usePermissions();
  const { socket } = useSocket();
  const navigate = useNavigate();
  
  // Funcție pentru a găsi prima rută accesibilă
  const getFirstAccessibleRoute = useCallback(() => {
    const routes = [
      { path: "/dashboard", permission: "Dashboard" },
      { path: "/products", permission: "Produse" },
      { path: "/services", permission: "Servicii" },
      { path: "/appointments", permission: "Programări" },
      { path: "/earnings", permission: "Încasări" },
      { path: "/clients", permission: "Clienți" },
      { path: "/employees", permission: "Angajați" },
      { path: "/settings", permission: "Setări" },
    ];
    
    for (const route of routes) {
      if (hasPermission(route.permission, "Vizualizare")) {
        return route.path;
      }
    }
    
    return null;
  }, [hasPermission]);
  
  // Verifică dacă utilizatorul are permisiuni și redirecționează
  useEffect(() => {
    if (!loading) {
      const firstRoute = getFirstAccessibleRoute();
      if (firstRoute) {
        navigate(firstRoute, { replace: true });
      }
    }
  }, [loading, navigate, getFirstAccessibleRoute]);
  
  // Ascultă pentru actualizări de permisiuni prin socket
  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = (data: { type: string }) => {
      if (data.type === 'settings' || data.type === 'users') {
        const firstRoute = getFirstAccessibleRoute();
        if (firstRoute) {
          navigate(firstRoute, { replace: true });
        }
      }
    };
    
    socket.on('refreshData', handleRefreshData);
    
    return () => {
      socket.off('refreshData', handleRefreshData);
    };
  }, [socket, navigate, getFirstAccessibleRoute]);
  
  return (
    <Box 
      sx={{ 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center', 
        justifyContent: 'center',
        height: '100%',
        padding: { xs: 2, md: 3 },
        textAlign: 'center'
      }}
    >
      <ErrorOutline 
        sx={{ 
          fontSize: { xs: 60, sm: 70, md: 80 }, 
          color: darkMode ? '#3b82f6' : '#1a1a66',
          marginBottom: { xs: 1, md: 2 }
        }} 
      />
      
      <Typography 
        variant="h4" 
        component="h1" 
        gutterBottom
        sx={{ 
          color: darkMode ? '#fff' : '#1a1a66',
          fontWeight: 'bold',
          fontSize: { xs: '1.5rem', sm: '1.75rem', md: '2rem' },
          marginBottom: { xs: 1, md: 2 }
        }}
      >
        Acces restricționat
      </Typography>
      
      <Typography 
        variant="body1" 
        sx={{ 
          maxWidth: 600, 
          marginBottom: { xs: 3, md: 4 },
          color: darkMode ? '#ccc' : '#666',
          fontSize: { xs: '0.875rem', sm: '0.9rem', md: '1rem' },
          px: { xs: 2, md: 0 }
        }}
      >
        Momentan nu aveți nicio permisiune de vizualizare. Vă rugăm să contactați administratorul pentru a primi acces la funcționalitățile aplicației.
      </Typography>
    </Box>
  );
};

export default NoPermissions; 
