import React, { useEffect, useState, useMemo, useContext } from "react";
import api from "../../api/api";
import ViewModuleIcon from '@mui/icons-material/ViewModule';
import ViewListIcon from '@mui/icons-material/ViewList';
import PaymentsIcon from '@mui/icons-material/Payments';
import CreditCardIcon from '@mui/icons-material/CreditCard';
import DiscountIcon from '@mui/icons-material/Discount';
import DescriptionIcon from '@mui/icons-material/Description';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import Contacts from '@mui/icons-material/Contacts';
import Person from '@mui/icons-material/Person';
import ReceiptIcon from '@mui/icons-material/Receipt';
import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, Box, TableSortLabel, TablePagination, Alert, Card, CardContent, Typography, ToggleButtonGroup, ToggleButton, useMediaQuery, Stack, Chip, Grid, CircularProgress, Button, Tooltip, IconButton } from "@mui/material";
import { useLocation } from "react-router-dom";
import { ThemeContext } from '../../context/ThemeContext';
import { useSocket } from "../../context/SocketContext";
import { useLocation as useLocationContext } from "../../context/LocationContext";


const Earnings: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { socket } = useSocket();
  const { selectedLocationId } = useLocationContext();
  const [earnings, setEarnings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedViewMode = localStorage.getItem(`user-${id}_earningsViewMode`);
      return savedViewMode === 'cards' ? 'cards' : 'table';
    }
    return 'table';
  });
  const isLargeScreen = useMediaQuery('(min-width:1200px)');

  const [order, setOrder] = useState<"asc" | "desc">(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedSort = localStorage.getItem(`user-${id}_earningsSortOrder`);
      if (savedSort) {
        const { order: savedOrder } = JSON.parse(savedSort);
        return savedOrder || "desc";
      }
    }
    return "desc";
  });
  const [orderBy, setOrderBy] = useState<string>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedSort = localStorage.getItem(`user-${id}_earningsSortOrder`);
      if (savedSort) {
        const { orderBy: savedOrderBy } = JSON.parse(savedSort);
        return savedOrderBy || "date";
      }
    }
    return "date";
  });
  const [page, setPage] = useState(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedPage = localStorage.getItem(`user-${id}_earningsPage`);
      return savedPage ? parseInt(savedPage, 10) : 0;
    }
    return 0;
  });
  const [rowsPerPage, setRowsPerPage] = useState(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedRowsPerPage = localStorage.getItem(`user-${id}_earningsRowsPerPage`);
      return savedRowsPerPage ? parseInt(savedRowsPerPage, 10) : 25;
    }
    return 8;
  });
  // Eliminăm tabValue - nu mai avem taburi
  const location = useLocation();
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string | null>(null);

  useEffect(() => {
    if (location.state?.highlight) {
      setHighlightedId(location.state.highlight);
      setSearchTerm(location.state.searchTerm);
      
      if (location.state.targetPage !== undefined) {
        setPage(location.state.targetPage);
      }
      
      setTimeout(() => {
        const element = document.getElementById(`earning-${location.state.highlight}`);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
    }
  }, [location, selectedLocationId]);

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

  const handleChangeView = (_: React.MouseEvent<HTMLElement>, newView: 'table' | 'cards' | null) => {
    if (newView !== null) {
      setViewMode(newView);
    }
  };
  
  const EarningCard = ({ earning }: { earning: any }) => {
    // Iconul pentru încasări unificate
    const getEarningIcon = () => {
      return <ReceiptIcon sx={{ mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />;
    };

    return (
      <Card 
        id={`earning-${earning.id}`}
        sx={{ 
          height: '100%', 
          display: 'flex', 
          flexDirection: 'column',
          backgroundColor: earning.id === highlightedId ? 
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
      >
        <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', color: darkMode ? '#fff' : 'inherit' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6" component="div" sx={{ 
              fontWeight: 'bold', 
              display: 'flex', 
              alignItems: 'center',
              fontSize: { xs: '0.9rem', sm: '1.1rem', md: '1.25rem' }
            }}>
              {getEarningIcon()}
              Încasare
            </Typography>
            
                        <Chip 
              label={highlightText(new Date(earning.date).toLocaleDateString("ro-RO"))}
              size="small"
              sx={{ 
                backgroundColor: darkMode ? 'rgba(102, 102, 204, 0.2)' : 'rgba(26, 26, 102, 0.1)', 
                color: darkMode ? '#3b82f6' : '#1a1a66',
                fontWeight: 'medium',
                fontSize: { xs: '0.7rem', sm: '0.8rem' }
              }}
            />
          </Box>
          
          {/* Secțiunile de servicii și produse */}
          {earning.servicesSection && (
            <Box sx={{ mb: 2 }}>
              <Typography variant="subtitle2" sx={{ 
                fontWeight: 'bold', 
                color: darkMode ? '#3b82f6' : '#1a1a66',
                mb: 1,
                fontSize: { xs: '0.8rem', sm: '0.9rem' }
              }}>
                Servicii:
              </Typography>
              {JSON.parse(earning.servicesSection).map((service: any, index: number) => (
                <Typography key={index} variant="body2" sx={{ 
                  ml: 2, 
                  color: darkMode ? 'rgba(255, 255, 255, 0.8)' : 'inherit',
                  fontSize: { xs: '0.7rem', sm: '0.8rem' }
                }}>
                  • {service.name} - {service.price} lei
                </Typography>
              ))}
            </Box>
          )}

          {earning.productsSection && (
            <Box sx={{ mb: 2 }}>
              <Typography variant="subtitle2" sx={{ 
                fontWeight: 'bold', 
                color: darkMode ? '#3b82f6' : '#1a1a66',
                mb: 1,
                fontSize: { xs: '0.8rem', sm: '0.9rem' }
              }}>
                Produse:
              </Typography>
              {JSON.parse(earning.productsSection).map((product: any, index: number) => (
                <Typography key={index} variant="body2" sx={{ 
                  ml: 2, 
                  color: darkMode ? 'rgba(255, 255, 255, 0.8)' : 'inherit',
                  fontSize: { xs: '0.7rem', sm: '0.8rem' }
                }}>
                  • {product.name} x{product.quantity} - {product.total} lei
                </Typography>
              ))}
            </Box>
          )}

          <Box>
            <Box sx={{ 
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 1
            }}>
              <Box>
                <Typography variant="body2" sx={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
                  fontSize: { xs: '0.75rem', sm: '0.875rem' }
                }}>
                  <Contacts sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
                  Client: {highlightText(`${earning.client?.firstName} ${earning.client?.lastName}`)}
                </Typography>
              </Box>
              
              <Box>
                <Typography variant="body2" sx={{ 
                  color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit', 
                  fontSize: { xs: '0.75rem', sm: '0.875rem' },
                  display: 'flex',
                  alignItems: 'center'
                }}>
                  <Person sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
                  Angajat: {highlightText(`${earning.employee?.firstName} ${earning.employee?.lastName}`)}
                </Typography>
              </Box>
            </Box>
          </Box>
          
          <Box sx={{ 
            mt: 'auto', 
            pt: 1,
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: 1
          }}>
            <Box>
              <Typography variant="body2" sx={{ 
                display: 'flex', 
                alignItems: 'center', 
                color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
                fontSize: { xs: '0.7rem', sm: '0.85rem' }
              }}>
                <AccountBalanceWalletIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
                Total: {highlightText(`${earning.totalPrice} lei`)}
              </Typography>
            </Box>
            
            <Box>
              <Typography variant="body2" sx={{ 
                display: 'flex', 
                alignItems: 'center', 
                color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
                fontSize: { xs: '0.7rem', sm: '0.85rem' }
              }}>
                <DiscountIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
                Reducere: {highlightText(`-${earning.discount} lei`)}
              </Typography>
            </Box>
            
            <Box>
              <Typography variant="body2" sx={{ 
                display: 'flex', 
                alignItems: 'center', 
                color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
                fontSize: { xs: '0.7rem', sm: '0.85rem' }
              }}>
                <PaymentsIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
                Cash: {highlightText(`${earning.cash} lei`)}
              </Typography>
            </Box>
            
            <Box>
              <Typography variant="body2" sx={{ 
                display: 'flex', 
                alignItems: 'center', 
                color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
                fontSize: { xs: '0.7rem', sm: '0.85rem' }
              }}>
                <CreditCardIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
                Card: {highlightText(`${earning.card} lei`)}
              </Typography>
            </Box>
          </Box>
          
          {/* Buton factură (dezactivat temporar) */}
          <Box sx={{ mt: 2, pt: 2, borderTop: `1px solid ${darkMode ? '#333' : '#e0e0e0'}` }}>
            {earning.invoiceIssued && earning.invoiceNumber ? (
              <Chip
                label={`Factură: ${earning.invoiceNumber}`}
                size="small"
                sx={{
                  backgroundColor: darkMode ? '#1b4332' : '#e8f5e8',
                  color: darkMode ? '#40c463' : '#4caf50',
                  border: `1px solid ${darkMode ? '#40c463' : '#4caf50'}`,
                  fontSize: '0.75rem',
                  width: '100%'
                }}
              />
            ) : (
              <Button
                variant="outlined"
                size="small"
                startIcon={<ReceiptIcon />}
                disabled
                sx={{
                  borderColor: darkMode ? '#3b82f6' : '#1a1a66',
                  color: darkMode ? '#3b82f6' : '#1a1a66',
                  fontSize: '0.75rem',
                  width: '100%',
                  '&:hover': {
                    borderColor: darkMode ? '#60a5fa' : '#333399',
                    backgroundColor: darkMode ? 'rgba(59, 130, 246, 0.1)' : 'rgba(26, 26, 102, 0.1)'
                  },
                  textTransform: 'none'
                }}
              >
                Emite Factură
              </Button>
            )}
          </Box>
        </CardContent>
      </Card>
    );
  };

  useEffect(() => {
    const loadData = async () => {
      // Nu reîncărca dacă avem deja încasări
      if (earnings.length > 0) {
        setLoading(false);
        return;
      }
      
      setLoading(true);
      try {
        await fetchEarnings();
      } catch {
        // Handle error silently
      } finally {
        setLoading(false);
      }
    };

    loadData();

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
  }, [selectedLocationId]);

  // Reset page when location changes
  useEffect(() => {
    setPage(0);
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_earningsPage`, '0');
    }
  }, [selectedLocationId]);

  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = (data: { type: string }) => {
      if (data.type === 'earnings') {
        fetchEarnings();
      }
    };
    
    socket.on('refreshData', handleRefreshData);
    
    return () => {
      socket.off('refreshData', handleRefreshData);
    };
  }, [socket]);

  const fetchEarnings = async () => {
    try {
      const response = await api.get("/earnings");
      setEarnings(response.data);
    } catch {
      // Handle error silently
    }
  };


  const sortedEarnings = [...earnings].sort((a, b) => {
    if (orderBy === "client") {
      const aName = `${a.client?.firstName} ${a.client?.lastName}`;
      const bName = `${b.client?.firstName} ${b.client?.lastName}`;
      return order === "asc" ? aName.localeCompare(bName) : bName.localeCompare(aName);
    }
    if (orderBy === "employee") {
      const aName = `${a.employee?.firstName} ${a.employee?.lastName}`;
      const bName = `${b.employee?.firstName} ${b.employee?.lastName}`;
      return order === "asc" ? aName.localeCompare(bName) : bName.localeCompare(aName);
    }
    if (orderBy === "earningType") {
      const typeA = a.earningType?.name?.toLowerCase() || '';
      const typeB = b.earningType?.name?.toLowerCase() || '';
      return order === "asc" 
        ? typeA.localeCompare(typeB)
        : typeB.localeCompare(typeA);
    }
    if (a[orderBy] < b[orderBy]) return order === "asc" ? -1 : 1;
    if (a[orderBy] > b[orderBy]) return order === "asc" ? 1 : -1;
    return 0;
  });

  const filteredEarnings = useMemo(() => {
    return sortedEarnings; // Nu mai filtrăm pe tipuri
  }, [sortedEarnings]);

  const paginatedEarnings = filteredEarnings.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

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
      localStorage.setItem(`user-${id}_earningsPage`, newPage.toString());
    }
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newRowsPerPage = parseInt(event.target.value, 10);
    setRowsPerPage(newRowsPerPage);
    setPage(0);
    
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_earningsRowsPerPage`, newRowsPerPage.toString());
    }
  };

  // Eliminăm useEffect pentru tabValue - nu mai avem taburi

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_earningsSortOrder`, JSON.stringify({ order, orderBy }));
    }
  }, [order, orderBy]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_earningsPage`, page.toString());
    }
  }, [page]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_earningsViewMode`, viewMode);
    }
  }, [viewMode]);

  // Force cards view on smaller screens
  useEffect(() => {
    if (!isLargeScreen && viewMode === 'table') {
      setViewMode('cards');
    }
  }, [isLargeScreen, viewMode]);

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
          <div></div> {/* Spațiator */}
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

      <Box>
        {/* Eliminăm taburile - nu mai avem categorii */}

        {filteredEarnings.length === 0 ? (
          <Alert 
            severity="info" 
            sx={{ 
              mb: 4,
              backgroundColor: darkMode ? '#1e1e1e' : '#e6f7ff',
              color: darkMode ? '#fff' : 'inherit',
              '& .MuiAlert-icon': {
                color: darkMode ? '#3b82f6' : '#1a1a66',
              },
              fontSize: { xs: '0.75rem', sm: '0.875rem' },
              padding: { xs: '6px 16px', sm: '8px 16px' }
            }}
          >
            Momentan nu există încasări definite.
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
                      {[
                        { id: "details", label: "Detalii" },
                        { id: "people", label: "Persoane" },
                        { id: "amounts", label: "Sumă & Reducere" },
                        { id: "payments", label: "Plăți" },
                        { id: "invoice", label: "Factură" },
                        { id: "date", label: "Dată" },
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
                          {id === "people" ? (
                            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                              <TableSortLabel
                                active={orderBy === "client"}
                                direction={orderBy === "client" ? order : "asc"}
                                onClick={() => handleSortRequest("client")}
                                sx={{
                                  "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  color: "white",
                                  display: 'inline-flex',
                                  flexDirection: 'row',
                                  alignItems: 'center'
                                }}
                              >
                                Client
                              </TableSortLabel>
                              <TableSortLabel
                                active={orderBy === "employee"}
                                direction={orderBy === "employee" ? order : "asc"}
                                onClick={() => handleSortRequest("employee")}
                                sx={{
                                  "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  color: "white",
                                  display: 'inline-flex',
                                  flexDirection: 'row',
                                  alignItems: 'center'
                                }}
                              >
                                Angajat
                              </TableSortLabel>
                            </Box>
                          ) : id === "amounts" ? (
                            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                              <TableSortLabel
                                active={orderBy === "totalPrice"}
                                direction={orderBy === "totalPrice" ? order : "asc"}
                                onClick={() => handleSortRequest("totalPrice")}
                                sx={{
                                  "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  color: "white",
                                  display: 'inline-flex',
                                  flexDirection: 'row',
                                  alignItems: 'center'
                                }}
                              >
                                Sumă Totală
                              </TableSortLabel>
                              <TableSortLabel
                                active={orderBy === "discount"}
                                direction={orderBy === "discount" ? order : "asc"}
                                onClick={() => handleSortRequest("discount")}
                                sx={{
                                  "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  color: "white",
                                  display: 'inline-flex',
                                  flexDirection: 'row',
                                  alignItems: 'center'
                                }}
                              >
                                Reducere
                              </TableSortLabel>
                            </Box>
                          ) : id === "payments" ? (
                            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                              <TableSortLabel
                                active={orderBy === "cash"}
                                direction={orderBy === "cash" ? order : "asc"}
                                onClick={() => handleSortRequest("cash")}
                                sx={{
                                  "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  color: "white",
                                  display: 'inline-flex',
                                  flexDirection: 'row',
                                  alignItems: 'center'
                                }}
                              >
                                Cash
                              </TableSortLabel>
                              <TableSortLabel
                                active={orderBy === "card"}
                                direction={orderBy === "card" ? order : "asc"}
                                onClick={() => handleSortRequest("card")}
                                sx={{
                                  "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  color: "white",
                                  display: 'inline-flex',
                                  flexDirection: 'row',
                                  alignItems: 'center'
                                }}
                              >
                                Card
                              </TableSortLabel>
                            </Box>
                          ) : (
                            <TableSortLabel
                              active={orderBy === id}
                              direction={orderBy === id ? order : "asc"}
                              onClick={() => handleSortRequest(id)}
                              sx={{
                                "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                color: "white",
                              }}
                            >
                              {label}
                            </TableSortLabel>
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {paginatedEarnings.map((earning) => (
                      <TableRow 
                        key={earning.id}
                        id={`earning-${earning.id}`}
                        sx={{ 
                          "&:hover": { backgroundColor: darkMode ? '#333333' : "#f5f5f5" },
                          backgroundColor: earning.id === highlightedId ? 
                            (darkMode ? '#333333' : '#fff9c4') : 
                            (darkMode ? '#1e1e1e' : 'inherit'),
                          color: darkMode ? '#fff' : 'inherit',
                          transition: 'background-color 0.3s',
                          '& .MuiTableCell-root': {
                            color: darkMode ? '#fff' : 'inherit'
                          }
                        }}
                      >
                        <TableCell sx={{ 
                          textAlign: "center",
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.7rem', sm: '0.8rem' },
                          whiteSpace: 'normal',
                          maxWidth: '200px'
                        }}>
                          {earning.servicesSection && (
                            <Box sx={{ mb: 1 }}>
                              <Typography variant="caption" sx={{ 
                                fontWeight: 'bold', 
                                color: darkMode ? '#3b82f6' : '#1a1a66',
                                fontSize: { xs: '0.75rem', sm: '0.875rem' }
                              }}>
                                Servicii
                              </Typography>
                              {JSON.parse(earning.servicesSection).map((service: any, index: number) => (
                                <Typography key={index} variant="caption" sx={{ 
                                  display: 'block',
                                  color: darkMode ? 'rgba(255, 255, 255, 0.8)' : 'inherit',
                                  fontSize: { xs: '0.75rem', sm: '0.875rem' }
                                }}>
                                  • {service.name} - {service.price} lei
                                </Typography>
                              ))}
                            </Box>
                          )}

                          {earning.productsSection && (
                            <Box>
                              <Typography variant="caption" sx={{ 
                                fontWeight: 'bold', 
                                color: darkMode ? '#3b82f6' : '#1a1a66',
                                fontSize: { xs: '0.75rem', sm: '0.875rem' }
                              }}>
                                Produse
                              </Typography>
                              {JSON.parse(earning.productsSection).map((product: any, index: number) => (
                                <Typography key={index} variant="caption" sx={{ 
                                  display: 'block',
                                  color: darkMode ? 'rgba(255, 255, 255, 0.8)' : 'inherit',
                                  fontSize: { xs: '0.75rem', sm: '0.875rem' }
                                }}>
                                  • {product.name} x{product.quantity} - {product.price} lei
                                </Typography>
                              ))}
                            </Box>
                          )}
                        </TableCell>
                        <TableCell sx={{ 
                          textAlign: "center",
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' },
                          whiteSpace: { xs: 'normal', sm: 'nowrap' }
                        }}>
                          {highlightText(`${earning.client?.firstName} ${earning.client?.lastName}`)}
                          <br />
                          {highlightText(`${earning.employee?.firstName} ${earning.employee?.lastName}`)}
                        </TableCell>
                        <TableCell sx={{ 
                          textAlign: "center",
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' },
                          whiteSpace: { xs: 'normal', sm: 'nowrap' }
                        }}>
                          {highlightText(`${earning.totalPrice} lei`)}
                          <br />
                          {highlightText(`-${earning.discount} lei`)}
                        </TableCell>
                        <TableCell sx={{ 
                          textAlign: "center",
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' },
                          whiteSpace: { xs: 'normal', sm: 'nowrap' }
                        }}>
                          {highlightText(`${earning.cash} lei`)}
                          <br />
                          {highlightText(`${earning.card} lei`)}
                        </TableCell>
                        <TableCell sx={{ 
                          textAlign: "center",
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' },
                          whiteSpace: { xs: 'normal', sm: 'nowrap' }
                        }}>
                          {earning.invoiceIssued && earning.invoiceNumber ? (
                            <Chip
                              label={`Emis: ${earning.invoiceNumber}`}
                              size="small"
                              sx={{
                                backgroundColor: darkMode ? '#1b4332' : '#e8f5e8',
                                color: darkMode ? '#40c463' : '#4caf50',
                                border: `1px solid ${darkMode ? '#40c463' : '#4caf50'}`,
                                fontSize: '0.7rem'
                              }}
                            />
                          ) : (
                            <Tooltip title="Emitere factură indisponibilă momentan" arrow>
                              <span>
                                <IconButton
                                  size="small"
                                  disabled
                                  sx={{
                                    color: darkMode ? '#3b82f6' : '#1a1a66',
                                    '&:hover': {
                                      backgroundColor: darkMode ? 'rgba(59, 130, 246, 0.1)' : 'rgba(26, 26, 102, 0.1)'
                                    }
                                  }}
                                >
                                  <ReceiptIcon sx={{ fontSize: 18 }} />
                                </IconButton>
                              </span>
                            </Tooltip>
                          )}
                        </TableCell>
                        <TableCell sx={{ 
                          textAlign: "center",
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' },
                          whiteSpace: { xs: 'normal', sm: 'nowrap' }
                        }}>
                                                      {highlightText(new Date(earning.date).toLocaleDateString("ro-RO", { 
                            day: "2-digit", 
                            month: "2-digit", 
                            year: "numeric" 
                          }))}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <TablePagination
                  component="div"
                  rowsPerPageOptions={[10, 25, 50]}
                  count={filteredEarnings.length}
                  rowsPerPage={rowsPerPage}
                  page={page}
                  onPageChange={handleChangePage}
                  onRowsPerPageChange={handleChangeRowsPerPage}
                  labelRowsPerPage="Încasări pe pagină:"
                  labelDisplayedRows={({ from, count }) => 
                    `Pagina ${Math.ceil(from / rowsPerPage)} din ${Math.ceil(count / rowsPerPage)}`}
                  sx={{ 
                    display: "flex", 
                    justifyContent: "flex-end",
                    color: darkMode ? '#fff' : 'inherit',
                    '.MuiTablePagination-select': {
                      color: darkMode ? '#fff' : 'inherit',
                      fontSize: { xs: '0.75rem', sm: '0.875rem' }
                    },
                    '.MuiTablePagination-selectIcon': {
                      color: darkMode ? '#fff' : 'inherit'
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
                  {paginatedEarnings.map((earning) => (
                    <Grid item xs={12} sm={6} md={4} lg={2.4} key={earning.id}>
                      <EarningCard earning={earning} />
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
                    count={filteredEarnings.length}
                    rowsPerPage={rowsPerPage}
                    page={page}
                    onPageChange={handleChangePage}
                    onRowsPerPageChange={handleChangeRowsPerPage}
                    labelRowsPerPage="Încasări pe pagină:"
                    labelDisplayedRows={({ from, count }) => 
                      `Pagina ${Math.ceil(from / rowsPerPage)} din ${Math.ceil(count / rowsPerPage)}`}
                    sx={{ 
                      color: darkMode ? '#fff' : 'inherit',
                      '.MuiTablePagination-select': {
                        fontSize: { xs: '0.75rem', sm: '0.875rem' },
                        color: darkMode ? '#fff' : 'inherit'
                      },
                      '.MuiTablePagination-selectIcon': {
                        color: darkMode ? '#fff' : 'inherit'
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
      </Box>
    </Box>
  );
};

export default Earnings;
