import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AppStateProvider } from "./state";
import { Shell } from "./components/Shell";
import { TodayPage } from "./pages/TodayPage";
import { PuzzlesPage } from "./pages/PuzzlesPage";
import { RushPage } from "./pages/RushPage";
import { MatesPage } from "./pages/MatesPage";
import { OpeningsSection } from "./pages/OpeningsHome";
import { GamesPage } from "./pages/GamesPage";
import { ReviewPage } from "./pages/ReviewPage";
import { LessonPage, LessonsPage } from "./pages/LessonsPage";
import { RatingPage } from "./pages/RatingPage";
import { SettingsPage } from "./pages/SettingsPage";
import { LoginPage } from "./pages/LoginPage";
import { ProfilePage } from "./pages/ProfilePage";
import { CoursePage } from "./pages/CoursePage";
import { FocusPage } from "./pages/FocusPage";
import { FocusReviewPage } from "./pages/FocusReviewPage";
import { EndgamePage } from "./pages/EndgamePage";
import { VisionPage } from "./pages/VisionPage";
import { ProgressPage } from "./pages/ProgressPage";

export function App() {
  return (
    <AppStateProvider>
      <BrowserRouter>
        <Shell>
          <Routes>
            <Route path="/" element={<TodayPage />} />
            <Route path="/puzzles" element={<PuzzlesPage />} />
            <Route path="/rush" element={<RushPage />} />
            <Route path="/mates" element={<MatesPage />} />
            <Route path="/openings" element={<OpeningsSection />} />
            <Route path="/openings/:courseId" element={<CoursePage />} />
            <Route path="/course" element={<CoursePage />} />
            <Route path="/focus" element={<FocusPage />} />
            <Route path="/focus/game" element={<FocusReviewPage />} />
            <Route path="/endgame" element={<EndgamePage />} />
            <Route path="/vision" element={<VisionPage />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="/games" element={<GamesPage />} />
            <Route path="/review/:uuid" element={<ReviewPage />} />
            <Route path="/lessons" element={<LessonsPage />} />
            <Route path="/lessons/:id" element={<LessonPage />} />
            <Route path="/rating" element={<RatingPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="*" element={<TodayPage />} />
          </Routes>
        </Shell>
      </BrowserRouter>
    </AppStateProvider>
  );
}
