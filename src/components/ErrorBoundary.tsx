import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'Terjadi kesalahan pada aplikasi.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        readable = `Akses data cloud tertahan (${parsed.operationType || 'operasi'}): ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F7F6F3] dark:bg-[#0D110F] px-6 py-12">
          <div className="max-w-lg w-full border border-[#DFDDD6] dark:border-[#242D28] bg-white dark:bg-[#141A17] rounded-xl p-8 space-y-4">
            <p className="text-xs font-mono-data text-[#9E4A2A] dark:text-[#F09A79]">
              Pemulihan Sesi
            </p>
            <h1 className="font-serif-display text-3xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              Terjadi kendala saat memuat data
            </h1>
            <p className="text-sm text-[#515C55] dark:text-[#A4B0A9] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-5 py-2.5 rounded-lg bg-[#1F5C46] text-white text-sm font-medium hover:bg-[#174836] transition-colors cursor-pointer"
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
