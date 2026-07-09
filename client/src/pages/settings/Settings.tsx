import React, { useEffect, useState, useContext } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import api from "../../api/api";
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import { Box, Button, Card, CardContent, Paper, Typography, Tabs, Tab, IconButton, TextField, Chip, Alert, CircularProgress, GlobalStyles, Switch, FormControlLabel, Grid, Autocomplete } from "@mui/material";
import Swal from 'sweetalert2';
import { ThemeContext } from '../../context/ThemeContext';
import { TimePicker, LocalizationProvider, DatePicker } from "@mui/x-date-pickers";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";
import { ro } from "date-fns/locale";
import { format } from "date-fns";
import { useSocket } from "../../context/SocketContext";
import { useLocation as useLocationContext } from "../../context/LocationContext";
import { Save, NetworkCheck as TestIcon } from "@mui/icons-material";

type DaySchedule = {
  start: string;
  end: string;
  isClosed: boolean;
};

type WeekSchedule = {
  [key: string]: DaySchedule;
};

type ReducedDaySchedule = {
  date: string;
  start: string;
  end: string;
  description: string;
};

type ClosedDay = {
  date: string;
  description: string;
};

const Settings: React.FC = () => {
  const [groups, setGroups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedTab = localStorage.getItem(`user-${id}_settingsTab`);
      return savedTab ? parseInt(savedTab) : 0;
    }
    return 0;
  });
  const navigate = useNavigate();
  const location = useLocation();
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string | null>(null);
  const { darkMode } = useContext(ThemeContext);
  const { socket, notifyDataChange } = useSocket();
  const { selectedLocationId } = useLocationContext();
  const [parameters, setParameters] = useState({
    notificationTimeAppointment: '',
    notificationStockProduct: '',
    bronzeToSilver: '',
    silverToGold: '',
    goldToPremium: '',
    isVatPayer: false,
    smsConfirmationEnabled: false,
    smsUpdateEnabled: false,
    smsReminderEnabled: false,
    smsCompletionEnabled: false,
    smsCancellationEnabled: false,
    emailConfirmationEnabled: false,
    emailUpdateEnabled: false,
    emailReminderEnabled: false,
    emailCompletionEnabled: false,
    emailCancellationEnabled: false
  });
  const [schedule, setSchedule] = useState<{
    workSchedule: WeekSchedule;
    yearlyReducedDays: ReducedDaySchedule[];
    yearlyClosedDays: ClosedDay[];
  }>({
    workSchedule: {},
    yearlyReducedDays: [],
    yearlyClosedDays: []
  });
  const [newClosedDate, setNewClosedDate] = useState<Date | null>(null);
  const [newClosedDateDescription, setNewClosedDateDescription] = useState<string>("");
  const [newReducedDate, setNewReducedDate] = useState<Date | null>(null);
  const [newReducedStartTime, setNewReducedStartTime] = useState<Date | null>(null);
  const [newReducedEndTime, setNewReducedEndTime] = useState<Date | null>(null);
  const [newReducedDescription, setNewReducedDescription] = useState<string>("");


  const [reducedDatePickerOpen, setReducedDatePickerOpen] = useState(false);
  const [reducedStartTimePickerOpen, setReducedStartTimePickerOpen] = useState(false);
  const [reducedEndTimePickerOpen, setReducedEndTimePickerOpen] = useState(false);
  const [closedDatePickerOpen, setClosedDatePickerOpen] = useState(false);

  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [isSavingParameters, setIsSavingParameters] = useState(false);
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);

  // Casa de marcat state
  const [cashRegisterConfig, setCashRegisterConfig] = useState({
    cashRegisterEnabled: false,
    cashRegisterProvider: "",
    cashRegisterUrl: "",
    cashRegisterApiKey: "",
    cashRegisterStoreId: ""
  });
  const [savingCashRegister, setSavingCashRegister] = useState(false);
  const [testingCashRegister, setTestingCashRegister] = useState(false);
  const [loadingCashRegister, setLoadingCashRegister] = useState(true);

  // Lista de furnizori pentru autocomplete
  const cashRegisterProviders = [
    { id: 'datecs', name: 'Datecs' },
    { id: 'ciel', name: 'CIEL' },
    { id: 'tremol', name: 'Tremol' },
    { id: 'smartbill', name: 'SmartBill' },
    { id: 'custom', name: 'Custom' },
    { id: 'partner', name: 'Partner' },
    { id: 'daisy', name: 'Daisy' },
    { id: 'incotex', name: 'Incotex' }
  ];

  // Detalii locație state
  const [locationDetails, setLocationDetails] = useState({
    name: "",
    address: "",
    city: "",
    email: "",
    phone: ""
  });
  const [loadingLocationDetails, setLoadingLocationDetails] = useState(true);

  // Detalii business state
  const [businessDetails, setBusinessDetails] = useState({
    name: "",
    logo: ""
  });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string>("");

  useEffect(() => {
    const loadData = async () => {
      // Nu reîncărca dacă avem deja grupuri
      if (groups.length > 0) {
        setLoading(false);
        return;
      }
      
      setLoading(true);
      try {
        await Promise.all([fetchGroups(), fetchParameters(), fetchSchedule(), fetchBusinessDetails()]);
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
      
      setTimeout(() => {
        const element = document.getElementById(`group-${location.state.highlight}`);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
    }
  }, [location, selectedLocationId]);

  useEffect(() => {
    if (activeTab === 0) {
      fetchGroups();
    }
  }, [activeTab]);

  useEffect(() => {
    if (location.state?.highlight) {
      setHighlightedId(location.state.highlight);
      setSearchTerm(location.state.searchTerm);
      
      if (location.state.targetPage !== undefined) {
        // Dacă ai paginare, adaugă logica aici
      }
      
      setTimeout(() => {
        const element = document.getElementById(`group-${location.state.highlight}`);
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
      localStorage.setItem(`user-${id}_settingsTab`, activeTab.toString());
    }
  }, [activeTab]);



  useEffect(() => {
    if (activeTab === 1) {
      fetchSchedule();
      fetchParameters();
      fetchBusinessDetails();
    }
  }, [activeTab]);

  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = (data: { type: string }) => {
      if (data.type === 'settings') {
        fetchGroups();
        fetchParameters();
        fetchSchedule();
      }
    };
    
    socket.on('refreshData', handleRefreshData);
    
    return () => {
      socket.off('refreshData', handleRefreshData);
    };
  }, [socket]);

  useEffect(() => {
    fetchGroups();
    fetchParameters();
    fetchBusinessDetails();
    fetchLocationDetails();
    fetchCashRegisterConfig();
  }, [selectedLocationId]);

  const fetchGroups = async () => {
    try {
      const response = await api.get("/groups");
      // Nu mai filtrăm grupul de administratori - îl afișăm dar cu restricții
      const groupsData = response.data.map((group: any) => {
        // Procesăm permisiunile pentru a le grupa după tip
        const vizualizarePermissions = group.groupPermissions
          .filter((gp: any) => gp.permission.permissionType.name === 'Vizualizare')
          .map((gp: any) => gp.permission);
          
        const manipularePermissions = group.groupPermissions
          .filter((gp: any) => gp.permission.permissionType.name === 'Manipulare')
          .map((gp: any) => gp.permission);
        
        // Procesăm utilizatorii pentru a avea fullName
        const usersWithFullName = group.users.map((user: any) => ({
          ...user,
          fullName: `${user.employee.firstName} ${user.employee.lastName}`
        }));

        return {
          ...group,
          permissions: {
            vizualizare: vizualizarePermissions,
            manipulare: manipularePermissions
          },
          users: usersWithFullName
        };
      });
      
      setGroups(groupsData);
    } catch {
      // Handle error silently
    }
  };

  const fetchParameters = async () => {
    try {
      const response = await api.get("/business");
      setParameters(response.data);
    } catch {
      // Handle error silently
    }
  };

    const fetchSchedule = async () => {
    try {
      const response = await api.get("/schedule");
      const data = response.data;
      
      // Procesăm datele pentru zile reduse și închise
      if (data) {
        
        // Convertim yearlyClosedDays în formatul nostru intern
        const yearlyClosedDays = Array.isArray(data.yearlyClosedDays) 
          ? data.yearlyClosedDays
              .filter((date: any) => date && date.date && typeof date.date === 'string')
              .map((date: any) => ({
                date: date.date,
                description: date.description || 'Salon închis'
              }))
          : [];

        // Convertim yearlyReducedDays în formatul nostru intern
        const yearlyReducedDays = Array.isArray(data.yearlyReducedDays) 
          ? data.yearlyReducedDays
              .filter((day: any) => day && day.date && typeof day.date === 'string')
              .map((day: any) => ({
                date: day.date,
                start: day.start || '10:00',
                end: day.end || '18:00',
                description: day.description || 'Program redus'
              }))
          : [];
            
        // Nu mai procesăm workSchedule - nu mai este necesar

        
        setSchedule({
          workSchedule: {}, // Nu mai folosim programul săptămânal
          yearlyReducedDays: yearlyReducedDays,
          yearlyClosedDays: yearlyClosedDays
        });
      }
    } catch {
      // Handle error silently
    }
  };

  // Detalii locație functions
  const fetchLocationDetails = async () => {
    if (!selectedLocationId) return;
    
    try {
      setLoadingLocationDetails(true);
      const response = await api.get(`/locations/${selectedLocationId}`);
      const location = response.data;
      
      setLocationDetails({
        name: location.name || "",
        address: location.address || "",
        city: location.city || "",
        email: location.email || "",
        phone: location.phone || ""
      });
    } catch (error) {
      console.error("Eroare la încărcarea detaliilor locației:", error);
    } finally {
      setLoadingLocationDetails(false);
    }
  };


  const handleLocationDetailsChange = (field: string, value: string) => {
    setLocationDetails(prev => ({
      ...prev,
      [field]: value
    }));
  };

  // Detalii business functions
  const fetchBusinessDetails = async () => {
    try {
      const response = await api.get("/business");
      const business = response.data;
      
      setBusinessDetails({
        name: business.name || "",
        logo: business.logo || ""
      });
      
      // Setăm preview-ul dacă există logo
      if (business.logo && business.logo.trim() !== "") {
        setLogoPreview(business.logo);
      } else {
        setLogoPreview("");
      }
    } catch (error) {
      console.error("Eroare la încărcarea detaliilor business-ului:", error);
    }
  };

  const handleBusinessDetailsChange = (field: string, value: string) => {
    setBusinessDetails(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleLogoFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Verificăm dacă este o imagine
      if (file.type.startsWith('image/')) {
        // Verificăm dimensiunea fișierului (max 2MB)
        if (file.size > 2 * 1024 * 1024) {
          Swal.fire({
            title: 'Eroare!',
            text: 'Te rugăm să selectezi o imagine mai mică de 2MB.',
            icon: 'error',
            confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
            confirmButtonText: 'Închide',
            width: window.innerWidth < 768 ? '90%' : '500px',
            background: darkMode ? '#333333' : '#fff',
            color: darkMode ? '#fff' : 'inherit',
          });
          return;
        }

        setLogoFile(file);
        
        // Creăm preview-ul
        const reader = new FileReader();
        reader.onload = (e) => {
          setLogoPreview(e.target?.result as string);
        };
        reader.readAsDataURL(file);
      } else {
        Swal.fire({
          title: 'Eroare!',
          text: 'Te rugăm să selectezi un fișier imagine valid.',
          icon: 'error',
          confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
          confirmButtonText: 'Închide',
          width: window.innerWidth < 768 ? '90%' : '500px',
          background: darkMode ? '#333333' : '#fff',
          color: darkMode ? '#fff' : 'inherit',
        });
      }
    }
  };

  const removeLogo = () => {
    setLogoFile(null);
    setLogoPreview("");
    setBusinessDetails(prev => ({
      ...prev,
      logo: ""
    }));
  };

  const compressImage = (file: File, maxWidth: number = 300, quality: number = 0.8): Promise<string> => {
    return new Promise((resolve, reject) => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = new Image();
      
      img.onload = () => {
        // Calculăm noile dimensiuni
        let { width, height } = img;
        if (width > maxWidth) {
          height = (height * maxWidth) / width;
          width = maxWidth;
        }
        
        canvas.width = width;
        canvas.height = height;
        
        // Desenăm imaginea redimensionată
        ctx?.drawImage(img, 0, 0, width, height);
        
        // Convertim la base64 cu calitate redusă
        const compressedBase64 = canvas.toDataURL('image/jpeg', quality);
        resolve(compressedBase64);
      };
      
      img.onerror = (error) => {
        reject(error);
      };
      
      img.src = URL.createObjectURL(file);
    });
  };

  // Casa de marcat functions
  const fetchCashRegisterConfig = async () => {
    if (!selectedLocationId) return;
    
    try {
      setLoadingCashRegister(true);
      const response = await api.get(`/locations/${selectedLocationId}`);
      const location = response.data;
      
      setCashRegisterConfig({
        cashRegisterEnabled: location.cashRegisterEnabled || false,
        cashRegisterProvider: location.cashRegisterProvider || "",
        cashRegisterUrl: location.cashRegisterUrl || "",
        cashRegisterApiKey: location.cashRegisterApiKey || "",
        cashRegisterStoreId: location.cashRegisterStoreId || ""
      });
    } catch (error) {
      console.error("Eroare la încărcarea configurației casei de marcat:", error);
    } finally {
      setLoadingCashRegister(false);
    }
  };

  // Validare câmpuri casă de marcat
  const getMissingCashRegisterFields = (): string[] => {
    const missing: string[] = [];

    const providerValid = !!cashRegisterConfig.cashRegisterProvider &&
      cashRegisterProviders.some(p => p.id === cashRegisterConfig.cashRegisterProvider);

    if (!providerValid) missing.push('Furnizor');
    if (!cashRegisterConfig.cashRegisterUrl || cashRegisterConfig.cashRegisterUrl.trim() === '') missing.push('URL');
    if (!cashRegisterConfig.cashRegisterApiKey || cashRegisterConfig.cashRegisterApiKey.trim() === '') missing.push('Cheie API');
    if (!cashRegisterConfig.cashRegisterStoreId || cashRegisterConfig.cashRegisterStoreId.trim() === '') missing.push('ID Locație');

    return missing;
  };

  const saveCashRegisterConfiguration = async () => {
    if (!selectedLocationId) return;

    // Validare dacă casa de marcat este activată
    if (cashRegisterConfig.cashRegisterEnabled) {
      const missingFields = getMissingCashRegisterFields();
      if (missingFields.length > 0) {
        const fieldText = missingFields.length === 1 ? 'câmpul obligatoriu' : 'câmpurile obligatorii';
        Swal.fire({
          title: 'Atenție!',
          text: `Completați ${fieldText}: ${missingFields.join(', ')}.`,
          icon: 'warning',
          confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
          confirmButtonText: 'Închide',
          width: window.innerWidth < 768 ? '90%' : '500px',
          background: darkMode ? '#333333' : '#fff',
          color: darkMode ? '#fff' : 'inherit',
        });
        return;
      }
    }

    try {
      setSavingCashRegister(true);
      
      // Un singur request pentru toate setările locației
      await api.put(`/locations/${selectedLocationId}/details-and-schedule`, {
        ...locationDetails,
        ...cashRegisterConfig,
        yearlyReducedDays: schedule.yearlyReducedDays,
        yearlyClosedDays: schedule.yearlyClosedDays
      });

      Swal.fire({
        title: 'Succes!',
        text: 'Setările locației au fost actualizate cu succes!',
        icon: 'success',
        confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
        confirmButtonText: 'Închide',
        width: window.innerWidth < 768 ? '90%' : '500px',
        background: darkMode ? '#333333' : '#fff',
        color: darkMode ? '#fff' : 'inherit',
      });
    } catch (error) {
      console.error("Eroare la salvarea configurației:", error);
      Swal.fire({
        title: 'Eroare!',
        text: 'Nu s-au putut salva setările locației.',
        icon: 'error',
        confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
        confirmButtonText: 'Închide',
        width: window.innerWidth < 768 ? '90%' : '500px',
        background: darkMode ? '#333333' : '#fff',
        color: darkMode ? '#fff' : 'inherit',
      });
    } finally {
      setSavingCashRegister(false);
    }
  };

  const testCashRegisterConnection = async () => {
    if (!selectedLocationId) return;
    
    // Validare granulară identică cu salvarea
    if (cashRegisterConfig.cashRegisterEnabled) {
      const missingFields = getMissingCashRegisterFields();
      if (missingFields.length > 0) {
        const fieldText = missingFields.length === 1 ? 'câmpul obligatoriu' : 'câmpurile obligatorii';
        Swal.fire({
          title: 'Atenție!',
          text: `Completați ${fieldText}: ${missingFields.join(', ')}.`,
          icon: 'warning',
          confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
          confirmButtonText: 'Închide',
          width: window.innerWidth < 768 ? '90%' : '500px',
          background: darkMode ? '#333333' : '#fff',
          color: darkMode ? '#fff' : 'inherit',
        });
        return;
      }
    }
    
    try {
      setTestingCashRegister(true);
      
      const response = await api.post(`/locations/${selectedLocationId}/cash-register/test`);

      if (response.data.online) {
        Swal.fire({
          title: 'Succes!',
          text: response.data.message,
          icon: 'success',
          confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
          confirmButtonText: 'Închide',
          width: window.innerWidth < 768 ? '90%' : '500px',
          background: darkMode ? '#333333' : '#fff',
          color: darkMode ? '#fff' : 'inherit',
        });
      } else {
        Swal.fire({
          title: 'Atenție!',
          text: response.data.message || "Nu se poate conecta la casa de marcat",
          icon: 'warning',
          confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
          confirmButtonText: 'Închide',
          width: window.innerWidth < 768 ? '90%' : '500px',
          background: darkMode ? '#333333' : '#fff',
          color: darkMode ? '#fff' : 'inherit',
        });
      }
    } catch (error: any) {
      console.error("Eroare la testarea conexiunii:", error);
      Swal.fire({
        title: 'Eroare!',
        text: error.response?.data?.message || "Nu s-a putut testa conexiunea cu casa de marcat",
        icon: 'error',
        confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
        confirmButtonText: 'Închide',
        width: window.innerWidth < 768 ? '90%' : '500px',
        background: darkMode ? '#333333' : '#fff',
        color: darkMode ? '#fff' : 'inherit',
      });
    } finally {
      setTestingCashRegister(false);
    }
  };

  const handleCashRegisterConfigChange = (field: string, value: any) => {
    setCashRegisterConfig(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);
  };

  const handleDelete = (id: number) => {
    if (isDeleting) return;
    
    // Verificăm dacă este grupul Administratori
    const group = groups.find((g: any) => g.id === id);
    if (group && (group.name.toLowerCase() === 'administratori' || group.name.toLowerCase() === 'admin')) {
      Swal.fire({
        title: 'Acțiune nepermisă!',
        text: 'Grupul Administratori nu poate fi șters din motive de securitate.',
        icon: 'error',
        confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
        confirmButtonText: 'Înțeleg',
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
    
    Swal.fire({
      title: 'Ești sigur că vrei să ștergi grupul?',
      text: "Această acțiune nu poate fi anulată!",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
      cancelButtonColor: '#d33',
      confirmButtonText: 'Da, șterge-l!',
      cancelButtonText: 'Renunță',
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
        api.delete(`/groups/${id}`)
          .then(() => {
            // Notificăm alte tab-uri despre ștergerea grupului
            notifyDataChange('settings', id.toString(), 'delete');
            
            fetchGroups();
            setIsDeleting(false);
            Swal.fire({
              title: 'Grup șters!',
              text: 'Grupul a fost șters cu succes!',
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
              text: 'A apărut o problemă la ștergerea grupului.',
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

  const handleParameterChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    
    // Toate câmpurile sunt numere
    setParameters(prev => ({
      ...prev,
      [name]: value === '' ? '' : parseInt(value)
    }));
  };

  const handleNotificationChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, checked } = event.target;
    setParameters(prev => ({
      ...prev,
      [name]: checked
    }));
  };

  const handleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    const numValue = parseInt(value) || 0;
    
    setParameters(prev => ({
      ...prev,
      [name]: numValue < 1 ? 1 : numValue
    }));
  };

  const handleSaveBusiness = async () => {
    try {
      if (isSavingSchedule || isSavingParameters) return;
      
      setIsSavingSchedule(true);
      setIsSavingParameters(true);
    
    // Verificăm dacă pragurile sunt în ordine crescătoare
    if (parameters.bronzeToSilver >= parameters.silverToGold || 
        parameters.silverToGold >= parameters.goldToPremium) {
        
            Swal.fire({
              title: 'Atenție!',
              text: 'Pragurile pentru media lunară trebuie să fie în ordine crescătoare: Bronze < Silver < Gold < Premium',
              icon: 'warning',
              confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
              confirmButtonText: 'Închide',
              width: window.innerWidth < 768 ? '90%' : '500px',
              background: darkMode ? '#333333' : '#fff',
              color: darkMode ? '#fff' : 'inherit',
            });
        setIsSavingParameters(false);
        setIsSavingSchedule(false);
        return;
      }

      // Pregătim logo-ul pentru salvare
      let logoToSave = businessDetails.logo;
      if (logoFile) {
        // Comprimăm imaginea pentru a reduce mărimea
        logoToSave = await compressImage(logoFile, 300, 0.7);
      }

      const requestData = {
        ...businessDetails,
        ...parameters,
        logo: logoToSave // Logo-ul trebuie să vină după spread pentru a suprascrie businessDetails.logo
      };

      // Request doar pentru setările business (fără schedule)
      await api.put('/business', requestData);

      // Actualizăm starea locală după salvare
      setBusinessDetails(prev => ({
        ...prev,
        logo: logoToSave
      }));
      
      // Actualizăm preview-ul logo-ului
      setLogoPreview(logoToSave);
      
      // Resetăm logoFile pentru că s-a salvat
      setLogoFile(null);
      
      // Reîncărcăm detaliile business-ului pentru a ne asigura că totul este sincronizat
      await fetchBusinessDetails();

      // Afișez un singur SweetAlert pentru toate setările
            Swal.fire({
              title: 'Succes!',
              text: 'Setările business-ului au fost actualizate cu succes!',
              icon: 'success',
              confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
              confirmButtonText: 'Închide',
              width: window.innerWidth < 768 ? '90%' : '500px',
              background: darkMode ? '#333333' : '#fff',
              color: darkMode ? '#fff' : 'inherit',
            });

    } catch (error) {
      console.error('Eroare la salvarea business:', error);
          Swal.fire({
            title: 'Eroare!',
            text: 'A apărut o eroare la salvarea setărilor business.',
            icon: 'error',
            confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
            confirmButtonText: 'Închide',
            width: window.innerWidth < 768 ? '90%' : '500px',
            background: darkMode ? '#333333' : '#fff',
            color: darkMode ? '#fff' : 'inherit',
          });
    } finally {
          setIsSavingSchedule(false);
      setIsSavingParameters(false);
    }
  };

  const handleAddReducedDay = () => {
    if (!newReducedDate || !newReducedStartTime || !newReducedEndTime) {
      Swal.fire({
        title: 'Eroare!',
        text: 'Selectați data, ora de deschidere și ora de închidere pentru a adăuga o zi cu program redus.',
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
      return;
    }
    
    // Formatăm data pentru a păstra doar luna și ziua (MM-dd)
    const formattedDate = format(newReducedDate, 'MM-dd');
    const formattedStartTime = format(newReducedStartTime, 'HH:mm');
    const formattedEndTime = format(newReducedEndTime, 'HH:mm');
    
    const newReducedDay: ReducedDaySchedule = {
      date: formattedDate,
      start: formattedStartTime,
      end: formattedEndTime,
      description: newReducedDescription.trim() || `Program redus`
    };

    setSchedule(prev => ({
      ...prev,
      yearlyReducedDays: [...prev.yearlyReducedDays, newReducedDay]
    }));

    // Resetăm câmpurile
    setNewReducedDate(null);
    setNewReducedStartTime(null);
    setNewReducedEndTime(null);
    setNewReducedDescription("");
  };

  const handleAddClosedDate = () => {
    if (!newClosedDate) {
      Swal.fire({
        title: 'Eroare!',
        text: 'Selectați o dată pentru a adăuga o zi închisă.',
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
      return;
    }

    // Formatăm data pentru a păstra doar luna și ziua (MM-dd)
    const formattedDate = format(newClosedDate, 'MM-dd');
    
    const newDate: ClosedDay = {
      date: formattedDate,
      description: newClosedDateDescription.trim() || `Salon închis`
    };

    setSchedule(prev => ({
      ...prev,
      yearlyClosedDays: [...prev.yearlyClosedDays, newDate]
    }));

    // Resetăm câmpurile
    setNewClosedDate(null);
    setNewClosedDateDescription("");
  };

  const handleRemoveReducedDay = (date: string) => {
    setSchedule(prev => ({
      ...prev,
      yearlyReducedDays: prev.yearlyReducedDays.filter(day => day.date !== date)
    }));
  };

  const handleRemoveClosedDate = (date: string) => {
    setSchedule(prev => ({
      ...prev,
      yearlyClosedDays: prev.yearlyClosedDays.filter(closedDate => closedDate.date !== date)
    }));
  };

  // Toate operațiunile sunt permise pentru administratori (verificarea se face la nivel de rută)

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
    <>
      <GlobalStyles
        styles={{
          // Stiluri pentru SweetAlert pe mobile
          '@media (max-width: 768px)': {
            '.swal-mobile-popup': {
              fontSize: '14px !important',
              padding: '1rem !important',
            },
            '.swal-mobile-title': {
              fontSize: '1.2rem !important',
              marginBottom: '0.5rem !important',
            },
            '.swal-mobile-text': {
              fontSize: '0.9rem !important',
              lineHeight: '1.4 !important',
            },
            '.swal-mobile-button': {
              fontSize: '0.85rem !important',
              padding: '0.4rem 1rem !important',
              margin: '0.25rem !important',
            },
            '.swal-mobile-cancel-button': {
              fontSize: '0.85rem !important',
              padding: '0.4rem 1rem !important',
              margin: '0.25rem !important',
            },
            '.swal2-icon': {
              width: '4rem !important',
              height: '4rem !important',
              margin: '1rem auto 0.5rem !important',
            },
            '.swal2-html-container': {
              margin: '0.5rem 0 !important',
            },
          },
          // Dark mode support pentru DatePicker/TimePicker
          ...(darkMode && {
            '.MuiDateCalendar-root, .MuiPickersLayout-root': {
              backgroundColor: '#333333 !important',
              color: 'white !important',
            },
                         '.MuiPickersDay-root': {
               color: 'white !important',
               '&:hover': {
                 backgroundColor: '#3b82f6 !important',
               },
               '&.Mui-selected': {
                 backgroundColor: '#3b82f6 !important',
               },
                               '&.Mui-disabled': {
                  color: '#666666 !important',
                  backgroundColor: 'transparent !important',
                  border: 'none !important',
                  outline: 'none !important',
                  boxShadow: 'none !important',
                  borderRadius: '0 !important',
                },
             },
            '.MuiPickersCalendarHeader-label': {
              color: 'white !important',
            },
            '.MuiPickersCalendarHeader-root .MuiIconButton-root': {
              color: 'white !important',
            },
            '.MuiTimeClock-root': {
              backgroundColor: '#333333 !important',
            },
            '.MuiClock-root': {
              backgroundColor: '#333333 !important',
            },
            '.MuiClockNumber-root': {
              color: 'white !important',
              '&.Mui-selected': {
                backgroundColor: '#3b82f6 !important',
              },
            },
            '.MuiClockPointer-root': {
              backgroundColor: '#3b82f6 !important',
            },
            '.MuiClockPointer-thumb': {
              backgroundColor: '#3b82f6 !important',
              borderColor: '#3b82f6 !important',
            },
            '.MuiPickersArrowSwitcher-root .MuiIconButton-root': {
              color: 'white !important',
            },
            '.MuiDayCalendar-weekDayLabel': {
              color: 'white !important',
            },
            '.MuiPickersYear-yearButton': {
              color: 'white !important',
              '&:hover': {
                backgroundColor: '#3b82f6 !important',
              },
              '&.Mui-selected': {
                backgroundColor: '#3b82f6 !important',
              },
            },
            '.MuiPickersMonth-monthButton': {
              color: 'white !important',
              '&:hover': {
                backgroundColor: '#3b82f6 !important',
              },
              '&.Mui-selected': {
                backgroundColor: '#3b82f6 !important',
              },
            },
          }),
        }}
      />
      <Box p={{ xs: 1, sm: 3 }}>
      <Box display="flex" flexDirection="row" justifyContent="space-between" alignItems="center" mb={2} gap={{ xs: 1, sm: 0 }}>
        <Tabs
          value={activeTab}
          onChange={handleTabChange}
          variant="scrollable"
          scrollButtons="auto"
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
          <Tab 
            label="Permisiuni" 
            sx={{ textTransform: 'none' }}
          />
          <Tab 
            label="Business" 
            sx={{ textTransform: 'none' }}
          />
          <Tab 
            label="Locație" 
            sx={{ textTransform: 'none' }}
          />
        </Tabs>

        <Box display={{ xs: 'flex', sm: 'block' }} justifyContent={{ xs: 'flex-end', sm: 'flex-end' }}>
          {activeTab === 0 && (
            <Button
              variant="contained"
              color="primary"
              endIcon={<AddIcon />}
              sx={{ 
                background: darkMode ? "#3b82f6" : "#1a1a66", 
                "&:hover": { background: darkMode ? "#60a5fa" : "#333399" }, 
                textTransform: 'none',
                fontSize: { xs: '0.75rem', sm: '0.875rem' }
              }}
              onClick={() => navigate("/settings/add-group")}
            >
              Adaugă Grup
            </Button>
          )}

          {activeTab === 1 && (
            <Button
              variant="contained"
              color="primary"
              startIcon={<Save />}
              onClick={handleSaveBusiness}
              disabled={isSavingSchedule || isSavingParameters}
              sx={{ 
                background: darkMode ? "#3b82f6" : "#1a1a66", 
                "&:hover": { background: darkMode ? "#60a5fa" : "#333399" },
                "&:disabled": {
                  background: darkMode ? "#444" : "#ccc",
                  color: darkMode ? "#888" : "#666",
                },
                textTransform: 'none',
                fontSize: { xs: '0.75rem', sm: '0.875rem' }
              }}
            >
              {(isSavingSchedule || isSavingParameters) ? 'Se salvează...' : 'Salvează'}
            </Button>
          )}

          {activeTab === 2 && (
            <Button
              variant="contained"
              color="primary"
              startIcon={<Save />}
              onClick={saveCashRegisterConfiguration}
              disabled={savingCashRegister}
              sx={{ 
                background: darkMode ? "#3b82f6" : "#1a1a66", 
                "&:hover": { background: darkMode ? "#60a5fa" : "#333399" },
                "&:disabled": {
                  background: darkMode ? "#444" : "#ccc",
                  color: darkMode ? "#888" : "#666",
                },
                textTransform: 'none',
                fontSize: { xs: '0.75rem', sm: '0.875rem' }
              }}
            >
              {savingCashRegister ? 'Se salvează...' : 'Salvează'}
            </Button>
          )}
        </Box>
      </Box>

      {activeTab === 0 && (
        <Box>
          {groups.length === 0 ? (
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
              Momentan nu există grupuri definite.
            </Alert>
          ) : (
            <Box display="flex" flexWrap="wrap" gap={2}>
              {groups.map((group: any) => (
                <Card 
                  key={group.id}
                  id={`group-${group.id}`}
                  component={Paper} 
                  sx={{ 
                    boxShadow: 3,
                    width: { xs: '100%', sm: 'calc(50% - 8px)' },
                    backgroundColor: group.id === highlightedId ? 
                      (darkMode ? '#333333' : '#fff9c4') : 
                      (darkMode ? '#1e1e1e' : 'fff'),
                    color: darkMode ? '#fff' : '000',
                    transition: 'background-color 0.3s',
                    borderRadius: 4
                  }}
                >
                  <CardContent>
                    <Box display="flex" justifyContent="space-between" alignItems="flex-start">
                      <Box width="100%">
                        <Box display="flex" alignItems="center" mb={1}>
                          <Typography variant="h6" fontWeight="bold" sx={{ 
                            color: darkMode ? '#fff' : '000',
                            fontSize: { xs: '1rem', sm: '1.25rem' }
                          }}>
                            {highlightText(group.name)}
                          </Typography>
                          {/* Afișăm butoanele doar dacă NU este grupul Administratori */}
                          {group.name.toLowerCase() !== 'administratori' && group.name.toLowerCase() !== 'admin' && (
                            <Box ml={2} display="flex">
                              <IconButton 
                                size="small" 
                                onClick={() => navigate(`/settings/edit-group/${group.id}`)}
                                sx={{ padding: '4px' }}
                              >
                                <EditIcon sx={{ 
                                  color: darkMode ? "#3b82f6" : "#1a1a66", 
                                  "&:hover": { color: darkMode ? "#60a5fa" : "#4a4a99" },
                                  fontSize: '1.2rem'
                                }}/>
                              </IconButton>
                              <IconButton 
                                size="small" 
                                onClick={() => handleDelete(group.id)}
                                sx={{ padding: '4px' }}
                              >
                                <DeleteIcon sx={{ 
                                  color: darkMode ? "#3b82f6" : "#1a1a66", 
                                  "&:hover": { color: darkMode ? "#60a5fa" : "#4a4a99" },
                                  fontSize: '1.2rem'
                                }}/>
                              </IconButton>
                            </Box>
                          )}
                        </Box>
                        
                        <Box mt={2}>
                          <Typography variant="subtitle1" fontWeight="bold" sx={{ 
                            color: darkMode ? '#fff' : '#000',
                            fontSize: { xs: '0.9rem', sm: '1rem' }
                          }}>
                            Permisiuni de Vizualizare
                          </Typography>
                          {group.permissions?.vizualizare?.length > 0 ? (
                            <Box display="flex" flexWrap="wrap" gap={1} mt={1}>
                              {group.permissions?.vizualizare?.map((permission: any) => (
                                <Chip 
                                  key={permission.id} 
                                  label={permission.name} 
                                  size="small"
                                  sx={{ 
                                    backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                                    color: darkMode ? '#fff' : '#fff',
                                    fontSize: { xs: '0.7rem', sm: '0.8rem' }
                                  }}
                                />
                              ))}
                            </Box>
                          ) : (
                            <Typography variant="body2" sx={{ 
                              color: darkMode ? '#aaa' : '#666',
                              fontSize: { xs: '0.75rem', sm: '0.875rem' }
                            }}>
                              Nicio permisiune de vizualizare
                            </Typography>
                          )}
                        </Box>
                        
                        <Box mt={2}>
                          <Typography variant="subtitle1" fontWeight="bold" sx={{ 
                            color: darkMode ? '#fff' : '#000',
                            fontSize: { xs: '0.9rem', sm: '1rem' }
                          }}>
                            Permisiuni de Manipulare
                          </Typography>
                          {group.permissions?.manipulare?.length > 0 ? (
                            <Box display="flex" flexWrap="wrap" gap={1} mt={1}>
                              {group.permissions?.manipulare?.map((permission: any) => (
                                <Chip 
                                  key={permission.id} 
                                  label={permission.name} 
                                  size="small"
                                  sx={{ 
                                    backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                                    color: darkMode ? '#fff' : '#fff',
                                    fontSize: { xs: '0.7rem', sm: '0.8rem' }
                                  }}
                                />
                              ))}
                            </Box>
                          ) : (
                            <Typography variant="body2" sx={{ 
                              color: darkMode ? '#aaa' : '#666',
                              fontSize: { xs: '0.75rem', sm: '0.875rem' }
                            }}>
                              Nicio permisiune de manipulare
                            </Typography>
                          )}
                        </Box>
                        
                        <Box mt={2}>
                          <Typography variant="subtitle1" fontWeight="bold" sx={{ 
                            color: darkMode ? '#fff' : '#000',
                            fontSize: { xs: '0.9rem', sm: '1rem' }
                          }}>
                            Utilizatori
                          </Typography>
                          {group.users?.length > 0 ? (
                            <Box display="flex" flexWrap="wrap" gap={1} mt={1}>
                              {group.users?.map((user: any) => (
                                <Chip 
                                  key={user.id} 
                                  label={user.fullName} 
                                  size="small"
                                  sx={{ 
                                    backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                                    color: darkMode ? '#fff' : '#fff',
                                    fontSize: { xs: '0.7rem', sm: '0.8rem' }
                                  }}
                                />
                              ))}
                            </Box>
                          ) : (
                            <Typography variant="body2" sx={{ 
                              color: darkMode ? '#aaa' : '#666',
                              fontSize: { xs: '0.75rem', sm: '0.875rem' }
                            }}>
                              Niciun utilizator asociat
                            </Typography>
                          )}
                        </Box>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>
              ))}
            </Box>
          )}
        </Box>
      )}

      {activeTab === 1 && (
        <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={ro}>
          <Box p={{ xs: 2, md: 0 }} width="100%">
            {/* Secțiunea Detalii Business */}
            <Typography
              variant="subtitle1"
              sx={{
                color: darkMode ? '#fff' : '#000',
                fontSize: { xs: '1rem', md: '1.1rem' },
                fontWeight: 'bold',
                mb: 3,
                textAlign: 'center'
              }}
            >
              Detalii Business
            </Typography>

            <Box mb={6}>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    label="Nume Business"
                    value={businessDetails.name}
                    onChange={(e) => handleBusinessDetailsChange('name', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                          borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                        },
                        '&:hover fieldset': {
                          borderColor: darkMode ? '#60a5fa' : '#333399'
                        },
                        '&.Mui-focused fieldset': {
                          borderColor: darkMode ? '#60a5fa' : '#333399'
                        }
                      },
                      '& .MuiInputLabel-root': {
                        color: darkMode ? '#fff' : 'inherit',
                        '&.Mui-focused': {
                          color: darkMode ? '#60a5fa' : '#333399'
                        }
                      },
                      '& .MuiOutlinedInput-input': {
                        color: darkMode ? '#fff' : 'inherit'
                      }
                    }}
                  />
                </Grid>

                <Grid item xs={12} sm={6}>
                  <Box>
                    <input
                      accept="image/*"
                      style={{ display: 'none' }}
                      id="logo-file-input"
                      type="file"
                      onChange={handleLogoFileChange}
                    />
                    <label htmlFor="logo-file-input">
                      <Button
                        variant="outlined"
                        component="span"
                        fullWidth
                        sx={{
                          height: '56px',
                          borderColor: darkMode ? '#3b82f6' : '#1a1a66',
                          color: 'white',
                          textTransform: 'capitalize',
                          '&:hover': {
                            borderColor: darkMode ? '#60a5fa' : '#333399',
                            backgroundColor: darkMode ? 'rgba(102, 102, 204, 0.1)' : 'rgba(26, 26, 102, 0.1)'
                          }
                        }}
                      >
                        {(logoFile || businessDetails.logo || logoPreview) ? 'schimbă logo' : 'selectează logo'}
                      </Button>
                    </label>
                  </Box>
                </Grid>
              </Grid>

              {/* Previzualizare logo */}
              {(logoPreview || businessDetails.logo) && (
                <Box mt={3} display="flex" flexDirection="column" alignItems="center">
                  <Box
                    sx={{
                      width: 120,
                      height: 120,
                      border: `2px dashed ${darkMode ? '#3b82f6' : '#1a1a66'}`,
                      borderRadius: 2,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      backgroundColor: darkMode ? '#1e1e1e' : '#f5f5f5',
                      position: 'relative'
                    }}
                  >
                    <img
                      src={logoPreview || businessDetails.logo}
                      alt="Logo Business"
                      style={{
                        maxWidth: '100%',
                        maxHeight: '100%',
                        objectFit: 'contain'
                      }}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                    <IconButton
                      size="small"
                      onClick={removeLogo}
                      sx={{
                        position: 'absolute',
                        top: 4,
                        right: 4,
                        backgroundColor: 'rgba(0,0,0,0.5)',
                        color: 'white',
                        '&:hover': {
                          backgroundColor: 'rgba(0,0,0,0.7)'
                        }
                      }}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Box>
                </Box>
              )}
            </Box>

             {/* Secțiunea Praguri Clienți */}
             <Box>
               <Typography 
                 variant="subtitle1"
                 fontWeight="bold"
                 sx={{ 
                   mb: { xs: 2, md: 3 },
                   color: darkMode ? '#fff' : '#000',
                   fontSize: { xs: '1rem', md: '1.1rem' },
                   textAlign: 'center'
                 }}
               >
                 Praguri Clienți (Media Lunară)
               </Typography>
              <Box 
                display="flex" 
                flexDirection={{ xs: 'column', md: 'row' }} 
                gap={{ xs: 2, md: 2 }} 
                mb={4}
              >
                <Box flex="1">
                  <TextField
                    fullWidth
                    required
                    label="Bronze → Silver (lei)"
                    name="bronzeToSilver"
                    type="number"
                    value={parameters.bronzeToSilver}
                    onChange={handleParameterChange}
                    onBlur={handleBlur}
                    sx={{
                      width: '100%',
                      '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                          borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                        },
                        '&:hover fieldset': {
                          borderColor: darkMode ? '#60a5fa' : '#333399'
                        },
                        '&.Mui-focused fieldset': {
                          borderColor: darkMode ? '#60a5fa' : '#333399'
                        }
                      },
                      '& .MuiInputLabel-root': {
                        color: darkMode ? '#fff' : 'inherit',
                        '&.Mui-focused': {
                          color: darkMode ? '#60a5fa' : '#333399'
                        }
                      },
                      '& .MuiOutlinedInput-input': {
                        color: darkMode ? '#fff' : 'inherit'
                      }
                    }}
                  />
                </Box>
                <Box flex="1">
                  <TextField
                    fullWidth
                    required
                    label="Silver → Gold (lei)"
                    name="silverToGold"
                    type="number"
                    value={parameters.silverToGold}
                    onChange={handleParameterChange}
                    onBlur={handleBlur}
                    sx={{
                      width: '100%',
                      '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                          borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                        },
                        '&:hover fieldset': {
                          borderColor: darkMode ? '#60a5fa' : '#333399'
                        },
                        '&.Mui-focused fieldset': {
                          borderColor: darkMode ? '#60a5fa' : '#333399'
                        }
                      },
                      '& .MuiInputLabel-root': {
                        color: darkMode ? '#fff' : 'inherit',
                        '&.Mui-focused': {
                          color: darkMode ? '#60a5fa' : '#333399'
                        }
                      },
                      '& .MuiOutlinedInput-input': {
                        color: darkMode ? '#fff' : 'inherit'
                      }
                    }}
                  />
                </Box>
                <Box flex="1">
                  <TextField
                    fullWidth
                    required
                    label="Gold → Premium (lei)"
                    name="goldToPremium"
                    type="number"
                    value={parameters.goldToPremium}
                    onChange={handleParameterChange}
                    onBlur={handleBlur}
                    sx={{
                      width: '100%',
                      '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                          borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                        },
                        '&:hover fieldset': {
                          borderColor: darkMode ? '#60a5fa' : '#333399'
                        },
                        '&.Mui-focused fieldset': {
                          borderColor: darkMode ? '#60a5fa' : '#333399'
                        }
                      },
                      '& .MuiInputLabel-root': {
                        color: darkMode ? '#fff' : 'inherit',
                        '&.Mui-focused': {
                          color: darkMode ? '#60a5fa' : '#333399'
                        }
                      },
                      '& .MuiOutlinedInput-input': {
                        color: darkMode ? '#fff' : 'inherit'
                      }
                    }}
                  />
                </Box>
              </Box>

              {/* Secțiunea Notificări */}
              <Typography 
                variant="subtitle1"
                fontWeight="bold"
                sx={{ 
                  mb: { xs: 2, md: 3 },
                  mt: 4,
                  color: darkMode ? '#fff' : '#000',
                  fontSize: { xs: '1rem', md: '1.1rem' },
                  textAlign: 'center'
                }}
              >
                Notificări
              </Typography>
              <Box 
                display="flex" 
                flexDirection={{ xs: 'column', md: 'row' }} 
                gap={{ xs: 2, md: 2 }} 
                mb={4}
              >
                <Box flex={{ xs: '1 1 100%', md: '1 1 48%' }}>
                  <TextField
                    fullWidth
                    required
                    label="Notificare Programare (min.)"
                    name="notificationTimeAppointment"
                    type="number"
                    value={parameters.notificationTimeAppointment}
                    onChange={handleParameterChange}
                    onBlur={handleBlur}
                    sx={{
                      width: '100%',
                      '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                          borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                        },
                        '&:hover fieldset': {
                          borderColor: darkMode ? '#60a5fa' : '#333399'
                        },
                        '&.Mui-focused fieldset': {
                          borderColor: darkMode ? '#60a5fa' : '#333399'
                        }
                      },
                      '& .MuiInputLabel-root': {
                        color: darkMode ? '#fff' : 'inherit',
                        '&.Mui-focused': {
                          color: darkMode ? '#60a5fa' : '#333399'
                        }
                      },
                      '& .MuiOutlinedInput-input': {
                        color: darkMode ? '#fff' : 'inherit'
                      }
                    }}
                  />
                </Box>
                <Box flex={{ xs: '1 1 100%', md: '1 1 48%' }}>
                  <TextField
                    fullWidth
                    required
                    label="Prag Stoc Redus (buc.)"
                    name="notificationStockProduct"
                    type="number"
                    value={parameters.notificationStockProduct}
                    onChange={handleParameterChange}
                    onBlur={handleBlur}
                    sx={{
                      width: '100%',
                      '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                          borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                        },
                        '&:hover fieldset': {
                          borderColor: darkMode ? '#60a5fa' : '#333399'
                        },
                        '&.Mui-focused fieldset': {
                          borderColor: darkMode ? '#60a5fa' : '#333399'
                        }
                      },
                      '& .MuiInputLabel-root': {
                        color: darkMode ? '#fff' : 'inherit',
                        '&.Mui-focused': {
                          color: darkMode ? '#60a5fa' : '#333399'
                        }
                      },
                      '& .MuiOutlinedInput-input': {
                        color: darkMode ? '#fff' : 'inherit'
                      }
                    }}
                  />
                </Box>
              </Box>
            </Box>

            {/* Secțiunea TVA */}
            <Typography 
              variant="subtitle1"
              fontWeight="bold"
              sx={{ 
                mb: { xs: 2, md: 3 },
                mt: 4,
                color: darkMode ? '#fff' : '#000',
                fontSize: { xs: '1rem', md: '1.1rem' },
                textAlign: 'center'
              }}
            >
              TVA
            </Typography>
            <Box display="flex" justifyContent="center" mb={4}>
              <FormControlLabel
                control={
                  <Switch
                    checked={parameters.isVatPayer}
                    onChange={handleNotificationChange}
                    name="isVatPayer"
                    sx={{
                      '& .MuiSwitch-switchBase.Mui-checked': {
                        color: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                        backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                    }}
                  />
                }
                label={
                  <Typography sx={{ 
                    color: darkMode ? '#fff' : '#000',
                    fontSize: '0.9rem'
                  }}>
                    Plătitor TVA (19%)
                  </Typography>
                }
              />
            </Box>

            {/* Secțiunea SMS */}
            <Typography 
              variant="subtitle1"
              fontWeight="bold"
              sx={{ 
                mb: { xs: 2, md: 3 },
                mt: 4,
                color: darkMode ? '#fff' : '#000',
                fontSize: { xs: '1rem', md: '1.1rem' },
                textAlign: 'center'
              }}
            >
              SMS
            </Typography>
            <Box 
              display="flex" 
              flexDirection={{ xs: 'column', sm: 'row' }} 
              gap={{ xs: 1, sm: 2 }} 
              mb={4}
              flexWrap="wrap"
              justifyContent="center"
              alignItems={{ xs: 'center', sm: 'initial' }}
            >
              <FormControlLabel
                control={
                  <Switch
                    checked={parameters.smsConfirmationEnabled}
                    onChange={handleNotificationChange}
                    name="smsConfirmationEnabled"
                    sx={{
                      '& .MuiSwitch-switchBase.Mui-checked': {
                        color: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                        backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                    }}
                  />
                }
                label="Confirmare"
                sx={{ 
                  color: darkMode ? '#fff' : '#333',
                  '& .MuiFormControlLabel-label': {
                    fontSize: { xs: '0.8rem', md: '0.9rem' }
                  }
                }}
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={parameters.smsUpdateEnabled}
                    onChange={handleNotificationChange}
                    name="smsUpdateEnabled"
                    sx={{
                      '& .MuiSwitch-switchBase.Mui-checked': {
                        color: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                        backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                    }}
                  />
                }
                label="Editare"
                sx={{ 
                  color: darkMode ? '#fff' : '#333',
                  '& .MuiFormControlLabel-label': {
                    fontSize: { xs: '0.8rem', md: '0.9rem' }
                  }
                }}
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={parameters.smsReminderEnabled}
                    onChange={handleNotificationChange}
                    name="smsReminderEnabled"
                    sx={{
                      '& .MuiSwitch-switchBase.Mui-checked': {
                        color: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                        backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                    }}
                  />
                }
                label="Reminder"
                sx={{ 
                  color: darkMode ? '#fff' : '#333',
                  '& .MuiFormControlLabel-label': {
                    fontSize: { xs: '0.8rem', md: '0.9rem' }
                  }
                }}
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={parameters.smsCompletionEnabled}
                    onChange={handleNotificationChange}
                    name="smsCompletionEnabled"
                    sx={{
                      '& .MuiSwitch-switchBase.Mui-checked': {
                        color: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                        backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                    }}
                  />
                }
                label="Finalizare"
                sx={{ 
                  color: darkMode ? '#fff' : '#333',
                  '& .MuiFormControlLabel-label': {
                    fontSize: { xs: '0.8rem', md: '0.9rem' }
                  }
                }}
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={parameters.smsCancellationEnabled}
                    onChange={handleNotificationChange}
                    name="smsCancellationEnabled"
                    sx={{
                      '& .MuiSwitch-switchBase.Mui-checked': {
                        color: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                        backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                    }}
                  />
                }
                label="Anulare"
                sx={{ 
                  color: darkMode ? '#fff' : '#333',
                  '& .MuiFormControlLabel-label': {
                    fontSize: { xs: '0.8rem', md: '0.9rem' }
                  }
                }}
              />
            </Box>

            {/* Secțiunea Email */}
            <Typography 
              variant="subtitle1"
              fontWeight="bold"
              sx={{ 
                mb: { xs: 2, md: 3 },
                mt: 4,
                color: darkMode ? '#fff' : '#000',
                fontSize: { xs: '1rem', md: '1.1rem' },
                textAlign: 'center'
              }}
            >
              Email
            </Typography>
            <Box 
              display="flex" 
              flexDirection={{ xs: 'column', sm: 'row' }} 
              gap={{ xs: 1, sm: 2 }} 
              mb={4}
              flexWrap="wrap"
              justifyContent="center"
              alignItems={{ xs: 'center', sm: 'initial' }}
            >
              <FormControlLabel
                control={
                  <Switch
                    checked={parameters.emailConfirmationEnabled}
                    onChange={handleNotificationChange}
                    name="emailConfirmationEnabled"
                    sx={{
                      '& .MuiSwitch-switchBase.Mui-checked': {
                        color: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                        backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                    }}
                  />
                }
                label="Confirmare"
                sx={{ 
                  color: darkMode ? '#fff' : '#333',
                  '& .MuiFormControlLabel-label': {
                    fontSize: { xs: '0.8rem', md: '0.9rem' }
                  }
                }}
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={parameters.emailUpdateEnabled}
                    onChange={handleNotificationChange}
                    name="emailUpdateEnabled"
                    sx={{
                      '& .MuiSwitch-switchBase.Mui-checked': {
                        color: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                        backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                    }}
                  />
                }
                label="Editare"
                sx={{ 
                  color: darkMode ? '#fff' : '#333',
                  '& .MuiFormControlLabel-label': {
                    fontSize: { xs: '0.8rem', md: '0.9rem' }
                  }
                }}
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={parameters.emailReminderEnabled}
                    onChange={handleNotificationChange}
                    name="emailReminderEnabled"
                    sx={{
                      '& .MuiSwitch-switchBase.Mui-checked': {
                        color: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                        backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                    }}
                  />
                }
                label="Reminder"
                sx={{ 
                  color: darkMode ? '#fff' : '#333',
                  '& .MuiFormControlLabel-label': {
                    fontSize: { xs: '0.8rem', md: '0.9rem' }
                  }
                }}
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={parameters.emailCompletionEnabled}
                    onChange={handleNotificationChange}
                    name="emailCompletionEnabled"
                    sx={{
                      '& .MuiSwitch-switchBase.Mui-checked': {
                        color: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                        backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                    }}
                  />
                }
                label="Finalizare"
                sx={{ 
                  color: darkMode ? '#fff' : '#333',
                  '& .MuiFormControlLabel-label': {
                    fontSize: { xs: '0.8rem', md: '0.9rem' }
                  }
                }}
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={parameters.emailCancellationEnabled}
                    onChange={handleNotificationChange}
                    name="emailCancellationEnabled"
                    sx={{
                      '& .MuiSwitch-switchBase.Mui-checked': {
                        color: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                        backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                    }}
                  />
                }
                label="Anulare"
                sx={{ 
                  color: darkMode ? '#fff' : '#333',
                  '& .MuiFormControlLabel-label': {
                    fontSize: { xs: '0.8rem', md: '0.9rem' }
                  }
                }}
              />
            </Box>
          </Box>
        </LocalizationProvider>
      )}


      {activeTab === 2 && (
        <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={ro}>
          <Box width="100%">
            {!selectedLocationId ? (
              <Alert 
                severity="warning" 
                sx={{ 
                  backgroundColor: darkMode ? '#1e1e1e' : '#fff7e6',
                  color: darkMode ? '#fff' : 'inherit',
                  '& .MuiAlert-icon': {
                    color: darkMode ? '#ffaa00' : '#ff9800',
                  }
                }}
              >
                Te rugăm să selectezi o locație din sidebar pentru a configura setările locației.
              </Alert>
            ) : (
              <>
                {/* Secțiunea Detalii Locație */}
                <Typography
                  variant="subtitle1"
                  sx={{
                    color: darkMode ? '#fff' : '#000',
                    fontSize: { xs: '1rem', md: '1.1rem' },
                    fontWeight: 'bold',
                    mb: 3,
                    textAlign: 'center'
                  }}
                >
                  Detalii Locație
                </Typography>

                {loadingLocationDetails ? (
                  <Box display="flex" justifyContent="center" mb={4}>
                    {/* Eliminat loader secțiune - folosim doar loader full-page */}
                  </Box>
                ) : (
                  <Box mb={6}>
                    <Grid container spacing={2}>
                      <Grid item xs={12} sm={4}>
                        <TextField
                          fullWidth
                          label="Nume Locație"
                          value={locationDetails.name}
                          onChange={(e) => handleLocationDetailsChange('name', e.target.value)}
                          sx={{
                            '& .MuiOutlinedInput-root': {
                              '& fieldset': {
                                borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                              },
                              '&:hover fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              },
                              '&.Mui-focused fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiInputLabel-root': {
                              color: darkMode ? '#fff' : 'inherit',
                              '&.Mui-focused': {
                                color: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiOutlinedInput-input': {
                              color: darkMode ? '#fff' : 'inherit'
                            }
                          }}
                        />
                      </Grid>

                      <Grid item xs={12} sm={4}>
                        <TextField
                          fullWidth
                          label="Oraș"
                          value={locationDetails.city}
                          onChange={(e) => handleLocationDetailsChange('city', e.target.value)}
                          sx={{
                            '& .MuiOutlinedInput-root': {
                              '& fieldset': {
                                borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                              },
                              '&:hover fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              },
                              '&.Mui-focused fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiInputLabel-root': {
                              color: darkMode ? '#fff' : 'inherit',
                              '&.Mui-focused': {
                                color: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiOutlinedInput-input': {
                              color: darkMode ? '#fff' : 'inherit'
                            }
                          }}
                        />
                      </Grid>

                      <Grid item xs={12} sm={4}>
                        <TextField
                          fullWidth
                          label="Adresă"
                          value={locationDetails.address}
                          onChange={(e) => handleLocationDetailsChange('address', e.target.value)}
                          sx={{
                            '& .MuiOutlinedInput-root': {
                              '& fieldset': {
                                borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                              },
                              '&:hover fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              },
                              '&.Mui-focused fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiInputLabel-root': {
                              color: darkMode ? '#fff' : 'inherit',
                              '&.Mui-focused': {
                                color: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiOutlinedInput-input': {
                              color: darkMode ? '#fff' : 'inherit'
                            }
                          }}
                        />
                      </Grid>

                      <Grid item xs={12} sm={6}>
                        <TextField
                          fullWidth
                          label="Email"
                          type="email"
                          value={locationDetails.email}
                          onChange={(e) => handleLocationDetailsChange('email', e.target.value)}
                          sx={{
                            '& .MuiOutlinedInput-root': {
                              '& fieldset': {
                                borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                              },
                              '&:hover fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              },
                              '&.Mui-focused fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiInputLabel-root': {
                              color: darkMode ? '#fff' : 'inherit',
                              '&.Mui-focused': {
                                color: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiOutlinedInput-input': {
                              color: darkMode ? '#fff' : 'inherit'
                            }
                          }}
                        />
                      </Grid>

                      <Grid item xs={12} sm={6}>
                        <TextField
                          fullWidth
                          label="Telefon"
                          value={locationDetails.phone}
                          onChange={(e) => handleLocationDetailsChange('phone', e.target.value)}
                          sx={{
                            '& .MuiOutlinedInput-root': {
                              '& fieldset': {
                                borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                              },
                              '&:hover fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              },
                              '&.Mui-focused fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiInputLabel-root': {
                              color: darkMode ? '#fff' : 'inherit',
                              '&.Mui-focused': {
                                color: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiOutlinedInput-input': {
                              color: darkMode ? '#fff' : 'inherit'
                            }
                          }}
                        />
                      </Grid>
                    </Grid>

                  </Box>
                )}

                {/* Casa de marcat */}
                {loadingCashRegister ? (
                  <Box display="flex" justifyContent="center" mt={4}>
                    {/* Eliminat loader secțiune - folosim doar loader full-page */}
                  </Box>
                ) : (
                  <Box mt={6}>
                    {/* Titlul secțiunii */}
                     <Typography
                       variant="subtitle1"
                       sx={{
                         color: darkMode ? '#fff' : '#000',
                         fontSize: { xs: '1rem', md: '1.1rem' },
                         fontWeight: 'bold',
                         mb: 3,
                         textAlign: 'center'
                       }}
                     >
                       Casa de Marcat
                     </Typography>

                {/* Toggle Switch centrat */}
                <Box display="flex" justifyContent="center" mb={3}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={cashRegisterConfig.cashRegisterEnabled}
                        onChange={(e) => handleCashRegisterConfigChange('cashRegisterEnabled', e.target.checked)}
                        sx={{
                          '& .MuiSwitch-switchBase.Mui-checked': {
                            color: darkMode ? '#3b82f6' : '#1a1a66',
                          },
                          '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                            backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                          },
                        }}
                      />
                    }
                    label="Activează"
                    sx={{
                      '& .MuiFormControlLabel-label': {
                        color: darkMode ? '#fff' : '#000',
                        fontSize: '0.9rem',
                        fontWeight: 'bold'
                      }
                    }}
                  />
                </Box>

                {/* Formularul de configurare */}
                {cashRegisterConfig.cashRegisterEnabled && (
                  <Box>
                    <Grid container spacing={2}>
                      <Grid item xs={12} sm={6}>
                        <Autocomplete
                          options={cashRegisterProviders}
                          getOptionLabel={(option: any) => option.name}
                          value={cashRegisterProviders.find(provider => provider.id === cashRegisterConfig.cashRegisterProvider) || null}
                          onChange={(_, newValue) => {
                            handleCashRegisterConfigChange('cashRegisterProvider', newValue ? newValue.id : '');
                          }}
                          noOptionsText="Niciun furnizor găsit"
                          ListboxProps={{
                            style: {
                              maxHeight: '200px',
                              overflow: 'auto'
                            }
                          }}
                          renderOption={(props, option) => (
                            <Box component="li" {...props} sx={{ fontSize: { xs: '0.9rem', md: '1rem' } }}>
                              {option.name}
                            </Box>
                          )}
                          renderInput={(params) => (
                            <TextField
                              {...params}
                              label="Furnizor"
                              variant="outlined"
                              fullWidth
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
                                '& .MuiAutocomplete-clearIndicator': {
                                  color: darkMode ? '#fff' : 'inherit',
                                },
                                '& .MuiAutocomplete-popupIndicator': {
                                  color: darkMode ? '#fff' : 'inherit',
                                },
                              }}
                            />
                          )}
                          sx={{
                            '& .MuiAutocomplete-paper': {
                              backgroundColor: darkMode ? '#333333' : '#fff',
                              color: darkMode ? '#fff' : 'inherit',
                            },
                            '& .MuiAutocomplete-option': {
                              '&:hover': {
                                backgroundColor: darkMode ? '#3b82f6' : '#f5f5f5',
                              },
                              '&[aria-selected="true"]': {
                                backgroundColor: darkMode ? '#3b82f6' : '#e3f2fd',
                              },
                            },
                          }}
                        />
                      </Grid>

                      <Grid item xs={12} sm={6}>
                        <TextField
                          fullWidth
                          label="URL"
                          value={cashRegisterConfig.cashRegisterUrl}
                          onChange={(e) => handleCashRegisterConfigChange('cashRegisterUrl', e.target.value)}
                          sx={{
                            '& .MuiOutlinedInput-root': {
                              '& fieldset': {
                                borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                              },
                              '&:hover fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              },
                              '&.Mui-focused fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiInputLabel-root': {
                              color: darkMode ? '#fff' : 'inherit',
                              '&.Mui-focused': {
                                color: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiOutlinedInput-input': {
                              color: darkMode ? '#fff' : 'inherit'
                            }
                          }}
                        />
                      </Grid>

                      <Grid item xs={12} sm={6}>
                        <TextField
                          fullWidth
                          label="Cheie API"
                          value={cashRegisterConfig.cashRegisterApiKey}
                          onChange={(e) => handleCashRegisterConfigChange('cashRegisterApiKey', e.target.value)}
                          sx={{
                            '& .MuiOutlinedInput-root': {
                              '& fieldset': {
                                borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                              },
                              '&:hover fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              },
                              '&.Mui-focused fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiInputLabel-root': {
                              color: darkMode ? '#fff' : 'inherit',
                              '&.Mui-focused': {
                                color: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiOutlinedInput-input': {
                              color: darkMode ? '#fff' : 'inherit'
                            }
                          }}
                        />
                      </Grid>

                      <Grid item xs={12} sm={6}>
                        <TextField
                          fullWidth
                          label="ID Locatie"
                          value={cashRegisterConfig.cashRegisterStoreId}
                          onChange={(e) => handleCashRegisterConfigChange('cashRegisterStoreId', e.target.value)}
                          sx={{
                            '& .MuiOutlinedInput-root': {
                              '& fieldset': {
                                borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                              },
                              '&:hover fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              },
                              '&.Mui-focused fieldset': {
                                borderColor: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiInputLabel-root': {
                              color: darkMode ? '#fff' : 'inherit',
                              '&.Mui-focused': {
                                color: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiOutlinedInput-input': {
                              color: darkMode ? '#fff' : 'inherit'
                            }
                          }}
                        />
                      </Grid>

                    </Grid>

                    {/* Buton testare conexiune */}
                    <Box mt={3} display="flex" justifyContent="center">
                      <Button
                        variant="outlined"
                        onClick={testCashRegisterConnection}
                        disabled={testingCashRegister}
                        startIcon={testingCashRegister ? <CircularProgress size={16} /> : <TestIcon />}
                        sx={{
                          borderColor: darkMode ? '#3b82f6' : '#1a1a66',
                          color: darkMode ? '#3b82f6' : '#1a1a66',
                          textTransform: 'capitalize',
                          '&:hover': {
                            borderColor: darkMode ? '#60a5fa' : '#333399',
                            color: darkMode ? '#60a5fa' : '#4a4a99',
                            backgroundColor: darkMode ? 'rgba(59, 130, 246, 0.1)' : 'rgba(26, 26, 102, 0.1)'
                          }
                        }}
                      >
                        {testingCashRegister ? 'se testează...' : 'testează conexiunea'}
                      </Button>
                    </Box>
                  </Box>
                )}
              </Box>
            )}

                {/* Secțiuni pentru program - mutate din Business */}
                {!loadingCashRegister && selectedLocationId && (
                  <Box mt={6}>
                    {/* Secțiunea Zile cu Program Redus */}
                    <Typography 
                      variant="subtitle1"
                      fontWeight="bold"
                      sx={{ 
                        mb: 3,
                        color: darkMode ? '#fff' : '#000',
                        fontSize: { xs: '1rem', md: '1.1rem' },
                        textAlign: 'center'
                      }}
                    >
                      Zile cu Program Redus
                    </Typography>


                  <Box display="flex" flexDirection={{ xs: 'column', sm: 'column', md: 'row' }} alignItems="flex-start" gap={2} mb={4} width="100%">
                    <DatePicker
                      label="Dată"
                      value={newReducedDate}
                      open={reducedDatePickerOpen}
                      onOpen={() => setReducedDatePickerOpen(true)}
                      onClose={() => setReducedDatePickerOpen(false)}
                      onChange={(date) => {
                        setNewReducedDate(date);
                        setReducedDatePickerOpen(false);
                      }}
                      format="dd.MM"
                      views={['day', 'month']}
                      openTo="day"
                      enableAccessibleFieldDOMStructure={false}
                      slots={{
                        openPickerIcon: () => null,
                        textField: React.forwardRef<HTMLDivElement, any>((params, ref) => (
                          <TextField
                            {...params}
                            ref={ref}
                            required
                            autoFocus={false}
                            placeholder=""
                            onClick={(e) => {
                              e.preventDefault();
                              (e.target as HTMLElement).blur();
                              setReducedDatePickerOpen(true);
                            }}
                            onFocus={(e: React.FocusEvent<HTMLInputElement>) => {
                              e.preventDefault();
                              e.target.blur();
                            }}
                            onMouseDown={(e: React.MouseEvent<HTMLInputElement>) => {
                              e.preventDefault();
                            }}
                            inputProps={{
                                ...params.inputProps,
                                readOnly: true,
                                tabIndex: -1,
                                autoFocus: false
                              }}
                            sx={{
                              width: { xs: '100%', sm: '100%', md: 200 },
                              '& .MuiOutlinedInput-root': {
                                '& fieldset': {
                                  borderColor: `${darkMode ? '#3b82f6' : '#1a1a66'} !important`
                                },
                                '&:hover fieldset': {
                                  borderColor: `${darkMode ? '#60a5fa' : '#333399'} !important`
                                },
                                '&.Mui-focused fieldset': {
                                  borderColor: `${darkMode ? '#60a5fa' : '#333399'} !important`
                                },
                                cursor: 'pointer',
                                '&:focus-within': {
                                  '& fieldset': {
                                    borderColor: `${darkMode ? '#3b82f6' : '#1a1a66'} !important`,
                                  }
                                }
                              },
                              '& .MuiInputLabel-root': {
                                color: darkMode ? '#fff' : 'inherit',
                                '&.Mui-focused': {
                                  color: `${darkMode ? '#60a5fa' : '#333399'} !important`
                                }
                              },
                              '& .MuiOutlinedInput-input': {
                                color: darkMode ? '#fff' : 'inherit',
                                cursor: 'pointer',
                                caretColor: 'transparent !important',
                                userSelect: 'none',
                                '&:focus': {
                                  caretColor: 'transparent !important',
                                  outline: 'none !important',
                                  boxShadow: 'none !important'
                                },
                                '&:active': {
                                  caretColor: 'transparent !important'
                                }
                              },
                              '& .MuiInputAdornment-root': {
                                cursor: 'pointer',
                                pointerEvents: 'none'
                              },
                            }}
                          />
                        ))
                      }}
                    />
                    
                    <TimePicker
                      label="Ora Deschidere"
                      value={newReducedStartTime}
                      open={reducedStartTimePickerOpen}
                      onOpen={() => setReducedStartTimePickerOpen(true)}
                      onClose={() => setReducedStartTimePickerOpen(false)}
                      onChange={(time) => {
                        setNewReducedStartTime(time);
                        setReducedStartTimePickerOpen(false);
                      }}
                      ampm={false}
                      closeOnSelect={true}
                      format="HH:mm"
                      enableAccessibleFieldDOMStructure={false}
                      slots={{ 
                        actionBar: () => null,
                        openPickerIcon: () => null,
                        textField: React.forwardRef<HTMLDivElement, any>((params, ref) => (
                          <TextField
                            {...params}
                            ref={ref}
                            required
                            autoFocus={false}
                            placeholder=""
                            onClick={(e) => {
                              e.preventDefault();
                              (e.target as HTMLElement).blur();
                              setReducedStartTimePickerOpen(true);
                            }}
                            onFocus={(e: React.FocusEvent<HTMLInputElement>) => {
                              e.preventDefault();
                              e.target.blur();
                            }}
                            onMouseDown={(e: React.MouseEvent<HTMLInputElement>) => {
                              e.preventDefault();
                            }}
                            inputProps={{
                                ...params.inputProps,
                                readOnly: true,
                                tabIndex: -1,
                                autoFocus: false
                              }}
                            sx={{
                              width: { xs: '100%', sm: '100%', md: 200 },
                              '& .MuiOutlinedInput-root': {
                                '& fieldset': {
                                  borderColor: `${darkMode ? '#3b82f6' : '#1a1a66'} !important`
                                },
                                '&:hover fieldset': {
                                  borderColor: `${darkMode ? '#60a5fa' : '#333399'} !important`
                                },
                                '&.Mui-focused fieldset': {
                                  borderColor: `${darkMode ? '#60a5fa' : '#333399'} !important`
                                },
                                cursor: 'pointer',
                                '&:focus-within': {
                                  '& fieldset': {
                                    borderColor: `${darkMode ? '#3b82f6' : '#1a1a66'} !important`,
                                  }
                                }
                              },
                              '& .MuiInputLabel-root': {
                                color: darkMode ? '#fff' : 'inherit',
                                '&.Mui-focused': {
                                  color: `${darkMode ? '#60a5fa' : '#333399'} !important`
                                }
                              },
                              '& .MuiOutlinedInput-input': {
                                color: darkMode ? '#fff' : 'inherit',
                                cursor: 'pointer',
                                caretColor: 'transparent !important',
                                userSelect: 'none',
                                '&:focus': {
                                  caretColor: 'transparent !important',
                                  outline: 'none !important',
                                  boxShadow: 'none !important'
                                },
                                '&:active': {
                                  caretColor: 'transparent !important'
                                }
                              },
                              '& .MuiInputAdornment-root': {
                                cursor: 'pointer',
                                pointerEvents: 'none'
                              },
                            }}
                          />
                        ))
                      }}
                    />
                    
                    <TimePicker
                      label="Ora Închidere"
                      value={newReducedEndTime}
                      open={reducedEndTimePickerOpen}
                      onOpen={() => setReducedEndTimePickerOpen(true)}
                      onClose={() => setReducedEndTimePickerOpen(false)}
                      onChange={(time) => {
                        setNewReducedEndTime(time);
                        setReducedEndTimePickerOpen(false);
                      }}
                      ampm={false}
                      closeOnSelect={true}
                      format="HH:mm"
                      enableAccessibleFieldDOMStructure={false}
                      slots={{ 
                        actionBar: () => null,
                        openPickerIcon: () => null,
                        textField: React.forwardRef<HTMLDivElement, any>((params, ref) => (
                          <TextField
                            {...params}
                            ref={ref}
                            required
                            autoFocus={false}
                            placeholder=""
                            onClick={(e) => {
                              e.preventDefault();
                              (e.target as HTMLElement).blur();
                              setReducedEndTimePickerOpen(true);
                            }}
                            onFocus={(e: React.FocusEvent<HTMLInputElement>) => {
                              e.preventDefault();
                              e.target.blur();
                            }}
                            onMouseDown={(e: React.MouseEvent<HTMLInputElement>) => {
                              e.preventDefault();
                            }}
                            inputProps={{
                                ...params.inputProps,
                                readOnly: true,
                                tabIndex: -1,
                                autoFocus: false
                              }}
                            sx={{
                              width: { xs: '100%', sm: '100%', md: 200 },
                              '& .MuiOutlinedInput-root': {
                                '& fieldset': {
                                  borderColor: `${darkMode ? '#3b82f6' : '#1a1a66'} !important`
                                },
                                '&:hover fieldset': {
                                  borderColor: `${darkMode ? '#60a5fa' : '#333399'} !important`
                                },
                                '&.Mui-focused fieldset': {
                                  borderColor: `${darkMode ? '#60a5fa' : '#333399'} !important`
                                },
                                cursor: 'pointer',
                                '&:focus-within': {
                                  '& fieldset': {
                                    borderColor: `${darkMode ? '#3b82f6' : '#1a1a66'} !important`,
                                  }
                                }
                              },
                              '& .MuiInputLabel-root': {
                                color: darkMode ? '#fff' : 'inherit',
                                '&.Mui-focused': {
                                  color: `${darkMode ? '#60a5fa' : '#333399'} !important`
                                }
                              },
                              '& .MuiOutlinedInput-input': {
                                color: darkMode ? '#fff' : 'inherit',
                                cursor: 'pointer',
                                caretColor: 'transparent !important',
                                userSelect: 'none',
                                '&:focus': {
                                  caretColor: 'transparent !important',
                                  outline: 'none !important',
                                  boxShadow: 'none !important'
                                },
                                '&:active': {
                                  caretColor: 'transparent !important'
                                }
                              },
                              '& .MuiInputAdornment-root': {
                                cursor: 'pointer',
                                pointerEvents: 'none'
                              },
                            }}
                          />
                        ))
                      }}
                    />
                    
                    <TextField
                      label="Descriere - Opțional"
                      value={newReducedDescription}
                      onChange={(e) => setNewReducedDescription(e.target.value)}
                      sx={{
                        flex: 1,
                        width: { xs: '100%', sm: '100%', md: 'auto' },
                        '& .MuiOutlinedInput-root': {
                          '& fieldset': {
                            borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                          },
                          '&:hover fieldset': {
                            borderColor: darkMode ? '#60a5fa' : '#333399'
                          },
                          '&.Mui-focused fieldset': {
                            borderColor: darkMode ? '#60a5fa' : '#333399'
                          }
                        },
                        '& .MuiInputLabel-root': {
                          color: darkMode ? '#fff' : 'inherit',
                          '&.Mui-focused': {
                            color: darkMode ? '#60a5fa' : '#333399'
                          }
                        },
                        '& .MuiOutlinedInput-input': {
                          color: darkMode ? '#fff' : 'inherit'
                        }
                      }}
                    />
                    
                    <Button
                      variant="contained"
                      onClick={handleAddReducedDay}
                      sx={{
                        backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                        '&:hover': {
                          backgroundColor: darkMode ? '#60a5fa' : '#333399'
                        },
                        height: '56px',
                        minWidth: { xs: '100%', sm: '56px' },
                        width: { xs: '100%', sm: '56px' },
                        padding: 0
                      }}
                    >
                      <AddIcon />
                    </Button>
                  </Box>

                  {schedule.yearlyReducedDays.length > 0 && (
                    <Box display="flex" flexWrap="wrap" gap={2} mb={6}>
                      {schedule.yearlyReducedDays.map((day) => (
                        <Card 
                          key={day.date}
                          component={Paper} 
                          sx={{ 
                            boxShadow: 2, 
                            width: { xs: '100%', sm: 250 },
                            backgroundColor: darkMode ? '#1e1e1e' : '#fff',
                            color: darkMode ? '#fff' : '#000',
                            borderRadius: 4
                          }}
                        >
                          <CardContent>
                            <Box display="flex" justifyContent="space-between" alignItems="flex-start">
                              <Typography variant="h6" fontWeight="bold" sx={{ 
                                color: darkMode ? '#fff' : '#000',
                                mb: 1 
                              }}>
                                {day.date}
                              </Typography>
                              <IconButton 
                                size="small" 
                                onClick={() => handleRemoveReducedDay(day.date)}
                                sx={{ 
                                  color: darkMode ? '#3b82f6' : '#1a1a66',
                                  '&:hover': { 
                                    color: darkMode ? '#60a5fa' : '#4a4a99',
                                    backgroundColor: darkMode ? 'rgba(59, 130, 246, 0.1)' : 'rgba(26, 26, 102, 0.1)' 
                                  }
                                }}
                              >
                                <DeleteIcon />
                              </IconButton>
                            </Box>
                            <Typography variant="body2" sx={{ 
                              color: darkMode ? '#ccc' : '#666',
                              mb: 1 
                            }}>
                              {day.start} - {day.end}
                            </Typography>
                            <Typography variant="body2" sx={{ 
                              color: darkMode ? '#ccc' : '#666' 
                            }}>
                              {day.description}
                            </Typography>
                          </CardContent>
                        </Card>
                      ))}
                    </Box>
                  )}

                  {/* Secțiunea Zile Închise */}
                  <Typography 
                    variant="subtitle1"
                    fontWeight="bold"
                    sx={{ 
                      mb: 3,
                      color: darkMode ? '#fff' : '#000',
                      fontSize: { xs: '1rem', md: '1.1rem' },
                      textAlign: 'center'
                    }}
                  >
                    Zile Închise
                  </Typography>

                  <Box display="flex" flexDirection={{ xs: 'column', sm: 'row' }} alignItems="flex-start" gap={2} mb={4} width="100%">
                    <DatePicker
                      label="Dată"
                      value={newClosedDate}
                      open={closedDatePickerOpen}
                      onOpen={() => setClosedDatePickerOpen(true)}
                      onClose={() => setClosedDatePickerOpen(false)}
                      onChange={(date) => {
                        setNewClosedDate(date);
                        setClosedDatePickerOpen(false);
                      }}
                      format="dd.MM"
                      views={['day', 'month']}
                      openTo="day"
                      enableAccessibleFieldDOMStructure={false}
                      slots={{
                        openPickerIcon: () => null,
                        textField: React.forwardRef<HTMLDivElement, any>((params, ref) => (
                          <TextField
                            {...params}
                            ref={ref}
                            required
                            autoFocus={false}
                            placeholder=""
                            onClick={(e) => {
                              e.preventDefault();
                              (e.target as HTMLElement).blur();
                              setClosedDatePickerOpen(true);
                            }}
                            onFocus={(e: React.FocusEvent<HTMLInputElement>) => {
                              e.preventDefault();
                              e.target.blur();
                            }}
                            onMouseDown={(e: React.MouseEvent<HTMLInputElement>) => {
                              e.preventDefault();
                            }}
                            inputProps={{
                                ...params.inputProps,
                                readOnly: true,
                                tabIndex: -1,
                                autoFocus: false
                              }}
                            sx={{
                              width: { xs: '100%', sm: 200 },
                              '& .MuiOutlinedInput-root': {
                                '& fieldset': {
                                  borderColor: `${darkMode ? '#3b82f6' : '#1a1a66'} !important`
                                },
                                '&:hover fieldset': {
                                  borderColor: `${darkMode ? '#60a5fa' : '#333399'} !important`
                                },
                                '&.Mui-focused fieldset': {
                                  borderColor: `${darkMode ? '#60a5fa' : '#333399'} !important`
                                },
                                cursor: 'pointer',
                                '&:focus-within': {
                                  '& fieldset': {
                                    borderColor: `${darkMode ? '#3b82f6' : '#1a1a66'} !important`,
                                  }
                                }
                              },
                              '& .MuiInputLabel-root': {
                                color: darkMode ? '#fff' : 'inherit',
                                '&.Mui-focused': {
                                  color: `${darkMode ? '#60a5fa' : '#333399'} !important`
                                }
                              },
                              '& .MuiOutlinedInput-input': {
                                color: darkMode ? '#fff' : 'inherit',
                                cursor: 'pointer',
                                caretColor: 'transparent !important',
                                userSelect: 'none',
                                '&:focus': {
                                  caretColor: 'transparent !important',
                                  outline: 'none !important',
                                  boxShadow: 'none !important'
                                },
                                '&:active': {
                                  caretColor: 'transparent !important'
                                }
                              },
                              '& .MuiInputAdornment-root': {
                                cursor: 'pointer',
                                pointerEvents: 'none'
                              },
                            }}
                          />
                        ))
                      }}
                    />
                    
                    <TextField
                      label="Descriere - Opțional"
                      value={newClosedDateDescription}
                      onChange={(e) => setNewClosedDateDescription(e.target.value)}
                      sx={{
                        flex: 1,
                        width: { xs: '100%', sm: 'auto' },
                        '& .MuiOutlinedInput-root': {
                          '& fieldset': {
                            borderColor: darkMode ? '#3b82f6' : '#1a1a66'
                          },
                          '&:hover fieldset': {
                            borderColor: darkMode ? '#60a5fa' : '#333399'
                          },
                          '&.Mui-focused fieldset': {
                            borderColor: darkMode ? '#60a5fa' : '#333399'
                          }
                        },
                        '& .MuiInputLabel-root': {
                          color: darkMode ? '#fff' : 'inherit',
                          '&.Mui-focused': {
                            color: darkMode ? '#60a5fa' : '#333399'
                          }
                        },
                        '& .MuiOutlinedInput-input': {
                          color: darkMode ? '#fff' : 'inherit'
                        }
                      }}
                    />
                    
                    <Button
                      variant="contained"
                      onClick={handleAddClosedDate}
                      sx={{
                        backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                        '&:hover': {
                          backgroundColor: darkMode ? '#60a5fa' : '#333399'
                        },
                        height: '56px',
                        minWidth: { xs: '100%', sm: '56px' },
                        width: { xs: '100%', sm: '56px' },
                        padding: 0
                      }}
                    >
                      <AddIcon />
                    </Button>
                  </Box>

                  {schedule.yearlyClosedDays.length > 0 && (
                    <Box display="flex" flexWrap="wrap" gap={2}>
                      {schedule.yearlyClosedDays.map((closedDate) => (
                        <Card 
                          key={closedDate.date}
                          component={Paper} 
                          sx={{ 
                            boxShadow: 2, 
                            width: { xs: '100%', sm: 250 },
                            backgroundColor: darkMode ? '#1e1e1e' : '#fff',
                            color: darkMode ? '#fff' : '#000',
                            borderRadius: 4
                          }}
                        >
                          <CardContent>
                            <Box display="flex" justifyContent="space-between" alignItems="flex-start">
                              <Typography variant="h6" fontWeight="bold" sx={{ 
                                color: darkMode ? '#fff' : '#000',
                                mb: 1 
                              }}>
                                {closedDate.date}
                              </Typography>
                              <IconButton 
                                size="small" 
                                onClick={() => handleRemoveClosedDate(closedDate.date)}
                                sx={{ 
                                  color: darkMode ? '#3b82f6' : '#1a1a66',
                                  '&:hover': { 
                                    color: darkMode ? '#60a5fa' : '#4a4a99',
                                    backgroundColor: darkMode ? 'rgba(59, 130, 246, 0.1)' : 'rgba(26, 26, 102, 0.1)' 
                                  }
                                }}
                              >
                                <DeleteIcon />
                              </IconButton>
                            </Box>
                            <Typography variant="body2" sx={{ 
                              color: darkMode ? '#ccc' : '#666' 
                            }}>
                              {closedDate.description}
                            </Typography>
                          </CardContent>
                        </Card>
                      ))}
                    </Box>
                  )}
                </Box>
              )}
              </>
            )}
          </Box>
        </LocalizationProvider>
      )}
    </Box>
    </>
  );
};

export default Settings;
