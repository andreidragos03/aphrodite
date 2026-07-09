import React, { useEffect, useState, useContext } from "react";
import { Box, Button, TextField } from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../api/api";
import Swal from "sweetalert2";
import { ThemeContext } from '../../context/ThemeContext';
import { ArrowBack, Save } from "@mui/icons-material";
import { useSocket } from "../../context/SocketContext";

const EditClient: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { id } = useParams<{ id: string }>();
  const { notifyDataChange } = useSocket();
  const [client, setClient] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: ""
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api.get(`/clients/${id}`)
      .then(response => setClient(response.data))
      .catch(error => {
        // Dacă clientul nu există, redirecționează la pagina de clienți
        if (error.response?.status === 404 || error.response?.status === 400) {
          navigate("/clients");
        } else {
          console.error("Eroare la încărcarea datelor clientului:", error);
          navigate("/clients");
        }
      })

    // Adăugăm stilurile CSS pentru SweetAlert mobile
    const style = document.createElement('style');
    style.textContent = `
      @media (max-width: 768px) {
        .swal-mobile-popup {
          font-size: 14px !important;
          padding: 1rem !important;
        }
        .swal-mobile-title {
          font-size: 1.2rem !important;
          margin-bottom: 0.5rem !important;
        }
        .swal-mobile-text {
          font-size: 0.9rem !important;
          line-height: 1.4 !important;
        }
        .swal-mobile-button {
          font-size: 0.85rem !important;
          padding: 0.4rem 1rem !important;
          margin: 0.25rem !important;
        }
        .swal2-icon {
          width: 4rem !important;
          height: 4rem !important;
          margin: 1rem auto 0.5rem !important;
        }
        .swal2-html-container {
          margin: 0.5rem 0 !important;
        }
      }
    `;
    document.head.appendChild(style);
    
    return () => {
      document.head.removeChild(style);
    };
  }, [id]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setClient({ ...client, [name]: value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (isSubmitting) return;
    
    // Verificăm care câmpuri obligatorii nu sunt completate
    const missingFields = [];
    if (!client.firstName) missingFields.push("Prenume");
    if (!client.lastName) missingFields.push("Nume");
    if (!client.email) missingFields.push("Email");
    if (!client.phone) missingFields.push("Telefon");
    
    if (missingFields.length > 0) {
      const fieldText = missingFields.length === 1 ? "câmpul obligatoriu" : "câmpurile obligatorii";
      Swal.fire({
        title: 'Atenție!',
        text: `Completați ${fieldText}: ${missingFields.join(", ")}.`,
        icon: 'warning',
        confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
        confirmButtonText: 'Închide',
        width: window.innerWidth < 768 ? '90%' : '500px',
        background: darkMode ? '#333333' : '#fff',
        color: darkMode ? '#fff' : 'inherit',
        customClass: {
          popup: 'swal-mobile-popup',
          title: 'swal-mobile-title',
          htmlContainer: 'swal-mobile-text',
          confirmButton: 'swal-mobile-button'
        }
      });
      return;
    }
    
    setIsSubmitting(true);
    
    try {
      await api.post(`/clients/${id}`, client);
      
      // Notificăm alte tab-uri despre actualizarea clientului
      notifyDataChange('clients', id, 'update');
      
      Swal.fire({
        title: 'Succes!',
        text: 'Clientul a fost actualizat cu succes!',
        icon: 'success',
        confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
        confirmButtonText: 'Închide',
        width: window.innerWidth < 768 ? '90%' : '500px',
        background: darkMode ? '#333333' : '#fff',
        color: darkMode ? '#fff' : 'inherit',
        customClass: {
          popup: 'swal-mobile-popup',
          title: 'swal-mobile-title',
          htmlContainer: 'swal-mobile-text',
          confirmButton: 'swal-mobile-button'
        }
      }).then(() => {
        navigate("/clients");
      });
    } catch (error) {
      setIsSubmitting(false);
      
      // Verificăm dacă eroarea este legată de unicitatea emailului sau telefonului
      if ((error as any).response && (error as any).response.status === 400) {
        Swal.fire({
          title: 'Eroare!',
          text: (error as any).response.data.message,
          icon: 'error',
          confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
          confirmButtonText: 'Închide',
          width: window.innerWidth < 768 ? '90%' : '500px',
          background: darkMode ? '#333333' : '#fff',
          color: darkMode ? '#fff' : 'inherit',
          customClass: {
            popup: 'swal-mobile-popup',
            title: 'swal-mobile-title',
            htmlContainer: 'swal-mobile-text',
            confirmButton: 'swal-mobile-button'
          }
        });
      } else {
        Swal.fire({
          title: 'Eroare!',
          text: 'A apărut o eroare la actualizarea clientului.',
          icon: 'error',
          confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
          confirmButtonText: 'Închide',
          width: window.innerWidth < 768 ? '90%' : '500px',
          background: darkMode ? '#333333' : '#fff',
          color: darkMode ? '#fff' : 'inherit',
          customClass: {
            popup: 'swal-mobile-popup',
            title: 'swal-mobile-title',
            htmlContainer: 'swal-mobile-text',
            confirmButton: 'swal-mobile-button'
          }
        });
      }
    }
  };

  return (
    <Box p={3} sx={{ backgroundColor: darkMode ? '#121212' : 'inherit' }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={5}>
        <Button
          variant="contained"
          startIcon={<ArrowBack />}
          color="primary"
          sx={{ 
            background: darkMode ? "#3b82f6" : "#1a1a66", 
            "&:hover": { background: darkMode ? "#60a5fa" : "#333399" }, 
            textTransform: 'none',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}
          onClick={() => navigate("/clients")}
        >
          Înapoi
        </Button>
        <Button
          type="submit"
          variant="contained"
          startIcon={<Save />}
          color="primary"
          disabled={isSubmitting}
          sx={{ 
            background: isSubmitting ? '#cccccc' : (darkMode ? "#3b82f6" : "#1a1a66"), 
            "&:hover": { background: isSubmitting ? '#cccccc' : (darkMode ? "#60a5fa" : "#333399") }, 
            textTransform: 'none',
            fontSize: { xs: '0.75rem', sm: '0.875rem' },
            cursor: isSubmitting ? 'not-allowed' : 'pointer'
          }}
          onClick={handleSubmit}
        >
          {isSubmitting ? 'Se salvează...' : 'Salvează'}
        </Button>
      </Box>

      <form onSubmit={handleSubmit}>
        <Box display="flex" 
          flexWrap="wrap" 
          gap={{ xs: 2, md: 5 }}
        >
          <Box flex={{ xs: '1 1 100%', md: '1 1 48%' }}>
            <TextField
              label="Prenume"
              name="firstName"
              value={client.firstName}
              onChange={handleChange}
              fullWidth
              required
              sx={{ 
                '& .MuiOutlinedInput-root': {
                  '& fieldset': {
                    borderColor: darkMode ? '#3b82f6' : '#1a1a66',
                  },
                  '&:hover fieldset': {
                    borderColor: darkMode ? '#60a5fa' : '#333399',
                  },
                  '&.Mui-focused fieldset': {
                    borderColor: darkMode ? '#60a5fa' : '#333399',
                  },
                },
                '& .MuiInputLabel-root': {
                  color: darkMode ? '#fff' : 'inherit',
                  '&.Mui-focused': {
                    color: darkMode ? '#60a5fa' : '#333399',
                  },
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
                '& .MuiOutlinedInput-input': {
                  color: darkMode ? '#fff' : 'inherit',
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
              }}
            />
          </Box>
          <Box flex={{ xs: '1 1 100%', md: '1 1 48%' }}>
            <TextField
              label="Nume"
              name="lastName"
              value={client.lastName}
              onChange={handleChange}
              fullWidth
              required
              sx={{ 
                '& .MuiOutlinedInput-root': {
                  '& fieldset': {
                    borderColor: darkMode ? '#3b82f6' : '#1a1a66',
                  },
                  '&:hover fieldset': {
                    borderColor: darkMode ? '#60a5fa' : '#333399',
                  },
                  '&.Mui-focused fieldset': {
                    borderColor: darkMode ? '#60a5fa' : '#333399',
                  },
                },
                '& .MuiInputLabel-root': {
                  color: darkMode ? '#fff' : 'inherit',
                  '&.Mui-focused': {
                    color: darkMode ? '#60a5fa' : '#333399',
                  },
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
                '& .MuiOutlinedInput-input': {
                  color: darkMode ? '#fff' : 'inherit',
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
              }}
            />
          </Box>
          <Box flex={{ xs: '1 1 100%', md: '1 1 48%' }}>
            <TextField
              label="Telefon"
              name="phone"
              value={client.phone}
              onChange={handleChange}
              fullWidth
              required
              sx={{ 
                '& .MuiOutlinedInput-root': {
                  '& fieldset': {
                    borderColor: darkMode ? '#3b82f6' : '#1a1a66',
                  },
                  '&:hover fieldset': {
                    borderColor: darkMode ? '#60a5fa' : '#333399',
                  },
                  '&.Mui-focused fieldset': {
                    borderColor: darkMode ? '#60a5fa' : '#333399',
                  },
                },
                '& .MuiInputLabel-root': {
                  color: darkMode ? '#fff' : 'inherit',
                  '&.Mui-focused': {
                    color: darkMode ? '#60a5fa' : '#333399',
                  },
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
                '& .MuiOutlinedInput-input': {
                  color: darkMode ? '#fff' : 'inherit',
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
              }}
            />
          </Box>
          <Box flex={{ xs: '1 1 100%', md: '1 1 48%' }}>
            <TextField
              label="Email"
              name="email"
              value={client.email}
              onChange={handleChange}
              fullWidth
              required
              sx={{ 
                '& .MuiOutlinedInput-root': {
                  '& fieldset': {
                    borderColor: darkMode ? '#3b82f6' : '#1a1a66',
                  },
                  '&:hover fieldset': {
                    borderColor: darkMode ? '#60a5fa' : '#333399',
                  },
                  '&.Mui-focused fieldset': {
                    borderColor: darkMode ? '#60a5fa' : '#333399',
                  },
                },
                '& .MuiInputLabel-root': {
                  color: darkMode ? '#fff' : 'inherit',
                  '&.Mui-focused': {
                    color: darkMode ? '#60a5fa' : '#333399',
                  },
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
                '& .MuiOutlinedInput-input': {
                  color: darkMode ? '#fff' : 'inherit',
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
              }}
            />
          </Box>
        </Box>
      </form>
    </Box>
  );
};

export default EditClient;

