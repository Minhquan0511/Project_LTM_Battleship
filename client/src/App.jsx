/**
 * App.jsx - Chọn màn hình theo state.screen trong store.
 */
import { useEffect } from 'react';
import { useGameStore, connectStoreToBridge, SCREEN } from './store/gameStore.js';
import StatusBar from './components/StatusBar.jsx';
import Toast from './components/Toast.jsx';
import LoginScreen from './screens/LoginScreen.jsx';
import RegisterScreen from './screens/RegisterScreen.jsx';
import LobbyScreen from './screens/LobbyScreen.jsx';
import PlacementScreen from './screens/PlacementScreen.jsx';
import GameScreen from './screens/GameScreen.jsx';
import ResultScreen from './screens/ResultScreen.jsx';
import LeaderboardScreen from './screens/LeaderboardScreen.jsx';
import HistoryScreen from './screens/HistoryScreen.jsx';
import ReplayScreen from './screens/ReplayScreen.jsx';

const SCREENS = {
  [SCREEN.LOGIN]: LoginScreen,
  [SCREEN.REGISTER]: RegisterScreen,
  [SCREEN.LOBBY]: LobbyScreen,
  [SCREEN.PLACEMENT]: PlacementScreen,
  [SCREEN.GAME]: GameScreen,
  [SCREEN.RESULT]: ResultScreen,
  [SCREEN.LEADERBOARD]: LeaderboardScreen,
  [SCREEN.HISTORY]: HistoryScreen,
  [SCREEN.REPLAY]: ReplayScreen,
};

export default function App() {
  const screen = useGameStore((s) => s.screen);

  // Nhận bản tin + trạng thái kết nối từ Electron main
  useEffect(() => connectStoreToBridge(), []);

  const Current = SCREENS[screen] ?? LoginScreen;
  return (
    <div className="flex h-full flex-col">
      <StatusBar />
      <main className="flex-1 overflow-auto p-6">
        <Current />
      </main>
      <Toast />
    </div>
  );
}
