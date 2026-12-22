import "@radix-ui/themes/styles.css";
import { ErrorBoundary } from "react-error-boundary";
import { Theme } from "@radix-ui/themes";
import {
  createMemoryRouter,
  Navigate,
  RouterProvider,
  Outlet,
  useLocation,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SignInPage from "./components/pages/SignInPage";
import MoviesReviewPage from "./components/pages/MoviesReviewPage";
import ShowReviewPage from "./components/pages/ShowReviewPage";
import LiveTvReviewPage from "./components/pages/LiveTvReviewPage";
import AudioReviewPage from "./components/pages/AudioReviewPage";
import FavoriteActorsPage from "./components/pages/FavoriteActorsPage";
import OldestShowPage from "./components/pages/OldestShowPage";
import OldestMoviePage from "./components/pages/OldestMoviePage";
import MusicVideoPage from "./components/pages/MusicVideoPage";
import GenreReviewPage from "./components/pages/GenreReviewPage";
import HolidayReviewPage from "./components/pages/HolidayReviewPage";
import MinutesPlayedPerDayPage from "./components/pages/MinutesPlayedPerDayPage";
import DeviceStatsPage from "./components/pages/DeviceStatsPage";
import ShowOfTheMonthPage from "./components/pages/ShowOfTheMonthPage";
import UnfinishedShowsPage from "./components/pages/UnfinishedShowsPage";
import CriticallyAcclaimedPage from "./components/pages/CriticallyAcclaimedPage";
import TopTenPage from "./components/pages/TopTenPage";
import FirstWatchedPage from "./components/pages/FirstWatchedPage";
import NewThisYearPage from "./components/pages/NewThisYearPage";
import TopRatedPage from "./components/pages/TopRatedPage";
import VsCriticsPage from "./components/pages/VsCriticsPage";
import CriticProfilePage from "./components/pages/CriticProfilePage";
import CreditsPage from "./components/pages/CreditsPage";
import WhoWatchedPage from "./components/pages/WhoWatchedPage";
import WhoAskedPage from "./components/pages/WhoAskedPage";
import { useEffect } from "react";
import { setResumePath } from "./lib/story";
import ActivityCalendarPage from "./components/pages/ActivityCalendarPage";
import { ErrorScreen } from "./components/ErrorScreen";
import { LoadingPage } from "./components/pages/LoadingPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: Infinity,
      gcTime: Infinity,
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      refetchOnReconnect: false,
      retry: 1,
    },
  },
});

// Layout component that wraps all routes
function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({
      top: 0,
      behavior: "auto",
    });
    setResumePath(pathname);
  }, [pathname]);

  return null;
}

function RootLayout() {
  return (
    <ErrorBoundary FallbackComponent={ErrorScreen}>
      <ScrollToTop />
      <QueryClientProvider client={queryClient}>
        <Theme hasBackground={false}>
          <Outlet />
        </Theme>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

// The slides are routes, but they live in memory: the address bar stays on the app's one
// URL however the viewer moves around, and an old link to a slide just opens the app.
const basePath = import.meta.env.BASE_URL;
if (window.location.pathname !== basePath) {
  window.history.replaceState(null, "", basePath);
}

const router = createMemoryRouter(
  [
    {
      element: <RootLayout />,
      children: [
        {
          path: "/",
          element: <SignInPage />,
        },
        {
          path: "/configure",
          element: <Navigate to="/" replace />,
        },
        {
          path: "/loading",
          element: <LoadingPage />,
        },
        {
          path: "/first-watched",
          element: <FirstWatchedPage />,
        },
        {
          path: "/movies",
          element: <MoviesReviewPage />,
        },
        {
          path: "/oldest-show",
          element: <OldestShowPage />,
        },
        {
          path: "/oldest-movie",
          element: <OldestMoviePage />,
        },
        {
          path: "/shows",
          element: <ShowReviewPage />,
        },
        {
          path: "/tv",
          element: <LiveTvReviewPage />,
        },
        {
          path: "/audio",
          element: <AudioReviewPage />,
        },
        {
          path: "/critically-acclaimed",
          element: <CriticallyAcclaimedPage />,
        },
        {
          path: "/your-top-rated",
          element: <TopRatedPage />,
        },
        {
          path: "/you-vs-everyone",
          element: <VsCriticsPage />,
        },
        {
          path: "/you-the-critic",
          element: <CriticProfilePage />,
        },
        {
          path: "/who-watched",
          element: <WhoWatchedPage />,
        },
        {
          path: "/who-asked",
          element: <WhoAskedPage />,
        },
        {
          path: "/credits",
          element: <CreditsPage />,
        },
        {
          path: "/new-this-year",
          element: <NewThisYearPage />,
        },
        {
          path: "/actors",
          element: <FavoriteActorsPage />,
        },
        {
          path: "/music-videos",
          element: <MusicVideoPage />,
        },
        {
          path: "/genres",
          element: <GenreReviewPage />,
        },
        {
          path: "/holidays",
          element: <HolidayReviewPage />,
        },
        {
          path: "/minutes-per-day",
          element: <MinutesPlayedPerDayPage />,
        },
        {
          path: "/show-of-the-month",
          element: <ShowOfTheMonthPage />,
        },
        {
          path: "/unfinished-shows",
          element: <UnfinishedShowsPage />,
        },
        {
          path: "/device-stats",
          element: <DeviceStatsPage />,
        },
        {
          path: "/punch-card",
          element: <ActivityCalendarPage />,
        },
        {
          path: "/TopTen",
          element: <TopTenPage />,
        },
      ],
    },
  ],
  { initialEntries: ["/"] }
);

function App() {
  return <RouterProvider router={router} />;
}

export default App;
