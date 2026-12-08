import { Component, type ReactNode } from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface P { name: string; children: ReactNode; full?: boolean }
interface S { err: Error | null; n: number }
/** Aísla fallos: si una herramienta lanza una excepción, el resto de la app sigue usable. */
export default class ErrorBoundary extends Component<P, S> {
  state: S = { err: null, n: 0 };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error, info: { componentStack?: string | null }) { console.error(`[ErrorBoundary:${this.props.name}]`, err, info.componentStack); }
  render() {
    if (!this.state.err) return <div key={this.state.n} className="contents">{this.props.children}</div>;
    return (
      <div className={`${this.props.full ? 'min-h-dvh grid place-items-center' : ''} p-4`}>
        <div className="bg-red-950/50 border border-red-500/40 rounded-3xl p-5 space-y-3 text-sm">
          <div className="flex items-center gap-2 font-bold text-red-300"><AlertTriangle size={18} /> «{this.props.name}» ha fallado</div>
          <p className="text-zinc-300 break-words">{String(this.state.err.message || this.state.err)}</p>
          <pre className="text-[11px] text-zinc-500 max-h-32 overflow-auto whitespace-pre-wrap">{(this.state.err.stack || '').split('\n').slice(0, 5).join('\n')}</pre>
          <button onClick={() => this.setState({ err: null, n: this.state.n + 1 })} className="min-h-[44px] px-4 rounded-2xl bg-brand text-white font-semibold inline-flex items-center gap-2"><RotateCw size={16} /> Reintentar</button>
        </div>
      </div>
    );
  }
}
