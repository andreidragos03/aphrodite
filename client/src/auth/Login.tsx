import React, { useState, useEffect, useContext } from "react";
import { TextField, Button, Typography, Box, Link, FormControlLabel, Checkbox, InputAdornment } from "@mui/material";
import { MailOutline, LockOutlined } from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import { ThemeContext } from '../context/ThemeContext';
import api from '../api/api';
import { usePermissions } from '../context/PermissionContext';
import { useSubscription } from '../context/SubscriptionContext';

import loginBg from '../assets/login_background.jpg';

interface LoginProps {
  setIsAuthenticated: (value: boolean) => void;
}

const Login: React.FC<LoginProps> = ({ setIsAuthenticated }) => {
  const { darkMode } = useContext(ThemeContext);
  const navigate = useNavigate();
  const { refreshPermissions } = usePermissions();
  const { refreshSubscription } = useSubscription();

  const storedEmail = localStorage.getItem("rememberedEmail") || "";
  const storedPassword = localStorage.getItem("rememberedPassword") || "";
  const storedRememberMe = localStorage.getItem("rememberMe") === "true";

  const [email, setEmail] = useState(storedEmail);
  const [password, setPassword] = useState(storedPassword);
  const [rememberMe, setRememberMe] = useState(storedRememberMe);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (rememberMe) {
      localStorage.setItem("rememberedEmail", email);
      localStorage.setItem("rememberedPassword", password);
      localStorage.setItem("rememberMe", "true");
    } else {
      localStorage.removeItem("rememberedEmail");
      localStorage.removeItem("rememberedPassword");
      localStorage.removeItem("rememberMe");
    }
  }, [email, password, rememberMe]);

  const handleLogin = async () => {
    if (isLoading) return;
    
    setError("");
    setIsLoading(true);

    try {
      const response = await api.post("/users/login", { email, password });
      
      const data = response.data;

      sessionStorage.setItem("token", data.token);
      sessionStorage.setItem("user", JSON.stringify({
        id: data.user.id
      }));
      
      setIsAuthenticated(true);
      await refreshPermissions();
      await refreshSubscription();
      navigate("/login-success");
    } catch (err: any) {
      setError(err.response?.data?.message || "Eroare la autentificare");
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

        <TextField
          label="Parolă"
          type="password"
          variant="outlined"
          fullWidth
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <LockOutlined sx={{ color: darkMode ? "#3b82f6" : "#1a1a66" }} />
              </InputAdornment>
            ),
          }}
          sx={{
            mb: 1,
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

        <Box className="flex items-center justify-between mb-2">
          <FormControlLabel
            control={
              <Checkbox
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                disableRipple
                sx={{
                  color: darkMode ? "#3b82f6" : "#1a1a66",
                  marginRight: "-7px",
                  "&.Mui-checked": {
                    color: darkMode ? "#3b82f6" : "#1a1a66",
                  },
                  "&.Mui-checked .MuiSvgIcon-root": {
                    fill: darkMode ? "#3b82f6" : "#1a1a66",
                  },
                  "&:focus, &:active": {
                    outline: "none",
                  },
                }}
              />
            }
            label={<Typography sx={{ color: darkMode ? '#fff' : 'black', fontSize: "14px" }}>Ține-mă minte</Typography>}
          />
          <Link
            href="/reset-password-request"
            sx={{
              color: darkMode ? '#fff' : 'black',
              textDecoration: "none",
              fontSize: "14px",
              "&:hover": {
                color: darkMode ? "#60a5fa" : "#333399",
              },
            }}
          >
            Am uitat parola?
          </Link>
        </Box>

        <Button
          variant="contained"
          color="primary"
          fullWidth
          onClick={handleLogin}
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
          {isLoading ? 'Se conectează...' : 'Logare'}
        </Button>

        <Typography sx={{ color: darkMode ? '#aaa' : '#6b7280', fontSize: '0.875rem' }}>
          &copy; Aphrodite
        </Typography>
      </Box>
    </Box>
  );
};

export default Login;
