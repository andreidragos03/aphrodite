import React, { useEffect, useState, useMemo, useContext } from "react";
import api from '../../api/api';
import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, TableSortLabel, TablePagination, Tabs, Tab, Alert, Card, CardContent, Typography, useMediaQuery, Stack, Chip, CircularProgress, Button } from "@mui/material";
import { ThemeContext } from '../../context/ThemeContext';
import { usePermissions } from "../../context/PermissionContext";
import { useSocket } from "../../context/SocketContext";
import { useLocation as useLocationContext } from "../../context/LocationContext";
import ReceiptIcon from '@mui/icons-material/Receipt';
import DescriptionIcon from '@mui/icons-material/Description';
import PaymentsIcon from '@mui/icons-material/Payments';
import Contacts from '@mui/icons-material/Contacts';
import Person from '@mui/icons-material/Person';
import AssessmentIcon from '@mui/icons-material/Assessment';
import PrintIcon from '@mui/icons-material/Print';
import Swal from 'sweetalert2';

const Accounting: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { hasPermission } = usePermissions();
  const { socket } = useSocket();
  const { selectedLocationId } = useLocationContext();
  const [earnings, setEarnings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const isLargeScreen = useMediaQuery('(min-width:1200px)');
  const [order, setOrder] = useState<"asc" | "desc">(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedSort = localStorage.getItem(`user-${id}_accountingSortOrder`);
      if (savedSort) {
        const { order: savedOrder } = JSON.parse(savedSort);
        return savedOrder || "desc";
      }
    }
    return "desc";
  });
  const [orderBy, setOrderBy] = useState<string>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedSort = localStorage.getItem(`user-${id}_accountingSortOrder`);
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
      const savedPage = localStorage.getItem(`user-${id}_accountingPage`);
      return savedPage ? parseInt(savedPage, 10) : 0;
    }
    return 0;
  });
  const [rowsPerPage, setRowsPerPage] = useState(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedRowsPerPage = localStorage.getItem(`user-${id}_accountingRowsPerPage`);
      return savedRowsPerPage ? parseInt(savedRowsPerPage, 10) : 10;
    }
    return 10;
  });
  const [tabValue, setTabValue] = useState<string>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      return localStorage.getItem(`user-${id}_accountingTab`) || 'facturi-emise';
    }
    return 'facturi-emise';
  });

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        await fetchEarnings();
      } catch {
        // Handle error silently
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [selectedLocationId]);

  // Reset page when location changes
  useEffect(() => {
    setPage(0);
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_accountingPage`, '0');
    }
  }, [selectedLocationId]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_accountingTab`, tabValue);
    }
  }, [tabValue]);

  // SweetAlert dark mode styles
  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `
      .swal-dark {
        background-color: #1e1e1e !important;
        color: #fff !important;
      }
      .swal-dark-title {
        color: #fff !important;
      }
      .swal-dark-content {
        color: #fff !important;
      }
      .swal-dark-confirm {
        background-color: #3b82f6 !important;
        color: #fff !important;
      }
      .swal-dark-confirm:hover {
        background-color: #60a5fa !important;
      }
    `;
    document.head.appendChild(style);
    return () => { document.head.removeChild(style); };
  }, []);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_accountingSortOrder`, JSON.stringify({ order, orderBy }));
    }
  }, [order, orderBy]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_accountingPage`, page.toString());
    }
  }, [page]);

  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = (data: { type: string }) => {
      if (data.type === 'earnings') {
        fetchEarnings();
      }
    };
    
    socket.on('refreshData', handleRefreshData);
    
    return () => {
      socket.off('refreshData', handleRefreshData);
    };
  }, [socket]);

  const fetchEarnings = async () => {
    try {
      const response = await api.get("/earnings");
      setEarnings(response.data);
    } catch {
      // Handle error silently
    }
  };

  const handleGenerateReportX = async () => {
    try {
      const result = await Swal.fire({
        title: "Generează Raportul X?",
        html: `
          <div style="text-align: center; margin: 15px 0; font-size: 14px;">
            <p><strong>Raportul X</strong> - Raport informativ pentru control intern</p>
            <p>Nu resetează memoria zilnică a casei de marcat</p>
            <p>Poți scoate mai multe rapoarte X într-o zi</p>
          </div>
          <p style="color: #666; font-size: 13px; margin-top: 10px; font-style: italic; text-align: center;">
            Această acțiune va genera un raport X prin casa de marcat.
          </p>
        `,
        icon: "question",
        showCancelButton: true,
        confirmButtonColor: darkMode ? "#3b82f6" : "#1a1a66",
        cancelButtonColor: "#d33",
        confirmButtonText: "Generează Raportul X",
        cancelButtonText: "Anulează",
        customClass: {
          popup: darkMode ? "swal-dark" : "",
          title: darkMode ? "swal-dark-title" : "",
          htmlContainer: darkMode ? "swal-dark-content" : "",
          confirmButton: darkMode ? "swal-dark-confirm" : ""
        }
      });

      if (result.isConfirmed) {
        const response = await api.post("/earnings/reports/x", {}, {
          params: { locationId: selectedLocationId }
        });

        if (response.data.success) {
          await Swal.fire({
            title: "Raportul X generat cu succes!",
            html: `
              <div style="text-align: center; margin: 15px 0; font-size: 14px;">
                <p><strong>Numărul raportului:</strong> ${response.data.reportNumber}</p>
                <p><strong>Locația:</strong> ${response.data.location}</p>
              </div>
            `,
            icon: "success",
            confirmButtonColor: darkMode ? "#3b82f6" : "#1a1a66",
            customClass: {
              popup: darkMode ? "swal-dark" : "",
              title: darkMode ? "swal-dark-title" : "",
              htmlContainer: darkMode ? "swal-dark-content" : "",
              confirmButton: darkMode ? "swal-dark-confirm" : ""
            }
          });
        }
      }
    } catch (error: any) {
      console.error('Eroare la generarea Raportului X:', error);
      await Swal.fire({
        title: "Eroare la generarea Raportului X",
        html: `
          <div style="text-align: center; margin: 15px 0; font-size: 14px;">
            <p><strong>Eroare:</strong> ${error.response?.data?.message || 'Eroare necunoscută'}</p>
            ${error.response?.data?.details ? `<p><strong>Detalii:</strong> ${error.response.data.details}</p>` : ''}
          </div>
        `,
        icon: "error",
        confirmButtonColor: darkMode ? "#3b82f6" : "#1a1a66",
        customClass: {
          popup: darkMode ? "swal-dark" : "",
          title: darkMode ? "swal-dark-title" : "",
          htmlContainer: darkMode ? "swal-dark-content" : "",
          confirmButton: darkMode ? "swal-dark-confirm" : ""
        }
      });
    }
  };

  const handleGenerateReportZ = async () => {
    try {
      const result = await Swal.fire({
        title: "Generează Raportul Z?",
        html: `
          <div style="text-align: center; margin: 15px 0; font-size: 14px;">
            <p><strong>Raportul Z</strong> - Raport de închidere zilnică obligatoriu</p>
            <p>Resetează contorul zilnic al casei de marcat</p>
            <p>Trebuie emis la sfârșitul zilei de lucru</p>
          </div>
          <p style="color: #f56565; font-size: 13px; margin-top: 10px; font-style: italic; text-align: center;">
            ⚠️ Atenție: Această acțiune va reseta contorul zilnic al casei de marcat!
          </p>
        `,
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#d33",
        cancelButtonColor: "#666",
        confirmButtonText: "Generează Raportul Z",
        cancelButtonText: "Anulează",
        customClass: {
          popup: darkMode ? "swal-dark" : "",
          title: darkMode ? "swal-dark-title" : "",
          htmlContainer: darkMode ? "swal-dark-content" : "",
          confirmButton: darkMode ? "swal-dark-confirm" : ""
        }
      });

      if (result.isConfirmed) {
        const response = await api.post("/earnings/reports/z", {}, {
          params: { locationId: selectedLocationId }
        });

        if (response.data.success) {
          await Swal.fire({
            title: "Raportul Z generat cu succes!",
            html: `
              <div style="text-align: center; margin: 15px 0; font-size: 14px;">
                <p><strong>Numărul raportului:</strong> ${response.data.reportNumber}</p>
                <p><strong>Locația:</strong> ${response.data.location}</p>
                <p style="color: #f56565; font-weight: bold;">Contorul zilnic a fost resetat!</p>
              </div>
            `,
            icon: "success",
            confirmButtonColor: darkMode ? "#3b82f6" : "#1a1a66",
            customClass: {
              popup: darkMode ? "swal-dark" : "",
              title: darkMode ? "swal-dark-title" : "",
              htmlContainer: darkMode ? "swal-dark-content" : "",
              confirmButton: darkMode ? "swal-dark-confirm" : ""
            }
          });
        }
      }
    } catch (error: any) {
      console.error('Eroare la generarea Raportului Z:', error);
      await Swal.fire({
        title: "Eroare la generarea Raportului Z",
        html: `
          <div style="text-align: center; margin: 15px 0; font-size: 14px;">
            <p><strong>Eroare:</strong> ${error.response?.data?.message || 'Eroare necunoscută'}</p>
            ${error.response?.data?.details ? `<p><strong>Detalii:</strong> ${error.response.data.details}</p>` : ''}
          </div>
        `,
        icon: "error",
        confirmButtonColor: darkMode ? "#3b82f6" : "#1a1a66",
        customClass: {
          popup: darkMode ? "swal-dark" : "",
          title: darkMode ? "swal-dark-title" : "",
          htmlContainer: darkMode ? "swal-dark-content" : "",
          confirmButton: darkMode ? "swal-dark-confirm" : ""
        }
      });
    }
  };

  const sortedEarnings = [...earnings].sort((a, b) => {
    if (orderBy === "client") {
      const aName = `${a.client?.firstName} ${a.client?.lastName}`;
      const bName = `${b.client?.firstName} ${b.client?.lastName}`;
      return order === "asc" ? aName.localeCompare(bName) : bName.localeCompare(aName);
    }
    if (orderBy === "employee") {
      const aName = `${a.employee?.firstName} ${a.employee?.lastName}`;
      const bName = `${b.employee?.firstName} ${b.employee?.lastName}`;
      return order === "asc" ? aName.localeCompare(bName) : bName.localeCompare(aName);
    }
    if (orderBy === "date") {
      const aDate = new Date(a.date);
      const bDate = new Date(b.date);
      return order === "asc" ? aDate.getTime() - bDate.getTime() : bDate.getTime() - aDate.getTime();
    }
    if (orderBy === "amount") {
      const aAmount = Number(a.totalPrice) || 0;
      const bAmount = Number(b.totalPrice) || 0;
      return order === "asc" ? aAmount - bAmount : bAmount - aAmount;
    }
    if (a[orderBy] < b[orderBy]) return order === "asc" ? -1 : 1;
    if (a[orderBy] > b[orderBy]) return order === "asc" ? 1 : -1;
    return 0;
  });

  // Filtrăm earnings-urile în funcție de tab
  const filteredEarnings = useMemo(() => {
    if (tabValue === 'raportX' || tabValue === 'raportZ') {
      // Pentru rapoartele X și Z, afișăm toate earnings-urile din ziua curentă
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      
      return sortedEarnings.filter((earning: any) => {
        const earningDate = new Date(earning.date);
        return earningDate >= today && earningDate < tomorrow;
      });
    }
    
    return sortedEarnings.filter((earning: any) => {
      if (tabValue === 'facturi-emise') {
        return earning.invoiceIssued && earning.invoiceNumber;
      } else if (tabValue === 'facturi-primite') {
        // Pentru facturi primite, nu afișăm nimic deocamdată
        // (în viitor aici se vor afișa facturile primite de la furnizori)
        return false;
      } else if (tabValue === 'bonuri') {
        return earning.fiscalReceiptIssued && earning.fiscalReceiptNumber;
      } else if (tabValue === 'chitante') {
        // Pentru chitanțe, nu afișăm earnings-urile (nu au treabă cu chitanțele)
        return false;
      }
      return false;
    });
  }, [sortedEarnings, tabValue]);

  const paginatedEarnings = filteredEarnings.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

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
      localStorage.setItem(`user-${id}_accountingPage`, newPage.toString());
    }
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newRowsPerPage = parseInt(event.target.value, 10);
    setRowsPerPage(newRowsPerPage);
    setPage(0);
    
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_accountingRowsPerPage`, newRowsPerPage.toString());
    }
  };

  // Verificăm permisiunile
  if (!hasPermission("Contabilitate", "Vizualizare")) {
    return (
      <Box p={{ xs: 1, sm: 3 }}>
        <Alert severity="warning">
          Nu aveți permisiunea de a accesa această pagină.
        </Alert>
      </Box>
    );
  }

  const AccountingCard = ({ earning }: { earning: any }) => (
    <Card 
      sx={{ 
        height: '100%', 
        display: 'flex', 
        flexDirection: 'column',
        backgroundColor: darkMode ? '#1e1e1e' : 'white',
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
            {tabValue === 'facturi-emise' ? (
              <ReceiptIcon sx={{ mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            ) : tabValue === 'facturi-primite' ? (
              <ReceiptIcon sx={{ mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            ) : tabValue === 'bonuri' ? (
              <DescriptionIcon sx={{ mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            ) : tabValue === 'chitante' ? (
              <ReceiptIcon sx={{ mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            ) : tabValue === 'raportX' ? (
              <AssessmentIcon sx={{ mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            ) : (
              <PrintIcon sx={{ mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            )}
            {tabValue === 'facturi-emise' ? earning.invoiceNumber : 
             tabValue === 'facturi-primite' ? `Încasare #${earning.id}` :
             tabValue === 'bonuri' ? earning.fiscalReceiptNumber :
             tabValue === 'chitante' ? `Chitanță #${earning.id}` :
             tabValue === 'raportX' ? `Raport X #${earning.id}` : `Raport Z #${earning.id}`}
          </Typography>
          
          <Chip 
            label={new Date(earning.date).toLocaleDateString("ro-RO")}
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
            <Contacts sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            Client: {`${earning.client?.firstName} ${earning.client?.lastName}`}
          </Typography>
          
          <Typography variant="body2" sx={{ 
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit', 
            mb: 1, 
            fontSize: { xs: '0.75rem', sm: '0.875rem' },
            display: 'flex',
            alignItems: 'center'
          }}>
            <Person sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            Angajat: {`${earning.employee?.firstName} ${earning.employee?.lastName}`}
          </Typography>
          
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <DescriptionIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            {earning.description}
          </Typography>
        </Box>
        
        <Box sx={{ mt: 'auto', display: 'flex', justifyContent: 'center' }}>
          <Typography variant="h6" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            color: darkMode ? '#3b82f6' : '#1a1a66',
            fontSize: { xs: '1rem', sm: '1.25rem' },
            fontWeight: 'bold'
          }}>
            <PaymentsIcon sx={{ mr: 1, fontSize: '1.2rem' }} />
            {earning.totalPrice} lei
          </Typography>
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
      <Box>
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
            label="Facturi Emise" 
            value="facturi-emise"
            sx={{ textTransform: 'none' }}
          />
          <Tab 
            label="Facturi Primite" 
            value="facturi-primite"
            sx={{ textTransform: 'none' }}
          />
          <Tab 
            label="Bonuri Fiscale" 
            value="bonuri"
            sx={{ textTransform: 'none' }}
          />
          <Tab 
            label="Chitanțe" 
            value="chitante"
            sx={{ textTransform: 'none' }}
          />
          <Tab 
            label="Raportul Z" 
            value="raportZ"
            sx={{ textTransform: 'none' }}
          />
          <Tab 
            label="Raportul X" 
            value="raportX"
            sx={{ textTransform: 'none' }}
          />
        </Tabs>

        {/* Butoane pentru rapoarte */}
        {(tabValue === 'raportX' || tabValue === 'raportZ') && (
          <Box sx={{ mb: 2, display: 'flex', justifyContent: 'flex-start' }}>
            <Button
              variant="contained"
              color="primary"
              endIcon={tabValue === 'raportX' ? <AssessmentIcon /> : <PrintIcon />}
              onClick={tabValue === 'raportX' ? handleGenerateReportX : handleGenerateReportZ}
              sx={{ 
                background: darkMode ? "#3b82f6" : "#1a1a66", 
                "&:hover": { background: darkMode ? "#60a5fa" : "#333399" }, 
                textTransform: 'none',
                fontSize: { xs: '0.8rem', sm: '0.875rem' }
              }}
            >
              {tabValue === 'raportX' ? 'Generează Raportul X' : 'Generează Raportul Z'}
            </Button>
          </Box>
        )}

        {filteredEarnings.length === 0 ? (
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
            {tabValue === 'facturi-emise' ? 'Funcționalitatea va fi disponibilă în curând.' :
             tabValue === 'facturi-primite' ? 'Funcționalitatea va fi disponibilă în curând.' :
             tabValue === 'bonuri' ? 'Funcționalitatea va fi disponibilă în curând.' :
             tabValue === 'chitante' ? 'Funcționalitatea va fi disponibilă în curând.' :
             tabValue === 'raportX' ? 'Funcționalitatea va fi disponibilă în curând.' :
             'Funcționalitatea va fi disponibilă în curând.'}
          </Alert>
        ) : (
          <>
            {/* Table View - Only for large screens */}
            {isLargeScreen && (
              <TableContainer component={Paper} sx={{ 
                boxShadow: 3,
                backgroundColor: darkMode ? '#1e1e1e' : 'inherit',
                overflowX: 'auto',
                mb: 2
              }}>
                <Table>
                  <TableHead sx={{ backgroundColor: darkMode ? "#3b82f6" : "#1a1a66" }}>
                    <TableRow>
                      {[
                        { id: "number", label: tabValue === 'facturi-emise' ? "Nr. Factură" : 
                                         tabValue === 'facturi-primite' ? "Nr. Încasare" :
                                         tabValue === 'bonuri' ? "Nr. Bon" :
                                         tabValue === 'chitante' ? "Nr. Chitanță" :
                                         tabValue === 'raportX' ? "Nr. Încasare" : "Nr. Încasare" },
                        { id: "date", label: "Data" },
                        { id: "client", label: "Client" },
                        { id: "employee", label: "Angajat" },
                        { id: "description", label: "Descriere" },
                        { id: "amount", label: "Sumă" },
                      ].map(({ id, label }) => (
                        <TableCell 
                          key={id} 
                          sx={{ 
                            color: "white", 
                            fontWeight: "bold", 
                            textAlign: "center",
                            pl: { xs: 2, md: 5 },
                            fontSize: { xs: '0.75rem', sm: '0.875rem' }
                          }}
                        >
                          {id === "amount" ? (
                            <TableSortLabel
                              active={orderBy === id}
                              direction={orderBy === id ? order : "asc"}
                              onClick={() => handleSortRequest(id)}
                              sx={{
                                "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                color: "white",
                              }}
                            >
                              {label}
                            </TableSortLabel>
                          ) : (
                            <TableSortLabel
                              active={orderBy === id}
                              direction={orderBy === id ? order : "asc"}
                              onClick={() => handleSortRequest(id)}
                              sx={{
                                "&.Mui-active": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                "&:hover": { color: "#FFD700", "& .MuiTableSortLabel-icon": { color: "#FFD700" } },
                                color: "white",
                              }}
                            >
                              {label}
                            </TableSortLabel>
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {paginatedEarnings.map((earning) => (
                      <TableRow 
                        key={earning.id} 
                        sx={{ 
                          "&:hover": { backgroundColor: darkMode ? '#333333' : "#f5f5f5" },
                          backgroundColor: darkMode ? '#1e1e1e' : 'inherit',
                          color: darkMode ? '#fff' : 'inherit',
                          '& .MuiTableCell-root': {
                            color: darkMode ? '#fff' : 'inherit'
                          }
                        }}
                      >
                        <TableCell sx={{ textAlign: "center", fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                          {tabValue === 'facturi-emise' ? earning.invoiceNumber : 
                           tabValue === 'facturi-primite' ? `#${earning.id}` :
                           tabValue === 'bonuri' ? earning.fiscalReceiptNumber :
                           tabValue === 'chitante' ? `#${earning.id}` :
                           `#${earning.id}`}
                        </TableCell>
                        <TableCell sx={{ textAlign: "center", fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                          {new Date(earning.date).toLocaleDateString("ro-RO")}
                        </TableCell>
                        <TableCell sx={{ textAlign: "center", fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                          {`${earning.client?.firstName} ${earning.client?.lastName}`}
                        </TableCell>
                        <TableCell sx={{ textAlign: "center", fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                          {`${earning.employee?.firstName} ${earning.employee?.lastName}`}
                        </TableCell>
                        <TableCell sx={{ textAlign: "center", fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                          {earning.description}
                        </TableCell>
                        <TableCell sx={{ textAlign: "center", fontSize: { xs: '0.75rem', sm: '0.875rem' }, fontWeight: 'bold' }}>
                          {earning.totalPrice} lei
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {/* Cards View - For all screens or when table is not shown */}
            {!isLargeScreen && (
              <Stack spacing={2} sx={{ mb: 2 }}>
                {paginatedEarnings.map((earning) => (
                  <AccountingCard key={earning.id} earning={earning} />
                ))}
              </Stack>
            )}

            {/* Pagination */}
            <Box sx={{ display: 'flex', justifyContent: 'center' }}>
              <TablePagination
                component="div"
                rowsPerPageOptions={[10, 25, 50]}
                count={filteredEarnings.length}
                rowsPerPage={rowsPerPage}
                page={page}
                onPageChange={handleChangePage}
                onRowsPerPageChange={handleChangeRowsPerPage}
                labelRowsPerPage={`${tabValue === 'facturi-emise' ? 'Facturi emise' : 
                                  tabValue === 'facturi-primite' ? 'Facturi primite' :
                                  tabValue === 'bonuri' ? 'Bonuri' :
                                  tabValue === 'chitante' ? 'Chitanțe' :
                                  tabValue === 'raportX' ? 'Încasări' : 'Încasări'} pe pagină:`}
                labelDisplayedRows={({ from, count }) => 
                  `Pagina ${Math.ceil(from / rowsPerPage)} din ${Math.ceil(count / rowsPerPage)}`}
                sx={{ 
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
                  }
                }}
              />
            </Box>
          </>
        )}
      </Box>
    </Box>
  );
};

export default Accounting;
