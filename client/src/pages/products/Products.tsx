import React, { useEffect, useState, useMemo, useContext } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import api from "../../api/api";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import ViewModuleIcon from '@mui/icons-material/ViewModule';
import ViewListIcon from '@mui/icons-material/ViewList';
import Category from '@mui/icons-material/Category';
import Payments from '@mui/icons-material/Payments';
import InventoryIcon from '@mui/icons-material/Inventory';
import LocalGroceryStoreIcon from '@mui/icons-material/LocalGroceryStore';
import StorefrontIcon from '@mui/icons-material/Storefront';

import { Box, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, IconButton, TableSortLabel, TablePagination, Checkbox, Dialog, DialogTitle, DialogContent, DialogActions, Typography, ButtonGroup, Divider, TextField, Card, CardContent, Autocomplete, Alert, Grid, ToggleButtonGroup, ToggleButton, useMediaQuery, Stack, CircularProgress, Tabs, Tab, Badge } from "@mui/material";
import Swal from "sweetalert2";
import RemoveIcon from "@mui/icons-material/Remove";
import CreditCardIcon from '@mui/icons-material/CreditCard';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import { ThemeContext } from '../../context/ThemeContext';
import { usePermissions } from "../../context/PermissionContext";
import { NotificationContext } from "../../context/NotificationContext";
import { useSocket } from "../../context/SocketContext";
import { useLocation as useLocationContext } from "../../context/LocationContext";

const Products: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { hasPermission } = usePermissions();
  const { fetchNotifications } = useContext(NotificationContext);
  const { socket, notifyDataChange } = useSocket();
  const { selectedLocationId } = useLocationContext();
  const [products, setProducts] = useState<any[]>([]);
  const [selectedTab, setSelectedTab] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<"asc" | "desc">(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedSort = localStorage.getItem(`user-${id}_productsSortOrder`);
      if (savedSort) {
        const { order: savedOrder } = JSON.parse(savedSort);
        return savedOrder || "asc";
      }
    }
    return "asc";
  });
  const [orderBy, setOrderBy] = useState<string>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedSort = localStorage.getItem(`user-${id}_productsSortOrder`);
      if (savedSort) {
        const { orderBy: savedOrderBy } = JSON.parse(savedSort);
        return savedOrderBy || "name";
      }
    }
    return "name";
  });
  const [page, setPage] = useState(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedPage = localStorage.getItem(`user-${id}_productsPage`);
      return savedPage ? parseInt(savedPage, 10) : 0;
    }
    return 0;
  });
  const [rowsPerPage, setRowsPerPage] = useState(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedRowsPerPage = localStorage.getItem(`user-${id}_productsRowsPerPage`);
      return savedRowsPerPage ? parseInt(savedRowsPerPage, 10) : 25;
    }
    return 8;
  });
  const [clients, setClients] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [selectedClient, setSelectedClient] = useState<string>("");
  const [selectedEmployee, setSelectedEmployee] = useState<string>("");
  const [selectedProducts, setSelectedProducts] = useState<{[key: number]: {
    product: any,
    quantity: number
  }}>({});
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEarningModalOpen, setIsEarningModalOpen] = useState(false);
  const [earningMethod, setEarningMethod] = useState<'cash' | 'card' | 'both'>('cash');
  const [cashAmount, setCashAmount] = useState<string>('');
  const [discountPercent, setDiscountPercent] = useState<string>('0');
  const [isProcessingEarning, setIsProcessingEarning] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const location = useLocation();
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedViewMode = localStorage.getItem(`user-${id}_productsViewMode`);
      return savedViewMode === 'cards' ? 'cards' : 'table';
    }
    return 'table';
  });
  const isLargeScreen = useMediaQuery('(min-width:1200px)');

  const navigate = useNavigate();

  useEffect(() => {
    const loadData = async () => {
      // Nu reîncărca dacă avem deja produse
      if (products.length > 0) {
        setLoading(false);
        return;
      }
      
      setLoading(true);
      try {
        await Promise.all([fetchClients(), fetchEmployees()]);
        
        // După ce avem tipurile, încărcăm produsele pentru primul tab (Revânzare)
        await fetchProducts(1);
      } catch {
        // Handle error silently
      } finally {
        setLoading(false);
      }
    };

    loadData();
    
    if (location.state?.highlight) {
      setHighlightedId(location.state.highlight);
      setSearchTerm(location.state.searchTerm);
      
      if (location.state.targetPage !== undefined) {
        setPage(location.state.targetPage);
      }
      
      setTimeout(() => {
        const element = document.getElementById(`product-${location.state.highlight}`);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
    }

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
        .swal-mobile-cancel-button {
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
  }, [location, rowsPerPage, selectedLocationId]);

  // Reset page when location changes
  useEffect(() => {
    setPage(0);
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_productsPage`, '0');
    }
  }, [selectedLocationId]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_productsSortOrder`, JSON.stringify({ order, orderBy }));
    }
  }, [order, orderBy]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_productsPage`, page.toString());
    }
  }, [page]);

  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = (data: { type: string, action?: string }) => {
      if (data.type === 'products') {
        
        api.get("/products")
          .then((response) => {
            const newProducts = response.data;
            setProducts(newProducts);
            
            if (data.action === 'delete') {
              const newTotalPages = Math.ceil(newProducts.length / rowsPerPage);
              if (page >= newTotalPages && newTotalPages > 0) {
                setPage(Math.max(0, newTotalPages - 1));
              }
            }
          })
      }
    };
    
    socket.on('refreshData', handleRefreshData);
    
    return () => {
      socket.off('refreshData', handleRefreshData);
    };
  }, [socket, page, rowsPerPage]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_productsViewMode`, viewMode);
    }
  }, [viewMode]);

  // Force cards view on smaller screens
  useEffect(() => {
    if (!isLargeScreen && viewMode === 'table') {
      setViewMode('cards');
    }
  }, [isLargeScreen, viewMode]);

  // Set default discount based on client type
  useEffect(() => {
    if (selectedClient && clients.length > 0) {
      const selectedClientData = clients.find(c => c.id === selectedClient);
      if (selectedClientData?.clientType?.name) {
        const defaultDiscount = getDefaultDiscount(selectedClientData.clientType.name);
        setDiscountPercent(defaultDiscount);
      }
    }
  }, [selectedClient, clients]);

  const fetchProducts = async (productTypeId?: number) => {
    try {
      let url = "/products";
      if (productTypeId) {
        url += `?productTypeId=${productTypeId}`;
      }
      const response = await api.get(url);
      const newProducts = response.data;
      setProducts(newProducts);
      
      const totalPages = Math.ceil(newProducts.length / rowsPerPage);
      if (page >= totalPages && totalPages > 0) {
        setPage(Math.max(0, totalPages - 1));
      }
    } catch {
      // Handle error silently
    }
  };


  const handleTabChange = async (_event: React.SyntheticEvent, newValue: number) => {
    setSelectedTab(newValue);
    setPage(0); // Reset page când schimbăm tab-ul
    
    // Determinăm productTypeId bazat pe tab (ordinea: Revânzare, Consum)
    let productTypeId: number;
    if (newValue === 0) {
      productTypeId = 1; // Revânzare
    } else {
      productTypeId = 2; // Consum
    }
    
    await fetchProducts(productTypeId);
  };

  const fetchClients = async () => {
    try {
      const response = await api.get("/clients");
      setClients(response.data);
    } catch {
      // Handle error silently
    }
  };

  const fetchEmployees = async () => {
    try {
      const response = await api.get("/employees/employee-autocomplete");
      // Filtrează angajații pentru a include doar Specialiștii
      const filteredEmployees = response.data.filter((employee: any) => 
        employee.employeeServices?.length > 0
      );
      setEmployees(filteredEmployees);
    } catch {
      // Handle error silently
    }
  };

  const handleDelete = (id: number) => {
    if (isDeleting) return;
    
    Swal.fire({
      title: "Ești sigur că vrei să ștergi produsul?",
      text: "Această acțiune nu poate fi anulată!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
      cancelButtonColor: "#d33",
      confirmButtonText: "Da, șterge-l!",
      cancelButtonText: "Renunță",
      width: window.innerWidth < 768 ? '90%' : '700px',
      background: darkMode ? '#1e1e1e' : '#fff',
      color: darkMode ? '#fff' : '#000',
      customClass: {
        popup: 'swal-mobile-popup',
        title: 'swal-mobile-title',
        htmlContainer: 'swal-mobile-text',
        confirmButton: 'swal-mobile-button',
        cancelButton: 'swal-mobile-button'
      }
    }).then((result) => {
      if (result.isConfirmed) {
        setIsDeleting(true);
        api
          .delete(`/products/${id}`)
          .then(async () => {
            notifyDataChange('products', id.toString(), 'delete');
            
            fetchProducts();
            
            await fetchNotifications();
            
            const newTotalPages = Math.ceil((products.length - 1) / rowsPerPage);
            if (page >= newTotalPages) {
              setPage(Math.max(0, newTotalPages - 1));
            }
            
            setIsDeleting(false);
            Swal.fire({
              title: "Produs șters!",
              text: "Produsul a fost șters cu succes!",
              icon: "success",
              confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
              confirmButtonText: "Închide",
              width: window.innerWidth < 768 ? '90%' : '500px',
              background: darkMode ? '#1e1e1e' : '#fff',
              color: darkMode ? '#fff' : '#000',
              customClass: {
                popup: 'swal-mobile-popup',
                title: 'swal-mobile-title',
                htmlContainer: 'swal-mobile-text',
                confirmButton: 'swal-mobile-button'
              }
            });
          })
          .catch((error) => {
            setIsDeleting(false);
            let errorMessage = error.response?.data?.message || "A apărut o eroare la ștergerea produsului";
            
            Swal.fire({
              title: "Eroare",
              text: errorMessage,
              icon: "error",
              confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
              confirmButtonText: "Închide",
              width: window.innerWidth < 768 ? '90%' : '500px',
              background: darkMode ? '#1e1e1e' : '#fff',
              color: darkMode ? '#fff' : '#000',
              customClass: {
                popup: 'swal-mobile-popup',
                title: 'swal-mobile-title',
                htmlContainer: 'swal-mobile-text',
                confirmButton: 'swal-mobile-button'
              }
            });
          });
      }
    });
  };

  const sortedProducts = [...products].sort((a, b) => {
    if (a[orderBy] < b[orderBy]) return order === "asc" ? -1 : 1;
    if (a[orderBy] > b[orderBy]) return order === "asc" ? 1 : -1;
    return 0;
  });

  const paginatedProducts = sortedProducts.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

  const handleSortRequest = (property: string) => {
    const isAsc = orderBy === property && order === "asc";
    setOrder(isAsc ? "desc" : "asc");
    setOrderBy(property);
  };

  const handleChangePage = (_: unknown, newPage: number) => {
    setPage(newPage);
    
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_productsPage`, newPage.toString());
    }
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newRowsPerPage = parseInt(event.target.value, 10);
    setRowsPerPage(newRowsPerPage);
    setPage(0);
    
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_productsRowsPerPage`, newRowsPerPage.toString());
    }
  };

  const handleProductSelect = (product: any, event?: React.ChangeEvent<HTMLInputElement> | React.MouseEvent) => {
    if (event) {
      event.stopPropagation();
    }
    
    setSelectedProducts(prev => {
      if (prev[product.id]) {
        const { [product.id]: _, ...rest } = prev;
        return rest;
      }
      return {
        ...prev,
        [product.id]: {
          product,
          quantity: 1
        }
      };
    });
  };

  const handleQuantityChange = (productId: number, change: number) => {
    setSelectedProducts(prev => {
      const currentQuantity = prev[productId]?.quantity || 0;
      const newQuantity = Math.max(1, Math.min(
        currentQuantity + change,
        prev[productId]?.product.stock || 0
      ));
      
      return {
        ...prev,
        [productId]: {
          ...prev[productId],
          quantity: newQuantity
        }
      };
    });
  };

  const calculateTotal = () => {
    return Number(Object.values(selectedProducts).reduce((total, { product, quantity }) => {
      // Doar produsele de tip "Revânzare" contribuie la total
      if (product.productType?.name === 'Revânzare') {
        return total + (product.salePrice * quantity);
      }
      return total;
    }, 0).toFixed(2));
  };

  const calculateTotalWithDiscount = () => {
    const subtotal = calculateTotal();
    const discountValue = discountPercent === '' ? 0 : Number(discountPercent);
    return Number((subtotal * (1 - discountValue / 100)).toFixed(2));
  };

  const calculateCardAmount = () => {
    const totalWithDiscount = calculateTotalWithDiscount();
    if (totalWithDiscount < 2) {
      return Number((totalWithDiscount / 2).toFixed(2));
    }
    const cashValue = cashAmount === '' ? 0 : Number(cashAmount);
    return Number((Math.max(0, totalWithDiscount - cashValue)).toFixed(2));
  };

  const getClientTypeColors = (clientType: string) => {
    switch (clientType?.toLowerCase()) {
      case 'bronze':
        return {
          backgroundColor: darkMode ? '#8B4513' : '#CD853F',
          borderColor: darkMode ? '#A0522D' : '#8B4513',
          focusColor: darkMode ? '#CD853F' : '#8B4513'
        };
      case 'silver':
        return {
          backgroundColor: darkMode ? '#708090' : '#C0C0C0',
          borderColor: darkMode ? '#778899' : '#708090',
          focusColor: darkMode ? '#C0C0C0' : '#708090'
        };
      case 'gold':
        return {
          backgroundColor: darkMode ? '#B8860B' : '#FFD700',
          borderColor: darkMode ? '#DAA520' : '#B8860B',
          focusColor: darkMode ? '#FFD700' : '#B8860B'
        };
      case 'premium':
        return {
          backgroundColor: darkMode ? '#1E90FF' : '#00BFFF',
          borderColor: darkMode ? '#4169E1' : '#1E90FF',
          focusColor: darkMode ? '#00BFFF' : '#1E90FF'
        };
      default:
        return {
          backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
          borderColor: darkMode ? '#3b82f6' : '#1a1a66',
          focusColor: darkMode ? '#3b82f6' : '#1a1a66'
        };
    }
  };

  const getDefaultDiscount = (clientType: string) => {
    switch (clientType?.toLowerCase()) {
      case 'silver':
        return '5';
      case 'gold':
        return '7';
      case 'premium':
        return '10';
      default:
        return '0';
    }
  };

  const removeProduct = (productId: number) => {
    setSelectedProducts(prev => {
      const { [productId]: _, ...rest } = prev;
      if (Object.keys(rest).length === 0) {
        setIsModalOpen(false);
      }
      return rest;
    });
  };

  const handleSaleSubmit = async () => {
    // Verificăm dacă nu se procesează deja o încasare
    if (isProcessingEarning) return;
    
    // Marcăm că procesarea a început
    setIsProcessingEarning(true);
    
    // Închidem modalul înainte de a începe procesarea
    setIsEarningModalOpen(false);

    // Afișăm loading alert
    Swal.fire({
      title: 'Revânzare în curs...',
      text: 'Se finalizează revânzarea și se înregistrează încasarea. Te rugăm să aștepți.',
      icon: 'info',
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      },
      width: window.innerWidth < 768 ? '90%' : '600px',
      background: darkMode ? '#1e1e1e' : '#fff',
      color: darkMode ? '#fff' : '#000',
      customClass: {
        popup: 'swal-mobile-popup',
        title: 'swal-mobile-title',
        htmlContainer: 'swal-mobile-text'
      }
    });

    try {
      const productUpdates = Object.entries(selectedProducts).map(([id, { quantity }]) => ({
        id: Number(id),
        quantity
      }));

      const earningData = {
        earningTypeId: 1,
        clientId: selectedClient,
        employeeId: selectedEmployee,
        description: `${Object.values(selectedProducts)
          .map(({ product, quantity }) => `${product.name} (${quantity} buc.)`)
          .join(', ')}`,
        totalPrice: Number(calculateTotalWithDiscount().toFixed(2)),
        cash: earningMethod === 'card' ? 0 : 
              earningMethod === 'cash' ? Number(calculateTotalWithDiscount().toFixed(2)) : 
              Number(Number(cashAmount).toFixed(2)),
        card: earningMethod === 'cash' ? 0 : 
              earningMethod === 'card' ? Number(calculateTotalWithDiscount().toFixed(2)) : 
              Number(calculateCardAmount().toFixed(2)),
        discount: Number((calculateTotal() - calculateTotalWithDiscount()).toFixed(2))
      };

      // Executăm operațiunile în paralel pentru a optimiza viteza
      const promises = [
        api.post(`/products/update-stock`, { products: productUpdates }),
        api.post('/earnings', earningData)
      ];

      // Așteptăm ca toate operațiunile să se termine
      const results = await Promise.all(promises);
      const earningResponse = results[1]; // Încasarea este al doilea element
      
      // Notificări (acestea nu întârzie UI-ul)
      notifyDataChange('products', undefined, 'update');
      notifyDataChange('earnings', earningResponse.data.id, 'create');
      notifyDataChange('clients', selectedClient.toString(), 'update');

      // Actualizăm datele local (fără să așteptăm)
      fetchProducts();
      fetchNotifications();
      
      // Curățăm state-ul (modalul este deja închis)
      setSelectedProducts({});
      setSelectedClient("");
      setSelectedEmployee("");
      setCashAmount('');
      setDiscountPercent('0');
      setEarningMethod('cash');
      setIsProcessingEarning(false);

      // Afișăm mesajul de succes
      Swal.fire({
        title: 'Revânzare finalizată!',
        text: 'Revânzarea a fost finalizată cu succes și încasarea a fost înregistrată!',
        icon: 'success',
        confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
        confirmButtonText: 'Închide',
        width: window.innerWidth < 768 ? '90%' : '600px',
        background: darkMode ? '#1e1e1e' : '#fff',
        color: darkMode ? '#fff' : '#000',
        customClass: {
          popup: 'swal-mobile-popup',
          title: 'swal-mobile-title',
          htmlContainer: 'swal-mobile-text',
          confirmButton: 'swal-mobile-button'
        }
      });
    } catch {
      // În caz de eroare, resetăm loading-ul și afișăm eroarea
      setIsProcessingEarning(false);
      Swal.fire({
        title: 'Eroare!',
        text: 'A apărut o problemă la finalizarea vânzării.',
        icon: 'error',
        confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
        confirmButtonText: 'Închide',
        width: window.innerWidth < 768 ? '90%' : '500px',
        background: darkMode ? '#1e1e1e' : '#fff',
        color: darkMode ? '#fff' : '#000',
        customClass: {
          popup: 'swal-mobile-popup',
          title: 'swal-mobile-title',
          htmlContainer: 'swal-mobile-text',
          confirmButton: 'swal-mobile-button'
        }
      }).then(() => {
        // După închiderea erorii, redeschide modalul de plată
        setIsEarningModalOpen(true);
      });
    }
  };

  const SaleModal = useMemo(() => (
    <Dialog 
      open={isModalOpen}
      onClose={() => {
        setIsModalOpen(false);
        setSelectedClient("");
        setSelectedEmployee("");
      }}
      maxWidth="md"
      fullWidth
      PaperProps={{
        style: {
          backgroundColor: darkMode ? '#1e1e1e' : '#fff',
          margin: window.innerWidth < 768 ? '8px' : 'auto',
          width: window.innerWidth < 768 ? '90%' : undefined,
          maxHeight: window.innerWidth < 768 ? 'calc(100vh - 32px)' : undefined
        }
      }}
    >
      <DialogTitle sx={{ 
        backgroundColor: darkMode ? "#3b82f6" : "#1a1a66", 
        color: "white", 
        textAlign: "center",
        fontSize: { xs: '1.1rem', sm: '1.25rem' },
        padding: { xs: '12px 16px', sm: '16px 24px' }
      }}>
        Revânzare Produse
      </DialogTitle>
      <DialogContent sx={{ 
        mt: 2, 
        color: darkMode ? '#fff' : 'inherit',
        padding: { xs: '8px 16px', sm: '16px 24px' },
        maxHeight: { xs: 'calc(100vh - 200px)', sm: 'none' },
        overflowY: 'auto'
      }}>
        <Box display="flex" flexWrap="wrap" gap={{ xs: 1, sm: 2 }} mt={1} mb={3}>
          <Box flex={{ xs: '1 1 100%', sm: '1 1 48%' }}>
            <Autocomplete
              options={clients}
              getOptionLabel={(client: any) => `${client.firstName} ${client.lastName}`}
              getOptionKey={(client: any) => client.id}
              value={clients.find((client: any) => client.id === selectedClient) || null}
              onChange={(_, newValue: any) => {
                setSelectedClient(newValue ? newValue.id : "");
              }}
              noOptionsText="Niciun client găsit"
              ListboxProps={{
                style: { maxHeight: '195px' }
              }}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Client"
                  fullWidth
                  InputLabelProps={{
                    style: {
                      color: darkMode ? '#fff' : 'inherit'
                    }
                  }}
                  InputProps={{
                    ...params.InputProps,
                    style: {
                      color: darkMode ? '#fff' : 'inherit'
                    }
                  }}
                />
              )}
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
                  fontSize: { xs: '0.875rem', sm: '1rem' }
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
                '.MuiSvgIcon-root': {
                  color: darkMode ? '#fff' : 'inherit',
                },
              }}
            />
          </Box>
          <Box flex={{ xs: '1 1 100%', sm: '1 1 48%' }}>
            <Autocomplete
              options={employees}
              getOptionLabel={(employee: any) => `${employee.firstName} ${employee.lastName}`}
              getOptionKey={(employee: any) => employee.id}
              value={employees.find((employee: any) => employee.id === selectedEmployee) || null}
              onChange={(_, newValue: any) => {
                setSelectedEmployee(newValue ? newValue.id : "");
              }}
              noOptionsText="Niciun angajat găsit"
              ListboxProps={{
                style: { maxHeight: '195px' }
              }}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Angajat"
                  fullWidth
                  InputLabelProps={{
                    style: {
                      color: darkMode ? '#fff' : 'inherit'
                    }
                  }}
                  InputProps={{
                    ...params.InputProps,
                    style: {
                      color: darkMode ? '#fff' : 'inherit'
                    }
                  }}
                />
              )}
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
                  fontSize: { xs: '0.875rem', sm: '1rem' }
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
                '.MuiSvgIcon-root': {
                  color: darkMode ? '#fff' : 'inherit',
                },
              }}
            />
          </Box>
        </Box>
        
        {Object.values(selectedProducts).map(({ product, quantity }) => (
          <Box key={product.id} sx={{ mb: 2 }}>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2 }}>
              <Typography sx={{ color: darkMode ? '#fff' : 'inherit' }}>
                {product.name}
              </Typography>
              <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                <ButtonGroup sx={{
                  '& .MuiButtonGroup-grouped': {
                    borderColor: darkMode ? 'rgba(255, 255, 255, 0.23)' : 'rgba(0, 0, 0, 0.23)',
                  }
                }}>
                  <IconButton 
                    onClick={() => handleQuantityChange(product.id, -1)}
                    disabled={quantity <= 1}
                    sx={{ 
                      color: darkMode ? (quantity <= 1 ? 'rgba(255, 255, 255, 0.3)' : 'rgba(255, 255, 255, 0.7)') : 'inherit' 
                    }}
                  >
                    <RemoveIcon />
                  </IconButton>
                  <Box sx={{ 
                    px: 1, 
                    py: 1, 
                    color: darkMode ? '#fff' : 'inherit',
                  }}>
                    {quantity}
                  </Box>
                  <IconButton 
                    onClick={() => handleQuantityChange(product.id, 1)}
                    disabled={quantity >= product.stock}
                    sx={{ 
                      color: darkMode ? (quantity >= product.stock ? 'rgba(255, 255, 255, 0.3)' : 'rgba(255, 255, 255, 0.7)') : 'inherit' 
                    }}
                  >
                    <AddIcon />
                  </IconButton>
                </ButtonGroup>
                <IconButton 
                  onClick={() => removeProduct(product.id)}
                  sx={{ color: '#d33' }}
                >
                  <DeleteIcon />
                </IconButton>
              </Box>
            </Box>
            <Typography sx={{ color: darkMode ? '#fff' : 'inherit' }}>
              Subtotal: {product.productType?.name === 'Revânzare' ? (product.salePrice * quantity).toFixed(2) : '0.00'} lei
            </Typography>
            <Divider sx={{ 
              mt: 2,
              borderColor: darkMode ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.12)'
            }}/>
          </Box>
        ))}
        <Typography variant="h6" sx={{ mt: 2, color: darkMode ? '#fff' : 'inherit' }}>
          Total: {calculateTotal().toFixed(2)} lei
        </Typography>
      </DialogContent>
      <DialogActions sx={{ 
        justifyContent: "center", 
        mb: 2,
        padding: { xs: '8px 16px', sm: '16px 24px' },
        gap: { xs: 0.5, sm: 1 },
        flexDirection: 'row'
      }}>
        <Button 
          onClick={async () => {
            setIsModalOpen(false);

            if (!selectedClient) {
              await Swal.fire({
                title: 'Eroare!',
                text: 'Vă rugăm să selectați un client!',
                icon: 'error',
                confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
                confirmButtonText: 'Închide',
                width: window.innerWidth < 768 ? '90%' : '500px',
                background: darkMode ? '#1e1e1e' : '#fff',
                color: darkMode ? '#fff' : '#000',
                customClass: {
                  popup: 'swal-mobile-popup',
                  title: 'swal-mobile-title',
                  htmlContainer: 'swal-mobile-text',
                  confirmButton: 'swal-mobile-button'
                }
              });
              setIsModalOpen(true);
              return;
            }
            
            if (!selectedEmployee) {
              await Swal.fire({
                title: 'Eroare!',
                text: 'Vă rugăm să selectați un angajat!',
                icon: 'error',
                confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
                confirmButtonText: 'Închide',
                width: window.innerWidth < 768 ? '90%' : '500px',
                background: darkMode ? '#1e1e1e' : '#fff',
                color: darkMode ? '#fff' : '#000',
                customClass: {
                  popup: 'swal-mobile-popup',
                  title: 'swal-mobile-title',
                  htmlContainer: 'swal-mobile-text',
                  confirmButton: 'swal-mobile-button'
                }
              });
              setIsModalOpen(true);
              return;
            }

            if (Object.keys(selectedProducts).length === 0) {
              await Swal.fire({
                title: 'Eroare!',
                text: 'Nu ați selectat niciun produs!',
                icon: 'error',
                confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
                confirmButtonText: 'Închide',
                width: window.innerWidth < 768 ? '90%' : '500px',
                background: darkMode ? '#1e1e1e' : '#fff',
                color: darkMode ? '#fff' : '#000',
                customClass: {
                  popup: 'swal-mobile-popup',
                  title: 'swal-mobile-title',
                  htmlContainer: 'swal-mobile-text',
                  confirmButton: 'swal-mobile-button'
                }
              });
              setIsModalOpen(true);
              return;
            }

            setIsEarningModalOpen(true);
          }}
          sx={{ 
            backgroundColor: darkMode ? "#3b82f6" : "#1a1a66", 
            color: "white", 
            "&:hover": { backgroundColor: darkMode ? "#60a5fa" : "#333399" }, 
            textTransform: 'none',
            fontSize: { xs: '0.8rem', sm: '0.9rem' },
            padding: { xs: '6px 16px', sm: '8px 22px' },
            minWidth: '120px'
          }}
        >
          Continuă
        </Button>
        <Button 
          onClick={() => {
            setIsModalOpen(false);
            setSelectedClient("");
            setSelectedEmployee("");
          }}
          sx={{ 
            backgroundColor: "#dd3333", 
            color: "white", 
            "&:hover": { backgroundColor: "#ff6666" }, 
            textTransform: 'none',
            fontSize: { xs: '0.8rem', sm: '0.9rem' },
            padding: { xs: '6px 16px', sm: '8px 22px' },
            minWidth: '120px'
          }}
        >
          Renunță
        </Button>
      </DialogActions>
    </Dialog>
  ), [isModalOpen, selectedProducts, selectedClient, selectedEmployee, handleQuantityChange, removeProduct, darkMode, clients, employees]);

  const EarningModal = useMemo(() => (
    <Dialog 
      open={isEarningModalOpen}
      onClose={() => {
        setIsEarningModalOpen(false);
        setSelectedProducts({});
        setCashAmount('');
        setDiscountPercent('0');
        setEarningMethod('cash');
      }}
      maxWidth="md"
      fullWidth
      PaperProps={{
        style: {
          backgroundColor: darkMode ? '#1e1e1e' : '#fff',
          margin: window.innerWidth < 768 ? '8px' : 'auto',
          width: window.innerWidth < 768 ? '90%' : undefined,
          maxHeight: window.innerWidth < 768 ? 'calc(100vh - 32px)' : undefined
        }
      }}
    >
      <DialogTitle sx={{ 
        backgroundColor: darkMode ? "#3b82f6" : "#1a1a66", 
        color: "white", 
        textAlign: "center",
        fontSize: { xs: '1.1rem', sm: '1.25rem' },
        padding: { xs: '12px 16px', sm: '16px 24px' }
      }}>
        Încasare Produse
      </DialogTitle>
      <DialogContent sx={{ 
        mt: 2, 
        color: darkMode ? '#fff' : 'inherit',
        padding: { xs: '8px 16px', sm: '16px 24px' },
        maxHeight: { xs: 'calc(100vh - 200px)', sm: 'none' },
        overflowY: 'auto'
      }}>
        <Box sx={{ mb: 3 }}>
          <Typography variant="h6" sx={{ 
            mb: 1, 
            color: darkMode ? '#fff' : 'inherit',
            fontSize: { xs: '1rem', sm: '1.25rem' }
          }}>
            Metoda de Plată
          </Typography>
          <Box sx={{ 
            display: 'flex', 
            gap: { xs: 1, sm: 2 }, 
            mb: 3,
            flexDirection: { xs: 'column', sm: 'row' }
          }}>
            <Card 
              sx={{ 
                flex: { xs: '1 1 100%', sm: 1 },
                cursor: 'pointer',
                color: earningMethod === 'cash' 
                  ? 'white' 
                  : darkMode ? '#fff' : '#1a1a66',
                backgroundColor: earningMethod === 'cash' 
                  ? (darkMode ? '#3b82f6' : '#1a1a66') 
                  : darkMode ? '#333333' : '#f8f9fa',
                '&:hover': { 
                  color: 'white', 
                  backgroundColor: darkMode ? '#60a5fa' : '#4a4a99' 
                },
                borderRadius: 4,
                border: earningMethod === 'cash' 
                  ? `2px solid ${darkMode ? '#3b82f6' : '#1a1a66'}` 
                  : '2px solid transparent',
                transition: 'all 0.3s ease',
              }}
              onClick={() => setEarningMethod('cash')}
            >
              <CardContent sx={{ 
                display: 'flex', 
                justifyContent: 'center',
                gap: 1,
                p: { xs: 1.5, sm: 2 },
                '&:last-child': { pb: { xs: 1.5, sm: 2 } }
              }}>
                <Payments sx={{ fontSize: { xs: 24, sm: 30 } }} />
                <Typography sx={{ 
                  display: 'flex', 
                  alignItems: 'center',
                  fontSize: { xs: '0.9rem', sm: '1rem' }
                }}>Cash</Typography>
              </CardContent>
            </Card>

            <Card 
              sx={{ 
                flex: { xs: '1 1 100%', sm: 1 },
                cursor: 'pointer',
                color: earningMethod === 'card' 
                  ? 'white' 
                  : darkMode ? '#fff' : '#1a1a66',
                backgroundColor: earningMethod === 'card' 
                  ? (darkMode ? '#3b82f6' : '#1a1a66') 
                  : darkMode ? '#333333' : '#f8f9fa',
                '&:hover': { 
                  color: 'white', 
                  backgroundColor: darkMode ? '#60a5fa' : '#4a4a99' 
                },
                borderRadius: 4,
                border: earningMethod === 'card' 
                  ? `2px solid ${darkMode ? '#3b82f6' : '#1a1a66'}` 
                  : '2px solid transparent',
                transition: 'all 0.3s ease',
              }}
              onClick={() => setEarningMethod('card')}
            >
              <CardContent sx={{ 
                display: 'flex', 
                justifyContent: 'center',
                gap: 1,
                p: { xs: 1.5, sm: 2 },
                '&:last-child': { pb: { xs: 1.5, sm: 2 } }
              }}>
                <CreditCardIcon sx={{ fontSize: { xs: 24, sm: 30 } }} />
                <Typography sx={{ 
                  display: 'flex', 
                  alignItems: 'center',
                  fontSize: { xs: '0.9rem', sm: '1rem' }
                }}>Card</Typography>
              </CardContent>
            </Card>

            <Card 
              sx={{ 
                flex: { xs: '1 1 100%', sm: 1 },
                cursor: 'pointer',
                color: earningMethod === 'both' 
                  ? 'white' 
                  : darkMode ? '#fff' : '#1a1a66',
                backgroundColor: earningMethod === 'both' 
                  ? (darkMode ? '#3b82f6' : '#1a1a66') 
                  : darkMode ? '#333333' : '#f8f9fa',
                '&:hover': { 
                  color: 'white', 
                  backgroundColor: darkMode ? '#60a5fa' : '#4a4a99' 
                },
                borderRadius: 4,
                border: earningMethod === 'both' 
                  ? `2px solid ${darkMode ? '#3b82f6' : '#1a1a66'}` 
                  : '2px solid transparent',
                transition: 'all 0.3s ease',
              }}
              onClick={() => setEarningMethod('both')}
            >
              <CardContent sx={{ 
                display: 'flex', 
                justifyContent: 'center',
                gap: 1,
                p: { xs: 1.5, sm: 2 },
                '&:last-child': { pb: { xs: 1.5, sm: 2 } }
              }}>
                <AccountBalanceWalletIcon sx={{ fontSize: { xs: 24, sm: 30 } }} />
                <Typography sx={{ 
                  display: 'flex', 
                  alignItems: 'center',
                  fontSize: { xs: '0.9rem', sm: '1rem' }
                }}>Cash & Card</Typography>
              </CardContent>
            </Card>
          </Box>
        </Box>

        {earningMethod === 'both' && (
          <Box sx={{ 
            mb: 3, 
            display: 'flex', 
            gap: { xs: 1, sm: 2 },
            flexDirection: { xs: 'column', sm: 'row' }
          }}>
            <TextField
              type="number"
              label="Suma Cash"
              value={cashAmount}
              onChange={(e) => {
                setCashAmount(e.target.value);
              }}
              onBlur={() => {
                const total = calculateTotalWithDiscount();
                if (cashAmount === '') {
                  if (total < 2) {
                    setCashAmount((total / 2).toFixed(2));
                  } else {
                    setCashAmount('1');
                  }
                } else {
                  const value = Math.max(0, Number(cashAmount));
                  if (total < 2) {
                    setCashAmount((total / 2).toFixed(2));
                  } else {
                    const limitedValue = Math.min(Math.max(1, value), total - 1);
                    setCashAmount(limitedValue.toFixed(2));
                  }
                }
              }}
              InputProps={{ 
                inputProps: { 
                  min: 0,
                  step: "0.01",
                  max: calculateTotalWithDiscount() < 2 ? calculateTotalWithDiscount() / 2 : calculateTotalWithDiscount() - 1
                },
                style: {
                  color: darkMode ? '#fff' : 'inherit'
                }
              }}
              InputLabelProps={{
                style: {
                  color: darkMode ? '#fff' : 'inherit'
                }
              }}
              sx={{
                '& .MuiOutlinedInput-root': {
                  '& fieldset': {
                    borderColor: darkMode ? 'rgba(255, 255, 255, 0.23)' : 'rgba(0, 0, 0, 0.23)',
                  },
                  '&:hover fieldset': {
                    borderColor: darkMode ? 'rgba(255, 255, 255, 0.5)' : 'rgba(0, 0, 0, 0.5)',
                  },
                  '&.Mui-focused fieldset': {
                    borderColor: darkMode ? '#3b82f6' : '#1a1a66',
                  },
                },
              }}
              fullWidth
            />
            <TextField
              type="number"
              label="Suma Card"
              value={calculateCardAmount().toFixed(2)}
              InputProps={{ 
                inputProps: { 
                  min: 0,
                  step: "0.01"
                },
                style: {
                  color: darkMode ? 'rgba(255, 255, 255, 0.5)' : 'inherit'
                }
              }}
              InputLabelProps={{
                style: {
                  color: darkMode ? '#fff' : 'inherit'
                }
              }}
              sx={{
                '& .MuiOutlinedInput-root': {
                  '& fieldset': {
                    borderColor: darkMode ? 'rgba(255, 255, 255, 0.23)' : 'rgba(0, 0, 0, 0.23)',
                  },
                },
              }}
              fullWidth
              disabled
            />
          </Box>
        )}

        <Box sx={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          flexDirection: 'row',
          gap: 2,
          flexWrap: { xs: 'wrap', sm: 'nowrap' }
        }}>
          <Typography variant="h6" sx={{ 
            mt: 1, 
            color: darkMode ? '#fff' : 'inherit',
            fontSize: { xs: '1rem', sm: '1.25rem' },
            minWidth: 'fit-content'
          }}>
            Total: {calculateTotalWithDiscount().toFixed(2)} lei
          </Typography>
          <TextField
            type="number"
            label="Discount (%)"
            value={discountPercent}
            onChange={(e) => {
              setDiscountPercent(e.target.value);
            }}
            onBlur={() => {
              if (discountPercent === '') {
                setDiscountPercent('0');
              } else {
                const value = Math.min(100, Math.max(0, Number(discountPercent)));
                setDiscountPercent(value.toString());
              }
            }}
            InputProps={{ 
              inputProps: { 
                min: 0,
                max: 100,
                step: "1"
              },
              style: {
                color: darkMode ? '#fff' : 'inherit'
              }
            }}
            InputLabelProps={{
              style: {
                color: darkMode ? '#fff' : 'inherit'
              }
            }}
            sx={{ 
              width: { xs: '120px', sm: '140px' },
              '& .MuiInputLabel-root': {
                color: `${darkMode ? '#fff' : '#000'} !important`,
                '&.Mui-focused': {
                  color: `${darkMode ? '#fff' : '#000'} !important`,
                },
              },
              '& .MuiOutlinedInput-root': {
                '& fieldset': {
                  borderColor: `${selectedClient ? 
                    getClientTypeColors(clients.find(c => c.id === selectedClient)?.clientType?.name || '')?.borderColor : 
                    (darkMode ? 'rgba(255, 255, 255, 0.23)' : 'rgba(0, 0, 0, 0.23)')} !important`,
                  borderWidth: selectedClient ? '2px' : '1px',
                },
                '&:hover fieldset': {
                  borderColor: `${selectedClient ? 
                    getClientTypeColors(clients.find(c => c.id === selectedClient)?.clientType?.name || '')?.focusColor : 
                    (darkMode ? 'rgba(255, 255, 255, 0.5)' : 'rgba(0, 0, 0, 0.5)')} !important`,
                  borderWidth: selectedClient ? '2px' : '2px',
                },
                '&.Mui-focused fieldset': {
                  borderColor: `${selectedClient && clients.find(c => c.id === selectedClient)?.clientType?.name ? 
                    getClientTypeColors(clients.find(c => c.id === selectedClient)?.clientType?.name)?.focusColor : 
                    (darkMode ? '#3b82f6' : '#1a1a66')} !important`,
                  borderWidth: selectedClient && clients.find(c => c.id === selectedClient)?.clientType?.name ? '2px' : '2px',
                },
              },
            }}
          />
        </Box>
      </DialogContent>
      <DialogActions sx={{ 
        justifyContent: "center", 
        mb: 2,
        padding: { xs: '8px 16px', sm: '16px 24px' },
        gap: { xs: 0.5, sm: 1 },
        flexDirection: 'row'
      }}>
        <Button 
          onClick={() => {
            setIsEarningModalOpen(false);
            setIsModalOpen(true);
          }}
          sx={{ 
            backgroundColor: darkMode ? "#181818" : "#666666", 
            color: "white", 
            "&:hover": { backgroundColor: darkMode ? "#777777" : "#888888" }, 
            textTransform: 'none',
            fontSize: { xs: '0.8rem', sm: '0.9rem' },
            padding: { xs: '6px 16px', sm: '8px 22px' },
            minWidth: '120px'
          }}
        >
          Înapoi
        </Button>
        <Button 
          onClick={handleSaleSubmit}
          disabled={!selectedClient || !selectedEmployee || isProcessingEarning}
          sx={{ 
            backgroundColor: isProcessingEarning 
              ? '#cccccc' 
              : (darkMode ? "#3b82f6" : "#1a1a66"), 
            color: "white", 
            "&:hover": { 
              backgroundColor: isProcessingEarning 
                ? '#cccccc' 
                : (darkMode ? "#60a5fa" : "#333399") 
            }, 
            textTransform: 'none',
            fontSize: { xs: '0.8rem', sm: '0.9rem' },
            padding: { xs: '6px 16px', sm: '8px 22px' },
            minWidth: '120px',
            cursor: isProcessingEarning ? 'not-allowed' : 'pointer',
            '&.Mui-disabled': {
              backgroundColor: darkMode ? 'rgba(102, 102, 204, 0.3)' : 'rgba(26, 26, 102, 0.3)',
              color: darkMode ? 'rgba(255, 255, 255, 0.5)' : 'rgba(255, 255, 255, 0.7)'
            }
          }}
        >
          {isProcessingEarning ? 'Se procesează...' : 'Finalizează'}
        </Button>
        <Button 
                onClick={() => {
        setIsEarningModalOpen(false);
        setSelectedProducts({});
        setCashAmount('');
        setDiscountPercent('0');
        setEarningMethod('cash');
        setSelectedClient("");
        setSelectedEmployee("");
      }}
          sx={{ 
            backgroundColor: "#dd3333", 
            color: "white", 
            "&:hover": { backgroundColor: "#ff6666" }, 
            textTransform: 'none',
            fontSize: { xs: '0.8rem', sm: '0.9rem' },
            padding: { xs: '6px 16px', sm: '8px 22px' },
            minWidth: '120px'
          }}
        >
          Renunță
        </Button>
      </DialogActions>
    </Dialog>
  ), [isEarningModalOpen, earningMethod, cashAmount, discountPercent, calculateCardAmount, calculateTotalWithDiscount, handleSaleSubmit, darkMode, selectedClient, selectedEmployee, isProcessingEarning]);

  const highlightText = (text: string) => {
    if (!searchTerm) return text;
    
    const parts = text.toString().split(new RegExp(`(${searchTerm})`, 'gi'));
    return parts.map((part, index) => 
      part.toLowerCase() === searchTerm?.toLowerCase() ? 
        <span key={index} style={{ 
          backgroundColor: '#ffeb3b', 
          padding: '2px 4px', 
          borderRadius: '3px',
          fontWeight: 'bold',
          boxShadow: '0 0 2px rgba(0,0,0,0.3)'
        }}>{part}</span> : 
        part
    );
  };

  const hasAddPermission = hasPermission("Adăugare Produs", "Manipulare");
  const hasEditPermission = hasPermission("Editare Produs", "Manipulare");
  const hasDeletePermission = hasPermission("Ștergere Produs", "Manipulare");
  const showActionsColumn = hasEditPermission || hasDeletePermission;

  const ProductCard = ({ product }: { product: any }) => (
    <Card 
      id={`product-${product.id}`}
      sx={{ 
        height: '100%', 
        display: 'flex', 
        flexDirection: 'column',
        backgroundColor: product.id === highlightedId ? 
          (darkMode ? '#333333' : '#fff9c4') : 
          (darkMode ? '#1e1e1e' : 'white'),
        boxShadow: 2,
        transition: 'transform 0.3s, box-shadow 0.3s',
        '&:hover': {
          transform: 'translateY(-4px)',
          boxShadow: 4,
          backgroundColor: darkMode ? '#2c2c2c' : '#f8f9fa'
        },
        position: 'relative',
        borderRadius: 4
      }}
      onClick={(e) => {
        const target = e.target as HTMLElement;
        const isActionButton = target.closest('.product-action-button') !== null;
        
        if (!isActionButton) {
          handleProductSelect(product, e);
        }
      }}
    >
      <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', color: darkMode ? '#fff' : 'inherit' }}>
        <Typography variant="h6" component="div" sx={{ 
          fontWeight: 'bold', 
          mb: 1,
          display: 'flex',
          alignItems: 'center',
          fontSize: { xs: '0.9rem', sm: '1.1rem', md: '1.25rem' }
        }}>
          <Category sx={{ mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
          {highlightText(product.name)}
        </Typography>
        
        <Box sx={{ mb: 2 }}>
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            mb: 1,
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            {product.productType?.name === 'Consum' ? (
              <StorefrontIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            ) : product.productType?.name === 'Revânzare' ? (
              <LocalGroceryStoreIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            ) : (
              <Category sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            )}
            Tip: {highlightText(product.productType?.name || '-')}
          </Typography>
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            mb: 1,
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <Payments sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            Preț achiziție: {highlightText(`${product.purchasePrice} lei`)}
          </Typography>
          
          {product.productType?.name === 'Revânzare' && (
            <Typography variant="body2" sx={{ 
              display: 'flex', 
              alignItems: 'center', 
              mb: 1,
              color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
              fontSize: { xs: '0.75rem', sm: '0.875rem' }
            }}>
              <Payments sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
              Preț revânzare: {highlightText(`${product.salePrice} lei`)}
            </Typography>
          )}
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            mb: 1,
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <InventoryIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            Stoc: {highlightText(`${product.stock} buc.`)}
          </Typography>

        </Box>
        
        <Box sx={{ mt: 'auto', display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
          {showActionsColumn && (
            <Box className="product-action-button">
              {hasEditPermission && (
                <IconButton 
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/products/edit-product/${product.id}`);
                  }}
                  size="small"
                  sx={{ ml: 1 }}
                >
                  <EditIcon sx={{ 
                    fontSize: '1.2rem',
                    color: darkMode ? "#3b82f6" : "#1a1a66", 
                    "&:hover": { color: darkMode ? "#60a5fa" : "#4a4a99" }
                  }} />
                </IconButton>
              )}
              {hasDeletePermission && (
                <IconButton 
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(product.id);
                  }}
                  size="small"
                >
                  <DeleteIcon sx={{ 
                    fontSize: '1.2rem',
                    color: darkMode ? "#3b82f6" : "#1a1a66", 
                    "&:hover": { color: darkMode ? "#60a5fa" : "#4a4a99" }
                  }} />
                </IconButton>
              )}
            </Box>
          )}
        </Box>
      </CardContent>
      
      {product.productType?.name === 'Revânzare' && (
        <Box sx={{ position: 'absolute', top: 10, right: 10 }}>
          <Checkbox
            checked={!!selectedProducts[product.id]}
            onChange={(e) => {
              e.stopPropagation();
              handleProductSelect(product, e);
            }}
            onClick={(e) => e.stopPropagation()}
            sx={{
              color: darkMode ? '#3b82f6' : '#1a1a66',
              '&.Mui-checked': {
                color: darkMode ? '#3b82f6' : '#1a1a66',
              },
            }}
          />
        </Box>
      )}
    </Card>
  );

  const handleChangeView = (_: React.MouseEvent<HTMLElement>, newView: 'table' | 'cards' | null) => {
    if (newView !== null) {
      setViewMode(newView);
    }
  };

  if (loading) {
    return (
      <Box 
        display="flex" 
        justifyContent="center" 
        alignItems="center" 
        minHeight="100vh"
        width="100%"
        sx={{ backgroundColor: darkMode ? '#121212' : '#f5f5f5' }}
      >
        <CircularProgress 
          size={60}
          sx={{ color: darkMode ? '#3b82f6' : '#1a1a66' }} 
        />
      </Box>
    );
  }

  return (
    <Box p={{ xs: 1, sm: 3 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Stack direction="row" spacing={2} alignItems="center">
          {hasAddPermission && (
            <Button
              variant="contained"
              color="primary"
              endIcon={<AddIcon />}
              sx={{ 
                background: darkMode ? "#3b82f6" : "#1a1a66", 
                "&:hover": { background: darkMode ? "#60a5fa" : "#333399" }, 
                textTransform: 'none',
                fontSize: { xs: '0.8rem', sm: '0.875rem' }
              }}
              onClick={() => navigate("/products/add-product")}
            >
              Adaugă Produs
            </Button>
          )}
        </Stack>
        
        {isLargeScreen && (
          <ToggleButtonGroup
            value={viewMode}
            exclusive
            onChange={handleChangeView}
            aria-label="view mode"
            size="small"
            sx={{
              height: '36.5px',
              '& .MuiToggleButton-root': {
                color: darkMode ? '#fff' : '#1a1a66',
                padding: '8px 16px',
                '&.Mui-selected': {
                  backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                  color: '#fff',
                  '&:hover': {
                    backgroundColor: darkMode ? '#60a5fa' : '#333399',
                  }
                }
              }
            }}
          >
            <ToggleButton 
              value="table" 
              aria-label="table view"
            >
              <ViewListIcon />
            </ToggleButton>
            <ToggleButton 
              value="cards" 
              aria-label="cards view"
            >
              <ViewModuleIcon />
            </ToggleButton>
          </ToggleButtonGroup>
        )}
      </Box>

      {/* Taburi pentru categoriile de produse */}
      <Box sx={{ mb: 2 }}>
        <Tabs
          value={selectedTab}
          onChange={handleTabChange}
          aria-label="categorii produse"
          sx={{
            borderBottom: 'none',
            '& .MuiTab-root': {
              textTransform: 'none',
              color: darkMode ? '#fff' : '#1a1a66',
              fontSize: { xs: '0.75rem', sm: '0.875rem' },
              minWidth: { xs: 'auto', sm: 90 },
              padding: { xs: '6px 10px', sm: '12px 16px' },
              '&.Mui-selected': {
                color: darkMode ? '#3b82f6' : '#1a1a66',
                fontWeight: 'bold',
              }
            },
            '& .MuiTabs-indicator': {
              backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
            }
          }}
        >
          <Tab label="Revânzare" />
          <Tab label="Consum" />
        </Tabs>
      </Box>

      {products.length === 0 ? (
        <Alert 
          severity="info" 
          sx={{ 
            mb: 4,
            backgroundColor: darkMode ? '#1e1e1e' : '#e6f7ff',
            color: darkMode ? '#fff' : 'inherit',
            '& .MuiAlert-icon': {
              color: darkMode ? '#3b82f6' : '#1a1a66',
            }
          }}
        >
         {selectedTab === 0
           ? 'Momentan nu există produse definite de tip Revânzare.'
           : 'Momentan nu există produse definite de tip Consum.'}
        </Alert>
      ) : (
        <>
          {/* Table View - Only for large screens */}
          {viewMode === 'table' && isLargeScreen && (
            <TableContainer component={Paper} sx={{ 
              boxShadow: 3,
              backgroundColor: darkMode ? '#1e1e1e' : 'inherit',
              overflowX: 'auto',
              '& .MuiTable-root': {
                minWidth: { xs: '1000px', sm: '100%' }
              }
            }}>
              <Table>
                <TableHead sx={{ backgroundColor: darkMode ? "#3b82f6" : "#1a1a66" }}>
                  <TableRow>
                    <TableCell sx={{ color: "white", width: 50 }}></TableCell>
                    {[
                      { id: "name", label: "Produs" },
                      { id: "type", label: "Tip" },
                      { id: "prices", label: "Prețuri" },
                      { id: "stock", label: "Stoc" },
                      ...(showActionsColumn ? [{ id: "actions", label: "" }] : []),
                    ].map(({ id, label }) => (
                      <TableCell 
                        key={id} 
                        sx={{ 
                          color: "white", 
                          fontWeight: "bold", 
                          textAlign: "center", 
                          pl: { xs: 2, md: 5 },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' },
                          padding: { xs: '8px 4px', sm: '16px' },
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {id === "details" ? (
                          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <TableSortLabel
                              active={orderBy === "createdAt"}
                              direction={orderBy === "createdAt" ? order : "asc"}
                              onClick={() => handleSortRequest("createdAt")}
                              sx={{
                                "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                "&:hover": { color: "#CC9A00", "& .MuiTableSortLabel-icon": { color: "#CC9A00" } },
                                color: "white",
                                display: 'inline-flex',
                                flexDirection: 'row',
                                alignItems: 'center'
                              }}
                            >
                              Creat
                            </TableSortLabel>
                            <TableSortLabel
                              active={orderBy === "updatedAt"}
                              direction={orderBy === "updatedAt" ? order : "asc"}
                              onClick={() => handleSortRequest("updatedAt")}
                              sx={{
                                "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                "&:hover": { color: "#CC9A00", "& .MuiTableSortLabel-icon": { color: "#CC9A00" } },
                                color: "white",
                                display: 'inline-flex',
                                flexDirection: 'row',
                                alignItems: 'center'
                              }}
                            >
                              Modificat
                            </TableSortLabel>
                          </Box>
                        ) : id === "prices" ? (
                          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <TableSortLabel
                              active={orderBy === "purchasePrice"}
                              direction={orderBy === "purchasePrice" ? order : "asc"}
                              onClick={() => handleSortRequest("purchasePrice")}
                              sx={{
                                "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                "&:hover": { color: "#CC9A00", "& .MuiTableSortLabel-icon": { color: "#CC9A00" } },
                                color: "white",
                                display: 'inline-flex',
                                flexDirection: 'row',
                                alignItems: 'center'
                              }}
                            >
                              Preț achiziție
                            </TableSortLabel>
                            <TableSortLabel
                              active={orderBy === "salePrice"}
                              direction={orderBy === "salePrice" ? order : "asc"}
                              onClick={() => handleSortRequest("salePrice")}
                              sx={{
                                "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                "&:hover": { color: "#CC9A00", "& .MuiTableSortLabel-icon": { color: "#CC9A00" } },
                                color: "white",
                                display: 'inline-flex',
                                flexDirection: 'row',
                                alignItems: 'center'
                              }}
                            >
                              Preț revânzare
                            </TableSortLabel>
                          </Box>
                        ) : id !== "actions" ? (
                          <TableSortLabel
                            active={orderBy === id}
                            direction={orderBy === id ? order : "asc"}
                            onClick={() => handleSortRequest(id)}
                            sx={{
                              "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                              "&:hover": { color: "#CC9A00", "& .MuiTableSortLabel-icon": { color: "#CC9A00" } },
                              color: "white",
                            }}
                          >
                            {label}
                          </TableSortLabel>
                        ) : (
                          label
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {paginatedProducts.map((product) => (
                    <TableRow 
                      key={product.id}
                      id={`product-${product.id}`}
                      onClick={(e) => {
                        const target = e.target as HTMLElement;
                        const isActionCell = target.closest('td:last-child') !== null && showActionsColumn;
                        
                        if (!isActionCell) {
                          handleProductSelect(product, e);
                        }
                      }}
                      sx={{ 
                        "&:hover": { backgroundColor: darkMode ? '#2c2c2c' : "#f5f5f5" },
                        backgroundColor: product.id === highlightedId ? 
                          (darkMode ? '#333333' : '#fff9c4') : 
                          (darkMode ? '#1e1e1e' : 'inherit'),
                        transition: 'background-color 0.3s',
                        color: darkMode ? '#fff' : 'inherit',
                        cursor: 'pointer'
                      }}
                    >
                      <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                        {product.productType?.name === 'Revânzare' ? (
                          <Checkbox
                            checked={!!selectedProducts[product.id]}
                            onChange={(e) => handleProductSelect(product, e)}
                            sx={{
                              color: darkMode ? '#3b82f6' : '#1a1a66',
                              '&.Mui-checked': {
                                color: darkMode ? '#3b82f6' : '#1a1a66',
                              },
                            }}
                          />
                        ) : (
                          <Box sx={{ width: 42, height: 42 }} /> // Spațiu gol pentru aliniament
                        )}
                      </TableCell>
                      <TableCell sx={{ 
                        textAlign: "center",
                        padding: { xs: '8px 4px', sm: '16px' },
                        fontSize: { xs: '0.75rem', sm: '0.875rem' },
                        whiteSpace: { xs: 'normal', sm: 'nowrap' }
                      }}>
                        {highlightText(product.name)}
                      </TableCell>

                      <TableCell sx={{ 
                        textAlign: "center",
                        padding: { xs: '8px 4px', sm: '16px' },
                        fontSize: { xs: '0.75rem', sm: '0.875rem' },
                        whiteSpace: { xs: 'normal', sm: 'nowrap' }
                      }}>
                        {highlightText(product.productType?.name || '-')}
                      </TableCell>
                      <TableCell sx={{ 
                        textAlign: "center",
                        padding: { xs: '8px 4px', sm: '16px' },
                        fontSize: { xs: '0.75rem', sm: '0.875rem' },
                        whiteSpace: { xs: 'normal', sm: 'nowrap' }
                      }}>
                        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
                          <Typography variant="body2" sx={{ m: 0, p: 0 }}>
                            {highlightText(`${product.purchasePrice} lei`)}
                          </Typography>
                          <Typography variant="body2" sx={{ m: 0, p: 0, color: darkMode ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.6)' }}>
                            {product.productType?.name === 'Revânzare' ? highlightText(`${product.salePrice} lei`) : '-'}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell sx={{ 
                        textAlign: "center",
                        padding: { xs: '8px 4px', sm: '16px' },
                        fontSize: { xs: '0.75rem', sm: '0.875rem' },
                        whiteSpace: { xs: 'normal', sm: 'nowrap' }
                      }}>
                        {highlightText(`${product.stock} buc.`)}
                      </TableCell>
                      {showActionsColumn && (
                        <TableCell align="center" onClick={(e) => e.stopPropagation()}>
                          <Box sx={{ 
                            display: 'flex', 
                            flexDirection: { xs: 'row', sm: 'column' },
                            alignItems: 'center', 
                            gap: 0.5,
                            justifyContent: 'center'
                          }}>
                            {hasEditPermission && (
                              <IconButton 
                                onClick={() => navigate(`/products/edit-product/${product.id}`)}
                                sx={{ 
                                  padding: { xs: '4px', sm: '8px' }
                                }}
                              >
                                <EditIcon sx={{ 
                                  fontSize: { xs: '1.2rem', sm: '1.5rem' },
                                  color: darkMode ? "#3b82f6" : "#1a1a66", 
                                  "&:hover": { color: darkMode ? "#60a5fa" : "#4a4a99" }
                                }} />
                              </IconButton>
                            )}
                            {hasDeletePermission && (
                              <IconButton 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDelete(product.id);
                                }}
                                sx={{ 
                                  padding: { xs: '4px', sm: '8px' }
                                }}
                              >
                                <DeleteIcon sx={{ 
                                  fontSize: { xs: '1.2rem', sm: '1.5rem' },
                                  color: darkMode ? "#3b82f6" : "#1a1a66", 
                                  "&:hover": { color: darkMode ? "#60a5fa" : "#4a4a99" }
                                }} />
                              </IconButton>
                            )}
                          </Box>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination
                component="div"
                rowsPerPageOptions={[10, 25, 50]}
                count={sortedProducts.length}
                rowsPerPage={rowsPerPage}
                page={page}
                onPageChange={handleChangePage}
                onRowsPerPageChange={handleChangeRowsPerPage}
                labelRowsPerPage="Produse pe pagină:"
                labelDisplayedRows={({ from, count }) => `Pagina ${Math.ceil(from / rowsPerPage)} din ${Math.ceil(count / rowsPerPage)}`}
                sx={{ 
                  display: "flex", 
                  justifyContent: "flex-end",
                  color: darkMode ? '#fff' : 'inherit',
                  '.MuiTablePagination-select': {
                    fontSize: { xs: '0.75rem', sm: '0.875rem' }
                  },
                  '.MuiTablePagination-displayedRows': {
                    fontSize: { xs: '0.75rem', sm: '0.875rem' }
                  },
                  '.MuiTablePagination-selectLabel': {
                    fontSize: { xs: '0.75rem', sm: '0.875rem' }
                  },
                  '& .MuiToolbar-root': {
                    borderTop: 'none',
                    paddingLeft: '16px',
                    paddingRight: '16px'
                  }
                }}
              />
            </TableContainer>
          )}

          {/* Cards View */}
          {viewMode === 'cards' && (
            <>
              <Grid container spacing={2}>
                {paginatedProducts.map((product) => (
                  <Grid item xs={12} sm={6} md={4} lg={2.4} key={product.id}>
                    <ProductCard product={product} />
                  </Grid>
                ))}
              </Grid>
              
              <Box sx={{ 
                mt: 2, 
                display: 'flex', 
                justifyContent: 'center'
              }}>
                <TablePagination
                  component="div"
                  rowsPerPageOptions={[10, 25, 50]}
                  count={sortedProducts.length}
                  rowsPerPage={rowsPerPage}
                  page={page}
                  onPageChange={handleChangePage}
                  onRowsPerPageChange={handleChangeRowsPerPage}
                  labelRowsPerPage="Produse pe pagină:"
                  labelDisplayedRows={({ from, count }) => `Pagina ${Math.ceil(from / rowsPerPage)} din ${Math.ceil(count / rowsPerPage)}`}
                  sx={{ 
                    color: darkMode ? '#fff' : 'inherit',
                    '.MuiTablePagination-select': {
                      fontSize: { xs: '0.75rem', sm: '0.875rem' }
                    },
                    '.MuiTablePagination-displayedRows': {
                      fontSize: { xs: '0.75rem', sm: '0.875rem' }
                    },
                    '.MuiTablePagination-selectLabel': {
                      fontSize: { xs: '0.75rem', sm: '0.875rem' }
                    },
                    '& .MuiToolbar-root': {
                      borderTop: 'none',
                      paddingLeft: '16px',
                      paddingRight: '16px'
                    }
                  }}
                />
              </Box>
            </>
          )}
        </>
      )}

      {Object.keys(selectedProducts).length > 0 && (
        <Box sx={{ 
          position: 'fixed', 
          bottom: { xs: 16, sm: 30 }, 
          right: { xs: 16, sm: 30 },
          zIndex: 1000
        }}>
          <Badge 
            badgeContent={Object.keys(selectedProducts).length} 
            color="error"
            sx={{
              '& .MuiBadge-badge': {
                backgroundColor: '#f44336',
                color: 'white',
                fontSize: '0.75rem',
                fontWeight: 'bold',
                minWidth: 24,
                height: 24,
                borderRadius: '50%'
              }
            }}
          >
            <IconButton
              onClick={() => setIsModalOpen(true)}
              sx={{ 
                backgroundColor: darkMode ? "#3b82f6" : "#1a1a66", 
                "&:hover": { backgroundColor: darkMode ? "#60a5fa" : "#333399" },
                color: 'white',
                width: { xs: 56, sm: 64 },
                height: { xs: 56, sm: 64 },
                boxShadow: '0 4px 20px rgba(0,0,0,0.3)'
              }}
            >
              <Payments sx={{ 
                fontSize: { xs: 24, sm: 28 }
              }} />
            </IconButton>
          </Badge>
        </Box>
      )}

      {SaleModal}
      {EarningModal}
    </Box>
  );
};

export default Products;

