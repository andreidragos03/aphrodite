import React, { useEffect, useState, useContext } from "react";
import { Box, Button, TextField, MenuItem, Typography, Card, CardContent, FormControl, InputLabel, Select, SelectChangeEvent, Grid } from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../api/api";
import Swal from "sweetalert2";
import { ThemeContext } from '../../context/ThemeContext';
import { ArrowBack, Save } from "@mui/icons-material";
import { useSocket } from "../../context/SocketContext";
import { useSubscription } from "../../context/SubscriptionContext";

const EditService: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { id } = useParams<{ id: string }>();
  const { notifyDataChange } = useSocket();
  const { hasFeatureAccess } = useSubscription();
  const [service, setService] = useState({
    name: "",
    duration: "",
    price: "",
    serviceType: "",
    selectedProducts: [] as number[],
  });
  const [products, setProducts] = useState<any[]>([]);
  const [serviceTypes, setServiceTypes] = useState<any[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();
  
  // Verificăm dacă utilizatorul are acces la produse
  const hasProductAccess = hasFeatureAccess("products");

  useEffect(() => {
    api
      .get(`/services/${id}`)
      .then((response) => {
        const serviceData = response.data;
        const selectedProductIds = serviceData.serviceProducts.map((sp: any) => sp.product.id);

        setService({
          name: serviceData.name,
          duration: serviceData.duration,
          price: serviceData.price,
          serviceType: serviceData.serviceTypeId?.toString() || "",
          selectedProducts: selectedProductIds,
        });
      })
      .catch(error => {
        // Dacă serviciul nu există, redirecționează la pagina de servicii
        if (error.response?.status === 404 || error.response?.status === 400) {
          navigate("/services");
        } else {
          console.error("Eroare la încărcarea datelor serviciului:", error);
          navigate("/services");
        }
      })

    api
      .get("/products")
      .then((response) => setProducts(response.data))

    api
      .get("/services/service-types")
      .then((response) => {
        setServiceTypes(response.data);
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

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    
    // Validare specială pentru câmpul duration
    if (name === 'duration') {
      // Dacă valoarea este 0 sau începe cu 0, o ignorăm
      if (value === '0' || (value.length > 1 && value.startsWith('0'))) {
        return;
      }
      // Dacă valoarea este goală sau conține doar cifre valide, o acceptăm
      if (value === '' || /^[1-9][0-9]*$/.test(value)) {
        setService({ ...service, [name]: value });
      }
    } else {
      setService({ ...service, [name]: value });
    }
  };

  const handleSelectChange = (e: SelectChangeEvent<string>) => {
    const { name, value } = e.target;
    setService({ ...service, [name]: value });
  };

  const handleProductSelect = (productId: number) => {
    setService((prev) => ({
      ...prev,
      selectedProducts: prev.selectedProducts.includes(productId)
        ? prev.selectedProducts.filter((id) => id !== productId)
        : [...prev.selectedProducts, productId],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (isSubmitting) return;
    
    // Verificăm care câmpuri obligatorii nu sunt completate
    const missingFields = [];
    if (!service.name) missingFields.push("Nume");
    if (!service.duration) missingFields.push("Durată");
    if (!service.price) missingFields.push("Preț");
    if (!service.serviceType) missingFields.push("Tip Serviciu");
    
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
      await api.post(`/services/${id}`, {
        name: service.name,
        duration: parseInt(service.duration),
        price: parseFloat(service.price),
        serviceTypeId: parseInt(service.serviceType),
        products: hasProductAccess ? service.selectedProducts : []
      });
      
      // Notificăm alte tab-uri despre actualizarea serviciului
      notifyDataChange('services', id, 'update');
      
      Swal.fire({
        title: 'Succes!',
        text: 'Serviciul a fost actualizat cu succes!',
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
        navigate("/services");
      });
    } catch (error) {
      setIsSubmitting(false);
      console.error('Edit service error:', error);
      const errorMessage = (error as any).response?.data?.message || 'A apărut o eroare la actualizarea serviciului.';
      Swal.fire({
        title: 'Eroare!',
        text: errorMessage,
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
  };

  const textFieldSx = {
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
    },
    '& .MuiOutlinedInput-input': {
      color: darkMode ? '#fff' : 'inherit',
    },
    '& .MuiSelect-icon': {
      color: darkMode ? '#fff' : 'inherit',
    },
  };

  return (
    <Box p={3} sx={{ backgroundColor: darkMode ? '#121212' : 'inherit' }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={5}>
        <Button
          variant="contained"
          startIcon={<ArrowBack />}
          sx={{ 
            background: darkMode ? "#3b82f6" : "#1a1a66", 
            "&:hover": { background: darkMode ? "#60a5fa" : "#333399" }, 
            textTransform: 'none',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}
          onClick={() => navigate("/services")}
        >
          Înapoi
        </Button>
        <Button
          type="submit"
          variant="contained"
          startIcon={<Save />}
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
        <Box 
          display="flex" 
          flexWrap="wrap" 
          gap={{ xs: 2, md: 5 }} 
          mb={{ xs: 3, md: 5 }}
        >
          <Box flex={{ xs: "1 1 100%", md: "1 1 48%" }}>
            <TextField 
              label="Nume" 
              name="name" 
              value={service.name} 
              onChange={handleInputChange} 
              fullWidth 
              required
              sx={{
                ...textFieldSx,
                '& .MuiInputLabel-root': {
                  ...textFieldSx['& .MuiInputLabel-root'],
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
                '& .MuiOutlinedInput-input': {
                  ...textFieldSx['& .MuiOutlinedInput-input'],
                  fontSize: { xs: '0.9rem', md: '1rem' }
                }
              }}
            />
          </Box>
          <Box flex={{ xs: "1 1 100%", md: "1 1 48%" }}>
            <FormControl fullWidth required>
              <InputLabel 
                id="serviceType-label" 
                sx={{ 
                  color: darkMode ? '#fff' : 'inherit',
                  fontSize: { xs: '0.9rem', md: '1rem' }
                }}
              >
                Tip Serviciu
              </InputLabel>
              <Select
                labelId="serviceType-label"
                name="serviceType"
                value={service.serviceType}
                onChange={handleSelectChange}
                label="Tip Serviciu"
                sx={{
                  ...textFieldSx,
                  '& .MuiSelect-select': {
                    color: darkMode ? '#fff' : 'inherit',
                    fontSize: { xs: '0.9rem', md: '1rem' }
                  },
                  '& .MuiMenuItem-root': {
                    color: darkMode ? '#fff' : 'inherit',
                    fontSize: { xs: '0.9rem', md: '1rem' }
                  }
                }}
              >
                {serviceTypes.map((type: any) => (
                  <MenuItem 
                    key={type.id} 
                    value={type.id}
                    sx={{
                      fontSize: { xs: '0.9rem', md: '1rem' },
                      color: darkMode ? '#fff' : 'inherit',
                      '&:hover': {
                        backgroundColor: darkMode ? '#555555' : '#f5f5f5',
                      }
                    }}
                  >
                    {type.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Box flex={{ xs: "1 1 100%", md: "1 1 48%" }}>
            <TextField 
              label="Preț (lei)" 
              name="price" 
              type="number" 
              value={service.price} 
              onChange={handleInputChange} 
              fullWidth 
              required
              sx={{
                ...textFieldSx,
                '& .MuiInputLabel-root': {
                  ...textFieldSx['& .MuiInputLabel-root'],
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
                '& .MuiOutlinedInput-input': {
                  ...textFieldSx['& .MuiOutlinedInput-input'],
                  fontSize: { xs: '0.9rem', md: '1rem' }
                }
              }}
            />
          </Box>
          <Box flex={{ xs: "1 1 100%", md: "1 1 48%" }}>
            <TextField 
              label="Durată (min.)" 
              name="duration" 
              type="number" 
              value={service.duration} 
              onChange={handleInputChange} 
              onKeyDown={(e) => {
                // Blochează introducerea semnului minus, plus, punctul și 0 ca primă cifră
                if (e.key === '-' || e.key === '+' || e.key === '.' || e.key === 'e' || e.key === 'E') {
                  e.preventDefault();
                }
                // Blochează 0 ca primă cifră (dar permite 0 în mijlocul numărului)
                if (e.key === '0' && (e.target as HTMLInputElement).value === '') {
                  e.preventDefault();
                }
              }}
              fullWidth 
              required
              inputProps={{
                min: 1,
                step: 1,
                pattern: '[1-9][0-9]*' // Doar numere naturale fără 0 la început
              }}
              sx={{
                ...textFieldSx,
                '& .MuiInputLabel-root': {
                  ...textFieldSx['& .MuiInputLabel-root'],
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
                '& .MuiOutlinedInput-input': {
                  ...textFieldSx['& .MuiOutlinedInput-input'],
                  fontSize: { xs: '0.9rem', md: '1rem' }
                }
              }}
            />
          </Box>
        </Box>

        {hasProductAccess && products.length > 0 && (
          <>
            <Typography 
              variant="subtitle1" 
              fontWeight="bold" 
              sx={{ 
                mb: { xs: 1, md: 2 },
                color: darkMode ? '#fff' : 'inherit',
                fontSize: { xs: '1rem', md: '1.1rem' },
                textAlign: 'center'
              }}
            >
              Produse de Consum
            </Typography>
            <Grid container spacing={2}>
              {products.filter((product: any) => product.productType?.name === 'Consum').map((product: any) => (
                <Grid item xs={12} sm={6} md={4} lg={2} key={product.id}>
                  <Card
                    sx={{
                      cursor: "pointer",
                      height: "100%",
                      borderRadius: 4,
                      color: service.selectedProducts.includes(product.id) 
                        ? "white" 
                        : darkMode ? '#fff' : '#1a1a66',
                      backgroundColor: service.selectedProducts.includes(product.id)
                        ? darkMode ? '#3b82f6' : '#1a1a66'
                        : darkMode ? '#333333' : '#f8f9fa',
                      "&:hover": { 
                        color: "white", 
                        backgroundColor: darkMode ? '#60a5fa' : '#4a4a99' 
                      },
                      border: service.selectedProducts.includes(product.id)
                        ? `2px solid ${darkMode ? '#3b82f6' : '#1a1a66'}`
                        : "2px solid transparent",
                      transition: "all 0.3s ease",
                    }}
                    onClick={() => handleProductSelect(product.id)}
                  >
                    <CardContent
                      sx={{
                        textAlign: "center",
                        p: { xs: 1, md: 3 },
                        "&:last-child": { pb: { xs: 1, md: 3 } },
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "center",
                        alignItems: "center",
                        height: { xs: "60px", md: "70px" },
                        minHeight: { xs: "60px", md: "70px" }
                      }}
                    >
                      <Typography 
                        variant="subtitle1" 
                        fontWeight="bold" 
                        sx={{ 
                          fontSize: { xs: '0.75rem', md: '0.875rem' }
                        }}
                      >
                        {product.name}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              ))}
            </Grid>
          </>
        )}
      </form>
    </Box>
  );
};

export default EditService;

