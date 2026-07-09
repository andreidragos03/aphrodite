import React, { useState, useContext } from "react";
import { TextField, Button, Typography, Box, InputAdornment } from "@mui/material";
import { LockOutlined } from "@mui/icons-material";
import { useNavigate, useParams } from "react-router-dom";
import { ThemeContext } from '../context/ThemeContext';
import api from '../api/api';

import loginBg from '../assets/login_background.jpg';

const ResetPassword: React.FC = () => {
  const { token } = useParams();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { darkMode } = useContext(ThemeContext);

  const handleResetPassword = async () => {
    if (isLoading) return;
    
    setError("");
    setMessage("");

    if (!password.trim()) {
      setError("Parola nu poate fi goală.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Parolele nu coincid.");
      return;
    }

    setIsLoading(true);
    try {
      await api.post(`/users/reset-password/${token}`, { password });
      
      setMessage("Parola a fost resetată cu succes!");
      setTimeout(() => navigate("/login"), 3000);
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
            label="Parola Nouă" 
            type="password" 
            fullWidth 
            InputProps={{
                startAdornment: (
                <InputAdornment position="start">
                    <LockOutlined sx={{ color: darkMode ? "#3b82f6" : "#1a1a66" }} />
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
            value={password} 
            onChange={(e) => setPassword(e.target.value)} 
        />

        <TextField 
            label="Confirmă Parola" 
            type="password" 
            fullWidth
            InputProps={{
                startAdornment: (
                <InputAdornment position="start">
                    <LockOutlined sx={{ color: darkMode ? "#3b82f6" : "#1a1a66" }} />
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
            value={confirmPassword} 
            onChange={(e) => setConfirmPassword(e.target.value)} 
        />

        <Button 
            variant="contained" 
            color="primary" 
            fullWidth 
            onClick={handleResetPassword} 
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
          {isLoading ? 'Se resetează...' : 'Resetează Parola'}
        </Button>

        <Typography sx={{ color: darkMode ? '#aaa' : '#6b7280', fontSize: '0.875rem' }}>
          &copy; Aphrodite
        </Typography>
      </Box>
    </Box>
  );
};

export default ResetPassword;
