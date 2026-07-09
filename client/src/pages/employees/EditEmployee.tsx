import React, { useState, useEffect, useContext } from "react";
import { Box, Button, TextField, MenuItem, Select, InputLabel, FormControl, SelectChangeEvent, Card, CardContent, Typography, Grid, Switch, FormControlLabel, GlobalStyles } from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../api/api";
import Swal from "sweetalert2";
import { ThemeContext } from '../../context/ThemeContext';
import { ArrowBack, Save } from "@mui/icons-material";
import { useSocket } from "../../context/SocketContext";
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { ro } from 'date-fns/locale';

// Tipuri pentru program
interface DaySchedule {
  start: string;
  end: string;
  isClosed: boolean;
}

interface WeekSchedule {
  [key: string]: DaySchedule;
}

interface EmployeeSchedule {
  weekA: WeekSchedule;
  weekB: WeekSchedule;
  [key: string]: WeekSchedule; // Pentru a permite accesarea dinamică
}

const EditEmployee: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { id } = useParams<{ id: string }>();
  const { notifyDataChange } = useSocket();
  const [employee, setEmployee] = useState({
    firstName: "",
    lastName: "",
    employeeType: "",
    phone: "",
    email: "",
    isAlsoSpecialist: false
  });

  const [employeeTypes, setEmployeeTypes] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [serviceTypes, setServiceTypes] = useState<string[]>([]);
  const [selectedServices, setSelectedServices] = useState<number[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [timePickersOpen, setTimePickersOpen] = useState<{[key: string]: {start: boolean, end: boolean}}>({});
  const [salonSchedule, setSalonSchedule] = useState<any>(null);

  const daysOfWeek = ['Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă', 'Duminică'];

  // Program default
  const defaultDaySchedule: DaySchedule = {
    start: "09:00",
    end: "18:00",
    isClosed: true
  };

  const createDefaultSchedule = (): EmployeeSchedule => ({
    weekA: daysOfWeek.reduce((acc, day) => ({
      ...acc,
      [day]: { ...defaultDaySchedule }
    }), {}),
    weekB: daysOfWeek.reduce((acc, day) => ({
      ...acc,
      [day]: { ...defaultDaySchedule }
    }), {})
  });

  const [schedule, setSchedule] = useState<EmployeeSchedule>(createDefaultSchedule());

  const navigate = useNavigate();

  // Mapare între zilele în română și engleză
  const dayTranslation: { [key: string]: string } = {
    'Luni': 'monday',
    'Marți': 'tuesday',
    'Miercuri': 'wednesday',
    'Joi': 'thursday',
    'Vineri': 'friday',
    'Sâmbătă': 'saturday',
    'Duminică': 'sunday'
  };

  // Funcție pentru a obține limitele de timp pentru o zi specifică
  const getTimeConstraints = (day: string) => {
    if (!salonSchedule || !salonSchedule.workSchedule) {
      return { minTime: undefined, maxTime: undefined, isDisabled: false };
    }

    const englishDay = dayTranslation[day];
    const daySchedule = salonSchedule.workSchedule[englishDay];

    if (!daySchedule || daySchedule === "closed" || daySchedule === "închis" || daySchedule.isClosed) {
      return { minTime: undefined, maxTime: undefined, isDisabled: true };
    }

    const minTime = daySchedule.start ? new Date(`2024-01-01T${daySchedule.start}`) : undefined;
    const maxTime = daySchedule.end ? new Date(`2024-01-01T${daySchedule.end}`) : undefined;

    return { minTime, maxTime, isDisabled: false };
  };

  // Funcție pentru a verifica dacă ziua este închisă în programul salonului
  const isSalonDayClosed = (day: string) => {
    if (!salonSchedule || !salonSchedule.workSchedule) {
      return false;
    }

    const englishDay = dayTranslation[day];
    const daySchedule = salonSchedule.workSchedule[englishDay];

    return !daySchedule || daySchedule === "closed" || daySchedule === "închis" || daySchedule.isClosed;
  };

  // Funcție pentru a dezactiva orele în afara programului salonului
  const shouldDisableTime = (day: string, timeType: 'start' | 'end') => (value: Date, view: string) => {
    if (view !== 'hours') return false;
    
    const constraints = getTimeConstraints(day);
    if (constraints.isDisabled || !constraints.minTime || !constraints.maxTime) return false;

    const hour = value.getHours();
    const minHour = constraints.minTime.getHours();
    const maxHour = constraints.maxTime.getHours();

    // Pentru ora de început, permitem de la ora deschiderii până la ora închiderii
    if (timeType === 'start') {
      return hour < minHour || hour > maxHour;
    }

    // Pentru ora de sfârșit, permitem de la ora deschiderii până la ora închiderii
    return hour < minHour || hour > maxHour;
  };

  // Funcție pentru a parsa programul vechi (string) în noul format
  const parseOldSchedule = (oldSchedule: any): EmployeeSchedule => {
    // Verificăm dacă este deja în noul format
    if (typeof oldSchedule === 'object' && oldSchedule && oldSchedule.weekA && oldSchedule.weekB) {
      // Validăm că structura este corectă
      try {
        const hasValidStructure = 
          typeof oldSchedule.weekA === 'object' && 
          typeof oldSchedule.weekB === 'object' &&
          daysOfWeek.every(day => 
            oldSchedule.weekA[day] && 
            oldSchedule.weekB[day] &&
            typeof oldSchedule.weekA[day].isClosed === 'boolean' &&
            typeof oldSchedule.weekB[day].isClosed === 'boolean'
          );
        
        if (hasValidStructure) {
          return oldSchedule;
        }
      } catch (error) {
        console.log('Eroare la validarea structurii programului, se va crea unul nou:', error);
      }
    }
    
    // Este în formatul vechi (string cu zile) sau structure invalidă
    const defaultSchedule = createDefaultSchedule();
    
    if (typeof oldSchedule === 'string' && oldSchedule) {
      try {
        // Parsăm zilele active din formatul vechi
        const activeDays = oldSchedule.split(', ').map(day => {
          const daysMap: { [key: string]: string } = {
            'L': 'Luni',
            'Ma': 'Marți', 
            'Mi': 'Miercuri',
            'J': 'Joi',
            'V': 'Vineri',
            'S': 'Sâmbătă',
            'D': 'Duminică'
          };
          return daysMap[day] || day;
        });
        
        // Setăm zilele active în programul default
        daysOfWeek.forEach(day => {
          if (activeDays.includes(day)) {
            defaultSchedule.weekA[day].isClosed = false;
            defaultSchedule.weekB[day].isClosed = false;
          }
        });
      } catch (error) {
        console.log('Eroare la parsarea programului vechi, se va folosi programul default:', error);
      }
    }
    
    return defaultSchedule;
  };

  useEffect(() => {
    // Fetch employee data
    api.get(`/employees/${id}`)
      .then(response => {
        const employeeData = response.data;
        setEmployee({
          ...employeeData,
          employeeType: employeeData.employeeTypeId?.toString() || ''
        });
        
        // Parsăm programul
        const parsedSchedule = parseOldSchedule(employeeData.schedule);
        setSchedule(parsedSchedule);
        
        // Setăm serviciile selectate
        if (employeeData.employeeServices && employeeData.employeeServices.length > 0) {
          setSelectedServices(employeeData.employeeServices.map((es: any) => es.serviceId));
        }
      })
      .catch(error => {
        // Dacă angajatul nu există, redirecționează la pagina de angajați
        if (error.response?.status === 404 || error.response?.status === 400) {
          navigate("/employees");
        } else {
          console.error("Eroare la încărcarea datelor angajatului:", error);
          navigate("/employees");
        }
      })

    // Fetch employee types
    api.get("/employees/employeeTypes")
      .then(response => {
        setEmployeeTypes(response.data);
      })



    // Fetch services
    api.get("/services")
      .then(response => setServices(response.data))

    // Fetch service types
    api.get("/services/service-types")
      .then(response => {
        setServiceTypes(response.data.map((type: any) => type.name));
      })

    // Fetch salon schedule
    api.get("/schedule")
      .then(response => {
        setSalonSchedule(response.data);
      })
      .catch(error => {
        console.error("Eroare la încărcarea programului salonului:", error);
      })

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
  }, [id]);

  // useEffect pentru a actualiza automat programul angajatului când se încarcă programul salonului
  useEffect(() => {
    if (salonSchedule && salonSchedule.workSchedule) {
      setSchedule(prevSchedule => {
        const updatedSchedule = { ...prevSchedule };
        
        // Verificăm fiecare zi pentru ambele săptămâni
        ['weekA', 'weekB'].forEach(weekType => {
          daysOfWeek.forEach(day => {
            if (isSalonDayClosed(day)) {
              // Forțăm ziua să fie închisă dacă salonul este închis în ziua respectivă
              updatedSchedule[weekType as keyof EmployeeSchedule][day] = {
                ...updatedSchedule[weekType as keyof EmployeeSchedule][day],
                isClosed: true
              };
            }
          });
        });
        
        return updatedSchedule;
      });
    }
  }, [salonSchedule]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setEmployee({ ...employee, [name]: value });
  };

  const handleSelectChange = (e: SelectChangeEvent<string>) => {
    const { name, value } = e.target;
    setEmployee({ ...employee, [name]: value });
  };

  const handleScheduleChange = (weekType: 'weekA' | 'weekB', day: string, field: 'start' | 'end' | 'isClosed', value: string | boolean) => {
    setSchedule(prev => {
      const newSchedule = { ...prev };
      
      // Dacă se activează ziua (isClosed devine false), setăm orele din programul salonului
      if (field === 'isClosed' && value === false && salonSchedule?.workSchedule) {
        const englishDay = dayTranslation[day];
        const salonDaySchedule = salonSchedule.workSchedule[englishDay];
        
        if (salonDaySchedule && !salonDaySchedule.isClosed && salonDaySchedule.start && salonDaySchedule.end) {
          newSchedule[weekType] = {
            ...newSchedule[weekType],
            [day]: {
              ...newSchedule[weekType][day],
              [field]: value,
              start: salonDaySchedule.start,
              end: salonDaySchedule.end
            }
          };
          return newSchedule;
        }
      }
      
      // Pentru alte modificări, comportamentul normal
      newSchedule[weekType] = {
        ...newSchedule[weekType],
        [day]: {
          ...newSchedule[weekType][day],
          [field]: value
        }
      };
      
      return newSchedule;
    });
  };

  const handleServiceSelect = (serviceId: number) => {
    setSelectedServices(prev => {
      return prev.includes(serviceId)
        ? prev.filter(id => id !== serviceId)
        : [...prev, serviceId];
    });
  };

  const validateSchedule = (): boolean => {
    // Verificăm dacă există cel puțin o zi activă în cel puțin o săptămână
    const hasActiveDay = daysOfWeek.some(day => 
      !schedule.weekA[day].isClosed || !schedule.weekB[day].isClosed
    );
    
    if (!hasActiveDay) {
      Swal.fire({
        title: 'Atenție!',
        text: 'Angajatul trebuie să aibă cel puțin o zi activă în program.',
        icon: 'warning',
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
      return false;
    }

    // Verificăm orele pentru zilele active
    for (const weekType of ['weekA', 'weekB'] as const) {
      for (const day of daysOfWeek) {
        const daySchedule = schedule[weekType][day];
        if (!daySchedule.isClosed) {
          if (!daySchedule.start || !daySchedule.end) {
            Swal.fire({
              title: 'Atenție!',
              text: `Completați orele pentru ${day} în săptămâna ${weekType === 'weekA' ? 'A' : 'B'}.`,
              icon: 'warning',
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
            return false;
          }

          if (daySchedule.start >= daySchedule.end) {
            Swal.fire({
              title: 'Atenție!',
              text: `Ora de începere trebuie să fie înainte de ora de sfârșit pentru ${day} în săptămâna ${weekType === 'weekA' ? 'A' : 'B'}.`,
              icon: 'warning',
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
            return false;
          }
        }
      }
    }

    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (isSubmitting) return;
    
    // Verificăm care câmpuri obligatorii nu sunt completate
    const missingFields = [];
    if (!employee.firstName) missingFields.push("Prenume");
    if (!employee.lastName) missingFields.push("Nume");
    if (!employee.employeeType) missingFields.push("Tip Angajat");
    if (!employee.phone) missingFields.push("Telefon");
    if (!employee.email) missingFields.push("Email");
    
    if (missingFields.length > 0) {
      const fieldText = missingFields.length === 1 ? "câmpul obligatoriu" : "câmpurile obligatorii";
      Swal.fire({
        title: 'Atenție!',
        text: `Completați ${fieldText}: ${missingFields.join(", ")}.`,
        icon: 'warning',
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

    // Validăm programul
    if (!validateSchedule()) {
      return;
    }
    
    setIsSubmitting(true);
    
    try {
      await api.post(`/employees/${id}`, {
        ...employee,
        employeeTypeId: parseInt(employee.employeeType),
        schedule: schedule,
        selectedServices: selectedServices,
        isAlsoSpecialist: employee.isAlsoSpecialist
      });
      
      // Notificăm alte tab-uri despre actualizarea angajatului
      notifyDataChange('employees', id, 'update');
      
      Swal.fire({
        title: 'Succes!',
        text: 'Angajatul a fost actualizat cu succes!',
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
        navigate("/employees");
      });
    } catch (error) {
      setIsSubmitting(false);
      
      if ((error as any).response && (error as any).response.status === 400) {
        Swal.fire({
          title: 'Eroare!',
          text: (error as any).response.data.message,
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
      } else {
        Swal.fire({
          title: 'Eroare!',
          text: 'A apărut o eroare la actualizarea angajatului.',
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
      }
    }
  };

  const ScheduleCard = ({ weekType, title }: { weekType: 'weekA' | 'weekB', title: string }) => (
    <Box sx={{ mb: 3 }}>
      <Typography 
        variant="h6" 
        sx={{ 
          mb: 2, 
          color: darkMode ? '#fff' : 'inherit',
          fontSize: { xs: '0.875rem', md: '1rem' },
          fontWeight: 'bold',
          textAlign: 'left'
        }}
      >
        {title}
      </Typography>
      
      <Grid container spacing={1}>
        {daysOfWeek.map((day) => (
          <Grid item xs={12} sm={12} md={12} lg={12/7} key={day}>
            <Card sx={{
              backgroundColor: darkMode ? '#333333' : '#f8f9fa',
              border: schedule[weekType][day].isClosed ? 
                `2px solid ${darkMode ? '#666' : '#ccc'}` : 
                `2px solid ${darkMode ? '#3b82f6' : '#1a1a66'}`,
              borderRadius: 4
            }}>
              <CardContent sx={{ p: 1, '&:last-child': { pb: 1 } }}>
                <Typography 
                  variant="subtitle2" 
                  sx={{ 
                    mb: 1,
                    color: darkMode ? '#fff' : 'inherit',
                    fontWeight: 'bold',
                    textAlign: 'center'
                  }}
                >
                  {day}
                </Typography>
                
                <FormControlLabel
                  control={
                    <Switch
                      checked={!schedule[weekType][day].isClosed}
                      onChange={(e) => {
                        if (!isSalonDayClosed(day)) {
                          handleScheduleChange(weekType, day, 'isClosed', !e.target.checked)
                        }
                      }}
                      disabled={isSalonDayClosed(day)}
                      sx={{
                        '& .MuiSwitch-switchBase.Mui-checked': {
                          color: darkMode ? '#3b82f6' : '#1a1a66',
                        },
                        '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                          backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                        },
                        '& .Mui-disabled': {
                          color: darkMode ? '#666 !important' : '#ccc !important',
                        },
                        '& .Mui-disabled + .MuiSwitch-track': {
                          backgroundColor: darkMode ? '#444 !important' : '#e0e0e0 !important',
                        }
                      }}
                    />
                  }
                  label={
                    <Typography sx={{ 
                      fontSize: '0.8rem',
                      color: isSalonDayClosed(day) 
                        ? (darkMode ? '#666' : '#999') 
                        : (darkMode ? '#fff' : 'inherit'),
                      opacity: isSalonDayClosed(day) ? 0.6 : 1
                    }}>
                      {schedule[weekType][day].isClosed ? 'Liber' : 'Activ'}
                      {isSalonDayClosed(day) && ' (Închis)'}
                    </Typography>
                  }
                  sx={{ mb: 1, width: '100%', justifyContent: 'center' }}
                />
                
                {!schedule[weekType][day].isClosed && (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <TimePicker
                      label="Începe"
                      value={schedule[weekType][day].start ? new Date(`2024-01-01T${schedule[weekType][day].start}`) : null}
                      open={timePickersOpen[`${weekType}-${day}`]?.start || false}
                      onOpen={() => setTimePickersOpen(prev => ({
                        ...prev,
                        [`${weekType}-${day}`]: { ...prev[`${weekType}-${day}`], start: true }
                      }))}
                      onClose={() => setTimePickersOpen(prev => ({
                        ...prev,
                        [`${weekType}-${day}`]: { ...prev[`${weekType}-${day}`], start: false }
                      }))}
                      onChange={(newValue) => {
                        if (newValue) {
                          const hours = newValue.getHours().toString().padStart(2, '0');
                          const minutes = newValue.getMinutes().toString().padStart(2, '0');
                          const timeString = `${hours}:${minutes}`;
                          handleScheduleChange(weekType, day, 'start', timeString);
                        }
                        setTimePickersOpen(prev => ({
                          ...prev,
                          [`${weekType}-${day}`]: { ...prev[`${weekType}-${day}`], start: false }
                        }));
                      }}
                      ampm={false}
                      closeOnSelect={true}
                      format="HH:mm"
                      minTime={getTimeConstraints(day).minTime}
                      maxTime={getTimeConstraints(day).maxTime}
                      disabled={getTimeConstraints(day).isDisabled}
                      shouldDisableTime={shouldDisableTime(day, 'start')}
                      slots={{ 
                        actionBar: () => null,
                        openPickerIcon: () => null
                      }}
                      slotProps={{
                        textField: {
                          size: 'small',
                          fullWidth: true,
                          autoFocus: false,
                          onClick: (e) => {
                            e.preventDefault();
                            (e.target as HTMLElement).blur();
                            setTimePickersOpen(prev => ({
                              ...prev,
                              [`${weekType}-${day}`]: { ...prev[`${weekType}-${day}`], start: true }
                            }));
                          },
                          onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
                            e.preventDefault();
                            e.target.blur();
                          },
                          onMouseDown: (e: React.MouseEvent<HTMLInputElement>) => {
                            e.preventDefault();
                          },
                          inputProps: {
                            readOnly: true,
                            tabIndex: -1,
                            autoFocus: false,
                            onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
                              e.preventDefault();
                              e.target.blur();
                            }
                          },
                          sx: {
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
                              cursor: 'pointer',
                              '&:focus-within': {
                                '& fieldset': {
                                  borderColor: darkMode ? '#3b82f6' : '#1a1a66',
                                }
                              }
                            },
                            '& .MuiInputLabel-root': {
                              color: darkMode ? '#fff' : 'inherit',
                              fontSize: '0.875rem',
                              '&.Mui-focused': {
                                color: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiOutlinedInput-input': {
                              color: darkMode ? '#fff' : 'inherit',
                              fontSize: '0.8rem',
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
                          }
                        }
                      }}
                    />
                    <TimePicker
                      label="Termină"
                      value={schedule[weekType][day].end ? new Date(`2024-01-01T${schedule[weekType][day].end}`) : null}
                      open={timePickersOpen[`${weekType}-${day}`]?.end || false}
                      onOpen={() => setTimePickersOpen(prev => ({
                        ...prev,
                        [`${weekType}-${day}`]: { ...prev[`${weekType}-${day}`], end: true }
                      }))}
                      onClose={() => setTimePickersOpen(prev => ({
                        ...prev,
                        [`${weekType}-${day}`]: { ...prev[`${weekType}-${day}`], end: false }
                      }))}
                      onChange={(newValue) => {
                        if (newValue) {
                          const hours = newValue.getHours().toString().padStart(2, '0');
                          const minutes = newValue.getMinutes().toString().padStart(2, '0');
                          const timeString = `${hours}:${minutes}`;
                          handleScheduleChange(weekType, day, 'end', timeString);
                        }
                        setTimePickersOpen(prev => ({
                          ...prev,
                          [`${weekType}-${day}`]: { ...prev[`${weekType}-${day}`], end: false }
                        }));
                      }}
                      ampm={false}
                      closeOnSelect={true}
                      format="HH:mm"
                      minTime={schedule[weekType][day].start ? new Date(`2024-01-01T${schedule[weekType][day].start}`) : getTimeConstraints(day).minTime}
                      maxTime={getTimeConstraints(day).maxTime}
                      disabled={getTimeConstraints(day).isDisabled}
                      shouldDisableTime={shouldDisableTime(day, 'end')}
                      slots={{ 
                        actionBar: () => null,
                        openPickerIcon: () => null
                      }}
                      slotProps={{
                        textField: {
                          size: 'small',
                          fullWidth: true,
                          autoFocus: false,
                          onClick: (e) => {
                            e.preventDefault();
                            (e.target as HTMLElement).blur();
                            setTimePickersOpen(prev => ({
                              ...prev,
                              [`${weekType}-${day}`]: { ...prev[`${weekType}-${day}`], end: true }
                            }));
                          },
                          onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
                            e.preventDefault();
                            e.target.blur();
                          },
                          onMouseDown: (e: React.MouseEvent<HTMLInputElement>) => {
                            e.preventDefault();
                          },
                          inputProps: {
                            readOnly: true,
                            tabIndex: -1,
                            autoFocus: false,
                            onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
                              e.preventDefault();
                              e.target.blur();
                            }
                          },
                          sx: {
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
                              cursor: 'pointer',
                              '&:focus-within': {
                                '& fieldset': {
                                  borderColor: darkMode ? '#3b82f6' : '#1a1a66',
                                }
                              }
                            },
                            '& .MuiInputLabel-root': {
                              color: darkMode ? '#fff' : 'inherit',
                              fontSize: '0.875rem',
                              '&.Mui-focused': {
                                color: darkMode ? '#60a5fa' : '#333399'
                              }
                            },
                            '& .MuiOutlinedInput-input': {
                              color: darkMode ? '#fff' : 'inherit',
                              fontSize: '0.8rem',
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
                          }
                        }
                      }}
                    />
                  </Box>
                )}
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );

  return (
    <>
      <GlobalStyles
        styles={{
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
      <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={ro}>
        <Box p={3} sx={{ backgroundColor: darkMode ? '#121212' : 'inherit' }}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={5}>
            <Button
            variant="contained"
            startIcon={<ArrowBack />}
            color="primary"
            sx={{ 
              background: darkMode ? "#3b82f6" : "#1a1a66", 
              "&:hover": { background: darkMode ? "#60a5fa" : "#333399" }, 
              textTransform: 'none',
              fontSize: { xs: '0.75rem', sm: '0.875rem' }
            }}
            onClick={() => navigate("/employees")}
            >
                Înapoi
            </Button>
            <Button
            type="submit"
            variant="contained"
            startIcon={<Save />}
            color="primary"
            disabled={isSubmitting}
            sx={{ 
              background: isSubmitting ? '#cccccc' : (darkMode ? "#3b82f6" : "#1a1a66"), 
              "&:hover": { background: isSubmitting ? '#cccccc' : (darkMode ? "#60a5fa" : "#333399") }, 
              textTransform: 'none',
              fontSize: { xs: '0.75rem', sm: '0.875rem' },
              cursor: isSubmitting ? 'not-allowed' : 'pointer'
            }}
            onClick={handleSubmit}
            >
                {isSubmitting ? 'Se salvează...' : 'Salvează'}
            </Button>
        </Box>

      <form onSubmit={handleSubmit}>
        <Box display="flex" 
          flexWrap="wrap" 
          gap={{ xs: 2, md: 3 }}
        >
          <Box flex={{ xs: '1 1 100%', md: '1 1 48%' }}>
            <TextField
              label="Prenume"
              name="firstName"
              value={employee.firstName}
              onChange={handleInputChange}
              fullWidth
              required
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
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
                '& .MuiOutlinedInput-input': {
                  color: darkMode ? '#fff' : 'inherit',
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
              }}
            />
          </Box>
          
          <Box flex={{ xs: '1 1 100%', md: '1 1 48%' }}>
            <TextField
              label="Nume"
              name="lastName"
              value={employee.lastName}
              onChange={handleInputChange}
              fullWidth
              required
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
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
                '& .MuiOutlinedInput-input': {
                  color: darkMode ? '#fff' : 'inherit',
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
              }}
            />
          </Box>
          
          <Box flex={{ xs: '1 1 100%', md: '1 1 32%' }}>
            <FormControl fullWidth variant="outlined" required>
              <InputLabel id="employeeType-label" sx={{ 
                color: darkMode ? '#fff' : 'inherit',
                fontSize: { xs: '0.9rem', md: '1rem' }
              }}>Tip Angajat</InputLabel>
              <Select
                labelId="employeeType-label"
                name="employeeType"
                value={employee.employeeType}
                onChange={handleSelectChange}
                label="Tip Angajat"
                sx={{
                  color: darkMode ? '#fff' : 'inherit',
                  '.MuiOutlinedInput-notchedOutline': {
                    borderColor: darkMode ? '#3b82f6' : '#1a1a66',
                  },
                  '&:hover .MuiOutlinedInput-notchedOutline': {
                    borderColor: darkMode ? '#60a5fa' : '#333399',
                  },
                  '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                    borderColor: darkMode ? '#60a5fa' : '#333399',
                  },
                  '.MuiSvgIcon-root': {
                    color: darkMode ? '#fff' : 'inherit',
                  },
                  fontSize: { xs: '0.9rem', md: '1rem' }
                }}
              >
                {employeeTypes.map(type => (
                  <MenuItem key={type.id} value={type.id} sx={{ fontSize: { xs: '0.9rem', md: '1rem' } }}>{type.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
          
          <Box flex={{ xs: '1 1 100%', md: '1 1 32%' }}>
            <TextField
              label="Telefon"
              name="phone"
              value={employee.phone}
              onChange={handleInputChange}
              fullWidth
              required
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
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
                '& .MuiOutlinedInput-input': {
                  color: darkMode ? '#fff' : 'inherit',
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
              }}
            />
          </Box>
          
          <Box flex={{ xs: '1 1 100%', md: '1 1 32%' }}>
            <TextField
              label="Email"
              name="email"
              value={employee.email}
              onChange={handleInputChange}
              fullWidth
              type="email"
              required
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
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
                '& .MuiOutlinedInput-input': {
                  color: darkMode ? '#fff' : 'inherit',
                  fontSize: { xs: '0.9rem', md: '1rem' }
                },
              }}
            />
          </Box>
          
          {/* Switch pentru isAlsoSpecialist - doar pentru non-specialiști */}
          {employee.employeeType && employeeTypes.find(type => type.id === parseInt(employee.employeeType))?.name !== 'Specialist' && (
            <Box flex="1 1 100%" mt={2} sx={{ display: 'flex', justifyContent: 'center' }}>
              <FormControlLabel
                control={
                  <Switch
                    checked={employee.isAlsoSpecialist}
                    onChange={(e) => setEmployee({ ...employee, isAlsoSpecialist: e.target.checked })}
                    sx={{
                      '& .MuiSwitch-switchBase.Mui-checked': {
                        color: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                      '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                        backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                      }
                    }}
                  />
                }
                label={
                  <Typography sx={{ 
                    color: darkMode ? '#fff' : 'inherit',
                    fontSize: { xs: '0.9rem', md: '1rem' },
                    fontWeight: 'bold'
                  }}>
                    Este și Specialist
                  </Typography>
                }
              />
            </Box>
          )}
          
          {/* Program - pentru Specialiști sau cei cu isAlsoSpecialist */}
          {employee.employeeType && (
            employeeTypes.find(type => type.id === parseInt(employee.employeeType))?.name === 'Specialist' || 
            employee.isAlsoSpecialist
          ) && (
            <Box flex="1 1 100%" mt={3}>
              <Typography 
                variant="subtitle1" 
                fontWeight="bold" 
                sx={{ 
                  mb: 1, 
                  color: darkMode ? '#fff' : 'inherit',
                  fontSize: { xs: '1rem', md: '1.1rem' },
                  textAlign: 'center'
                }}
              >
                Program
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <ScheduleCard weekType="weekA" title="Săptămâna A" />
                </Grid>
                <Grid item xs={12}>
                  <ScheduleCard weekType="weekB" title="Săptămâna B" />
                </Grid>
              </Grid>
            </Box>
          )}

          {/* Servicii - pentru Specialiști sau cei cu isAlsoSpecialist */}
          {employee.employeeType && (
            employeeTypes.find(type => type.id === parseInt(employee.employeeType))?.name === 'Specialist' || 
            employee.isAlsoSpecialist
          ) && (
            <Box flex="1 1 100%" mt={3}>
              <Typography 
                variant="subtitle1" 
                fontWeight="bold" 
                sx={{ 
                  mb: 2, 
                  color: darkMode ? '#fff' : 'inherit',
                  fontSize: { xs: '1rem', md: '1.1rem' },
                  textAlign: 'center'
                }}
              >
                Servicii
              </Typography>
              <Box sx={{ 
                pb: 2
              }}>
                {serviceTypes
                  .filter((type) => services.some((service) => service.serviceType?.name === type))
                  .length === 0 ? (
                  <Box sx={{ 
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    minHeight: '200px',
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
                    .filter((type) => services.some((service) => service.serviceType?.name === type))
                    .map((type) => (
                    <Box key={type} sx={{ mb: { xs: 4, md: 5 } }}>
                      <Typography 
                        variant="h6" 
                        fontWeight="bold" 
                        sx={{ 
                          mb: 2, 
                          color: darkMode ? '#fff' : 'inherit', 
                          fontSize: { xs: '0.9rem', md: '1rem' } 
                        }}
                      >
                        {type}
                      </Typography>
                      <Grid container spacing={2}>
                        {services
                          .filter((service) => service.serviceType?.name === type)
                          .map((service: any) => (
                            <Grid item xs={12} sm={6} md={4} lg={2} key={service.id}>
                              <Card
                                sx={{
                                  cursor: "pointer",
                                  height: "100%",
                                  borderRadius: 4,
                                  color: selectedServices.includes(service.id) 
                                    ? "white" 
                                    : darkMode ? '#fff' : '#1a1a66',
                                  backgroundColor: selectedServices.includes(service.id)
                                    ? darkMode ? '#3b82f6' : '#1a1a66'
                                    : darkMode ? '#333333' : '#f8f9fa',
                                  "&:hover": { 
                                    backgroundColor: darkMode ? '#60a5fa' : '#333399',
                                    color: "white"
                                  },
                                  border: selectedServices.includes(service.id)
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
                                  <Typography variant="subtitle1" fontWeight="bold" sx={{ fontSize: { xs: '0.75rem', md: '0.875rem' } }}>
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
            </Box>
          )}
        </Box>
      </form>
    </Box>
    </LocalizationProvider>
    </>
  );
};

export default EditEmployee; 

