
import React from 'react';
import { HashRouter as Router, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import CreateCourse from './pages/CreateCourse';
import LiveGame from './pages/LiveGame';
import JoinGame from './pages/JoinGame';
import EditCourse from './pages/EditCourse';
// import Profile from './pages/Profile';
// import Discover from './pages/Discover';
// import { AuthProvider } from './services/AuthContext';

const App: React.FC = () => {
  return (
    // <AuthProvider>
      <Router>
        <Layout>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/create" element={<CreateCourse />} />
            <Route path="/edit/:id" element={<EditCourse />} />
            <Route path="/game/:id" element={<LiveGame />} />
            <Route path="/play" element={<JoinGame />} />
            {/* <Route path="/profile" element={<Profile />} /> */}
            {/* <Route path="/discover" element={<Discover />} /> */}
          </Routes>
        </Layout>
      </Router>
    // </AuthProvider>
  );
};

export default App;
