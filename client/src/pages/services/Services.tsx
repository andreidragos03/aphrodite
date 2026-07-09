import React, { useEffect, useState, useContext } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import api from "../../api/api";
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import ViewModuleIcon from '@mui/icons-material/ViewModule';
import ViewListIcon from '@mui/icons-material/ViewList';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import Payments from '@mui/icons-material/Payments';
import { Box, Button, Card, Typography, Collapse, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, IconButton, List, ListItem, TableSortLabel, TablePagination, Alert, Grid, CardContent, useMediaQuery, Chip, ToggleButtonGroup, ToggleButton, Stack, CircularProgress } from "@mui/material";
import Swal from 'sweetalert2';
import { ThemeContext } from '../../context/ThemeContext';
import { usePermissions } from "../../context/PermissionContext";
import { useSocket } from "../../context/SocketContext";
import { useLocation as useLocationContext } from "../../context/LocationContext";
import { useSubscription } from "../../context/SubscriptionContext";

const Services: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { hasPermission } = usePermissions();
  const { socket, notifyDataChange } = useSocket();
  const { hasFeatureAccess } = useSubscription();
  const { selectedLocationId } = useLocationContext();
  const [services, setServices] = useState<any[]>([]);
  const [serviceTypes, setServiceTypes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const isLargeScreen = useMediaQuery('(min-width:1200px)');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedViewMode = localStorage.getItem(`user-${id}_servicesViewMode`);
      return savedViewMode === 'cards' ? 'cards' : 'table';
    }
    return 'table';
  });
  const [expandedTypes, setExpandedTypes] = useState<string[]>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedExpandedTypes = localStorage.getItem(`user-${id}_expandedServiceTypes`);
      return savedExpandedTypes ? JSON.parse(savedExpandedTypes) : [];
    }
    return [];
  });
  const [sortCriteria, setSortCriteria] = useState<{[key: string]: {order: "asc" | "desc", orderBy: string}}>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedSortCriteria = localStorage.getItem(`user-${id}_servicesSortCriteria`);
      return savedSortCriteria ? JSON.parse(savedSortCriteria) : {};
    }
    return {};
  });
  const [pagesPerType, setPagesPerType] = useState<{ [key: string]: number }>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedPagesPerType = localStorage.getItem(`user-${id}_servicesPagesPerType`);
      return savedPagesPerType ? JSON.parse(savedPagesPerType) : {};
    }
    return {};
  });
  const [rowsPerPagePerType, setRowsPerPagePerType] = useState<{ [key: string]: number }>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedRowsPerPagePerType = localStorage.getItem(`user-${id}_servicesRowsPerPagePerType`);
      return savedRowsPerPagePerType ? JSON.parse(savedRowsPerPagePerType) : {};
    }
    return {};
  });
  const location = useLocation();
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const navigate = useNavigate();

  useEffect(() => {
    const loadData = async () => {
      // Nu reîncărca dacă avem deja servicii
      if (services.length > 0) {
        setLoading(false);
        return;
      }
      
      setLoading(true);
      try {
        await Promise.all([fetchServiceTypes(), fetchServices()]);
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

  // Reset pages when location changes
  useEffect(() => {
    // Reset all pages to 0 for all service types
    const resetPages: { [key: string]: number } = {};
    serviceTypes.forEach(type => {
      resetPages[type] = 0;
    });
    setPagesPerType(resetPages);
    
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_servicesPagesPerType`, JSON.stringify(resetPages));
    }
  }, [selectedLocationId, serviceTypes]);

  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = (data: { type: string, action?: string }) => {
      if (data.type === 'services') {
        
        api.get("/services")
          .then((response) => {
            const newServices = response.data;
            setServices(newServices);
            
            if (data.action === 'delete') {
              // Pentru fiecare tip de serviciu, verificăm și ajustăm pagina curentă dacă e necesar
              const newGroupedServices = newServices.reduce((acc: { [key: string]: any[] }, service: any) => {
                const type = service.serviceType?.name || 'Necunoscut';
                if (!acc[type]) {
                  acc[type] = [];
                }
                acc[type].push(service);
                return acc;
              }, {});

              Object.entries(newGroupedServices).forEach(([type, services]) => {
                const currentPage = pagesPerType[type] || 0;
                const rowsPerPage = getRowsPerPage(type);
                const newTotalPages = Math.ceil((services as any[]).length / rowsPerPage);
                
                if (currentPage >= newTotalPages && newTotalPages > 0) {
                  setPagesPerType(prev => ({
                    ...prev,
                    [type]: Math.max(0, newTotalPages - 1)
                  }));
                }
              });
            }
          })
      }
    };
    
    socket.on('refreshData', handleRefreshData);
    
    return () => {
      socket.off('refreshData', handleRefreshData);
    };
  }, [socket, pagesPerType, rowsPerPagePerType]);

  useEffect(() => {
    // Inițializăm criteriile de sortare implicite pentru fiecare tip de serviciu
    if (serviceTypes.length > 0 && Object.keys(sortCriteria).length === 0) {
      const initialCriteria: {[key: string]: {order: "asc" | "desc", orderBy: string}} = {};
      serviceTypes.forEach(type => {
        initialCriteria[type] = { order: "asc", orderBy: "name" };
      });
      setSortCriteria(initialCriteria);
    }
  }, [serviceTypes, sortCriteria]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_servicesSortCriteria`, JSON.stringify(sortCriteria));
    }
  }, [sortCriteria]);

  useEffect(() => {
    if (location.state?.highlight) {
      setHighlightedId(location.state.highlight);
      setSearchTerm(location.state.searchTerm);
      
      const service = services.find(s => s.id === location.state.highlight);
      if (service) {
        // Setăm pagina înainte de expandare
        if (location.state.targetPage !== undefined) {
          setPagesPerType(prev => ({
            ...prev,
            [service.serviceType]: location.state.targetPage
          }));
        }

        // Determinăm tipul serviciului, fie din serviciu găsit, fie din state
        const serviceType = service.serviceType?.name || service.serviceType || location.state?.serviceType;

        // Folosim un singur setTimeout pentru toată secvența
        setTimeout(() => {
          // Expandăm categoria cu prioritate din serviceType dacă există
          if (serviceType && !expandedTypes.includes(serviceType)) {
            setExpandedTypes(prev => [...prev, serviceType]);
          }
          
          // Așteptăm puțin mai mult pentru scroll pentru a permite expandarea completă
          setTimeout(() => {
            const element = document.getElementById(`service-${location.state.highlight}`);
            if (element) {
              element.scrollIntoView({ 
                behavior: 'smooth', 
                block: 'center'
              });
            }
          }, 300); // Așteptăm să se termine animația de expandare
        }, 100);
      }
    }
  }, [location, services, expandedTypes]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_servicesPagesPerType`, JSON.stringify(pagesPerType));
    }
  }, [pagesPerType]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_servicesViewMode`, viewMode);
    }
  }, [viewMode]);

  // Force cards view on smaller screens
  useEffect(() => {
    if (!isLargeScreen && viewMode === 'table') {
      setViewMode('cards');
    }
  }, [isLargeScreen, viewMode]);

  const fetchServiceTypes = async () => {
    try {
      const response = await api.get("/services/service-types");
      setServiceTypes(response.data.map((type: any) => type.name));
    } catch {
      // Handle error silently
    }
  };

  const fetchServices = async () => {
    try {
      const response = await api.get("/services");
      setServices(response.data);
    } catch {
      // Handle error silently
    }
  };

  const handleExpand = (serviceType: string) => {
    setExpandedTypes(prev => {
      const newExpandedTypes = prev.includes(serviceType)
        ? prev.filter(type => type !== serviceType)
        : [...prev, serviceType];
      
      // Salvăm noua stare în localStorage
      const savedUser = sessionStorage.getItem("user");
      if (savedUser) {
        const { id } = JSON.parse(savedUser);
        localStorage.setItem(`user-${id}_expandedServiceTypes`, JSON.stringify(newExpandedTypes));
      }
      
      return newExpandedTypes;
    });
  };

  const handleDelete = (id: number, serviceType: string) => {
    if (isDeleting) return;
    
    Swal.fire({
      title: "Ești sigur că vrei să ștergi serviciul?",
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
        cancelButton: 'swal-mobile-cancel-button'
      }
    }).then((result) => {
      if (result.isConfirmed) {
        setIsDeleting(true);
        api
          .delete(`/services/${id}`)
          .then(() => {
            // Notificăm alte tab-uri despre ștergerea serviciului
            notifyDataChange('services', id.toString(), 'delete');
            
            fetchServices();
            
            const servicesOfType = services.filter(s => s.serviceType === serviceType);
            const newTotalPages = Math.ceil((servicesOfType.length - 1) / getRowsPerPage(serviceType));
            if (pagesPerType[serviceType] >= newTotalPages) {
              setPagesPerType(prev => ({
                ...prev,
                [serviceType]: Math.max(0, newTotalPages - 1)
              }));
            }
            
            setIsDeleting(false);
            Swal.fire({
              title: "Serviciu șters!",
              text: "Serviciul a fost șters cu succes!",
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
            let errorMessage = error.response?.data?.message || "A apărut o eroare la ștergerea serviciului";
            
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

  const handleSortRequest = (property: string, serviceType: string) => {
    setSortCriteria(prev => {
      const currentCriteria = prev[serviceType] || { order: "asc", orderBy: "createdAt" };
      return {
        ...prev,
        [serviceType]: {
          order: currentCriteria.orderBy === property && currentCriteria.order === "asc" ? "desc" : "asc",
          orderBy: property
        }
      };
    });
  };

  const handleChangePage = (serviceType: string, newPage: number) => {
    setPagesPerType(prev => {
      const newPagesPerType = {
        ...prev,
        [serviceType]: newPage
      };
      
      // Salvăm în localStorage
      const savedUser = sessionStorage.getItem("user");
      if (savedUser) {
        const { id } = JSON.parse(savedUser);
        localStorage.setItem(`user-${id}_servicesPagesPerType`, JSON.stringify(newPagesPerType));
      }
      
      return newPagesPerType;
    });
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>, serviceType: string) => {
    const newRowsPerPage = parseInt(event.target.value, 10);
    setRowsPerPagePerType(prev => ({
      ...prev,
      [serviceType]: newRowsPerPage
    }));
    
    // Resetăm pagina curentă pentru acest tip de serviciu
    setPagesPerType(prev => ({
      ...prev,
      [serviceType]: 0
    }));
    
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const currentRowsPerPagePerType = {
        ...rowsPerPagePerType,
        [serviceType]: newRowsPerPage
      };
      localStorage.setItem(`user-${id}_servicesRowsPerPagePerType`, JSON.stringify(currentRowsPerPagePerType));
    }
  };

  const getSortedServices = (services: any[], serviceType: string) => {
    const currentCriteria = sortCriteria[serviceType] || { order: "asc", orderBy: "name" };
    return [...services].sort((a, b) => {
      const valueA = a[currentCriteria.orderBy];
      const valueB = b[currentCriteria.orderBy];

      if (typeof valueA === 'string' && typeof valueB === 'string') {
        return currentCriteria.order === 'asc'
          ? valueA.localeCompare(valueB)
          : valueB.localeCompare(valueA);
      } else {
        return currentCriteria.order === 'asc'
          ? valueA - valueB
          : valueB - valueA;
      }
    });
  };

  const handleChangeView = (_: React.MouseEvent<HTMLElement>, newView: 'table' | 'cards' | null) => {
    if (newView !== null) {
      setViewMode(newView);
    }
  };

  const ServiceCard = ({ service, serviceType }: { service: any, serviceType: string }) => (
    <Card 
      id={`service-${service.id}`}
      sx={{ 
        height: '100%', 
        display: 'flex', 
        flexDirection: 'column',
        backgroundColor: service.id === highlightedId ? 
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
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
          <Typography variant="h6" component="div" sx={{ 
            fontWeight: 'bold', 
            display: 'flex', 
            alignItems: 'center',
            fontSize: { xs: '0.9rem', sm: '1.1rem', md: '1.25rem' }
          }}>
            <ViewListIcon sx={{ mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            {highlightText(service.name)}
          </Typography>
          
          <Chip 
            label={highlightText(serviceType)}
            size="small"
            sx={{ 
              backgroundColor: darkMode ? 'rgba(102, 102, 204, 0.2)' : 'rgba(26, 26, 102, 0.1)', 
              color: darkMode ? '#3b82f6' : '#1a1a66',
              fontWeight: 'medium',
              fontSize: { xs: '0.7rem', sm: '0.8rem' }
            }}
          />
        </Box>
        
        <Box sx={{ mb: 2 }}>
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            mb: 1, 
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <Payments sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            Preț: {highlightText(`${service.price} lei`)}
          </Typography>
          
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            mb: 1, 
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <AccessTimeIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            Durată: {highlightText(`${service.duration} min`)}
          </Typography>
        </Box>
        
        {hasProductAccess && (
          <Box sx={{ flex: 1 }}>
            <Typography variant="body2" sx={{ 
              color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit', 
              mb: 1, 
              fontWeight: 'medium',
              fontSize: { xs: '0.75rem', sm: '0.875rem' }
            }}>
              Produse:
            </Typography>
            {service.serviceProducts?.length > 0 ? (
              <List dense sx={{ p: 0, ml: 2 }}>
                {service.serviceProducts.map((serviceProduct: any, index: number) => (
                  <ListItem key={index} sx={{ 
                    pl: 0, py: 0.5,
                    color: darkMode ? 'rgba(255, 255, 255, 0.6)' : 'inherit',
                    fontSize: { xs: '0.7rem', sm: '0.85rem' },
                    '&::before': {
                      content: '"•"',
                      marginRight: '8px',
                      color: darkMode ? '#3b82f6' : '#1a1a66'
                    }
                  }}>
                    {highlightText(serviceProduct.product.name)}
                  </ListItem>
                ))}
              </List>
            ) : (
              <Typography variant="body2" sx={{ 
                ml: 2,
                color: darkMode ? 'rgba(255, 255, 255, 0.5)' : 'rgba(0, 0, 0, 0.5)',
                fontStyle: 'italic',
                fontSize: { xs: '0.7rem', sm: '0.85rem' }
              }}>
                Fără produse
              </Typography>
            )}
          </Box>
        )}
        
        <Box sx={{ mt: 'auto', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', pt: 1 }}>
          {(hasEditPermission || hasDeletePermission) && (
            <Box className="service-action-button">
              {hasEditPermission && (
                <IconButton 
                  onClick={() => navigate(`/services/edit-service/${service.id}`)}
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
                  onClick={() => handleDelete(service.id, serviceType)}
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

  const groupedServices = services.reduce((acc: { [key: string]: any[] }, service) => {
    const type = service.serviceType?.name || 'Necunoscut';
    if (!acc[type]) {
      acc[type] = [];
    }
    acc[type].push(service);
    return acc;
  }, {});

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

  // Funcție pentru a obține numărul de rânduri pe pagină pentru un anumit tip de serviciu
  const getRowsPerPage = (serviceType: string) => {
    return rowsPerPagePerType[serviceType] || 8; // Valoarea implicită este 8
  };

  // Verificăm dacă utilizatorul are permisiuni de editare sau ștergere
  const hasEditPermission = hasPermission("Editare Serviciu", "Manipulare");
  const hasDeletePermission = hasPermission("Ștergere Serviciu", "Manipulare");
  const showActionsColumn = hasEditPermission || hasDeletePermission;
  
  // Verificăm dacă utilizatorul are acces la produse
  const hasProductAccess = hasFeatureAccess("products");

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
          {hasPermission("Adăugare Serviciu", "Manipulare") && (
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
              onClick={() => navigate("/services/add-service")}
            >
              Adaugă Serviciu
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

      {(
        serviceTypes.map(serviceType => {
          const servicesOfType = groupedServices[serviceType] || [];
          const currentPage = pagesPerType[serviceType] || 0;
        
        return (
          <Box key={serviceType}>
            <Card 
              onClick={() => handleExpand(serviceType)} 
              sx={{ 
                cursor: "pointer", 
                mb: 2, 
                p: { xs: 1.5, sm: 2 },
                display: "flex", 
                justifyContent: "space-between", 
                alignItems: "center",
                backgroundColor: servicesOfType.some(s => s.id === highlightedId) ? 
                  (darkMode ? '#333333' : '#fff9c4') : 
                  (darkMode ? '#1e1e1e' : 'inherit'),
                color: darkMode ? '#fff' : 'inherit'
              }}
            >
              <Typography 
                variant="h6" 
                fontWeight="bold" 
                sx={{ 
                  color: darkMode ? '#fff' : 'inherit',
                  fontSize: { xs: '1rem', sm: '1.25rem' }
                }}
              >
                {highlightText(serviceType)}
              </Typography>
              {expandedTypes.includes(serviceType) ? 
                <KeyboardArrowDownIcon sx={{ color: darkMode ? '#fff' : 'inherit' }} /> : 
                <KeyboardArrowRightIcon sx={{ color: darkMode ? '#fff' : 'inherit' }} />}
            </Card>

            <Collapse in={expandedTypes.includes(serviceType)}>
              {servicesOfType.length === 0 ? (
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
                  Momentan nu există servicii definite de tip {serviceType}.
                </Alert>
              ) : (
                <>
                  {viewMode === 'table' && isLargeScreen ? (
                    <TableContainer component={Paper} sx={{ 
                      mb: 4,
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
                              { id: "name", label: "Serviciu" },
                              ...(hasProductAccess ? [{ id: "serviceProducts", label: "Produse" }] : []),
                              { id: "price_duration", label: "Preț / Durată" },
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
                                      active={sortCriteria[serviceType]?.orderBy === "name"}
                                      direction={sortCriteria[serviceType]?.orderBy === "name" ? sortCriteria[serviceType]?.order : "asc"}
                                      onClick={() => handleSortRequest("name", serviceType)}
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
                                      active={sortCriteria[serviceType]?.orderBy === "updatedAt"}
                                      direction={sortCriteria[serviceType]?.orderBy === "updatedAt" ? sortCriteria[serviceType]?.order : "asc"}
                                      onClick={() => handleSortRequest("updatedAt", serviceType)}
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
                                ) : id === "price_duration" ? (
                                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                    <TableSortLabel
                                      active={sortCriteria[serviceType]?.orderBy === "price"}
                                      direction={sortCriteria[serviceType]?.orderBy === "price" ? sortCriteria[serviceType]?.order : "asc"}
                                      onClick={() => handleSortRequest("price", serviceType)}
                                      sx={{
                                        "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                        "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                        color: "white",
                                        display: 'inline-flex',
                                        flexDirection: 'row',
                                        alignItems: 'center'
                                      }}
                                    >
                                      Preț
                                    </TableSortLabel>
                                    <TableSortLabel
                                      active={sortCriteria[serviceType]?.orderBy === "duration"}
                                      direction={sortCriteria[serviceType]?.orderBy === "duration" ? sortCriteria[serviceType]?.order : "asc"}
                                      onClick={() => handleSortRequest("duration", serviceType)}
                                      sx={{
                                        "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                        "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                        color: "white",
                                        display: 'inline-flex',
                                        flexDirection: 'row',
                                        alignItems: 'center'
                                      }}
                                    >
                                      Durată
                                    </TableSortLabel>
                                  </Box>
                                ) : id !== "actions" ? (
                                  <TableSortLabel
                                    active={sortCriteria[serviceType]?.orderBy === id}
                                    direction={sortCriteria[serviceType]?.orderBy === id ? sortCriteria[serviceType]?.order : "asc"}
                                    onClick={() => handleSortRequest(id, serviceType)}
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
                          {getSortedServices(servicesOfType, serviceType)
                            .map((service: any) => (
                              <TableRow 
                                key={service.id}
                                id={`service-${service.id}`}
                                sx={{ 
                                  "&:hover": { backgroundColor: darkMode ? '#333333' : "#f5f5f5" },
                                  backgroundColor: service.id === highlightedId ? 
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
                                  {highlightText(service.name)}
                                </TableCell>
                                {hasProductAccess && (
                                  <TableCell>
                                    {service.serviceProducts?.length > 0 ? (
                                      <List dense sx={{ 
                                        display: 'flex', 
                                        flexDirection: 'column', 
                                        alignItems: 'center', 
                                        pl: { xs: 1, sm: 2 },
                                        py: { xs: 0.5, sm: 1 }
                                      }}>
                                        {service.serviceProducts.map((serviceProduct: any) => (
                                          <ListItem key={serviceProduct.id} sx={{ 
                                            pl: 0,
                                            justifyContent: 'center',
                                            textAlign: 'center',
                                            width: 'auto',
                                            color: darkMode ? '#fff' : 'inherit',
                                            fontSize: { xs: '0.75rem', sm: '0.875rem' }
                                          }}>
                                            {highlightText(serviceProduct.product.name)}
                                          </ListItem>
                                        ))}
                                      </List>
                                    ) : (
                                      <Typography 
                                        variant="body2" 
                                        sx={{ 
                                          textAlign: "center",
                                          color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'rgba(0, 0, 0, 0.6)'
                                        }}
                                      >
                                        Fără produse
                                      </Typography>
                                    )}
                                  </TableCell>
                                )}
                                <TableCell sx={{ 
                                  textAlign: "center",
                                  padding: { xs: '8px 4px', sm: '16px' },
                                  fontSize: { xs: '0.75rem', sm: '0.875rem' },
                                  whiteSpace: { xs: 'normal', sm: 'nowrap' }
                                }}>
                                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
                                    <Typography variant="body2" sx={{ m: 0, p: 0 }}>
                                      {highlightText(`${service.price} lei`)}
                                    </Typography>
                                    <Typography variant="body2" sx={{ m: 0, p: 0, color: darkMode ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.6)' }}>
                                      {highlightText(`${service.duration} min.`)}
                                    </Typography>
                                  </Box>
                                </TableCell>
                                {showActionsColumn && (
                                  <TableCell sx={{ 
                                    textAlign: "center",
                                    padding: { xs: '8px 4px', sm: '16px' },
                                    fontSize: { xs: '0.75rem', sm: '0.875rem' },
                                    whiteSpace: { xs: 'normal', sm: 'nowrap' }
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
                                          sx={{ 
                                            padding: { xs: '4px', sm: '8px' }
                                          }}
                                          onClick={() => navigate(`/services/edit-service/${service.id}`)}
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
                                          sx={{ 
                                            padding: { xs: '4px', sm: '8px' }
                                          }}
                                          onClick={() => handleDelete(service.id, serviceType)}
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
                        rowsPerPageOptions={[8, 20, 40]}
                        count={servicesOfType.length}
                        rowsPerPage={getRowsPerPage(serviceType)}
                        page={currentPage}
                        onPageChange={(_, newPage) => handleChangePage(serviceType, newPage)}
                        onRowsPerPageChange={(event) => handleChangeRowsPerPage(event, serviceType)}
                        labelRowsPerPage="Servicii pe pagină:"
                        labelDisplayedRows={({ from, count }) => 
                          `Pagina ${Math.ceil(from / getRowsPerPage(serviceType))} din ${Math.ceil(count / getRowsPerPage(serviceType))}`}
                        sx={{ 
                          display: "none", 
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
                  ) : (
                    <>
                      <Grid container spacing={2} sx={{ mb: 3 }}>
                        {getSortedServices(servicesOfType, serviceType)
                          .map((service: any) => (
                            <Grid item xs={12} sm={6} md={4} lg={2.4} key={service.id}>
                              <ServiceCard service={service} serviceType={serviceType} />
                            </Grid>
                          ))}
                      </Grid>
                      
                      <Box sx={{ 
                        mt: 2, 
                        mb: 3,
                        display: 'flex', 
                        justifyContent: 'center'
                      }}>
                        <TablePagination
                          component="div"
                          rowsPerPageOptions={[8, 20, 40]}
                          count={servicesOfType.length}
                          rowsPerPage={getRowsPerPage(serviceType)}
                          page={currentPage}
                          onPageChange={(_, newPage) => handleChangePage(serviceType, newPage)}
                          onRowsPerPageChange={(event) => handleChangeRowsPerPage(event, serviceType)}
                          labelRowsPerPage="Servicii pe pagină:"
                          labelDisplayedRows={({ from, count }) => 
                            `Pagina ${Math.ceil(from / getRowsPerPage(serviceType))} din ${Math.ceil(count / getRowsPerPage(serviceType))}`}
                          sx={{ 
                            display: "none",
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
            </Collapse>
          </Box>
        );
      }))}
    </Box>
  );
};

export default Services;

