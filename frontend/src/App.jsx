import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import AppLayout from "./layouts/AppLayout";
import Dashboard from "./pages/Dashboard";
import Landing from "./pages/Landing";
import RunAgent from "./pages/RunAgent";
import CampaignAnalysis from "./pages/CampaignAnalysis";
import BudgetAllocation from "./pages/BudgetAllocation";
import ABTesting from "./pages/ABTesting";
import CreativeAnalysis from "./pages/CreativeAnalysis";
import EvidenceViewer from "./pages/EvidenceViewer";
import Evaluation from "./pages/Evaluation";
import RunHistory from "./pages/RunHistory";
import Settings from "./pages/Settings";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route element={<AppLayout />}>
          <Route path="/overview" element={<Dashboard />} />
          <Route path="/run-agent" element={<RunAgent />} />
          <Route path="/campaigns" element={<CampaignAnalysis />} />
          <Route path="/allocations" element={<BudgetAllocation />} />
          <Route path="/experiments" element={<ABTesting />} />
          <Route path="/creatives" element={<CreativeAnalysis />} />
          <Route path="/evidence" element={<EvidenceViewer />} />
          <Route path="/evaluation" element={<Evaluation />} />
          <Route path="/history" element={<RunHistory />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}




