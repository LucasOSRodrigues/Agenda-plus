import type {
  DadosReservaMedicamento,
  MedicamentoDisponivel,
  ReservaDetalhada,
} from '@shared/agenda';
import { banco } from '../database.js';
import {
  medicamentosDisponiveisNoMock,
  reservarMedicamentoNoMock,
  reservasDoPacienteNoMock,
} from '../mocks/banco.js';
import {
  medicamentosDisponiveisNoBanco,
  reservarMedicamentoNoBanco,
  reservasDoPacienteNoBanco,
} from './reservas-postgres.js';

export async function listarMedicamentosDisponiveis(cnpj?: string): Promise<MedicamentoDisponivel[]> {
  if (banco) return medicamentosDisponiveisNoBanco(cnpj);
  return medicamentosDisponiveisNoMock(cnpj);
}

export async function listarReservasDoPaciente(paciente: number): Promise<ReservaDetalhada[]> {
  if (banco) return reservasDoPacienteNoBanco(paciente);
  return reservasDoPacienteNoMock(paciente);
}

export async function solicitarReservaMedicamento(
  dados: DadosReservaMedicamento,
  paciente: number,
  arquivoReceita?: Buffer,
): Promise<ReservaDetalhada> {
  if (banco) return reservarMedicamentoNoBanco(dados, paciente, arquivoReceita);
  return reservarMedicamentoNoMock(dados, paciente, arquivoReceita);
}