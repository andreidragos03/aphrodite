import React, { useEffect, useState, useContext } from "react";
import { Box, Button, TextField, FormControl, InputLabel, Select, MenuItem } from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../api/api";
import Swal from "sweetalert2";
import { ThemeContext } from '../../context/ThemeContext';
import { ArrowBack, Save } from "@mui/icons-material";
import { NotificationContext } from "../../context/NotificationContext";
import { useSocket } from "../../context/SocketContext";

const EditProduct: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { id } = useParams<{ id: string }>();
  const [product, setProduct] = useState({
    name: "",
    salePrice: "",
    purchasePrice: "",
    stock: "",
    productTypeId: ""
  });
  const [productTypes, setProductTypes] = useState<any[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();
  const { fetchNotifications } = useContext(NotificationContext);
  const { notifyDataChange } = useSocket();

  useEffect(() => {
    // Încărcăm tipurile de produse
    const fetchProductTypes = async () => {
      try {
        const response = await api.get('/products/product-types');
        setProductTypes(response.data);
      } catch (error) {
        console.error('Eroare la încărcarea tipurilor de produse:', error);
      }
    };
    
    fetchProductTypes();

    api.get(`/products/${id}`)
      .then(response => {
        const productData = response.data;
        setProduct({
          name: productData.name || "",
          salePrice: productData.salePrice?.toString() || "",
          purchasePrice: productData.purchasePrice?.toString() || "",
          stock: productData.stock?.toString() || "",
          productTypeId: productData.productTypeId?.toString() || ""
        });
      })
      .catch(error => {
        // Dacă produsul nu există, redirecționează la pagina de produse
        if (error.response?.status === 404 || error.response?.status === 400) {
          navigate("/products");
        } else {
          console.error("Eroare la încărcarea datelor produsului:", error);
          navigate("/products");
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
    setProduct({ ...product, [name]: value });
  };

  const handleSelectChange = (e: any) => {
    const valueString = String(e.target.value);
    setProduct({
      ...product,
      productTypeId: valueString,
      // Dacă se selectează "Consum", resetăm prețul de revânzare la 0
      // Pentru "Revânzare", lăsăm câmpul gol pentru ca utilizatorul să introducă valoarea
      salePrice: valueString === "2" ? "0" : ""
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (isSubmitting) return;
    
    const missingFields = [];
    if (!product.name) missingFields.push("Nume");
    if (!product.productTypeId) missingFields.push("Tip produs");
    if (!product.stock) missingFields.push("Stoc");
    if (!product.purchasePrice) missingFields.push("Preț de achiziție");
    // Prețul de revânzare este obligatoriu doar pentru produsele de tip "Revânzare"
    if (product.productTypeId === "1" && !product.salePrice) missingFields.push("Preț de revânzare");
    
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
      // Conversia corectă a tipurilor pentru backend
      const productData = {
        name: product.name.trim(),
        salePrice: product.productTypeId === "2" ? 0 : parseFloat(product.salePrice),
        purchasePrice: parseFloat(product.purchasePrice),
        stock: parseInt(product.stock),
        productTypeId: parseInt(product.productTypeId)
      };

      await api.post(`/products/${id}`, productData);
      
      // Notificăm alte tab-uri despre actualizarea produsului
      notifyDataChange('products', id, 'update');
      
      // Actualizăm notificările imediat
      await fetchNotifications();
      
      Swal.fire({
        title: 'Succes!',
        text: 'Produsul a fost actualizat cu succes!',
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
        navigate("/products");
      });
    } catch (error: any) {
      setIsSubmitting(false);
      console.error('Eroare la actualizarea produsului:', error);
      
      let errorMessage = 'A apărut o eroare la actualizarea produsului.';
      
      if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      } else if (error.message) {
        errorMessage = error.message;
      }
      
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
              onClick={() => navigate("/products")}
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
        <Box 
          display="flex" 
          flexWrap="wrap" 
          gap={{ xs: 2, md: 5 }}
        >
          <Box flex={{ xs: "1 1 100%", md: "1 1 48%" }}>
            <TextField
              label="Nume"
              name="name"
              value={product.name}
              onChange={handleChange}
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
            <FormControl fullWidth required sx={textFieldSx}>
              <InputLabel sx={{
                ...textFieldSx['& .MuiInputLabel-root'],
                fontSize: { xs: '0.9rem', md: '1rem' }
              }}>
                Tip produs
              </InputLabel>
              <Select
                value={product.productTypeId}
                onChange={handleSelectChange}
                label="Tip produs"
                sx={{
                  ...textFieldSx,
                  '& .MuiOutlinedInput-input': {
                    ...textFieldSx['& .MuiOutlinedInput-input'],
                    fontSize: { xs: '0.9rem', md: '1rem' }
                  }
                }}
              >
                {productTypes.map((type) => (
                  <MenuItem key={type.id} value={type.id.toString()}>
                    {type.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Box flex={{ xs: "1 1 100%", md: (product.productTypeId === "1") ? "1 1 32%" : "1 1 48%" }}>
            <TextField
              label="Preț de achiziție (lei)"
              name="purchasePrice"
              type="number"
              value={product.purchasePrice}
              onChange={handleChange}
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

          {(product.productTypeId === "1") && (
            <Box flex={{ xs: "1 1 100%", md: "1 1 32%" }}>
              <TextField
                label="Preț de revânzare (lei)"
                name="salePrice"
                type="number"
                value={product.salePrice}
                onChange={handleChange}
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
          )}
          <Box flex={{ xs: "1 1 100%", md: (product.productTypeId === "1") ? "1 1 32%" : "1 1 48%" }}>
            <TextField
              label="Stoc (buc.)"
              name="stock"
              type="number"
              value={product.stock}
              onChange={handleChange}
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
        </Box>
      </form>
    </Box>
  );
};

export default EditProduct;

