// Serviço do portal do médico, usado pela tela /medico/agenda (H12 e H13)
// Os caminhos ficam em services/rotas.ts. Em caso de erro, a API responde { erro: "mensagem" }

import type { AtendimentoAgenda, DadosBasicosPaciente } from '@shared/agenda';
import { ROTAS } from './rotas';

// Erro da API com o status HTTP, para a tela saber quando mandar de volta ao login
export class ErroPortalMedico extends Error {
  constructor(public readonly status: number, mensagem: string) {
    super(mensagem);
  }
}

async function ler<T>(resposta: Response): Promise<T> {
  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => null);
    throw new ErroPortalMedico(resposta.status, corpo?.erro ?? `Erro ${resposta.status} ao comunicar com o servidor.`);
  }
  return resposta.json();
}

// Atendimentos confirmados do médico logado. Sem data, os de hoje em diante
export async function listarAgenda(data?: string): Promise<AtendimentoAgenda[]> {
  const query = data ? `?${new URLSearchParams({ Data: data })}` : '';
  return ler(await fetch(`${ROTAS.agendaMedico}${query}`, { credentials: 'include', cache: 'no-store' }));
}

// Dados básicos de um paciente que tem atendimento confirmado com o médico
export async function buscarPaciente(codigo: number): Promise<DadosBasicosPaciente> {
  return ler(await fetch(ROTAS.pacienteMedico(codigo), { credentials: 'include', cache: 'no-store' }));
}
