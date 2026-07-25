import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Agendar from './pages/Agendar'
import Login from './pages/Login'
import Painel from './pages/Painel'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Agendar />} />
        <Route path="/agendar" element={<Agendar />} />
        <Route path="/login" element={<Login />} />
        <Route path="/painel" element={<Painel />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
