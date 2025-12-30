import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import Login from "./pages/Login";
import Unauthorized from "./pages/Unauthorized";
import AdminDashboard from "./pages/admin/AdminDashboard";
import UserManagement from "./pages/admin/UserManagement";
import CriticalIssues from "./pages/admin/CriticalIssues";
import EvidenceGallery from "./pages/admin/EvidenceGallery";
import UniversityDetail from "./pages/admin/UniversityDetail";
import AllUniversities from "./pages/admin/AllUniversities";
import InspectedRooms from "./pages/admin/InspectedRooms";
import ReadyRooms from "./pages/admin/ReadyRooms";
import InspectorAssignments from "./pages/admin/InspectorAssignments";
import UniversityDashboard from "./pages/university/UniversityDashboard";
import InspectorDashboard from "./pages/inspector/InspectorDashboard";
import ChangePassword from "./pages/ChangePassword";
import NotFound from "./pages/NotFound";
import NewInspection from "./pages/inspector/NewInspection";
import InspectionSession from "./pages/inspector/InspectionSession";
import InspectionReport from "./pages/inspector/InspectionReport";
import InspectionDetails from "./pages/inspector/InspectionDetails";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="/login" element={<Login />} />
            <Route path="/unauthorized" element={<Unauthorized />} />
            
            {/* Super Admin & Manager Routes */}
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute allowedRoles={['super_admin', 'manager']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute allowedRoles={['super_admin', 'manager']}>
                  <UserManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/critical-issues"
              element={
                <ProtectedRoute allowedRoles={['super_admin', 'manager']}>
                  <CriticalIssues />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/evidence-gallery"
              element={
                <ProtectedRoute allowedRoles={['super_admin', 'manager']}>
                  <EvidenceGallery />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/university/:id"
              element={
                <ProtectedRoute allowedRoles={['super_admin', 'manager']}>
                  <UniversityDetail />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/all-universities"
              element={
                <ProtectedRoute allowedRoles={['super_admin', 'manager']}>
                  <AllUniversities />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/inspected-rooms"
              element={
                <ProtectedRoute allowedRoles={['super_admin', 'manager']}>
                  <InspectedRooms />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/ready-rooms"
              element={
                <ProtectedRoute allowedRoles={['super_admin', 'manager']}>
                  <ReadyRooms />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/inspector-assignments"
              element={
                <ProtectedRoute allowedRoles={['super_admin', 'manager']}>
                  <InspectorAssignments />
                </ProtectedRoute>
              }
            />
            
            {/* Manager redirect - managers use /admin routes now */}
            <Route
              path="/manager/dashboard"
              element={
                <ProtectedRoute allowedRoles={['manager']}>
                  <Navigate to="/admin/dashboard" replace />
                </ProtectedRoute>
              }
            />
            
            {/* University Admin Routes */}
            <Route
              path="/university/dashboard"
              element={
                <ProtectedRoute allowedRoles={['university_admin']}>
                  <UniversityDashboard />
                </ProtectedRoute>
              }
            />
            
            {/* Inspector Routes */}
            <Route
              path="/inspector/dashboard"
              element={
                <ProtectedRoute allowedRoles={['inspector']}>
                  <InspectorDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inspector/inspect/new"
              element={
                <ProtectedRoute allowedRoles={['inspector']}>
                  <NewInspection />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inspector/inspect/:inspectionId"
              element={
                <ProtectedRoute allowedRoles={['inspector']}>
                  <InspectionSession />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inspector/inspection/:inspectionId/report"
              element={
                <ProtectedRoute allowedRoles={['inspector', 'university_admin', 'manager', 'super_admin']}>
                  <InspectionReport />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inspector/inspection/:inspectionId/session"
              element={
                <ProtectedRoute allowedRoles={['inspector']}>
                  <InspectionSession />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inspector/inspection/:inspectionId"
              element={
                <ProtectedRoute allowedRoles={['inspector']}>
                  <InspectionDetails />
                </ProtectedRoute>
              }
            />
            
            {/* Change Password - Available to all authenticated users */}
            <Route
              path="/change-password"
              element={
                <ProtectedRoute>
                  <ChangePassword />
                </ProtectedRoute>
              }
            />
            
            {/* Catch-all */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
