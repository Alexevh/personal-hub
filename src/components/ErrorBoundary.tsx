import { Component, type ReactNode } from 'react';
import { Button } from './ui';

/** Si una pantalla falla, la navegación sigue disponible. `resetKey` cambia al ir a otra sección. */
export class ErrorBoundary extends Component<{ resetKey: string; children: ReactNode }, { failedAt: string | null }> {
  state = { failedAt: null };
  static getDerivedStateFromProps(props: { resetKey: string }, state: { failedAt: string | null }) {
    return state.failedAt !== null && state.failedAt !== '' && state.failedAt !== props.resetKey ? { failedAt: null } : null;
  }
  static getDerivedStateFromError() {
    return { failedAt: '' };
  }
  componentDidCatch() {
    this.setState({ failedAt: this.props.resetKey });
  }
  render() {
    if (this.state.failedAt === null) return this.props.children;
    return (
      <div role="alert" className="max-w-lg py-10">
        <h1 className="text-2xl">Esta pantalla no se pudo mostrar</h1>
        <p className="mt-2 mb-4 text-muted">Tus datos siguen guardados. Recargá el hub; si el problema continúa, las otras secciones deberían funcionar.</p>
        <Button variant="primary" onClick={() => location.reload()}>Recargar</Button>
      </div>
    );
  }
}
