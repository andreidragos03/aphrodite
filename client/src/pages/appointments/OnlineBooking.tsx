import React, { useEffect, useState, useRef } from "react";
import { 
  Box, 
  Button, 
  Typography, 
  Card, 
  CardContent, 
  TextField,
  Grid,
  GlobalStyles
} from "@mui/material";
import { StaticDatePicker, LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";

import api from "../../api/api";
import { ro } from "date-fns/locale";
import Swal from "sweetalert2";
import { CheckCircle, ArrowBack, ArrowForward, Save } from "@mui/icons-material";
import { useSocket } from "../../context/SocketContext";
import { useLocation as useLocationContext } from "../../context/LocationContext";

// Generează UUID simplu pentru sessionId
const generateSessionId = () => {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

const OnlineBooking: React.FC = () => {
  const { notifyDataChange, socket } = useSocket();
  const { locations } = useLocationContext();
  const [sessionId] = useState(generateSessionId());

  const [appointment, setAppointment] = useState({
    date: null as Date | null,
    time: null as Date | null,
    employeeId: "",
    selectedServices: [] as number[],
  });

  const [clientInfo, setClientInfo] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    email: ""
  });

  const [employees, setEmployees] = useState<any[]>([]);
  const [serviceTypes, setServiceTypes] = useState<string[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [activeLocks, setActiveLocks] = useState<any[]>([]);
  const [schedule, setSchedule] = useState<{
    workSchedule: any;
    yearlyReducedDays: any[];
    yearlyClosedDays: any[];
  }>({
    workSchedule: {},
    yearlyReducedDays: [],
    yearlyClosedDays: []
  });

  const [totalPrice, setTotalPrice] = useState(0);
  const [totalDuration, setTotalDuration] = useState(0);
  const [step, setStep] = useState(1); // 1: locație (dacă mai multe), 2: servicii, 3: angajat, 4: data, 5: ora, 6: date contact
  const [businessName, setBusinessName] = useState<string>("");
  const [businessLogo, setBusinessLogo] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<any>(null);
  const lockExtensionTimerRef = useRef<number | null>(null);

  // Funcție pentru rezervarea temporară a unui slot
  const reserveSlot = async (employeeId: string, date: Date, time: Date, duration: number) => {
    try {
      const startDateTime = new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate(),
        time.getHours(),
        time.getMinutes()
      );

      await api.post('/slot-locks/reserve', {
        employeeId: Number(employeeId),
        date: startDateTime.toISOString(),
        duration: duration,
        sessionId: sessionId,
        locationId: selectedLocation?.id
      });

      // Reîncărcăm lock-urile pentru a actualiza lista
      await fetchActiveLocks();

      // Programăm prelungirea automată a lock-ului după 4 minute
      if (lockExtensionTimerRef.current) {
        clearTimeout(lockExtensionTimerRef.current);
      }

      lockExtensionTimerRef.current = setTimeout(async () => {
        try {
          await api.post('/slot-locks/extend', { sessionId });
          // Programăm din nou prelungirea
          reserveSlot(employeeId, date, time, duration);
        } catch (error) {
          console.error('Eroare la prelungirea lock-ului:', error);
        }
      }, 4 * 60 * 1000); // 4 minute

      return true;
    } catch (error: any) {
      if (error.response?.status === 409) {
        const errorType = error.response.data.type;
        if (errorType === 'slot_locked') {
          Swal.fire({
            title: 'Slot indisponibil',
            text: 'Acest slot tocmai a fost rezervat de altcineva. Vă rugăm să alegeți alt interval.',
            icon: 'warning',
            confirmButtonColor: '#1a1a66',
            confirmButtonText: 'OK'
          });
        } else if (errorType === 'slot_taken') {
          Swal.fire({
            title: 'Slot ocupat',
            text: 'Acest slot nu mai este disponibil. Vă rugăm să reîmprospătați orele disponibile.',
            icon: 'warning',
            confirmButtonColor: '#1a1a66',
            confirmButtonText: 'OK'
          });
        }
      }
      return false;
    }
  };

  // Funcție pentru eliberarea lock-ului
  const releaseSlot = async () => {
    try {
      if (lockExtensionTimerRef.current) {
        clearTimeout(lockExtensionTimerRef.current);
        lockExtensionTimerRef.current = null;
      }

      await api.delete('/slot-locks/release', {
        data: { sessionId }
      });
    } catch (error) {
      console.error('Eroare la eliberarea lock-ului:', error);
    }
  };

  // Funcție pentru încărcarea lock-urilor active
  const fetchActiveLocks = async () => {
    if (!selectedLocation?.id) return;
    
    try {
      const response = await api.get('/slot-locks', {
        params: { locationId: selectedLocation.id }
      });
      setActiveLocks(response.data);
    } catch (error) {
      console.error('Eroare la încărcarea lock-urilor:', error);
    }
  };

  // Cleanup la unmount - eliberăm lock-ul
  useEffect(() => {
    return () => {
      releaseSlot();
    };
  }, []);

  // Polling pentru lock-uri - reîncărcăm la fiecare 10 secunde când suntem pe pașii de selectare dată/oră
  useEffect(() => {
    const isDateOrTimeStep = 
      (locations.length > 1 && (step === 4 || step === 5)) || 
      (locations.length === 1 && (step === 3 || step === 4));
    
    if (isDateOrTimeStep && appointment.employeeId) {
      const interval = setInterval(() => {
        fetchActiveLocks();
      }, 10000); // 10 secunde

      return () => clearInterval(interval);
    }
  }, [step, appointment.employeeId, locations.length]);

  useEffect(() => {
    // Încărcăm serviciile doar dacă avem o locație selectată
    if (selectedLocation) {
      api.get("/services", { params: { locationId: selectedLocation.id } })
        .then(response => {
          setServices(response.data);
        })
        .catch(() => {});

      // Încărcăm angajații pentru locația selectată
      api.get("/employees", { params: { locationId: selectedLocation.id } })
        .then(response => {
          const allEmployees = response.data.filter((employee: any) => 
            (employee.employeeType?.name === 'Specialist' || employee.isAlsoSpecialist) && 
            employee.isWorking
          );
          setEmployees(allEmployees);
        })
        .catch(() => {});
    }

    api.get("/services/service-types")
      .then(response => {
        setServiceTypes(response.data.map((type: any) => type.name));
      })

    // Obținem business name și logo din business
    api.get("/business")
      .then(response => {
        if (response.data) {
          setBusinessName(response.data.name || "");
          setBusinessLogo(response.data.logo || "");
        }
      })

    // Încărcăm toate programările pentru verificarea conflictelor
    if (selectedLocation) {
      api.get("/appointments", { params: { locationId: selectedLocation.id } })
        .then(response => setAppointments(response.data))
        .catch(() => {});
    }

    if (selectedLocation) {
      fetchSchedule();
      fetchActiveLocks();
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
  }, []); // Eliminăm selectedLocation din dependency pentru a evita loop-uri

  // Reîncarcă programul când se schimbă locația
  useEffect(() => {
    if (selectedLocation) {
      fetchSchedule();
    }
  }, [selectedLocation]);

  // Reîncarcă serviciile și angajații când se schimbă locația
  useEffect(() => {
    if (selectedLocation) {
      // Reîncărcăm serviciile pentru locația selectată
      api.get("/services", { params: { locationId: selectedLocation.id } })
        .then(response => {
          setServices(response.data);
        })
        .catch(() => {});

      // Reîncărcăm angajații pentru locația selectată
      api.get("/employees", { params: { locationId: selectedLocation.id } })
        .then(response => {
          const allEmployees = response.data.filter((employee: any) => 
            (employee.employeeType?.name === 'Specialist' || employee.isAlsoSpecialist) && 
            employee.isWorking
          );
          setEmployees(allEmployees);
        })
        .catch(() => {});

      // Reîncărcăm programările pentru verificarea conflictelor
      api.get("/appointments", { params: { locationId: selectedLocation.id } })
        .then(response => setAppointments(response.data))
        .catch(() => {});

      // Reîncărcăm lock-urile active
      fetchActiveLocks();

      // Resetăm selecțiile când se schimbă locația
      setAppointment(prev => ({ 
        ...prev, 
        selectedServices: [], 
        employeeId: "", 
        date: null, 
        time: null 
      }));
    }
  }, [selectedLocation]);

  // Inițializare locație dacă există doar una
  useEffect(() => {
    if (locations.length === 1 && !selectedLocation) {
      setSelectedLocation(locations[0]);
      setStep(1); // Pentru o singură locație, începem cu serviciile ca pas 1
    }
  }, [locations, selectedLocation]);

  // Încărcăm datele inițiale când se selectează prima locație
  useEffect(() => {
    if (selectedLocation && services.length === 0) {
      // Încărcăm serviciile pentru locația selectată
      api.get("/services", { params: { locationId: selectedLocation.id } })
        .then(response => {
          setServices(response.data);
        })
        .catch(() => {});

      // Încărcăm angajații pentru locația selectată
      api.get("/employees", { params: { locationId: selectedLocation.id } })
        .then(response => {
          const allEmployees = response.data.filter((employee: any) => 
            (employee.employeeType?.name === 'Specialist' || employee.isAlsoSpecialist) && 
            employee.isWorking
          );
          setEmployees(allEmployees);
        })
        .catch(() => {});
    }
  }, [selectedLocation, services.length]);

  const fetchSchedule = () => {
    if (!selectedLocation?.id) return;
    
    api.get("/schedule", { params: { locationId: selectedLocation.id } })
      .then(response => {
        const data = response.data;
        
        // Verificăm dacă avem un program valid
        if (data && data.workSchedule) {
          // Dicționar pentru traducerea zilelor
          const dayTranslation: any = {
            'monday': 'Luni',
            'tuesday': 'Marți', 
            'wednesday': 'Miercuri',
            'thursday': 'Joi',
            'friday': 'Vineri',
            'saturday': 'Sâmbătă',
            'sunday': 'Duminică',
            'luni': 'Luni',
            'marți': 'Marți',
            'miercuri': 'Miercuri',
            'joi': 'Joi',
            'vineri': 'Vineri',
            'sâmbătă': 'Sâmbătă',
            'duminică': 'Duminică'
          };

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
              
          // Convertim workSchedule de la engleză la română
          const processedWorkSchedule: any = {};
          
          // Primul pas: traducem zilele din engleză în română
          Object.keys(data.workSchedule).forEach(englishDay => {
            const romanianDay = dayTranslation[englishDay.toLowerCase()];
            if (romanianDay) {
              processedWorkSchedule[romanianDay] = data.workSchedule[englishDay];
            }
          });
          
          // Al doilea pas: adăugăm zilele lipsă cu valorile default și ne asigurăm că isClosed este boolean
          const orderedDays = ["Luni", "Marți", "Miercuri", "Joi", "Vineri", "Sâmbătă", "Duminică"];
          orderedDays.forEach(day => {
            if (!processedWorkSchedule[day]) {
              processedWorkSchedule[day] = {
                start: "09:00",
                end: "18:00",
                isClosed: false
              };
            } else {
              // Ne asigurăm că isClosed este mereu boolean
              processedWorkSchedule[day] = {
                ...processedWorkSchedule[day],
                isClosed: Boolean(processedWorkSchedule[day].isClosed)
              };
            }
          });
          
          setSchedule({
            workSchedule: processedWorkSchedule,
            yearlyReducedDays: yearlyReducedDays,
            yearlyClosedDays: yearlyClosedDays
          });
        }
      })
      .catch((error) => {
        console.error('Error fetching schedule:', error);
      });
  };

  // Socket listener pentru actualizări în timp real
  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = (data: { type: string, entityId?: string }) => {
      if (data.type === 'settings' && data.entityId === 'schedule') {
        fetchSchedule();
      }
      
      // Verificăm dacă modificarea este legată de angajați
      if (data.type === 'employees' && selectedLocation) {
        // Reîncărcăm toți angajații
        api.get("/employees", { params: { locationId: selectedLocation.id } })
          .then(response => {
            const allEmployees = response.data.filter((employee: any) => 
              (employee.employeeType?.name === 'Specialist' || employee.isAlsoSpecialist) && employee.isWorking
            );
            setEmployees(allEmployees);
          })
          .catch(() => {});
      }
      
      // Verificăm dacă modificarea este legată de programări
      if (data.type === 'appointments' && selectedLocation) {
        api.get("/appointments", { params: { locationId: selectedLocation.id } })
          .then(response => setAppointments(response.data))
          .catch(() => {});
        
        // Reîncărcăm și lock-urile active când se schimbă programările
        fetchActiveLocks();
      }
      
      // Verificăm dacă modificarea este legată de lock-uri
      if (data.type === 'slot-locks') {
        fetchActiveLocks();
      }
    };
    
    socket.on('refreshData', handleRefreshData);
    
    return () => {
      socket.off('refreshData', handleRefreshData);
    };
  }, [socket, selectedLocation]);

  // Re-calculează sloturile disponibile când se schimbă programările
  useEffect(() => {
    // Forțăm re-render-ul când se schimbă programările
    // Acest lucru va re-calcula sloturile disponibile
  }, [appointments]);



  // Calculare preț și durată totală
  useEffect(() => {
    const selectedServicesData = services.filter(service => 
      appointment.selectedServices.includes(service.id)
    );
    const price = selectedServicesData.reduce((total, service) => total + service.price, 0);
    const duration = selectedServicesData.reduce((total, service) => total + service.duration, 0);
    
    setTotalPrice(price);
    setTotalDuration(duration);
  }, [appointment.selectedServices, services]);

  // Re-evaluare disponibilitate când se schimbă angajatul sau serviciile
  useEffect(() => {
    // Resetăm ora când se schimbă serviciile (durata se poate schimba) sau angajatul
    if (appointment.time) {
      setAppointment(prev => ({ ...prev, time: null }));
    }
    
    // Resetăm angajatul când se schimbă serviciile pentru a forța re-selectarea
    if (appointment.employeeId) {
      setAppointment(prev => ({ ...prev, employeeId: "" }));
    }
  }, [appointment.selectedServices]);

  // Filtrăm angajații pe baza serviciilor selectate
  const filteredEmployees = employees.filter((employee: any) => {
    // Dacă nu sunt servicii selectate, nu afișăm niciun angajat
    if (appointment.selectedServices.length === 0) {
      return false;
    }
    
    // Verificăm dacă angajatul poate presta cel puțin unul dintre serviciile selectate
    return appointment.selectedServices.some((selectedServiceId: number) =>
      employee.employeeServices?.some((es: any) => es.serviceId === selectedServiceId)
    );
  });

  const handleServiceSelect = (serviceId: number) => {
    setAppointment(prev => {
      const updatedServices = prev.selectedServices.includes(serviceId)
        ? prev.selectedServices.filter(id => id !== serviceId)
        : [...prev.selectedServices, serviceId];

      return {
        ...prev,
        selectedServices: updatedServices,
        employeeId: ""
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isSubmitting) return;
    
    setIsSubmitting(true);

    try {
      // Verificăm că avem datele necesare
      console.log('Datele clientului:', clientInfo);
      
      if (!clientInfo.firstName || !clientInfo.lastName || !clientInfo.phone || !clientInfo.email) {
        throw new Error('Toate câmpurile sunt obligatorii: prenume, nume, telefon, email');
      }
      
      // Căutăm clientul existent după telefon sau email
      let clientResponse;
      let foundClient = null;
      
      // Căutăm clientul după telefon
      if (clientInfo.phone) {
        try {
          console.log('Căut clientul după telefon:', clientInfo.phone);
          const phoneResponse = await api.post('/clients/find', { query: clientInfo.phone });
          foundClient = phoneResponse.data.find((client: any) => client.phone === clientInfo.phone);
          console.log('Răspuns pentru telefon:', phoneResponse.data);
        } catch (phoneError: any) {
          console.error('Eroare la căutarea după telefon:', phoneError.response?.data);
          // Ignorăm eroarea și încercăm cu email
        }
      }
      
      // Dacă nu găsim după telefon, căutăm după email
      if (!foundClient && clientInfo.email) {
        try {
          console.log('Căut clientul după email:', clientInfo.email);
          const emailResponse = await api.post('/clients/find', { query: clientInfo.email });
          foundClient = emailResponse.data.find((client: any) => client.email === clientInfo.email);
          console.log('Răspuns pentru email:', emailResponse.data);
        } catch (emailError: any) {
          console.error('Eroare la căutarea după email:', emailError.response?.data);
          // Ignorăm eroarea
        }
      }
      
      if (foundClient) {
        // Asociem programarea la clientul existent
        clientResponse = { data: foundClient };
      } else {
              // Dacă nu găsim clientul, îl creăm
      try {
        console.log('Încerc să creez clientul cu datele:', {
          firstName: clientInfo.firstName,
          lastName: clientInfo.lastName,
          phone: clientInfo.phone,
          email: clientInfo.email
        });
        
        clientResponse = await api.post('/clients', {
          firstName: clientInfo.firstName,
          lastName: clientInfo.lastName,
          phone: clientInfo.phone,
          email: clientInfo.email
        });
      } catch (createError: any) {
        // Dacă apare o eroare la crearea clientului, o aruncăm
        console.error('Eroare la crearea clientului:', createError);
        console.error('Răspunsul de la server:', createError.response?.data);
        throw new Error('Nu s-a putut crea clientul. Vă rugăm să verificați datele introduse.');
      }
      }

      const date = new Date(
        appointment.date!.getFullYear(),
        appointment.date!.getMonth(),
        appointment.date!.getDate(),
        appointment.time!.getHours(),
        appointment.time!.getMinutes()
      );

      // Cream programarea
      const appointmentResponse = await api.post('/appointments', {
        date,
        clientId: clientResponse.data.id,
        employeeId: appointment.employeeId,
        price: totalPrice,
        duration: totalDuration,
        sessionId: sessionId,
        locationId: selectedLocation.id,
        appointmentServices: appointment.selectedServices.map(serviceId => ({ serviceId }))
      });

      notifyDataChange('appointments', appointmentResponse.data.id, 'create');

      // Determinăm mesajul de succes în funcție de dacă clientul era nou sau existent
      const successMessage = foundClient 
        ? `Programarea dvs. a fost confirmată cu succes și asociată la contul existent!`
        : 'Programarea dvs. a fost confirmată cu succes!';

      Swal.fire({
        title: 'Succes!',
        text: successMessage,
        icon: 'success',
        confirmButtonColor: '#1a1a66',
        confirmButtonText: 'OK',
        width: window.innerWidth < 768 ? '90%' : '500px',
        background: '#fff',
        color: '#333',
        customClass: {
          popup: 'swal-mobile-popup',
          title: 'swal-mobile-title',
          htmlContainer: 'swal-mobile-text',
          confirmButton: 'swal-mobile-button'
        }
      }).then(() => {
        // Reîncărcăm programările pentru a actualiza orele disponibile
        if (selectedLocation) {
          api.get("/appointments", { params: { locationId: selectedLocation.id } })
            .then(response => setAppointments(response.data))
            .catch(() => {});
        }
        
        // Resetez formularul pentru o nouă programare
        setAppointment({
          date: null,
          time: null,
          employeeId: "",
          selectedServices: [],
        });
        setClientInfo({
          firstName: "",
          lastName: "",
          phone: "",
          email: ""
        });
        setStep(1);
      });

    } catch (error: any) {
      setIsSubmitting(false);
      let errorMessage = 'A apărut o eroare la crearea programării.';
      
      if (error.response?.status === 409) {
        const conflictType = error.response.data.type;
        if (conflictType === 'employee_conflict') {
          errorMessage = 'Specialistul este deja ocupat în acest interval orar. Vă rugăm să alegeți o altă oră.';
        } else if (conflictType === 'client_conflict') {
          errorMessage = 'Aveți deja o programare în acest interval orar. Vă rugăm să alegeți o altă oră.';
        } else {
          errorMessage = error.response.data.message || errorMessage;
        }
      } else {
        errorMessage = error.response?.data?.message || errorMessage;
      }
      
      Swal.fire({
        title: 'Eroare!',
        text: errorMessage,
        icon: 'error',
        confirmButtonColor: '#1a1a66',
        confirmButtonText: 'OK',
        width: window.innerWidth < 768 ? '90%' : '500px',
        background: '#fff',
        color: '#333',
        customClass: {
          popup: 'swal-mobile-popup',
          title: 'swal-mobile-title',
          htmlContainer: 'swal-mobile-text',
          confirmButton: 'swal-mobile-button'
        }
      });
    }
  };

  const isDateDisabled = (date: Date) => {
    // Verificăm dacă data este în trecut (înainte de ziua curentă)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (date < today) {
      return true;
    }

    // Formatăm data pentru a verifica zilele închise anual și zilele cu program redus
    const formattedDate = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    
    // Verificăm dacă data este în lista de zile închise anual
    const isYearlyClosed = schedule.yearlyClosedDays?.some(closedDate => {
      // Convertim data din formatul dd/MM în MM-dd pentru comparație
      if (closedDate?.date?.includes('/')) {
        const [day, month] = closedDate.date.split('/');
        return `${month}-${day}` === formattedDate;
      }
      return closedDate?.date === formattedDate;
    });
    
    if (isYearlyClosed) {
      return true;
    }

    // PRIORITATE: Verificăm disponibilitatea angajatului selectat pentru această zi
    if (appointment.employeeId) {
      const selectedEmployee = employees.find((emp: any) => emp.id === appointment.employeeId);
      if (selectedEmployee && (selectedEmployee as any).schedule) {
        const weekDays = ["Duminică", "Luni", "Marți", "Miercuri", "Joi", "Vineri", "Sâmbătă"];
        const dayName = weekDays[date.getDay()];
        
        // Calculăm săptămâna curentă (A sau B) cu continuitate
        const getWeekType = (date: Date) => {
          // Folosim epoca Unix (1 ianuarie 1970) ca punct de referință
          const epochStart = new Date('1970-01-01');
          const daysSinceEpoch = Math.floor((date.getTime() - epochStart.getTime()) / (24 * 60 * 60 * 1000));
          const weeksSinceEpoch = Math.floor(daysSinceEpoch / 7);
          return weeksSinceEpoch % 2 === 0 ? 'weekA' : 'weekB';
        };
        
        const weekType = getWeekType(date);
        
        // Verificăm dacă angajatul lucrează în această zi
        const employeeSchedule = (selectedEmployee as any).schedule;
        const employeeDaySchedule = employeeSchedule[weekType] && employeeSchedule[weekType][dayName];
        if (!employeeDaySchedule || employeeDaySchedule.isClosed) {
          return true;
        }
      } else {
        // Dacă nu avem programul angajatului, ziua este indisponibilă
        return true;
      }
    } else {
      // Dacă nu avem angajat selectat, toate zilele sunt indisponibile
      return true;
    }

    // Verificăm dacă ziua curentă a trecut deja ora de închidere
    const now = new Date();
    const isToday = date.getDate() === now.getDate() &&
                    date.getMonth() === now.getMonth() &&
                    date.getFullYear() === now.getFullYear();
    
    if (isToday) {
      let endTime;
      
      // Verificăm dacă avem program redus pentru ziua curentă
      const reducedDay = schedule.yearlyReducedDays?.find(day => {
        if (day?.date?.includes('/')) {
          const [dayPart, monthPart] = day.date.split('/');
          return `${monthPart}-${dayPart}` === formattedDate;
        }
        return day?.date === formattedDate;
      });
      
      if (reducedDay && reducedDay.end) {
        endTime = reducedDay.end;
      } else {
        // Folosim programul angajatului
        const selectedEmployee = employees.find((emp: any) => emp.id === appointment.employeeId);
        if (selectedEmployee && (selectedEmployee as any).schedule) {
          const weekDays = ["Duminică", "Luni", "Marți", "Miercuri", "Joi", "Vineri", "Sâmbătă"];
          const dayName = weekDays[date.getDay()];
          
          const getWeekType = (date: Date) => {
            // Folosim epoca Unix (1 ianuarie 1970) ca punct de referință
            const epochStart = new Date('1970-01-01');
            const daysSinceEpoch = Math.floor((date.getTime() - epochStart.getTime()) / (24 * 60 * 60 * 1000));
            const weeksSinceEpoch = Math.floor(daysSinceEpoch / 7);
            return weeksSinceEpoch % 2 === 0 ? 'weekA' : 'weekB';
          };
          
          const weekType = getWeekType(date);
          
          const employeeSchedule = (selectedEmployee as any).schedule;
          const employeeDaySchedule = employeeSchedule[weekType] && employeeSchedule[weekType][dayName];
          
          if (employeeDaySchedule && employeeDaySchedule.endTime) {
            endTime = employeeDaySchedule.endTime;
          }
        }
      }
      
      if (endTime) {
        const [endHour, endMinute] = endTime.split(':').map(Number);
        const closingTime = new Date();
        closingTime.setHours(endHour, endMinute, 0, 0);
        
        // Dacă ora curentă a trecut ora de închidere, ziua devine indisponibilă
        if (now >= closingTime) {
          return true;
        }
      }
    }

    // Verificăm dacă există sloturile de timp disponibile pentru ziua respectivă
    // (doar dacă avem servicii și angajat selectat)
    if (appointment.selectedServices.length > 0 && appointment.employeeId) {
      const { minTime, maxTime } = getAvailableHours(date);
      
      // Dacă nu există un interval valid de timp, ziua este indisponibilă
      if (minTime >= maxTime) {
        return true;
      }
      
      // Calculăm durata totală a serviciilor selectate
      const selectedServicesData = services.filter(service => 
        appointment.selectedServices.includes(service.id)
      );
      const totalDuration = selectedServicesData.reduce((total, service) => total + service.duration, 0);
      
      // Verificăm dacă există cel puțin un slot disponibil pentru această zi
      const start = new Date(minTime);
      const end = new Date(maxTime);
      let hasAvailableSlot = false;
      
      while (start <= end && !hasAvailableSlot) {
        const timeValue = new Date(`2000-01-01T${start.getHours().toString().padStart(2, '0')}:${start.getMinutes().toString().padStart(2, '0')}`);
        
        // Calculăm ora de terminare a serviciului
        const serviceEndTime = new Date(start.getTime() + totalDuration * 60000);
        
        // Verificăm dacă serviciul se termină înainte de ora de închidere
        if (serviceEndTime <= end) {
          // Verificăm disponibilitatea slotului (inclusiv lock-uri de la alți utilizatori)
          const startDateTime = new Date(
            date.getFullYear(),
            date.getMonth(),
            date.getDate(),
            timeValue.getHours(),
            timeValue.getMinutes()
          );
          const endDateTime = new Date(startDateTime.getTime() + totalDuration * 60000);
          
          // Verificăm conflicte cu programări
          const hasAppointmentConflict = appointments.some((existingAppointment: any) => {
            if (existingAppointment.statusId !== 1 && existingAppointment.statusId !== 4) return false;
            const existingStart = new Date(existingAppointment.date);
            const existingEnd = new Date(existingStart.getTime() + existingAppointment.duration * 60000);
            const hasTimeOverlap = startDateTime < existingEnd && endDateTime > existingStart;
            if (!hasTimeOverlap) return false;
            return existingAppointment.employeeId === appointment.employeeId;
          });
          
          // Verificăm conflicte cu lock-uri active (de la alți utilizatori)
          const hasLockConflict = activeLocks.some((lock: any) => {
            if (lock.sessionId === sessionId) return false;
            if (lock.employeeId !== appointment.employeeId) return false;
            const lockStart = new Date(lock.date);
            const lockEnd = new Date(lockStart.getTime() + lock.duration * 60000);
            return startDateTime < lockEnd && endDateTime > lockStart;
          });
          
          if (!hasAppointmentConflict && !hasLockConflict) {
            hasAvailableSlot = true;
          }
        }
        
        start.setMinutes(start.getMinutes() + 15); // Interval de 15 minute
      }
      
      // Dacă nu găsim niciun slot disponibil, ziua devine indisponibilă
      if (!hasAvailableSlot) {
        return true;
      }
    }
    
    return false;
  };

  const getAvailableHours = (date: Date) => {
    if (!date) return {
      minTime: new Date('2000-01-01T00:00'),
      maxTime: new Date('2000-01-01T23:59')
    };

    // Verificăm dacă avem datele de program încărcate
    if (!schedule.workSchedule || Object.keys(schedule.workSchedule).length === 0) {
      return {
        minTime: new Date('2000-01-01T08:00'),
        maxTime: new Date('2000-01-01T20:00')
      }; // Interval default până când programul se încarcă
    }

    // Verificăm programul angajatului selectat
    let employeeSchedule = null;
    if (appointment.employeeId) {
      const selectedEmployee = employees.find((emp: any) => emp.id === appointment.employeeId);
      if (selectedEmployee && (selectedEmployee as any).schedule) {
        const weekDays = ["Duminică", "Luni", "Marți", "Miercuri", "Joi", "Vineri", "Sâmbătă"];
        const dayName = weekDays[date.getDay()];
        
        // Calculăm săptămâna curentă (A sau B) cu continuitate
        const getWeekType = (date: Date) => {
          // Folosim epoca Unix (1 ianuarie 1970) ca punct de referință
          const epochStart = new Date('1970-01-01');
          const daysSinceEpoch = Math.floor((date.getTime() - epochStart.getTime()) / (24 * 60 * 60 * 1000));
          const weeksSinceEpoch = Math.floor(daysSinceEpoch / 7);
          return weeksSinceEpoch % 2 === 0 ? 'weekA' : 'weekB';
        };
        
        const weekType = getWeekType(date);
        
        const empSchedule = (selectedEmployee as any).schedule;
        employeeSchedule = empSchedule[weekType] && empSchedule[weekType][dayName];
        
        // Dacă angajatul nu lucrează în această zi, returnăm interval invalid
        if (!employeeSchedule || employeeSchedule.isClosed) {
          return {
            minTime: new Date('2000-01-01T23:59'),
            maxTime: new Date('2000-01-01T23:59')
          };
        }
      }
    }

    const today = new Date();
    const isToday = date.getDate() === today.getDate() &&
                    date.getMonth() === today.getMonth() &&
                    date.getFullYear() === today.getFullYear();

    const formattedDate = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

    const getMinTimeForToday = () => {
      let minMinute = Math.ceil(today.getMinutes() / 15) * 15;
      let minHour = today.getHours();
      
      if (minMinute >= 60) {
        minMinute = 0;
        minHour += 1;
      }
      
      return { minHour, minMinute };
    };

    const reducedDay = schedule.yearlyReducedDays?.find(day => {
      if (day?.date?.includes('/')) {
        const [dayPart, monthPart] = day.date.split('/');
        return `${monthPart}-${dayPart}` === formattedDate;
      }
      return day?.date === formattedDate;
    });

    if (reducedDay && reducedDay.start && reducedDay.end) {
      const [startHour, startMinute] = reducedDay.start.split(':').map(Number);
      const [endHour, endMinute] = reducedDay.end.split(':').map(Number);
      
      let calculatedMinHour, calculatedMinMinute;
      if (isToday) {
        const { minHour: todayMinHour, minMinute: todayMinMinute } = getMinTimeForToday();
        calculatedMinHour = Math.max(startHour, todayMinHour);
        calculatedMinMinute = calculatedMinHour === todayMinHour ? todayMinMinute : 
                              (calculatedMinHour === startHour ? startMinute : 0);
      } else {
        calculatedMinHour = startHour;
        calculatedMinMinute = startMinute;
      }
      
      let finalMinTime = new Date(`2000-01-01T${calculatedMinHour.toString().padStart(2, '0')}:${calculatedMinMinute.toString().padStart(2, '0')}`);
      let finalMaxTime = new Date(`2000-01-01T${endHour.toString().padStart(2, '0')}:${endMinute.toString().padStart(2, '0')}`);

      // Intersectăm cu programul angajatului dacă există
      if (employeeSchedule && employeeSchedule.start && employeeSchedule.end) {
        const [empStartHour, empStartMinute] = employeeSchedule.start.split(':').map(Number);
        const [empEndHour, empEndMinute] = employeeSchedule.end.split(':').map(Number);
        
        const empMinTime = new Date(`2000-01-01T${empStartHour.toString().padStart(2, '0')}:${empStartMinute.toString().padStart(2, '0')}`);
        const empMaxTime = new Date(`2000-01-01T${empEndHour.toString().padStart(2, '0')}:${empEndMinute.toString().padStart(2, '0')}`);
        
        // Luăm intersecția intervalelor (cel mai târziu start și cel mai devreme end)
        finalMinTime = new Date(Math.max(finalMinTime.getTime(), empMinTime.getTime()));
        finalMaxTime = new Date(Math.min(finalMaxTime.getTime(), empMaxTime.getTime()));
      }

      return { minTime: finalMinTime, maxTime: finalMaxTime };
    }

    const weekDays = ["Duminică", "Luni", "Marți", "Miercuri", "Joi", "Vineri", "Sâmbătă"];
    const dayName = weekDays[date.getDay()];
    
    const daySchedule = schedule.workSchedule?.[dayName];
    if (daySchedule && !daySchedule.isClosed && daySchedule.start && daySchedule.end) {
      const [startHour, startMinute] = daySchedule.start.split(':').map(Number);
      const [endHour, endMinute] = daySchedule.end.split(':').map(Number);
      
      let calculatedMinHour, calculatedMinMinute;
      if (isToday) {
        const { minHour: todayMinHour, minMinute: todayMinMinute } = getMinTimeForToday();
        calculatedMinHour = Math.max(startHour, todayMinHour);
        calculatedMinMinute = calculatedMinHour === todayMinHour ? todayMinMinute : 
                              (calculatedMinHour === startHour ? startMinute : 0);
      } else {
        calculatedMinHour = startHour;
        calculatedMinMinute = startMinute;
      }
      
      let finalMinTime = new Date(`2000-01-01T${calculatedMinHour.toString().padStart(2, '0')}:${calculatedMinMinute.toString().padStart(2, '0')}`);
      let finalMaxTime = new Date(`2000-01-01T${endHour.toString().padStart(2, '0')}:${endMinute.toString().padStart(2, '0')}`);

      // Intersectăm cu programul angajatului dacă există
      if (employeeSchedule && employeeSchedule.start && employeeSchedule.end) {
        const [empStartHour, empStartMinute] = employeeSchedule.start.split(':').map(Number);
        const [empEndHour, empEndMinute] = employeeSchedule.end.split(':').map(Number);
        
        const empMinTime = new Date(`2000-01-01T${empStartHour.toString().padStart(2, '0')}:${empStartMinute.toString().padStart(2, '0')}`);
        const empMaxTime = new Date(`2000-01-01T${empEndHour.toString().padStart(2, '0')}:${empEndMinute.toString().padStart(2, '0')}`);
        
        // Luăm intersecția intervalelor (cel mai târziu start și cel mai devreme end)
        finalMinTime = new Date(Math.max(finalMinTime.getTime(), empMinTime.getTime()));
        finalMaxTime = new Date(Math.min(finalMaxTime.getTime(), empMaxTime.getTime()));
      }

      return { minTime: finalMinTime, maxTime: finalMaxTime };
    }

    // Dacă ziua este închisă, returnăm un interval invalid pentru a preveni selectarea
    return {
      minTime: new Date('2000-01-01T23:59'),
      maxTime: new Date('2000-01-01T23:59')
    };
  };

  // Generăm orele disponibile pentru o dată selectată
  const getAvailableTimeSlots = () => {
    if (!appointment.date) return [];
    
    const { minTime, maxTime } = getAvailableHours(appointment.date);
    const slots = [];
    
    // Dacă nu avem un interval valid, returnăm array gol
    if (minTime >= maxTime) {
      return [];
    }
    
    const start = new Date(minTime);
    const end = new Date(maxTime);
    
    // Calculăm durata totală a serviciilor selectate
    const selectedServicesData = services.filter(service => 
      appointment.selectedServices.includes(service.id)
    );
    const totalDuration = selectedServicesData.reduce((total, service) => total + service.duration, 0);
    
    while (start <= end) {
      const timeString = `${start.getHours().toString().padStart(2, '0')}:${start.getMinutes().toString().padStart(2, '0')}`;
      const timeValue = new Date(`2000-01-01T${timeString}`);
      
      // Calculăm ora de terminare a serviciului
      const serviceEndTime = new Date(start.getTime() + totalDuration * 60000);
      
      // Verificăm dacă serviciul se termină înainte de ora de închidere
      if (serviceEndTime <= end) {
        // Verificăm dacă acest slot este disponibil (pentru specialist și client)
        const isSlotAvailable = checkTimeSlotAvailability(appointment.date, timeValue, totalDuration);
        
        if (isSlotAvailable) {
          slots.push({ label: timeString, value: timeValue });
        }
      }
      
      start.setMinutes(start.getMinutes() + 15); // Interval de 15 minute
    }
    
    return slots;
  };

  // Funcție pentru verificarea disponibilității unui slot orar
  const checkTimeSlotAvailability = (date: Date, time: Date, duration: number) => {
    if (!appointment.employeeId) return true;
    
    const startDateTime = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      time.getHours(),
      time.getMinutes()
    );
    
    const endDateTime = new Date(startDateTime.getTime() + duration * 60000);
    
    // Verificăm conflictele cu programările existente
    const hasAppointmentConflict = appointments.some((existingAppointment: any) => {
      // Verificăm doar programările cu status activ
      if (existingAppointment.statusId !== 1 && existingAppointment.statusId !== 4) {
        return false;
      }
      
      const existingStart = new Date(existingAppointment.date);
      const existingEnd = new Date(existingStart.getTime() + existingAppointment.duration * 60000);
      
      // Verificăm suprapunerea temporală
      const hasTimeOverlap = startDateTime < existingEnd && endDateTime > existingStart;
      
      if (!hasTimeOverlap) return false;
      
      // Verificăm conflictul cu specialistul selectat
      if (existingAppointment.employeeId === appointment.employeeId) {
        return true; // Conflict cu specialistul
      }
      
      return false; // Nu este conflict cu specialistul
    });
    
    // Verificăm conflictele cu lock-urile active (de la alți utilizatori)
    const hasLockConflict = activeLocks.some((lock: any) => {
      // Excludem lock-urile proprii
      if (lock.sessionId === sessionId) {
        return false;
      }
      
      // Verificăm doar lock-urile pentru același angajat
      if (lock.employeeId !== appointment.employeeId) {
        return false;
      }
      
      const lockStart = new Date(lock.date);
      const lockEnd = new Date(lockStart.getTime() + lock.duration * 60000);
      
      // Verificăm suprapunerea temporală
      return startDateTime < lockEnd && endDateTime > lockStart;
    });
    
    return !hasAppointmentConflict && !hasLockConflict;
  };

  const textFieldSx = {
    '& .MuiOutlinedInput-root': {
      '& fieldset': {
        borderColor: '#1a1a66',
      },
      '&:hover fieldset': {
        borderColor: '#333399',
      },
      '&.Mui-focused fieldset': {
        borderColor: '#333399',
      },
    },
    '& .MuiInputLabel-root': {
      color: '#333',
      '&.Mui-focused': {
        color: '#333399',
      },
    },
    '& .MuiOutlinedInput-input': {
      color: '#333',
    },
  };

  const canGoToNextStep = () => {
    // Pentru locațiile single, renumerotăm pașii
    if (locations.length === 1) {
      switch (step) {
        case 1: return appointment.selectedServices.length > 0; // servicii
        case 2: return appointment.employeeId; // angajat
        case 3: return appointment.date; // data
        case 4: return appointment.time; // ora
        case 5: return clientInfo.firstName && clientInfo.lastName && clientInfo.phone && clientInfo.email; // contact
        default: return false;
      }
    }
    
    // Pentru locații multiple, numerotarea originală
    switch (step) {
      case 1: return selectedLocation !== null;
      case 2: return appointment.selectedServices.length > 0;
      case 3: return appointment.employeeId;
      case 4: return appointment.date;
      case 5: return appointment.time;
      case 6: return clientInfo.firstName && clientInfo.lastName && clientInfo.phone && clientInfo.email;
      default: return false;
    }
  };

  const renderStepContent = () => {
    // Pentru locațiile single, pasul 1 = servicii
    if (locations.length === 1) {
      switch (step) {
        case 1: return renderServicesStep();
        case 2: return renderEmployeesStep();
        case 3: return renderDateStep();
        case 4: return renderTimeStep(); 
        case 5: return renderContactStep();
        default: return null;
      }
    }

    // Pentru locații multiple, pasul 1 = locație
    switch (step) {
      case 1:
        return (
          <Box>
            {locations.length === 0 ? (
              <Box sx={{ 
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                minHeight: '300px',
                textAlign: 'center'
              }}>
                <Typography 
                  variant="h6" 
                  sx={{ 
                    color: '#333',
                    fontSize: { xs: '1rem', md: '1.1rem' },
                    fontStyle: 'italic'
                  }}
                >
                  Momentan nu sunt locații configurate.
                </Typography>
              </Box>
            ) : (
              <Grid container spacing={2}>
                {locations.map((location: any) => (
                  <Grid item xs={12} sm={6} md={4} lg={2.4} key={location.id}>
                    <Card
                      sx={{
                        cursor: "pointer",
                        height: "100%",
                        borderRadius: 4,
                        color: selectedLocation?.id === location.id 
                          ? "white" 
                          : '#1a1a66',
                        backgroundColor: selectedLocation?.id === location.id
                          ? '#1a1a66'
                          : '#f8f9fa',
                        "&:hover": { 
                          backgroundColor: '#333399',
                          color: "white"
                        },
                        border: selectedLocation?.id === location.id
                          ? `2px solid #1a1a66`
                          : "2px solid transparent",
                        transition: "all 0.3s ease",
                      }}
                      onClick={() => {
                        setSelectedLocation(location);
                        setAppointment(prev => ({ ...prev, date: null, time: null, employeeId: "", selectedServices: [] }));
                      }}
                    >
                      <CardContent sx={{ 
                        textAlign: "center", 
                        p: { xs: 2, md: 3 }, 
                        "&:last-child": { pb: { xs: 2, md: 3 } },
                        display: 'flex', 
                        flexDirection: 'column', 
                        justifyContent: 'center', 
                        alignItems: 'center',
                        height: { xs: "80px", md: "90px" },
                        minHeight: { xs: "80px", md: "90px" }
                      }}>
                        <Typography variant="subtitle1" fontWeight="bold" sx={{ fontSize: { xs: '0.75rem', md: '0.875rem' } }}>
                          {location.name}
                        </Typography>
                        <Typography variant="body2" sx={{ fontSize: { xs: '0.65rem', md: '0.75rem' }, mt: 0.5 }}>
                          {location.address}, {location.city}
                        </Typography>
                      </CardContent>
                    </Card>
                  </Grid>
                ))}
              </Grid>
            )}
          </Box>
        );

      case 2:
        return renderServicesStep();

      case 3:
        return renderEmployeesStep();

      case 4:
        return renderDateStep();

      case 5:
        return renderTimeStep();

      case 6:
        return renderContactStep();

      default:
        return null;
    }
  };

  const renderServicesStep = () => {
    return (
      <Box>
        {serviceTypes
          .filter((type) => services.some((service) => service.serviceType?.name === type))
          .length === 0 ? (
          <Box sx={{ 
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            minHeight: '300px',
            textAlign: 'center'
          }}>
            <Typography 
              variant="h6" 
              sx={{ 
                color: '#333',
                fontSize: { xs: '1rem', md: '1.1rem' },
                fontStyle: 'italic'
              }}
            >
              Momentan nu sunt servicii configurate.
            </Typography>
          </Box>
        ) : (
          serviceTypes
            .filter((type) => services.some((service) => service.serviceType?.name === type))
            .map((type) => (
              <Box key={type} sx={{ mb: { xs: 4, md: 5 } }}>
                <Typography variant="h6" fontWeight="bold" sx={{ mb: 2, color: '#333', fontSize: { xs: '0.75rem', md: '0.85rem' } }}>
                  {type}
                </Typography>
                <Grid container spacing={2}>
                  {services
                    .filter((service) => service.serviceType?.name === type)
                    .map((service: any) => (
                      <Grid item xs={12} sm={6} md={4} lg={12/7} key={service.id}>
                        <Card
                          sx={{
                            cursor: "pointer",
                            height: "100%",
                            borderRadius: 4,
                            color: appointment.selectedServices.includes(service.id) 
                              ? "white" 
                              : '#1a1a66',
                            backgroundColor: appointment.selectedServices.includes(service.id)
                              ? '#1a1a66'
                              : '#f8f9fa',
                            "&:hover": { 
                              backgroundColor: '#333399',
                              color: "white"
                            },
                            border: appointment.selectedServices.includes(service.id)
                              ? `2px solid #1a1a66`
                              : "2px solid transparent",
                            transition: "all 0.3s ease",
                          }}
                          onClick={() => handleServiceSelect(service.id)}
                        >
                          <CardContent sx={{ 
                            textAlign: "center", 
                            p: { xs: 2, md: 3 }, 
                            "&:last-child": { pb: { xs: 2, md: 3 } },
                            display: 'flex', 
                            flexDirection: 'column', 
                            justifyContent: 'center', 
                            alignItems: 'center',
                            height: { xs: "70px", md: "80px" },
                            minHeight: { xs: "70px", md: "80px" }
                          }}>
                            <Typography variant="subtitle1" fontWeight="bold" sx={{ mb: 1, fontSize: { xs: '0.65rem', md: '0.75rem' } }}>
                              {service.name} ({service.duration} min)
                            </Typography>
                            <Typography variant="h6" fontWeight="bold" sx={{ fontSize: { xs: '0.65rem', md: '0.75rem' } }}>
                              {service.price} lei
                            </Typography>
                          </CardContent>
                        </Card>
                      </Grid>
                    ))}
                </Grid>
              </Box>
            ))
        )}
      </Box>
    );
  };

  const renderEmployeesStep = () => {
    return (
      <Box>
        {filteredEmployees.length === 0 ? (
          <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
            <Typography variant="body1" color="text.secondary" textAlign="center">
              {appointment.selectedServices.length === 0 
                ? "Selectați mai întâi serviciile pentru a vedea angajații disponibili."
                : "Nu există angajați disponibili pentru serviciile selectate."
              }
            </Typography>
          </Box>
        ) : (
          <Grid container spacing={2}>
            {filteredEmployees.map((employee: any) => (
              <Grid item xs={12} sm={6} md={4} lg={3} key={employee.id}>
                <Card
                  sx={{
                    cursor: "pointer",
                    height: "100%",
                    borderRadius: 4,
                    color: appointment.employeeId === employee.id 
                      ? "white" 
                      : '#1a1a66',
                    backgroundColor: appointment.employeeId === employee.id
                      ? '#1a1a66'
                      : '#f8f9fa',
                    "&:hover": { 
                      backgroundColor: '#333399',
                      color: "white"
                    },
                    border: appointment.employeeId === employee.id
                      ? `2px solid #1a1a66`
                      : "2px solid transparent",
                    transition: "all 0.3s ease",
                  }}
                  onClick={() => {
                    setAppointment({ 
                      ...appointment, 
                      employeeId: employee.id,
                      date: null, // Resetăm data când se schimbă angajatul
                      time: null  // Resetăm și ora
                    });
                  }}
                >
                  <CardContent sx={{ 
                    textAlign: "center", 
                    p: { xs: 2, md: 3 }, 
                    "&:last-child": { pb: { xs: 2, md: 3 } },
                    display: 'flex', 
                    flexDirection: 'column', 
                    justifyContent: 'center', 
                    alignItems: 'center',
                    height: { xs: "80px", md: "90px" },
                    minHeight: { xs: "80px", md: "90px" }
                  }}>
                    <Typography variant="subtitle1" fontWeight="bold" sx={{ fontSize: { xs: '0.75rem', md: '0.875rem' } }}>
                      {employee.firstName} {employee.lastName}
                    </Typography>
                    <Typography variant="body2" sx={{ fontSize: { xs: '0.65rem', md: '0.75rem' }, mt: 0.5 }}>
                      {employee.employeeType?.name || 'Angajat'}
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        )}
      </Box>
    );
  };

  const renderDateStep = () => {
    return (
      <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={ro}>
        <Box 
          display="flex" 
          justifyContent="center"
          mb={{ xs: 3, md: 5 }}
        >
          <Box>
            <StaticDatePicker
              value={appointment.date}
              onChange={(newValue) => {
                setAppointment({ 
                  ...appointment, 
                  date: newValue,
                  time: null
                });
              }}
              shouldDisableDate={isDateDisabled}
              slotProps={{ 
                actionBar: {
                  actions: []
                },
                toolbar: {
                  hidden: true
                }
              }}
              sx={{
                '& .MuiPickersDay-root': {
                  color: '#333',
                  fontWeight: '500',
                  border: 'none',
                  '&:not(.Mui-disabled)': {
                    backgroundColor: 'rgba(26, 26, 102, 0.05)',
                    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
                  },
                  '&.Mui-selected': {
                    backgroundColor: '#1a1a66',
                    color: '#fff',
                    fontWeight: 'bold',
                    '&:hover': {
                      backgroundColor: '#333399',
                    },
                  },
                  '&:hover:not(.Mui-disabled):not(.Mui-selected)': {
                    backgroundColor: 'rgba(26, 26, 102, 0.1)',
                    transform: 'scale(1.05)',
                    transition: 'all 0.2s ease',
                  },
                  '&.Mui-disabled': {
                    backgroundColor: 'transparent',
                    color: 'rgba(0, 0, 0, 0.3)',
                    border: 'none',
                    boxShadow: 'none',
                  },
                  '&.MuiPickersDay-today': {
                    border: '2px solid #1a1a66',
                    fontWeight: 'bold',
                  },
                },
                '& .MuiPickersCalendarHeader-label': {
                  color: 'inherit',
                },
                '& .MuiPickersCalendarHeader-root .MuiIconButton-root': {
                  color: 'inherit',
                },
                '& .MuiDayCalendar-weekDayLabel': {
                  color: 'inherit',
                },
                '& .MuiPickersArrowSwitcher-root .MuiIconButton-root': {
                  color: 'inherit',
                },
                backgroundColor: '#fff',
                borderRadius: 2,
                boxShadow: '0 4px 20px rgba(0, 0, 0, 0.1)',
              }}
            />
          </Box>
        </Box>
      </LocalizationProvider>
    );
  };

  const renderTimeStep = () => {
    const timeSlots = getAvailableTimeSlots();
    
    return (
      <Box>
        {timeSlots.length === 0 ? (
          <Typography 
            variant="body1" 
            textAlign="center" 
            sx={{ 
              color: '#333',
              mb: 3
            }}
          >
            Nu există ore disponibile pentru data selectată.
          </Typography>
        ) : (
          <Grid container spacing={2}>
            {timeSlots.map((slot: any) => (
              <Grid item xs={6} sm={4} md={3} lg={2} key={slot.label}>
                <Card
                  sx={{
                    cursor: "pointer",
                    height: "100%",
                    borderRadius: 4,
                    color: appointment.time?.getTime() === slot.value.getTime()
                      ? "white" 
                      : '#1a1a66',
                    backgroundColor: appointment.time?.getTime() === slot.value.getTime()
                      ? '#1a1a66'
                      : '#f8f9fa',
                    "&:hover": { 
                      color: "white", 
                      backgroundColor: '#4a4a99' 
                    },
                    border: appointment.time?.getTime() === slot.value.getTime()
                      ? '2px solid #1a1a66'
                      : "2px solid transparent",
                    transition: "all 0.3s ease",
                  }}
                  onClick={async () => {
                    // Calculăm durata totală
                    const selectedServicesData = services.filter(service => 
                      appointment.selectedServices.includes(service.id)
                    );
                    const totalDuration = selectedServicesData.reduce((total, service) => total + service.duration, 0);

                    // Rezervăm slotul
                    const reserved = await reserveSlot(
                      appointment.employeeId,
                      appointment.date!,
                      slot.value,
                      totalDuration
                    );

                    // Setăm ora doar dacă rezervarea a avut succes
                    if (reserved) {
                      setAppointment({ 
                        ...appointment, 
                        time: slot.value
                      });
                    }
                  }}
                >
                  <CardContent
                    sx={{
                      textAlign: "center", 
                      p: { xs: 1, md: 3 },
                      "&:last-child": { pb: { xs: 1, md: 3 } },
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "center",
                      alignItems: "center",
                      height: { xs: "60px", md: "70px" },
                      minHeight: { xs: "60px", md: "70px" }
                    }}
                  >
                    <Typography 
                      variant="subtitle1" 
                      fontWeight="bold" 
                      sx={{ 
                        fontSize: { xs: '0.75rem', md: '0.875rem' }
                      }}
                    >
                      {slot.label}
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        )}
      </Box>
    );
  };

  const renderContactStep = () => {
    return (
      <Box>
        <Grid container spacing={3}>
          <Grid item xs={12} md={6}>
            <TextField
              label="Prenume *"
              value={clientInfo.firstName}
              onChange={(e) => setClientInfo({ ...clientInfo, firstName: e.target.value })}
              fullWidth
              sx={textFieldSx}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="Nume *"
              value={clientInfo.lastName}
              onChange={(e) => setClientInfo({ ...clientInfo, lastName: e.target.value })}
              fullWidth
              sx={textFieldSx}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="Telefon *"
              value={clientInfo.phone}
              onChange={(e) => setClientInfo({ ...clientInfo, phone: e.target.value })}
              fullWidth
              sx={textFieldSx}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="Email *"
              type="email"
              value={clientInfo.email}
              onChange={(e) => setClientInfo({ ...clientInfo, email: e.target.value })}
              fullWidth
              sx={textFieldSx}
            />
          </Grid>
        </Grid>
        
        {/* Sumarul programării */}
        <Box sx={{ mt: 4, p: 3, backgroundColor: '#f8f9fa', borderRadius: 2 }}>
          <Typography variant="h6" fontWeight="bold" sx={{ mb: 2, color: '#1a1a66' }}>
            Sumarul programării
          </Typography>
          
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>Data:</strong> {appointment.date?.toLocaleDateString('ro-RO')}, {appointment.time?.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}
          </Typography>
          
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>Angajat:</strong> {employees.find(emp => emp.id === appointment.employeeId)?.firstName} {employees.find(emp => emp.id === appointment.employeeId)?.lastName}
          </Typography>
          
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>Servicii:</strong> {appointment.selectedServices.map(serviceId => {
              const service = services.find(s => s.id === serviceId);
              return service?.name;
            }).filter(Boolean).join(', ')}
          </Typography>
          
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>Preț:</strong> {totalPrice} lei
          </Typography>
          
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>Durată:</strong> {totalDuration} min.
          </Typography>
        </Box>
      </Box>
    );
  };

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
            '.swal2-icon': {
              width: '4rem !important',
              height: '4rem !important',
              margin: '1rem auto 0.5rem !important',
            },
            '.swal2-html-container': {
              margin: '0.5rem 0 !important',
            },
          },
        }}
      />
    <Box sx={{ 
      py: 4, 
      px: 5,
      backgroundColor: '#ffffff',
      color: '#000000',
      minHeight: '100vh'
    }}>
      {/* Header */}
      <Box textAlign="center" mb={1}>
        <Box display="flex" alignItems="center" justifyContent="center" gap={2} mb={4}>
          {businessLogo && (
            <Box
              component="img"
              src={businessLogo}
              alt="Logo Business"
              sx={{
                width: { xs: 40, md: 60 },
                height: { xs: 40, md: 60 },
                objectFit: 'contain',
                borderRadius: 1,
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
              }}
            />
          )}
          <Typography variant="h3" fontWeight="bold" sx={{ color: '#1a1a66', fontSize: { xs: '1.1rem', md: '1.7rem' } }}>
            {businessName ? `Programări Online - ${businessName}` : "Programări Online"}
          </Typography>
        </Box>

        {/* Navigation */}
        <Box display="flex" justifyContent={step === 1 ? "flex-end" : "space-between"} alignItems="center" mb={4}>
          {step > 1 && (
            <Button
              variant="contained"
              startIcon={<ArrowBack />}
              onClick={() => setStep(step - 1)}
              sx={{ 
                background: "#1a1a66", 
                "&:hover": { background: "#333399" }, 
                textTransform: 'none',
                fontSize: { xs: '0.75rem', sm: '0.875rem' }
              }}
            >
              Înapoi
            </Button>
          )}

          {locations.length > 1 ? (
            // Dacă există mai multe locații
            step < 6 ? (
              <Button
                variant="contained"
                endIcon={<ArrowForward />}
                onClick={() => setStep(step + 1)}
                disabled={!canGoToNextStep()}
                sx={{ 
                  backgroundColor: !canGoToNextStep() ? '#cccccc' : '#1a1a66',
                  '&:hover': { backgroundColor: !canGoToNextStep() ? '#cccccc' : '#333399' },
                  cursor: !canGoToNextStep() ? 'not-allowed' : 'pointer',
                  textTransform: 'none',
                  fontSize: { xs: '0.75rem', sm: '0.875rem' }
                }}
              >
                Continuă
              </Button>
            ) : (
              <Button
                variant="contained"
                startIcon={<Save />}
                onClick={handleSubmit}
                disabled={!canGoToNextStep() || isSubmitting}
                sx={{ 
                  backgroundColor: (!canGoToNextStep() || isSubmitting) ? '#cccccc' : '#1a1a66',
                  '&:hover': { backgroundColor: (!canGoToNextStep() || isSubmitting) ? '#cccccc' : '#333399' },
                  cursor: (!canGoToNextStep() || isSubmitting) ? 'not-allowed' : 'pointer',
                  textTransform: 'none',
                  fontSize: { xs: '0.75rem', sm: '0.875rem' }
                }}
              >
                {isSubmitting ? 'Se procesează...' : 'Confirmă'}
              </Button>
            )
          ) : (
            // Dacă există doar o locație
            step < 5 ? (
              <Button
                variant="contained"
                endIcon={<ArrowForward />}
                onClick={() => setStep(step + 1)}
                disabled={!canGoToNextStep()}
                sx={{ 
                  backgroundColor: !canGoToNextStep() ? '#cccccc' : '#1a1a66',
                  '&:hover': { backgroundColor: !canGoToNextStep() ? '#cccccc' : '#333399' },
                  cursor: !canGoToNextStep() ? 'not-allowed' : 'pointer',
                  textTransform: 'none',
                  fontSize: { xs: '0.75rem', sm: '0.875rem' }
                }}
              >
                Continuă
              </Button>
            ) : (
              <Button
                variant="contained"
                startIcon={<Save />}
                onClick={handleSubmit}
                disabled={!canGoToNextStep() || isSubmitting}
                sx={{ 
                  backgroundColor: (!canGoToNextStep() || isSubmitting) ? '#cccccc' : '#1a1a66',
                  '&:hover': { backgroundColor: (!canGoToNextStep() || isSubmitting) ? '#cccccc' : '#333399' },
                  cursor: (!canGoToNextStep() || isSubmitting) ? 'not-allowed' : 'pointer',
                  textTransform: 'none',
                  fontSize: { xs: '0.75rem', sm: '0.875rem' }
                }}
              >
                {isSubmitting ? 'Se procesează...' : 'Confirmă'}
              </Button>
            )
          )}
          </Box>

        <Box display="flex" justifyContent="center" alignItems="center" gap={{ xs: 1, md: 2 }} mb={3}>
          {locations.length > 1 ? (
            // Dacă există mai multe locații, afișăm toți pașii
            [1, 2, 3, 4, 5, 6].map((stepNumber) => (
              <React.Fragment key={stepNumber}>
                <Box
                  sx={{
                    width: { xs: 30, md: 40 },
                    height: { xs: 30, md: 40 },
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: step >= stepNumber 
                      ? '#1a1a66'
                      : '#f5f5f5',
                    color: step >= stepNumber ? 'white' : '#999',
                    fontWeight: 'bold',
                    fontSize: { xs: '0.65rem', md: '0.85rem' }
                  }}
                >
                  {step > stepNumber ? <CheckCircle sx={{ fontSize: { xs: '0.85rem', md: '1.3rem' } }} /> : stepNumber}
                </Box>
                {stepNumber < 6 && (
                  <Box
                    sx={{
                      width: { xs: 25, md: 40 },
                      height: 2,
                      backgroundColor: step > stepNumber 
                        ? '#1a1a66'
                        : '#f5f5f5'
                    }}
                  />
                )}
              </React.Fragment>
            ))
          ) : (
            // Dacă există doar o locație, sărim pasul de selecție
            [1, 2, 3, 4, 5].map((stepNumber) => (
              <React.Fragment key={stepNumber}>
                <Box
                  sx={{
                    width: { xs: 30, md: 40 },
                    height: { xs: 30, md: 40 },
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: step >= stepNumber 
                      ? '#1a1a66'
                      : '#f5f5f5',
                    color: step >= stepNumber ? 'white' : '#999',
                    fontWeight: 'bold',
                    fontSize: { xs: '0.65rem', md: '0.85rem' }
                  }}
                >
                  {step > stepNumber ? <CheckCircle sx={{ fontSize: { xs: '0.85rem', md: '1.3rem' } }} /> : stepNumber}
                </Box>
                {stepNumber < 5 && (
                  <Box
                    sx={{
                      width: { xs: 25, md: 40 },
                      height: 2,
                      backgroundColor: step > stepNumber 
                        ? '#1a1a66'
                        : '#f5f5f5'
                    }}
                  />
                )}
              </React.Fragment>
            ))
          )}
        </Box>
        <Typography variant="subtitle1" sx={{ 
          color: '#666', 
          fontSize: { xs: '0.75rem', md: '0.85rem' },
          mb: 3
        }}>
          {locations.length > 1 ? (
            <>
              {step === 1 && "Pasul 1: Selectați locația"}
              {step === 2 && "Pasul 2: Selectați serviciile"}
              {step === 3 && "Pasul 3: Selectați angajatul"}
              {step === 4 && "Pasul 4: Alegeți data"}
              {step === 5 && "Pasul 5: Alegeți ora"}
              {step === 6 && "Pasul 6: Completați datele de contact"}
            </>
          ) : (
            <>
              {step === 1 && "Pasul 1: Selectați serviciile"}
              {step === 2 && "Pasul 2: Selectați angajatul"}
              {step === 3 && "Pasul 3: Alegeți data"}
              {step === 4 && "Pasul 4: Alegeți ora"}
              {step === 5 && "Pasul 5: Completați datele de contact"}
            </>
          )}
        </Typography>
      </Box>

      {/* Content */}
      <Box mb={{ xs: 3, md: 4 }}>
        {renderStepContent()}
      </Box>


      
      <Box textAlign="center" mt={2.5}>
        {/* Politica de confidențialitate și Termenii și condițiile */}
        <Typography 
          variant="caption" 
          sx={{ 
            color: '#666',
            fontSize: { xs: '0.6rem', md: '0.65rem' },
            lineHeight: 1.5,
            display: 'block',
            mb: 1
          }}
        >
          Prin confirmarea programării sunteți de acord cu{' '}
          <Typography 
            component="a"
            href="https://axd-aphrodite.com/terms.html"
            target="_blank"
            rel="noopener noreferrer"
            variant="caption"
            sx={{ 
              color: '#1a1a66',
              fontSize: { xs: '0.6rem', md: '0.65rem' },
              textDecoration: 'underline',
              '&:hover': {
                opacity: 0.8
              }
            }}
          >
            termenii și condițiile
          </Typography>
          {' '}și cu prelucrarea datelor personale în conformitate cu{' '}
          <Typography 
            component="a"
            href="https://axd-aphrodite.com/privacy.html"
            target="_blank"
            rel="noopener noreferrer"
            variant="caption"
            sx={{ 
              color: '#1a1a66',
              fontSize: { xs: '0.6rem', md: '0.65rem' },
              textDecoration: 'underline',
              '&:hover': {
                opacity: 0.8
              }
            }}
          >
            politica de confidențialitate
          </Typography>
          {' '}.
        </Typography>
        
        <Box 
          display="flex" 
          alignItems="center" 
          justifyContent="center" 
          gap={0.5}
        >
          <Typography 
            component="a"
            href="https://axd-aphrodite.com"
            target="_blank"
            rel="noopener noreferrer"
            variant="caption" 
            sx={{ 
              color: '#666',
              fontSize: { xs: '0.6rem', md: '0.65rem' },
              lineHeight: 1.5,
              textDecoration: 'none',
              '&:hover': {
                textDecoration: 'underline',
                opacity: 1
              }
            }}
          >
            Aphrodite
          </Typography>
        </Box>
      </Box>
    </Box>
    </>
  );
};

export default OnlineBooking;
