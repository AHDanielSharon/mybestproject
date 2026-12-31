import { useInternetIdentity } from "@caffeineai/core-infrastructure";
import {
  RouterProvider,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { useEffect } from "react";
import GlobalCallManager from "./components/GlobalCallManager";
import MainLayout from "./components/MainLayout";
import { Toaster } from "./components/ui/sonner";
import { ThemeProvider } from "./contexts/ThemeContext";
import { usePushNotifications } from "./hooks/usePushNotifications";
import ExplorePage from "./pages/ExplorePage";
import FeedPage from "./pages/FeedPage";
import LoginPage from "./pages/LoginPage";
import MessagesPage from "./pages/MessagesPage";
import ProfilePage from "./pages/ProfilePage";
import ReelsPage from "./pages/ReelsPage";
import { Strings } from "./Strings";

import Board from "./Board";
const rootRoute = createRootRoute({
  component: MainLayout,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: Board,
});

const exploreRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/explore",
  component: ExplorePage,
});

const reelsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reels",
  component: ReelsPage,
});

const messagesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/messages",
  component: MessagesPage,
});

const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/profile",
  component: ProfilePage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  createRoute({getParentRoute:()=>rootRoute,path:"/feed",component:FeedPage}),
  exploreRoute,
  reelsRoute,
  messagesRoute,
  profileRoute,
]);

const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

function PushSubscriber() {
  usePushNotifications();
  return null;
}

export default function App() {
  const { loginStatus, identity, isInitializing } = useInternetIdentity();
  const IS_MOCK = import.meta.env.VITE_USE_MOCK === "true";
  const isAuthenticated = IS_MOCK
    ? loginStatus === "success" && identity !== null
    : loginStatus === "success" && identity !== null && !identity?.getPrincipal().isAnonymous();

  useEffect(() => {
    if (loginStatus === "success" && identity) {
      console.log(
        Strings.auth.loginSuccess,
        identity.getPrincipal().toString(),
      );
    }
  }, [loginStatus, identity]);

  // Listen for ringtone/call messages from the Service Worker.
  useEffect(() => {
    let ringCtx: AudioContext | null = null;
    let ringTimeout: ReturnType<typeof setTimeout> | null = null;

    function startRing(durationMs: number) {
      stopRing();
      try {
        const ctx = new AudioContext();
        ringCtx = ctx;
        const totalEnd = ctx.currentTime + durationMs / 1000;
        const pattern = [
          { freq: 440, duration: 0.3 },
          { freq: 0, duration: 0.15 },
          { freq: 480, duration: 0.3 },
          { freq: 0, duration: 0.5 },
        ];
        let t = ctx.currentTime + 0.05;
        while (t < totalEnd) {
          for (const step of pattern) {
            if (step.freq > 0) {
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.frequency.value = step.freq;
              osc.type = "sine";
              gain.gain.setValueAtTime(0.4, t);
              gain.gain.exponentialRampToValueAtTime(0.001, t + step.duration);
              osc.start(t);
              osc.stop(t + step.duration);
            }
            t += step.duration;
            if (t >= totalEnd) break;
          }
        }
        ringTimeout = setTimeout(stopRing, durationMs + 200);
      } catch {
        // AudioContext unavailable in this context
      }
    }

    function stopRing() {
      if (ringTimeout) {
        clearTimeout(ringTimeout);
        ringTimeout = null;
      }
      if (ringCtx) {
        ringCtx.close().catch(() => {});
        ringCtx = null;
      }
    }

    function handleSWMessage(event: MessageEvent) {
      if (!event.data) return;
      if (event.data.type === "INCOMING_CALL") {
        startRing(45000);
      }
      if (event.data.type === "PLAY_RINGTONE") {
        startRing(event.data.durationMs ?? 45000);
      }
      if (event.data.type === "STOP_RINGTONE") {
        stopRing();
      }
    }

    navigator.serviceWorker?.addEventListener("message", handleSWMessage);
    return () => {
      navigator.serviceWorker?.removeEventListener("message", handleSWMessage);
      stopRing();
    };
  }, []);

  if (isInitializing) {
    return (
      <ThemeProvider>
        <div className="flex h-[100dvh] items-center justify-center gradient-bg-animated">
          <div className="text-center px-4">
            <div
              className="w-20 h-20 sm:w-24 sm:h-24 mx-auto mb-4 rounded-[28px] flex items-center justify-center neon-glow-cyan animate-pulse-glow"
              style={{
                background: "linear-gradient(135deg, oklch(0.7 0.32 195 / 0.2), oklch(0.65 0.35 290 / 0.2))",
                border: "1.5px solid oklch(0.7 0.32 195 / 0.3)",
              }}
            >
              <img
                src="/assets/generated/socionet-logo-transparent.dim_200x200.png"
                alt={Strings.welcome.logoAlt}
                className="h-12 w-12 sm:h-14 sm:w-14"
              />
            </div>
            <div className="mb-4 h-10 w-10 rounded-full border-4 border-primary border-t-transparent animate-spin mx-auto neon-glow-cyan" />
            <p className="text-sm text-muted-foreground neon-text-cyan">{Strings.welcome.loading}</p>
          </div>
        </div>
      </ThemeProvider>
    );
  }

  if (!isAuthenticated) {
    return (
      <ThemeProvider>
        <LoginPage />
        <Toaster />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <PushSubscriber />
      <GlobalCallManager />
      <RouterProvider router={router} />
      <Toaster />
    </ThemeProvider>
  );
}
