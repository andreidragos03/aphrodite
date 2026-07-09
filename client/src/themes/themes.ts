import { createTheme } from "@mui/material";

export const lightTheme = createTheme({
  typography: {
    fontFamily: "'Poppins', sans-serif",
  },
  components: {
    MuiTextField: {
      styleOverrides: {
        root: {
          "& .MuiOutlinedInput-root": {
            "& fieldset": { borderColor: "#1a1a66" },
            "&:hover fieldset": { borderColor: "#1a1a66" },
            "&.Mui-focused fieldset": { borderColor: "#1a1a66 !important" },
          },
          "& .MuiInputLabel-root": {
            color: "#1a1a66",
          },
          "& .MuiInputLabel-root.Mui-focused": {
            color: "#1a1a66 !important",
          },
        },
      },
    },
    MuiSelect: {
      styleOverrides: {
        root: {
          "& .MuiOutlinedInput-notchedOutline": {
            borderColor: "#1a1a66",
          },
          "&:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: "#1a1a66",
          },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderColor: "#1a1a66 !important",
          },
        },
        icon: {
          color: "#1a1a66",
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: {
          color: "#1a1a66",
          "&.Mui-focused": {
            color: "#1a1a66 !important",
          },
        },
      },
    },
  },
});

export const darkTheme = createTheme({
  typography: {
    fontFamily: "'Poppins', sans-serif",
  },
  palette: {
    mode: 'dark',
    primary: {
      main: '#3b82f6',
    },
    background: {
      default: '#121212',
      paper: '#1e1e1e',
    },
    text: {
      primary: '#ffffff',
      secondary: 'rgba(255, 255, 255, 0.7)',
    },
  },
  components: {
    MuiTextField: {
      styleOverrides: {
        root: {
          "& .MuiOutlinedInput-root": {
            "& fieldset": { borderColor: "#3b82f6" },
            "&:hover fieldset": { borderColor: "#3b82f6" },
            "&.Mui-focused fieldset": { borderColor: "#3b82f6 !important" },
          },
          "& .MuiInputLabel-root": {
            color: "#3b82f6",
          },
          "& .MuiInputLabel-root.Mui-focused": {
            color: "#3b82f6 !important",
          },
        },
      },
    },
    MuiSelect: {
      styleOverrides: {
        root: {
          "& .MuiOutlinedInput-notchedOutline": {
            borderColor: "#3b82f6",
          },
          "&:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: "#3b82f6",
          },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderColor: "#3b82f6 !important",
          },
        },
        icon: {
          color: "#3b82f6",
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: {
          color: "#3b82f6",
          "&.Mui-focused": {
            color: "#3b82f6 !important",
          },
        },
      },
    },
  },
});
