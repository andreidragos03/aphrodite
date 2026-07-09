import React, { useEffect, useState, useMemo, useContext } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import api from "../../api/api";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import ViewModuleIcon from '@mui/icons-material/ViewModule';
import ViewListIcon from '@mui/icons-material/ViewList';
import PhoneIcon from '@mui/icons-material/Phone';
import EmailIcon from '@mui/icons-material/Email';
import PersonIcon from '@mui/icons-material/Person';
import ScheduleIcon from '@mui/icons-material/Schedule';
import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, Box, Button, IconButton, TableSortLabel, TablePagination, ToggleButtonGroup, ToggleButton, Tabs, Tab, Alert, Grid, Card, CardContent, Typography, useMediaQuery, Stack, Chip, CircularProgress } from "@mui/material";
import Swal from "sweetalert2";
import { ThemeContext } from '../../context/ThemeContext';
import { usePermissions } from "../../context/PermissionContext";
import { ViewList } from "@mui/icons-material";
import { useSocket } from "../../context/SocketContext";
import { useLocation as useLocationContext } from "../../context/LocationContext";

const Employees: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { hasPermission } = usePermissions();
  const { socket, notifyDataChange } = useSocket();
  const { selectedLocationId } = useLocationContext();
  const [employees, setEmployees] = useState<any[]>([]);
  const [employeeTypes, setEmployeeTypes] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedViewMode = localStorage.getItem(`user-${id}_employeesViewMode`);
      return savedViewMode === 'cards' ? 'cards' : 'table';
    }
    return 'table';
  });
  const isLargeScreen = useMediaQuery('(min-width:1200px)');
  const [order, setOrder] = useState<"asc" | "desc">(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedSort = localStorage.getItem(`user-${id}_employeesSortOrder`);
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
      const savedSort = localStorage.getItem(`user-${id}_employeesSortOrder`);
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
      const savedPage = localStorage.getItem(`user-${id}_employeesPage`);
      return savedPage ? parseInt(savedPage, 10) : 0;
    }
    return 0;
  });
  const [rowsPerPage, setRowsPerPage] = useState(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedRowsPerPage = localStorage.getItem(`user-${id}_employeesRowsPerPage`);
      return savedRowsPerPage ? parseInt(savedRowsPerPage, 10) : 25;
    }
    return 25;
  });
  const [activeTab, setActiveTab] = useState<string>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      return localStorage.getItem(`user-${id}_employeesTab_employeeType`) || 'toti';
    }
    return 'toti';
  });
  const location = useLocation();
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const navigate = useNavigate();

  // Verificăm dacă utilizatorul are permisiuni de editare sau ștergere
  const hasEditPermission = hasPermission("Editare Angajat", "Manipulare");
  const hasDeletePermission = hasPermission("Ștergere Angajat", "Manipulare");
  const showActionsColumn = hasEditPermission || hasDeletePermission;

  useEffect(() => {
    const loadData = async () => {
      // Nu reîncărca dacă avem deja angajați
      if (employees.length > 0) {
        setLoading(false);
        return;
      }
      
      setLoading(true);
      try {
        await Promise.all([fetchEmployees(), fetchTypes()]);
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
        const element = document.getElementById(`employee-${location.state.highlight}`);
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
      localStorage.setItem(`user-${id}_employeesPage`, '0');
    }
  }, [selectedLocationId]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_employeesTab_employeeType`, activeTab);
    }
  }, [activeTab]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_employeesSortOrder`, JSON.stringify({ order, orderBy }));
    }
  }, [order, orderBy]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_employeesPage`, page.toString());
    }
  }, [page]);

  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = async (data: { type: string, action?: string }) => {
      if (data.type === 'employees') {
        try {
          const response = await api.get("/employees");
          const newEmployees = response.data;
          setEmployees(newEmployees);
          
          if (data.action === 'delete') {
            // Filtrăm angajații în funcție de filtrul activ
            const filteredNewEmployees = newEmployees.filter((employee: any) => {
              if (activeTab === 'toti') return true;
              return employee.employeeType?.name === activeTab;
            });

            const newTotalPages = Math.ceil(filteredNewEmployees.length / rowsPerPage);
            if (page >= newTotalPages && newTotalPages > 0) {
              setPage(Math.max(0, newTotalPages - 1));
            }
          }
        } catch {
          // Handle error silently
        }
      }
    };
    
    socket.on('refreshData', handleRefreshData);
    
    return () => {
      socket.off('refreshData', handleRefreshData);
    };
  }, [socket, page, rowsPerPage, activeTab]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_employeesViewMode`, viewMode);
    }
  }, [viewMode]);

  useEffect(() => {
    if (!isLargeScreen && viewMode === 'table') {
      setViewMode('cards');
    }
  }, [isLargeScreen, viewMode]);

  const fetchEmployees = async () => {
    try {
      const response = await api.get("/employees");
      setEmployees(response.data);
    } catch {
      // Handle error silently
    }
  };

  const fetchTypes = async () => {
    try {
      // Fetch employee types
      const employeeTypesResponse = await api.get("/employees/employeeTypes");
      const employeeTypesData = employeeTypesResponse.data.map((type: any) => type.name);
      setEmployeeTypes(['toti', ...employeeTypesData]);
    } catch {
      // Handle error silently
    }
  };

  const handleDelete = (id: number) => {
    if (isDeleting) return;
    
    Swal.fire({
      title: "Ești sigur că vrei să dezactivezi angajatul?",
      text: "Contul de utilizator va fi șters și angajatul va fi dezactivat (nu va mai apărea în listă).",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
      cancelButtonColor: "#d33",
      confirmButtonText: "Da, dezactivează!",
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
          .delete(`/employees/${id}`)
          .then((response) => {
            // Notificăm alte tab-uri despre dezactivarea angajatului
            notifyDataChange('employees', id.toString(), 'delete');
            
            fetchEmployees();
            const newTotalPages = Math.ceil((employees.length - 1) / rowsPerPage);
            if (page >= newTotalPages) {
              setPage(Math.max(0, newTotalPages - 1));
            }
            
            setIsDeleting(false);
            Swal.fire({
              title: "Angajat dezactivat!",
              text: response.data.message || "Angajatul a fost dezactivat cu succes!",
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
            const errorMessage = error.response?.data?.message || "A apărut o problemă la dezactivarea angajatului.";
            Swal.fire({
              title: "Eroare!",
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

  const sortedEmployees = [...employees].sort((a, b) => {
    if (orderBy === "name") {
      const fullNameA = `${a.firstName} ${a.lastName}`.toLowerCase();
      const fullNameB = `${b.firstName} ${b.lastName}`.toLowerCase();
      return order === "asc" 
        ? fullNameA.localeCompare(fullNameB)
        : fullNameB.localeCompare(fullNameA);
    }
    
    if (orderBy === "employeeType") {
      const typeA = a.employeeType?.name?.toLowerCase() || '';
      const typeB = b.employeeType?.name?.toLowerCase() || '';
      return order === "asc" 
        ? typeA.localeCompare(typeB)
        : typeB.localeCompare(typeA);
    }
    

    
    if (a[orderBy] < b[orderBy]) return order === "asc" ? -1 : 1;
    if (a[orderBy] > b[orderBy]) return order === "asc" ? 1 : -1;
    return 0;
  });

  const handleTabChange = (_: React.SyntheticEvent, newValue: string) => {
    setActiveTab(newValue);
    setPage(0);
  };

  const filteredEmployees = useMemo(() => {
    return sortedEmployees.filter((employee: any) => {
      if (activeTab === 'toti') return true;
      return employee.employeeType?.name === activeTab;
    });
  }, [sortedEmployees, activeTab]);

  const paginatedEmployees = filteredEmployees.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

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
      localStorage.setItem(`user-${id}_employeesPage`, newPage.toString());
    }
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newRowsPerPage = parseInt(event.target.value, 10);
    setRowsPerPage(newRowsPerPage);
    setPage(0);
    
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_employeesRowsPerPage`, newRowsPerPage.toString());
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

  // Funcție pentru a formata programul pentru afișare
  const formatScheduleForDisplay = (schedule: any) => {
    if (!schedule) return '-';
    
    // Dacă este în formatul vechi (string)
    if (typeof schedule === 'string') {
      return schedule;
    }
    
    // Dacă este în noul format (obiect cu weekA și weekB)
    if (typeof schedule === 'object' && schedule.weekA && schedule.weekB) {
      const daysMap: { [key: string]: string } = {
        'Luni': 'L',
        'Marți': 'Ma',
        'Miercuri': 'Mi',
        'Joi': 'J',
        'Vineri': 'V',
        'Sâmbătă': 'S',
        'Duminică': 'D'
      };
      
      const formatWeekSchedule = (weekSchedule: any) => {
        // Ordinea corectă a zilelor săptămânii
        const daysOrder = ['Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă', 'Duminică'];
        
        const activeDays = daysOrder.filter(day => 
          weekSchedule[day] && !weekSchedule[day].isClosed
        );
        
        if (activeDays.length === 0) return ['Liber'];
        
        // Returnăm un array cu fiecare zi pentru afișare pe rânduri separate
        return activeDays.map(day => {
          const daySchedule = weekSchedule[day];
          return `${daysMap[day]}: ${daySchedule.start}-${daySchedule.end}`;
        });
      };
      
      const weekADays = formatWeekSchedule(schedule.weekA);
      const weekBDays = formatWeekSchedule(schedule.weekB);
      
      // Afișăm întotdeauna în două coloane
      return {
        isComplex: true,
        weekA: weekADays,  // Array de zile pentru săptămâna A
        weekB: weekBDays  // Array de zile pentru săptămâna B
      };
    }
    
    return 'Format necunoscut';
  };

  // Funcție pentru afișarea programului cu highlight
  const renderScheduleWithHighlight = (schedule: any, isTableView: boolean = false) => {
    const formatted = formatScheduleForDisplay(schedule);
    
    // Program simplu (identic pentru ambele săptămâni)
    if (typeof formatted === 'object' && formatted && 
        'isSimple' in formatted && formatted.isSimple && 
        'days' in formatted) {
      const isLiber = (formatted.days as string[]).length === 1 && (formatted.days as string[])[0] === 'Liber';
      
      return (
        <div style={{ 
          fontSize: 'inherit', 
          lineHeight: '1.3',
          display: isLiber ? 'flex' : 'block',
          alignItems: isLiber ? 'center' : 'normal',
          justifyContent: isLiber && isTableView ? 'center' : 'normal',
          minHeight: isLiber ? '40px' : 'auto'
        }}>
          {(formatted.days as string[]).map((day, index) => (
            <div key={`simple-${index}`}>
              {highlightText(day)}
            </div>
          ))}
        </div>
      );
    }
    
    // Program complex (diferit pentru săptămâni)
    if (typeof formatted === 'object' && formatted && 
        'isComplex' in formatted && formatted.isComplex && 
        'weekA' in formatted && 'weekB' in formatted) {
      const isALiber = (formatted.weekA as string[]).length === 1 && (formatted.weekA as string[])[0] === 'Liber';
      const isBLiber = (formatted.weekB as string[]).length === 1 && (formatted.weekB as string[])[0] === 'Liber';
      
      return (
        <div style={{ 
          fontSize: 'inherit', 
          lineHeight: '1.3',
          display: 'flex',
          gap: '16px',
          width: '100%'
        }}>
          {/* Coloana stânga - Săptămâna A */}
          <div style={{ 
            flex: '1', 
            minWidth: '0',
            display: isALiber ? 'flex' : 'block',
            alignItems: isALiber ? 'center' : 'normal',
            justifyContent: isALiber && isTableView ? 'center' : 'normal',
            minHeight: isALiber ? '40px' : 'auto'
          }}>
            {(formatted.weekA as string[]).map((day, index) => (
              <div key={`a-${index}`}>
                {highlightText(day)}
              </div>
            ))}
          </div>
          
          {/* Coloana dreapta - Săptămâna B */}
          <div style={{ 
            flex: '1', 
            minWidth: '0',
            display: isBLiber ? 'flex' : 'block',
            alignItems: isBLiber ? 'center' : 'normal',
            justifyContent: isBLiber && isTableView ? 'center' : 'normal',
            minHeight: isBLiber ? '40px' : 'auto'
          }}>
            {(formatted.weekB as string[]).map((day, index) => (
              <div key={`b-${index}`}>
                {highlightText(day)}
              </div>
            ))}
          </div>
        </div>
      );
    }
    
    // Pentru string-uri simple
    return highlightText(formatted as string);
  };

  const handleChangeView = (_: React.MouseEvent<HTMLElement>, newView: 'table' | 'cards' | null) => {
    if (newView !== null) {
      setViewMode(newView);
    }
  };
  
  const EmployeeCard = ({ employee }: { employee: any }) => (
    <Card 
      id={`employee-${employee.id}`}
      sx={{ 
        height: '100%', 
        display: 'flex', 
        flexDirection: 'column',
        backgroundColor: employee.id === highlightedId ? 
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
            <PersonIcon sx={{ mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            {highlightText(`${employee.firstName} ${employee.lastName}`)}
          </Typography>
          
          <Stack direction="column" spacing={0.5}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <Chip 
                label={highlightText(employee.employeeType?.name || '')}
                size="small"
                sx={{ 
                  backgroundColor: darkMode ? 'rgba(102, 102, 204, 0.2)' : 'rgba(26, 26, 102, 0.1)', 
                  color: darkMode ? '#3b82f6' : '#1a1a66',
                  fontWeight: 'medium',
                  fontSize: { xs: '0.7rem', sm: '0.8rem' }
                }}
              />

            </div>
          </Stack>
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
            {highlightText(employee.phone)}
          </Typography>
          
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            mb: 1, 
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <EmailIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            {highlightText(employee.email)}
          </Typography>
          
          <Box sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            mb: 1,
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <ScheduleIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            {renderScheduleWithHighlight(employee.schedule)}
          </Box>
          
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <ViewList sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            {employee.employeeServices?.length > 0 
              ? employee.employeeServices.map((es: any) => highlightText(es.service.name)).join(', ')
              : '-'}
          </Typography>
        </Box>
        
        <Box sx={{ mt: 'auto', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', pt: 1 }}>
          {showActionsColumn && (
            <Box className="employee-action-button">
              {hasEditPermission && (
                <IconButton 
                  onClick={() => navigate(`/employees/edit-employee/${employee.id}`)}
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
                  onClick={() => handleDelete(employee.id)}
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
          {hasPermission("Adăugare Angajat", "Manipulare") && (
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
              onClick={() => navigate("/employees/add-employee")}
            >
              Adaugă Angajat
            </Button>
          )}
        </Stack>

        <Stack direction="row" spacing={2} alignItems="center">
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
        </Stack>
      </Box>

      {/* Select box for mobile tabs */}
      <Box sx={{ mb: 2 }}>
        <Tabs
          value={activeTab}
          onChange={handleTabChange}
          sx={{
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
          {employeeTypes.map((type) => (
            <Tab 
              key={type}
              label={type === 'toti' ? 'Toți' : type} 
              value={type}
              sx={{ textTransform: 'none' }}
            />
          ))}
        </Tabs>
      </Box>

      <Box>
        {filteredEmployees.length === 0 ? (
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
            Momentan nu există angajați definiți{isLargeScreen && activeTab !== 'toti' ? ` de tip ${activeTab}` : ''}.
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
                        { id: "name", label: "Angajat" },
                        { id: "contact", label: "Contact" },
                        { id: "schedule", label: "Program" },
                        { id: "services", label: "Servicii" },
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
                          {id === "name" ? (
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
                                Angajat
                              </TableSortLabel>
                              <TableSortLabel
                                active={orderBy === "employeeType"}
                                direction={orderBy === "employeeType" ? order : "asc"}
                                onClick={() => handleSortRequest("employeeType")}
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
                            </Box>
                          ) : id === "contact" ? (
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
                          ) : id !== "actions" ? (
                            <TableSortLabel
                              active={orderBy === id}
                              direction={orderBy === id ? order : "asc"}
                              onClick={() => handleSortRequest(id)}
                              sx={{
                                "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" }},
                                "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" }},
                                color: "white",
                              }}
                            >
                              {label}
                            </TableSortLabel>
                          ) : label}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {paginatedEmployees.map((employee) => (
                      <TableRow 
                        key={employee.id}
                        id={`employee-${employee.id}`}
                        sx={{ 
                          "&:hover": { backgroundColor: darkMode ? '#333333' : "#f5f5f5" },
                          backgroundColor: employee.id === highlightedId ? 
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
                          {highlightText(`${employee.firstName} ${employee.lastName}`)}
                          <br />
                          {highlightText(employee.employeeType?.name || '')}
                        </TableCell>
                        <TableCell sx={{ 
                          textAlign: "center",
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' },
                          whiteSpace: { xs: 'normal', sm: 'nowrap' }
                        }}>
                          {highlightText(employee.phone)}
                          <br />
                          {highlightText(employee.email)}
                        </TableCell>
                        <TableCell sx={{ 
                          textAlign: "center",
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' },
                          whiteSpace: { xs: 'normal', sm: 'nowrap' }
                        }}>{renderScheduleWithHighlight(employee.schedule, true)}</TableCell>
                        <TableCell sx={{ 
                          textAlign: "center",
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' },
                          whiteSpace: { xs: 'normal', sm: 'nowrap' }
                        }}>
                          {employee.employeeServices?.length > 0 ? (
                            <div>
                              {employee.employeeServices.map((es: any, index: number) => (
                                <div key={index}>
                                  {highlightText(es.service.name)}
                                </div>
                              ))}
                            </div>
                          ) : (
                            '-'
                          )}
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
                                    onClick={() => navigate(`/employees/edit-employee/${employee.id}`)}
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
                                    onClick={() => handleDelete(employee.id)}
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
                  count={filteredEmployees.length}
                  rowsPerPage={rowsPerPage}
                  page={page}
                  onPageChange={handleChangePage}
                  onRowsPerPageChange={handleChangeRowsPerPage}
                  labelRowsPerPage="Angajați pe pagină:"
                  labelDisplayedRows={({ from, count }) => `Pagina ${Math.ceil(from / rowsPerPage)} din ${Math.ceil(count / rowsPerPage)}`}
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
                  {paginatedEmployees.map((employee) => (
                    <Grid item xs={12} sm={6} md={4} lg={2.4} key={employee.id}>
                      <EmployeeCard employee={employee} />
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
                    count={filteredEmployees.length}
                    rowsPerPage={rowsPerPage}
                    page={page}
                    onPageChange={handleChangePage}
                    onRowsPerPageChange={handleChangeRowsPerPage}
                    labelRowsPerPage="Angajați pe pagină:"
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

export default Employees;
