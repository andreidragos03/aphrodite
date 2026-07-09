import React, { useEffect, useState, useMemo, useContext } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import api from '../../api/api';
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import ViewModuleIcon from '@mui/icons-material/ViewModule';
import ViewListIcon from '@mui/icons-material/ViewList';
import PhoneIcon from '@mui/icons-material/Phone';
import EmailIcon from '@mui/icons-material/Email';
import Contacts from '@mui/icons-material/Contacts';
import PaymentsIcon from '@mui/icons-material/Payments';
import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, Button, IconButton, TableSortLabel, TablePagination, Tabs, Tab, Alert, Grid, Card, CardContent, Typography, ToggleButtonGroup, ToggleButton, useMediaQuery, Stack, Chip, CircularProgress } from "@mui/material";
import Swal from "sweetalert2";
import { ThemeContext } from '../../context/ThemeContext';
import { usePermissions } from "../../context/PermissionContext";
import { useSocket } from "../../context/SocketContext";
import { useLocation as useLocationContext } from "../../context/LocationContext";
import { useSubscription } from "../../context/SubscriptionContext";

const Clients: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { hasPermission } = usePermissions();
  const { socket, notifyDataChange } = useSocket();
  const { subscriptionTypeId } = useSubscription();
  const { selectedLocationId } = useLocationContext();
  const [clients, setClients] = useState<any[]>([]);
  const [clientTypes, setClientTypes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedViewMode = localStorage.getItem(`user-${id}_clientsViewMode`);
      return savedViewMode === 'cards' ? 'cards' : 'table';
    }
    return 'table';
  });
  const isLargeScreen = useMediaQuery('(min-width:1200px)');
  const [order, setOrder] = useState<"asc" | "desc">(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedSort = localStorage.getItem(`user-${id}_clientsSortOrder`);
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
      const savedSort = localStorage.getItem(`user-${id}_clientsSortOrder`);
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
      const savedPage = localStorage.getItem(`user-${id}_clientsPage`);
      return savedPage ? parseInt(savedPage, 10) : 0;
    }
    return 0;
  });
  const [rowsPerPage, setRowsPerPage] = useState(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedRowsPerPage = localStorage.getItem(`user-${id}_clientsRowsPerPage`);
      return savedRowsPerPage ? parseInt(savedRowsPerPage, 10) : 25;
    }
    return 25;
  });
  const [tabValue, setTabValue] = useState<string>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      return localStorage.getItem(`user-${id}_clientsTab`) || 'toti';
    }
    return 'toti';
  });
  const location = useLocation();
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const navigate = useNavigate();

  // Verificăm dacă utilizatorul are permisiuni de editare sau ștergere
  const hasEditPermission = hasPermission("Editare Client", "Manipulare");
  const hasDeletePermission = hasPermission("Ștergere Client", "Manipulare");
  const showActionsColumn = hasEditPermission || hasDeletePermission;

  useEffect(() => {
    const loadData = async () => {
      // Nu reîncărca dacă avem deja clienți
      if (clients.length > 0) {
        setLoading(false);
        return;
      }
      
      setLoading(true);
      try {
        await Promise.all([fetchClients(), fetchClientTypes()]);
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
        const element = document.getElementById(`client-${location.state.highlight}`);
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
  }, [location, selectedLocationId]);

  // Reset page when location changes
  useEffect(() => {
    setPage(0);
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_clientsPage`, '0');
    }
  }, [selectedLocationId]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_clientsTab`, tabValue);
    }
  }, [tabValue]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_clientsSortOrder`, JSON.stringify({ order, orderBy }));
    }
  }, [order, orderBy]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_clientsPage`, page.toString());
    }
  }, [page]);

  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = (data: { 
      type: string, 
      entityId?: string, 
      action?: string,
      details?: { 
        typeChanged?: boolean,
        oldType?: string,
        newType?: string
      }
    }) => {
      if (data.type === 'clients') {
        
        api.get("/clients")
          .then((response) => {
            const newClients = response.data;
            setClients(newClients);
            
            if (data.action === 'delete') {
              // Filtrăm clienții în funcție de tabul activ
              const filteredNewClients = newClients.filter((client: any) => {
                if (tabValue === 'toti') return true;
                return client.clientType?.name === tabValue;
              });
              
              // Calculăm numărul total de pagini pentru clienții filtrați
              const newTotalPages = Math.ceil(filteredNewClients.length / rowsPerPage);
              
              // Dacă pagina curentă depășește noul număr total de pagini, ajustăm la ultima pagină disponibilă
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
  }, [socket, clients, darkMode, page, rowsPerPage, tabValue]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_clientsViewMode`, viewMode);
    }
  }, [viewMode]);

  // Force cards view on smaller screens
  useEffect(() => {
    if (!isLargeScreen && viewMode === 'table') {
      setViewMode('cards');
    }
  }, [isLargeScreen, viewMode]);

  const fetchClients = async () => {
    try {
      const response = await api.get("/clients");
      setClients(response.data);
    } catch {
      // Handle error silently
    }
  };

  const fetchClientTypes = async () => {
    try {
      const response = await api.get("/clients/clientTypes");
      const types = response.data.map((type: any) => type.name);
      setClientTypes(['toti', ...types]);
    } catch {
      // Handle error silently
    }
  };

  const handleDelete = (id: number) => {
    if (isDeleting) return;
    
    Swal.fire({
      title: "Ești sigur că vrei să ștergi clientul?",
      text: "Această acțiune nu poate fi anulată!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
      cancelButtonColor: "#d33",
      confirmButtonText: "Da, șterge-l!",
      cancelButtonText: "Renunță",
      width: window.innerWidth < 768 ? '90%' : '700px',
      background: darkMode ? '#1e1e1e' : 'fff',
      color: darkMode ? '#fff' : '000',
      customClass: {
        popup: 'swal-mobile-popup',
        title: 'swal-mobile-title',
        htmlContainer: 'swal-mobile-text',
        confirmButton: 'swal-mobile-button',
        cancelButton: 'swal-mobile-cancel-button'
      }
    }).then((result) => {
      if (result.isConfirmed) {
        setIsDeleting(true);
        api.delete(`/clients/${id}`)
          .then(() => {
            // Notificăm alte tab-uri despre ștergerea clientului
            notifyDataChange('clients', id.toString(), 'delete');
            
            fetchClients();
            const newTotalPages = Math.ceil((clients.length - 1) / rowsPerPage);
            if (page >= newTotalPages) {
              setPage(Math.max(0, newTotalPages - 1));
            }
            
            setIsDeleting(false);
            Swal.fire({
              title: "Client șters!",
              text: "Clientul a fost șters cu succes!",
              icon: "success",
              confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
              confirmButtonText: "Închide",
              width: window.innerWidth < 768 ? '90%' : '500px',
              background: darkMode ? '#1e1e1e' : 'fff',
              color: darkMode ? '#fff' : '000',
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
            let errorMessage = error.response?.data?.message || "A apărut o eroare la ștergerea clientului";
            
            Swal.fire({
              title: "Eroare",
              text: errorMessage,
              icon: "error",
              confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
              confirmButtonText: "Închide",
              width: window.innerWidth < 768 ? '90%' : '500px',
              background: darkMode ? '#1e1e1e' : 'fff',
              color: darkMode ? '#fff' : '000',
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

  const sortedClients = [...clients].sort((a, b) => {
    if (orderBy === "name") {
      const fullNameA = `${a.firstName} ${a.lastName}`.toLowerCase();
      const fullNameB = `${b.firstName} ${b.lastName}`.toLowerCase();
      return order === "asc" 
        ? fullNameA.localeCompare(fullNameB)
        : fullNameB.localeCompare(fullNameA);
    }
    
    if (orderBy === "clientType") {
      const typeA = a.clientType?.name?.toLowerCase() || '';
      const typeB = b.clientType?.name?.toLowerCase() || '';
      return order === "asc" 
        ? typeA.localeCompare(typeB)
        : typeB.localeCompare(typeA);
    }
    
    if (a[orderBy] < b[orderBy]) return order === "asc" ? -1 : 1;
    if (a[orderBy] > b[orderBy]) return order === "asc" ? 1 : -1;
    return 0;
  });

  const filteredClients = useMemo(() => {
    // Pentru pachetele Essential și Professional (nu Premium), afișăm toți clienții
    if (subscriptionTypeId !== 3) {
      return sortedClients;
    }
    
    return sortedClients.filter((client: any) => {
      if (tabValue === 'toti') return true;
      // Verificăm dacă clientType este un obiect și accesăm proprietatea name
      return client.clientType?.name === tabValue;
    });
  }, [sortedClients, tabValue, subscriptionTypeId]);

  const paginatedClients = filteredClients.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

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
      localStorage.setItem(`user-${id}_clientsPage`, newPage.toString());
    }
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newRowsPerPage = parseInt(event.target.value, 10);
    setRowsPerPage(newRowsPerPage);
    setPage(0);
    
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_clientsRowsPerPage`, newRowsPerPage.toString());
    }
  };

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
  
  const ClientCard = ({ client }: { client: any }) => (
    <Card 
      id={`client-${client.id}`}
      sx={{ 
        height: '100%', 
        display: 'flex', 
        flexDirection: 'column',
        backgroundColor: client.id === highlightedId ? 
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
            <Contacts sx={{ mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            {highlightText(`${client.firstName} ${client.lastName}`)}
          </Typography>
          
          {subscriptionTypeId === 3 && (
            <Chip 
              label={highlightText(client.clientType?.name || '')}
              size="small"
              sx={{ 
                backgroundColor: darkMode ? 'rgba(102, 102, 204, 0.2)' : 'rgba(26, 26, 102, 0.1)', 
                color: darkMode ? '#3b82f6' : '#1a1a66',
                fontWeight: 'medium',
                fontSize: { xs: '0.7rem', sm: '0.8rem' }
              }}
            />
          )}
        </Box>
        
        <Box sx={{ mb: 2 }}>
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            mb: 1, 
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <PhoneIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            {highlightText(client.phone)}
          </Typography>
          
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            mb: 1, 
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <EmailIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            {highlightText(client.email)}
          </Typography>
          
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <PaymentsIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
                              Media lunară: {highlightText(`${client.monthlyAverageEarnings} lei`)}
          </Typography>
        </Box>
        
        <Box sx={{ mt: 'auto', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', pt: 1 }}>
          {showActionsColumn && (
            <Box className="client-action-button">
              {hasEditPermission && (
                <IconButton 
                  onClick={() => navigate(`/clients/edit-client/${client.id}`)}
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
                  onClick={() => handleDelete(client.id)}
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
    </Card>
  );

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
          {hasPermission("Adăugare Client", "Manipulare") && (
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
              onClick={() => navigate("/clients/add-client")}
            >
              Adaugă Client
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

      <Box>
        {subscriptionTypeId === 3 && (
          <Tabs
            value={tabValue}
            onChange={(_, newValue) => {
              setTabValue(newValue);
              setPage(0);
            }}
            sx={{
              mb: 2,
              '& .MuiTab-root': {
                textTransform: 'none',
                color: darkMode ? '#fff' : '#1a1a66',
                fontSize: { xs: '0.75rem', sm: '0.875rem' },
                minWidth: { xs: 'auto', sm: 90 },
                padding: { xs: '6px 10px', sm: '12px 16px' },
                '&.Mui-selected': {
                  color: darkMode ? '#3b82f6' : '#1a1a66',
                  fontWeight: 'bold',
                },
              },
              '& .MuiTabs-indicator': {
                backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
              },
            }}
          >
            {clientTypes.map((type) => (
              <Tab 
                key={type}
                label={type === 'toti' ? 'Toți' : type} 
                value={type}
                sx={{ textTransform: 'none' }}
              />
            ))}
          </Tabs>
        )}

        {filteredClients.length === 0 ? (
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
            Momentan nu există clienți definiți{tabValue !== 'toti' ? ` de tip ${tabValue}` : ''}.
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
                  minWidth: { xs: '800px', sm: '100%' }
                }
              }}>
                <Table>
                  <TableHead sx={{ backgroundColor: darkMode ? "#3b82f6" : "#1a1a66" }}>
                    <TableRow>
                      {[
                        { id: "name", label: "Client" },
                        { id: "contact", label: "Contact" },
                        { id: "monthlyAverageEarnings", label: "Media lunară" },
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
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {id === "contact" ? (
                            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                              <TableSortLabel
                                active={orderBy === "phone"}
                                direction={orderBy === "phone" ? order : "asc"}
                                onClick={() => handleSortRequest("phone")}
                                sx={{
                                  "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  color: "white",
                                  display: 'inline-flex',
                                  flexDirection: 'row',
                                  alignItems: 'center'
                                }}
                              >
                                Telefon
                              </TableSortLabel>
                              <TableSortLabel
                                active={orderBy === "email"}
                                direction={orderBy === "email" ? order : "asc"}
                                onClick={() => handleSortRequest("email")}
                                sx={{
                                  "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  color: "white",
                                  display: 'inline-flex',
                                  flexDirection: 'row',
                                  alignItems: 'center'
                                }}
                              >
                                Email
                              </TableSortLabel>
                            </Box>
                          ) : id === "details" ? (
                            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                              <TableSortLabel
                                active={orderBy === "createdAt"}
                                direction={orderBy === "createdAt" ? order : "asc"}
                                onClick={() => handleSortRequest("createdAt")}
                                sx={{
                                  "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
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
                                  "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                  color: "white",
                                  display: 'inline-flex',
                                  flexDirection: 'row',
                                  alignItems: 'center'
                                }}
                              >
                                Modificat
                              </TableSortLabel>
                            </Box>
                          ) : id === "name" ? (
                            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                              <TableSortLabel
                                active={orderBy === "name"}
                                direction={orderBy === "name" ? order : "asc"}
                                onClick={() => handleSortRequest("name")}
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
                              {subscriptionTypeId === 3 && (
                                <TableSortLabel
                                  active={orderBy === "clientType"}
                                  direction={orderBy === "clientType" ? order : "asc"}
                                  onClick={() => handleSortRequest("clientType")}
                                  sx={{
                                    "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                    "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                    color: "white",
                                    display: 'inline-flex',
                                    flexDirection: 'row',
                                    alignItems: 'center'
                                  }}
                                >
                                  Tip
                                </TableSortLabel>
                              )}
                            </Box>
                          ) : id !== "actions" ? (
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
                          ) : (
                            label
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {paginatedClients.map((client) => (
                      <TableRow 
                        key={client.id} 
                        id={`client-${client.id}`}
                        sx={{ 
                          "&:hover": { backgroundColor: darkMode ? '#333333' : "#f5f5f5" },
                          backgroundColor: client.id === highlightedId ? 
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
                          fontSize: { xs: '0.75rem', sm: '0.875rem' },
                          whiteSpace: { xs: 'normal', sm: 'nowrap' }
                        }}>
                          {highlightText(`${client.firstName} ${client.lastName}`)}
                          {subscriptionTypeId === 3 && (
                            <>
                              <br />
                              {highlightText(client.clientType?.name || '')}
                            </>
                          )}
                        </TableCell>
                        <TableCell sx={{ 
                          textAlign: "center",
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' },
                          whiteSpace: { xs: 'normal', sm: 'nowrap' }
                        }}>
                          {highlightText(client.phone)}
                          <br />
                          {highlightText(client.email)}
                        </TableCell>
                        <TableCell sx={{ 
                          textAlign: "center",
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' }
                        }}>{highlightText(client.monthlyAverageEarnings)} lei</TableCell>
                        {showActionsColumn && (
                          <TableCell sx={{ 
                            textAlign: "center",
                            padding: { xs: '8px 4px', sm: '16px' },
                            fontSize: { xs: '0.75rem', sm: '0.875rem' }
                          }}>
                            <Box sx={{ 
                              display: 'flex', 
                              flexDirection: { xs: 'row', sm: 'column' },
                              alignItems: 'center', 
                              gap: 0.5,
                              justifyContent: 'center'
                            }}>
                              {hasEditPermission && (
                                <IconButton 
                                  onClick={() => navigate(`/clients/edit-client/${client.id}`)}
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
                                <IconButton onClick={() => handleDelete(client.id)}>
                                  <DeleteIcon sx={{ 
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
                  count={filteredClients.length}
                  rowsPerPage={rowsPerPage}
                  page={page}
                  onPageChange={handleChangePage}
                  onRowsPerPageChange={handleChangeRowsPerPage}
                  labelRowsPerPage="Clienți pe pagină:"
                  labelDisplayedRows={({ from, count }) => `Pagina ${Math.ceil(from / rowsPerPage)} din ${Math.ceil(count / rowsPerPage)}`}
                  sx={{ 
                    display: "flex", 
                    justifyContent: "flex-end",
                    color: darkMode ? '#fff' : 'inherit',
                    '.MuiTablePagination-select': {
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
              </TableContainer>
            )}

            {/* Cards View */}
            {viewMode === 'cards' && (
              <>
                <Grid container spacing={2}>
                  {paginatedClients.map((client) => (
                    <Grid item xs={12} sm={6} md={4} lg={2.4} key={client.id}>
                      <ClientCard client={client} />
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
                    count={filteredClients.length}
                    rowsPerPage={rowsPerPage}
                    page={page}
                    onPageChange={handleChangePage}
                    onRowsPerPageChange={handleChangeRowsPerPage}
                    labelRowsPerPage="Clienți pe pagină:"
                    labelDisplayedRows={({ from, count }) => `Pagina ${Math.ceil(from / rowsPerPage)} din ${Math.ceil(count / rowsPerPage)}`}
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

export default Clients;
