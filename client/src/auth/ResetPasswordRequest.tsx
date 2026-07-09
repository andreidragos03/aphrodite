import React, { useState, useContext } from "react";
import { TextField, Button, Typography, Box, InputAdornment } from "@mui/material";
import { MailOutline } from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import { ThemeContext } from '../context/ThemeContext';
import api from '../api/api';

import loginBg from '../assets/login_background.jpg';

const ResetPasswordRequest: React.FC = () => {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { darkMode } = useContext(ThemeContext);

  const handleResetRequest = async () => {
    if (isLoading) return;
    
    setError("");
    setMessage("");

    setIsLoading(true);
    try {
      await api.post("/users/reset-password-request", { email });
      
      setMessage("Un link de resetare a fost trimis pe email.");
    } catch (err: any) {
      setError(err.response?.data?.message || "Eroare la resetare parolă.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Box className="h-screen flex items-center justify-center bg-cover bg-center" style={{ backgroundImage: `url(${loginBg})` }}>
      <Box className="p-4 md:p-6 shadow-lg rounded-lg text-center w-full max-w-xs md:max-w-sm mx-4 md:mx-0" sx={{ 
        backgroundColor: darkMode ? '#1e1e1e' : 'white',
        color: darkMode ? '#fff' : 'inherit'
      }}>
        <Box className="flex items-center justify-center gap-2 mb-4">
          <Typography variant="h6" sx={{ fontWeight: "bold", color: darkMode ? '#fff' : '#1f2937', fontSize: { xs: '1.1rem', md: '1.5rem' } }}>
            Aphrodite
          </Typography>
        </Box>

        {error && <Typography color="error" sx={{ mb: 2 }}>{error}</Typography>}
        {message && <Typography sx={{ color: darkMode ? '#8aff8a' : 'green', mb: 2 }}>{message}</Typography>}

        <TextField
          label="Email"
          variant="outlined"
          fullWidth
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <MailOutline sx={{ color: darkMode ? "#3b82f6" : "#1a1a66" }} />
              </InputAdornment>
            ),
          }}
          sx={{
            mb: 2,
            '& .MuiOutlinedInput-root': {
              '& fieldset': {
                borderColor: darkMode ? '#3b82f6' : 'rgba(0, 0, 0, 0.23)',
              },
              '&:hover fieldset': {
                borderColor: darkMode ? '#60a5fa' : 'rgba(0, 0, 0, 0.23)',
              },
              '&.Mui-focused fieldset': {
                borderColor: darkMode ? '#60a5fa' : '#1a1a66',
              },
            },
            '& .MuiInputLabel-root': {
              color: darkMode ? '#ccc' : 'rgba(0, 0, 0, 0.6)',
              '&.Mui-focused': {
                color: darkMode ? '#60a5fa' : '#1a1a66',
              },
            },
            '& .MuiInputBase-input': {
              color: darkMode ? '#fff' : 'inherit',
            },
          }}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <Button 
          variant="contained" 
          color="primary" 
          fullWidth 
          onClick={handleResetRequest} 
          disabled={isLoading}
          sx={{
            mb: 2,
            height: "55px",
            fontSize: "16px",
            fontWeight: "bold",
            textTransform: "none",
            background: darkMode ? "#3b82f6" : "#1a1a66",
            "&:hover": {
              background: darkMode ? "#60a5fa" : "#333399",
            },
            "&:disabled": {
              background: darkMode ? "#444" : "#ccc",
              color: darkMode ? "#888" : "#666",
            },
          }}
        >
          {isLoading ? 'Se trimite...' : 'Trimite Link'}
        </Button>

        <Typography
          component="a"
          onClick={() => navigate("/login")} 
          sx={{
            mb: 2,
            fontSize: "16px",
            fontWeight: "bold",
            textTransform: "none",
            color: darkMode ? "#3b82f6" : "#1a1a66",
            textDecoration: "none",
            cursor: "pointer",
            display: "block",
            textAlign: "center",
            "&:hover": {
              color: darkMode ? "#60a5fa" : "#333399",
            },
          }}
        >
          Înapoi
        </Typography>

        <Typography sx={{ color: darkMode ? '#aaa' : '#6b7280', fontSize: '0.875rem' }}>
          &copy; Aphrodite
        </Typography>
      </Box>
    </Box>
  );
};

export default ResetPasswordRequest;
