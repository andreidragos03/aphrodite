import { BrowserRouter as Router, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { lightTheme, darkTheme } from "./themes/themes";
import Login from "./auth/Login";
import ResetPasswordRequest from "./auth/ResetPasswordRequest";
import ResetPassword from "./auth/ResetPassword";
import Layout from "./layout/Layout";
import Dashboard from "./pages/dashboard/Dashboard";
import Reports from "./pages/reports/Reports";
import Services from "./pages/services/Services";
import AddService from "./pages/services/AddService";
import EditService from "./pages/services/EditService";
import Products from "./pages/products/Products";
import AddProduct from "./pages/products/AddProduct";
import EditProduct from "./pages/products/EditProduct";
import Appointments from "./pages/appointments/Appointments";
import AddAppointment from "./pages/appointments/AddAppointment";
import EditAppointment from "./pages/appointments/EditAppointment";
import OnlineBooking from "./pages/appointments/OnlineBooking";
import Earnings from "./pages/earnings/Earnings";
import Clients from "./pages/clients/Clients";
import AddClient from "./pages/clients/AddClient";
import EditClient from "./pages/clients/EditClient";
import Employees from "./pages/employees/Employees";
import AddEmployee from "./pages/employees/AddEmployee";
import EditEmployee from "./pages/employees/EditEmployee";
import Settings from "./pages/settings/Settings";
import AddGroup from "./pages/settings/AddGroup";
import EditGroup from "./pages/settings/EditGroup";
import Profile from "./pages/profile/Profile";
import Expenses from "./pages/expenses/Expenses";
import Accounting from "./pages/accounting/Accounting";
import { useState, useEffect } from "react";
import { PermissionProvider, usePermissions } from './context/PermissionContext';
import { SubscriptionProvider, useSubscription } from './context/SubscriptionContext';
import { ThemeContext } from './context/ThemeContext';
import NoPermissions from './pages/NoPermissions';
import { SocketProvider } from './context/SocketContext';
import { LocationProvider } from './context/LocationContext';

const App = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    const token = sessionStorage.getItem("token");
    return !!token;
  });
  const [darkMode, setDarkMode] = useState(() => {
    const savedMode = localStorage.getItem('darkMode');
    return savedMode ? JSON.parse(savedMode) : false;
  });

  const toggleDarkMode = () => {
    setDarkMode((prevMode: boolean) => {
      const newMode = !prevMode;
      localStorage.setItem('darkMode', JSON.stringify(newMode));
      return newMode;
    });
  };

  // Funcție pentru delogare completă
  const handleLogout = () => {
    // Șterge token-ul și datele utilizatorului din sessionStorage
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
    
    // Actualizează state-ul de autentificare
    setIsAuthenticated(false);
  };

  useEffect(() => {
    const handleStorageChange = () => {
      const token = sessionStorage.getItem("token");
      setIsAuthenticated(!!token);
    };

    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
    if (!isAuthenticated) {
      return <Navigate to="/login" />;
    }
    return <>{children}</>;
  };

  const PermissionProtectedRoute = ({ 
    permissionName, 
    permissionType = "Vizualizare",
    redirectTo = "/dashboard",
    feature,
    children 
  }: { 
    permissionName: string;
    permissionType?: 'Vizualizare' | 'Manipulare';
    redirectTo?: string;
    feature?: string;
    children: React.ReactNode;
  }) => {
    const { hasPermission, loading } = usePermissions();
    const { hasFeatureAccess } = useSubscription();
    const location = useLocation();
    
    if (loading) {
      return null;
    }
    
    if (!hasPermission(permissionName, permissionType)) {
      return <Navigate to={redirectTo} state={{ from: location }} replace />;
    }
    
    // Verifică restricțiile de abonament dacă există
    if (feature && !hasFeatureAccess(feature)) {
      return <Navigate to="/login-success" state={{ from: location }} replace />;
    }
    
    return <>{children}</>;
  };



  const useHasAnyViewPermission = () => {
    const { hasPermission, loading } = usePermissions();
    
    if (loading) return { hasAnyPermission: false, loading: true };
    
    const permissions = [
      "Dashboard", "Rapoarte", "Produse", "Servicii", "Programări", 
      "Încasări", "Cheltuieli", "Contabilitate", "Clienți", "Angajați"
    ];
    
    const hasAnyPermission = permissions.some(permission => 
      hasPermission(permission, "Vizualizare")
    );
    
    return { hasAnyPermission, loading: false };
  };

  const useFirstAccessibleRoute = () => {
    const { hasPermission } = usePermissions();
    const { hasFeatureAccess } = useSubscription();
    
    // Verifică dacă există o pagină salvată anterior
    const lastVisitedPage = sessionStorage.getItem('lastVisitedPage');
    if (lastVisitedPage) {
      // Verifică dacă utilizatorul are permisiuni pentru pagina salvată
      const routeConfig = {
        '/dashboard': { permission: 'Dashboard' },
        '/reports': { permission: 'Rapoarte', feature: 'advanced_reports' },
        '/products': { permission: 'Produse', feature: 'products' },
        '/services': { permission: 'Servicii' },
        '/appointments': { permission: 'Programări' },
        '/earnings': { permission: 'Încasări', feature: 'earnings' },
        '/expenses': { permission: 'Cheltuieli', feature: 'expenses' },
        '/clients': { permission: 'Clienți' },
        '/employees': { permission: 'Angajați' },
        '/settings': { permission: 'Setări' },
        '/profile': { permission: null } // Profilul nu necesită permisiuni speciale
      };
      
      const config = routeConfig[lastVisitedPage as keyof typeof routeConfig];
      if (config) {
        // Pentru profil, returnează direct
        if (lastVisitedPage === '/profile') {
          return lastVisitedPage;
        }
        
        // Verifică permisiunile
        if (!config.permission || hasPermission(config.permission, "Vizualizare")) {
          // Verifică restricțiile de abonament dacă există
          if (!('feature' in config) || !config.feature || hasFeatureAccess(config.feature)) {
            return lastVisitedPage;
          }
        }
      }
    }
    
    const routes = [
      { path: "/dashboard", permission: "Dashboard" },
      { path: "/reports", permission: "Rapoarte", feature: "advanced_reports" },
      { path: "/products", permission: "Produse", feature: "products" },
      { path: "/services", permission: "Servicii" },
      { path: "/appointments", permission: "Programări" },
      { path: "/earnings", permission: "Încasări", feature: "earnings" },
      { path: "/accounting", permission: "Contabilitate", feature: "earnings" },
      { path: "/expenses", permission: "Cheltuieli", feature: "expenses" },
      { path: "/clients", permission: "Clienți" },
      { path: "/employees", permission: "Angajați" },
    ];
    
    for (const route of routes) {
      // Verifică permisiunile
      if (!hasPermission(route.permission, "Vizualizare")) {
        continue;
      }
      
      // Verifică restricțiile de abonament dacă există
      if (route.feature && !hasFeatureAccess(route.feature)) {
        continue;
      }
      
      return route.path;
    }
    
    return "/no-permissions";
  };

  const LoginRedirect = () => {
    const { hasAnyPermission, loading } = useHasAnyViewPermission();
    const firstAccessibleRoute = useFirstAccessibleRoute();
    
    if (loading) {
      return null;
    }
    
    if (!hasAnyPermission) {
      return <Navigate to="/no-permissions" replace />;
    }
    
    return <Navigate to={firstAccessibleRoute} replace />;
  };

  const NotFoundRedirect = () => {
    const location = useLocation();
    const { hasPermission } = usePermissions();
    const { hasFeatureAccess } = useSubscription();
    
    if (!isAuthenticated) {
      return <Navigate to="/login" replace />;
    }
    
    // Verifică dacă ruta începe cu o secțiune validă
    const pathname = location.pathname;
    const sections = [
      { path: '/dashboard', permission: 'Dashboard', feature: 'dashboard' },
      { path: '/reports', permission: 'Rapoarte', feature: 'advanced_reports' },
      { path: '/products', permission: 'Produse', feature: 'products' },
      { path: '/services', permission: 'Servicii' },
      { path: '/appointments', permission: 'Programări' },
      { path: '/earnings', permission: 'Încasări', feature: 'earnings' },
      { path: '/accounting', permission: 'Contabilitate', feature: 'earnings' },
      { path: '/expenses', permission: 'Cheltuieli', feature: 'expenses' },
      { path: '/clients', permission: 'Clienți' },
      { path: '/employees', permission: 'Angajați' },
      { path: '/settings' }, // Setările sunt verificate prin employee type, nu permisiuni
      { path: '/profile' } // Profilul nu necesită permisiuni speciale
    ];
    
    // Găsește secțiunea care se potrivește cu începutul rutei
    for (const section of sections) {
      if (pathname.startsWith(section.path + '/') || pathname === section.path) {
        // Pentru profil și setări nu verificăm permisiuni
        if (section.path === '/profile' || section.path === '/settings') {
          return <Navigate to={section.path} replace />;
        }
        
        // Verifică permisiunile pentru secțiune
        if (section.permission && hasPermission(section.permission, "Vizualizare")) {
          // Verifică restricțiile de abonament dacă există
          if (section.feature && !hasFeatureAccess(section.feature)) {
            break; // Nu are acces, va merge la fallback
          }
          
          return <Navigate to={section.path} replace />;
        }
      }
    }
    
    // Dacă nu s-a găsit o secțiune validă sau nu are permisiuni, mergi la prima pagină disponibilă
    return <LoginRedirect />;
  };

  return (
    <ThemeContext.Provider value={{ darkMode, toggleDarkMode }}>
      <SocketProvider>
        <PermissionProvider>
          <SubscriptionProvider>
            <LocationProvider>
              <ThemeProvider theme={darkMode ? darkTheme : lightTheme}>
              <CssBaseline />
              <Router>
              <Routes>
                <Route path="/login" element={<Login setIsAuthenticated={setIsAuthenticated} />} />
                <Route path="/reset-password-request" element={<ResetPasswordRequest />} />
                <Route path="/reset-password/:token" element={<ResetPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/access-denied" element={<div>Acces interzis</div>} />
                <Route path="/login-success" element={<LoginRedirect />} />
                
                {/* Rută publică pentru programări online */}
                <Route path="/online-booking" element={<OnlineBooking />} />
                
                <Route element={<Layout handleLogout={handleLogout} />}>
                  <Route element={<ProtectedRoute><Outlet /></ProtectedRoute>}>
                    <Route path="/no-permissions" element={<NoPermissions />} />
                    <Route path="/dashboard" element={
                      <PermissionProtectedRoute 
                        permissionName="Dashboard" 
                        redirectTo="/login-success"
                        feature="dashboard"
                      >
                        <Dashboard />
                      </PermissionProtectedRoute>
                    } />

                    <Route path="/reports" element={
                      <PermissionProtectedRoute 
                        permissionName="Rapoarte" 
                        redirectTo="/login-success"
                        feature="advanced_reports"
                      >
                        <Reports />
                      </PermissionProtectedRoute>
                    } />

                    <Route path="/services" element={
                      <PermissionProtectedRoute 
                        permissionName="Servicii" 
                        redirectTo="/login-success"
                      >
                        <Services />
                      </PermissionProtectedRoute>
                    } />
                    <Route path="/services/add-service" element={
                      <PermissionProtectedRoute 
                        permissionName="Adăugare Serviciu" 
                        permissionType="Manipulare"
                        redirectTo="/services"
                      >
                        <AddService />
                      </PermissionProtectedRoute>
                    } />
                    <Route path="/services/edit-service/:id" element={
                      <PermissionProtectedRoute 
                        permissionName="Editare Serviciu" 
                        permissionType="Manipulare"
                        redirectTo="/services"
                      >
                        <EditService />
                      </PermissionProtectedRoute>
                    } />

                    <Route path="/products" element={
                      <PermissionProtectedRoute 
                        permissionName="Produse" 
                        redirectTo="/login-success"
                        feature="products"
                      >
                        <Products />
                      </PermissionProtectedRoute>
                    } />
                    <Route path="/products/add-product" element={
                      <PermissionProtectedRoute 
                        permissionName="Adăugare Produs" 
                        permissionType="Manipulare"
                        redirectTo="/products"
                        feature="products"
                      >
                        <AddProduct />
                      </PermissionProtectedRoute>
                    } />
                    <Route path="/products/edit-product/:id" element={
                      <PermissionProtectedRoute 
                        permissionName="Editare Produs" 
                        permissionType="Manipulare"
                        redirectTo="/products"
                        feature="products"
                      >
                        <EditProduct />
                      </PermissionProtectedRoute>
                    } />

                    <Route path="/appointments" element={
                      <PermissionProtectedRoute 
                        permissionName="Programări" 
                        redirectTo="/login-success"
                      >
                        <Appointments />
                      </PermissionProtectedRoute>
                    } />
                    <Route path="/appointments/add-appointment" element={
                      <PermissionProtectedRoute 
                        permissionName="Adăugare Programare" 
                        permissionType="Manipulare"
                        redirectTo="/appointments"
                      >
                        <AddAppointment />
                      </PermissionProtectedRoute>
                    } />
                    <Route path="/appointments/edit-appointment/:id" element={
                      <PermissionProtectedRoute 
                        permissionName="Editare Programare" 
                        permissionType="Manipulare"
                        redirectTo="/appointments"
                      >
                        <EditAppointment />
                      </PermissionProtectedRoute>
                    } />

                    <Route path="/earnings" element={
                      <PermissionProtectedRoute 
                        permissionName="Încasări" 
                        redirectTo="/login-success"
                        feature="earnings"
                      >
                        <Earnings />
                      </PermissionProtectedRoute>
                    } />

                    <Route path="/accounting" element={
                      <PermissionProtectedRoute 
                        permissionName="Contabilitate" 
                        redirectTo="/login-success"
                        feature="earnings"
                      >
                        <Accounting />
                      </PermissionProtectedRoute>
                    } />

                    <Route path="/expenses" element={
                      <PermissionProtectedRoute 
                        permissionName="Cheltuieli" 
                        redirectTo="/login-success"
                        feature="expenses"
                      >
                        <Expenses />
                      </PermissionProtectedRoute>
                    } />

                    <Route path="/clients" element={
                      <PermissionProtectedRoute 
                        permissionName="Clienți" 
                        redirectTo="/login-success"
                      >
                        <Clients />
                      </PermissionProtectedRoute>
                    } />
                    <Route path="/clients/add-client" element={
                      <PermissionProtectedRoute 
                        permissionName="Adăugare Client" 
                        permissionType="Manipulare"
                        redirectTo="/clients"
                      >
                        <AddClient />
                      </PermissionProtectedRoute>
                    } />
                    <Route path="/clients/edit-client/:id" element={
                      <PermissionProtectedRoute 
                        permissionName="Editare Client" 
                        permissionType="Manipulare"
                        redirectTo="/clients"
                      >
                        <EditClient />
                      </PermissionProtectedRoute>
                    } />

                    <Route path="/employees" element={
                      <PermissionProtectedRoute 
                        permissionName="Angajați" 
                        redirectTo="/login-success"
                      >
                        <Employees />
                      </PermissionProtectedRoute>
                    } />
                    <Route path="/employees/add-employee" element={
                      <PermissionProtectedRoute 
                        permissionName="Adăugare Angajat" 
                        permissionType="Manipulare"
                        redirectTo="/employees"
                      >
                        <AddEmployee />
                      </PermissionProtectedRoute>
                    } />
                    <Route path="/employees/edit-employee/:id" element={
                      <PermissionProtectedRoute 
                        permissionName="Editare Angajat" 
                        permissionType="Manipulare"
                        redirectTo="/employees"
                      >
                        <EditEmployee />
                      </PermissionProtectedRoute>
                    } />

                    <Route path="/settings" element={
                      <PermissionProtectedRoute 
                        permissionName="Setări" 
                        redirectTo="/login-success"
                      >
                        <Settings />
                      </PermissionProtectedRoute>
                    } />
                    <Route path="/settings/add-group" element={<AddGroup />} />
                    <Route path="/settings/edit-group/:id" element={<EditGroup />} />

                    <Route path="/profile" element={<Profile />} />
                  </Route>
                </Route>
                
                {/* Rută wildcard pentru pagini inexistente - trebuie să fie ultima */}
                <Route path="*" element={<NotFoundRedirect />} />
              </Routes>
            </Router>
              </ThemeProvider>
            </LocationProvider>
          </SubscriptionProvider>
        </PermissionProvider>
      </SocketProvider>
    </ThemeContext.Provider>
  );
}

export default App;
