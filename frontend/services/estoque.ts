// Serviço do estoque de medicamentos e das reservas, usado pela tela /gerenciamento/medicamentos (H11)
// Os caminhos ficam em services/rotas.ts. Em caso de erro, a API responde { erro: "mensagem" }

import type {
  AtualizacaoEstoque,
  DadosCadastroMedicamento,
  DecisaoReserva,
  ItemEstoque,
  ReservaGerenciamento,
  StatusReserva,
} from '@shared/agenda';
import { ROTAS } from './rotas';

// Erro da API com o status HTTP, para a tela saber quando mandar de volta ao login (401/403)
export class ErroApi extends Error {
  constructor(public readonly status: number, mensagem: string) {
    super(mensagem);
  }
}

async function ler<T>(resposta: Response): Promise<T> {
  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => null);
    throw new ErroApi(resposta.status, corpo?.erro ?? `Erro ${resposta.status} ao comunicar com o servidor.`);
  }
  return resposta.json();
}

function enviar(url: string, metodo: 'POST' | 'PATCH', corpo: unknown): Promise<Response> {
  return fetch(url, {
    method: metodo,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
}

// Todo o estoque das clínicas, inclusive os itens zerados
export async function listarEstoque(): Promise<ItemEstoque[]> {
  return ler(await fetch(ROTAS.estoqueGerenciamento, { credentials: 'include', cache: 'no-store' }));
}

export async function cadastrarMedicamento(dados: DadosCadastroMedicamento): Promise<ItemEstoque> {
  return ler(await enviar(ROTAS.medicamentosGerenciamento, 'POST', dados));
}

// Define a nova quantidade em estoque (o valor contado, não o quanto entrou)
export async function atualizarEstoque(alteracao: AtualizacaoEstoque): Promise<ItemEstoque> {
  return ler(await enviar(ROTAS.estoqueGerenciamento, 'PATCH', alteracao));
}

// Reservas de todos os pacientes. Sem status, a API devolve todas
export async function listarReservasGerenciamento(status?: StatusReserva): Promise<ReservaGerenciamento[]> {
  const query = status ? `?${new URLSearchParams({ Status: status })}` : '';
  return ler(await fetch(`${ROTAS.reservasGerenciamento}${query}`, { credentials: 'include', cache: 'no-store' }));
}

// Aprovar dá baixa no estoque; recusar exige justificativa, que aparece para o paciente
export async function decidirReserva(numero: number, decisao: DecisaoReserva): Promise<ReservaGerenciamento> {
  return ler(await enviar(ROTAS.reservaGerenciamento(numero), 'PATCH', decisao));
}

// Endereço que abre a receita numa nova aba (o cookie da sessão vai junto)
export function enderecoDaReceita(numero: number): string {
  return ROTAS.receitaReserva(numero);
}
