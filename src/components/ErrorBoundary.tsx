import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  sectionName?: string;
  compact?: boolean;
  resetKey?: string | number;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'Terjadi kesalahan saat menampilkan komponen.';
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

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  componentDidCatch(error: Error) {
    console.error(
      `Application ErrorBoundary caught${this.props.sectionName ? ` (${this.props.sectionName})` : ''}:`,
      error
    );
  }

  render() {
    if (this.state.hasError) {
      if (this.props.compact) {
        return (
          <div className="ios-glass-card rounded-2xl p-6 sm:p-8 space-y-3.5 text-center my-4">
            <p className="text-[11px] font-mono-data uppercase tracking-wider text-[#B85D38] dark:text-[#F09A79]">
              Pemulihan Modul {this.props.sectionName ? `· ${this.props.sectionName}` : ''}
            </p>
            <h2 className="font-serif-display text-2xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              Komponen mengalami kendala sementara
            </h2>
            <p className="text-xs sm:text-sm text-[#515C55] dark:text-[#A4B0A9] max-w-md mx-auto leading-relaxed">
              {this.state.message}
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-4 py-2 rounded-xl bg-[#064E3B] hover:bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#041A12] text-xs font-semibold cursor-pointer"
              >
                Coba Muat Ulang Modul
              </button>
            </div>
          </div>
        );
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#EDF5F1] dark:bg-[#07110D] px-6 py-12">
          <div className="max-w-lg w-full ios-glass-card rounded-2xl p-8 space-y-4">
            <p className="text-xs font-mono-data text-[#9E4A2A] dark:text-[#F09A79]">
              Pemulihan Sesi
            </p>
            <h1 className="font-serif-display text-3xl font-semibold text-[#171B18] dark:text-[#EEF1EF]">
              Terjadi kendala saat memuat data
            </h1>
            <p className="text-sm text-[#515C55] dark:text-[#A4B0A9] leading-relaxed">
              {this.state.message}
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-4 py-2.5 rounded-xl bg-[#10B981] text-white text-sm font-medium hover:bg-[#059669] cursor-pointer"
              >
                Coba Lagi
              </button>
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  window.location.reload();
                }}
                className="px-4 py-2.5 rounded-xl border border-[#10B981]/35 text-[#064E3B] dark:text-[#A7F3D0] text-sm font-medium cursor-pointer"
              >
                Muat Ulang Halaman
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
