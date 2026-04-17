import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { Dashboard } from './pages/Dashboard';
import { Connections } from './pages/Connections';
import { Operations } from './pages/Operations';
import { Tools } from './pages/Tools';
import { FunctionalSpec } from './pages/FunctionalSpec';
import { Login } from './pages/Login';
import { Settings } from './pages/Settings';
import './index.css';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<AppShell />}>
          <Route index element={<Dashboard />} />
          <Route path="connections" element={<Connections />} />
          <Route path="operations" element={<Operations />} />
          <Route path="tools" element={<Tools />} />
          <Route path="functional-spec" element={<FunctionalSpec />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
