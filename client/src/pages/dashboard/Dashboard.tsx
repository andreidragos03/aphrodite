import React, { useEffect, useState, useContext, useMemo, memo, Suspense, lazy } from "react";
import { 
  Box, 
  Typography, 
  CircularProgress,
  Card,
  CardContent,
  Grid,
  Paper,
  Chip,
  LinearProgress
} from "@mui/material";
import { 
  Event, 
  PersonAdd, 
  Person,
  Work,
  Circle,
  TrendingUp,
  TrendingDown,
  CheckCircle,
  HourglassEmpty
} from "@mui/icons-material";
import { PieChart } from "@mui/x-charts";
import api from "../../api/api";
import { ThemeContext } from "../../context/ThemeContext";
import { useSocket } from "../../context/SocketContext";
import { useLocation as useLocationContext } from "../../context/LocationContext";

// Lazy load pentru LineChart
const LazyLineChart = lazy(() => import('@mui/x-charts').then(module => ({ default: module.LineChart })));

// Componentă memoizată pentru LineChart
const MemoizedLineChart = memo(({ 
  data, 
  darkMode 
}: { 
  data: any[], 
  darkMode: boolean 
}) => {
  const chartData = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const hour = i + 8;
      return data.filter((appointment: any) => {
        const appointmentHour = new Date(appointment.date).getHours();
        return appointmentHour === hour;
      }).length;
    });
  }, [data]);

  const maxValue = useMemo(() => {
    const max = Math.max(...chartData);
    return Math.max(max + 2, 5);
  }, [chartData]);

  return (
    <Suspense fallback={<CircularProgress size={40} />}>
      <LazyLineChart
      xAxis={[{ 
        data: Array.from({ length: 12 }, (_, i) => `${i + 8}:00`),
        scaleType: 'point'
      }]}
      yAxis={[{
        min: 0,
        max: maxValue,
        tickNumber: 5,
        valueFormatter: (value: number) => Math.floor(value).toString(),
        tickMinStep: 1
      }]}
      series={[
        { 
          data: chartData,
          label: 'Programări',
          color: '#87CEEB',
          area: true
        }
      ]}
      height={250}
      margin={{ left: 40, right: 40, top: 40, bottom: 60 }}
      grid={{ vertical: false, horizontal: false }}
      sx={{
        willChange: 'auto',
        contain: 'strict',
        transform: 'translate3d(0, 0, 0)',
        backfaceVisibility: 'hidden',
        perspective: '1000px',
        '& .MuiChartsAxis-root': {
          '& .MuiChartsAxis-tickLabel': {
            fill: darkMode ? '#ccc' : '#666',
          },
          '& .MuiChartsAxis-line': {
            stroke: darkMode ? '#555' : '#ddd',
          },
          '& .MuiChartsAxis-tick': {
            stroke: darkMode ? '#555' : '#ddd',
          }
        },
        '& .MuiChartsGrid-root': {
          '& .MuiChartsGrid-line': {
            stroke: darkMode ? '#444' : '#f0f0f0',
          }
        },
        '& .MuiChartsLine-root': {
          transform: 'translate3d(0, 0, 0)',
          willChange: 'transform'
        }
      }}
    />
    </Suspense>
  );
});

const Dashboard: React.FC = () => {
  const { darkMode } = useContext(ThemeContext);
  const { socket } = useSocket();
  const { selectedLocationId } = useLocationContext();
  const [dailyStats, setDailyStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchDailyStats = async () => {
    setLoading(true);
    try {
      const response = await api.get(`/dashboard/daily?locationId=${selectedLocationId}`);
      setDailyStats(response.data);
    } catch (error) {
      console.error('Eroare la încărcarea statisticilor zilnice:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedLocationId) {
      fetchDailyStats();
    }
  }, [selectedLocationId]);

  useEffect(() => {
    if (socket) {
      socket.on('refreshData', () => {
        fetchDailyStats();
      });
    
    return () => {
        socket.off('refreshData');
      };
    }
  }, [socket]);

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString('ro-RO', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('ro-RO', {
      day: '2-digit',
      month: '2-digit'
        });
      };

  const renderTrendIndicator = (trend: any) => {
    if (!trend) return null;
    
    // Dacă percentage este undefined sau null, nu afișăm nimic
    if (trend.percentage === undefined || trend.percentage === null) return null;
    
    const color = trend.isPositive ? '#4caf50' : '#f44336';
    const Icon = trend.isPositive ? TrendingUp : TrendingDown;
    
    return (
      <Box display="flex" alignItems="center" mt={0.5}>
        <Icon sx={{ fontSize: 16, color, mr: 0.5 }} />
        <Typography variant="caption" sx={{ color, fontWeight: 'bold' }}>
          {Math.abs(trend.percentage)}%
        </Typography>
      </Box>
    );
  };

  if (loading || !dailyStats) {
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
    <Box p={{ xs: 2, sm: 3 }} style={{ 
      willChange: 'auto',
      contain: 'layout',
      transform: 'translateZ(0)'
    }}>

      {/* Statistici Rapide */}
      <Grid container spacing={3} mb={3}>
         <Grid item xs={6} md={3}>
           <Card sx={{ 
             backgroundColor: darkMode ? '#1e1e1e' : '#fff',
             border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
             borderRadius: 2,
             p: 3,
             textAlign: 'center'
           }}>
             <Event sx={{ fontSize: 32, color: darkMode ? '#10b981' : '#059669', mb: 1 }} />
             <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold text-sm md:text-lg`}>
               {dailyStats.todayStats.appointments.total}
             </Typography>
             <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'} text-xs md:text-sm`}>
               Programări
             </Typography>
             <Box className="flex items-center justify-center mt-2">
               {dailyStats.trends && renderTrendIndicator(dailyStats.trends.appointments)}
             </Box>
           </Card>
         </Grid>

        <Grid item xs={6} md={3}>
          <Card sx={{ 
            backgroundColor: darkMode ? '#1e1e1e' : '#fff',
            border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
            borderRadius: 2,
            p: 3,
            textAlign: 'center'
          }}>
            <Work sx={{ fontSize: 32, color: darkMode ? '#3b82f6' : '#2563eb', mb: 1 }} />
            <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold text-sm md:text-lg`}>
              {dailyStats.todayStats.salonOccupancyRate}%
            </Typography>
            <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'} text-xs md:text-sm`}>
              Grad Ocupare
            </Typography>
            <Box className="flex items-center justify-center mt-2">
              {dailyStats.trends && renderTrendIndicator(dailyStats.trends.salonOccupancy)}
            </Box>
          </Card>
        </Grid>

        <Grid item xs={6} md={3}>
          <Card sx={{ 
            backgroundColor: darkMode ? '#1e1e1e' : '#fff',
            border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
            borderRadius: 2,
            p: 3,
            textAlign: 'center'
          }}>
            <HourglassEmpty sx={{ fontSize: 32, color: darkMode ? '#f59e0b' : '#d97706', mb: 1 }} />
            <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold text-sm md:text-lg`}>
              {dailyStats.todayStats.estimatedEarnings} lei
            </Typography>
            <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'} text-xs md:text-sm`}>
              Încasări Estimate
            </Typography>
            <Box className="flex items-center justify-center mt-2">
              {dailyStats.trends && renderTrendIndicator(dailyStats.trends.estimatedEarnings)}
            </Box>
          </Card>
        </Grid>

        <Grid item xs={6} md={3}>
          <Card sx={{ 
            backgroundColor: darkMode ? '#1e1e1e' : '#fff',
            border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
            borderRadius: 2,
            p: 3,
            textAlign: 'center'
          }}>
            <CheckCircle sx={{ fontSize: 32, color: darkMode ? '#ef4444' : '#dc2626', mb: 1 }} />
            <Typography variant="h5" className={`${darkMode ? 'text-white' : 'text-gray-800'} font-bold text-sm md:text-lg`}>
              {dailyStats.todayStats.realizedEarnings} lei
            </Typography>
            <Typography variant="body2" className={`${darkMode ? 'text-gray-400' : 'text-gray-500'} text-xs md:text-sm`}>
              Încasări Realizate
            </Typography>
            <Box className="flex items-center justify-center mt-2">
              {dailyStats.trends && renderTrendIndicator(dailyStats.trends.realizedEarnings)}
            </Box>
          </Card>
        </Grid>
      </Grid>

      {/* Distribuția Programărilor & Top 3 Servicii */}
      <Grid container spacing={3} mb={3}>
        {/* Distribuția Programărilor pe Ore */}
        <Grid item xs={12} lg={7.5}>
          <Card sx={{ 
            backgroundColor: darkMode ? '#1e1e1e' : '#fff',
            border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
            borderRadius: 2,
            p: 3,
            height: '100%',
            display: 'flex',
            flexDirection: 'column'
          }}>
            <CardContent sx={{ 
              flex: 1, 
              display: 'flex', 
              flexDirection: 'column',
              contain: 'layout',
              transform: 'translate3d(0, 0, 0)'
            }}>
              <Typography variant="h6" fontWeight="bold" mb={2} color={darkMode ? "white" : "#1a1a66"} className="text-sm md:text-base" sx={{ textAlign: 'center' }}>
                Distribuția Programărilor pe Ore (Astăzi)
                    </Typography>
              {dailyStats.todayAppointments && dailyStats.todayAppointments.length > 0 ? (
                <Box>
                  <MemoizedLineChart 
                    data={dailyStats.todayAppointments} 
                    darkMode={darkMode} 
                  />
                </Box>
              ) : (
                <Typography color="text.secondary">Nu există programări</Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Top 3 Servicii Populare */}
        <Grid item xs={12} lg={4.5}>
          <Card sx={{ 
            backgroundColor: darkMode ? '#1e1e1e' : '#fff',
            border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
            borderRadius: 2,
            p: 3,
            height: '100%',
            display: 'flex',
            flexDirection: 'column'
          }}>
            <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <Typography variant="h6" fontWeight="bold" mb={2} color={darkMode ? "white" : "#1a1a66"} className="text-sm md:text-base" sx={{ textAlign: 'center' }}>
                Top 3 Servicii Populare (Astăzi)
                    </Typography>
              {dailyStats.topServices && dailyStats.topServices.length > 0 ? (
                          <Box>
                  {dailyStats.topServices.map((service: any, index: number) => (
                    <Paper key={index} sx={{ 
                      p: 2, 
                      mb: 2,
                      bgcolor: darkMode ? '#2a2a2a' : '#f9f9f9',
                      border: `2px solid ${
                        index === 0 ? '#FFD700' : // Gold pentru primul loc
                        index === 1 ? '#C0C0C0' : // Silver pentru al doilea
                        '#CD7F32' // Bronze pentru al treilea
                      }`
                    }}>
                      <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                        <Typography variant="body2" fontWeight="bold">
                          {service.name}
                          </Typography>
                        <Chip 
                          label={service.count}
                          size="small"
                      sx={{
                            backgroundColor: index === 0 ? '#FFD700' : 
                                             index === 1 ? '#C0C0C0' : '#CD7F32',
                            color: 'black',
                            fontWeight: 'bold'
                      }}
                    />
                  </Box>
                      <Typography variant="caption" color="text.secondary">
                        {service.count === 1 ? 'programare' : 'programări'}
                    </Typography>
                    </Paper>
                  ))}
                  </Box>
              ) : (
                <Typography color="text.secondary">Nu există servicii</Typography>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Clienți Noi/Recurenți & Gradul de Ocupare al Specialiștilor */}
      <Grid container spacing={3} mb={3}>
         {/* Clienți Noi vs Recurenți */}
         <Grid item xs={12} lg={3}>
           <Card sx={{ 
             backgroundColor: darkMode ? '#1e1e1e' : '#fff',
             border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
             borderRadius: 2,
             p: 3,
             height: '100%',
             display: 'flex',
             flexDirection: 'column'
           }}>
             <CardContent sx={{ 
               height: '100%',
               display: 'flex',
               flexDirection: 'column'
             }}>
               <Typography variant="h6" fontWeight="bold" mb={2} color={darkMode ? "white" : "#1a1a66"} className="text-sm md:text-base" sx={{ textAlign: 'center' }}>
                 Clienți (Astăzi)
                    </Typography>
               
               {/* Container pentru conținutul centrat */}
               <Box sx={{ 
                 flex: 1,
                 display: 'flex',
                 flexDirection: 'column',
                 justifyContent: 'center'
               }}>
                 {/* Clienți Noi */}
                 <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
                   <PersonAdd sx={{ 
                     color: '#4caf50',
                     fontSize: '1.5rem',
                     mr: 2
                   }} />
                   <Box flexGrow={1}>
                     <Typography variant="body2" color="text.secondary">
                       Clienți Noi
                     </Typography>
                     <Box display="flex" alignItems="center" justifyContent="space-between">
                       <Typography variant="h5" fontWeight="bold" color="#4caf50">
                         {dailyStats.clientDistribution?.newClients || 0}
                       </Typography>
                       {dailyStats.trends && renderTrendIndicator(dailyStats.trends.newClients)}
                  </Box>
                </Box>
                  </Box>

                 {/* Separator */}
                 <Box sx={{ 
                   height: '1px', 
                   backgroundColor: darkMode ? '#444' : '#e0e0e0', 
                   mb: 3 
                 }} />

                 {/* Clienți Recurenți */}
                 <Box sx={{ display: 'flex', alignItems: 'center' }}>
                   <Person sx={{ 
                     color: darkMode ? '#3b82f6' : '#1a1a66',
                     fontSize: '1.5rem',
                     mr: 2
                   }} />
                   <Box flexGrow={1}>
                     <Typography variant="body2" color="text.secondary">
                       Clienți Recurenți
                    </Typography>
                     <Box display="flex" alignItems="center" justifyContent="space-between">
                       <Typography variant="h5" fontWeight="bold" color={darkMode ? '#3b82f6' : '#1a1a66'}>
                         {dailyStats.clientDistribution?.recurringClients || 0}
                       </Typography>
                       {dailyStats.trends && renderTrendIndicator(dailyStats.trends.recurringClients)}
                  </Box>
                </Box>
                 </Box>
               </Box>
             </CardContent>
           </Card>
         </Grid>

        {/* Gradul de Ocupare al Specialiștilor */}
        <Grid item xs={12} lg={9}>
          <Card sx={{ 
            backgroundColor: darkMode ? '#1e1e1e' : '#fff',
            border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
            borderRadius: 2,
            p: 3,
            height: '100%',
            display: 'flex',
            flexDirection: 'column'
          }}>
            <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <Typography variant="h6" fontWeight="bold" mb={2} color={darkMode ? "white" : "#1a1a66"} className="text-sm md:text-base" sx={{ textAlign: 'center' }}>
                Gradul de Ocupare al Specialiștilor (Astăzi)
                    </Typography>
              {dailyStats.employeeOccupancy && dailyStats.employeeOccupancy.length > 0 ? (
                <Grid container spacing={2}>
                  {dailyStats.employeeOccupancy.map((employee: any) => {
                    const employeeCount = dailyStats.employeeOccupancy.length;
                    const gridSize = employeeCount === 1 ? 12 : employeeCount === 2 ? 6 : employeeCount === 3 ? 4 : 3;
                    return (
                    <Grid item xs={12} sm={employeeCount === 1 ? 12 : 6} md={gridSize} key={employee.id}>
                      <Paper sx={{ 
                        p: 2, 
                        bgcolor: darkMode ? '#2a2a2a' : '#f9f9f9',
                        border: '1px solid ' + (darkMode ? '#444' : '#ddd'),
                        position: 'relative'
                      }}>
                        {/* Status indicator */}
                        <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
                          <Typography variant="body2" fontWeight="bold" sx={{ color: darkMode ? '#fff' : '#000' }}>
                            {employee.firstName} {employee.lastName}
                    </Typography>
                          <Box display="flex" alignItems="center">
                            <Circle 
                      sx={{
                                fontSize: 8, 
                                color: employee.occupancyRate >= 80 ? '#f44336' : 
                                       employee.occupancyRate >= 50 ? '#ff9800' : '#4caf50',
                                mr: 0.5
                              }} 
                            />
                            <Typography variant="caption" sx={{ 
                              color: employee.occupancyRate >= 80 ? '#f44336' : 
                                     employee.occupancyRate >= 50 ? '#ff9800' : '#4caf50',
                              fontWeight: 'bold'
                            }}>
                              {employee.occupancyRate >= 80 ? 'Ocupat' : 
                               employee.occupancyRate >= 50 ? 'Semi-ocupat' : 'Liber'}
                            </Typography>
                </Box>
                  </Box>

                        {/* Progress bar */}
                        <Box mb={1}>
                          <Box display="flex" justifyContent="space-between" alignItems="center" mb={0.5}>
                            <Typography variant="caption" color="text.secondary">
                              Grad Ocupare
                    </Typography>
                            <Typography variant="caption" fontWeight="bold" sx={{
                              color: employee.occupancyRate >= 80 ? '#f44336' : 
                                     employee.occupancyRate >= 60 ? '#ff9800' : '#4caf50'
                            }}>
                              {employee.occupancyRate}%
                            </Typography>
                          </Box>
                          <LinearProgress 
                            variant="determinate" 
                            value={employee.occupancyRate}
                      sx={{
                              height: 6,
                              borderRadius: 3,
                              backgroundColor: darkMode ? '#444' : '#e0e0e0',
                              '& .MuiLinearProgress-bar': {
                                backgroundColor: employee.occupancyRate >= 80 ? '#f44336' : 
                                               employee.occupancyRate >= 60 ? '#ff9800' : '#4caf50',
                                borderRadius: 3,
                                // Ascunde complet progress bar-ul când valoarea este 0
                                display: employee.occupancyRate === 0 ? 'none' : 'block'
                        }
                      }}
                    />
                  </Box>

                        {/* Statistics */}
                        <Typography variant="caption" color="text.secondary" display="block">
                          {employee.totalAppointments} programări • {Math.floor(employee.totalMinutes / 60)}h {employee.totalMinutes % 60}m
                </Typography>

                      </Paper>
                    </Grid>
                        );
                      })}
                </Grid>
              ) : (
                <Typography color="text.secondary">Nu există specialiști activi</Typography>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Următoarele 5 Programări & Status Programări */}
      <Grid container spacing={3} mb={3}>
        {/* Următoarele 5 Programări */}
        <Grid item xs={12} lg={7.5}>
          <Card sx={{ 
            backgroundColor: darkMode ? '#1e1e1e' : '#fff',
            border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
            borderRadius: 2,
            p: 3,
            height: '100%',
            display: 'flex',
            flexDirection: 'column'
          }}>
            <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <Typography variant="h6" fontWeight="bold" mb={2} color={darkMode ? "white" : "#1a1a66"} className="text-sm md:text-base" sx={{ textAlign: 'center' }}>
                Următoarele 5 Programări (Astăzi)
                </Typography>
              {dailyStats.upcomingAppointments && dailyStats.upcomingAppointments.length > 0 ? (
                          <Box>
                  {dailyStats.upcomingAppointments.map((appointment: any, index: number) => (
                    <Paper key={index} sx={{ 
                      p: 2, 
                      mb: 2,
                      bgcolor: darkMode ? '#2a2a2a' : '#f9f9f9',
                      borderLeft: '4px solid #2196f3'
                    }}>
                      <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                        <Typography variant="body1" fontWeight="bold" color={darkMode ? '#3b82f6' : '#1a1a66'}>
                          {formatTime(appointment.date)}
                            </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {formatDate(appointment.date)}
                            </Typography>
                          </Box>
                      <Typography variant="body2" fontWeight="bold" sx={{ color: darkMode ? '#fff' : '#000' }}>
                        {appointment.client.firstName} {appointment.client.lastName}
                          </Typography>
                      <Typography variant="body2" color="text.secondary">
                        cu {appointment.employee.firstName} {appointment.employee.lastName}
                          </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {appointment.appointmentServices.map((as: any) => as.service.name).join(', ')}
                      </Typography>
                    </Paper>
                  ))}
                        </Box>
              ) : (
                <Typography color="text.secondary">Nu există programări viitoare</Typography>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Status Programări */}
        <Grid item xs={12} lg={4.5}>
          <Card sx={{ 
            backgroundColor: darkMode ? '#1e1e1e' : '#fff',
            border: darkMode ? '1px solid #333' : '1px solid #e0e0e0',
            borderRadius: 2,
            p: 3,
            height: '100%',
            display: 'flex',
            flexDirection: 'column'
          }}>
            <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <Typography variant="h6" fontWeight="bold" mb={2} color={darkMode ? "white" : "#1a1a66"} className="text-sm md:text-base" sx={{ textAlign: 'center' }}>
                Status Programări (Astăzi)
                    </Typography>
              {dailyStats.todayStats && dailyStats.todayStats.appointments.total > 0 ? (
                <Box display="flex" flexDirection="column" justifyContent="center" alignItems="center" height="calc(100% - 60px)">
                    <PieChart
                      series={[
                        {
                         data: [
                           { 
                             id: 0, 
                             value: dailyStats.todayStats.appointments.scheduled, 
                             label: 'Stabilite',
                             color: '#2196f3'
                           },
                           { 
                             id: 1, 
                             value: dailyStats.todayStats.appointments.completed, 
                             label: 'Finalizate',
                             color: '#4caf50'
                           },
                           { 
                             id: 2, 
                             value: dailyStats.todayStats.appointments.cancelled, 
                             label: 'Anulate',
                             color: '#f44336'
                           }
                         ],
                         innerRadius: 40,
                         outerRadius: 100,
                         paddingAngle: 2,
                         cornerRadius: 5
                       }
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
                           '& text': {
                             fill: darkMode ? '#ccc' : '#666',
                           }
                         }
                       }
                     }}
                    />
                    </Box>
              ) : (
                <Typography color="text.secondary">Nu există programări</Typography>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

    </Box>
  );
};

export default Dashboard;
