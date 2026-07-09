import React, { useState, useEffect, useContext } from "react";
import { AccountCircle, Badge, ArrowBack, LockOpen } from "@mui/icons-material";
import { Box, Button, Typography, Alert, CircularProgress } from "@mui/material";
import { ThemeContext } from "../../context/ThemeContext";
import api from "../../api/api";
import { useNavigate } from "react-router-dom";
import { useSocket } from "../../context/SocketContext";

const Profile: React.FC = () => {
  const [employeeDetails, setEmployeeDetails] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const { darkMode } = useContext(ThemeContext);
  const navigate = useNavigate();
  const { socket } = useSocket();



  // Funcție pentru a încărca datele angajatului
  const fetchEmployeeDetails = async () => {
    try {
      const savedUser = sessionStorage.getItem("user");
      if (!savedUser) {
        throw new Error("Nu există utilizator logat");
      }

      const { id } = JSON.parse(savedUser);
      const response = await api.get(`/users/username/${id}`);
      
      if (!response.data) {
        throw new Error("Nu s-au putut încărca detaliile angajatului");
      }

      setEmployeeDetails(response.data);
    } catch (err) {
    }
  };

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        await fetchEmployeeDetails();
      } catch (error) {
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = (data: { type: string }) => {
      // Actualizăm datele profilului când se modifică informațiile angajatului
      if (data.type === 'employees') {
        fetchEmployeeDetails();
      }
    };
    
    socket.on('refreshData', handleRefreshData);
    
    return () => {
      socket.off('refreshData', handleRefreshData);
    };
  }, [socket]);

  const handleChangePassword = () => {
    navigate("/reset-password");
  };

  const handleGoBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/dashboard");
    }
  };

  return (
    <Box p={{ xs: 1, sm: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
        <Button 
          variant="outlined" 
          startIcon={<ArrowBack />}
          onClick={handleGoBack}
          sx={{ 
            color: darkMode ? "white" : "white", 
            background: darkMode ? "#3b82f6" : "#1a1a66", 
            "&:hover": { background: darkMode ? "#60a5fa" : "#333399" }, 
            textTransform: 'none',
            fontSize: { xs: '0.8rem', sm: '0.875rem' }
          }}
        >
          Înapoi
        </Button>
        
        <Button 
          variant="outlined"
          startIcon={<LockOpen />}
          onClick={handleChangePassword}
          sx={{ 
            color: darkMode ? "white" : "white", 
            background: darkMode ? "#3b82f6" : "#1a1a66", 
            "&:hover": { background: darkMode ? "#60a5fa" : "#333399" }, 
            textTransform: 'none',
            fontSize: { xs: '0.8rem', sm: '0.875rem' }
          }}
        >
          Schimbă Parola
        </Button>
      </Box>

      {loading ? (
        <Box display="flex" justifyContent="center" mt={4}>
          <CircularProgress sx={{ color: darkMode ? '#3b82f6' : '#1a1a66' }} />
        </Box>
      ) : employeeDetails ? (
        <>
          <Box display="flex" flexDirection="column" alignItems="center" mb={4}>
            <AccountCircle sx={{ 
              fontSize: { xs: 64, md: 96 }, 
              color: darkMode ? "#3b82f6" : "#1a1a66", 
              mb: 1 
            }} />
            <Typography 
              variant="h4" 
              component="h1" 
              color={darkMode ? "#3b82f6" : "#1a1a66"} 
              fontWeight="bold"
              sx={{
                fontSize: { xs: '1.5rem', md: '2.125rem' },
                textAlign: 'center'
              }}
            >
              {employeeDetails.firstName} {employeeDetails.lastName}
            </Typography>
          </Box>

                    <Box sx={{
            mx: 'auto',
            mb: { xs: 4, md: 8 }, 
            maxWidth: '450px',
            display: 'flex',
            justifyContent: 'center'
          }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
              <Box display="flex" alignItems="center">
                <Badge sx={{ 
                  color: darkMode ? "#3b82f6" : "#1a1a66", 
                  mr: 2,
                  fontSize: { xs: '1.2rem', md: '1.5rem' }
                }} />
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    Tip Angajat
                  </Typography>
                  <Typography 
                    color={darkMode ? "#3b82f6" : "#1a1a66"}
                    sx={{ fontSize: { xs: '0.875rem', md: '1rem' } }}
                  >
                    {employeeDetails.employeeType?.name || 'Nedefinit'}
                  </Typography>
                </Box>
              </Box>
            </Box>
          </Box>

        </>
      ) : (
        <Alert 
          severity="info" 
          sx={{ 
            mb: 4,
            backgroundColor: darkMode ? '#1e1e1e' : '#e6f7ff',
            color: darkMode ? '#fff' : 'inherit',
            '& .MuiAlert-icon': {
              color: darkMode ? '#3b82f6' : '#1a1a66',
            },
            fontSize: { xs: '0.875rem', md: '1rem' }
          }}
        >
          Momentan nu se poate încărca profilul utilizatorului.
        </Alert>
      )}
    </Box>
  );
};

export default Profile;
