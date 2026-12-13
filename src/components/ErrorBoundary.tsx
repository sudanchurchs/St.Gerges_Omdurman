import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'حدث خطأ غير متوقع في عرض الصفحة.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#FDFBF7] flex items-center justify-center p-6 text-stone-800"
        >
          <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-5 shadow-sm">
            <div className="w-14 h-14 mx-auto rounded-full bg-red-50 text-red-700 flex items-center justify-center">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-bold text-stone-900">حدث خطأ غير متوقع</h1>
              <p className="text-sm text-stone-600 leading-relaxed">
                لم تتأثر بياناتك المحفوظة محلياً. يمكنك إعادة تحميل الصفحة للاستمرار بأمان.
              </p>
              <p className="text-xs text-stone-400 break-words">{this.state.errorMessage}</p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              إعادة تحميل التطبيق
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
