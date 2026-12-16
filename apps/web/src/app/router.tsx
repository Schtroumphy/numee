import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { AppLayout } from '../layout/AppLayout';
import { MonthPage } from '../pages/Month';
import { NotFoundPage } from '../pages/NotFound';
import { TodayPage } from '../pages/Today';
import { TrackingPage } from '../pages/Tracking';
import { WeekPage } from '../pages/Week';
import { YearPage } from '../pages/Year';
import { HOME_PATH } from './routes';

/** Routes de l'application. Le layout racine accueillera la protection d'auth (rgv.9). */
export const appRoutes: RouteObject[] = [
  {
    path: '/',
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
];

export function createAppRouter() {
  return createBrowserRouter(appRoutes);
}
