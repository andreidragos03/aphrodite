import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_APP_URL || 'http://localhost:8080'
});

api.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    
    // Adaugă automat locationId în request-uri dacă este disponibil și nu este "all locations"
    // 1) Preferă sessionStorage (setat imediat la inițializare)
    // 2) Fallback la localStorage per utilizator
    let locationIdValue: number | null = null;

    const currentLocationId = sessionStorage.getItem('currentLocationId');
    if (currentLocationId && !isNaN(parseInt(currentLocationId))) {
      locationIdValue = parseInt(currentLocationId);
    } else {
      const savedUser = sessionStorage.getItem("user");
      const userId = savedUser ? JSON.parse(savedUser).id : null;
      if (userId) {
        const savedSelection = localStorage.getItem(`user-${userId}_selectedLocation`);
        if (savedSelection && !isNaN(parseInt(savedSelection))) {
          locationIdValue = parseInt(savedSelection);
        }
      }
    }
    
    if (locationIdValue) {
      // Nu adăuga locationId pentru endpoint-urile de clienți (aparțin business-ului)
      const isClientEndpoint = config.url?.includes('/clients');
      
      if (!isClientEndpoint) {
        if (config.method === 'get') {
          config.params = {
            ...config.params,
            locationId: locationIdValue
          };
        } else if (config.method === 'post' || config.method === 'put' || config.method === 'delete') {
          if (config.data && typeof config.data === 'object') {
            config.data = {
              ...config.data,
              locationId: locationIdValue
            };
          } else if (!config.data) {
            config.data = { locationId: locationIdValue };
          }
        }
      }
    }
    
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;
