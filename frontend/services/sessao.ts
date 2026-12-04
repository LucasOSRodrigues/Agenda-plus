import { ROTAS } from './rotas';

export async function entrar(CPF: string, Senha: string): Promise<void> {
  const resposta = await fetch(ROTAS.login, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ CPF, Senha }),
  });
  if (!resposta.ok) throw new Error((await resposta.json()).erro);
}

export function consultarSessao(): Promise<Response> {
  return fetch(ROTAS.sessao, { credentials: 'include', cache: 'no-store' });
}

export async function sair(): Promise<void> {
  const resposta = await fetch(ROTAS.logout, { method: 'POST', credentials: 'include' });
  if (!resposta.ok) throw new Error('Não foi possível encerrar a sessão.');
}
