import { Navigate, type RouteObject } from 'react-router';
import AppLayout from './appLayout';
import Home from './pages/Home';
import NotFound from './pages/NotFound';
import { Search as GlobalSearch, config } from "./features/search";
import AccountObjectDetail from "./pages/AccountObjectDetailPage";
import {
	CsvUploadPage,
	IntegrationsPage,
	KanbanPage,
	SettingsPage,
	StickyNotesPage,
} from "./pages/WorkspacePages";
import ProfilePage from "./pages/ProfilePage";
import DashboardPage from "./pages/DashboardPage";

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <AppLayout />,
    children: [
      {
        // The app opens on the Dashboard.
        index: true,
        element: <Navigate to="/dashboard" replace />
      },
      {
        path: "leads",
        element: <Home />,
        handle: { showInNavigation: true, label: "Leads" }
      },
      {
        path: "dashboard",
        element: <DashboardPage />,
        handle: { showInNavigation: true, label: "Dashboard" }
      },
      {
        path: "csv-upload",
        element: <CsvUploadPage />,
        handle: { showInNavigation: true, label: "CSV Upload" }
      },
      {
        path: "sticky-notes",
        element: <StickyNotesPage />,
        handle: { showInNavigation: true, label: "Sticky Notes" }
      },
      {
        path: "kanban",
        element: <KanbanPage />,
        handle: { showInNavigation: true, label: "Kanban View" }
      },
      {
        path: "integrations",
        element: <IntegrationsPage />,
        handle: { showInNavigation: true, label: "Integrations" }
      },
      {
        path: "profile",
        element: <ProfilePage />,
        handle: { showInNavigation: false, label: "Profile" }
      },
      {
        path: "settings",
        element: <SettingsPage />,
        handle: { showInNavigation: false, label: "Settings" }
      },
      {
        path: "search",
        element: (
					<GlobalSearch
						config={config}
						title="Search"
						searchPlaceholder="Search accounts, contacts, opportunities, and content..."
					/>
				),
        handle: { showInNavigation: true, label: "Search" }
      },
      {
        path: "accounts/:recordId",
        element: <AccountObjectDetail />
      },
      {
        path: '*',
        element: <NotFound />
      }
    ]
  }
];
