'use client';

// Tela inicial (/inicio)
// Painel que o paciente vê depois do login, com atalhos para as funções do sistema

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { consultarSessao, sair } from '../../services/sessao';
import Pagina from '../componentes/pagina';

// Atalhos do portal do paciente (H03 a H06)
// disponivel = false: a tela ainda não existe, então o card aparece desabilitado
const ATALHOS = [
  {
    titulo: 'Horários disponíveis',
    descricao: 'Veja os horários livres e filtre por clínica, especialidade ou dia.',
    href: '/horarios',
    disponivel: true,
  },
  {
    titulo: 'Minhas solicitações',
    descricao: 'Acompanhe se suas consultas estão pendentes, confirmadas ou recusadas.',
    href: '/solicitacoes',
    disponivel: true,
  },
  {
    titulo: 'Reservar medicamento',
    descricao: 'Reserve um medicamento em estoque e anexe a receita quando precisar.',
    href: '/medicamentos',
    disponivel: false,
  },
];

export default function InicioPage() {
  const router = useRouter();
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    let ativo = true;
    async function carregarSessao() {
      try {
        const resposta = await consultarSessao();
        if (!ativo) return;
        if (resposta.status === 401) {
          router.replace('/');
          return;
        }
        if (!resposta.ok) throw new Error();
        const usuario: { Nome: string } = await resposta.json();
        if (ativo) setNome(usuario.Nome);
      } catch {
        if (ativo) setErro('Não foi possível verificar sua sessão.');
      }
    }
    void carregarSessao();
    return () => { ativo = false; };
  }, [router]);

  async function encerrarSessao() {
    try {
      await sair();
      router.replace('/');
    } catch {
      setErro('Não foi possível encerrar a sessão.');
    }
  }

  if (!nome) return <main className="inicio-page"><p role="status">{erro || 'Verificando sessão...'}</p></main>;

  return (
    <main className="inicio-page">
      <section className="inicio-card" aria-labelledby="inicio-title">
        <header className="inicio-topo">
          <div className="brand">
            <span className="brand-name">Agenda</span>
            <Image src="/agenda-plus-transparent.png" alt="" width={28} height={28} />
          </div>
          <button type="button" className="inicio-sair" onClick={encerrarSessao}>Sair</button>
        </header>

        <h1 id="inicio-title">Olá, {nome}!</h1>
        <p className="description">O que você quer fazer hoje?</p>

        {erro && <p role="alert">{erro}</p>}
    <Pagina area="paciente" titulo="Olá, bem-vindo!" descricao="O que você quer fazer hoje?">
      <section aria-labelledby="atalhos-title">
        <h2 id="atalhos-title" className="titulo-secao">Serviços</h2>
        <ul className="atalhos">
          {ATALHOS.map((atalho) => (
            <li key={atalho.href}>
              {atalho.disponivel ? (
                <Link href={atalho.href} className="atalho">
                  <strong>{atalho.titulo}</strong>
                  <span>{atalho.descricao}</span>
                </Link>
              ) : (
                <div className="atalho atalho-desabilitado" aria-disabled="true">
                  <strong>{atalho.titulo}</strong>
                  <span>{atalho.descricao}</span>
                  <em>Em breve</em>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </Pagina>
  );
}
