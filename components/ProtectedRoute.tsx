import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { User } from '../types';

interface ProtectedRouteProps {
  user: User | null;
  authChecking: boolean;
  requireAdmin?: boolean;
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  user,
  authChecking,
  requireAdmin = false,
  children,
}) => {
  const location = useLocation();

  if (authChecking && !user) {
    return (
      <div className="min-h-[55vh] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    const target = requireAdmin ? '/admin-login' : '/login';
    const redirectTo = `${location.pathname}${location.search}`;
    return <Navigate to={target} state={{ redirectTo }} replace />;
  }

  if (requireAdmin && user.role !== 'admin') {
    return <Navigate to="/admin-login" replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
