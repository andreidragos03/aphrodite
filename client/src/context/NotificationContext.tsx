import React from "react";

export const NotificationContext = React.createContext<{
  notifications: any[];
  fetchNotifications: () => Promise<void>;
}>({
  notifications: [],
  fetchNotifications: async () => {}
}); 