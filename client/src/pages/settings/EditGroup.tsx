import React, { useEffect, useState, useContext } from "react";
import { Box, Button, TextField, Typography, Card, CardContent, Alert, Grid } from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../api/api";
import Swal from "sweetalert2";
import { ThemeContext } from '../../context/ThemeContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { ArrowBack, Save } from "@mui/icons-material";
import { useSocket } from "../../context/SocketContext";

const EditGroup: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { hasFeatureAccess } = useSubscription();
  const { id } = useParams<{ id: string }>();
  const { notifyDataChange } = useSocket();
  const [group, setGroup] = useState({ name: "" });
  const [permissions, setPermissions] = useState<any>({ vizualizare: [], manipulare: [] });
  const [selectedPermissions, setSelectedPermissions] = useState<number[]>([]);
  const [availableUsers, setAvailableUsers] = useState<any[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<number[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  // Funcție pentru a mapa numele permisiunii la feature-ul corespunzător
  const getFeatureForPermission = (permissionName: string): string | null => {
    const featureMap: { [key: string]: string } = {
      'Dashboard': 'dashboard',
      'Produse': 'products',
      'Adăugare Produs': 'products',
      'Editare Produs': 'products',
      'Ștergere Produs': 'products',
      'Încasări': 'earnings',
      'Adăugare Încasare': 'earnings',
      'Editare Încasare': 'earnings',
      'Ștergere Încasare': 'earnings',
      'Cheltuieli': 'expenses',
      'Adăugare Cheltuială': 'expenses',
      'Editare Cheltuială': 'expenses',
      'Ștergere Cheltuială': 'expenses'
    };
    
    return featureMap[permissionName] || null;
  };

  // Funcție pentru a filtra permisiunile în funcție de pachetul de abonament
  const filterPermissionsBySubscription = (permissionsList: any[]) => {
    return permissionsList.filter(permission => {
      const feature = getFeatureForPermission(permission.name);
      if (feature) {
        return hasFeatureAccess(feature);
      }
      // Dacă nu este mapată la un feature specific, o afișăm (ex: Servicii, Programări, etc.)
      return true;
    });
  };

  useEffect(() => {
    // Preluăm toate permisiunile disponibile
    api.get("/groups/permissions")
      .then(response => {
        setPermissions(response.data);
      })
      .catch(() => {
        Swal.fire({
          title: 'Eroare!',
          text: 'A apărut o eroare la preluarea permisiunilor.',
          icon: 'error',
          confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
          confirmButtonText: 'Închide',
          background: darkMode ? '#333333' : '#fff',
          color: darkMode ? '#fff' : 'inherit'
        });
      });
      
    // Preluăm utilizatorii disponibili pentru acest grup
    api.get(`/groups/available-users/${id}`)
      .then(response => {
        setAvailableUsers(response.data);
      })
      .catch(() => {
        Swal.fire({
          title: 'Eroare!',
          text: 'A apărut o eroare la preluarea utilizatorilor.',
          icon: 'error',
          confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
          confirmButtonText: 'Închide',
          background: darkMode ? '#333333' : '#fff',
          color: darkMode ? '#fff' : 'inherit'
        });
      });

    // Preluăm datele grupului
    api.get(`/groups/${id}`)
      .then(response => {
        const groupData = response.data;
        setGroup({ name: groupData.name });
        
        // Extragem ID-urile permisiunilor selectate
        const permissionIds = [
          ...groupData.permissions.vizualizare.map((p: any) => p.id),
          ...groupData.permissions.manipulare.map((p: any) => p.id)
        ];
        setSelectedPermissions(permissionIds);
        
        // Extragem ID-urile utilizatorilor asociați
        const userIds = groupData.users.map((u: any) => u.id);
        setSelectedUsers(userIds);
      })
      .catch((error) => {
        // Dacă grupul nu există, redirecționează la pagina de setări
        if (error.response?.status === 404 || error.response?.status === 400) {
          navigate("/settings");
        } else {
          Swal.fire({
            title: 'Eroare!',
            text: 'A apărut o eroare la preluarea grupului.',
            icon: 'error',
            confirmButtonColor: darkMode ? '#3b82f6' : '#1a1a66',
            confirmButtonText: 'Închide',
            background: darkMode ? '#333333' : '#fff',
            color: darkMode ? '#fff' : 'inherit'
          }).then(() => {
            navigate("/settings");
          });
        }
      });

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
  }, [id, darkMode]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setGroup({ ...group, [e.target.name]: e.target.value });
  };

  const handlePermissionChange = (permissionId: number) => {
    setSelectedPermissions(prev => {
      if (prev.includes(permissionId)) {
        return prev.filter(id => id !== permissionId);
      } else {
        return [...prev, permissionId];
      }
    });
  };
  
  const handleUserChange = (userId: number) => {
    setSelectedUsers(prev => {
      if (prev.includes(userId)) {
        return prev.filter(id => id !== userId);
      } else {
        return [...prev, userId];
      }
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (isSubmitting) return;
    
    if (!group.name.trim()) {
      Swal.fire({
        title: 'Atenție!',
        text: 'Completați câmpul obligatoriu: Nume.',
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

    // Verificăm dacă există permisiuni disponibile pentru pachetul curent
    const hasAvailablePermissions = filterPermissionsBySubscription(permissions.vizualizare).length > 0 || 
                                    filterPermissionsBySubscription(permissions.manipulare).length > 0;
    
    if (hasAvailablePermissions && selectedPermissions.length === 0 && selectedUsers.length === 0) {
      Swal.fire({
        title: 'Atenție!',
        text: 'Adăugați cel puțin o permisiune sau un utilizator la grup!',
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
    
    try {
      setIsSubmitting(true);
      await api.post(`/groups/${id}`, {
        ...group,
        permissionIds: selectedPermissions,
        userIds: selectedUsers
      });
      
      // Notificăm alte tab-uri despre actualizarea grupului
      notifyDataChange('settings', id, 'update');
      
      // Notificăm și despre actualizarea permisiunilor utilizatorilor
      notifyDataChange('users', id, 'update');
      
      Swal.fire({
        title: 'Succes!',
        text: 'Grupul a fost actualizat cu succes!',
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
        navigate("/settings");
      });
    } catch (error) {
      setIsSubmitting(false);
      const errorMessage = (error as any).response?.data?.message || 'A apărut o eroare la actualizarea grupului.';
      Swal.fire({
        title: 'Eroare!',
        text: errorMessage,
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
  };



  return (
    <Box p={3} sx={{ backgroundColor: darkMode ? '#121212' : 'inherit' }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={5}>
        <Button 
          variant="contained" 
          startIcon={<ArrowBack />}
          sx={{ 
            background: darkMode ? "#3b82f6" : "#1a1a66", 
            "&:hover": { background: darkMode ? "#60a5fa" : "#333399" }, 
            textTransform: 'none',
            fontSize: { xs: '0.75rem', sm: '0.875rem' }
          }} 
          onClick={() => navigate("/settings")}
        >
          Înapoi
        </Button>
        <Button 
          type="submit" 
          variant="contained" 
          startIcon={<Save />}
          disabled={isSubmitting}
          sx={{ 
            background: isSubmitting ? '#666' : (darkMode ? "#3b82f6" : "#1a1a66"), 
            "&:hover": { background: isSubmitting ? '#666' : (darkMode ? "#60a5fa" : "#333399") }, 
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
        <TextField
          label="Nume"
          name="name"
          value={group.name}
          onChange={handleChange}
          fullWidth
          sx={{ 
            mb: { xs: 3, md: 4 },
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

        <Box mb={{ xs: 3, md: 4 }}>
          <Typography 
            variant="subtitle1" 
            fontWeight="bold" 
            sx={{ 
              mb: { xs: 1, md: 2 },
              color: darkMode ? '#fff' : '#000',
              fontSize: { xs: '1rem', md: '1.1rem' }
            }}
          >
            Permisiuni de Vizualizare
          </Typography>
          {filterPermissionsBySubscription(permissions.vizualizare)?.length > 0 ? (
            <Grid container spacing={2}>
              {filterPermissionsBySubscription(permissions.vizualizare)?.map((permission: any) => (
                <Grid item xs={12} sm={6} md={4} lg={2} key={permission.id}>
                  <Card
                    sx={{
                      cursor: "pointer",
                      height: "100%",
                      borderRadius: 4,
                      color: selectedPermissions.includes(permission.id) 
                        ? "white" 
                        : darkMode ? '#fff' : '#1a1a66',
                      backgroundColor: selectedPermissions.includes(permission.id)
                        ? darkMode ? '#3b82f6' : '#1a1a66'
                        : darkMode ? '#333333' : '#f8f9fa',
                      "&:hover": { 
                        color: "white", 
                        backgroundColor: darkMode ? '#60a5fa' : '#4a4a99' 
                      },
                      border: selectedPermissions.includes(permission.id)
                        ? `2px solid ${darkMode ? '#3b82f6' : '#1a1a66'}`
                        : "2px solid transparent",
                      transition: "all 0.3s ease",
                    }}
                    onClick={() => handlePermissionChange(permission.id)}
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
                        {permission.name}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              ))}
            </Grid>
          ) : (
            <Alert 
              severity="info" 
              sx={{ 
                mb: { xs: 2, md: 4 },
                backgroundColor: darkMode ? '#1e1e1e' : '#e6f7ff',
                color: darkMode ? '#fff' : 'inherit',
                '& .MuiAlert-icon': {
                  color: darkMode ? '#3b82f6' : '#1a1a66',
                },
                '& .MuiAlert-message': {
                  fontSize: { xs: '0.75rem', sm: '0.875rem' }
                }
              }}
            >
              Nu există permisiuni de vizualizare disponibile pentru pachetul curent.
            </Alert>
          )}
        </Box>

        <Box mb={{ xs: 3, md: 4 }}>
          <Typography 
            variant="subtitle1" 
            fontWeight="bold" 
            sx={{ 
              mb: { xs: 1, md: 2 },
              color: darkMode ? '#fff' : '#000',
              fontSize: { xs: '1rem', md: '1.1rem' }
            }}
          >
            Permisiuni de Manipulare
          </Typography>
          {filterPermissionsBySubscription(permissions.manipulare)?.length > 0 ? (
            <Grid container spacing={2}>
              {filterPermissionsBySubscription(permissions.manipulare)?.map((permission: any) => (
                <Grid item xs={12} sm={6} md={4} lg={2} key={permission.id}>
                  <Card
                    sx={{
                      cursor: "pointer",
                      height: "100%",
                      borderRadius: 4,
                      color: selectedPermissions.includes(permission.id) 
                        ? "white" 
                        : darkMode ? '#fff' : '#1a1a66',
                      backgroundColor: selectedPermissions.includes(permission.id)
                        ? darkMode ? '#3b82f6' : '#1a1a66'
                        : darkMode ? '#333333' : '#f8f9fa',
                      "&:hover": { 
                        color: "white", 
                        backgroundColor: darkMode ? '#60a5fa' : '#4a4a99' 
                      },
                      border: selectedPermissions.includes(permission.id)
                        ? `2px solid ${darkMode ? '#3b82f6' : '#1a1a66'}`
                        : "2px solid transparent",
                      transition: "all 0.3s ease",
                    }}
                    onClick={() => handlePermissionChange(permission.id)}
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
                        {permission.name}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              ))}
            </Grid>
          ) : (
            <Alert 
              severity="info" 
              sx={{ 
                mb: { xs: 2, md: 4 },
                backgroundColor: darkMode ? '#1e1e1e' : '#e6f7ff',
                color: darkMode ? '#fff' : 'inherit',
                '& .MuiAlert-icon': {
                  color: darkMode ? '#3b82f6' : '#1a1a66',
                },
                '& .MuiAlert-message': {
                  fontSize: { xs: '0.75rem', sm: '0.875rem' }
                }
              }}
            >
              Nu există permisiuni de manipulare disponibile pentru pachetul curent.
            </Alert>
          )}
        </Box>
        
        <Box mb={{ xs: 3, md: 4 }}>
          <Typography 
            variant="subtitle1" 
            fontWeight="bold" 
            sx={{ 
              mb: { xs: 1, md: 2 },
              color: darkMode ? '#fff' : '#000',
              fontSize: { xs: '1rem', md: '1.1rem' }
            }}
          >
            Utilizatori
          </Typography>
          {availableUsers.length > 0 ? (
            <Grid container spacing={2}>
              {availableUsers.map((user: any) => (
                <Grid item xs={12} sm={6} md={4} lg={2} key={user.id}>
                  <Card
                    sx={{
                      cursor: "pointer",
                      height: "100%",
                      borderRadius: 4,
                      color: selectedUsers.includes(user.id) 
                        ? "white" 
                        : darkMode ? '#fff' : '#1a1a66',
                      backgroundColor: selectedUsers.includes(user.id)
                        ? darkMode ? '#3b82f6' : '#1a1a66'
                        : darkMode ? '#333333' : '#f8f9fa',
                      "&:hover": { 
                        color: "white", 
                        backgroundColor: darkMode ? '#60a5fa' : '#4a4a99' 
                      },
                      border: selectedUsers.includes(user.id)
                        ? `2px solid ${darkMode ? '#3b82f6' : '#1a1a66'}`
                        : "2px solid transparent",
                      transition: "all 0.3s ease",
                    }}
                    onClick={() => handleUserChange(user.id)}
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
                        {user.fullName}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              ))}
            </Grid>
          ) : (
            <Alert 
              severity="info" 
              sx={{ 
                mb: { xs: 2, md: 4 },
                backgroundColor: darkMode ? '#1e1e1e' : '#e6f7ff',
                color: darkMode ? '#fff' : 'inherit',
                '& .MuiAlert-icon': {
                  color: darkMode ? '#3b82f6' : '#1a1a66',
                },
                '& .MuiAlert-message': {
                  fontSize: { xs: '0.75rem', sm: '0.875rem' }
                }
              }}
            >
              Toți utilizatorii sunt deja asociați altor grupuri.
            </Alert>
          )}
        </Box>
      </form>
    </Box>
  );
};

export default EditGroup;
