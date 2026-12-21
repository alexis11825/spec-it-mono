export interface DashboardStats {
  totalUsers: number;
  activeUsers: number;
  newUsersToday: number;
  systemUptime: string;
  totalRoles: number;
  activeSessions: number;
}

export interface ActivityItem {
  id: number;
  user: string;
  action: string;
  timestamp: Date;
  icon: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  timestamp: Date;
  read: boolean;
}

export interface DashboardData {
  stats: DashboardStats;
  recentActivity: ActivityItem[];
  notifications: NotificationItem[];
}