import type {
  Clinica,
  DadosReservaMedicamento,
  MedicamentoDisponivel,
  ReservaDetalhada,
} from '@shared/agenda';
import { ROTAS } from './rotas';

async function tratarResposta<T>(resposta: Response): Promise<T> {
  if (!resposta.ok) {
    let mensagem = `Erro ${resposta.status} ao comunicar com o servidor.`;
    try {
      const corpo = await resposta.json();
      if (corpo?.erro) mensagem = corpo.erro;
      else if (corpo?.mensagem) mensagem = corpo.mensagem;
    } catch {
      // mantém mensagem com status HTTP
    }
    throw new Error(mensagem);
  }
  return resposta.json() as Promise<T>;
}

export async function listarClinicasDisponiveis(): Promise<Clinica[]> {
  const resposta = await fetch(ROTAS.clinicas, {
    credentials: 'include',
    cache: 'no-store',
  });
  return tratarResposta<Clinica[]>(resposta);
}

export async function listarMedicamentosDisponiveis(
  cnpj?: string,
): Promise<MedicamentoDisponivel[]> {
  const url = new URL(ROTAS.medicamentos);
  if (cnpj) url.searchParams.set('cnpj', cnpj);

  const resposta = await fetch(url.toString(), {
    credentials: 'include',
    cache: 'no-store',
  });
  return tratarResposta<MedicamentoDisponivel[]>(resposta);
}

export async function listarMinhasReservas(): Promise<ReservaDetalhada[]> {
  const resposta = await fetch(ROTAS.reservas, {
    credentials: 'include',
    cache: 'no-store',
  });
  return tratarResposta<ReservaDetalhada[]>(resposta);
}

export async function solicitarReservaMedicamento(
  dados: DadosReservaMedicamento,
  arquivoReceita?: File | null,
): Promise<ReservaDetalhada> {
  const formData = new FormData();
  formData.append('CNPJ', dados.Clinica.CNPJ);
  formData.append('CodigoMedicamento', String(dados.Medicamento.Código));
  formData.append('QuantidadeSolicitada', String(dados.QuantidadeSolicitada));

  if (dados.DataValidadeReceita) {
    formData.append('DataValidadeReceita', dados.DataValidadeReceita);
  }
  if (arquivoReceita) {
    formData.append('receita', arquivoReceita);
  }

  const resposta = await fetch(ROTAS.reservas, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });

  return tratarResposta<ReservaDetalhada>(resposta);
}