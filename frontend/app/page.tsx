'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { consultarSessao, entrar } from '../services/sessao';

export default function LoginPage() {
  const router = useRouter();

  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dados = new FormData(event.currentTarget);
    setErro('');
    setEnviando(true);
    try {
      await entrar(String(dados.get('cpf') ?? ''), String(dados.get('password') ?? ''));
      const resposta = await consultarSessao();
      if (!resposta.ok) throw new Error('Não foi possível consultar a sessão.');
      const { Papel } = await resposta.json();
      if (Papel === 'Administrador') router.replace('/administracao/equipe');
      else if (Papel === 'Secretário') router.replace('/gerenciamento/horarios');
      else router.replace('/inicio');
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível entrar.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <div className="brand">
          <span className="brand-name">Agenda</span>
          <Image src="/agenda-plus-transparent.png" alt="" width={38} height={38}/>
        </div>
        <h1 id="login-title">Entre na sua conta</h1>
        <p className="description">Bem-vindo! Acesse o sistema para continuar.</p>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="cpf">CPF</label>
            <input
              id="cpf"
              name="cpf"
              type="text"
              inputMode="numeric"
              autoComplete="username"
              placeholder="CPF"
              maxLength={11}
              pattern="[0-9]{11}"
              title="Informe os 11 números do CPF, sem pontos ou traço."
              required
            />
          </div>

          <div className="field">
            <label htmlFor="password">Senha</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Digite sua senha"
              required
            />
          </div>

          <button type="submit" disabled={enviando}>{enviando ? 'Entrando...' : 'Entrar'}</button>
          {erro && <p className="aviso aviso-erro" role="alert">{erro}</p>}
        </form>
                <p className="form-message">
          Ainda não tem conta? <Link href="/cadastro">Cadastre-se</Link>
        </p>
      </section>
    </main>
  );
}