import React from 'react';
import { useAuth } from '../context/AuthContext';
import { BranchAdminDashboard } from './branch-admin/BranchAdminDashboard';
import { SuperAdminDashboard } from './super-admin/SuperAdminDashboard';
import { UserDashboard } from './user/UserDashboard';

export const DashboardRouter: React.FC = () => {
  const { user } = useAuth();

  if (!user) return null;

  if (user.role === 'SUPER_ADMIN') {
    return <SuperAdminDashboard />;
  }

  if (user.role === 'BRANCH_ADMIN') {
    return <BranchAdminDashboard />;
  }

  return <UserDashboard />;
};
