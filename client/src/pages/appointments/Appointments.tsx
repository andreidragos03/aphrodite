import React, { useEffect, useState, useMemo, useContext } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import api from "../../api/api";
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import PaymentsIcon from '@mui/icons-material/Payments';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import CreditCardIcon from '@mui/icons-material/CreditCard';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import ViewListIcon from '@mui/icons-material/ViewList';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import SyncIcon from '@mui/icons-material/Sync';
import ViewModuleIcon from '@mui/icons-material/ViewModule';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import CheckIcon from '@mui/icons-material/Check';
import Person from '@mui/icons-material/Person';
import Contacts from '@mui/icons-material/Contacts';
import { Box, Button, IconButton, List, ListItem, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, TableSortLabel, TablePagination, Dialog, DialogTitle, DialogContent, DialogActions, Card, CardContent, TextField, ToggleButton, ToggleButtonGroup, Tabs, Tab, Alert, Autocomplete, Chip, Grid, useMediaQuery, CircularProgress } from "@mui/material";
import Swal from 'sweetalert2';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import roLocale from '@fullcalendar/core/locales/ro';
import { ThemeContext } from "../../context/ThemeContext";
import { usePermissions } from "../../context/PermissionContext";
import { NotificationContext } from "../../context/NotificationContext";
import { useSocket } from "../../context/SocketContext";
import { useLocation as useLocationContext } from "../../context/LocationContext";
import { useSubscription } from "../../context/SubscriptionContext";

const Appointments: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { hasPermission } = usePermissions();
  const { fetchNotifications } = useContext(NotificationContext);
  const { socket, notifyDataChange } = useSocket();
  const { hasFeatureAccess, subscriptionTypeId } = useSubscription();
  const { selectedLocationId } = useLocationContext();
  const [loading, setLoading] = useState(true);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [appointmentStatuses, setAppointmentStatuses] = useState<any[]>([]);
  const [order, setOrder] = useState<"asc" | "desc">(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedSort = localStorage.getItem(`user-${id}_appointmentsSortOrder`);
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
      const savedSort = localStorage.getItem(`user-${id}_appointmentsSortOrder`);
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
      const savedPage = localStorage.getItem(`user-${id}_appointmentsPage`);
      return savedPage ? parseInt(savedPage, 10) : 0;
    }
    return 0;
  });
  const [rowsPerPage, setRowsPerPage] = useState(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedRowsPerPage = localStorage.getItem(`user-${id}_appointmentsRowsPerPage`);
      return savedRowsPerPage ? parseInt(savedRowsPerPage, 10) : 25;
    }
    return 8;
  });
  const [isHybridModalOpen, setIsHybridModalOpen] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState<any>(null);
  const [selectedAdditionalProducts, setSelectedAdditionalProducts] = useState<{[key: number]: {product: any, quantity: number}}>({});
  const [earningMethod, setEarningMethod] = useState<'cash' | 'card' | 'both'>('cash');
  const [cashAmount, setCashAmount] = useState<string>('');
  const [discountPercent, setDiscountPercent] = useState<string>('0');
  const [isProcessingEarning, setIsProcessingEarning] = useState<boolean>(false);
  const [products, setProducts] = useState<any[]>([]);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [isCancelling, setIsCancelling] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'table' | 'calendar' | 'cards'>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      return localStorage.getItem(`user-${id}_appointmentsViewMode`) as 'table' | 'calendar' | 'cards' || 'table';
    }
    return 'table';
  });
  const [tabValue, setTabValue] = useState<string>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      return localStorage.getItem(`user-${id}_appointmentsTab`) || '1';
    }
    return '1';
  });
  const navigate = useNavigate();
  const location = useLocation();
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string | null>(null);
  const [calendarView, setCalendarView] = useState<string>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      return localStorage.getItem(`user-${id}_calendarView`) || 'dayGridMonth';
    }
    return 'dayGridMonth';
  });
  const [googleCalendarSyncEnabled, setGoogleCalendarSyncEnabled] = useState<boolean>(false);
  const [workSchedule, setWorkSchedule] = useState<any>({});
  const [minTime, setMinTime] = useState<string>("00:00:00");
  const [maxTime, setMaxTime] = useState<string>("24:00:00");
  const [selectedEmployees, setSelectedEmployees] = useState<any[]>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedSelectedEmployees = localStorage.getItem(`user-${id}_selectedEmployees`);
      return savedSelectedEmployees ? JSON.parse(savedSelectedEmployees) : [];
    }
    return [];
  });
  const [employees, setEmployees] = useState<any[]>([]);
  const hasFinishPermission = hasPermission("Finalizare Programare", "Manipulare");
  const hasCancelPermission = hasPermission("Anulare Programare", "Manipulare");
  const hasAddPermission = hasPermission("Adăugare Programare", "Manipulare");
  const hasEditPermission = hasPermission("Editare Programare", "Manipulare");
  const hasDeletePermission = hasPermission("Ștergere Programare", "Manipulare");
  // Verifică dacă utilizatorul curent este specialist (nu poate filtra)
  const [isSpecialist, setIsSpecialist] = useState<boolean>(false);
  const showFinishCancelColumn = hasFinishPermission || hasCancelPermission;
  const showActionsColumn = hasEditPermission || hasDeletePermission;
  // Obținem informații despre angajatul conectat
  const [connectedEmployee, setConnectedEmployee] = useState<any>(null);
  const isLargeScreen = useMediaQuery('(min-width:1200px)');

  useEffect(() => {
    const loadData = async () => {
      // Nu reîncărca dacă avem deja programări
      if (appointments.length > 0) {
        setLoading(false);
        return;
      }
      
      setLoading(true);
      try {
        await Promise.all([
          fetchAppointments(),
          fetchAppointmentStatuses(),
          checkGoogleCalendarStatus(),
          fetchSchedule(),
          fetchEmployees(),
          fetchProducts()
        ]);
      } catch (error) {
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
      localStorage.setItem(`user-${id}_appointmentsPage`, '0');
    }
  }, [selectedLocationId]);

  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = async (data: { type: string, action?: string }) => {
      if (data.type === 'appointments') {
        
        try {
          const response = await api.get("/appointments");
          const newAppointments = response.data;
          
          // Setăm noile programări
          setAppointments(newAppointments);
          
          // Calculăm numărul total de pagini pentru programările filtrate după setarea noilor programări
          const filteredApps = newAppointments.filter((appointment: any) => {
            const statusMatch = appointment.status?.name === tabValue;
      let employeeMatch = true;
      
      if (isSpecialist && connectedEmployee) {
        employeeMatch = appointment.employeeId === connectedEmployee.id;
      } else if (selectedEmployees.length > 0) {
        employeeMatch = selectedEmployees.some(emp => emp.id === appointment.employeeId);
      }
      
      return statusMatch && employeeMatch;
    });
    
          const totalPages = Math.ceil(filteredApps.length / rowsPerPage);
          
          // Ajustăm pagina curentă dacă este necesar
          if (page >= totalPages) {
            setPage(Math.max(0, totalPages - 1));
          }
        } catch {
        }
      } else if (data.type === 'clients') {
        fetchAppointments();
      }
    };
    
    socket.on('refreshData', handleRefreshData);
    
    return () => {
      socket.off('refreshData', handleRefreshData);
    };
  }, [socket, page, rowsPerPage, tabValue, selectedEmployees]);

  useEffect(() => {
    if (location.state?.highlight) {
      setHighlightedId(location.state.highlight);
      setSearchTerm(location.state.searchTerm);
      
      if (location.state.targetPage !== undefined) {
        setPage(location.state.targetPage);
      }

      // Setăm tab-ul corect dacă există
      if (location.state.targetTab) {
        setTabValue(location.state.targetTab);
        setViewMode('table'); // Ne asigurăm că suntem în modul tabel
      }
      
      setTimeout(() => {
        const element = document.getElementById(`appointment-${location.state.highlight}`);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
    }
  }, [location, selectedLocationId]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_appointmentsViewMode`, viewMode);
    }
  }, [viewMode]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_appointmentsTab`, tabValue);
    }
  }, [tabValue]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_calendarView`, calendarView);
    }
  }, [calendarView]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_appointmentsSortOrder`, JSON.stringify({ order, orderBy }));
    }
  }, [order, orderBy]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_appointmentsPage`, page.toString());
    }
  }, [page]);

    // Salvăm angajații selectați în localStorage când se schimbă
  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_selectedEmployees`, JSON.stringify(selectedEmployees));
    }
  }, [selectedEmployees]);

  // Force cards view on smaller screens only for table view
  useEffect(() => {
    if (!isLargeScreen && viewMode === 'table') {
      setViewMode('cards');
    }
  }, [isLargeScreen, viewMode]);

  // Set default discount based on client type
  useEffect(() => {
    if (selectedAppointment?.client?.clientType?.name && subscriptionTypeId === 3) {
      const defaultDiscount = getDefaultDiscount(selectedAppointment.client.clientType.name);
      setDiscountPercent(defaultDiscount);
    } else {
      setDiscountPercent('0');
    }
  }, [selectedAppointment, subscriptionTypeId]);

  // Reset page when tab filter changes
  useEffect(() => {
    setPage(0);
  }, [tabValue]);

  // Reset page when employee filter changes
  useEffect(() => {
    setPage(0);
  }, [selectedEmployees]);

 

  const fetchAppointments = async () => {
    try {
      const response = await api.get("/appointments");
      setAppointments(response.data);
    } catch (error) {
    }
  };

  const fetchAppointmentStatuses = async () => {
    try {
      const response = await api.get("/appointments/appointmentStatuses");
      setAppointmentStatuses(response.data);
    } catch (error) {
    }
  };

  // Verifică starea sincronizării cu Google Calendar
  const checkGoogleCalendarStatus = async () => {
    const savedUser = sessionStorage.getItem("user");
    if (!savedUser) return;
    
    try {
      const { id } = JSON.parse(savedUser);
      const response = await api.get(`/googleCalendar/status?userId=${id}`);
      setGoogleCalendarSyncEnabled(response.data.syncEnabled);
    } catch (error) {
      setGoogleCalendarSyncEnabled(false);
    }
  };

  const handleDelete = (id: number) => {
    if (isDeleting) return;
    
    Swal.fire({
      title: 'Ești sigur că vrei să ștergi programarea?',
      text: "Această acțiune nu poate fi anulată!",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
      cancelButtonColor: '#d33',
      confirmButtonText: 'Da, șterge-o!',
      cancelButtonText: 'Renunță',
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
        api.delete(`/appointments/${id}`)
          .then(async () => {
            // Notificăm alte tab-uri despre ștergerea programării
            notifyDataChange('appointments', id.toString(), 'delete');
            
            // Preluăm noile programări
            const response = await api.get("/appointments");
            const newAppointments = response.data;
            
            // Filtrăm programările în funcție de tab și angajați
            const filteredApps = newAppointments.filter((appointment: any) => {
              const statusMatch = appointment.status?.name === tabValue;
      let employeeMatch = true;
      
      if (isSpecialist && connectedEmployee) {
        employeeMatch = appointment.employeeId === connectedEmployee.id;
      } else if (selectedEmployees.length > 0) {
        employeeMatch = selectedEmployees.some(emp => emp.id === appointment.employeeId);
      }
      
      return statusMatch && employeeMatch;
    });
    
            // Calculăm numărul total de pagini
            const totalPages = Math.ceil(filteredApps.length / rowsPerPage);
            
            // Setăm noile programări
            setAppointments(newAppointments);
            
            // Ajustăm pagina curentă dacă este necesar
            if (page >= totalPages) {
              setPage(Math.max(0, totalPages - 1));
            }
            
            // Actualizăm notificările
            await fetchNotifications();
            
            setIsDeleting(false);
            Swal.fire({
              title: 'Programare ștearsă!',
              text: 'Programarea a fost ștearsă cu succes!',
              icon: 'success',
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
          })
          .catch(() => {
            setIsDeleting(false);
            Swal.fire({
              title: 'Eroare!',
              text: 'A apărut o problemă la ștergerea programării.',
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
          });
      }
    });
  };

  const handleDirectFinish = async (appointment: any) => {
    try {
      // Finalizăm doar programarea, fără înregistrarea unei încasări
      await api.post(`/appointments/${appointment.id}/finish`);
      
      // Notificări și actualizări
      notifyDataChange('appointments', appointment.id.toString(), 'update');
      fetchAppointments();
      fetchNotifications();
      
      // Curățăm state-ul
      setSelectedAppointment(null);
      
      // Afișăm mesajul de succes
      Swal.fire({
        title: 'Programare finalizată!',
        text: 'Programarea a fost finalizată cu succes!',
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
      Swal.fire({
        title: 'Eroare!',
        text: 'A apărut o problemă la finalizarea programării.',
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
    }
  };

  const handleFinishAppointment = (appointment: any) => {
    if (!appointment) return;
    setSelectedAppointment(appointment);
    
    // Pentru pachetul Essential (ID: 1), finalizăm direct fără modale
    if (subscriptionTypeId === 1) {
      handleDirectFinish(appointment);
      return;
    }
    
    // Deschidem modalul hibrid pentru toate programările
    setIsHybridModalOpen(true);
  };

  const handleCancelAppointment = (appointment: any) => {
    if (isCancelling) return;
    
    Swal.fire({
      title: 'Ești sigur că vrei să anulezi programarea?',
      text: "Această acțiune nu poate fi anulată!",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
      cancelButtonColor: '#d33',
      confirmButtonText: 'Da, anuleaz-o!',
      cancelButtonText: 'Renunță',
      width: window.innerWidth < 768 ? '90%' : '600px',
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
        setIsCancelling(true);
        api.post(`/appointments/${appointment.id}/cancel`)
          .then(async () => {
            // Notificăm alte tab-uri despre anularea programării
            notifyDataChange('appointments', appointment.id.toString(), 'update');
            
            fetchAppointments();
            
            // Actualizăm notificările imediat după anularea programării
            await fetchNotifications();
            
            setIsCancelling(false);
            Swal.fire({
              title: 'Programare anulată!',
              text: 'Programarea a fost anulată cu succes!',
              icon: 'success',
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
          })
          .catch(() => {
            setIsCancelling(false);
            Swal.fire({
              title: 'Eroare!',
              text: 'A apărut o problemă la anularea programării.',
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
          });
      }
    });
  };

  const sortedAppointments = [...appointments].sort((a: any, b: any) => {
    if (orderBy === "clientName") {
      const aName = `${a.client.firstName} ${a.client.lastName}`;
      const bName = `${b.client.firstName} ${b.client.lastName}`;
      return order === "asc" ? aName.localeCompare(bName) : bName.localeCompare(aName);
    }
    if (orderBy === "employeeName") {
      const aName = `${a.employee.firstName} ${a.employee.lastName}`;
      const bName = `${b.employee.firstName} ${b.employee.lastName}`;
      return order === "asc" ? aName.localeCompare(bName) : bName.localeCompare(aName);
    }
    if (orderBy === "appointmentServices") {
      // Obținem lista de nume de servicii pentru fiecare programare
      const aServiceNames = a.appointmentServices?.map((as: any) => as.service.name.toLowerCase()).join(" ") || "";
      const bServiceNames = b.appointmentServices?.map((as: any) => as.service.name.toLowerCase()).join(" ") || "";
      
      // Sortăm alfabetic după numele serviciilor concatenate
      return order === "asc" ? aServiceNames.localeCompare(bServiceNames) : bServiceNames.localeCompare(aServiceNames);
    }
    if (a[orderBy] < b[orderBy]) return order === "asc" ? -1 : 1;
    if (a[orderBy] > b[orderBy]) return order === "asc" ? 1 : -1;
    return 0;
  });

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
      localStorage.setItem(`user-${id}_appointmentsPage`, newPage.toString());
    }
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newRowsPerPage = parseInt(event.target.value, 10);
    setRowsPerPage(newRowsPerPage);
    setPage(0);
    
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_appointmentsRowsPerPage`, newRowsPerPage.toString());
    }
  };

  // calculateTotal, calculateTotalWithDiscount și calculateCardAmount sunt definite mai jos după calculateServicesTotal și calculateAdditionalProductsTotal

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
    // Pentru pachetele Essential și Professional, returnăm mereu 0
    if (subscriptionTypeId !== 3) {
      return '0';
    }
    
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

  const handleHybridSubmit = async () => {
    // Verificăm dacă nu se procesează deja o încasare
    if (isProcessingEarning) return;
    
    // Marcăm că procesarea a început
    setIsProcessingEarning(true);
    
    // Închidem modalul înainte de a începe procesarea
    setIsHybridModalOpen(false);

    // Afișăm loading alert
    Swal.fire({
      title: 'Finalizare în curs...',
      text: 'Se finalizează programarea și se înregistrează încasarea. Te rugăm să aștepți.',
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

      // Pregătim secțiunile pentru servicii și produse
      const servicesSection = selectedAppointment.appointmentServices.map((as: any) => ({
        id: as.service.id,
        name: as.service.name,
        price: as.service.price
      }));

      const productsSection = Object.values(selectedAdditionalProducts).map((item: any) => ({
        id: item.product.id,
        name: item.product.name,
        price: item.product.salePrice,
        quantity: item.quantity,
        total: item.product.salePrice * item.quantity
      }));

      const earningData = {
        clientId: selectedAppointment.clientId,
        employeeId: selectedAppointment.employeeId,
        totalPrice: Number(calculateTotalWithDiscount().toFixed(2)),
        cash: earningMethod === 'card' ? 0 : 
              earningMethod === 'cash' ? Number(calculateTotalWithDiscount().toFixed(2)) : 
              Number(Number(cashAmount).toFixed(2)),
        card: earningMethod === 'cash' ? 0 : 
              earningMethod === 'card' ? Number(calculateTotalWithDiscount().toFixed(2)) : 
              Number(calculateCardAmount().toFixed(2)),
        discount: Number((calculateTotal() - calculateTotalWithDiscount()).toFixed(2)),
        servicesSection,
        productsSection
      };

      // Executăm operațiunile în paralel pentru a optimiza viteza
      const promises = [];
      
      // Actualizarea stocului pentru produsele suplimentare
      if (Object.keys(selectedAdditionalProducts).length > 0) {
        const productUpdates = Object.entries(selectedAdditionalProducts).map(([id, { quantity }]) => ({
          id: Number(id),
          quantity
        }));
        promises.push(
          api.post(`/products/update-stock`, {
            products: productUpdates
          })
        );
      }
      
      // Finalizarea programării cu datele de încasare
      promises.push(api.post(`/appointments/${selectedAppointment.id}/finish`, {
        earningData,
        additionalProducts: Object.entries(selectedAdditionalProducts).map(([id, { quantity }]) => ({
          productId: Number(id),
          quantity
        }))
      }));
      
      // Așteptăm ca toate operațiunile să se termine
      const results = await Promise.all(promises);
      const earningResponse = results[results.length - 1]; // Încasarea este ultimul element
      
      // Notificări (acestea nu întârzie UI-ul)
      notifyDataChange('appointments', selectedAppointment.id.toString(), 'update');
      notifyDataChange('earnings', earningResponse.data.id, 'create');
      notifyDataChange('clients', selectedAppointment.clientId.toString(), 'update');
      
      // Actualizăm datele local (fără să așteptăm)
      fetchAppointments();
      fetchNotifications();
      
      // Curățăm state-ul (modalul este deja închis)
      setSelectedAppointment(null);
      setSelectedAdditionalProducts({});
      setCashAmount('');
      setDiscountPercent('0');
      setEarningMethod('cash');
      setIsProcessingEarning(false);

      // Afișăm mesajul de succes
      Swal.fire({
        title: 'Programare finalizată!',
        text: 'Programarea a fost finalizată cu succes și încasarea a fost înregistrată!',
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
      
      // Afișăm eroarea și redeschidă modalul după închiderea Swal-ului
      Swal.fire({
        title: 'Eroare!',
        text: 'A apărut o problemă la finalizarea programării.',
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
        // Redeschide modalul doar după ce se închide Swal-ul
        setIsHybridModalOpen(true);
      });
    }
  };

  const getStatusColor = (status: any) => {
    const statusId = typeof status === 'object' ? status?.id : status;
    
    switch (statusId) {
      case 1: // Stabilită
        return darkMode ? '#3b82f6' : '#1a1a66';
      case 2: // Finalizată
        return '#2e7d32';
      case 3: // Anulată
        return '#d32f2f';
      default:
        return darkMode ? '#3b82f6' : '#1a1a66';
    }
  };

  const calendarEvents = useMemo(() => 
    appointments
      .filter((appointment: any) => {
        // Aplicăm aceeași logică de filtrare ca și pentru vizualizarea tabelară
      let employeeMatch = true;
      
      if (isSpecialist && connectedEmployee) {
        employeeMatch = appointment.employeeId === connectedEmployee.id;
      } else if (selectedEmployees.length > 0) {
        employeeMatch = selectedEmployees.some(emp => emp.id === appointment.employeeId);
      }
      
        return employeeMatch;
      })
      .map((appointment: any) => ({
        id: appointment.id.toString(),
        title: `${appointment.client.firstName} ${appointment.client.lastName} - ${appointment.employee.firstName} ${appointment.employee.lastName}`,
        start: appointment.date,
        end: new Date(new Date(appointment.date).getTime() + appointment.duration * 60000).toISOString(),
        backgroundColor: getStatusColor(appointment.status),
        borderColor: getStatusColor(appointment.status),
        extendedProps: {
          status: appointment.status?.name || '',
          statusId: appointment.statusId,
          client: `${appointment.client.firstName} ${appointment.client.lastName}`,
          employee: `${appointment.employee.firstName} ${appointment.employee.lastName}`,
          services: appointment.appointmentServices.map((as: any) => as.service.name).join(', '),
          price: `${appointment.price} lei`,
          duration: `${appointment.duration} min.`
        }
      })), [appointments, selectedEmployees, isSpecialist, connectedEmployee]);

  const eventClick = (info: any) => {
    const isStabilita = info.event.extendedProps.statusId === 1;
    const appointment = appointments.find(
      (a: any) => a.id.toString() === info.event.id
    );
    
    // Pre-calculăm culorile pentru a evita template strings nested
    const editDeleteColor = darkMode ? '#3b82f6' : '#1a1a66';
    
    const eventDetailsHtml = `
        <div style="text-align: center; padding: 5px;">
            <p><strong>Dată:</strong> ${new Date(info.event.start).toLocaleString('ro-RO', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            })}</p>
            <p><strong>Status:</strong> ${info.event.extendedProps.status}</p>
            <p><strong>Client:</strong> ${info.event.extendedProps.client}</p>
            <p><strong>Angajat:</strong> ${info.event.extendedProps.employee}</p>
            <p><strong>Servicii:</strong> ${info.event.extendedProps.services}</p>
            <p><strong>Preț:</strong> ${info.event.extendedProps.price}</p>
            <p><strong>Durată:</strong> ${info.event.extendedProps.duration}</p>
            ${isStabilita ? `
              <div style="display: flex; justify-content: center; margin-top: 15px; gap: 15px;">
                ${hasFinishPermission ? `
                  <button id="finish-btn" class="swal-icon-btn" style="background: none; border: none; cursor: pointer; padding: 8px;">
                    <svg style="width: 24px; height: 24px; color: #28a745;" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                    </svg>
                  </button>
                ` : ''}
                ${hasCancelPermission ? `
                  <button id="cancel-btn" class="swal-icon-btn" style="background: none; border: none; cursor: pointer; padding: 8px;">
                    <svg style="width: 24px; height: 24px; color: #dd3333;" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10 10-4.47 10-10S17.53 2 12 2zm5 13.59L15.59 17 12 13.41 8.41 17 7 15.59 10.59 12 7 8.41 8.41 7 12 10.59 15.59 7 17 8.41 13.41 12 17 15.59z"/>
                    </svg>
                  </button>
                ` : ''}
                ${hasEditPermission ? `
                  <button id="edit-btn" class="swal-icon-btn" style="background: none; border: none; cursor: pointer; padding: 8px;">
                    <svg style="width: 24px; height: 24px; color: ${editDeleteColor};" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
                    </svg>
                  </button>
                ` : ''}
                ${hasDeletePermission ? `
                  <button id="delete-btn" class="swal-icon-btn" style="background: none; border: none; cursor: pointer; padding: 8px;">
                    <svg style="width: 24px; height: 24px; color: ${editDeleteColor};" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>
                    </svg>
                  </button>
                ` : ''}
              </div>
            ` : ''}
          </div>
        </div>
      `;
    
    Swal.fire({
      title: 'Detalii Programare',
      html: eventDetailsHtml,
      icon: 'info',
      iconColor: darkMode ? '#3b82f6' : '#1a1a66',
      showCloseButton: true,
      showConfirmButton: false,
      showDenyButton: false,
      showCancelButton: false,
      width: window.innerWidth < 768 ? '95%' : '600px',
      background: darkMode ? '#1e1e1e' : '#fff',
      color: darkMode ? '#fff' : '#000',
      customClass: {
        popup: 'swal-mobile-popup',
        title: 'swal-mobile-title',
        htmlContainer: 'swal-mobile-text'
      },
      didOpen: () => {
        if (isStabilita) {
          // Adăugăm event listeners pentru butoanele de editare și ștergere
          const editBtn = document.getElementById('edit-btn');
          if (editBtn) {
            editBtn.addEventListener('click', () => {
              Swal.close();
              navigate(`/appointments/edit-appointment/${info.event.id}`);
            });
          }
          
          const deleteBtn = document.getElementById('delete-btn');
          if (deleteBtn) {
            deleteBtn.addEventListener('click', () => {
              Swal.close();
              handleDelete(Number(info.event.id));
            });
          }
          
          const finishBtn = document.getElementById('finish-btn');
          if (finishBtn) {
            finishBtn.addEventListener('click', () => {
              Swal.close();
              handleFinishAppointment(appointment);
            });
          }
          
          const cancelBtn = document.getElementById('cancel-btn');
          if (cancelBtn) {
            cancelBtn.addEventListener('click', () => {
              Swal.close();
              handleCancelAppointment(appointment);
            });
          }
        }
      }
    });
  };

  



  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      // Obținem ID-ul utilizatorului din sessionStorage
      const userData = JSON.parse(savedUser);
      // Facem cerere pentru a obține detaliile utilizatorului, inclusiv employeeId
      
      // Folosim ruta existentă pentru a obține angajatul asociat cu utilizatorul curent
      api.get(`/users/username/${userData.id}`)
        .then(employeeResponse => {
          
          // Setăm angajatul conectat
          setConnectedEmployee(employeeResponse.data);
          
          // Verificăm dacă este specialist (tip Specialist sau isAlsoSpecialist: true)
          const isUserSpecialist = employeeResponse.data.employeeType?.name === 'Specialist' || employeeResponse.data.isAlsoSpecialist;
          setIsSpecialist(isUserSpecialist);
          
          // Dacă este specialist, setăm selecția implicită pe angajatul conectat
          if (isUserSpecialist) {
            setSelectedEmployees([employeeResponse.data]);
          }
        })
    }
  }, []);

  const filteredAppointments = useMemo(() => {
    
    if (!sortedAppointments) return [];
    
    const filtered = sortedAppointments.filter((appointment: any) => {
      const statusId = appointment.statusId;
      const statusMatch = statusId.toString() === tabValue;
      
      let employeeMatch = true;
      
      if (isSpecialist && connectedEmployee) {
        // Dacă este specialist, poate vedea doar programările sale
        employeeMatch = appointment.employeeId === connectedEmployee.id;
        
      } else if (selectedEmployees.length > 0) {
        // Dacă avem angajați selectați, filtrăm după ei
        employeeMatch = selectedEmployees.some(emp => emp.id === appointment.employeeId);
      }
      
      return statusMatch && employeeMatch;
    });
    
    return filtered;
  }, [sortedAppointments, tabValue, selectedEmployees, isSpecialist, connectedEmployee]);

  // StockModal și EarningModal au fost înlocuite cu HybridModal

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

  // State pentru Google Calendar loading
  const [isGoogleSyncing, setIsGoogleSyncing] = useState(false);

  // Gestionează sincronizarea cu Google Calendar
  const handleGoogleCalendarSync = () => {
    if (isGoogleSyncing) return;
    
    const savedUser = sessionStorage.getItem("user");
    if (!savedUser) return;
    
    const { id } = JSON.parse(savedUser);

    if (googleCalendarSyncEnabled) {
      // Dacă este deja sincronizat, oferă opțiunea de dezactivare
      Swal.fire({
        title: 'Oprește sincronizarea?',
        text: 'Evenimentele Aphrodite vor fi șterse din calendarul tău principal Google Calendar, dar contul și calendarul tău nu vor fi afectate.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
        confirmButtonText: 'Da, oprește sincronizarea',
        cancelButtonText: 'Renunță',
        width: window.innerWidth < 768 ? '90%' : '600px',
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
          // Oprește sincronizarea
          setIsGoogleSyncing(true);
          Swal.fire({
            title: 'Se oprește sincronizarea...',
            text: 'Se șterg evenimentele Aphrodite din calendarul tău și se dezactivează sincronizarea. Te rugăm să aștepți.',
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

          api.post(`/googleCalendar/disable?userId=${id}`)
            .then(() => {
              setIsGoogleSyncing(false);
              setGoogleCalendarSyncEnabled(false);
              Swal.fire({
                title: 'Sincronizare dezactivată',
                text: 'Sincronizarea cu Google Calendar a fost dezactivată cu succes și toate evenimentele Aphrodite au fost șterse din calendarul tău.',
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
            })
            .catch(() => {
              setIsGoogleSyncing(false);
              Swal.fire({
                title: 'Eroare',
                text: 'A apărut o eroare la dezactivarea sincronizării. Te rugăm să încerci din nou.',
                icon: 'error',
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
            });
        }
      });
    } else {
      // Dacă nu este sincronizat, inițiază procesul de autorizare
      setIsGoogleSyncing(true);
      Swal.fire({
        title: 'Inițiere sincronizare...',
        text: 'Se pregătește autorizarea cu Google Calendar. Te rugăm să aștepți.',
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

      api.get(`/googleCalendar/auth?userId=${id}`)
        .then(response => {
          // Redirect la Google pentru autorizare
          window.location.href = response.data.url;
        })
        .catch(() => {
          setIsGoogleSyncing(false);
          Swal.fire({
            title: 'Eroare la inițiere',
            text: 'A apărut o eroare la inițierea autorizării cu Google Calendar. Te rugăm să încerci din nou.',
            icon: 'error',
            confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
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
        });
    }
  };



  // Verifică parametrii URL pentru a detecta succesul autorizării
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const googleCalendarSuccess = urlParams.get('googleCalendarSuccess');
    const googleCalendarError = urlParams.get('googleCalendarError');

    if (googleCalendarSuccess === 'true') {
      // Curăță URL-ul
      window.history.replaceState({}, document.title, window.location.pathname);
      
      // Actualizează starea - sincronizarea s-a făcut deja în backend
      setGoogleCalendarSyncEnabled(true);
      
      // Afișăm direct mesajul de succes
      Swal.fire({
        title: 'Sincronizare reușită',
        text: 'Toate programările au fost sincronizate cu succes în calendarul tău principal Google Calendar! Poți vedea evenimentele direct în Google Calendar.',
        icon: 'success',
        confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
        width: window.innerWidth < 768 ? '90%' : '700px',
        background: darkMode ? '#1e1e1e' : '#fff',
        color: darkMode ? '#fff' : '#000',
        customClass: {
          popup: 'swal-mobile-popup',
          title: 'swal-mobile-title',
          htmlContainer: 'swal-mobile-text',
          confirmButton: 'swal-mobile-button'
        }
      });
    } else if (googleCalendarError === 'true') {
      // Curăță URL-ul
      window.history.replaceState({}, document.title, window.location.pathname);
      
      Swal.fire({
        title: 'Eroare de autorizare',
        text: 'A apărut o eroare la autorizarea cu Google Calendar. Te rugăm să încerci din nou.',
        icon: 'error',
        confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
        width: window.innerWidth < 768 ? '90%' : '700px',
        background: darkMode ? '#1e1e1e' : '#fff',
        color: darkMode ? '#fff' : '#000',
        customClass: {
          popup: 'swal-mobile-popup',
          title: 'swal-mobile-title',
          htmlContainer: 'swal-mobile-text',
          confirmButton: 'swal-mobile-button'
        }
      });
    }
  }, [location, selectedLocationId]);

  // Funcție pentru a prelua programul săptămânal
  const fetchSchedule = async () => {
    try {
      const response = await api.get("/schedule");
      if (response.data && response.data.workSchedule) {
        setWorkSchedule(response.data.workSchedule);
        
        // Calculăm cea mai mică oră de deschidere și cea mai mare oră de închidere
        let minOpenTime = "23:59";
        let maxCloseTime = "00:00";
        
        Object.values(response.data.workSchedule).forEach((daySchedule: any) => {
          if (!daySchedule.isClosed) {
            // Verificăm dacă ora de deschidere este mai mică decât minOpenTime
            if (daySchedule.start && daySchedule.start < minOpenTime) {
              minOpenTime = daySchedule.start;
            }
            
            // Verificăm dacă ora de închidere este mai mare decât maxCloseTime
            if (daySchedule.end && daySchedule.end > maxCloseTime) {
              maxCloseTime = daySchedule.end;
            }
          }
        });
        
        setMinTime(`${minOpenTime}:00`);
        setMaxTime(`${maxCloseTime}:00`);
      }
    } catch (error) {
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
    } catch (error) {
    }
  };

  const fetchProducts = async () => {
    try {
      const response = await api.get("/products");
      setProducts(response.data);
    } catch (error) {
      console.error('Error fetching products:', error);
    }
  };

  // Funcții pentru gestionarea produselor suplimentare
  const handleAdditionalProductSelect = (productId: number) => {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    setSelectedAdditionalProducts(prev => {
      if (prev[productId]) {
        const { [productId]: removed, ...rest } = prev;
        return rest;
      } else {
        return {
          ...prev,
          [productId]: { product, quantity: 1 }
        };
      }
    });
  };

  const handleAdditionalProductQuantityChange = (productId: number, quantity: number) => {
    if (quantity <= 0) {
      setSelectedAdditionalProducts(prev => {
        const { [productId]: removed, ...rest } = prev;
        return rest;
      });
    } else {
      setSelectedAdditionalProducts(prev => ({
        ...prev,
        [productId]: { ...prev[productId], quantity }
      }));
    }
  };

  // Calculul prețului total (servicii + produse suplimentare)
  const calculateServicesTotal = () => {
    if (!selectedAppointment) return 0;
    return selectedAppointment.appointmentServices?.reduce((total: number, as: any) => 
      total + as.service.price, 0) || 0;
  };

  const calculateAdditionalProductsTotal = () => {
    return Object.values(selectedAdditionalProducts).reduce((total, item) => 
      total + (item.product.salePrice * item.quantity), 0);
  };

  const calculateTotal = () => {
    return calculateServicesTotal() + calculateAdditionalProductsTotal();
  };

  const calculateTotalWithDiscount = () => {
    const total = calculateTotal();
    const discount = parseFloat(discountPercent) / 100;
    return total - (total * discount);
  };

  const calculateCardAmount = () => {
    if (earningMethod === 'card') return calculateTotalWithDiscount();
    if (earningMethod === 'both') {
      const cashValue = cashAmount === '' ? 0 : Number(cashAmount);
      return Number((Math.max(0, calculateTotalWithDiscount() - cashValue)).toFixed(2));
    }
    return 0;
  };

  // HybridModalComponent - Modal hibrid pentru finalizare programare (servicii + produse suplimentare)
  const HybridModalComponent = useMemo(() => (
    <Dialog
      open={isHybridModalOpen}
      onClose={() => {
        setIsHybridModalOpen(false);
        setSelectedAppointment(null);
        setSelectedAdditionalProducts({});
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
        Încasare Programare
      </DialogTitle>
      <DialogContent sx={{ 
        mt: 2, 
        color: darkMode ? '#fff' : 'inherit',
        padding: { xs: '8px 16px', sm: '16px 24px' },
        maxHeight: { xs: 'calc(100vh - 200px)', sm: 'none' },
        overflowY: 'auto'
      }}>
        {/* Secțiunea Servicii */}
        <Box sx={{ mb: 3 }}>
          <Typography variant="h6" sx={{ 
          mb: 2, 
            color: darkMode ? '#3b82f6' : '#1a1a66',
            fontSize: { xs: '1rem', sm: '1.1rem' },
            fontWeight: 'bold'
          }}>
            Servicii
          </Typography>
          {selectedAppointment?.appointmentServices?.map((as: any) => (
            <Box key={as.id} sx={{ 
              mb: 1, 
              p: 1.5, 
              backgroundColor: darkMode ? '#2a2a2a' : '#f5f5f5',
              borderRadius: 2
            }}>
              <Typography sx={{ fontSize: { xs: '0.9rem', sm: '1rem' } }}>
                {as.service.name} - {as.service.price} RON ({as.service.duration} min)
              </Typography>
            </Box>
          ))}
        </Box>

        {/* Secțiunea Produse Suplimentare */}
        <Box sx={{ mb: 3 }}>
          <Typography variant="h6" sx={{ 
            mb: 2, 
            color: darkMode ? '#3b82f6' : '#1a1a66',
            fontSize: { xs: '1rem', sm: '1.1rem' },
            fontWeight: 'bold'
          }}>
            Produse (Opțional)
        </Typography>
        <Box sx={{ 
          display: 'grid',
            gridTemplateColumns: { xs: 'repeat(auto-fill, minmax(150px, 1fr))', sm: 'repeat(auto-fill, minmax(180px, 1fr))' },
            gap: 2,
            mb: 2
          }}>
            {products.filter(p => p.productType?.name === 'Revânzare').map((product: any) => (
            <Card
              key={product.id}
              sx={{ 
                cursor: 'pointer',
                  backgroundColor: selectedAdditionalProducts[product.id] 
                  ? (darkMode ? '#3b82f6' : '#1a1a66') 
                    : (darkMode ? '#333' : '#fff'),
                  color: selectedAdditionalProducts[product.id] ? '#fff' : (darkMode ? '#fff' : '#000'),
                '&:hover': { 
                    backgroundColor: darkMode ? '#60a5fa' : '#4a4a99',
                    color: '#fff'
                  },
                  transition: 'all 0.3s',
                  border: selectedAdditionalProducts[product.id] ? '2px solid' : 'none',
                  borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                }}
                onClick={() => handleAdditionalProductSelect(product.id)}
              >
                <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                  <Typography sx={{ fontSize: '0.9rem', fontWeight: 'bold', mb: 0.5 }}>
                  {product.name}
                </Typography>
                  <Typography sx={{ fontSize: '0.8rem' }}>
                    {product.salePrice} RON
                  </Typography>
                  {selectedAdditionalProducts[product.id] && (
                    <Box sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography sx={{ fontSize: '0.8rem' }}>Cant:</Typography>
                      <input
                        type="number"
                        min="1"
                        value={selectedAdditionalProducts[product.id].quantity}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleAdditionalProductQuantityChange(product.id, parseInt(e.target.value) || 1);
                        }}
                        style={{
                          width: '50px',
                          padding: '4px',
                          borderRadius: '4px',
                          border: '1px solid #ccc',
                          backgroundColor: darkMode ? '#1e1e1e' : '#fff',
                          color: darkMode ? '#fff' : '#000'
                        }}
                      />
                    </Box>
                  )}
              </CardContent>
            </Card>
          ))}
        </Box>
        </Box>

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
                flex: 1,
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
                <PaymentsIcon sx={{ fontSize: { xs: 24, sm: 30 } }} />
                <Typography sx={{ 
                  display: 'flex', 
                  alignItems: 'center',
                  fontSize: { xs: '0.9rem', sm: '1rem' }
                }}>Cash</Typography>
              </CardContent>
            </Card>

            <Card 
              sx={{ 
                flex: 1,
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
                flex: 1,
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
                  color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit'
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
                  color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit'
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
            Total de încasat: {calculateTotalWithDiscount().toFixed(2)} lei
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
                  borderColor: `${(subscriptionTypeId === 3 && selectedAppointment?.client?.clientType?.name) ? 
                    getClientTypeColors(selectedAppointment.client.clientType.name)?.borderColor : 
                    (darkMode ? 'rgba(255, 255, 255, 0.23)' : 'rgba(0, 0, 0, 0.23)')} !important`,
                  borderWidth: (subscriptionTypeId === 3 && selectedAppointment?.client?.clientType?.name) ? '2px' : '1px',
                },
                '&:hover fieldset': {
                  borderColor: `${(subscriptionTypeId === 3 && selectedAppointment?.client?.clientType?.name) ? 
                    getClientTypeColors(selectedAppointment.client.clientType.name)?.focusColor : 
                    (darkMode ? 'rgba(255, 255, 255, 0.5)' : 'rgba(0, 0, 0, 0.5)')} !important`,
                  borderWidth: (subscriptionTypeId === 3 && selectedAppointment?.client?.clientType?.name) ? '2px' : '2px',
                },
                '&.Mui-focused fieldset': {
                  borderColor: `${(subscriptionTypeId === 3 && selectedAppointment?.client?.clientType?.name) ? 
                    getClientTypeColors(selectedAppointment.client.clientType.name)?.focusColor : 
                    (darkMode ? '#3b82f6' : '#1a1a66')} !important`,
                  borderWidth: (subscriptionTypeId === 3 && selectedAppointment?.client?.clientType?.name) ? '2px' : '2px',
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
        {/* Butonul "Înapoi" nu mai este necesar - avem un singur modal hibrid */}
                  <Button 
          onClick={handleHybridSubmit}
          disabled={isProcessingEarning}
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
            cursor: isProcessingEarning ? 'not-allowed' : 'pointer'
          }}
        >
          {isProcessingEarning ? 'Se procesează...' : 'Finalizează'}
        </Button>
        <Button 
          onClick={() => {
            setIsHybridModalOpen(false);
            setSelectedAppointment(null);
            setSelectedAdditionalProducts({});
            setCashAmount('');
            setDiscountPercent('0');
            setEarningMethod('cash');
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [isHybridModalOpen, selectedAppointment, selectedAdditionalProducts, earningMethod, cashAmount, discountPercent, darkMode, isProcessingEarning, products]);

  // Componenta AppointmentCard
  const AppointmentCard = ({ appointment }: { appointment: any }) => (
    <Card 
      id={`appointment-${appointment.id}`}
      sx={{ 
        height: '100%', 
        display: 'flex', 
        flexDirection: 'column',
        backgroundColor: appointment.id === highlightedId ? 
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
            <Contacts sx={{ mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            {highlightText(`${appointment.client.firstName} ${appointment.client.lastName}`)}
          </Typography>
          
          <Chip 
            label={highlightText(appointment.status?.name || '')}
            size="small"
            sx={{ 
              backgroundColor: appointment.statusId === 1 
                ? (darkMode ? 'rgba(102, 102, 204, 0.2)' : 'rgba(26, 26, 102, 0.1)')
                : appointment.statusId === 2
                  ? 'rgba(46, 125, 50, 0.2)'
                  : 'rgba(211, 47, 47, 0.2)', 
              color: appointment.statusId === 1 
                ? (darkMode ? '#3b82f6' : '#1a1a66')
                : appointment.statusId === 2
                  ? '#2e7d32'
                  : '#d32f2f',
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
            <CalendarMonthIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            {highlightText(new Date(appointment.date).toLocaleDateString('ro-RO', { 
              day: '2-digit', 
              month: '2-digit', 
              year: 'numeric' 
                                  }))} {highlightText(new Date(appointment.date).toLocaleTimeString('ro-RO', { 
              hour: '2-digit', 
              minute: '2-digit' 
            }))}
          </Typography>
          
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            mb: 1, 
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <Person sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            Angajat: {highlightText(`${appointment.employee.firstName} ${appointment.employee.lastName}`)}
          </Typography>
          
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            mb: 1, 
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <PaymentsIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            Preț: {highlightText(`${appointment.price} lei`)}
          </Typography>
          
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            mb: 1, 
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <AccessTimeIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            Durată: {highlightText(`${appointment.duration} min`)}
          </Typography>
        </Box>
        
        <Box sx={{ flex: 1 }}>
          <Typography variant="body2" sx={{ 
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit', 
            mb: 1, 
            fontWeight: 'medium',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            Servicii:
          </Typography>
          {appointment.appointmentServices?.length > 0 ? (
            <List dense sx={{ p: 0, ml: 2 }}>
              {appointment.appointmentServices.map((appointmentService: any, index: number) => (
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
                  {highlightText(appointmentService.service.name)}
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
              Fără servicii
            </Typography>
          )}
        </Box>
        
        <Box sx={{ mt: 'auto', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', pt: 1 }}>
          {tabValue === '1' && (
            <Box className="appointment-action-button">
              {hasFinishPermission && (
                <IconButton 
                  onClick={() => handleFinishAppointment(appointment)}
                  size="small"
                  sx={{ ml: 1 }}
                >
                  <CheckCircleIcon sx={{ 
                    fontSize: '1.2rem',
                    color: "#28a745", 
                    "&:hover": { color: "#5dd65d" }
                  }} />
                </IconButton>
              )}
              {hasCancelPermission && (
                <IconButton 
                  onClick={() => handleCancelAppointment(appointment)}
                  size="small"
                >
                  <CancelIcon sx={{ 
                    fontSize: '1.2rem',
                    color: "#dd3333", 
                    "&:hover": { color: "#ff6666" }
                  }} />
                </IconButton>
              )}
              {hasEditPermission && (
                <IconButton 
                  onClick={() => navigate(`/appointments/edit-appointment/${appointment.id}`)}
                  size="small"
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
                  onClick={() => handleDelete(appointment.id)}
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
        <Box>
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
              onClick={() => navigate("/appointments/add-appointment")}
            >
              Adaugă Programare
            </Button>
          )}
        </Box>

        {isLargeScreen && (
          <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
            {hasFeatureAccess('google_calendar') && (
              <Button
                variant="contained"
                startIcon={googleCalendarSyncEnabled ? <CheckIcon /> : <SyncIcon />}
                onClick={handleGoogleCalendarSync}
                sx={{
                  backgroundColor: googleCalendarSyncEnabled ? "#28a745" : (darkMode ? "#3b82f6" : "#1a1a66"),
                  "&:hover": { backgroundColor: googleCalendarSyncEnabled ? "#5dd65d" : (darkMode ? "#60a5fa" : "#333399") },
                  textTransform: 'none',
                  height: '36.5px !important',
                  fontSize: '0.875rem',
                  padding: '8px 16px'
                }}
              >
                {googleCalendarSyncEnabled ? 'Sincronizat cu Google Calendar' : 'Sincronizează cu Google Calendar'}
              </Button>
            )}
            
            <ToggleButtonGroup
              value={viewMode}
              exclusive
              onChange={(_, newMode) => {
                if (newMode !== null) {
                  setViewMode(newMode);
                }
              }}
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
              <ToggleButton value="table">
                <ViewListIcon />
              </ToggleButton>
              <ToggleButton value="cards">
                <ViewModuleIcon />
              </ToggleButton>
              <ToggleButton value="calendar">
                <CalendarMonthIcon />
              </ToggleButton>
            </ToggleButtonGroup>
          </Box>
        )}
        
        {!isLargeScreen && (
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            {hasFeatureAccess('google_calendar') && (
              <Button
                variant="contained"
                onClick={handleGoogleCalendarSync}
                sx={{
                  backgroundColor: googleCalendarSyncEnabled ? "#28a745" : (darkMode ? "#3b82f6" : "#1a1a66"),
                  "&:hover": { backgroundColor: googleCalendarSyncEnabled ? "#5dd65d" : (darkMode ? "#60a5fa" : "#333399") },
                  textTransform: 'none',
                  height: '36.5px !important',
                  fontSize: '0.8rem',
                  padding: '6px 17px',
                  minWidth: 'auto'
                }}
              >
                {googleCalendarSyncEnabled ? <CheckIcon /> : <SyncIcon />}
              </Button>
            )}
            
            <ToggleButtonGroup
              value={viewMode}
              exclusive
              onChange={(_, newMode) => {
                if (newMode !== null) {
                  setViewMode(newMode);
                }
              }}
              sx={{
                backgroundColor: darkMode ? '#2a2a2a' : '#f5f5f5',
                '& .MuiToggleButton-root': {
                  color: darkMode ? '#ffffff' : '#000000',
                  borderColor: darkMode ? '#555555' : '#cccccc',
                  '&.Mui-selected': {
                    backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                    color: '#ffffff',
                    '&:hover': {
                      backgroundColor: darkMode ? '#60a5fa' : '#333399',
                    },
                  },
                  '&:hover': {
                    backgroundColor: darkMode ? '#555555' : '#e0e0e0',
                  },
                  padding: '8px 16px',
                  fontSize: '0.875rem',
                },
                height: '36.5px',
              }}
            >
              <ToggleButton value="cards">
                <ViewModuleIcon />
              </ToggleButton>
              <ToggleButton value="calendar">
                <CalendarMonthIcon />
              </ToggleButton>
            </ToggleButtonGroup>
          </Box>
        )}
      </Box>
      
      {(
        <>
          {!isSpecialist ? (
        <Box sx={{ mt: 4, mb: 2 }}>
          <Autocomplete
            multiple
            options={employees}
            getOptionLabel={(employee: any) => `${employee.firstName} ${employee.lastName}`}
            value={selectedEmployees}
            onChange={(_, newValue) => setSelectedEmployees(newValue)}
            noOptionsText="Niciun angajat găsit"
            ListboxProps={{
              style: { maxHeight: '195px' }
            }}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Filtrează Programările"
                size="small"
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
                  },
                  '& .MuiOutlinedInput-input': {
                    color: darkMode ? '#fff' : 'inherit',
                  },
                  '& .MuiChip-root': {
                    backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                    color: 'white',
                    '& .MuiChip-deleteIcon': {
                      color: 'white',
                      opacity: 0.8,
                      '&:hover': {
                        opacity: 1,
                        color: 'white',
                      },
                    },
                  },
                  fontSize: { xs: '0.8rem', sm: '0.875rem' }
                }}
              />
            )}
            sx={{
              '& .MuiAutocomplete-endAdornment': {
                color: darkMode ? '#fff' : 'inherit',
              },
              '& .MuiAutocomplete-option': {
                color: darkMode ? '#fff' : 'inherit',
                backgroundColor: darkMode ? '#1e1e1e' : '#fff',
                '&:hover': {
                  backgroundColor: darkMode ? '#333333' : '#f5f5f5',
                },
                '&[aria-selected="true"]': {
                  backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                  color: '#fff',
                },
              },
              '& .MuiAutocomplete-paper': {
                backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              },
            }}
          />
        </Box>
      ) : null}

      {viewMode === 'table' && isLargeScreen && (
        <Box sx={{ width: '100%', mb: 2 }}>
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
                  color: darkMode ? '#60a5fa' : '#1a1a66',
                  fontWeight: 'bold',
                },
              },
              '& .MuiTabs-indicator': {
                backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
              },
            }}
          >
            {appointmentStatuses.map((status) => (
              <Tab 
                key={status.id}
                label={status.name} 
                value={status.id.toString()}
                sx={{ textTransform: 'none' }}
              />
            ))}
          </Tabs>

          {filteredAppointments.length === 0 ? (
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
              Momentan nu există programări definite cu statusul {appointmentStatuses.find(s => s.id.toString() === tabValue)?.name}.
            </Alert>
          ) : (
            <TableContainer 
              component={Paper} 
              sx={{ 
                boxShadow: 3,
                backgroundColor: darkMode ? '#1e1e1e' : 'inherit',
                overflowX: 'auto',
                '& .MuiTable-root': {
                  minWidth: { xs: '1200px', sm: '100%' }
                }
              }}
            >
              <Table>
                <TableHead sx={{ backgroundColor: darkMode ? "#3b82f6" : "#1a1a66" }}>
                  <TableRow>
                    {[
                      ...(tabValue === '1' ? showFinishCancelColumn ? [{ id: "", label: "" }] : [] : []),
                      { id: "date", label: "Dată" },
                      { id: "status", label: "Status" },
                      { id: "people", label: "Persoane" },
                      { id: "appointmentServices", label: "Servicii" },
                      { id: "price", label: "Preț" },
                      { id: "duration", label: "Durată" },
                      ...(tabValue === '1' && showActionsColumn ? [{ id: "actions", label: "" }] : []),
                    ].map(({ id, label }) => (
                      <TableCell key={id} sx={{ 
                        color: "white", 
                        fontWeight: "bold", 
                        textAlign: "center", 
                        pl: { xs: 2, md: 5 },
                        fontSize: { xs: '0.75rem', sm: '0.875rem' },
                        padding: { xs: '8px 4px', sm: '16px' },
                        whiteSpace: 'nowrap'
                      }}>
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
                        ) : id === "people" ? (
                          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <TableSortLabel
                              active={orderBy === "clientName"}
                              direction={orderBy === "clientName" ? order : "asc"}
                              onClick={() => handleSortRequest("clientName")}
                              sx={{
                                "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                "&:hover": { color: "#CC9A00", "& .MuiTableSortLabel-icon": { color: "#CC9A00" } },
                                color: "white",
                                display: 'inline-flex',
                                flexDirection: 'row',
                                alignItems: 'center'
                              }}
                            >
                              Client
                            </TableSortLabel>
                            <TableSortLabel
                              active={orderBy === "employeeName"}
                              direction={orderBy === "employeeName" ? order : "asc"}
                              onClick={() => handleSortRequest("employeeName")}
                              sx={{
                                "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                "&:hover": { color: "#CC9A00", "& .MuiTableSortLabel-icon": { color: "#CC9A00" } },
                                color: "white",
                                display: 'inline-flex',
                                flexDirection: 'row',
                                alignItems: 'center'
                              }}
                            >
                              Angajat
                            </TableSortLabel>
                          </Box>
                        ) : id !== "" && id !== "actions" ? (
                          <TableSortLabel
                            active={orderBy === id}
                            direction={orderBy === id ? order : "asc"}
                            onClick={() => handleSortRequest(id)}
                            sx={{
                              "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                              "&:hover": { color: "#CC9A00", "& .MuiTableSortLabel-icon": { color: "#CC9A00" } },
                              color: "white",
                              display: 'inline-flex',
                              flexDirection: 'row',
                              alignItems: 'center'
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
                  {filteredAppointments
                    .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                    .map((appointment: any) => (
                      <TableRow 
                        key={appointment.id}
                        id={`appointment-${appointment.id}`}
                        sx={{ 
                          "&:hover": { backgroundColor: darkMode ? '#2c2c2c' : "#f5f5f5" },
                          backgroundColor: appointment.id === highlightedId ? 
                            (darkMode ? '#333333' : '#fff9c4') : 
                            (darkMode ? '#1e1e1e' : 'inherit'),
                          transition: 'background-color 0.3s',
                          color: darkMode ? '#fff' : 'inherit'
                        }}
                      >
                        {tabValue === '1' && showFinishCancelColumn && (
                          <TableCell sx={{ textAlign: "center" }}>
                            {hasFinishPermission && (
                              <IconButton onClick={() => handleFinishAppointment(appointment)}>
                                <CheckCircleIcon sx={{ color: "#28a745", "&:hover": { color: "#5dd65d" } }}/>
                              </IconButton>
                            )}
                            {hasFinishPermission && hasCancelPermission && <Box />}
                            {hasCancelPermission && (
                              <IconButton onClick={() => handleCancelAppointment(appointment)}>
                                <CancelIcon sx={{ color: "#dd3333", "&:hover": { color: "#ff6666" } }}/>
                              </IconButton>
                            )}
                          </TableCell>
                        )}
                        <TableCell sx={{ 
                          textAlign: "center", 
                          color: darkMode ? '#fff' : 'inherit',
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' }
                        }}>
            {highlightText(new Date(appointment.date).toLocaleDateString('ro-RO', { 
              day: '2-digit', 
              month: '2-digit', 
              year: 'numeric' 
                          }))}
                          <br />
                          {highlightText(new Date(appointment.date).toLocaleTimeString('ro-RO', { 
              hour: '2-digit', 
              minute: '2-digit' 
            }))}
                        </TableCell>
                        <TableCell sx={{ 
                          textAlign: "center", 
                          color: darkMode ? '#fff' : 'inherit',
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' }
                        }}>
                          {highlightText(appointment.status?.name || '')}
                        </TableCell>
                        <TableCell sx={{ 
                          textAlign: "center", 
                          color: darkMode ? '#fff' : 'inherit',
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' }
                        }}>
                          {highlightText(`${appointment.client.firstName} ${appointment.client.lastName}`)}
                          <br />
                          {highlightText(`${appointment.employee.firstName} ${appointment.employee.lastName}`)}
                        </TableCell>
                        <TableCell sx={{ 
                          color: darkMode ? '#fff' : 'inherit',
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' }
                        }}>
                          <List dense sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', pl: 2 }}>
                            {appointment.appointmentServices.map((appointmentService: any) => (
                              <ListItem key={appointmentService.id} sx={{ 
                                pl: 0,
                                justifyContent: 'center',
                                textAlign: 'center',
                                width: 'auto',
                                color: darkMode ? '#fff' : 'inherit'
                              }}>
                                {highlightText(appointmentService.service.name)}
                              </ListItem>
                            ))}
                          </List>
                        </TableCell>
                        <TableCell sx={{ 
                          textAlign: "center", 
                          color: darkMode ? '#fff' : 'inherit',
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' }
                        }}>
                          {highlightText(`${appointment.price} lei`)}
                        </TableCell>
                        <TableCell sx={{ 
                          textAlign: "center", 
                          color: darkMode ? '#fff' : 'inherit',
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' }
                        }}>
                          {highlightText(`${appointment.duration} min.`)}
                        </TableCell>
                        {tabValue === '1' && showActionsColumn && (
                          <TableCell sx={{ textAlign: "center" }}>
                            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
                              {hasEditPermission && (
                                <IconButton onClick={() => navigate(`/appointments/edit-appointment/${appointment.id}`)}>
                                  <EditIcon sx={{ color: darkMode ? '#3b82f6' : "#1a1a66", "&:hover": { color: darkMode ? '#60a5fa' : "#4a4a99" } }}/>
                                </IconButton>
                              )}
                              {hasDeletePermission && (
                                <IconButton onClick={() => handleDelete(appointment.id)}>
                                  <DeleteIcon sx={{ color: darkMode ? '#3b82f6' : "#1a1a66", "&:hover": { color: darkMode ? '#60a5fa' : "#4a4a99" } }}/>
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
                count={filteredAppointments.length}
                rowsPerPage={rowsPerPage}
                page={page}
                onPageChange={handleChangePage}
                onRowsPerPageChange={handleChangeRowsPerPage}
                labelRowsPerPage="Programări pe pagină:"
                labelDisplayedRows={({ from, count }) => 
                  `Pagina ${Math.ceil(from / rowsPerPage)} din ${Math.ceil(count / rowsPerPage)}`
                }
                sx={{ 
                  display: "flex", 
                  justifyContent: "flex-end",
                  color: darkMode ? '#fff' : 'inherit',
                  '.MuiTablePagination-selectIcon': {
                    color: darkMode ? '#fff' : 'inherit'
                  },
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
        </Box>
      )}

      {viewMode === 'cards' && (
        <Box sx={{ width: '100%', mb: 2 }}>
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
                  color: darkMode ? '#60a5fa' : '#1a1a66',
                  fontWeight: 'bold',
                },
              },
              '& .MuiTabs-indicator': {
                backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
              },
            }}
          >
            {appointmentStatuses.map((status) => (
              <Tab 
                key={status.id}
                label={status.name} 
                value={status.id.toString()}
                sx={{ textTransform: 'none' }}
              />
            ))}
          </Tabs>

          {filteredAppointments.length === 0 ? (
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
              Momentan nu există programări definite cu statusul {appointmentStatuses.find(s => s.id.toString() === tabValue)?.name}.
            </Alert>
          ) : (
            <>
              <Grid container spacing={2}>
                {filteredAppointments
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((appointment: any) => (
                    <Grid item xs={12} sm={6} md={4} lg={2.4} key={appointment.id}>
                      <AppointmentCard appointment={appointment} />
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
                  count={filteredAppointments.length}
                  rowsPerPage={rowsPerPage}
                  page={page}
                  onPageChange={handleChangePage}
                  onRowsPerPageChange={handleChangeRowsPerPage}
                  labelRowsPerPage="Programări pe pagină:"
                  labelDisplayedRows={({ from, count }) => 
                    `Pagina ${Math.ceil(from / rowsPerPage)} din ${Math.ceil(count / rowsPerPage)}`
                  }
                  sx={{ 
                    color: darkMode ? '#fff' : 'inherit',
                    '.MuiTablePagination-selectIcon': {
                      color: darkMode ? '#fff' : 'inherit'
                    },
                    '.MuiTablePagination-select': {
                      fontSize: { xs: '0.75rem', sm: '0.875rem' }
                    },
                    '.MuiTablePagination-displayedRows': {
                      fontSize: { xs: '0.75rem', sm: '0.875rem' }
                    },
                    '.MuiTablePagination-selectLabel': {
                      fontSize: { xs: '0.75rem', sm: '0.875rem' }
                    }
                  }}
                />
              </Box>
            </>
          )}
        </Box>
      )}

      {viewMode === 'calendar' && (
        <Box sx={{
          '.fc': {
            fontFamily: '"Poppins","Helvetica","Arial",sans-serif !important',
          },
          '.fc-toolbar-title': {
            fontSize: { xs: '1.2rem !important', sm: '1.5rem !important' },
            padding: '10px 0 !important',
            color: `${darkMode ? '#3b82f6' : '#1a1a66'} !important`,
            textTransform: 'capitalize !important',
          },
          '.fc-button': {
            backgroundColor: `${darkMode ? '#3b82f6' : '#1a1a66'} !important`,
            borderColor: `${darkMode ? '#3b82f6' : '#1a1a66'} !important`,
            textTransform: 'capitalize !important',
            outline: 'none !important',
            boxShadow: 'none !important',
            transition: 'background-color 0.3s ease !important',
            '&:focus': {
              boxShadow: 'none !important',
              outline: 'none !important',
            },
            '&:hover': {
              backgroundColor: `${darkMode ? '#60a5fa' : '#333399'} !important`,
              borderColor: `${darkMode ? '#60a5fa' : '#333399'} !important`,
            },
            padding: { xs: '6px 8px !important', sm: '8px 16px !important' },
            fontSize: { xs: '0.75rem !important', sm: '0.875rem !important' },
          },
          '.fc-toolbar': {
            flexWrap: 'wrap !important',
            gap: '8px !important',
          },
          '.fc-button-active': {
            backgroundColor: `${darkMode ? '#60a5fa' : '#333399'} !important`,
            borderColor: `${darkMode ? '#60a5fa' : '#333399'} !important`,
          },
          '.fc-timegrid-slot-label': {
            fontSize: '0.875rem !important',
            color: `${darkMode ? '#aaa' : '#666'} !important`,
          },
          '.fc-day-header': {
            backgroundColor: `${darkMode ? '#2c2c2c' : '#f5f5f5'} !important`,
            padding: '10px !important',
          },
          '.fc-day-today': {
            backgroundColor: `${darkMode ? '#333333' : 'rgba(26,26,102,0.05)'} !important`,
          },
          '.fc-day-today .fc-timegrid-col-frame': {
            backgroundColor: `${darkMode ? '#333333' : 'rgba(26,26,102,0.05)'} !important`,
          },
          '.fc-daygrid-day-number': {
            color: `${darkMode ? '#fff' : 'inherit'} !important`,
          },
          '.fc-day-today .fc-daygrid-day-number': {
            backgroundColor: `${darkMode ? '#3b82f6' : '#1a1a66'} !important`,
            color: 'white !important',
            borderRadius: '50% !important',
            width: '30px !important', // Mărim de la 24px la 32px
            height: '30px !important', // Mărim de la 24px la 32px
            display: 'flex !important',
            alignItems: 'center !important',
            justifyContent: 'center !important',
            margin: '4px !important',
          },
          '.fc-timegrid-now-indicator-arrow': {
            borderColor: '#FFD700 !important', // Galben
            left: '-12px !important',
            marginLeft: '0 !important',
            borderWidth: '4px 4px 4px 0 !important',
            borderStyle: 'solid !important',
            borderRightColor: '#FFD700 !important', // Galben
            borderTopColor: 'transparent !important',
            borderBottomColor: 'transparent !important',
            borderLeftColor: 'transparent !important',
            transform: 'translateY(-50%) !important',
          },
          '.fc-timegrid-now-indicator-line': {
            borderColor: '#FFD700 !important', // Galben
            zIndex: '1 !important',
            borderWidth: '1px !important', // Facem linia puțin mai groasă pentru vizibilitate
          },
          '.fc-event': {
            borderRadius: '4px !important',
            border: 'none !important',
            padding: '2px !important',
            marginBottom: '2px !important',
            '&:hover': {
              opacity: '0.9 !important',
            },
          },
          '.fc-timegrid-event': {
            borderRadius: '4px !important',
            boxShadow: '0 2px 4px rgba(0,0,0,0.1) !important',
            margin: '0 2px !important', // Adăugăm margin pentru spațiere
            fontSize: { xs: '0.65rem !important', sm: '0.7rem !important' },
          },
          '.fc-timegrid-slot': {
            height: '50px !important',
            borderBottom: 'none !important',
          },
          '.fc-timegrid-axis': {
            padding: '10px !important',
            borderRight: 'none !important',
          },
          '.fc-col-header-cell': {
            padding: '10px !important',
            backgroundColor: `${darkMode ? '#2c2c2c' : '#f8f9fa'} !important`,
            color: `${darkMode ? '#3b82f6' : '#1a1a66'} !important`,
            fontWeight: 'bold !important',
            borderRight: 'none !important',
            borderBottom: 'none !important',
          },
          '.fc-col-header-cell-cushion': {
            textTransform: 'capitalize !important',
          },
          '.fc-theme-standard td, .fc-theme-standard th': {
            borderColor: `${darkMode ? '#333' : '#e0e0e0'} !important`,
          },
          '.fc-scrollgrid': {
            borderColor: `${darkMode ? '#333' : '#e0e0e0'} !important`,
          },
          '.fc-scrollgrid-sync-table': {
            border: 'none !important',
          },
          '.fc-theme-standard .fc-scrollgrid': {
            border: 'none !important',
          },
          '.fc-bg-event': {
            backgroundColor: `${darkMode ? '#333' : '#f8f9fa'} !important`,
          },
          '.fc-daygrid-day.fc-day-other': {
            backgroundColor: `${darkMode ? '#262626' : '#f0f0f0'} !important`,
            color: '#aaa !important',
          },
          '.fc-day-other': {
            backgroundColor: `${darkMode ? '#262626' : '#f8f9fa'} !important`,
          },
          '.fc-timegrid-body, .fc-timegrid-axis, .fc-timegrid-slot': {
            backgroundColor: `${darkMode ? '#1e1e1e' : 'inherit'} !important`,
          },
          '.fc-list-day-cushion': {
            backgroundColor: `${darkMode ? '#2c2c2c' : '#f8f9fa'} !important`,
          },
          '.fc-list-event:hover td': {
            backgroundColor: `${darkMode ? '#333' : '#f5f5f5'} !important`,
          },
          '.fc-list-event-title, .fc-list-event-time': {
            color: `${darkMode ? '#fff' : 'inherit'} !important`,
          },
          '.fc-list-table td, .fc-list-day-side-text, .fc-list-day-text': {
            color: `${darkMode ? '#fff' : 'inherit'} !important`,
          },
          '.fc-col-header': {
            borderTop: 'none !important',
            border: 'none !important',
            padding: '0 !important',
            margin: '0 !important',
          },
          '.fc-scrollgrid-section-header': {
            border: 'none !important',
          },
          '.fc-col-header-row': {
            border: 'none !important',
          },
          '.fc-scrollgrid-section-body': {
            borderRight: 'none !important',
            borderBottom: 'none !important',
          },
          '.fc-timegrid-col': {
            borderRight: 'none !important',
          },
          '.fc-daygrid-day': {
            borderRight: 'none !important',
            borderBottom: 'none !important',
          },
          '.fc-timegrid-slot-label-cushion': {
            fontWeight: 'bold !important',
            color: `${darkMode ? '#3b82f6' : '#1a1a66'} !important`,
            fontSize: '0.9rem !important',
          },
          // Adăugăm stilizare pentru a permite afișarea evenimentelor unul lângă altul cu spațiu între ele
          '.fc-timegrid-col-events': {
            marginLeft: '1px !important',
          },
          '.fc-v-event': {
            // Asigurăm că evenimentele nu se suprapun
            backgroundColor: 'transparent !important',
            marginLeft: '1px !important', // Adăugăm margin pentru spațiere
          },
          '.fc-event-title': {
            fontSize: { xs: '0.65rem !important', sm: '0.7rem !important' },
          },
          '.fc-daygrid-event': {
            fontSize: { xs: '0.65rem !important', sm: '0.7rem !important' },
          },
        }}>
          <FullCalendar
            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
            initialView={calendarView}
            headerToolbar={isLargeScreen ? {
              left: 'prev,next today',
              center: 'title',
              right: 'dayGridMonth,timeGridWeek,timeGridDay'
            } : {
              left: 'prev,next',
              center: 'title',
              right: 'today,dayGridMonth,timeGridWeek'
            }}
            buttonText={{
              today: 'Astăzi',
              month: 'Lună',
              week: 'Săptămână',
              day: 'Zi'
            }}
            datesSet={(dateInfo: any) => {
              setCalendarView(dateInfo.view.type);
            }}
            locale={roLocale}
            titleFormat={{
              year: 'numeric',
              month: 'long',
              day: 'numeric'
            }}
            slotMinTime={minTime}
            slotMaxTime={maxTime}
            allDaySlot={false}
            events={calendarEvents}
            eventContent={(eventInfo: any) => (
              <Box sx={{ 
                p: 0.5, // Reducem padding-ul de la 1 la 0.5
                fontSize: '0.85rem',
                height: '100%',
                overflow: 'hidden',
                borderRadius: '4px'
              }}>
                <Typography variant="subtitle2" sx={{ 
                  fontWeight: 'bold',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}>
                  {eventInfo.view.type === 'dayGridMonth' && eventInfo.event.start
                    ? `${eventInfo.event.start.toLocaleTimeString('ro-RO', { 
                        hour: '2-digit', 
                        minute: '2-digit' 
                      })} - ${eventInfo.event.extendedProps.client}`
                    : eventInfo.event.extendedProps.client
                  }
          </Typography>
                {(eventInfo.view.type === 'timeGridWeek' || eventInfo.view.type === 'timeGridDay') && (
                  <>
                    <Typography variant="body2" sx={{
                      fontSize: '0.8rem',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}>
                      {`${eventInfo.event.start?.toLocaleTimeString('ro-RO', { 
                        hour: '2-digit', 
                        minute: '2-digit' 
                      })} - ${eventInfo.event.end?.toLocaleTimeString('ro-RO', { 
                        hour: '2-digit', 
                        minute: '2-digit' 
                      })}`}
          </Typography>
                    <Typography variant="body2" sx={{
                      fontSize: '0.8rem',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}>
                      {eventInfo.event.extendedProps.services}
                    </Typography>
                  </>
                )}
        </Box>
            )}
            eventClick={eventClick}
            slotLabelFormat={{
              hour: '2-digit',
              minute: '2-digit',
              hour12: false
            }}
            dayHeaderFormat={{
              weekday: 'short'
            }}
            firstDay={1}
            nowIndicator={true}
            height="auto"
            contentHeight="auto"
            displayEventEnd={true}
            eventDisplay="block"
            initialDate={new Date()}
            navLinks={true}
            businessHours={Object.entries(workSchedule).map(([day, schedule]: [string, any]) => {
              if (schedule.isClosed) return null;
              
              // Convertim zilele din română în engleză pentru FullCalendar
              const dayMap: {[key: string]: number} = {
                'Luni': 1,
                'Marți': 2,
                'Miercuri': 3,
                'Joi': 4,
                'Vineri': 5,
                'Sâmbătă': 6,
                'Duminică': 0
              };
              
              return {
                daysOfWeek: [dayMap[day]],
                startTime: schedule.start,
                endTime: schedule.end
              };
            }).filter(Boolean)}
            selectMirror={true}
            dayMaxEvents={true}
            slotEventOverlap={false} // Dezactivăm suprapunerea evenimentelor
            eventTimeFormat={{
              hour: '2-digit',
              minute: '2-digit',
              hour12: false
            }}
          />
        </Box>
      )}
      {HybridModalComponent}
        </>
      )}
    </Box>
  );
};

export default Appointments;
