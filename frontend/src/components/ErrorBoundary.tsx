import React from 'react';
import { reportClientError } from '../lib/api';
import { Button } from './ui/Button';

interface Props { children: React.ReactNode; /** Muda quando o usuário troca de tela: limpa o erro anterior */ resetKey?: string }
interface State { erro: Error | null }

/**
 * Evita a "tela branca": se uma tela quebrar ao renderizar, o resto do sistema
 * (menu, tema, sessão) continua funcionando e a pessoa vê uma mensagem clara.
 * O erro também é enviado ao servidor (aparece no log de erros do GAP).
 */
export class ErrorBoundary extends React.Component<Props, State> {
    state: State = { erro: null };

    static getDerivedStateFromError(erro: Error): State { return { erro }; }

    componentDidCatch(erro: Error, info: React.ErrorInfo) {
        reportClientError(window.location.pathname, 'renderizar', erro?.message || String(erro), (info?.componentStack || '').slice(0, 800));
    }

    componentDidUpdate(prev: Props) {
        if (this.state.erro && prev.resetKey !== this.props.resetKey) this.setState({ erro: null });
    }

    render() {
        if (!this.state.erro) return this.props.children;
        return (
            <div role="alert" className="mx-auto mt-10 max-w-lg rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center" data-testid="error-boundary">
                <h2 className="text-lg font-bold text-rose-800">Esta tela encontrou um problema</h2>
                <p className="mt-2 text-sm text-rose-700">O restante do sistema continua funcionando. Tente recarregar; se repetir, avise o TI — o erro já foi registrado.</p>
                <p className="mt-3 break-words rounded-lg bg-white/70 px-3 py-2 text-left font-mono text-xs text-rose-900">{this.state.erro.message}</p>
                <div className="mt-4 flex justify-center gap-2">
                    <Button type="button" onClick={() => this.setState({ erro: null })}>Tentar de novo</Button>
                    <Button type="button" variant="outline" onClick={() => window.location.reload()}>Recarregar página</Button>
                </div>
            </div>
        );
    }
}

export default ErrorBoundary;
