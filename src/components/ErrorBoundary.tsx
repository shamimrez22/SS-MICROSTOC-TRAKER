import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'AN UNEXPECTED INTERFACE ERROR OCCURRED.' };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('SS Microstock Intelligence ErrorBoundary:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0c0a09] text-stone-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#16110e] border border-[#2c221b] shadow-2xl rounded-2xl p-6 space-y-4">
            <h1 className="text-xl font-bold text-stone-50">Something went wrong</h1>
            <p className="text-xs text-stone-400 leading-relaxed">
              The interface encountered an unexpected issue while rendering this workspace view.
            </p>
            <div className="text-xs font-mono text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-3 overflow-auto max-h-40">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 bg-orange-500 hover:bg-orange-400 text-stone-950 font-extrabold text-xs rounded-lg transition-colors"
            >
              Recover Workspace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
