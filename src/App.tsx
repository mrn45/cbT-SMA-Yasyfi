/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AppProvider, useApp } from './lib/context';
import { ToastContainer, useToastManager } from './components/ui/Toast';
import { Login } from './components/Login';
import { Dashboard } from './components/Dashboard';

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  declare props: Readonly<{ children: ReactNode }>;
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('App ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen min-h-[100dvh] flex items-center justify-center bg-slate-50 p-6">
          <div className="bg-white border border-slate-200 rounded-3xl p-8 max-w-md w-full text-center shadow-lg">
            <h2 className="text-xl font-bold text-slate-900 mb-2">Terjadi Kendala Tampilan</h2>
            <p className="text-sm text-slate-600 mb-6">
              Halaman mengalami gangguan sementara pada browser ini. Silakan muat ulang untuk melanjutkan.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-3 bg-violet-600 hover:bg-violet-700 text-white font-semibold rounded-full btn-touch text-sm"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const { user } = useApp();
  const { toast } = useToastManager();

  return (
    <>
      <ToastContainer currentToast={toast} />
      {user ? <Dashboard /> : <Login />}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ErrorBoundary>
  );
}
