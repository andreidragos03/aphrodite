import React, { useEffect, useState, useContext, useCallback, memo, useMemo } from "react";
import Icon from '@mdi/react';
import { mdiMicrosoftExcel, mdiFilePdfBox, mdiFileDelimitedOutline } from '@mdi/js';
import { 
  Box, 
  Typography, 
  FormControl, 
  InputLabel, 
  Select, 
  MenuItem, 
  CircularProgress, 
  Card, 
  Grid, 
  Tabs,
  Tab,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Tooltip,
  TextField
} from "@mui/material";
import { DatePicker, LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";
import { ro } from "date-fns/locale";
import {  
  Payments, 
  People, 
  Schedule,
  ViewList,
  Receipt,
  AccountBalance,
  Event,
  Sms,
  Phone
} from "@mui/icons-material";
import { BarChart, LineChart, PieChart } from "@mui/x-charts";
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import 'jspdf/dist/polyfills.es.js';
import api from "../../api/api";
import { ThemeContext } from "../../context/ThemeContext";
import { useSocket } from "../../context/SocketContext";
import { useSubscription } from "../../context/SubscriptionContext";
import { useLocation as useLocationContext } from "../../context/LocationContext";


// Componentă memoizată pentru LineChart
const MemoizedLineChart = memo(({ 
  data, 
  darkMode,
  title,
  color = '#10b981'
}: { 
  data: any[], 
  darkMode: boolean,
  title: string,
  color?: string
}) => {
  const chartData = useMemo(() => {
    return data.map((item: any) => {
      const value = item.amount || item.appointments || item.newClients || item.returningClients;
      if (value === null || value === undefined || value === '') return 0;
      const parsed = parseFloat(String(value));
      return isNaN(parsed) || !isFinite(parsed) ? 0 : Math.round(parsed * 100) / 100;
    });
  }, [data]);

  const formattedPeriods = useMemo(() => {
    return data.map((item: any) => {
      const period = String(item.period || '');
      // Logica de formatare a perioadelor
      if (period.includes(':')) {
        return period.split(' ')[1] || period;
      } else if (period.includes('-')) {
        const [year, month] = period.split('-');
        const monthNames = ['Ian', 'Feb', 'Mar', 'Apr', 'Mai', 'Iun', 'Iul', 'Aug', 'Sep', 'Oct', 'Noi', 'Dec'];
        return `${monthNames[parseInt(month) - 1]} ${year}`;
      }
      return period;
    });
  }, [data]);

  const maxValue = useMemo(() => {
    const max = Math.max(...chartData);
    return max > 0 ? undefined : 2;
  }, [chartData]);

  // Lățime completă cu puncte fixe prin CSS
  const chartWidth = useMemo(() => {
    return undefined; // Lățime completă a containerului
  }, []);

  return (
    <Box sx={{
      width: '100%',
      height: 400,
      position: 'relative',
      contain: 'strict',
      transform: 'translate3d(0, 0, 0)',
      backfaceVisibility: 'hidden'
    }}>
      <LineChart
        xAxis={[{
          data: formattedPeriods,
          scaleType: 'point'
        }]}
        yAxis={[{
          min: 0,
          max: maxValue,
          tickNumber: chartData.some(val => val > 0) ? 5 : 1,
          valueFormatter: (value: number) => Math.floor(value).toString(),
        }]}
        series={[
          {
            data: chartData,
            label: title,
            color: darkMode ? color : color,
          },
        ]}
        width={chartWidth} // Lățime completă a containerului
        height={400}
        margin={{ left: 40, right: 40, top: 40, bottom: 60 }}
        grid={{ vertical: false, horizontal: false }}
        sx={{
          willChange: 'auto',
          contain: 'strict',
          transform: 'translate3d(0, 0, 0)',
          backfaceVisibility: 'hidden',
          perspective: '1000px',
          width: '100%',
          height: '100%',
          '& .MuiChartsAxis-root': {
            '& .MuiChartsAxis-tickLabel': {
              fill: darkMode ? '#ccc' : '#666',
            },
            '& .MuiChartsAxis-line': {
              stroke: darkMode ? '#555' : '#ddd',
            },
          },
          '& .MuiChartsLine-root': {
            transform: 'translate3d(0, 0, 0)',
            willChange: 'transform'
          },
          '& .MuiChartsLine-root .MuiChartsLine-line': {
            transform: 'translate3d(0, 0, 0) !important',
            willChange: 'transform !important',
            position: 'relative !important'
          },
          '& .MuiChartsLine-root .MuiChartsLine-area': {
            transform: 'translate3d(0, 0, 0) !important',
            willChange: 'transform !important',
            position: 'relative !important'
          },
          '& .MuiChartsLine-root .MuiChartsLine-mark': {
            transform: 'translate3d(0, 0, 0) !important',
            willChange: 'transform !important',
            position: 'absolute !important',
            left: '0 !important',
            top: '0 !important'
          },
          '& .MuiChartsLine-root .MuiChartsLine-mark circle': {
            transform: 'translate3d(0, 0, 0) !important',
            willChange: 'transform !important',
            position: 'relative !important'
          }
        }}
      />
    </Box>
  );
});

const Reports: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { socket } = useSocket();
  const { hasFeatureAccess } = useSubscription();
  const { selectedLocationId, selectedLocation } = useLocationContext();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedTab = localStorage.getItem(`user-${id}_reportsActiveTab`);
      return savedTab ? parseInt(savedTab, 10) : 0;
    }
    return 0;
  });
  
  const [selectedPeriod, setSelectedPeriod] = useState<string>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      return localStorage.getItem(`user-${id}_reportsSelectedPeriod`) || "thisMonth";
    }
    return "thisMonth";
  });
  const [customDateRange, setCustomDateRange] = useState<{start: string, end: string}>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedCustomRange = localStorage.getItem(`user-${id}_reportsCustomDateRange`);
      if (savedCustomRange) {
        try {
          return JSON.parse(savedCustomRange);
        } catch {
          // Fallback la perioada default (ultimele 30 de zile)
          const today = new Date();
          const thirtyDaysAgo = new Date(today);
          thirtyDaysAgo.setDate(today.getDate() - 30);
          return { 
            start: thirtyDaysAgo.toISOString().split('T')[0], 
            end: today.toISOString().split('T')[0] 
          };
        }
      }
    }
    // Perioada default: ultimele 30 de zile
    const today = new Date();
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(today.getDate() - 30);
    return { 
      start: thirtyDaysAgo.toISOString().split('T')[0], 
      end: today.toISOString().split('T')[0] 
    };
  });

  // State pentru date picker-uri
  const [startDatePickerOpen, setStartDatePickerOpen] = useState(false);
  const [endDatePickerOpen, setEndDatePickerOpen] = useState(false);

  // State pentru SMS statistics
  const [smsStats, setSmsStats] = useState<any>(null);
  const [monthlyStats, setMonthlyStats] = useState<any[]>([]);

  // Stil pentru TextField-uri (ca în AddExpense)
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
  };

  const periods = [
    { value: "today", label: "Azi" },
    { value: "yesterday", label: "Ieri" },
    { value: "last7days", label: "Ultimele 7 zile" },
    { value: "thisMonth", label: "Luna aceasta" },
    { value: "lastMonth", label: "Luna trecută" },
    { value: "last6months", label: "Ultimele 6 luni" },
    { value: "thisYear", label: "Anul curent" },
    { value: "custom", label: "Perioada custom" }
  ];

  const fetchStats = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get(`/reports/detailed?locationId=${selectedLocationId}&period=${selectedPeriod}&customStart=${customDateRange.start}&customEnd=${customDateRange.end}`);
      
      // Validare și curățare completă a datelor
      const cleanedData = {
        ...response.data,
        // Curăță toate array-urile pentru grafice
        revenueEvolution: (response.data.revenueEvolution || []).map((item: any) => ({
          period: safeString(item?.period),
          amount: safeNumber(item?.amount)
        })),
        expenseDistribution: (response.data.expenseDistribution || []).map((item: any) => ({
          category: safeString(item?.category),
          amount: safeNumber(item?.amount)
        })),
        topServices: (response.data.topServices || []).map((item: any) => ({
          name: safeString(item?.name),
          appointments: safeNumber(item?.appointments),
          revenue: safeNumber(item?.revenue),
          averagePrice: safeNumber(item?.averagePrice),
          percentage: safeNumber(item?.percentage)
        })),
        popularServices: (response.data.popularServices || []).map((item: any) => ({
          name: safeString(item?.name),
          appointments: safeNumber(item?.appointments)
        })),
        serviceCategories: (response.data.serviceCategories || []).map((item: any) => ({
          name: safeString(item?.name),
          count: safeNumber(item?.count)
        })),
        serviceEvolution: (response.data.serviceEvolution || []).map((item: any) => ({
          period: safeString(item?.period),
          appointments: safeNumber(item?.appointments)
        })),
        topClients: (response.data.topClients || []).map((item: any) => ({
          name: safeString(item?.name),
          totalValue: safeNumber(item?.totalValue)
        })),
        clientEvolution: (response.data.clientEvolution || []).map((item: any) => ({
          period: safeString(item?.period),
          newClients: safeNumber(item?.newClients),
          returningClients: safeNumber(item?.returningClients)
        })),
        employeePerformance: (response.data.employeePerformance || []).map((item: any) => ({
          name: safeString(item?.name),
          revenue: safeNumber(item?.revenue)
        })),
        employeeOccupancy: (response.data.employeeOccupancy || []).map((item: any) => ({
          name: safeString(item?.name),
          occupancy: safeNumber(item?.occupancy)
        })),
        employeeActivity: (response.data.employeeActivity || []).map((item: any) => ({
          name: safeString(item?.name),
          position: safeString(item?.position),
          completedAppointments: safeNumber(item?.completedAppointments),
          revenue: safeNumber(item?.revenue),
          hoursWorked: safeNumber(item?.hoursWorked),
          occupancy: safeNumber(item?.occupancy)
        }))
      };
      
      setStats(cleanedData);
    } catch (error) {
      console.error('Eroare la încărcarea statisticilor pentru rapoarte:', error);
    } finally {
      setLoading(false);
    }
  }, [selectedLocationId, selectedPeriod, customDateRange.start, customDateRange.end]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  // Salvează tabul activ în localStorage
  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_reportsActiveTab`, activeTab.toString());
    }
  }, [activeTab]);

  // Salvează perioada selectată în localStorage
  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_reportsSelectedPeriod`, selectedPeriod);
    }
  }, [selectedPeriod]);

  // Salvează intervalul de date custom în localStorage
  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_reportsCustomDateRange`, JSON.stringify(customDateRange));
    }
  }, [customDateRange]);

  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = (data: { type: string }) => {
      if (data.type === 'appointments' || data.type === 'earnings') {
        fetchStats();
      }
    };
    
    socket.on('refreshData', handleRefreshData);
    
    return () => {
      socket.off('refreshData', handleRefreshData);
    };
  }, [socket, fetchStats]);

  const handlePeriodChange = (value: string) => {
    setSelectedPeriod(value);
  };

  const handleCustomDateChange = (field: 'start' | 'end', value: string) => {
    const newRange = {
      ...customDateRange,
      [field]: value
    };
    setCustomDateRange(newRange);
    
    // Salvează automat în localStorage când se schimbă
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_reportsCustomDateRange`, JSON.stringify(newRange));
    }
  };

  // SMS functions
  const fetchSmsStats = useCallback(async () => {
    try {
      const now = new Date();
      const response = await api.get(`/reports/sms-monthly?year=${now.getFullYear()}&month=${now.getMonth() + 1}`);
      setSmsStats(response.data);
    } catch (err: any) {
      console.error('Eroare la încărcarea statisticilor SMS:', err);
    }
  }, []);

  const fetchSmsMonthlyStats = useCallback(async () => {
    try {
      const response = await api.get('/reports/sms-last-12-months');
      setMonthlyStats(response.data.monthlyStats || []);
    } catch (err: any) {
      console.error('Eroare la încărcarea datelor SMS ultimele 12 luni:', err);
    }
  }, []);

  const getSmsTypeLabel = (type: string) => {
    const labels: { [key: string]: string } = {
      confirmation: 'Confirmare',
      update: 'Editare',
      reminder: 'Reminder',
      completion: 'Finalizare',
      cancellation: 'Anulare'
    };
    return labels[type] || type;
  };

  const getSmsTypeColor = (type: string) => {
    const colors: { [key: string]: string } = {
      confirmation: '#10b981',
      update: '#f59e0b',
      reminder: '#3b82f6',
      completion: '#3b82f6',
      cancellation: '#ef4444'
    };
    return colors[type] || '#6b7280';
  };

  const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);
    
    // Load SMS data when SMS tab is selected
    if (newValue === 4) {
      fetchSmsStats();
      fetchSmsMonthlyStats();
    }
  };

  const handleGeneratePDF = async () => {
    try {
      if (!stats) return;
      
      // Creează PDF-ul
      const doc = new jsPDF();
      const locationName = selectedLocation?.name || 'Locație';
      
      // Configurează fontul pentru suportul diacriticelor
      doc.setFont('helvetica', 'normal');
      
      // PAGINA DE COVER
      // Chenar albastru
      doc.setDrawColor(26, 26, 102); // Albastru #1a1a66
      doc.setLineWidth(3);
      doc.rect(20, 20, 170, 250);
      
      // Nume salon (business name) - centrat
      // Obține numele business-ului din subscription info
      let businessName = 'Business';
      try {
        const businessResponse = await api.get('/business/subscription-info');
        businessName = businessResponse.data.businessName || 'Business';
      } catch (error) {
        console.error('Eroare la obținerea numelui business-ului:', error);
      }
      
      const salonTitle = removeDiacritics(businessName)
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ');
      
      doc.setFontSize(28);
      doc.setTextColor(26, 26, 102); // Albastru închis
      doc.text(salonTitle, 105, 100, { align: 'center' });
      
      // Nume locație - centrat sub salon
      doc.setFontSize(20);
      doc.text(removeDiacritics(locationName), 105, 130, { align: 'center' });
      
      // Perioada - centrat sub locație
      doc.setFontSize(16);
      const periodLabel = periods.find(p => p.value === selectedPeriod)?.label || selectedPeriod;
      doc.text(periodLabel, 105, 160, { align: 'center' });
      
      // Adaugă o pagină nouă pentru conținut
      doc.addPage();
      
      let yPosition = 20;
      
      // FINANȚE
      doc.setFontSize(16);
      doc.text('Finante', 20, yPosition);
      yPosition += 10;
      
      const financeData = [
        ['Metrica', 'Valoare'],
        ['Incasari Totale (lei)', (stats.totalRevenue || 0).toString()],
        ['Medie Incasari (lei)', (stats.averageTicket || 0).toString()],
        ['Cheltuieli Totale (lei)', (stats.totalExpenses || 0).toString()],
        ['Profit Net (lei)', ((stats.totalRevenue || 0) - (stats.totalExpenses || 0)).toString()]
      ];
      
      (doc as any).autoTable({
        startY: yPosition,
        head: [financeData[0]],
        body: financeData.slice(1),
        theme: 'grid',
        headStyles: { fillColor: [26, 26, 102] },
        margin: { left: 20, right: 20 },
        pageBreak: 'auto'
      });
      
      yPosition = (doc as any).lastAutoTable.finalY + 20;
      
      // SERVICII
      if (stats.topServices && stats.topServices.length > 0) {
        doc.setFontSize(16);
        doc.text('Servicii', 20, yPosition);
        yPosition += 10;
        
        const servicesData = [
          ['Serviciu', 'Programari Finalizate', 'Incasari Generate (lei)'],
          ...stats.topServices.map((service: any) => [
            removeDiacritics(service.name),
            (service.appointments || 0).toString(),
            (service.revenue || 0).toString()
          ])
        ];
        
        (doc as any).autoTable({
          startY: yPosition,
          head: [servicesData[0]],
          body: servicesData.slice(1),
          theme: 'grid',
          headStyles: { fillColor: [26, 26, 102] },
          margin: { left: 20, right: 20 },
          pageBreak: 'auto'
        });
        
        yPosition = (doc as any).lastAutoTable.finalY + 20;
      }
      
      // CLIENTI
      if (stats.clientDetails && stats.clientDetails.length > 0) {
        doc.setFontSize(16);
        doc.text('Clienti', 20, yPosition);
        yPosition += 10;
        
        const clientsData = [
          ['Client', 'Programari Finalizate', 'Incasari Generate (lei)'],
          ...stats.clientDetails.map((client: any) => [
            removeDiacritics(client.name),
            (client.appointments || 0).toString(),
            (client.totalValue || 0).toString()
          ])
        ];
        
        (doc as any).autoTable({
          startY: yPosition,
          head: [clientsData[0]],
          body: clientsData.slice(1),
          theme: 'grid',
          headStyles: { fillColor: [26, 26, 102] },
          margin: { left: 20, right: 20 },
          pageBreak: 'auto'
        });
        
        yPosition = (doc as any).lastAutoTable.finalY + 20;
      }
      
      // ANGAJATI
      if (stats.employeeActivity && stats.employeeActivity.length > 0) {
        doc.setFontSize(16);
        doc.text('Angajati', 20, yPosition);
        yPosition += 10;
        
        const employeesData = [
          ['Angajat', 'Incasari Generate (lei)', 'Programari Finalizate', 'Timp Lucrat'],
          ...stats.employeeActivity.map((employee: any) => [
            removeDiacritics(employee.name),
            (employee.revenue || 0).toString(),
            (employee.completedAppointments || 0).toString(),
            employee.hoursWorked ? `${Math.floor(employee.hoursWorked)}h ${Math.round((employee.hoursWorked % 1) * 60)}min` : '0h 0min'
          ])
        ];
        
        (doc as any).autoTable({
          startY: yPosition,
          head: [employeesData[0]],
          body: employeesData.slice(1),
          theme: 'grid',
          headStyles: { fillColor: [26, 26, 102] },
          margin: { left: 20, right: 20 },
          pageBreak: 'auto'
        });
      }
      
      // Download
      const fileName = `Raport_${removeDiacritics(locationName).replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
      doc.save(fileName);
    } catch (error) {
      console.error('Eroare la exportul PDF:', error);
    }
  };

  const handleExportExcel = async () => {
    try {
      if (!stats) return;
      
      // Creează workbook-ul
      const workbook = XLSX.utils.book_new();
      const locationName = selectedLocation?.name || 'Locație';
      
      // FINANȚE
      const financeStats = [
        ['Metrică', 'Valoare'],
        ['Încasări Totale (lei)', stats.totalRevenue || 0],
        ['Medie Încasări (lei)', stats.averageTicket || 0],
        ['Cheltuieli Totale (lei)', stats.totalExpenses || 0],
        ['Profit Net (lei)', (stats.totalRevenue || 0) - (stats.totalExpenses || 0)]
      ];
      
      const financeSheet = XLSX.utils.aoa_to_sheet(financeStats);
      XLSX.utils.book_append_sheet(workbook, financeSheet, 'Finanțe');
      
      // SERVICII
      if (stats.topServices && stats.topServices.length > 0) {
        const servicesData = [
          ['Serviciu', 'Programări Finalizate', 'Încasări Generate (lei)'],
          ...stats.topServices.map((service: any) => [
            service.name,
            service.appointments || 0,
            service.revenue || 0
          ])
        ];
        const servicesSheet = XLSX.utils.aoa_to_sheet(servicesData);
        XLSX.utils.book_append_sheet(workbook, servicesSheet, 'Servicii');
      }
      
      // CLIENTI
      if (stats.clientDetails && stats.clientDetails.length > 0) {
        const clientsData = [
          ['Client', 'Programări Finalizate', 'Încasări Generate (lei)'],
          ...stats.clientDetails.map((client: any) => [
            client.name,
            client.appointments || 0,
            client.totalValue || 0
          ])
        ];
        const clientsSheet = XLSX.utils.aoa_to_sheet(clientsData);
        XLSX.utils.book_append_sheet(workbook, clientsSheet, 'Clienți');
      }
      
      // ANGAJATI
      if (stats.employeeActivity && stats.employeeActivity.length > 0) {
        const employeesData = [
          ['Angajat', 'Încasări Generate (lei)', 'Programări Finalizate', 'Timp Lucrat'],
          ...stats.employeeActivity.map((employee: any) => [
            employee.name,
            employee.revenue || 0,
            employee.completedAppointments || 0,
            employee.hoursWorked ? `${Math.floor(employee.hoursWorked)}h ${Math.round((employee.hoursWorked % 1) * 60)}min` : '0h 0min'
          ])
        ];
        const employeesSheet = XLSX.utils.aoa_to_sheet(employeesData);
        XLSX.utils.book_append_sheet(workbook, employeesSheet, 'Angajați');
      }
      
      // Download
      const fileName = `Raport_${locationName.replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`;
      XLSX.writeFile(workbook, fileName);
    } catch (error) {
      console.error('Eroare la exportul Excel:', error);
    }
  };

  const handleExportCSV = async () => {
    try {
      if (!stats) return;
      
      let csvContent = '';
      const locationName = selectedLocation?.name || 'Locație';
      
      // Header
      csvContent += `Rapoarte - ${locationName}\n\n`;
      
      // FINANȚE
      csvContent += 'Finanțe\n';
      csvContent += 'Metrică,Valoare\n';
      csvContent += `Încasări Totale (lei),${stats.totalRevenue || 0}\n`;
      csvContent += `Medie Încasări (lei),${stats.averageTicket || 0}\n`;
      csvContent += `Cheltuieli Totale (lei),${stats.totalExpenses || 0}\n`;
      csvContent += `Profit Net (lei),${(stats.totalRevenue || 0) - (stats.totalExpenses || 0)}\n\n`;
      
      // SERVICII
      if (stats.topServices && stats.topServices.length > 0) {
        csvContent += 'Servicii\n';
        csvContent += 'Serviciu,Programări Finalizate,Încasări Generate (lei)\n';
        stats.topServices.forEach((service: any) => {
          csvContent += `${service.name},${service.appointments || 0},${service.revenue || 0}\n`;
        });
        csvContent += '\n';
      }
      
      // CLIENTI
      if (stats.clientDetails && stats.clientDetails.length > 0) {
        csvContent += 'Clienți\n';
        csvContent += 'Client,Programări Finalizate,Încasări Generate (lei)\n';
        stats.clientDetails.forEach((client: any) => {
          csvContent += `${client.name},${client.appointments || 0},${client.totalValue || 0}\n`;
        });
        csvContent += '\n';
      }
      
      // ANGAJATI
      if (stats.employeeActivity && stats.employeeActivity.length > 0) {
        csvContent += 'Angajați\n';
        csvContent += 'Angajat,Încasări Generate (lei),Programări Finalizate,Timp Lucrat\n';
        stats.employeeActivity.forEach((employee: any) => {
          const workedHours = employee.hoursWorked ? `${Math.floor(employee.hoursWorked)}h ${Math.round((employee.hoursWorked % 1) * 60)}min` : '0h 0min';
          csvContent += `${employee.name},${employee.revenue || 0},${employee.completedAppointments || 0},${workedHours}\n`;
        });
      }
      
      // Download
      const fileName = `Raport_${locationName.replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', fileName);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error('Eroare la exportul CSV:', error);
    }
  };

  // Funcție helper pentru înlocuirea diacriticelor
  const removeDiacritics = (text: string): string => {
    if (!text) return '';
    return text
      .replace(/ă/g, 'a')
      .replace(/â/g, 'a')
      .replace(/î/g, 'i')
      .replace(/ș/g, 's')
      .replace(/ț/g, 't')
      .replace(/Ă/g, 'A')
      .replace(/Â/g, 'A')
      .replace(/Î/g, 'I')
      .replace(/Ș/g, 'S')
      .replace(/Ț/g, 'T');
  };

  // Funcții helper pentru validarea datelor cu maxim 2 zecimale
  const safeNumber = (value: any): number => {
    // Verificări de bază
    if (value === null || value === undefined || value === '') {
      return 0;
    }
    
    // Handle BigInt values
    if (typeof value === 'bigint') {
      try {
        const num = Number(value);
        if (isNaN(num) || !isFinite(num)) return 0;
        return Math.round(num * 100) / 100; // 2 zecimale
      } catch {
        return 0;
      }
    }
    
    // Handle string values that might be numbers
    if (typeof value === 'string') {
      // Elimină spațiile și verifică dacă este gol
      const trimmed = value.trim();
      if (trimmed === '' || trimmed === 'null' || trimmed === 'undefined') {
        return 0;
      }
      
      const parsed = parseFloat(trimmed);
      if (isNaN(parsed) || !isFinite(parsed)) {
        return 0;
      }
      return Math.round(parsed * 100) / 100; // 2 zecimale
    }
    
    // Handle number values
    if (typeof value === 'number') {
      if (isNaN(value) || !isFinite(value)) {
        return 0;
      }
      return Math.round(value * 100) / 100; // 2 zecimale
    }
    
    // Handle boolean values
    if (typeof value === 'boolean') {
      return value ? 1 : 0;
    }
    
    // Try to convert to number
    try {
      const converted = Number(value);
      if (isNaN(converted) || !isFinite(converted)) {
        return 0;
      }
      return Math.round(converted * 100) / 100; // 2 zecimale
    } catch {
      return 0;
    }
  };

  const safeString = (value: any): string => {
    if (value === null || value === undefined) {
      return '';
    }
    
    // Handle BigInt values
    if (typeof value === 'bigint') {
      try {
        return value.toString();
      } catch {
        return '';
      }
    }
    
    // Convert to string and clean
    const str = String(value);
    return str === 'null' || str === 'undefined' ? '' : str;
  };

  // Funcție pentru a converti orele din zecimale în format "1h 30min"
  const formatHours = (hours: number): string => {
    if (!hours || hours === 0) return '0h';
    
    const wholeHours = Math.floor(hours);
    const minutes = Math.round((hours - wholeHours) * 60);
    
    if (wholeHours === 0) {
      return `${minutes}min`;
    } else if (minutes === 0) {
      return `${wholeHours}h`;
    } else {
      return `${wholeHours}h ${minutes}min`;
    }
  };

  if (loading || !stats) {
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

  const tabs = [
    { label: "finanțe" },
    { label: "servicii" },
    { label: "clienți" },
    { label: "angajați" },
    { label: "sms" }
  ];

  return (
    <Box p={{ xs: 2, sm: 3 }} style={{ 
      willChange: 'auto',
      contain: 'layout',
      transform: 'translateZ(0)'
    }}>
      {/* Header cu filtre și butoane de export */}
      <Box className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
        <Box className="flex flex-col sm:flex-row gap-4">
          <FormControl variant="outlined" size="small" sx={{ minWidth: 200 }}>
            <InputLabel 
              id="period-select-label" 
              sx={{ 
                color: darkMode ? '#3b82f6' : '#1a1a66',
                backgroundColor: darkMode ? '#121212' : '#fff',
                paddingRight: '7px',
              }}
            >
              Perioada
            </InputLabel>
            <Select
              labelId="period-select-label"
              value={selectedPeriod}
              onChange={(e) => handlePeriodChange(e.target.value)}
              label="Perioada"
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
              }}
            >
              {periods.map((period) => (
                <MenuItem key={period.value} value={period.value}>
                  {period.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {/* Date picker pentru perioada custom */}
          {selectedPeriod === 'custom' && (
            <Box className="flex flex-col sm:flex-row gap-2">
              <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={ro}>
                <DatePicker
                  label="De la"
                  value={customDateRange.start ? new Date(customDateRange.start) : null}
                  open={startDatePickerOpen}
                  onOpen={() => setStartDatePickerOpen(true)}
                  onClose={() => setStartDatePickerOpen(false)}
                  onChange={(date: Date | null) => {
                    if (date) {
                      handleCustomDateChange('start', date.toISOString().split('T')[0]);
                    }
                    setStartDatePickerOpen(false);
                  }}
                  format="dd.MM.yyyy"
                  enableAccessibleFieldDOMStructure={false}
                  slots={{
                    openPickerIcon: () => null,
                    actionBar: () => null,
                    textField: React.forwardRef<HTMLDivElement, any>((params, ref) => (
                      <TextField
                        {...params}
                        ref={ref}
                        size="small"
                        sx={{
                          minWidth: 150,
                          ...textFieldSx,
                          '& .MuiOutlinedInput-root': {
                            ...textFieldSx['& .MuiOutlinedInput-root'],
                            cursor: 'pointer',
                            '&:focus-within': {
                              '& fieldset': {
                                borderColor: darkMode ? '#3b82f6' : '#1a1a66',
                              }
                            }
                          },
                          '& .MuiInputLabel-root': {
                            ...textFieldSx['& .MuiInputLabel-root'],
                            fontSize: { xs: '0.9rem', md: '1rem' }
                          },
                          '& .MuiOutlinedInput-input': {
                            ...textFieldSx['& .MuiOutlinedInput-input'],
                            fontSize: { xs: '0.9rem', md: '1rem' },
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
                          }
                        }}
                        onClick={(e) => {
                          e.preventDefault();
                          (e.target as HTMLElement).blur();
                          setStartDatePickerOpen(true);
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
                          autoFocus: false,
                          onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
                            e.preventDefault();
                            e.target.blur();
                          }
                        }}
                      />
                    ))
                  }}
                />
              </LocalizationProvider>
              
              <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={ro}>
                <DatePicker
                  label="Până la"
                  value={customDateRange.end ? new Date(customDateRange.end) : null}
                  open={endDatePickerOpen}
                  onOpen={() => setEndDatePickerOpen(true)}
                  onClose={() => setEndDatePickerOpen(false)}
                  onChange={(date: Date | null) => {
                    if (date) {
                      handleCustomDateChange('end', date.toISOString().split('T')[0]);
                    }
                    setEndDatePickerOpen(false);
                  }}
                  format="dd.MM.yyyy"
                  enableAccessibleFieldDOMStructure={false}
                  slots={{
                    openPickerIcon: () => null,
                    actionBar: () => null,
                    textField: React.forwardRef<HTMLDivElement, any>((params, ref) => (
                      <TextField
                        {...params}
                        ref={ref}
                        size="small"
                        sx={{
                          minWidth: 150,
                          ...textFieldSx,
                          '& .MuiOutlinedInput-root': {
                            ...textFieldSx['& .MuiOutlinedInput-root'],
                            cursor: 'pointer',
                            '&:focus-within': {
                              '& fieldset': {
                                borderColor: darkMode ? '#3b82f6' : '#1a1a66',
                              }
                            }
                          },
                          '& .MuiInputLabel-root': {
                            ...textFieldSx['& .MuiInputLabel-root'],
                            fontSize: { xs: '0.9rem', md: '1rem' }
                          },
                          '& .MuiOutlinedInput-input': {
                            ...textFieldSx['& .MuiOutlinedInput-input'],
                            fontSize: { xs: '0.9rem', md: '1rem' },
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
                          }
                        }}
                        onClick={(e) => {
                          e.preventDefault();
                          (e.target as HTMLElement).blur();
                          setEndDatePickerOpen(true);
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
                          autoFocus: false,
                          onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
                            e.preventDefault();
                            e.target.blur();
                          }
                        }}
                      />
                    ))
                  }}
                />
              </LocalizationProvider>
            </Box>
          )}
        </Box>

        <Box className="flex gap-2">
          {hasFeatureAccess('advanced_reports') && (
            <>
              <Tooltip title="Export PDF">
                <IconButton 
                  onClick={handleGeneratePDF}
                  sx={{ 
                    color: darkMode ? '#3b82f6' : '#1a1a66',
                    '&:hover': { 
                      backgroundColor: darkMode ? 'rgba(102, 102, 204, 0.08)' : 'rgba(26, 26, 102, 0.08)' 
                    }
                  }}
                >
                  <Icon path={mdiFilePdfBox} size={1} color={darkMode ? '#3b82f6' : '#1a1a66'} />
                </IconButton>
              </Tooltip>
              <Tooltip title="Export Excel">
                <IconButton 
                  onClick={handleExportExcel}
                  sx={{ 
                    color: darkMode ? '#3b82f6' : '#1a1a66',
                    '&:hover': { 
                      backgroundColor: darkMode ? 'rgba(102, 102, 204, 0.08)' : 'rgba(26, 26, 102, 0.08)' 
                    }
                  }}
                >
                  <Icon path={mdiMicrosoftExcel} size={1} color={darkMode ? '#3b82f6' : '#1a1a66'} />
                </IconButton>
              </Tooltip>
              <Tooltip title="Export CSV">
                <IconButton 
                  onClick={handleExportCSV}
                  sx={{ 
                    color: darkMode ? '#3b82f6' : '#1a1a66',
                    '&:hover': { 
                      backgroundColor: darkMode ? 'rgba(102, 102, 204, 0.08)' : 'rgba(26, 26, 102, 0.08)' 
                    }
                  }}
                >
                  <Icon path={mdiFileDelimitedOutline} size={1} color={darkMode ? '#3b82f6' : '#1a1a66'} />
                </IconButton>
              </Tooltip>
            </>
          )}
        </Box>
      </Box>


      {/* Tabs pentru diferite tipuri de rapoarte */}
      <Tabs 
        value={activeTab} 
        onChange={handleTabChange} 
        variant="scrollable"
        scrollButtons="auto"
        sx={{
          mb: 3,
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
        {tabs.map((tab, index) => (
          <Tab 
            key={index}
            label={tab.label.charAt(0).toUpperCase() + tab.label.slice(1)} 
            sx={{ textTransform: 'none' }}
          />
        ))}
      </Tabs>

      {/* RAPOARTE FINANCIARE */}
      {activeTab === 0 && (
        <Grid container spacing={3}>
          {/* Statistici Rapide */}
          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <Payments sx={{ fontSize: 32, color: darkMode ? '#10b981' : '#059669', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {stats?.totalRevenue || 0}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                Încasări Totale (lei)
              </Typography>
            </Card>
          </Grid>

          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <Payments sx={{ fontSize: 32, color: darkMode ? '#f59e0b' : '#d97706', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {stats?.averageTicket || 0}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                  Medie Încasări (lei)
              </Typography>
            </Card>
          </Grid>

          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <Receipt sx={{ fontSize: 32, color: darkMode ? '#ef4444' : '#dc2626', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {stats?.totalExpenses || 0}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                Cheltuieli Totale (lei)
              </Typography>
            </Card>
          </Grid>

          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <AccountBalance sx={{ fontSize: 32, color: darkMode ? '#3b82f6' : '#2563eb', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {(stats?.totalRevenue || 0) - (stats?.totalExpenses || 0)}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                Profit Net (lei)
              </Typography>
            </Card>
          </Grid>

          {/* Evoluția Veniturilor */}
          <Grid item xs={12} md={7.5}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              contain: 'layout style paint',
              transform: 'translate3d(0, 0, 0)',
              isolation: 'isolate',
              willChange: 'auto'
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Evoluția Încasărilor
              </Typography>
              {stats?.revenueEvolution && stats.revenueEvolution.length > 0 ? (
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <MemoizedLineChart 
                    data={stats.revenueEvolution} 
                    darkMode={darkMode}
                    title="Încasări (lei)"
                    color="#10b981"
                  />
                </Box>
              ) : (
                <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                    Nu există date pentru evoluția veniturilor.
                  </Typography>
                </Box>
              )}
            </Card>
          </Grid>

          {/* Distribuția Cheltuielilor */}
          <Grid item xs={12} md={4.5}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              height: '100%',
              display: 'flex',
              flexDirection: 'column'
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Distribuția Cheltuielilor
              </Typography>
              {stats?.expenseDistribution && stats.expenseDistribution.length > 0 ? (
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
              <PieChart
                    series={[
                      {
                        data: stats.expenseDistribution.map((item: any, index: number) => ({
                    id: index,
                    value: safeNumber(item.amount),
                          label: safeString(item.category),
                        })),
                        innerRadius: 40,
                        outerRadius: 100,
                        paddingAngle: 2,
                        cornerRadius: 5
                      },
                    ]}
                    width={350}
                    height={350}
                margin={{ top: 40, bottom: 20, left: 60, right: 60 }}
                    slotProps={{
                      legend: {
                        direction: 'row',
                        position: { vertical: 'top', horizontal: 'middle' },
                        padding: 0
                      }
                    }}
                    sx={{
                      willChange: 'auto',
                      contain: 'layout',
                      '& .MuiChartsLegend-root': {
                        '& .MuiChartsLegend-series': {
                          '& .MuiChartsLegend-label': {
                            fill: darkMode ? '#ccc' : '#666',
                            fontSize: '0.875rem',
                          },
                        },
                      },
                    }}
                  />
                </Box>
              ) : (
                <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                    Nu există date pentru distribuția cheltuielilor.
                  </Typography>
                </Box>
              )}
            </Card>
          </Grid>

          {/* Top Servicii după Venituri */}
          <Grid item xs={12}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Top Servicii după Venituri
              </Typography>
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>Serviciu</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Programări Finalizate</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Încasări Generate</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">% din Total</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {stats?.topServices?.map((service: any, index: number) => (
                      <TableRow key={index} hover>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`}>
                          <Box className="flex items-center">
                            <ViewList sx={{ fontSize: 20, mr: 2, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
                            <Typography variant="body1" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-semibold`}>
                              {service.name}
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          <Box className="flex items-center justify-end">
                            <Event sx={{ fontSize: 16, mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
                            {service.appointments}
                          </Box>
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          <Box className="flex items-center justify-end">
                            <Payments sx={{ fontSize: 16, mr: 1, color: darkMode ? '#10b981' : '#059669' }} />
                            {service.revenue} lei
                          </Box>
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          <Chip 
                            label={`${service.percentage}%`}
                            size="small"
                            sx={{
                              backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                              color: 'white',
                              fontWeight: 'bold'
                            }}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* RAPOARTE SERVICII */}
      {activeTab === 1 && (
        <Grid container spacing={3}>
          {/* Statistici Rapide Servicii */}
          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <ViewList sx={{ fontSize: 32, color: darkMode ? '#3b82f6' : '#1a1a66', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {stats?.totalServices || 0}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                Servicii Active
              </Typography>
            </Card>
          </Grid>

          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <Schedule sx={{ fontSize: 32, color: darkMode ? '#10b981' : '#059669', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {stats?.totalServiceAppointments || 0}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                Programări Servicii
              </Typography>
            </Card>
          </Grid>

          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <Payments sx={{ fontSize: 32, color: darkMode ? '#f59e0b' : '#d97706', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {stats?.averageServicePrice || 0}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                Preț Mediu Serviciu
              </Typography>
            </Card>
          </Grid>

          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <Schedule sx={{ fontSize: 32, color: darkMode ? '#3b82f6' : '#2563eb', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {stats?.averageServiceDuration || 0}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                Durată Medie (min)
              </Typography>
            </Card>
          </Grid>

          {/* Top 5 Servicii Populare */}
          <Grid item xs={12} md={6}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              height: '100%',
              display: 'flex',
              flexDirection: 'column'
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Top 5 Servicii Populare
              </Typography>
              {stats?.popularServices && stats.popularServices.length > 0 ? (
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <BarChart
                xAxis={[{
                      data: stats.popularServices.map((item: any) => safeString(item.name)),
                      scaleType: 'band'
                    }]}
                    yAxis={[{
                      min: 0,
                      tickNumber: 5,
                      valueFormatter: (value: number) => Math.floor(value).toString(),
                    }]}
                    series={[
                      {
                        data: stats.popularServices.map((item: any) => safeNumber(item.appointments)),
                        label: 'Programări',
                        color: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                    ]}
                    height={400}
                    margin={{ left: 40, right: 40, top: 40, bottom: 60 }}
                    grid={{ vertical: false, horizontal: false }}
                sx={{
                      willChange: 'auto',
                      contain: 'layout',
                      '& .MuiChartsAxis-root': {
                        '& .MuiChartsAxis-tickLabel': {
                          fill: darkMode ? '#ccc' : '#666',
                        },
                        '& .MuiChartsAxis-line': {
                          stroke: darkMode ? '#555' : '#ddd',
                        },
                      },
                    }}
                  />
                </Box>
              ) : (
                <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                  Nu există date pentru serviciile populare.
                </Typography>
              )}
            </Card>
          </Grid>

          {/* Distribuția Serviciilor pe Categorii */}
          <Grid item xs={12} md={6}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              height: '100%',
              display: 'flex',
              flexDirection: 'column'
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Distribuția pe Categorii
              </Typography>
              {stats?.serviceCategories && stats.serviceCategories.length > 0 ? (
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
              <PieChart
                    series={[
                      {
                        data: stats.serviceCategories.map((item: any, index: number) => ({
                    id: index,
                          value: safeNumber(item.count),
                          label: safeString(item.name),
                        })),
                        innerRadius: 40,
                        outerRadius: 100,
                        paddingAngle: 2,
                        cornerRadius: 5
                      },
                    ]}
                    width={300}
                height={300}
                margin={{ top: 40, bottom: 20, left: 60, right: 60 }}
                    slotProps={{
                      legend: {
                        direction: 'row',
                        position: { vertical: 'top', horizontal: 'middle' },
                        padding: 0
                      }
                    }}
                    sx={{
                      willChange: 'auto',
                      contain: 'layout',
                      '& .MuiChartsLegend-root': {
                        '& .MuiChartsLegend-series': {
                          '& .MuiChartsLegend-label': {
                            fill: darkMode ? '#ccc' : '#666',
                            fontSize: '0.875rem',
                          },
                        },
                      },
                    }}
                  />
                </Box>
              ) : (
                <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                  Nu există date pentru categoriile de servicii.
                </Typography>
              )}
            </Card>
          </Grid>

          {/* Evoluția Serviciilor în Timp */}
          <Grid item xs={12}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              contain: 'layout style paint',
              transform: 'translate3d(0, 0, 0)',
              isolation: 'isolate',
              willChange: 'auto'
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Evoluția Serviciilor în Timp
              </Typography>
              {stats?.serviceEvolution && stats.serviceEvolution.length > 0 ? (
                <Box>
                  <MemoizedLineChart 
                    data={stats.serviceEvolution} 
                    darkMode={darkMode}
                    title="Programări"
                    color="#3b82f6"
                  />
                </Box>
              ) : (
                <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                  Nu există date pentru evoluția serviciilor.
                </Typography>
              )}
            </Card>
          </Grid>

          {/* Detalii Servicii */}
          <Grid item xs={12}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Detalii Servicii
              </Typography>
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>Serviciu</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Categorie</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Preț</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Durată</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Programări</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {stats?.serviceDetails?.map((service: any, index: number) => (
                      <TableRow key={index} hover>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`}>
                          <Box className="flex items-center">
                            <ViewList sx={{ fontSize: 20, mr: 2, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
                            <Typography variant="body1" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-semibold`}>
                              {service.name}
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          <Chip 
                            label={service.category}
                            size="small"
                            sx={{
                              backgroundColor: darkMode ? '#333' : '#e0e0e0',
                              color: darkMode ? '#fff' : '#000',
                              fontWeight: 'bold'
                            }}
                          />
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          <Box className="flex items-center justify-end">
                            <Payments sx={{ fontSize: 16, mr: 1, color: darkMode ? '#10b981' : '#059669' }} />
                            {service.price} lei
                          </Box>
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          <Box className="flex items-center justify-end">
                            <Schedule sx={{ fontSize: 16, mr: 1, color: darkMode ? '#3b82f6' : '#2563eb' }} />
                            {service.duration} min
                          </Box>
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          {service.appointments}
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          <Chip 
                            label={service.isActive ? 'Activ' : 'Inactiv'}
                            size="small"
                            sx={{
                              backgroundColor: service.isActive ? '#10b981' : '#ef4444',
                              color: 'white',
                              fontWeight: 'bold'
                            }}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* RAPOARTE CLIENTI */}
      {activeTab === 2 && (
        <Grid container spacing={3}>
          {/* Statistici Rapide Clienți */}
          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <People sx={{ fontSize: 32, color: darkMode ? '#3b82f6' : '#1a1a66', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {stats?.totalClients || 0}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                Clienți Totali
              </Typography>
            </Card>
          </Grid>

          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <People sx={{ fontSize: 32, color: darkMode ? '#10b981' : '#059669', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {stats?.newClients || 0}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                Clienți Noi
              </Typography>
            </Card>
          </Grid>

          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <People sx={{ fontSize: 32, color: darkMode ? '#f59e0b' : '#d97706', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {stats?.returningClients || 0}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                Clienți Recurenți
              </Typography>
            </Card>
          </Grid>

          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <Payments sx={{ fontSize: 32, color: darkMode ? '#3b82f6' : '#2563eb', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {stats?.averageClientValue || 0}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                Valoare Medie Client
              </Typography>
            </Card>
          </Grid>

          {/* Distribuția Clienților */}
          <Grid item xs={12} md={6}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              height: '100%',
              display: 'flex',
              flexDirection: 'column'
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Distribuția Clienților
              </Typography>
              <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
              <PieChart
                  series={[
                    {
                  data: [
                        {
                          id: 0,
                          value: safeNumber(stats?.newClients),
                          label: 'Clienți Noi',
                          color: '#2196f3'
                        },
                        {
                          id: 1,
                          value: safeNumber(stats?.returningClients),
                          label: 'Clienți Recurenți',
                          color: '#4caf50'
                        },
                      ],
                      innerRadius: 40,
                      outerRadius: 100,
                      paddingAngle: 2,
                      cornerRadius: 5
                    },
                  ]}
                  width={300}
                height={300}
                margin={{ top: 40, bottom: 20, left: 60, right: 60 }}
                  slotProps={{
                    legend: {
                      direction: 'row',
                      position: { vertical: 'top', horizontal: 'middle' },
                      padding: 0
                    }
                  }}
                  sx={{
                    willChange: 'auto',
                    '& .MuiChartsLegend-root': {
                      '& .MuiChartsLegend-series': {
                        '& .MuiChartsLegend-label': {
                          fill: darkMode ? '#ccc' : '#666',
                          fontSize: '0.875rem',
                        },
                      },
                    },
                  }}
                />
              </Box>
            </Card>
          </Grid>

          {/* Top Clienți după Valoare */}
          <Grid item xs={12} md={6}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              height: '100%',
              display: 'flex',
              flexDirection: 'column'
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Top Clienți după Valoare
              </Typography>
              {stats?.topClients && stats.topClients.length > 0 ? (
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <BarChart
                xAxis={[{
                      data: stats.topClients.map((item: any) => safeString(item.name)),
                      scaleType: 'band'
                    }]}
                    yAxis={[{
                      min: 0,
                      tickNumber: 5,
                      valueFormatter: (value: number) => Math.floor(value).toString(),
                    }]}
                    series={[
                      {
                        data: stats.topClients.map((item: any) => safeNumber(item.totalValue)),
                        label: 'Valoare (lei)',
                        color: darkMode ? '#3b82f6' : '#1a1a66',
                      },
                    ]}
                    height={400}
                    margin={{ left: 40, right: 40, top: 40, bottom: 60 }}
                    grid={{ vertical: false, horizontal: false }}
                sx={{
                      willChange: 'auto',
                      contain: 'layout',
                      '& .MuiChartsAxis-root': {
                        '& .MuiChartsAxis-tickLabel': {
                          fill: darkMode ? '#ccc' : '#666',
                        },
                        '& .MuiChartsAxis-line': {
                          stroke: darkMode ? '#555' : '#ddd',
                        },
                      },
                    }}
                  />
                </Box>
              ) : (
                <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                  Nu există date pentru top clienți.
                </Typography>
              )}
            </Card>
          </Grid>

          {/* Evoluția Clienților în Timp */}
          <Grid item xs={12}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              contain: 'layout style paint',
              transform: 'translate3d(0, 0, 0)',
              isolation: 'isolate',
              willChange: 'auto'
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Evoluția Clienților în Timp
              </Typography>
              {stats?.clientEvolution && stats.clientEvolution.length > 0 ? (
                <Box>
                  <Box sx={{ display: 'flex', gap: 2, flexDirection: 'column' }}>
                    <MemoizedLineChart 
                      data={stats.clientEvolution.map((item: any) => ({ ...item, amount: item.newClients }))} 
                      darkMode={darkMode}
                      title="Clienți Noi"
                      color="#10b981"
                    />
                    <MemoizedLineChart 
                      data={stats.clientEvolution.map((item: any) => ({ ...item, amount: item.returningClients }))} 
                      darkMode={darkMode}
                      title="Clienți Recurenți"
                      color="#f59e0b"
                    />
                  </Box>
                </Box>
              ) : (
                <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                  Nu există date pentru evoluția clienților.
                </Typography>
              )}
            </Card>
          </Grid>

          {/* Detalii Clienți */}
          <Grid item xs={12}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Detalii Clienți
              </Typography>
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>Client</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Telefon</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Programări Finalizate</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Încasări Generate</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Ultima Vizită</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Tip</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {stats?.clientDetails?.map((client: any, index: number) => (
                      <TableRow key={index} hover>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`}>
                          <Box className="flex items-center">
                            <Box 
                              sx={{
                                width: 32,
                                height: 32,
                                borderRadius: '50%',
                                backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                                color: 'white',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 'bold',
                                fontSize: '0.9rem',
                                mr: 2
                              }}
                            >
                              {client.name.charAt(0)}
                            </Box>
                            <Typography variant="body1" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-semibold`}>
                              {client.name}
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          {client.phone}
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          <Box className="flex items-center justify-end">
                            <Event sx={{ fontSize: 16, mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
                            {client.appointments}
                          </Box>
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          <Box className="flex items-center justify-end">
                            <Payments sx={{ fontSize: 16, mr: 1, color: darkMode ? '#10b981' : '#059669' }} />
                            {client.totalValue} lei
                          </Box>
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          {client.lastVisit}
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          <Chip 
                            label={client.isNew ? 'Nou' : 'Recurent'}
                            size="small"
                            sx={{
                              backgroundColor: client.isNew ? '#10b981' : '#f59e0b',
                              color: 'white',
                              fontWeight: 'bold'
                            }}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* RAPOARTE ANGAJATI */}
      {activeTab === 3 && (
        <Grid container spacing={3}>
          {/* Performanța Angajaților */}
          <Grid item xs={12} md={8}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              height: '100%',
              display: 'flex',
              flexDirection: 'column'
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Performanța Angajaților
              </Typography>
              {stats?.employeePerformance && stats.employeePerformance.length > 0 ? (
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <BarChart
                xAxis={[{
                      data: stats.employeePerformance.map((item: any) => safeString(item.name)),
                      scaleType: 'band'
                    }]}
                    yAxis={[{
                      min: 0,
                      tickNumber: 5,
                      valueFormatter: (value: number) => Math.floor(value).toString(),
                    }]}
                    series={[
                      {
                        data: stats.employeePerformance.map((item: any) => safeNumber(item.revenue)),
                        label: 'Venituri (lei)',
                        color: darkMode ? '#ad1457' : '#880e4f',
                      },
                    ]}
                    height={400}
                    margin={{ left: 40, right: 40, top: 40, bottom: 60 }}
                    grid={{ vertical: false, horizontal: false }}
                sx={{
                      willChange: 'auto',
                      contain: 'layout',
                      '& .MuiChartsAxis-root': {
                        '& .MuiChartsAxis-tickLabel': {
                          fill: darkMode ? '#ccc' : '#666',
                        },
                        '& .MuiChartsAxis-line': {
                          stroke: darkMode ? '#555' : '#ddd',
                        },
                      },
                    }}
                  />
                </Box>
              ) : (
                <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                  Nu există date pentru performanța angajaților.
                </Typography>
              )}
            </Card>
          </Grid>

          {/* Gradul de Ocupare */}
          <Grid item xs={12} md={4}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              height: '100%',
              display: 'flex',
              flexDirection: 'column'
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Gradul de Ocupare
              </Typography>
              <Box className="space-y-3" sx={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                {stats?.employeeOccupancy?.map((emp: any, index: number) => (
                  <Box key={index}>
                    <Box className="flex justify-between items-center mb-1">
                      <Typography variant="body2" className={`${darkMode ? 'text-white' : 'text-gray-800'}`}>
                        {emp.name}
                      </Typography>
                      <Typography variant="body2" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                        {emp.occupancy}%
                      </Typography>
                    </Box>
                    <Box 
                      sx={{
                        width: '100%',
                        height: 8,
                        backgroundColor: darkMode ? '#333' : '#e0e0e0',
                        borderRadius: 4,
                        overflow: 'hidden'
                      }}
                    >
                      <Box 
                        sx={{
                          width: `${emp.occupancy}%`,
                          height: '100%',
                          backgroundColor: emp.occupancy >= 80 ? '#ef4444' : 
                                         emp.occupancy >= 60 ? '#f59e0b' : '#10b981',
                          transition: 'width 0.3s ease'
                        }}
                      />
                    </Box>
                  </Box>
                ))}
              </Box>
            </Card>
          </Grid>

          {/* Raport de Activitate Detaliat */}
          <Grid item xs={12}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Raport de Activitate Detaliat
              </Typography>
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>Angajat</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Programări Finalizate</TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Încasări Generate</TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Timp Lucrat</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Grad Ocupare</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {stats?.employeeActivity?.map((emp: any, index: number) => (
                      <TableRow key={index} hover>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`}>
                          <Box className="flex items-center">
                            <Box 
                              sx={{
                                width: 32,
                                height: 32,
                                borderRadius: '50%',
                                backgroundColor: darkMode ? '#3b82f6' : '#1a1a66',
                                color: 'white',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 'bold',
                                fontSize: '0.9rem',
                                mr: 2
                              }}
                            >
                              {emp.name.charAt(0)}
                            </Box>
                            <Box>
                              <Typography variant="body1" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-semibold`}>
                                {emp.name}
                              </Typography>
                              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                                {emp.position}
                              </Typography>
                            </Box>
                          </Box>
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          <Box className="flex items-center justify-end">
                            <Event sx={{ fontSize: 16, mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
                            {emp.completedAppointments}
                          </Box>
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          <Box className="flex items-center justify-end">
                            <Payments sx={{ fontSize: 16, mr: 1, color: darkMode ? '#10b981' : '#059669' }} />
                            {emp.revenue} lei
                          </Box>
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          <Box className="flex items-center justify-end">
                            <Schedule sx={{ fontSize: 16, mr: 1, color: darkMode ? '#3b82f6' : '#2563eb' }} />
                            {formatHours(emp.hoursWorked)}
                          </Box>
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          <Box className="flex items-center justify-end">
                            <Chip 
                              label={`${emp.occupancy}%`}
                              size="small"
                              sx={{
                                backgroundColor: emp.occupancy >= 80 ? '#ef4444' : 
                                               emp.occupancy >= 60 ? '#f59e0b' : '#10b981',
                                color: 'white',
                                fontWeight: 'bold'
                              }}
                            />
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* RAPOARTE SMS */}
      {activeTab === 4 && (
        <Grid container spacing={3}>
          {/* Statistici Rapide */}
          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <Sms sx={{ fontSize: 32, color: darkMode ? '#3b82f6' : '#1a1a66', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {smsStats?.totalSmsCount || 0}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                SMS-uri Trimise
              </Typography>
            </Card>
          </Grid>

          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <Receipt sx={{ fontSize: 32, color: darkMode ? '#ef4444' : '#dc2626', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {(smsStats?.totalCost || 0).toFixed(2)} lei
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                Cost Total
              </Typography>
            </Card>
          </Grid>

          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <Phone sx={{ fontSize: 32, color: '#10b981', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {(smsStats?.totalSmsCount || 0) - (smsStats?.errorSms?.length || 0)}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                SMS-uri de Succes
              </Typography>
            </Card>
          </Grid>

          <Grid item xs={12} md={3}>
            <Card sx={{ 
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              textAlign: 'center'
            }}>
              <Sms sx={{ fontSize: 32, color: '#f59e0b', mb: 1 }} />
              <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>
                {smsStats?.errorSms?.length || 0}
              </Typography>
              <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                SMS-uri cu Erori
              </Typography>
            </Card>
          </Grid>

          {/* Statistici pe tip */}
          <Grid item xs={12} md={6}>
            <Card sx={{
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              height: 400
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                SMS-uri pe Tip
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>Tip</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Număr</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Cost</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {smsStats?.statsByType?.map((stat: any, index: number) => (
                      <TableRow key={index} hover>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`}>
                          <Chip
                            label={getSmsTypeLabel(stat.smsType)}
                            size="small"
                            sx={{
                              backgroundColor: getSmsTypeColor(stat.smsType),
                              color: 'white',
                              fontWeight: 'bold'
                            }}
                          />
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          {stat._count.id}
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          {(stat._sum.cost || 0).toFixed(2)} lei
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          </Grid>

          {/* Evoluția ultimele 6 luni */}
          <Grid item xs={12} md={6}>
            <Card sx={{
              backgroundColor: darkMode ? '#1e1e1e' : '#fff',
              border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
              borderRadius: 2,
              p: 3,
              height: 400
            }}>
              <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                Evoluția Ultimele 6 Luni
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>Luna</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">SMS-uri</TableCell>
                      <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`} align="right">Cost</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {monthlyStats.slice(-6).map((stat: any, index: number) => (
                      <TableRow key={index} hover>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`}>
                          <Box className="flex items-center">
                            <Event sx={{ fontSize: 16, mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
                            {stat.monthName} {stat.year}
                          </Box>
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          {stat.smsCount}
                        </TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`} align="right">
                          {stat.totalCost.toFixed(2)} lei
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          </Grid>

          {/* SMS-uri cu erori */}
          {smsStats?.errorSms && smsStats.errorSms.length > 0 && (
            <Grid item xs={12}>
              <Card sx={{
                backgroundColor: darkMode ? '#1e1e1e' : '#fff',
                border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
                borderRadius: 2,
                p: 3
              }}>
                <Typography variant="h6" className={`${darkMode ? 'text-white' : 'text-gray-800'} mb-4 font-bold`} sx={{ textAlign: 'center' }}>
                  SMS-uri cu Erori
                </Typography>
                <TableContainer>
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>Tip</TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>Telefon</TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>Eroare</TableCell>
                        <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold`}>Data</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {smsStats.errorSms.map((sms: any) => (
                        <TableRow key={sms.id} hover>
                          <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`}>
                            <Chip
                              label={getSmsTypeLabel(sms.smsType)}
                              size="small"
                              sx={{
                                backgroundColor: '#ef4444',
                                color: 'white',
                                fontWeight: 'bold'
                              }}
                            />
                          </TableCell>
                          <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`}>
                            {sms.clientPhone}
                          </TableCell>
                          <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`}>
                            {sms.errorMessage}
                          </TableCell>
                          <TableCell className={`${darkMode ? 'text-white' : 'text-gray-800'}`}>
                            {new Date(sms.sentAt).toLocaleDateString('ro-RO')}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Card>
            </Grid>
          )}
        </Grid>
      )}

    </Box>
  );
};

export default Reports;