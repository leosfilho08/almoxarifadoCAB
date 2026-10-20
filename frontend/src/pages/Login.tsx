import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { ThemeToggle } from '../components/ThemeToggle';
import logoCAB from '../logo-cab.png';

const Login: React.FC = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [remember, setRemember] = useState(false);
    const [showPwd, setShowPwd] = useState(false);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { login } = useAuth();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        try {
            const ok = await login(username, password, remember);
            if (!ok) setError('Usuário ou senha inválidos.');
        } catch (err: any) {
            setError(err.message || 'Não foi possível entrar. Tente novamente.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen grid lg:grid-cols-2 bg-app">
            <div className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-primary-700 via-primary-800 to-primary-950 dark:from-ink-900 dark:via-ink-950 dark:to-black p-12 text-white">
                <div className="flex items-center gap-3 text-sm font-semibold text-white/80">GAP · Colégio Americano Batista</div>
                <div>
                    <h1 className="text-4xl font-black leading-tight">Gestão de Almoxarifado<br />e Patrimônio</h1>
                    <p className="mt-4 max-w-md text-white/75">Pedidos de material, controle de estoque, notas fiscais, etiquetas e inventário patrimonial em um só lugar.</p>
                </div>
                <p className="text-xs text-white/75">Rua Dom Bosco, 1308 — Boa Vista, Recife/PE</p>
            </div>

            <div className="relative flex items-center justify-center px-4 py-12">
                <div className="absolute right-4 top-4 rounded-lg bg-primary-700 dark:bg-transparent"><ThemeToggle /></div>
                <div className="w-full max-w-sm">
                    <div className="text-center mb-8">
                        <img src={logoCAB} alt="Colégio Americano Batista" className="mx-auto h-28 w-auto" />
                        <h2 className="mt-6 text-2xl font-black tracking-tight text-gray-900">Acesse sua conta</h2>
                        <p className="mt-1 text-sm text-gray-600">Use as credenciais fornecidas pelo administrador.</p>
                    </div>
                    <form onSubmit={handleSubmit} className="card p-6 space-y-5">
                        <Input id="username" label="Usuário" autoComplete="username" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} required disabled={isLoading} />
                        <div>
                            <label htmlFor="password" className="field-label">Senha</label>
                            <div className="relative">
                                <input id="password" type={showPwd ? 'text' : 'password'} autoComplete="current-password" className="field pr-16" value={password}
                                    onChange={(e) => setPassword(e.target.value)} required disabled={isLoading} />
                                <button type="button" onClick={() => setShowPwd(!showPwd)} className="absolute inset-y-0 right-2 my-auto h-8 rounded px-2 text-xs font-semibold text-gray-600 hover:bg-gray-100" aria-label={showPwd ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={showPwd}>
                                    {showPwd ? 'Ocultar' : 'Mostrar'}
                                </button>
                            </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm text-gray-600 select-none">
                            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 rounded border-gray-300 accent-primary-600" />
                            Manter conectado neste computador
                        </label>
                        {error && <p role="alert" className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</p>}
                        <Button type="submit" size="lg" className="w-full" loading={isLoading}>{isLoading ? 'Entrando...' : 'Entrar'}</Button>
                    </form>
                    <p className="mt-4 text-center text-xs text-gray-600">Esqueceu a senha? Peça ao administrador do sistema para redefinir.</p>
                </div>
            </div>
        </div>
    );
};

export default Login;
