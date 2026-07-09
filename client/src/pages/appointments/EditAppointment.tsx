import React, { useEffect, useState, useContext, useRef } from "react";
import { Box, Button, Typography, Card, CardContent, Grid, Autocomplete, TextField } from "@mui/material";
import { StaticDatePicker, LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";

import { useNavigate, useParams } from "react-router-dom";
import api from "../../api/api";
import { ro } from "date-fns/locale";
import Swal from "sweetalert2";

import { GlobalStyles } from "@mui/material";
import { ThemeContext } from '../../context/ThemeContext';
import { ArrowBack, Save, CheckCircle, ArrowForward } from "@mui/icons-material";
import { NotificationContext } from "../../context/NotificationContext";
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

const EditAppointment: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { fetchNotifications } = useContext(NotificationContext);
  const { notifyDataChange, socket } = useSocket();
  const { selectedLocationId } = useLocationContext();
  const { id } = useParams<{ id: string }>();
  const [sessionId] = useState(generateSessionId());

  const [appointment, setAppointment] = useState({
    date: null as Date | null,
    time: null as Date | null,
    clientId: "",
    employeeId: "",
    selectedServices: [] as number[],
  });

  const [clients, setClients] = useState([]);
  const [employees, setEmployees] = useState([]);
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
  const [step, setStep] = useState(1); // 1: servicii, 2: angajat si client, 3: data, 4: ora
  const [isSubmitting, setIsSubmitting] = useState(false);

  const navigate = useNavigate();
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
        locationId: selectedLocationId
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
            confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
            confirmButtonText: 'OK',
            background: darkMode ? '#333333' : '#fff',
            color: darkMode ? '#fff' : 'inherit'
          });
        } else if (errorType === 'slot_taken') {
          Swal.fire({
            title: 'Slot ocupat',
            text: 'Acest slot nu mai este disponibil. Vă rugăm să reîmprospătați orele disponibile.',
            icon: 'warning',
            confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
            confirmButtonText: 'OK',
            background: darkMode ? '#333333' : '#fff',
            color: darkMode ? '#fff' : 'inherit'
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
    if (!selectedLocationId) return;
    
    try {
      const response = await api.get('/slot-locks', {
        params: { locationId: selectedLocationId }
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

  // Polling pentru lock-uri - reîncărcăm la fiecare 10 secunde când suntem pe pașii 3 sau 4 (selectare dată/oră)
  useEffect(() => {
    if ((step === 3 || step === 4) && appointment.employeeId) {
      const interval = setInterval(() => {
        fetchActiveLocks();
      }, 10000); // 10 secunde

      return () => clearInterval(interval);
    }
  }, [step, appointment.employeeId]);

  useEffect(() => {
    api.get(`/appointments/${id}`)
      .then(response => {
        const appointmentData = response.data;
        const appointmentDate = new Date(appointmentData.date);
        
        // Creăm time în același format ca slot.value pentru a funcționa comparația
        const timeString = `${appointmentDate.getHours().toString().padStart(2, '0')}:${appointmentDate.getMinutes().toString().padStart(2, '0')}`;
        const timeValue = new Date(`2000-01-01T${timeString}`);
        
        setAppointment({
          date: appointmentDate,
          time: timeValue,
          clientId: appointmentData.clientId,
          employeeId: appointmentData.employeeId,
          selectedServices: appointmentData.appointmentServices.map((s: any) => s.serviceId),
        });
        
        // Marcăm că datele inițiale au fost încărcate
        setIsInitialDataLoaded(true);
      })
      .catch(error => {
        // Dacă programarea nu există, redirecționează la pagina de programări
        if (error.response?.status === 404 || error.response?.status === 400) {
          navigate("/appointments");
        } else {
          console.error("Eroare la încărcarea datelor programării:", error);
          navigate("/appointments");
        }
      })

    // Încărcăm toți angajații (fără filtrare)
    api.get("/employees")
      .then(response => {
        const allEmployees = response.data.filter((employee: any) => 
          employee.isWorking && employee.employeeServices?.length > 0
        );
        setEmployees(allEmployees);
      })
      .catch(() => {});

    // Încărcăm toți clienții (fără filtrare)
        api.get("/clients")
      .then(response => setClients(response.data))
          .catch(() => {});

    // Încărcăm toate programările pentru verificarea conflictelor
    api.get("/appointments")
      .then(response => setAppointments(response.data))
      .catch(() => {});

    api.get("/services")
      .then(response => setServices(response.data))

    api.get("/services/service-types")
      .then(response => {
        setServiceTypes(response.data.map((type: any) => type.name));
      })

    fetchSchedule();
    fetchActiveLocks();
  }, [id]);

  // Reîncarcă programul când se schimbă locația
  useEffect(() => {
    if (selectedLocationId) {
      fetchSchedule();
    }
  }, [selectedLocationId]);

  // Funcție separată pentru încărcarea programului
  const fetchSchedule = () => {
    if (!selectedLocationId) return;
    
    api.get("/schedule", { params: { locationId: selectedLocationId } })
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

  // Eliminăm useEffect-urile vechi pentru filtrarea angajaților și clienților
  // Păstrăm doar socket listener-ul pentru actualizări
  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = (data: { type: string, entityId?: string }) => {
      // Verificăm dacă modificarea este legată de program
      if (data.type === 'settings' && data.entityId === 'schedule') {
        fetchSchedule();
      }
      
      // Verificăm dacă modificarea este legată de angajați
      if (data.type === 'employees') {
        // Reîncărcăm toți angajații
        api.get("/employees")
          .then(response => {
            const allEmployees = response.data.filter((employee: any) => 
              (employee.employeeType?.name === 'Specialist' || employee.isAlsoSpecialist) && employee.isWorking
            );
            setEmployees(allEmployees);
          })
          .catch(() => {});
      }
      
      // Verificăm dacă modificarea este legată de clienți
      if (data.type === 'clients') {
        api.get("/clients")
          .then(response => setClients(response.data))
          .catch(() => {});
      }
      
      // Verificăm dacă modificarea este legată de programări
      if (data.type === 'appointments') {
        api.get("/appointments")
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
  }, [socket, id]);

  // Re-evaluare disponibilitate când se schimbă angajatul, clientul sau serviciile
  // Folosim un ref pentru a urmări dacă datele inițiale au fost încărcate
  const [isInitialDataLoaded, setIsInitialDataLoaded] = useState(false);
  const [lastKnownValues, setLastKnownValues] = useState({
    employeeId: "",
    clientId: "",
    selectedServices: [] as number[]
  });
  
  useEffect(() => {
    // Resetăm doar data când se schimbă serviciile, angajatul sau clientul (doar data, nu și ora)
    // Resetăm ora doar dacă se schimbă serviciile (pentru că durata poate fi diferită)
    if (isInitialDataLoaded && (
      lastKnownValues.employeeId !== appointment.employeeId ||
      lastKnownValues.clientId !== appointment.clientId ||
      JSON.stringify(lastKnownValues.selectedServices) !== JSON.stringify(appointment.selectedServices)
    )) {
      // Dacă se schimbă serviciile, resetăm și ora (durata se poate schimba)
      if (JSON.stringify(lastKnownValues.selectedServices) !== JSON.stringify(appointment.selectedServices)) {
        setAppointment(prev => ({ ...prev, time: null, date: null }));
      } else {
        // Dacă se schimbă doar angajatul sau clientul, resetăm doar data
        setAppointment(prev => ({ ...prev, date: null }));
      }
    }
    
    // Actualizăm valorile cunoscute
    setLastKnownValues({
      employeeId: appointment.employeeId,
      clientId: appointment.clientId,
      selectedServices: appointment.selectedServices
    });
  }, [appointment.employeeId, appointment.clientId, appointment.selectedServices, isInitialDataLoaded]);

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
        selectedServices: updatedServices
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (isSubmitting) return;

    const missingFields = [];
    if (!appointment.date) missingFields.push("Dată");
    if (!appointment.time) missingFields.push("Oră");
    if (!appointment.clientId) missingFields.push("Client");
    if (!appointment.employeeId) missingFields.push("Angajat");
    if (appointment.selectedServices.length === 0) missingFields.push("Servicii (minim un serviciu)");
    
    if (missingFields.length > 0) {
      const fieldText = missingFields.length === 1 ? "câmpul obligatoriu" : "câmpurile obligatorii";
      Swal.fire({
        title: 'Atenție!',
        text: `Completați ${fieldText}: ${missingFields.join(", ")}.`,
        icon: 'warning',
        confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
        confirmButtonText: 'Închide',
        width: window.innerWidth < 768 ? '90%' : '600px',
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

    const date = appointment.date && appointment.time
      ? new Date(
          appointment.date.getFullYear(),
          appointment.date.getMonth(),
          appointment.date.getDate(),
          appointment.time.getHours(),
          appointment.time.getMinutes()
        )
      : null;

    // Calculăm prețul și durata din serviciile selectate
    const selectedServicesData = services.filter(service => 
      appointment.selectedServices.includes(service.id)
    );
    const totalPrice = selectedServicesData.reduce((total, service) => total + service.price, 0);
    const totalDuration = selectedServicesData.reduce((total, service) => total + service.duration, 0);

    setIsSubmitting(true);
    api.post(`/appointments/${id}`, {
      date,
      clientId: appointment.clientId,
      employeeId: appointment.employeeId,
      price: totalPrice,
      duration: totalDuration,
      sessionId: sessionId,
      locationId: selectedLocationId,
      appointmentServices: appointment.selectedServices.map(serviceId => ({ serviceId }))
    })
      .then(async () => {
        // Notificăm alte tab-uri despre actualizarea programării
        notifyDataChange('appointments', id, 'update');
        
        await fetchNotifications();
        
        Swal.fire({
          title: 'Succes!',
          text: 'Programarea a fost actualizată cu succes!',
          icon: 'success',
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
        }).then(() => {
          navigate("/appointments");
        });
      })
      .catch((error) => {
        setIsSubmitting(false);
        let errorMessage = 'A apărut o eroare la actualizarea programării.';
        
        if (error.response?.status === 409) {
          const conflictType = error.response.data.type;
          if (conflictType === 'employee_conflict') {
            errorMessage = error.response.data.message || 'Angajatul este deja ocupat în acest interval orar!';
          } else if (conflictType === 'client_conflict') {
            errorMessage = error.response.data.message || 'Clientul are deja o programare în acest interval orar!';
          } else {
            errorMessage = error.response.data.message || errorMessage;
          }
        }
        
        Swal.fire({
          title: 'Eroare!',
          text: errorMessage,
          icon: 'error',
          confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
          confirmButtonText: 'Închide',
          width: window.innerWidth < 768 ? '90%' : '600px',
          background: darkMode ? '#333333' : '#fff',
          color: darkMode ? '#fff' : 'inherit',
          customClass: {
            popup: 'swal-mobile-popup',
            title: 'swal-mobile-title',
            htmlContainer: 'swal-mobile-text',
            confirmButton: 'swal-mobile-button'
          }
        });
      });
  };

  const groupedServices = services.reduce((acc, service) => {
    const type = service.serviceType?.name || 'Necunoscut';
    (acc[type] = acc[type] || []).push(service);
    return acc;
  }, {} as { [key: string]: any[] });

  const textFieldSx = {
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
        
        // Calculăm săptămâna curentă (pară sau impară)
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
          
          if (employeeDaySchedule && employeeDaySchedule.end) {
            endTime = employeeDaySchedule.end;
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
    // (doar dacă avem servicii, angajat și client selectat)
    if (appointment.selectedServices.length > 0 && appointment.employeeId && appointment.clientId) {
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
          
          // Verificăm conflicte cu programări (excluzând programarea curentă)
          const hasAppointmentConflict = appointments.some((existingAppointment: any) => {
            if (existingAppointment.id === Number(id)) return false;
            if (existingAppointment.statusId !== 1 && existingAppointment.statusId !== 4) return false;
            const existingStart = new Date(existingAppointment.date);
            const existingEnd = new Date(existingStart.getTime() + existingAppointment.duration * 60000);
            const hasTimeOverlap = startDateTime < existingEnd && endDateTime > existingStart;
            if (!hasTimeOverlap) return false;
            return existingAppointment.employeeId === appointment.employeeId || 
                   existingAppointment.clientId === appointment.clientId;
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

    // PRIORITATE: Verificăm programul angajatului selectat
    if (!appointment.employeeId) {
      return {
        minTime: new Date('2000-01-01T23:59'),
        maxTime: new Date('2000-01-01T23:59')
      };
    }

    const selectedEmployee = employees.find((emp: any) => emp.id === appointment.employeeId);
    if (!selectedEmployee || !(selectedEmployee as any).schedule) {
      return {
        minTime: new Date('2000-01-01T23:59'),
        maxTime: new Date('2000-01-01T23:59')
      };
    }

    const weekDays = ["Duminică", "Luni", "Marți", "Miercuri", "Joi", "Vineri", "Sâmbătă"];
    const dayName = weekDays[date.getDay()];
    
    // Calculăm săptămâna curentă (pară sau impară)
    const getWeekType = (date: Date) => {
      // Folosim epoca Unix (1 ianuarie 1970) ca punct de referință
      const epochStart = new Date('1970-01-01');
      const daysSinceEpoch = Math.floor((date.getTime() - epochStart.getTime()) / (24 * 60 * 60 * 1000));
      const weeksSinceEpoch = Math.floor(daysSinceEpoch / 7);
      return weeksSinceEpoch % 2 === 0 ? 'weekA' : 'weekB';
    };
    
    const weekType = getWeekType(date);
    
    const empSchedule = (selectedEmployee as any).schedule;
    const employeeSchedule = empSchedule[weekType] && empSchedule[weekType][dayName];
    
    // Dacă angajatul nu lucrează în această zi, returnăm interval invalid
    if (!employeeSchedule || employeeSchedule.isClosed) {
      return {
        minTime: new Date('2000-01-01T23:59'),
        maxTime: new Date('2000-01-01T23:59')
      };
    }

    const today = new Date();
    const isToday = date.getDate() === today.getDate() &&
                    date.getMonth() === today.getMonth() &&
                    date.getFullYear() === today.getFullYear();

    const formattedDate = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

    // Calculăm ora minimă pentru ziua curentă
    const getMinTimeForToday = () => {
      let minMinute = Math.ceil(today.getMinutes() / 15) * 15;
      let minHour = today.getHours();
      
      if (minMinute >= 60) {
        minMinute = 0;
        minHour += 1;
      }
      
      return { minHour, minMinute };
    };

    // Verificăm dacă avem program redus pentru această zi
    const reducedDay = schedule.yearlyReducedDays?.find(day => {
      if (day?.date?.includes('/')) {
        const [dayPart, monthPart] = day.date.split('/');
        return `${monthPart}-${dayPart}` === formattedDate;
      }
      return day?.date === formattedDate;
    });

    // Începem cu programul angajatului ca bază
    let baseStartHour = employeeSchedule.start ? parseInt(employeeSchedule.start.split(':')[0]) : 9;
    let baseStartMinute = employeeSchedule.start ? parseInt(employeeSchedule.start.split(':')[1]) : 0;
    let baseEndHour = employeeSchedule.end ? parseInt(employeeSchedule.end.split(':')[0]) : 17;
    let baseEndMinute = employeeSchedule.end ? parseInt(employeeSchedule.end.split(':')[1]) : 0;

    // Dacă avem program redus, intersectăm cu programul angajatului
    if (reducedDay && reducedDay.start && reducedDay.end) {
      const [reducedStartHour, reducedStartMinute] = reducedDay.start.split(':').map(Number);
      const [reducedEndHour, reducedEndMinute] = reducedDay.end.split(':').map(Number);
      
      // Luăm intersecția: cel mai târziu start și cel mai devreme end
      if (reducedStartHour > baseStartHour || (reducedStartHour === baseStartHour && reducedStartMinute > baseStartMinute)) {
        baseStartHour = reducedStartHour;
        baseStartMinute = reducedStartMinute;
      }
      
      if (reducedEndHour < baseEndHour || (reducedEndHour === baseEndHour && reducedEndMinute < baseEndMinute)) {
        baseEndHour = reducedEndHour;
        baseEndMinute = reducedEndMinute;
      }
    }

    // Calculăm ora minimă, ținând cont de ora curentă pentru ziua de azi
    let calculatedMinHour, calculatedMinMinute;
    if (isToday) {
      const { minHour: todayMinHour, minMinute: todayMinMinute } = getMinTimeForToday();
      calculatedMinHour = Math.max(baseStartHour, todayMinHour);
      calculatedMinMinute = calculatedMinHour === todayMinHour ? todayMinMinute : 
                            (calculatedMinHour === baseStartHour ? baseStartMinute : 0);
    } else {
      calculatedMinHour = baseStartHour;
      calculatedMinMinute = baseStartMinute;
    }
    
    const finalMinTime = new Date(`2000-01-01T${calculatedMinHour.toString().padStart(2, '0')}:${calculatedMinMinute.toString().padStart(2, '0')}`);
    const finalMaxTime = new Date(`2000-01-01T${baseEndHour.toString().padStart(2, '0')}:${baseEndMinute.toString().padStart(2, '0')}`);

    // Verificăm dacă intervalul este valid
    if (finalMinTime >= finalMaxTime) {
      return {
        minTime: new Date('2000-01-01T23:59'),
        maxTime: new Date('2000-01-01T23:59')
      };
    }

    return { minTime: finalMinTime, maxTime: finalMaxTime };
  };

  // Generăm orele disponibile pentru o dată selectată
  const getAvailableTimeSlots = () => {
    if (!appointment.date) return [];
    
    const { minTime, maxTime } = getAvailableHours(appointment.date);
    const slots = [];
    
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
        // Verificăm dacă acest slot este disponibil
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
    if (!appointment.employeeId || !appointment.clientId) return true;
    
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
      // Excludem programarea curentă din verificare
      if (existingAppointment.id === Number(id)) {
        return false;
      }
      
      // Verificăm doar programările cu status activ
      if (existingAppointment.statusId !== 1 && existingAppointment.statusId !== 4) {
        return false;
      }
      
      const existingStart = new Date(existingAppointment.date);
      const existingEnd = new Date(existingStart.getTime() + existingAppointment.duration * 60000);
      
      // Verificăm suprapunerea temporală
      const hasTimeOverlap = startDateTime < existingEnd && endDateTime > existingStart;
      
      if (!hasTimeOverlap) return false;
      
      // Verificăm conflictul cu angajatul selectat
      if (existingAppointment.employeeId === appointment.employeeId) {
        return true;
      }
      
      // Verificăm conflictul cu clientul selectat
      if (existingAppointment.clientId === appointment.clientId) {
        return true;
      }
      
      return false;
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

  const canGoToNextStep = () => {
    switch (step) {
      case 1: return appointment.selectedServices.length > 0;
      case 2: return appointment.employeeId && appointment.clientId;
      case 3: return appointment.date;
      case 4: return appointment.time;
      default: return false;
    }
  };

  const renderStepContent = () => {
    switch (step) {
      case 1:
        return (
          <Box>
            {serviceTypes
              .filter((category) => groupedServices[category] && groupedServices[category].length > 0)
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
                    color: darkMode ? '#fff' : 'inherit',
                    fontSize: { xs: '1rem', md: '1.1rem' },
                    fontStyle: 'italic'
                  }}
                >
                  Momentan nu sunt servicii configurate.
                </Typography>
              </Box>
            ) : (
              serviceTypes
                .filter((category) => groupedServices[category] && groupedServices[category].length > 0)
                .map((category) => (
                <Box key={category} sx={{ mb: { xs: 3, md: 5 } }}>
                  <Typography 
                    variant="subtitle2" 
                    fontWeight="bold" 
                    sx={{ 
                      mb: { xs: 1, md: 2 },
                      color: darkMode ? '#fff' : 'inherit',
                      fontSize: { xs: '0.9rem', md: '1rem' }
                    }}
                  >
                    {category}
                  </Typography>
                  <Grid container spacing={2}>
                    {groupedServices[category]?.map((service: any) => (
                      <Grid item xs={12} sm={6} md={4} lg={2} key={service.id}>
                        <Card
                          sx={{
                            cursor: "pointer",
                            height: "100%",
                            borderRadius: 4,
                            color: appointment.selectedServices.includes(service.id) 
                              ? "white" 
                              : darkMode ? '#fff' : '#1a1a66',
                            backgroundColor: appointment.selectedServices.includes(service.id)
                              ? darkMode ? '#3b82f6' : '#1a1a66'
                              : darkMode ? '#333333' : '#f8f9fa',
                            "&:hover": { 
                              color: "white", 
                              backgroundColor: darkMode ? '#60a5fa' : '#4a4a99' 
                            },
                            border: appointment.selectedServices.includes(service.id)
                              ? `2px solid ${darkMode ? '#3b82f6' : '#1a1a66'}`
                              : "2px solid transparent",
                            transition: "all 0.3s ease",
                          }}
                          onClick={() => handleServiceSelect(service.id)}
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
                              {service.name}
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

      case 2:
        return (
          <Box 
            display="flex" 
            flexDirection={{ xs: "column", md: "row" }}
            gap={{ xs: 3, md: 4 }}
          >
            <Box flex={{ xs: "1 1 100%", md: "1 1 48%" }}>
              <Autocomplete
                options={filteredEmployees}
                getOptionLabel={(option: any) => `${option.firstName} ${option.lastName}`}
                value={filteredEmployees.find((emp: any) => emp.id === appointment.employeeId) || null}
                onChange={(_, newValue) => {
                    setAppointment({ 
                      ...appointment, 
                    employeeId: newValue ? newValue.id : ""
                  });
                }}
                noOptionsText="Niciun angajat găsit"
                ListboxProps={{
                  style: { maxHeight: '195px' }
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Angajat"
                    required
                    sx={textFieldSx}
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
            </Box>
            
            <Box flex={{ xs: "1 1 100%", md: "1 1 48%" }}>
              <Autocomplete
                options={clients}
                getOptionLabel={(option: any) => `${option.firstName} ${option.lastName}`}
                value={clients.find((client: any) => client.id === appointment.clientId) || null}
                onChange={(_, newValue) => {
                    setAppointment({ 
                      ...appointment, 
                    clientId: newValue ? newValue.id : ""
                  });
                }}
                noOptionsText="Niciun client găsit"
                ListboxProps={{
                  style: { maxHeight: '195px' }
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Client"
                    required
                    sx={textFieldSx}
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
            </Box>
          </Box>
        );

      case 3:
        return (
          <Box 
            display="flex" 
            justifyContent="center"
            mb={{ xs: 3, md: 5 }}
          >
            <Box>
              <StaticDatePicker
                value={appointment.date}
                onChange={(newValue) => {
                  // Păstrăm ora dacă este încă validă pentru noua dată
                  const currentTime = appointment.time;
                  let preservedTime = null;
                  
                  if (currentTime && newValue) {
                    // Verificăm dacă ora curentă este încă disponibilă pentru noua dată
                    const { minTime, maxTime } = getAvailableHours(newValue);
                    const selectedServicesData = services.filter(service => 
                      appointment.selectedServices.includes(service.id)
                    );
                    const totalDuration = selectedServicesData.reduce((total, service) => total + service.duration, 0);
                    
                    // Calculăm ora de terminare a serviciului
                    const testDateTime = new Date(
                      newValue.getFullYear(),
                      newValue.getMonth(),
                      newValue.getDate(),
                      currentTime.getHours(),
                      currentTime.getMinutes()
                    );
                    const serviceEndTime = new Date(testDateTime.getTime() + totalDuration * 60000);
                    const maxDateTime = new Date(
                      newValue.getFullYear(),
                      newValue.getMonth(),
                      newValue.getDate(),
                      maxTime.getHours(),
                      maxTime.getMinutes()
                    );
                    
                    // Verificăm dacă ora este în intervalul valid și dacă slotul este disponibil
                    if (testDateTime >= new Date(
                      newValue.getFullYear(),
                      newValue.getMonth(),
                      newValue.getDate(),
                      minTime.getHours(),
                      minTime.getMinutes()
                    ) && serviceEndTime <= maxDateTime) {
                      // Verificăm disponibilitatea slotului
                      if (checkTimeSlotAvailability(newValue, currentTime, totalDuration)) {
                        preservedTime = currentTime;
                      }
                    }
                  }
                  
                  setAppointment({ 
                    ...appointment, 
                    date: newValue,
                    time: preservedTime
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
                    color: darkMode ? '#fff' : '#333',
                    fontWeight: '500',
                    border: 'none',
                    '&:not(.Mui-disabled)': {
                      backgroundColor: darkMode ? 'rgba(102, 102, 204, 0.1)' : 'rgba(26, 26, 102, 0.05)',
                      boxShadow: darkMode ? '0 2px 4px rgba(0, 0, 0, 0.2)' : '0 1px 3px rgba(0, 0, 0, 0.1)',
                    },
                    '&.Mui-selected': {
                      backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                      color: '#fff',
                      fontWeight: 'bold',
                      '&:hover': {
                        backgroundColor: darkMode ? '#60a5fa' : '#333399',
                      },
                    },
                    '&:hover:not(.Mui-disabled):not(.Mui-selected)': {
                      backgroundColor: darkMode ? 'rgba(102, 102, 204, 0.2)' : 'rgba(26, 26, 102, 0.1)',
                      transform: 'scale(1.05)',
                      transition: 'all 0.2s ease',
                    },
                    '&.Mui-disabled': {
                      backgroundColor: 'transparent',
                      color: darkMode ? 'rgba(255, 255, 255, 0.3)' : 'rgba(0, 0, 0, 0.3)',
                      border: 'none',
                      boxShadow: 'none',
                    },
                    '&.MuiPickersDay-today': {
                      border: `2px solid ${darkMode ? '#3b82f6' : '#1a1a66'}`,
                      fontWeight: 'bold',
                    },
                  },
                  '& .MuiPickersCalendarHeader-label': {
                    color: darkMode ? '#fff' : 'inherit',
                  },
                  '& .MuiPickersCalendarHeader-root .MuiIconButton-root': {
                    color: darkMode ? '#fff' : 'inherit',
                  },
                  '& .MuiDayCalendar-weekDayLabel': {
                    color: darkMode ? '#fff' : 'inherit',
                  },
                  '& .MuiPickersArrowSwitcher-root .MuiIconButton-root': {
                    color: darkMode ? '#fff' : 'inherit',
                  },
                  backgroundColor: darkMode ? '#333333' : '#fff',
                  borderRadius: 2,
                  boxShadow: darkMode ? '0 4px 20px rgba(0, 0, 0, 0.3)' : '0 4px 20px rgba(0, 0, 0, 0.1)',
                }}
              />
            </Box>
          </Box>
        );

      case 4:
        const timeSlots = getAvailableTimeSlots();
        

        
        return (
          <Box>
            {timeSlots.length === 0 ? (
                        <Typography 
                variant="body1" 
                textAlign="center" 
                          sx={{ 
                  color: darkMode ? '#fff' : 'inherit',
                  mb: 3
                          }}
                        >
                Nu există ore disponibile pentru data selectată.
                        </Typography>
            ) : (
              <Grid container spacing={2}>
                {timeSlots.map((slot) => (
                  <Grid item xs={6} sm={4} md={3} lg={2} key={slot.label}>
                    <Card
                      sx={{
                        cursor: "pointer",
                        height: "100%",
                        borderRadius: 4,
                        color: appointment.time?.getTime() === slot.value.getTime()
                          ? "white" 
                          : darkMode ? '#fff' : '#1a1a66',
                        backgroundColor: appointment.time?.getTime() === slot.value.getTime()
                          ? darkMode ? '#3b82f6' : '#1a1a66'
                          : darkMode ? '#333333' : '#f8f9fa',
                        "&:hover": { 
                          color: "white", 
                          backgroundColor: darkMode ? '#60a5fa' : '#4a4a99' 
                        },
                        border: appointment.time?.getTime() === slot.value.getTime()
                          ? `2px solid ${darkMode ? '#3b82f6' : '#1a1a66'}`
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

      default:
        return null;
    }
  };

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={ro}>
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
      <Box p={3} sx={{ backgroundColor: darkMode ? '#121212' : 'inherit' }}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={5}>
          <Button 
            variant="contained"
            startIcon={<ArrowBack />}
            onClick={() => step === 1 ? navigate("/appointments") : setStep(step - 1)} 
            sx={{ 
              background: darkMode ? "#3b82f6" : "#1a1a66", 
              "&:hover": { background: darkMode ? "#60a5fa" : "#333399" }, 
              textTransform: 'none',
              fontSize: { xs: '0.75rem', sm: '0.875rem' }
            }}
          >
            Înapoi
          </Button>

          {/* Navigation buttons */}
          <Box display="flex" gap={2}>
            {step < 4 ? (
              <Button
                variant="contained"
                endIcon={<ArrowForward />}
                onClick={() => setStep(step + 1)}
                disabled={!canGoToNextStep()}
                sx={{ 
                  background: darkMode ? "#3b82f6" : "#1a1a66", 
                  "&:hover": { background: darkMode ? "#60a5fa" : "#333399" }, 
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
                  background: (isSubmitting || !canGoToNextStep()) ? '#666' : (darkMode ? "#3b82f6" : "#1a1a66"), 
                  "&:hover": { background: (isSubmitting || !canGoToNextStep()) ? '#666' : (darkMode ? "#60a5fa" : "#333399") }, 
                  textTransform: 'none',
                  fontSize: { xs: '0.75rem', sm: '0.875rem' },
                  cursor: (isSubmitting || !canGoToNextStep()) ? 'not-allowed' : 'pointer'
                }}
              >
                {isSubmitting ? 'Se salvează...' : 'Salvează'}
              </Button>
            )}
          </Box>
        </Box>

        {/* Header with steps */}
        <Box textAlign="center" mb={4}>
          <Box display="flex" justifyContent="center" alignItems="center" gap={{ xs: 1, md: 2 }} mb={3}>
            {[1, 2, 3, 4].map((stepNumber) => (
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
                      ? darkMode ? '#3b82f6' : '#1a1a66'
                      : darkMode ? '#333333' : '#f5f5f5',
                    color: step >= stepNumber ? 'white' : darkMode ? '#666' : '#999',
                    fontWeight: 'bold',
                    fontSize: { xs: '0.65rem', md: '0.85rem' }
                  }}
                >
                  {step > stepNumber ? <CheckCircle sx={{ fontSize: { xs: '0.85rem', md: '1.3rem' } }} /> : stepNumber}
                </Box>
                {stepNumber < 4 && (
                  <Box
                    sx={{
                      width: { xs: 25, md: 40 },
                      height: 2,
                      backgroundColor: step > stepNumber 
                        ? darkMode ? '#3b82f6' : '#1a1a66'
                        : darkMode ? '#333333' : '#f5f5f5'
                    }}
                  />
                )}
              </React.Fragment>
            ))}
          </Box>
          <Typography variant="subtitle1" sx={{ 
            color: darkMode ? '#ccc' : '#666', 
            fontSize: { xs: '0.75rem', md: '0.85rem' },
            mb: 3
          }}>
            {step === 1 && "Pasul 1: Selectați serviciile"}
            {step === 2 && "Pasul 2: Selectați angajatul și clientul"}
            {step === 3 && "Pasul 3: Alegeți data"}
            {step === 4 && "Pasul 4: Alegeți ora"}
          </Typography>
        </Box>

        <form onSubmit={handleSubmit}>
          {/* Step content */}
          <Box sx={{ minHeight: '400px', mb: 4 }}>
            {renderStepContent()}
          </Box>
        </form>
      </Box>
    </LocalizationProvider>
  );
};

export default EditAppointment;
