import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import logoCAB from '../logo-cab.png';

const Login: React.FC = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { login } = useAuth();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        try {
            const success = await login(username, password);
            if (!success) {
                setError('Nome de utilizador ou senha inválidos.');
            }
        } catch (err) {
            setError('Ocorreu um erro ao tentar entrar. Tente novamente.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
            <div className="w-full max-w-sm">
                <div className="text-center mb-10">
                    <div className="w-20 h-20 rounded-[22px] bg-gradient-to-br from-orange-400 to-orange-600 mx-auto flex items-center justify-center shadow-lg shadow-orange-200 mb-6 overflow-hidden">
                        <img src={logoCAB} alt="Logo CAB" className="w-14 h-14 object-contain" />
                    </div>
                    <h1 className="text-[28px] font-semibold text-gray-900 tracking-tight">
                        Sistema GAP
                    </h1>
                    <p className="text-[15px] text-gray-600 mt-1">Colégio Americano Batista</p>
                </div>

                <div className="bg-white rounded-2xl shadow-sm p-8">
                    <form onSubmit={handleSubmit} className="space-y-5">
                        <Input
                            id="username"
                            label="Nome de Utilizador"
                            type="text"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            required
                            disabled={isLoading}
                            placeholder="Seu nome de utilizador"
                        />
                        <Input
                            id="password"
                            label="Senha"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            disabled={isLoading}
                            placeholder="Sua senha"
                        />
                        {error && (
                            <div className="flex items-center gap-2 p-3 bg-apple-red/8 rounded-[10px]">
                                <svg className="w-4 h-4 text-apple-red flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                                <p className="text-[13px] text-apple-red font-medium">{error}</p>
                            </div>
                        )}
                        <Button type="submit" className="w-full !py-3 text-[15px]" disabled={isLoading}>
                            {isLoading ? (
                                <span className="flex items-center justify-center gap-2">
                                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    Entrando...
                                </span>
                            ) : 'Entrar'}
                        </Button>
                    </form>
                </div>
                <p className="text-center text-[12px] text-gray-500 mt-6">
                    Utilize as credenciais fornecidas pelo administrador
                </p>
            </div>
        </div>
    );
};

export default Login;
