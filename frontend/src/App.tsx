import { Routes, Route } from 'react-router-dom';
import Layout from './components/layout/Layout';
import RecorderPage from './pages/RecorderPage';
import DashboardPage from './pages/DashboardPage';
import TranscriptDetailPage from './pages/TranscriptDetailPage';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<RecorderPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/transcripts/:id" element={<TranscriptDetailPage />} />
      </Routes>
    </Layout>
  );
}