import React, { useEffect, useState, useContext } from "react";
import { useLocation } from "react-router-dom";
import api from "../../api/api";
import ViewModuleIcon from '@mui/icons-material/ViewModule';
import ViewListIcon from '@mui/icons-material/ViewList';
import Receipt from '@mui/icons-material/Receipt';
import DescriptionIcon from '@mui/icons-material/Description';
import Payments from '@mui/icons-material/Payments';
import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, Box, TableSortLabel, TablePagination, ToggleButtonGroup, ToggleButton, Alert, Grid, Card, CardContent, Typography, useMediaQuery, Stack, Chip, CircularProgress } from "@mui/material";
import { ThemeContext } from '../../context/ThemeContext';
import { useSocket } from "../../context/SocketContext";
import { useLocation as useLocationContext } from "../../context/LocationContext";

const Expenses: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { socket } = useSocket();
  const { selectedLocationId } = useLocationContext();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedViewMode = localStorage.getItem(`user-${id}_expensesViewMode`);
      return savedViewMode === 'cards' ? 'cards' : 'table';
    }
    return 'table';
  });
  const isLargeScreen = useMediaQuery('(min-width:1200px)');
  const [order, setOrder] = useState<"asc" | "desc">(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedSort = localStorage.getItem(`user-${id}_expensesSortOrder`);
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
      const savedSort = localStorage.getItem(`user-${id}_expensesSortOrder`);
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
      const savedPage = localStorage.getItem(`user-${id}_expensesPage`);
      return savedPage ? parseInt(savedPage, 10) : 0;
    }
    return 0;
  });
  const [rowsPerPage, setRowsPerPage] = useState(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      const savedRowsPerPage = localStorage.getItem(`user-${id}_expensesRowsPerPage`);
      return savedRowsPerPage ? parseInt(savedRowsPerPage, 10) : 25;
    }
    return 8;
  });
  const location = useLocation();
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      // Nu reîncărca dacă avem deja cheltuieli
      if (expenses.length > 0) {
        setLoading(false);
        return;
      }
      
      setLoading(true);
      try {
        await fetchExpenses();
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
        const element = document.getElementById(`expense-${location.state.highlight}`);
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
      localStorage.setItem(`user-${id}_expensesPage`, '0');
    }
  }, [selectedLocationId]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_expensesSortOrder`, JSON.stringify({ order, orderBy }));
    }
  }, [order, orderBy]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_expensesPage`, page.toString());
    }
  }, [page]);

  useEffect(() => {
    if (!socket) return;
    
    const handleRefreshData = async (data: { type: string, action?: string }) => {
      if (data.type === 'expenses') {
        try {
          const response = await api.get("/expenses");
          const newExpenses = response.data;
          setExpenses(newExpenses);
          
          if (data.action === 'delete') {
            // Filtrăm cheltuielile în funcție de filtrul activ
            const newTotalPages = Math.ceil(newExpenses.length / rowsPerPage);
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
  }, [socket, page, rowsPerPage]);

  useEffect(() => {
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_expensesViewMode`, viewMode);
    }
  }, [viewMode]);

  useEffect(() => {
    if (!isLargeScreen && viewMode === 'table') {
      setViewMode('cards');
    }
  }, [isLargeScreen, viewMode]);

  const fetchExpenses = async () => {
    try {
      const response = await api.get("/expenses");
      setExpenses(response.data);
    } catch {
      // Handle error silently
    }
  };

  const sortedExpenses = [...expenses].sort((a, b) => {
    if (orderBy === "amount") {
      return order === "asc" ? a.amount - b.amount : b.amount - a.amount;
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

  const paginatedExpenses = sortedExpenses.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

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
      localStorage.setItem(`user-${id}_expensesPage`, newPage.toString());
    }
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newRowsPerPage = parseInt(event.target.value, 10);
    setRowsPerPage(newRowsPerPage);
    setPage(0);
    
    const savedUser = sessionStorage.getItem("user");
    if (savedUser) {
      const { id } = JSON.parse(savedUser);
      localStorage.setItem(`user-${id}_expensesRowsPerPage`, newRowsPerPage.toString());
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

  const handleChangeView = (_: React.MouseEvent<HTMLElement>, newView: 'table' | 'cards' | null) => {
    if (newView !== null) {
      setViewMode(newView);
    }
  };

  const formatCurrency = (amount: number) => {
    return `${new Intl.NumberFormat('ro-RO').format(amount)} lei`;
  };
  
  const ExpenseCard = ({ expense }: { expense: any }) => (
    <Card 
      id={`expense-${expense.id}`}
      sx={{ 
        height: '100%', 
        display: 'flex', 
        flexDirection: 'column',
        backgroundColor: expense.id === highlightedId ? 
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
            <Receipt sx={{ mr: 1, color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            Cheltuială
          </Typography>
          
          <Chip 
            label={highlightText(new Date(expense.date).toLocaleDateString("ro-RO"))}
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
            <DescriptionIcon sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            {highlightText(expense.description)}
          </Typography>
          
          <Typography variant="body2" sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            mb: 1, 
            color: darkMode ? 'rgba(255, 255, 255, 0.7)' : 'inherit',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }}>
            <Payments sx={{ mr: 1, fontSize: '1rem', color: darkMode ? '#3b82f6' : '#1a1a66' }} />
            Sumă: {highlightText(formatCurrency(expense.amount))}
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
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Stack direction="row" spacing={2} alignItems="center">
        </Stack>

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
      </Box>

      <Box>
        {sortedExpenses.length === 0 ? (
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
            Momentan nu există cheltuieli înregistrate.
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
                        { id: "description", label: "Descriere" },
                        { id: "amount", label: "Sumă" },
                        { id: "date", label: "Dată" },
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
                          {id !== "actions" ? (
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
                    {paginatedExpenses.map((expense) => (
                      <TableRow 
                        key={expense.id}
                        id={`expense-${expense.id}`}
                        sx={{ 
                          "&:hover": { backgroundColor: darkMode ? '#333333' : "#f5f5f5" },
                          backgroundColor: expense.id === highlightedId ? 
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
                        }}>{highlightText(expense.description)}</TableCell>
                        <TableCell sx={{ 
                          textAlign: "center",
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' },
                          whiteSpace: { xs: 'normal', sm: 'nowrap' }
                        }}>
                          {highlightText(formatCurrency(expense.amount))}
                        </TableCell>
                        <TableCell sx={{ 
                          textAlign: "center",
                          padding: { xs: '8px 4px', sm: '16px' },
                          fontSize: { xs: '0.75rem', sm: '0.875rem' },
                          whiteSpace: { xs: 'normal', sm: 'nowrap' }
                        }}>{highlightText(new Date(expense.date).toLocaleDateString("ro-RO"))}</TableCell>

                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <TablePagination
                  component="div"
                  rowsPerPageOptions={[10, 25, 50]}
                  count={sortedExpenses.length}
                  rowsPerPage={rowsPerPage}
                  page={page}
                  onPageChange={handleChangePage}
                  onRowsPerPageChange={handleChangeRowsPerPage}
                  labelRowsPerPage="Cheltuieli pe pagină:"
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
                  {paginatedExpenses.map((expense) => (
                    <Grid item xs={12} sm={6} md={4} lg={2.4} key={expense.id}>
                      <ExpenseCard expense={expense} />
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
                    count={sortedExpenses.length}
                    rowsPerPage={rowsPerPage}
                    page={page}
                    onPageChange={handleChangePage}
                    onRowsPerPageChange={handleChangeRowsPerPage}
                    labelRowsPerPage="Cheltuieli pe pagină:"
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

export default Expenses;