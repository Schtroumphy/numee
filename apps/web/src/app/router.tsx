import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { AppLayout } from '../layout/AppLayout';
import { AuthLayout } from '../layout/AuthLayout';
import { LoginPage } from '../pages/auth/LoginPage';
import { SignUpPage } from '../pages/auth/SignUpPage';
import { MonthPage } from '../pages/Month';
import { NotFoundPage } from '../pages/NotFound';
import { TodayPage } from '../pages/Today';
import { TrackingPage } from '../pages/Tracking';
import { WeekPage } from '../pages/Week';
import { YearPage } from '../pages/Year';
import { RedirectIfAuthenticated } from './RedirectIfAuthenticated';
import { RequireAuth } from './RequireAuth';
import { HOME_PATH, LOGIN_PATH, SIGN_UP_PATH } from './routes';

/** Routes : pages d'auth publiques sous `AuthLayout`, application sous `RequireAuth` puis `AppLayout`. */
export const appRoutes: RouteObject[] = [
  {
    element: <RedirectIfAuthenticated />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: LOGIN_PATH, element: <LoginPage /> },
          { path: SIGN_UP_PATH, element: <SignUpPage /> },
        ],
      },
    ],
  },
  {
    path: '/',
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <Navigate to={HOME_PATH} replace /> },
          { path: 'aujourdhui', element: <TodayPage /> },
          { path: 'semaine', element: <WeekPage /> },
          { path: 'mois', element: <MonthPage /> },
          { path: 'annee', element: <YearPage /> },
          { path: 'suivi', element: <TrackingPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

export function createAppRouter() {
  return createBrowserRouter(appRoutes);
}
