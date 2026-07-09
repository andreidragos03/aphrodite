import React, { useState, useEffect, useRef, useMemo, useContext, useLayoutEffect, useCallback } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Assessment, ViewList, Category, Event, Payments, Contacts, Person, Settings, ChevronLeft, ChevronRight, Notifications, AccountCircle, Create, ExitToApp, Menu as MenuIcon, Close, Receipt, Speed, DarkMode, LightMode, LocationOn, AccountBalance } from "@mui/icons-material";
import { IconButton, Menu, MenuItem, Badge, Drawer } from "@mui/material";
import { ThemeContext } from "../context/ThemeContext";
import api from "../api/api";
import { usePermissions } from "../context/PermissionContext";
import { useSubscription } from "../context/SubscriptionContext";
import { useSocket } from "../context/SocketContext";
import { NotificationContext } from "../context/NotificationContext";
import { useLocation as useLocationContext } from "../context/LocationContext";


interface LayoutProps {
  handleLogout: () => void;
}

const Layout: React.FC<LayoutProps> = ({ handleLogout }) => {
  const { darkMode, toggleDarkMode } = useContext(ThemeContext);
  const { hasPermission } = usePermissions();
  const { hasFeatureAccess, subscriptionTypeName } = useSubscription();
  const { socket } = useSocket();
  const location = useLocation();
  const navigate = useNavigate();
  const { 
    locations, 
    selectedLocationId, 
    setSelectedLocationId
  } = useLocationContext();
  const savedUser = sessionStorage.getItem("user");
  const [userId] = useState<number | null>(
    savedUser ? JSON.parse(savedUser).id : null
  );
  const [userData, setUserData] = useState<{ firstName: string; lastName: string; employeeType?: { name: string } } | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [windowWidth, setWindowWidth] = useState(window.innerWidth);

  const isNoPermissionsPage = location.pathname === "/no-permissions";

  // Salvează pagina curentă în sessionStorage
  useEffect(() => {
    if (location.pathname && !location.pathname.startsWith('/login') && location.pathname !== '/no-permissions') {
      sessionStorage.setItem('lastVisitedPage', location.pathname);
    }
  }, [location.pathname]);

  // Funcție pentru a determina culoarea subscripției
  const getSubscriptionColor = (subscriptionName: string | null) => {
    switch (subscriptionName) {
      case 'Basic':
        return 'text-orange-400'; // Bronz/Orange pentru basic
      case 'Pro':
        return 'text-blue-400'; // Albastru pentru pro
      case 'Elite':
        return 'text-yellow-400'; // Auriu pentru elite
      default:
        return 'text-gray-400'; // Default gri
    }
  };

  const [isHovered, setIsHovered] = useState<boolean>(false);
  const hoverTimeoutRef = useRef<number | null>(null);

  // Debounced hover cu timeout pentru eliminarea lag-ului
  const handleMouseEnter = useCallback(() => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    hoverTimeoutRef.current = setTimeout(() => {
      requestAnimationFrame(() => {
        setIsHovered(true);
      });
    }, 8); // ~120fps pentru răspuns mai rapid
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    hoverTimeoutRef.current = setTimeout(() => {
      requestAnimationFrame(() => {
        setIsHovered(false);
      });
    }, 8);
  }, []);

  // useLayoutEffect pentru sincronizare perfectă cu browser-ul
  useLayoutEffect(() => {
    // Forțează reflow pentru a elimina lag-ul
    if (isHovered) {
      document.body.style.contain = 'layout style';
    } else {
      document.body.style.contain = 'auto';
    }
  }, [isHovered]);

  // Cleanup timeout la unmount
  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }
    };
  }, []);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Array<{
    id: string;
    title: string;
    type: string;
    path: string;
    searchTerm: string;
  }>>([]);
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const [searchPage, setSearchPage] = useState(0);
  const resultsPerPage = windowWidth < 640 ? 3 : 5;

  const [notifications, setNotifications] = useState<any[]>([]);
  const [notificationAnchorEl, setNotificationAnchorEl] = useState<null | HTMLElement>(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const menuItems = [
    { path: "/dashboard", label: "Dashboard", icon: <Speed />, permission: "Dashboard" },
    { path: "/products", label: "Produse", icon: <Category />, permission: "Produse" },
    { path: "/services", label: "Servicii", icon: <ViewList />, permission: "Servicii" },
    { path: "/appointments", label: "Programări", icon: <Event />, permission: "Programări" },
    { path: "/earnings", label: "Încasări", icon: <Payments />, permission: "Încasări" },
    { path: "/expenses", label: "Cheltuieli", icon: <Receipt />, permission: "Cheltuieli" },
    { path: "/accounting", label: "Contabilitate", icon: <AccountBalance />, permission: "Contabilitate" },
    { path: "/reports", label: "Rapoarte", icon: <Assessment />, permission: "Rapoarte" },
    { path: "/clients", label: "Clienți", icon: <Contacts />, permission: "Clienți" },
    { path: "/employees", label: "Angajați", icon: <Person />, permission: "Angajați" },
    { path: "/settings", label: "Setări", icon: <Settings />, permission: "Setări" },
  ];

  // Verifică dacă utilizatorul este administrator
  const isAdmin = userData?.employeeType?.name === 'Administrator';

  const filteredMenuItems = menuItems.filter(item => {
    // Verifică permisiunile pentru toate paginile, inclusiv setările
    if (!hasPermission(item.permission, "Vizualizare")) {
      return false;
    }
    
    // Verifică restricțiile de abonament
    if (item.path === "/dashboard" && !hasFeatureAccess("dashboard")) {
      return false;
    }
    
    if (item.path === "/reports" && !hasFeatureAccess("reports")) {
      return false;
    }
    
    if (item.path === "/expenses" && !hasFeatureAccess("expenses")) {
      return false;
    }
    
    if (item.path === "/accounting" && !hasFeatureAccess("earnings")) {
      return false;
    }
    
    if (item.path === "/products" && !hasFeatureAccess("products")) {
      return false;
    }
    
    if (item.path === "/earnings" && !hasFeatureAccess("earnings")) {
      return false;
    }
    
    return true;
  });

  const hasAnyViewPermission = menuItems.some(item => {
    // Pentru toate paginile, verifică permisiunile
    return hasPermission(item.permission, "Vizualizare");
  });

  const shouldShowSearchAndNotifications = hasAnyViewPermission && !isNoPermissionsPage;

  const getPageTitle = (): string => {
    const path = location.pathname;
  
    if (path === "/no-permissions") {
      return "";
    }
  
    const singularTitles: { [key: string]: string } = {
      "products": "Produs",
      "services": "Serviciu",
      "appointments": "Programare",
      "expenses": "Cheltuială",
      "clients": "Client",
      "employees": "Angajat",
      "settings": "Grup",
    };
  
    const pageTitles: { [key: string]: string } = {
      "/dashboard": "Dashboard",
      "/reports": "Rapoarte",
      "/products": "Produse",
      "/services": "Servicii",
      "/appointments": "Programări",
      "/earnings": "Încasări",
      "/accounting": "Contabilitate",
      "/expenses": "Cheltuieli",
      "/clients": "Clienți",
      "/employees": "Angajați",
      "/settings": "Setări",
      "/profile": "Profil",
    };
  
    if (path.includes("/add-")) {
      const parts = path.split("/");
      const entity = parts[1];
  
      const singularTitle = singularTitles[entity] || entity;
  
      return `Adăugare ${singularTitle}`;
    }
  
    if (path.includes("/edit-")) {
      const parts = path.split("/");
      const entity = parts[1];
  
      const singularTitle = singularTitles[entity] || entity;
  
      return `Editare ${singularTitle}`;
    }
  
    return pageTitles[path] || "Pagina necunoscută";
  };    



  // Debounced search pentru performanță îmbunătățită
  const [searchTimeout, setSearchTimeout] = useState<number | null>(null);

  const performSearch = async (query: string) => {
    if (query.length < 2) {
      setSearchResults([]);
      setShowResults(false);
      return;
    }

    try {
      const response = await api.get(`/search?q=${encodeURIComponent(query)}&userId=${userId}&limit=20`);
      
      // Adaptăm la noua structură de răspuns
      const allResults: any[] = [];
      if (response.data.products) allResults.push(...response.data.products.map((item: any) => ({ ...item, _type: 'product' })));
      if (response.data.services) allResults.push(...response.data.services.map((item: any) => ({ ...item, _type: 'service' })));
      if (response.data.appointments) allResults.push(...response.data.appointments.map((item: any) => ({ ...item, _type: 'appointment' })));
      if (response.data.earnings) allResults.push(...response.data.earnings.map((item: any) => ({ ...item, _type: 'earning' })));
      if (response.data.expenses) allResults.push(...response.data.expenses.map((item: any) => ({ ...item, _type: 'expense' })));
      if (response.data.clients) allResults.push(...response.data.clients.map((item: any) => ({ ...item, _type: 'client' })));
      if (response.data.employees) allResults.push(...response.data.employees.map((item: any) => ({ ...item, _type: 'employee' })));
      if (response.data.groups) allResults.push(...response.data.groups.map((item: any) => ({ ...item, _type: 'group' })));

      const formattedResults = allResults.map((item: any) => ({
        id: item.id,
        title: getItemTitle(item),
        type: item._type,
        path: getItemPath(item),
        searchTerm: query
      }));
      setSearchResults(formattedResults);
      setShowResults(true);
    } catch {
      setSearchResults([]);
      setShowResults(true);
    }
  };

  const handleSearch = (query: string) => {
    setSearchQuery(query);
    
    // Anulăm căutarea anterioară dacă există
    if (searchTimeout) {
      clearTimeout(searchTimeout);
    }

    // Setăm un nou timeout pentru debouncing (300ms)
    const newTimeout = setTimeout(() => {
      performSearch(query);
    }, 300);
    
    setSearchTimeout(newTimeout);
  };

  const getItemTitle = (item: any) => {
    if (item.firstName && item.lastName) {
      return `${item.firstName} ${item.lastName}`;
    }
    if (item.name) {
      return item.name;
    }
    if (item.status) {
      return typeof item.status === 'object' ? item.status.name : item.status;
    }
    if (item.earningType) {
      const earningTypeName = typeof item.earningType === 'object' ? item.earningType.name : item.earningType;
      return `${earningTypeName}`;
    }
    if (item.expenseType) {
      const expenseTypeName = typeof item.expenseType === 'object' ? item.expenseType.name : item.expenseType;
      return `${expenseTypeName}`;
    }
    if (item.stock) {
      return item.stock.toString();
    }

    return 'Necunoscut';
  };

  const getItemType = (item: any) => {
    // Folosim noul _type dacă este disponibil
    if (item._type) return item._type;
    
    // Fallback la logica veche pentru compatibilitate
    if (item.clientType) return 'client';
    if (item.employeeType) return 'employee';
    if (item.serviceType) return 'service';
    if (item.earningType) return 'earning';
    if (item.expenseType) return 'expense';
    if (item.stock) return 'product';
    if (item.date) return 'appointment';
    if (item.name) return 'group';
    return 'unknown';
  };

  const getItemPath = (item: any) => {
    const type = getItemType(item);
    const paths = {
      client: '/clients',
      employee: '/employees',
      service: '/services',
      earning: '/earnings',
      expense: '/expenses',
      product: '/products',
      appointment: '/appointments',
      group: '/settings'
    };
    return paths[type as keyof typeof paths] || '/';
  };

  const handleResultClick = (result: any) => {
    setShowResults(false);
    setSearchQuery('');
    
    const getTargetPage = async () => {
      try {
        if (result.type === 'appointment') {
          const response = await api.get(`/appointments`);
          const appointment = response.data.find((item: any) => item.id === result.id);
          if (!appointment) throw new Error('Appointment not found');

          const filteredAppointments = response.data.filter((item: any) => 
            item.status?.name === appointment.status?.name
          );
          
          const savedSort = localStorage.getItem(`user-${userId}_appointmentsSortOrder`);
          let orderBy = 'createdAt';
          let order = 'asc';
          
          if (savedSort) {
            const { orderBy: savedOrderBy, order: savedOrder } = JSON.parse(savedSort);
            orderBy = savedOrderBy || 'createdAt';
            order = savedOrder || 'asc';
          }
          
          const sortedAppointments = [...filteredAppointments].sort((a, b) => {
            if (a[orderBy] < b[orderBy]) return order === 'asc' ? -1 : 1;
            if (a[orderBy] > b[orderBy]) return order === 'asc' ? 1 : -1;
            return 0;
          });
          
          const itemIndex = sortedAppointments.findIndex((item: any) => 
            item.id === result.id
          );
          
          const savedRowsPerPage = localStorage.getItem(`user-${userId}_appointmentsRowsPerPage`);
          const rowsPerPage = savedRowsPerPage ? parseInt(savedRowsPerPage, 10) : 5;
          
          const targetPage = Math.floor(itemIndex / rowsPerPage);
          
          navigate(result.path, { 
            state: { 
              highlight: result.id,
              searchTerm: result.searchTerm,
              targetPage: targetPage,
              targetTab: appointment.status?.name
            } 
          });
        } else if (result.type === 'service') {
          const response = await api.get(`/services`);
          const service = response.data.find((item: any) => item.id === result.id);
          if (!service) throw new Error('Service not found');

          const servicesOfType = response.data.filter((item: any) => 
            item.serviceType === service.serviceType
          );
          
          const savedSort = localStorage.getItem(`user-${userId}_servicesSortOrder`);
          let orderBy = 'createdAt';
          let order = 'asc';
          
          if (savedSort) {
            const { orderBy: savedOrderBy, order: savedOrder } = JSON.parse(savedSort);
            orderBy = savedOrderBy || 'createdAt';
            order = savedOrder || 'asc';
          }
          
          const sortedServices = [...servicesOfType].sort((a, b) => {
            if (a[orderBy] < b[orderBy]) return order === 'asc' ? -1 : 1;
            if (a[orderBy] > b[orderBy]) return order === 'asc' ? 1 : -1;
            return 0;
          });
          
          const itemIndex = sortedServices.findIndex((item: any) => 
            item.id === result.id
          );
          
          const savedRowsPerPagePerType = localStorage.getItem(`user-${userId}_servicesRowsPerPagePerType`);
          const rowsPerPagePerType = savedRowsPerPagePerType ? JSON.parse(savedRowsPerPagePerType) : {};
          const rowsPerPage = rowsPerPagePerType[service.serviceType] || 5;
          
          const targetPage = Math.floor(itemIndex / rowsPerPage);
          
          navigate(result.path, { 
            state: { 
              highlight: result.id,
              searchTerm: result.searchTerm,
              targetPage: targetPage,
              serviceType: service.serviceType
            } 
          });
        } else if (result.type === 'expense') {
          const response = await api.get(`/expenses`);
          const expense = response.data.find((item: any) => item.id === result.id);
          if (!expense) throw new Error('Expense not found');

          const expensesOfType = response.data.filter((item: any) => 
            item.expenseType?.name === expense.expenseType?.name
          );
          
          const savedSort = localStorage.getItem(`user-${userId}_expensesSortOrder`);
          let orderBy = 'date';
          let order = 'desc';
          
          if (savedSort) {
            const { orderBy: savedOrderBy, order: savedOrder } = JSON.parse(savedSort);
            orderBy = savedOrderBy || 'date';
            order = savedOrder || 'desc';
          }
          
          const sortedExpenses = [...expensesOfType].sort((a, b) => {
            if (orderBy === "amount") {
              return order === "asc" ? a.amount - b.amount : b.amount - a.amount;
            }
            
            if (orderBy === "expenseType") {
              const typeA = a.expenseType?.name?.toLowerCase() || '';
              const typeB = b.expenseType?.name?.toLowerCase() || '';
              return order === "asc" 
                ? typeA.localeCompare(typeB)
                : typeB.localeCompare(typeA);
            }
            
            if (orderBy === "date") {
              const dateA = new Date(a[orderBy]);
              const dateB = new Date(b[orderBy]);
              return order === "asc" 
                ? dateA.getTime() - dateB.getTime()
                : dateB.getTime() - dateA.getTime();
            }
            
            if (a[orderBy] < b[orderBy]) return order === "asc" ? -1 : 1;
            if (a[orderBy] > b[orderBy]) return order === "asc" ? 1 : -1;
            return 0;
          });
          
          const itemIndex = sortedExpenses.findIndex((item: any) => 
            item.id === result.id
          );
          
          const savedRowsPerPage = localStorage.getItem(`user-${userId}_expensesRowsPerPage`);
          const rowsPerPage = savedRowsPerPage ? parseInt(savedRowsPerPage, 10) : 8;
          
          const targetPage = Math.floor(itemIndex / rowsPerPage);
          
          navigate(result.path, { 
            state: { 
              highlight: result.id,
              searchTerm: result.searchTerm,
              targetPage: targetPage,
              targetTab: expense.expenseType?.name
            } 
          });
        } else {
          const response = await api.get(`/${result.type}s`);
          
          const savedSort = localStorage.getItem(`user-${userId}_${result.type}sSortOrder`);
          let orderBy = 'date';
          let order = 'asc';
          
          if (savedSort) {
            const { orderBy: savedOrderBy, order: savedOrder } = JSON.parse(savedSort);
            orderBy = savedOrderBy || 'date';
            order = savedOrder || 'asc';
          }
          
          const sortedData = [...response.data].sort((a, b) => {
            if (a[orderBy] < b[orderBy]) return order === 'asc' ? -1 : 1;
            if (a[orderBy] > b[orderBy]) return order === 'asc' ? 1 : -1;
            return 0;
          });
          
          const itemIndex = sortedData.findIndex((item: any) => item.id === result.id);
          
          const savedRowsPerPage = localStorage.getItem(`user-${userId}_${result.type}sRowsPerPage`);
          const rowsPerPage = savedRowsPerPage ? parseInt(savedRowsPerPage, 10) : 5;
          
          const targetPage = Math.floor(itemIndex / rowsPerPage);
          
          navigate(result.path, { 
            state: { 
              highlight: result.id,
              searchTerm: result.searchTerm,
              targetPage: targetPage
            } 
          });
        }
      } catch {
        navigate(result.path, { 
          state: { 
            highlight: result.id,
            searchTerm: result.searchTerm
          } 
        });
      }
    };

    getTargetPage();
  };

  const paginatedSearchResults = useMemo(() => {
    const startIndex = searchPage * resultsPerPage;
    return searchResults.slice(startIndex, startIndex + resultsPerPage);
  }, [searchResults, searchPage, resultsPerPage]);

  const totalPages = Math.ceil(searchResults.length / resultsPerPage);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowResults(false);
        setSearchQuery('');
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    setSearchPage(0);
  }, [searchResults]);

  // Încărcăm datele utilizatorului din API
  useEffect(() => {
    if (userId) {
      fetchUserData();
    }
  }, [userId]);

  // Funcție pentru a încărca datele utilizatorului
  const fetchUserData = async () => {
    if (!userId) return;
    
    try {
      const response = await api.get(`/users/username/${userId}`);
      setUserData({
        firstName: response.data.firstName,
        lastName: response.data.lastName,
        employeeType: response.data.employeeType
      });
    } catch {
    }
  };

  const fetchNotifications = async () => {
    if (userId && selectedLocationId) {
      try {
        const response = await api.get(`/notifications/${userId}`, {
          params: { locationId: selectedLocationId }
        });
        setNotifications(response.data);
      } catch {
      }
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60000);
    return () => clearInterval(interval);
  }, [userId, selectedLocationId]);

  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = (data: { type: string, entityId?: string }) => {
      // Actualizăm notificările când se modifică programările sau produsele
      if (data.type === 'appointments' || data.type === 'products') {
        fetchNotifications();
      }
      
      // Actualizăm datele utilizatorului când se modifică angajatul asociat
      if (data.type === 'employees' && userId) {
        fetchUserData();
      }

      // Permisiunile se actualizează automat prin PermissionContext
      // Nu mai apelăm refreshPermissions() direct aici, se ocupă PermissionContext
    };
    
    socket.on('refreshData', handleRefreshData);
    
    return () => {
      socket.off('refreshData', handleRefreshData);
    };
  }, [socket, userId, fetchNotifications, fetchUserData]);

  const handleNotificationClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    setNotificationAnchorEl(event.currentTarget);
  };

  const handleNotificationClose = () => {
    setNotificationAnchorEl(null);
  };

  const handleNotificationRead = async (notificationId: number) => {
    try {
      await api.put(`/notifications/${notificationId}/read`);
      // În loc să filtrăm notificarea, o marcăm ca citită în state
      setNotifications(notifications.map(notification => 
        notification.id === notificationId 
          ? { ...notification, isRead: true }
          : notification
      ));
    } catch {
    }
  };

  const hasPermissionForNotification = (notification: any) => {
    const isProgramare = notification.notificationTypeId === 1;
    const isProdus = notification.notificationTypeId === 2 || notification.notificationTypeId === 3;
    
    return (isProgramare && hasPermission('Programări', 'Vizualizare')) ||
           (isProdus && hasPermission('Produse', 'Vizualizare'));
  };

  const formatTimeAgo = (date: Date | string) => {
    const now = new Date();
    const past = new Date(date);
    const diffInMinutes = Math.floor((now.getTime() - past.getTime()) / (1000 * 60));
    
    if (diffInMinutes < 1) {
      return 'Acum';
    } else if (diffInMinutes === 1) {
      return 'Acum 1 minut';
    } else if (diffInMinutes < 60) {
      return `Acum ${diffInMinutes} minute`;
    } else if (diffInMinutes < 120) {
      return 'Acum 1 oră';
    } else if (diffInMinutes < 1440) {
      const hours = Math.floor(diffInMinutes / 60);
      return `Acum ${hours} ore`;
    } else if (diffInMinutes < 2880) {
      return 'Acum 1 zi';
    } else if (diffInMinutes < 43200) {
      const days = Math.floor(diffInMinutes / 1440);
      return `Acum ${days} zile`;
    } else {
      // Pentru perioade mai lungi de 30 de zile, afișăm data exactă
                return new Date(past).toLocaleDateString('ro-RO', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    }
  };

  useEffect(() => {
    const handleResize = () => {
      setWindowWidth(window.innerWidth);
      // Închide meniul mobil când fereastra este redimensionată la dimensiunea unui desktop
      if (window.innerWidth >= 1200 && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [mobileMenuOpen]);

  return (
    <NotificationContext.Provider value={{ notifications, fetchNotifications }}>
      <style>
        {`
          .hidden-scrollbar {
            scrollbar-width: none;
            -ms-overflow-style: none;
          }
          .hidden-scrollbar::-webkit-scrollbar {
            display: none;
          }
          
          /* Global scrollbar hiding for all scrollable elements */
          .MuiDialogContent-root {
            scrollbar-width: none !important;
            -ms-overflow-style: none !important;
          }
          .MuiDialogContent-root::-webkit-scrollbar {
            display: none !important;
          }
          
          .MuiMenu-paper {
            scrollbar-width: none !important;
            -ms-overflow-style: none !important;
          }
          .MuiMenu-paper::-webkit-scrollbar {
            display: none !important;
          }
          
          .MuiList-root {
            scrollbar-width: none !important;
            -ms-overflow-style: none !important;
          }
          .MuiList-root::-webkit-scrollbar {
            display: none !important;
          }
          
          .MuiTableContainer-root {
            scrollbar-width: none !important;
            -ms-overflow-style: none !important;
          }
          .MuiTableContainer-root::-webkit-scrollbar {
            display: none !important;
          }
          
          .MuiAutocomplete-paper {
            scrollbar-width: none !important;
            -ms-overflow-style: none !important;
          }
          .MuiAutocomplete-paper::-webkit-scrollbar {
            display: none !important;
          }
          
          .MuiTabs-scrollable {
            scrollbar-width: none !important;
            -ms-overflow-style: none !important;
          }
          .MuiTabs-scrollable::-webkit-scrollbar {
            display: none !important;
          }
          
          .MuiDataGrid-root {
            scrollbar-width: none !important;
            -ms-overflow-style: none !important;
          }
          .MuiDataGrid-root::-webkit-scrollbar {
            display: none !important;
          }
          
          .MuiDataGrid-virtualScroller {
            scrollbar-width: none !important;
            -ms-overflow-style: none !important;
          }
          .MuiDataGrid-virtualScroller::-webkit-scrollbar {
            display: none !important;
          }
        `}
      </style>
      <div 
        className="flex h-screen" 
        style={{
          contain: 'layout style',
          transform: 'translate3d(0, 0, 0)',
          backfaceVisibility: 'hidden',
          willChange: 'auto'
        }}
      >
        {/* Desktop Sidebar - doar pentru ecrane mari */}
        {windowWidth >= 1200 && (
        <aside
            className={`${darkMode ? 'bg-[#181818]' : 'bg-[#1a1a66]'} text-white flex flex-col justify-between p-5 group ${
            isHovered ? "w-64" : "w-20"
          }`}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          style={{
            willChange: 'width, transform',
            transform: 'translate3d(0, 0, 0)',
            transition: 'width 0.15s ease-out',
            contain: 'strict',
            isolation: 'isolate',
            backfaceVisibility: 'hidden',
            perspective: '1000px',
            position: 'relative',
            zIndex: 1000,
          }}
        >
          <div>
            <div className="flex flex-col items-center mb-10 overflow-hidden justify-center">
              {!isHovered ? (
                <div className="flex flex-col items-center gap-2">
                  <h2 className="text-xl font-bold whitespace-nowrap">A</h2>
                  {subscriptionTypeName && (
                    <div 
                      className={`w-4 h-4 rounded-full ${
                        subscriptionTypeName === 'Basic' ? 'bg-orange-400' :
                        subscriptionTypeName === 'Pro' ? 'bg-blue-400' :
                        subscriptionTypeName === 'Elite' ? 'bg-yellow-400' :
                        'bg-gray-400'
                      }`}
                      title={subscriptionTypeName}
                    />
                  )}
                </div>
              ) : (
                <>
                  <h2 className="text-xl font-bold whitespace-nowrap">Aphrodite</h2>
                  {subscriptionTypeName && (
                    <span className={`text-sm font-bold mt-1 ${getSubscriptionColor(subscriptionTypeName)}`}>
                      {subscriptionTypeName}
                    </span>
                  )}
                </>
              )}
            </div>

            <nav className="flex flex-col gap-4 overflow-y-auto flex-1 hidden-scrollbar" style={{ 
              maxHeight: 'calc(100vh - 130px)'
            }}>
              {hasAnyViewPermission ? (
                filteredMenuItems.map(({ path, label, icon }) => {
                  const isActive =
                    location.pathname === path ||
                    location.pathname.startsWith(`${path}/add-`) ||
                    location.pathname.startsWith(`${path}/edit-`);

                  return (
                    <Link
                      key={path}
                      to={path}
                      className={`flex items-center gap-4 p-2 rounded-md transition ${
                        isActive ? (darkMode ? "bg-[#333333]" : "bg-[#333399]") : (darkMode ? "hover:bg-[#333333]" : "hover:bg-[#4a4a99]")
                      }`}
                    >
                      {icon}
                      {isHovered && label}
                    </Link>
                  );
                })
              ) : (
                <div></div>
              )}
            </nav>
          </div>

        </aside>
        )}

        {/* Mobile Menu Drawer */}
        <Drawer
          anchor="left"
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          PaperProps={{
            sx: {
              width: '100%',
              backgroundColor: darkMode ? '#181818' : '#1a1a66',
              color: 'white',
            }
          }}
        >
          <div className={`flex flex-col h-full ${darkMode ? 'bg-[#181818]' : 'bg-[#1a1a66]'} text-white`}>
            {/* Header cu buton de închidere */}
            <div className="flex flex-col items-center mb-4 overflow-hidden justify-center p-3 relative">
              {/* Buton de închidere */}
              <button
                onClick={() => setMobileMenuOpen(false)}
                className={`absolute top-4 right-4 p-2 rounded-full transition ${
                  darkMode ? "hover:bg-[#333333]" : "hover:bg-[#4a4a99]"
                }`}
              >
                <Close sx={{ color: 'white', fontSize: '20px' }} />
              </button>
              
              <h2 className="text-xl font-bold whitespace-nowrap text-center">
                Aphrodite
              </h2>
              {subscriptionTypeName && (
                <span className={`text-sm font-bold mt-1 ${getSubscriptionColor(subscriptionTypeName)}`}>
                  {subscriptionTypeName}
                </span>
              )}
            </div>
            
            {/* Navigație */}
            <nav className="flex flex-col gap-2 px-5 overflow-y-auto flex-1 hidden-scrollbar" style={{ maxHeight: 'calc(100vh - 125px)' }}>
              {hasAnyViewPermission ? (
                filteredMenuItems.map(({ path, label, icon }) => {
                  const isActive =
                    location.pathname === path ||
                    location.pathname.startsWith(`${path}/add-`) ||
                    location.pathname.startsWith(`${path}/edit-`);

                  return (
                    <Link
                      key={path}
                      to={path}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center gap-4 p-2 rounded-md transition ${
                        isActive ? (darkMode ? "bg-[#333333]" : "bg-[#333399]") : (darkMode ? "hover:bg-[#333333]" : "hover:bg-[#4a4a99]")
                      }`}
                    >
                      {icon}
                      <span className="text-sm">{label}</span>
                    </Link>
                  );
                })
              ) : (
                <div></div>
              )}
            </nav>

          </div>
        </Drawer>

        <div className="flex flex-col flex-1" style={{ 
          willChange: 'auto',
          contain: 'layout style',
          transform: 'translate3d(0, 0, 0)',
          isolation: 'isolate',
          backfaceVisibility: 'hidden'
        }}>
          <header className={`${darkMode ? 'bg-[#1e1e1e]' : 'bg-white border-b-2 shadow-gray-700'} p-3 md:p-4 flex justify-between items-center`}>
            {/* Mobile Menu Button */}
            <div className="flex items-center gap-1">
              {windowWidth < 1200 && (
              <IconButton 
                onClick={() => setMobileMenuOpen(true)}
                sx={{ 
                  color: darkMode ? '#3b82f6' : '#1a1a66',
                    padding: '4px'
                }}
              >
                <MenuIcon />
              </IconButton>
              )}
              <h1 className={`hidden md:block text-base md:text-lg font-bold ${darkMode ? 'text-[#3b82f6]' : 'text-[#1a1a66]'}`}>
                {getPageTitle()}
              </h1>
            </div>

            <div className="flex items-center gap-1 md:gap-3">
              {shouldShowSearchAndNotifications && (
                <>
                  <div className="relative w-32 sm:w-56 md:w-80" ref={searchRef}>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => handleSearch(e.target.value)}
                      placeholder="Caută..."
                      className={`border ${darkMode ? 'border-[#333333] bg-[#262626] text-white' : 'border-gray-300 bg-white'} px-2 sm:px-3 py-1.5 sm:py-2 pr-8 sm:pr-10 rounded-lg focus:outline-none focus:ring-2 ${darkMode ? 'focus:ring-[#3b82f6]' : 'focus:ring-[#1a1a66]'} w-full text-xs sm:text-sm`}
                    />
                    
                    {showResults && (
                      <div 
                        className={`absolute top-full left-0 w-full ${darkMode ? 'bg-[#1e1e1e]' : 'bg-white'} rounded-xl shadow-lg z-50`}
                        style={{
                          boxShadow: '0 2px 10px rgba(0,0,0,0.1)'
                        }}
                      >
                        <div className="overflow-y-auto hidden-scrollbar" style={{ 
                          maxHeight: (() => {
                            // Calculăm înălțimea pentru a afișa exact resultsPerPage rezultate
                            // Fiecare rezultat are: sm/md: ~56px, lg: ~60px, xl: ~64px
                            // Plus spațiul pentru paginare: ~36px
                            const itemHeight = windowWidth < 640 ? 56 : windowWidth < 1024 ? 58 : windowWidth < 1280 ? 60 : 64;
                            return `${(itemHeight * resultsPerPage) + 36}px`;
                          })()
                        }}>
                          {paginatedSearchResults.length > 0 ? (
                            paginatedSearchResults.map((result, index) => (
                              <div
                                key={index}
                                onClick={() => handleResultClick(result)}
                                className={`p-2 sm:p-3 ${darkMode ? 'hover:bg-[#333333]' : 'hover:bg-gray-100'} cursor-pointer border-b last:border-b-0 flex items-center gap-2`}
                              >
                                {result.type === 'product' && <Category className={darkMode ? 'text-gray-400' : 'text-gray-500'} fontSize="small" />}
                                {result.type === 'service' && <ViewList className={darkMode ? 'text-gray-400' : 'text-gray-500'} fontSize="small" />}
                                {result.type === 'appointment' && <Event className={darkMode ? 'text-gray-400' : 'text-gray-500'} fontSize="small" />}
                                {result.type === 'earning' && <Payments className={darkMode ? 'text-gray-400' : 'text-gray-500'} fontSize="small" />}
                                {result.type === 'expense' && <Receipt className={darkMode ? 'text-gray-400' : 'text-gray-500'} fontSize="small" />}
                                {result.type === 'client' && <Contacts className={darkMode ? 'text-gray-400' : 'text-gray-500'} fontSize="small" />}
                                {result.type === 'employee' && <Person className={darkMode ? 'text-gray-400' : 'text-gray-500'} fontSize="small" />}
                                {result.type === 'group' && <Settings className={darkMode ? 'text-gray-400' : 'text-gray-500'} fontSize="small" />}
                                <div>
                                  <div className={`font-medium text-xs sm:text-sm ${darkMode ? 'text-white' : 'text-gray-900'}`}>{result.title}</div>
                                  <div className={`text-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                                    {(() => {
                                      const typeTranslations = {
                                        'product': 'Produs',
                                        'service': 'Serviciu', 
                                        'appointment': 'Programare',
                                        'earning': 'Încasare',
                                        'expense': 'Cheltuială',
                                        'client': 'Client',
                                        'employee': 'Angajat',
                                        'group': 'Grup'
                                      };
                                      return typeTranslations[result.type as keyof typeof typeTranslations] || result.type.charAt(0).toUpperCase() + result.type.slice(1);
                                    })()}
                                  </div>
                                </div>
                              </div>
                            ))
                          ) : (
                            <div className={`p-4 text-center text-xs sm:text-sm ${darkMode ? 'text-gray-400' : 'text-gray-600'}`}>
                              Nu au fost găsite rezultate!
                            </div>
                          )}
                        </div>

                        {searchResults.length > resultsPerPage && (
                          <div className={`flex justify-between items-center py-1 px-3 ${darkMode ? 'border-[#333333]' : 'border-gray-200'} border-t sticky bottom-0 bg-inherit h-9 rounded-b-xl`}>
                            <IconButton
                              onClick={() => setSearchPage(prev => Math.max(0, prev - 1))}
                              disabled={searchPage === 0}
                              size="small"
                              sx={{ 
                                color: darkMode ? '#3b82f6' : '#1a1a66',
                                '&.Mui-disabled': {
                                  color: darkMode ? 'rgba(102, 102, 204, 0.3)' : 'rgba(26, 26, 102, 0.3)'
                                },
                                padding: '4px'
                              }}
                            >
                              <ChevronLeft fontSize="small" />
                            </IconButton>
                            <span className={`text-xs sm:text-sm mx-1 ${darkMode ? 'text-[#3b82f6]' : 'text-[#1a1a66]'}`}>
                              {searchPage + 1} din {totalPages}
                            </span>
                            <IconButton
                              onClick={() => setSearchPage(prev => Math.min(totalPages - 1, prev + 1))}
                              disabled={searchPage === totalPages - 1}
                              size="small"
                              sx={{ 
                                color: darkMode ? '#3b82f6' : '#1a1a66',
                                '&.Mui-disabled': {
                                  color: darkMode ? 'rgba(102, 102, 204, 0.3)' : 'rgba(26, 26, 102, 0.3)'
                                },
                                padding: '4px'
                              }}
                            >
                              <ChevronRight fontSize="small" />
                            </IconButton>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <button 
                    className={`relative p-1 sm:p-1.5 md:p-2 rounded-full ${darkMode ? 'hover:bg-[#333333]' : 'hover:bg-gray-200'} transition`}
                    onClick={handleNotificationClick}
                  >
                    <Badge 
                      badgeContent={notifications.filter(n => !n.isRead && hasPermissionForNotification(n)).length} 
                      color="error"
                      sx={{
                        '& .MuiBadge-badge': {
                          backgroundColor: '#f44336',
                          color: 'white',
                          fontSize: '0.7rem',
                          fontWeight: 'bold',
                          minWidth: 20,
                          height: 20,
                          borderRadius: '50%'
                        }
                      }}
                    >
                      <Notifications 
                        className={darkMode ? 'text-[#3b82f6]' : 'text-[#1a1a66]'} 
                        sx={{ fontSize: { xs: '24px', sm: '26px', md: '26px' } }}
                      />
                    </Badge>
                  </button>

                  <Menu
                    anchorEl={notificationAnchorEl}
                    open={Boolean(notificationAnchorEl)}
                    onClose={handleNotificationClose}
                    PaperProps={{
                      sx: {
                        mt: 1,
                        width: { xs: '270px', md: '400px' },
                        maxHeight: { xs: '282px', md: '295px' },
                        overflowY: 'auto',
                        boxShadow: '0 2px 10px rgba(0,0,0,0.1)',
                        borderRadius: '12px',
                        right: '0px !important',
                        left: 'auto !important',
                        top: { xs: '50px !important', md: '70px !important' },
                        backgroundColor: darkMode ? '#1e1e1e' : 'white',
                        color: darkMode ? 'white' : 'inherit',
                        '&::-webkit-scrollbar': {
                          width: '8px',
                        },
                        '&::-webkit-scrollbar-track': {
                          background: darkMode ? '#262626' : '#f1f1f1',
                          borderRadius: '4px',
                        },
                        '&::-webkit-scrollbar-thumb': {
                          background: darkMode ? '#404040' : '#888',
                          borderRadius: '4px',
                          '&:hover': {
                            background: darkMode ? '#4d4d4d' : '#666',
                          },
                        },
                      }
                    }}
                  >
                    {(() => {
                      // Filtrăm notificările în funcție de permisiuni
                      const filteredNotifications = notifications.filter(
                        notification => hasPermissionForNotification(notification)
                      );
                      
                      // Dacă nu există notificări disponibile, afișăm mesajul
                      if (filteredNotifications.length === 0) {
                        return (
                          <MenuItem 
                            disabled 
                            sx={{ 
                              padding: { xs: '12px', md: '16px', lg: '18px' },
                              textAlign: 'center',
                              color: darkMode ? 'gray' : 'inherit',
                              fontSize: { xs: '12px', sm: '14px', md: '15px', lg: '16px' },
                              '&.Mui-disabled': {
                                opacity: 1
                              }
                            }}
                          >
                            <div className="text-center w-full">
                              Momentan nu există notificări disponibile!
                            </div>
                          </MenuItem>
                        );
                      }
                      
                      // Altfel, afișăm lista de notificări
                      return filteredNotifications.map((notification) => (
                        <MenuItem 
                          key={notification.id}
                          onClick={() => {
                            if (!notification.isRead) {
                              handleNotificationRead(notification.id);
                            }
                          }}
                          sx={{
                            whiteSpace: 'normal',
                            padding: { xs: '8px 12px', md: '12px 16px', lg: '14px 20px' },
                            borderBottom: `1px solid ${darkMode ? '#333333' : '#eee'}`,
                            backgroundColor: notification.isRead ? 
                              (darkMode ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.04)') : 
                              (darkMode ? '#1e1e1e' : 'white'),
                            '&:last-child': {
                              borderBottom: 'none'
                            },
                            '&:hover': {
                              backgroundColor: notification.isRead ? 
                                (darkMode ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)') : 
                                (darkMode ? 'rgba(102, 102, 204, 0.04)' : 'rgba(26, 26, 102, 0.04)')
                            }
                          }}
                        >
                          <div className="flex flex-col gap-1">
                            <div className={`text-xs md:text-xs lg:text-sm font-medium ${notification.isRead ? 
                              (darkMode ? 'text-gray-400' : 'text-gray-600') : 
                              (darkMode ? 'text-[#3b82f6]' : 'text-[#1a1a66]')}`}>
                              {notification.notificationTypeId === 1 ? 'Alertă Programare' : 'Alertă Produs'}
                              {!notification.isRead && (
                                <span className={`ml-2 px-1.5 py-0.5 text-[10px] md:text-[10px] lg:text-xs ${darkMode ? 'bg-[#3b82f6]' : 'bg-[#1a1a66]'} text-white rounded-full`}>
                                  Nou
                                </span>
                              )}
                            </div>
                            <div className={`text-xs md:text-xs lg:text-sm ${notification.isRead ? 
                              (darkMode ? 'text-gray-400' : 'text-gray-500') : 
                              (darkMode ? 'text-gray-300' : 'text-gray-600')}`}>
                              {notification.description}
                            </div>
                            <div className="text-[10px] md:text-[10px] lg:text-xs text-gray-400">
                              {formatTimeAgo(notification.createdAt)}
                            </div>
                          </div>
                        </MenuItem>
                      ));
                    })()}
                  </Menu>

                  {/* Dark Mode Toggle Button */}
                  <IconButton
                    onClick={toggleDarkMode}
                    sx={{
                      color: darkMode ? '#3b82f6' : '#1a1a66',
                      padding: { xs: '4px', sm: '6px', md: '8px' },
                      borderRadius: '50%',
                      '&:hover': {
                        backgroundColor: darkMode ? 'rgba(102, 102, 204, 0.08)' : 'rgba(26, 26, 102, 0.08)'
                      }
                    }}
                  >
                    {darkMode ? (
                      <LightMode sx={{ fontSize: { xs: '20px', sm: '22px', md: '24px' } }} />
                    ) : (
                      <DarkMode sx={{ fontSize: { xs: '20px', sm: '22px', md: '24px' } }} />
                    )}
                  </IconButton>
                </>
              )}


              <div className="relative" ref={dropdownRef}>
                <button
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                  className={`flex items-center gap-1 px-1 sm:px-1.5 py-1 sm:py-1.5 md:py-2 rounded-md ${darkMode ? 'hover:bg-[#333333]' : 'hover:bg-gray-200'} transition`}
                >
                  <AccountCircle 
                    className={darkMode ? 'text-[#3b82f6]' : 'text-[#1a1a66]'} 
                    sx={{ fontSize: { xs: '24px', sm: '26px', md: '26px' } }}
                  />
                  <span className={`text-sm md:text-lg font-medium ${darkMode ? 'text-[#3b82f6]' : 'text-[#1a1a66]'} hidden md:inline`}>
                    {userData ? `${userData.firstName} ${userData.lastName}` : "N/A"}
                  </span>
                </button>

                {/* Overlay pentru închiderea meniului */}
                {isDropdownOpen && (
                  <div 
                    className="fixed inset-0 z-40"
                    onClick={() => setIsDropdownOpen(false)}
                  />
                )}

                {/* Meniu vertical slide-in din dreapta */}
                <div
                  className={`fixed top-0 right-0 h-full ${windowWidth < 1200 ? 'w-full' : 'w-64'} ${darkMode ? 'bg-[#181818]' : 'bg-[#1a1a66]'} text-white ${darkMode ? 'shadow-lg' : 'shadow-2xl'} z-50 transform transition-transform duration-300 ease-in-out ${
                    isDropdownOpen ? 'translate-x-0' : 'translate-x-full'
                  }`}
                >
                  {/* Header cu informații user */}
                  <div className="flex flex-col items-center mb-4 overflow-hidden justify-center p-5 relative">
                    {/* Buton de închidere - pe ecrane sub xl */}
                    {windowWidth < 1200 && (
                      <button
                        onClick={() => setIsDropdownOpen(false)}
                        className={`absolute top-4 right-4 p-2 rounded-full transition ${
                          darkMode ? "hover:bg-[#333333]" : "hover:bg-[#4a4a99]"
                        }`}
                      >
                        <Close sx={{ color: 'white', fontSize: '20px' }} />
                      </button>
                    )}
                    
                    <AccountCircle 
                      className="text-[#3b82f6]" 
                      sx={{ fontSize: '48px', mb: 2 }}
                    />
                    <h2 className="text-xl font-bold whitespace-nowrap text-center">
                      {userData ? `${userData.firstName} ${userData.lastName}` : "Utilizator"}
                    </h2>
                    <span className="text-sm font-bold mt-1 text-[#3b82f6]">
                      {userData?.employeeType?.name || "Angajat"}
                    </span>
                  </div>

                  {/* Meniu vertical */}
            <nav className="flex flex-col gap-2 px-5 overflow-y-auto flex-1 hidden-scrollbar" style={{ maxHeight: 'calc(100vh - 200px)' }}>
                    {/* Locații - doar pentru administratori cu multiple locații */}
                    {isAdmin && locations.length > 1 && selectedLocationId && (
                      <>
                        {locations.map((loc) => (
                        <button
                          key={loc.id}
                          onClick={() => {
                            setSelectedLocationId(parseInt(loc.id.toString()));
                            setIsDropdownOpen(false);
                          }}
                          className={`flex items-center gap-4 p-2 rounded-md transition ${
                            selectedLocationId === parseInt(loc.id.toString())
                              ? (darkMode ? "bg-[#333333]" : "bg-[#333399]")
                              : (darkMode ? "hover:bg-[#333333]" : "hover:bg-[#4a4a99]")
                          }`}
                        >
                          <LocationOn 
                            sx={{ 
                              fontSize: '20px',
                              color: 'white'
                            }} 
                          />
                          <span className="text-white text-sm">{loc.name}</span>
                        </button>
                        ))}
                        <div className="border-t border-[#333333] my-2" />
                      </>
                    )}

                  <Link
                    to="/profile"
                    onClick={() => setIsDropdownOpen(false)}
                    className={`flex items-center gap-4 p-2 rounded-md transition ${
                      location.pathname === '/profile'
                        ? (darkMode ? "bg-[#333333]" : "bg-[#333399]")
                        : (darkMode ? "hover:bg-[#333333]" : "hover:bg-[#4a4a99]")
                    }`}
                  >
                    <Create />
                    <span className="text-sm">Profil</span>
                  </Link>
                  
                  <button
                    onClick={() => {
                      setIsDropdownOpen(false);
                      handleLogout();
                      navigate("/login");
                    }}
                    className={`flex w-full items-center gap-4 p-2 rounded-md transition text-red-400 ${
                      darkMode ? "hover:bg-[#333333]" : "hover:bg-[#4a4a99]"
                    }`}
                  >
                    <ExitToApp />
                    <span className="text-sm">Deconectare</span>
                  </button>
                  </nav>

                </div>
              </div>
            </div>
          </header>

          <main className={`flex-grow p-2 md:p-4 h-screen overflow-hidden flex ${darkMode ? 'bg-[#121212]' : 'bg-white'}`} style={{ 
            willChange: 'auto',
            contain: 'layout style paint',
            transform: 'translate3d(0, 0, 0)',
            isolation: 'isolate',
            backfaceVisibility: 'hidden'
          }}>
            <div className="overflow-auto w-full hidden-scrollbar" style={{ 
              willChange: 'auto',
              contain: 'layout style',
              transform: 'translate3d(0, 0, 0)',
              isolation: 'isolate',
              backfaceVisibility: 'hidden'
            }}>
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </NotificationContext.Provider>
  );
};

export default Layout;

